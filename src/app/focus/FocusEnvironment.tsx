import { useEffect, useState, type CSSProperties } from 'react';

import type { AssetId } from '@/features/assets';
import type { Environment } from '@/features/workflow';
import { Button } from '@/shared';

import {
  useAmbientAudio,
  type AmbientAudioDeviceChanges,
} from './useAmbientAudio';

export type FocusEnvironmentProps = Readonly<{
  environment: Environment;
  reducedMotion: boolean;
  playing: boolean;
  volume: number;
  backgroundBlurPx?: number;
  backgroundBrightnessPercent?: number;
  deviceChanges?: AmbientAudioDeviceChanges | null;
  loadAssetUrl(id: AssetId): Promise<string | null>;
  releaseAssetUrl(url: string): void;
}>;

type FocusBackdropStyle = CSSProperties & {
  '--focus-background-blur': `${number}px`;
  '--focus-background-brightness': `${number}%`;
};

function pixels(value: number): `${number}px` {
  return `${String(value)}px` as `${number}px`;
}

function percent(value: number): `${number}%` {
  return `${String(value)}%` as `${number}%`;
}

function useAssetUrl(
  id: AssetId | undefined,
  load: (id: AssetId) => Promise<string | null>,
  release: (url: string) => void,
): Readonly<{ url: string | null; unavailable: boolean }> {
  const [url, setUrl] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let acquiredUrl: string | null = null;
    setUrl(null);
    setUnavailable(false);
    if (id === undefined) return;
    void load(id).then(
      (value) => {
        if (value === null) {
          if (active) setUnavailable(true);
          return;
        }
        acquiredUrl = value;
        if (active) setUrl(value);
        else release(value);
      },
      () => {
        if (active) setUnavailable(true);
      },
    );
    return () => {
      active = false;
      if (acquiredUrl !== null) release(acquiredUrl);
    };
  }, [id, load, release]);

  return { url, unavailable };
}

export function FocusEnvironment({
  environment,
  reducedMotion,
  playing,
  volume,
  backgroundBlurPx = 0,
  backgroundBrightnessPercent = 100,
  deviceChanges,
  loadAssetUrl,
  releaseAssetUrl,
}: FocusEnvironmentProps) {
  const image = useAssetUrl(
    environment.backgroundAsset?.type === 'direct'
      ? environment.backgroundAsset.assetId
      : undefined,
    loadAssetUrl,
    releaseAssetUrl,
  );
  const audio = useAssetUrl(
    environment.audioAsset?.type === 'direct'
      ? environment.audioAsset.assetId
      : undefined,
    loadAssetUrl,
    releaseAssetUrl,
  );
  const ambientAudio = useAmbientAudio({
    sourceUrl: audio.url,
    playing,
    volume,
    ...(deviceChanges === undefined ? {} : { deviceChanges }),
  });
  const backdropStyle: FocusBackdropStyle = {
    backgroundColor: environment.backgroundColor,
    '--focus-background-blur': pixels(backgroundBlurPx),
    '--focus-background-brightness': percent(backgroundBrightnessPercent),
  };

  return (
    <>
      <div
        className="focus-environment"
        data-testid="focus-environment"
        data-reduced-motion={String(reducedMotion)}
      >
        <div
          className="focus-environment__backdrop"
          data-testid="focus-environment-backdrop"
          style={backdropStyle}
        >
          {image.url === null ? null : <img src={image.url} alt="" />}
        </div>
        {ambientAudio.sourceUrl === null ? null : (
          <audio
            ref={ambientAudio.audioRef}
            src={ambientAudio.sourceUrl}
            loop
            hidden
            aria-hidden="true"
          />
        )}
      </div>
      <div className="focus-environment__controls">
        {ambientAudio.state === 'blocked' ? (
          <Button
            variant="secondary"
            onClick={() => void ambientAudio.enable()}
          >
            Enable audio
          </Button>
        ) : null}
        {ambientAudio.state === 'recovery-blocked' ? (
          <Button
            variant="secondary"
            onClick={() => void ambientAudio.resume()}
          >
            Resume audio
          </Button>
        ) : null}
        {image.unavailable || audio.unavailable ? (
          <p className="focus-environment__status" role="status">
            A focus environment asset is unavailable.
          </p>
        ) : null}
      </div>
    </>
  );
}
