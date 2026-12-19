import { useState, type FormEvent, type RefObject } from 'react';
import { Plus, ShoppingBag } from 'lucide-react';
import type { CreateShoppingItemRequest } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

export const DEFAULT_SHOPPING_CATEGORIES = [
  'Hortifruti',
  'Mercearia',
  'Laticínios',
  'Carnes',
  'Bebidas',
  'Limpeza',
  'Higiene',
  'Padaria',
  'Outros',
];

interface ShoppingItemFormProps {
  listId: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onSubmit: (payload: CreateShoppingItemRequest) => Promise<void>;
}

export function ShoppingItemForm({ listId, inputRef, onSubmit }: ShoppingItemFormProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(DEFAULT_SHOPPING_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const trimmedQuantity = quantity.trim() || '1';

    if (!trimmedName) {
      setError('Informe o nome do item.');
      return;
    }
    if (!trimmedCategory) {
      setError('Informe a categoria do item.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        list_id: listId,
        name: trimmedName,
        category: trimmedCategory,
        quantity: trimmedQuantity,
      });
      setName('');
      setQuantity('1');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.shopping.iconPill}`}
        >
          <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Adicionar Item</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inclua rapidamente itens na lista ativa.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="min-w-0 sm:col-span-5">
            <label
              htmlFor="shopping-item-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Item
            </label>
            <input
              ref={inputRef}
              id="shopping-item-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Arroz integral"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="min-w-0 sm:col-span-4">
            <label
              htmlFor="shopping-item-category"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Categoria
            </label>
            <input
              id="shopping-item-category"
              type="text"
              required
              maxLength={60}
              list="shopping-categories"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Ex.: Mercearia"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <datalist id="shopping-categories">
              {DEFAULT_SHOPPING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="min-w-0 sm:col-span-3">
            <label
              htmlFor="shopping-item-quantity"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Quantidade
            </label>
            <input
              id="shopping-item-quantity"
              type="text"
              maxLength={40}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="1 un"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            {submitting ? 'Adicionando...' : 'Adicionar item'}
          </button>
        </div>
      </form>
    </section>
  );
}
