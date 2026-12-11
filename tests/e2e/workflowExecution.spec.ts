import type { Locator, Page } from '@playwright/test';

import {
  expect,
  expireActiveSessionDeadline,
  openNewWorkflow,
  selectAssetPickerOption,
  test,
} from './extensionFixture';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
  'base64',
);

async function expectViewportCentered(dialog: Locator): Promise<void> {
  const offset = await dialog.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      horizontal: Math.abs(bounds.left + bounds.width / 2 - innerWidth / 2),
      vertical: Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2),
    };
  });
  expect(offset.horizontal).toBeLessThan(2);
  expect(offset.vertical).toBeLessThan(2);
}

async function activeSessionSummary(page: Page) {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('locusora');
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error('Opening IndexedDB failed.'));
      };
    });
    const record = await new Promise<{
      session: {
        id: string;
        currentPhaseIndex: number;
        status: string;
        phaseStartedAt?: number;
        phaseEndsAt?: number;
        rewardCommandReceipts: unknown[];
        restartCommandReceipts: unknown[];
        rewardRitual?: unknown;
        activeBonusPhase?: unknown;
        workflow: { phases: unknown[] };
      };
    }>((resolve, reject) => {
      const request = database
        .transaction('sessions', 'readonly')
        .objectStore('sessions')
        .index('active')
        .get(1);
      request.onsuccess = () => {
        const result: unknown = request.result;
        if (typeof result !== 'object' || result === null) {
          reject(new Error('Active Session record was not found.'));
          return;
        }
        resolve(
          result as {
            session: {
              id: string;
              currentPhaseIndex: number;
              status: string;
              phaseStartedAt?: number;
              phaseEndsAt?: number;
              rewardCommandReceipts: unknown[];
              restartCommandReceipts: unknown[];
              rewardRitual?: unknown;
              activeBonusPhase?: unknown;
              workflow: { phases: unknown[] };
            };
          },
        );
      };
      request.onerror = () => {
        reject(request.error ?? new Error('Reading active Session failed.'));
      };
    });
    database.close();
    return record.session;
  });
}

async function activeSessionPhases(page: Page) {
  const session = await activeSessionSummary(page);
  if (!Array.isArray(session.workflow.phases)) {
    throw new Error('Active Session Workflow phases are invalid.');
  }
  return { sessionId: session.id, phases: session.workflow.phases };
}

async function openPhaseAction(
  page: Page,
  phaseNumber: number,
  actionName: string,
): Promise<void> {
  await page
    .getByRole('button', {
      name: new RegExp(
        `^More actions for Phase ${String(phaseNumber)}(?::| ·)`,
        'u',
      ),
    })
    .click();
  await page.getByRole('menuitem', { name: actionName }).click();
}

async function openAssetAction(
  page: Page,
  assetName: string,
  actionName: string,
): Promise<void> {
  await page
    .getByRole('button', { name: `More actions for ${assetName}` })
    .click();
  await page.getByRole('menuitem', { name: actionName }).click();
}

test('loads every MVP extension surface in an isolated profile', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await expect(options).toHaveTitle('Locusora Workflow Studio');
  await expect(
    options.locator('.workflow-studio-shell__brand-name'),
  ).toHaveText('Locusora');
  await expect(options.getByRole('heading', { level: 1 })).toHaveCount(1);

  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);
  await expect(sidePanel).toHaveTitle('Locusora');
  await expect(
    sidePanel.getByRole('heading', { name: 'Locusora' }),
  ).toBeVisible();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await expect(focus).toHaveTitle('Locusora focus');
  await expect(
    focus.getByRole('heading', { name: 'Choose a Workflow' }),
  ).toBeVisible();
});

test('keeps Workflow discovery and primary actions operable at narrow widths', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  const workflows = options.getByRole('tab', { name: 'Workflows' });
  await expect(workflows).toBeVisible();
  await workflows.click();

  await expect(
    options.getByRole('searchbox', { name: 'Search workflows' }),
  ).toBeVisible();
  await expect(
    options.getByRole('combobox', { name: 'Sort workflows' }),
  ).toHaveValue('manual');
  const fileChooserPromise = options.waitForEvent('filechooser');
  await options
    .getByRole('button', { name: 'Import workflow', exact: true })
    .click();
  await fileChooserPromise;

  const rows = options.locator('.workflow-list__item');
  expect(await rows.count()).toBeGreaterThan(0);
  const firstRow = rows.first();
  await expect(firstRow.locator('.workflow-list__thumbnail')).toBeVisible();
  await expect(firstRow.locator('.workflow-list__metadata')).toContainText(
    /(?:sec|min|hr)/u,
  );
  const name = await firstRow.getAttribute('aria-label');
  if (name === null) throw new Error('Workflow row name is unavailable.');

  const downloadPromise = options.waitForEvent('download');
  await options.getByRole('button', { name: `Export ${name}` }).click();
  await downloadPromise;

  const detailedRows = options
    .getByRole('group', { name: 'Detailed' })
    .locator('.workflow-list__item');
  expect(await detailedRows.count()).toBeGreaterThan(1);
  const movedName = await detailedRows.nth(1).getAttribute('aria-label');
  if (movedName === null)
    throw new Error('Reorder target name is unavailable.');
  await options
    .getByRole('button', { name: `More actions for ${movedName}` })
    .click();
  await options.getByRole('menuitem', { name: `Move ${movedName} up` }).click();
  await expect(detailedRows.first()).toHaveAttribute('aria-label', movedName);

  await options
    .getByRole('searchbox', { name: 'Search workflows' })
    .fill(name.toUpperCase());
  await expect(options.locator('.workflow-list__item')).toHaveCount(1);
  await options.getByRole('searchbox', { name: 'Search workflows' }).fill('');
  await options.getByRole('combobox', { name: 'Sort workflows' }).click();
  await options.getByRole('option', { name: 'Name A–Z' }).click();
  await options
    .getByRole('button', { name: `More actions for ${name}` })
    .click();
  await expect(
    options.getByRole('menuitem', { name: `Duplicate ${name}` }),
  ).toBeVisible();
  await expect(
    options.getByRole('menuitem', { name: `Delete ${name}` }),
  ).toBeVisible();
  await expect(
    options.getByRole('menuitem', { name: `Move ${name} up` }),
  ).toHaveCount(0);

  await options.setViewportSize({ width: 640, height: 720 });
  const open = options.getByRole('button', { name: `Open ${name}` });
  await expect(open).toBeVisible();
  expect(
    await options.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(640);
});

test('creates, reopens and starts a Quick Workflow', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Quick setup' }).click();
  await options.getByLabel('Workflow name').fill('Quick writing');
  await options
    .getByRole('spinbutton', { name: 'Cycles', exact: true })
    .fill('3');
  await options.getByLabel('Focus duration in minutes').fill('30');
  await options.getByLabel('Short Break duration in minutes').fill('5.5');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await expect(
    options.getByRole('button', { name: 'Open Quick writing' }),
  ).toBeVisible();

  await options.reload();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await options.getByRole('button', { name: 'Open Quick writing' }).click();
  await expect(
    options.getByRole('spinbutton', { name: 'Cycles', exact: true }),
  ).toHaveValue('3');
  await expect(options.getByLabel('Focus duration in minutes')).toHaveValue(
    '30',
  );
  await expect(options.getByRole('button', { name: 'Setup mode' })).toHaveText(
    /Quick setup/u,
  );
  await options.setViewportSize({ width: 640, height: 700 });
  const saveButton = options.getByRole('button', { name: 'Save workflow' });
  expect(
    await saveButton.evaluate(
      (element) => getComputedStyle(element).whiteSpace,
    ),
  ).toBe('nowrap');
  expect(
    await options.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(640);
  await options.setViewportSize({ width: 500, height: 700 });
  expect(
    await options.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(500);

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: Quick writing' })
    .click();
  await expect(
    focus.getByRole('heading', { name: 'Quick writing' }),
  ).toBeVisible();
});

test('keeps the Quick recipe readable beside the desktop Reward side sheet', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.setViewportSize({ width: 1601, height: 1200 });
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Quick setup' }).click();
  await options.getByRole('checkbox', { name: 'Use Reward Dice' }).check();
  const recipe = options.getByRole('region', { name: 'Session recipe' });
  const cycles = options.getByRole('spinbutton', {
    name: 'Cycles',
    exact: true,
  });
  const editor = options.locator('.workflow-workspace__editor');
  const configureSides = options.getByRole('button', {
    name: 'Configure sides',
  });
  await configureSides.scrollIntoViewIfNeeded();
  const recipeBefore = await recipe.boundingBox();
  const cyclesBefore = await cycles.boundingBox();
  const editorBefore = await editor.boundingBox();
  const viewportBefore = await options.evaluate(() => ({
    scrollX,
    scrollY,
    clientWidth: document.documentElement.clientWidth,
  }));
  await configureSides.click();
  const animationSamples = await options.evaluate(async () => {
    type Bounds = Readonly<{
      x: number;
      y: number;
      width: number;
      height: number;
    }>;
    const readBounds = (element: Element | null): Bounds | undefined => {
      if (element === null) return undefined;
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    const samples: {
      editor: Bounds | undefined;
      recipe: Bounds | undefined;
      scrollX: number;
      scrollY: number;
      clientWidth: number;
    }[] = [];
    for (let index = 0; index < 10; index += 1) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
      const editorElement = document.querySelector(
        '.workflow-workspace__editor',
      );
      const recipeElement = document.querySelector('.quick-setup__recipe');
      samples.push({
        editor: readBounds(editorElement),
        recipe: readBounds(recipeElement),
        scrollX,
        scrollY,
        clientWidth: document.documentElement.clientWidth,
      });
    }
    return samples;
  });
  expect(editorBefore).not.toBeNull();
  expect(recipeBefore).not.toBeNull();
  for (const sample of animationSamples) {
    expect(sample.editor).toMatchObject(editorBefore ?? {});
    expect(sample.recipe).toMatchObject(recipeBefore ?? {});
    expect({
      scrollX: sample.scrollX,
      scrollY: sample.scrollY,
      clientWidth: sample.clientWidth,
    }).toEqual(viewportBefore);
  }
  for (let index = 0; index < 3; index += 1) {
    await options.getByRole('button', { name: 'Add side' }).click();
  }

  const drawer = options.getByRole('dialog', { name: 'Reward sides drawer' });
  await expect(drawer).toHaveJSProperty('tagName', 'DIV');
  expect(
    await drawer.evaluate((element) => element.parentElement === document.body),
  ).toBe(true);
  await options.getByLabel('Workflow name').click();
  await expect(drawer).toBeVisible();
  const topBar = options.locator('.workflow-studio-shell__top-bar');
  const footer = drawer.locator('.quick-reward-drawer__footer');
  const body = drawer.locator('.quick-reward-drawer__sides');
  const [recipeBox, cyclesBox, drawerBox, footerBox, topBarBox] =
    await Promise.all([
      recipe.boundingBox(),
      cycles.boundingBox(),
      drawer.boundingBox(),
      footer.boundingBox(),
      topBar.boundingBox(),
    ]);
  expect(recipeBox).not.toBeNull();
  expect(cyclesBox).not.toBeNull();
  expect(drawerBox).not.toBeNull();
  expect(footerBox).not.toBeNull();
  expect(topBarBox).not.toBeNull();
  expect(recipeBox).toEqual(recipeBefore);
  expect(cyclesBox).toEqual(cyclesBefore);
  expect(drawerBox?.x ?? 0).toBeGreaterThan(800);
  expect(drawerBox?.y).toBe(0);
  expect(drawerBox?.height).toBe(1200);
  expect(
    await drawer.evaluate((element) => getComputedStyle(element).borderRadius),
  ).toBe('0px');
  expect(drawerBox?.y ?? 0).toBeLessThan(
    (topBarBox?.y ?? 0) + (topBarBox?.height ?? 0),
  );
  expect((footerBox?.y ?? 0) + (footerBox?.height ?? 0)).toBeLessThanOrEqual(
    1200,
  );
  await expect(body).toHaveCSS('overflow-y', 'auto');
  const firstRewardRow = drawer.locator('.quick-reward-side').first();
  const rewardRowItems = [
    firstRewardRow.getByLabel('Reward side 1 icon'),
    firstRewardRow.getByLabel('Reward side 1 title'),
    firstRewardRow.getByLabel('Reward side 1 probability'),
    firstRewardRow.getByRole('button', { name: 'Remove Reward side 1' }),
  ];
  const rewardRowBoxes = await Promise.all(
    rewardRowItems.map((item) => item.boundingBox()),
  );
  expect(rewardRowBoxes.every((box) => box !== null)).toBe(true);
  const rewardRowCenters = rewardRowBoxes.map(
    (box) => (box?.y ?? 0) + (box?.height ?? 0) / 2,
  );
  expect(
    Math.max(...rewardRowCenters) - Math.min(...rewardRowCenters),
  ).toBeLessThan(12);
  for (const label of ['Image', 'Audio', 'Color']) {
    const labelBox = await options
      .getByRole('region', { name: 'Focus assets' })
      .getByText(label, { exact: true })
      .boundingBox();
    expect(labelBox).not.toBeNull();
    expect(labelBox?.height ?? 0).toBeLessThanOrEqual(24);
  }
  await expect(
    options.getByRole('region', { name: 'Generated rhythm preview' }),
  ).toBeInViewport();
  const guidance = options.locator('.quick-setup__guidance');
  await expect(guidance).toBeInViewport();
  const guidanceBox = await guidance.boundingBox();
  expect(guidanceBox).not.toBeNull();
  expect(
    (guidanceBox?.y ?? 0) + (guidanceBox?.height ?? 0),
  ).toBeLessThanOrEqual(1200);

  await options.setViewportSize({ width: 1024, height: 720 });
  await expect(drawer).toHaveAttribute('data-modal', 'true');
  await expect(drawer).toHaveJSProperty('tagName', 'DIV');
  await expect(options.locator('.quick-reward-drawer__overlay')).toBeVisible();
  const narrowDrawerBox = await drawer.boundingBox();
  expect(narrowDrawerBox).not.toBeNull();
  expect(narrowDrawerBox?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect(
    (narrowDrawerBox?.x ?? 0) + (narrowDrawerBox?.width ?? 0),
  ).toBeLessThanOrEqual(1024);

  await options.setViewportSize({ width: 1601, height: 1200 });
  const editorBeforeExit = await editor.boundingBox();
  const recipeBeforeExit = await recipe.boundingBox();
  const viewportBeforeExit = await options.evaluate(() => ({
    scrollX,
    scrollY,
    clientWidth: document.documentElement.clientWidth,
  }));
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toHaveAttribute('data-state', 'closed');
  const exitSamples = await options.evaluate(async () => {
    const readBounds = (element: Element | null) => {
      if (element === null) return undefined;
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    const samples: {
      editor: ReturnType<typeof readBounds>;
      recipe: ReturnType<typeof readBounds>;
      scrollX: number;
      scrollY: number;
      clientWidth: number;
    }[] = [];
    for (let index = 0; index < 10; index += 1) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
      samples.push({
        editor: readBounds(
          document.querySelector('.workflow-workspace__editor'),
        ),
        recipe: readBounds(document.querySelector('.quick-setup__recipe')),
        scrollX,
        scrollY,
        clientWidth: document.documentElement.clientWidth,
      });
    }
    return samples;
  });
  for (const sample of exitSamples) {
    expect(sample.editor).toMatchObject(editorBeforeExit ?? {});
    expect(sample.recipe).toMatchObject(recipeBeforeExit ?? {});
    expect({
      scrollX: sample.scrollX,
      scrollY: sample.scrollY,
      clientWidth: sample.clientWidth,
    }).toEqual(viewportBeforeExit);
  }
  await expect(drawer).not.toBeAttached();
  expect(
    (narrowDrawerBox?.y ?? 0) + (narrowDrawerBox?.height ?? 0),
  ).toBeLessThanOrEqual(720);
});

test('locally converts a new Quick draft and protects it until explicit save', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Quick setup' }).click();
  await options.getByLabel('Workflow name').fill('Local conversion');
  await options.getByRole('button', { name: 'Setup mode' }).click();
  await options.getByRole('menuitemradio', { name: /Detailed setup/u }).click();
  await expect(
    options.getByRole('checkbox', { name: 'Keep a Quick copy' }),
  ).toHaveCount(0);
  await options.getByRole('button', { name: 'Convert' }).click();
  await expect(options.locator('.phase-sequence__entry')).toHaveCount(8);

  await options.getByRole('tab', { name: 'Assets' }).click();
  await expect(
    options.getByRole('dialog', { name: 'Save changes?' }),
  ).toBeVisible();
  await options.getByRole('button', { name: 'Stay' }).click();
  await expect(options.getByLabel('Workflow name')).toHaveValue(
    'Local conversion',
  );
  await options.getByRole('tab', { name: 'Assets' }).click();
  await options.getByRole('button', { name: 'Save and leave' }).click();
  await expect(
    options.getByRole('dialog', { name: 'Save changes?' }),
  ).toHaveCount(0);
  await expect(options.getByRole('tab', { name: 'Assets' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('save-and-converts a Quick draft with an equivalent retained copy', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Quick setup' }).click();
  await options.getByLabel('Workflow name').fill('Convertible rhythm');
  await options
    .getByRole('spinbutton', { name: 'Cycles', exact: true })
    .fill('2');
  await options.getByLabel('Focus duration in minutes').fill('0.5');
  await options.getByLabel('Short Break duration in minutes').fill('0.5');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');

  await options
    .getByRole('spinbutton', { name: 'Cycles', exact: true })
    .fill('3');
  await options.getByRole('button', { name: 'Setup mode' }).click();
  await options.getByRole('menuitemradio', { name: /Detailed setup/u }).click();
  await options.getByRole('checkbox', { name: 'Keep a Quick copy' }).check();
  await options.getByRole('button', { name: 'Save and convert' }).click();

  await expect(
    options.getByRole('heading', { name: 'Convertible rhythm' }),
  ).toBeVisible();
  await expect(options.getByLabel('Phase 1 duration in minutes')).toHaveValue(
    '0.5',
  );
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await expect(
    options.getByRole('button', {
      name: 'Open Convertible rhythm',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    options.getByRole('button', {
      name: 'Open Convertible rhythm (Quick copy)',
    }),
  ).toBeVisible();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', {
      name: 'Start workflow: Convertible rhythm (Quick copy)',
    })
    .click();
  const quickExecution = await activeSessionPhases(focus);
  await focus.getByRole('button', { name: 'Stop' }).click();
  await focus.getByRole('button', { name: 'Stop session' }).click();
  await focus.getByRole('button', { name: 'Back to workflows' }).click();

  await focus
    .getByRole('button', {
      name: 'Start workflow: Convertible rhythm',
      exact: true,
    })
    .click();
  const detailedExecution = await activeSessionPhases(focus);
  expect(detailedExecution.sessionId).not.toBe(quickExecution.sessionId);
  expect(quickExecution.phases).toHaveLength(6);
  expect(detailedExecution.phases).toHaveLength(6);
  expect(detailedExecution.phases).toEqual(quickExecution.phases);
});

test('names, duplicates and locally collapses Workflow Phases', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Structured focus');
  await options.getByLabel('Phase 1 name').fill('Writing');
  await openPhaseAction(options, 1, 'Duplicate Phase 1');
  await options
    .getByRole('button', { name: /^Select Phase 2: Writing ·/u })
    .click();
  await options.getByLabel('Phase 2 name').fill('Review');
  await expect(
    options.getByRole('button', { name: /^Select Phase 1: Writing ·/u }),
  ).toBeVisible();

  await options.getByLabel('Phase 2 duration in minutes').fill('1.2');
  await options.getByLabel('Phase 2 duration in minutes').blur();
  await openPhaseAction(options, 2, 'Collapse Phase 2');
  await expect(options.getByLabel('Phase 2 name')).toBeHidden();
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByLabel('Phase 2 duration in minutes')).toBeVisible();
  await expect(
    options.getByText(
      'Duration must be at least 0.5 minutes in 0.5-minute increments.',
    ),
  ).toBeVisible();

  await options.getByLabel('Phase 2 duration in minutes').fill('5');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');
  await options.reload();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await options.getByRole('button', { name: 'Open Structured focus' }).click();
  await expect(options.getByLabel('Phase 1 name')).toHaveValue('Writing');
  await options
    .getByRole('button', { name: /^Select Phase 2: Review ·/u })
    .click();
  await expect(options.getByLabel('Phase 2 name')).toHaveValue('Review');
});

test('reorders Phases by pointer and keyboard while preserving a custom Reward marker', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Reordered phases');
  await options.getByLabel('Phase 1 name').fill('One');
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 2 ·/u }).click();
  await options.getByLabel('Phase 2 name').fill('Two');
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 3 ·/u }).click();
  await options.getByLabel('Phase 3 name').fill('Three');
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  await options.getByRole('radio', { name: 'Custom' }).check();
  await options.getByRole('tab', { name: 'Phases' }).click();
  await options
    .getByRole('button', { name: /^Select Phase 1: One ·/u })
    .click();
  await options.getByLabel('Reward after Phase 1').uncheck();
  await options
    .getByRole('button', { name: /^Select Phase 3: Three ·/u })
    .click();
  await options.getByLabel('Reward after Phase 3').uncheck();
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Reward side 1 icon').fill('☕');
  await options.getByLabel('Reward side 1 title').fill('Tea');
  await options.getByRole('button', { name: /Select reward side 2/ }).click();
  await options.getByLabel('Reward side 2 icon').fill('🌿');
  await options.getByLabel('Reward side 2 title').fill('Walk');
  await options.getByRole('tab', { name: 'Phases' }).click();
  await options
    .getByRole('button', { name: /^Select Phase 1: One ·/u })
    .click();
  await openPhaseAction(options, 1, 'Collapse Phase 1');
  await options
    .getByRole('button', { name: /^Select Phase 2: Two ·/u })
    .click();
  await openPhaseAction(options, 2, 'Collapse Phase 2');
  await options
    .getByRole('button', { name: /^Select Phase 3: Three ·/u })
    .click();
  await openPhaseAction(options, 3, 'Collapse Phase 3');

  const handle = options.getByLabel('Drag Phase 1: One');
  await handle.scrollIntoViewIfNeeded();
  const handleBounds = await handle.boundingBox();
  const thirdBounds = await options
    .locator('.phase-sequence__entry')
    .nth(2)
    .boundingBox();
  if (handleBounds === null || thirdBounds === null) {
    throw new Error('Phase drag geometry is unavailable.');
  }
  await handle.evaluate((element) => {
    element.setPointerCapture = () => undefined;
    element.hasPointerCapture = () => false;
  });
  await handle.dispatchEvent('pointerdown', {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    isPrimary: true,
    clientX: handleBounds.x + handleBounds.width / 2,
    clientY: handleBounds.y + handleBounds.height / 2,
  });
  await handle.dispatchEvent('pointermove', {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    isPrimary: true,
    clientX: thirdBounds.x + thirdBounds.width - 2,
    clientY: thirdBounds.y + thirdBounds.height / 2,
  });
  await expect(
    options.locator('.phase-sequence__entry').first(),
  ).toHaveAttribute('data-dragging', 'true');
  await handle.dispatchEvent('pointerup', {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    isPrimary: true,
    clientX: thirdBounds.x + thirdBounds.width - 2,
    clientY: thirdBounds.y + thirdBounds.height / 2,
  });
  await expect(
    options.getByText('Moved One to position 3 of 3.'),
  ).toBeAttached();

  await options
    .getByRole('button', { name: /^Select Phase 1: Two ·/u })
    .click();
  await openPhaseAction(options, 1, 'Move Phase 1 down');
  await expect(
    options.getByText('Moved Two to position 2 of 3.'),
  ).toBeAttached();
  await expect(
    options.getByRole('button', { name: /^Select Phase 1: Three ·/u }),
  ).toBeVisible();
  await expect(
    options.getByRole('button', { name: /^Select Phase 2: Two ·/u }),
  ).toBeVisible();
  await expect(
    options.getByRole('button', { name: /^Select Phase 3: One ·/u }),
  ).toBeVisible();

  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByText('Workflow saved')).toBeVisible();
  await options.reload();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await options.getByRole('button', { name: 'Open Reordered phases' }).click();
  await expect(
    options.getByRole('button', { name: /^Select Phase 1: Three ·/u }),
  ).toBeVisible();
  await options
    .getByRole('button', { name: /^Select Phase 1: Three ·/u })
    .click();
  await expect(options.getByLabel('Reward after Phase 1')).not.toBeChecked();
  await options
    .getByRole('button', { name: /^Select Phase 2: Two ·/u })
    .click();
  await expect(options.getByLabel('Reward after Phase 2')).toBeChecked();
  await options
    .getByRole('button', { name: /^Select Phase 3: One ·/u })
    .click();
  await expect(options.getByLabel('Reward after Phase 3')).not.toBeChecked();
});

test('uploads and selects a Phase Asset without losing the Workflow draft', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Existing workflow');
  await options.getByLabel('Phase 1 name').fill('Existing phase');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');

  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Inline atmosphere');
  await options.getByLabel('Phase 1 name').fill('Drafting');
  await options.getByLabel('Background color').fill('#123456');
  await options.getByLabel('Phase 1 duration in minutes').fill('35');

  await options.getByLabel('Upload image').setInputFiles({
    name: 'inline-forest.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });

  await expect(options.getByLabel('Background image')).toHaveAttribute(
    'value',
    /direct:/u,
  );
  await expect(options.getByLabel('Workflow name')).toHaveValue(
    'Inline atmosphere',
  );
  await expect(options.getByLabel('Phase 1 name')).toHaveValue('Drafting');
  await expect(options.getByLabel('Background color')).toHaveValue('#123456');
  await expect(options.getByLabel('Phase 1 duration in minutes')).toHaveValue(
    '35',
  );

  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');
  await options.reload();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await expect(
    options.getByRole('button', { name: 'Open Existing workflow' }),
  ).toBeVisible();
  await expect(
    options.getByRole('button', { name: 'Open Inline atmosphere' }),
  ).toBeVisible();
  await options.getByRole('button', { name: 'Open Inline atmosphere' }).click();
  await expect(options.getByLabel('Background image')).toHaveAttribute(
    'value',
    /direct:/u,
  );
  await options.getByLabel('Background image').click();
  await expect(
    options.getByRole('option', { name: 'inline-forest.png' }),
  ).toBeAttached();
  await expect(options.getByLabel('Phase 1 name')).toHaveValue('Drafting');
});

test('embeds Workflow Studio over idle and active Focus without navigation', async ({
  context,
  extensionUrls,
}) => {
  const focus = await context.newPage();
  const loadedAssets = new Set<string>();
  focus.on('response', (response) => {
    loadedAssets.add(new URL(response.url()).pathname.split('/').at(-1) ?? '');
  });
  await focus.goto(extensionUrls.focus);

  const loadedStudioChunks = () =>
    [...loadedAssets].filter((name) =>
      /^(?:LazyWorkflowStudio|WorkflowStudio|createWorkflowStudioDependencies)-/u.test(
        name,
      ),
    );
  expect(loadedStudioChunks()).toEqual([]);

  const initialPages = context.pages().length;
  await focus.getByRole('button', { name: 'Open Workflow Studio' }).click();
  const overlay = focus.getByRole('region', { name: 'Workflow Studio' });
  await expect(overlay).toBeVisible();
  await expect
    .poll(loadedStudioChunks)
    .toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^LazyWorkflowStudio-/u),
        expect.stringMatching(/^WorkflowStudio-/u),
        expect.stringMatching(/^createWorkflowStudioDependencies-/u),
      ]),
    );
  await expect(overlay).toBeFocused();
  await expect(focus.locator('.workflow-studio-overlay__header')).toHaveCount(
    0,
  );
  await expect(
    focus.getByRole('button', { name: 'Close Workflow Studio' }),
  ).toHaveCount(0);
  await expect(
    focus.getByRole('region', { name: 'Active session summary' }),
  ).toHaveCount(0);
  expect(context.pages()).toHaveLength(initialPages);
  await expect(focus).toHaveURL(extensionUrls.focus);

  await openNewWorkflow(focus);
  await focus.getByRole('button', { name: 'Detailed setup' }).click();
  await focus.getByLabel('Workflow name').fill('Embedded focus');
  await focus.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await focus.getByRole('button', { name: 'Save workflow' }).click();
  await expect(focus.getByRole('status')).toHaveText('Workflow saved');
  const workflowSwitcher = focus.getByRole('button', {
    name: 'Switch workflow',
  });
  await workflowSwitcher.click();
  await expect(
    focus
      .getByRole('dialog', { name: 'Choose workflow' })
      .getByRole('textbox', { name: 'Search workflows' }),
  ).toBeFocused();
  await focus.keyboard.press('Escape');
  await expect(workflowSwitcher).toBeFocused();
  await focus.getByRole('tab', { name: 'Workflows' }).click();
  await focus
    .getByRole('button', { name: 'More actions for Embedded focus' })
    .click();
  await focus.getByRole('menuitem', { name: 'Delete Embedded focus' }).click();
  await expect(
    focus.getByRole('dialog', { name: 'Delete Embedded focus?' }),
  ).toBeVisible();
  await focus.keyboard.press('Escape');
  await expect(
    focus.getByRole('dialog', { name: 'Delete Embedded focus?' }),
  ).toHaveCount(0);
  await expect(
    focus.getByRole('button', {
      name: 'More actions for Embedded focus',
    }),
  ).toBeFocused();
  await expect(overlay).toBeVisible();
  await focus.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(
    focus.getByRole('button', { name: 'Open Workflow Studio' }),
  ).toBeFocused();
  await focus
    .getByRole('button', { name: 'Start workflow: Embedded focus' })
    .click();
  await expect(
    focus.getByRole('heading', { name: 'Embedded focus' }),
  ).toBeVisible();

  const trigger = focus.getByRole('button', { name: 'Open Workflow Studio' });
  await trigger.click();
  await expect(
    focus.getByRole('region', { name: 'Active session summary' }),
  ).toHaveCount(0);
  const countdown = focus.locator('.session-countdown');
  const initialCountdown = await countdown.textContent();
  await expect(countdown).not.toHaveText(initialCountdown ?? '', {
    timeout: 2_000,
  });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 1280, height: 800 },
  ]) {
    await focus.setViewportSize(viewport);
    const bounds = await overlay.boundingBox();
    expect(bounds).toEqual({ x: 0, y: 0, ...viewport });
  }

  await focus.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(trigger).toBeFocused();
  await expect(
    focus.getByRole('heading', { name: 'Embedded focus' }),
  ).toBeVisible();
});

test('synchronizes an open Workflow Library after Options changes', async ({
  context,
  extensionUrls,
}) => {
  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);
  await expect(
    sidePanel.getByRole('button', { name: 'Open Quick Focus' }),
  ).toBeVisible();

  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Synced focus');
  await options.getByRole('button', { name: 'Save workflow' }).click();

  await expect(
    sidePanel.getByRole('button', { name: 'Open Synced focus' }),
  ).toBeVisible();

  await options.getByLabel('Workflow name').fill('Renamed focus');
  await options.getByRole('button', { name: 'Save workflow' }).click();

  await expect(
    sidePanel.getByRole('button', { name: 'Open Renamed focus' }),
  ).toBeVisible();
  await expect(
    sidePanel.getByRole('button', { name: 'Open Synced focus' }),
  ).not.toBeVisible();
});

test('creates and controls a Workflow across extension contexts', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('E2E focus');
  await options.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await expect(
    options.getByRole('button', { name: 'Open E2E focus' }),
  ).toBeVisible();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: E2E focus' })
    .click();

  await expect(focus.getByRole('heading', { name: 'E2E focus' })).toBeVisible();
  await expect(focus).toHaveTitle(
    /^\d{2}:\d{2} · Focus · Phase 1 of 1 · Locusora$/u,
  );
  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);
  await sidePanel.getByRole('button', { name: 'Back to workflows' }).click();
  await expect(
    sidePanel.getByRole('button', { name: 'Open E2E focus' }),
  ).toBeVisible();
  await expect(
    sidePanel.getByRole('region', { name: 'Active session summary' }),
  ).toBeVisible();
  await sidePanel.getByRole('button', { name: 'Return to session' }).click();
  await expect(sidePanel.getByRole('button', { name: 'Pause' })).toBeVisible();

  await focus.getByRole('button', { name: 'Pause' }).click();
  await expect(focus.getByRole('button', { name: 'Resume' })).toBeVisible();
  await focus.getByRole('button', { name: 'Resume' }).click();
  await expect(focus.getByRole('button', { name: 'Pause' })).toBeVisible();

  await focus.getByRole('button', { name: 'Stop' }).click();
  await expectViewportCentered(
    focus.getByRole('dialog', { name: 'Stop this session?' }),
  );
  await focus.getByRole('button', { name: 'Stop session' }).click();
  await expect(focus.getByText('Session stopped')).toBeVisible();
  await expect(focus).toHaveTitle('Locusora focus');
  await focus.getByRole('button', { name: 'Back to workflows' }).click();
  const restart = focus.getByRole('button', {
    name: 'Start workflow: E2E focus',
  });
  await expect(restart).toBeVisible();
  await restart.click();
  await expect(focus.getByRole('heading', { name: 'E2E focus' })).toBeVisible();
  await expect(focus).toHaveTitle(
    /^\d{2}:\d{2} · Focus · Phase 1 of 1 · Locusora$/u,
  );
});

test('persists a six-phase custom Reward schedule by phase marker', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await options.getByRole('tab', { name: 'Assets' }).click();
  await options.getByLabel('Add local image or audio').setInputFiles({
    name: 'bonus-background.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await options.getByLabel('Add local image or audio').setInputFiles({
    name: 'bonus-ambient.mp3',
    mimeType: 'audio/mpeg',
    buffer: Buffer.from('ID3 bonus audio fixture'),
  });
  await openAssetAction(
    options,
    'bonus-ambient.mp3',
    'Manage role for bonus-ambient.mp3',
  );
  await options.getByRole('textbox', { name: 'Role' }).fill('Bonus ambience');
  await options.getByRole('button', { name: 'Review role' }).click();
  await options.getByRole('button', { name: 'Assign role' }).click();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Custom rewards');
  for (let index = 0; index < 5; index += 1) {
    await options.getByRole('button', { name: 'Add phase' }).click();
  }
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  await options.getByLabel('Reward side 1 icon').fill('☕');
  await options.getByLabel('Reward side 1 title').fill('Tea');
  await options.getByLabel('Reward side 1 availability').click();
  await options.getByRole('option', { name: 'Early' }).click();
  await options.getByRole('button', { name: /Select reward side 2/ }).click();
  await options.getByLabel('Reward side 2 icon').fill('🌿');
  await options.getByLabel('Reward side 2 title').fill('Fresh air');
  await options.getByLabel('Reward side 2 availability').click();
  await options.getByRole('option', { name: 'Late' }).click();
  await options.getByRole('button', { name: /Select reward side 1/ }).click();
  await options.getByLabel('Enable Bonus Phase for side 1').check();
  await options.getByLabel('Side 1 Bonus Phase name').fill('Tea break');
  await options
    .getByLabel('Side 1 Bonus Phase duration in minutes')
    .fill('7.5');
  await options
    .getByLabel('Side 1 Bonus Phase background color')
    .fill('#123456');
  await selectAssetPickerOption(
    options,
    'Side 1 Bonus Phase background image',
    'bonus-background.png',
  );
  await selectAssetPickerOption(
    options,
    'Side 1 Bonus Phase ambient audio',
    'Bonus ambience — bonus-ambient.mp3',
  );

  await options.getByRole('tab', { name: 'Phases' }).click();
  await options.getByRole('button', { name: /^Select Phase 1 ·/u }).click();
  await options.getByLabel('Reward after Phase 1').uncheck();
  await options.getByRole('button', { name: /^Select Phase 5 ·/u }).click();
  await options.getByLabel('Reward after Phase 5').uncheck();
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await expect(options.getByRole('status')).toHaveText('Workflow saved');

  await options.reload();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await options.getByRole('button', { name: 'Open Custom rewards' }).click();
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await expect(options.getByRole('radio', { name: 'Custom' })).toBeChecked();
  await expect(options.getByLabel('Reward side 1 availability')).toHaveValue(
    'early',
  );
  await options.getByRole('button', { name: /Select reward side 2/ }).click();
  await expect(options.getByLabel('Reward side 2 availability')).toHaveValue(
    'late',
  );
  await options.getByRole('button', { name: /Select reward side 1/ }).click();
  await expect(
    options.getByLabel('Enable Bonus Phase for side 1'),
  ).toBeChecked();
  await expect(options.getByLabel('Side 1 Bonus Phase name')).toHaveValue(
    'Tea break',
  );
  await expect(
    options.getByLabel('Side 1 Bonus Phase duration in minutes'),
  ).toHaveValue('7.5');
  await expect(
    options.getByLabel('Side 1 Bonus Phase background color'),
  ).toHaveValue('#123456');
  await expect(
    options.getByLabel('Side 1 Bonus Phase background image'),
  ).toHaveAttribute('value', /^direct:/u);
  await expect(
    options.getByLabel('Side 1 Bonus Phase ambient audio'),
  ).toHaveAttribute('value', 'role:bonus ambience');
  await options.getByRole('tab', { name: 'Phases' }).click();
  for (const index of [1, 2, 3, 5]) {
    await options
      .getByRole('button', {
        name: new RegExp(`Select Phase ${String(index + 1)}`),
      })
      .click();
    await expect(
      options.getByLabel(`Reward after Phase ${String(index + 1)}`),
    ).toBeChecked();
  }
  for (const index of [0, 4]) {
    await options
      .getByRole('button', {
        name: new RegExp(`Select Phase ${String(index + 1)}`),
      })
      .click();
    await expect(
      options.getByLabel(`Reward after Phase ${String(index + 1)}`),
    ).not.toBeChecked();
  }
});

test('completes a Workflow with a local environment and Reward Dice', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await options.getByRole('tab', { name: 'Assets' }).click();
  await options.getByLabel('Add local image or audio').setInputFiles({
    name: 'reward-background.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await expect(
    options.getByRole('listitem', {
      name: 'Image: reward-background.png',
    }),
  ).toBeVisible();

  await options.getByRole('tab', { name: 'Workflows' }).click();
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Rewarded focus');
  await options.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await selectAssetPickerOption(
    options,
    'Background image',
    'reward-background.png',
  );
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 2 ·/u }).click();
  await options.getByLabel('Phase 2 type').click();
  await options.getByRole('option', { name: 'Break' }).click();
  await options.getByLabel('Phase 2 duration in minutes').fill('0.5');
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  await options.getByLabel('Available rerolls').click();
  await options.getByRole('option', { name: '1' }).click();
  await options.getByLabel('Reward side 1 icon').fill('☕');
  await options.getByLabel('Reward side 1 title').fill('Tea');
  await options.getByRole('button', { name: /Select reward side 2/ }).click();
  await options.getByLabel('Reward side 2 icon').fill('🧘');
  await options.getByLabel('Reward side 2 title').fill('Stretch');
  await options.getByRole('button', { name: 'Save workflow' }).click();
  await options.getByRole('tab', { name: 'Workflows' }).click();
  await expect(
    options.getByRole('button', { name: 'Open Rewarded focus' }),
  ).toBeVisible();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: Rewarded focus' })
    .click();
  await expect(focus.getByText('Rewarded focus')).toBeVisible();
  await expect(focus.locator('.focus-environment img')).toHaveAttribute(
    'src',
    /^blob:/u,
  );
  await expect
    .poll(() =>
      focus
        .getByRole('button', { name: 'Open side panel' })
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .not.toBe('rgba(0, 0, 0, 0)');

  await expireActiveSessionDeadline(focus);

  await expect(focus.getByText('Transitioning to the next phase…')).toBeVisible(
    {
      timeout: 15_000,
    },
  );
  await expect(focus.locator('.active-session')).toHaveAttribute(
    'data-transitioning',
    'true',
  );

  await focus.getByRole('button', { name: 'Open Workflow Studio' }).click();
  await expect(
    focus.getByRole('region', { name: 'Workflow Studio' }),
  ).toBeVisible();
  await expireActiveSessionDeadline(focus);
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toHaveCount(0);
  await focus.getByRole('button', { name: 'Focus', exact: true }).click();
  const reward = focus.getByRole('dialog', { name: 'Reward unlocked' });
  await expect(reward).toBeVisible({ timeout: 15_000 });
  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);
  await expect(sidePanel.getByText('Reward pending')).toBeVisible();
  await expect(sidePanel.getByRole('button', { name: 'Resume' })).toHaveCount(
    0,
  );
  await expectViewportCentered(reward);
  await expect(reward).toHaveClass(/dialog--reward/u);
  const coversTimerCard = await reward.evaluate((dialog) => {
    const dialogBounds = dialog.getBoundingClientRect();
    const timerCard = document.querySelector('.focus-app__content');
    if (timerCard === null) return false;
    const timerBounds = timerCard.getBoundingClientRect();
    return (
      dialogBounds.left <= timerBounds.left &&
      dialogBounds.right >= timerBounds.right &&
      dialogBounds.top <= timerBounds.top &&
      dialogBounds.bottom >= timerBounds.bottom
    );
  });
  expect(coversTimerCard).toBe(true);
  await expect(reward).toHaveAttribute('data-surface', 'glass');
  const rewardGlass = await reward.evaluate((dialog) => {
    const timerCard = document.querySelector('.focus-app__content');
    const title = dialog.querySelector('.dialog__title');
    const cube = dialog.querySelector('[data-testid="reward-cube"]');
    const actions = dialog.querySelector('.dialog__actions');
    if (
      timerCard === null ||
      title === null ||
      cube === null ||
      actions === null
    ) {
      throw new Error('Reward glass composition is incomplete.');
    }
    const dialogBounds = dialog.getBoundingClientRect();
    const horizontalCenter = dialogBounds.left + dialogBounds.width / 2;
    const centers = [title, cube, actions].map((element) => {
      const bounds = element.getBoundingClientRect();
      return {
        center: bounds.left + bounds.width / 2,
        inside:
          bounds.left >= dialogBounds.left &&
          bounds.right <= dialogBounds.right &&
          bounds.top >= dialogBounds.top &&
          bounds.bottom <= dialogBounds.bottom,
      };
    });
    return {
      background: getComputedStyle(dialog).backgroundColor,
      timerBackground: getComputedStyle(timerCard).backgroundColor,
      cubeWidthRatio: cube.getBoundingClientRect().width / dialogBounds.width,
      centered: centers.every(
        ({ center, inside }) =>
          inside && Math.abs(center - horizontalCenter) <= 2,
      ),
    };
  });
  expect(rewardGlass.background).toBe(rewardGlass.timerBackground);
  expect(rewardGlass.cubeWidthRatio).toBeGreaterThanOrEqual(0.55);
  expect(rewardGlass.centered).toBe(true);
  expect(
    await reward.evaluate(
      (dialog) => getComputedStyle(dialog, '::backdrop').backgroundColor,
    ),
  ).toBe('rgba(0, 0, 0, 0)');
  await expect(focus.getByTestId('reward-cube')).toHaveAttribute(
    'data-state',
    'ready',
  );
  const rollDice = focus.getByRole('button', { name: 'Roll dice' });
  await expect(rollDice).toHaveCSS('background-color', 'rgb(255, 210, 150)');
  await rollDice.hover();
  await expect(rollDice).toHaveCSS('background-color', 'rgb(242, 184, 107)');
  await rollDice.evaluate((element: HTMLButtonElement) => {
    element.focus();
  });
  await focus.mouse.move(0, 0);
  const rollBounds = await rollDice.boundingBox();
  if (rollBounds === null) throw new Error('Roll dice has no bounds.');
  await focus.mouse.move(
    rollBounds.x + rollBounds.width / 2,
    rollBounds.y + rollBounds.height / 2,
  );
  await focus.mouse.down();
  await expect(rollDice).toHaveCSS('background-color', 'rgb(216, 138, 44)');
  await focus.mouse.up();
  await expect(focus.getByTestId('reward-cube')).toHaveAttribute(
    'data-state',
    'rolling',
  );
  const rollingVideo = focus.getByTestId('reward-dice-video');
  await expect
    .poll(() =>
      rollingVideo.evaluate((video: HTMLVideoElement) => video.readyState),
    )
    .toBeGreaterThanOrEqual(2);
  const cornerAlpha = await rollingVideo.evaluate((video: HTMLVideoElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('Canvas is unavailable.');
    context.drawImage(video, 0, 0);
    return context.getImageData(0, 0, 1, 1).data[3];
  });
  expect(cornerAlpha).toBeLessThan(16);
  await rollingVideo.dispatchEvent('error');
  await expect(reward).toContainText(/Tea|Stretch/u);
  await expect(focus.getByTestId('reward-dice-poster')).toBeVisible();
  const resultOverlay = focus.getByTestId('reward-dice-overlay');
  await expect(resultOverlay.locator('.reward-dice-stage__cloud')).toHaveCSS(
    'animation-duration',
    '0.2s',
  );
  await expect(resultOverlay.locator('.reward-dice-stage__icon')).toHaveCSS(
    'animation-delay',
    '0.15s',
  );
  await expect(resultOverlay.locator('.reward-dice-stage__icon')).toHaveCSS(
    'font-size',
    '36px',
  );
  await expect(focus.getByTestId('reward-dice-composition')).toHaveCSS(
    'transform',
    'matrix(1.2, 0, 0, 1.2, 0, 0)',
  );
  const diceBackdrop = focus.getByTestId('reward-dice-backdrop');
  await expect(diceBackdrop).toBeVisible();
  expect(
    await diceBackdrop.evaluate(
      (element) => getComputedStyle(element).backgroundImage,
    ),
  ).toContain('radial-gradient');
  await expect(reward.locator('.reward-result')).toHaveCSS(
    'animation-delay',
    '0.15s',
  );
  const persistedResult = await reward
    .locator('.reward-result h3')
    .textContent();
  expect(persistedResult).not.toBeNull();
  await focus.reload();
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toContainText(persistedResult ?? '');
  await expect(focus.locator('.reward-result')).toHaveCSS(
    'animation-name',
    'none',
  );
  await expect(
    focus.getByRole('button', { name: 'Roll again · 1 left' }),
  ).toBeVisible();
  await focus.getByRole('button', { name: 'Roll again · 1 left' }).click();
  await expect(focus.getByTestId('reward-cube')).toHaveAttribute(
    'data-state',
    'rolling',
  );
  await expect(reward).toContainText(/Tea|Stretch/u);
  await expect(focus.getByTestId('reward-dice-video')).toBeVisible();
  await expect(focus.getByTestId('reward-dice-overlay')).toBeVisible();
  await expect(focus.getByRole('button', { name: /Roll again/u })).toHaveCount(
    0,
  );
  await focus.getByRole('button', { name: 'Continue' }).click();
  await expect(focus.getByText('Break · Phase 2 of 2')).toBeVisible();
  await expect(focus.getByLabel('Time remaining')).toHaveText(/00:(29|30)/u);
});

test('executes and restores a non-final Bonus Reward Phase authoritatively', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Bonus Reward journey');
  await options.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 2 ·/u }).click();
  await options.getByLabel('Phase 2 type').click();
  await options.getByRole('option', { name: 'Break' }).click();
  await options.getByLabel('Phase 2 duration in minutes').fill('0.5');
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  for (const side of [1, 2]) {
    await options
      .getByRole('button', {
        name: new RegExp(`Select reward side ${String(side)}`),
      })
      .click();
    await options.getByLabel(`Reward side ${String(side)} icon`).fill('✨');
    await options
      .getByLabel(`Reward side ${String(side)} title`)
      .fill(`Bonus ${String(side)}`);
    await options
      .getByLabel(`Enable Bonus Phase for side ${String(side)}`)
      .check();
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase name`)
      .fill('Bonus reset');
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase duration in minutes`)
      .fill('0.5');
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase background color`)
      .fill('#123456');
  }
  await options.getByRole('button', { name: 'Save workflow' }).click();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: Bonus Reward journey' })
    .click();
  await expireActiveSessionDeadline(focus);
  await expect(
    focus.getByText('Transitioning to the next phase…'),
  ).toBeVisible();
  await expireActiveSessionDeadline(focus);
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toBeVisible();
  await focus.getByRole('button', { name: 'Roll dice' }).click();
  await focus.getByRole('button', { name: 'Continue' }).click();

  await expect(
    focus.getByRole('heading', { name: 'Bonus reset' }),
  ).toBeVisible();
  await expect(focus.locator('.focus-environment__backdrop')).toHaveCSS(
    'background-color',
    'rgb(18, 52, 86)',
  );
  await focus.reload();
  await expect(
    focus.getByRole('heading', { name: 'Bonus reset' }),
  ).toBeVisible();
  await focus.getByRole('button', { name: 'Pause' }).click();
  await expect(focus.getByRole('button', { name: 'Resume' })).toBeVisible();
  await focus.getByRole('button', { name: 'Resume' }).click();
  await focus.getByRole('button', { name: 'Restart phase' }).click();
  await focus
    .getByRole('dialog', { name: 'Restart this phase?' })
    .getByRole('button', { name: 'Restart phase' })
    .click();
  await expect(focus.getByLabel('Time remaining')).toHaveText(/00:(29|30)/u);

  await expireActiveSessionDeadline(focus);
  await expect(focus.getByText('Break · Phase 2 of 2')).toBeVisible();
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toHaveCount(0);
});

test('restarts a normal Phase and the Workflow authoritatively across surfaces', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Restart journey');
  await options.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 2 ·/u }).click();
  await options.getByLabel('Phase 2 type').click();
  await options.getByRole('option', { name: 'Break' }).click();
  await options.getByLabel('Phase 2 duration in minutes').fill('0.5');
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  for (const side of [1, 2]) {
    await options
      .getByRole('button', {
        name: new RegExp(`Select reward side ${String(side)}`),
      })
      .click();
    await options
      .getByLabel(`Reward side ${String(side)} icon`)
      .fill(side === 1 ? '☕' : '🌿');
    await options
      .getByLabel(`Reward side ${String(side)} title`)
      .fill(`Restart reward ${String(side)}`);
    await options
      .getByLabel(`Enable Bonus Phase for side ${String(side)}`)
      .check();
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase name`)
      .fill('Restart bonus');
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase duration in minutes`)
      .fill('0.5');
  }
  await options.getByRole('button', { name: 'Save workflow' }).click();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: Restart journey' })
    .click();
  const original = await activeSessionSummary(focus);

  await focus.getByRole('button', { name: 'Restart phase' }).click();
  await focus
    .getByRole('dialog', { name: 'Restart this phase?' })
    .getByRole('button', { name: 'Restart phase' })
    .click();
  await expect(focus.getByLabel('Time remaining')).toHaveText(/00:(29|30)/u);

  await expireActiveSessionDeadline(focus);
  await expireActiveSessionDeadline(focus);
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toBeVisible();
  await focus.getByRole('button', { name: 'Roll dice' }).click();
  await expect(focus.getByRole('button', { name: 'Continue' })).toBeVisible({
    timeout: 10_000,
  });
  await focus.getByRole('button', { name: 'Continue' }).click();
  await expect(
    focus.getByRole('heading', { name: 'Restart bonus' }),
  ).toBeVisible();

  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);
  await expect(
    sidePanel.getByRole('heading', { name: 'Restart bonus' }),
  ).toBeVisible();

  await focus.getByRole('button', { name: 'Restart workflow' }).click();
  await focus
    .getByRole('dialog', { name: 'Restart this workflow?' })
    .getByRole('button', { name: 'Restart workflow' })
    .click();
  await expect(focus.getByText('Focus · Phase 1 of 2')).toBeVisible();
  await expect(sidePanel.getByText('Focus · Phase 1 of 2')).toBeVisible();
  await expect(
    focus.getByRole('heading', { name: 'Restart bonus' }),
  ).toHaveCount(0);
  await expect(
    sidePanel.getByRole('heading', { name: 'Restart bonus' }),
  ).toHaveCount(0);
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toHaveCount(0);
  await expect(focus.getByLabel('Time remaining')).toHaveText(/00:(29|30)/u);
  await expect(sidePanel.getByLabel('Time remaining')).toHaveText(
    /00:(29|30)/u,
  );

  const restarted = await activeSessionSummary(focus);
  expect(restarted.id).toBe(original.id);
  expect(restarted.status).toBe('running');
  expect(restarted.currentPhaseIndex).toBe(0);
  expect(restarted.rewardCommandReceipts).toHaveLength(2);
  expect(restarted.restartCommandReceipts).toHaveLength(2);
  expect(restarted.rewardRitual).toBeUndefined();
  expect(restarted.activeBonusPhase).toBeUndefined();
  expect((restarted.phaseEndsAt ?? 0) - (restarted.phaseStartedAt ?? 0)).toBe(
    30_000,
  );
});

test('skips ordinary, Reward and Bonus progress authoritatively across surfaces', async ({
  context,
  extensionUrls,
}) => {
  const options = await context.newPage();
  await options.goto(extensionUrls.options);
  await openNewWorkflow(options);
  await options.getByRole('button', { name: 'Detailed setup' }).click();
  await options.getByLabel('Workflow name').fill('Skip journey');
  await options.getByLabel('Phase 1 duration in minutes').fill('0.5');
  await options.getByRole('button', { name: 'Add phase' }).click();
  await options.getByRole('button', { name: /^Select Phase 2 ·/u }).click();
  await options.getByLabel('Phase 2 type').click();
  await options.getByRole('option', { name: 'Break' }).click();
  await options.getByLabel('Phase 2 duration in minutes').fill('0.5');
  await options.getByRole('tab', { name: 'Reward Dice' }).click();
  await options.getByLabel('Enable Reward Dice').check();
  for (const side of [1, 2]) {
    await options
      .getByRole('button', {
        name: new RegExp(`Select reward side ${String(side)}`),
      })
      .click();
    await options
      .getByLabel(`Reward side ${String(side)} icon`)
      .fill(side === 1 ? '☕' : '🌿');
    await options
      .getByLabel(`Reward side ${String(side)} title`)
      .fill(`Skip reward ${String(side)}`);
    await options
      .getByLabel(`Enable Bonus Phase for side ${String(side)}`)
      .check();
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase name`)
      .fill('Skippable bonus');
    await options
      .getByLabel(`Side ${String(side)} Bonus Phase duration in minutes`)
      .fill('0.5');
  }
  await options.getByRole('button', { name: 'Save workflow' }).click();

  const focus = await context.newPage();
  await focus.goto(extensionUrls.focus);
  await focus
    .getByRole('button', { name: 'Start workflow: Skip journey' })
    .click();
  const sidePanel = await context.newPage();
  await sidePanel.goto(extensionUrls.sidePanel);

  await focus.getByRole('button', { name: 'Pause' }).click();
  await focus.getByRole('button', { name: 'Skip phase' }).click();
  const phaseConfirmation = focus.getByRole('dialog', {
    name: 'Skip this phase?',
  });
  await expect(phaseConfirmation).toContainText(
    'Skipped phases do not unlock rewards.',
  );
  await phaseConfirmation.getByRole('button', { name: 'Skip phase' }).click();
  await expect(
    focus.getByText('Transitioning to the next phase…'),
  ).toBeVisible();
  await expireActiveSessionDeadline(focus);
  await expect(focus.getByText('Break · Phase 2 of 2')).toBeVisible();
  await expect(sidePanel.getByText('Break · Phase 2 of 2')).toBeVisible();
  await expect(
    focus.getByRole('dialog', { name: 'Reward unlocked' }),
  ).toHaveCount(0);

  await focus.getByRole('button', { name: 'Restart workflow' }).click();
  await focus
    .getByRole('dialog', { name: 'Restart this workflow?' })
    .getByRole('button', { name: 'Restart workflow' })
    .click();
  await expireActiveSessionDeadline(focus);
  await expireActiveSessionDeadline(focus);
  const reward = focus.getByRole('dialog', { name: 'Reward unlocked' });
  await expect(reward).toBeVisible();
  await reward.getByRole('button', { name: 'Skip reward' }).click();
  await expect(focus.getByText('Break · Phase 2 of 2')).toBeVisible();
  await expect(reward).toHaveCount(0);

  await focus.getByRole('button', { name: 'Restart workflow' }).click();
  await focus
    .getByRole('dialog', { name: 'Restart this workflow?' })
    .getByRole('button', { name: 'Restart workflow' })
    .click();
  await expireActiveSessionDeadline(focus);
  await expireActiveSessionDeadline(focus);
  await focus.getByRole('button', { name: 'Roll dice' }).click();
  await expect(focus.getByRole('button', { name: 'Continue' })).toBeVisible({
    timeout: 10_000,
  });
  await focus.getByRole('button', { name: 'Continue' }).click();
  await expect(
    focus.getByRole('heading', { name: 'Skippable bonus' }),
  ).toBeVisible();
  await focus.getByRole('button', { name: 'Skip phase' }).click();
  await expect(focus.getByRole('dialog', { name: /Skip/u })).toHaveCount(0);
  await expireActiveSessionDeadline(focus);
  await expect(focus.getByText('Break · Phase 2 of 2')).toBeVisible();

  await focus.getByRole('button', { name: 'Skip phase' }).click();
  await focus
    .getByRole('dialog', { name: 'Skip final phase?' })
    .getByRole('button', { name: 'Skip phase' })
    .click();
  await expireActiveSessionDeadline(focus);
  await expect(focus.getByText('Session complete')).toBeVisible();
});
