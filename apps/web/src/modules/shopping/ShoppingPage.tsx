import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Circle, ListChecks, Plus, ShoppingCart } from 'lucide-react';
import type {
  CreateShoppingItemRequest,
  ShoppingItem,
  ShoppingList,
  UpdateShoppingItemRequest,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { ApiError } from '../habits/habits.api';
import { RecurrencesCard } from '../automation/RecurrencesCard';
import { fetchMeals } from '../meals/meals.api';
import {
  createShoppingItemApi,
  createShoppingListApi,
  deleteShoppingItemApi,
  ensureDefaultShoppingList,
  fetchShoppingItems,
  updateShoppingItemApi,
} from './shopping.api';
import { ShoppingCategoryCard } from './ShoppingCategoryCard';
import { ShoppingItemForm } from './ShoppingItemForm';

interface ShoppingPageProps {
  token: string;
  onUnauthorized: () => void;
}

export function ShoppingPage({ token, onUnauthorized }: ShoppingPageProps) {
  const initialLists = getCached<ShoppingList[]>('shopping:lists');
  const [lists, setLists] = useState<ShoppingList[]>(() => initialLists ?? []);
  const [activeListId, setActiveListId] = useState<string | null>(
    () => initialLists?.[0]?.id ?? null
  );
  const [items, setItems] = useState<ShoppingItem[]>(() => {
    const firstId = initialLists?.[0]?.id;
    return firstId ? (getCached<ShoppingItem[]>(`shopping:items:${firstId}`) ?? []) : [];
  });
  const [loading, setLoading] = useState<boolean>(() => initialLists === null);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [newListTitle, setNewListTitle] = useState('');
  const [creatingList, setCreatingList] = useState(false);
  const [importingFromMeals, setImportingFromMeals] = useState(false);
  const [mealImportFeedback, setMealImportFeedback] = useState<string | null>(null);
  const itemNameInputRef = useRef<HTMLInputElement | null>(null);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;

    ensureDefaultShoppingList(token)
      .then((loadedLists) => {
        if (cancelled) return;
        setError(null);
        setCached('shopping:lists', loadedLists);
        setLists(loadedLists);
        setActiveListId((prev) =>
          prev && loadedLists.some((l) => l.id === prev)
            ? prev
            : (loadedLists[0]?.id ?? null)
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar as listas de compras.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  useEffect(() => {
    if (!activeListId) {
      return;
    }

    let cancelled = false;
    fetchShoppingItems(token, activeListId)
      .then((loadedItems) => {
        if (!cancelled) {
          setCached(`shopping:items:${activeListId}`, loadedItems);
          setItems(loadedItems);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar os itens da lista.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, activeListId, handleApiError]);

  const handleCreateList = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingList) return;
    const trimmed = newListTitle.trim();
    if (!trimmed) return;

    setCreatingList(true);
    setError(null);
    try {
      const created = await createShoppingListApi(token, { title: trimmed });
      setLists((prev) => [...prev, created]);
      setActiveListId(created.id);
      setItems([]);
      setNewListTitle('');
      invalidateCachePrefix('shopping:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao criar nova lista.');
    } finally {
      setCreatingList(false);
    }
  };

  const handleDeriveFromMeals = async () => {
    if (!activeListId || importingFromMeals) return;
    setImportingFromMeals(true);
    setMealImportFeedback(null);
    setError(null);
    try {
      const meals = await fetchMeals(token);
      const existingNames = new Set(items.map((i) => i.name.trim().toLowerCase()));
      const candidates: string[] = [];
      for (const meal of meals) {
        const parts = meal.title
          .split(/(?:,|;|\+|\/|\s+e\s+|\s+com\s+)/i)
          .map((p) => p.replace(/^[-•*\s]+|[-•*\s]+$/g, '').trim())
          .filter((p) => p.length >= 2);
        for (const rawPart of parts) {
          const clean = rawPart.charAt(0).toUpperCase() + rawPart.slice(1);
          const key = clean.toLowerCase();
          if (!existingNames.has(key)) {
            existingNames.add(key);
            candidates.push(clean.slice(0, 120));
          }
        }
      }
      if (candidates.length === 0) {
        setMealImportFeedback(
          meals.length === 0
            ? 'Nenhuma refeição cadastrada no cardápio semanal.'
            : 'Todos os pratos do cardápio já estão na lista ativa.'
        );
        return;
      }
      const created: ShoppingItem[] = [];
      for (const name of candidates.slice(0, 20)) {
        const item = await createShoppingItemApi(token, {
          list_id: activeListId,
          name,
          category: 'Mercearia',
          quantity: '1',
        });
        created.push(item);
      }
      setItems((prev) => [...created, ...prev]);
      invalidateCachePrefix('shopping:');
      invalidateCachePrefix('dashboard:');
      setMealImportFeedback(
        `${created.length} item(ns) derivado(s) do cardápio adicionado(s) à lista.`
      );
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível derivar itens do cardápio.');
    } finally {
      setImportingFromMeals(false);
    }
  };

  const handleAddItem = async (payload: CreateShoppingItemRequest) => {
    const created = await createShoppingItemApi(token, payload);
    setItems((prev) => [...prev, created]);
    invalidateCachePrefix('shopping:');
    invalidateCachePrefix('dashboard:');
  };

  const handleUpdateItem = async (itemId: string, patch: UpdateShoppingItemRequest) => {
    setPendingIds((prev) => new Set(prev).add(itemId));
    setError(null);
    try {
      const updated = await updateShoppingItemApi(token, itemId, patch);
      setItems((prev) => prev.map((item) => (item.id === itemId ? updated : item)));
      invalidateCachePrefix('shopping:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar item.');
      throw err;
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

  const handleToggleChecked = (item: ShoppingItem) => {
    void handleUpdateItem(item.id, { checked: !item.checked }).catch(() => undefined);
  };

  const handleDeleteItem = async (item: ShoppingItem) => {
    setPendingIds((prev) => new Set(prev).add(item.id));
    setError(null);
    try {
      await deleteShoppingItemApi(token, item.id);
      setItems((prev) => prev.filter((existing) => existing.id !== item.id));
      invalidateCachePrefix('shopping:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir item.');
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, ShoppingItem[]>();
    for (const item of items) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
  }, [items]);

  const checkedTotal = items.filter((item) => item.checked).length;
  const pendingTotal = items.length - checkedTotal;
  const activeList = lists.find((list) => list.id === activeListId) ?? null;
  const ShoppingIcon = MODULE_THEMES.shopping.icon;

  const focusItemForm = () => {
    const input = itemNameInputRef.current;
    if (!input) return;
    const section = input.closest('section');
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    (section ?? input).scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    input.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.shopping.iconPill}`}
          >
            <ShoppingIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Casa e Compras</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Organize sua lista por categoria e acompanhe o que já está no carrinho.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateList} className="flex min-w-0 items-center gap-2">
          <input
            type="text"
            maxLength={100}
            value={newListTitle}
            onChange={(event) => setNewListTitle(event.target.value)}
            placeholder="Nova lista..."
            aria-label="Nome da nova lista"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-amber-500 focus:outline-none sm:w-40 sm:flex-none dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={creatingList || !newListTitle.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-50 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Lista
          </button>
          {activeListId && (
            <button
              type="button"
              disabled={importingFromMeals}
              onClick={() => void handleDeriveFromMeals()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {importingFromMeals ? 'Gerando...' : 'Do cardápio'}
            </button>
          )}
        </form>
      </div>

      {mealImportFeedback && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {mealImportFeedback}
        </p>
      )}

      {lists.length > 0 && (
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Listas de compras"
        >
          {lists.map((list) => {
            const active = list.id === activeListId;
            return (
              <button
                key={list.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveListId(list.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                  active
                    ? 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {list.title}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando lista de compras...
        </div>
      ) : (
        <>
          {items.length > 0 && (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.shopping.iconPill}`}
                  >
                    <ListChecks className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-sm font-semibold tracking-tight">
                    Progresso — {activeList?.title ?? 'Lista ativa'}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                    <Circle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {pendingTotal} {pendingTotal === 1 ? 'pendente' : 'pendentes'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {checkedTotal} no carrinho
                  </span>
                </div>
              </div>
              <ProgressBar
                completed={checkedTotal}
                total={items.length}
                label="Progresso total da lista"
                barClassName={MODULE_THEMES.shopping.progressBar}
              />
            </section>
          )}

          {activeListId && (
            <ShoppingItemForm
              listId={activeListId}
              inputRef={itemNameInputRef}
              onSubmit={handleAddItem}
            />
          )}

          {groupedByCategory.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-5 py-9 text-center dark:border-slate-800 dark:bg-slate-900">
              <span
                aria-hidden="true"
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${MODULE_THEMES.shopping.iconPill}`}
              >
                <ShoppingCart className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                Sua lista {activeList ? `"${activeList.title}"` : ''} está vazia
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Adicione os itens que precisa comprar para organizá-los automaticamente
                por categoria.
              </p>
              <button
                type="button"
                onClick={focusItemForm}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Adicionar primeiro item
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedByCategory.map(([category, categoryItems]) => (
                <ShoppingCategoryCard
                  key={category}
                  category={category}
                  items={categoryItems}
                  pendingIds={pendingIds}
                  onToggleChecked={handleToggleChecked}
                  onUpdateItem={handleUpdateItem}
                  onDeleteItem={handleDeleteItem}
                />
              ))}
            </div>
          )}

          <RecurrencesCard
            token={token}
            mode="shopping"
            activeShoppingListId={activeListId}
            onGenerated={async () => {
              if (!activeListId) return;
              const refreshed = await fetchShoppingItems(token, activeListId);
              setItems(refreshed);
              setCached(`shopping:items:${activeListId}`, refreshed);
            }}
            onUnauthorized={onUnauthorized}
          />
        </>
      )}
    </div>
  );
}
