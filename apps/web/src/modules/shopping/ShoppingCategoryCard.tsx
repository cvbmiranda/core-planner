import { useState, type FormEvent } from 'react';
import { CheckCircle2, Circle, Tag } from 'lucide-react';
import type { ShoppingItem, UpdateShoppingItemRequest } from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

interface ShoppingCategoryCardProps {
  category: string;
  items: ShoppingItem[];
  pendingIds: Set<string>;
  onToggleChecked: (item: ShoppingItem) => void;
  onUpdateItem: (itemId: string, patch: UpdateShoppingItemRequest) => Promise<void>;
  onDeleteItem: (item: ShoppingItem) => void;
}

export function ShoppingCategoryCard({
  category,
  items,
  pendingIds,
  onToggleChecked,
  onUpdateItem,
  onDeleteItem,
}: ShoppingCategoryCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editQuantity, setEditQuantity] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const checkedCount = items.filter((item) => item.checked).length;
  const pendingCount = items.length - checkedCount;

  const startEdit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditQuantity(item.quantity);
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError(null);
  };

  const handleSaveEdit = async (event: FormEvent, itemId: string) => {
    event.preventDefault();
    const trimmedName = editName.trim();
    const trimmedCategory = editCategory.trim();
    const trimmedQuantity = editQuantity.trim() || '1';

    if (!trimmedName || !trimmedCategory) {
      setEditError('Nome e categoria são obrigatórios.');
      return;
    }

    setEditError(null);
    try {
      await onUpdateItem(itemId, {
        name: trimmedName,
        category: trimmedCategory,
        quantity: trimmedQuantity,
      });
      setEditingId(null);
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'Erro ao atualizar item.');
    }
  };

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.shopping.cardTopBorder}`}
    >
      <div className="mb-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.shopping.iconPill}`}
            >
              <Tag className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <h3 className="truncate text-base font-semibold tracking-tight">
              {category}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {pendingCount === 0
                ? 'Tudo no carrinho'
                : `${pendingCount} ${pendingCount === 1 ? 'pendente' : 'pendentes'}`}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.shopping.badge}`}
            >
              {items.length} {items.length === 1 ? 'item' : 'itens'}
            </span>
          </div>
        </div>
        <ProgressBar
          completed={checkedCount}
          total={items.length}
          label={`Progresso de ${category}`}
          barClassName={MODULE_THEMES.shopping.progressBar}
        />
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const isPending = pendingIds.has(item.id);
          const isEditing = editingId === item.id;

          if (isEditing) {
            return (
              <form
                key={item.id}
                onSubmit={(event) => void handleSaveEdit(event, item.id)}
                className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/40 p-3.5 dark:border-amber-800 dark:bg-amber-950/30"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    placeholder="Nome"
                    className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={editCategory}
                    onChange={(event) => setEditCategory(event.target.value)}
                    placeholder="Categoria"
                    className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    maxLength={40}
                    value={editQuantity}
                    onChange={(event) => setEditQuantity(event.target.value)}
                    placeholder="Quantidade"
                    className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                {editError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{editError}</p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            );
          }

          return (
            <EditableCard
              key={item.id}
              title={item.name}
              badge={item.quantity}
              disabled={isPending}
              onEdit={() => startEdit(item)}
              onDelete={() => onDeleteItem(item)}
              value={
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    disabled={isPending}
                    onChange={() => onToggleChecked(item)}
                    aria-label={`Marcar ${item.name}`}
                    className="h-4 w-4 rounded border-slate-300 accent-amber-600 dark:border-slate-700"
                  />
                  {item.checked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      No carrinho
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <Circle className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Pendente
                    </span>
                  )}
                </label>
              }
            />
          );
        })}
      </div>
    </section>
  );
}
