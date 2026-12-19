import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { pool } from '../db/pool.js';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '../modules/auth/auth.middleware.js';
import { REFRESH_COOKIE_NAME } from '../modules/auth/auth.routes.js';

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
});
