import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { createAsset } from '@/features/assets';

import { RewardDiceEditor } from './RewardDiceEditor';

async function chooseSelect(label: string, option: string) {
  const user = userEvent.setup();
  screen.getByRole('combobox', { name: label }).focus();
  await user.keyboard('{ArrowDown}');
  await user.click(screen.getByRole('option', { name: option }));
}
import type { RewardSideDraft } from './useWorkflowEditor';

describe('RewardDiceEditor', () => {
  test('composes configuration, side list, selected editor and Bonus Phase as distinct cards', () => {
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '5',
          customPhaseKeys: [],
          rerolls: '2',
          sides: [
            {
              key: 'tea',
              icon: '☕',
              title: 'Tea',
              description: 'Make a warm drink.',
              weight: '1',
              availability: 'any',
              bonusPhase: {
                enabled: true,
                name: 'Tea break',
                durationMinutes: '5',
                backgroundAsset: undefined,
                audioAsset: undefined,
                backgroundColor: '',
              },
            },
            {
              key: 'walk',
              icon: '🚶',
              title: 'Walk',
              description: 'Move for a while.',
              weight: '3',
              availability: 'late',
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    const configuration = screen.getByRole('group', {
      name: 'Reward configuration',
    });
    expect(configuration).toHaveClass('reward-editor__configuration');
    expect(
      within(configuration).getByLabelText('Enable Reward Dice'),
    ).toBeVisible();
    expect(within(configuration).getByLabelText('Reward after')).toBeVisible();
    expect(
      within(configuration).getByLabelText('Reward frequency'),
    ).toHaveValue('5');
    expect(
      within(configuration).getByLabelText('Available rerolls'),
    ).toHaveValue('2');

    const sideList = screen.getByRole('region', { name: 'Dice sides' });
    const selected = screen.getByRole('region', {
      name: 'Selected reward side',
    });
    expect(sideList).toHaveClass('reward-editor__sides-card');
    expect(selected).toHaveClass('reward-side-editor');
    expect(within(sideList).getByText('Total chance 100%')).toBeVisible();
    expect(
      within(sideList).getByRole('button', { name: 'Add reward side' }),
    ).toBeVisible();
    expect(
      within(selected).getByLabelText('Side 1 Bonus Phase name'),
    ).toHaveValue('Tea break');
    expect(
      within(selected).getByRole('group', { name: 'Side 1 Bonus Phase' }),
    ).toBeVisible();
  });

  test('presents raw weights and normalized chances separately in dense side rows', () => {
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'one',
              icon: '1',
              title: 'One',
              description: 'First',
              weight: '1',
              availability: 'early',
            },
            {
              key: 'two',
              icon: '2',
              title: 'Two',
              description: 'Second',
              weight: '3',
              availability: 'late',
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    const firstRow = screen.getByRole('listitem', { name: 'Reward side 1' });
    expect(within(firstRow).getByText('First')).toBeVisible();
    expect(within(firstRow).getByText('Early')).toBeVisible();
    expect(within(firstRow).getByText('Weight 1')).toBeVisible();
    expect(within(firstRow).getByText('25% chance')).toBeVisible();
    expect(within(firstRow).queryByText('Weight 1 · 25% chance')).toBeNull();
  });

  test('separates the Side list from the selected Side editor and supports keyboard selection', async () => {
    const user = userEvent.setup();
    const props = {
      assets: [],
      draft: {
        enabled: true,
        scheduleMode: 'frequency' as const,
        triggerPhaseType: 'focus' as const,
        frequency: '1',
        customPhaseKeys: [],
        rerolls: '0',
        sides: [
          {
            key: 'tea',
            icon: '☕',
            title: 'Tea',
            description: '',
            weight: '',
            availability: 'any' as const,
          },
          {
            key: 'walk',
            icon: '🚶',
            title: 'Walk',
            description: '',
            weight: '',
            availability: 'late' as const,
          },
        ],
      },
      errors: {},
      onEnabledChange: () => undefined,
      onScheduleModeChange: () => undefined,
      onTriggerPhaseTypeChange: () => undefined,
      onFrequencyChange: () => undefined,
      onRerollsChange: () => undefined,
      onSideChange: () => undefined,
      onBonusDurationChange: () => undefined,
      onBonusDurationCommit: () => undefined,
      onBonusDurationStep: () => undefined,
      onAddSide: () => undefined,
      onRemoveSide: () => undefined,
    };
    render(<RewardDiceEditor {...props} />);

    expect(
      screen.getByRole('group', { name: 'Reward configuration' }),
    ).toBeVisible();
    expect(
      screen.getByRole('radiogroup', { name: 'Reward schedule' }),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Frequency' })).toBeChecked();
    const selectedSide = screen.getByRole('region', {
      name: 'Selected reward side',
    });
    expect(selectedSide).toBeVisible();
    expect(
      within(selectedSide).getByText('Any · Equal weight · 50% chance'),
    ).toBeVisible();

    const tea = screen.getByRole('button', {
      name: 'Select reward side 1: Tea',
    });
    const walk = screen.getByRole('button', {
      name: 'Select reward side 2: Walk',
    });
    expect(tea).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Reward side 1 title')).toBeVisible();
    expect(screen.queryByLabelText('Reward side 2 title')).toBeNull();

    tea.focus();
    await user.keyboard('{ArrowRight}');
    expect(walk).toHaveFocus();
    expect(walk).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Reward side 2 title')).toHaveValue('Walk');
    expect(screen.queryByLabelText('Reward side 1 title')).toBeNull();
  });

  test('shows normalized chances without presenting relative weights as percentages', () => {
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'one',
              icon: '1',
              title: 'One',
              description: '',
              weight: '0.1',
              availability: 'any',
            },
            {
              key: 'two',
              icon: '2',
              title: 'Two',
              description: '',
              weight: '0.2',
              availability: 'any',
            },
            {
              key: 'three',
              icon: '3',
              title: 'Three',
              description: '',
              weight: '0.3',
              availability: 'any',
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    expect(
      screen.getAllByText(/Weight 0\.1 · 16\.7% chance/u),
    ).not.toHaveLength(0);
    expect(screen.queryByText(/0\.1% weight/u)).toBeNull();
  });

  test('keeps optional reward controls hidden until enabled', async () => {
    const user = userEvent.setup();
    const onEnabledChange = vi.fn();
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: false,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [],
        }}
        errors={{}}
        onEnabledChange={onEnabledChange}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    expect(screen.getByRole('region', { name: 'Reward Dice' })).toBeVisible();
    expect(screen.queryByLabelText('Reward frequency')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Frequency' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Custom' })).toBeDisabled();
    const enabled = screen.getByLabelText('Enable Reward Dice');
    expect(enabled.closest('label')).toHaveClass('switch-control');
    await user.click(enabled);
    expect(onEnabledChange).toHaveBeenCalledWith(true);
  });

  test('disables side removal when two sides remain', () => {
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'tea',
              icon: '☕',
              title: 'Tea',
              description: '',
              weight: '',
              availability: 'any',
            },
            {
              key: 'walk',
              icon: '🚶',
              title: 'Walk',
              description: '',
              weight: '',
              availability: 'any',
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    const removeButtons = screen.getAllByRole('button', {
      name: /Remove reward side/,
    });
    expect(removeButtons).toHaveLength(1);
    for (const button of removeButtons) expect(button).toBeDisabled();
    expect(
      screen.getByText('A Reward Dice needs at least two sides.'),
    ).toBeVisible();
  });

  test('changes a Side availability through an accessible select', async () => {
    const onSideChange =
      vi.fn<(key: string, patch: Partial<RewardSideDraft>) => void>();
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'tea',
              icon: '☕',
              title: 'Tea',
              description: '',
              weight: '',
              availability: 'any',
            },
            {
              key: 'walk',
              icon: '🚶',
              title: 'Walk',
              description: '',
              weight: '',
              availability: 'late',
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={onSideChange}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    await chooseSelect('Reward side 1 availability', 'Early');

    expect(onSideChange).toHaveBeenCalledWith('tea', {
      availability: 'early',
    });
  });

  test('selects the phase type used for Reward Dice cadence', async () => {
    const onTriggerPhaseTypeChange = vi.fn();
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={onTriggerPhaseTypeChange}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Reward after')).toHaveValue('focus');
    expect(
      screen.getByText('Completed focus phases between rolls.'),
    ).toBeVisible();

    await chooseSelect('Reward after', 'Break phases');

    expect(onTriggerPhaseTypeChange).toHaveBeenCalledWith('break');
  });

  test('selects the number of additional rolls', async () => {
    const onRerollsChange = vi.fn();
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [],
        }}
        errors={{ 'reward:rerolls': 'Choose between 0 and 3 rerolls.' }}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={onRerollsChange}
        onSideChange={() => undefined}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Available rerolls')).toHaveValue('0');
    expect(
      screen.getByText('Additional rolls available after the first roll.'),
    ).toBeVisible();
    expect(screen.getByText('Choose between 0 and 3 rerolls.')).toBeVisible();

    await chooseSelect('Available rerolls', '3');

    expect(onRerollsChange).toHaveBeenCalledWith('3');
  });

  test('reveals accessible Side Bonus Phase environment controls when enabled', async () => {
    const user = userEvent.setup();
    const onSideChange =
      vi.fn<(key: string, patch: Partial<RewardSideDraft>) => void>();
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'tea',
              icon: '☕',
              title: 'Tea',
              description: '',
              weight: '',
              availability: 'any',
              bonusPhase: {
                enabled: true,
                name: '',
                durationMinutes: '5',
                backgroundAsset: undefined,
                audioAsset: undefined,
                backgroundColor: '',
              },
            },
            {
              key: 'walk',
              icon: '🚶',
              title: 'Walk',
              description: '',
              weight: '',
              availability: 'any',
              bonusPhase: {
                enabled: false,
                name: '',
                durationMinutes: '5',
                backgroundAsset: undefined,
                audioAsset: undefined,
                backgroundColor: '',
              },
            },
          ],
        }}
        errors={{}}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={onSideChange}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Side 1 Bonus Phase name')).toBeVisible();
    expect(
      screen.getByLabelText('Side 1 Bonus Phase background image'),
    ).toBeVisible();
    expect(
      screen.getByLabelText('Side 1 Bonus Phase ambient audio'),
    ).toBeVisible();
    await user.click(screen.getByLabelText('Enable Bonus Phase for side 1'));
    expect(onSideChange).toHaveBeenCalledOnce();
    expect(onSideChange.mock.calls[0]?.[0]).toBe('tea');
    expect(onSideChange.mock.calls[0]?.[1].bonusPhase?.enabled).toBe(false);
  });

  test('forwards a Bonus Phase upload as a direct reference without changing other fields', async () => {
    const user = userEvent.setup();
    const uploaded = createAsset({
      id: 'bonus-image',
      name: 'Bonus backdrop',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
    });
    const onSideChange =
      vi.fn<(key: string, patch: Partial<RewardSideDraft>) => void>();
    const onUploadAsset = vi.fn(() => Promise.resolve(uploaded));
    const onSynchronizeAssetUpload = vi.fn(() => Promise.resolve());
    render(
      <RewardDiceEditor
        assets={[]}
        draft={{
          enabled: true,
          scheduleMode: 'frequency',
          triggerPhaseType: 'focus',
          frequency: '1',
          customPhaseKeys: [],
          rerolls: '0',
          sides: [
            {
              key: 'tea',
              icon: '☕',
              title: 'Tea',
              description: 'Keep this',
              weight: '2',
              availability: 'any',
              bonusPhase: {
                enabled: true,
                name: 'Tea break',
                durationMinutes: '5',
                backgroundAsset: undefined,
                audioAsset: undefined,
                backgroundColor: '#123456',
              },
            },
            {
              key: 'walk',
              icon: '🚶',
              title: 'Walk',
              description: '',
              weight: '1',
              availability: 'any',
            },
          ],
        }}
        errors={{}}
        onUploadAsset={onUploadAsset}
        onSynchronizeAssetUpload={onSynchronizeAssetUpload}
        onEnabledChange={() => undefined}
        onScheduleModeChange={() => undefined}
        onTriggerPhaseTypeChange={() => undefined}
        onFrequencyChange={() => undefined}
        onRerollsChange={() => undefined}
        onSideChange={onSideChange}
        onBonusDurationChange={() => undefined}
        onBonusDurationCommit={() => undefined}
        onBonusDurationStep={() => undefined}
        onAddSide={() => undefined}
        onRemoveSide={() => undefined}
      />,
    );

    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['image'], 'bonus.png', { type: 'image/png' }),
    );

    expect(onUploadAsset).toHaveBeenCalledWith(expect.any(File), 'image');
    expect(onSynchronizeAssetUpload).toHaveBeenCalledOnce();
    expect(onSideChange).toHaveBeenCalledWith('tea', {
      bonusPhase: {
        enabled: true,
        name: 'Tea break',
        durationMinutes: '5',
        backgroundAsset: { type: 'direct', assetId: uploaded.id },
        audioAsset: undefined,
        backgroundColor: '#123456',
      },
    });
  });
});
