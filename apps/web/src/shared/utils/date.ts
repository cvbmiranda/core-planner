export const WEEKDAYS = [
  { index: 0, short: 'Dom', label: 'Domingo', bit: 1 },
  { index: 1, short: 'Seg', label: 'Segunda', bit: 2 },
  { index: 2, short: 'Ter', label: 'Terça', bit: 4 },
  { index: 3, short: 'Qua', label: 'Quarta', bit: 8 },
  { index: 4, short: 'Qui', label: 'Quinta', bit: 16 },
  { index: 5, short: 'Sex', label: 'Sexta', bit: 32 },
  { index: 6, short: 'Sáb', label: 'Sábado', bit: 64 },
] as const;

export const COMMON_TIMEZONES = [
  { value: 'America/Sao_Paulo', label: 'Brasília / São Paulo (America/Sao_Paulo)' },
  { value: 'America/Fortaleza', label: 'Nordeste (America/Fortaleza)' },
  { value: 'America/Belem', label: 'Belém (America/Belem)' },
  { value: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { value: 'America/Cuiaba', label: 'Cuiabá (America/Cuiaba)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco (America/Rio_Branco)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha (America/Noronha)' },
  { value: 'Europe/Lisbon', label: 'Lisboa (Europe/Lisbon)' },
  { value: 'America/New_York', label: 'Nova York (America/New_York)' },
  { value: 'UTC', label: 'UTC' },
] as const;

let activeTimeZone = 'America/Sao_Paulo';

export function setActiveTimeZone(timeZone: string | null | undefined): void {
  if (!timeZone) {
    activeTimeZone = 'America/Sao_Paulo';
    return;
  }
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone });
    activeTimeZone = timeZone;
  } catch {
    activeTimeZone = 'America/Sao_Paulo';
  }
}

export function getActiveTimeZone(): string {
  return activeTimeZone;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKeyInTimeZone(
  timeZone: string = activeTimeZone,
  referenceDate: Date = new Date()
): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(referenceDate);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to device local date
  }
  return toLocalDateKey(referenceDate);
}

export function getLocalTodayKey(): string {
  return getTodayKeyInTimeZone(activeTimeZone);
}

export function parseLocalDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addLocalDays(dateKey: string, deltaDays: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return toLocalDateKey(date);
}

export function getDayOfWeekFromKey(dateKey: string): number {
  return parseLocalDateKey(dateKey).getDay();
}

export function isScheduledOnDay(daysMask: number, dayIndex: number): boolean {
  return (daysMask & (1 << dayIndex)) !== 0;
}

/**
 * Formats YYYY-MM-DD as "Sáb, 19 de dez." (capitalizing only the first letter,
 * never turning "de" into "De").
 */
export function formatLocalDatePtBR(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace(/^([^.,]+)\.,/, '$1,');
  return capitalizeFirst(formatted);
}

/**
 * Formats YYYY-MM as "Dezembro de 2026" (human-readable pt-BR month).
 */
export function formatMonthPtBR(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return capitalizeFirst(formatted);
}

/**
 * Formats YYYY-MM as "Dez" (short pt-BR month for charts).
 */
export function formatMonthShortPtBR(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  const formatted = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
    .format(date)
    .replace(/\.$/, '');
  return capitalizeFirst(formatted);
}
