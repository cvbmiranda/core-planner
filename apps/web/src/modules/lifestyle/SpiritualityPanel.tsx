import { useEffect, useState, type FormEvent } from 'react';
import { BookHeart, BookmarkPlus, Trash2 } from 'lucide-react';
import type {
  SpiritualityDailyPassage,
  SpiritualityEntry,
  SpiritualityTradition,
} from '@core-planner/shared-types';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import {
  createSpiritualityEntryApi,
  deleteSpiritualityEntryApi,
  fetchSpiritualityDaily,
  fetchSpiritualityEntries,
  fetchSpiritualitySettings,
  updateSpiritualitySettingsApi,
} from './lifestyle.api';

const TRADITION_OPTIONS: Array<{ value: SpiritualityTradition; label: string }> = [
  { value: 'universal', label: 'Universal / Reflexão' },
  { value: 'christian', label: 'Cristianismo' },
  { value: 'islamic', label: 'Islamismo' },
  { value: 'jewish', label: 'Judaísmo' },
  { value: 'buddhist', label: 'Budismo' },
  { value: 'spiritist', label: 'Espiritismo' },
  { value: 'stoic', label: 'Estoicismo' },
];

interface SpiritualityPanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function SpiritualityPanel({ token, onUnauthorized }: SpiritualityPanelProps) {
  const todayKey = getLocalTodayKey();
  const [tradition, setTradition] = useState<SpiritualityTradition>('universal');
  const [daily, setDaily] = useState<SpiritualityDailyPassage | null>(null);
  const [entries, setEntries] = useState<SpiritualityEntry[]>([]);
  const [reflection, setReflection] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchSpiritualitySettings(token),
      fetchSpiritualityDaily(token, todayKey),
      fetchSpiritualityEntries(token),
    ])
      .then(([settings, loadedDaily, loadedEntries]) => {
        if (cancelled) return;
        setTradition(settings.tradition);
        setDaily(loadedDaily);
        setEntries(loadedEntries);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar espiritualidade.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, todayKey, onUnauthorized]);

  const handleTraditionChange = async (next: SpiritualityTradition) => {
    setTradition(next);
    setError(null);
    try {
      await updateSpiritualitySettingsApi(token, next);
      const refreshed = await fetchSpiritualityDaily(token, todayKey);
      setDaily(refreshed);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar tradição.');
    }
  };

  const handleSaveReflection = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !daily) return;
    setSaving(true);
    setError(null);
    try {
      const created = await createSpiritualityEntryApi(token, {
        entry_date: todayKey,
        reference: daily.reference,
        passage: daily.passage,
        reflection: reflection.trim() || null,
      });
      setEntries((prev) => [created, ...prev]);
      setReflection('');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar reflexão.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Carregando espiritualidade...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300">
              <BookHeart className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Espiritualidade e Reflexão
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trecho ou versículo diário configurável por tradição ou fé.
              </p>
            </div>
          </div>

          <select
            value={tradition}
            onChange={(e) =>
              void handleTraditionChange(e.target.value as SpiritualityTradition)
            }
            aria-label="Escolher tradição ou fé"
            className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            {TRADITION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {daily && (
          <blockquote className="mt-4 rounded-xl border border-rose-100 bg-rose-50/50 p-4 dark:border-rose-900/40 dark:bg-rose-950/20">
            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
              “{daily.passage}”
            </p>
            <footer className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              — {daily.reference}
            </footer>
          </blockquote>
        )}

        <form onSubmit={handleSaveReflection} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            maxLength={600}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Escreva uma reflexão pessoal opcional sobre o trecho de hoje..."
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={saving || !daily}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500"
          >
            <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            {saving ? 'Salvando...' : 'Salvar no histórico'}
          </button>
        </form>
      </section>

      {entries.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold">Histórico de reflexões</h3>
          <ul className="mt-3 space-y-2">
            {entries.slice(0, 12).map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    {entry.reference} • {formatLocalDatePtBR(entry.entry_date)}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    “{entry.passage}”
                  </p>
                  {entry.reflection && (
                    <p className="mt-1 text-slate-500 dark:text-slate-400">
                      Reflexão: {entry.reflection}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void deleteSpiritualityEntryApi(token, entry.id).then(() => {
                      setEntries((prev) => prev.filter((it) => it.id !== entry.id));
                    });
                  }}
                  aria-label="Excluir reflexão"
                  className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
