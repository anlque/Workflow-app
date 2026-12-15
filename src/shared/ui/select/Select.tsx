import * as RadixSelect from '@radix-ui/react-select';
import { useId, type ReactNode } from 'react';

import { ArrowDownIcon, CheckIcon } from '../icon';

export type SelectOption<Value extends string = string> = Readonly<{
  value: Value;
  label: ReactNode;
  disabled?: boolean;
}>;

export type SelectProps<Value extends string = string> = Readonly<{
  label: ReactNode;
  options: readonly SelectOption<Value>[];
  value?: Value;
  defaultValue?: Value;
  onValueChange?(value: Value): void;
  error?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  colorScheme?: 'default' | 'reward';
  name?: string;
  'aria-describedby'?: string;
}>;

export function Select<Value extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  error,
  hint,
  disabled,
  id,
  className,
  colorScheme = 'default',
  name,
  'aria-describedby': ariaDescribedBy,
}: SelectProps<Value>) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = [
    ariaDescribedBy,
    hint === undefined ? undefined : hintId,
    error === undefined ? undefined : errorId,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="field" data-color-scheme={colorScheme}>
      <label className="field__label" id={`${controlId}-label`}>
        {label}
      </label>
      <RadixSelect.Root
        {...(value === undefined ? {} : { value })}
        {...(defaultValue === undefined ? {} : { defaultValue })}
        {...(onValueChange === undefined
          ? {}
          : {
              onValueChange: (next: string) => {
                onValueChange(next as Value);
              },
            })}
        disabled={disabled}
        name={name}
      >
        <RadixSelect.Trigger
          id={controlId}
          value={value ?? defaultValue}
          className={['select', 'select__trigger', className]
            .filter(Boolean)
            .join(' ')}
          aria-labelledby={`${controlId}-label`}
          aria-describedby={describedBy || undefined}
          aria-invalid={error === undefined ? undefined : true}
        >
          <RadixSelect.Value />
          <RadixSelect.Icon aria-hidden="true">
            <ArrowDownIcon size={14} className="rotatable" />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            className="select__content"
            position="popper"
            sideOffset={4}
            collisionPadding={16}
          >
            <RadixSelect.Viewport
              className="select__viewport"
              data-color-scheme={colorScheme}
            >
              {options.map((option) => (
                <RadixSelect.Item
                  className="select__item"
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                >
                  <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                  <RadixSelect.ItemIndicator className="select__indicator">
                    <CheckIcon size={12} />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
      {hint === undefined ? null : (
        <span className="field__hint" id={hintId}>
          {hint}
        </span>
      )}
      {error === undefined ? null : (
        <span className="field__error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
