import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Camera,
  Pencil,
  Plus,
  Ruler,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  BodyFrameType,
  BodyGoalType,
  BodyMetricLog,
  BodyProfile,
} from '@core-planner/shared-types';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { resizeImageFileToDataUrl } from '../../shared/utils/image';
import { ApiError } from '../habits/habits.api';
import {
  createBodyMetricLogApi,
  deleteBodyMetricLogApi,
  fetchBodyOverview,
  upsertBodyProfileApi,
} from './wellness.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface BodyProgressPanelProps {
  token: string;
  onUnauthorized: () => void;
}

function calcBmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm || heightCm < 80) return null;
  const h = heightCm / 100;
  return Math.round((weightKg / (h * h)) * 10) / 10;
}

function classifyBmi(bmi: number | null): { label: string; color: string } {
  if (bmi === null) return { label: 'Sem IMC', color: 'text-slate-400' };
  if (bmi < 18.5)
    return { label: 'Faixa abaixo de 18,5', color: 'text-sky-600 dark:text-sky-400' };
  if (bmi < 25)
    return {
      label: 'Faixa de referência (18,5–24,9)',
      color: 'text-emerald-600 dark:text-emerald-400',
    };
  if (bmi < 30)
    return { label: 'Faixa 25,0–29,9', color: 'text-amber-600 dark:text-amber-400' };
  return { label: 'Faixa 30,0 ou superior', color: 'text-slate-600 dark:text-slate-300' };
}

/**
 * Parametric SVG body silhouette that adjusts shoulder, waist, hip and limb proportions
 * smoothly from BMI and selected frame (masculine / feminine / neutral).
 */
function ParametricBodySilhouette({
  bmi,
  frame,
  accentClass,
  label,
  weightKg,
}: {
  bmi: number | null;
  frame: BodyFrameType;
  accentClass: string;
  label: string;
  weightKg: number | null;
}) {
  const safeBmi = Math.max(16, Math.min(38, bmi ?? 23));
  // Factor from -1 (slim) to +1.8 (heavier)
  const f = (safeBmi - 22) / 10;

  const shoulderHalf =
    (frame === 'masculine' ? 24 : frame === 'feminine' ? 19 : 21.5) + f * 5.5;
  const waistHalf =
    (frame === 'feminine' ? 13.5 : frame === 'masculine' ? 17.5 : 15.5) + f * 8.5;
  const hipHalf =
    (frame === 'feminine' ? 21.5 : frame === 'masculine' ? 18 : 19.5) + f * 7;
  const thighHalf = 8.2 + Math.max(-1.5, f * 3.5);

  const cx = 60;
  const torsoPath = [
    `M ${cx - shoulderHalf} 48`,
    `Q ${cx - shoulderHalf - 4} 66 ${cx - waistHalf} 88`,
    `Q ${cx - hipHalf - 2} 106 ${cx - hipHalf} 118`,
    `L ${cx - thighHalf - 2} 174`,
    `L ${cx - 3.5} 174`,
    `L ${cx} 126`,
    `L ${cx + 3.5} 174`,
    `L ${cx + thighHalf + 2} 174`,
    `L ${cx + hipHalf} 118`,
    `Q ${cx + hipHalf + 2} 106 ${cx + waistHalf} 88`,
    `Q ${cx + shoulderHalf + 4} 66 ${cx + shoulderHalf} 48`,
    `Q ${cx} 42 ${cx - shoulderHalf} 48 Z`,
  ].join(' ');

  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <svg
        viewBox="0 0 120 190"
        className="mt-1 h-40 w-28"
        role="img"
        aria-label={`Silhueta ${label}`}
      >
        {/* Head */}
        <circle cx={cx} cy="24" r="13.5" className={accentClass} opacity="0.9" />
        {/* Neck */}
        <rect
          x={cx - 4.5}
          y="36"
          width="9"
          height="10"
          rx="3"
          className={accentClass}
          opacity="0.85"
        />
        {/* Arms */}
        <path
          d={`M ${cx - shoulderHalf - 2} 50 Q ${cx - shoulderHalf - 12} 84 ${cx - shoulderHalf - 8} 116`}
          fill="none"
          strokeWidth={Math.max(6, 7.5 + f * 2)}
          strokeLinecap="round"
          className={`stroke-current ${accentClass}`}
          opacity="0.7"
        />
        <path
          d={`M ${cx + shoulderHalf + 2} 50 Q ${cx + shoulderHalf + 12} 84 ${cx + shoulderHalf + 8} 116`}
          fill="none"
          strokeWidth={Math.max(6, 7.5 + f * 2)}
          strokeLinecap="round"
          className={`stroke-current ${accentClass}`}
          opacity="0.7"
        />
        {/* Torso + Legs */}
        <path d={torsoPath} className={accentClass} opacity="0.9" />
      </svg>
      <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
        {weightKg !== null ? `${String(weightKg).replace('.', ',')} kg` : '—'}
      </p>
      <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
        {bmi !== null ? `IMC ${String(bmi).replace('.', ',')}` : 'Informe altura'}
      </p>
    </div>
  );
}

export function BodyProgressPanel({ token, onUnauthorized }: BodyProgressPanelProps) {
  const todayKey = getLocalTodayKey();
  const cacheKey = 'wellness:body';
  const cached = getCached<{ profile: BodyProfile; logs: BodyMetricLog[] }>(cacheKey);

  const [profile, setProfile] = useState<BodyProfile | null>(
    () => cached?.profile ?? null
  );
  const [logs, setLogs] = useState<BodyMetricLog[]>(() => cached?.logs ?? []);
  const [loading, setLoading] = useState<boolean>(() => cached === null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Profile modal
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [heightInput, setHeightInput] = useState('');
  const [targetWeightInput, setTargetWeightInput] = useState('');
  const [goalType, setGoalType] = useState<BodyGoalType>('maintain');
  const [bodyFrame, setBodyFrame] = useState<BodyFrameType>('neutral');
  const [savingProfile, setSavingProfile] = useState(false);

  // New log modal
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logDate, setLogDate] = useState(todayKey);
  const [logWeight, setLogWeight] = useState('');
  const [logFat, setLogFat] = useState('');
  const [logWaist, setLogWaist] = useState('');
  const [logChest, setLogChest] = useState('');
  const [logArm, setLogArm] = useState('');
  const [logPhoto, setLogPhoto] = useState<string | null>(null);
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Before / After comparator state
  const [compareSlider, setCompareSlider] = useState(50);
  const [beforePhotoId, setBeforePhotoId] = useState<string>('');
  const [afterPhotoId, setAfterPhotoId] = useState<string>('');

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallback);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;
    fetchBodyOverview(token)
      .then((res) => {
        if (cancelled) return;
        setProfile(res.profile);
        setLogs(res.logs);
        setCached(cacheKey, res);
      })
      .catch((err: unknown) => {
        if (!cancelled) handleApiError(err, 'Erro ao carregar evolução corporal.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  const photoLogs = useMemo(() => logs.filter((l) => Boolean(l.photo_url)), [logs]);

  const effectiveBefore =
    photoLogs.find((p) => p.id === beforePhotoId) ??
    (photoLogs.length >= 2 ? photoLogs[photoLogs.length - 1] : null);
  const effectiveAfter =
    photoLogs.find((p) => p.id === afterPhotoId) ??
    (photoLogs.length >= 2 ? photoLogs[0] : null);

  const latestLog = logs[0] ?? null;
  const oldestLog = logs.length >= 2 ? logs[logs.length - 1] : null;
  const weightDelta =
    latestLog && oldestLog
      ? Math.round((latestLog.weight_kg - oldestLog.weight_kg) * 10) / 10
      : null;

  const currentWeight = latestLog?.weight_kg ?? null;
  const currentBmi = calcBmi(currentWeight, profile?.height_cm ?? null);
  const targetBmi = calcBmi(
    profile?.target_weight_kg ?? null,
    profile?.height_cm ?? null
  );
  const bmiMeta = classifyBmi(currentBmi);

  const openProfileModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setHeightInput(profile?.height_cm ? String(profile.height_cm) : '');
    setTargetWeightInput(
      profile?.target_weight_kg ? String(profile.target_weight_kg) : ''
    );
    setGoalType(profile?.goal_type ?? 'maintain');
    setBodyFrame(profile?.body_frame ?? 'neutral');
    setError(null);
    setProfileModalOpen(true);
  };

  const openLogModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setLogDate(todayKey);
    setLogWeight(currentWeight ? String(currentWeight) : '');
    setLogFat('');
    setLogWaist('');
    setLogChest('');
    setLogArm('');
    setLogPhoto(null);
    setLogNotes('');
    setError(null);
    setLogModalOpen(true);
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setError(null);
    try {
      const h = heightInput.trim() ? Math.round(Number(heightInput)) : null;
      const tw = targetWeightInput.trim()
        ? Number(targetWeightInput.replace(',', '.'))
        : null;
      const saved = await upsertBodyProfileApi(token, {
        height_cm: h && Number.isFinite(h) ? h : null,
        target_weight_kg: tw && Number.isFinite(tw) ? tw : null,
        goal_type: goalType,
        body_frame: bodyFrame,
      });
      setProfile(saved);
      setCached(cacheKey, { profile: saved, logs });
      invalidateCachePrefix('wellness:');
      setProfileModalOpen(false);
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar perfil corporal.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 420);
      setLogPhoto(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao ler foto.');
    }
  };

  const handleCreateLog = async (event: FormEvent) => {
    event.preventDefault();
    if (savingLog) return;
    const w = Number(logWeight.replace(',', '.'));
    if (!Number.isFinite(w) || w < 25 || w > 350) {
      setError('Informe um peso válido entre 25 kg e 350 kg.');
      return;
    }

    const parseOpt = (val: string) => {
      const n = Number(val.replace(',', '.'));
      return val.trim() && Number.isFinite(n) ? n : null;
    };

    setSavingLog(true);
    setError(null);
    try {
      const created = await createBodyMetricLogApi(token, {
        recorded_date: logDate,
        weight_kg: w,
        body_fat_pct: parseOpt(logFat),
        waist_cm: parseOpt(logWaist),
        chest_cm: parseOpt(logChest),
        arm_cm: parseOpt(logArm),
        photo_url: logPhoto,
        notes: logNotes.trim() || null,
      });
      const nextLogs = [created, ...logs];
      setLogs(nextLogs);
      if (profile) setCached(cacheKey, { profile, logs: nextLogs });
      invalidateCachePrefix('wellness:');
      setLogModalOpen(false);
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar registro corporal.');
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    setDeletingId(logId);
    setError(null);
    try {
      await deleteBodyMetricLogApi(token, logId);
      const nextLogs = logs.filter((l) => l.id !== logId);
      setLogs(nextLogs);
      if (profile) setCached(cacheKey, { profile, logs: nextLogs });
      invalidateCachePrefix('wellness:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir registro.');
    } finally {
      setDeletingId(null);
    }
  };

  // Weight trend SVG points (chronological, last 12 entries)
  const chartLogs = useMemo(() => [...logs].slice(0, 12).reverse(), [logs]);
  const chartPoints = useMemo(() => {
    if (chartLogs.length < 2) return null;
    const weights = chartLogs.map((l) => l.weight_kg);
    const minW = Math.min(...weights) - 1;
    const maxW = Math.max(...weights) + 1;
    const span = Math.max(1, maxW - minW);
    const width = 320;
    const height = 100;
    const padX = 16;
    const padY = 12;
    const pts = chartLogs.map((l, idx) => {
      const x = padX + (idx / Math.max(1, chartLogs.length - 1)) * (width - padX * 2);
      const y = height - padY - ((l.weight_kg - minW) / span) * (height - padY * 2);
      return { x, y, log: l };
    });
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return { pts, polyline, width, height };
  }, [chartLogs]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Carregando evolução corporal...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {/* Card 1: Parametric Body Silhouette (Atual vs Meta) + KPIs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
            >
              <Scale className="h-4.5 w-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Corpo &amp; Evolução
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Silhueta proporcional, IMC, histórico de medidas e comparador de fotos.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => openProfileModal(e.currentTarget)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Altura &amp; Meta
            </button>
            <button
              type="button"
              onClick={(e) => openLogModal(e.currentTarget)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Registrar pesagem / foto
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Silhouettes side-by-side */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <ParametricBodySilhouette
              bmi={currentBmi}
              frame={profile?.body_frame ?? 'neutral'}
              accentClass="fill-orange-500 text-orange-500 dark:fill-orange-400 dark:text-orange-400"
              label="Atual"
              weightKg={currentWeight}
            />
            <ParametricBodySilhouette
              bmi={targetBmi}
              frame={profile?.body_frame ?? 'neutral'}
              accentClass="fill-emerald-500 text-emerald-500 dark:fill-emerald-400 dark:text-emerald-400"
              label="Meta"
              weightKg={profile?.target_weight_kg ?? null}
            />
          </div>

          {/* Metrics & Weight Chart */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-7">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Altura</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {profile?.height_cm ? `${profile.height_cm} cm` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  IMC Atual
                </p>
                <p className={`mt-1 text-sm font-bold tabular-nums ${bmiMeta.color}`}>
                  {currentBmi !== null ? String(currentBmi).replace('.', ',') : '—'}
                </p>
                <p className="truncate text-[10px] text-slate-400">{bmiMeta.label}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Variação</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {weightDelta === null ? (
                    '—'
                  ) : (
                    <>
                      {weightDelta <= 0 ? (
                        <TrendingDown className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <TrendingUp className="h-3.5 w-3.5 text-orange-500" />
                      )}
                      {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                    </>
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Falta p/ meta
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {currentWeight !== null && profile?.target_weight_kg
                    ? `${Math.abs(Math.round((currentWeight - profile.target_weight_kg) * 10) / 10)} kg`
                    : '—'}
                </p>
              </div>
            </div>

            {/* Weight Trend Chart */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Evolução do peso
                </p>
                <span className="text-[11px] text-slate-400">
                  {logs.length} {logs.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>
              {chartPoints ? (
                <svg
                  viewBox={`0 0 ${chartPoints.width} ${chartPoints.height}`}
                  className="mt-2 h-28 w-full overflow-visible"
                >
                  <polyline
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartPoints.polyline}
                    className="stroke-orange-500 dark:stroke-orange-400"
                  />
                  {chartPoints.pts.map((pt) => (
                    <g key={pt.log.id}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="3.5"
                        className="fill-white stroke-orange-600 stroke-2 dark:fill-slate-900 dark:stroke-orange-400"
                      />
                      <title>
                        {formatLocalDatePtBR(pt.log.recorded_date)}: {pt.log.weight_kg} kg
                      </title>
                    </g>
                  ))}
                </svg>
              ) : (
                <p className="mt-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Registre pelo menos 2 pesagens para ver a curva de evolução.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Card 2: Before & After Photo Comparator */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
              <SlidersHorizontal className="h-4.5 w-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Comparador Antes &amp; Depois
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare fotos da sua evolução arrastando o controle central (privado na
                sua conta).
              </p>
            </div>
          </div>
        </div>

        {photoLogs.length < 2 || !effectiveBefore || !effectiveAfter ? (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-7 text-center dark:border-slate-800 dark:bg-slate-950/30">
            <Camera className="h-7 w-7 text-orange-500/80" strokeWidth={1.75} />
            <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              {photoLogs.length === 0
                ? 'Adicione fotos de evolução nos seus registros'
                : 'Falta só mais 1 foto para liberar o comparador!'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Com 2 ou mais fotos salvas em datas diferentes, você pode comparar sua
              transformação lado a lado com slider interativo.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AppSelect
                aria-label="Foto Antes"
                value={effectiveBefore.id}
                onChange={(e) => setBeforePhotoId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                {photoLogs.map((p) => (
                  <option key={p.id} value={p.id}>
                    Antes: {formatLocalDatePtBR(p.recorded_date)} ({p.weight_kg} kg)
                  </option>
                ))}
              </AppSelect>
              <AppSelect
                aria-label="Foto Depois"
                value={effectiveAfter.id}
                onChange={(e) => setAfterPhotoId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                {photoLogs.map((p) => (
                  <option key={p.id} value={p.id}>
                    Depois: {formatLocalDatePtBR(p.recorded_date)} ({p.weight_kg} kg)
                  </option>
                ))}
              </AppSelect>
            </div>

            <div className="relative mx-auto aspect-[4/3] max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
              <img
                src={effectiveAfter.photo_url!}
                alt="Foto depois"
                className="h-full w-full object-cover"
              />
              <div
                style={{ clipPath: `inset(0 ${100 - compareSlider}% 0 0)` }}
                className="absolute inset-0"
              >
                <img
                  src={effectiveBefore.photo_url!}
                  alt="Foto antes"
                  className="h-full w-full object-cover"
                />
              </div>
              <div
                style={{ left: `${compareSlider}%` }}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow"
              />
              <span className="absolute top-2.5 left-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Antes · {effectiveBefore.weight_kg} kg
              </span>
              <span className="absolute top-2.5 right-2.5 rounded-full bg-orange-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Depois · {effectiveAfter.weight_kg} kg
              </span>
            </div>

            <div className="mx-auto max-w-xl">
              <input
                type="range"
                min={0}
                max={100}
                value={compareSlider}
                onChange={(e) => setCompareSlider(Number(e.target.value))}
                aria-label="Comparar antes e depois"
                className="w-full accent-orange-500"
              />
            </div>
          </div>
        )}
      </section>

      {/* Card 3: History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Histórico de Registros ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Nenhum registro corporal ainda. Clique em &ldquo;+ Registrar pesagem /
            foto&rdquo; acima para começar.
          </p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {logs.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {item.photo_url && (
                    <img
                      src={item.photo_url}
                      alt={`Registro de ${item.recorded_date}`}
                      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {String(item.weight_kg).replace('.', ',')} kg
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatLocalDatePtBR(item.recorded_date)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {item.body_fat_pct !== null && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-800">
                          Gordura: {item.body_fat_pct}%
                        </span>
                      )}
                      {item.waist_cm !== null && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-800">
                          <Ruler className="h-2.5 w-2.5" />
                          Cintura: {item.waist_cm}cm
                        </span>
                      )}
                      {item.chest_cm !== null && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-800">
                          Peito: {item.chest_cm}cm
                        </span>
                      )}
                      {item.arm_cm !== null && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-800">
                          Braço: {item.arm_cm}cm
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => void handleDeleteLog(item.id)}
                  aria-label="Excluir registro corporal"
                  className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Modal: Perfil Corporal */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingProfile)
              setProfileModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Perfil Corporal &amp; Meta
              </h3>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleSaveProfile(e)}
              className="mt-4 space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Altura (cm)
                  </label>
                  <input
                    type="number"
                    min={80}
                    max={250}
                    value={heightInput}
                    onChange={(e) => setHeightInput(e.target.value)}
                    placeholder="Ex.: 178"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Peso meta (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={25}
                    max={350}
                    value={targetWeightInput}
                    onChange={(e) => setTargetWeightInput(e.target.value)}
                    placeholder="Ex.: 74.5"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Objetivo principal
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['lose', 'Perder peso'],
                      ['maintain', 'Manter'],
                      ['gain', 'Ganhar massa'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGoalType(val)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        goalType === val
                          ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Silhueta de referência
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['masculine', 'Masculina'],
                      ['feminine', 'Feminina'],
                      ['neutral', 'Neutra'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBodyFrame(val)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        bodyFrame === val
                          ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {savingProfile ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Novo Registro Corporal + Foto */}
      {logModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingLog) setLogModalOpen(false);
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-orange-500" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Novo registro corporal
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLogModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateLog(e)} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Data
                  </label>
                  <AppDatePicker
                    required
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Peso (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={25}
                    max={350}
                    required
                    value={logWeight}
                    onChange={(e) => setLogWeight(e.target.value)}
                    placeholder="Ex.: 78.5"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    % Gordura
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={logFat}
                    onChange={(e) => setLogFat(e.target.value)}
                    placeholder="18.0"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Cintura (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={logWaist}
                    onChange={(e) => setLogWaist(e.target.value)}
                    placeholder="82"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Peito (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={logChest}
                    onChange={(e) => setLogChest(e.target.value)}
                    placeholder="98"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Braço (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={logArm}
                    onChange={(e) => setLogArm(e.target.value)}
                    placeholder="36"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <p className="mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Foto de evolução (opcional, privada)
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{logPhoto ? 'Trocar foto' : 'Enviar foto'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handlePhotoChange(e)}
                      className="hidden"
                    />
                  </label>
                  {logPhoto && (
                    <div className="flex items-center gap-2">
                      <img
                        src={logPhoto}
                        alt="Prévia da foto"
                        className="h-12 w-12 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => setLogPhoto(null)}
                        className="text-xs font-medium text-rose-600 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Ex.: Medição em jejum após 4 semanas de treino"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLog}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {savingLog ? 'Salvando...' : 'Salvar registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
