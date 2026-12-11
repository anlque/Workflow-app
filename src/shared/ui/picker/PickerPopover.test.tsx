import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';

import { PickerPopover } from './PickerPopover';

describe('PickerPopover', () => {
  test('uses a caller-owned trigger and restores focus after selection', async () => {
    const user = userEvent.setup();
    render(
      <PickerPopover.Root>
        <PickerPopover.Trigger asChild>
          <button type="button">Choose item</button>
        </PickerPopover.Trigger>
        <PickerPopover.Content aria-label="Items">
          <PickerPopover.Group label="Group">
            <PickerPopover.List>
              <PickerPopover.Item>First</PickerPopover.Item>
              <PickerPopover.Item>Second</PickerPopover.Item>
            </PickerPopover.List>
          </PickerPopover.Group>
        </PickerPopover.Content>
      </PickerPopover.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Choose item' });
    await user.click(trigger);
    await user.keyboard('{End}{Enter}');
    expect(
      screen.queryByRole('dialog', { name: 'Items' }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  test('supports Arrow, Home and End navigation in the listbox', async () => {
    const user = userEvent.setup();
    render(
      <PickerPopover.Root>
        <PickerPopover.Trigger asChild>
          <button type="button">Choose item</button>
        </PickerPopover.Trigger>
        <PickerPopover.Content aria-label="Items">
          <PickerPopover.List aria-label="Items">
            <PickerPopover.Item>First</PickerPopover.Item>
            <PickerPopover.Item>Second</PickerPopover.Item>
          </PickerPopover.List>
        </PickerPopover.Content>
      </PickerPopover.Root>,
    );
    await user.click(screen.getByRole('button', { name: 'Choose item' }));
    await user.keyboard('{End}');
    expect(screen.getByRole('option', { name: 'Second' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('option', { name: 'First' })).toHaveFocus();
  });

  test('keeps text-editing Home and End behavior inside inputs', async () => {
    const user = userEvent.setup();
    render(
      <PickerPopover.Root>
        <PickerPopover.Trigger asChild>
          <button type="button">Choose item</button>
        </PickerPopover.Trigger>
        <PickerPopover.Content>
          <input aria-label="Search items" defaultValue="query" />
          <PickerPopover.List aria-label="Items">
            <PickerPopover.Group label="Available items">
              <PickerPopover.Item>First</PickerPopover.Item>
              <PickerPopover.Item>Second</PickerPopover.Item>
            </PickerPopover.Group>
          </PickerPopover.List>
        </PickerPopover.Content>
      </PickerPopover.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Choose item' }));
    const search = screen.getByRole('textbox', { name: 'Search items' });
    search.focus();
    await user.keyboard('{Home}');
    expect(search).toHaveFocus();
    await user.keyboard('{End}');
    expect(search).toHaveFocus();
  });

  test('exposes a named listbox with groups and options', async () => {
    const user = userEvent.setup();
    render(
      <PickerPopover.Root>
        <PickerPopover.Trigger asChild>
          <button type="button">Choose item</button>
        </PickerPopover.Trigger>
        <PickerPopover.Content>
          <PickerPopover.List aria-label="Items">
            <PickerPopover.Group label="Available items">
              <PickerPopover.Item>First</PickerPopover.Item>
            </PickerPopover.Group>
          </PickerPopover.List>
        </PickerPopover.Content>
      </PickerPopover.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Choose item' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox', { name: 'Items' });
    expect(
      within(listbox).getByRole('group', { name: 'Available items' }),
    ).toContainElement(screen.getByRole('option', { name: 'First' }));
  });
});
