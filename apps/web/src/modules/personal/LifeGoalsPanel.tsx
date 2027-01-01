import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ImagePlus,
  Link2,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type {
  Book,
  DreamBoardItem,
  Habit,
  LifeGoal,
  LifeGoalCategory,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { formatLocalDatePtBR } from '../../shared/utils/date';
import { resizeImageFileToDataUrl } from '../../shared/utils/image';
import { ApiError, fetchHabits } from '../habits/habits.api';
import { fetchBooks } from '../reading/reading.api';
import {
  createDreamBoardItemApi,
  createLifeGoalApi,
  createLifeGoalSubtaskApi,
  deleteDreamBoardItemApi,
  deleteLifeGoalApi,
  deleteLifeGoalSubtaskApi,
  fetchDreamBoard,
  fetchLifeGoals,
  toggleLifeGoalSubtaskApi,
  updateLifeGoalApi,
} from './personal.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface LifeGoalsPanelProps {
  token: string;
  onUnauthorized: () => void;
}

const CATEGORIES: Array<{ id: LifeGoalCategory; label: string }> = [
  { id: 'pessoal', label: 'Pessoal' },
  { id: 'saude', label: 'Saúde' },
  { id: 'carreira', label: 'Carreira' },
  { id: 'estudos', label: 'Estudos' },
  { id: 'financas', label: 'Finanças' },
  { id: 'leitura', label: 'Leitura' },
];

export function LifeGoalsPanel({ token, onUnauthorized }: LifeGoalsPanelProps) {
  const [view, setView] = useState<'goals' | 'dreams'>('goals');
  const [goals, setGoals] = useState<LifeGoal[]>([]);
  const [dreams, setDreams] = useState<DreamBoardItem[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | LifeGoalCategory>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New goal form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LifeGoalCategory>('pessoal');
  const [targetDate, setTargetDate] = useState('');
  const [linkedHabitId, setLinkedHabitId] = useState('');
  const [linkedBookId, setLinkedBookId] = useState('');
  const [targetCount, setTargetCount] = useState('15');
  const [savingGoal, setSavingGoal] = useState(false);

  // Inline subtask draft per goal
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Dream board form
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamCategory, setDreamCategory] = useState('vida');
  const [dreamYear, setDreamYear] = useState('');
  const [dreamNote, setDreamNote] = useState('');
  const [dreamImage, setDreamImage] = useState<string | null>(null);
  const [savingDream, setSavingDream] = useState(false);

  const handleErr = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      onUnauthorized();
      return;
    }
    setError(err instanceof Error ? err.message : fallback);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchLifeGoals(token),
      fetchDreamBoard(token),
      fetchHabits(token, false).catch(() => []),
      fetchBooks(token).catch(() => []),
    ])
      .then(([g, d, h, b]) => {
        if (cancelled) return;
        setGoals(g);
        setDreams(d);
        setHabits(h);
        setBooks(b);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 401) {
            onUnauthorized();
            return;
          }
          setError(
            err instanceof Error ? err.message : 'Não foi possível carregar metas.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const reloadGoals = async () => {
    const refreshed = await fetchLifeGoals(token);
    setGoals(refreshed);
  };

  const handleCreateGoal = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || savingGoal) return;
    setSavingGoal(true);
    setError(null);
    try {
      const created = await createLifeGoalApi(token, {
        title: title.trim(),
        category,
        target_date: targetDate.trim() || null,
        linked_habit_id: linkedHabitId || null,
        linked_book_id: linkedBookId || null,
        target_count: Math.max(1, Math.min(10000, Number(targetCount) || 10)),
      });
      setGoals((prev) => [created, ...prev]);
      setTitle('');
      setTargetDate('');
      setLinkedHabitId('');
      setLinkedBookId('');
    } catch (err: unknown) {
      handleErr(err, 'Erro ao criar meta.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleAddSubtask = async (goalId: string) => {
    const text = (subtaskDrafts[goalId] ?? '').trim();
    if (!text) return;
    setError(null);
    try {
      await createLifeGoalSubtaskApi(token, goalId, text);
      setSubtaskDrafts((prev) => ({ ...prev, [goalId]: '' }));
      await reloadGoals();
    } catch (err: unknown) {
      handleErr(err, 'Erro ao adicionar subtarefa.');
    }
  };

  const handleToggleSubtask = async (subtaskId: string, nextCompleted: boolean) => {
    setError(null);
    try {
      await toggleLifeGoalSubtaskApi(token, subtaskId, nextCompleted);
      await reloadGoals();
    } catch (err: unknown) {
      handleErr(err, 'Erro ao atualizar subtarefa.');
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    setError(null);
    try {
      await deleteLifeGoalSubtaskApi(token, subtaskId);
      await reloadGoals();
    } catch (err: unknown) {
      handleErr(err, 'Erro ao remover subtarefa.');
    }
  };

  const handleToggleGoalComplete = async (goal: LifeGoal) => {
    setError(null);
    try {
      const nextStatus = goal.status === 'completed' ? 'active' : 'completed';
      const updated = await updateLifeGoalApi(token, goal.id, { status: nextStatus });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    } catch (err: unknown) {
      handleErr(err, 'Erro ao atualizar meta.');
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    setError(null);
    try {
      await deleteLifeGoalApi(token, goalId);
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
    } catch (err: unknown) {
      handleErr(err, 'Erro ao excluir meta.');
    }
  };

  const handleDreamImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 480);
      setDreamImage(dataUrl);
    } catch {
      setError('Não foi possível ler a imagem selecionada.');
    }
  };

  const handleCreateDream = async (event: FormEvent) => {
    event.preventDefault();
    if (!dreamTitle.trim() || savingDream) return;
    setSavingDream(true);
    setError(null);
    try {
      const created = await createDreamBoardItemApi(token, {
        title: dreamTitle.trim(),
        category: dreamCategory.trim() || 'vida',
        target_year: dreamYear.trim() ? Number(dreamYear) : null,
        note: dreamNote.trim() || null,
        image_url: dreamImage,
      });
      setDreams((prev) => [created, ...prev]);
      setDreamTitle('');
      setDreamYear('');
      setDreamNote('');
      setDreamImage(null);
    } catch (err: unknown) {
      handleErr(err, 'Erro ao adicionar item no quadro de sonhos.');
    } finally {
      setSavingDream(false);
    }
  };

  const handleDeleteDream = async (id: string) => {
    setError(null);
    try {
      await deleteDreamBoardItemApi(token, id);
      setDreams((prev) => prev.filter((d) => d.id !== id));
    } catch (err: unknown) {
      handleErr(err, 'Erro ao remover item.');
    }
  };

  const visibleGoals =
    categoryFilter === 'all' ? goals : goals.filter((g) => g.category === categoryFilter);

  return (
    <div className="space-y-5">
      {/* Sub-aba Metas | Quadro de Sonhos */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Alternar entre Metas e Quadro de Sonhos"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            aria-pressed={view === 'goals'}
            onClick={() => setView('goals')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              view === 'goals'
                ? 'bg-rose-600 text-white dark:bg-rose-500'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Target className="h-3.5 w-3.5" strokeWidth={1.75} />
            Metas ({goals.length})
          </button>
          <button
            type="button"
            aria-pressed={view === 'dreams'}
            onClick={() => setView('dreams')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              view === 'dreams'
                ? 'bg-rose-600 text-white dark:bg-rose-500'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            Quadro de sonhos ({dreams.length})
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando metas...
        </div>
      ) : view === 'goals' ? (
        <>
          {/* Formulário de nova meta ligada a hábito / livro */}
          <form
            onSubmit={(e) => void handleCreateGoal(e)}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nova meta com progresso automático
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Correr 20 vezes ou concluir livro técnico"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-950/60"
              />
              <AppSelect
                value={category}
                onChange={(e) => setCategory(e.target.value as LifeGoalCategory)}
                aria-label="Categoria da meta"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <AppSelect
                value={linkedHabitId}
                onChange={(e) => setLinkedHabitId(e.target.value)}
                aria-label="Vincular hábito"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60"
              >
                <option value="">Sem hábito vinculado</option>
                {habits.map((h) => (
                  <option key={h.id} value={h.id}>
                    Hábito: {h.title}
                  </option>
                ))}
              </AppSelect>

              <AppSelect
                value={linkedBookId}
                onChange={(e) => setLinkedBookId(e.target.value)}
                aria-label="Vincular livro"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60"
              >
                <option value="">Sem livro vinculado</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    Livro: {b.title}
                  </option>
                ))}
              </AppSelect>

              <input
                type="number"
                min={1}
                max={10000}
                value={targetCount}
                onChange={(e) => setTargetCount(e.target.value)}
                placeholder="Meta check-ins"
                aria-label="Meta de check-ins do hábito"
                disabled={!linkedHabitId}
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950/60"
              />

              <AppDatePicker
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                aria-label="Data alvo opcional"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950/60"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingGoal || !title.trim()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                {savingGoal ? 'Salvando...' : 'Criar meta'}
              </button>
            </div>
          </form>

          {/* Filtro por categoria */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
              className={`min-h-9 rounded-full px-3 text-xs font-semibold ${
                categoryFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Todas ({goals.length})
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categoryFilter === c.id}
                onClick={() => setCategoryFilter(c.id)}
                className={`min-h-9 rounded-full px-3 text-xs font-semibold ${
                  categoryFilter === c.id
                    ? 'bg-rose-600 text-white dark:bg-rose-500'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {visibleGoals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Nenhuma meta nesta categoria. Vincule um hábito ou livro para acompanhar o
              progresso automaticamente.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {visibleGoals.map((goal) => (
                <article
                  key={goal.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            {goal.category}
                          </span>
                          {goal.target_date && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Prazo: {formatLocalDatePtBR(goal.target_date)}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {goal.title}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleGoalComplete(goal)}
                          aria-label={
                            goal.status === 'completed'
                              ? 'Reabrir meta'
                              : 'Marcar meta como concluída'
                          }
                          className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border ${
                            goal.status === 'completed'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteGoal(goal.id)}
                          aria-label={`Excluir meta ${goal.title}`}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3">
                      <ProgressBar
                        completed={goal.progress_pct}
                        total={100}
                        label={`Progresso automático (${goal.progress_pct}%)`}
                        barClassName="bg-rose-600 dark:bg-rose-400"
                      />
                    </div>

                    {/* Vínculos explícitos */}
                    {(goal.linked_habit_title || goal.linked_book_title) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
                        {goal.linked_habit_title && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <Link2 className="h-3 w-3" />
                            {goal.linked_habit_title}: {goal.linked_habit_checkins}/
                            {goal.target_count}
                          </span>
                        )}
                        {goal.linked_book_title && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2 py-1 font-medium text-violet-800 dark:bg-violet-950/50 dark:text-violet-300">
                            <BookOpen className="h-3 w-3" />
                            {goal.linked_book_title}: {goal.linked_book_current_page ?? 0}
                            /{goal.linked_book_total_pages ?? 0} pág
                          </span>
                        )}
                      </div>
                    )}

                    {/* Subtarefas */}
                    <div className="mt-3 space-y-1.5">
                      {goal.subtasks.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleSubtask(sub.id, !sub.completed)
                            }
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                sub.completed
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {sub.completed && <Check className="h-3 w-3" />}
                            </span>
                            <span
                              className={
                                sub.completed ? 'text-slate-400 line-through' : ''
                              }
                            >
                              {sub.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubtask(sub.id)}
                            aria-label={`Remover subtarefa ${sub.title}`}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={subtaskDrafts[goal.id] ?? ''}
                          onChange={(e) =>
                            setSubtaskDrafts((prev) => ({
                              ...prev,
                              [goal.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddSubtask(goal.id);
                            }
                          }}
                          placeholder="Nova subtarefa..."
                          aria-label={`Nova subtarefa para ${goal.title}`}
                          className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddSubtask(goal.id)}
                          className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          + Etapa
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        /* QUADRO DE SONHOS OPCIONAL */
        <>
          <form
            onSubmit={(e) => void handleCreateDream(e)}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Adicionar ao Quadro de Sonhos
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                maxLength={120}
                value={dreamTitle}
                onChange={(e) => setDreamTitle(e.target.value)}
                placeholder="Ex.: Conhecer o Japão, Casa própria..."
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-950/60"
              />
              <input
                type="number"
                min={2024}
                max={2100}
                value={dreamYear}
                onChange={(e) => setDreamYear(e.target.value)}
                placeholder="Ano alvo (ex.: 2028)"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950/60"
              />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                maxLength={40}
                value={dreamCategory}
                onChange={(e) => setDreamCategory(e.target.value)}
                placeholder="Categoria (ex.: viagem, carreira)"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950/60"
              />
              <input
                type="text"
                maxLength={500}
                value={dreamNote}
                onChange={(e) => setDreamNote(e.target.value)}
                placeholder="Nota inspiradora (opcional)"
                className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-950/60"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
                {dreamImage ? 'Imagem pronta (trocar)' : 'Adicionar imagem (opcional)'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleDreamImageUpload(e)}
                  className="sr-only"
                />
              </label>
              <button
                type="submit"
                disabled={savingDream || !dreamTitle.trim()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                {savingDream ? 'Salvando...' : 'Salvar sonho'}
              </button>
            </div>
          </form>

          {dreams.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Seu quadro de sonhos está vazio. Adicione projetos futuros, viagens ou
              conquistas que deseja visualizar.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {dreams.map((item) => (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  {item.image_url && (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      loading="lazy"
                      className="h-40 w-full object-cover"
                    />
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold uppercase text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            {item.category}
                          </span>
                          {item.target_year && (
                            <span className="font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                              {item.target_year}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDream(item.id)}
                        aria-label={`Remover sonho ${item.title}`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {item.note && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.note}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
