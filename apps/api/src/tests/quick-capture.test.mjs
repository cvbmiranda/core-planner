import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseQuickCaptureInput } from '../../../web/src/modules/dashboard/quickCapture.ts';

describe('Quick capture PT-BR deterministic parser', () => {
  const today = '2026-12-30';

  it('returns null for empty or too-short inputs', () => {
    assert.equal(parseQuickCaptureInput('', today), null);
    assert.equal(parseQuickCaptureInput('  ', today), null);
    assert.equal(parseQuickCaptureInput('a', today), null);
  });

  it('parses expense and income phrases into exact integer cents', () => {
    const expense = parseQuickCaptureInput('Gastei 42,50 no mercado hoje', today);
    assert.ok(expense && expense.kind === 'finance');
    assert.equal(expense.transactionType, 'expense');
    assert.equal(expense.amount_cents, 4250);
    assert.equal(expense.category, 'Alimentação');
    assert.equal(expense.occurred_at, today);

    const income = parseQuickCaptureInput('Recebi R$ 1.250,00 freelance ontem', today);
    assert.ok(income && income.kind === 'finance');
    assert.equal(income.transactionType, 'income');
    assert.equal(income.amount_cents, 125000);
    assert.equal(income.category, 'Freelance');
    assert.equal(income.occurred_at, '2026-12-29');
  });

  it('parses task phrases with priority and relative date', () => {
    const task = parseQuickCaptureInput('Tarefa enviar relatório amanhã urgente', today);
    assert.ok(task && task.kind === 'task');
    assert.equal(task.priority, 'high');
    assert.equal(task.due_date, '2026-12-31');
    assert.match(task.title, /enviar relatório/i);
  });

  it('parses habit phrases with daily and weekday bitmasks', () => {
    const daily = parseQuickCaptureInput('Hábito ler 20 minutos todo dia', today);
    assert.ok(daily && daily.kind === 'habit');
    assert.equal(daily.days_mask, 127);
    assert.equal(daily.scheduleLabel, 'Todos os dias');

    const weekdays = parseQuickCaptureInput('Hábito correr seg qua sex', today);
    assert.ok(weekdays && weekdays.kind === 'habit');
    assert.equal(weekdays.days_mask, 2 | 8 | 32);
    assert.equal(weekdays.scheduleLabel, 'Seg, Qua, Sex');
  });

  it('parses reminder phrases with date, time and module', () => {
    const reminder = parseQuickCaptureInput(
      'Lembrete pagar internet amanhã 18h30',
      today
    );
    assert.ok(reminder && reminder.kind === 'reminder');
    assert.equal(reminder.remind_date, '2026-12-31');
    assert.equal(reminder.remind_time, '18:30');
    assert.equal(reminder.module, 'finances');
  });
});
