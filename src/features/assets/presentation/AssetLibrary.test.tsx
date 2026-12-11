import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import {
  createAsset,
  createAssetRole,
  type Asset,
  type AssetId,
  type AssetKind,
} from '../domain/Asset';
import type { AssetRetirementPreview } from '../application/AssetRetirement';
import { AssetLibrary } from './AssetLibrary';

async function chooseSelect(label: string, option: string) {
  const user = userEvent.setup();
  screen.getByRole('combobox', { name: label }).focus();
  await user.keyboard('{ArrowDown}');
  await user.click(screen.getByRole('option', { name: option }));
}

const image = createAsset({
  id: 'image-1',
  name: 'Forest',
  kind: 'image',
  mimeType: 'image/png',
  byteSize: 1_024,
  createdAt: 1_000,
});
const audio = createAsset({
  id: 'audio-1',
  name: 'Rain',
  kind: 'audio',
  mimeType: 'audio/mpeg',
  byteSize: 2_048,
  createdAt: 2_000,
});
const meadow = createAsset({
  id: 'image-2',
  name: 'Meadow',
  kind: 'image',
  mimeType: 'image/png',
  byteSize: 1_024,
  createdAt: 3_000,
});

function setup(
  overrides: Partial<{
    onImport(file: File, kind: AssetKind): Promise<void>;
    onDelete(id: AssetId): Promise<void>;
    onInspectRetirement(id: AssetId): Promise<AssetRetirementPreview>;
    assets: readonly Asset[];
    usageSummaries: ReadonlyMap<
      AssetId,
      {
        workflowCount: number;
        workflows: readonly { id: string; name: string }[];
        occurrences: number;
      }
    >;
    loadBlob(id: AssetId): Promise<Blob | null>;
  }> = {},
) {
  const assets = overrides.assets ?? [image, audio];
  const onImport = vi.fn<(file: File, kind: AssetKind) => Promise<void>>(
    overrides.onImport ?? (() => Promise.resolve()),
  );
  const onDelete = vi.fn<(id: AssetId) => Promise<void>>(
    overrides.onDelete ?? (() => Promise.resolve()),
  );
  const view = render(
    <AssetLibrary
      assets={assets}
      {...(overrides.usageSummaries === undefined
        ? {}
        : { usageSummaries: overrides.usageSummaries })}
      onImport={onImport}
      onInspectRetirement={
        overrides.onInspectRetirement ??
        ((id) =>
          Promise.resolve({
            asset: assets.find((asset) => asset.id === id) ?? image,
            usages: [],
          }))
      }
      onRetire={(_, choice) =>
        onDelete(choice.type === 'existing' ? choice.assetId : image.id)
      }
      onSynchronizeRetirement={() => Promise.resolve()}
      createRetirementUploadInput={(file, kind) => ({
        id: 'uploaded',
        name: file.name,
        kind,
        blob: file,
        createdAt: 1,
      })}
      onInspectRoleChange={(assetId, value) => {
        const target = assets.find(({ id }) => id === assetId);
        if (target === undefined) return Promise.reject(new Error('missing'));
        return Promise.resolve({
          target,
          role: createAssetRole(value),
          action: 'create',
          currentOwner: null,
          affectedWorkflowCount: 0,
          expectedKinds: [],
        });
      }}
      onApplyRoleChange={() => Promise.resolve()}
      onSynchronizeRoleChange={() => Promise.resolve()}
      loadBlob={overrides.loadBlob ?? (() => Promise.resolve(null))}
      createObjectUrl={() => 'blob:asset'}
      revokeObjectUrl={() => undefined}
    />,
  );
  return { onImport, onDelete, view };
}

describe('AssetLibrary', () => {
  test('filters by name, kind and canonical Role without mutating source order', async () => {
    const user = userEvent.setup();
    const forest = createAsset({ ...image, role: 'Hero Scene' });
    const rainfall = createAsset({ ...audio, role: 'AMBIENT' });
    const source = [rainfall, meadow, forest];
    setup({ assets: source });

    await user.type(
      screen.getByRole('searchbox', { name: 'Search assets' }),
      'FOREST',
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(
      screen.getByRole('listitem', { name: 'Image: Forest' }),
    ).toBeVisible();
    await user.clear(screen.getByRole('searchbox', { name: 'Search assets' }));

    await user.click(screen.getByRole('radio', { name: 'Audio' }));
    expect(screen.getByRole('listitem', { name: 'Audio: Rain' })).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Images' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'All' }));

    await chooseSelect('Filter Assets by Role', 'Hero Scene');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(
      screen.getByRole('listitem', { name: 'Image: Forest' }),
    ).toBeVisible();
    expect(source.map(({ id }) => id)).toEqual([audio.id, meadow.id, image.id]);
  });

  test('shows only loaded metadata and real Workflow usage in the selected drawer', async () => {
    const usageSummaries = new Map([
      [
        image.id,
        {
          workflowCount: 2,
          workflows: [
            { id: 'deep-work', name: 'Deep work' },
            { id: 'writing-ritual', name: 'Writing ritual' },
          ],
          occurrences: 3,
        },
      ],
    ]);
    setup({
      assets: [image],
      usageSummaries,
      loadBlob: () => Promise.resolve(new Blob(['image'])),
    });

    const details = screen.getByRole('complementary', {
      name: 'Asset details',
    });
    expect(details).not.toHaveTextContent('×');
    const [preview] = await screen.findAllByRole('img', {
      name: 'Preview of Forest',
    });
    expect(preview).toBeDefined();
    Object.defineProperties(preview, {
      naturalWidth: { value: 1_920 },
      naturalHeight: { value: 1_080 },
    });
    fireEvent.load(preview as HTMLImageElement);

    expect(details).toHaveTextContent('1920 × 1080');
    expect(details).toHaveTextContent('Used in 2 Workflows');
    expect(details).toHaveTextContent('3 uses');
    expect(details).toHaveTextContent('Deep work');
    expect(details).toHaveTextContent('Writing ritual');
  });

  test('resets a Role filter when that Role disappears from the catalog', async () => {
    const user = userEvent.setup();
    const forest = createAsset({ ...image, role: 'Hero Scene' });
    const { view } = setup({ assets: [forest, audio] });
    const roleFilter = screen.getByRole('combobox', {
      name: 'Filter Assets by Role',
    });
    roleFilter.focus();
    await user.keyboard('{ArrowDown}');
    await user.click(screen.getByRole('option', { name: 'Hero Scene' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);

    view.rerender(
      <AssetLibrary
        assets={[image, audio]}
        onImport={() => Promise.resolve()}
        onInspectRetirement={(id) =>
          Promise.resolve({
            asset: id === image.id ? image : audio,
            usages: [],
          })
        }
        onRetire={() => Promise.resolve()}
        onSynchronizeRetirement={() => Promise.resolve()}
        createRetirementUploadInput={(file, kind) => ({
          id: 'uploaded',
          name: file.name,
          kind,
          blob: file,
          createdAt: 1,
        })}
        onInspectRoleChange={() => Promise.reject(new Error('unused'))}
        onApplyRoleChange={() => Promise.resolve()}
        onSynchronizeRoleChange={() => Promise.resolve()}
        loadBlob={() => Promise.resolve(null)}
        createObjectUrl={() => 'blob:asset'}
        revokeObjectUrl={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(roleFilter).toHaveValue('all');
    });
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  test('explains that Workflows follow the Asset owning a Role', () => {
    setup();
    expect(
      screen.getByText(
        'A Role lets Workflows follow whichever Asset owns that name.',
      ),
    ).toBeVisible();
  });
  test('keeps an audio preview URL across equivalent catalog rerenders', async () => {
    const blob = new Blob(['audio'], { type: 'audio/mpeg' });
    const createObjectUrl = vi.fn(() => 'blob:rain');
    const revokeObjectUrl = vi.fn();
    const view = render(
      <AssetLibrary
        assets={[audio]}
        onImport={() => Promise.resolve()}
        onInspectRetirement={() =>
          Promise.resolve({ asset: audio, usages: [] })
        }
        onRetire={() => Promise.resolve()}
        onSynchronizeRetirement={() => Promise.resolve()}
        createRetirementUploadInput={(file, kind) => ({
          id: 'uploaded',
          name: file.name,
          kind,
          blob: file,
          createdAt: 1,
        })}
        onInspectRoleChange={() => Promise.reject(new Error('unused'))}
        onApplyRoleChange={() => Promise.resolve()}
        onSynchronizeRoleChange={() => Promise.resolve()}
        loadBlob={() => Promise.resolve(blob)}
        createObjectUrl={createObjectUrl}
        revokeObjectUrl={revokeObjectUrl}
      />,
    );
    const playing = await screen.findByLabelText('Preview Rain');
    expect(playing.closest('button')).toBeNull();
    expect(
      within(screen.getByRole('listitem', { name: 'Audio: Rain' })).getByRole(
        'button',
        { name: 'Select Rain' },
      ),
    ).toBeVisible();
    (playing as HTMLAudioElement).currentTime = 9;

    view.rerender(
      <AssetLibrary
        assets={[audio]}
        onImport={() => Promise.resolve()}
        onInspectRetirement={() =>
          Promise.resolve({ asset: audio, usages: [] })
        }
        onRetire={() => Promise.resolve()}
        onSynchronizeRetirement={() => Promise.resolve()}
        createRetirementUploadInput={(file, kind) => ({
          id: 'uploaded',
          name: file.name,
          kind,
          blob: file,
          createdAt: 1,
        })}
        onInspectRoleChange={() => Promise.reject(new Error('unused'))}
        onApplyRoleChange={() => Promise.resolve()}
        onSynchronizeRoleChange={() => Promise.resolve()}
        loadBlob={() => Promise.resolve(blob)}
        createObjectUrl={createObjectUrl}
        revokeObjectUrl={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Preview Rain')).toBe(playing);
    expect((playing as HTMLAudioElement).currentTime).toBe(9);
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).not.toHaveBeenCalled();
  });

  test('identifies image and audio Assets accessibly', () => {
    setup();

    const imageItem = screen.getByRole('listitem', { name: 'Image: Forest' });
    const audioItem = screen.getByRole('listitem', { name: 'Audio: Rain' });
    expect(imageItem).toHaveTextContent('1 KB');
    expect(audioItem).toHaveTextContent('2 KB');
  });

  test('separates media kinds and shows the selected Asset in a detail panel', async () => {
    const user = userEvent.setup();
    setup();

    expect(
      within(screen.getByRole('group', { name: 'Images' })).getByRole(
        'button',
        { name: 'Select Forest' },
      ),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(screen.getByRole('group', { name: 'Audio' })).getByRole('button', {
        name: 'Select Rain',
      }),
    ).toBeVisible();

    const details = screen.getByRole('complementary', {
      name: 'Asset details',
    });
    expect(details).toHaveTextContent('Forest');
    expect(details).toHaveTextContent('Image · 1 KB');

    await user.click(screen.getByRole('button', { name: 'Select Rain' }));
    expect(details).toHaveTextContent('Rain');
    expect(details).toHaveTextContent('Audio · 2 KB');
    expect(screen.getByRole('button', { name: 'Select Rain' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('searchbox', { name: 'Search assets' }),
    ).toBeVisible();
  });

  test('keeps image cards selectable while audio uses compact independent controls', () => {
    setup();

    const images = screen.getByRole('group', { name: 'Images' });
    const audioGroup = screen.getByRole('group', { name: 'Audio' });
    expect(within(images).getByRole('list')).toHaveClass('asset-list--images');
    expect(within(audioGroup).getByRole('list')).toHaveClass(
      'asset-list--audio',
    );
    expect(
      within(audioGroup).getByRole('button', { name: 'Select Rain' }),
    ).not.toContainElement(within(audioGroup).queryByLabelText('Preview Rain'));
  });

  test('opens Role management from an Asset card', async () => {
    const user = userEvent.setup();
    setup();
    expect(
      within(
        screen.getByRole('complementary', { name: 'Asset details' }),
      ).getByText('Role: No Role'),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Manage role for Forest' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Manage Role for Forest' }),
    ).toBeVisible();
  });

  test('keeps Role and retirement flows available for an unselected Asset', async () => {
    const user = userEvent.setup();
    setup();

    await user.click(
      screen.getByRole('button', { name: 'More actions for Rain' }),
    );
    expect(
      screen.getByRole('menu').closest('[data-radix-popper-content-wrapper]')
        ?.parentElement,
    ).toBe(document.body);
    await user.click(
      screen.getByRole('menuitem', { name: 'Manage role for Rain' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Manage Role for Rain' }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(
      screen.getByRole('button', { name: 'More actions for Rain' }),
    );
    await user.click(screen.getByRole('menuitem', { name: 'Retire Rain' }));
    expect(screen.getByRole('dialog', { name: 'Retire Rain' })).toBeVisible();
  });

  test('supports keyboard navigation and Escape in Asset overflow', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', {
      name: 'More actions for Rain',
    });

    trigger.focus();
    await user.keyboard('{Enter}');
    const manage = screen.getByRole('menuitem', {
      name: 'Manage role for Rain',
    });
    const retire = screen.getByRole('menuitem', { name: 'Retire Rain' });
    expect(manage).toHaveFocus();
    await user.keyboard('{End}');
    expect(retire).toHaveFocus();
    await user.keyboard('{Home}');
    expect(manage).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });

  test('closes an Asset overflow when that Asset is selected', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', {
      name: 'More actions for Rain',
    });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Select Rain' }));

    expect(screen.queryByRole('menu')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'More actions for Rain' }),
    ).toBeNull();
  });

  test('does not restore overflow after its Asset leaves and returns to the filtered projection', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', {
      name: 'More actions for Rain',
    });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('radio', { name: 'Images' }));
    expect(screen.queryByRole('button', { name: 'Select Rain' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'All' }));

    const restoredTrigger = screen.getByRole('button', {
      name: 'More actions for Rain',
    });
    expect(restoredTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('menuitem', { name: 'Manage role for Rain' }),
    ).toBeNull();
  });

  test('restores the invoking Role button after Cancel', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', {
      name: 'Manage role for Forest',
    });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(trigger).toHaveFocus();
  });

  test('restores the invoking Role button after a successful change', async () => {
    const user = userEvent.setup();
    render(
      <AssetLibrary
        assets={[image]}
        onImport={() => Promise.resolve()}
        onInspectRetirement={() =>
          Promise.resolve({ asset: image, usages: [] })
        }
        onRetire={() => Promise.resolve()}
        onSynchronizeRetirement={() => Promise.resolve()}
        createRetirementUploadInput={(file, kind) => ({
          id: 'uploaded',
          name: file.name,
          kind,
          blob: file,
          createdAt: 1,
        })}
        onInspectRoleChange={(_, value) =>
          Promise.resolve({
            target: image,
            role: createAssetRole(value),
            action: 'create',
            currentOwner: null,
            affectedWorkflowCount: 0,
            expectedKinds: [],
          })
        }
        onApplyRoleChange={() => Promise.resolve()}
        onSynchronizeRoleChange={() => Promise.resolve()}
        loadBlob={() => Promise.resolve(null)}
        createObjectUrl={() => 'blob:asset'}
        revokeObjectUrl={() => undefined}
      />,
    );
    const trigger = screen.getByRole('button', {
      name: 'Manage role for Forest',
    });
    await user.click(trigger);
    await user.type(screen.getByRole('textbox', { name: 'Role' }), 'Hero');
    await user.click(screen.getByRole('button', { name: 'Review role' }));
    await user.click(screen.getByRole('button', { name: 'Assign role' }));
    expect(trigger).toHaveFocus();
  });

  test('infers the media kind and imports a supported file', async () => {
    const user = userEvent.setup();
    const { onImport } = setup();
    const file = new File(['x'], 'forest.png', { type: 'image/png' });

    await user.upload(screen.getByLabelText('Add local image or audio'), file);

    expect(onImport).toHaveBeenCalledWith(file, 'image');
  });

  test('rejects unsupported files before invoking the use case', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { onImport } = setup();
    const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });

    await user.upload(screen.getByLabelText('Add local image or audio'), file);

    expect(onImport).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose a supported image or audio file.',
    );
  });

  test('shows affected Workflows before retirement', async () => {
    const user = userEvent.setup();
    setup({
      onInspectRetirement: () =>
        Promise.resolve({
          asset: image,
          usages: [
            {
              workflowId: 'workflow-1',
              workflowName: 'Deep work',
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
    });

    await user.click(screen.getByRole('button', { name: 'Retire Forest' }));
    await user.click(screen.getByRole('button', { name: 'Review usage' }));

    expect(await screen.findByText(/1 reference in 1 Workflow/)).toBeVisible();
    expect(screen.getByText(/Deep work: 1 direct/)).toBeVisible();
  });

  test('keeps the deletion dialog open with the active Session error', async () => {
    const user = userEvent.setup();
    setup({
      onInspectRetirement: () =>
        Promise.reject(
          new Error(
            'This Asset is used by the active Session. Stop the Session or wait for it to finish before deleting it.',
          ),
        ),
    });

    await user.click(screen.getByRole('button', { name: 'Retire Forest' }));
    await user.click(screen.getByRole('button', { name: 'Review usage' }));

    const dialog = screen.getByRole('dialog', { name: 'Retire Forest' });
    expect(dialog).toBeVisible();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This Asset is used by the active Session. Stop the Session or wait for it to finish before deleting it.',
    );
    expect(
      within(screen.getByRole('dialog', { name: 'Retire Forest' })).getByRole(
        'heading',
        { name: 'Retire Forest' },
      ),
    ).toBeVisible();
  });

  test('retires after explicitly choosing optional-reference removal', async () => {
    const user = userEvent.setup();
    const { onDelete } = setup();

    await user.click(screen.getByRole('button', { name: 'Retire Forest' }));
    await user.click(screen.getByRole('button', { name: 'Review usage' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(
      screen.getByRole('radio', { name: 'Remove optional references' }),
    );
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));

    expect(onDelete).toHaveBeenCalledWith(image.id);
    expect(
      screen.queryByRole('dialog', { name: 'Retire Forest' }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Add local image or audio')).toHaveFocus();
    });
  });

  test('restores the retirement trigger after Cancel', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', { name: 'Retire Forest' });

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(trigger).toHaveFocus();
  });

  test('focuses the surviving replacement after successful retirement', async () => {
    const user = userEvent.setup();
    setup({ assets: [image, meadow] });

    await user.click(screen.getByRole('button', { name: 'Retire Forest' }));
    await user.click(screen.getByRole('button', { name: 'Review usage' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await chooseSelect('Replacement Asset', meadow.name);
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Retire Meadow' }),
      ).toHaveFocus();
    });
  });
});
