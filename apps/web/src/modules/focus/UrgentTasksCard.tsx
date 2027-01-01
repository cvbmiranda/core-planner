import { useMemo, useState, type FormEvent } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Dumbbell,
  Kanban,
  List,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  CreateUrgentTaskRequest,
  UpdateUrgentTaskRequest,
  UrgentTask,
  UrgentTaskPriority,
  UrgentTaskStatus,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  formatMonthPtBR,
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

const PRIORITY_META: Record<UrgentTaskPriority, { label: string; badge: string }> = {
  high: {
    label: 'Alta',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
  medium: {
    label: 'Média',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  low: {
    label: 'Baixa',
    badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
};

const STATUS_META: Record<
  UrgentTaskStatus,
  { label: string; badge: string; columnBg: string }
> = {
  todo: {
    label: 'A fazer',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    columnBg: 'bg-slate-50/80 dark:bg-slate-950/40',
  },
  in_progress: {
    label: 'Em andamento',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    columnBg: 'bg-sky-50/40 dark:bg-sky-950/20',
  },
  done: {
    label: 'Concluído',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    columnBg: 'bg-emerald-50/40 dark:bg-emerald-950/20',
  },
};

type ViewMode = 'list' | 'kanban' | 'calendar';

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function getTaskStatus(task: UrgentTask): UrgentTaskStatus {
  if (task.status) return task.status;
  return task.completed_at ? 'done' : 'todo';
}

function buildCalendarCells(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  return cells;
}

interface UrgentTasksCardProps {
  urgencies: UrgentTask[];
  workoutSchedule?: WorkoutSchedule | null;
  initialViewMode?: ViewMode;
  onRequestCalendar?: () => void;
  onCreate: (payload: CreateUrgentTaskRequest) => Promise<void>;
  onUpdate: (taskId: string, payload: UpdateUrgentTaskRequest) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

export function UrgentTasksCard({
  urgencies,
  workoutSchedule,
  initialViewMode = 'list',
  onRequestCalendar,
  onCreate,
  onUpdate,
  onDelete,
}: UrgentTasksCardProps) {
  const todayKey = getLocalTodayKey();
  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [statusFilter, setStatusFilter] = useState<'all' | UrgentTaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | UrgentTaskPriority>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  // Calendar state
  const [calYear, setCalYear] = useState<number>(() => Number(todayKey.slice(0, 4)));
  const [calMonth, setCalMonth] = useState<number>(
    () => Number(todayKey.slice(5, 7)) - 1
  );
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);

  // Create form state
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<UrgentTaskPriority>('high');
  const [tag, setTag] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const task of urgencies) {
      if (task.tag) set.add(task.tag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [urgencies]);

  const pendingCount = urgencies.filter((t) => getTaskStatus(t) !== 'done').length;

  const filtered = useMemo(
    () =>
      urgencies.filter((task) => {
        const st = getTaskStatus(task);
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
        if (tagFilter !== 'all' && (task.tag ?? '') !== tagFilter) return false;
        return true;
      }),
    [urgencies, statusFilter, priorityFilter, tagFilter]
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, UrgentTask[]>();
    for (const task of filtered) {
      if (!task.due_date) continue;
      const list = map.get(task.due_date) ?? [];
      list.push(task);
      map.set(task.due_date, list);
    }
    return map;
  }, [filtered]);

  const calendarCells = useMemo(
    () => buildCalendarCells(calYear, calMonth),
    [calYear, calMonth]
  );
  const calMonthKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const selectedDayTasks = tasksByDate.get(selectedDay) ?? [];

  const shiftCalendarMonth = (delta: number) => {
    const d = new Date(Date.UTC(calYear, calMonth + delta, 1));
    setCalYear(d.getUTCFullYear());
    setCalMonth(d.getUTCMonth());
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;

    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe o título da tarefa.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await onCreate({
        title: trimmed,
        priority,
        status: 'todo',
        tag: tag.trim() || null,
        due_date: dueDate || (viewMode === 'calendar' ? selectedDay : null),
      });
      setTitle('');
      setTag('');
      setDueDate('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar tarefa.');
    } finally {
      setCreating(false);
    }
  };

  const handleChangeStatus = async (task: UrgentTask, nextStatus: UrgentTaskStatus) => {
    setPendingIds((prev) => new Set(prev).add(task.id));
    setError(null);
    try {
      await onUpdate(task.id, { status: nextStatus });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.');
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

  const handleDelete = async (taskId: string) => {
    setPendingIds((prev) => new Set(prev).add(taskId));
    setError(null);
    try {
      await onDelete(taskId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir tarefa.');
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
          >
            <Kanban className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Tarefas e Calendário
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {pendingCount === 1
                ? '1 tarefa em aberto'
                : `${pendingCount} tarefas em aberto`}
            </p>
          </div>
        </div>

        {/* View switcher: Calendar / List / Kanban */}
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
          role="tablist"
          aria-label="Modo de visualização de tarefas"
        >
          {(
            [
              ['calendar', 'Calendário', CalendarIcon],
              ['list', 'Lista', List],
              ['kanban', 'Quadro', Kanban],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={viewMode === mode}
              onClick={() => {
                if (mode === 'calendar' && onRequestCalendar) {
                  onRequestCalendar();
                  return;
                }
                setViewMode(mode);
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === mode
                  ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Filters bar */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <AppSelect
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as 'all' | UrgentTaskStatus)
          }
          aria-label="Filtrar por status"
          className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">Status: Todos</option>
          <option value="todo">A fazer</option>
          <option value="in_progress">Em andamento</option>
          <option value="done">Concluído</option>
        </AppSelect>

        <AppSelect
          value={priorityFilter}
          onChange={(event) =>
            setPriorityFilter(event.target.value as 'all' | UrgentTaskPriority)
          }
          aria-label="Filtrar por prioridade"
          className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">Prioridade: Todas</option>
          <option value="high">Alta</option>
          <option value="medium">Média</option>
          <option value="low">Baixa</option>
        </AppSelect>

        <AppSelect
          value={tagFilter}
          onChange={(event) => setTagFilter(event.target.value)}
          aria-label="Filtrar por etiqueta"
          className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">Etiqueta: Todas</option>
          {availableTags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </AppSelect>
      </div>

      {/* Create task form */}
      <form
        onSubmit={handleCreate}
        className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Nova tarefa..."
          aria-label="Título da tarefa"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={priority}
          onChange={(event) => setPriority(event.target.value as UrgentTaskPriority)}
          aria-label="Prioridade da tarefa"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="high">Alta</option>
          <option value="medium">Média</option>
          <option value="low">Baixa</option>
        </AppSelect>
        <input
          type="text"
          maxLength={40}
          value={tag}
          onChange={(event) => setTag(event.target.value)}
          placeholder="Etiqueta (opcional)"
          aria-label="Etiqueta da tarefa"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppDatePicker
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="Data agendada"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={creating}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 sm:col-span-2 dark:bg-emerald-500 dark:hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          {creating ? '...' : 'Criar'}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {/* VIEW 1: LIST */}
      {viewMode === 'list' &&
        (filtered.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Nenhuma tarefa encontrada com os filtros atuais.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {filtered.map((task) => {
              const st = getTaskStatus(task);
              const done = st === 'done';
              const busy = pendingIds.has(task.id);
              const meta = PRIORITY_META[task.priority];

              return (
                <li
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-950/30"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleChangeStatus(task, done ? 'todo' : 'done')
                      }
                      aria-label={
                        done ? `Reabrir ${task.title}` : `Concluir tarefa ${task.title}`
                      }
                      className="shrink-0 disabled:opacity-50"
                    >
                      {done ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                          strokeWidth={1.75}
                        />
                      ) : st === 'in_progress' ? (
                        <Clock
                          className="h-4 w-4 text-sky-600 dark:text-sky-400"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <Circle
                          className="h-4 w-4 text-slate-400 dark:text-slate-500"
                          strokeWidth={1.75}
                        />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          done
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {task.due_date && (
                          <span>Prazo: {formatLocalDatePtBR(task.due_date)}</span>
                        )}
                        {task.tag && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            <Tag className="h-2.5 w-2.5" strokeWidth={1.75} />
                            {task.tag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <AppSelect
                      value={st}
                      disabled={busy}
                      aria-label={`Status de ${task.title}`}
                      onChange={(event) =>
                        void handleChangeStatus(
                          task,
                          event.target.value as UrgentTaskStatus
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="todo">A fazer</option>
                      <option value="in_progress">Em andamento</option>
                      <option value="done">Concluído</option>
                    </AppSelect>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                    >
                      {meta.label}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(task.id)}
                      aria-label={`Excluir ${task.title}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ))}

      {/* VIEW 2: KANBAN */}
      {viewMode === 'kanban' && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {(['todo', 'in_progress', 'done'] as const).map((colStatus) => {
            const colTasks = filtered.filter((t) => getTaskStatus(t) === colStatus);
            const colMeta = STATUS_META[colStatus];
            return (
              <div
                key={colStatus}
                className={`rounded-xl border border-slate-200/80 p-3 dark:border-slate-800 ${colMeta.columnBg}`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${colMeta.badge}`}
                  >
                    {colMeta.label}
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 px-2.5 py-4 text-center text-[11px] text-slate-400 dark:border-slate-800">
                    Sem itens
                  </p>
                ) : (
                  <div className="space-y-2">
                    {colTasks.map((task) => {
                      const busy = pendingIds.has(task.id);
                      const pMeta = PRIORITY_META[task.priority];
                      return (
                        <div
                          key={task.id}
                          className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <p
                              className={`min-w-0 text-xs font-medium ${
                                colStatus === 'done'
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {task.title}
                            </p>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(task.id)}
                              aria-label={`Excluir ${task.title}`}
                              className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                            </button>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${pMeta.badge}`}
                            >
                              {pMeta.label}
                            </span>
                            {task.tag && (
                              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                #{task.tag}
                              </span>
                            )}
                            {task.due_date && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                {formatLocalDatePtBR(task.due_date)}
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                            {colStatus !== 'todo' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleChangeStatus(task, 'todo')}
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                A fazer
                              </button>
                            )}
                            {colStatus !== 'in_progress' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleChangeStatus(task, 'in_progress')
                                }
                                className="rounded border border-sky-200 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-900/60 dark:text-sky-300 dark:hover:bg-sky-950/50"
                              >
                                Em andamento
                              </button>
                            )}
                            {colStatus !== 'done' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleChangeStatus(task, 'done')}
                                className="rounded border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                              >
                                Concluir
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: CALENDAR */}
      {viewMode === 'calendar' && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftCalendarMonth(-1)}
              aria-label="Mês anterior"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {formatMonthPtBR(calMonthKey)}
            </p>
            <button
              type="button"
              onClick={() => shiftCalendarMonth(1)}
              aria-label="Próximo mês"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {WEEKDAY_HEADERS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((dateKey, idx) => {
              if (!dateKey) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }
              const dayTasks = tasksByDate.get(dateKey) ?? [];
              const dayOfWeek = getDayOfWeekFromKey(dateKey);
              const hasWorkout = Boolean(
                workoutSchedule?.enabled &&
                workoutSchedule.days_mask > 0 &&
                isScheduledOnDay(workoutSchedule.days_mask, dayOfWeek)
              );
              const isSelected = dateKey === selectedDay;
              const isToday = dateKey === todayKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDay(dateKey)}
                  className={`flex h-11 flex-col items-center justify-center rounded-lg border text-xs transition-colors ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : isToday
                        ? 'border-indigo-300 bg-indigo-50/50 font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300'
                        : 'border-slate-100 bg-slate-50/50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="tabular-nums">{Number(dateKey.slice(8, 10))}</span>
                  {(dayTasks.length > 0 || hasWorkout) && (
                    <span className="mt-0.5 flex items-center gap-1">
                      {hasWorkout && (
                        <span
                          title={`Academia às ${workoutSchedule?.scheduled_time}`}
                          className="h-1.5 w-1.5 rounded-full bg-orange-500"
                        />
                      )}
                      {dayTasks.length > 0 && (
                        <span className="flex items-center gap-0.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          <span className="text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {dayTasks.length}
                          </span>
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Agenda de {formatLocalDatePtBR(selectedDay)} ({selectedDayTasks.length})
            </p>
            {(() => {
              const selectedWeekday = getDayOfWeekFromKey(selectedDay);
              const showGym = Boolean(
                workoutSchedule?.enabled &&
                workoutSchedule.days_mask > 0 &&
                isScheduledOnDay(workoutSchedule.days_mask, selectedWeekday)
              );
              const splitForDay = workoutSchedule?.day_splits[String(selectedWeekday)];
              if (!showGym) return null;
              return (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-orange-200/80 bg-orange-50/80 px-2.5 py-2 text-xs dark:border-orange-900/50 dark:bg-orange-950/30">
                  <div className="flex min-w-0 items-center gap-2">
                    <Dumbbell
                      className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400"
                      strokeWidth={1.75}
                    />
                    <span className="truncate font-semibold text-orange-900 dark:text-orange-200">
                      Academia{splitForDay ? ` · ${splitForDay}` : ''}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold tabular-nums text-orange-700 dark:bg-slate-900 dark:text-orange-300">
                    {workoutSchedule?.scheduled_time}
                  </span>
                </div>
              );
            })()}
            {selectedDayTasks.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Nenhuma tarefa agendada neste dia. Crie acima para agendar diretamente em{' '}
                {formatLocalDatePtBR(selectedDay)}.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {selectedDayTasks.map((task) => {
                  const st = getTaskStatus(task);
                  const busy = pendingIds.has(task.id);
                  return (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleChangeStatus(task, st === 'done' ? 'todo' : 'done')
                        }
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        {st === 'done' ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <Circle
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            strokeWidth={1.75}
                          />
                        )}
                        <span
                          className={`truncate font-medium ${
                            st === 'done' ? 'text-slate-400 line-through' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                      </button>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_META[task.priority].badge}`}
                      >
                        {PRIORITY_META[task.priority].label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
