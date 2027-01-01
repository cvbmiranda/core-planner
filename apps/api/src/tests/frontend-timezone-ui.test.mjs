import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

globalThis.React = React;
import {
  addLocalDays,
  formatMonthPtBR,
  getActiveTimeZone,
  getTodayKeyInTimeZone,
  isScheduledOnDay,
  setActiveTimeZone,
} from '../../../web/src/shared/utils/date.ts';
import { EditorialDayBanner } from '../../../web/src/modules/dashboard/EditorialDayBanner.tsx';
import {
  detectHabitDurationMinutes,
  HabitTilesCard,
} from '../../../web/src/modules/dashboard/HabitTilesCard.tsx';
import { InteractiveWaterCup } from '../../../web/src/modules/wellness/InteractiveWaterCup.tsx';
import { PublicLanding } from '../../../web/src/modules/public/PublicLanding.tsx';
import { buildAgendaIcsContent } from '../../../web/src/shared/utils/icsExport.ts';

describe('Frontend timezone rollover and UI component regression tests', () => {
  it('handles UTC midnight boundary accurately across timezones and leap years', () => {
    // 2026-03-01T01:30:00Z is Feb 28 in America/Sao_Paulo (-03), Mar 01 in UTC and Asia/Tokyo (+09)
    const midnightBoundary = new Date('2026-03-01T01:30:00.000Z');
    assert.equal(
      getTodayKeyInTimeZone('America/Sao_Paulo', midnightBoundary),
      '2026-02-28'
    );
    assert.equal(getTodayKeyInTimeZone('UTC', midnightBoundary), '2026-03-01');
    assert.equal(getTodayKeyInTimeZone('Asia/Tokyo', midnightBoundary), '2026-03-01');

    // Year boundary: 2027-01-01T02:00:00Z is still 2026-12-31 in America/Sao_Paulo
    const yearBoundary = new Date('2027-01-01T02:00:00.000Z');
    assert.equal(getTodayKeyInTimeZone('America/Sao_Paulo', yearBoundary), '2026-12-31');
    assert.equal(getTodayKeyInTimeZone('UTC', yearBoundary), '2027-01-01');

    // setActiveTimeZone rejects invalid IANA values by falling back to America/Sao_Paulo
    setActiveTimeZone('Invalid/Zone');
    assert.equal(getActiveTimeZone(), 'America/Sao_Paulo');
    setActiveTimeZone('Europe/Lisbon');
    assert.equal(getActiveTimeZone(), 'Europe/Lisbon');
    setActiveTimeZone('America/Sao_Paulo');

    // Leap year and year rollover date arithmetic
    assert.equal(addLocalDays('2028-02-28', 1), '2028-02-29');
    assert.equal(addLocalDays('2026-02-28', 1), '2026-03-01');
    assert.equal(addLocalDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addLocalDays('2027-01-01', -1), '2026-12-31');

    // Bitmask scheduling and pt-BR month formatting
    assert.equal(isScheduledOnDay(62, 1), true); // Monday in Seg-Sex
    assert.equal(isScheduledOnDay(62, 0), false); // Sunday not in Seg-Sex
    assert.match(formatMonthPtBR('2026-12'), /Dezembro de 2026/i);
  });

  it('renders EditorialDayBanner with weighted progress and paused habits count', () => {
    const html = renderToStaticMarkup(
      React.createElement(EditorialDayBanner, {
        habitsTotal: 4,
        habitsDone: 3,
        habitsPaused: 1,
        waterMl: 2000,
        waterGoalMl: 2000,
        mealsCount: 4,
        focusMinutes: 25,
      })
    );
    assert.match(html, /aria-valuenow="100"/);
    assert.match(html, /Ritmo forte/);
    assert.match(html, /1 pausa/);
    assert.match(html, /Foco: 25 min/);
  });

  it('renders HabitTilesCard with streak preservation when paused and empty null guard', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(HabitTilesCard, {
        todayKey: '2026-12-30',
        habitsToday: [],
        recentLogs: [],
        completedHabitIds: new Set(),
        pausedHabitIds: new Set(),
        togglingHabitIds: new Set(),
        onToggleHabit: () => {},
        onTogglePauseHabit: () => {},
        onNavigate: () => {},
      })
    );
    assert.equal(emptyHtml, '');

    const habit = {
      id: 'h-1',
      user_id: 'u-1',
      title: 'Ler 20 páginas',
      days_mask: 127,
      archived: false,
      created_at: '',
      updated_at: '',
    };
    const logs = [
      {
        id: 'l-1',
        habit_id: 'h-1',
        user_id: 'u-1',
        log_date: '2026-12-29',
        completed: true,
        created_at: '',
      },
      {
        id: 'l-2',
        habit_id: 'h-1',
        user_id: 'u-1',
        log_date: '2026-12-28',
        completed: true,
        created_at: '',
      },
    ];

    const pausedHtml = renderToStaticMarkup(
      React.createElement(HabitTilesCard, {
        todayKey: '2026-12-30',
        habitsToday: [habit],
        recentLogs: logs,
        completedHabitIds: new Set(),
        pausedHabitIds: new Set(['h-1']),
        togglingHabitIds: new Set(),
        onToggleHabit: () => {},
        onTogglePauseHabit: () => {},
        onNavigate: () => {},
      })
    );
    assert.match(pausedHtml, /Ler 20 páginas/);
    assert.match(pausedHtml, /Em pausa hoje/);
    assert.match(pausedHtml, /2 dias/);
  });

  it('renders PublicLanding with transparent FAQ for quick capture, Finance Vault and Casal/Familia', () => {
    const html = renderToStaticMarkup(
      React.createElement(PublicLanding, {
        onOpenLogin: () => {},
        onOpenRegister: () => {},
      })
    );
    assert.match(html, /Organize rotina, finanças e saúde/);
    assert.match(html, /Perguntas frequentes/i);
    assert.match(html, /captura rápida/i);
    assert.match(html, /Cofre de Finanças/i);
    assert.match(html, /Casal e Família/i);
  });

  it('builds valid RFC 5545 .ics calendar export skipping done tasks and paid bills', () => {
    const ics = buildAgendaIcsContent({
      urgencies: [
        {
          id: 't1',
          user_id: 'u1',
          title: 'Revisar orçamento',
          priority: 'high',
          status: 'todo',
          tag: null,
          due_date: '2026-12-31',
          completed_at: null,
          created_at: '',
          updated_at: '',
        },
        {
          id: 't2',
          user_id: 'u1',
          title: 'Já concluída',
          priority: 'low',
          status: 'done',
          tag: null,
          due_date: '2026-12-31',
          completed_at: '2026-12-30T10:00:00Z',
          created_at: '',
          updated_at: '',
        },
      ],
      reminders: [
        {
          id: 'r1',
          user_id: 'u1',
          module: 'general',
          title: 'Beber água',
          notes: null,
          remind_date: '2026-12-31',
          remind_time: '15:00',
          channel: 'in_app',
          status: 'pending',
          email_sent_at: null,
          created_at: '',
          updated_at: '',
        },
      ],
      bills: [],
    });

    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /SUMMARY:\[Tarefa\] Revisar orçamento/);
    assert.doesNotMatch(ics, /Já concluída/);
    assert.match(ics, /SUMMARY:\[Lembrete 15:00\] Beber água/);
    assert.match(ics, /END:VCALENDAR/);
  });

  it('detects habit durations and renders InteractiveWaterCup with accessible level', () => {
    assert.equal(detectHabitDurationMinutes('Ler 20 minutos'), 20);
    assert.equal(detectHabitDurationMinutes('Correr 45m'), 45);
    assert.equal(detectHabitDurationMinutes('Estudar 1h'), 60);
    assert.equal(detectHabitDurationMinutes('Beber água'), null);

    const cupHtml = renderToStaticMarkup(
      React.createElement(InteractiveWaterCup, {
        waterMl: 1000,
        waterGoalMl: 2000,
        onAdd: () => {},
        onSubtract: () => {},
      })
    );
    assert.match(cupHtml, /50% da meta diária preenchida/);
    assert.match(cupHtml, /1000 ml/);
  });
});
