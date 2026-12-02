import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

import { Button, Icon } from '@/shared';

export function WorkflowModeSwitcher({
  mode,
  onSelectQuick,
  onSelectDetailed,
  quickDisabledReason,
}: Readonly<{
  mode: 'quick' | 'detailed';
  onSelectQuick?(): void;
  onSelectDetailed?(): void;
  quickDisabledReason?: string;
}>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    queueMicrotask(() => {
      root.current
        ?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')
        ?.focus();
    });
    const pointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      root.current
        ?.querySelector<HTMLButtonElement>('[aria-label="Setup mode"]')
        ?.focus();
    };
    document.addEventListener('pointerdown', pointer);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', pointer);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const handleMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]',
      ),
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === 'ArrowDown'
            ? (current + 1 + items.length) % items.length
            : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  const select = (action: (() => void) | undefined) => {
    setOpen(false);
    root.current
      ?.querySelector<HTMLButtonElement>('[aria-label="Setup mode"]')
      ?.focus();
    action?.();
  };

  return (
    <div className="workflow-mode-switcher" ref={root}>
      <Button
        type="button"
        variant="secondary"
        aria-label="Setup mode"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <Icon name={mode} size={18} />
        {mode === 'quick' ? 'Quick setup' : 'Detailed setup'}
        <Icon name="arrowDown" size={14} />
      </Button>
      {open ? (
        <div
          className="workflow-mode-switcher__menu"
          role="menu"
          onKeyDown={handleMenuKey}
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={mode === 'quick'}
            aria-disabled={onSelectQuick === undefined && mode !== 'quick'}
            aria-describedby={
              quickDisabledReason === undefined
                ? undefined
                : 'quick-mode-disabled-reason'
            }
            onClick={() => {
              if (onSelectQuick === undefined && mode !== 'quick') return;
              select(onSelectQuick);
            }}
          >
            <Icon name="quick" size={17} /> Quick setup
            {mode === 'quick' ? <Icon name="check" size={15} /> : null}
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={mode === 'detailed'}
            onClick={() => {
              select(onSelectDetailed);
            }}
          >
            <Icon name="detailed" size={17} /> Detailed setup
            {mode === 'detailed' ? <Icon name="check" size={15} /> : null}
          </button>
          {quickDisabledReason === undefined ? null : (
            <p id="quick-mode-disabled-reason">{quickDisabledReason}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
