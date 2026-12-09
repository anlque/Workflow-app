import { useEffect, useRef, useState } from 'react';

import { Button, PauseIcon, PlayIcon } from '@/shared';

import type { Asset, AssetId } from '../domain/Asset';

export type AssetPreviewMetadata =
  | Readonly<{ kind: 'image'; width: number; height: number }>
  | Readonly<{ kind: 'audio'; durationSeconds: number }>;

export type AssetPreviewProps = Readonly<{
  asset: Asset;
  loadBlob(id: AssetId): Promise<Blob | null>;
  createObjectUrl(blob: Blob): string;
  revokeObjectUrl(url: string): void;
  onMetadata?(metadata: AssetPreviewMetadata): void;
  audioPresentation?: 'native' | 'compact';
}>;

export function AssetPreview({
  asset,
  loadBlob,
  createObjectUrl,
  revokeObjectUrl,
  onMetadata,
  audioPresentation = 'native',
}: AssetPreviewProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const callbacks = useRef({ loadBlob, createObjectUrl, revokeObjectUrl });
  callbacks.current = { loadBlob, createObjectUrl, revokeObjectUrl };

  useEffect(() => {
    let active = true;
    let ownedUrl: string | null = null;
    const owner = callbacks.current;
    setUrl(null);
    setUnavailable(false);
    setPlaying(false);
    void owner.loadBlob(asset.id).then((blob) => {
      if (!active) return;
      if (blob === null) {
        setUnavailable(true);
        return;
      }
      ownedUrl = owner.createObjectUrl(blob);
      setUrl(ownedUrl);
    });
    return () => {
      active = false;
      if (ownedUrl !== null) owner.revokeObjectUrl(ownedUrl);
    };
  }, [asset.id]);

  if (unavailable) {
    return <p className="asset-preview__empty">Preview unavailable</p>;
  }
  if (url === null) {
    return <p className="asset-preview__empty">Loading preview…</p>;
  }
  if (asset.kind === 'image') {
    return (
      <img
        className="asset-preview__image"
        src={url}
        alt={`Preview of ${asset.name}`}
        onLoad={(event) => {
          const { naturalWidth: width, naturalHeight: height } =
            event.currentTarget;
          if (
            Number.isFinite(width) &&
            width > 0 &&
            Number.isFinite(height) &&
            height > 0
          ) {
            onMetadata?.({ kind: 'image', width, height });
          }
        }}
      />
    );
  }
  const reportAudioMetadata = (element: HTMLAudioElement): void => {
    const { duration } = element;
    if (Number.isFinite(duration) && duration > 0) {
      onMetadata?.({ kind: 'audio', durationSeconds: duration });
    }
  };
  if (audioPresentation === 'compact') {
    const PlaybackIcon = playing ? PauseIcon : PlayIcon;
    return (
      <>
        <audio
          ref={audioRef}
          className="asset-preview__audio asset-preview__audio--compact"
          src={url}
          aria-hidden="true"
          onPlay={() => {
            setPlaying(true);
          }}
          onPause={() => {
            setPlaying(false);
          }}
          onEnded={() => {
            setPlaying(false);
          }}
          onLoadedMetadata={(event) => {
            reportAudioMetadata(event.currentTarget);
          }}
        />
        <Button
          type="button"
          variant="quiet"
          iconOnly
          aria-label={`${playing ? 'Pause' : 'Play'} ${asset.name}`}
          onClick={() => {
            const audio = audioRef.current;
            if (audio === null) return;
            if (playing) {
              audio.pause();
              setPlaying(false);
              return;
            }
            void audio.play().catch(() => {
              // Playback state is synchronized only by media events.
            });
          }}
        >
          <PlaybackIcon size={16} />
        </Button>
      </>
    );
  }
  return (
    <audio
      className="asset-preview__audio"
      src={url}
      controls
      aria-label={`Preview ${asset.name}`}
      onLoadedMetadata={(event) => {
        reportAudioMetadata(event.currentTarget);
      }}
    />
  );
}
