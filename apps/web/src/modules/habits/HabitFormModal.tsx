import { useState, type FormEvent } from 'react';
import type {
  CreateHabitRequest,
  Habit,
  HabitColor,
  UpdateHabitRequest,
} from '@core-planner/shared-types';
import { WEEKDAYS } from '../../shared/utils/date';

const COLOR_OPTIONS: { value: HabitColor; label: string; swatch: string }[] = [
  { value: 'indigo', label: 'Índigo', swatch: 'bg-indigo-500' },
  { value: 'emerald', label: 'Esmeralda', swatch: 'bg-emerald-500' },
  { value: 'amber', label: 'Âmbar', swatch: 'bg-amber-500' },
  { value: 'rose', label: 'Rosa', swatch: 'bg-rose-500' },
  { value: 'sky', label: 'Azul', swatch: 'bg-sky-500' },
  { value: 'violet', label: 'Violeta', swatch: 'bg-violet-500' },
];

interface HabitFormModalProps {
  habit: Habit | null;
  onClose: () => void;
  onSubmit: (payload: CreateHabitRequest | UpdateHabitRequest) => Promise<void>;
}

export function HabitFormModal({ habit, onClose, onSubmit }: HabitFormModalProps) {
  const [title, setTitle] = useState(habit?.title ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [daysMask, setDaysMask] = useState<number>(habit?.days_mask ?? 127);
  const [color, setColor] = useState<HabitColor>(habit?.color ?? 'indigo');
  const [active, setActive] = useState<boolean>(habit?.active ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDayBit = (bit: number) => {
    setDaysMask((prev) => {
      const next = prev ^ bit;
      return next === 0 ? prev : next;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Informe um título para o hábito.');
      return;
    }
    if (daysMask < 1 || daysMask > 127) {
      setError('Selecione pelo menos um dia da semana.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(
        habit
          ? {
              title: trimmedTitle,
              description: description.trim() || null,
              days_mask: daysMask,
              color,
              active,
            }
          : {
              title: trimmedTitle,
              description: description.trim() || null,
              days_mask: daysMask,
              color,
            }
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar hábito.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px] dark:bg-black/70"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 id="habit-modal-title" className="text-lg font-semibold">
            {habit ? 'Editar hábito' : 'Novo hábito'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Título
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Ler 20 minutos"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Descrição (opcional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Detalhes curtos da rotina"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Dias da semana
            </span>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const selected = (daysMask & day.bit) !== 0;
                return (
                  <button
                    key={day.index}
                    type="button"
                    onClick={() => toggleDayBit(day.bit)}
                    aria-pressed={selected}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cor
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setColor(option.value)}
                  aria-label={option.label}
                  aria-pressed={color === option.value}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    color === option.value
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${option.swatch}`} />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </div>

          {habit && (
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              <span>Hábito ativo</span>
            </label>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {submitting ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
