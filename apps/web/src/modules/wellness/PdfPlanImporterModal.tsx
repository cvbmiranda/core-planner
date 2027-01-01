import { useEffect, useState, type ChangeEvent } from 'react';
import { Check, FileText, Upload, X } from 'lucide-react';
import type { MealSlot } from '@core-planner/shared-types';
import { getLocalTodayKey, WEEKDAYS } from '../../shared/utils/date';
import {
  extractTextFromPdfBuffer,
  parseDietSuggestionsFromText,
  parseWorkoutSuggestionsFromText,
  type ParsedMealSuggestion,
  type ParsedWorkoutSuggestion,
} from '../../shared/utils/pdfText';
import { upsertMealApi } from '../meals/meals.api';
import { createWorkoutApi } from './wellness.api';
import { AppSelect } from '../../shared/components/AppSelect';

interface PdfPlanImporterModalProps {
  token: string;
  mode: 'diet' | 'workout';
  onClose: () => void;
  onImported: () => Promise<void>;
}

const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Café da manhã',
  lunch: 'Almoço',
  snack: 'Lanche',
  dinner: 'Jantar',
};

export function PdfPlanImporterModal({
  token,
  mode,
  onClose,
  onImported,
}: PdfPlanImporterModalProps) {
  const [rawText, setRawText] = useState('');
  const [meals, setMeals] = useState<ParsedMealSuggestion[]>([]);
  const [workouts, setWorkouts] = useState<ParsedWorkoutSuggestion[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const parseText = (text: string) => {
    setRawText(text);
    if (mode === 'diet') {
      const parsed = parseDietSuggestionsFromText(text);
      setMeals(parsed);
      setInfo(
        parsed.length > 0
          ? `${parsed.length} refeições sugeridas. Revise e confirme antes de salvar.`
          : 'Nenhuma refeição detectada automaticamente. Você pode ajustar o texto abaixo (ex.: "Almoço: Frango grelhado e arroz") e reprocessar.'
      );
    } else {
      const parsed = parseWorkoutSuggestionsFromText(text);
      setWorkouts(parsed);
      setInfo(
        parsed.length > 0
          ? `${parsed.length} exercícios sugeridos. Revise e confirme antes de salvar.`
          : 'Nenhum exercício detectado automaticamente. Use o formato "Agachamento 4x10 40kg" no texto abaixo e clique em Reprocessar.'
      );
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('O arquivo PDF excede 10 MB.');
      return;
    }

    setExtracting(true);
    setError(null);
    setInfo(null);
    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractTextFromPdfBuffer(buffer);
      if (!extracted) {
        setRawText('');
        setInfo(
          'Não foi possível extrair texto selecionável deste PDF (pode ser escaneado). Cole o texto manualmente abaixo para revisar e importar.'
        );
      } else {
        parseText(extracted);
      }
    } catch {
      setError('Erro ao ler o arquivo PDF. Você pode colar o texto manualmente abaixo.');
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      if (mode === 'diet') {
        const selected = meals.filter((m) => m.selected && m.title.trim().length > 0);
        if (selected.length === 0) {
          setError('Selecione pelo menos uma refeição válida para salvar.');
          setSaving(false);
          return;
        }
        for (const item of selected) {
          await upsertMealApi(token, item.day_of_week, item.meal_slot, {
            title: item.title.trim(),
            notes: item.notes.trim() || null,
          });
        }
      } else {
        const selected = workouts.filter(
          (w) => w.selected && w.exercise.trim().length > 0
        );
        if (selected.length === 0) {
          setError('Selecione pelo menos um exercício válido para salvar.');
          setSaving(false);
          return;
        }
        const todayKey = getLocalTodayKey();
        for (const item of selected) {
          const parsedLoad = item.load_kg.trim()
            ? Number(item.load_kg.replace(',', '.'))
            : null;
          await createWorkoutApi(token, {
            performed_date: todayKey,
            exercise: item.exercise.trim(),
            sets: Math.max(1, Math.min(100, item.sets)),
            reps: Math.max(1, Math.min(1000, item.reps)),
            load_kg:
              parsedLoad !== null && Number.isFinite(parsedLoad) && parsedLoad >= 0
                ? parsedLoad
                : null,
            notes: item.notes.trim() || null,
          });
        }
      }

      await onImported();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar itens importados.');
      setSaving(false);
    }
  };

  const selectedCount =
    mode === 'diet'
      ? meals.filter((m) => m.selected).length
      : workouts.filter((w) => w.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-importer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="cp-section-enter flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300"
            >
              <FileText className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2
                id="pdf-importer-title"
                className="text-base font-semibold tracking-tight"
              >
                {mode === 'diet'
                  ? 'Importar PDF de Cardápio / Dieta'
                  : 'Importar PDF de Treino'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extrai o texto localmente no navegador. Nada é salvo antes da sua revisão
                manual.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fechar importador de PDF"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 transition-colors hover:bg-orange-100 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-200 dark:hover:bg-orange-950">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{extracting ? 'Lendo PDF...' : 'Selecionar PDF'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={extracting || saving}
                onChange={(event) => void handleFileChange(event)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              disabled={!rawText.trim() || saving}
              onClick={() => parseText(rawText)}
              className="min-h-10 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Reprocessar texto
            </button>
          </div>

          <div>
            <label
              htmlFor="pdf-extracted-text"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Texto extraído (editável)
            </label>
            <textarea
              id="pdf-extracted-text"
              rows={4}
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              placeholder={
                mode === 'diet'
                  ? 'Ex.:\nSegunda\nCafé da manhã: Ovos mexidos e fruta\nAlmoço: Frango grelhado, arroz e salada'
                  : 'Ex.:\nAgachamento livre 4x10 60kg\nSupino reto 3x12 40kg'
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {info && (
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {info}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          {mode === 'diet' && meals.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Revisão das refeições ({selectedCount} selecionadas)
              </p>
              {meals.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <label className="flex items-center gap-2 sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setMeals((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, selected: e.target.checked } : m
                          )
                        )
                      }
                    />
                    <AppSelect
                      value={item.day_of_week}
                      onChange={(e) =>
                        setMeals((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, day_of_week: Number(e.target.value) } : m
                          )
                        )
                      }
                      className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {WEEKDAYS.map((wd) => (
                        <option key={wd.index} value={wd.index}>
                          {wd.label}
                        </option>
                      ))}
                    </AppSelect>
                  </label>
                  <AppSelect
                    value={item.meal_slot}
                    onChange={(e) =>
                      setMeals((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, meal_slot: e.target.value as MealSlot } : m
                        )
                      )
                    }
                    className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {(Object.keys(SLOT_LABELS) as MealSlot[]).map((slot) => (
                      <option key={slot} value={slot}>
                        {SLOT_LABELS[slot]}
                      </option>
                    ))}
                  </AppSelect>
                  <input
                    type="text"
                    value={item.title}
                    maxLength={140}
                    onChange={(e) =>
                      setMeals((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, title: e.target.value } : m
                        )
                      )
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs sm:col-span-6 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              ))}
            </div>
          )}

          {mode === 'workout' && workouts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Revisão dos exercícios ({selectedCount} selecionados)
              </p>
              {workouts.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <label className="flex items-center gap-2 sm:col-span-6">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setWorkouts((prev) =>
                          prev.map((w, i) =>
                            i === idx ? { ...w, selected: e.target.checked } : w
                          )
                        )
                      }
                    />
                    <input
                      type="text"
                      value={item.exercise}
                      maxLength={120}
                      onChange={(e) =>
                        setWorkouts((prev) =>
                          prev.map((w, i) =>
                            i === idx ? { ...w, exercise: e.target.value } : w
                          )
                        )
                      }
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={item.sets}
                    onChange={(e) =>
                      setWorkouts((prev) =>
                        prev.map((w, i) =>
                          i === idx ? { ...w, sets: Number(e.target.value) || 1 } : w
                        )
                      )
                    }
                    aria-label="Séries"
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={item.reps}
                    onChange={(e) =>
                      setWorkouts((prev) =>
                        prev.map((w, i) =>
                          i === idx ? { ...w, reps: Number(e.target.value) || 1 } : w
                        )
                      )
                    }
                    aria-label="Repetições"
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={item.load_kg}
                    placeholder="kg"
                    onChange={(e) =>
                      setWorkouts((prev) =>
                        prev.map((w, i) =>
                          i === idx ? { ...w, load_kg: e.target.value } : w
                        )
                      )
                    }
                    aria-label="Carga em kg"
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-10 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving || selectedCount === 0}
            onClick={() => void handleConfirmSave()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-medium text-white hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
            {saving ? 'Salvando...' : `Confirmar e salvar (${selectedCount})`}
          </button>
        </div>
      </div>
    </div>
  );
}
