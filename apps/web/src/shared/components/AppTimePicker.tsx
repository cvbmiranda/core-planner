import { Clock } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_STEP = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const QUICK_TIMES = ['07:00', '09:00', '12:00', '18:00', '21:00'];

function parseTime(raw: string): { hh: string; mm: string } {
  const match = /^(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!match) return { hh: '09', mm: '00' };
  return { hh: match[1], mm: match[2] };
}

function getLocalNowTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

interface PopoverPos {
  top: number;
  left: number;
  openUpward: boolean;
}

export interface AppTimePickerProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue'
> {
  value?: string;
  defaultValue?: string;
}

export function AppTimePicker({
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  className = '',
  id,
  name,
  placeholder,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  title,
}: AppTimePickerProps) {
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? '');
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;
  const { hh, mm } = parseTime(currentValue);

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPos | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popoverWidth = 248;
    const popoverHeight = 292;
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
  }, []);

  const openPopover = useCallback(() => {
    if (disabled) return;
    updatePosition();
    setOpen(true);
  }, [disabled, updatePosition]);

  const closePopover = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const emitValue = useCallback(
    (next: string, shouldClose = false) => {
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
      if (shouldClose) {
        closePopover(true);
      }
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

  const minuteOptions = MINUTES_STEP.includes(mm)
    ? MINUTES_STEP
    : [...MINUTES_STEP, mm].sort();

  const fallbackPlaceholder = placeholder ?? '--:--';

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
        title={title ?? (currentValue || fallbackPlaceholder)}
        disabled={disabled}
        onClick={() => (open ? closePopover(false) : openPopover())}
        className={`cp-select-trigger inline-flex items-center justify-between gap-2 text-left tabular-nums transition-all duration-150 select-none ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${className}`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            currentValue ? '' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {currentValue || fallbackPlaceholder}
        </span>
        <Clock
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
              aria-label={ariaLabel ?? 'Seletor de horário'}
              style={{
                position: 'fixed',
                top: pos.top,
                left: pos.left,
                width: 248,
                transform: pos.openUpward ? 'translateY(-100%)' : undefined,
                zIndex: 95,
              }}
              className="cp-popover-enter rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-xl shadow-slate-900/15 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/55"
            >
              <div className="mb-2 flex flex-wrap gap-1">
                {QUICK_TIMES.map((preset) => {
                  const active = currentValue === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => emitValue(preset, true)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                        active
                          ? 'bg-[var(--cp-accent)] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Hora
                  </p>
                  <div className="max-h-40 space-y-0.5 overflow-y-auto pr-1">
                    {HOURS.map((hour) => {
                      const active = currentValue !== '' && hh === hour;
                      return (
                        <button
                          key={hour}
                          type="button"
                          onClick={() => emitValue(`${hour}:${mm}`, false)}
                          className={`flex w-full items-center justify-center rounded-xl py-1.5 text-xs tabular-nums transition-colors ${
                            active
                              ? 'bg-[var(--cp-accent)] font-semibold text-white'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          {hour}h
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Minuto
                  </p>
                  <div className="max-h-40 space-y-0.5 overflow-y-auto pr-1">
                    {minuteOptions.map((minute) => {
                      const active = currentValue !== '' && mm === minute;
                      return (
                        <button
                          key={minute}
                          type="button"
                          onClick={() => emitValue(`${hh}:${minute}`, true)}
                          className={`flex w-full items-center justify-center rounded-xl py-1.5 text-xs tabular-nums transition-colors ${
                            active
                              ? 'bg-[var(--cp-accent)] font-semibold text-white'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          :{minute}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                {!required ? (
                  <button
                    type="button"
                    onClick={() => emitValue('', true)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    Limpar
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => emitValue(getLocalNowTime(), true)}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--cp-accent)] transition-colors hover:bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)]"
                  >
                    Agora
                  </button>
                  <button
                    type="button"
                    onClick={() => closePopover(true)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
