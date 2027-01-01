import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

const WEEKDAYS_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const MONTHS_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function getLocalCurrentMonthIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseIsoMonth(raw: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { year, month };
}

function formatDisplayDate(raw: string): string {
  const parsed = parseIsoDate(raw);
  if (!parsed) return '';
  return `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${parsed.year}`;
}

function formatDisplayMonth(raw: string): string {
  const parsed = parseIsoMonth(raw);
  if (!parsed) return '';
  const name = MONTHS_PT[parsed.month] ?? '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${parsed.year}`;
}

interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const prevYear = month === 0 ? year - 1 : year;
  const prevMonth = month === 0 ? 11 : month - 1;
  const nextYear = month === 11 ? year + 1 : year;
  const nextMonth = month === 11 ? 0 : month + 1;

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    cells.push({
      iso: `${prevYear}-${pad2(prevMonth + 1)}-${pad2(day)}`,
      day,
      inMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      iso: `${year}-${pad2(month + 1)}-${pad2(day)}`,
      day,
      inMonth: true,
    });
  }

  const remaining = 42 - cells.length;
  for (let day = 1; day <= remaining; day += 1) {
    cells.push({
      iso: `${nextYear}-${pad2(nextMonth + 1)}-${pad2(day)}`,
      day,
      inMonth: false,
    });
  }

  return cells;
}

interface PopoverPos {
  top: number;
  left: number;
  openUpward: boolean;
}

export interface AppDatePickerProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue'
> {
  mode?: 'date' | 'month';
  value?: string;
  defaultValue?: string;
}

export function AppDatePicker({
  mode = 'date',
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  min,
  max,
  className = '',
  id,
  name,
  placeholder,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  title,
}: AppDatePickerProps) {
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? '');
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const todayIso = getLocalTodayIso();
  const currentMonthIso = getLocalCurrentMonthIso();

  const initialCursor = useMemo(() => {
    if (mode === 'month') {
      const parsed = parseIsoMonth(currentValue);
      if (parsed) return parsed;
    } else {
      const parsed = parseIsoDate(currentValue);
      if (parsed) return { year: parsed.year, month: parsed.month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [currentValue, mode]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialCursor.year);
  const [viewMonth, setViewMonth] = useState(initialCursor.month);
  const [pos, setPos] = useState<PopoverPos | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  const minStr = typeof min === 'string' ? min : undefined;
  const maxStr = typeof max === 'string' ? max : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popoverWidth = mode === 'month' ? 276 : 296;
    const popoverHeight = mode === 'month' ? 268 : 344;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < popoverHeight + 12 && spaceAbove > spaceBelow;
    const maxLeft = Math.max(8, window.innerWidth - popoverWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setPos({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      openUpward,
    });
  }, [mode]);

  const openPopover = useCallback(() => {
    if (disabled) return;
    setViewYear(initialCursor.year);
    setViewMonth(initialCursor.month);
    updatePosition();
    setOpen(true);
  }, [disabled, initialCursor.month, initialCursor.year, updatePosition]);

  const closePopover = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const emitValue = useCallback(
    (next: string) => {
      if (!isControlled) {
        setInternalValue(next);
      }
      if (onChange) {
        const synthetic = {
          target: { value: next, name: name ?? '' },
          currentTarget: { value: next, name: name ?? '' },
        } as unknown as ChangeEvent<HTMLInputElement>;
        onChange(synthetic);
      }
      closePopover(true);
    },
    [closePopover, isControlled, name, onChange]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        closePopover(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePopover(true);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [closePopover, open, updatePosition]);

  const cells = useMemo(
    () => (mode === 'date' ? buildMonthGrid(viewYear, viewMonth) : []),
    [mode, viewMonth, viewYear]
  );

  const displayValue =
    mode === 'month' ? formatDisplayMonth(currentValue) : formatDisplayDate(currentValue);
  const fallbackPlaceholder =
    placeholder ?? (mode === 'month' ? 'Selecionar mês' : 'dd/mm/aaaa');

  const isDateDisabled = (iso: string) => {
    if (minStr && iso < minStr) return true;
    if (maxStr && iso > maxStr) return true;
    return false;
  };

  const shiftMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  };

  return (
    <>
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={popoverId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        title={title ?? (displayValue || fallbackPlaceholder)}
        disabled={disabled}
        onClick={() => (open ? closePopover(false) : openPopover())}
        className={`cp-select-trigger inline-flex items-center justify-between gap-2 text-left tabular-nums transition-all duration-150 select-none ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${className}`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            displayValue ? '' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {displayValue || fallbackPlaceholder}
        </span>
        <Calendar
          className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
            open ? 'text-[var(--cp-accent)]' : 'text-slate-400 dark:text-slate-500'
          }`}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              role="dialog"
              aria-label={
                ariaLabel ?? (mode === 'month' ? 'Seletor de mês' : 'Seletor de data')
              }
              style={{
                position: 'fixed',
                top: pos.top,
                left: pos.left,
                width: mode === 'month' ? 276 : 296,
                transform: pos.openUpward ? 'translateY(-100%)' : undefined,
                zIndex: 95,
              }}
              className="cp-popover-enter rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-xl shadow-slate-900/15 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/55"
            >
              {mode === 'date' ? (
                <>
                  <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                    <span className="text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">
                      {MONTHS_PT[viewMonth]} de {viewYear}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => shiftMonth(-1)}
                        aria-label="Mês anterior"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => shiftMonth(1)}
                        aria-label="Próximo mês"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mb-1 grid grid-cols-7 text-center">
                    {WEEKDAYS_PT.map((label, idx) => (
                      <span
                        key={`${label}-${idx}`}
                        className="py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500"
                      >
                        {label}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-0.5">
                    {cells.map((cell) => {
                      const isSelected = cell.iso === currentValue;
                      const isToday = cell.iso === todayIso;
                      const cellDisabled = isDateDisabled(cell.iso);
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={cellDisabled}
                          onClick={() => emitValue(cell.iso)}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs tabular-nums transition-all duration-100 ${
                            cellDisabled
                              ? 'cursor-not-allowed text-slate-300 opacity-40 dark:text-slate-700'
                              : isSelected
                                ? 'bg-[var(--cp-accent)] font-semibold text-white shadow-sm'
                                : isToday
                                  ? 'border border-[var(--cp-accent)] font-semibold text-[var(--cp-accent)] hover:bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)]'
                                  : cell.inMonth
                                    ? 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                    : 'text-slate-400/70 hover:bg-slate-100/70 dark:text-slate-600 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                    {!required ? (
                      <button
                        type="button"
                        onClick={() => emitValue('')}
                        className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        Limpar
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      disabled={isDateDisabled(todayIso)}
                      onClick={() => emitValue(todayIso)}
                      className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--cp-accent)] transition-colors hover:bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)] disabled:opacity-40"
                    >
                      Hoje
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                    <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {viewYear}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewYear((y) => y - 1)}
                        aria-label="Ano anterior"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewYear((y) => y + 1)}
                        aria-label="Próximo ano"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {MONTHS_SHORT_PT.map((label, monthIdx) => {
                      const iso = `${viewYear}-${pad2(monthIdx + 1)}`;
                      const isSelected = iso === currentValue;
                      const isCurrent = iso === currentMonthIso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => emitValue(iso)}
                          className={`rounded-xl py-2 text-xs font-medium transition-all duration-100 ${
                            isSelected
                              ? 'bg-[var(--cp-accent)] font-semibold text-white shadow-sm'
                              : isCurrent
                                ? 'border border-[var(--cp-accent)] text-[var(--cp-accent)] hover:bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)]'
                                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-end border-t border-slate-100 pt-2 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => emitValue(currentMonthIso)}
                      className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--cp-accent)] transition-colors hover:bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)]"
                    >
                      Mês atual
                    </button>
                  </div>
                </>
              )}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
