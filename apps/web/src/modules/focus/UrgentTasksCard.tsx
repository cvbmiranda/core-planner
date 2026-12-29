import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import type {
  CreateUrgentTaskRequest,
  UpdateUrgentTaskRequest,
  UrgentTask,
  UrgentTaskPriority,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR } from '../../shared/utils/date';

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

type UrgencyFilter = 'pending' | 'all' | 'completed';

interface UrgentTasksCardProps {
  urgencies: UrgentTask[];
  onCreate: (payload: CreateUrgentTaskRequest) => Promise<void>;
  onUpdate: (taskId: string, payload: UpdateUrgentTaskRequest) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

export function UrgentTasksCard({
  urgencies,
  onCreate,
  onUpdate,
  onDelete,
}: UrgentTasksCardProps) {
  const [filter, setFilter] = useState<UrgencyFilter>('pending');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<UrgentTaskPriority>('high');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const pendingCount = urgencies.filter((t) => t.completed_at === null).length;
  const filtered = urgencies.filter((task) => {
    if (filter === 'pending') return task.completed_at === null;
    if (filter === 'completed') return task.completed_at !== null;
    return true;
  });

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;

    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe a tarefa urgente.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await onCreate({
        title: trimmed,
        priority,
        due_date: dueDate || null,
      });
      setTitle('');
      setDueDate('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar tarefa urgente.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (task: UrgentTask) => {
    setPendingIds((prev) => new Set(prev).add(task.id));
    setError(null);
    try {
      await onUpdate(task.id, { completed: task.completed_at === null });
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
          >
            <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Urgências</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {pendingCount === 1
                ? '1 tarefa pendente'
                : `${pendingCount} tarefas pendentes`}
            </p>
          </div>
        </div>

        <div className="flex gap-1" role="tablist" aria-label="Filtrar urgências">
          {(
            [
              ['pending', 'Pendentes'],
              ['all', 'Todas'],
              ['completed', 'Concluídas'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                filter === key
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Adicionar prioridade do dia..."
          aria-label="Título da tarefa urgente"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none sm:col-span-6 dark:border-slate-700 dark:bg-slate-800"
        />
        <select
          value={priority}
          onChange={(event) => setPriority(event.target.value as UrgentTaskPriority)}
          aria-label="Prioridade da tarefa"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="high">Alta</option>
          <option value="medium">Média</option>
          <option value="low">Baixa</option>
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="Prazo opcional"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 sm:col-span-2 dark:bg-emerald-500 dark:hover:bg-emerald-400"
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

      {filtered.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {filter === 'pending'
            ? 'Nenhuma urgência pendente no momento.'
            : 'Nenhuma tarefa encontrada neste filtro.'}
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {filtered.map((task) => {
            const done = task.completed_at !== null;
            const busy = pendingIds.has(task.id);
            const meta = PRIORITY_META[task.priority];

            return (
              <li
                key={task.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-950/30"
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggle(task)}
                  aria-label={
                    done
                      ? `Reabrir ${task.title}`
                      : `Concluir tarefa urgente ${task.title}`
                  }
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-50"
                >
                  {done ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                      strokeWidth={1.75}
                    />
                  )}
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
                    {task.due_date && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Prazo: {formatLocalDatePtBR(task.due_date)}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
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
      )}
    </section>
  );
}
