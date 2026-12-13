import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';

import { assetRoleKey, type Asset, type AssetId } from '@/features/assets';
import {
  AssetPicker,
  AssetPreview,
  type AssetPickerValue,
  type AssetPickerUpload,
  type AssetPickerUploadSynchronization,
} from '@/features/assets/studio';
import {
  Button,
  Dialog,
  Field,
  Switch,
  ImageIcon,
  MusicIcon,
  InfoIcon,
  CloseIcon,
  TrashIcon,
} from '@/shared';

import type { QuickWorkflow } from '../domain/QuickWorkflow';
import type { CreateWorkflowInput } from '../domain/Workflow';
import { createQuickRhythmPresentation } from './quickRhythmPresentation';
import {
  WorkflowEditorChromeActions,
  WorkflowEditorChromeIdentity,
  WorkflowEditorChromeStatus,
  WorkflowEditorChromeModeAction,
} from './WorkflowEditorChrome';
import {
  formatRewardWeightPresentation,
  normalizeRewardWeights,
} from './rewardWeightPresentation';
import { WorkflowModeSwitcher } from './WorkflowModeSwitcher';
import {
  useQuickWorkflowEditor,
  parseRewardProbabilityTenths,
  validateQuickWorkflowDraft,
  type QuickEnvironmentDraft,
} from './useQuickWorkflowEditor';
import type { WorkflowEditorSaveHandle } from './WorkflowEditorSaveHandle';

export type QuickWorkflowEditorProps = Readonly<{
  workflowId: string;
  workflow?: QuickWorkflow;
  assets: readonly Asset[];
  onSave(input: Extract<CreateWorkflowInput, { mode: 'quick' }>): Promise<void>;
  onConvert?(
    input: Extract<CreateWorkflowInput, { mode: 'quick' }>,
    keepQuickCopy: boolean,
  ): Promise<void>;
  onConvertNew?(input: Extract<CreateWorkflowInput, { mode: 'quick' }>): void;
  onSynchronizeConversion?(): Promise<void>;
  onUploadAsset?: AssetPickerUpload;
  onSynchronizeAssetUpload?: AssetPickerUploadSynchronization;
  loadAssetBlob?: ((id: AssetId) => Promise<Blob | null>) | undefined;
  createObjectUrl?: ((blob: Blob) => string) | undefined;
  revokeObjectUrl?: ((url: string) => void) | undefined;
  onDirtyChange?(dirty: boolean): void;
}>;

type PhaseKey = 'focus' | 'shortBreak' | 'longBreak';

export const QuickWorkflowEditor = forwardRef<
  WorkflowEditorSaveHandle,
  QuickWorkflowEditorProps
>(function QuickWorkflowEditor(
  {
    workflowId,
    workflow,
    assets,
    onSave,
    onConvert,
    onConvertNew,
    onSynchronizeConversion,
    onUploadAsset,
    onSynchronizeAssetUpload,
    loadAssetBlob = () => Promise.resolve(null),
    createObjectUrl = () => '',
    revokeObjectUrl = () => undefined,
    onDirtyChange,
  }: QuickWorkflowEditorProps,
  ref,
) {
  const readDrawerModal = (): boolean => {
    const matchMedia = Reflect.get(window, 'matchMedia') as
      typeof window.matchMedia | undefined;
    return matchMedia?.('(max-width: 64rem)').matches ?? false;
  };
  const editor = useQuickWorkflowEditor(workflowId, workflow);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerModal, setDrawerModal] = useState(readDrawerModal);
  const [saved, setSaved] = useState(false);
  const [conversionOpen, setConversionOpen] = useState(false);
  const [keepQuickCopy, setKeepQuickCopy] = useState(false);
  const [converting, setConverting] = useState(false);
  const [conversionCommitted, setConversionCommitted] = useState(false);
  const [conversionError, setConversionError] = useState<string | null>(null);
  const saveStatusTimer = useRef<number | undefined>(undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const workflowNameInputRef = useRef<HTMLInputElement>(null);
  const saveErrorRef = useRef<HTMLParagraphElement>(null);
  const rewardInputs = useRef(new Map<string, HTMLInputElement>());
  const pendingRewardFocus = useRef<string | null>(null);
  const rhythm = createQuickRhythmPresentation({
    cycleCount: editor.draft.cycleCount,
    focusDurationMinutes: editor.draft.focus.durationMinutes,
    shortBreakDurationMinutes: editor.draft.shortBreak.durationMinutes,
    longBreak: {
      enabled: editor.draft.longBreak.enabled,
      frequency: editor.draft.longBreak.frequency,
      durationMinutes: editor.draft.longBreak.durationMinutes,
    },
    reward: {
      enabled: editor.draft.rewardDice.enabled,
      frequency: editor.draft.rewardDice.frequency,
    },
  });

  useEffect(() => onDirtyChange?.(editor.dirty), [editor.dirty, onDirtyChange]);

  useEffect(() => {
    const matchMedia = Reflect.get(window, 'matchMedia') as
      typeof window.matchMedia | undefined;
    if (matchMedia === undefined) return;
    const query = matchMedia('(max-width: 64rem)');
    const synchronize = () => {
      setDrawerModal(query.matches);
    };
    synchronize();
    query.addEventListener('change', synchronize);
    return () => {
      query.removeEventListener('change', synchronize);
    };
  }, []);

  function clearSavedStatus(): void {
    setSaved(false);
    if (saveStatusTimer.current !== undefined) {
      window.clearTimeout(saveStatusTimer.current);
      saveStatusTimer.current = undefined;
    }
  }

  useEffect(() => {
    clearSavedStatus();
  }, [editor.draft]);

  useEffect(
    () => () => {
      if (saveStatusTimer.current !== undefined) {
        window.clearTimeout(saveStatusTimer.current);
      }
    },
    [],
  );

  function setFieldError(key: string, message: string | null): void {
    setErrors((current) => {
      if (message !== null) return { ...current, [key]: message };
      return Object.fromEntries(
        Object.entries(current).filter(([currentKey]) => currentKey !== key),
      );
    });
  }

  function openRewardDrawer(): void {
    setDrawerOpen(true);
  }

  function closeRewardDrawer(): void {
    setDrawerOpen(false);
  }

  function updatePhase(phase: PhaseKey, patch: Partial<QuickEnvironmentDraft>) {
    editor.updatePhase(phase, patch);
  }

  function durationKey(phase: PhaseKey) {
    return `${phase}:duration`;
  }

  function handleDurationKey(
    event: KeyboardEvent<HTMLInputElement>,
    phase: PhaseKey,
  ) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const valid = editor.stepDuration(phase, event.key === 'ArrowUp' ? 1 : -1);
    setFieldError(
      durationKey(phase),
      valid
        ? null
        : 'Duration must be at least 0.5 minutes in 0.5-minute increments.',
    );
  }

  function durationField(phase: PhaseKey, label: string) {
    const value = editor.draft[phase];
    return (
      <Field
        label={`${label} duration in minutes`}
        error={errors[durationKey(phase)]}
      >
        <input
          type="text"
          inputMode="decimal"
          value={value.durationMinutes}
          onChange={(event) => {
            updatePhase(phase, { durationMinutes: event.target.value });
          }}
          onBlur={() => {
            const valid = editor.commitDuration(phase);
            setFieldError(
              durationKey(phase),
              valid
                ? null
                : 'Duration must be at least 0.5 minutes in 0.5-minute increments.',
            );
          }}
          onKeyDown={(event) => {
            handleDurationKey(event, phase);
          }}
        />
      </Field>
    );
  }

  function phaseFields(phase: PhaseKey, label: string) {
    const value = editor.draft[phase];
    const resolveAsset = (
      reference: AssetPickerValue | undefined,
      kind: Asset['kind'],
    ): Asset | undefined =>
      assets.find(
        (asset) =>
          asset.kind === kind &&
          (reference?.type === 'direct'
            ? asset.id === reference.assetId
            : reference?.type === 'role'
              ? asset.role !== undefined &&
                assetRoleKey(asset.role) === assetRoleKey(reference.role)
              : false),
      );
    const image = resolveAsset(value.backgroundAsset, 'image');
    const audio = resolveAsset(value.audioAsset, 'audio');
    return (
      <div className="quick-setup__section-fields">
        <div className="quick-phase-asset-row quick-phase-asset-row--image">
          <div
            className="quick-phase-asset-row__preview"
            aria-hidden={image === undefined}
          >
            {image === undefined ? (
              <ImageIcon size={20} />
            ) : (
              <AssetPreview
                asset={image}
                loadBlob={loadAssetBlob}
                createObjectUrl={createObjectUrl}
                revokeObjectUrl={revokeObjectUrl}
              />
            )}
          </div>
          <div className="quick-phase-asset-row__content">
            <div className="quick-phase-asset-row__heading">
              <ImageIcon size={16} />
              <strong>Image</strong>
              <span>{image?.name ?? 'No image selected'}</span>
            </div>
            <AssetPicker
              label={`${label} background image`}
              visibleLabel="Choose image"
              kind="image"
              assets={assets}
              value={value.backgroundAsset}
              onChange={(backgroundAsset) => {
                updatePhase(phase, { backgroundAsset });
              }}
              onUpload={onUploadAsset}
              onSynchronizeUpload={onSynchronizeAssetUpload}
            />
          </div>
        </div>
        <div className="quick-phase-asset-row quick-phase-asset-row--audio">
          <div
            className="quick-phase-asset-row__preview"
            aria-hidden={audio === undefined}
          >
            {audio === undefined ? (
              <MusicIcon size={20} />
            ) : (
              <AssetPreview
                asset={audio}
                loadBlob={loadAssetBlob}
                createObjectUrl={createObjectUrl}
                revokeObjectUrl={revokeObjectUrl}
                audioPresentation="compact"
              />
            )}
          </div>
          <div className="quick-phase-asset-row__content">
            <div className="quick-phase-asset-row__heading">
              <MusicIcon size={16} />
              <strong>Audio</strong>
              <span>{audio?.name ?? 'No audio selected'}</span>
            </div>
            <AssetPicker
              label={`${label} ambient audio`}
              visibleLabel="Choose audio"
              kind="audio"
              assets={assets}
              value={value.audioAsset}
              onChange={(audioAsset) => {
                updatePhase(phase, { audioAsset });
              }}
              onUpload={onUploadAsset}
              onSynchronizeUpload={onSynchronizeAssetUpload}
            />
          </div>
        </div>
        <Field label="Color">
          <input
            aria-label={`${label} background color`}
            value={value.backgroundColor}
            onChange={(event) => {
              updatePhase(phase, { backgroundColor: event.target.value });
            }}
          />
        </Field>
      </div>
    );
  }

  const formId = `quick-workflow-editor-${workflowId}`;
  const rewardWeightPresentation = formatRewardWeightPresentation(
    editor.draft.rewardDice.sides.map(({ weight }) => weight),
  );
  const rewardProbabilityTotal = editor.draft.rewardDice.sides.reduce(
    (total, { weight }) => total + (parseRewardProbabilityTenths(weight) ?? 0),
    0,
  );
  const rewardProbabilitiesValid =
    editor.draft.rewardDice.sides.length > 0 &&
    editor.draft.rewardDice.sides.every(({ weight }) => {
      return parseRewardProbabilityTenths(weight) !== null;
    }) &&
    rewardProbabilityTotal === 1_000;
  const probabilityTotalErrorId = `${formId}-reward-probability-total-error`;

  function firstRewardErrorFocusKey(
    validationErrors: Readonly<Record<string, string>>,
  ): string | null {
    const fieldErrorKey = Object.keys(validationErrors).find((key) =>
      /^reward:[^:]+:(icon|title|weight)$/u.test(key),
    );
    if (fieldErrorKey !== undefined) return fieldErrorKey;
    return validationErrors['reward:probabilityTotal'] === undefined
      ? null
      : editor.draft.rewardDice.sides[0] === undefined
        ? null
        : `reward:${editor.draft.rewardDice.sides[0].key}:weight`;
  }

  function applyRewardChanges(): void {
    const result = validateQuickWorkflowDraft(editor.draft);
    const rewardErrors = result.valid
      ? {}
      : Object.fromEntries(
          Object.entries(result.errors).filter(([key]) =>
            key.startsWith('reward:'),
          ),
        );
    setErrors((current) => ({
      ...Object.fromEntries(
        Object.entries(current).filter(([key]) => !key.startsWith('reward:')),
      ),
      ...rewardErrors,
    }));
    const focusKey = firstRewardErrorFocusKey(rewardErrors);
    if (focusKey !== null) {
      rewardInputs.current.get(focusKey)?.focus();
      return;
    }
    closeRewardDrawer();
  }

  async function save(): Promise<boolean> {
    const result = validateQuickWorkflowDraft(editor.draft);
    if (!result.valid) {
      setErrors(result.errors);
      window.setTimeout(() => {
        if (result.errors['name'] !== undefined) {
          workflowNameInputRef.current?.focus();
        } else {
          formRef.current
            ?.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?.focus();
        }
      }, 0);
      const rewardErrorKey = firstRewardErrorFocusKey(result.errors);
      if (rewardErrorKey !== null) {
        if (drawerOpen) rewardInputs.current.get(rewardErrorKey)?.focus();
        else {
          pendingRewardFocus.current = rewardErrorKey;
          openRewardDrawer();
        }
      }
      return false;
    }
    setErrors({});
    setSaveError(null);
    setSaving(true);
    try {
      await onSave(result.input);
      editor.markSaved();
      clearSavedStatus();
      setSaved(true);
      saveStatusTimer.current = window.setTimeout(() => {
        setSaved(false);
        saveStatusTimer.current = undefined;
      }, 3_000);
      return true;
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Saving failed.');
      window.setTimeout(() => saveErrorRef.current?.focus(), 0);
      return false;
    } finally {
      setSaving(false);
    }
  }

  useImperativeHandle(ref, () => ({ save }));

  async function convert() {
    setConversionError(null);
    setConverting(true);
    try {
      const result = validateQuickWorkflowDraft(editor.draft);
      if (!result.valid) {
        setErrors(result.errors);
        setConversionError('Review the highlighted fields before converting.');
        return;
      }
      if (workflow === undefined) {
        onConvertNew?.(result.input);
        setConversionOpen(false);
        return;
      }
      if (onConvert === undefined || onSynchronizeConversion === undefined)
        return;
      if (!conversionCommitted) {
        setErrors({});
        await onConvert(result.input, keepQuickCopy);
        setConversionCommitted(true);
      }
      await onSynchronizeConversion();
      setConversionOpen(false);
    } catch (cause) {
      setConversionError(
        cause instanceof Error ? cause.message : 'Conversion failed.',
      );
    } finally {
      setConverting(false);
    }
  }

  return (
    <RadixDialog.Root
      open={drawerOpen}
      modal={drawerModal}
      onOpenChange={setDrawerOpen}
    >
      <form
        ref={formRef}
        id={formId}
        className="quick-setup"
        data-reward-drawer-open={drawerOpen ? 'true' : 'false'}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <WorkflowEditorChromeActions>
          <Button
            form={formId}
            variant="primary"
            type="submit"
            pending={saving}
            pendingLabel="Saving…"
          >
            Save workflow
          </Button>
        </WorkflowEditorChromeActions>
        <WorkflowEditorChromeStatus>
          {saved ? (
            <span className="editor-header__save-status" role="status">
              Workflow saved
            </span>
          ) : null}
        </WorkflowEditorChromeStatus>
        <WorkflowEditorChromeModeAction>
          <WorkflowModeSwitcher
            mode="quick"
            onSelectDetailed={() => {
              if (workflow === undefined) {
                const result = validateQuickWorkflowDraft(editor.draft);
                if (!result.valid) {
                  setErrors(result.errors);
                  return;
                }
                setConversionError(null);
                setConversionOpen(true);
              } else if (onConvert !== undefined) {
                setConversionError(null);
                setKeepQuickCopy(false);
                setConversionOpen(true);
              }
            }}
          />
        </WorkflowEditorChromeModeAction>
        {Object.keys(errors).length === 0 ? null : (
          <p className="feedback feedback--error" role="alert">
            Review the highlighted fields before saving.
          </p>
        )}
        {saveError === null ? null : (
          <p
            ref={saveErrorRef}
            className="feedback feedback--error"
            role="alert"
            tabIndex={-1}
          >
            {saveError}
          </p>
        )}
        <WorkflowEditorChromeIdentity>
          <div className="workflow-editor-chrome__identity quick-setup__identity">
            <Field label="Workflow name" error={errors['name']}>
              <input
                ref={workflowNameInputRef}
                form={formId}
                placeholder="Enter workflow name"
                value={editor.draft.name}
                onFocus={(event) => {
                  if (event.currentTarget.value === 'Untitled workflow') {
                    event.currentTarget.select();
                  }
                }}
                onChange={(event) => {
                  editor.setName(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
              />
            </Field>
          </div>
        </WorkflowEditorChromeIdentity>

        <section
          className="quick-setup__recipe"
          aria-labelledby="quick-recipe-title"
        >
          <div className="quick-setup__recipe-heading">
            <h3 id="quick-recipe-title">Session recipe</h3>
            <p>Define the rhythm generated from this Quick setup.</p>
          </div>
          <div className="quick-setup__recipe-step quick-setup__recipe-step--focus">
            {durationField('focus', 'Focus')}
          </div>
          <span className="quick-setup__recipe-operator" aria-hidden="true">
            +
          </span>
          <div className="quick-setup__recipe-step quick-setup__recipe-step--break">
            {durationField('shortBreak', 'Short Break')}
          </div>
          <span className="quick-setup__recipe-operator" aria-hidden="true">
            ×
          </span>
          <div className="quick-setup__recipe-step quick-setup__recipe-step--cycles">
            <Field label="Cycles" error={errors['cycleCount']}>
              <input
                type="number"
                min={1}
                max={20}
                value={editor.draft.cycleCount}
                onChange={(event) => {
                  editor.setCycleCount(event.target.value);
                }}
              />
            </Field>
          </div>
        </section>

        <div className="quick-setup__asset-cards">
          <section
            className="quick-setup__section quick-setup__section--focus quick-setup__asset-card quick-setup__asset-card--focus"
            aria-labelledby="quick-focus-title"
            aria-label="Focus assets"
          >
            <h3 id="quick-focus-title">Focus assets</h3>
            {phaseFields('focus', 'Focus')}
          </section>
          <section
            className="quick-setup__section quick-setup__section--break quick-setup__asset-card quick-setup__asset-card--break"
            aria-labelledby="quick-short-break-title"
            aria-label="Short Break assets"
          >
            <h3 id="quick-short-break-title">Short Break assets</h3>
            {phaseFields('shortBreak', 'Short Break')}
          </section>
        </div>
        <section
          className="quick-setup__section quick-setup__optional-section"
          aria-labelledby="quick-long-break-title"
          aria-label="Long Break settings"
        >
          <div className="quick-setup__optional-header">
            <div>
              <h3 id="quick-long-break-title">Long Break</h3>
              <p>Replace the Short Break after a selected number of cycles.</p>
            </div>
            <Switch
              label="Use Long Break"
              checked={editor.draft.longBreak.enabled}
              onChange={(enabled) => {
                editor.setDraft((current) => ({
                  ...current,
                  longBreak: { ...current.longBreak, enabled },
                }));
              }}
            />
          </div>
          {editor.draft.longBreak.enabled ? (
            <div className="quick-setup__optional-controls">
              <Field
                label="Long Break every N cycles"
                error={errors['longBreak:frequency']}
              >
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={editor.draft.longBreak.frequency}
                  onChange={(event) => {
                    editor.setDraft((current) => ({
                      ...current,
                      longBreak: {
                        ...current.longBreak,
                        frequency: event.target.value,
                      },
                    }));
                  }}
                />
              </Field>
              {durationField('longBreak', 'Long Break')}
              <details className="quick-setup__advanced-assets">
                <summary>Long Break assets</summary>
                {phaseFields('longBreak', 'Long Break')}
              </details>
            </div>
          ) : null}
        </section>

        <section
          className="quick-setup__section quick-setup__optional-section"
          aria-labelledby="quick-reward-title"
          aria-label="Reward Dice settings"
        >
          <div className="quick-setup__optional-header">
            <div>
              <h3 id="quick-reward-title">Reward Dice</h3>
              <p>Show a Reward after a selected number of completed cycles.</p>
            </div>
            <Switch
              label="Use Reward Dice"
              checked={editor.draft.rewardDice.enabled}
              onChange={(enabled) => {
                editor.setDraft((current) => ({
                  ...current,
                  rewardDice: { ...current.rewardDice, enabled },
                }));
              }}
            />
          </div>
          {editor.draft.rewardDice.enabled ? (
            <div className="quick-setup__reward-controls">
              <Field
                label="Reward every N cycles"
                error={errors['reward:frequency']}
              >
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={editor.draft.rewardDice.frequency}
                  onChange={(event) => {
                    editor.setDraft((current) => ({
                      ...current,
                      rewardDice: {
                        ...current.rewardDice,
                        frequency: event.target.value,
                      },
                    }));
                  }}
                />
              </Field>
              <RadixDialog.Trigger asChild>
                <Button type="button" variant="secondary">
                  Configure sides
                </Button>
              </RadixDialog.Trigger>
              {errors['reward:sides'] === undefined ? null : (
                <p className="field__error">{errors['reward:sides']}</p>
              )}
            </div>
          ) : null}
        </section>

        <section
          className="quick-setup__rhythm"
          aria-labelledby="quick-rhythm-title"
        >
          <h3 id="quick-rhythm-title">Generated rhythm preview</h3>
          <p>The sequence updates automatically with the settings above.</p>
          {rhythm === null ? (
            <p role="status">Complete the cadence settings to preview it.</p>
          ) : (
            <ol
              className="quick-setup__rhythm-track"
              aria-label="Generated rhythm"
            >
              {rhythm.groups.map((group) => (
                <li
                  className="quick-setup__rhythm-cycle"
                  key={group.breakType}
                  aria-label={`${String(group.count)} cycles: Focus, ${group.focusDurationMinutes} minutes; ${group.breakType}, ${group.breakDurationMinutes} minutes`}
                >
                  <strong>{group.count} cycles</strong>
                  <span className="quick-setup__rhythm-phase quick-setup__rhythm-phase--focus">
                    Focus · {group.focusDurationMinutes} min
                  </span>
                  <span aria-hidden="true">→</span>
                  <span
                    className={`quick-setup__rhythm-phase ${
                      group.breakType === 'Long break'
                        ? 'quick-setup__rhythm-phase--long-break'
                        : 'quick-setup__rhythm-phase--break'
                    }`}
                  >
                    {group.breakType} · {group.breakDurationMinutes} min
                  </span>
                </li>
              ))}
              {rhythm.rewardCycles.length === 0 ? null : (
                <li className="quick-setup__rhythm-reward">
                  Reward after cycles {rhythm.rewardCycles.join(', ')}
                </li>
              )}
            </ol>
          )}
        </section>

        <aside className="quick-setup__guidance">
          <InfoIcon size={20} />
          <p>
            The sequence updates automatically when you change these settings.
            Need more control? Individual Phases and advanced Reward settings
            are available after conversion to <strong>Detailed setup</strong>.
            Conversion cannot be reversed.
          </p>
        </aside>

        <RadixDialog.Portal>
          {drawerModal ? (
            <RadixDialog.Overlay className="quick-reward-drawer__overlay" />
          ) : null}
          <RadixDialog.Content
            className="dialog quick-reward-drawer"
            data-position="viewport-center"
            data-modal={String(drawerModal)}
            data-presentation="side-sheet"
            onPointerDownOutside={(event) => {
              event.preventDefault();
            }}
            onFocusOutside={(event) => {
              event.preventDefault();
            }}
            onOpenAutoFocus={(event) => {
              const focusKey = pendingRewardFocus.current;
              if (focusKey === null) return;
              event.preventDefault();
              rewardInputs.current.get(focusKey)?.focus();
              pendingRewardFocus.current = null;
            }}
          >
            <RadixDialog.Title className="dialog__title">
              Reward sides drawer
            </RadixDialog.Title>
            <RadixDialog.Close asChild>
              <Button
                type="button"
                variant="quiet"
                iconOnly
                className="quick-reward-drawer__close"
                aria-label="Close Reward sides drawer"
              >
                <CloseIcon size={18} />
              </Button>
            </RadixDialog.Close>
            <RadixDialog.Description className="quick-reward-drawer__description">
              Choose what can appear after a completed cycle.
            </RadixDialog.Description>
            <div
              className="quick-reward-drawer__summary"
              aria-describedby={
                errors['reward:probabilityTotal'] === undefined
                  ? undefined
                  : probabilityTotalErrorId
              }
            >
              <strong>
                {String(editor.draft.rewardDice.sides.length)} sides
              </strong>
              {!rewardProbabilitiesValid ||
              rewardWeightPresentation.summary === null ? null : (
                <span>{rewardWeightPresentation.summary}</span>
              )}
            </div>
            {errors['reward:probabilityTotal'] === undefined ? null : (
              <p
                className="field__error quick-reward-drawer__probability-error"
                id={probabilityTotalErrorId}
                role="alert"
              >
                {errors['reward:probabilityTotal']}
              </p>
            )}
            <div className="quick-reward-drawer__sides quick-reward-drawer__sides--scrollable">
              {editor.draft.rewardDice.sides.map((side, index) => (
                <fieldset className="quick-reward-side" key={side.key}>
                  <legend>Reward side {String(index + 1)}</legend>
                  <Field
                    className="quick-reward-side__icon-field"
                    label={`Reward side ${String(index + 1)} icon`}
                    error={errors[`reward:${side.key}:icon`]}
                  >
                    <input
                      ref={(element) => {
                        const key = `reward:${side.key}:icon`;
                        if (element === null) rewardInputs.current.delete(key);
                        else rewardInputs.current.set(key, element);
                      }}
                      value={side.icon}
                      onChange={(event) => {
                        editor.setDraft((current) => ({
                          ...current,
                          rewardDice: {
                            ...current.rewardDice,
                            sides: current.rewardDice.sides.map((value) =>
                              value.key === side.key
                                ? { ...value, icon: event.target.value }
                                : value,
                            ),
                          },
                        }));
                      }}
                    />
                  </Field>
                  <Field
                    className="quick-reward-side__title-field"
                    label={`Reward side ${String(index + 1)} title`}
                    error={errors[`reward:${side.key}:title`]}
                  >
                    <input
                      ref={(element) => {
                        const key = `reward:${side.key}:title`;
                        if (element === null) rewardInputs.current.delete(key);
                        else rewardInputs.current.set(key, element);
                      }}
                      value={side.title}
                      onChange={(event) => {
                        editor.setDraft((current) => ({
                          ...current,
                          rewardDice: {
                            ...current.rewardDice,
                            sides: current.rewardDice.sides.map((value) =>
                              value.key === side.key
                                ? { ...value, title: event.target.value }
                                : value,
                            ),
                          },
                        }));
                      }}
                    />
                  </Field>
                  <div className="quick-reward-side__weight-field">
                    <Field
                      label={`Reward side ${String(index + 1)} probability`}
                      error={errors[`reward:${side.key}:weight`]}
                    >
                      <input
                        ref={(element) => {
                          const key = `reward:${side.key}:weight`;
                          if (element === null)
                            rewardInputs.current.delete(key);
                          else rewardInputs.current.set(key, element);
                        }}
                        type="number"
                        min={0.1}
                        max={100}
                        step={0.1}
                        value={side.weight}
                        onChange={(event) => {
                          editor.setDraft((current) => ({
                            ...current,
                            rewardDice: {
                              ...current.rewardDice,
                              sides: current.rewardDice.sides.map((value) =>
                                value.key === side.key
                                  ? { ...value, weight: event.target.value }
                                  : value,
                              ),
                            },
                          }));
                        }}
                      />
                    </Field>
                    <span
                      className="quick-reward-side__suffix"
                      aria-hidden="true"
                    >
                      %
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="quiet"
                    iconOnly
                    disabled={editor.draft.rewardDice.sides.length <= 2}
                    aria-label={`Remove Reward side ${String(index + 1)}`}
                    onClick={() => {
                      editor.setDraft((current) => ({
                        ...current,
                        rewardDice: {
                          ...current.rewardDice,
                          sides: (() => {
                            const remaining = current.rewardDice.sides.filter(
                              (value) => value.key !== side.key,
                            );
                            const weights = normalizeRewardWeights(
                              remaining.map(({ weight }) => weight),
                            );
                            return remaining.map((value, currentIndex) => ({
                              ...value,
                              weight: weights[currentIndex] ?? value.weight,
                            }));
                          })(),
                        },
                      }));
                    }}
                  >
                    <TrashIcon size={18} />
                  </Button>
                </fieldset>
              ))}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  editor.setDraft((current) => ({
                    ...current,
                    rewardDice: {
                      ...current.rewardDice,
                      sides: (() => {
                        const next = [
                          ...current.rewardDice.sides,
                          {
                            key: crypto.randomUUID(),
                            icon: '',
                            title: '',
                            weight: '1',
                          },
                        ];
                        const weights = normalizeRewardWeights(
                          next.map(({ weight }) => weight),
                        );
                        return next.map((value, index) => ({
                          ...value,
                          weight: weights[index] ?? value.weight,
                        }));
                      })(),
                    },
                  }));
                }}
              >
                Add side
              </Button>
            </div>
            <div className="dialog__actions quick-reward-drawer__footer">
              <RadixDialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </RadixDialog.Close>
              <Button
                type="button"
                variant="primary"
                onClick={applyRewardChanges}
              >
                Apply changes
              </Button>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
        <Dialog
          open={conversionOpen}
          title="Convert to Detailed setup?"
          describedBy="quick-conversion-warning"
          onCancel={() => {
            if (!converting && !conversionCommitted) setConversionOpen(false);
          }}
        >
          <p id="quick-conversion-warning">
            This Workflow cannot be converted back to Quick Setup. Its current
            Phases, Environments and Reward behavior will be preserved.
          </p>
          {workflow === undefined || conversionCommitted ? null : (
            <label className="check-control">
              <input
                type="checkbox"
                checked={keepQuickCopy}
                onChange={(event) => {
                  setKeepQuickCopy(event.target.checked);
                }}
              />
              Keep a Quick copy
            </label>
          )}
          {conversionError === null ? null : (
            <p className="feedback feedback--error" role="alert">
              {conversionError}
            </p>
          )}
          <div className="dialog__actions">
            {conversionCommitted ? null : (
              <Button
                type="button"
                variant="secondary"
                disabled={converting}
                onClick={() => {
                  setConversionOpen(false);
                }}
              >
                Cancel
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              pending={converting}
              pendingLabel={
                conversionCommitted ? 'Synchronizing…' : 'Converting…'
              }
              onClick={() => {
                void convert();
              }}
            >
              {conversionCommitted
                ? 'Retry sync'
                : workflow !== undefined && editor.dirty
                  ? 'Save and convert'
                  : 'Convert'}
            </Button>
          </div>
        </Dialog>
      </form>
    </RadixDialog.Root>
  );
});
