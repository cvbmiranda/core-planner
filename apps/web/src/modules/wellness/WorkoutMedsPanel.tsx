import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Dumbbell,
  FileUp,
  ImagePlus,
  Loader2,
  Pencil,
  Pill,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MedicationItem,
  MedicationLog,
  WorkoutLog,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  getActiveTimeZone,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { resizeImageFileToDataUrl } from '../../shared/utils/image';
import { ApiError } from '../habits/habits.api';
import { PdfPlanImporterModal } from './PdfPlanImporterModal';
import { WorkoutScheduleCard } from './WorkoutScheduleCard';
import {
  createMedicationApi,
  createWorkoutApi,
  deleteMedicationApi,
  deleteWorkoutApi,
  fetchMedicationsWithLogs,
  fetchWorkouts,
  searchWorkoutImagesApi,
  updateWorkoutApi,
  upsertMedicationLogApi,
  type WorkoutImageSearchResult,
} from './wellness.api';

interface WorkoutMedsPanelProps {
  token: string;
  onUnauthorized: () => void;
}

function extractWorkoutGroup(notes: string | null): string | null {
  if (!notes) return null;
  const match = /^\[([^\]]+)\]/.exec(notes.trim());
  return match ? match[1].trim() : null;
}

function stripGroupPrefix(notes: string | null): string {
  if (!notes) return '';
  return notes.replace(/^\[[^\]]+\]\s*·?\s*/, '').trim();
}

function formatRestSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function WorkoutMedsPanel({ token, onUnauthorized }: WorkoutMedsPanelProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();
  const workoutsKey = `wellness:workouts:${tz}`;
  const medsKey = `wellness:meds:${todayKey}:${tz}`;

  const cachedWorkouts = getCached<WorkoutLog[]>(workoutsKey);
  const cachedMeds = getCached<{
    medications: MedicationItem[];
    logs: MedicationLog[];
  }>(medsKey);

  const [workouts, setWorkouts] = useState<WorkoutLog[]>(() => cachedWorkouts ?? []);
  const [medications, setMedications] = useState<MedicationItem[]>(
    () => cachedMeds?.medications ?? []
  );
  const [medLogs, setMedLogs] = useState<MedicationLog[]>(() => cachedMeds?.logs ?? []);
  const [loading, setLoading] = useState<boolean>(
    () => cachedWorkouts === null || cachedMeds === null
  );
  const [error, setError] = useState<string | null>(null);
  const [selectedWorkoutGroup, setSelectedWorkoutGroup] = useState<string>('all');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [autoFillingImages, setAutoFillingImages] = useState(false);

  // Rest timer (local session helper)
  const [restEndAtMs, setRestEndAtMs] = useState<number | null>(null);
  const [restRemainingSec, setRestRemainingSec] = useState<number>(0);

  // Workout create/edit modal state
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutLog | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const exerciseInputRef = useRef<HTMLInputElement | null>(null);
  const [exercise, setExercise] = useState('');
  const [groupInput, setGroupInput] = useState('');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('12');
  const [loadKg, setLoadKg] = useState('');
  const [workoutNotes, setWorkoutNotes] = useState('');
  const [workoutImage, setWorkoutImage] = useState<string | null>(null);
  const [searchingImages, setSearchingImages] = useState(false);
  const [imageResults, setImageResults] = useState<WorkoutImageSearchResult[]>([]);
  const [imageSearchFeedback, setImageSearchFeedback] = useState<string | null>(null);
  const [savingWorkout, setSavingWorkout] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Medication form
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('');
  const [savingMed, setSavingMed] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchWorkouts(token), fetchMedicationsWithLogs(token, todayKey)])
      .then(([loadedWorkouts, loadedMeds]) => {
        if (cancelled) return;
        setError(null);
        setCached(workoutsKey, loadedWorkouts);
        setCached(medsKey, loadedMeds);
        setWorkouts(loadedWorkouts);
        setMedications(loadedMeds.medications);
        setMedLogs(loadedMeds.logs);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar treinos e medicamentos.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, workoutsKey, medsKey, handleApiError]);

  // Rest countdown ticker
  useEffect(() => {
    if (!restEndAtMs) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((restEndAtMs - Date.now()) / 1000));
      setRestRemainingSec(rem);
      if (rem === 0) {
        setRestEndAtMs(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [restEndAtMs]);

  const closeWorkoutModal = useCallback(() => {
    setWorkoutModalOpen(false);
    setEditingWorkout(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!workoutModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingWorkout) {
        event.preventDefault();
        closeWorkoutModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workoutModalOpen, savingWorkout, closeWorkoutModal]);

  const openNewWorkoutModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingWorkout(null);
    setExercise('');
    setGroupInput(selectedWorkoutGroup !== 'all' ? selectedWorkoutGroup : '');
    setSets('3');
    setReps('12');
    setLoadKg('');
    setWorkoutNotes('');
    setWorkoutImage(null);
    setImageResults([]);
    setImageSearchFeedback(null);
    setWorkoutModalOpen(true);
    requestAnimationFrame(() => {
      exerciseInputRef.current?.focus();
    });
  };

  const openEditWorkoutModal = (w: WorkoutLog, trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingWorkout(w);
    setExercise(w.exercise);
    setGroupInput(extractWorkoutGroup(w.notes) ?? '');
    setSets(String(w.sets));
    setReps(String(w.reps));
    setLoadKg(w.load_kg !== null ? String(w.load_kg) : '');
    setWorkoutNotes(stripGroupPrefix(w.notes));
    setWorkoutImage(w.image_url);
    setImageResults([]);
    setImageSearchFeedback(null);
    setWorkoutModalOpen(true);
    requestAnimationFrame(() => {
      exerciseInputRef.current?.focus();
    });
  };

  const handleSearchWorkoutImages = async () => {
    const query = exercise.trim();
    if (query.length < 2) {
      setImageSearchFeedback('Digite o nome do exercício antes de buscar imagens.');
      exerciseInputRef.current?.focus();
      return;
    }

    setSearchingImages(true);
    setImageSearchFeedback(null);
    try {
      const results = await searchWorkoutImagesApi(token, query);
      setImageResults(results);
      if (results.length === 0) {
        setImageSearchFeedback(
          'Nenhuma imagem encontrada para esse nome. Tente um termo mais simples (ex.: Supino, Agachamento) ou envie uma foto.'
        );
      }
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao buscar imagens de exercício.');
    } finally {
      setSearchingImages(false);
    }
  };

  const handleWorkoutImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setWorkoutImage(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  };

  const handleSaveWorkout = async (event: FormEvent) => {
    event.preventDefault();
    if (savingWorkout) return;

    const trimmed = exercise.trim();
    const parsedSets = Number(sets);
    const parsedReps = Number(reps);
    const parsedLoad = loadKg.trim() ? Number(loadKg.replace(',', '.')) : null;

    if (!trimmed || !Number.isInteger(parsedSets) || !Number.isInteger(parsedReps)) {
      setError('Informe exercício, séries e repetições válidas.');
      return;
    }
    if (parsedLoad !== null && (!Number.isFinite(parsedLoad) || parsedLoad < 0)) {
      setError('Informe uma carga válida em kg.');
      return;
    }

    const composedNotes = [
      groupInput.trim() ? `[${groupInput.trim()}]` : '',
      workoutNotes.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    setSavingWorkout(true);
    setError(null);
    try {
      if (editingWorkout) {
        const updated = await updateWorkoutApi(token, editingWorkout.id, {
          exercise: trimmed,
          sets: parsedSets,
          reps: parsedReps,
          load_kg: parsedLoad,
          notes: composedNotes || null,
          image_url: workoutImage,
        });
        setWorkouts((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      } else {
        const created = await createWorkoutApi(token, {
          performed_date: todayKey,
          exercise: trimmed,
          sets: parsedSets,
          reps: parsedReps,
          load_kg: parsedLoad,
          notes: composedNotes || null,
          image_url: workoutImage,
        });
        setWorkouts((prev) => [created, ...prev]);
      }
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
      closeWorkoutModal();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar exercício.');
    } finally {
      setSavingWorkout(false);
    }
  };

  const handleAutoFillImages = async (targets: WorkoutLog[]) => {
    const missing = targets.filter((w) => !w.image_url);
    if (missing.length === 0 || autoFillingImages) return;

    setAutoFillingImages(true);
    setError(null);
    try {
      for (const item of missing) {
        const found = await searchWorkoutImagesApi(token, item.exercise);
        const best = found[0];
        if (!best) continue;
        const updated = await updateWorkoutApi(token, item.id, {
          image_url: best.image_url,
        });
        setWorkouts((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      }
      invalidateCachePrefix('wellness:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao buscar imagens automaticamente.');
    } finally {
      setAutoFillingImages(false);
    }
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    setBusyIds((prev) => new Set(prev).add(workoutId));
    setError(null);
    try {
      await deleteWorkoutApi(token, workoutId);
      setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
      setCheckedIds((prev) => {
        const next = new Set(prev);
        next.delete(workoutId);
        return next;
      });
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao remover treino.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(workoutId);
        return next;
      });
    }
  };

  const handleCreateMedication = async (event: FormEvent) => {
    event.preventDefault();
    if (savingMed) return;
    const trimmed = medName.trim();
    if (!trimmed) {
      setError('Informe o nome do medicamento ou suplemento.');
      return;
    }

    setSavingMed(true);
    setError(null);
    try {
      const created = await createMedicationApi(token, {
        name: trimmed,
        dosage: medDosage.trim() || null,
        schedule_time: medTime.trim() || null,
      });
      setMedications((prev) => [created, ...prev]);
      setMedName('');
      setMedDosage('');
      setMedTime('');
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao adicionar medicamento.');
    } finally {
      setSavingMed(false);
    }
  };

  const handleToggleMedication = async (med: MedicationItem, currentlyTaken: boolean) => {
    setBusyIds((prev) => new Set(prev).add(med.id));
    setError(null);
    try {
      const saved = await upsertMedicationLogApi(
        token,
        med.id,
        todayKey,
        !currentlyTaken
      );
      setMedLogs((prev) => {
        const idx = prev.findIndex((l) => l.medication_id === med.id);
        if (idx === -1) return [...prev, saved];
        const next = [...prev];
        next[idx] = saved;
        return next;
      });
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar registro de medicamento.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(med.id);
        return next;
      });
    }
  };

  const handleDeleteMedication = async (medId: string) => {
    setBusyIds((prev) => new Set(prev).add(medId));
    setError(null);
    try {
      await deleteMedicationApi(token, medId);
      setMedications((prev) => prev.filter((m) => m.id !== medId));
      setMedLogs((prev) => prev.filter((l) => l.medication_id !== medId));
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir medicamento.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(medId);
        return next;
      });
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Carregando treinos e medicamentos...
      </div>
    );
  }

  const takenByMedId = new Map<string, boolean>();
  for (const log of medLogs) {
    takenByMedId.set(log.medication_id, log.taken);
  }
  const takenCount = medications.filter((m) => takenByMedId.get(m.id)).length;

  const workoutGroups: string[] = [];
  for (const w of workouts) {
    const grp = extractWorkoutGroup(w.notes);
    if (grp && !workoutGroups.includes(grp)) {
      workoutGroups.push(grp);
    }
  }
  workoutGroups.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

  const activeGroup =
    selectedWorkoutGroup !== 'all' && workoutGroups.includes(selectedWorkoutGroup)
      ? selectedWorkoutGroup
      : 'all';
  const visibleWorkouts =
    activeGroup === 'all'
      ? workouts
      : workouts.filter((w) => extractWorkoutGroup(w.notes) === activeGroup);

  const missingImageCount = visibleWorkouts.filter((w) => !w.image_url).length;
  const doneInView = visibleWorkouts.filter((w) => checkedIds.has(w.id)).length;

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* TREINOS — Visualização rica com imagens reais, divisão ordenada e timer de descanso */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
            >
              <Dumbbell className="h-4.5 w-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Treino &amp; Séries
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Acompanhe divisões, imagens de execução, cargas e descanso.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {missingImageCount > 0 && (
              <button
                type="button"
                disabled={autoFillingImages}
                onClick={() => void handleAutoFillImages(visibleWorkouts)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 disabled:opacity-50 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25"
              >
                {autoFillingImages ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                {autoFillingImages
                  ? 'Buscando imagens...'
                  : `Buscar imagens (${missingImageCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-100 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300 dark:hover:bg-orange-950"
            >
              <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
              Importar PDF
            </button>
            <button
              type="button"
              onClick={(e) => openNewWorkoutModal(e.currentTarget)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Novo exercício
            </button>
          </div>
        </div>

        <WorkoutScheduleCard
          token={token}
          availableSplits={workoutGroups}
          onSelectSplit={(split) => setSelectedWorkoutGroup(split)}
          onUnauthorized={onUnauthorized}
        />

        {/* Barra de divisão + cronômetro rápido de descanso */}
        {workouts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div
              role="tablist"
              aria-label="Filtrar divisão de treino"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeGroup === 'all'}
                onClick={() => setSelectedWorkoutGroup('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  activeGroup === 'all'
                    ? 'bg-orange-600 text-white dark:bg-orange-500'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Todos ({workouts.length})
              </button>
              {workoutGroups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  role="tab"
                  aria-selected={activeGroup === grp}
                  onClick={() => setSelectedWorkoutGroup(grp)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    activeGroup === grp
                      ? 'bg-orange-600 text-white dark:bg-orange-500'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            {/* Timer rápido de descanso */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-950/50">
              <Timer className="h-3.5 w-3.5 text-orange-500" strokeWidth={1.75} />
              {restRemainingSec > 0 ? (
                <>
                  <span className="text-xs font-bold tabular-nums text-orange-600 dark:text-orange-400">
                    {formatRestSeconds(restRemainingSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRestEndAtMs(null);
                      setRestRemainingSec(0);
                    }}
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    Zerar
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Descanso:
                  </span>
                  {[60, 90, 120].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setRestEndAtMs(Date.now() + sec * 1000)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 hover:bg-orange-100 hover:text-orange-700 dark:text-slate-200 dark:hover:bg-orange-950/60 dark:hover:text-orange-300"
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Progresso da sessão atual */}
        {visibleWorkouts.length > 0 && doneInView > 0 && (
          <div className="mt-3">
            <ProgressBar
              completed={doneInView}
              total={visibleWorkouts.length}
              label="Progresso da sessão"
              barClassName={MODULE_THEMES.meals.progressBar}
            />
          </div>
        )}

        {visibleWorkouts.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
            <Dumbbell className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              Nenhum exercício cadastrado ainda
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Importe seu PDF de treino ou cadastre exercícios manualmente com fotos de
              execução.
            </p>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleWorkouts.map((w) => {
              const groupBadge = extractWorkoutGroup(w.notes);
              const detailNotes = stripGroupPrefix(w.notes);
              const done = checkedIds.has(w.id);
              const showImage = Boolean(w.image_url) && !failedImages[w.image_url!];

              return (
                <li
                  key={w.id}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                    done
                      ? 'border-emerald-300/70 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                      : 'border-slate-200/80 bg-slate-50/60 hover:border-orange-300/70 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-orange-800/70'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {showImage ? (
                      <button
                        type="button"
                        onClick={(e) => openEditWorkoutModal(w, e.currentTarget)}
                        title="Trocar imagem do exercício"
                        className="group relative h-24 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-xs dark:border-slate-700"
                      >
                        <img
                          src={w.image_url!}
                          alt={`Execução de ${w.exercise}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [w.image_url!]: true,
                            }))
                          }
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => openEditWorkoutModal(w, e.currentTarget)}
                        title="Adicionar imagem do exercício"
                        className="flex h-24 w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white/80 text-slate-400 transition-colors hover:border-orange-400 hover:text-orange-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500 dark:hover:border-orange-600 dark:hover:text-orange-400"
                      >
                        <Dumbbell className="h-5 w-5" strokeWidth={1.75} />
                        <span className="text-[10px] font-medium">+ Foto</span>
                      </button>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCheckedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(w.id)) next.delete(w.id);
                              else next.add(w.id);
                              return next;
                            })
                          }
                          className="flex min-w-0 items-start gap-1.5 text-left"
                        >
                          {done ? (
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                              strokeWidth={2}
                            />
                          ) : (
                            <Circle
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                              strokeWidth={1.75}
                            />
                          )}
                          <span
                            className={`text-sm font-semibold leading-snug ${
                              done
                                ? 'text-slate-400 line-through dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {w.exercise}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={busyIds.has(w.id)}
                            onClick={(e) => openEditWorkoutModal(w, e.currentTarget)}
                            aria-label={`Editar ${w.exercise}`}
                            title="Editar exercício"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            disabled={busyIds.has(w.id)}
                            onClick={() => void handleDeleteWorkout(w.id)}
                            aria-label={`Remover treino ${w.exercise}`}
                            title="Excluir exercício"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-orange-500/12 px-2 py-0.5 text-[11px] font-bold tabular-nums text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                          {w.sets} × {w.reps}
                        </span>
                        {w.load_kg !== null && (
                          <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {w.load_kg} kg
                          </span>
                        )}
                        {groupBadge && activeGroup === 'all' && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                            {groupBadge}
                          </span>
                        )}
                      </div>

                      {detailNotes && (
                        <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {detailNotes}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* REMÉDIOS & SUPLEMENTOS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
            >
              <Pill className="h-4.5 w-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Remédios &amp; Suplementos
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Checklist diário de {formatLocalDatePtBR(todayKey)}
              </p>
            </div>
          </div>
          {medications.length > 0 && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              {takenCount}/{medications.length} tomados hoje
            </span>
          )}
        </div>

        <form
          onSubmit={handleCreateMedication}
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <label
              htmlFor="med-name-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Nome
            </label>
            <input
              id="med-name-input"
              type="text"
              required
              maxLength={120}
              value={medName}
              onChange={(event) => setMedName(event.target.value)}
              placeholder="Ex.: Creatina / Vitamina D"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="med-dosage-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Dose (opcional)
            </label>
            <input
              id="med-dosage-input"
              type="text"
              maxLength={80}
              value={medDosage}
              onChange={(event) => setMedDosage(event.target.value)}
              placeholder="Ex.: 5g"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="med-time-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Horário
            </label>
            <input
              id="med-time-input"
              type="text"
              maxLength={40}
              value={medTime}
              onChange={(event) => setMedTime(event.target.value)}
              placeholder="08:00"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={savingMed}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              {savingMed ? '...' : 'Adicionar'}
            </button>
          </div>
        </form>

        {medications.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Nenhum medicamento ou suplemento cadastrado ainda.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {medications.map((med) => {
              const taken = takenByMedId.get(med.id) ?? false;
              const busy = busyIds.has(med.id);
              return (
                <li
                  key={med.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-950/30"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleMedication(med, taken)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-50"
                  >
                    {taken ? (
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
                          taken
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {med.name}
                      </p>
                      {(med.dosage || med.schedule_time) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {[med.dosage, med.schedule_time].filter(Boolean).join(' • ')}
                        </p>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteMedication(med.id)}
                    aria-label={`Excluir ${med.name}`}
                    className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Modal de Criar / Editar Exercício com busca de imagem real */}
      {workoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workout-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingWorkout) closeWorkoutModal();
          }}
        >
          <div className="cp-section-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
                >
                  <Dumbbell className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 id="workout-modal-title" className="text-base font-semibold">
                  {editingWorkout ? 'Editar exercício' : 'Novo exercício'}
                </h2>
              </div>
              <button
                type="button"
                disabled={savingWorkout}
                onClick={closeWorkoutModal}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleSaveWorkout} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="modal-workout-exercise"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Exercício
                  </label>
                  <input
                    id="modal-workout-exercise"
                    ref={exerciseInputRef}
                    type="text"
                    required
                    maxLength={120}
                    value={exercise}
                    onChange={(e) => setExercise(e.target.value)}
                    placeholder="Ex.: Supino inclinado"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-workout-group"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Divisão / Treino (opcional)
                  </label>
                  <input
                    id="modal-workout-group"
                    type="text"
                    maxLength={60}
                    value={groupInput}
                    onChange={(e) => setGroupInput(e.target.value)}
                    placeholder="Ex.: DIA 1 — SUPERIOR A"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Busca automática de imagem + upload manual */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Imagem de execução (opcional)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={searchingImages || savingWorkout}
                      onClick={() => void handleSearchWorkoutImages()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-medium text-orange-700 transition-colors hover:bg-orange-100 disabled:opacity-50 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25"
                    >
                      {searchingImages ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      {searchingImages ? 'Buscando...' : 'Buscar imagem'}
                    </button>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                      <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Enviar foto</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleWorkoutImageChange(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {workoutImage && (
                  <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    <img
                      src={workoutImage}
                      alt="Prévia do exercício"
                      referrerPolicy="no-referrer"
                      className="h-14 w-20 shrink-0 rounded-md object-cover shadow-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                        Imagem selecionada
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Será exibida no card deste exercício.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWorkoutImage(null)}
                      aria-label="Remover imagem"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Remover
                    </button>
                  </div>
                )}

                {imageSearchFeedback && (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {imageSearchFeedback}
                  </p>
                )}

                {imageResults.length > 0 && (
                  <div className="mt-2.5">
                    <p className="mb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Clique em uma foto para selecionar:
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {imageResults.map((item) => {
                        const selected = workoutImage === item.image_url;
                        return (
                          <button
                            key={item.image_url}
                            type="button"
                            onClick={() => setWorkoutImage(item.image_url)}
                            title={item.name}
                            className={`group relative overflow-hidden rounded-lg border p-1 text-left transition-all ${
                              selected
                                ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/30 dark:bg-orange-950/40'
                                : 'border-slate-200 bg-white hover:border-orange-300 dark:border-slate-700 dark:bg-slate-900'
                            }`}
                          >
                            <img
                              src={item.image_url}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="aspect-[4/3] w-full rounded object-cover"
                            />
                            <p className="mt-1 truncate text-[10px] font-medium text-slate-700 dark:text-slate-200">
                              {item.name}
                            </p>
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-orange-600 text-white shadow-xs">
                                <Check className="h-3 w-3" strokeWidth={2.5} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="modal-workout-sets"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Séries
                  </label>
                  <input
                    id="modal-workout-sets"
                    type="number"
                    required
                    min={1}
                    max={100}
                    value={sets}
                    onChange={(e) => setSets(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-workout-reps"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Repetições
                  </label>
                  <input
                    id="modal-workout-reps"
                    type="number"
                    required
                    min={1}
                    max={1000}
                    value={reps}
                    onChange={(e) => setReps(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-workout-load"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Carga (kg)
                  </label>
                  <input
                    id="modal-workout-load"
                    type="text"
                    inputMode="decimal"
                    value={loadKg}
                    onChange={(e) => setLoadKg(e.target.value)}
                    placeholder="Opcional"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-workout-notes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Observações / descanso (opcional)
                </label>
                <textarea
                  id="modal-workout-notes"
                  rows={2}
                  maxLength={320}
                  value={workoutNotes}
                  onChange={(e) => setWorkoutNotes(e.target.value)}
                  placeholder="Ex.: Descanso 90s · Controle a descida"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingWorkout}
                  onClick={closeWorkoutModal}
                  className="min-h-10 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingWorkout}
                  className="min-h-10 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500"
                >
                  {savingWorkout
                    ? 'Salvando...'
                    : editingWorkout
                      ? 'Salvar alterações'
                      : 'Salvar exercício'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pdfModalOpen && (
        <PdfPlanImporterModal
          token={token}
          mode="workout"
          onClose={() => setPdfModalOpen(false)}
          onImported={async () => {
            const loaded = await fetchWorkouts(token);
            setWorkouts(loaded);
            setCached(workoutsKey, loaded);
            invalidateCachePrefix('wellness:');
            invalidateCachePrefix('dashboard:');
          }}
        />
      )}
    </div>
  );
}
