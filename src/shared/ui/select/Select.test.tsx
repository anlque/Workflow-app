import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { Select } from './Select';

const options = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

describe('Select', () => {
  test('connects its label, hint and error to the trigger', () => {
    render(
      <Select
        label="Theme"
        hint="Applied to Studio."
        error="Choose a theme."
        defaultValue="system"
        options={options}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Theme' });
    expect(trigger).toHaveAccessibleDescription(
      'Applied to Studio. Choose a theme.',
    );
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
  });

  test('supports controlled keyboard selection and typeahead', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select
        label="Theme"
        value="system"
        onValueChange={onValueChange}
        options={options}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Theme' });
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('d{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('dark');
  });

  test('preserves disabled semantics', () => {
    render(
      <Select label="Theme" defaultValue="system" options={options} disabled />,
    );
    expect(screen.getByRole('combobox', { name: 'Theme' })).toBeDisabled();
  });
});
