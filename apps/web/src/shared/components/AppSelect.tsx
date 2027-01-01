import { Check, ChevronDown } from 'lucide-react';
import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

interface ParsedOption {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseOptions(children: ReactNode, currentGroup?: string): ParsedOption[] {
  const result: ParsedOption[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === Fragment) {
      const frag = child as ReactElement<{ children?: ReactNode }>;
      result.push(...parseOptions(frag.props.children, currentGroup));
      return;
    }

    if (child.type === 'optgroup') {
      const optgroup = child as ReactElement<{ label?: string; children?: ReactNode }>;
      result.push(...parseOptions(optgroup.props.children, optgroup.props.label));
      return;
    }

    if (child.type === 'option') {
      const option = child as ReactElement<{
        value?: string | number;
        disabled?: boolean;
        children?: ReactNode;
      }>;
      const label = extractText(option.props.children).trim();
      const value =
        option.props.value !== undefined && option.props.value !== null
          ? String(option.props.value)
          : label;
      result.push({
        value,
        label: label || value,
        disabled: Boolean(option.props.disabled),
        group: currentGroup,
      });
    }
  });

  return result;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export type AppSelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'multiple' | 'size'
>;

export function AppSelect({
  children,
  value,
  defaultValue,
  onChange,
  disabled = false,
  className = '',
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  title,
}: AppSelectProps) {
  const options = useMemo(() => parseOptions(children), [children]);
  const [internalValue, setInternalValue] = useState<string>(() => {
    if (defaultValue !== undefined) return String(defaultValue);
    return options[0]?.value ?? '';
  });

  const isControlled = value !== undefined;
  const currentValue = isControlled ? String(value) : internalValue;
  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0] ?? null;

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 40 + 16, 272);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedHeight + 12 && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 160);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setMenuPos({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      openUpward,
    });
  }, [options.length]);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    updatePosition();
    const activeIdx = options.findIndex(
      (opt) => opt.value === currentValue && !opt.disabled
    );
    const firstEnabled = options.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : firstEnabled);
    setOpen(true);
  }, [currentValue, disabled, options, updatePosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const selectValue = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setInternalValue(nextValue);
      }
      if (onChange && nextValue !== currentValue) {
        const syntheticEvent = {
          target: { value: nextValue, name: name ?? '' },
          currentTarget: { value: nextValue, name: name ?? '' },
        } as unknown as ChangeEvent<HTMLSelectElement>;
        onChange(syntheticEvent);
      }
      closeMenu(true);
    },
    [closeMenu, currentValue, isControlled, name, onChange]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        closeMenu(false);
      }
    };

    const handleViewportChange = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [closeMenu, open, updatePosition]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const activeEl = menuRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, open]);

  const moveHighlight = useCallback(
    (delta: 1 | -1) => {
      if (options.length === 0) return;
      let next = highlightedIndex;
      for (let i = 0; i < options.length; i += 1) {
        next = (next + delta + options.length) % options.length;
        if (!options[next]?.disabled) {
          setHighlightedIndex(next);
          return;
        }
      }
    },
    [highlightedIndex, options]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveHighlight(1);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveHighlight(-1);
      }
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (
        highlightedIndex >= 0 &&
        options[highlightedIndex] &&
        !options[highlightedIndex].disabled
      ) {
        selectValue(options[highlightedIndex].value);
      }
      return;
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeMenu(true);
      return;
    }

    if (event.key === 'Tab' && open) {
      closeMenu(false);
      return;
    }

    if (event.key === 'Home' && open) {
      event.preventDefault();
      const first = options.findIndex((opt) => !opt.disabled);
      if (first >= 0) setHighlightedIndex(first);
      return;
    }

    if (event.key === 'End' && open) {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i]?.disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    }
  };

  return (
    <>
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        title={title ?? selectedOption?.label}
        disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`cp-select-trigger inline-flex items-center justify-between gap-2 text-left transition-all duration-150 select-none ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 dark:text-slate-500 ${
            open ? 'rotate-180 text-[var(--cp-accent)]' : ''
          }`}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      {open && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{
                position: 'fixed',
                top: menuPos.top,
                left: menuPos.left,
                width: menuPos.width,
                transform: menuPos.openUpward ? 'translateY(-100%)' : undefined,
                zIndex: 90,
              }}
              className="cp-popover-enter max-h-[268px] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/12 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/50"
            >
              {options.map((opt, idx) => {
                const isSelected = opt.value === currentValue;
                const isHighlighted = idx === highlightedIndex;
                const showGroupHeader =
                  opt.group && (idx === 0 || options[idx - 1]?.group !== opt.group);

                return (
                  <Fragment key={`${opt.value}-${idx}`}>
                    {showGroupHeader ? (
                      <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {opt.group}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      data-option-index={idx}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIndex(idx);
                      }}
                      onClick={() => {
                        if (!opt.disabled) selectValue(opt.value);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-100 ${
                        opt.disabled
                          ? 'cursor-not-allowed text-slate-400 opacity-50 dark:text-slate-600'
                          : isSelected
                            ? 'bg-[color-mix(in_srgb,var(--cp-accent)_12%,transparent)] font-medium text-slate-900 dark:text-white'
                            : isHighlighted
                              ? 'bg-slate-100/90 text-slate-900 dark:bg-slate-800/85 dark:text-slate-100'
                              : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                      {isSelected ? (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--cp-accent)]"
                          strokeWidth={2.4}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  </Fragment>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
