import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  ListChecks,
  Lock,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type { NavSection } from '../../shared/components/AppShell';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';
import { formatLocalDatePtBR } from '../../shared/utils/date';
import { createReminderApi } from '../automation/automation.api';
import { createTransactionApi, formatCentsBRL } from '../finance/finance.api';
import { createUrgentTaskApi } from '../focus/focus.api';
import { ApiError, createHabitApi } from '../habits/habits.api';
import { parseQuickCaptureInput, type QuickCaptureKind } from './quickCapture';

interface QuickCaptureCardProps {
  token: string;
  todayKey: string;
  financeVaultLocked: boolean;
  onCaptured: () => void;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

const KIND_META: Record<
  QuickCaptureKind,
  { label: string; badgeClass: string; Icon: typeof Wallet }
> = {
  finance: {
    label: 'Finanças',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
    Icon: Wallet,
  },
  task: {
    label: 'Tarefa',
    badgeClass:
      'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300',
    Icon: ListChecks,
  },
  habit: {
    label: 'Hábito',
    badgeClass:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    Icon: Target,
  },
  reminder: {
    label: 'Lembrete',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    Icon: Bell,
  },
};

const EXAMPLES = [
  'Gastei 42,50 no mercado hoje',
  'Tarefa enviar relatório amanhã urgente',
  'Hábito ler 20 minutos todo dia',
  'Lembrete pagar internet amanhã 18h',
];

export function QuickCaptureCard({
  token,
  todayKey,
  financeVaultLocked,
  onCaptured,
  onNavigate,
  onUnauthorized,
}: QuickCaptureCardProps) {
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleFocusEvent = () => {
      inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      inputRef.current?.focus();
    };
    window.addEventListener('core-planner:focus-quick-capture', handleFocusEvent);
    return () =>
      window.removeEventListener('core-planner:focus-quick-capture', handleFocusEvent);
  }, []);

  const preview = useMemo(
    () => parseQuickCaptureInput(input, todayKey),
    [input, todayKey]
  );

  const handleConfirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!preview || saving) return;

    if (preview.kind === 'finance' && financeVaultLocked) {
      setError('Desbloqueie o Cofre de Finanças para registrar lançamentos.');
      return;
    }

    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      if (preview.kind === 'finance') {
        await createTransactionApi(token, {
          type: preview.transactionType,
          category: preview.category,
          description: preview.description,
          amount_cents: preview.amount_cents,
          occurred_at: preview.occurred_at,
        });
        invalidateCachePrefix('finance:');
        setFeedback(
          `Lançamento salvo: ${preview.description} (${formatCentsBRL(preview.amount_cents)}).`
        );
      } else if (preview.kind === 'task') {
        await createUrgentTaskApi(token, {
          title: preview.title,
          priority: preview.priority,
          due_date: preview.due_date,
        });
        invalidateCachePrefix('focus:');
        setFeedback(`Tarefa criada: ${preview.title}.`);
      } else if (preview.kind === 'habit') {
        await createHabitApi(token, {
          title: preview.title,
          days_mask: preview.days_mask,
        });
        invalidateCachePrefix('habits:');
        setFeedback(`Hábito criado: ${preview.title}.`);
      } else {
        await createReminderApi(token, {
          title: preview.title,
          remind_date: preview.remind_date,
          remind_time: preview.remind_time ?? undefined,
          module: preview.module,
        });
        invalidateCachePrefix('automation:');
        setFeedback(`Lembrete agendado: ${preview.title}.`);
      }

      invalidateCachePrefix('dashboard:');
      setInput('');
      onCaptured();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar a captura rápida.'
      );
    } finally {
      setSaving(false);
    }
  };

  const kindMeta = preview ? KIND_META[preview.kind] : null;
  const KindIcon = kindMeta?.Icon ?? Sparkles;

  return (
    <section
      aria-label="Captura rápida em português"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Sparkles
              className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Captura rápida
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Digite uma frase em português para criar tarefa, gasto, hábito ou lembrete com
            confirmação antes de salvar.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleConfirm(e)} className="mt-3 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="quick-capture-input" className="sr-only">
              Frase para captura rápida
            </label>
            <input
              ref={inputRef}
              id="quick-capture-input"
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError(null);
                setFeedback(null);
              }}
              placeholder="Ex.: Gastei 45,90 no mercado hoje ou Lembrete beber água 15h"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            {input && (
              <button
                type="button"
                aria-label="Limpar captura rápida"
                onClick={() => {
                  setInput('');
                  setError(null);
                }}
                className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>

        {/* Example chips when empty */}
        {!input && (
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setInput(example);
                  setFeedback(null);
                  setError(null);
                }}
                className="min-h-9 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {example}
              </button>
            ))}
          </div>
        )}

        {/* Deterministic preview + explicit confirmation */}
        {preview && kindMeta && (
          <div
            role="region"
            aria-label="Pré-visualização da captura rápida"
            className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${kindMeta.badgeClass}`}
              >
                <KindIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                {kindMeta.label}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pré-visualização local — revise antes de salvar
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs text-slate-700 sm:grid-cols-2 dark:text-slate-200">
              {preview.kind === 'finance' && (
                <>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Descrição:</span>{' '}
                    <strong>{preview.description}</strong>
                  </p>
                  <p className="tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">Valor:</span>{' '}
                    <strong>
                      {preview.transactionType === 'income' ? '+' : '-'}
                      {formatCentsBRL(preview.amount_cents)}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Categoria:</span>{' '}
                    <strong>{preview.category}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Data:</span>{' '}
                    <strong>{formatLocalDatePtBR(preview.occurred_at)}</strong>
                  </p>
                </>
              )}

              {preview.kind === 'task' && (
                <>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Título:</span>{' '}
                    <strong>{preview.title}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">
                      Prioridade:
                    </span>{' '}
                    <strong>
                      {preview.priority === 'high'
                        ? 'Alta'
                        : preview.priority === 'low'
                          ? 'Baixa'
                          : 'Média'}
                    </strong>
                  </p>
                  {preview.due_date && (
                    <p>
                      <span className="text-slate-500 dark:text-slate-400">Prazo:</span>{' '}
                      <strong>{formatLocalDatePtBR(preview.due_date)}</strong>
                    </p>
                  )}
                </>
              )}

              {preview.kind === 'habit' && (
                <>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Hábito:</span>{' '}
                    <strong>{preview.title}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">
                      Frequência:
                    </span>{' '}
                    <strong>{preview.scheduleLabel}</strong>
                  </p>
                </>
              )}

              {preview.kind === 'reminder' && (
                <>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Lembrete:</span>{' '}
                    <strong>{preview.title}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 dark:text-slate-400">Quando:</span>{' '}
                    <strong>
                      {formatLocalDatePtBR(preview.remind_date)}
                      {preview.remind_time ? ` às ${preview.remind_time}` : ''}
                    </strong>
                  </p>
                </>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              {preview.kind === 'finance' && financeVaultLocked ? (
                <button
                  type="button"
                  onClick={() => onNavigate('finances')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-950"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Desbloquear Cofre em Finanças
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  {saving ? 'Salvando...' : 'Confirmar e salvar'}
                </button>
              )}
            </div>
          </div>
        )}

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
    </section>
  );
}
