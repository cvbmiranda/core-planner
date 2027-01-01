import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreateStudyGoalRequest,
  StudyGoal,
  UpdateStudyGoalRequest,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

const CATEGORY_SUGGESTIONS = [
  'Carreira',
  'Faculdade',
  'Idioma',
  'Concurso',
  'Certificação',
  'Projeto',
] as const;

const QUICK_STARTERS: ReadonlyArray<{
  title: string;
  category: string;
  target_minutes: number;
  weekly_goal_minutes: number;
}> = [
  {
    title: 'Inglês — Conversação e Listening',
    category: 'Idioma',
    target_minutes: 1200,
    weekly_goal_minutes: 180,
  },
  {
    title: 'Desenvolvimento / Programação',
    category: 'Carreira',
    target_minutes: 1800,
    weekly_goal_minutes: 300,
  },
  {
    title: 'Preparação para Prova / Concurso',
    category: 'Concurso',
    target_minutes: 2400,
    weekly_goal_minutes: 360,
  },
  {
    title: 'Leitura e Estudo Técnico',
    category: 'Projeto',
    target_minutes: 600,
    weekly_goal_minutes: 150,
  },
];

interface StudyGoalsCardProps {
  goals: StudyGoal[];
  selectedGoalId: string;
  onFocusGoal: (goalId: string) => void;
  onCreate: (payload: CreateStudyGoalRequest) => Promise<void>;
  onUpdate: (goalId: string, payload: UpdateStudyGoalRequest) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
}

function formatHours(minutes: number): string {
  const h = minutes / 60;
  if (h < 1) return `${minutes} min`;
  const rounded = Math.round(h * 10) / 10;
  return `${String(rounded).replace('.', ',')}h`;
}

function daysUntil(targetDate: string, todayKey: string): number {
  const [y1, m1, d1] = todayKey.split('-').map(Number);
  const [y2, m2, d2] = targetDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function StudyGoalsCard({
  goals,
  selectedGoalId,
  onFocusGoal,
  onCreate,
  onUpdate,
  onDelete,
}: StudyGoalsCardProps) {
  const todayKey = getLocalTodayKey();
  const [filter, setFilter] = useState<'active' | 'all' | 'completed'>('active');
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [addingStarter, setAddingStarter] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<StudyGoal | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [targetHours, setTargetHours] = useState('20');
  const [weeklyHours, setWeeklyHours] = useState('3');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingGoal(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving, closeModal]);

  const openCreateModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingGoal(null);
    setTitle('');
    setCategory('');
    setTargetHours('20');
    setWeeklyHours('3');
    setDeadline('');
    setNotes('');
    setError(null);
    setModalOpen(true);
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const openEditModal = (goal: StudyGoal, trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingGoal(goal);
    setTitle(goal.title);
    setCategory(goal.category ?? '');
    setTargetHours(String(Math.round((goal.target_minutes / 60) * 10) / 10));
    setWeeklyHours(String(Math.round((goal.weekly_goal_minutes / 60) * 10) / 10));
    setDeadline(goal.deadline ?? '');
    setNotes(goal.notes ?? '');
    setError(null);
    setModalOpen(true);
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe o nome do objetivo de estudo.');
      return;
    }
    const parsedTargetHours = Number(targetHours.replace(',', '.'));
    const parsedWeeklyHours = Number(weeklyHours.replace(',', '.'));
    const targetMinutes = Math.max(
      15,
      Math.min(
        100000,
        Math.round((Number.isFinite(parsedTargetHours) ? parsedTargetHours : 10) * 60)
      )
    );
    const weeklyMinutes = Math.max(
      15,
      Math.min(
        10080,
        Math.round((Number.isFinite(parsedWeeklyHours) ? parsedWeeklyHours : 3) * 60)
      )
    );

    setSaving(true);
    setError(null);
    try {
      if (editingGoal) {
        await onUpdate(editingGoal.id, {
          title: trimmed,
          category: category.trim() || null,
          target_minutes: targetMinutes,
          weekly_goal_minutes: weeklyMinutes,
          deadline: deadline || null,
          notes: notes.trim() || null,
        });
      } else {
        await onCreate({
          title: trimmed,
          category: category.trim() || null,
          target_minutes: targetMinutes,
          weekly_goal_minutes: weeklyMinutes,
          deadline: deadline || null,
          notes: notes.trim() || null,
        });
      }
      closeModal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar objetivo.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddMinutes = async (goal: StudyGoal, deltaMinutes: number) => {
    setBusyIds((prev) => new Set(prev).add(goal.id));
    setError(null);
    try {
      await onUpdate(goal.id, { add_minutes: deltaMinutes });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar estudo.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(goal.id);
        return next;
      });
    }
  };

  const handleToggleStatus = async (goal: StudyGoal) => {
    setBusyIds((prev) => new Set(prev).add(goal.id));
    setError(null);
    try {
      await onUpdate(goal.id, {
        status: goal.status === 'completed' ? 'active' : 'completed',
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(goal.id);
        return next;
      });
    }
  };

  const handleDelete = async (goalId: string) => {
    setBusyIds((prev) => new Set(prev).add(goalId));
    setError(null);
    try {
      await onDelete(goalId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir objetivo.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(goalId);
        return next;
      });
    }
  };

  const handleQuickStarter = async (starter: (typeof QUICK_STARTERS)[number]) => {
    if (addingStarter) return;
    setAddingStarter(starter.title);
    setError(null);
    try {
      await onCreate(starter);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar objetivo.');
    } finally {
      setAddingStarter(null);
    }
  };

  const activeCount = goals.filter((g) => g.status === 'active').length;
  const completedCount = goals.filter((g) => g.status === 'completed').length;
  const totalLoggedMinutes = goals.reduce((sum, g) => sum + g.logged_minutes, 0);

  const visibleGoals = goals.filter((g) => {
    if (filter === 'active') return g.status !== 'completed';
    if (filter === 'completed') return g.status === 'completed';
    return true;
  });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.habits.iconPill}`}
          >
            <GraduationCap className="h-4.5 w-4.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Objetivos &amp; Progresso de Estudos
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {goals.length > 0
                ? `${activeCount} ativo(s) · ${formatHours(totalLoggedMinutes)} acumuladas`
                : 'Defina matérias, metas de horas, prazos e acompanhe seu ritmo diário.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => openCreateModal(e.currentTarget)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          Novo objetivo
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {goals.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100/80 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Target className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
              Crie sua primeira trilha ou objetivo de estudo
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Cada ciclo do Timer de Foco pode somar tempo automaticamente no objetivo
              escolhido. Comece com um modelo rápido ou crie o seu:
            </p>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {QUICK_STARTERS.map((starter) => (
              <button
                key={starter.title}
                type="button"
                disabled={addingStarter !== null}
                onClick={() => void handleQuickStarter(starter)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-200"
              >
                <Sparkles className="h-3 w-3 text-emerald-500" strokeWidth={1.75} />
                <span>{starter.title}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Filter tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'active', label: `Em andamento (${activeCount})` },
                { id: 'completed', label: `Concluídos (${completedCount})` },
                { id: 'all', label: `Todos (${goals.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {visibleGoals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Nenhum objetivo nesta aba.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {visibleGoals.map((goal) => {
                const busy = busyIds.has(goal.id);
                const pct =
                  goal.target_minutes > 0
                    ? Math.min(
                        100,
                        Math.round((goal.logged_minutes / goal.target_minutes) * 100)
                      )
                    : 0;
                const remainingMinutes = Math.max(
                  0,
                  goal.target_minutes - goal.logged_minutes
                );
                const deadlineDiff = goal.deadline
                  ? daysUntil(goal.deadline, todayKey)
                  : null;
                const dailyPaceMinutes =
                  deadlineDiff !== null && deadlineDiff > 0 && remainingMinutes > 0
                    ? Math.ceil(remainingMinutes / deadlineDiff)
                    : null;
                const isSelectedInTimer = selectedGoalId === goal.id;
                const isDone = goal.status === 'completed';

                return (
                  <li
                    key={goal.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                      isSelectedInTimer
                        ? 'border-emerald-500 bg-emerald-50/40 dark:border-emerald-500/70 dark:bg-emerald-950/20'
                        : isDone
                          ? 'border-slate-200/80 bg-slate-50/50 opacity-85 dark:border-slate-800 dark:bg-slate-950/30'
                          : 'border-slate-200/90 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {goal.title}
                            </h3>
                            {isSelectedInTimer && (
                              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                No Timer
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {goal.category && (
                              <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                {goal.category}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              <Clock className="h-2.5 w-2.5" strokeWidth={2} />
                              Meta: {formatHours(goal.weekly_goal_minutes)}/sem
                            </span>
                            {goal.deadline && deadlineDiff !== null && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                  deadlineDiff < 0
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : deadlineDiff <= 7
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                }`}
                              >
                                <CalendarClock className="h-2.5 w-2.5" strokeWidth={2} />
                                {deadlineDiff < 0
                                  ? `Prazo vencido (${formatLocalDatePtBR(goal.deadline)})`
                                  : deadlineDiff === 0
                                    ? 'Prazo hoje'
                                    : `Faltam ${deadlineDiff}d`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => openEditModal(goal, e.currentTarget)}
                            aria-label={`Editar ${goal.title}`}
                            title="Editar objetivo"
                            className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleStatus(goal)}
                            aria-label={
                              isDone ? 'Reativar objetivo' : 'Concluir objetivo'
                            }
                            title={isDone ? 'Reativar' : 'Marcar como concluído'}
                            className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-400"
                          >
                            {isDone ? (
                              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(goal.id)}
                            aria-label={`Excluir ${goal.title}`}
                            title="Excluir objetivo"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3">
                        <ProgressBar
                          completed={Math.min(goal.logged_minutes, goal.target_minutes)}
                          total={Math.max(1, goal.target_minutes)}
                          label={`${formatHours(goal.logged_minutes)} de ${formatHours(goal.target_minutes)} (${pct}%)`}
                          barClassName={MODULE_THEMES.habits.progressBar}
                        />
                        {dailyPaceMinutes !== null && !isDone && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Ritmo sugerido: ~{dailyPaceMinutes} min/dia para bater a meta
                            no prazo.
                          </p>
                        )}
                      </div>

                      {goal.notes && (
                        <p className="mt-2.5 line-clamp-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                          {goal.notes}
                        </p>
                      )}
                    </div>

                    {!isDone && (
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickAddMinutes(goal, 25)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40"
                          >
                            +25m
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickAddMinutes(goal, 60)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/40"
                          >
                            +1h
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onFocusGoal(goal.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                        >
                          <Play className="h-3 w-3" strokeWidth={2} />
                          Focar agora
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Modal Criar / Editar Objetivo de Estudo */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-goal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeModal();
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.habits.iconPill}`}
                >
                  <GraduationCap className="h-4.5 w-4.5" strokeWidth={1.75} />
                </span>
                <div>
                  <h3
                    id="study-goal-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {editingGoal
                      ? 'Editar objetivo de estudo'
                      : 'Novo objetivo de estudo'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Defina meta de horas, ritmo semanal e prazo para acompanhar seu
                    avanço.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="study-goal-title"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Matéria, curso ou objetivo
                </label>
                <input
                  ref={titleInputRef}
                  id="study-goal-title"
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Inglês B2, Certificação AWS, Cálculo II"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="study-goal-category"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Categoria (opcional)
                </label>
                <input
                  id="study-goal-category"
                  type="text"
                  maxLength={60}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Ex.: Carreira, Faculdade, Idioma"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CATEGORY_SUGGESTIONS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="study-goal-target-hours"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Meta total (horas)
                  </label>
                  <input
                    id="study-goal-target-hours"
                    type="number"
                    min="0.5"
                    max="1500"
                    step="0.5"
                    required
                    value={targetHours}
                    onChange={(e) => setTargetHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="study-goal-weekly-hours"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Meta semanal (horas)
                  </label>
                  <input
                    id="study-goal-weekly-hours"
                    type="number"
                    min="0.5"
                    max="100"
                    step="0.5"
                    required
                    value={weeklyHours}
                    onChange={(e) => setWeeklyHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="study-goal-deadline"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Prazo / Prova (opc.)
                  </label>
                  <AppDatePicker
                    id="study-goal-deadline"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="study-goal-notes"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Próximo tópico ou material (opcional)
                </label>
                <textarea
                  id="study-goal-notes"
                  rows={2}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Módulo 4 — APIs REST + lista de exercícios"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving
                    ? 'Salvando...'
                    : editingGoal
                      ? 'Salvar alterações'
                      : 'Criar objetivo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
