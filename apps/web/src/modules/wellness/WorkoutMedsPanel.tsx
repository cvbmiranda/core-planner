import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  CheckCircle2,
  Circle,
  Dumbbell,
  FileUp,
  ImagePlus,
  Pill,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MedicationItem,
  MedicationLog,
  WorkoutLog,
} from '@core-planner/shared-types';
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
import {
  createMedicationApi,
  createWorkoutApi,
  deleteMedicationApi,
  deleteWorkoutApi,
  fetchMedicationsWithLogs,
  fetchWorkouts,
  upsertMedicationLogApi,
} from './wellness.api';

interface WorkoutMedsPanelProps {
  token: string;
  onUnauthorized: () => void;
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

  // Workout form
  const [exercise, setExercise] = useState('');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('12');
  const [loadKg, setLoadKg] = useState('');
  const [workoutImage, setWorkoutImage] = useState<string | null>(null);
  const [savingWorkout, setSavingWorkout] = useState(false);
  const [selectedWorkoutGroup, setSelectedWorkoutGroup] = useState<string>('all');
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

  const handleWorkoutImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 260);
      setWorkoutImage(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  };

  const handleCreateWorkout = async (event: FormEvent) => {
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

    setSavingWorkout(true);
    setError(null);
    try {
      const created = await createWorkoutApi(token, {
        performed_date: todayKey,
        exercise: trimmed,
        sets: parsedSets,
        reps: parsedReps,
        load_kg: parsedLoad,
        image_url: workoutImage,
      });
      setWorkouts((prev) => [created, ...prev]);
      setExercise('');
      setLoadKg('');
      setWorkoutImage(null);
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao registrar treino.');
    } finally {
      setSavingWorkout(false);
    }
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    setBusyIds((prev) => new Set(prev).add(workoutId));
    setError(null);
    try {
      await deleteWorkoutApi(token, workoutId);
      setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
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

  const extractWorkoutGroup = (notes: string | null): string | null => {
    if (!notes) return null;
    const match = /^\[([^\]]+)\]/.exec(notes.trim());
    return match ? match[1].trim() : null;
  };

  const stripGroupPrefix = (notes: string | null): string => {
    if (!notes) return '';
    return notes.replace(/^\[[^\]]+\]\s*·?\s*/, '').trim();
  };

  const workoutGroups: string[] = [];
  for (const w of workouts) {
    const grp = extractWorkoutGroup(w.notes);
    if (grp && !workoutGroups.includes(grp)) {
      workoutGroups.push(grp);
    }
  }
  const activeGroup =
    selectedWorkoutGroup !== 'all' && workoutGroups.includes(selectedWorkoutGroup)
      ? selectedWorkoutGroup
      : 'all';
  const visibleWorkouts =
    activeGroup === 'all'
      ? workouts
      : workouts.filter((w) => extractWorkoutGroup(w.notes) === activeGroup);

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

      {/* Treinos */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
            >
              <Dumbbell className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Treino &amp; Séries
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Registre exercícios, séries, repetições, carga e imagem ilustrativa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-100 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300 dark:hover:bg-orange-950"
          >
            <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            Importar PDF
          </button>
        </div>

        <form
          onSubmit={handleCreateWorkout}
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <label
              htmlFor="workout-exercise-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Exercício
            </label>
            <input
              id="workout-exercise-input"
              type="text"
              required
              maxLength={120}
              value={exercise}
              onChange={(event) => setExercise(event.target.value)}
              placeholder="Ex.: Agachamento"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="workout-sets-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Séries
            </label>
            <input
              id="workout-sets-input"
              type="number"
              required
              min={1}
              max={100}
              value={sets}
              onChange={(event) => setSets(event.target.value)}
              placeholder="3"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="workout-reps-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Repetições
            </label>
            <input
              id="workout-reps-input"
              type="number"
              required
              min={1}
              max={1000}
              value={reps}
              onChange={(event) => setReps(event.target.value)}
              placeholder="12"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="workout-load-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Carga (kg)
            </label>
            <input
              id="workout-load-input"
              type="text"
              inputMode="decimal"
              value={loadKg}
              onChange={(event) => setLoadKg(event.target.value)}
              placeholder="Opcional"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-12">
            <div className="flex items-center gap-2">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{workoutImage ? 'Trocar imagem' : 'Imagem (opcional)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => void handleWorkoutImageChange(event)}
                  className="sr-only"
                />
              </label>
              {workoutImage && (
                <div className="flex items-center gap-1.5">
                  <img
                    src={workoutImage}
                    alt="Prévia do exercício"
                    className="h-9 w-9 rounded-md border border-slate-200 object-cover dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setWorkoutImage(null)}
                    aria-label="Remover imagem do exercício"
                    className="rounded p-1 text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={savingWorkout}
              className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              {savingWorkout ? 'Salvando...' : 'Registrar série'}
            </button>
          </div>
        </form>

        {workoutGroups.length > 0 && (
          <div
            role="tablist"
            aria-label="Filtrar divisão de treino"
            className="mt-4 flex flex-wrap gap-1.5"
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
        )}

        {visibleWorkouts.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Nenhum treino registrado ainda.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
            {visibleWorkouts.map((w) => {
              const groupBadge = extractWorkoutGroup(w.notes);
              const detailNotes = stripGroupPrefix(w.notes);
              return (
                <li
                  key={w.id}
                  className="flex items-start justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800/80 dark:bg-slate-950/30"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    {w.image_url && (
                      <img
                        src={w.image_url}
                        alt={`Ilustração de ${w.exercise}`}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {w.exercise}
                        </p>
                        {groupBadge && activeGroup === 'all' && (
                          <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
                            {groupBadge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {w.sets}x{w.reps}
                        {w.load_kg !== null ? ` • ${w.load_kg} kg` : ''} •{' '}
                        {formatLocalDatePtBR(w.performed_date)}
                      </p>
                      {detailNotes && (
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {detailNotes}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyIds.has(w.id)}
                    onClick={() => void handleDeleteWorkout(w.id)}
                    aria-label={`Remover treino ${w.exercise}`}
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

      {/* Remédios & Suplementos */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
            >
              <Pill className="h-4 w-4" strokeWidth={1.75} />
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
          className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            maxLength={120}
            value={medName}
            onChange={(event) => setMedName(event.target.value)}
            placeholder="Nome (ex.: Vitamina D)"
            aria-label="Nome do medicamento ou suplemento"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            type="text"
            maxLength={80}
            value={medDosage}
            onChange={(event) => setMedDosage(event.target.value)}
            placeholder="Dose (opc.)"
            aria-label="Dosagem opcional"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            type="text"
            maxLength={40}
            value={medTime}
            onChange={(event) => setMedTime(event.target.value)}
            placeholder="Horário (ex.: 08:00)"
            aria-label="Horário opcional"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={savingMed}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-orange-600 px-3 py-2 text-xs font-medium text-white hover:bg-orange-700 disabled:opacity-50 sm:col-span-2 dark:bg-orange-500 dark:hover:bg-orange-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            {savingMed ? '...' : 'Adicionar'}
          </button>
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
