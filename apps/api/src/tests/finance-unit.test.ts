import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import type { FinanceCategoryLimit } from '@core-planner/shared-types';
import { pool } from '../db/pool.js';
import { computeOccurrenceDatesInRange } from '../modules/automation/automation.service.js';
import {
  formatReportCsv,
  matchCategorizationRule,
  parseCsvStatement,
  parseOfxStatement,
  parseSignedMonetaryToCents,
} from '../modules/finance/finance-import.parser.js';
import {
  addMonthsClamped,
  splitInstallmentCents,
  toSafeCents,
} from '../modules/finance/finance.repository.js';
import {
  createFinanceGoalForUser,
  InsufficientGoalBalanceError,
  updateFinanceGoalForUser,
} from '../modules/finance/finance-planning.repository.js';
import {
  computeFinanceForecast,
  computeFinanceScore,
  getTodayPartsInTimeZone,
} from '../modules/finance/finance.service.js';

describe('Finance unit tests: cents, installments, forecast, score, timezone and goals', () => {
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdUserIds.length > 0) {
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    await pool.end();
  });

  it('splits installment cents with exact sum and remainder on first installment', () => {
    const three = splitInstallmentCents(10000, 3);
    assert.deepEqual(three, [3334, 3333, 3333]);
    assert.equal(
      three.reduce((a, b) => a + b, 0),
      10000
    );

    const seven = splitInstallmentCents(1000, 7);
    assert.deepEqual(seven, [148, 142, 142, 142, 142, 142, 142]);
    assert.equal(
      seven.reduce((a, b) => a + b, 0),
      1000
    );

    const exact = splitInstallmentCents(12000, 4);
    assert.deepEqual(exact, [3000, 3000, 3000, 3000]);

    assert.throws(() => splitInstallmentCents(0, 3));
    assert.throws(() => splitInstallmentCents(1000, 0));
  });

  it('clamps monthly installment dates across short months, leap years and year rollover', () => {
    assert.equal(addMonthsClamped('2026-01-31', 0), '2026-01-31');
    assert.equal(addMonthsClamped('2026-01-31', 1), '2026-02-28');
    assert.equal(addMonthsClamped('2026-01-31', 2), '2026-03-31');
    assert.equal(addMonthsClamped('2026-01-31', 3), '2026-04-30');
    // Leap year 2028
    assert.equal(addMonthsClamped('2028-01-31', 1), '2028-02-29');
    // Year rollover
    assert.equal(addMonthsClamped('2026-11-30', 2), '2027-01-30');
  });

  it('parses pg BIGINT strings safely and rejects unsafe integer bounds', () => {
    assert.equal(toSafeCents('0'), 0);
    assert.equal(toSafeCents('1234567890123'), 1234567890123);
    assert.equal(toSafeCents(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
    assert.equal(toSafeCents(null), 0);
    assert.equal(toSafeCents(undefined), 0);

    // 2^53 (9007199254740992) exceeds MAX_SAFE_INTEGER
    assert.throws(
      () => toSafeCents('9007199254740992'),
      /Monetary value exceeds safe integer bounds/
    );
    assert.throws(() => toSafeCents('not-a-number'));
  });

  it('handles UTC midnight boundary correctly across timezones', () => {
    // 2026-03-01 01:30:00Z is still 2026-02-28 22:30 in America/Sao_Paulo (UTC-3),
    // already 2026-03-01 in UTC, and 2026-03-01 10:30 in Asia/Tokyo (UTC+9).
    const boundary = new Date('2026-03-01T01:30:00.000Z');

    assert.deepEqual(getTodayPartsInTimeZone('America/Sao_Paulo', boundary), {
      year: 2026,
      month: 2,
      day: 28,
    });
    assert.deepEqual(getTodayPartsInTimeZone('UTC', boundary), {
      year: 2026,
      month: 3,
      day: 1,
    });
    assert.deepEqual(getTodayPartsInTimeZone('Asia/Tokyo', boundary), {
      year: 2026,
      month: 3,
      day: 1,
    });
  });

  it('computes monthly forecast and safe_to_spend_daily_cents without division by zero', () => {
    // 2026-04-10 in America/Sao_Paulo (April has 30 days -> 10 elapsed, 21 remaining incl. today)
    const ref = new Date('2026-04-10T15:00:00.000Z');
    const current = computeFinanceForecast(
      2026,
      4,
      300000,
      90000,
      'America/Sao_Paulo',
      ref
    );
    assert.equal(current.is_current_month, true);
    assert.equal(current.days_in_month, 30);
    assert.equal(current.days_elapsed, 10);
    assert.equal(current.remaining_days_in_month, 21);
    assert.equal(current.daily_expense_avg_cents, 9000);
    assert.equal(current.projected_expense_cents, 270000);
    assert.equal(current.projected_balance_cents, 30000);
    assert.equal(current.safe_to_spend_daily_cents, Math.floor(210000 / 21));

    // Negative balance clamps safe_to_spend_daily_cents to 0
    const deficit = computeFinanceForecast(
      2026,
      4,
      50000,
      120000,
      'America/Sao_Paulo',
      ref
    );
    assert.equal(deficit.safe_to_spend_daily_cents, 0);

    // Future month: 0 days elapsed, no division by zero
    const future = computeFinanceForecast(2026, 5, 310000, 0, 'America/Sao_Paulo', ref);
    assert.equal(future.is_current_month, false);
    assert.equal(future.days_elapsed, 0);
    assert.equal(future.daily_expense_avg_cents, 0);
    assert.equal(future.remaining_days_in_month, 31);
    assert.equal(future.safe_to_spend_daily_cents, 10000);

    // Past month: 0 remaining days, safe_to_spend_daily_cents = 0
    const past = computeFinanceForecast(
      2026,
      3,
      200000,
      100000,
      'America/Sao_Paulo',
      ref
    );
    assert.equal(past.is_current_month, false);
    assert.equal(past.days_elapsed, 31);
    assert.equal(past.remaining_days_in_month, 0);
    assert.equal(past.safe_to_spend_daily_cents, 0);
  });

  it('computes finance score across empty, deficit and healthy scenarios without NaN', () => {
    const empty = computeFinanceScore(0, 0, [], new Map());
    assert.equal(empty.value, null);
    assert.equal(empty.level, 'no_data');
    assert.equal(empty.savings_rate_pct, null);

    // Zero income & zero expense with limits configured must stay neutral (no misleading fixed score)
    const zeroFlowWithLimits = computeFinanceScore(
      0,
      0,
      [
        {
          id: 'lim-0',
          user_id: 'u-1',
          category: 'Alimentação',
          monthly_limit_cents: 100000,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      new Map()
    );
    assert.equal(zeroFlowWithLimits.value, null);
    assert.equal(zeroFlowWithLimits.level, 'no_data');
    assert.equal(zeroFlowWithLimits.limits_total_count, 1);

    const zeroIncome = computeFinanceScore(0, 50000, [], new Map());
    assert.equal(zeroIncome.savings_rate_pct, null);
    assert.ok(zeroIncome.value !== null && Number.isFinite(zeroIncome.value));
    assert.equal(zeroIncome.level, 'critical');

    const limits: FinanceCategoryLimit[] = [
      {
        id: 'lim-1',
        user_id: 'u-1',
        category: 'Alimentação',
        monthly_limit_cents: 100000,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];
    const healthy = computeFinanceScore(
      500000,
      200000,
      limits,
      new Map([['Alimentação', 80000]])
    );
    assert.equal(healthy.savings_rate_pct, 60);
    assert.equal(healthy.limits_within_count, 1);
    assert.equal(healthy.limits_total_count, 1);
    assert.equal(healthy.value, 100);
    assert.equal(healthy.level, 'excellent');
  });

  it('enforces goal withdrawal bounds and recalculates completed_at atomically', async () => {
    const suffix = randomUUID();
    const userRes = await pool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [
        'Unit Goal User',
        `unit-goal-${suffix}@coreplanner.test`,
        'scrypt$test$placeholder',
      ]
    );
    const userId = userRes.rows[0].id;
    createdUserIds.push(userId);

    const goal = await createFinanceGoalForUser(userId, {
      kind: 'goal',
      title: 'Reserva',
      target_cents: 10000,
      saved_cents: 10000,
      target_date: null,
    });
    assert.ok(goal.completed_at, 'Expected goal created at target to have completed_at');

    // Withdraw above saved_cents throws InsufficientGoalBalanceError
    await assert.rejects(
      () => updateFinanceGoalForUser(goal.id, userId, { withdraw_cents: 10001 }),
      InsufficientGoalBalanceError
    );

    // Withdraw below target clears completed_at
    const afterWithdraw = await updateFinanceGoalForUser(goal.id, userId, {
      withdraw_cents: 2500,
      entry_note: 'Imprevisto',
    });
    assert.ok(afterWithdraw);
    assert.equal(afterWithdraw.saved_cents, 7500);
    assert.equal(afterWithdraw.completed_at, null);

    // Deposit back to target restores completed_at
    const afterDeposit = await updateFinanceGoalForUser(goal.id, userId, {
      add_cents: 2500,
      entry_note: 'Reposição',
    });
    assert.ok(afterDeposit);
    assert.equal(afterDeposit.saved_cents, 10000);
    assert.ok(afterDeposit.completed_at);
  });

  it('computes recurrence occurrence dates with end-of-month clamping, weekly and daily rules', () => {
    // Monthly day 31 across Jan-Apr 2026 (non-leap) and Feb 2028 (leap)
    const monthly2026 = computeOccurrenceDatesInRange(
      {
        frequency: 'monthly',
        day_of_week: null,
        day_of_month: 31,
        start_date: '2026-01-01',
      },
      '2026-01-01',
      '2026-04-30'
    );
    assert.deepEqual(monthly2026, [
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);

    const leapFeb = computeOccurrenceDatesInRange(
      {
        frequency: 'monthly',
        day_of_week: null,
        day_of_month: 31,
        start_date: '2028-01-01',
      },
      '2028-02-01',
      '2028-02-29'
    );
    assert.deepEqual(leapFeb, ['2028-02-29']);

    // Weekly Mondays in March 2026 starting March 10
    const weekly = computeOccurrenceDatesInRange(
      {
        frequency: 'weekly',
        day_of_week: 1,
        day_of_month: null,
        start_date: '2026-03-10',
      },
      '2026-03-01',
      '2026-03-31'
    );
    assert.deepEqual(weekly, ['2026-03-16', '2026-03-23', '2026-03-30']);

    // Daily bounded by start_date
    const daily = computeOccurrenceDatesInRange(
      {
        frequency: 'daily',
        day_of_week: null,
        day_of_month: null,
        start_date: '2026-05-29',
      },
      '2026-05-01',
      '2026-05-31'
    );
    assert.deepEqual(daily, ['2026-05-29', '2026-05-30', '2026-05-31']);
  });

  it('parses signed BRL/US monetary strings, CSV and OFX statements into exact integer cents', () => {
    assert.equal(parseSignedMonetaryToCents('-85,50'), -8550);
    assert.equal(parseSignedMonetaryToCents('1.234,56'), 123456);
    assert.equal(parseSignedMonetaryToCents('+42.5'), 4250);
    assert.equal(parseSignedMonetaryToCents('R$ -19,99'), -1999);
    assert.equal(parseSignedMonetaryToCents('0,00'), null);
    assert.equal(parseSignedMonetaryToCents('abc'), null);

    const csv = [
      'Data;Descrição;Valor',
      '29/12/2026;Uber Viagem;-32,40',
      '29/12/2026;Uber Viagem;-32,40',
      '29/12/2026;Salário;4.500,00',
      '31/02/2026;Data inválida;-10,00',
    ].join('\n');

    const parsedCsv = parseCsvStatement(csv);
    assert.equal(parsedCsv.rows.length, 3);
    assert.equal(parsedCsv.invalidRows.length, 1);
    assert.equal(parsedCsv.rows[0].amount_cents, 3240);
    assert.equal(parsedCsv.rows[0].type, 'expense');
    assert.equal(parsedCsv.rows[2].amount_cents, 450000);
    assert.equal(parsedCsv.rows[2].type, 'income');
    // Identical same-day entries get distinct sequence hashes, yet deterministic across re-parses
    assert.notEqual(parsedCsv.rows[0].dedup_hash, parsedCsv.rows[1].dedup_hash);
    const reparsedCsv = parseCsvStatement(csv);
    assert.equal(parsedCsv.rows[0].dedup_hash, reparsedCsv.rows[0].dedup_hash);
    assert.equal(parsedCsv.rows[1].dedup_hash, reparsedCsv.rows[1].dedup_hash);

    const ofx = `
      <OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
        <STMTTRN>
          <TRNTYPE>DEBIT
          <DTPOSTED>20261228120000[-3:BRT]
          <TRNAMT>-125.90
          <FITID>TX-998877
          <MEMO>Supermercado Central
        </STMTTRN>
      </BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>
    `;
    const parsedOfx = parseOfxStatement(ofx);
    assert.equal(parsedOfx.rows.length, 1);
    assert.equal(parsedOfx.rows[0].occurred_at, '2026-12-28');
    assert.equal(parsedOfx.rows[0].amount_cents, 12590);
    assert.equal(parsedOfx.rows[0].type, 'expense');

    const matched = matchCategorizationRule(
      [
        {
          id: 'r1',
          user_id: 'u1',
          pattern: 'supermercado',
          direction: 'expense',
          category: 'Alimentação',
          priority: 10,
          active: true,
          created_at: '',
          updated_at: '',
        },
      ],
      'Supermercado Central',
      'expense'
    );
    assert.equal(matched.category, 'Alimentação');
    assert.equal(matched.matchedRuleId, 'r1');

    // CSV export neutralizes spreadsheet formula injection
    const exportedCsv = formatReportCsv([
      {
        id: 't1',
        user_id: 'u1',
        type: 'expense',
        category: 'Outros',
        description: '=CMD|calc',
        amount_cents: 1050,
        occurred_at: '2026-12-28',
        created_at: '',
        updated_at: '',
      },
    ]);
    assert.match(exportedCsv, /'=CMD\|calc/);
  });

  it('handles malformed CSV/OFX statements safely, enforces row caps and rejects unsafe amounts', () => {
    // Empty and whitespace-only inputs
    assert.deepEqual(parseCsvStatement(''), { rows: [], invalidRows: [] });
    assert.deepEqual(parseCsvStatement('   \n\r\n  '), { rows: [], invalidRows: [] });
    assert.deepEqual(parseOfxStatement('not-ofx-at-all'), { rows: [], invalidRows: [] });

    // Malformed monetary values (zero, overflow beyond MAX_SAFE_INTEGER, NaN, multiple decimals)
    assert.equal(parseSignedMonetaryToCents('-0,00'), null);
    assert.equal(parseSignedMonetaryToCents('99999999999999999,99'), null);
    assert.equal(parseSignedMonetaryToCents('12,345'), null);
    assert.equal(parseSignedMonetaryToCents('12..34'), null);
    assert.equal(parseSignedMonetaryToCents('NaN'), null);
    assert.equal(parseSignedMonetaryToCents('Infinity'), null);

    // Malformed CSV with BOM, missing columns, unclosed quote, empty description, invalid dates
    const malformedCsv = [
      '\uFEFFData;Descrição;Valor',
      '15/12/2026;"Compra válida; com ponto e vírgula";-45,90',
      '15/12/2026;;-10,00',
      '99/99/2026;Data impossível;-10,00',
      '15/12/2026;Valor texto;abc',
      '15/12/2026;Só duas colunas',
      '15/12/2026;"Aspas não fechadas;-20,00',
    ].join('\n');
    const parsedMalformedCsv = parseCsvStatement(malformedCsv);
    assert.equal(parsedMalformedCsv.rows.length, 1);
    assert.equal(parsedMalformedCsv.rows[0].amount_cents, 4590);
    assert.equal(parsedMalformedCsv.invalidRows.length, 5);

    // CSV row cap (500 rows max)
    const manyCsvLines = ['Data;Descrição;Valor'];
    for (let i = 1; i <= 505; i += 1) {
      manyCsvLines.push(`2026-12-01;Item ${i};-1,00`);
    }
    const cappedCsv = parseCsvStatement(manyCsvLines.join('\n'));
    assert.equal(cappedCsv.rows.length, 500);
    assert.equal(cappedCsv.invalidRows.length, 1);
    assert.match(cappedCsv.invalidRows[0].reason, /Limite máximo de 500/);

    // Malformed OFX: truncated tag, missing DTPOSTED, invalid date, zero amount, valid fallback
    const malformedOfx = `
      <OFX><BANKTRANLIST>
        <STMTTRN><TRNAMT>-10.00<MEMO>Sem data</STMTTRN>
        <STMTTRN><DTPOSTED>20260230<TRNAMT>-10.00<MEMO>Data invalida</STMTTRN>
        <STMTTRN><DTPOSTED>20261215<TRNAMT>0.00<MEMO>Valor zero</STMTTRN>
        <STMTTRN><DTPOSTED>20261215<TRNAMT>-50.25<FITID>ID-1<MEMO>Ok</STMTTRN>
        <STMTTRN><DTPOSTED>20261215<TRNAMT>-99.00<MEMO>Bloco truncado sem fechamento
      </BANKTRANLIST></OFX>
    `;
    const parsedMalformedOfx = parseOfxStatement(malformedOfx);
    assert.equal(parsedMalformedOfx.rows.length, 1);
    assert.equal(parsedMalformedOfx.rows[0].amount_cents, 5025);
    assert.equal(parsedMalformedOfx.invalidRows.length, 3);
  });

  it('preserves exact cents across extreme installment counts and boundary forecast/score edges', () => {
    // 1 centavo split across 36 installments -> [1, 0, 0, ...] sum = 1
    const tiny = splitInstallmentCents(1, 36);
    assert.equal(tiny.length, 36);
    assert.equal(tiny[0], 1);
    assert.equal(
      tiny.reduce((a, b) => a + b, 0),
      1
    );

    // 100000 cents across 12 months
    const twelve = splitInstallmentCents(100000, 12);
    assert.equal(
      twelve.reduce((a, b) => a + b, 0),
      100000
    );
    assert.equal(twelve[0], 8337);
    assert.equal(twelve[1], 8333);

    // Boundary forecast on day 1 and last day of month (no division by zero)
    const day1 = computeFinanceForecast(
      2026,
      4,
      300000,
      10000,
      'America/Sao_Paulo',
      new Date('2026-04-01T15:00:00.000Z')
    );
    assert.equal(day1.days_elapsed, 1);
    assert.equal(day1.remaining_days_in_month, 30);
    assert.equal(day1.safe_to_spend_daily_cents, Math.floor(290000 / 30));

    const lastDay = computeFinanceForecast(
      2026,
      4,
      300000,
      250000,
      'America/Sao_Paulo',
      new Date('2026-04-30T15:00:00.000Z')
    );
    assert.equal(lastDay.days_elapsed, 30);
    assert.equal(lastDay.remaining_days_in_month, 1);
    assert.equal(lastDay.safe_to_spend_daily_cents, 50000);

    // Score with exceeded category limit never produces NaN
    const limits: FinanceCategoryLimit[] = [
      {
        id: 'lim-over',
        user_id: 'u-1',
        category: 'Lazer',
        monthly_limit_cents: 10000,
        created_at: '',
        updated_at: '',
      },
    ];
    const exceeded = computeFinanceScore(
      200000,
      190000,
      limits,
      new Map([['Lazer', 50000]])
    );
    assert.ok(exceeded.value !== null && Number.isFinite(exceeded.value));
    assert.equal(exceeded.limits_within_count, 0);
    assert.equal(exceeded.limits_total_count, 1);
  });
});
