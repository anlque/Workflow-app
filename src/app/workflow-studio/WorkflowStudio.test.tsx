import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { describe, expect, test, vi } from 'vitest';

import { createAsset, createAssetRole } from '@/features/assets';
import { defaultSettings } from '@/features/settings';
import { createTestDocumentPreferences } from '@/test/createTestDocumentPreferences';
import {
  createWorkflow,
  createWorkflowId,
  type CreateWorkflowInput,
  type Workflow,
} from '@/features/workflow';

import {
  WorkflowStudio as WorkflowStudioView,
  type WorkflowStudioDependencies,
} from './WorkflowStudio';

type WorkflowStudioTestProps = Omit<
  ComponentProps<typeof WorkflowStudioView>,
  'onNavigateToFocus'
> &
  Partial<Pick<ComponentProps<typeof WorkflowStudioView>, 'onNavigateToFocus'>>;

function WorkflowStudio({
  onNavigateToFocus = () => undefined,
  ...props
}: WorkflowStudioTestProps) {
  return (
    <WorkflowStudioView {...props} onNavigateToFocus={onNavigateToFocus} />
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function chooseAsset(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(screen.getByRole('option', { name: option }));
}

async function savePendingNavigation(user: ReturnType<typeof userEvent.setup>) {
  const dialog = screen.queryByRole('dialog', { name: 'Save changes?' });
  if (dialog !== null) {
    await user.click(
      within(dialog).getByRole('button', { name: 'Save and leave' }),
    );
  }
}

const imageAsset = createAsset({
  id: 'default-image',
  name: 'Image',
  kind: 'image',
  mimeType: 'image/png',
  byteSize: 1,
  createdAt: 1,
});
const audioAsset = createAsset({
  id: 'default-audio',
  name: 'Audio',
  kind: 'audio',
  mimeType: 'audio/mpeg',
  byteSize: 1,
  createdAt: 1,
});

function dependencies(
  overrides: Partial<WorkflowStudioDependencies> = {},
): WorkflowStudioDependencies {
  return {
    preferences: createTestDocumentPreferences(),
    load: () =>
      Promise.resolve({ workflows: [], assets: [], settings: defaultSettings }),
    saveWorkflow: () => Promise.resolve(),
    convertQuickWorkflow: () => Promise.resolve(),
    synchronizeWorkflowConversion: () => Promise.resolve(),
    duplicateWorkflow: () => Promise.resolve(),
    deleteWorkflow: () => Promise.resolve(),
    reorderWorkflows: () => Promise.resolve(),
    importAsset: (_file, kind) =>
      Promise.resolve(kind === 'image' ? imageAsset : audioAsset),
    synchronizeAssetImport: () => Promise.resolve(),
    inspectAssetRetirement: (id) =>
      Promise.resolve({
        asset: createAsset({
          id,
          name: String(id),
          kind: 'image',
          mimeType: 'image/png',
          byteSize: 1,
          createdAt: 1,
        }),
        usages: [],
      }),
    retireAsset: () => Promise.resolve(),
    synchronizeAssetRetirement: () => Promise.resolve(),
    createAssetRetirementUploadInput: (file, kind) => ({
      id: 'replacement-id',
      name: file.name,
      kind,
      blob: file,
      createdAt: 1,
    }),
    inspectAssetRoleChange: (id, value) =>
      Promise.resolve({
        target: createAsset({
          id,
          name: String(id),
          kind: 'image',
          mimeType: 'image/png',
          byteSize: 1,
          createdAt: 1,
        }),
        role: createAssetRole(value),
        action: 'create',
        currentOwner: null,
        affectedWorkflowCount: 0,
        expectedKinds: [],
      }),
    applyAssetRoleChange: () => Promise.resolve(),
    synchronizeAssetRoleChange: () => Promise.resolve(),
    loadAssetBlob: () => Promise.resolve(null),
    createObjectUrl: () => 'blob:asset',
    revokeObjectUrl: () => undefined,
    updateSettings: () => Promise.resolve(),
    exportSettings: () => Promise.resolve(),
    importSettings: () => Promise.resolve(),
    exportWorkflow: () => Promise.resolve(),
    importWorkflow: () => Promise.resolve(),
    createId: () => 'new-id',
    ...overrides,
  };
}

describe('WorkflowStudio', () => {
  test('searches the grouped Workflow switcher and selects without opening the library', async () => {
    const user = userEvent.setup();
    const quick = createWorkflow({
      mode: 'quick',
      id: 'quick-switch',
      name: 'Quick ritual',
      configuration: {
        cycleCount: 1,
        focus: { durationSeconds: 60, environment: {} },
        shortBreak: { durationSeconds: 30, environment: {} },
      },
    });
    const detailed = createWorkflow({
      id: 'detailed-switch',
      name: 'Detailed ritual',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [quick, detailed],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: quick.id,
              },
            }),
        })}
      />,
    );
    const trigger = await screen.findByRole('button', {
      name: 'Switch workflow',
    });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(trigger);
    const switcher = screen.getByRole('dialog', { name: 'Choose workflow' });
    expect(
      within(switcher).getByRole('listbox', { name: 'Workflows' }),
    ).toBeVisible();
    expect(
      switcher.closest('[data-radix-popper-content-wrapper]')?.parentElement,
    ).toBe(document.body);
    expect(switcher).toHaveAttribute('data-side');
    expect(
      within(switcher).getByPlaceholderText('Search workflows'),
    ).toHaveFocus();
    expect(within(switcher).getByText('Quick setup')).toBeVisible();
    expect(within(switcher).getByText('Detailed setup')).toBeVisible();
    await user.keyboard('{ArrowDown}');
    expect(
      within(switcher).getByRole('option', { name: 'Quick ritual' }),
    ).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    const reopenedSwitcher = screen.getByRole('dialog', {
      name: 'Choose workflow',
    });
    await user.type(
      within(reopenedSwitcher).getByPlaceholderText('Search workflows'),
      'detailed',
    );
    expect(within(reopenedSwitcher).queryByText('Quick ritual')).toBeNull();
    await user.click(
      within(reopenedSwitcher).getByRole('option', {
        name: 'Detailed ritual',
      }),
    );
    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Detailed ritual',
    );
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Switch workflow' }),
      ).toHaveFocus();
    });
  });

  test('dismisses the Workflow switcher on outside interaction and restores trigger focus', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'outside-dismissal',
      name: 'Outside dismissal',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );
    const trigger = await screen.findByRole('button', {
      name: 'Switch workflow',
    });
    await user.click(trigger);
    expect(
      screen.getByRole('dialog', { name: 'Choose workflow' }),
    ).toBeVisible();

    await user.click(document.body);

    expect(
      screen.queryByRole('dialog', { name: 'Choose workflow' }),
    ).toBeNull();
    expect(trigger).toHaveFocus();
  });

  test('keeps a dirty Detailed workflow selected on Stay and restores switcher focus', async () => {
    const user = userEvent.setup();
    const first = createWorkflow({
      id: 'first-detailed',
      name: 'First detailed',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const second = createWorkflow({
      id: 'second-detailed',
      name: 'Second detailed',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [first, second],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: first.id,
              },
            }),
        })}
      />,
    );
    const name = await screen.findByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Unsaved first');
    await user.click(screen.getByRole('button', { name: 'Switch workflow' }));
    await user.click(screen.getByRole('option', { name: 'Second detailed' }));
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Unsaved first');
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Switch workflow' }),
      ).toHaveFocus();
    });
  });

  test('protects a dirty Detailed draft from beforeunload until save succeeds', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'before-unload',
      name: 'Before unload baseline',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );
    await screen.findByLabelText('Workflow name');
    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Before unload');
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    await screen.findByText('Workflow saved');
    await waitFor(() => {
      const savedEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(savedEvent);
      expect(savedEvent.defaultPrevented).toBe(false);
    });
  });
  test('composes real Workflow usage summaries for the Asset Library', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'usage-workflow',
      name: 'Deep work',
      phases: [
        {
          type: 'focus',
          durationSeconds: 60,
          environment: {
            backgroundAsset: { type: 'direct', assetId: imageAsset.id },
          },
        },
      ],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [imageAsset],
              settings: defaultSettings,
            }),
        })}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Assets' }));

    const details = screen.getByRole('complementary', {
      name: 'Asset details',
    });
    expect(details).toHaveTextContent('Used in 1 Workflow');
    expect(details).toHaveTextContent('Deep work');
    expect(details).toHaveTextContent('1 use');
  });

  test('delegates Focus navigation to its host composition', async () => {
    const user = userEvent.setup();
    const navigateToFocus = vi.fn();
    render(
      <WorkflowStudio
        dependencies={dependencies()}
        onNavigateToFocus={navigateToFocus}
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'Focus' }));
    expect(navigateToFocus).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /side panel/iu })).toBeNull();
  });

  test('shows workspace navigation, collection counts and one management heading', async () => {
    const workflow = createWorkflow({
      id: 'counted-workflow',
      name: 'Counted workflow',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [imageAsset, audioAsset],
              settings: defaultSettings,
            }),
        })}
      />,
    );

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Workflows' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Workflows', level: 1 }),
    ).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Locusora')).toBeVisible();
    expect(screen.getByText('WORKSPACE')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Workflows' })).toHaveTextContent(
      '1',
    );
    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveTextContent('2');
    expect(
      screen.getByRole('tab', { name: 'Workflows' }).querySelector('svg'),
    ).not.toBeNull();
    expect(
      screen
        .getByRole('heading', { name: 'Workflows', level: 1 })
        .closest('.workflow-studio-shell__top-bar'),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Duplicate workflow' }),
    ).toBeNull();
    const managementActions = screen
      .getByText('Stored locally')
      .closest('.workflow-studio-shell__top-bar-controls');
    expect(managementActions).not.toBeNull();
    expect(managementActions).toContainElement(
      screen.getByRole('button', { name: 'Focus' }),
    );
  });

  test('connects page import and per-row export to the existing package operations', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'package-workflow',
      name: 'Package workflow',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [workflow],
        assets: [],
        settings: defaultSettings,
      }),
    );
    const exportWorkflow = vi.fn(() => Promise.resolve());
    const importWorkflow = vi.fn(() => Promise.resolve());
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load,
          exportWorkflow,
          importWorkflow,
        })}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    await user.click(
      screen.getByRole('button', { name: 'Export Package workflow' }),
    );
    expect(exportWorkflow).toHaveBeenCalledWith(workflow.id);

    const importInput = screen
      .getAllByLabelText('Import workflow file')
      .find((input) => input.closest('[hidden]') === null);
    expect(importInput).toBeDefined();
    if (importInput === undefined) return;
    await user.upload(
      importInput,
      new File(['{}'], 'workflow.json', { type: 'application/json' }),
    );
    expect(importWorkflow).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(
      screen.getByRole('button', { name: 'Export settings' }),
    ).toBeVisible();
    expect(
      screen
        .queryAllByLabelText('Import workflow file')
        .find((input) => input.closest('[hidden]') === null),
    ).toBeUndefined();
  });

  test('orders editor status and actions according to the contextual hierarchy', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'ordered-chrome-workflow',
      name: 'Ordered chrome workflow',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Save workflow' }),
    );
    const status = await screen.findByRole('status');
    const duplicate = screen.getByRole('button', {
      name: 'Duplicate workflow',
    });
    const save = screen.getByRole('button', { name: 'Save workflow' });
    const focus = screen.getByRole('button', { name: 'Focus' });

    expect(
      status.compareDocumentPosition(duplicate) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      duplicate.compareDocumentPosition(save) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      save.compareDocumentPosition(focus) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('uses New workflow as the page title and setup mode as detail', async () => {
    const user = userEvent.setup();
    render(<WorkflowStudio dependencies={dependencies()} />);

    await user.click(
      await screen.findByRole('button', { name: 'Create workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Quick setup' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'New workflow',
    );
    expect(
      screen.getByRole('button', { name: 'Setup mode' }),
    ).toHaveTextContent('Quick setup');
  });

  test('limits editor chrome actions to the visible editor context', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'chrome-workflow',
      name: 'Chrome workflow',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );

    expect(
      await screen.findByRole('button', { name: 'Save workflow' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Chrome workflow',
    );
    expect(
      screen.getByRole('button', { name: 'Setup mode' }),
    ).toHaveTextContent('Detailed setup');
    expect(
      screen.getByRole('button', { name: 'Switch workflow' }),
    ).toHaveTextContent('Chrome workflowSwitch workflow');
    expect(
      screen
        .getByRole('button', { name: 'Switch workflow' })
        .closest('.workflow-switcher'),
    ).not.toBeNull();
    expect(
      screen.getByRole('button', { name: 'Duplicate workflow' }),
    ).toBeVisible();

    await user.clear(screen.getByLabelText('Workflow name'));
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Preserved draft');
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    await savePendingNavigation(user);
    expect(screen.queryByRole('button', { name: 'Save workflow' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Duplicate workflow' }),
    ).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Open Chrome workflow' }),
    );
    expect(screen.getByRole('button', { name: 'Save workflow' })).toBeVisible();
    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Preserved draft',
    );
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.queryByRole('button', { name: 'Save workflow' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(screen.queryByRole('button', { name: 'Save workflow' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    expect(screen.getByRole('button', { name: 'Save workflow' })).toBeVisible();
    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Preserved draft',
    );
  });

  test('keeps the portaled Workflow name associated with its editor form', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn(() => Promise.resolve());
    const workflow = createWorkflow({
      id: 'portaled-name-workflow',
      name: 'Portaled name',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          saveWorkflow,
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );

    const name =
      await screen.findByLabelText<HTMLInputElement>('Workflow name');
    const editorForm = document.querySelector<HTMLFormElement>(
      'form.workflow-editor',
    );
    expect(editorForm).not.toBeNull();
    expect(name).toHaveAttribute('form', editorForm?.id);
    expect(name.form).toBe(editorForm);

    await user.type(name, '{Enter}');
    await waitFor(() => {
      expect(saveWorkflow).toHaveBeenCalledOnce();
    });
  });

  test('guards duplicate workflow while pending and keeps the draft on rejection', async () => {
    const user = userEvent.setup();
    const operation = deferred<undefined>();
    const workflow = createWorkflow({
      id: 'duplicate-workflow',
      name: 'Duplicate workflow source',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const duplicateWorkflow = vi.fn(() => operation.promise);
    render(
      <WorkflowStudio
        dependencies={dependencies({
          duplicateWorkflow,
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );

    const name = await screen.findByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Unsaved duplicate draft');
    const duplicate = screen.getByRole('button', {
      name: 'Duplicate workflow',
    });
    await user.click(duplicate);
    await user.click(duplicate);
    expect(duplicateWorkflow).toHaveBeenCalledOnce();
    expect(duplicate).toBeDisabled();

    operation.reject(new Error('Duplicate unavailable.'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Duplicate unavailable.',
    );
    expect(name).toHaveValue('Unsaved duplicate draft');
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Duplicate workflow' }),
      ).toBeEnabled();
    });
  });

  test('refreshes the catalog once after a successful duplicate', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'successful-duplicate',
      name: 'Successful duplicate',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const duplicateWorkflow = vi.fn(() => Promise.resolve());
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [workflow],
        assets: [],
        settings: {
          ...defaultSettings,
          lastSelectedWorkflowId: workflow.id,
        },
      }),
    );
    render(
      <WorkflowStudio
        dependencies={dependencies({ duplicateWorkflow, load })}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Duplicate workflow' }),
    );
    await waitFor(() => {
      expect(duplicateWorkflow).toHaveBeenCalledOnce();
      expect(load).toHaveBeenCalledTimes(2);
    });
  });

  test('hides Quick Convert and Saved chrome feedback outside editor context', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      mode: 'quick',
      id: 'quick-chrome-workflow',
      name: 'Quick chrome workflow',
      configuration: {
        cycleCount: 2,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [workflow],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: workflow.id,
              },
            }),
        })}
      />,
    );

    const convert = await screen.findByRole('button', { name: 'Setup mode' });
    expect(convert).toBeVisible();
    expect(convert.querySelectorAll('svg')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Workflow saved',
    );

    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.queryByRole('button', { name: 'Setup mode' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    expect(screen.getByRole('button', { name: 'Setup mode' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Workflow saved');
  });

  test.each(['Assets', 'Settings'])(
    'saves a new Detailed draft before Workflows → %s → Workflows navigation',
    async (destination) => {
      const user = userEvent.setup();
      let savedWorkflow: Workflow | undefined;
      const saveWorkflow = vi.fn((input: CreateWorkflowInput) => {
        savedWorkflow = createWorkflow(input);
        return Promise.resolve();
      });
      render(
        <WorkflowStudio
          dependencies={dependencies({
            load: () =>
              Promise.resolve({
                workflows: savedWorkflow === undefined ? [] : [savedWorkflow],
                assets: [],
                settings: defaultSettings,
              }),
            saveWorkflow,
          })}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: 'Create workflow' }),
      );
      await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
      expect(
        screen
          .getByRole('button', { name: 'Save workflow' })
          .closest('.workflow-studio-shell__top-bar'),
      ).not.toBeNull();
      await user.clear(screen.getByLabelText('Workflow name'));
      await user.type(screen.getByLabelText('Workflow name'), 'Draft ritual');
      await user.click(screen.getByRole('button', { name: 'Add phase' }));
      await user.click(screen.getByRole('button', { name: /Select Phase 2/ }));

      await user.click(screen.getByRole('tab', { name: destination }));
      await savePendingNavigation(user);
      expect(screen.getByLabelText('Workflow name')).not.toBeVisible();
      await user.click(screen.getByRole('tab', { name: 'Workflows' }));

      expect(screen.getByLabelText('Workflow name')).toHaveValue(
        'Draft ritual',
      );
      expect(
        screen.getByRole('button', { name: /Select Phase 2/ }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(saveWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-id', name: 'Draft ritual' }),
      );
    },
  );

  test.each(['asset import', 'settings update', 'settings import'] as const)(
    'keeps a new Detailed editor identity across an authoritative %s refresh',
    async (operation) => {
      const user = userEvent.setup();
      const existing = createWorkflow({
        id: 'existing-workflow',
        name: 'Existing Workflow',
        phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
      });
      const uploaded = createAsset({
        id: 'uploaded-image',
        name: 'Uploaded image',
        kind: 'image',
        mimeType: 'image/png',
        byteSize: 5,
        createdAt: 2,
      });
      let savedWorkflow: Workflow | undefined;
      const load = vi.fn(() =>
        Promise.resolve({
          workflows:
            savedWorkflow === undefined
              ? [existing]
              : [existing, savedWorkflow],
          assets: operation === 'asset import' ? [uploaded] : [],
          settings: defaultSettings,
        }),
      );
      const saveWorkflow = vi.fn((input: CreateWorkflowInput) => {
        savedWorkflow = createWorkflow(input);
        return Promise.resolve();
      });
      render(
        <WorkflowStudio
          dependencies={dependencies({
            load,
            saveWorkflow,
            importAsset: () => Promise.resolve(uploaded),
          })}
        />,
      );

      await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
      await user.click(screen.getByRole('button', { name: 'New workflow' }));
      await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
      await user.clear(screen.getByLabelText('Workflow name'));
      await user.type(screen.getByLabelText('Workflow name'), 'Unsaved draft');
      await user.type(screen.getByLabelText('Phase 1 name'), 'First draft');
      await user.click(screen.getByRole('button', { name: 'Add phase' }));
      await user.click(screen.getByRole('button', { name: /Select Phase 2/ }));
      await user.type(screen.getByLabelText('Phase 2 name'), 'Selected draft');

      if (operation === 'asset import') {
        await user.click(screen.getByRole('tab', { name: 'Assets' }));
        await savePendingNavigation(user);
        await user.upload(
          screen.getByLabelText('Add local image or audio'),
          new File(['image'], 'background.png', { type: 'image/png' }),
        );
      } else {
        await user.click(screen.getByRole('tab', { name: 'Settings' }));
        await savePendingNavigation(user);
        if (operation === 'settings update') {
          await user.click(screen.getByRole('radio', { name: 'Dark' }));
        } else {
          const importInput = screen
            .getAllByLabelText('Import settings file')
            .find((input) => input.closest('[hidden]') === null);
          expect(importInput).toBeDefined();
          if (importInput === undefined) return;
          await user.upload(
            importInput,
            new File(['{}'], 'package.json', { type: 'application/json' }),
          );
        }
      }

      await user.click(screen.getByRole('tab', { name: 'Workflows' }));
      expect(screen.getByLabelText('Workflow name')).toHaveValue(
        'Unsaved draft',
      );
      expect(screen.getByLabelText('Phase 2 name')).toHaveValue(
        'Selected draft',
      );
      expect(
        screen.getByRole('button', { name: /Select Phase 2/ }),
      ).toHaveAttribute('aria-pressed', 'true');

      expect(saveWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-id', name: 'Unsaved draft' }),
      );
    },
  );

  test('preserves saved Detailed fields while synchronizing renamed Role references', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn<(input: CreateWorkflowInput) => Promise<void>>(
      () => Promise.resolve(),
    );
    const asset = createAsset({
      id: 'hero-image',
      name: 'Hero image',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
      role: 'Hero',
    });
    const initial = createWorkflow({
      id: 'workflow-role-sync',
      name: 'Persisted name',
      phases: [
        {
          type: 'focus',
          durationSeconds: 1_500,
          environment: {
            backgroundAsset: { type: 'role', role: 'Hero' },
          },
        },
      ],
    });
    const renamed = createWorkflow({
      id: initial.id,
      name: initial.name,
      phases: [
        {
          type: 'focus',
          durationSeconds: 1_500,
          environment: {
            backgroundAsset: { type: 'role', role: 'Scene' },
          },
        },
      ],
    });
    let savedWorkflow: Workflow | undefined;
    let synchronized = false;
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [
          synchronized ? renamed : initial,
          ...(savedWorkflow === undefined ? [] : [savedWorkflow]),
        ],
        assets: [
          synchronized ? createAsset({ ...asset, role: 'Scene' }) : asset,
        ],
        settings: defaultSettings,
      }),
    );
    saveWorkflow.mockImplementation((input: CreateWorkflowInput) => {
      savedWorkflow = createWorkflow(input);
      return Promise.resolve();
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load,
          saveWorkflow,
          inspectAssetRoleChange: () =>
            Promise.resolve({
              target: asset,
              role: createAssetRole('Scene'),
              action: 'rename',
              currentOwner: asset,
              affectedWorkflowCount: 1,
              expectedKinds: ['image'],
            }),
          synchronizeAssetRoleChange: () => {
            synchronized = true;
            return Promise.resolve();
          },
        })}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    await user.click(screen.getByRole('button', { name: 'New workflow' }));
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    const name = screen.getByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Unsaved Workflow');
    await user.type(screen.getByLabelText('Phase 1 name'), 'Unsaved Phase');
    await chooseAsset('Background image', 'Hero — Hero image');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await savePendingNavigation(user);
    await user.click(
      screen.getByRole('button', { name: 'Manage role for Hero image' }),
    );
    await user.clear(screen.getByRole('textbox', { name: 'Role' }));
    await user.type(screen.getByRole('textbox', { name: 'Role' }), 'Scene');
    await user.click(screen.getByRole('button', { name: 'Review role' }));
    await user.click(screen.getByRole('button', { name: 'Rename role' }));
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    await savePendingNavigation(user);

    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Unsaved Workflow',
    );
    expect(screen.getByLabelText('Phase 1 name')).toHaveValue('Unsaved Phase');
    expect(screen.getByLabelText('Background image')).toHaveValue('role:scene');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(saveWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-id', name: 'Unsaved Workflow' }),
    );
  });

  test('preserves saved Detailed fields while synchronizing retired direct references', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn<(input: CreateWorkflowInput) => Promise<void>>(
      () => Promise.resolve(),
    );
    const source = createAsset({
      id: 'source-image',
      name: 'Source image',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
      role: 'Scene',
    });
    const replacement = createAsset({
      id: 'replacement-image',
      name: 'Replacement image',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 2,
    });
    const workflow = (assetId: string) =>
      createWorkflow({
        id: 'workflow-retirement-sync',
        name: 'Persisted name',
        phases: [
          {
            type: 'focus',
            durationSeconds: 1_500,
            environment: {
              backgroundAsset: { type: 'direct', assetId },
            },
          },
        ],
      });
    const initial = workflow(source.id);
    const replacementWithRole = createAsset({ ...replacement, role: 'Scene' });
    const retired = workflow(replacement.id);
    let savedWorkflow: Workflow | undefined;
    let synchronized = false;
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [
          synchronized ? retired : initial,
          ...(savedWorkflow === undefined ? [] : [savedWorkflow]),
        ],
        assets: synchronized ? [replacementWithRole] : [source, replacement],
        settings: defaultSettings,
      }),
    );
    saveWorkflow.mockImplementation((input: CreateWorkflowInput) => {
      savedWorkflow = createWorkflow(input);
      return Promise.resolve();
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load,
          saveWorkflow,
          inspectAssetRetirement: () =>
            Promise.resolve({
              asset: source,
              usages: [
                {
                  workflowId: initial.id,
                  workflowName: initial.name,
                  occurrences: [
                    {
                      owner: 'phase',
                      phaseIndex: 0,
                      location: 'background',
                      referenceMode: 'direct',
                      optional: true,
                    },
                  ],
                },
              ],
            }),
          synchronizeAssetRetirement: () => {
            synchronized = true;
            return Promise.resolve();
          },
        })}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    await user.click(screen.getByRole('button', { name: 'New workflow' }));
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    const name = screen.getByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Unsaved Workflow');
    await user.type(screen.getByLabelText('Phase 1 name'), 'Unsaved Phase');
    await chooseAsset('Background image', 'Source image');
    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.click(screen.getByRole('button', { name: /Select Phase 2/ }));
    await chooseAsset('Background image', 'Scene — Source image');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await savePendingNavigation(user);
    await user.click(
      screen.getByRole('button', { name: 'Retire Source image' }),
    );
    await user.click(screen.getByRole('button', { name: 'Review usage' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    screen.getByRole('combobox', { name: 'Replacement Asset' }).focus();
    await user.keyboard('{ArrowDown}');
    await user.click(screen.getByRole('option', { name: replacement.name }));
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    await savePendingNavigation(user);

    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Unsaved Workflow',
    );
    await user.click(screen.getByRole('button', { name: /Select Phase 1/ }));
    expect(screen.getByLabelText('Phase 1 name')).toHaveValue('Unsaved Phase');
    expect(screen.getByLabelText('Background image')).toHaveValue(
      `direct:${replacement.id}`,
    );
    await user.click(screen.getByRole('button', { name: /Select Phase 2/ }));
    expect(screen.getByLabelText('Background image')).toHaveValue('role:scene');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(saveWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-id', name: 'Unsaved Workflow' }),
    );
  });

  test('removes direct and Role references from a new Detailed draft when the owning Asset is removed', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn<(input: CreateWorkflowInput) => Promise<void>>(
      () => Promise.resolve(),
    );
    const source = createAsset({
      id: 'retired-role-owner',
      name: 'Retired role owner',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
      role: 'Scene',
    });
    const existing = createWorkflow({
      id: 'existing-workflow',
      name: 'Existing Workflow',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    let savedWorkflow: Workflow | undefined;
    let synchronized = false;
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [
          existing,
          ...(savedWorkflow === undefined ? [] : [savedWorkflow]),
        ],
        assets: synchronized ? [] : [source],
        settings: defaultSettings,
      }),
    );
    saveWorkflow.mockImplementation((input: CreateWorkflowInput) => {
      savedWorkflow = createWorkflow(input);
      return Promise.resolve();
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load,
          saveWorkflow,
          inspectAssetRetirement: () =>
            Promise.resolve({ asset: source, usages: [] }),
          synchronizeAssetRetirement: () => {
            synchronized = true;
            return Promise.resolve();
          },
        })}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    await user.click(screen.getByRole('button', { name: 'New workflow' }));
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Unsaved removal');
    await chooseAsset('Background image', 'Retired role owner');
    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.click(screen.getByRole('button', { name: /Select Phase 2/ }));
    await chooseAsset('Background image', 'Scene — Retired role owner');

    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await savePendingNavigation(user);
    await user.click(
      screen.getByRole('button', { name: 'Retire Retired role owner' }),
    );
    await user.click(screen.getByRole('button', { name: 'Review usage' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await user.click(
      screen.getByRole('radio', { name: 'Remove optional references' }),
    );
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    await savePendingNavigation(user);

    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Unsaved removal',
    );
    expect(screen.getByLabelText('Background image')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: /Select Phase 1/ }));
    expect(screen.getByLabelText('Background image')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    expect(saveWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-id', name: 'Unsaved removal' }),
    );
  });

  test('protects a dirty Detailed draft across navigation and keeps it on Stay', async () => {
    const user = userEvent.setup();
    const saved = createWorkflow({
      id: 'saved-workflow',
      name: 'Saved workflow',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [saved],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: saved.id,
              },
            }),
        })}
      />,
    );

    const workflowName = await screen.findByLabelText('Workflow name');
    await user.clear(workflowName);
    await user.type(workflowName, 'Unsaved name');
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    expect(screen.getByRole('dialog', { name: 'Save changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Unsaved name');
    expect(screen.getByRole('tab', { name: 'Workflows' })).toHaveFocus();
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.getByRole('dialog', { name: 'Save changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));
    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveFocus();
    expect(
      screen.getByRole('heading', { name: 'Asset Library', level: 1 }),
    ).toBeVisible();
  });

  test('saves once before leaving and waits for persistence', async () => {
    const user = userEvent.setup();
    const saved = createWorkflow({
      id: 'save-before-leave',
      name: 'Save before leave',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    const deferredSave = deferred<undefined>();
    const saveWorkflow = vi.fn(() => deferredSave.promise);
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [saved],
        assets: [],
        settings: { ...defaultSettings, lastSelectedWorkflowId: saved.id },
      }),
    );
    render(
      <WorkflowStudio dependencies={dependencies({ load, saveWorkflow })} />,
    );

    const name = await screen.findByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Saved before navigation');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    const saveAndLeave = screen.getByRole('button', {
      name: 'Save and leave',
    });
    await user.click(saveAndLeave);
    await user.click(saveAndLeave);

    expect(saveWorkflow).toHaveBeenCalledOnce();
    const dialog = screen.getByRole('dialog', { name: 'Save changes?' });
    const stay = within(dialog).getByRole('button', { name: 'Stay' });
    expect(dialog).toBeVisible();
    expect(saveAndLeave).toBeDisabled();
    expect(saveAndLeave).toHaveAttribute('aria-busy', 'true');
    expect(stay).toBeDisabled();

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await user.click(stay);

    expect(dialog).toBeVisible();
    expect(saveAndLeave).toBeDisabled();
    expect(saveWorkflow).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { name: 'Asset Library' })).toBeNull();

    deferredSave.resolve(undefined);
    expect(
      await screen.findByRole('heading', { name: 'Asset Library' }),
    ).toBeVisible();
    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    expect(saveWorkflow).toHaveBeenCalledOnce();
  });

  test('guards Focus navigation and leaves validation errors in the editor', async () => {
    const user = userEvent.setup();
    const navigateToFocus = vi.fn();
    const saved = createWorkflow({
      id: 'focus-guard',
      name: 'Focus guard',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    render(
      <WorkflowStudio
        onNavigateToFocus={navigateToFocus}
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [saved],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: saved.id,
              },
            }),
        })}
      />,
    );

    await user.clear(await screen.findByLabelText('Workflow name'));
    await user.click(screen.getByRole('button', { name: 'Focus' }));
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));

    expect(navigateToFocus).not.toHaveBeenCalled();
    expect(screen.getByText('Name is required.')).toBeVisible();
    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    await waitFor(() => {
      expect(screen.getByLabelText('Workflow name')).toHaveFocus();
    });
  });

  test('keeps dirty protection when save-before-leave persistence fails', async () => {
    const user = userEvent.setup();
    const saved = createWorkflow({
      id: 'failed-save-before-leave',
      name: 'Failed save',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [saved],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: saved.id,
              },
            }),
          saveWorkflow: () => Promise.reject(new Error('Storage unavailable')),
        })}
      />,
    );

    await user.type(await screen.findByLabelText('Workflow name'), ' updated');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));

    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('Storage unavailable');
    await waitFor(() => {
      expect(error).toHaveFocus();
    });
    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    const beforeUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);
  });

  test('ignores secondary and modified pointer activation on the active Workflows tab', async () => {
    const user = userEvent.setup();
    const saved = createWorkflow({
      id: 'saved-workflow',
      name: 'Saved workflow',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [saved],
              assets: [],
              settings: {
                ...defaultSettings,
                lastSelectedWorkflowId: saved.id,
              },
            }),
        })}
      />,
    );

    const workflowName = await screen.findByLabelText('Workflow name');
    await user.clear(workflowName);
    await user.type(workflowName, 'Unsaved name');
    const workflowsTab = screen.getByRole('tab', { name: 'Workflows' });

    fireEvent.pointerDown(workflowsTab, { button: 2 });
    fireEvent.pointerDown(workflowsTab, { button: 0, ctrlKey: true });

    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Unsaved name');
  });

  test('keeps every live audio and appearance preference while theme and motion change', async () => {
    const user = userEvent.setup();
    const preferences = createTestDocumentPreferences();
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [],
        assets: [],
        settings: {
          ...defaultSettings,
          lastSelectedWorkflowId: createWorkflowId('saved-workflow'),
        },
      }),
    );
    render(
      <WorkflowStudio dependencies={dependencies({ preferences, load })} />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Settings' }));
    act(() => {
      preferences.setSnapshot({
        ...preferences.getSnapshot(),
        ambientVolumePercent: 24,
        ambientMuted: true,
        cueVolumePercent: 46,
        cuesMuted: true,
        muteCuesWithMusic: true,
        backgroundBlurPx: 14,
        backgroundBrightnessPercent: 125,
      });
    });

    expect(screen.getByRole('slider', { name: 'Music volume' })).toHaveValue(
      '24',
    );
    expect(screen.getByRole('slider', { name: 'Cue volume' })).toHaveValue(
      '46',
    );
    expect(
      screen.getByRole('checkbox', { name: 'Music on' }),
    ).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Cues on' })).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Mute cues with music' }),
    ).toBeChecked();
    expect(
      screen.getByRole('slider', { name: /^Background blur/ }),
    ).toHaveValue('14');
    expect(
      screen.getByRole('slider', { name: /^Background brightness/ }),
    ).toHaveValue('125');

    act(() => {
      preferences.setSnapshot({
        ...preferences.getSnapshot(),
        theme: 'dark',
        reducedMotion: 'reduce',
        effectiveReducedMotion: true,
      });
    });

    expect(screen.getByRole('slider', { name: 'Music volume' })).toHaveValue(
      '24',
    );
    expect(screen.getByRole('slider', { name: 'Cue volume' })).toHaveValue(
      '46',
    );
    expect(
      screen.getByRole('slider', { name: /^Background blur/ }),
    ).toHaveValue('14');
  });

  test('does not expose Side Panel controls from Workflow Studio', async () => {
    render(<WorkflowStudio dependencies={dependencies()} />);

    await screen.findByRole('tab', { name: 'Workflows' });
    expect(screen.queryByRole('button', { name: /side panel/iu })).toBeNull();
  });

  test('keeps a new draft selected while reloading the catalog after inline upload', async () => {
    const user = userEvent.setup();
    const existing = createWorkflow({
      id: 'existing-workflow',
      name: 'Saved name',
      phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
    });
    const uploaded = createAsset({
      id: 'uploaded-image',
      name: 'New backdrop',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 5,
      createdAt: 2,
    });
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        workflows: [existing],
        assets: [],
        settings: defaultSettings,
      })
      .mockResolvedValueOnce({
        workflows: [existing],
        assets: [uploaded],
        settings: defaultSettings,
      });
    const importAsset = vi.fn(() => Promise.resolve(uploaded));
    render(
      <WorkflowStudio dependencies={dependencies({ load, importAsset })} />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    await user.click(
      await screen.findByRole('button', { name: 'New workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'New draft');
    await user.type(screen.getByLabelText('Phase 1 name'), 'Writing');
    await user.type(screen.getByLabelText('Background color'), '#123456');
    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['image'], 'backdrop.png', { type: 'image/png' }),
    );

    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByLabelText('Workflow name')).toHaveValue('New draft');
    expect(screen.getByLabelText('Phase 1 name')).toHaveValue('Writing');
    expect(screen.getByLabelText('Background color')).toHaveValue('#123456');
    expect(screen.getByLabelText('Background image')).toHaveValue(
      'direct:uploaded-image',
    );
    expect(importAsset).toHaveBeenCalledOnce();
  });

  test('creates and saves a Quick Workflow with the permanent Quick editor', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn((input: CreateWorkflowInput) => {
      void input;
      return Promise.resolve();
    });
    const load = vi.fn(() =>
      Promise.resolve({ workflows: [], assets: [], settings: defaultSettings }),
    );
    render(
      <WorkflowStudio dependencies={dependencies({ load, saveWorkflow })} />,
    );
    await user.click(
      await screen.findByRole('button', { name: 'Create workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Quick setup' }));
    expect(
      screen.getByRole('button', { name: 'Setup mode' }),
    ).toHaveTextContent('Quick setup');
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Fast flow');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    await waitFor(() => {
      expect(saveWorkflow).toHaveBeenCalledOnce();
    });
    expect(saveWorkflow.mock.calls[0]?.[0]).toMatchObject({ mode: 'quick' });
  });

  test('switches to Quick and locally converts its current draft without discard or persistence', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn(() => Promise.resolve());
    const convertQuickWorkflow = vi.fn(() => Promise.resolve());
    render(
      <WorkflowStudio
        dependencies={dependencies({ saveWorkflow, convertQuickWorkflow })}
      />,
    );
    await user.click(
      await screen.findByRole('button', { name: 'Create workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Quick setup/u }),
    );
    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Untitled workflow',
    );

    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Quick draft');
    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    expect(screen.queryByRole('dialog', { name: 'Save changes?' })).toBeNull();
    expect(
      screen.getByRole('dialog', { name: 'Convert to Detailed setup?' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('checkbox', { name: 'Keep a Quick copy' }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Quick draft');

    await user.click(screen.getByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    await user.click(screen.getByRole('button', { name: 'Convert' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Quick draft');
    expect(document.querySelectorAll('.phase-sequence__item')).toHaveLength(8);
    expect(saveWorkflow).not.toHaveBeenCalled();
    expect(convertQuickWorkflow).not.toHaveBeenCalled();

    const convertedDirtyEvent = new Event('beforeunload', {
      cancelable: true,
    });
    window.dispatchEvent(convertedDirtyEvent);
    expect(convertedDirtyEvent.defaultPrevented).toBe(true);

    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.getByRole('dialog', { name: 'Save changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Quick draft');

    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    await waitFor(() => {
      expect(saveWorkflow).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      const savedEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(savedEvent);
      expect(savedEvent.defaultPrevented).toBe(false);
    });
  });

  test('opens the converted Workflow in the Detailed editor after synchronization', async () => {
    const user = userEvent.setup();
    const quick = createWorkflow({
      mode: 'quick',
      id: 'quick-convert',
      name: 'Quick conversion',
      configuration: {
        cycleCount: 1,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
      },
    });
    if (quick.mode !== 'quick') throw new Error('Expected Quick Workflow.');
    let workflows: readonly Workflow[] = [quick];
    const load = vi.fn(() =>
      Promise.resolve({ workflows, assets: [], settings: defaultSettings }),
    );
    const convertQuickWorkflow = vi.fn(
      (input: Extract<CreateWorkflowInput, { mode: 'quick' }>) => {
        workflows = [
          createWorkflow({
            mode: 'detailed',
            id: input.id,
            name: input.name,
            phases: quick.phases,
          }),
        ];
        return Promise.resolve();
      },
    );
    const synchronizeWorkflowConversion = vi.fn(() => Promise.resolve());
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load,
          convertQuickWorkflow,
          synchronizeWorkflowConversion,
        })}
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'Setup mode' }));
    await user.click(
      screen.getByRole('menuitemradio', { name: /Detailed setup/u }),
    );
    await user.click(screen.getByRole('button', { name: 'Convert' }));

    expect(
      await screen.findByRole('heading', { name: 'Quick conversion' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Phase 1 name')).toBeVisible();
    expect(convertQuickWorkflow).toHaveBeenCalledOnce();
    expect(synchronizeWorkflowConversion).toHaveBeenCalledOnce();
  });

  test('protects a dirty Quick draft when switching Studio sections', async () => {
    const user = userEvent.setup();
    const saveWorkflow = vi.fn(() => Promise.resolve());
    render(<WorkflowStudio dependencies={dependencies({ saveWorkflow })} />);
    await user.click(
      await screen.findByRole('button', { name: 'Create workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Quick setup' }));
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Unsaved');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.getByRole('dialog', { name: 'Save changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    expect(
      screen.getByRole('button', { name: 'Setup mode' }),
    ).toHaveTextContent('Quick setup');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));
    expect(saveWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'quick', name: 'Unsaved' }),
    );
    expect(screen.getByRole('heading', { name: 'Local Assets' })).toBeVisible();
  });

  test('preserves an existing Quick name and Reward side draft across Studio tabs', async () => {
    const user = userEvent.setup();
    const quick = createWorkflow({
      mode: 'quick',
      id: 'quick-tab-draft',
      name: 'Quick tab draft',
      configuration: {
        cycleCount: 4,
        focus: { durationSeconds: 1_500, environment: {} },
        shortBreak: { durationSeconds: 300, environment: {} },
        rewardDice: {
          frequency: 2,
          sides: [
            { icon: '☕', title: 'Tea' },
            { icon: '🌿', title: 'Fresh air' },
          ],
        },
      },
    });
    render(
      <WorkflowStudio
        dependencies={dependencies({
          load: () =>
            Promise.resolve({
              workflows: [quick],
              assets: [],
              settings: defaultSettings,
            }),
        })}
      />,
    );

    const name = await screen.findByLabelText('Workflow name');
    await user.clear(name);
    await user.type(name, 'Unsaved quick name');
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    const sideTitle = screen.getByLabelText('Reward side 1 title');
    await user.clear(sideTitle);
    await user.type(sideTitle, 'Unsaved tea');
    await user.click(screen.getByRole('button', { name: 'Apply changes' }));

    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));

    expect(screen.getByLabelText('Workflow name')).toHaveValue(
      'Unsaved quick name',
    );
    await user.click(screen.getByRole('button', { name: 'Configure sides' }));
    expect(screen.getByLabelText('Reward side 1 title')).toHaveValue(
      'Unsaved tea',
    );
  });

  test.each(['publication', 'load'] as const)(
    'preserves the draft and retries only synchronization after an inline upload %s failure',
    async (failure) => {
      const user = userEvent.setup();
      const uploaded = createAsset({
        id: 'uploaded-image',
        name: 'New backdrop',
        kind: 'image',
        mimeType: 'image/png',
        byteSize: 5,
        createdAt: 2,
      });
      const existing = createWorkflow({
        id: 'existing-workflow',
        name: 'Saved name',
        phases: [{ type: 'focus', durationSeconds: 1_500, environment: {} }],
      });
      const empty = {
        workflows: [existing],
        assets: [],
        settings: defaultSettings,
      };
      const populated = {
        workflows: [existing],
        assets: [uploaded],
        settings: defaultSettings,
      };
      const load =
        failure === 'load'
          ? vi
              .fn()
              .mockResolvedValueOnce(empty)
              .mockRejectedValueOnce(new Error('Reload failed.'))
              .mockResolvedValueOnce(populated)
          : vi
              .fn()
              .mockResolvedValueOnce(empty)
              .mockResolvedValueOnce(populated);
      const importAsset = vi.fn(() => Promise.resolve(uploaded));
      const synchronizeAssetImport =
        failure === 'publication'
          ? vi
              .fn<() => Promise<void>>()
              .mockRejectedValueOnce(new Error('Publication failed.'))
              .mockResolvedValueOnce()
          : vi.fn(() => Promise.resolve());
      render(
        <WorkflowStudio
          dependencies={dependencies({
            load,
            importAsset,
            synchronizeAssetImport,
          })}
        />,
      );

      await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
      await user.click(
        await screen.findByRole('button', { name: 'New workflow' }),
      );
      await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
      await user.clear(screen.getByLabelText('Workflow name'));
      await user.type(screen.getByLabelText('Workflow name'), 'Uncommitted');
      await user.type(screen.getByLabelText('Phase 1 name'), 'Writing');
      await user.upload(
        screen.getByLabelText('Upload image'),
        new File(['image'], 'backdrop.png', { type: 'image/png' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Asset was added, but the catalog could not be refreshed.',
      );
      expect(screen.getByLabelText('Workflow name')).toHaveValue('Uncommitted');
      expect(screen.getByLabelText('Phase 1 name')).toHaveValue('Writing');
      expect(screen.getByLabelText('Background image')).toHaveValue(
        'direct:uploaded-image',
      );

      await user.click(screen.getByRole('button', { name: 'Retry sync' }));
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Retry sync' })).toBeNull();
      });
      expect(importAsset).toHaveBeenCalledOnce();
      expect(synchronizeAssetImport).toHaveBeenCalledTimes(2);
      expect(load).toHaveBeenCalledTimes(failure === 'load' ? 3 : 2);
      expect(screen.getByLabelText('Workflow name')).toHaveValue('Uncommitted');
      expect(screen.getByLabelText('Phase 1 name')).toHaveValue('Writing');
      expect(screen.getByLabelText('Background image')).toHaveValue(
        'direct:uploaded-image',
      );
    },
  );
  test.each(['publication', 'load'] as const)(
    'retries %s after committed retirement without repeating the mutation',
    async (failure) => {
      const user = userEvent.setup();
      const source = createAsset({
        id: 'source',
        name: 'Forest',
        kind: 'image',
        mimeType: 'image/png',
        byteSize: 1,
        createdAt: 1,
      });
      const populated = {
        workflows: [],
        assets: [source],
        settings: defaultSettings,
      };
      const retired = {
        workflows: [],
        assets: [],
        settings: defaultSettings,
      };
      const load =
        failure === 'load'
          ? vi
              .fn()
              .mockResolvedValueOnce(populated)
              .mockRejectedValueOnce(new Error('Catalog reload failed.'))
              .mockResolvedValueOnce(retired)
          : vi
              .fn()
              .mockResolvedValueOnce(populated)
              .mockResolvedValueOnce(retired);
      const retire = vi.fn(() => Promise.resolve());
      const synchronize =
        failure === 'publication'
          ? vi
              .fn()
              .mockRejectedValueOnce(new Error('Catalog publication failed.'))
              .mockResolvedValueOnce(undefined)
          : vi.fn(() => Promise.resolve());
      const deps = dependencies({
        load,
        retireAsset: retire,
        synchronizeAssetRetirement: synchronize,
        inspectAssetRetirement: () =>
          Promise.resolve({ asset: source, usages: [] }),
      });
      render(<WorkflowStudio dependencies={deps} />);

      await user.click(await screen.findByRole('tab', { name: 'Assets' }));
      await user.click(screen.getByRole('button', { name: 'Retire Forest' }));
      await user.click(screen.getByRole('button', { name: 'Review usage' }));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(
        screen.getByRole('radio', { name: 'Remove optional references' }),
      );
      await user.click(screen.getByRole('button', { name: 'Retire asset' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        failure === 'publication'
          ? 'Catalog publication failed.'
          : 'Catalog reload failed.',
      );
      await user.click(screen.getByRole('button', { name: 'Retry sync' }));

      expect(retire).toHaveBeenCalledOnce();
      expect(synchronize).toHaveBeenCalledTimes(2);
      expect(load).toHaveBeenCalledTimes(failure === 'load' ? 3 : 2);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );

  test('recovers an updated snapshot after a post-commit load failure without reapplying the Role change', async () => {
    const user = userEvent.setup();
    const initial = createAsset({
      id: 'image',
      name: 'Forest',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
    });
    const updated = createAsset({ ...initial, role: 'Hero' });
    const snapshot = (assets: readonly (typeof initial)[]) => ({
      workflows: [],
      assets,
      settings: defaultSettings,
    });
    const load = vi
      .fn()
      .mockResolvedValueOnce(snapshot([initial]))
      .mockRejectedValueOnce(new Error('Storage reload failed.'))
      .mockResolvedValueOnce(snapshot([updated]));
    const apply = vi.fn(() => Promise.resolve());
    const synchronize = vi.fn(() => Promise.resolve());
    const deps = dependencies({
      load,
      applyAssetRoleChange: apply,
      synchronizeAssetRoleChange: synchronize,
      inspectAssetRoleChange: vi
        .fn()
        .mockResolvedValueOnce({
          target: initial,
          role: createAssetRole('Hero'),
          action: 'create',
          currentOwner: null,
          affectedWorkflowCount: 0,
          expectedKinds: [],
        })
        .mockResolvedValueOnce({
          target: updated,
          role: createAssetRole('Hero'),
          action: 'unchanged',
          currentOwner: updated,
          affectedWorkflowCount: 0,
          expectedKinds: [],
        }),
    });
    render(<WorkflowStudio dependencies={deps} />);
    await user.click(await screen.findByRole('tab', { name: 'Assets' }));
    await user.click(
      screen.getByRole('button', { name: 'Manage role for Forest' }),
    );
    await user.type(screen.getByRole('textbox', { name: 'Role' }), 'Hero');
    await user.click(screen.getByRole('button', { name: 'Review role' }));
    await user.click(screen.getByRole('button', { name: 'Assign role' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Storage reload failed.',
    );
    await user.click(screen.getByRole('button', { name: 'Review role' }));
    await user.click(screen.getByRole('button', { name: 'Retry sync' }));

    expect(apply).toHaveBeenCalledOnce();
    expect(synchronize).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledTimes(3);
    expect(
      screen.getByRole('listitem', { name: 'Image: Forest' }),
    ).toHaveTextContent('Hero');
  });

  test('forwards an approved Role change and reloads the catalog once', async () => {
    const user = userEvent.setup();
    const load = vi.fn(() =>
      Promise.resolve({
        workflows: [],
        assets: [asset],
        settings: defaultSettings,
      }),
    );
    const applyAssetRoleChange = vi.fn(() => Promise.resolve());
    const asset = createAsset({
      id: 'image',
      name: 'Forest',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 1,
      createdAt: 1,
    });
    const preview = {
      target: asset,
      role: createAssetRole('Hero'),
      action: 'create' as const,
      currentOwner: null,
      affectedWorkflowCount: 0,
      expectedKinds: [],
    };
    const deps = dependencies({
      load,
      inspectAssetRoleChange: vi.fn(() => Promise.resolve(preview)),
      applyAssetRoleChange,
    });
    render(<WorkflowStudio dependencies={deps} />);
    await user.click(await screen.findByRole('tab', { name: 'Assets' }));
    await user.click(
      screen.getByRole('button', { name: 'Manage role for Forest' }),
    );
    await user.type(screen.getByLabelText('Role'), 'Hero');
    await user.click(screen.getByRole('button', { name: 'Review role' }));
    await user.click(
      await screen.findByRole('button', { name: 'Assign role' }),
    );

    expect(applyAssetRoleChange).toHaveBeenCalledWith(preview);
    expect(load).toHaveBeenCalledTimes(2);
  });

  test('does not recreate a playing audio preview after importing an image', async () => {
    const user = userEvent.setup();
    const audio = createAsset({
      id: 'audio-1',
      name: 'Rain',
      kind: 'audio',
      mimeType: 'audio/mpeg',
      byteSize: 5,
      createdAt: 1,
    });
    const image = createAsset({
      id: 'image-1',
      name: 'Forest',
      kind: 'image',
      mimeType: 'image/png',
      byteSize: 5,
      createdAt: 2,
    });
    let assets = [audio];
    const deps = dependencies({
      load: vi.fn(() =>
        Promise.resolve({ workflows: [], assets, settings: defaultSettings }),
      ),
      loadAssetBlob: vi.fn(() => Promise.resolve(new Blob(['audio']))),
      createObjectUrl: vi.fn(() => 'blob:rain'),
      revokeObjectUrl: vi.fn(),
      importAsset: vi.fn(() => {
        assets = [audio, image];
        return Promise.resolve(image);
      }),
    });
    render(<WorkflowStudio dependencies={deps} />);
    await user.click(await screen.findByRole('tab', { name: 'Assets' }));
    const playing = await screen.findByLabelText('Preview Rain');
    (playing as HTMLAudioElement).currentTime = 7;

    await user.upload(
      screen.getByLabelText('Add local image or audio'),
      new File(['image'], 'forest.png', { type: 'image/png' }),
    );
    await screen.findByRole('img', { name: 'Preview of Forest' });

    expect(screen.getByLabelText('Preview Rain')).toBe(playing);
    expect((playing as HTMLAudioElement).currentTime).toBe(7);
    expect(deps.loadAssetBlob).toHaveBeenCalledTimes(2);
    expect(deps.createObjectUrl).toHaveBeenCalledTimes(2);
    expect(deps.revokeObjectUrl).not.toHaveBeenCalled();
  });

  test('composes Workflow thumbnails and revokes their object URLs when rows disappear', async () => {
    const user = userEvent.setup();
    const workflow = createWorkflow({
      id: 'preview-workflow',
      name: 'Forest focus',
      phases: [
        {
          type: 'focus',
          durationSeconds: 60,
          environment: {
            backgroundAsset: { type: 'direct', assetId: imageAsset.id },
          },
        },
      ],
    });
    const revokeObjectUrl = vi.fn();
    const deps = dependencies({
      load: () =>
        Promise.resolve({
          workflows: [workflow],
          assets: [imageAsset],
          settings: defaultSettings,
        }),
      loadAssetBlob: vi.fn(() => Promise.resolve(new Blob(['image']))),
      createObjectUrl: vi.fn(() => 'blob:workflow-preview'),
      revokeObjectUrl,
    });

    render(<WorkflowStudio dependencies={deps} />);
    await user.click(await screen.findByRole('tab', { name: 'Workflows' }));
    expect(
      await screen.findByRole('img', { name: 'Preview of Image' }),
    ).toHaveAttribute('src', 'blob:workflow-preview');

    await user.type(
      screen.getByRole('searchbox', { name: 'Search workflows' }),
      'missing',
    );

    await waitFor(() => {
      expect(revokeObjectUrl).toHaveBeenCalledWith('blob:workflow-preview');
    });
  });

  test('shows theme and motion changes received from another document', async () => {
    const user = userEvent.setup();
    const deps = dependencies();
    const preferences = deps.preferences as ReturnType<
      typeof createTestDocumentPreferences
    >;
    render(<WorkflowStudio dependencies={deps} />);
    await user.click(await screen.findByRole('tab', { name: 'Settings' }));
    expect(screen.getAllByRole('radio', { name: 'System' })[0]).toBeChecked();
    act(() => {
      preferences.setSnapshot({
        ...preferences.getSnapshot(),
        theme: 'dark',
        reducedMotion: 'reduce',
        effectiveReducedMotion: true,
      });
    });
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Reduce motion' })).toBeChecked();
  });

  test('provides a keyboard-operable three-tab workspace', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WorkflowStudio dependencies={dependencies()} />,
    );

    const workflowsTab = await screen.findByRole('tab', { name: 'Workflows' });
    expect(
      screen.getByRole('tablist', { name: 'Configuration' }),
    ).toHaveAttribute('aria-orientation', 'vertical');
    expect(workflowsTab).toHaveAttribute('aria-selected', 'true');
    expect(workflowsTab).toHaveAttribute('data-state', 'active');
    expect(screen.getByRole('tabpanel', { name: 'Workflows' })).toBeVisible();
    for (const tab of screen.getAllByRole('tab')) {
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).not.toBeNull();
      const panel = document.getElementById(panelId ?? '');
      expect(panel).toHaveAttribute('role', 'tabpanel');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
    }

    workflowsTab.focus();
    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tabpanel', { name: 'Assets' })).toBeVisible();
    const workflowsPanel = document.getElementById(
      workflowsTab.getAttribute('aria-controls') ?? '',
    );
    expect(workflowsPanel).toHaveAttribute('data-state', 'inactive');
    expect(workflowsPanel).toHaveAttribute('hidden');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Settings' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(workflowsTab).toHaveFocus();
    expect(container.querySelector('.brand-logo')).toHaveAttribute(
      'src',
      '/brand/locusora-mark.svg',
    );
  });

  test('uses horizontal arrows for the narrow tablist', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        media: '(max-width: 52rem)',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    const { unmount } = render(
      <WorkflowStudio dependencies={dependencies()} />,
    );

    const workflowsTab = await screen.findByRole('tab', { name: 'Workflows' });
    expect(
      screen.getByRole('tablist', { name: 'Configuration' }),
    ).toHaveAttribute('aria-orientation', 'horizontal');
    workflowsTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveFocus();

    unmount();
    vi.unstubAllGlobals();
  });

  test('activates the Settings tab by click', async () => {
    const user = userEvent.setup();
    render(<WorkflowStudio dependencies={dependencies()} />);

    await user.click(await screen.findByRole('tab', { name: 'Settings' }));
    expect(screen.getByRole('tabpanel', { name: 'Settings' })).toBeVisible();
  });

  test('falls back to the first Workflow when the saved selection is unavailable', async () => {
    const user = userEvent.setup();
    const first = createWorkflow({
      id: 'first-workflow',
      name: 'First',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const unavailable = createWorkflow({
      id: 'unavailable-workflow',
      name: 'Unavailable',
      phases: [{ type: 'focus', durationSeconds: 60, environment: {} }],
    });
    const deps = dependencies({
      load: () =>
        Promise.resolve({
          workflows: [first],
          assets: [],
          settings: {
            ...defaultSettings,
            lastSelectedWorkflowId: unavailable.id,
          },
        }),
    });

    render(<WorkflowStudio dependencies={deps} />);

    expect(await screen.findByLabelText('Workflow name')).toHaveValue('First');
    await user.click(screen.getByRole('tab', { name: 'Workflows' }));
    expect(
      screen.getByRole('button', { name: 'Open First' }).closest('li'),
    ).toHaveAttribute('aria-current', 'true');
  });

  test('keeps the editor mounted long enough to announce a successful save', async () => {
    const user = userEvent.setup();
    let workflows: readonly Workflow[] = [];
    let finishReload: (() => void) | undefined;
    const load = vi
      .fn(() =>
        Promise.resolve({ workflows, assets: [], settings: defaultSettings }),
      )
      .mockImplementationOnce(() =>
        Promise.resolve({ workflows, assets: [], settings: defaultSettings }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishReload = () => {
              resolve({ workflows, assets: [], settings: defaultSettings });
            };
          }),
      );
    const deps = dependencies({
      load,
      saveWorkflow: vi.fn((input: CreateWorkflowInput) => {
        workflows = [createWorkflow(input)];
        return Promise.resolve();
      }),
    });
    render(<WorkflowStudio dependencies={deps} />);

    await user.click(
      await screen.findByRole('button', { name: 'Create workflow' }),
    );
    await user.click(screen.getByRole('button', { name: 'Detailed setup' }));
    await user.clear(screen.getByLabelText('Workflow name'));
    await user.type(screen.getByLabelText('Workflow name'), 'Deep work');
    await user.click(screen.getByRole('button', { name: 'Save workflow' }));
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
    finishReload?.();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Workflow saved',
    );
  });

  test('announces loading failures', async () => {
    const broken = dependencies({
      load: vi.fn(() => Promise.reject(new Error('Database unavailable.'))),
    });
    render(<WorkflowStudio dependencies={broken} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database unavailable.',
    );
  });
});
