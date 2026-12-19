import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  CreatePersonalNoteRequest,
  PersonalNote,
  PersonalNoteKind,
  QuoteOfTheDay,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import {
  createPersonalNoteApi,
  deletePersonalNoteApi,
  fetchPersonalNotes,
  fetchQuoteOfTheDay,
  updatePersonalNoteApi,
} from './personal.api';
import { PERSONAL_KINDS, PersonalNoteForm } from './PersonalNoteForm';

interface PersonalPageProps {
  token: string;
  onUnauthorized: () => void;
}

export function PersonalPage({ token, onUnauthorized }: PersonalPageProps) {
  const todayKey = getLocalTodayKey();
  const initialNotes = getCached<PersonalNote[]>('personal:notes');
  const initialQuote = getCached<QuoteOfTheDay>(`personal:quote:${todayKey}`);

  const [notes, setNotes] = useState<PersonalNote[]>(() => initialNotes ?? []);
  const [quote, setQuote] = useState<QuoteOfTheDay | null>(() => initialQuote);
  const [activeKind, setActiveKind] = useState<PersonalNoteKind>('motivation');
  const [loading, setLoading] = useState<boolean>(
    () => initialNotes === null && initialQuote === null
  );
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKind, setEditKind] = useState<PersonalNoteKind>('motivation');
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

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

  const refreshQuote = useCallback(async () => {
    const freshQuote = await fetchQuoteOfTheDay(token, todayKey);
    setCached(`personal:quote:${todayKey}`, freshQuote);
    setQuote(freshQuote);
  }, [token, todayKey]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchPersonalNotes(token), fetchQuoteOfTheDay(token, todayKey)])
      .then(([loadedNotes, loadedQuote]) => {
        if (cancelled) return;
        setError(null);
        setCached('personal:notes', loadedNotes);
        setCached(`personal:quote:${todayKey}`, loadedQuote);
        setNotes(loadedNotes);
        setQuote(loadedQuote);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar desenvolvimento pessoal.');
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
  }, [token, todayKey, handleApiError]);

  const handleCreateNote = async (payload: CreatePersonalNoteRequest) => {
    const created = await createPersonalNoteApi(token, payload);
    setNotes((prev) => [...prev, created]);
    setActiveKind(created.kind);
    invalidateCachePrefix('personal:');
    invalidateCachePrefix('dashboard:');
    await refreshQuote();
  };

  const handleSaveEdit = async (event: FormEvent, noteId: string) => {
    event.preventDefault();
    const trimmedTitle = editTitle.trim();
    const trimmedContent = editContent.trim();
    if (!trimmedTitle || !trimmedContent) return;

    setError(null);
    try {
      const updated = await updatePersonalNoteApi(token, noteId, {
        kind: editKind,
        title: trimmedTitle,
        content: trimmedContent,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setEditingId(null);
      invalidateCachePrefix('personal:');
      invalidateCachePrefix('dashboard:');
      await refreshQuote();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar registro.');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setError(null);
    try {
      await deletePersonalNoteApi(token, noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      invalidateCachePrefix('personal:');
      invalidateCachePrefix('dashboard:');
      await refreshQuote();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir registro.');
    }
  };

  const filteredNotes = notes.filter((n) => n.kind === activeKind);
  const activeKindMeta =
    PERSONAL_KINDS.find((k) => k.kind === activeKind) ?? PERSONAL_KINDS[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Desenvolvimento Pessoal</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Motivações, afirmações, forças, fraquezas e frase do dia.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading && !quote ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando registros...
        </div>
      ) : (
        <>
          {quote && (
            <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-xs dark:border-rose-900/70 dark:bg-rose-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-rose-700 dark:text-rose-300">
                  Frase do Dia • {formatLocalDatePtBR(quote.date)}
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-slate-900/80 dark:text-rose-300">
                  {quote.source === 'user' ? 'Das suas notas' : 'Sugestão do dia'}
                </span>
              </div>
              <p className="mt-2.5 text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                "{quote.text}"
              </p>
              <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                — {quote.title}
              </p>
            </section>
          )}

          {/* Category tabs */}
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Categorias de desenvolvimento pessoal"
          >
            {PERSONAL_KINDS.map((item) => {
              const count = notes.filter((n) => n.kind === item.kind).length;
              const active = item.kind === activeKind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveKind(item.kind)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label} ({count})
                </button>
              );
            })}
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold tracking-tight">
              {activeKindMeta.label}
            </h2>

            {filteredNotes.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Nenhum registro em {activeKindMeta.label.toLowerCase()} ainda.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {filteredNotes.map((note) =>
                  editingId === note.id ? (
                    <form
                      key={note.id}
                      onSubmit={(event) => void handleSaveEdit(event, note.id)}
                      className="space-y-2.5 rounded-xl border border-indigo-300 bg-indigo-50/40 p-3.5 dark:border-indigo-800 dark:bg-indigo-950/30"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          value={editKind}
                          onChange={(event) =>
                            setEditKind(event.target.value as PersonalNoteKind)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          {PERSONAL_KINDS.map((k) => (
                            <option key={k.kind} value={k.kind}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <textarea
                        rows={2}
                        required
                        maxLength={1000}
                        value={editContent}
                        onChange={(event) => setEditContent(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white dark:bg-indigo-500"
                        >
                          Salvar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <EditableCard
                      key={note.id}
                      title={note.title}
                      subtitle={note.content}
                      onEdit={() => {
                        setEditingId(note.id);
                        setEditKind(note.kind);
                        setEditTitle(note.title);
                        setEditContent(note.content);
                      }}
                      onDelete={() => void handleDeleteNote(note.id)}
                    />
                  )
                )}
              </div>
            )}
          </section>

          <PersonalNoteForm
            key={activeKind}
            defaultKind={activeKind}
            onSubmit={handleCreateNote}
          />
        </>
      )}
    </div>
  );
}
