import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';

import { Button, ArrowDownIcon } from '@/shared';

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
      <DropdownMenu.Root open={open} onOpenChange={setOpen}>
        <DropdownMenu.Trigger asChild>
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
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="asset-picker__menu"
            align="start"
            sideOffset={4}
            collisionPadding={16}
          >
            <DropdownMenu.RadioGroup
              value={selectedToken === '' ? 'none' : selectedToken}
              onValueChange={(token) => {
                onChange(token === 'none' ? undefined : options.get(token));
              }}
            >
              <DropdownMenu.RadioItem value="none">None</DropdownMenu.RadioItem>
              <DropdownMenu.Label className="asset-picker__group-label">
                Choose Asset directly
              </DropdownMenu.Label>
              {directAssets.map((asset) => (
                <DropdownMenu.RadioItem
                  value={`direct:${asset.id}`}
                  key={asset.id}
                >
                  {asset.name}
                </DropdownMenu.RadioItem>
              ))}
              <DropdownMenu.Label className="asset-picker__group-label">
                Follow Role
              </DropdownMenu.Label>
              {roleAssets.map(({ asset, role }) => (
                <DropdownMenu.RadioItem
                  value={`role:${assetRoleKey(role)}`}
                  key={asset.id}
                >
                  {role} — {asset.name}
                </DropdownMenu.RadioItem>
              ))}
              {unavailableRole === undefined ? null : (
                <DropdownMenu.RadioItem value={selectedToken} disabled>
                  {unavailableRole} — unavailable
                </DropdownMenu.RadioItem>
              )}
            </DropdownMenu.RadioGroup>
            {onUpload === undefined ||
            onSynchronizeUpload === undefined ? null : (
              <DropdownMenu.Item
                disabled={uploadState !== 'idle'}
                onSelect={(event) => {
                  event.preventDefault();
                  inputRef.current?.click();
                }}
              >
                {uploadState === 'committing'
                  ? 'Adding…'
                  : uploadState === 'synchronizing'
                    ? 'Refreshing…'
                    : `Upload new ${kind}…`}
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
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
