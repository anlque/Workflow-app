import * as Popover from '@radix-ui/react-popover';
import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { CheckIcon } from '@/shared';

const PickerContext = createContext<Readonly<{ close(): void }> | null>(null);

function Root({
  open,
  defaultOpen,
  onOpenChange,
  children,
}: ComponentProps<typeof Popover.Root>) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen ?? false);
  const controlled = open !== undefined;
  const actualOpen = controlled ? open : internalOpen;
  const change = (next: boolean) => {
    if (!controlled) setInternalOpen(next);
    onOpenChange?.(next);
  };
  return (
    <PickerContext.Provider
      value={{
        close: () => {
          change(false);
        },
      }}
    >
      <Popover.Root open={actualOpen} onOpenChange={change}>
        {children}
      </Popover.Root>
    </PickerContext.Provider>
  );
}

const Trigger = Popover.Trigger;

function Content({
  className,
  children,
  onKeyDown,
  ...props
}: ComponentProps<typeof Popover.Content>) {
  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    onKeyDown?.(event);
    const target = event.target as HTMLElement;
    const editingText =
      target.matches('input, textarea') || target.isContentEditable;
    if (
      event.defaultPrevented ||
      !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) ||
      (editingText && ['Home', 'End'].includes(event.key))
    )
      return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        '[role="option"]:not([aria-disabled="true"])',
      ),
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === 'ArrowDown'
            ? (current + 1 + items.length) % items.length
            : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  }
  return (
    <Popover.Portal>
      <Popover.Content
        {...props}
        role="dialog"
        className={['picker-popover__content', className]
          .filter(Boolean)
          .join(' ')}
        align={props.align ?? 'start'}
        sideOffset={props.sideOffset ?? 8}
        collisionPadding={props.collisionPadding ?? 16}
        onKeyDown={navigate}
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}

function Group({
  label,
  children,
  className,
}: Readonly<{ label: ReactNode; children: ReactNode; className?: string }>) {
  const labelId = useId();
  return (
    <section
      role="group"
      className={['picker-popover__group', className].filter(Boolean).join(' ')}
      aria-labelledby={labelId}
    >
      <p className="picker-popover__group-label" id={labelId}>
        {label}
      </p>
      {children}
    </section>
  );
}

function List({ children, ...props }: ComponentProps<'div'>) {
  return (
    <div {...props} role="listbox">
      {children}
    </div>
  );
}

function Item({
  children,
  onSelect,
  selected,
  indicator,
  disabled,
  ...props
}: Omit<ComponentProps<'button'>, 'onSelect'> &
  Readonly<{ onSelect?(): void; selected?: boolean; indicator?: boolean }>) {
  const context = useContext(PickerContext);
  return (
    <button
      {...props}
      type="button"
      role="option"
      aria-selected={selected ?? false}
      aria-disabled={disabled ? true : undefined}
      disabled={disabled}
      onClick={(event) => {
        props.onClick?.(event);
        if (event.defaultPrevented || disabled) return;
        onSelect?.();
        context?.close();
      }}
    >
      {children}
      {selected && indicator ? (
        <CheckIcon aria-hidden size={12} className="selected-indicator" />
      ) : null}
    </button>
  );
}

export const PickerPopover = { Root, Trigger, Content, Group, List, Item };
