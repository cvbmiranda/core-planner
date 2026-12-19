import { useState, type FormEvent } from 'react';
import type { CreateShoppingItemRequest } from '@core-planner/shared-types';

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
  onSubmit: (payload: CreateShoppingItemRequest) => Promise<void>;
}

export function ShoppingItemForm({ listId, onSubmit }: ShoppingItemFormProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(DEFAULT_SHOPPING_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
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
      <h2 className="text-base font-semibold tracking-tight">Adicionar Item</h2>
      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Item
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Arroz integral"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Categoria
            </label>
            <input
              type="text"
              required
              maxLength={60}
              list="shopping-categories"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Ex.: Mercearia"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <datalist id="shopping-categories">
              {DEFAULT_SHOPPING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Quantidade
            </label>
            <input
              type="text"
              maxLength={40}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="1 un"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {submitting ? 'Adicionando...' : '+ Adicionar'}
          </button>
        </div>
      </form>
    </section>
  );
}
