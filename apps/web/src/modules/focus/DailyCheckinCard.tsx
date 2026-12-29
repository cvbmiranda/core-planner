import { useState, type FormEvent } from 'react';
import { CheckCircle2, HeartHandshake, Zap } from 'lucide-react';
import type { DailyCheckin, UpsertDailyCheckinRequest } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR } from '../../shared/utils/date';

const SCALE = [1, 2, 3, 4, 5] as const;

interface DailyCheckinCardProps {
  todayKey: string;
  initialCheckin: DailyCheckin | null;
  onSave: (payload: UpsertDailyCheckinRequest) => Promise<void>;
}

export function DailyCheckinCard({
  todayKey,
  initialCheckin,
  onSave,
}: DailyCheckinCardProps) {
  const [mood, setMood] = useState<number>(() => initialCheckin?.mood ?? 4);
  const [energy, setEnergy] = useState<number>(() => initialCheckin?.energy ?? 4);
  const [focusNote, setFocusNote] = useState<string>(
    () => initialCheckin?.focus_note ?? ''
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await onSave({
        mood,
        energy,
        focus_note: focusNote.trim() || null,
      });
      setSavedNotice('Check-in de hoje salvo.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar check-in diário.');
    } finally {
      setSaving(false);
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
            <HeartHandshake className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Check-in Diário</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatLocalDatePtBR(todayKey)}
            </p>
          </div>
        </div>
        {initialCheckin && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
            Registrado hoje
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Humor (1 a 5)
            </p>
            <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Humor de 1 a 5">
              {SCALE.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mood === value}
                  onClick={() => setMood(value)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    mood === value
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <Zap className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.75} />
              Energia (1 a 5)
            </p>
            <div
              className="mt-1.5 flex gap-1.5"
              role="group"
              aria-label="Energia de 1 a 5"
            >
              {SCALE.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={energy === value}
                  onClick={() => setEnergy(value)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    energy === value
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="daily-checkin-note"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Principal foco de hoje (opcional)
          </label>
          <input
            id="daily-checkin-note"
            type="text"
            maxLength={400}
            value={focusNote}
            onChange={(event) => setFocusNote(event.target.value)}
            placeholder="Ex.: Finalizar relatório antes das 16h"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {savedNotice && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {savedNotice}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400"
          >
            {saving ? 'Salvando...' : 'Salvar check-in'}
          </button>
        </div>
      </form>
    </section>
  );
}
