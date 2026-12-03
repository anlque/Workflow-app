import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { createAsset, createAssetRole } from '@/features/assets';

import { createWorkflow } from '../domain/createWorkflow';
import type { CreateWorkflowInput } from '../domain/Workflow';
import { QuickWorkflowEditor } from './QuickWorkflowEditor';

async function chooseAsset(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(screen.getByRole('menuitemradio', { name: option }));
}

describe('QuickWorkflowEditor', () => {
  test('shows the Workflow name placeholder', () => {
    render(
      <QuickWorkflowEditor
        workflowId="new-quick"
        assets={[]}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Workflow name')).toHaveAttribute(
      'placeholder',
      'Enter workflow name',
    );
  });
  test('uses native-validation bypass and clears duration invalid state after normalization', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <QuickWorkflowEditor
        workflowId="quick-validation"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    expect(container.querySelector('form')).toHaveAttribute('novalidate');
    const duration = screen.getByLabelText('Focus duration in minutes');
    await user.clear(duration);
    await user.type(duration, '0.2');
    fireEvent.blur(duration);
    expect(duration).toHaveAttribute('aria-invalid', 'true');
    await user.clear(duration);
    await user.type(duration, '1');
    fireEvent.blur(duration);
    expect(duration).not.toHaveAttribute('aria-invalid');
  });

  test('summarizes validation and opens the drawer at the first invalid Reward side', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-reward-errors"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.type(screen.getByLabelText('Workflow name'), 'Rewards');
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    expect(
      screen.queryByRole('dialog', { name: 'Reward sides drawer' }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(
      screen.getByText('Review the highlighted fields before saving.'),
    ).toHaveAttribute('role', 'alert');
    expect(
      screen.getByRole('dialog', { name: 'Reward sides drawer' }),
    ).toBeVisible();
    await waitFor(() => {
      expect(screen.getByLabelText('Reward side 1 icon')).toHaveFocus();
    });
  });

  test('announces a successful save temporarily', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-saved"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.type(screen.getByLabelText('Workflow name'), 'Saved quick');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Workflow saved',
    );
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 3_100));
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('renders approved defaults and saves Quick configuration only', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((input: CreateWorkflowInput) => {
      void input;
      return Promise.resolve();
    });
    render(
      <QuickWorkflowEditor workflowId="quick-1" assets={[]} onSave={onSave} />,
    );
    expect(
      screen.getByRole('heading', { name: 'Session recipe' }),
    ).toBeVisible();
    expect(screen.getByRole('region', { name: 'Focus assets' })).toBeVisible();
    expect(
      screen.getByRole('region', { name: 'Short Break assets' }),
    ).toBeVisible();
    expect(
      screen.getByRole('region', { name: 'Generated rhythm preview' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Cycles')).toHaveValue(4);
    expect(screen.getByLabelText('Focus duration in minutes')).toHaveValue(
      '25',
    );
    expect(
      screen.getByLabelText('Short Break duration in minutes'),
    ).toHaveValue('5');
    expect(
      screen.getByRole('checkbox', { name: 'Use Long Break' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Use Reward Dice' }),
    ).not.toBeChecked();

    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Quick rhythm');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledOnce();
    });
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      mode: 'quick',
      name: 'Quick rhythm',
      configuration: { cycleCount: 4 },
    });
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty('phases');
  });

  test('presents the materialized cadence for long breaks and Rewards accessibly', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-rhythm"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Use Long Break' }));
    const longBreakFrequency = screen.getByLabelText(
      'Long Break every N cycles',
    );
    await user.clear(longBreakFrequency);
    await user.type(longBreakFrequency, '2');
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    const rewardFrequency = screen.getByLabelText('Reward every N cycles');
    await user.clear(rewardFrequency);
    await user.type(rewardFrequency, '2');

    const rhythm = screen.getByRole('list', { name: 'Generated rhythm' });
    expect(within(rhythm).getAllByRole('listitem')).toHaveLength(3);
    expect(within(rhythm).getAllByRole('listitem')[0]).toHaveAccessibleName(
      '2 cycles: Focus, 25 minutes; Short break, 5 minutes',
    );
    expect(within(rhythm).getAllByRole('listitem')[1]).toHaveAccessibleName(
      '2 cycles: Focus, 25 minutes; Long break, 15 minutes',
    );
    expect(within(rhythm).getAllByRole('listitem')[2]).toHaveTextContent(
      'Reward after cycles 2, 4',
    );
  });

  test('composes the approved recipe, optional sections and conversion guidance', () => {
    render(
      <QuickWorkflowEditor
        workflowId="quick-composition"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );

    const recipe = screen.getByRole('region', { name: 'Session recipe' });
    expect(recipe).toHaveClass('quick-setup__recipe');
    expect(within(recipe).getByText('+')).toBeVisible();
    expect(within(recipe).getByText('×')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Focus assets' })).toHaveClass(
      'quick-setup__asset-card--focus',
    );
    const focusAssets = screen.getByRole('region', { name: 'Focus assets' });
    expect(within(focusAssets).getByText('Image')).toBeVisible();
    expect(within(focusAssets).getByText('Audio')).toBeVisible();
    expect(within(focusAssets).getByText('Color')).toBeVisible();
    expect(screen.getByLabelText('Focus background image')).toBeVisible();
    expect(screen.getByLabelText('Focus ambient audio')).toBeVisible();
    expect(screen.getByLabelText('Focus background color')).toBeVisible();
    expect(
      screen.getByRole('region', { name: 'Short Break assets' }),
    ).toHaveClass('quick-setup__asset-card--break');
    expect(screen.getByRole('region', { name: 'Long Break' })).toHaveClass(
      'quick-setup__optional-section',
    );
    expect(screen.getByRole('region', { name: 'Reward Dice' })).toHaveClass(
      'quick-setup__optional-section',
    );
    expect(screen.getByText(/Need more control\?/iu)).toHaveTextContent(
      /Detailed setup/iu,
    );
  });

  test('presents selected Focus assets as compact semantic image and audio rows', async () => {
    const image = createAsset({
      id: 'quick-image',
      name: 'Forest light',
      kind: 'image',
      mimeType: 'image/webp',
      byteSize: 10,
      createdAt: 1,
    });
    const audio = createAsset({
      id: 'quick-audio',
      name: 'Forest rain',
      kind: 'audio',
      mimeType: 'audio/ogg',
      byteSize: 10,
      createdAt: 2,
    });
    const createObjectUrl = vi
      .fn()
      .mockReturnValueOnce('blob:quick-image')
      .mockReturnValueOnce('blob:quick-audio');
    render(
      <QuickWorkflowEditor
        workflowId="quick-asset-cards"
        assets={[image, audio]}
        loadAssetBlob={(id) =>
          Promise.resolve(
            new Blob([id], {
              type: id === image.id ? image.mimeType : audio.mimeType,
            }),
          )
        }
        createObjectUrl={createObjectUrl}
        revokeObjectUrl={() => undefined}
        onSave={() => Promise.resolve()}
      />,
    );

    await chooseAsset('Focus background image', 'Forest light');
    await chooseAsset('Focus ambient audio', 'Forest rain');

    const focusAssets = screen.getByRole('region', { name: 'Focus assets' });
    const imageRow = focusAssets.querySelector('.quick-phase-asset-row--image');
    const audioRow = focusAssets.querySelector('.quick-phase-asset-row--audio');
    expect(imageRow).not.toBeNull();
    expect(audioRow).not.toBeNull();
    expect(within(imageRow as HTMLElement).getByText('Image')).toBeVisible();
    expect(
      imageRow?.querySelector('.quick-phase-asset-row__heading span'),
    ).toHaveTextContent('Forest light');
    expect(
      await within(imageRow as HTMLElement).findByAltText(
        'Preview of Forest light',
      ),
    ).toBeVisible();
    expect(within(audioRow as HTMLElement).getByText('Audio')).toBeVisible();
    expect(
      audioRow?.querySelector('.quick-phase-asset-row__heading span'),
    ).toHaveTextContent('Forest rain');
    expect(
      await within(audioRow as HTMLElement).findByRole('button', {
        name: 'Play Forest rain',
      }),
    ).toBeVisible();
    expect(audioRow?.querySelector('audio[controls]')).toBeNull();
    expect(imageRow?.querySelector('svg')).not.toBeNull();
    expect(audioRow?.querySelector('svg')).not.toBeNull();
  });

  test('withholds the generated rhythm for cadence outside the cycle count', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-invalid-rhythm"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    const rewardFrequency = screen.getByLabelText('Reward every N cycles');
    await user.clear(rewardFrequency);
    await user.type(rewardFrequency, '5');

    expect(screen.queryByRole('list', { name: 'Generated rhythm' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Complete the cadence settings to preview it.',
    );
  });

  test('reuses direct and Role Asset selection in every source Environment', async () => {
    const image = createAsset({
      id: 'image',
      name: 'Forest',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
      role: createAssetRole('Backdrop'),
    });
    render(
      <QuickWorkflowEditor
        workflowId="quick-1"
        assets={[image]}
        onSave={() => Promise.resolve()}
      />,
    );
    await chooseAsset('Focus background image', 'Backdrop — Forest');
    expect(
      screen.getByRole('button', { name: 'Focus background image' }),
    ).toHaveTextContent('Backdrop');
  });

  test('opens an accessible Reward sides drawer and enforces two sides', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-1"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    const drawer = screen.getByRole('dialog', { name: 'Reward sides drawer' });
    expect(drawer.tagName).toBe('DIV');
    expect(drawer.parentElement).toBe(document.body);
    expect(drawer).toHaveClass('quick-reward-drawer');
    expect(drawer).toHaveAttribute('data-presentation', 'side-sheet');
    expect(drawer).toHaveAttribute('data-modal', 'false');
    expect(drawer).toHaveAttribute('data-state', 'open');
    expect(
      screen.getByRole('button', { name: 'Configure sides' }),
    ).toHaveAttribute('data-state', 'open');
    expect(within(drawer).getByText('2 sides')).toBeVisible();
    expect(within(drawer).getByText('Total chance 100%')).toBeVisible();
    expect(drawer.querySelector('.quick-reward-drawer__footer')).not.toBeNull();
    expect(drawer.querySelector('.quick-reward-drawer__sides')).toHaveClass(
      'quick-reward-drawer__sides--scrollable',
    );
    expect(
      within(drawer).getByRole('button', { name: 'Cancel' }),
    ).toBeVisible();
    expect(
      within(drawer).getByRole('button', { name: 'Apply changes' }),
    ).toBeVisible();
    expect(screen.getAllByLabelText(/Reward side \d icon/u)).toHaveLength(2);
    const remove = screen.getByRole('button', {
      name: 'Remove Reward side 1',
    });
    expect(remove).toHaveClass('button--icon');
    expect(remove.querySelector('svg')).not.toBeNull();
    expect(remove).not.toHaveTextContent('Remove');
    expect(screen.getByLabelText('Reward side 1 probability')).toHaveValue(50);
    expect(screen.getAllByText('%')).toHaveLength(2);
    await user.click(remove);
    expect(screen.getAllByLabelText(/Reward side \d icon/u)).toHaveLength(2);
  });

  test('keeps the narrow Reward drawer on the Radix modal presentation', async () => {
    const hadMatchMedia = typeof window.matchMedia === 'function';
    if (!hadMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn(),
      });
    }
    const matchMedia = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query: string) => ({
        matches: query === '(max-width: 64rem)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      }));
    const user = userEvent.setup();
    try {
      render(
        <QuickWorkflowEditor
          workflowId="quick-narrow-drawer"
          assets={[]}
          onSave={() => Promise.resolve()}
        />,
      );
      await user.click(
        screen.getByRole('checkbox', { name: 'Use Reward Dice' }),
      );
      await user.click(screen.getByRole('button', { name: 'Configure sides' }));
      const drawer = screen.getByRole('dialog', {
        name: 'Reward sides drawer',
      });
      expect(drawer.tagName).toBe('DIV');
      expect(drawer).toHaveAttribute('data-modal', 'true');
      expect(
        document.body.querySelector('.quick-reward-drawer__overlay'),
      ).not.toBeNull();
    } finally {
      matchMedia.mockRestore();
      if (!hadMatchMedia) Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  test('keeps desktop outside interaction non-dismissible', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-outside-interaction"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.click(screen.getByLabelText('Workflow name'));

    expect(
      screen.getByRole('dialog', { name: 'Reward sides drawer' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Workflow name')).toHaveFocus();
  });

  test('closes the desktop portal on Escape and restores Configure sides focus', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-escape-drawer"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Reward sides drawer' }),
      ).toBeNull();
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Configure sides' }),
      ).toHaveFocus();
    });
  });

  test('closes from the Radix Close action and restores trigger focus', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-transition"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.click(
      screen.getByRole('button', { name: 'Close Reward sides drawer' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Reward sides drawer' }),
      ).toBeNull();
    });
    expect(
      screen.getByRole('button', { name: 'Configure sides' }),
    ).toHaveFocus();
  });

  test('renormalizes Reward probabilities after adding and removing a side', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-probabilities"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.click(screen.getByRole('button', { name: 'Add side' }));

    expect(
      screen
        .getAllByLabelText(/Reward side \d probability/u)
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['49.5', '49.5', '1']);

    await user.click(
      screen.getByRole('button', { name: 'Remove Reward side 3' }),
    );
    expect(
      screen
        .getAllByLabelText(/Reward side \d probability/u)
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['50', '50']);
  });

  test('locally converts a new valid Quick draft without persistence', async () => {
    const user = userEvent.setup();
    const onConvertNew = vi.fn();
    const onSave = vi.fn(() => Promise.resolve());
    render(
      <QuickWorkflowEditor
        workflowId="new-quick"
        assets={[]}
        onSave={onSave}
        onConvertNew={onConvertNew}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    expect(
      screen.queryByRole('checkbox', { name: 'Keep a Quick copy' }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Convert' }));

    expect(onConvertNew).toHaveBeenCalledOnce();
    expect(onConvertNew.mock.calls[0]?.[0]).toMatchObject({
      mode: 'quick',
      configuration: { cycleCount: 4 },
    });
    expect(onSave).not.toHaveBeenCalled();
  });

  test('keeps an invalid new Quick draft in place and exposes validation', async () => {
    const user = userEvent.setup();
    const onConvertNew = vi.fn();
    render(
      <QuickWorkflowEditor
        workflowId="invalid-new-quick"
        assets={[]}
        onSave={() => Promise.resolve()}
        onConvertNew={onConvertNew}
      />,
    );
    await user.clear(screen.getByLabelText('Focus duration in minutes'));
    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );

    expect(onConvertNew).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'Duration must be at least 0.5 minutes in 0.5-minute increments.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('dialog', { name: 'Convert to Detailed setup?' }),
    ).toBeNull();
  });

  test('preserves Reward side draft after closing and reopening the drawer', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-drawer-draft"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.type(screen.getByLabelText('Reward side 1 title'), 'Tea break');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.getByRole('button', { name: 'Configure sides' }),
    ).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    expect(screen.getByLabelText('Reward side 1 title')).toHaveValue(
      'Tea break',
    );
  });

  test('does not show a probability summary for an invalid Reward probability draft', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-incomplete-weights"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    await user.clear(screen.getByLabelText('Reward side 1 probability'));
    await user.type(screen.getByLabelText('Reward side 1 probability'), '2');

    const drawer = screen.getByRole('dialog', { name: 'Reward sides drawer' });
    expect(
      within(drawer).queryByText(/Total (probability|chance)/u),
    ).toBeNull();
    expect(screen.getByLabelText('Reward side 1 probability')).toHaveValue(2);
  });

  test('keeps the drawer open and exposes a reachable total probability error for Apply and Save', async () => {
    const user = userEvent.setup();
    render(
      <QuickWorkflowEditor
        workflowId="quick-total-error"
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Use Reward Dice' }));
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    for (const [index, value] of ['60', '30'].entries()) {
      await user.type(
        screen.getByLabelText(`Reward side ${String(index + 1)} icon`),
        String(index + 1),
      );
      await user.type(
        screen.getByLabelText(`Reward side ${String(index + 1)} title`),
        `Side ${String(index + 1)}`,
      );
      const probability = screen.getByLabelText(
        `Reward side ${String(index + 1)} probability`,
      );
      await user.clear(probability);
      await user.type(probability, value);
      expect(probability).toHaveAttribute('type', 'number');
      expect(probability).toHaveAttribute('min', '0.1');
      expect(probability).toHaveAttribute('max', '100');
      expect(probability).toHaveAttribute('step', '0.1');
    }

    await user.click(screen.getByRole('button', { name: 'Apply changes' }));
    const drawer = screen.getByRole('dialog', { name: 'Reward sides drawer' });
    expect(drawer).toBeVisible();
    expect(within(drawer).getByRole('alert')).toHaveTextContent(
      'Reward side probabilities must total 100%.',
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    const reopened = screen.getByRole('dialog', {
      name: 'Reward sides drawer',
    });
    expect(within(reopened).getByRole('alert')).toHaveTextContent(
      'Reward side probabilities must total 100%.',
    );
    await waitFor(() => {
      expect(screen.getByLabelText('Reward side 1 probability')).toHaveFocus();
    });
  });

  test('keeps a recoverable draft after save failure and exposes validation errors', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.reject(new Error('Storage failed.')));
    render(
      <QuickWorkflowEditor workflowId="quick-1" assets={[]} onSave={onSave} />,
    );
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(await screen.findByText('Name is required.')).toBeVisible();
    await user.type(screen.getByLabelText('Workflow name'), 'Recoverable');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Storage failed.',
    );
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Recoverable');
  });

  test('hydrates an existing Quick Workflow without exposing Detailed controls', () => {
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-1',
      name: 'Existing quick',
      configuration: {
        cycleCount: 3,
        focus: { durationSeconds: 1_800, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    render(
      <QuickWorkflowEditor
        workflowId="quick-1"
        workflow={workflow}
        assets={[]}
        onSave={() => Promise.resolve()}
      />,
    );
    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Existing quick',
    );
    expect(screen.queryByText('Add Phase')).toBeNull();
    expect(
      screen.getByText(/individual Phases and advanced Reward settings/iu),
    ).toBeVisible();
  });

  test('confirms clean conversion with an unchecked optional Quick copy', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-1',
      name: 'Existing quick',
      configuration: {
        cycleCount: 2,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    const onConvert = vi.fn(
      (
        input: Extract<CreateWorkflowInput, { mode: 'quick' }>,
        keep: boolean,
      ) => {
        void input;
        void keep;
        return Promise.resolve();
      },
    );
    const onSynchronizeConversion = vi.fn(() => Promise.resolve());
    render(
      <QuickWorkflowEditor
        workflowId={workflow.id}
        workflow={workflow}
        assets={[]}
        onSave={() => Promise.resolve()}
        onConvert={onConvert}
        onSynchronizeConversion={onSynchronizeConversion}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    expect(
      screen.getByText(/cannot be converted back to Quick Setup/iu),
    ).toBeVisible();
    expect(
      screen.getByRole('checkbox', { name: 'Keep a Quick copy' }),
    ).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Convert' }));

    await waitFor(() => {
      expect(onConvert).toHaveBeenCalledOnce();
    });
    expect(onConvert.mock.calls[0]?.[1]).toBe(false);
    expect(onSynchronizeConversion).toHaveBeenCalledOnce();
  });

  test('uses the validated dirty draft for Save and convert', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-1',
      name: 'Existing quick',
      configuration: {
        cycleCount: 2,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    const onConvert = vi.fn(
      (
        input: Extract<CreateWorkflowInput, { mode: 'quick' }>,
        keep: boolean,
      ) => {
        void input;
        void keep;
        return Promise.resolve();
      },
    );
    render(
      <QuickWorkflowEditor
        workflowId={workflow.id}
        workflow={workflow}
        assets={[]}
        onSave={() => Promise.resolve()}
        onConvert={onConvert}
        onSynchronizeConversion={() => Promise.resolve()}
      />,
    );
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Current draft');
    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Keep a Quick copy' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save and convert' }));

    await waitFor(() => {
      expect(onConvert).toHaveBeenCalledOnce();
    });
    expect(onConvert.mock.calls[0]?.[0]).toMatchObject({
      name: 'Current draft',
      mode: 'quick',
    });
    expect(onConvert.mock.calls[0]?.[1]).toBe(true);
  });

  test('preserves the dialog and draft across storage and post-commit sync failures', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-1',
      name: 'Existing quick',
      configuration: {
        cycleCount: 2,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    const onConvert = vi
      .fn(
        (
          input: Extract<CreateWorkflowInput, { mode: 'quick' }>,
          keep: boolean,
        ) => {
          void input;
          void keep;
          return Promise.resolve();
        },
      )
      .mockRejectedValueOnce(new Error('Storage failed.'))
      .mockResolvedValue(undefined);
    const onSynchronizeConversion = vi
      .fn()
      .mockRejectedValueOnce(new Error('Reload failed.'))
      .mockResolvedValue(undefined);
    render(
      <QuickWorkflowEditor
        workflowId={workflow.id}
        workflow={workflow}
        assets={[]}
        onSave={() => Promise.resolve()}
        onConvert={onConvert}
        onSynchronizeConversion={onSynchronizeConversion}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    await user.click(screen.getByRole('button', { name: 'Convert' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Storage failed.',
    );
    expect(screen.getByRole('dialog')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Convert' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Reload failed.',
    );
    expect(screen.getByRole('button', { name: 'Retry sync' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Retry sync' }));
    await waitFor(() => {
      expect(onSynchronizeConversion).toHaveBeenCalledTimes(2);
    });
    expect(onConvert).toHaveBeenCalledTimes(2);
  });
});
