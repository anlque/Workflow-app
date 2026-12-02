import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';

import { Button, Icon } from '@/shared';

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
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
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

  useEffect(() => {
    if (!open) return undefined;
    queueMicrotask(() => {
      rootRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')
        ?.focus();
    });
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      rootRef.current
        ?.querySelector<HTMLButtonElement>('.asset-picker__trigger')
        ?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function handleMenuKey(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role^="menuitem"]:not(:disabled)',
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
    <div className="asset-picker" ref={rootRef}>
      <span className="field__label">{visibleLabel ?? label}</span>
      <Button
        type="button"
        variant="secondary"
        className="asset-picker__trigger"
        value={selectedToken}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span>
          {value === undefined
            ? 'None'
            : value.type === 'direct'
              ? (directAssets.find(({ id }) => id === value.assetId)?.name ??
                'Unavailable asset')
              : `${value.role}${unavailableRole === undefined ? '' : ' — unavailable'}`}
        </span>
        <Icon name="arrowDown" size={14} />
      </Button>
      {open ? (
        <div
          className="asset-picker__menu"
          id={menuId}
          role="menu"
          onKeyDown={handleMenuKey}
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={value === undefined}
            onClick={() => {
              onChange(undefined);
              setOpen(false);
              rootRef.current
                ?.querySelector<HTMLButtonElement>('.asset-picker__trigger')
                ?.focus();
            }}
          >
            None
          </button>
          <p className="asset-picker__group-label">Choose Asset directly</p>
          {directAssets.map((asset) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selectedToken === `direct:${asset.id}`}
              key={asset.id}
              onClick={() => {
                onChange({ type: 'direct', assetId: asset.id });
                setOpen(false);
                rootRef.current
                  ?.querySelector<HTMLButtonElement>('.asset-picker__trigger')
                  ?.focus();
              }}
            >
              {asset.name}
            </button>
          ))}
          <p className="asset-picker__group-label">Follow Role</p>
          {roleAssets.map(({ asset, role }) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selectedToken === `role:${assetRoleKey(role)}`}
              key={asset.id}
              onClick={() => {
                onChange({ type: 'role', role });
                setOpen(false);
                rootRef.current
                  ?.querySelector<HTMLButtonElement>('.asset-picker__trigger')
                  ?.focus();
              }}
            >
              {role} — {asset.name}
            </button>
          ))}
          {unavailableRole === undefined ? null : (
            <button type="button" role="menuitemradio" aria-checked disabled>
              {unavailableRole} — unavailable
            </button>
          )}
          {onUpload === undefined ||
          onSynchronizeUpload === undefined ? null : (
            <button
              type="button"
              role="menuitem"
              disabled={uploadState !== 'idle'}
              onClick={() => inputRef.current?.click()}
            >
              {uploadState === 'committing'
                ? 'Adding…'
                : uploadState === 'synchronizing'
                  ? 'Refreshing…'
                  : `Upload new ${kind}…`}
            </button>
          )}
        </div>
      ) : null}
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
