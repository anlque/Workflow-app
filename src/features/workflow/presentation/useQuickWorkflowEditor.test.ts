// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { createWorkflow } from '../domain/createWorkflow';
import {
  createQuickWorkflowDraft,
  useQuickWorkflowEditor,
  validateQuickWorkflowDraft,
} from './useQuickWorkflowEditor';

describe('useQuickWorkflowEditor', () => {
  test('uses the deterministic new Workflow name', () => {
    expect(createQuickWorkflowDraft('new-quick').name).toBe(
      'Untitled workflow',
    );
  });
  test('creates the approved empty Quick defaults', () => {
    const draft = createQuickWorkflowDraft('quick-1');
    expect(draft).toMatchObject({
      id: 'quick-1',
      name: 'Untitled workflow',
      cycleCount: '4',
      focus: { durationMinutes: '25' },
      shortBreak: { durationMinutes: '5' },
      longBreak: { enabled: false, durationMinutes: '15', frequency: '4' },
      rewardDice: { enabled: false, frequency: '1' },
    });
    expect(draft.rewardDice.sides.map(({ weight }) => weight)).toEqual([
      '50',
      '50',
    ]);
    expect(draft.focus.backgroundAsset).toBeUndefined();
    expect(draft.shortBreak.audioAsset).toBeUndefined();
  });

  test('validates the compact configuration and keeps generated phases out of the input', () => {
    const draft = createQuickWorkflowDraft('quick-1');
    const result = validateQuickWorkflowDraft({ ...draft, name: 'Deep work' });
    expect(result).toEqual({
      valid: true,
      input: {
        mode: 'quick',
        id: 'quick-1',
        name: 'Deep work',
        configuration: {
          cycleCount: 4,
          focus: { durationSeconds: 1_500, environment: {} },
          shortBreak: { durationSeconds: 300, environment: {} },
        },
      },
    });
  });

  test('reports invalid cycle-dependent frequencies without rewriting them', () => {
    const draft = createQuickWorkflowDraft('quick-1');
    const result = validateQuickWorkflowDraft({
      ...draft,
      name: 'Cadence',
      cycleCount: '3',
      longBreak: { ...draft.longBreak, enabled: true, frequency: '4' },
      rewardDice: {
        ...draft.rewardDice,
        enabled: true,
        frequency: '4',
        sides: [
          { key: 'one', icon: '☕', title: 'Tea', weight: '' },
          { key: 'two', icon: '🚶', title: 'Walk', weight: '' },
        ],
      },
    });
    if (result.valid) throw new Error('Expected validation errors.');
    expect(result.errors['longBreak:frequency']).toBe(
      'Choose a cycle from 1 through 3.',
    );
    expect(result.errors['reward:frequency']).toBe(
      'Choose a cycle from 1 through 3.',
    );
  });

  test('requires positive probabilities totaling exactly 100', () => {
    const draft = createQuickWorkflowDraft('quick-1');
    const result = validateQuickWorkflowDraft({
      ...draft,
      name: 'Rewards',
      rewardDice: {
        ...draft.rewardDice,
        enabled: true,
        sides: [
          { key: 'one', icon: '', title: '', weight: '60' },
          { key: 'two', icon: '🚶', title: 'Walk', weight: '30' },
        ],
      },
    });
    if (result.valid) throw new Error('Expected validation errors.');
    expect(result.errors['reward:one:icon']).toBe('Icon is required.');
    expect(result.errors['reward:one:title']).toBe('Title is required.');
    expect(result.errors['reward:probabilityTotal']).toBe(
      'Reward side probabilities must total 100%.',
    );
  });

  test('accepts tenths totaling 1000 units and rejects extra precision', () => {
    const draft = createQuickWorkflowDraft('quick-precision');
    const equalThirds = validateQuickWorkflowDraft({
      ...draft,
      rewardDice: {
        ...draft.rewardDice,
        enabled: true,
        sides: [
          { key: 'one', icon: '1', title: 'One', weight: '33.4' },
          { key: 'two', icon: '2', title: 'Two', weight: '33.3' },
          { key: 'three', icon: '3', title: 'Three', weight: '33.3' },
        ],
      },
    });
    expect(equalThirds.valid).toBe(true);

    const excessivePrecision = validateQuickWorkflowDraft({
      ...draft,
      rewardDice: {
        ...draft.rewardDice,
        enabled: true,
        sides: [
          { key: 'one', icon: '1', title: 'One', weight: '33.35' },
          { key: 'two', icon: '2', title: 'Two', weight: '66.65' },
        ],
      },
    });
    if (excessivePrecision.valid)
      throw new Error('Expected probability precision errors.');
    expect(excessivePrecision.errors['reward:one:weight']).toBe(
      'Enter a probability from 0.1 to 100 with at most one decimal place.',
    );
  });

  test('normalizes persisted relative weights into deterministic percentages', () => {
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'weighted',
      name: 'Weighted',
      configuration: {
        cycleCount: 1,
        focus: { durationSeconds: 60, environment: {} },
        shortBreak: { durationSeconds: 30, environment: {} },
        rewardDice: {
          frequency: 1,
          sides: [
            { icon: 'one', title: 'One', weight: 1 },
            { icon: 'three', title: 'Three', weight: 3 },
          ],
        },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');

    const draft = createQuickWorkflowDraft(workflow.id, workflow);
    expect(draft.rewardDice.sides.map(({ weight }) => weight)).toEqual([
      '25',
      '75',
    ]);
    const result = validateQuickWorkflowDraft(draft);
    if (!result.valid) throw new Error('Expected a valid Quick draft.');
    expect(result.input.configuration.rewardDice?.sides).toEqual([
      { icon: 'one', title: 'One', weight: 25 },
      { icon: 'three', title: 'Three', weight: 75 },
    ]);
  });

  test('hydrates Quick configuration and normalizes duration only on commit', () => {
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-1',
      name: 'Flow',
      configuration: {
        cycleCount: 2,
        focus: { durationSeconds: 60, environment: {} },
        shortBreak: { durationSeconds: 30, environment: {} },
      },
    });
    if (workflow.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    const { result } = renderHook(() =>
      useQuickWorkflowEditor('quick-1', workflow),
    );
    act(() => {
      result.current.updatePhase('focus', { durationMinutes: '1.5' });
    });
    expect(result.current.draft.focus.durationMinutes).toBe('1.5');
    act(() => {
      expect(result.current.stepDuration('focus', 1)).toBe(true);
    });
    expect(result.current.draft.focus.durationMinutes).toBe('2');
    expect(result.current.dirty).toBe(true);
  });
});
