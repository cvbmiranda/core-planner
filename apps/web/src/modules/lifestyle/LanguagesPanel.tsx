import { useEffect, useState, type FormEvent } from 'react';
import { BookA, Languages, Plus, Trash2 } from 'lucide-react';
import type {
  LanguageEntry,
  LanguageEntryKind,
  LanguageProfile,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import {
  createLanguageEntryApi,
  createLanguageProfileApi,
  deleteLanguageEntryApi,
  deleteLanguageProfileApi,
  fetchLanguageEntries,
  fetchLanguageProfiles,
} from './lifestyle.api';

interface LanguagesPanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function LanguagesPanel({ token, onUnauthorized }: LanguagesPanelProps) {
  const todayKey = getLocalTodayKey();
  const [profiles, setProfiles] = useState<LanguageProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [entries, setEntries] = useState<LanguageEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New language form
  const [langName, setLangName] = useState('');
  const [langLevel, setLangLevel] = useState('A1');
  const [goalMin, setGoalMin] = useState('20');
  const [savingLang, setSavingLang] = useState(false);

  // New entry form
  const [entryKind, setEntryKind] = useState<LanguageEntryKind>('practice');
  const [minutes, setMinutes] = useState('15');
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [notes, setNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchLanguageProfiles(token), fetchLanguageEntries(token)])
      .then(([loadedProfiles, loadedEntries]) => {
        if (cancelled) return;
        setProfiles(loadedProfiles);
        setSelectedProfileId((prev) => prev ?? loadedProfiles[0]?.id ?? null);
        setEntries(loadedEntries);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar idiomas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const activeProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null;
  const profileEntries = activeProfile
    ? entries.filter((e) => e.profile_id === activeProfile.id)
    : [];
  const todayPracticeMinutes = profileEntries
    .filter((e) => e.kind === 'practice' && e.entry_date === todayKey)
    .reduce((acc, e) => acc + e.minutes, 0);

  const handleCreateProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingLang || !langName.trim()) return;
    setSavingLang(true);
    setError(null);
    try {
      const created = await createLanguageProfileApi(token, {
        language_name: langName.trim(),
        level: langLevel,
        daily_goal_minutes: Math.max(5, Math.min(600, Number(goalMin) || 20)),
      });
      setProfiles((prev) => [created, ...prev]);
      setSelectedProfileId(created.id);
      setLangName('');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao adicionar idioma.');
    } finally {
      setSavingLang(false);
    }
  };

  const handleCreateEntry = async (event: FormEvent) => {
    event.preventDefault();
    if (savingEntry || !activeProfile) return;
    setSavingEntry(true);
    setError(null);
    try {
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: entryKind,
        entry_date: todayKey,
        minutes: entryKind === 'practice' ? Math.max(1, Number(minutes) || 15) : 0,
        term: entryKind === 'vocab' ? term.trim() || null : null,
        translation: entryKind === 'vocab' ? translation.trim() || null : null,
        notes: notes.trim() || null,
      });
      setEntries((prev) => [created, ...prev]);
      setTerm('');
      setTranslation('');
      setNotes('');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSavingEntry(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Carregando idiomas...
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

      {/* Create language profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300">
            <Languages className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Idiomas</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Defina idioma alvo, meta diária de prática, vocabulário e anotações.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateProfile}
          className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            maxLength={60}
            value={langName}
            onChange={(e) => setLangName(e.target.value)}
            placeholder="Idioma (ex.: Inglês, Espanhol)"
            className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm sm:col-span-5 dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={langLevel}
            onChange={(e) => setLangLevel(e.target.value)}
            aria-label="Nível"
            className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          >
            {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={5}
            max={600}
            value={goalMin}
            onChange={(e) => setGoalMin(e.target.value)}
            aria-label="Meta diária em minutos"
            placeholder="Min/dia"
            className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={savingLang}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 sm:col-span-2 dark:bg-rose-500"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Criar
          </button>
        </form>

        {profiles.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {profiles.map((prof) => {
              const active = prof.id === activeProfile?.id;
              return (
                <div key={prof.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedProfileId(prof.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-rose-600 text-white dark:bg-rose-500'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {prof.language_name} ({prof.level})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteLanguageProfileApi(token, prof.id).then(() => {
                        setProfiles((prev) => prev.filter((p) => p.id !== prof.id));
                        setEntries((prev) =>
                          prev.filter((e) => e.profile_id !== prof.id)
                        );
                      });
                    }}
                    aria-label={`Remover idioma ${prof.language_name}`}
                    className="rounded p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {activeProfile && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {activeProfile.language_name} • Meta {activeProfile.daily_goal_minutes}{' '}
              min/dia
            </h3>
            <span className="text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              Hoje: {todayPracticeMinutes} min
            </span>
          </div>

          <div className="mt-2.5">
            <ProgressBar
              completed={Math.min(todayPracticeMinutes, activeProfile.daily_goal_minutes)}
              total={activeProfile.daily_goal_minutes}
              label="Prática diária"
              barClassName="bg-rose-600 dark:bg-rose-500"
            />
          </div>

          <form onSubmit={handleCreateEntry} className="mt-4 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['practice', 'Prática diária'],
                  ['vocab', 'Vocabulário'],
                  ['note', 'Nota'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEntryKind(k)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    entryKind === k
                      ? 'bg-rose-600 text-white dark:bg-rose-500'
                      : 'border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {entryKind === 'practice' && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  aria-label="Minutos praticados"
                  className="min-h-10 w-28 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="O que praticou? (ex.: listening, leitura)"
                  className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            {entryKind === 'vocab' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Palavra ou expressão"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={translation}
                  onChange={(e) => setTranslation(e.target.value)}
                  placeholder="Tradução ou exemplo"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            {entryKind === 'note' && (
              <input
                type="text"
                required
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anotação de gramática ou estudo..."
                className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingEntry}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500"
              >
                <BookA className="h-3.5 w-3.5" strokeWidth={1.75} />
                {savingEntry ? 'Salvando...' : 'Registrar'}
              </button>
            </div>
          </form>

          {profileEntries.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {profileEntries.slice(0, 12).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/40"
                >
                  <div className="min-w-0">
                    {entry.kind === 'practice' ? (
                      <p className="font-medium text-slate-800 dark:text-slate-100">
                        Prática: {entry.minutes} min
                        {entry.notes ? ` • ${entry.notes}` : ''}
                      </p>
                    ) : entry.kind === 'vocab' ? (
                      <p className="font-medium text-slate-800 dark:text-slate-100">
                        {entry.term} —{' '}
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {entry.translation}
                        </span>
                      </p>
                    ) : (
                      <p className="text-slate-700 dark:text-slate-200">{entry.notes}</p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      {formatLocalDatePtBR(entry.entry_date)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteLanguageEntryApi(token, entry.id).then(() => {
                        setEntries((prev) => prev.filter((e) => e.id !== entry.id));
                      });
                    }}
                    aria-label="Remover registro"
                    className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
