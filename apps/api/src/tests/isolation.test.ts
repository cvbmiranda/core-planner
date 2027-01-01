import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { pool } from '../db/pool.js';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '../modules/auth/auth.middleware.js';
import {
  clearTestOutbox,
  getTestOutbox,
  setTestOutboxCapture,
} from '../modules/mail/mail.service.js';

describe('Multi-tenant user_id isolation across all modules', () => {
  let app: FastifyInstance;
  let tokenA = '';
  let userIdA = '';
  let tokenB = '';
  let userIdB = '';

  let habitIdA = '';
  let transactionIdA = '';
  let shoppingListIdA = '';
  let shoppingItemIdA = '';
  let bookIdA = '';
  let quoteIdA = '';
  let mealIdA = '';
  let personalNoteIdA = '';

  before(async () => {
    app = await buildApp();

    const suffix = randomUUID();
    const regA = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        name: 'User A',
        email: `user-a-${suffix}@example.com`,
        password: 'password123',
      },
    });
    assert.equal(regA.statusCode, 201);
    const bodyA = regA.json();
    tokenA = bodyA.token;
    userIdA = bodyA.user.id;
    assert.equal(bodyA.user.plan_tier, 'free');

    const regB = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        name: 'User B',
        email: `user-b-${suffix}@example.com`,
        password: 'password123',
      },
    });
    assert.equal(regB.statusCode, 201);
    const bodyB = regB.json();
    tokenB = bodyB.token;
    userIdB = bodyB.user.id;
  });

  after(async () => {
    try {
      if (userIdA) {
        await pool.query('DELETE FROM users WHERE id = $1', [userIdA]);
      }
      if (userIdB) {
        await pool.query('DELETE FROM users WHERE id = $1', [userIdB]);
      }
    } finally {
      await app.close();
      await pool.end();
    }
  });

  it('rejects unauthenticated and invalid-token requests across all protected routes', async () => {
    const routes = [
      { method: 'GET' as const, url: '/me/export' },
      { method: 'GET' as const, url: '/me/preferences' },
      { method: 'DELETE' as const, url: '/me' },
      { method: 'GET' as const, url: '/habits' },
      { method: 'GET' as const, url: '/habits/logs' },
      { method: 'GET' as const, url: '/finance/summary' },
      { method: 'GET' as const, url: '/finance/transactions' },
      { method: 'GET' as const, url: '/shopping/lists' },
      { method: 'GET' as const, url: '/reading/books' },
      { method: 'GET' as const, url: '/meals' },
      { method: 'GET' as const, url: '/personal/notes' },
      { method: 'GET' as const, url: '/personal/quote-of-the-day' },
    ];

    for (const route of routes) {
      const noAuth = await app.inject(route);
      assert.equal(noAuth.statusCode, 401, `Expected 401 without token on ${route.url}`);

      const badAuth = await app.inject({
        ...route,
        headers: { authorization: 'Bearer invalid.jwt.token' },
      });
      assert.equal(
        badAuth.statusCode,
        401,
        `Expected 401 with bad token on ${route.url}`
      );
    }
  });

  it('isolates Habits and habit_logs strictly by user_id', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/habits',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { title: 'Ler 20 min', days_mask: 127, color: 'indigo' },
    });
    assert.equal(created.statusCode, 201);
    habitIdA = created.json().habit.id;

    const logA = await app.inject({
      method: 'PUT',
      url: `/habits/${habitIdA}/logs/2026-12-19`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { completed: true },
    });
    assert.equal(logA.statusCode, 200);

    // User B cannot see User A's habits or logs
    const listB = await app.inject({
      method: 'GET',
      url: '/habits',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(listB.statusCode, 200);
    assert.equal(listB.json().habits.length, 0);

    const logsB = await app.inject({
      method: 'GET',
      url: '/habits/logs?from=2026-12-01&to=2026-12-31',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(logsB.statusCode, 200);
    assert.equal(logsB.json().logs.length, 0);

    // User B cannot modify, log, or delete User A's habit
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/habits/${habitIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { title: 'Hijacked' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: `/habits/${habitIdA}/logs/2026-12-19`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { completed: false },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/habits/${habitIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Finance transactions and summary strictly by user_id', async () => {
    // CSRF required on POST /finance/transactions
    const txNoCsrf = await app.inject({
      method: 'POST',
      url: '/finance/transactions',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        type: 'expense',
        category: 'Alimentação',
        description: 'Sem CSRF',
        amount_cents: 1000,
        occurred_at: '2026-12-19',
      },
    });
    assert.equal(txNoCsrf.statusCode, 403);

    const created = await app.inject({
      method: 'POST',
      url: '/finance/transactions',
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        type: 'expense',
        category: 'Alimentação',
        description: 'Supermercado',
        amount_cents: 25000,
        occurred_at: '2026-12-19',
      },
    });
    assert.equal(created.statusCode, 201);
    transactionIdA = created.json().transaction.id;

    // User B sees empty summary and transactions
    const sumB = await app.inject({
      method: 'GET',
      url: '/finance/summary?month=2026-12',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(sumB.statusCode, 200);
    assert.equal(sumB.json().summary.expense_cents, 0);

    const txB = await app.inject({
      method: 'GET',
      url: '/finance/transactions?month=2026-12',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(txB.statusCode, 200);
    assert.equal(txB.json().transactions.length, 0);

    // User A can PATCH own transaction; invalid float amount_cents returns 400
    const badPatchA = await app.inject({
      method: 'PATCH',
      url: `/finance/transactions/${transactionIdA}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { amount_cents: 12.5 },
    });
    assert.equal(badPatchA.statusCode, 400);

    const patchA = await app.inject({
      method: 'PATCH',
      url: `/finance/transactions/${transactionIdA}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { description: 'Supermercado mensal', amount_cents: 27500 },
    });
    assert.equal(patchA.statusCode, 200);
    assert.equal(patchA.json().transaction.description, 'Supermercado mensal');
    assert.equal(patchA.json().transaction.amount_cents, 27500);

    // User B cannot update or delete User A's transaction
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/finance/transactions/${transactionIdA}`,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { description: 'Hijacked', amount_cents: 100 },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/finance/transactions/${transactionIdA}`,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
        })
      ).statusCode,
      404
    );

    // Finance limits: CSRF required, isolated by user_id, reflected in summary/score/forecast
    const limitNoCsrf = await app.inject({
      method: 'PUT',
      url: '/finance/limits',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { category: 'Alimentação', monthly_limit_cents: 20000 },
    });
    assert.equal(limitNoCsrf.statusCode, 403);

    const limitA = await app.inject({
      method: 'PUT',
      url: '/finance/limits',
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { category: 'Alimentação', monthly_limit_cents: 20000 },
    });
    assert.equal(limitA.statusCode, 200);
    const limitIdA = limitA.json().limit.id as string;

    const limitsB = await app.inject({
      method: 'GET',
      url: '/finance/limits',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(limitsB.statusCode, 200);
    assert.equal(limitsB.json().limits.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/finance/limits/${limitIdA}`,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
        })
      ).statusCode,
      404
    );

    // Summary for User A: score, forecast, and CATEGORY_LIMIT_EXCEEDED alert
    const summaryA = await app.inject({
      method: 'GET',
      url: '/finance/summary?month=2026-12',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(summaryA.statusCode, 200);
    const sA = summaryA.json().summary;
    assert.equal(sA.limits.length, 1);
    assert.equal(typeof sA.score.value, 'number');
    assert.ok(sA.score.value >= 0 && sA.score.value <= 100);
    assert.ok(Number.isFinite(sA.forecast.daily_expense_avg_cents));
    assert.ok(
      sA.alerts.some((a: { code: string }) => a.code === 'CATEGORY_LIMIT_EXCEEDED')
    );

    // Summary for User B (no data): zero-division safe
    const summaryBZero = await app.inject({
      method: 'GET',
      url: '/finance/summary?month=2026-12',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(summaryBZero.statusCode, 200);
    assert.equal(summaryBZero.json().summary.score.level, 'no_data');
    assert.equal(summaryBZero.json().summary.score.value, null);
    assert.equal(summaryBZero.json().summary.forecast.daily_expense_avg_cents, 0);

    // Finance goals: CSRF required, contribution validation, and user_id isolation
    const goalNoCsrf = await app.inject({
      method: 'POST',
      url: '/finance/goals',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { kind: 'goal', title: 'Reserva', target_cents: 100000 },
    });
    assert.equal(goalNoCsrf.statusCode, 403);

    const goalA = await app.inject({
      method: 'POST',
      url: '/finance/goals',
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        kind: 'goal',
        title: 'Reserva de emergência',
        target_cents: 100000,
        saved_cents: 25000,
        target_date: '2027-06-01',
      },
    });
    assert.equal(goalA.statusCode, 201);
    const goalIdA = goalA.json().goal.id as string;
    assert.equal(goalA.json().goal.completed_at, null);

    // Rejects invalid contribution and conflicting saved_cents + add_cents
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/finance/goals/${goalIdA}`,
          headers: {
            authorization: `Bearer ${tokenA}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { add_cents: 0 },
        })
      ).statusCode,
      400
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/finance/goals/${goalIdA}`,
          headers: {
            authorization: `Bearer ${tokenA}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { saved_cents: 50000, add_cents: 10000 },
        })
      ).statusCode,
      400
    );

    // Valid contribution completes the goal
    const contribA = await app.inject({
      method: 'PATCH',
      url: `/finance/goals/${goalIdA}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { add_cents: 75000 },
    });
    assert.equal(contribA.statusCode, 200);
    assert.equal(contribA.json().goal.saved_cents, 100000);
    assert.ok(contribA.json().goal.completed_at);

    // User B cannot list, patch, or delete User A's goal
    const goalsB = await app.inject({
      method: 'GET',
      url: '/finance/goals',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(goalsB.statusCode, 200);
    assert.equal(goalsB.json().goals.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/finance/goals/${goalIdA}`,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { add_cents: 500 },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/finance/goals/${goalIdA}`,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Focus sessions, urgent tasks and daily check-ins strictly by user_id with CSRF', async () => {
    const focusIp = '127.0.0.11';
    // CSRF required on mutations
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/focus/sessions',
          remoteAddress: focusIp,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { duration_minutes: 25, session_date: '2026-12-29' },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/focus/urgencies',
          remoteAddress: focusIp,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { title: 'Enviar proposta' },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: '/focus/checkins/2026-12-29',
          remoteAddress: focusIp,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { mood: 4, energy: 4 },
        })
      ).statusCode,
      403
    );

    // Invalid date / field validation returns 400
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/focus/sessions',
          remoteAddress: focusIp,
          headers: {
            authorization: `Bearer ${tokenA}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { duration_minutes: 25, session_date: '2026-02-30' },
        })
      ).statusCode,
      400
    );
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: '/focus/checkins/2026-12-29',
          remoteAddress: focusIp,
          headers: {
            authorization: `Bearer ${tokenA}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { mood: 6, energy: 3 },
        })
      ).statusCode,
      400
    );

    // User A creates focus session, urgent task and daily check-in
    const sessionA = await app.inject({
      method: 'POST',
      url: '/focus/sessions',
      remoteAddress: focusIp,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        label: 'Revisão de código',
        duration_minutes: 25,
        session_date: '2026-12-29',
      },
    });
    assert.equal(sessionA.statusCode, 201);

    const urgencyA = await app.inject({
      method: 'POST',
      url: '/focus/urgencies',
      remoteAddress: focusIp,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        title: 'Fechar entrega 2',
        priority: 'high',
        due_date: '2026-12-30',
      },
    });
    assert.equal(urgencyA.statusCode, 201);
    const urgencyIdA = urgencyA.json().urgency.id as string;

    const checkinA = await app.inject({
      method: 'PUT',
      url: '/focus/checkins/2026-12-29',
      remoteAddress: focusIp,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { mood: 5, energy: 4, focus_note: 'Dia produtivo' },
    });
    assert.equal(checkinA.statusCode, 200);

    // User B sees 0 records and gets 404 on User A's urgent task
    const sessionsB = await app.inject({
      method: 'GET',
      url: '/focus/sessions?date=2026-12-29',
      remoteAddress: focusIp,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(sessionsB.statusCode, 200);
    assert.equal(sessionsB.json().sessions.length, 0);

    const urgenciesB = await app.inject({
      method: 'GET',
      url: '/focus/urgencies',
      remoteAddress: focusIp,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(urgenciesB.statusCode, 200);
    assert.equal(urgenciesB.json().urgencies.length, 0);

    const checkinB = await app.inject({
      method: 'GET',
      url: '/focus/checkins/2026-12-29',
      remoteAddress: focusIp,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(checkinB.statusCode, 200);
    assert.equal(checkinB.json().checkin, null);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/focus/urgencies/${urgencyIdA}`,
          remoteAddress: focusIp,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { completed: true },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/focus/urgencies/${urgencyIdA}`,
          remoteAddress: focusIp,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Wellness (workouts, fasting, water, medications) and Gratitude with CSRF and constraints', async () => {
    const ip = '127.0.0.13';

    // CSRF required on all wellness mutations
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/wellness/workouts',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: {
            performed_date: '2026-12-29',
            exercise: 'Supino',
            sets: 3,
            reps: 10,
          },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/wellness/fasting',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { target_hours: 16 },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: '/wellness/water/2026-12-29',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { water_ml: 500 },
        })
      ).statusCode,
      403
    );

    // Workout creation + cross-user isolation
    const workoutA = await app.inject({
      method: 'POST',
      url: '/wellness/workouts',
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        performed_date: '2026-12-29',
        exercise: 'Agachamento',
        sets: 4,
        reps: 10,
        load_kg: 60,
      },
    });
    assert.equal(workoutA.statusCode, 201);
    const workoutIdA = workoutA.json().workout.id as string;

    const workoutsB = await app.inject({
      method: 'GET',
      url: '/wellness/workouts',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(workoutsB.statusCode, 200);
    assert.equal(workoutsB.json().workouts.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/wellness/workouts/${workoutIdA}`,
          remoteAddress: ip,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
        })
      ).statusCode,
      404
    );

    // Fasting: start active fast, block second active fast with 409, reject ended_at < started_at with 400
    const startFast = await app.inject({
      method: 'POST',
      url: '/wellness/fasting',
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: {
        target_hours: 16,
        started_at: '2026-12-29T10:00:00.000Z',
      },
    });
    assert.equal(startFast.statusCode, 201);
    const fastIdA = startFast.json().session.id as string;

    const duplicateFast = await app.inject({
      method: 'POST',
      url: '/wellness/fasting',
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { target_hours: 18 },
    });
    assert.equal(duplicateFast.statusCode, 409);

    const invalidEnd = await app.inject({
      method: 'PATCH',
      url: `/wellness/fasting/${fastIdA}`,
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { ended_at: '2026-12-29T09:00:00.000Z' },
    });
    assert.equal(invalidEnd.statusCode, 400);

    // User B cannot end User A's fast
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/wellness/fasting/${fastIdA}`,
          remoteAddress: ip,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { ended_at: '2026-12-29T20:00:00.000Z' },
        })
      ).statusCode,
      404
    );

    const validEnd = await app.inject({
      method: 'PATCH',
      url: `/wellness/fasting/${fastIdA}`,
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { ended_at: '2026-12-29T20:00:00.000Z' },
    });
    assert.equal(validEnd.statusCode, 200);
    assert.ok(validEnd.json().session.ended_at);

    // Hydration: upsert + invalid date rejected
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: '/wellness/water/2026-02-30',
          remoteAddress: ip,
          headers: {
            authorization: `Bearer ${tokenA}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { water_ml: 500 },
        })
      ).statusCode,
      400
    );

    const waterA = await app.inject({
      method: 'PUT',
      url: '/wellness/water/2026-12-29',
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { water_ml: 1500, water_goal_ml: 2500 },
    });
    assert.equal(waterA.statusCode, 200);
    assert.equal(waterA.json().log.water_ml, 1500);

    const waterB = await app.inject({
      method: 'GET',
      url: '/wellness/water/2026-12-29',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(waterB.statusCode, 200);
    assert.equal(waterB.json().log, null);

    // Medications + idempotent upsert on (medication_id, log_date) + cross-user 404
    const medA = await app.inject({
      method: 'POST',
      url: '/wellness/medications',
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { name: 'Vitamina D', dosage: '2000 UI', schedule_time: '08:00' },
    });
    assert.equal(medA.statusCode, 201);
    const medIdA = medA.json().medication.id as string;

    const log1 = await app.inject({
      method: 'PUT',
      url: `/wellness/medications/${medIdA}/logs/2026-12-29`,
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { taken: true },
    });
    assert.equal(log1.statusCode, 200);
    assert.equal(log1.json().log.taken, true);

    // Upsert same medication + date updates the single row instead of duplicating
    const log2 = await app.inject({
      method: 'PUT',
      url: `/wellness/medications/${medIdA}/logs/2026-12-29`,
      remoteAddress: ip,
      headers: {
        authorization: `Bearer ${tokenA}`,
        'x-requested-with': 'CorePlanner',
      },
      payload: { taken: false },
    });
    assert.equal(log2.statusCode, 200);
    assert.equal(log2.json().log.taken, false);

    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: `/wellness/medications/${medIdA}/logs/2026-12-29`,
          remoteAddress: ip,
          headers: {
            authorization: `Bearer ${tokenB}`,
            'x-requested-with': 'CorePlanner',
          },
          payload: { taken: true },
        })
      ).statusCode,
      404
    );

    // Gratitude note in Personal module
    const gratitudeA = await app.inject({
      method: 'POST',
      url: '/personal/notes',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        kind: 'gratitude',
        title: 'Gratidão do dia',
        content: 'Concluí todas as entregas com testes verdes.',
      },
    });
    assert.equal(gratitudeA.statusCode, 201);
    assert.equal(gratitudeA.json().note.kind, 'gratitude');
  });

  it('isolates Shopping lists and items strictly by user_id', async () => {
    const listA = await app.inject({
      method: 'POST',
      url: '/shopping/lists',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { title: 'Mercado' },
    });
    assert.equal(listA.statusCode, 201);
    shoppingListIdA = listA.json().list.id;

    const itemA = await app.inject({
      method: 'POST',
      url: '/shopping/items',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        list_id: shoppingListIdA,
        name: 'Café',
        category: 'Mercearia',
        quantity: '500g',
      },
    });
    assert.equal(itemA.statusCode, 201);
    shoppingItemIdA = itemA.json().item.id;

    // User B cannot read, add to, edit, or delete User A's list/items
    const listsB = await app.inject({
      method: 'GET',
      url: '/shopping/lists',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(listsB.statusCode, 200);
    assert.equal(listsB.json().lists.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: `/shopping/lists/${shoppingListIdA}/items`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/shopping/items',
          headers: { authorization: `Bearer ${tokenB}` },
          payload: {
            list_id: shoppingListIdA,
            name: 'Item invasor',
            category: 'Outros',
          },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/shopping/items/${shoppingItemIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { checked: true },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/shopping/items/${shoppingItemIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Reading books and quotes strictly by user_id and enforces current_page <= total_pages', async () => {
    const createdBook = await app.inject({
      method: 'POST',
      url: '/reading/books',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        title: '  Clean Code  ',
        author: '  Robert Martin  ',
        total_pages: 200,
        current_page: 80,
        started_at: '2026-12-10',
      },
    });
    assert.equal(createdBook.statusCode, 201);
    const book = createdBook.json().book;
    bookIdA = book.id;
    assert.equal(book.title, 'Clean Code');
    assert.equal(book.started_at, '2026-12-10');

    // Reject current_page > total_pages on PATCH (both increasing current_page and shrinking total_pages)
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/reading/books/${bookIdA}`,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { current_page: 201 },
        })
      ).statusCode,
      400
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/reading/books/${bookIdA}`,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { total_pages: 50 },
        })
      ).statusCode,
      400
    );

    const createdQuote = await app.inject({
      method: 'POST',
      url: '/reading/quotes',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        book_id: bookIdA,
        content: '  Clean code reads like well-written prose.  ',
        page_number: 42,
      },
    });
    assert.equal(createdQuote.statusCode, 201);
    quoteIdA = createdQuote.json().quote.id;

    // User B cannot see or tamper with User A's books or quotes
    const booksB = await app.inject({
      method: 'GET',
      url: '/reading/books',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(booksB.statusCode, 200);
    assert.equal(booksB.json().books.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/reading/books/${bookIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { current_page: 100 },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/reading/books/${bookIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: `/reading/books/${bookIdA}/quotes`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/reading/quotes',
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { book_id: bookIdA, content: 'Unauthorized quote' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/reading/quotes/${quoteIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { content: 'Hijacked' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/reading/quotes/${quoteIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Meals entries strictly by user_id', async () => {
    const upserted = await app.inject({
      method: 'PUT',
      url: '/meals/1/lunch',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { title: '  Frango grelhado com legumes  ', notes: '  Pouco sal  ' },
    });
    assert.equal(upserted.statusCode, 200);
    mealIdA = upserted.json().meal.id;
    assert.equal(upserted.json().meal.title, 'Frango grelhado com legumes');

    const mealsB = await app.inject({
      method: 'GET',
      url: '/meals',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(mealsB.statusCode, 200);
    assert.equal(mealsB.json().meals.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/meals/${mealIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
  });

  it('isolates Personal notes strictly by user_id and returns deterministic quote-of-the-day', async () => {
    // Reject invalid calendar date
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/personal/quote-of-the-day?date=2026-02-30',
          headers: { authorization: `Bearer ${tokenA}` },
        })
      ).statusCode,
      400
    );

    // Fallback quote is deterministic for same date when user has no notes
    const fb1 = await app.inject({
      method: 'GET',
      url: '/personal/quote-of-the-day?date=2026-12-19',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    const fb2 = await app.inject({
      method: 'GET',
      url: '/personal/quote-of-the-day?date=2026-12-19',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(fb1.statusCode, 200);
    assert.equal(fb1.json().quote.source, 'fallback');
    assert.equal(fb1.json().quote.text, fb2.json().quote.text);

    // User A creates a motivation note (trimmed)
    const created = await app.inject({
      method: 'POST',
      url: '/personal/notes',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        kind: 'motivation',
        title: '  Foco diário  ',
        content: '  Constância vence intensidade.  ',
      },
    });
    assert.equal(created.statusCode, 201);
    personalNoteIdA = created.json().note.id;
    assert.equal(created.json().note.title, 'Foco diário');
    assert.equal(created.json().note.content, 'Constância vence intensidade.');

    // User A quote-of-the-day uses their own motivation; User B still gets fallback
    const quoteA = await app.inject({
      method: 'GET',
      url: '/personal/quote-of-the-day?date=2026-12-19',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(quoteA.statusCode, 200);
    assert.equal(quoteA.json().quote.source, 'user');
    assert.equal(quoteA.json().quote.note_id, personalNoteIdA);

    const notesB = await app.inject({
      method: 'GET',
      url: '/personal/notes',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(notesB.statusCode, 200);
    assert.equal(notesB.json().notes.length, 0);

    // User B cannot PATCH or DELETE User A's personal note
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/personal/notes/${personalNoteIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
          payload: { title: 'Hijacked' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/personal/notes/${personalNoteIdA}`,
          headers: { authorization: `Bearer ${tokenB}` },
        })
      ).statusCode,
      404
    );
  });

  it('isolates user preferences (/me/preferences), enforces CSRF and validates timezone/goal', async () => {
    // Missing CSRF header -> 403
    const noCsrf = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { timezone: 'America/Manaus' },
    });
    assert.equal(noCsrf.statusCode, 403);

    // Invalid timezone -> 400 in pt-BR
    const badTz = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      headers: {
        authorization: `Bearer ${tokenA}`,
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
      payload: { timezone: 'Mars/Olympus' },
    });
    assert.equal(badTz.statusCode, 400);
    assert.match(badTz.json().message, /Fuso horário/i);

    // Goal > 160 chars -> 400 in pt-BR
    const longGoal = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      headers: {
        authorization: `Bearer ${tokenA}`,
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
      payload: { onboarding_goal: 'a'.repeat(161) },
    });
    assert.equal(longGoal.statusCode, 400);

    // Valid update for User A
    const updatedA = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      headers: {
        authorization: `Bearer ${tokenA}`,
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
      payload: {
        timezone: 'America/Manaus',
        onboarding_focus: 'reading',
        onboarding_goal: '  Ler 20 páginas por dia  ',
        onboarding_completed: true,
      },
    });
    assert.equal(updatedA.statusCode, 200);
    assert.equal(updatedA.json().preferences.timezone, 'America/Manaus');
    assert.equal(updatedA.json().preferences.onboarding_focus, 'reading');
    assert.equal(updatedA.json().preferences.onboarding_goal, 'Ler 20 páginas por dia');
    assert.ok(updatedA.json().preferences.onboarding_completed_at);

    // User B keeps default preferences untouched
    const prefsB = await app.inject({
      method: 'GET',
      url: '/me/preferences',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(prefsB.statusCode, 200);
    assert.equal(prefsB.json().preferences.timezone, 'America/Sao_Paulo');
    assert.equal(prefsB.json().preferences.onboarding_focus, null);
    assert.equal(prefsB.json().preferences.onboarding_completed_at, null);
    assert.equal(prefsB.json().preferences.accent_color, 'indigo');
  });

  it('isolates Finance installments, goal withdraw/history, annual view, bills, investments and accent_color', async () => {
    const ip = '127.0.0.14';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // 1. Installments: exact cent sum (10000 / 3 => 3334 + 3333 + 3333 = 10000)
    const instRes = await app.inject({
      method: 'POST',
      url: '/finance/transactions',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        type: 'expense',
        category: 'Outros',
        description: 'Fone Bluetooth',
        amount_cents: 10000,
        occurred_at: '2026-01-31',
        installments: 3,
      },
    });
    assert.equal(instRes.statusCode, 201);
    const instList = instRes.json().transactions as Array<{
      amount_cents: number;
      occurred_at: string;
      installment_number: number;
      installment_total: number;
      installment_group_id: string;
    }>;
    assert.equal(instList.length, 3);
    assert.equal(instList[0].amount_cents, 3334);
    assert.equal(instList[1].amount_cents, 3333);
    assert.equal(instList[2].amount_cents, 3333);
    assert.equal(
      instList.reduce((acc, t) => acc + t.amount_cents, 0),
      10000
    );
    assert.equal(instList[0].occurred_at, '2026-01-31');
    assert.equal(instList[1].occurred_at, '2026-02-28');
    assert.equal(instList[2].occurred_at, '2026-03-31');
    assert.equal(instList[0].installment_number, 1);
    assert.equal(instList[2].installment_total, 3);

    // 2. Goal withdraw + atomic history + cross-user 404
    const goalRes = await app.inject({
      method: 'POST',
      url: '/finance/goals',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'goal',
        title: 'Viagem 2026',
        target_cents: 50000,
        saved_cents: 10000,
        target_date: '2026-12-31',
      },
    });
    assert.equal(goalRes.statusCode, 201);
    const goalId = goalRes.json().goal.id as string;

    // Over-withdraw -> 400
    const overWithdraw = await app.inject({
      method: 'PATCH',
      url: `/finance/goals/${goalId}`,
      remoteAddress: ip,
      headers: headersA,
      payload: { withdraw_cents: 15000 },
    });
    assert.equal(overWithdraw.statusCode, 400);

    // Valid withdraw -> 200 and saved_cents = 7500
    const validWithdraw = await app.inject({
      method: 'PATCH',
      url: `/finance/goals/${goalId}`,
      remoteAddress: ip,
      headers: headersA,
      payload: { withdraw_cents: 2500, entry_note: 'Emergência' },
    });
    assert.equal(validWithdraw.statusCode, 200);
    assert.equal(validWithdraw.json().goal.saved_cents, 7500);

    // Goal entries history for User A -> 2 entries (+10000 initial, -2500 withdraw)
    const entriesA = await app.inject({
      method: 'GET',
      url: `/finance/goals/${goalId}/entries`,
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(entriesA.statusCode, 200);
    assert.equal(entriesA.json().entries.length, 2);

    // Cross-user GET entries -> 404
    const entriesB = await app.inject({
      method: 'GET',
      url: `/finance/goals/${goalId}/entries`,
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(entriesB.statusCode, 404);

    // 3. Annual summary (12 months + strict isolation)
    const annualA = await app.inject({
      method: 'GET',
      url: '/finance/annual?year=2026',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(annualA.statusCode, 200);
    assert.equal(annualA.json().annual.months.length, 12);
    assert.ok(annualA.json().annual.expense_cents >= 10000);

    const annualB = await app.inject({
      method: 'GET',
      url: '/finance/annual?year=2026',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(annualB.statusCode, 200);
    assert.equal(annualB.json().annual.expense_cents, 0);

    // 4. Bills: CSRF 403, CRUD, cross-user 404
    const billNoCsrf = await app.inject({
      method: 'POST',
      url: '/finance/bills',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        title: 'Internet',
        category: 'Contas',
        amount_cents: 12000,
        due_date: '2026-06-15',
      },
    });
    assert.equal(billNoCsrf.statusCode, 403);

    const billCreated = await app.inject({
      method: 'POST',
      url: '/finance/bills',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        title: 'Internet',
        category: 'Contas',
        amount_cents: 12000,
        due_date: '2026-06-15',
      },
    });
    assert.equal(billCreated.statusCode, 201);
    const billId = billCreated.json().bill.id as string;

    const billPatchB = await app.inject({
      method: 'PATCH',
      url: `/finance/bills/${billId}`,
      remoteAddress: ip,
      headers: headersB,
      payload: { paid: true },
    });
    assert.equal(billPatchB.statusCode, 404);

    const billDelB = await app.inject({
      method: 'DELETE',
      url: `/finance/bills/${billId}`,
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(billDelB.statusCode, 404);

    // 5. Investments: CSRF 403, CRUD, cross-user 404
    const invNoCsrf = await app.inject({
      method: 'POST',
      url: '/finance/investments',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        name: 'Tesouro Selic',
        category: 'Tesouro Direto',
        invested_cents: 100000,
        current_cents: 105000,
      },
    });
    assert.equal(invNoCsrf.statusCode, 403);

    const invCreated = await app.inject({
      method: 'POST',
      url: '/finance/investments',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        name: 'Tesouro Selic',
        category: 'Tesouro Direto',
        invested_cents: 100000,
        current_cents: 105000,
      },
    });
    assert.equal(invCreated.statusCode, 201);
    const invId = invCreated.json().investment.id as string;

    const invPatchB = await app.inject({
      method: 'PATCH',
      url: `/finance/investments/${invId}`,
      remoteAddress: ip,
      headers: headersB,
      payload: { current_cents: 110000 },
    });
    assert.equal(invPatchB.statusCode, 404);

    const invDelB = await app.inject({
      method: 'DELETE',
      url: `/finance/investments/${invId}`,
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(invDelB.statusCode, 404);

    // 6. Accent color validation & persistence
    const badAccent = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      remoteAddress: ip,
      headers: headersA,
      payload: { accent_color: 'neon-pink' },
    });
    assert.equal(badAccent.statusCode, 400);

    const goodAccent = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      remoteAddress: ip,
      headers: headersA,
      payload: { accent_color: 'emerald' },
    });
    assert.equal(goodAccent.statusCode, 200);
    assert.equal(goodAccent.json().preferences.accent_color, 'emerald');
  });

  it('applies starter templates idempotently with CSRF and strict user_id isolation', async () => {
    const ip = '127.0.0.15';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // Catalog requires auth and returns 3 starter templates
    const catalog = await app.inject({
      method: 'GET',
      url: '/templates',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(catalog.statusCode, 200);
    assert.equal(catalog.json().templates.length, 3);

    // Missing CSRF -> 403
    const noCsrf = await app.inject({
      method: 'POST',
      url: '/templates/habits-starter/apply',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(noCsrf.statusCode, 403);

    // Unknown template -> 404
    const unknown = await app.inject({
      method: 'POST',
      url: '/templates/non-existent/apply',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(unknown.statusCode, 404);

    // Apply all 3 templates for User A, then re-apply to prove strict idempotency
    for (const templateId of [
      'habits-starter',
      'finance-limits-starter',
      'meals-starter',
    ]) {
      const first = await app.inject({
        method: 'POST',
        url: `/templates/${templateId}/apply`,
        remoteAddress: ip,
        headers: headersA,
      });
      assert.equal(first.statusCode, 200);
      assert.ok(first.json().createdCount > 0);

      const second = await app.inject({
        method: 'POST',
        url: `/templates/${templateId}/apply`,
        remoteAddress: ip,
        headers: headersA,
      });
      assert.equal(second.statusCode, 200);
      assert.equal(second.json().createdCount, 0);
      assert.ok(second.json().skippedCount > 0);
    }

    // User B remains strictly isolated (0 limits, 0 meals)
    const limitsB = await app.inject({
      method: 'GET',
      url: '/finance/limits',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(limitsB.statusCode, 200);
    assert.equal(limitsB.json().limits.length, 0);

    const mealsB = await app.inject({
      method: 'GET',
      url: '/meals',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(mealsB.statusCode, 200);
    assert.equal(mealsB.json().meals.length, 0);
  });

  it('isolates recurrences and reminders, enforces CSRF and generates occurrences idempotently', async () => {
    setTestOutboxCapture(true);
    clearTestOutbox();
    const ip = '127.0.0.16';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // Missing CSRF -> 403
    const noCsrf = await app.inject({
      method: 'POST',
      url: '/recurrences',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        kind: 'finance_expense',
        title: 'Aluguel',
        category: 'Moradia',
        amount_cents: 150000,
        frequency: 'monthly',
        day_of_month: 31,
        start_date: '2026-01-01',
      },
    });
    assert.equal(noCsrf.statusCode, 403);

    // User B cannot attach User A's shopping_list_id -> 404
    const foreignListRec = await app.inject({
      method: 'POST',
      url: '/recurrences',
      remoteAddress: ip,
      headers: headersB,
      payload: {
        kind: 'shopping_item',
        title: 'Café',
        category: 'Mercearia',
        quantity: '1 pct',
        shopping_list_id: shoppingListIdA,
        frequency: 'monthly',
        day_of_month: 10,
        start_date: '2026-01-01',
      },
    });
    assert.equal(foreignListRec.statusCode, 404);

    // User A creates 1 monthly finance_expense + 1 monthly shopping_item recurrence
    const finRec = await app.inject({
      method: 'POST',
      url: '/recurrences',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'finance_expense',
        title: 'Aluguel Fixo',
        category: 'Moradia',
        amount_cents: 180000,
        frequency: 'monthly',
        day_of_month: 31,
        start_date: '2026-01-01',
      },
    });
    assert.equal(finRec.statusCode, 201);
    const finRecId = finRec.json().recurrence.id as string;

    const shopRec = await app.inject({
      method: 'POST',
      url: '/recurrences',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'shopping_item',
        title: 'Café Recorrente',
        category: 'Mercearia',
        quantity: '2 pct',
        shopping_list_id: shoppingListIdA,
        frequency: 'monthly',
        day_of_month: 15,
        start_date: '2026-01-01',
      },
    });
    assert.equal(shopRec.statusCode, 201);

    // User B cannot PATCH or DELETE User A's recurrence -> 404
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/recurrences/${finRecId}`,
          remoteAddress: ip,
          headers: headersB,
          payload: { active: false },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/recurrences/${finRecId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // Generate for 2026-02 (1st run creates 1 transaction + 1 shopping item)
    const gen1 = await app.inject({
      method: 'POST',
      url: '/recurrences/generate',
      remoteAddress: ip,
      headers: headersA,
      payload: { month: '2026-02' },
    });
    assert.equal(gen1.statusCode, 200);
    assert.equal(gen1.json().createdTransactions, 1);
    assert.equal(gen1.json().createdShoppingItems, 1);
    assert.equal(gen1.json().skippedCount, 0);

    // Generate again for 2026-02 -> strict idempotency (0 created, 2 skipped)
    const gen2 = await app.inject({
      method: 'POST',
      url: '/recurrences/generate',
      remoteAddress: ip,
      headers: headersA,
      payload: { month: '2026-02' },
    });
    assert.equal(gen2.statusCode, 200);
    assert.equal(gen2.json().createdTransactions, 0);
    assert.equal(gen2.json().createdShoppingItems, 0);
    assert.equal(gen2.json().skippedCount, 2);

    // Reminders: CSRF, CRUD, optional email via mail.service, cross-user 404
    const remNoCsrf = await app.inject({
      method: 'POST',
      url: '/reminders',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        module: 'finances',
        title: 'Conferir fatura',
        remind_date: '2026-06-10',
        remind_time: '09:30',
        channel: 'email',
      },
    });
    assert.equal(remNoCsrf.statusCode, 403);

    const remCreated = await app.inject({
      method: 'POST',
      url: '/reminders',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        module: 'finances',
        title: 'Conferir fatura',
        remind_date: '2026-06-10',
        remind_time: '09:30',
        channel: 'email',
      },
    });
    assert.equal(remCreated.statusCode, 201);
    const remId = remCreated.json().reminder.id as string;

    // Cross-user PATCH/DELETE/send-email -> 404
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/reminders/${remId}`,
          remoteAddress: ip,
          headers: headersB,
          payload: { status: 'done' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/reminders/${remId}/send-email`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // User A sends optional reminder email -> captured in testOutbox & stamps email_sent_at
    const sentEmail = await app.inject({
      method: 'POST',
      url: `/reminders/${remId}/send-email`,
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(sentEmail.statusCode, 200);
    assert.ok(sentEmail.json().reminder.email_sent_at);
    assert.equal(getTestOutbox().length, 1);
    assert.match(getTestOutbox()[0].subject, /Conferir fatura/);
  });

  it('isolates finance categorization rules, CSV/OFX import deduplication and period reports', async () => {
    const ip = '127.0.0.17';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // Missing CSRF on rule creation -> 403
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/finance/rules',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { pattern: 'padaria', category: 'Alimentação' },
        })
      ).statusCode,
      403
    );

    // User A creates categorization rule
    const ruleRes = await app.inject({
      method: 'POST',
      url: '/finance/rules',
      remoteAddress: ip,
      headers: headersA,
      payload: { pattern: 'padaria', direction: 'expense', category: 'Alimentação' },
    });
    assert.equal(ruleRes.statusCode, 201);
    const ruleId = ruleRes.json().rule.id as string;

    // Cross-user PATCH/DELETE on rule -> 404
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/finance/rules/${ruleId}`,
          remoteAddress: ip,
          headers: headersB,
          payload: { category: 'Lazer' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/finance/rules/${ruleId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // Preview CSV with rule match
    const csvContent = 'Data;Descrição;Valor\n2026-07-10;Padaria Pão Quente;-24,50\n';
    const preview1 = await app.inject({
      method: 'POST',
      url: '/finance/import/preview',
      remoteAddress: ip,
      headers: headersA,
      payload: { format: 'csv', content: csvContent },
    });
    assert.equal(preview1.statusCode, 200);
    assert.equal(preview1.json().preview.readyCount, 1);
    assert.equal(preview1.json().preview.items[0].category, 'Alimentação');
    assert.equal(preview1.json().preview.items[0].amount_cents, 2450);

    // Commit 1st time -> imports 1
    const itemToCommit = preview1.json().preview.items[0];
    const commit1 = await app.inject({
      method: 'POST',
      url: '/finance/import/commit',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        items: [
          {
            occurred_at: itemToCommit.occurred_at,
            type: itemToCommit.type,
            description: itemToCommit.description,
            amount_cents: itemToCommit.amount_cents,
            category: itemToCommit.category,
            dedup_hash: itemToCommit.dedup_hash,
          },
        ],
      },
    });
    assert.equal(commit1.statusCode, 201);
    assert.equal(commit1.json().importedCount, 1);
    assert.equal(commit1.json().skippedDuplicates, 0);

    // Re-preview same CSV -> flagged as duplicate
    const preview2 = await app.inject({
      method: 'POST',
      url: '/finance/import/preview',
      remoteAddress: ip,
      headers: headersA,
      payload: { format: 'csv', content: csvContent },
    });
    assert.equal(preview2.statusCode, 200);
    assert.equal(preview2.json().preview.readyCount, 0);
    assert.equal(preview2.json().preview.duplicateCount, 1);

    // Re-commit same item -> strict DB-level deduplication (0 imported, 1 skipped)
    const commit2 = await app.inject({
      method: 'POST',
      url: '/finance/import/commit',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        items: [
          {
            occurred_at: itemToCommit.occurred_at,
            type: itemToCommit.type,
            description: itemToCommit.description,
            amount_cents: itemToCommit.amount_cents,
            category: itemToCommit.category,
            dedup_hash: itemToCommit.dedup_hash,
          },
        ],
      },
    });
    assert.equal(commit2.statusCode, 201);
    assert.equal(commit2.json().importedCount, 0);
    assert.equal(commit2.json().skippedDuplicates, 1);

    // Period report (JSON & CSV) strictly scoped by user_id
    const reportA = await app.inject({
      method: 'GET',
      url: '/finance/report?from=2026-07-01&to=2026-07-31&format=json',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(reportA.statusCode, 200);
    assert.equal(reportA.json().report.expense_cents, 2450);

    const reportCsvA = await app.inject({
      method: 'GET',
      url: '/finance/report?from=2026-07-01&to=2026-07-31&format=csv',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(reportCsvA.statusCode, 200);
    assert.match(reportCsvA.body, /Padaria Pão Quente/);

    const reportB = await app.inject({
      method: 'GET',
      url: '/finance/report?from=2026-07-01&to=2026-07-31&format=json',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(reportB.statusCode, 200);
    assert.equal(reportB.json().report.transaction_count, 0);
  });

  it('persists V2 profile preferences (avatar, visible_modules, focuses) and Finance Vault PIN with CSRF and isolation', async () => {
    const ip = '127.0.0.18';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // Invalid avatar URL (non-data URL) -> 400
    const badAvatar = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      remoteAddress: ip,
      headers: headersA,
      payload: { avatar_url: 'https://example.com/avatar.png' },
    });
    assert.equal(badAvatar.statusCode, 400);

    // Valid avatar data URL, visible_modules and multiple focuses
    const sampleDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    const prefUpdate = await app.inject({
      method: 'PATCH',
      url: '/me/preferences',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        avatar_url: sampleDataUrl,
        visible_modules: ['habits', 'finances', 'shopping'],
        onboarding_focuses: ['finances', 'habits'],
      },
    });
    assert.equal(prefUpdate.statusCode, 200);
    const updatedPrefs = prefUpdate.json().preferences;
    assert.equal(updatedPrefs.avatar_url, sampleDataUrl);
    assert.deepEqual(updatedPrefs.visible_modules, ['habits', 'finances', 'shopping']);
    assert.deepEqual(updatedPrefs.onboarding_focuses, ['finances', 'habits']);
    assert.equal(updatedPrefs.onboarding_focus, 'finances');
    assert.equal(updatedPrefs.finance_vault_enabled, false);
    assert.equal('finance_pin_hash' in updatedPrefs, false);

    // Finance Vault: missing CSRF -> 403
    const vaultNoCsrf = await app.inject({
      method: 'PUT',
      url: '/me/finance-vault',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { pin: '1234' },
    });
    assert.equal(vaultNoCsrf.statusCode, 403);

    // Set PIN for User A -> 200
    const vaultSet = await app.inject({
      method: 'PUT',
      url: '/me/finance-vault',
      remoteAddress: ip,
      headers: headersA,
      payload: { pin: '2468' },
    });
    assert.equal(vaultSet.statusCode, 200);
    assert.equal(vaultSet.json().preferences.finance_vault_enabled, true);
    assert.equal('finance_pin_hash' in vaultSet.json().preferences, false);

    // Verify wrong PIN -> 401
    const verifyWrong = await app.inject({
      method: 'POST',
      url: '/me/finance-vault/verify',
      remoteAddress: ip,
      headers: headersA,
      payload: { pin: '9999' },
    });
    assert.equal(verifyWrong.statusCode, 401);

    // Verify correct PIN -> 200
    const verifyOk = await app.inject({
      method: 'POST',
      url: '/me/finance-vault/verify',
      remoteAddress: ip,
      headers: headersA,
      payload: { pin: '2468' },
    });
    assert.equal(verifyOk.statusCode, 200);
    assert.equal(verifyOk.json().unlocked, true);

    // User B stays isolated (vault disabled, no avatar)
    const prefsB = await app.inject({
      method: 'GET',
      url: '/me/preferences',
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(prefsB.statusCode, 200);
    assert.equal(prefsB.json().preferences.finance_vault_enabled, false);
    assert.equal(prefsB.json().preferences.avatar_url, null);

    // Disable with wrong PIN -> 401
    const disableWrong = await app.inject({
      method: 'DELETE',
      url: '/me/finance-vault',
      remoteAddress: ip,
      headers: headersA,
      payload: { pin: '0000' },
    });
    assert.equal(disableWrong.statusCode, 401);

    // Disable with correct PIN -> 200
    const disableOk = await app.inject({
      method: 'DELETE',
      url: '/me/finance-vault',
      remoteAddress: ip,
      headers: headersA,
      payload: { pin: '2468' },
    });
    assert.equal(disableOk.statusCode, 200);
    assert.equal(disableOk.json().preferences.finance_vault_enabled, false);
  });

  it('supports V3 task status/tag, bills receivable + cashflow projection, sleep tracking and workout/meal images with isolation', async () => {
    const ip = '127.0.0.19';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // 1. Task with status & tag
    const taskCreated = await app.inject({
      method: 'POST',
      url: '/focus/urgencies',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        title: 'Revisar planejamento',
        priority: 'medium',
        status: 'in_progress',
        tag: 'trabalho',
        due_date: '2026-08-15',
      },
    });
    assert.equal(taskCreated.statusCode, 201);
    const task = taskCreated.json().urgency;
    assert.equal(task.status, 'in_progress');
    assert.equal(task.tag, 'trabalho');
    assert.equal(task.completed_at, null);

    // Move to done -> sets completed_at
    const taskDone = await app.inject({
      method: 'PATCH',
      url: `/focus/urgencies/${task.id}`,
      remoteAddress: ip,
      headers: headersA,
      payload: { status: 'done' },
    });
    assert.equal(taskDone.statusCode, 200);
    assert.equal(taskDone.json().urgency.status, 'done');
    assert.ok(taskDone.json().urgency.completed_at);

    // Delete test task to keep export counts predictable
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/focus/urgencies/${task.id}`,
          remoteAddress: ip,
          headers: headersA,
        })
      ).statusCode,
      204
    );

    // 2. Receivable bill & cashflow projection (use dynamic next month so test is date-independent)
    const nowDate = new Date();
    const nextMonthDate = new Date(
      Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() + 1, 15)
    );
    const nextMonthDueDate = `${nextMonthDate.getUTCFullYear()}-${String(
      nextMonthDate.getUTCMonth() + 1
    ).padStart(2, '0')}-15`;

    const recBill = await app.inject({
      method: 'POST',
      url: '/finance/bills',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'receivable',
        title: 'Projeto cliente',
        category: 'Freelance',
        amount_cents: 250000,
        due_date: nextMonthDueDate,
      },
    });
    assert.equal(recBill.statusCode, 201);
    assert.equal(recBill.json().bill.kind, 'receivable');
    const recBillId = recBill.json().bill.id as string;

    const projA = await app.inject({
      method: 'GET',
      url: '/finance/cashflow-projection?months=3',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(projA.statusCode, 200);
    assert.equal(projA.json().projection.months.length, 3);
    assert.equal(
      projA.json().projection.months[0].scheduled_bills_receivable_cents,
      250000
    );

    const projB = await app.inject({
      method: 'GET',
      url: '/finance/cashflow-projection?months=3',
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(projB.statusCode, 200);
    assert.equal(projB.json().projection.months[0].scheduled_bills_receivable_cents, 0);

    // Clean up extra bill
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/finance/bills/${recBillId}`,
          remoteAddress: ip,
          headers: headersA,
        })
      ).statusCode,
      204
    );

    // 3. Sleep tracking (CSRF + isolation)
    const sleepNoCsrf = await app.inject({
      method: 'PUT',
      url: '/wellness/sleep/2026-06-15',
      remoteAddress: ip,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { sleep_minutes: 450, sleep_goal_minutes: 480 },
    });
    assert.equal(sleepNoCsrf.statusCode, 403);

    const sleepOk = await app.inject({
      method: 'PUT',
      url: '/wellness/sleep/2026-06-15',
      remoteAddress: ip,
      headers: headersA,
      payload: { sleep_minutes: 450, sleep_goal_minutes: 480 },
    });
    assert.equal(sleepOk.statusCode, 200);
    assert.equal(sleepOk.json().log.sleep_minutes, 450);
    assert.equal(sleepOk.json().log.sleep_goal_minutes, 480);

    const sleepListB = await app.inject({
      method: 'GET',
      url: '/wellness/sleep?days=7',
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(sleepListB.statusCode, 200);
    assert.equal(sleepListB.json().logs.length, 0);

    // 4. Illustrative image validation on workout & meal
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    const badWorkoutImg = await app.inject({
      method: 'POST',
      url: '/wellness/workouts',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        performed_date: '2026-06-15',
        exercise: 'Remada',
        sets: 3,
        reps: 10,
        image_url: 'https://evil.example/img.png',
      },
    });
    assert.equal(badWorkoutImg.statusCode, 400);

    const goodWorkoutImg = await app.inject({
      method: 'POST',
      url: '/wellness/workouts',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        performed_date: '2026-06-15',
        exercise: 'Remada',
        sets: 3,
        reps: 10,
        image_url: sampleImg,
      },
    });
    assert.equal(goodWorkoutImg.statusCode, 201);
    assert.equal(goodWorkoutImg.json().workout.image_url, sampleImg);
    const extraWorkoutId = goodWorkoutImg.json().workout.id as string;
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/wellness/workouts/${extraWorkoutId}`,
          remoteAddress: ip,
          headers: headersA,
        })
      ).statusCode,
      204
    );

    const goodMealImg = await app.inject({
      method: 'PUT',
      url: '/meals/1/breakfast',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        title: 'Ovos e frutas',
        image_url: sampleImg,
      },
    });
    assert.equal(goodMealImg.statusCode, 200);
    assert.equal(goodMealImg.json().meal.image_url, sampleImg);
  });

  it('isolates V4 media (movies/games), languages, spirituality, Spotify status and News/Trends with CSRF', async () => {
    const ip = '127.0.0.20';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';

    // 1. Media: CSRF 403, invalid cover 400, CRUD, cross-user 404
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/media',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { kind: 'movie', title: 'Interestelar' },
        })
      ).statusCode,
      403
    );

    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/media',
          remoteAddress: ip,
          headers: headersA,
          payload: {
            kind: 'movie',
            title: 'Interestelar',
            cover_image_url: 'https://evil.example/poster.jpg',
          },
        })
      ).statusCode,
      400
    );

    const movieRes = await app.inject({
      method: 'POST',
      url: '/media',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'movie',
        title: 'Interestelar',
        subtitle: 'Christopher Nolan',
        progress_current: 60,
        progress_total: 169,
        progress_unit: 'min',
        rating: 5,
        cover_image_url: sampleImg,
      },
    });
    assert.equal(movieRes.statusCode, 201);
    const movieId = movieRes.json().item.id as string;

    const gameRes = await app.inject({
      method: 'POST',
      url: '/media',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        kind: 'game',
        title: 'Zelda TOTK',
        subtitle: 'Switch',
        progress_current: 40,
        progress_total: 100,
        progress_unit: '%',
      },
    });
    assert.equal(gameRes.statusCode, 201);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/media/${movieId}`,
          remoteAddress: ip,
          headers: headersB,
          payload: { status: 'completed' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/media/${movieId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // 2. Languages: profile + entry + cross-user profile_id 404
    const langProfile = await app.inject({
      method: 'POST',
      url: '/languages/profiles',
      remoteAddress: ip,
      headers: headersA,
      payload: { language_name: 'Inglês', level: 'B1', daily_goal_minutes: 30 },
    });
    assert.equal(langProfile.statusCode, 201);
    const profileIdA = langProfile.json().profile.id as string;

    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/languages/entries',
          remoteAddress: ip,
          headers: headersB,
          payload: {
            profile_id: profileIdA,
            kind: 'practice',
            entry_date: '2026-06-15',
            minutes: 20,
          },
        })
      ).statusCode,
      404
    );

    const langEntry = await app.inject({
      method: 'POST',
      url: '/languages/entries',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        profile_id: profileIdA,
        kind: 'vocab',
        entry_date: '2026-06-15',
        term: 'resilience',
        translation: 'resiliência',
      },
    });
    assert.equal(langEntry.statusCode, 201);

    // 3. Spirituality: settings, daily passage, history entry + cross-user 404
    const spSet = await app.inject({
      method: 'PUT',
      url: '/spirituality/settings',
      remoteAddress: ip,
      headers: headersA,
      payload: { tradition: 'stoic' },
    });
    assert.equal(spSet.statusCode, 200);
    assert.equal(spSet.json().settings.tradition, 'stoic');

    const spDaily = await app.inject({
      method: 'GET',
      url: '/spirituality/daily?date=2026-06-15',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(spDaily.statusCode, 200);
    assert.equal(spDaily.json().daily.tradition, 'stoic');
    assert.ok(spDaily.json().daily.passage.length > 10);

    const spEntry = await app.inject({
      method: 'POST',
      url: '/spirituality/entries',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        entry_date: '2026-06-15',
        reference: spDaily.json().daily.reference,
        passage: spDaily.json().daily.passage,
        reflection: 'Focar no que posso controlar hoje.',
      },
    });
    assert.equal(spEntry.statusCode, 201);
    const spEntryId = spEntry.json().entry.id as string;

    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/spirituality/entries/${spEntryId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // 4. Spotify status fallback & News/Trends preferences + feed
    const spStatus = await app.inject({
      method: 'GET',
      url: '/integrations/spotify/status',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(spStatus.statusCode, 200);
    assert.equal(spStatus.json().spotify.connected, false);
    assert.ok(spStatus.json().spotify.fallback_message);

    const newsPrefs = await app.inject({
      method: 'PUT',
      url: '/integrations/news/preferences',
      remoteAddress: ip,
      headers: headersA,
      payload: { topics: ['tecnologia', 'ciencia'] },
    });
    assert.equal(newsPrefs.statusCode, 200);
    assert.deepEqual(newsPrefs.json().topics, ['tecnologia', 'ciencia']);

    const newsFeed = await app.inject({
      method: 'GET',
      url: '/integrations/news',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(newsFeed.statusCode, 200);
    assert.deepEqual(newsFeed.json().feed.topics, ['tecnologia', 'ciencia']);
    assert.ok(newsFeed.json().feed.articles.length >= 1);
    assert.ok(newsFeed.json().feed.trends.length >= 1);
  });

  it('enforces V5 workspace permissions, outsider isolation, Finance Vault privacy and cascades', async () => {
    const ip = '127.0.0.21';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // Register outsider User C (cleaned up at end of test)
    const emailC = `user-c-${randomUUID()}@example.com`;
    const userBEmailRes = await pool.query<{ email: string }>(
      `SELECT email FROM users WHERE id = $1`,
      [userIdB]
    );
    const emailB = userBEmailRes.rows[0].email;
    const regC = await app.inject({
      method: 'POST',
      url: '/auth/register',
      remoteAddress: ip,
      payload: { name: 'User C', email: emailC, password: 'password123' },
    });
    assert.equal(regC.statusCode, 201);
    const tokenC = regC.json().token as string;
    const headersC = {
      authorization: `Bearer ${tokenC}`,
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    };

    // 1. CSRF check on workspace creation -> 403
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/workspaces',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { name: 'Casa A', plan_tier: 'couple' },
        })
      ).statusCode,
      403
    );

    // 2. User A creates a Couple workspace (max 2 members)
    const wsRes = await app.inject({
      method: 'POST',
      url: '/workspaces',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        name: 'Casa A',
        plan_tier: 'couple',
        shared_modules: ['shopping', 'finances'],
      },
    });
    assert.equal(wsRes.statusCode, 201);
    const wsId = wsRes.json().workspace.id as string;

    // User A invites User B
    const invRes = await app.inject({
      method: 'POST',
      url: `/workspaces/${wsId}/invites`,
      remoteAddress: ip,
      headers: headersA,
      payload: { email: emailB },
    });
    assert.equal(invRes.statusCode, 201);
    const inviteId = invRes.json().invite.id as string;

    // 3. Outsider User C cannot inspect shared-overview, accept B's invite, or mutate modules
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: `/workspaces/${wsId}/shared-overview`,
          remoteAddress: ip,
          headers: headersC,
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/workspaces/invites/${inviteId}/accept`,
          remoteAddress: ip,
          headers: headersC,
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/workspaces/${wsId}/modules`,
          remoteAddress: ip,
          headers: headersC,
          payload: { shared_modules: ['shopping'] },
        })
      ).statusCode,
      404
    );

    // 4. User B accepts invite and becomes member
    const acceptB = await app.inject({
      method: 'POST',
      url: `/workspaces/invites/${inviteId}/accept`,
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(acceptB.statusCode, 200);

    // Non-owner User B cannot change shared_modules, send invites or delete workspace -> 403
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/workspaces/${wsId}/modules`,
          remoteAddress: ip,
          headers: headersB,
          payload: { shared_modules: ['shopping'] },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/workspaces/${wsId}/invites`,
          remoteAddress: ip,
          headers: headersB,
          payload: { email: `other-${randomUUID()}@coreplanner.test` },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/workspaces/${wsId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      403
    );

    // Outsider User C cannot mutate modules, invite or remove members from wsId -> 404
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/workspaces/${wsId}/modules`,
          remoteAddress: ip,
          headers: headersC,
          payload: { shared_modules: ['shopping'] },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/workspaces/${wsId}/invites`,
          remoteAddress: ip,
          headers: headersC,
          payload: { email: `hijack-${randomUUID()}@coreplanner.test` },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/workspaces/${wsId}/members/${userIdB}`,
          remoteAddress: ip,
          headers: headersC,
        })
      ).statusCode,
      404
    );

    // 5. Finance Vault privacy: User A enables PIN -> User B sees finance_vault_protected=true and NO transaction count
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: '/me/finance-vault',
          remoteAddress: ip,
          headers: headersA,
          payload: { pin: '5678' },
        })
      ).statusCode,
      200
    );

    const overviewB = await app.inject({
      method: 'GET',
      url: `/workspaces/${wsId}/shared-overview`,
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(overviewB.statusCode, 200);
    const memberAStats = overviewB
      .json()
      .overview.members.find((m: { user_id: string }) => m.user_id === userIdA);
    assert.equal(memberAStats.finance_vault_protected, true);
    assert.equal(memberAStats.finance_transactions_count, undefined);

    // Disable User A's vault PIN and delete outsider User C cleanly
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: '/me/finance-vault',
          remoteAddress: ip,
          headers: headersA,
          payload: { pin: '5678' },
        })
      ).statusCode,
      200
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: '/me',
          remoteAddress: ip,
          headers: headersC,
          payload: { password: 'password123' },
        })
      ).statusCode,
      204
    );
  });

  it('isolates life goals linked to habits/books, subtasks and dream board with CSRF and boundary validation', async () => {
    const ip = '127.0.0.22';
    const headersA = {
      authorization: `Bearer ${tokenA}`,
      'x-requested-with': 'CorePlanner',
    };
    const headersB = {
      authorization: `Bearer ${tokenB}`,
      'x-requested-with': 'CorePlanner',
    };

    // CSRF required on mutations
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/life-goals',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { title: 'Sem CSRF' },
        })
      ).statusCode,
      403
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/dream-board',
          remoteAddress: ip,
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { title: 'Sem CSRF' },
        })
      ).statusCode,
      403
    );

    // Boundary validation (invalid target_count, invalid calendar date, unsafe image_url)
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/life-goals',
          remoteAddress: ip,
          headers: headersA,
          payload: { title: 'Meta inválida', target_count: 0 },
        })
      ).statusCode,
      400
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/life-goals',
          remoteAddress: ip,
          headers: headersA,
          payload: { title: 'Data impossível', target_date: '2026-02-30' },
        })
      ).statusCode,
      400
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/dream-board',
          remoteAddress: ip,
          headers: headersA,
          payload: { title: 'XSS', image_url: 'javascript:alert(1)' },
        })
      ).statusCode,
      400
    );

    // User B cannot link User A's habit or book -> 404
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/life-goals',
          remoteAddress: ip,
          headers: headersB,
          payload: { title: 'Hijack habit', linked_habit_id: habitIdA },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/personal/life-goals',
          remoteAddress: ip,
          headers: headersB,
          payload: { title: 'Hijack book', linked_book_id: bookIdA },
        })
      ).statusCode,
      404
    );

    // User A creates life goal linked to own habit + book + subtasks
    const createdGoal = await app.inject({
      method: 'POST',
      url: '/personal/life-goals',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        title: 'Consolidar leitura e rotina',
        category: 'leitura',
        linked_habit_id: habitIdA,
        linked_book_id: bookIdA,
        target_count: 2,
        target_date: '2026-12-31',
      },
    });
    assert.equal(createdGoal.statusCode, 201);
    const goalId = createdGoal.json().goal.id as string;
    assert.equal(createdGoal.json().goal.linked_habit_id, habitIdA);
    assert.equal(createdGoal.json().goal.linked_book_id, bookIdA);

    // Add 2 subtasks and complete 1
    const sub1 = await app.inject({
      method: 'POST',
      url: `/personal/life-goals/${goalId}/subtasks`,
      remoteAddress: ip,
      headers: headersA,
      payload: { title: 'Escolher próximo livro' },
    });
    assert.equal(sub1.statusCode, 201);
    const sub1Id = sub1.json().subtask.id as string;

    const sub2 = await app.inject({
      method: 'POST',
      url: `/personal/life-goals/${goalId}/subtasks`,
      remoteAddress: ip,
      headers: headersA,
      payload: { title: 'Fazer resumo final' },
    });
    assert.equal(sub2.statusCode, 201);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/personal/life-goals/subtasks/${sub1Id}`,
          remoteAddress: ip,
          headers: headersA,
          payload: { completed: true },
        })
      ).statusCode,
      200
    );

    const listA = await app.inject({
      method: 'GET',
      url: '/personal/life-goals',
      remoteAddress: ip,
      headers: headersA,
    });
    assert.equal(listA.statusCode, 200);
    const goalA = listA.json().goals.find((g: { id: string }) => g.id === goalId);
    assert.ok(goalA);
    assert.equal(goalA.subtasks.length, 2);
    assert.ok(goalA.progress_pct > 0);

    // User B sees 0 goals and cannot mutate User A's goal or subtask -> 404
    const listB = await app.inject({
      method: 'GET',
      url: '/personal/life-goals',
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(listB.statusCode, 200);
    assert.equal(listB.json().goals.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/personal/life-goals/${goalId}`,
          remoteAddress: ip,
          headers: headersB,
          payload: { status: 'completed' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/personal/life-goals/${goalId}/subtasks`,
          remoteAddress: ip,
          headers: headersB,
          payload: { title: 'Hijack' },
        })
      ).statusCode,
      404
    );
    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/personal/life-goals/subtasks/${sub1Id}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );

    // Dream board create + isolation
    const dreamA = await app.inject({
      method: 'POST',
      url: '/personal/dream-board',
      remoteAddress: ip,
      headers: headersA,
      payload: {
        title: 'Viagem para o Japão',
        category: 'viagem',
        target_year: 2028,
        note: 'Roteiro cultural em Tóquio e Quioto.',
      },
    });
    assert.equal(dreamA.statusCode, 201);
    const dreamId = dreamA.json().item.id as string;

    const dreamListB = await app.inject({
      method: 'GET',
      url: '/personal/dream-board',
      remoteAddress: ip,
      headers: headersB,
    });
    assert.equal(dreamListB.statusCode, 200);
    assert.equal(dreamListB.json().items.length, 0);

    assert.equal(
      (
        await app.inject({
          method: 'DELETE',
          url: `/personal/dream-board/${dreamId}`,
          remoteAddress: ip,
          headers: headersB,
        })
      ).statusCode,
      404
    );
  });

  it('scopes GET /me/export per user and cascades DELETE /me without affecting other users', async () => {
    // Create one record for User B to confirm User A's deletion does not affect User B
    const habitB = await app.inject({
      method: 'POST',
      url: '/habits',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { title: 'Meditar', days_mask: 127, color: 'emerald' },
    });
    assert.equal(habitB.statusCode, 201);

    const exportA = await app.inject({
      method: 'GET',
      url: '/me/export',
      remoteAddress: '127.0.0.12',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(exportA.statusCode, 200);
    const dataA = exportA.json().data;
    assert.equal(exportA.json().user.id, userIdA);
    assert.equal(dataA.habits.length, 5);
    assert.equal(dataA.habit_logs.length, 1);
    assert.equal(dataA.focus_sessions.length, 1);
    assert.equal(dataA.urgent_tasks.length, 1);
    assert.equal(dataA.daily_checkins.length, 1);
    assert.equal(dataA.finances.length, 6);
    assert.ok(dataA.finance_category_limits.length >= 4);
    assert.equal(dataA.finance_goals.length, 2);
    assert.ok(dataA.finance_goal_entries.length >= 2);
    assert.equal(dataA.finance_bills.length, 1);
    assert.equal(dataA.finance_investments.length, 1);
    assert.equal(dataA.shopping_lists.length, 1);
    assert.equal(dataA.shopping_items.length, 2);
    assert.equal(dataA.books.length, 1);
    assert.equal(dataA.book_quotes.length, 1);
    assert.equal(dataA.meal_entries.length, 7);
    assert.equal(dataA.workout_logs.length, 1);
    assert.equal(dataA.fasting_sessions.length, 1);
    assert.equal(dataA.daily_health_logs.length, 2);
    assert.equal(dataA.medication_items.length, 1);
    assert.equal(dataA.medication_logs.length, 1);
    assert.equal(dataA.personal_notes.length, 2);
    assert.equal(dataA.recurrence_rules.length, 2);
    assert.equal(dataA.recurrence_occurrences.length, 2);
    assert.equal(dataA.reminders.length, 1);
    assert.equal(dataA.finance_categorization_rules.length, 1);

    const exportB = await app.inject({
      method: 'GET',
      url: '/me/export',
      remoteAddress: '127.0.0.12',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(exportB.statusCode, 200);
    const dataB = exportB.json().data;
    assert.equal(exportB.json().user.id, userIdB);
    assert.equal(dataB.habits.length, 1);
    assert.equal(dataB.habits[0].title, 'Meditar');
    assert.equal(dataB.focus_sessions.length, 0);
    assert.equal(dataB.urgent_tasks.length, 0);
    assert.equal(dataB.daily_checkins.length, 0);
    assert.equal(dataB.finances.length, 0);
    assert.equal(dataB.finance_category_limits.length, 0);
    assert.equal(dataB.finance_goals.length, 0);
    assert.equal(dataB.finance_goal_entries.length, 0);
    assert.equal(dataB.finance_bills.length, 0);
    assert.equal(dataB.finance_investments.length, 0);
    assert.equal(dataB.shopping_lists.length, 0);
    assert.equal(dataB.books.length, 0);
    assert.equal(dataB.book_quotes.length, 0);
    assert.equal(dataB.meal_entries.length, 0);
    assert.equal(dataB.workout_logs.length, 0);
    assert.equal(dataB.fasting_sessions.length, 0);
    assert.equal(dataB.daily_health_logs.length, 0);
    assert.equal(dataB.medication_items.length, 0);
    assert.equal(dataB.medication_logs.length, 0);
    assert.equal(dataB.personal_notes.length, 0);
    assert.equal(dataB.recurrence_rules.length, 0);
    assert.equal(dataB.recurrence_occurrences.length, 0);
    assert.equal(dataB.reminders.length, 0);
    assert.equal(dataB.finance_categorization_rules.length, 0);

    // Delete User A -> cascades all User A data
    const delA = await app.inject({
      method: 'DELETE',
      url: '/me',
      remoteAddress: '127.0.0.12',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { password: 'password123' },
    });
    assert.equal(delA.statusCode, 204);

    for (const table of [
      'habits',
      'habit_logs',
      'focus_sessions',
      'urgent_tasks',
      'daily_checkins',
      'transactions',
      'finance_category_limits',
      'finance_goals',
      'finance_goal_entries',
      'finance_bills',
      'finance_investments',
      'shopping_lists',
      'shopping_items',
      'books',
      'book_quotes',
      'meal_entries',
      'workout_logs',
      'fasting_sessions',
      'daily_health_logs',
      'medication_items',
      'medication_logs',
      'personal_notes',
      'recurrence_rules',
      'recurrence_occurrences',
      'reminders',
      'finance_categorization_rules',
      'media_items',
      'language_profiles',
      'language_entries',
      'spirituality_settings',
      'spirituality_entries',
      'spotify_connections',
      'news_preferences',
      'workspace_members',
      'life_goals',
      'life_goal_subtasks',
      'dream_board_items',
      'refresh_tokens',
    ]) {
      const res = await pool.query<{ c: number }>(
        `SELECT COUNT(*)::int AS c FROM ${table} WHERE user_id = $1`,
        [userIdA]
      );
      assert.equal(
        res.rows[0].c,
        0,
        `Expected 0 rows left in ${table} for deleted User A`
      );
    }

    // User B remains intact
    const habitsBAfter = await app.inject({
      method: 'GET',
      url: '/habits',
      remoteAddress: '127.0.0.12',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(habitsBAfter.statusCode, 200);
    assert.equal(habitsBAfter.json().habits.length, 1);
  });
});
