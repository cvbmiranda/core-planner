import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Dumbbell,
  GraduationCap,
  MapPin,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CreateReminderRequest,
  CreateUrgentTaskRequest,
  FinanceBill,
  Reminder,
  ReminderModule,
  StudyGoal,
  UpdateUrgentTaskRequest,
  UrgentTask,
  UrgentTaskPriority,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import {
  addLocalDays,
  formatMonthPtBR,
  getActiveTimeZone,
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import { buildAgendaIcsContent, downloadIcsFile } from '../../shared/utils/icsExport';
import { formatCentsBRL } from '../finance/finance.api';
import { UrgentTasksCard } from '../focus/UrgentTasksCard';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

const WEEKDAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const WEEKDAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

const MONTHS_SHORT = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'mai.',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
] as const;

const MONTHS_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const TIMELINE_HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 .. 23:00

const MODULE_OPTIONS: ReadonlyArray<{
  value: ReminderModule;
  label: string;
  dot: string;
}> = [
  { value: 'general', label: 'Geral', dot: 'bg-indigo-500' },
  { value: 'personal', label: 'Pessoal', dot: 'bg-rose-500' },
  { value: 'habits', label: 'Hábitos & Estudos', dot: 'bg-emerald-500' },
  { value: 'meals', label: 'Saúde', dot: 'bg-orange-500' },
  { value: 'finances', label: 'Finanças', dot: 'bg-sky-500' },
  { value: 'shopping', label: 'Compras', dot: 'bg-amber-500' },
  { value: 'reading', label: 'Mídia & Lazer', dot: 'bg-violet-500' },
];

type DayEventKind = 'workout' | 'reminder' | 'task' | 'bill' | 'study';

interface DayEventItem {
  id: string;
  kind: DayEventKind;
  title: string;
  subtitle?: string | null;
  time: string | null; // HH:MM or null (all-day)
  done?: boolean;
  pillClass: string;
  blockClass: string;
  borderClass: string;
  rawTask?: UrgentTask;
  rawReminder?: Reminder;
}

interface AgendaCalendarCardProps {
  urgencies: UrgentTask[];
  reminders: Reminder[];
  bills: FinanceBill[];
  studyGoals: StudyGoal[];
  workoutSchedule: WorkoutSchedule | null;
  onCreateTask: (payload: CreateUrgentTaskRequest) => Promise<void>;
  onUpdateTask: (taskId: string, payload: UpdateUrgentTaskRequest) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onCreateReminder: (payload: CreateReminderRequest) => Promise<void>;
  onToggleReminderDone: (reminder: Reminder) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
}

function buildCalendarCells(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  return cells;
}

function formatFullDayHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = WEEKDAY_FULL[getDayOfWeekFromKey(dateKey)] ?? '';
  const monthShort = MONTHS_SHORT[(m || 1) - 1] ?? '';
  return `${weekday} – ${d} de ${monthShort} de ${y}`;
}

function getWeekDatesAround(dateKey: string): string[] {
  const dow = getDayOfWeekFromKey(dateKey);
  const sunday = addLocalDays(dateKey, -dow);
  return Array.from({ length: 7 }, (_, i) => addLocalDays(sunday, i));
}

function parseHour(time: string | null): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(time.trim());
  if (!match) return null;
  const h = Number(match[1]);
  return Number.isFinite(h) && h >= 0 && h <= 23 ? h : null;
}

export function AgendaCalendarCard({
  urgencies,
  reminders,
  bills,
  studyGoals,
  workoutSchedule,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onCreateReminder,
  onToggleReminderDone,
  onDeleteReminder,
}: AgendaCalendarCardProps) {
  const todayKey = getLocalTodayKey();
  const [topTab, setTopTab] = useState<'calendar' | 'list' | 'kanban'>('calendar');
  const [calendarScope, setCalendarScope] = useState<'month' | 'week' | 'day'>('month');
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    try {
      const parts = new Intl.DateTimeFormat('pt-BR', {
        timeZone: getActiveTimeZone(),
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date());
      const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
      const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
      return hh * 60 + mm;
    } catch {
      const d = new Date();
      return d.getHours() * 60 + d.getMinutes();
    }
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        const parts = new Intl.DateTimeFormat('pt-BR', {
          timeZone: getActiveTimeZone(),
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(new Date());
        const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
        const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
        setNowMinutes(hh * 60 + mm);
      } catch {
        const d = new Date();
        setNowMinutes(d.getHours() * 60 + d.getMinutes());
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [calYear, setCalYear] = useState<number>(() => Number(todayKey.slice(0, 4)));
  const [calMonth, setCalMonth] = useState<number>(
    () => Number(todayKey.slice(5, 7)) - 1
  );
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  // iOS-style Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createKind, setCreateKind] = useState<'event' | 'task'>('event');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayKey);
  const [eventTime, setEventTime] = useState('10:00');
  const [eventModule, setEventModule] = useState<ReminderModule>('personal');
  const [eventNotes, setEventNotes] = useState('');
  const [taskPriority, setTaskPriority] = useState<UrgentTaskPriority>('medium');
  const [taskTag, setTaskTag] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const closeCreateModal = useCallback(() => {
    setCreateOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        closeCreateModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createOpen, saving, closeCreateModal]);

  const openCreateModal = (
    opts: { date?: string; time?: string; kind?: 'event' | 'task' },
    trigger?: HTMLButtonElement | null
  ) => {
    if (trigger) lastTriggerRef.current = trigger;
    setCreateKind(opts.kind ?? 'event');
    setEventTitle('');
    setEventDate(opts.date ?? selectedDay);
    setEventTime(opts.time ?? '10:00');
    setEventModule('personal');
    setEventNotes('');
    setTaskPriority('medium');
    setTaskTag('');
    setModalError(null);
    setCreateOpen(true);
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const getEventsForDate = useCallback(
    (dateKey: string): DayEventItem[] => {
      const items: DayEventItem[] = [];
      const dow = getDayOfWeekFromKey(dateKey);

      // 1. Academia (Workout Schedule)
      if (
        workoutSchedule?.enabled &&
        workoutSchedule.days_mask > 0 &&
        isScheduledOnDay(workoutSchedule.days_mask, dow)
      ) {
        const split = workoutSchedule.day_splits[String(dow)];
        items.push({
          id: `workout:${dateKey}`,
          kind: 'workout',
          title: split ? `Academia · ${split}` : 'Academia',
          subtitle: 'Treino agendado',
          time: workoutSchedule.scheduled_time,
          pillClass:
            'bg-orange-500/15 text-orange-700 dark:bg-orange-500/25 dark:text-orange-200',
          blockClass:
            'bg-orange-50/90 text-orange-950 dark:bg-orange-950/45 dark:text-orange-100',
          borderClass: 'border-l-orange-500',
        });
      }

      // 2. Reminders / Events
      for (const rem of reminders) {
        if (rem.remind_date !== dateKey || rem.status === 'dismissed') continue;
        items.push({
          id: `rem:${rem.id}`,
          kind: 'reminder',
          title: rem.title,
          subtitle: rem.notes,
          time: rem.remind_time || null,
          done: rem.status === 'done',
          pillClass:
            rem.status === 'done'
              ? 'bg-slate-200/70 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400'
              : 'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200',
          blockClass:
            rem.status === 'done'
              ? 'bg-slate-100/70 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400'
              : 'bg-indigo-50/90 text-indigo-950 dark:bg-indigo-950/45 dark:text-indigo-100',
          borderClass:
            rem.status === 'done' ? 'border-l-slate-400' : 'border-l-indigo-500',
          rawReminder: rem,
        });
      }

      // 3. Urgent tasks with due_date
      for (const task of urgencies) {
        if (task.due_date !== dateKey) continue;
        const done = task.status === 'done' || task.completed_at !== null;
        items.push({
          id: `task:${task.id}`,
          kind: 'task',
          title: task.title,
          subtitle: task.tag ? `#${task.tag}` : null,
          time: null,
          done,
          pillClass: done
            ? 'bg-slate-200/70 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400'
            : 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200',
          blockClass: done
            ? 'bg-slate-100/70 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400'
            : 'bg-emerald-50/90 text-emerald-950 dark:bg-emerald-950/45 dark:text-emerald-100',
          borderClass: done ? 'border-l-slate-400' : 'border-l-emerald-500',
          rawTask: task,
        });
      }

      // 4. Finance bills
      for (const bill of bills) {
        if (bill.due_date !== dateKey) continue;
        const paid = bill.paid_at !== null;
        items.push({
          id: `bill:${bill.id}`,
          kind: 'bill',
          title: `${bill.title} (${formatCentsBRL(bill.amount_cents)})`,
          subtitle: paid ? 'Conta paga' : 'Vencimento',
          time: null,
          done: paid,
          pillClass: paid
            ? 'bg-slate-200/70 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400'
            : 'bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-200',
          blockClass: paid
            ? 'bg-slate-100/70 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400'
            : 'bg-sky-50/90 text-sky-950 dark:bg-sky-950/45 dark:text-sky-100',
          borderClass: paid ? 'border-l-slate-400' : 'border-l-sky-500',
        });
      }

      // 5. Study goal deadlines
      for (const goal of studyGoals) {
        if (goal.deadline !== dateKey) continue;
        items.push({
          id: `study:${goal.id}`,
          kind: 'study',
          title: `Prazo: ${goal.title}`,
          subtitle: goal.category ?? 'Objetivo de estudo',
          time: null,
          done: goal.status === 'completed',
          pillClass:
            'bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-200',
          blockClass:
            'bg-violet-50/90 text-violet-950 dark:bg-violet-950/45 dark:text-violet-100',
          borderClass: 'border-l-violet-500',
        });
      }

      return items;
    },
    [workoutSchedule, reminders, urgencies, bills, studyGoals]
  );

  const calendarCells = useMemo(
    () => buildCalendarCells(calYear, calMonth),
    [calYear, calMonth]
  );
  const calMonthKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const selectedDayMonthName =
    MONTHS_FULL[(Number(selectedDay.slice(5, 7)) || 1) - 1] ?? 'Mês';
  const weekDates = useMemo(() => getWeekDatesAround(selectedDay), [selectedDay]);
  const selectedDayEvents = useMemo(
    () => getEventsForDate(selectedDay),
    [getEventsForDate, selectedDay]
  );

  const allDayEvents = selectedDayEvents.filter((e) => parseHour(e.time) === null);
  const timedEventsByHour = useMemo(() => {
    const map = new Map<number, DayEventItem[]>();
    for (const ev of selectedDayEvents) {
      const h = parseHour(ev.time);
      if (h === null) continue;
      const clampedHour = Math.max(6, Math.min(23, h));
      const list = map.get(clampedHour) ?? [];
      list.push(ev);
      map.set(clampedHour, list);
    }
    return map;
  }, [selectedDayEvents]);

  const shiftCalendarMonth = (delta: number) => {
    const d = new Date(Date.UTC(calYear, calMonth + delta, 1));
    setCalYear(d.getUTCFullYear());
    setCalMonth(d.getUTCMonth());
  };

  const handleGoToday = () => {
    setSelectedDay(todayKey);
    setCalYear(Number(todayKey.slice(0, 4)));
    setCalMonth(Number(todayKey.slice(5, 7)) - 1);
  };

  const handleSelectDayFromMonth = (dateKey: string) => {
    setSelectedDay(dateKey);
    setCalendarScope('day');
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = eventTitle.trim();
    if (!trimmed) {
      setModalError('Informe um título.');
      return;
    }

    setSaving(true);
    setModalError(null);
    try {
      if (createKind === 'event') {
        await onCreateReminder({
          title: trimmed,
          module: eventModule,
          remind_date: eventDate,
          remind_time: eventTime || '09:00',
          notes: eventNotes.trim() || null,
          channel: 'in_app',
        });
      } else {
        await onCreateTask({
          title: trimmed,
          priority: taskPriority,
          status: 'todo',
          tag: taskTag.trim() || null,
          due_date: eventDate || null,
        });
      }
      setSelectedDay(eventDate);
      setCalYear(Number(eventDate.slice(0, 4)));
      setCalMonth(Number(eventDate.slice(5, 7)) - 1);
      closeCreateModal();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Erro ao salvar item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (task: UrgentTask) => {
    const done = task.status === 'done' || task.completed_at !== null;
    setBusyIds((prev) => new Set(prev).add(task.id));
    try {
      await onUpdateTask(task.id, {
        status: done ? 'todo' : 'done',
        completed: !done,
      });
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

  const handleDeleteItem = async (item: DayEventItem) => {
    const rawId = item.rawTask?.id ?? item.rawReminder?.id;
    if (!rawId) return;
    setBusyIds((prev) => new Set(prev).add(rawId));
    try {
      if (item.rawTask) await onDeleteTask(item.rawTask.id);
      else if (item.rawReminder) await onDeleteReminder(item.rawReminder.id);
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(rawId);
        return next;
      });
    }
  };

  const nowHour = new Date().getHours();

  if (topTab === 'list' || topTab === 'kanban') {
    return (
      <UrgentTasksCard
        key={topTab}
        urgencies={urgencies}
        workoutSchedule={workoutSchedule}
        initialViewMode={topTab}
        onRequestCalendar={() => setTopTab('calendar')}
        onCreate={onCreateTask}
        onUpdate={onUpdateTask}
        onDelete={onDeleteTask}
      />
    );
  }

  return (
    <section
      aria-label="Agenda e Calendário"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Top Bar estilo iOS */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          {calendarScope === 'day' ? (
            <button
              type="button"
              onClick={() => setCalendarScope('month')}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
              {selectedDayMonthName}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftCalendarMonth(-1)}
                aria-label="Mês anterior"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <h2 className="min-w-[140px] text-center text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
                {formatMonthPtBR(calMonthKey)}
              </h2>
              <button
                type="button"
                onClick={() => shiftCalendarMonth(1)}
                aria-label="Próximo mês"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const ics = buildAgendaIcsContent({ urgencies, reminders, bills });
              downloadIcsFile(ics);
            }}
            title="Exportar tarefas, lembretes e contas pendentes (.ics)"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            .ics
          </button>

          <div
            role="group"
            aria-label="Escopo do calendário"
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            {(
              [
                ['month', 'Mês'],
                ['week', 'Semana'],
                ['day', 'Dia'],
              ] as const
            ).map(([scope, label]) => (
              <button
                key={scope}
                type="button"
                aria-pressed={calendarScope === scope}
                onClick={() => setCalendarScope(scope)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  calendarScope === scope
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGoToday}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Hoje
          </button>

          <div className="hidden items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 sm:inline-flex dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTopTab('calendar')}
              className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100"
            >
              Calendário
            </button>
            <button
              type="button"
              onClick={() => setTopTab('list')}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Lista
            </button>
            <button
              type="button"
              onClick={() => setTopTab('kanban')}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Quadro
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => openCreateModal({ date: selectedDay }, e.currentTarget)}
            aria-label="Novo evento ou tarefa"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </div>
      </div>

      {/* VIEW A: MONTH GRID (estilo iPhone) */}
      {calendarScope === 'week' ? (
        (() => {
          const anchorDow = getDayOfWeekFromKey(selectedDay);
          const weekStart = addLocalDays(selectedDay, -anchorDow);
          const weekDays = Array.from({ length: 7 }, (_, i) =>
            addLocalDays(weekStart, i)
          );
          const hours = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00..21:00
          const nowClamped = Math.min(22 * 60, Math.max(6 * 60, nowMinutes));
          const nowTopPct = ((nowClamped - 6 * 60) / (16 * 60)) * 100;
          const nowLabel = `${String(Math.floor(nowMinutes / 60)).padStart(2, '0')}:${String(nowMinutes % 60).padStart(2, '0')}`;

          return (
            <div className="overflow-x-auto p-3 sm:p-4">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] gap-1 pb-2 text-center text-xs">
                  <div className="text-[11px] font-semibold text-slate-400">Hora</div>
                  {weekDays.map((dk, idx) => {
                    const isTodayCell = dk === todayKey;
                    return (
                      <button
                        key={dk}
                        type="button"
                        onClick={() => {
                          setSelectedDay(dk);
                          setCalendarScope('day');
                        }}
                        className={`rounded-lg py-1 font-semibold transition-colors ${
                          isTodayCell
                            ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="block text-[10px] opacity-80">
                          {WEEKDAY_LETTERS[idx]}
                        </span>
                        <span className="tabular-nums">{dk.slice(8, 10)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative rounded-xl border border-slate-200/80 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/30">
                  {/* Linha do agora */}
                  <div
                    aria-label={`Linha do horário atual ${nowLabel}`}
                    className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                    style={{ top: `${nowTopPct}%` }}
                  >
                    <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white shadow-xs">
                      {nowLabel}
                    </span>
                    <div className="h-0.5 flex-1 bg-rose-500/85" />
                  </div>

                  {hours.map((hour) => {
                    const hourStr = String(hour).padStart(2, '0');
                    return (
                      <div
                        key={hour}
                        className="grid min-h-10 grid-cols-[52px_repeat(7,minmax(0,1fr))] border-t border-slate-200/60 first:border-t-0 dark:border-slate-800/70"
                      >
                        <div className="px-1.5 py-1 text-right text-[10px] font-medium tabular-nums text-slate-400">
                          {hourStr}:00
                        </div>
                        {weekDays.map((dk) => {
                          const dayItems = getEventsForDate(dk).filter((item) => {
                            if (item.time) {
                              return Number(item.time.slice(0, 2)) === hour;
                            }
                            return hour === 8;
                          });
                          return (
                            <div
                              key={`${dk}-${hour}`}
                              className="border-l border-slate-200/60 p-0.5 dark:border-slate-800/70"
                            >
                              {dayItems.slice(0, 2).map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  title={`${item.time ? `${item.time} · ` : ''}${item.title}${item.subtitle ? ` — ${item.subtitle}` : ''}`}
                                  onClick={() => {
                                    setSelectedDay(dk);
                                    setCalendarScope('day');
                                  }}
                                  className={`mb-0.5 block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-semibold ${
                                    item.kind === 'workout'
                                      ? 'bg-orange-100 text-orange-900 dark:bg-orange-950/70 dark:text-orange-200'
                                      : item.kind === 'bill'
                                        ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200'
                                        : item.kind === 'reminder'
                                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200'
                                          : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                                  }`}
                                >
                                  {item.title}
                                </button>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()
      ) : calendarScope === 'month' ? (
        <div className="p-3 sm:p-4">
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {WEEKDAY_LETTERS.map((letter, idx) => (
              <div key={`${letter}-${idx}`} className="py-1.5">
                {letter}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
            {calendarCells.map((dateKey, idx) => {
              if (!dateKey) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[72px] bg-slate-50/40 sm:min-h-[96px] dark:bg-slate-950/30"
                  />
                );
              }
              const events = getEventsForDate(dateKey);
              const isToday = dateKey === todayKey;
              const isSelected = dateKey === selectedDay;
              const dayNum = Number(dateKey.slice(8, 10));

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => handleSelectDayFromMonth(dateKey)}
                  className={`group flex min-h-[72px] flex-col items-stretch p-1 text-left transition-colors sm:min-h-[96px] sm:p-1.5 ${
                    isSelected
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/25'
                      : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex justify-center sm:justify-start">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                        isToday
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                          : 'text-slate-700 group-hover:text-slate-950 dark:text-slate-200 dark:group-hover:text-white'
                      }`}
                    >
                      {dayNum}
                    </span>
                  </div>

                  {/* Mini event pills (iPhone style) */}
                  <div className="mt-1 flex flex-col gap-0.5 overflow-hidden">
                    {events.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        title={`${ev.time ? `${ev.time} · ` : ''}${ev.title}${ev.subtitle ? ` — ${ev.subtitle}` : ''}`}
                        className={`truncate rounded px-1 py-0.5 text-[10px] font-medium leading-tight ${ev.pillClass}`}
                      >
                        {ev.title}
                      </span>
                    ))}
                    {events.length > 3 && (
                      <span className="px-1 text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                        +{events.length - 3} mais
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
            Toque em qualquer dia para abrir a agenda detalhada por horário.
          </p>
        </div>
      ) : (
        /* VIEW B: DAY TIMELINE (estilo iPhone) */
        <div>
          {/* Week strip */}
          <div className="border-b border-slate-100 bg-slate-50/60 px-3 py-2.5 sm:px-5 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekDates.map((dKey, idx) => {
                const isSelected = dKey === selectedDay;
                const isToday = dKey === todayKey;
                const hasAny = getEventsForDate(dKey).length > 0;
                return (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => setSelectedDay(dKey)}
                    className="flex flex-col items-center gap-1 rounded-xl py-1 transition-colors hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
                  >
                    <span className="text-[10px] font-semibold uppercase text-slate-400 dark:text-slate-500">
                      {WEEKDAY_LETTERS[idx]}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors ${
                        isSelected && isToday
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                          : isSelected
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : isToday
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {Number(dKey.slice(8, 10))}
                    </span>
                    <span
                      className={`h-1 w-1 rounded-full ${
                        hasAny ? 'bg-orange-500' : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
              {formatFullDayHeading(selectedDay)}
            </p>
          </div>

          {/* All-day items strip */}
          {allDayEvents.length > 0 && (
            <div className="border-b border-slate-100 bg-slate-50/40 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-950/20">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Dia inteiro
              </p>
              <div className="space-y-1.5">
                {allDayEvents.map((ev) => {
                  const rawId = ev.rawTask?.id ?? ev.rawReminder?.id;
                  const busy = rawId ? busyIds.has(rawId) : false;
                  return (
                    <div
                      key={ev.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border-l-4 px-3 py-2 text-xs ${ev.blockClass} ${ev.borderClass}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {ev.rawTask ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleTask(ev.rawTask!)}
                            className="shrink-0"
                            aria-label={`Alternar ${ev.title}`}
                          >
                            {ev.done ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Circle className="h-4 w-4 text-emerald-600/70" />
                            )}
                          </button>
                        ) : ev.kind === 'bill' ? (
                          <Wallet className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                        ) : ev.kind === 'study' ? (
                          <GraduationCap
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <Bell className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`truncate font-semibold ${ev.done ? 'line-through opacity-65' : ''}`}
                          >
                            {ev.title}
                          </p>
                          {ev.subtitle && (
                            <p className="truncate text-[11px] opacity-75">
                              {ev.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      {rawId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteItem(ev)}
                          aria-label={`Excluir ${ev.title}`}
                          className="shrink-0 rounded p-1 opacity-60 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Hourly timeline (06:00 - 23:00) */}
          <div className="max-h-[460px] overflow-y-auto px-3 py-2 sm:px-5">
            {TIMELINE_HOURS.map((hour) => {
              const hourLabel = `${String(hour).padStart(2, '0')}:00`;
              const hourEvents = timedEventsByHour.get(hour) ?? [];
              const isCurrentHour = selectedDay === todayKey && hour === nowHour;

              return (
                <div
                  key={hour}
                  className="relative flex min-h-[48px] items-stretch gap-3 border-t border-slate-100 py-1.5 dark:border-slate-800/80"
                >
                  <span
                    className={`w-11 shrink-0 pt-0.5 text-right text-[11px] font-medium tabular-nums ${
                      isCurrentHour
                        ? 'font-bold text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {hourLabel}
                  </span>

                  <div className="relative min-w-0 flex-1">
                    {isCurrentHour && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-1.5 right-0 left-0 flex items-center"
                      >
                        <span className="h-2 w-2 -translate-x-1 rounded-full bg-emerald-500" />
                        <span className="h-[1.5px] flex-1 bg-emerald-500/80" />
                      </div>
                    )}

                    {hourEvents.length === 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal({ date: selectedDay, time: hourLabel })
                        }
                        aria-label={`Agendar às ${hourLabel}`}
                        className="h-full min-h-[36px] w-full rounded-lg text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      />
                    ) : (
                      <div className="space-y-1.5">
                        {hourEvents.map((ev) => {
                          const rawId = ev.rawReminder?.id;
                          const busy = rawId ? busyIds.has(rawId) : false;
                          return (
                            <div
                              key={ev.id}
                              className={`flex items-start justify-between gap-2 rounded-lg border-l-4 px-3 py-2 text-xs shadow-2xs ${ev.blockClass} ${ev.borderClass}`}
                            >
                              <div className="flex min-w-0 items-start gap-2">
                                {ev.kind === 'workout' ? (
                                  <Dumbbell
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                                    strokeWidth={1.75}
                                  />
                                ) : ev.rawReminder ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void onToggleReminderDone(ev.rawReminder!)
                                    }
                                    className="mt-0.5 shrink-0"
                                    aria-label={`Concluir ${ev.title}`}
                                  >
                                    {ev.done ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                    ) : (
                                      <Circle className="h-3.5 w-3.5 opacity-75" />
                                    )}
                                  </button>
                                ) : null}
                                <div className="min-w-0">
                                  <p
                                    className={`font-semibold leading-snug ${ev.done ? 'line-through opacity-65' : ''}`}
                                  >
                                    {ev.title}
                                  </p>
                                  <p className="mt-0.5 text-[11px] opacity-80">
                                    {ev.time}
                                    {ev.subtitle ? ` · ${ev.subtitle}` : ''}
                                  </p>
                                </div>
                              </div>
                              {ev.rawReminder && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteItem(ev)}
                                  aria-label={`Excluir ${ev.title}`}
                                  className="shrink-0 rounded p-1 opacity-60 hover:opacity-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* iOS-style Create Event / Reminder / Task Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="agenda-create-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeCreateModal();
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={closeCreateModal}
                aria-label="Fechar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>

              {/* Segmented control Evento | Tarefa */}
              <div
                id="agenda-create-modal-title"
                className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setCreateKind('event')}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                    createKind === 'event'
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Evento / Lembrete
                </button>
                <button
                  type="button"
                  onClick={() => setCreateKind('task')}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                    createKind === 'task'
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Tarefa
                </button>
              </div>

              <button
                type="submit"
                form="agenda-create-form"
                disabled={saving}
                aria-label="Salvar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>

            {modalError && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {modalError}
              </p>
            )}

            <form
              id="agenda-create-form"
              onSubmit={(e) => void handleCreateSubmit(e)}
              className="mt-4 space-y-3.5"
            >
              <div>
                <input
                  ref={titleInputRef}
                  type="text"
                  required
                  maxLength={140}
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder={
                    createKind === 'event'
                      ? 'Título do evento ou lembrete'
                      : 'Título da tarefa'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="agenda-date-input"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Data
                  </label>
                  <AppDatePicker
                    id="agenda-date-input"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {createKind === 'event' && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                    <label
                      htmlFor="agenda-time-input"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Horário
                    </label>
                    <AppTimePicker
                      id="agenda-time-input"
                      required
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>

              {createKind === 'event' ? (
                <>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="agenda-module-select"
                        className="text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Calendário
                      </label>
                      <AppSelect
                        id="agenda-module-select"
                        value={eventModule}
                        onChange={(e) => setEventModule(e.target.value as ReminderModule)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {MODULE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </AppSelect>
                    </div>
                  </div>

                  <div className="relative">
                    <MapPin
                      className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400"
                      strokeWidth={1.75}
                    />
                    <input
                      type="text"
                      maxLength={300}
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      placeholder="Localização, link ou observação (opcional)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="agenda-task-priority"
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Prioridade
                    </label>
                    <AppSelect
                      id="agenda-task-priority"
                      value={taskPriority}
                      onChange={(e) =>
                        setTaskPriority(e.target.value as UrgentTaskPriority)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="high">Alta</option>
                      <option value="medium">Média</option>
                      <option value="low">Baixa</option>
                    </AppSelect>
                  </div>
                  <div>
                    <label
                      htmlFor="agenda-task-tag"
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Etiqueta (opc.)
                    </label>
                    <input
                      id="agenda-task-tag"
                      type="text"
                      maxLength={40}
                      value={taskTag}
                      onChange={(e) => setTaskTag(e.target.value)}
                      placeholder="Ex.: Trabalho"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400"
              >
                {saving
                  ? 'Salvando...'
                  : createKind === 'event'
                    ? 'Adicionar à agenda'
                    : 'Criar tarefa'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
