import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  Circle,
  Clock,
  Moon,
  Pencil,
  Pill,
  Plus,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  X,
} from 'lucide-react';
import type { MedicationItem, MedicationLog } from '@core-planner/shared-types';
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
import { ApiError } from '../habits/habits.api';
import {
  createMedicationApi,
  deleteMedicationApi,
  fetchMedicationsWithLogs,
  updateMedicationApi,
  upsertMedicationLogApi,
} from './wellness.api';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

interface MedicationsPanelProps {
  token: string;
  onUnauthorized: () => void;
}

type DayPeriod = 'morning' | 'afternoon' | 'night' | 'anytime';

const QUICK_PRESETS = [
  { name: 'Creatina', dosage: '5g', schedule_time: '08:00' },
  { name: 'Whey Protein', dosage: '30g', schedule_time: '18:30' },
  { name: 'Vitamina D3', dosage: '2000 UI', schedule_time: '12:30' },
  { name: 'Ômega 3', dosage: '1000 mg', schedule_time: '12:30' },
  { name: 'Magnésio', dosage: '300 mg', schedule_time: '22:00' },
  { name: 'Multivitamínico', dosage: '1 cápsula', schedule_time: '08:00' },
] as const;

const TIME_SHORTCUTS = [
  { label: 'Manhã · 08:00', value: '08:00' },
  { label: 'Almoço · 12:30', value: '12:30' },
  { label: 'Tarde · 18:30', value: '18:30' },
  { label: 'Noite · 22:00', value: '22:00' },
] as const;

const DOSAGE_SHORTCUTS = ['5g', '30g', '1 cápsula', '1 comprimido'] as const;

const PERIOD_META: Record<
  DayPeriod,
  {
    label: string;
    icon: typeof Sun;
    accent: string;
  }
> = {
  morning: {
    label: 'Manhã',
    icon: Sun,
    accent: 'text-amber-600 dark:text-amber-400',
  },
  afternoon: {
    label: 'Tarde',
    icon: Sunset,
    accent: 'text-orange-600 dark:text-orange-400',
  },
  night: {
    label: 'Noite',
    icon: Moon,
    accent: 'text-indigo-600 dark:text-indigo-400',
  },
  anytime: {
    label: 'Horário livre',
    icon: Clock,
    accent: 'text-slate-500 dark:text-slate-400',
  },
};

function classifyPeriod(scheduleTime: string | null): DayPeriod {
  if (!scheduleTime) return 'anytime';
  const match = /^(\d{1,2}):(\d{2})/.exec(scheduleTime.trim());
  if (!match) return 'anytime';
  const hour = Number(match[1]);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'night';
}

function compareTimeAsc(a: MedicationItem, b: MedicationItem): number {
  const ta = a.schedule_time ?? '99:99';
  const tb = b.schedule_time ?? '99:99';
  if (ta !== tb) return ta.localeCompare(tb);
  return a.name.localeCompare(b.name, 'pt-BR');
}

export function MedicationsPanel({ token, onUnauthorized }: MedicationsPanelProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();
  const medsKey = `wellness:meds:${todayKey}:${tz}`;

  const cachedMeds = getCached<{
    medications: MedicationItem[];
    logs: MedicationLog[];
  }>(medsKey);

  const [medications, setMedications] = useState<MedicationItem[]>(
    () => cachedMeds?.medications ?? []
  );
  const [medLogs, setMedLogs] = useState<MedicationLog[]>(() => cachedMeds?.logs ?? []);
  const [loading, setLoading] = useState<boolean>(() => cachedMeds === null);
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [markingAll, setMarkingAll] = useState(false);
  const [addingPreset, setAddingPreset] = useState<string | null>(null);

  // Modal state (create/edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicationItem | null>(null);
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [scheduleTime, setScheduleTime] = useState('08:00');
  const [saving, setSaving] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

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
    fetchMedicationsWithLogs(token, todayKey)
      .then((loaded) => {
        if (cancelled) return;
        setError(null);
        setCached(medsKey, loaded);
        setMedications(loaded.medications);
        setMedLogs(loaded.logs);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar remédios e suplementos.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, medsKey, handleApiError]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingMed(null);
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
    setEditingMed(null);
    setName('');
    setDosage('');
    setScheduleTime('08:00');
    setError(null);
    setModalOpen(true);
    requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });
  };

  const openEditModal = (med: MedicationItem, trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingMed(med);
    setName(med.name);
    setDosage(med.dosage ?? '');
    setScheduleTime(med.schedule_time ?? '');
    setError(null);
    setModalOpen(true);
    requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome do medicamento ou suplemento.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingMed) {
        const updated = await updateMedicationApi(token, editingMed.id, {
          name: trimmed,
          dosage: dosage.trim() || null,
          schedule_time: scheduleTime.trim() || null,
        });
        setMedications((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else {
        const created = await createMedicationApi(token, {
          name: trimmed,
          dosage: dosage.trim() || null,
          schedule_time: scheduleTime.trim() || null,
        });
        setMedications((prev) => [created, ...prev]);
      }
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
      closeModal();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar medicamento ou suplemento.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddPreset = async (preset: (typeof QUICK_PRESETS)[number]) => {
    if (addingPreset) return;
    setAddingPreset(preset.name);
    setError(null);
    try {
      const created = await createMedicationApi(token, {
        name: preset.name,
        dosage: preset.dosage,
        schedule_time: preset.schedule_time,
      });
      setMedications((prev) => [created, ...prev]);
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, `Erro ao adicionar ${preset.name}.`);
    } finally {
      setAddingPreset(null);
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
      handleApiError(err, 'Erro ao atualizar registro.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(med.id);
        return next;
      });
    }
  };

  const handleMarkAllTaken = async (pendingMeds: MedicationItem[]) => {
    if (markingAll || pendingMeds.length === 0) return;
    setMarkingAll(true);
    setError(null);
    try {
      const updatedLogs = await Promise.all(
        pendingMeds.map((m) => upsertMedicationLogApi(token, m.id, todayKey, true))
      );
      setMedLogs((prev) => {
        const next = [...prev];
        for (const saved of updatedLogs) {
          const idx = next.findIndex((l) => l.medication_id === saved.medication_id);
          if (idx === -1) next.push(saved);
          else next[idx] = saved;
        }
        return next;
      });
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao marcar todos como tomados.');
    } finally {
      setMarkingAll(false);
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
      handleApiError(err, 'Erro ao excluir item.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(medId);
        return next;
      });
    }
  };

  const takenByMedId = new Map<string, boolean>();
  for (const log of medLogs) {
    takenByMedId.set(log.medication_id, log.taken);
  }
  const takenCount = medications.filter((m) => takenByMedId.get(m.id)).length;
  const pendingMeds = medications.filter((m) => !takenByMedId.get(m.id));
  const progressPct =
    medications.length > 0 ? Math.round((takenCount / medications.length) * 100) : 0;

  const grouped: Record<DayPeriod, MedicationItem[]> = {
    morning: [],
    afternoon: [],
    night: [],
    anytime: [],
  };
  for (const med of medications) {
    grouped[classifyPeriod(med.schedule_time)].push(med);
  }
  for (const period of Object.keys(grouped) as DayPeriod[]) {
    grouped[period].sort(compareTimeAsc);
  }
  const activePeriods = (['morning', 'afternoon', 'night', 'anytime'] as const).filter(
    (p) => grouped[p].length > 0
  );

  const existingNames = new Set(medications.map((m) => m.name.trim().toLowerCase()));
  const availablePresets = QUICK_PRESETS.filter(
    (p) => !existingNames.has(p.name.toLowerCase())
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
          >
            <Pill className="h-4.5 w-4.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Remédios &amp; Suplementos
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Checklist diário de {formatLocalDatePtBR(todayKey)} · organizado por período
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingMeds.length > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void handleMarkAllTaken(pendingMeds)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              {markingAll ? 'Marcando...' : 'Marcar todos'}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => openCreateModal(e.currentTarget)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Novo item
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Carregando suplementos e remédios...
        </p>
      ) : medications.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100/80 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
              <Pill className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
              Monte sua rotina de suplementos e remédios
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Adicione manualmente ou escolha um dos itens comuns abaixo com 1 clique.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                disabled={addingPreset !== null}
                onClick={() => void handleQuickAddPreset(preset)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-orange-800 dark:hover:bg-orange-950/40 dark:hover:text-orange-200"
              >
                <Plus className="h-3 w-3 text-orange-500" strokeWidth={2} />
                <span>{preset.name}</span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  {preset.dosage} · {preset.schedule_time}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Progresso diário */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <ProgressBar
              completed={takenCount}
              total={medications.length}
              label={`Progresso de hoje: ${takenCount} de ${medications.length} tomados (${progressPct}%)`}
              barClassName={
                progressPct === 100
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : 'bg-orange-600 dark:bg-orange-500'
              }
            />
          </div>

          {/* Grupos por período do dia */}
          <div className="space-y-4">
            {activePeriods.map((period) => {
              const meta = PERIOD_META[period];
              const PeriodIcon = meta.icon;
              const items = grouped[period];
              const periodTaken = items.filter((m) => takenByMedId.get(m.id)).length;

              return (
                <div key={period} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.accent}`}
                    >
                      <PeriodIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                      {periodTaken}/{items.length}
                    </span>
                  </div>

                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((med) => {
                      const taken = takenByMedId.get(med.id) ?? false;
                      const busy = busyIds.has(med.id);
                      return (
                        <li
                          key={med.id}
                          className={`group flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                            taken
                              ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                              : 'border-slate-200/80 bg-slate-50/60 hover:border-orange-200 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-orange-900/60'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleMedication(med, taken)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
                          >
                            {taken ? (
                              <CheckCircle2
                                className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                                strokeWidth={2}
                              />
                            ) : (
                              <Circle
                                className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500"
                                strokeWidth={1.75}
                              />
                            )}
                            <div className="min-w-0">
                              <p
                                className={`truncate text-sm font-semibold ${
                                  taken
                                    ? 'text-slate-400 line-through dark:text-slate-500'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {med.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {med.dosage && (
                                  <span className="rounded-md bg-orange-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                                    {med.dosage}
                                  </span>
                                )}
                                {med.schedule_time && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    <Clock className="h-2.5 w-2.5" strokeWidth={2} />
                                    {med.schedule_time}
                                  </span>
                                )}
                                {taken && (
                                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                    Tomado
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => openEditModal(med, e.currentTarget)}
                              aria-label={`Editar ${med.name}`}
                              title="Editar"
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteMedication(med.id)}
                              aria-label={`Excluir ${med.name}`}
                              title="Excluir"
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Sugestões rápidas restantes */}
          {availablePresets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                Adicionar rápido:
              </span>
              {availablePresets.slice(0, 4).map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  disabled={addingPreset !== null}
                  onClick={() => void handleQuickAddPreset(preset)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-orange-900 dark:hover:bg-orange-950/40 dark:hover:text-orange-300"
                >
                  <Plus className="h-2.5 w-2.5" strokeWidth={2} />
                  {preset.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Criar / Editar Remédio ou Suplemento */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="med-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeModal();
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
                >
                  <Pill className="h-4.5 w-4.5" strokeWidth={1.75} />
                </span>
                <div>
                  <h3
                    id="med-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {editingMed
                      ? 'Editar remédio ou suplemento'
                      : 'Novo remédio ou suplemento'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Defina nome, dose e horário para organizar seu checklist diário.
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
                  htmlFor="med-modal-name"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Nome
                </label>
                <input
                  ref={nameInputRef}
                  id="med-modal-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Creatina, Vitamina D3, Ômega 3"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="med-modal-dosage"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Dose (opcional)
                </label>
                <input
                  id="med-modal-dosage"
                  type="text"
                  maxLength={80}
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="Ex.: 5g, 1 cápsula, 2000 UI"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {DOSAGE_SHORTCUTS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDosage(d)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-orange-800"
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="med-modal-time"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Horário (opcional)
                </label>
                <AppTimePicker
                  id="med-modal-time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="w-full max-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TIME_SHORTCUTS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setScheduleTime(t.value)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                        scheduleTime === t.value
                          ? 'border-orange-500 bg-orange-50 text-orange-700 dark:border-orange-700 dark:bg-orange-950/60 dark:text-orange-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-orange-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {saving
                    ? 'Salvando...'
                    : editingMed
                      ? 'Salvar alterações'
                      : 'Adicionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
