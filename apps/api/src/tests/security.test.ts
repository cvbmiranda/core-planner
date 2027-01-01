import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { buildApp } from '../app.js';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { CURRENT_SCRYPT_PARAMS } from '../modules/auth/auth.service.js';

describe('Security hardening checks', () => {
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

  it('includes security headers from @fastify/helmet and X-Request-Id correlation header', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(
      typeof res.headers['x-request-id'] === 'string' &&
        res.headers['x-request-id'].length >= 8
    );
  });

  it('rejects emails longer than 254 characters with Portuguese validation message', async () => {
    const longEmail = `${'a'.repeat(245)}@example.com`;
    assert.ok(longEmail.length > 254);

    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        name: 'Teste',
        email: longEmail,
        password: 'password123',
      },
    });
    assert.equal(res.statusCode, 400);
    assert.match(res.json().message, /254/);
  });

  it('returns identical error response for non-existent email and wrong password', async () => {
    const email = `sec-same-${randomUUID()}@example.com`;
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Sec User', email, password: 'correct-password-123' },
    });
    assert.equal(reg.statusCode, 201);
    createdUserIds.push(reg.json().user.id);

    const wrongPass = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'wrong-password-123' },
    });

    const missingEmail = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: {
        email: `nonexistent-${randomUUID()}@example.com`,
        password: 'wrong-password-123',
      },
    });

    assert.equal(wrongPass.statusCode, 401);
    assert.equal(missingEmail.statusCode, 401);
    assert.deepEqual(wrongPass.json(), missingEmail.json());
    assert.equal(wrongPass.json().message, 'E-mail ou senha inválidos.');
  });

  it('returns 429 in Portuguese when login exceeds rate limit for IP + email', async () => {
    const email = `sec-rate-${randomUUID()}@example.com`;

    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'wrong-password' },
      });
      assert.equal(res.statusCode, 401, `Attempt ${i + 1} should return 401`);
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'wrong-password' },
    });
    assert.equal(blocked.statusCode, 429);
    assert.match(blocked.json().message, /Muitas tentativas de login/i);
  });

  it('rejects JWT tokens signed with an algorithm other than HS256', async () => {
    const userId = randomUUID();
    const hs512Token = jwt.sign({ sub: userId }, env.JWT_SECRET, {
      algorithm: 'HS512',
      expiresIn: '1h',
    });

    const resHs512 = await app.inject({
      method: 'GET',
      url: '/me/export',
      headers: { authorization: `Bearer ${hs512Token}` },
    });
    assert.equal(resHs512.statusCode, 401);

    // Unsigned JWT ("alg": "none")
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url'
    );
    const payload = Buffer.from(JSON.stringify({ sub: userId })).toString('base64url');
    const noneToken = `${header}.${payload}.`;

    const resNone = await app.inject({
      method: 'GET',
      url: '/me/export',
      headers: { authorization: `Bearer ${noneToken}` },
    });
    assert.equal(resNone.statusCode, 401);
  });

  it('validates legacy salt:hash passwords and automatically rehashes to current OWASP scrypt format on login', async () => {
    const email = `sec-legacy-${randomUUID()}@example.com`;
    const plainPassword = 'legacy-password-123';
    const salt = randomBytes(16).toString('hex');
    const legacyHash = `${salt}:${scryptSync(plainPassword, salt, 64).toString('hex')}`;

    const inserted = await pool.query<{ id: string; updated_at: Date }>(
      `INSERT INTO users (email, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, updated_at`,
      [email, 'Legacy User', legacyHash]
    );
    const userId = inserted.rows[0].id;
    const initialUpdatedAt = inserted.rows[0].updated_at;
    createdUserIds.push(userId);

    // Small delay so updated_at trigger timestamp difference is observable
    await new Promise((resolve) => setTimeout(resolve, 20));

    const loginRes = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: plainPassword },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.ok(loginRes.json().token);

    const afterLogin = await pool.query<{
      password_hash: string;
      updated_at: Date;
      timezone: string;
    }>('SELECT password_hash, updated_at, timezone FROM users WHERE id = $1', [userId]);

    const {
      password_hash: newHash,
      updated_at: newUpdatedAt,
      timezone,
    } = afterLogin.rows[0];
    const expectedPrefix = `$scrypt$N=${CURRENT_SCRYPT_PARAMS.N},r=${CURRENT_SCRYPT_PARAMS.r},p=${CURRENT_SCRYPT_PARAMS.p}$`;
    assert.ok(
      newHash.startsWith(expectedPrefix),
      `Expected rehashed password to start with ${expectedPrefix}, got ${newHash}`
    );
    assert.equal(timezone, 'America/Sao_Paulo');
    assert.ok(
      newUpdatedAt.getTime() > initialUpdatedAt.getTime(),
      'Expected trg_users_updated_at trigger to update updated_at'
    );

    // Verify login still succeeds using the upgraded hash
    const secondLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: plainPassword },
    });
    assert.equal(secondLogin.statusCode, 200);
  });

  it('enforces CSRF and rate limit on Finance Vault PIN verification', async () => {
    const email = `sec-vault-${randomUUID()}@example.com`;
    const ip = '127.0.0.44';
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: ip,
      payload: { name: 'Vault Rate User', email, password: 'password123' },
    });
    assert.equal(reg.statusCode, 201);
    const { token, user } = reg.json() as { token: string; user: { id: string } };
    createdUserIds.push(user.id);

    const authHeaders = {
      authorization: `Bearer ${token}`,
      'x-requested-with': 'CorePlanner',
    };

    // Enable vault PIN
    const setRes = await app.inject({
      method: 'PUT',
      url: '/me/finance-vault',
      remoteAddress: ip,
      headers: authHeaders,
      payload: { pin: '246810' },
    });
    assert.equal(setRes.statusCode, 200);

    // Missing CSRF header returns 403
    const noCsrf = await app.inject({
      method: 'POST',
      url: '/me/finance-vault/verify',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${token}` },
      payload: { pin: '000000' },
    });
    assert.equal(noCsrf.statusCode, 403);

    // The 403 above already consumed 1 of 5 allowed requests in the rate-limit window.
    // 4 wrong PIN attempts return 401 (total 5); 6th request returns 429.
    for (let i = 0; i < 4; i += 1) {
      const attempt = await app.inject({
        method: 'POST',
        url: '/me/finance-vault/verify',
        remoteAddress: ip,
        headers: authHeaders,
        payload: { pin: '999999' },
      });
      assert.equal(attempt.statusCode, 401, `PIN attempt ${i + 1} should return 401`);
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/me/finance-vault/verify',
      remoteAddress: ip,
      headers: authHeaders,
      payload: { pin: '246810' },
    });
    assert.equal(blocked.statusCode, 429);
    assert.match(blocked.json().message, /Muitas tentativas de desbloqueio/i);
  });
});
