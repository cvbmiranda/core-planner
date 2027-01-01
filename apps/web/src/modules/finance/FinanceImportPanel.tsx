import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Plus, Tag, Trash2 } from 'lucide-react';
import type {
  CategorizationRuleDirection,
  FinanceCategorizationRule,
  ImportPreviewItem,
  ImportPreviewResponse,
  StatementImportFormat,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { formatCentsBRL } from './finance.api';
import {
  commitStatementImportApi,
  createCategorizationRuleApi,
  deleteCategorizationRuleApi,
  fetchCategorizationRules,
  previewStatementImportApi,
} from './finance-import.api';
import { AppSelect } from '../../shared/components/AppSelect';

const CATEGORIES = [
  'Moradia',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Lazer',
  'Educação',
  'Contas',
  'Salário',
  'Freelance',
  'Investimentos',
  'Outros',
];

interface FinanceImportPanelProps {
  token: string;
  onImported: () => Promise<void>;
  onUnauthorized: () => void;
}

export function FinanceImportPanel({
  token,
  onImported,
  onUnauthorized,
}: FinanceImportPanelProps) {
  const [rules, setRules] = useState<FinanceCategorizationRule[]>([]);
  const [pattern, setPattern] = useState('');
  const [direction, setDirection] = useState<CategorizationRuleDirection>('any');
  const [ruleCategory, setRuleCategory] = useState(CATEGORIES[1]);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingRuleIds, setDeletingRuleIds] = useState<Set<string>>(new Set());

  const [format, setFormat] = useState<StatementImportFormat>('csv');
  const [content, setContent] = useState('');
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>({});
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCategorizationRules(token)
      .then((loaded) => {
        if (!cancelled) setRules(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar regras.');
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const handleCreateRule = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRule) return;
    const trimmed = pattern.trim();
    if (!trimmed) return;

    setSavingRule(true);
    setError(null);
    try {
      const created = await createCategorizationRuleApi(token, {
        pattern: trimmed,
        direction,
        category: ruleCategory,
      });
      setRules((prev) => [...prev, created]);
      setPattern('');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar regra.');
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    setDeletingRuleIds((prev) => new Set(prev).add(ruleId));
    setError(null);
    try {
      await deleteCategorizationRuleApi(token, ruleId);
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao remover regra.');
    } finally {
      setDeletingRuleIds((prev) => {
        const next = new Set(prev);
        next.delete(ruleId);
        return next;
      });
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.ofx')) {
      setFormat('ofx');
    } else if (file.name.toLowerCase().endsWith('.csv')) {
      setFormat('csv');
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setContent(reader.result);
        setPreview(null);
        setFeedback(null);
        setError(null);
      }
    };
    reader.readAsText(file);
  };

  const handlePreview = async (event: FormEvent) => {
    event.preventDefault();
    if (previewing || !content.trim()) return;

    setPreviewing(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await previewStatementImportApi(token, { format, content });
      setPreview(result);
      const initialOverrides: Record<string, string> = {};
      for (const item of result.items) {
        initialOverrides[item.dedup_hash] = item.category;
      }
      setCategoryOverrides(initialOverrides);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao analisar extrato.');
    } finally {
      setPreviewing(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || committing) return;
    const readyItems = preview.items.filter((item) => !item.is_duplicate);
    if (readyItems.length === 0) return;

    setCommitting(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await commitStatementImportApi(
        token,
        readyItems.map((item: ImportPreviewItem) => ({
          occurred_at: item.occurred_at,
          type: item.type,
          description: item.description,
          amount_cents: item.amount_cents,
          category: categoryOverrides[item.dedup_hash] ?? item.category,
          dedup_hash: item.dedup_hash,
        }))
      );
      setFeedback(
        `Importação concluída: ${result.importedCount} lançamento(s) importado(s), ${result.skippedDuplicates} duplicata(s) ignorada(s).`
      );
      setPreview(null);
      setContent('');
      await onImported();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao confirmar importação.');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Regras de categorização */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
          >
            <Tag className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Regras de Categorização
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Categorize automaticamente lançamentos importados de CSV/OFX por texto.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateRule}
          className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            maxLength={120}
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            placeholder='Contém texto (ex.: "uber", "mercado")'
            aria-label="Padrão de texto da regra"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-800"
          />
          <AppSelect
            value={direction}
            onChange={(event) =>
              setDirection(event.target.value as CategorizationRuleDirection)
            }
            aria-label="Direção da regra"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="any">Qualquer</option>
            <option value="expense">Despesa</option>
            <option value="income">Receita</option>
          </AppSelect>
          <AppSelect
            value={ruleCategory}
            onChange={(event) => setRuleCategory(event.target.value)}
            aria-label="Categoria de destino"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </AppSelect>
          <button
            type="submit"
            disabled={savingRule}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 sm:col-span-2 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Adicionar
          </button>
        </form>

        {rules.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  “{rule.pattern}”
                </span>
                <span className="text-slate-400">→</span>
                <span className="font-semibold text-sky-700 dark:text-sky-300">
                  {rule.category}
                </span>
                <button
                  type="button"
                  disabled={deletingRuleIds.has(rule.id)}
                  onClick={() => void handleDeleteRule(rule.id)}
                  aria-label={`Excluir regra ${rule.pattern}`}
                  className="ml-0.5 text-slate-400 hover:text-rose-600 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Importação CSV / OFX com preview */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <FileUp className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Importar Extrato (CSV / OFX)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revise o preview antes de confirmar; duplicatas são detectadas
                automaticamente.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handlePreview} className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <AppSelect
              value={format}
              onChange={(event) => setFormat(event.target.value as StatementImportFormat)}
              aria-label="Formato do extrato"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="csv">CSV (Data;Descrição;Valor)</option>
              <option value="ofx">OFX (Extrato bancário)</option>
            </AppSelect>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
              <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
              Escolher arquivo
              <input
                type="file"
                accept=".csv,.ofx,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            rows={4}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={
              format === 'csv'
                ? 'Data;Descrição;Valor\n29/12/2026;Mercado Central;-85,50\n29/12/2026;Salário;4500,00'
                : 'Cole o conteúdo do arquivo .ofx aqui...'
            }
            aria-label="Conteúdo do extrato CSV ou OFX"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={previewing || !content.trim()}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-40 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              {previewing ? 'Analisando...' : 'Gerar preview'}
            </button>
          </div>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {feedback && (
          <p
            role="status"
            className="mt-3 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {feedback}
          </p>
        )}

        {preview && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Prontos: {preview.readyCount}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  Duplicatas: {preview.duplicateCount}
                </span>
                {preview.invalidCount > 0 && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    Inválidas: {preview.invalidCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={committing || preview.readyCount === 0}
                onClick={() => void handleCommit()}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-40 dark:bg-emerald-500"
              >
                {committing
                  ? 'Importando...'
                  : `Confirmar importação (${preview.readyCount})`}
              </button>
            </div>

            {preview.items.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-1.5 pr-2 font-medium">Data</th>
                      <th className="py-1.5 pr-2 font-medium">Descrição</th>
                      <th className="py-1.5 pr-2 font-medium">Categoria</th>
                      <th className="py-1.5 pr-2 text-right font-medium">Valor</th>
                      <th className="py-1.5 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {preview.items.slice(0, 50).map((item) => (
                      <tr
                        key={item.dedup_hash}
                        className={item.is_duplicate ? 'opacity-50' : ''}
                      >
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          {formatLocalDatePtBR(item.occurred_at)}
                        </td>
                        <td className="max-w-[200px] truncate py-1.5 pr-2 font-medium">
                          {item.description}
                        </td>
                        <td className="py-1.5 pr-2">
                          <AppSelect
                            disabled={item.is_duplicate}
                            value={categoryOverrides[item.dedup_hash] ?? item.category}
                            onChange={(event) =>
                              setCategoryOverrides((prev) => ({
                                ...prev,
                                [item.dedup_hash]: event.target.value,
                              }))
                            }
                            aria-label={`Categoria de ${item.description}`}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </AppSelect>
                        </td>
                        <td
                          className={`py-1.5 pr-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                            item.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {item.type === 'income' ? '+' : '-'}{' '}
                          {formatCentsBRL(item.amount_cents)}
                        </td>
                        <td className="py-1.5 text-right">
                          {item.is_duplicate ? 'Duplicata' : 'Novo'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {preview.invalidRows.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Linhas ignoradas por erro ({preview.invalidRows.length})
                </p>
                <ul className="mt-1.5 space-y-1">
                  {preview.invalidRows.slice(0, 5).map((inv) => (
                    <li key={inv.rowIndex}>
                      Linha {inv.rowIndex}: {inv.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
