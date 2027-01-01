import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookHeart, CalendarDays, CheckCircle2, ShieldAlert, Smile } from 'lucide-react';
import type { DailyCheckin, PersonalNote } from '@core-planner/shared-types';
import {
  formatLocalDatePtBR,
  formatMonthPtBR,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { fetchDailyCheckins, upsertDailyCheckinApi } from '../focus/focus.api';
import { ApiError } from '../habits/habits.api';
import { createPersonalNoteApi } from './personal.api';

interface ShortJournalCardProps {
  token: string;
  gratitudeNotes: PersonalNote[];
  onGratitudeAdded: (note: PersonalNote) => void;
  onUnauthorized: () => void;
}

const MOOD_LABELS: Record<number, { label: string; colorClass: string }> = {
  1: { label: 'Difícil', colorClass: 'bg-rose-500 text-white' },
  2: { label: 'Baixo', colorClass: 'bg-amber-500 text-white' },
  3: { label: 'Neutro', colorClass: 'bg-slate-500 text-white' },
  4: { label: 'Bom', colorClass: 'bg-sky-500 text-white' },
  5: { label: 'Ótimo', colorClass: 'bg-emerald-600 text-white' },
};

export function ShortJournalCard({
  token,
  gratitudeNotes,
  onGratitudeAdded,
  onUnauthorized,
}: ShortJournalCardProps) {
  const todayKey = getLocalTodayKey();
  const currentMonth = todayKey.slice(0, 7);

  const [checkins, setCheckins] = useState<DailyCheckin[]>([]);
  const [mood, setMood] = useState<number>(4);
  const [good1, setGood1] = useState('');
  const [good2, setGood2] = useState('');
  const [good3, setGood3] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const from = `${currentMonth}-01`;
    fetchDailyCheckins(token, from, todayKey)
      .then((rows) => {
        if (cancelled) return;
        setCheckins(rows);
        const todayEntry = rows.find((r) => r.checkin_date === todayKey);
        if (todayEntry) {
          setMood(todayEntry.mood);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) {
          onUnauthorized();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, currentMonth, todayKey, onUnauthorized]);

  const checkinByDate = useMemo(() => {
    const map = new Map<string, DailyCheckin>();
    for (const c of checkins) {
      map.set(c.checkin_date, c);
    }
    return map;
  }, [checkins]);

  const monthDays = useMemo(() => {
    const [year, month] = currentMonth.split('-').map(Number);
    const totalDays = new Date(year, month, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return `${currentMonth}-${day}`;
    });
  }, [currentMonth]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const items = [good1, good2, good3].map((s) => s.trim()).filter(Boolean);
    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      const summaryNote =
        items.length > 0 ? `Três coisas boas: ${items.join(' • ')}` : null;
      const savedCheckin = await upsertDailyCheckinApi(token, todayKey, {
        mood,
        energy: Math.min(5, Math.max(1, mood)),
        focus_note: summaryNote,
      });

      setCheckins((prev) => {
        const filtered = prev.filter((c) => c.checkin_date !== todayKey);
        return [savedCheckin, ...filtered];
      });

      for (const text of items) {
        const created = await createPersonalNoteApi(token, {
          kind: 'gratitude',
          title: `Gratidão (${formatLocalDatePtBR(todayKey)})`,
          content: text,
        });
        onGratitudeAdded(created);
      }

      setGood1('');
      setGood2('');
      setGood3('');
      setFeedback(
        items.length > 0
          ? `Diário e ${items.length} registro(s) de gratidão salvos para ${formatLocalDatePtBR(todayKey)}.`
          : `Humor de ${formatLocalDatePtBR(todayKey)} atualizado.`
      );
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar o diário curto.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Diário curto e visão mensal de humor"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
          >
            <BookHeart className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Diário curto: Três coisas boas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Registre seu humor e até três pontos positivos do dia (
              {gratitudeNotes.length} notas de gratidão salvas).
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Smile className="h-3.5 w-3.5 text-rose-500" strokeWidth={1.75} />
            Como está seu humor hoje?
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Humor">
            {[1, 2, 3, 4, 5].map((value) => {
              const selected = mood === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMood(value)}
                  className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? `${MOOD_LABELS[value].colorClass} border-transparent`
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {value} · {MOOD_LABELS[value].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={good1}
            onChange={(e) => setGood1(e.target.value)}
            maxLength={180}
            placeholder="1. Uma coisa boa de hoje..."
            aria-label="Primeira coisa boa de hoje"
            className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <input
            type="text"
            value={good2}
            onChange={(e) => setGood2(e.target.value)}
            maxLength={180}
            placeholder="2. Outro momento positivo..."
            aria-label="Segunda coisa boa de hoje"
            className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <input
            type="text"
            value={good3}
            onChange={(e) => setGood3(e.target.value)}
            maxLength={180}
            placeholder="3. Algo pelo qual sou grato..."
            aria-label="Terceira coisa boa de hoje"
            className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            Isolado por conta no banco de dados (armazenamento padrão, sem criptografia
            cliente-side).
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
          >
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
            {saving ? 'Salvando...' : 'Salvar diário de hoje'}
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            role="status"
            className="text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            {feedback}
          </p>
        )}
      </form>

      {/* Visão mensal de humor */}
      <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <CalendarDays className="h-3.5 w-3.5 text-rose-500" strokeWidth={1.75} />
            Visão mensal de humor — {formatMonthPtBR(currentMonth)}
          </p>
          <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {checkins.length} dia(s) registrados
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-7 gap-1.5 sm:grid-cols-10 md:grid-cols-11">
          {monthDays.map((dk) => {
            const entry = checkinByDate.get(dk);
            const dayNum = dk.slice(8, 10);
            const isToday = dk === todayKey;
            return (
              <div
                key={dk}
                title={
                  entry
                    ? `${dk}: Humor ${entry.mood}/5${entry.focus_note ? ` — ${entry.focus_note}` : ''}`
                    : `${dk}: Sem registro`
                }
                className={`flex h-9 flex-col items-center justify-center rounded-lg border text-[11px] font-semibold tabular-nums ${
                  entry
                    ? `${MOOD_LABELS[entry.mood]?.colorClass ?? 'bg-slate-500 text-white'} border-transparent`
                    : isToday
                      ? 'border-rose-400 bg-rose-50/60 text-rose-700 dark:border-rose-500 dark:bg-rose-950/30 dark:text-rose-300'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-600'
                }`}
              >
                <span>{dayNum}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
