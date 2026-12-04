import * as Tabs from '@radix-ui/react-tabs';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

import {
  type Asset,
  type AssetId,
  type AssetKind,
  type AssetRetirementChoice,
  type AssetRetirementPreview,
  type ImportAssetInput,
  type AssetRoleChangePreview,
  createAssetId,
} from '@/features/assets';
import { AssetLibrary, AssetPreview } from '@/features/assets/studio';
import type { Settings } from '@/features/settings';
import { SettingsPage } from '@/features/settings/studio';
import { Button, Dialog, Icon, type IconName } from '@/shared';
import type { DocumentPreferences } from '@/app/document-preferences/DocumentPreferences';
import { useDocumentPreferences } from '@/app/document-preferences/useDocumentPreferences';
import {
  createWorkflowId,
  materializeQuickWorkflowAsDetailed,
  type CreateWorkflowInput,
  type CreateQuickWorkflowInput,
  type DetailedWorkflow,
  type Workflow,
  type WorkflowId,
} from '@/features/workflow';
import {
  QuickWorkflowEditor,
  WorkflowEditor,
  WorkflowEditorChromeModeTarget,
  WorkflowEditorChromeIdentityTarget,
  WorkflowEditorChromeProvider,
  WorkflowEditorChromeStatusTarget,
  WorkflowEditorChromeTarget,
  WorkflowLibrary,
  type AssetReferenceTransform,
} from '@/features/workflow/studio';

import { WorkflowStudioShell } from './WorkflowStudioShell';
import { createAssetUsageSummaries } from './createAssetUsageSummaries';
import { resolveWorkflowPreviewAsset } from './resolveWorkflowPreviewAsset';

export type WorkflowStudioSnapshot = Readonly<{
  workflows: readonly Workflow[];
  assets: readonly Asset[];
  settings: Settings;
}>;

export type WorkflowStudioDependencies = Readonly<{
  preferences: DocumentPreferences;
  load(): Promise<WorkflowStudioSnapshot>;
  saveWorkflow(input: CreateWorkflowInput): Promise<void>;
  convertQuickWorkflow(
    input: CreateQuickWorkflowInput,
    keepQuickCopy: boolean,
  ): Promise<void>;
  synchronizeWorkflowConversion(): Promise<void>;
  duplicateWorkflow(id: WorkflowId): Promise<void>;
  deleteWorkflow(id: WorkflowId): Promise<void>;
  reorderWorkflows(ids: readonly WorkflowId[]): Promise<void>;
  importAsset(file: File, kind: AssetKind): Promise<Asset>;
  synchronizeAssetImport(): Promise<void>;
  inspectAssetRetirement(id: AssetId): Promise<AssetRetirementPreview>;
  retireAsset(
    preview: AssetRetirementPreview,
    choice: AssetRetirementChoice,
  ): Promise<void>;
  synchronizeAssetRetirement(): Promise<void>;
  createAssetRetirementUploadInput(
    file: File,
    kind: AssetKind,
  ): ImportAssetInput;
  inspectAssetRoleChange(
    id: AssetId,
    value: string,
  ): Promise<AssetRoleChangePreview>;
  applyAssetRoleChange(preview: AssetRoleChangePreview): Promise<void>;
  synchronizeAssetRoleChange(): Promise<void>;
  loadAssetBlob: (id: AssetId) => Promise<Blob | null>;
  createObjectUrl: (blob: Blob) => string;
  revokeObjectUrl: (url: string) => void;
  updateSettings(settings: Settings): Promise<void>;
  exportSettings(): Promise<void>;
  importSettings(file: File): Promise<void>;
  exportWorkflow(id: WorkflowId | undefined): Promise<void>;
  importWorkflow(file: File): Promise<void>;
  createId(): string;
}>;

type Tab = 'workflows' | 'assets' | 'settings';
const tabs: readonly Tab[] = ['workflows', 'assets', 'settings'];

function tabLabel(tab: Tab): string {
  return tab.charAt(0).toUpperCase() + tab.slice(1);
}

function tabIcon(tab: Tab): IconName {
  if (tab === 'workflows') return 'workflowStudio';
  if (tab === 'assets') return 'image';
  return 'settings';
}

function roleReferenceTransform(
  preview: AssetRoleChangePreview,
): AssetReferenceTransform | undefined {
  return preview.action === 'rename' && preview.target.role !== undefined
    ? {
        type: 'rename-role',
        from: preview.target.role,
        to: preview.role,
      }
    : undefined;
}

function retirementReferenceTransform(
  preview: AssetRetirementPreview,
  choice: AssetRetirementChoice,
): AssetReferenceTransform {
  return {
    type: 'retire-direct',
    from: preview.asset.id,
    ...(choice.type === 'existing'
      ? { to: choice.assetId }
      : choice.type === 'upload'
        ? { to: createAssetId(choice.input.id) }
        : preview.asset.role === undefined
          ? {}
          : { role: preview.asset.role }),
  };
}

export function WorkflowStudio({
  dependencies,
  onNavigateToFocus,
}: Readonly<{
  dependencies: WorkflowStudioDependencies;
  onNavigateToFocus(): void | Promise<void>;
}>) {
  const documentPreferences = useDocumentPreferences(dependencies.preferences);
  const [snapshot, setSnapshot] = useState<WorkflowStudioSnapshot | null>(null);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<
    WorkflowId | undefined
  >();
  const [newWorkflowId, setNewWorkflowId] = useState<string | null>(null);
  const [newWorkflowMode, setNewWorkflowMode] =
    useState<Workflow['mode']>('detailed');
  const [newDetailedWorkflow, setNewDetailedWorkflow] =
    useState<DetailedWorkflow | null>(null);
  const [workflowLibraryOpen, setWorkflowLibraryOpen] = useState(true);
  const [assetReferenceTransform, setAssetReferenceTransform] = useState<
    AssetReferenceTransform | undefined
  >(undefined);
  const [quickDirty, setQuickDirty] = useState(false);
  const [detailedDirty, setDetailedDirty] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<
    (() => void) | null
  >(null);
  const [activeTab, setActiveTab] = useState<Tab>('workflows');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState(false);
  const [navigatingToFocus, setNavigatingToFocus] = useState(false);
  const [workflowSwitcherOpen, setWorkflowSwitcherOpen] = useState(false);
  const [workflowSearch, setWorkflowSearch] = useState('');
  const duplicatePending = useRef(false);
  const focusNavigationPending = useRef(false);
  const workflowSwitcherRef = useRef<HTMLDivElement>(null);
  const workflowSwitcherMenuRef = useRef<HTMLDivElement>(null);
  const pendingNavigationFocus = useRef<(() => void) | null>(null);
  const tabRefs = useRef(new Map<Tab, HTMLButtonElement>());
  const pendingRoleTransform = useRef<AssetReferenceTransform | undefined>(
    undefined,
  );
  const pendingRetirementTransform = useRef<
    AssetReferenceTransform | undefined
  >(undefined);

  async function load(
    preferredId?: WorkflowId,
  ): Promise<WorkflowStudioSnapshot> {
    const loaded = await dependencies.load();
    setSnapshot(loaded);
    const selected =
      preferredId ??
      loaded.settings.lastSelectedWorkflowId ??
      loaded.workflows[0]?.id;
    const nextSelected =
      selected !== undefined &&
      loaded.workflows.some(({ id }) => id === selected)
        ? selected
        : loaded.workflows[0]?.id;
    setSelectedWorkflowId(nextSelected);
    if (nextSelected === undefined) setWorkflowLibraryOpen(true);
    return loaded;
  }

  async function reloadSnapshot(): Promise<void> {
    setSnapshot(await dependencies.load());
  }

  async function duplicateSelectedWorkflow(): Promise<void> {
    if (selectedWorkflow === undefined || duplicatePending.current) return;
    duplicatePending.current = true;
    setDuplicating(true);
    try {
      setOperationError(null);
      await dependencies.duplicateWorkflow(selectedWorkflow.id);
      await load(selectedWorkflow.id);
    } catch (cause: unknown) {
      setOperationError(
        cause instanceof Error ? cause.message : 'Workflow duplication failed.',
      );
    } finally {
      duplicatePending.current = false;
      setDuplicating(false);
    }
  }

  async function navigateToFocus(): Promise<void> {
    if (focusNavigationPending.current) return;
    focusNavigationPending.current = true;
    setNavigatingToFocus(true);
    try {
      setOperationError(null);
      await onNavigateToFocus();
    } catch (cause: unknown) {
      setOperationError(
        cause instanceof Error ? cause.message : 'Focus navigation failed.',
      );
    } finally {
      focusNavigationPending.current = false;
      setNavigatingToFocus(false);
    }
  }

  useEffect(() => {
    let active = true;
    void dependencies.load().then(
      (loaded) => {
        if (!active) return;
        setSnapshot(loaded);
        const preferred = loaded.settings.lastSelectedWorkflowId;
        const nextSelected =
          preferred !== undefined &&
          loaded.workflows.some(({ id }) => id === preferred)
            ? preferred
            : loaded.workflows[0]?.id;
        setSelectedWorkflowId(nextSelected);
        setWorkflowLibraryOpen(nextSelected === undefined);
      },
      (cause: unknown) => {
        if (active) {
          setLoadError(
            cause instanceof Error ? cause.message : 'Loading failed.',
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [dependencies]);

  useEffect(() => {
    if (!quickDirty && !detailedDirty) return undefined;
    const preventExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', preventExit);
    return () => {
      window.removeEventListener('beforeunload', preventExit);
    };
  }, [detailedDirty, quickDirty]);

  useEffect(() => {
    if (!workflowSwitcherOpen) return undefined;
    const pointer = (event: PointerEvent) => {
      if (
        !workflowSwitcherRef.current?.contains(event.target as Node) &&
        !workflowSwitcherMenuRef.current?.contains(event.target as Node)
      ) {
        setWorkflowSwitcherOpen(false);
      }
    };
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setWorkflowSwitcherOpen(false);
      workflowSwitcherRef.current
        ?.querySelector<HTMLButtonElement>('[aria-label="Switch workflow"]')
        ?.focus();
    };
    document.addEventListener('pointerdown', pointer);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', pointer);
      document.removeEventListener('keydown', key);
    };
  }, [workflowSwitcherOpen]);

  function navigate(action: () => void, restoreFocus?: () => void): void {
    if (quickDirty || detailedDirty) {
      pendingNavigationFocus.current = restoreFocus ?? null;
      setPendingNavigation(() => action);
      return;
    }
    action();
  }

  function focusWorkflowSwitcher(): void {
    queueMicrotask(() => {
      workflowSwitcherRef.current
        ?.querySelector<HTMLButtonElement>('[aria-label="Switch workflow"]')
        ?.focus();
    });
  }

  function restorePendingNavigationFocus(): void {
    const restoreFocus = pendingNavigationFocus.current;
    pendingNavigationFocus.current = null;
    queueMicrotask(() => restoreFocus?.());
  }

  function selectTab(tab: Tab): void {
    navigate(
      () => {
        setQuickDirty(false);
        setDetailedDirty(false);
        setActiveTab(tab);
        if (tab === 'workflows' && activeTab === 'workflows') {
          setWorkflowLibraryOpen(true);
        }
        queueMicrotask(() => tabRefs.current.get(tab)?.focus());
      },
      () => tabRefs.current.get(activeTab)?.focus(),
    );
  }

  function handleWorkflowMenuKey(event: KeyboardEvent<HTMLDivElement>): void {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]:not(:disabled)',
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
  }

  const assetUsageSummaries = useMemo(
    () =>
      snapshot === null
        ? new Map()
        : createAssetUsageSummaries(snapshot.workflows, snapshot.assets),
    [snapshot],
  );

  if (loadError !== null) {
    return (
      <p className="app-message feedback feedback--error" role="alert">
        {loadError}
      </p>
    );
  }
  if (snapshot === null) {
    return (
      <p className="app-message" role="status">
        Loading Locusora…
      </p>
    );
  }

  const selectedWorkflow = snapshot.workflows.find(
    ({ id }) => id === selectedWorkflowId,
  );
  const studioContext =
    activeTab === 'assets'
      ? { title: 'Asset Library', detail: 'Manage local images and audio.' }
      : activeTab === 'settings'
        ? {
            title: 'Application settings',
            detail: 'Appearance, audio, controls and data.',
          }
        : workflowLibraryOpen
          ? {
              title: 'Workflow Library',
              detail: 'Choose or shape your next focus ritual.',
            }
          : selectedWorkflow !== undefined
            ? {
                title: selectedWorkflow.name,
                detail:
                  selectedWorkflow.mode === 'quick'
                    ? 'Quick setup'
                    : 'Detailed setup',
              }
            : {
                title: 'New workflow',
                detail:
                  newWorkflowMode === 'quick'
                    ? 'Quick setup'
                    : 'Detailed setup',
              };
  const editorContext = activeTab === 'workflows' && !workflowLibraryOpen;
  const managementHeading =
    activeTab === 'assets'
      ? { title: 'Asset Library', detail: 'Manage local images and audio.' }
      : activeTab === 'settings'
        ? { title: 'Settings', detail: 'Appearance, audio, controls and data.' }
        : {
            title: 'Workflows',
            detail: 'Choose or shape your next focus ritual.',
          };

  return (
    <WorkflowEditorChromeProvider>
      <WorkflowStudioShell
        value={activeTab}
        onValueChange={(value) => {
          selectTab(value as Tab);
        }}
        workflowCount={snapshot.workflows.length}
        assetCount={snapshot.assets.length}
        railContext={
          editorContext ? (
            <div className="workflow-switcher" ref={workflowSwitcherRef}>
              <Button
                className="workflow-studio-shell__workflow-switcher"
                variant="secondary"
                aria-label="Switch workflow"
                aria-haspopup="menu"
                aria-expanded={workflowSwitcherOpen}
                onClick={() => {
                  setWorkflowSwitcherOpen((value) => !value);
                }}
              >
                <span>
                  <strong>{studioContext.title}</strong>
                  <small>Switch workflow</small>
                </span>
                <Icon name="arrowDown" size={16} />
              </Button>
              {workflowSwitcherOpen
                ? createPortal(
                    <div
                      aria-label="Choose workflow"
                      className="workflow-switcher__menu workflow-switcher__menu--portal"
                      ref={workflowSwitcherMenuRef}
                      role="menu"
                      style={{
                        left:
                          workflowSwitcherRef.current?.getBoundingClientRect()
                            .left ?? 0,
                        top:
                          workflowSwitcherRef.current?.getBoundingClientRect()
                            .bottom ?? 0,
                      }}
                      onKeyDown={handleWorkflowMenuKey}
                    >
                      <label className="workflow-switcher__search">
                        <span className="visually-hidden">
                          Search workflows
                        </span>
                        <Icon name="search" size={16} />
                        <input
                          autoFocus
                          placeholder="Search workflows"
                          value={workflowSearch}
                          onChange={(event) => {
                            setWorkflowSearch(event.target.value);
                          }}
                        />
                      </label>
                      {(['quick', 'detailed'] as const).map((mode) => {
                        const values = snapshot.workflows.filter(
                          (workflow) =>
                            workflow.mode === mode &&
                            workflow.name
                              .toLocaleLowerCase()
                              .includes(
                                workflowSearch.trim().toLocaleLowerCase(),
                              ),
                        );
                        return values.length === 0 ? null : (
                          <div className="workflow-switcher__group" key={mode}>
                            <p>
                              {mode === 'quick'
                                ? 'Quick setup'
                                : 'Detailed setup'}
                            </p>
                            {values.map((workflow) => (
                              <button
                                type="button"
                                role="menuitemradio"
                                aria-checked={
                                  workflow.id === selectedWorkflowId
                                }
                                key={workflow.id}
                                onClick={() => {
                                  setWorkflowSwitcherOpen(false);
                                  navigate(() => {
                                    setQuickDirty(false);
                                    setDetailedDirty(false);
                                    setNewWorkflowId(null);
                                    setSelectedWorkflowId(workflow.id);
                                    focusWorkflowSwitcher();
                                  }, focusWorkflowSwitcher);
                                }}
                              >
                                <span>{workflow.name}</span>
                                {workflow.id === selectedWorkflowId ? (
                                  <Icon name="check" size={15} />
                                ) : null}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </div>,
                    document.body,
                  )
                : null}
            </div>
          ) : null
        }
        topBar={
          <>
            {editorContext ? (
              <div className="workflow-studio-shell__context workflow-studio-shell__context--editor">
                <span className="workflow-studio-shell__eyebrow">
                  Workflow Studio
                </span>
                <div className="workflow-studio-shell__editor-identity">
                  <h1>{studioContext.title}</h1>
                  <WorkflowEditorChromeIdentityTarget />
                </div>
                <WorkflowEditorChromeModeTarget />
              </div>
            ) : null}
            <div className="workflow-studio-shell__top-bar-controls">
              {editorContext ? (
                <>
                  <WorkflowEditorChromeStatusTarget />
                  {selectedWorkflow === undefined ? null : (
                    <Button
                      variant="secondary"
                      pending={duplicating}
                      pendingLabel="Duplicating…"
                      onClick={() => {
                        void duplicateSelectedWorkflow();
                      }}
                    >
                      <Icon name="duplicate" size={18} />
                      Duplicate workflow
                    </Button>
                  )}
                  <WorkflowEditorChromeTarget />
                </>
              ) : (
                <p className="workflow-studio-shell__storage-status">
                  <Icon name="stored" size={18} />
                  Stored locally
                </p>
              )}
              <Button
                variant="quiet"
                pending={navigatingToFocus}
                pendingLabel="Opening Focus…"
                onClick={() => {
                  void navigateToFocus();
                }}
              >
                Focus
                <Icon name="enter" size={18} />
              </Button>
            </div>
          </>
        }
        navigation={(_orientation, counts) => (
          <Tabs.List
            className="tabs workflow-studio-shell__tabs"
            aria-label="Configuration"
          >
            {tabs.map((tab) => {
              const label = tabLabel(tab);
              return (
                <Tabs.Trigger
                  key={tab}
                  value={tab}
                  ref={(node) => {
                    if (node === null) tabRefs.current.delete(tab);
                    else tabRefs.current.set(tab, node);
                  }}
                  id={`tab-${tab}`}
                  className="tab"
                  aria-label={label}
                  onPointerDown={(event) => {
                    if (
                      tab !== 'workflows' ||
                      activeTab !== 'workflows' ||
                      event.button !== 0 ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.altKey ||
                      event.shiftKey
                    ) {
                      return;
                    }
                    selectTab(tab);
                  }}
                  onKeyDown={(event) => {
                    if (
                      tab === 'workflows' &&
                      activeTab === 'workflows' &&
                      (event.key === 'Enter' || event.key === ' ')
                    ) {
                      event.preventDefault();
                      selectTab(tab);
                    }
                  }}
                >
                  <Icon name={tabIcon(tab)} size={18} />
                  <span className="workflow-studio-shell__tab-label">
                    {label}
                  </span>
                  {tab === 'settings' ? null : (
                    <span
                      className="workflow-studio-shell__count"
                      aria-hidden="true"
                    >
                      {tab === 'workflows'
                        ? counts.workflowCount
                        : counts.assetCount}
                    </span>
                  )}
                </Tabs.Trigger>
              );
            })}
          </Tabs.List>
        )}
      >
        {operationError === null ? null : (
          <p className="feedback feedback--error" role="alert">
            {operationError}
          </p>
        )}
        {editorContext ||
        (activeTab === 'workflows' && workflowLibraryOpen) ? null : (
          <header className="workflow-studio-shell__page-header">
            <h1>{managementHeading.title}</h1>
            <p>{managementHeading.detail}</p>
          </header>
        )}
        <Tabs.Content
          value="workflows"
          forceMount
          asChild
          id="panel-workflows"
          aria-labelledby="tab-workflows"
          hidden={activeTab !== 'workflows'}
        >
          <section className="tab-panel">
            <div className="workflow-workspace">
              <aside
                className="workflow-workspace__library"
                hidden={!workflowLibraryOpen}
              >
                <WorkflowLibrary
                  workflows={snapshot.workflows}
                  {...(selectedWorkflowId === undefined
                    ? {}
                    : { selectedWorkflowId })}
                  onCreate={(mode) => {
                    navigate(() => {
                      setQuickDirty(false);
                      setNewWorkflowId(dependencies.createId());
                      setNewWorkflowMode(mode);
                      setNewDetailedWorkflow(null);
                      setSelectedWorkflowId(undefined);
                      setWorkflowLibraryOpen(false);
                    });
                    return Promise.resolve();
                  }}
                  onOpen={(id) => {
                    navigate(() => {
                      setQuickDirty(false);
                      setNewWorkflowId(null);
                      setSelectedWorkflowId(id);
                      setWorkflowLibraryOpen(false);
                    });
                  }}
                  onDuplicate={async (id) => {
                    await dependencies.duplicateWorkflow(id);
                    await load(id);
                  }}
                  onDelete={async (id) => {
                    await dependencies.deleteWorkflow(id);
                    setNewWorkflowId(null);
                    await load();
                  }}
                  onReorder={async (ids) => {
                    await dependencies.reorderWorkflows(ids);
                    await load(selectedWorkflowId);
                  }}
                  onExport={(id) => dependencies.exportWorkflow(id)}
                  onImport={async (file) => {
                    await dependencies.importWorkflow(file);
                    await reloadSnapshot();
                  }}
                  renderThumbnail={(workflow) => {
                    const asset = resolveWorkflowPreviewAsset(
                      workflow,
                      snapshot.assets,
                    );
                    return asset === undefined ? undefined : (
                      <AssetPreview
                        asset={asset}
                        loadBlob={dependencies.loadAssetBlob}
                        createObjectUrl={dependencies.createObjectUrl}
                        revokeObjectUrl={dependencies.revokeObjectUrl}
                      />
                    );
                  }}
                />
              </aside>
              <div
                className="workflow-workspace__editor"
                hidden={workflowLibraryOpen}
              >
                {selectedWorkflow === undefined && newWorkflowId === null ? (
                  <div className="workspace-prompt">
                    <h2>Select or create a Workflow.</h2>
                    <p>The editor will open here without leaving this page.</p>
                  </div>
                ) : selectedWorkflow?.mode === 'quick' ||
                  (selectedWorkflow === undefined &&
                    newWorkflowMode === 'quick') ? (
                  <QuickWorkflowEditor
                    key={selectedWorkflow?.id ?? newWorkflowId ?? 'new'}
                    workflowId={
                      selectedWorkflow?.id ??
                      newWorkflowId ??
                      dependencies.createId()
                    }
                    assets={snapshot.assets}
                    loadAssetBlob={dependencies.loadAssetBlob}
                    createObjectUrl={dependencies.createObjectUrl}
                    revokeObjectUrl={dependencies.revokeObjectUrl}
                    onDirtyChange={setQuickDirty}
                    {...(selectedWorkflow?.mode === 'quick'
                      ? { workflow: selectedWorkflow }
                      : {})}
                    {...(selectedWorkflow === undefined
                      ? {
                          onConvertNew: (input: CreateQuickWorkflowInput) => {
                            setNewDetailedWorkflow(
                              materializeQuickWorkflowAsDetailed(input),
                            );
                            setQuickDirty(false);
                            setNewWorkflowMode('detailed');
                          },
                        }
                      : {})}
                    {...(selectedWorkflow?.mode !== 'quick'
                      ? {}
                      : {
                          onConvert: (input, keepQuickCopy) =>
                            dependencies.convertQuickWorkflow(
                              input,
                              keepQuickCopy,
                            ),
                          onSynchronizeConversion: async () => {
                            await dependencies.synchronizeWorkflowConversion();
                            await load(selectedWorkflow.id);
                            setQuickDirty(false);
                          },
                        })}
                    onUploadAsset={async (file, kind) => {
                      const asset = await dependencies.importAsset(file, kind);
                      setSnapshot((current) =>
                        current === null
                          ? current
                          : {
                              ...current,
                              assets: [
                                ...current.assets.filter(
                                  ({ id }) => id !== asset.id,
                                ),
                                asset,
                              ],
                            },
                      );
                      return asset;
                    }}
                    onSynchronizeAssetUpload={async () => {
                      await dependencies.synchronizeAssetImport();
                      await reloadSnapshot();
                    }}
                    onSave={async (input) => {
                      await dependencies.saveWorkflow(input);
                      const id = createWorkflowId(input.id);
                      if (newWorkflowId !== null) {
                        const loaded = await dependencies.load();
                        const ids = loaded.workflows.map(
                          ({ id: value }) => value,
                        );
                        const currentIndex = ids.indexOf(id);
                        const firstModeIndex = loaded.workflows.findIndex(
                          (workflow) =>
                            workflow.id !== id && workflow.mode === input.mode,
                        );
                        if (
                          currentIndex >= 0 &&
                          firstModeIndex >= 0 &&
                          currentIndex !== firstModeIndex
                        ) {
                          ids.splice(currentIndex, 1);
                          ids.splice(firstModeIndex, 0, id);
                          await dependencies.reorderWorkflows(ids);
                        }
                      }
                      await load(id);
                      setNewWorkflowId(null);
                    }}
                  />
                ) : (
                  <WorkflowEditor
                    key={selectedWorkflow?.id ?? newWorkflowId ?? 'new'}
                    workflowId={
                      selectedWorkflow?.id ??
                      newWorkflowId ??
                      dependencies.createId()
                    }
                    assets={snapshot.assets}
                    initiallyDirty={
                      selectedWorkflow === undefined &&
                      newDetailedWorkflow !== null
                    }
                    loadAssetBlob={dependencies.loadAssetBlob}
                    createObjectUrl={dependencies.createObjectUrl}
                    revokeObjectUrl={dependencies.revokeObjectUrl}
                    onDirtyChange={setDetailedDirty}
                    {...(selectedWorkflow === undefined
                      ? {
                          onSwitchNewMode: () => {
                            const switchMode = () => {
                              setDetailedDirty(false);
                              setNewDetailedWorkflow(null);
                              setNewWorkflowMode('quick');
                            };
                            if (detailedDirty) {
                              setPendingNavigation(() => switchMode);
                            } else {
                              switchMode();
                            }
                          },
                        }
                      : {})}
                    onUploadAsset={async (file, kind) => {
                      const asset = await dependencies.importAsset(file, kind);
                      setSnapshot((current) =>
                        current === null
                          ? current
                          : {
                              ...current,
                              assets: [
                                ...current.assets.filter(
                                  ({ id }) => id !== asset.id,
                                ),
                                asset,
                              ],
                            },
                      );
                      return asset;
                    }}
                    onSynchronizeAssetUpload={async () => {
                      await dependencies.synchronizeAssetImport();
                      await reloadSnapshot();
                    }}
                    {...(selectedWorkflow === undefined
                      ? newDetailedWorkflow === null
                        ? {}
                        : { workflow: newDetailedWorkflow }
                      : { workflow: selectedWorkflow })}
                    {...(assetReferenceTransform === undefined
                      ? {}
                      : { assetReferenceTransform })}
                    onSave={async (input) => {
                      await dependencies.saveWorkflow(input);
                      const id = createWorkflowId(input.id);
                      if (newWorkflowId !== null) {
                        const loaded = await dependencies.load();
                        const ids = loaded.workflows.map(
                          ({ id: value }) => value,
                        );
                        const currentIndex = ids.indexOf(id);
                        const firstModeIndex = loaded.workflows.findIndex(
                          (workflow) =>
                            workflow.id !== id && workflow.mode === 'detailed',
                        );
                        if (
                          currentIndex >= 0 &&
                          firstModeIndex >= 0 &&
                          currentIndex !== firstModeIndex
                        ) {
                          ids.splice(currentIndex, 1);
                          ids.splice(firstModeIndex, 0, id);
                          await dependencies.reorderWorkflows(ids);
                        }
                      }
                      await load(id);
                      setNewWorkflowId(null);
                      setNewDetailedWorkflow(null);
                      setDetailedDirty(false);
                    }}
                  />
                )}
              </div>
            </div>
          </section>
        </Tabs.Content>
        <Tabs.Content
          value="assets"
          forceMount
          asChild
          id="panel-assets"
          aria-labelledby="tab-assets"
          hidden={activeTab !== 'assets'}
        >
          <section className="tab-panel">
            <AssetLibrary
              assets={snapshot.assets}
              usageSummaries={assetUsageSummaries}
              onImport={async (file, kind) => {
                await dependencies.importAsset(file, kind);
                await reloadSnapshot();
              }}
              onInspectRetirement={(id) =>
                dependencies.inspectAssetRetirement(id)
              }
              onRetire={async (preview, choice) => {
                pendingRetirementTransform.current =
                  retirementReferenceTransform(preview, choice);
                await dependencies.retireAsset(preview, choice);
              }}
              onSynchronizeRetirement={async () => {
                await dependencies.synchronizeAssetRetirement();
                await reloadSnapshot();
                if (pendingRetirementTransform.current !== undefined) {
                  setAssetReferenceTransform(
                    pendingRetirementTransform.current,
                  );
                  pendingRetirementTransform.current = undefined;
                }
              }}
              createRetirementUploadInput={(file, kind) =>
                dependencies.createAssetRetirementUploadInput(file, kind)
              }
              onInspectRoleChange={(id, value) =>
                dependencies.inspectAssetRoleChange(id, value)
              }
              onApplyRoleChange={async (preview) => {
                pendingRoleTransform.current = roleReferenceTransform(preview);
                await dependencies.applyAssetRoleChange(preview);
                await reloadSnapshot();
                if (pendingRoleTransform.current !== undefined) {
                  setAssetReferenceTransform(pendingRoleTransform.current);
                  pendingRoleTransform.current = undefined;
                }
              }}
              onSynchronizeRoleChange={async () => {
                await dependencies.synchronizeAssetRoleChange();
                await reloadSnapshot();
                if (pendingRoleTransform.current !== undefined) {
                  setAssetReferenceTransform(pendingRoleTransform.current);
                  pendingRoleTransform.current = undefined;
                }
              }}
              loadBlob={dependencies.loadAssetBlob}
              createObjectUrl={dependencies.createObjectUrl}
              revokeObjectUrl={dependencies.revokeObjectUrl}
            />
          </section>
        </Tabs.Content>
        <Tabs.Content
          value="settings"
          forceMount
          asChild
          id="panel-settings"
          aria-labelledby="tab-settings"
          hidden={activeTab !== 'settings'}
        >
          <section className="tab-panel">
            <SettingsPage
              settings={{
                ...snapshot.settings,
                theme: documentPreferences.theme,
                reducedMotion: documentPreferences.reducedMotion,
                ambientVolumePercent: documentPreferences.ambientVolumePercent,
                ambientMuted: documentPreferences.ambientMuted,
                cueVolumePercent: documentPreferences.cueVolumePercent,
                cuesMuted: documentPreferences.cuesMuted,
                muteCuesWithMusic: documentPreferences.muteCuesWithMusic,
                backgroundBlurPx: documentPreferences.backgroundBlurPx,
                backgroundBrightnessPercent:
                  documentPreferences.backgroundBrightnessPercent,
                pauseWithSpace: documentPreferences.pauseWithSpace,
              }}
              onUpdate={async (settings) => {
                await dependencies.updateSettings(settings);
                await reloadSnapshot();
              }}
              onExportSettings={() => dependencies.exportSettings()}
              onImportSettings={async (file) => {
                await dependencies.importSettings(file);
                await reloadSnapshot();
              }}
            />
          </section>
        </Tabs.Content>
        <Dialog
          open={pendingNavigation !== null}
          title="Discard changes?"
          onCancel={() => {
            setPendingNavigation(null);
            restorePendingNavigationFocus();
          }}
        >
          <p>Your unsaved Workflow changes will be lost.</p>
          <div className="dialog__actions">
            <Button
              variant="secondary"
              onClick={() => {
                setPendingNavigation(null);
                restorePendingNavigationFocus();
              }}
            >
              Stay
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const action = pendingNavigation;
                setPendingNavigation(null);
                setQuickDirty(false);
                setDetailedDirty(false);
                pendingNavigationFocus.current = null;
                action?.();
              }}
            >
              Discard changes
            </Button>
          </div>
        </Dialog>
      </WorkflowStudioShell>
    </WorkflowEditorChromeProvider>
  );
}
