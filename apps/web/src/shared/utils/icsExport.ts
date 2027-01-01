import type { FinanceBill, Reminder, UrgentTask } from '@core-planner/shared-types';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsDate(dateKey: string): string {
  return dateKey.replace(/-/g, '');
}

/**
 * Generates a standards-compliant RFC 5545 (.ics) calendar string locally from
 * tasks, reminders and (when Finance Vault is unlocked) upcoming bills.
 */
export function buildAgendaIcsContent(params: {
  urgencies: UrgentTask[];
  reminders: Reminder[];
  bills: FinanceBill[];
}): string {
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Core Planner//Agenda Export//PT-BR',
    'CALSCALE:GREGORIAN',
  ];

  for (const task of params.urgencies) {
    if (!task.due_date || task.status === 'done') continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${task.id}@core-planner`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(task.due_date)}`,
      `SUMMARY:${escapeIcsText(`[Tarefa] ${task.title}`)}`,
      'END:VEVENT'
    );
  }

  for (const reminder of params.reminders) {
    if (reminder.status === 'done' || reminder.status === 'dismissed') continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:reminder-${reminder.id}@core-planner`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(reminder.remind_date)}`,
      `SUMMARY:${escapeIcsText(`[Lembrete${reminder.remind_time ? ` ${reminder.remind_time}` : ''}] ${reminder.title}`)}`,
      'END:VEVENT'
    );
  }

  for (const bill of params.bills) {
    if (bill.paid_at !== null) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:bill-${bill.id}@core-planner`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(bill.due_date)}`,
      `SUMMARY:${escapeIcsText(`[Conta] ${bill.title}`)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function downloadIcsFile(
  content: string,
  filename = 'core-planner-agenda.ics'
): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
