import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Coffee, Cookie, Moon, Utensils, type LucideIcon } from 'lucide-react';
import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';

export const MEAL_SLOTS: { slot: MealSlot; label: string; Icon: LucideIcon }[] = [
  { slot: 'breakfast', label: 'Café da manhã', Icon: Coffee },
  { slot: 'lunch', label: 'Almoço', Icon: Utensils },
  { slot: 'snack', label: 'Lanche', Icon: Cookie },
  { slot: 'dinner', label: 'Jantar', Icon: Moon },
];

interface MealSlotFormProps {
  dayLabel: string;
  slotLabel: string;
  initialEntry: MealEntry | null;
  onCancel: () => void;
  onSave: (payload: UpsertMealEntryRequest) => Promise<void>;
}

export function MealSlotForm({
  dayLabel,
  slotLabel,
  initialEntry,
  onCancel,
  onSave,
}: MealSlotFormProps) {
  const [title, setTitle] = useState(initialEntry?.title ?? '');
  const [notes, setNotes] = useState(initialEntry?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    titleInputRef.current?.focus();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe a refeição.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        title: trimmed,
        notes: notes.trim() || null,
      });
      onCancel();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar refeição.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !submitting) {
          event.preventDefault();
          onCancel();
        }
      }}
      className="space-y-2.5 rounded-xl border border-orange-300 bg-orange-50/40 p-3 dark:border-orange-800 dark:bg-orange-950/30"
    >
      <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">
        {dayLabel} • {slotLabel}
      </p>
      <input
        ref={titleInputRef}
        type="text"
        required
        maxLength={140}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ex.: Ovos mexidos + frutas"
        aria-label={`Refeição para ${slotLabel} de ${dayLabel}`}
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      />
      <input
        type="text"
        maxLength={400}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Observações (opcional)"
        aria-label={`Observações para ${slotLabel} de ${dayLabel}`}
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      />
      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-orange-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
        >
          {submitting ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
