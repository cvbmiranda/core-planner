import type { ReactNode } from 'react';

interface EditableCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  value?: ReactNode;
  valueClassName?: string;
  onEdit?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function EditableCard({
  title,
  subtitle,
  badge,
  value,
  valueClassName = 'text-slate-900 dark:text-slate-100',
  onEdit,
  onDelete,
  disabled = false,
  children,
}: EditableCardProps) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition-colors dark:border-slate-800 dark:bg-slate-950/40 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          {badge && (
            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {badge}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        )}
        {children}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
        {value !== undefined && (
          <div className={`text-sm font-semibold tabular-nums ${valueClassName}`}>
            {value}
          </div>
        )}
        {(onEdit || onDelete) && (
          <div className="flex items-center gap-1">
            {onEdit && (
              <button
                type="button"
                disabled={disabled}
                onClick={onEdit}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                Editar
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                disabled={disabled}
                onClick={onDelete}
                className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
              >
                Excluir
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
