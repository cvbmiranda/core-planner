interface ProgressBarProps {
  completed: number;
  total: number;
  label?: string;
  valueLabel?: string;
  barClassName?: string;
}

export function ProgressBar({
  completed,
  total,
  label,
  valueLabel,
  barClassName = 'bg-indigo-600 dark:bg-indigo-500',
}: ProgressBarProps) {
  const safeTotal = Math.max(0, total);
  const safeCompleted = Math.min(Math.max(0, completed), safeTotal);
  const percentage = safeTotal > 0 ? Math.round((safeCompleted / safeTotal) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
        <span className="min-w-0 truncate">{label ?? 'Progresso'}</span>
        <span className="shrink-0 tabular-nums">
          {valueLabel ?? `${safeCompleted}/${safeTotal} (${percentage}%)`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progresso'}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClassName}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
