import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';

import { Button, ArrowDownIcon, PickerPopover } from '@/shared';

import {
  assetRoleKey,
  type Asset,
  type AssetId,
  type AssetKind,
  type AssetRole,
} from '../domain/Asset';

export type AssetPickerValue =
  | Readonly<{ type: 'direct'; assetId: AssetId }>
  | Readonly<{ type: 'role'; role: AssetRole }>;

export type AssetPickerUpload = (file: File, kind: AssetKind) => Promise<Asset>;
export type AssetPickerUploadSynchronization = () => Promise<void>;

export type AssetPickerProps = Readonly<{
  label: string;
  visibleLabel?: ReactNode;
  kind: AssetKind;
  assets: readonly Asset[];
  value?: AssetPickerValue | undefined;
  onChange(value: AssetPickerValue | undefined): void;
  onUpload?: AssetPickerUpload | undefined;
  onSynchronizeUpload?: AssetPickerUploadSynchronization | undefined;
}>;

export function AssetPicker({
  label,
  visibleLabel,
  kind,
  assets,
  value,
  onChange,
  onUpload,
  onSynchronizeUpload,
}: AssetPickerProps) {
  const [uploadState, setUploadState] = useState<
    'idle' | 'committing' | 'synchronizing' | 'recovery'
  >('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const uploadPending = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const directAssets = assets.filter((asset) => asset.kind === kind);
  const roleAssets = directAssets.flatMap((asset) =>
    asset.role === undefined ? [] : [{ asset, role: asset.role }],
  );
  const options = new Map<string, AssetPickerValue>();
  directAssets.forEach((asset) =>
    options.set(`direct:${asset.id}`, { type: 'direct', assetId: asset.id }),
  );
  roleAssets.forEach(({ role }) => {
    options.set(`role:${assetRoleKey(role)}`, {
      type: 'role',
      role,
    });
  });
  const selectedToken =
    value === undefined
      ? ''
      : value.type === 'direct'
        ? `direct:${value.assetId}`
        : `role:${assetRoleKey(value.role)}`;
  const unavailableRole =
    value?.type === 'role' && !options.has(selectedToken)
      ? value.role
      : undefined;
  const accept =
    kind === 'image'
      ? 'image/png,image/jpeg,image/webp'
      : 'audio/mpeg,audio/ogg,audio/wav';

  async function synchronize(): Promise<void> {
    if (onSynchronizeUpload === undefined) return;
    setUploadState('synchronizing');
    try {
      await onSynchronizeUpload();
      setUploadError(null);
      setUploadState('idle');
    } catch {
      setUploadError(
        'Asset was added, but the catalog could not be refreshed.',
      );
      setUploadState('recovery');
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined || onUpload === undefined || uploadPending.current) {
      return;
    }
    uploadPending.current = true;
    setUploadState('committing');
    setUploadError(null);
    try {
      const asset = await onUpload(file, kind);
      onChange({ type: 'direct', assetId: asset.id });
      await synchronize();
    } catch (cause) {
      setUploadError(cause instanceof Error ? cause.message : 'Upload failed.');
      setUploadState('idle');
    } finally {
      uploadPending.current = false;
    }
  }

  return (
    <div className="asset-picker">
      <span className="field__label">{visibleLabel ?? label}</span>
      <PickerPopover.Root open={open} onOpenChange={setOpen}>
        <PickerPopover.Trigger asChild>
          <Button
            type="button"
            variant="secondary"
            className="asset-picker__trigger"
            value={selectedToken}
            aria-label={label}
          >
            <span>
              {value === undefined
                ? 'None'
                : value.type === 'direct'
                  ? (directAssets.find(({ id }) => id === value.assetId)
                      ?.name ?? 'Unavailable asset')
                  : `${value.role}${unavailableRole === undefined ? '' : ' — unavailable'}`}
            </span>
            <ArrowDownIcon size={14} />
          </Button>
        </PickerPopover.Trigger>
        <PickerPopover.Content
          className="asset-picker__menu"
          aria-label={label}
          align="start"
          sideOffset={4}
          collisionPadding={16}
        >
          <PickerPopover.List aria-label={label}>
            <PickerPopover.Item
              indicator
              selected={selectedToken === ''}
              onSelect={() => {
                onChange(undefined);
              }}
            >
              None
            </PickerPopover.Item>
            <PickerPopover.Group label="Choose Asset directly">
              {directAssets.map((asset) => (
                <PickerPopover.Item
                  indicator
                  selected={selectedToken === `direct:${asset.id}`}
                  key={asset.id}
                  onSelect={() => {
                    onChange(options.get(`direct:${asset.id}`));
                  }}
                >
                  {asset.name}
                </PickerPopover.Item>
              ))}
            </PickerPopover.Group>
            <PickerPopover.Group label="Follow Role">
              {roleAssets.map(({ asset, role }) => (
                <PickerPopover.Item
                  indicator
                  selected={selectedToken === `role:${assetRoleKey(role)}`}
                  key={asset.id}
                  onSelect={() => {
                    onChange(options.get(`role:${assetRoleKey(role)}`));
                  }}
                >
                  {role} — {asset.name}
                </PickerPopover.Item>
              ))}
              {unavailableRole === undefined ? null : (
                <PickerPopover.Item indicator selected disabled>
                  {unavailableRole} — unavailable
                </PickerPopover.Item>
              )}
            </PickerPopover.Group>
          </PickerPopover.List>
          {onUpload === undefined ||
          onSynchronizeUpload === undefined ? null : (
            <Button
              type="button"
              variant="quiet"
              disabled={uploadState !== 'idle'}
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              {uploadState === 'committing'
                ? 'Adding…'
                : uploadState === 'synchronizing'
                  ? 'Refreshing…'
                  : `Upload new ${kind}…`}
            </Button>
          )}
        </PickerPopover.Content>
      </PickerPopover.Root>
      {onUpload === undefined || onSynchronizeUpload === undefined ? null : (
        <div className="asset-picker__upload asset-picker__upload--hidden">
          <input
            ref={inputRef}
            type="file"
            tabIndex={-1}
            accept={accept}
            aria-label={`Upload ${kind}`}
            disabled={uploadState !== 'idle'}
            onChange={(event) => {
              void upload(event);
            }}
          />
          {uploadState === 'recovery' ? (
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                if (uploadPending.current) return;
                uploadPending.current = true;
                void synchronize().finally(() => {
                  uploadPending.current = false;
                });
              }}
            >
              Retry sync
            </Button>
          ) : null}
        </div>
      )}
      {uploadError === null ? null : (
        <p className="feedback feedback--error" role="alert">
          {uploadError}
        </p>
      )}
    </div>
  );
}
