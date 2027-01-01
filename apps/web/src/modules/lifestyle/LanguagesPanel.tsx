import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  BookA,
  BookOpenText,
  CheckCircle2,
  Clock,
  Flame,
  Headphones,
  History,
  Languages,
  Layers,
  Loader2,
  Mic,
  NotebookPen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  LanguageEntry,
  LanguageProfile,
  TranslateLanguageResponse,
} from '@core-planner/shared-types';
import {
  addLocalDays,
  formatLocalDatePtBR,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import {
  createLanguageEntryApi,
  createLanguageProfileApi,
  deleteLanguageEntryApi,
  deleteLanguageProfileApi,
  fetchLanguageEntries,
  fetchLanguageProfiles,
  translateLanguageApi,
  updateLanguageProfileApi,
} from './lifestyle.api';
import { AppSelect } from '../../shared/components/AppSelect';

interface LanguagesPanelProps {
  token: string;
  onUnauthorized: () => void;
}

type LabTab = 'practice' | 'vocab' | 'notes' | 'history';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

const LANGUAGE_PRESETS = [
  { name: 'Inglês', code: 'en', speech: 'en-US', level: 'B1', goal: 25 },
  { name: 'Espanhol', code: 'es', speech: 'es-ES', level: 'A2', goal: 20 },
  { name: 'Francês', code: 'fr', speech: 'fr-FR', level: 'A1', goal: 20 },
  { name: 'Alemão', code: 'de', speech: 'de-DE', level: 'A1', goal: 20 },
  { name: 'Italiano', code: 'it', speech: 'it-IT', level: 'A1', goal: 20 },
  { name: 'Japonês', code: 'ja', speech: 'ja-JP', level: 'A1', goal: 25 },
  { name: 'Coreano', code: 'ko', speech: 'ko-KR', level: 'A1', goal: 20 },
] as const;

const PRACTICE_SKILLS = [
  { id: 'Listening', label: 'Listening', icon: Headphones },
  { id: 'Speaking', label: 'Speaking', icon: Mic },
  { id: 'Reading', label: 'Reading', icon: BookOpenText },
  { id: 'Writing', label: 'Writing', icon: NotebookPen },
  { id: 'Gramática', label: 'Gramática', icon: BookA },
] as const;

const NOTE_TOPICS = [
  'Gramática',
  'Frases úteis',
  'Expressões',
  'Pronúncia',
  'Resumo de aula',
] as const;

function resolveLangCodes(languageName: string): { code: string; speech: string } {
  const norm = languageName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (norm.includes('ingles') || norm.includes('english'))
    return { code: 'en', speech: 'en-US' };
  if (norm.includes('espanhol') || norm.includes('spanish'))
    return { code: 'es', speech: 'es-ES' };
  if (norm.includes('frances') || norm.includes('french'))
    return { code: 'fr', speech: 'fr-FR' };
  if (norm.includes('alemao') || norm.includes('german'))
    return { code: 'de', speech: 'de-DE' };
  if (norm.includes('italiano') || norm.includes('italian'))
    return { code: 'it', speech: 'it-IT' };
  if (norm.includes('japones') || norm.includes('japanese'))
    return { code: 'ja', speech: 'ja-JP' };
  if (norm.includes('coreano') || norm.includes('korean'))
    return { code: 'ko', speech: 'ko-KR' };
  if (norm.includes('chines') || norm.includes('mandarim'))
    return { code: 'zh', speech: 'zh-CN' };
  if (norm.includes('russo') || norm.includes('russian'))
    return { code: 'ru', speech: 'ru-RU' };
  return { code: 'en', speech: 'en-US' };
}

function speakText(text: string, speechLang: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = speechLang;
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

function extractBracketTag(text: string | null): { tag: string | null; body: string } {
  if (!text) return { tag: null, body: '' };
  const match = /^\[([^\]]+)\]\s*(.*)$/s.exec(text.trim());
  if (!match) return { tag: null, body: text.trim() };
  return { tag: match[1].trim(), body: match[2].trim() };
}

function computePracticeStreak(entries: LanguageEntry[], todayKey: string): number {
  const dates = new Set(
    entries.filter((e) => e.kind === 'practice').map((e) => e.entry_date)
  );
  let streak = 0;
  let cursor = dates.has(todayKey) ? todayKey : addLocalDays(todayKey, -1);
  while (dates.has(cursor)) {
    streak += 1;
    cursor = addLocalDays(cursor, -1);
  }
  return streak;
}

function formatTotalTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function LanguagesPanel({ token, onUnauthorized }: LanguagesPanelProps) {
  const todayKey = getLocalTodayKey();
  const [profiles, setProfiles] = useState<LanguageProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [entries, setEntries] = useState<LanguageEntry[]>([]);
  const [activeTab, setActiveTab] = useState<LabTab>('practice');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Profile modal state (create / edit)
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<LanguageProfile | null>(null);
  const [langName, setLangName] = useState('');
  const [langLevel, setLangLevel] = useState('A2');
  const [goalMin, setGoalMin] = useState('20');
  const [savingLang, setSavingLang] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const langInputRef = useRef<HTMLInputElement | null>(null);

  // Translator state
  const [translateDirection, setTranslateDirection] = useState<
    'pt-to-target' | 'target-to-pt'
  >('pt-to-target');
  const [sourceText, setSourceText] = useState('');
  const [translationResult, setTranslationResult] =
    useState<TranslateLanguageResponse | null>(null);
  const [translating, setTranslating] = useState(false);
  const [savedFromTranslator, setSavedFromTranslator] = useState(false);

  // Practice form state
  const [practiceSkill, setPracticeSkill] = useState<string>('Listening');
  const [practiceMinutes, setPracticeMinutes] = useState('15');
  const [practiceNotes, setPracticeNotes] = useState('');
  const [savingPractice, setSavingPractice] = useState(false);

  // Vocab + Flashcards state
  const [vocabTerm, setVocabTerm] = useState('');
  const [vocabTranslation, setVocabTranslation] = useState('');
  const [vocabExample, setVocabExample] = useState('');
  const [vocabSearch, setVocabSearch] = useState('');
  const [savingVocab, setSavingVocab] = useState(false);
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashRevealed, setFlashRevealed] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());

  // Study notes state
  const [noteTopic, setNoteTopic] = useState<string>('Gramática');
  const [noteContent, setNoteContent] = useState('');
  const [noteSearch, setNoteSearch] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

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
    Promise.all([fetchLanguageProfiles(token), fetchLanguageEntries(token)])
      .then(([loadedProfiles, loadedEntries]) => {
        if (cancelled) return;
        setProfiles(loadedProfiles);
        setSelectedProfileId((prev) => prev ?? loadedProfiles[0]?.id ?? null);
        setEntries(loadedEntries);
      })
      .catch((err: unknown) => {
        if (!cancelled) handleApiError(err, 'Erro ao carregar idiomas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  const closeProfileModal = useCallback(() => {
    setProfileModalOpen(false);
    setEditingProfile(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!profileModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingLang) {
        event.preventDefault();
        closeProfileModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profileModalOpen, savingLang, closeProfileModal]);

  const activeProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null;

  const langMeta = useMemo(
    () =>
      activeProfile
        ? resolveLangCodes(activeProfile.language_name)
        : { code: 'en', speech: 'en-US' },
    [activeProfile]
  );

  const profileEntries = useMemo(
    () => (activeProfile ? entries.filter((e) => e.profile_id === activeProfile.id) : []),
    [entries, activeProfile]
  );

  const practiceEntries = useMemo(
    () => profileEntries.filter((e) => e.kind === 'practice'),
    [profileEntries]
  );
  const vocabEntries = useMemo(
    () => profileEntries.filter((e) => e.kind === 'vocab'),
    [profileEntries]
  );
  const noteEntries = useMemo(
    () => profileEntries.filter((e) => e.kind === 'note'),
    [profileEntries]
  );

  const todayPracticeMinutes = useMemo(
    () =>
      practiceEntries
        .filter((e) => e.entry_date === todayKey)
        .reduce((acc, e) => acc + e.minutes, 0),
    [practiceEntries, todayKey]
  );
  const totalPracticeMinutes = useMemo(
    () => practiceEntries.reduce((acc, e) => acc + e.minutes, 0),
    [practiceEntries]
  );
  const streakDays = useMemo(
    () => computePracticeStreak(practiceEntries, todayKey),
    [practiceEntries, todayKey]
  );

  const minutesBySkill = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of practiceEntries) {
      const { tag } = extractBracketTag(entry.notes);
      const skill = tag || 'Geral';
      map.set(skill, (map.get(skill) ?? 0) + entry.minutes);
    }
    return map;
  }, [practiceEntries]);

  const filteredVocab = useMemo(() => {
    const q = vocabSearch.trim().toLowerCase();
    if (!q) return vocabEntries;
    return vocabEntries.filter(
      (v) =>
        (v.term ?? '').toLowerCase().includes(q) ||
        (v.translation ?? '').toLowerCase().includes(q) ||
        (v.notes ?? '').toLowerCase().includes(q)
    );
  }, [vocabEntries, vocabSearch]);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    if (!q) return noteEntries;
    return noteEntries.filter((n) => (n.notes ?? '').toLowerCase().includes(q));
  }, [noteEntries, noteSearch]);

  const openCreateProfileModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingProfile(null);
    setLangName('');
    setLangLevel('A2');
    setGoalMin('20');
    setError(null);
    setProfileModalOpen(true);
    requestAnimationFrame(() => langInputRef.current?.focus());
  };

  const openEditProfileModal = (
    profile: LanguageProfile,
    trigger: HTMLButtonElement | null
  ) => {
    lastTriggerRef.current = trigger;
    setEditingProfile(profile);
    setLangName(profile.language_name);
    setLangLevel(profile.level);
    setGoalMin(String(profile.daily_goal_minutes));
    setError(null);
    setProfileModalOpen(true);
    requestAnimationFrame(() => langInputRef.current?.focus());
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingLang || !langName.trim()) return;
    setSavingLang(true);
    setError(null);
    try {
      const clampedGoal = Math.max(5, Math.min(600, Number(goalMin) || 20));
      if (editingProfile) {
        const updated = await updateLanguageProfileApi(token, editingProfile.id, {
          language_name: langName.trim(),
          level: langLevel,
          daily_goal_minutes: clampedGoal,
        });
        setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      } else {
        const created = await createLanguageProfileApi(token, {
          language_name: langName.trim(),
          level: langLevel,
          daily_goal_minutes: clampedGoal,
        });
        setProfiles((prev) => [created, ...prev]);
        setSelectedProfileId(created.id);
      }
      closeProfileModal();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar idioma.');
    } finally {
      setSavingLang(false);
    }
  };

  const handleQuickCreatePreset = async (preset: (typeof LANGUAGE_PRESETS)[number]) => {
    if (savingLang) return;
    setSavingLang(true);
    setError(null);
    try {
      const created = await createLanguageProfileApi(token, {
        language_name: preset.name,
        level: preset.level,
        daily_goal_minutes: preset.goal,
      });
      setProfiles((prev) => [created, ...prev]);
      setSelectedProfileId(created.id);
    } catch (err: unknown) {
      handleApiError(err, `Erro ao adicionar ${preset.name}.`);
    } finally {
      setSavingLang(false);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    setError(null);
    try {
      await deleteLanguageProfileApi(token, profileId);
      setProfiles((prev) => {
        const next = prev.filter((p) => p.id !== profileId);
        if (selectedProfileId === profileId) {
          setSelectedProfileId(next[0]?.id ?? null);
        }
        return next;
      });
      setEntries((prev) => prev.filter((e) => e.profile_id !== profileId));
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir idioma.');
    }
  };

  const handleTranslate = async (event: FormEvent) => {
    event.preventDefault();
    if (translating || !sourceText.trim() || !activeProfile) return;
    setTranslating(true);
    setError(null);
    setSavedFromTranslator(false);
    try {
      const src = translateDirection === 'pt-to-target' ? 'pt' : langMeta.code;
      const tgt = translateDirection === 'pt-to-target' ? langMeta.code : 'pt';
      const result = await translateLanguageApi(token, {
        text: sourceText.trim(),
        source_lang: src,
        target_lang: tgt,
      });
      setTranslationResult(result);
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível traduzir agora.');
    } finally {
      setTranslating(false);
    }
  };

  const handleSaveTranslationToVocab = async () => {
    if (!activeProfile || !translationResult || savingVocab) return;
    const targetTerm =
      translateDirection === 'pt-to-target'
        ? translationResult.translated_text
        : sourceText.trim();
    const ptMeaning =
      translateDirection === 'pt-to-target'
        ? sourceText.trim()
        : translationResult.translated_text;

    setSavingVocab(true);
    setError(null);
    try {
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: 'vocab',
        entry_date: todayKey,
        term: targetTerm.slice(0, 120),
        translation: ptMeaning.slice(0, 160),
      });
      setEntries((prev) => [created, ...prev]);
      setSavedFromTranslator(true);
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar no vocabulário.');
    } finally {
      setSavingVocab(false);
    }
  };

  const handleQuickPractice = async (minutes: number, skillLabel?: string) => {
    if (!activeProfile || savingPractice) return;
    setSavingPractice(true);
    setError(null);
    try {
      const chosenSkill = skillLabel || practiceSkill;
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: 'practice',
        entry_date: todayKey,
        minutes,
        notes: `[${chosenSkill}] Prática rápida de ${minutes} min`,
      });
      setEntries((prev) => [created, ...prev]);
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao registrar prática.');
    } finally {
      setSavingPractice(false);
    }
  };

  const handleSavePractice = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeProfile || savingPractice) return;
    setSavingPractice(true);
    setError(null);
    try {
      const mins = Math.max(1, Math.min(600, Number(practiceMinutes) || 15));
      const detail = practiceNotes.trim();
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: 'practice',
        entry_date: todayKey,
        minutes: mins,
        notes: detail ? `[${practiceSkill}] ${detail}` : `[${practiceSkill}]`,
      });
      setEntries((prev) => [created, ...prev]);
      setPracticeNotes('');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao registrar sessão de prática.');
    } finally {
      setSavingPractice(false);
    }
  };

  const handleAddVocab = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeProfile || savingVocab || !vocabTerm.trim()) return;
    setSavingVocab(true);
    setError(null);
    try {
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: 'vocab',
        entry_date: todayKey,
        term: vocabTerm.trim(),
        translation: vocabTranslation.trim() || null,
        notes: vocabExample.trim() || null,
      });
      setEntries((prev) => [created, ...prev]);
      setVocabTerm('');
      setVocabTranslation('');
      setVocabExample('');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar vocabulário.');
    } finally {
      setSavingVocab(false);
    }
  };

  const handleAddNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeProfile || savingNote || !noteContent.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      const created = await createLanguageEntryApi(token, {
        profile_id: activeProfile.id,
        kind: 'note',
        entry_date: todayKey,
        notes: `[${noteTopic}] ${noteContent.trim()}`,
      });
      setEntries((prev) => [created, ...prev]);
      setNoteContent('');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao salvar anotação.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setDeletingEntryId(entryId);
    setError(null);
    try {
      await deleteLanguageEntryApi(token, entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir registro.');
    } finally {
      setDeletingEntryId(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Carregando laboratório de idiomas...
      </div>
    );
  }

  // Daily goal ring geometry
  const dailyGoal = activeProfile?.daily_goal_minutes ?? 20;
  const dailyRatio = Math.min(1, todayPracticeMinutes / Math.max(1, dailyGoal));
  const dailyPct = Math.round(dailyRatio * 100);
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - dailyRatio);

  // Flashcards deck
  const activeDeck = vocabEntries.filter((v) => !masteredIds.has(v.id));
  const currentCard =
    activeDeck.length > 0 ? activeDeck[flashIndex % activeDeck.length] : null;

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

      {profiles.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <Languages className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
              Qual idioma você está praticando?
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Tenha tradutor integrado, áudio de pronúncia, flashcards de vocabulário,
              prática por habilidade e caderno de gramática em um só lugar.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {LANGUAGE_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                disabled={savingLang}
                onClick={() => void handleQuickCreatePreset(preset)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-200"
              >
                <Plus className="h-3.5 w-3.5 text-rose-500" strokeWidth={2} />
                {preset.name}
                <span className="text-[10px] font-medium text-slate-400">
                  {preset.level}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={(e) => openCreateProfileModal(e.currentTarget)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Cadastrar outro idioma
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Language Switcher + Dashboard Summary */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {profiles.map((prof) => {
                  const active = activeProfile?.id === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfileId(prof.id);
                        setTranslationResult(null);
                        setFlashIndex(0);
                        setFlashRevealed(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-rose-600 text-white shadow-xs dark:bg-rose-500'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span>{prof.language_name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {prof.level}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={(e) => openCreateProfileModal(e.currentTarget)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  Idioma
                </button>
              </div>

              {activeProfile && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => openEditProfileModal(activeProfile, e.currentTarget)}
                    aria-label={`Editar ${activeProfile.language_name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteProfile(activeProfile.id)}
                    aria-label={`Excluir ${activeProfile.language_name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>

            {activeProfile && (
              <div className="mt-4 grid grid-cols-1 items-center gap-4 border-t border-slate-100 pt-4 md:grid-cols-12 dark:border-slate-800">
                {/* Daily goal ring */}
                <div className="flex items-center gap-3.5 md:col-span-5">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 64 64">
                      <circle
                        cx="32"
                        cy="32"
                        r={ringR}
                        fill="none"
                        strokeWidth="6"
                        className="stroke-slate-100 dark:stroke-slate-800"
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r={ringR}
                        fill="none"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringC}
                        strokeDashoffset={ringOffset}
                        className={
                          dailyPct >= 100
                            ? 'stroke-emerald-500 transition-[stroke-dashoffset] duration-300'
                            : 'stroke-rose-500 transition-[stroke-dashoffset] duration-300'
                        }
                      />
                    </svg>
                    <span className="absolute text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {dailyPct}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {todayPracticeMinutes} / {activeProfile.daily_goal_minutes} min hoje
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {dailyPct >= 100
                        ? 'Meta diária batida!'
                        : `Faltam ${Math.max(0, activeProfile.daily_goal_minutes - todayPracticeMinutes)} min para a meta`}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[10, 15, 30].map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={savingPractice}
                          onClick={() => void handleQuickPractice(m)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          +{m}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Compact Stats */}
                <div className="grid grid-cols-3 gap-2 md:col-span-7">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Flame className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.75} />
                      Sequência
                    </span>
                    <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {streakDays}d
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <BookA className="h-3.5 w-3.5 text-rose-500" strokeWidth={1.75} />
                      Vocabulário
                    </span>
                    <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {vocabEntries.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-sky-500" strokeWidth={1.75} />
                      Acumulado
                    </span>
                    <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTotalTime(totalPracticeMinutes)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 4 Lab Tool Tabs */}
          {activeProfile && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div
                role="tablist"
                aria-label="Ferramentas do idioma"
                className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-4 dark:border-slate-800"
              >
                {(
                  [
                    { id: 'practice', label: 'Tradutor & Prática', icon: Languages },
                    {
                      id: 'vocab',
                      label: `Vocabulário & Flashcards (${vocabEntries.length})`,
                      icon: Layers,
                    },
                    {
                      id: 'notes',
                      label: `Caderno (${noteEntries.length})`,
                      icon: NotebookPen,
                    },
                    {
                      id: 'history',
                      label: `Histórico (${practiceEntries.length})`,
                      icon: History,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-rose-600 text-white dark:bg-rose-500'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: TRANSLATOR + PRACTICE SESSION */}
              {activeTab === 'practice' && (
                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Live Translator */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <Sparkles
                          className="h-3.5 w-3.5 text-rose-500"
                          strokeWidth={1.75}
                        />
                        Tradutor rápido
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setTranslateDirection((prev) =>
                            prev === 'pt-to-target' ? 'target-to-pt' : 'pt-to-target'
                          );
                          setTranslationResult(null);
                          setSavedFromTranslator(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <span>
                          {translateDirection === 'pt-to-target'
                            ? `Português → ${activeProfile.language_name}`
                            : `${activeProfile.language_name} → Português`}
                        </span>
                        <ArrowLeftRight className="h-3 w-3 text-rose-500" />
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => void handleTranslate(e)}
                      className="mt-3 space-y-2.5"
                    >
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={sourceText}
                        onChange={(e) => {
                          setSourceText(e.target.value);
                          setSavedFromTranslator(false);
                        }}
                        placeholder={
                          translateDirection === 'pt-to-target'
                            ? `Digite uma palavra ou frase em português para traduzir para ${activeProfile.language_name}...`
                            : `Cole uma palavra ou frase em ${activeProfile.language_name}...`
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={translating || !sourceText.trim()}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
                      >
                        {translating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Languages className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        {translating ? 'Traduzindo...' : 'Traduzir'}
                      </button>
                    </form>

                    {translationResult && (
                      <div className="mt-3 rounded-xl border border-rose-200/80 bg-white p-3.5 dark:border-rose-900/50 dark:bg-slate-900">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {translationResult.translated_text}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              speakText(
                                translateDirection === 'pt-to-target'
                                  ? translationResult.translated_text
                                  : sourceText,
                                langMeta.speech
                              )
                            }
                            aria-label="Ouvir pronúncia"
                            title="Ouvir pronúncia"
                            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </div>

                        {translationResult.matches.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {translationResult.matches.map((m, idx) => (
                              <span
                                key={`${m.target}-${idx}`}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {m.target}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          {savedFromTranslator ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Salvo no vocabulário!
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={savingVocab}
                              onClick={() => void handleSaveTranslationToVocab()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                              Salvar no meu vocabulário
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Practice Session Logger by Skill */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Registrar prática por habilidade
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Equilibre escuta, fala, leitura, escrita e gramática.
                    </p>

                    <form
                      onSubmit={(e) => void handleSavePractice(e)}
                      className="mt-3 space-y-3"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {PRACTICE_SKILLS.map((sk) => {
                          const Icon = sk.icon;
                          const selected = practiceSkill === sk.id;
                          return (
                            <button
                              key={sk.id}
                              type="button"
                              onClick={() => setPracticeSkill(sk.id)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                                selected
                                  ? 'bg-rose-600 text-white dark:bg-rose-500'
                                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              <Icon className="h-3 w-3" strokeWidth={1.75} />
                              {sk.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor="lang-practice-min"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            Minutos
                          </label>
                          <input
                            id="lang-practice-min"
                            type="number"
                            min={1}
                            max={600}
                            required
                            value={practiceMinutes}
                            onChange={(e) => setPracticeMinutes(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="lang-practice-notes"
                            className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            O que você praticou? (opcional)
                          </label>
                          <input
                            id="lang-practice-notes"
                            type="text"
                            maxLength={400}
                            value={practiceNotes}
                            onChange={(e) => setPracticeNotes(e.target.value)}
                            placeholder="Ex.: Episódio de podcast sem legenda, conversação..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingPractice}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                        {savingPractice ? 'Salvando...' : 'Registrar prática'}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* TAB 2: VOCABULARY & INTERACTIVE FLASHCARDS */}
              {activeTab === 'vocab' && (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={vocabEntries.length === 0}
                      onClick={() => {
                        setFlashcardMode((prev) => !prev);
                        setFlashIndex(0);
                        setFlashRevealed(false);
                      }}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                        flashcardMode
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {flashcardMode
                        ? 'Voltar para lista'
                        : `Treinar Flashcards (${activeDeck.length})`}
                    </button>

                    {!flashcardMode && vocabEntries.length > 0 && (
                      <div className="relative w-full sm:w-60">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="search"
                          value={vocabSearch}
                          onChange={(e) => setVocabSearch(e.target.value)}
                          placeholder="Buscar palavra..."
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>

                  {flashcardMode ? (
                    <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-slate-50 p-6 text-center dark:border-rose-900/50 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-950">
                      {!currentCard ? (
                        <div className="space-y-3 py-4">
                          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            Você revisou todas as palavras desta rodada!
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setMasteredIds(new Set());
                              setFlashIndex(0);
                              setFlashRevealed(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reiniciar baralho
                          </button>
                        </div>
                      ) : (
                        <div className="mx-auto max-w-md space-y-4">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Carta {(flashIndex % activeDeck.length) + 1} de{' '}
                            {activeDeck.length} · {masteredIds.size} dominada(s)
                          </p>

                          <div className="flex items-center justify-center gap-2">
                            <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                              {currentCard.term}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                speakText(currentCard.term ?? '', langMeta.speech)
                              }
                              aria-label="Ouvir pronúncia"
                              className="rounded-full border border-slate-200 bg-white p-2 text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </div>

                          {flashRevealed ? (
                            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                              <p className="text-base font-semibold text-rose-700 dark:text-rose-300">
                                {currentCard.translation || 'Sem tradução cadastrada'}
                              </p>
                              {currentCard.notes && (
                                <p className="text-xs italic text-slate-500 dark:text-slate-400">
                                  “{currentCard.notes}”
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFlashRevealed(true)}
                              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              Revelar tradução
                            </button>
                          )}

                          {flashRevealed && (
                            <div className="flex justify-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setFlashIndex((i) => i + 1);
                                  setFlashRevealed(false);
                                }}
                                className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
                              >
                                Revisar depois
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMasteredIds((prev) =>
                                    new Set(prev).add(currentCard.id)
                                  );
                                  setFlashRevealed(false);
                                }}
                                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Dominei
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Add Vocab form */}
                      <form
                        onSubmit={(e) => void handleAddVocab(e)}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={vocabTerm}
                          onChange={(e) => setVocabTerm(e.target.value)}
                          placeholder={`Palavra/frase em ${activeProfile.language_name}`}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          maxLength={160}
                          value={vocabTranslation}
                          onChange={(e) => setVocabTranslation(e.target.value)}
                          placeholder="Tradução em português"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          maxLength={300}
                          value={vocabExample}
                          onChange={(e) => setVocabExample(e.target.value)}
                          placeholder="Frase de exemplo (opc.)"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="submit"
                          disabled={savingVocab}
                          className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 sm:col-span-2"
                        >
                          + Salvar
                        </button>
                      </form>

                      {filteredVocab.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          Nenhuma palavra salva ainda. Use o Tradutor ou adicione acima
                          para montar seu baralho de Flashcards.
                        </p>
                      ) : (
                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {filteredVocab.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    {item.term}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      speakText(item.term ?? '', langMeta.speech)
                                    }
                                    aria-label={`Ouvir ${item.term}`}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-rose-600 dark:hover:bg-slate-800"
                                  >
                                    <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  </button>
                                </div>
                                {item.translation && (
                                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                                    {item.translation}
                                  </p>
                                )}
                                {item.notes && (
                                  <p className="mt-1 text-[11px] italic text-slate-500 dark:text-slate-400">
                                    “{item.notes}”
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={deletingEntryId === item.id}
                                onClick={() => void handleDeleteEntry(item.id)}
                                aria-label="Excluir palavra"
                                className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: STUDY NOTEBOOK */}
              {activeTab === 'notes' && (
                <div className="mt-4 space-y-4">
                  <form
                    onSubmit={(e) => void handleAddNote(e)}
                    className="space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {NOTE_TOPICS.map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setNoteTopic(topic)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            noteTopic === topic
                              ? 'bg-rose-600 text-white dark:bg-rose-500'
                              : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {topic}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      required
                      maxLength={480}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder="Anote uma regra gramatical, expressão idiomática ou resumo da aula..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingNote || !noteContent.trim()}
                        className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {savingNote ? 'Salvando...' : 'Salvar anotação'}
                      </button>
                    </div>
                  </form>

                  {noteEntries.length > 0 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="search"
                        value={noteSearch}
                        onChange={(e) => setNoteSearch(e.target.value)}
                        placeholder="Buscar nas anotações..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  )}

                  {filteredNotes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Nenhuma anotação salva neste idioma ainda.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredNotes.map((entry) => {
                        const { tag, body } = extractBracketTag(entry.notes);
                        return (
                          <li
                            key={entry.id}
                            className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {tag && (
                                  <span className="rounded-md bg-rose-500/12 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                    {tag}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-400">
                                  {formatLocalDatePtBR(entry.entry_date)}
                                </span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800 dark:text-slate-100">
                                {body}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={deletingEntryId === entry.id}
                              onClick={() => void handleDeleteEntry(entry.id)}
                              aria-label="Excluir anotação"
                              className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 4: PRACTICE HISTORY */}
              {activeTab === 'history' && (
                <div className="mt-4 space-y-4">
                  {minutesBySkill.size > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {Array.from(minutesBySkill.entries()).map(([skill, mins]) => (
                        <span
                          key={skill}
                          className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {skill}: {formatTotalTime(mins)}
                        </span>
                      ))}
                    </div>
                  )}

                  {practiceEntries.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Nenhuma prática registrada ainda.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {practiceEntries.map((entry) => {
                        const { tag, body } = extractBracketTag(entry.notes);
                        return (
                          <li
                            key={entry.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-rose-700 dark:text-rose-300">
                                  {entry.minutes} min
                                </span>
                                {tag && (
                                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {tag}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-400">
                                  {formatLocalDatePtBR(entry.entry_date)}
                                </span>
                              </div>
                              {body && (
                                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                                  {body}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={deletingEntryId === entry.id}
                              onClick={() => void handleDeleteEntry(entry.id)}
                              aria-label="Excluir prática"
                              className="shrink-0 rounded p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Modal Criar / Editar Idioma */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lang-profile-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingLang) closeProfileModal();
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="lang-profile-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingProfile ? 'Editar idioma' : 'Novo idioma'}
              </h3>
              <button
                type="button"
                disabled={savingLang}
                onClick={closeProfileModal}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveProfile(e)}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="lang-modal-name"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Idioma
                </label>
                <input
                  ref={langInputRef}
                  id="lang-modal-name"
                  type="text"
                  required
                  maxLength={60}
                  value={langName}
                  onChange={(e) => setLangName(e.target.value)}
                  placeholder="Ex.: Inglês, Espanhol, Japonês"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lang-modal-level"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nível atual (CEFR)
                  </label>
                  <AppSelect
                    id="lang-modal-level"
                    value={langLevel}
                    onChange={(e) => setLangLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </AppSelect>
                </div>

                <div>
                  <label
                    htmlFor="lang-modal-goal"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Meta diária (min)
                  </label>
                  <input
                    id="lang-modal-goal"
                    type="number"
                    min={5}
                    max={600}
                    required
                    value={goalMin}
                    onChange={(e) => setGoalMin(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={savingLang}
                  onClick={closeProfileModal}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLang}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {savingLang ? 'Salvando...' : editingProfile ? 'Salvar' : 'Criar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
