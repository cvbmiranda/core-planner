import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookHeart,
  Languages,
  Plus,
  Quote,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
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
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { LanguagesPanel } from '../lifestyle/LanguagesPanel';
import { SpiritualityPanel } from '../lifestyle/SpiritualityPanel';
import {
  createPersonalNoteApi,
  deletePersonalNoteApi,
  fetchPersonalNotes,
  fetchQuoteOfTheDay,
  updatePersonalNoteApi,
} from './personal.api';
import { BreathingCard } from './BreathingCard';
import { LifeGoalsPanel } from './LifeGoalsPanel';
import { ShortJournalCard } from './ShortJournalCard';
import { PERSONAL_KINDS, PersonalNoteForm } from './PersonalNoteForm';
import { AppSelect } from '../../shared/components/AppSelect';

const QUICK_PROMPTS_BY_KIND: Record<
  PersonalNoteKind,
  ReadonlyArray<{ title: string; content: string }>
> = {
  motivation: [
    {
      title: 'Constância diária',
      content: 'Pequenos passos feitos todos os dias superam grandes planos adiados.',
    },
    {
      title: 'Saúde em primeiro lugar',
      content:
        'Cuidar do corpo e da mente hoje garante energia para tudo que quero construir.',
    },
  ],
  affirmation: [
    {
      title: 'Clareza e foco',
      content: 'Eu conduzo meu dia com calma, presença e disciplina nas prioridades.',
    },
    {
      title: 'Evolução contínua',
      content: 'A cada semana eu aprendo, ajusto o rumo e fico mais preparado.',
    },
  ],
  strength: [
    {
      title: 'Disciplina para começar',
      content:
        'Consigo dar o primeiro passo mesmo nos dias em que a motivação está baixa.',
    },
    {
      title: 'Resolução de problemas',
      content:
        'Mantenho a calma para analisar situações difíceis e encontrar caminhos práticos.',
    },
  ],
  weakness: [
    {
      title: 'Distrações no foco',
      content:
        'Quando deixo o celular por perto, perco o ritmo; vou usar blocos de 25 min sem notificações.',
    },
    {
      title: 'Adiar tarefas grandes',
      content:
        'Dividir entregas grandes em passos de 15 minutos elimina a trava inicial.',
    },
  ],
  gratitude: [
    {
      title: 'Saúde e energia',
      content:
        'Gratidão pela saúde, pelo corpo ativo e pela oportunidade de aprender hoje.',
    },
    {
      title: 'Pessoas próximas',
      content: 'Gratidão pelas pessoas que me apoiam e tornam a caminhada mais leve.',
    },
  ],
};

interface PersonalPageProps {
  token: string;
  onUnauthorized: () => void;
}

export function PersonalPage({ token, onUnauthorized }: PersonalPageProps) {
  const [subTab, setSubTab] = useState<'notes' | 'goals' | 'languages' | 'spirituality'>(
    'notes'
  );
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

  // Accessible note composer modal state + focus restoration
  const [composerOpen, setComposerOpen] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openComposer = (triggerElement: HTMLButtonElement | null) => {
    lastTriggerRef.current = triggerElement;
    setComposerOpen(true);
  };

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKind, setEditKind] = useState<PersonalNoteKind>('motivation');
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [addingQuick, setAddingQuick] = useState<string | null>(null);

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

  const handleQuickCreatePrompt = async (prompt: { title: string; content: string }) => {
    if (addingQuick) return;
    setAddingQuick(prompt.title);
    setError(null);
    try {
      await handleCreateNote({
        kind: activeKind,
        title: prompt.title,
        content: prompt.content,
      });
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao adicionar sugestão.');
    } finally {
      setAddingQuick(null);
    }
  };

  const kindNotes = notes.filter((n) => n.kind === activeKind);
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredNotes = trimmedSearch
    ? kindNotes.filter(
        (n) =>
          n.title.toLowerCase().includes(trimmedSearch) ||
          n.content.toLowerCase().includes(trimmedSearch)
      )
    : kindNotes;
  const activeKindMeta =
    PERSONAL_KINDS.find((k) => k.kind === activeKind) ?? PERSONAL_KINDS[0];
  const ActiveKindIcon = activeKindMeta.Icon;
  const PersonalIcon = MODULE_THEMES.personal.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.personal.iconPill}`}
          >
            <PersonalIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">
              Desenvolvimento Pessoal
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Motivações, afirmações, idiomas, espiritualidade e respiração guiada.
            </p>
          </div>
        </div>

        {subTab === 'notes' && (
          <button
            type="button"
            onClick={(event) => openComposer(event.currentTarget)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:bg-rose-500 dark:hover:bg-rose-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Novo registro
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Seções de Desenvolvimento Pessoal"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            ['notes', 'Notas & Frase', Sparkles],
            ['goals', 'Metas & Sonhos', Target],
            ['languages', 'Idiomas', Languages],
            ['spirituality', 'Espiritualidade', BookHeart],
          ] as const
        ).map(([key, label, TabIcon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={subTab === key}
            onClick={() => setSubTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === key
                ? 'bg-rose-600 text-white dark:bg-rose-500'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <TabIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>

      {subTab === 'goals' ? (
        <LifeGoalsPanel token={token} onUnauthorized={onUnauthorized} />
      ) : subTab === 'languages' ? (
        <LanguagesPanel token={token} onUnauthorized={onUnauthorized} />
      ) : subTab === 'spirituality' ? (
        <SpiritualityPanel token={token} onUnauthorized={onUnauthorized} />
      ) : (
        <>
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
                <section
                  className={`rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-xs dark:border-rose-900/70 dark:bg-rose-950/40 ${MODULE_THEMES.personal.cardTopBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-rose-700 dark:text-rose-300">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Frase do Dia • {formatLocalDatePtBR(quote.date)}
                    </span>
                    <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-slate-900/80 dark:text-rose-300">
                      {quote.source === 'user' ? 'Das suas notas' : 'Sugestão do dia'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-start gap-2.5">
                    <Quote
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-500/80 dark:text-rose-400/80"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0">
                      <blockquote className="text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                        &ldquo;{quote.text}&rdquo;
                      </blockquote>
                      <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                        — {quote.title}
                      </p>
                    </div>
                  </div>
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
                  const KindIcon = item.Icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveKind(item.kind);
                        setEditingId(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 ${
                        active
                          ? 'bg-rose-600 text-white shadow-xs dark:bg-rose-500'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <KindIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{item.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.25 text-[10px] tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.personal.iconPill}`}
                    >
                      <ActiveKindIcon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold tracking-tight">
                        {activeKindMeta.label}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {kindNotes.length === 1
                          ? '1 registro salvo'
                          : `${kindNotes.length} registros salvos`}
                      </p>
                    </div>
                  </div>

                  {kindNotes.length > 0 && (
                    <div className="relative w-full sm:w-60">
                      <Search
                        className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400"
                        strokeWidth={1.75}
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Buscar em ${activeKindMeta.label.toLowerCase()}...`}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>

                {filteredNotes.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-7 text-center dark:border-slate-800 dark:bg-slate-950/30">
                    <span
                      aria-hidden="true"
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${MODULE_THEMES.personal.iconPill}`}
                    >
                      <ActiveKindIcon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {kindNotes.length === 0
                        ? `Nenhum registro em ${activeKindMeta.label.toLowerCase()} ainda`
                        : 'Nenhum registro encontrado para essa busca'}
                    </p>
                    <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                      {activeKind === 'motivation' || activeKind === 'affirmation'
                        ? 'Suas motivações e afirmações também alimentam automaticamente a Frase do Dia.'
                        : 'Adicione um registro próprio ou comece com uma das sugestões abaixo em 1 clique.'}
                    </p>

                    {kindNotes.length === 0 && (
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        {QUICK_PROMPTS_BY_KIND[activeKind].map((prompt) => (
                          <button
                            key={prompt.title}
                            type="button"
                            disabled={addingQuick !== null}
                            onClick={() => void handleQuickCreatePrompt(prompt)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/40"
                          >
                            <Sparkles
                              className="h-3 w-3 text-rose-500"
                              strokeWidth={1.75}
                            />
                            <span>{prompt.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(event) => openComposer(event.currentTarget)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:bg-rose-500 dark:hover:bg-rose-400"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                      Novo registro
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {filteredNotes.map((note) =>
                      editingId === note.id ? (
                        <form
                          key={note.id}
                          onSubmit={(event) => void handleSaveEdit(event, note.id)}
                          className="space-y-2.5 rounded-xl border border-rose-300 bg-rose-50/40 p-3.5 dark:border-rose-800 dark:bg-rose-950/30"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <AppSelect
                              value={editKind}
                              onChange={(event) =>
                                setEditKind(event.target.value as PersonalNoteKind)
                              }
                              aria-label="Categoria do registro"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                            >
                              {PERSONAL_KINDS.map((k) => (
                                <option key={k.kind} value={k.kind}>
                                  {k.label}
                                </option>
                              ))}
                            </AppSelect>
                            <input
                              type="text"
                              required
                              maxLength={120}
                              value={editTitle}
                              onChange={(event) => setEditTitle(event.target.value)}
                              placeholder="Título"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>
                          <textarea
                            rows={2}
                            required
                            maxLength={1000}
                            value={editContent}
                            onChange={(event) => setEditContent(event.target.value)}
                            placeholder="Conteúdo"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="rounded-md bg-rose-600 px-3 py-1 text-xs font-medium text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400"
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

              <ShortJournalCard
                token={token}
                gratitudeNotes={notes.filter((n) => n.kind === 'gratitude')}
                onGratitudeAdded={(created) => setNotes((prev) => [created, ...prev])}
                onUnauthorized={onUnauthorized}
              />

              <BreathingCard />
            </>
          )}

          {composerOpen && (
            <PersonalNoteForm
              defaultKind={activeKind}
              onClose={closeComposer}
              onSubmit={handleCreateNote}
            />
          )}
        </>
      )}
    </div>
  );
}
