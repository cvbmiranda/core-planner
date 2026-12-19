import { useState, type FormEvent } from 'react';
import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';

export const MEAL_SLOTS: { slot: MealSlot; label: string }[] = [
  { slot: 'breakfast', label: 'Café da manhã' },
  { slot: 'lunch', label: 'Almoço' },
  { slot: 'snack', label: 'Lanche' },
  { slot: 'dinner', label: 'Jantar' },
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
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
      className="space-y-2.5 rounded-xl border border-indigo-300 bg-indigo-50/40 p-3 dark:border-indigo-800 dark:bg-indigo-950/30"
    >
      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
        {dayLabel} • {slotLabel}
      </p>
      <input
        type="text"
        required
        maxLength={140}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ex.: Ovos mexidos + frutas"
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      />
      <input
        type="text"
        maxLength={400}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Observações (opcional)"
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      />
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500"
        >
          {submitting ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
