import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { purgeExpiredRefreshTokens } from '../db/cleanup-refresh-tokens.js';
import { pool } from '../db/pool.js';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '../modules/auth/auth.middleware.js';
import { REFRESH_COOKIE_NAME } from '../modules/auth/auth.routes.js';
import { hashEmailActionToken } from '../modules/auth/email-actions.repository.js';
import {
  clearTestOutbox,
  getTestOutbox,
  setTestOutboxCapture,
} from '../modules/mail/mail.service.js';

function extractRefreshCookie(cookies: { name: string; value: string }[]): string {
  const found = cookies.find((c) => c.name === REFRESH_COOKIE_NAME);
  assert.ok(
    found && found.value.length > 0,
    'Expected cp_refresh_token cookie to be set'
  );
  return found.value;
}

describe('Session management, refresh rotation, CSRF and password/account flows', () => {
  let app: FastifyInstance;
  const createdUserIds: string[] = [];

  before(async () => {
    setTestOutboxCapture(true);
    clearTestOutbox();
    app = await buildApp();
  });

  after(async () => {
    try {
      for (const id of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [id]);
      }
    } finally {
      await app.close();
      await pool.end();
    }
  });

  it('requires CSRF header on cookie-based auth routes (/auth/refresh and /auth/logout)', async () => {
    const noHeaderRefresh = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
    });
    assert.equal(noHeaderRefresh.statusCode, 403);

    const noHeaderLogout = await app.inject({
      method: 'POST',
      url: '/auth/logout',
    });
    assert.equal(noHeaderLogout.statusCode, 403);
  });

  it('rotates refresh tokens and revokes entire session family on reuse detection', async () => {
    const email = `sess-rot-${randomUUID()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Rot User', email, password: 'password123' },
    });
    assert.equal(reg.statusCode, 201);
    const userId = reg.json().user.id;
    createdUserIds.push(userId);

    const refreshToken1 = extractRefreshCookie(reg.cookies);

    // Ensure plaintext token is NOT stored in DB
    const dbCheck = await pool.query<{ token_hash: string }>(
      'SELECT token_hash FROM refresh_tokens WHERE user_id = $1',
      [userId]
    );
    assert.equal(dbCheck.rows.length, 1);
    assert.notEqual(dbCheck.rows[0].token_hash, refreshToken1);

    // First refresh rotates token1 -> token2
    const ref1 = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken1 },
    });
    assert.equal(ref1.statusCode, 200);
    assert.ok(ref1.json().token);
    const refreshToken2 = extractRefreshCookie(ref1.cookies);
    assert.notEqual(refreshToken2, refreshToken1);

    // Replaying already-used token1 triggers reuse detection and revokes the whole family
    const replay = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken1 },
    });
    assert.equal(replay.statusCode, 401);

    // Consequently, token2 (same family) must now also be revoked and rejected
    const ref2AfterReuse = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken2 },
    });
    assert.equal(ref2AfterReuse.statusCode, 401);
  });

  it('invalidates refresh token on POST /auth/logout', async () => {
    const email = `sess-logout-${randomUUID()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Logout User', email, password: 'password123' },
    });
    assert.equal(reg.statusCode, 201);
    createdUserIds.push(reg.json().user.id);

    const refreshToken = extractRefreshCookie(reg.cookies);

    const logout = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken },
    });
    assert.equal(logout.statusCode, 204);

    const refAfterLogout = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken },
    });
    assert.equal(refAfterLogout.statusCode, 401);
  });

  it('requires current password on DELETE /me and returns 401 (never 500) for deleted user access tokens', async () => {
    const email = `sess-del-${randomUUID()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Del User', email, password: 'password123' },
    });
    assert.equal(reg.statusCode, 201);
    const { token, user } = reg.json();
    createdUserIds.push(user.id);
    const refreshToken = extractRefreshCookie(reg.cookies);

    // Missing password -> 400
    const noPass = await app.inject({
      method: 'DELETE',
      url: '/me',
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(noPass.statusCode, 400);

    // Wrong password -> 401
    const wrongPass = await app.inject({
      method: 'DELETE',
      url: '/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { password: 'wrong-password' },
    });
    assert.equal(wrongPass.statusCode, 401);

    // Correct password -> 204
    const deleted = await app.inject({
      method: 'DELETE',
      url: '/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { password: 'password123' },
    });
    assert.equal(deleted.statusCode, 204);

    // Old access token must get 401 (not 500 FK violation) on write and read routes
    const createHabitAfterDelete = await app.inject({
      method: 'POST',
      url: '/habits',
      headers: { authorization: `Bearer ${token}` },
      payload: { title: 'Should fail with 401' },
    });
    assert.equal(createHabitAfterDelete.statusCode, 401);

    const exportAfterDelete = await app.inject({
      method: 'GET',
      url: '/me/export',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(exportAfterDelete.statusCode, 401);

    const refreshAfterDelete = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
      cookies: { [REFRESH_COOKIE_NAME]: refreshToken },
    });
    assert.equal(refreshAfterDelete.statusCode, 401);
  });

  it('revokes other sessions when changing password via POST /me/password and on POST /auth/logout-all', async () => {
    const email = `sess-pwd-${randomUUID()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Pwd User', email, password: 'old-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    createdUserIds.push(reg.json().user.id);

    const session1Access = reg.json().token as string;
    const session1Refresh = extractRefreshCookie(reg.cookies);

    // Second device login
    const login2 = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'old-password-123' },
    });
    assert.equal(login2.statusCode, 200);
    const session2Access = login2.json().token as string;
    const session2Refresh = extractRefreshCookie(login2.cookies);

    // Wrong current password fails with 401
    const badChange = await app.inject({
      method: 'POST',
      url: '/me/password',
      headers: { authorization: `Bearer ${session1Access}` },
      payload: { current_password: 'wrong-password', new_password: 'new-password-456' },
    });
    assert.equal(badChange.statusCode, 401);

    // Valid password change issues fresh access + refresh for session 1
    const changed = await app.inject({
      method: 'POST',
      url: '/me/password',
      headers: { authorization: `Bearer ${session1Access}` },
      payload: {
        current_password: 'old-password-123',
        new_password: 'new-password-456',
      },
    });
    assert.equal(changed.statusCode, 200);
    const newAccessToken = changed.json().token as string;
    const newRefreshToken = extractRefreshCookie(changed.cookies);

    // Session 2 (other device) access token and refresh token are immediately revoked
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/habits',
          headers: { authorization: `Bearer ${session2Access}` },
        })
      ).statusCode,
      401
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/auth/refresh',
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          cookies: { [REFRESH_COOKIE_NAME]: session2Refresh },
        })
      ).statusCode,
      401
    );
    // Old refresh from session 1 is also revoked
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/auth/refresh',
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          cookies: { [REFRESH_COOKIE_NAME]: session1Refresh },
        })
      ).statusCode,
      401
    );

    // New access token works
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/habits',
          headers: { authorization: `Bearer ${newAccessToken}` },
        })
      ).statusCode,
      200
    );

    // POST /auth/logout-all revokes the new session too
    const logoutAll = await app.inject({
      method: 'POST',
      url: '/auth/logout-all',
      headers: { authorization: `Bearer ${newAccessToken}` },
    });
    assert.equal(logoutAll.statusCode, 204);

    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/habits',
          headers: { authorization: `Bearer ${newAccessToken}` },
        })
      ).statusCode,
      401
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/auth/refresh',
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          cookies: { [REFRESH_COOKIE_NAME]: newRefreshToken },
        })
      ).statusCode,
      401
    );
  });

  it('handles password reset without email enumeration, rejects expired/used tokens and revokes active sessions', async () => {
    clearTestOutbox();
    const email = `reset-${randomUUID()}@coreplanner.test`;

    // Nonexistent email returns 200 generic and sends no email
    const forgotMissing = await app.inject({
      method: 'POST',
      url: '/auth/forgot-password',
      remoteAddress: '127.0.0.2',
      payload: { email: `missing-${randomUUID()}@coreplanner.test` },
    });
    assert.equal(forgotMissing.statusCode, 200);
    assert.equal(getTestOutbox().length, 0);

    // Register user
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: '127.0.0.2',
      payload: { name: 'Reset User', email, password: 'initial-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    const userId = reg.json().user.id as string;
    createdUserIds.push(userId);
    const accessToken = reg.json().token as string;
    const refreshToken = extractRefreshCookie(reg.cookies);

    // Clear initial verification email from outbox
    clearTestOutbox();

    // Forgot password for existing user returns exact same generic 200 response
    const forgotExisting = await app.inject({
      method: 'POST',
      url: '/auth/forgot-password',
      remoteAddress: '127.0.0.2',
      payload: { email },
    });
    assert.equal(forgotExisting.statusCode, 200);
    assert.equal(forgotExisting.json().message, forgotMissing.json().message);
    assert.equal('token' in forgotExisting.json(), false);

    const outbox = getTestOutbox();
    assert.equal(outbox.length, 1);
    const resetToken = outbox[0].actionToken;
    assert.ok(resetToken && resetToken.length >= 32);

    // Confirm raw token is not stored in DB — only SHA-256 hash
    const dbToken = await pool.query<{ token_hash: string }>(
      `SELECT token_hash FROM email_action_tokens WHERE user_id = $1 AND type = 'password_reset' AND used_at IS NULL`,
      [userId]
    );
    assert.equal(dbToken.rows.length, 1);
    assert.equal(dbToken.rows[0].token_hash, hashEmailActionToken(resetToken));
    assert.notEqual(dbToken.rows[0].token_hash, resetToken);

    // Reset password using valid token
    const resetRes = await app.inject({
      method: 'POST',
      url: '/auth/reset-password',
      remoteAddress: '127.0.0.2',
      payload: { token: resetToken, password: 'brand-new-password-456' },
    });
    assert.equal(resetRes.statusCode, 200);

    // Previous access token and refresh token are immediately revoked
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/habits',
          headers: { authorization: `Bearer ${accessToken}` },
        })
      ).statusCode,
      401
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/auth/refresh',
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          cookies: { [REFRESH_COOKIE_NAME]: refreshToken },
        })
      ).statusCode,
      401
    );

    // Reusing the same reset token fails with 400
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/auth/reset-password',
      remoteAddress: '127.0.0.2',
      payload: { token: resetToken, password: 'another-password-789' },
    });
    assert.equal(reuseRes.statusCode, 400);

    // Old password fails, new password succeeds
    const oldLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      remoteAddress: '127.0.0.2',
      payload: { email, password: 'initial-password-123' },
    });
    assert.equal(oldLogin.statusCode, 401);

    const newLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      remoteAddress: '127.0.0.2',
      payload: { email, password: 'brand-new-password-456' },
    });
    assert.equal(newLogin.statusCode, 200);

    // Expired reset token is rejected
    clearTestOutbox();
    await app.inject({
      method: 'POST',
      url: '/auth/forgot-password',
      remoteAddress: '127.0.0.2',
      payload: { email },
    });
    const expiredToken = getTestOutbox()[0]?.actionToken;
    assert.ok(expiredToken);

    await pool.query(
      `UPDATE email_action_tokens
       SET expires_at = NOW() - INTERVAL '5 minutes'
       WHERE token_hash = $1`,
      [hashEmailActionToken(expiredToken)]
    );

    const expiredRes = await app.inject({
      method: 'POST',
      url: '/auth/reset-password',
      remoteAddress: '127.0.0.2',
      payload: { token: expiredToken, password: 'should-not-work-999' },
    });
    assert.equal(expiredRes.statusCode, 400);
  });

  it('handles email verification and resend-verification updating emailVerified in /me and login', async () => {
    clearTestOutbox();
    const email = `verify-${randomUUID()}@coreplanner.test`;

    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: '127.0.0.3',
      payload: { name: 'Verify User', email, password: 'verify-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    const userId = reg.json().user.id as string;
    createdUserIds.push(userId);
    assert.equal(reg.json().user.emailVerified, false);

    const accessToken = reg.json().token as string;
    const initialToken = getTestOutbox()[0]?.actionToken;
    assert.ok(initialToken);

    // GET /me reports emailVerified: false before verification
    const meBefore = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    assert.equal(meBefore.statusCode, 200);
    assert.equal(meBefore.json().user.emailVerified, false);

    // POST /auth/resend-verification requires CSRF header
    const resendNoCsrf = await app.inject({
      method: 'POST',
      url: '/auth/resend-verification',
      remoteAddress: '127.0.0.3',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    assert.equal(resendNoCsrf.statusCode, 403);

    // Valid resend invalidates old token and sends a new one
    clearTestOutbox();
    const resendOk = await app.inject({
      method: 'POST',
      url: '/auth/resend-verification',
      remoteAddress: '127.0.0.3',
      headers: {
        authorization: `Bearer ${accessToken}`,
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
    });
    assert.equal(resendOk.statusCode, 200);
    assert.equal(resendOk.json().alreadyVerified, false);
    const freshToken = getTestOutbox()[0]?.actionToken;
    assert.ok(freshToken && freshToken !== initialToken);

    // Previous token was invalidated by resend
    const oldVerify = await app.inject({
      method: 'POST',
      url: '/auth/verify-email',
      remoteAddress: '127.0.0.3',
      payload: { token: initialToken },
    });
    assert.equal(oldVerify.statusCode, 400);

    // Fresh token verifies email
    const verifyOk = await app.inject({
      method: 'POST',
      url: '/auth/verify-email',
      remoteAddress: '127.0.0.3',
      payload: { token: freshToken },
    });
    assert.equal(verifyOk.statusCode, 200);

    // Reusing verification token fails
    const reuseVerify = await app.inject({
      method: 'POST',
      url: '/auth/verify-email',
      remoteAddress: '127.0.0.3',
      payload: { token: freshToken },
    });
    assert.equal(reuseVerify.statusCode, 400);

    // GET /me and login now report emailVerified: true
    const meAfter = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    assert.equal(meAfter.statusCode, 200);
    assert.equal(meAfter.json().user.emailVerified, true);

    const loginAfter = await app.inject({
      method: 'POST',
      url: '/auth/login',
      remoteAddress: '127.0.0.3',
      payload: { email, password: 'verify-password-123' },
    });
    assert.equal(loginAfter.statusCode, 200);
    assert.equal(loginAfter.json().user.emailVerified, true);

    // Resend after verification reports alreadyVerified: true
    const resendAfter = await app.inject({
      method: 'POST',
      url: '/auth/resend-verification',
      remoteAddress: '127.0.0.3',
      headers: {
        authorization: `Bearer ${accessToken}`,
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
    });
    assert.equal(resendAfter.statusCode, 200);
    assert.equal(resendAfter.json().alreadyVerified, true);
  });

  it('enforces rate limits on POST /me/password and DELETE /me', async () => {
    const email = `ratelimit-${randomUUID()}@coreplanner.test`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: '127.0.0.4',
      payload: { name: 'Rate Limit User', email, password: 'initial-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    const userId = reg.json().user.id as string;
    createdUserIds.push(userId);
    const accessToken = reg.json().token as string;

    // 5 failed password change attempts allowed, 6th returns 429
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/me/password',
        remoteAddress: '127.0.0.4',
        headers: { authorization: `Bearer ${accessToken}` },
        payload: {
          current_password: 'wrong-password',
          new_password: 'new-valid-password-123',
        },
      });
      assert.equal(res.statusCode, 401);
    }

    const pwdLimited = await app.inject({
      method: 'POST',
      url: '/me/password',
      remoteAddress: '127.0.0.4',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        current_password: 'wrong-password',
        new_password: 'new-valid-password-123',
      },
    });
    assert.equal(pwdLimited.statusCode, 429);
    assert.match(pwdLimited.json().message, /Muitas tentativas/i);

    // 3 failed DELETE /me attempts allowed, 4th returns 429
    for (let i = 0; i < 3; i += 1) {
      const res = await app.inject({
        method: 'DELETE',
        url: '/me',
        remoteAddress: '127.0.0.4',
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { password: 'wrong-password' },
      });
      assert.equal(res.statusCode, 401);
    }

    const delLimited = await app.inject({
      method: 'DELETE',
      url: '/me',
      remoteAddress: '127.0.0.4',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { password: 'wrong-password' },
    });
    assert.equal(delLimited.statusCode, 429);
    assert.match(delLimited.json().message, /Muitas tentativas/i);
  });

  it('purges only expired refresh_tokens idempotently while preserving active and non-expired revoked tokens', async () => {
    const email = `cleanup-${randomUUID()}@coreplanner.test`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: '127.0.0.5',
      payload: { name: 'Cleanup User', email, password: 'cleanup-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    const userId = reg.json().user.id as string;
    createdUserIds.push(userId);

    const familyId = randomUUID();
    const expiredHash = `expired-${randomUUID()}`;
    const revokedFutureHash = `revoked-future-${randomUUID()}`;

    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, revoked_at)
       VALUES
         ($1, $2, $3, NOW() - INTERVAL '1 hour', NULL),
         ($1, $4, $3, NOW() + INTERVAL '2 days', NOW())`,
      [userId, expiredHash, familyId, revokedFutureHash]
    );

    const firstDeleted = await purgeExpiredRefreshTokens();
    assert.ok(firstDeleted >= 1);

    // Second run is idempotent (0 expired rows left for this user)
    const remaining = await pool.query<{ token_hash: string }>(
      `SELECT token_hash FROM refresh_tokens WHERE user_id = $1`,
      [userId]
    );
    const hashes = remaining.rows.map((r) => r.token_hash);
    assert.equal(hashes.includes(expiredHash), false);
    assert.equal(hashes.includes(revokedFutureHash), true);
    // Original active token from registration also remains
    assert.equal(hashes.length, 2);

    const secondDeleted = await purgeExpiredRefreshTokens();
    assert.equal(secondDeleted, 0);
  });
});
