export const WEEKDAYS = [
  { index: 0, short: 'Dom', label: 'Domingo', bit: 1 },
  { index: 1, short: 'Seg', label: 'Segunda', bit: 2 },
  { index: 2, short: 'Ter', label: 'Terça', bit: 4 },
  { index: 3, short: 'Qua', label: 'Quarta', bit: 8 },
  { index: 4, short: 'Qui', label: 'Quinta', bit: 16 },
  { index: 5, short: 'Sex', label: 'Sexta', bit: 32 },
  { index: 6, short: 'Sáb', label: 'Sábado', bit: 64 },
] as const;

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTodayKey(): string {
  return toLocalDateKey(new Date());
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

export function formatLocalDatePtBR(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}
