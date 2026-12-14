import { existsSync, readFileSync, readdirSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

const globalStylesheetUrl = new URL('./global.css', import.meta.url);
const fontsStylesheetUrl = new URL('./fonts.css', import.meta.url);
const tokensStylesheetUrl = new URL('./tokens.css', import.meta.url);
const publicFontsUrl = new URL('../../public/fonts/', import.meta.url);
const importPattern = /@import\s+(['"])([^'"]+)\1\s*;/gu;

function resolveStylesheet(
  entry: URL,
  imported = new Set<string>(),
  visiting = new Set<string>([entry.href]),
): string {
  return readFileSync(entry, 'utf8').replace(
    importPattern,
    (_statement, _quote: string, specifier: string) => {
      if (!specifier.startsWith('.')) return '';
      const importedUrl = new URL(specifier, entry);
      if (visiting.has(importedUrl.href)) {
        throw new Error(`Circular CSS import: ${importedUrl.pathname}`);
      }
      if (imported.has(importedUrl.href)) {
        throw new Error(`Duplicate CSS import: ${importedUrl.pathname}`);
      }
      imported.add(importedUrl.href);
      visiting.add(importedUrl.href);
      const resolved = resolveStylesheet(importedUrl, imported, visiting);
      visiting.delete(importedUrl.href);
      return resolved;
    },
  );
}

const stylesheet = resolveStylesheet(globalStylesheetUrl);

type CssSource = Readonly<{ path: string; css: string }>;

const externalCustomProperties = new Set([
  // Runtime values supplied by React presentation components.
  '--focus-background-blur',
  '--focus-background-brightness',
  '--focus-phase-color',
  '--icon-size',
  '--settings-theme-preview',
  // Radix positioning contract supplied by DropdownMenu.
  '--radix-dropdown-menu-trigger-width',
  // Tailwind theme variables supplied by the build pipeline.
  '--radius-sm',
  '--radius-md',
]);

function collectCssSources(directory: URL): CssSource[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const url = new URL(
      entry.name + (entry.isDirectory() ? '/' : ''),
      directory,
    );
    if (entry.isDirectory()) return collectCssSources(url);
    if (!entry.name.endsWith('.css')) return [];
    return [{ path: url.pathname, css: readFileSync(url, 'utf8') }];
  });
}

function findUnresolvedCustomProperties(sources: readonly CssSource[]) {
  const executableSources = sources.map(({ path, css }) => ({
    path,
    css: css.replace(/\/\*[\s\S]*?\*\//gu, ''),
  }));
  const declared = new Set(
    executableSources.flatMap(({ css }) =>
      [...css.matchAll(/(--[\w-]+)\s*:/gu)].flatMap((match) =>
        match[1] === undefined ? [] : [match[1]],
      ),
    ),
  );

  return executableSources.flatMap(({ path, css }) =>
    [...css.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/gu)].flatMap((match) => {
      const property = match[1];
      const hasFallback = match[2] === ',';
      if (
        property === undefined ||
        hasFallback ||
        declared.has(property) ||
        externalCustomProperties.has(property)
      ) {
        return [];
      }
      return [`${path}:${property}`];
    }),
  );
}

function declarationsFor(selector: string) {
  const normalize = (value: string) => value.replace(/\s+/gu, ' ').trim();
  const target = normalize(selector);
  const source = stylesheet
    .replace(/\/\*[\s\S]*?\*\//gu, '')
    .replace(/@import\s+[^;]+;/gu, '');
  const bodies = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
    .filter((match) => match[1]?.split(',').map(normalize).includes(target))
    .map((match) => match[2] ?? '');
  const body = bodies.length === 0 ? undefined : bodies.join('\n');

  expect(body, `missing CSS block for ${selector}`).toBeDefined();
  return body ?? '';
}

function variablesFor(selector: string) {
  return Object.fromEntries(
    [...declarationsFor(selector).matchAll(/(--[\w-]+):\s*([^;]+);/gu)].map(
      (match) => {
        const name = match[1];
        const value = match[2];
        if (name === undefined || value === undefined) {
          throw new Error(`Invalid declaration in ${selector}`);
        }
        const normalized = value.trim();
        return [
          name,
          normalized.startsWith('#') ? normalized.toUpperCase() : normalized,
        ];
      },
    ),
  );
}

function hexLuminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/.{2}/gu)
    ?.map((value) => Number.parseInt(value, 16) / 255);
  if (channels === undefined) throw new Error(`Invalid hex color: ${hex}`);
  const converted = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const red = converted[0];
  const green = converted[1];
  const blue = converted[2];
  if (red === undefined || green === undefined || blue === undefined) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string) {
  const values = [hexLuminance(first), hexLuminance(second)].sort(
    (left, right) => right - left,
  );
  const lighter = values[0];
  const darker = values[1];
  if (lighter === undefined || darker === undefined) {
    throw new Error('Contrast requires two colors');
  }
  return (lighter + 0.05) / (darker + 0.05);
}

const lightPalette = {
  '--color-canvas': '#F6FAF7',
  '--color-chrome': '#E4F2EA',
  '--color-surface': '#FFFFFF',
  '--color-surface-muted': '#EDF7F1',
  '--color-text': '#1B2823',
  '--color-text-muted': '#66766E',
  '--color-border': '#D5E2DA',
  '--color-primary': '#2F7B5C',
  '--color-primary-foreground': '#EDF7F1',
  '--color-primary-soft': '#C2E9D3',
  '--color-growth': '#78C29B',
  '--color-reward': '#D88A2C',
  '--color-danger': '#B85C4B',
  '--color-danger-foreground': '#843C30',
  '--color-dark': '#29483A',
  '--color-light-text': '#EDF7F1',
  '--color-reward-surface': '#FFF0DC',
  '--color-reward-soft': '#FFD296',
  '--color-reward-border': '#E2DCD5',
  '--color-reward-muted': '#767066',
  '--color-reward-foreground': '#814D0F',
  '--color-primary-mint': '#E4F2EA',
  '--color-focus-ring': '#4A7AFF',
  '--color-focus-subtle': '#C7D5FA',
  '--color-reward-subtle': '#FFF7EE',
};

const darkPalette = {
  '--color-canvas': '#142019',
  '--color-chrome': '#1B2B22',
  '--color-surface': '#21332A',
  '--color-surface-muted': '#294037',
  '--color-text': '#F0F7F3',
  '--color-text-muted': '#A9B9B0',
  '--color-border': '#3B5246',
  '--color-primary': '#78C29B',
  '--color-primary-foreground': '#102219',
  '--color-primary-soft': '#315844',
  '--color-growth': '#9BDAB7',
  '--color-reward': '#F2B86B',
  '--color-danger': '#EA8A78',
  '--color-danger-foreground': '#FFC2B6',
  '--color-dark': '#102219',
  '--color-light-text': '#F5FBF7',
  '--color-reward-surface': '#332619',
  '--color-reward-soft': '#5A3B18',
  '--color-reward-border': '#70502A',
  '--color-reward-muted': '#D5B894',
  '--color-reward-foreground': '#FFD5A0',
  '--color-primary-mint': '#1B2B22',
  '--color-focus-ring': '#8FAAFF',
  '--color-focus-subtle': '#29355A',
  '--color-reward-subtle': '#2D2013',
};

describe('visual foundation', () => {
  test('keeps global.css as the ordered, cycle-free stylesheet aggregator', () => {
    const aggregator = readFileSync(globalStylesheetUrl, 'utf8');
    const imports = [...aggregator.matchAll(importPattern)].map(
      (match) => match[2],
    );
    expect(imports).toEqual([
      'tailwindcss',
      './fonts.css',
      './tokens.css',
      './base.css',
      './focus.css',
      './shared-ui.css',
      './workflow-studio.css',
      './side-panel-shell.css',
      './focus-responsive.css',
      './side-panel.css',
      './responsive.css',
    ]);
    expect(aggregator.trimStart().startsWith("@import 'tailwindcss';")).toBe(
      true,
    );
    expect(() => resolveStylesheet(globalStylesheetUrl)).not.toThrow();
    expect(
      aggregator
        .replace(importPattern, '')
        .replace(/\/\*[\s\S]*?\*\//gu, '')
        .trim(),
    ).toBe('');
  });

  test('resolves every source CSS custom property or documents its external owner', () => {
    expect(
      findUnresolvedCustomProperties(
        collectCssSources(new URL('../', import.meta.url)),
      ),
    ).toEqual([]);
    expect(
      findUnresolvedCustomProperties([
        {
          path: 'fixture.css',
          css: '.fixture { color: var(--unknown-token); }',
        },
      ]),
    ).toEqual(['fixture.css:--unknown-token']);
  });

  test('ignores block comments while preserving live uses and fallbacks', () => {
    expect(
      findUnresolvedCustomProperties([
        {
          path: 'commented-declaration.css',
          css: '/* :root { --ghost-token: red; } */ .live { color: var(--ghost-token); }',
        },
      ]),
    ).toEqual(['commented-declaration.css:--ghost-token']);
    expect(
      findUnresolvedCustomProperties([
        {
          path: 'commented-use.css',
          css: '/* .ghost { color: var(--ghost-token); } */',
        },
      ]),
    ).toEqual([]);
    expect(
      findUnresolvedCustomProperties([
        {
          path: 'fallback.css',
          css: '.live { color: var(--ghost-token, currentColor); }',
        },
      ]),
    ).toEqual([]);
  });
  test('maps the approved light and dark Figma variables exactly', () => {
    expect(variablesFor(':root')).toMatchObject(lightPalette);
    expect(variablesFor(":root[data-theme='dark']")).toMatchObject(darkPalette);
  });

  test('keeps canonical focus-ring and layer ordering tokens', () => {
    const root = variablesFor(':root');
    expect(root).toMatchObject({
      '--focus-ring-width': '3px',
      '--focus-ring-offset': '2px',
      '--z-navigation': '10',
      '--z-sticky': '15',
      '--z-overlay': '20',
      '--z-dialog': '30',
    });
  });

  test('keeps semantic text and indicators above required contrast', () => {
    const light = variablesFor(':root');
    const dark = variablesFor(":root[data-theme='dark']");
    const focus = variablesFor('.focus-app-surface');

    for (const palette of [light, dark]) {
      expect(
        contrast(
          palette['--color-primary'] ?? '',
          palette['--color-primary-foreground'] ?? '',
        ),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(
          palette['--color-danger-surface'] ?? '',
          palette['--color-danger-foreground'] ?? '',
        ),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(
          palette['--color-surface'] ?? '',
          palette['--color-control-border'] ?? '',
        ),
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(
          palette['--color-surface'] ?? '',
          palette['--color-selected-indicator'] ?? '',
        ),
      ).toBeGreaterThanOrEqual(3);
    }
    expect(
      contrast(
        focus['--color-focus-ring'] ?? '',
        focus['--color-surface'] ?? '',
      ),
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrast(
        focus['--color-focus-ring'] ?? '',
        focus['--color-canvas'] ?? '',
      ),
    ).toBeGreaterThanOrEqual(3);
    for (const state of [
      '--color-reward-action',
      '--color-reward-action-hover',
      '--color-reward-action-active',
    ]) {
      expect(
        contrast(
          focus[state] ?? '',
          focus['--color-reward-action-foreground'] ?? '',
        ),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('defines the approved typography and geometry scales', () => {
    const root = variablesFor(':root');
    expect(root).toMatchObject({
      '--font-size-caption': '0.75rem',
      '--font-size-body': '0.875rem',
      '--space-1': '0.25rem',
      '--space-2': '0.5rem',
      '--space-3': '0.75rem',
      '--space-4': '1rem',
      '--space-5': '1.5rem',
      '--space-6': '2rem',
      '--radius-small': '0.5rem',
      '--radius-control': '0.75rem',
      '--radius-surface': '1rem',
    });
  });

  test('keeps the Side Panel chooser compact and horizontally bounded', () => {
    const list = declarationsFor('.side-panel-workflow-list');
    const item = declarationsFor('.side-panel-workflow-item');
    const actions = declarationsFor('.side-panel-workflow-item__actions');

    expect(list).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(item).toContain('grid-template-columns: minmax(0, 1fr) auto;');
    expect(item).toContain('min-width: 0;');
    expect(actions).toContain('flex-wrap: wrap;');
    expect(declarationsFor('.side-panel-header__close')).toContain(
      'width: var(--control-height);',
    );
    expect(declarationsFor('.side-panel-header__close')).toContain(
      'border-radius: 50%;',
    );
    expect(declarationsFor('.side-panel-app')).toContain('overflow-x: hidden;');
    expect(stylesheet).toMatch(
      /@media \(max-width: 34rem\)[\s\S]*?\.side-panel-header\s*\{[^}]*flex-direction: row;/u,
    );
  });

  test('self-hosts the approved Inter and Istok Web font families', () => {
    const fonts = readFileSync(fontsStylesheetUrl, 'utf8');
    const tokens = readFileSync(tokensStylesheetUrl, 'utf8');

    expect(fonts).toMatch(
      /font-family:\s*'Inter';[\s\S]*?font-style:\s*normal;[\s\S]*?font-weight:\s*100 900;[\s\S]*?font-display:\s*swap;[\s\S]*?url\('\/fonts\/InterVariable\.woff2'\) format\('woff2'\)/u,
    );
    expect(fonts).toMatch(
      /font-family:\s*'Istok Web';[\s\S]*?font-weight:\s*400;[\s\S]*?font-display:\s*swap;/u,
    );
    expect(fonts).toMatch(
      /font-family:\s*'Istok Web';[\s\S]*?font-weight:\s*700;[\s\S]*?font-display:\s*swap;/u,
    );
    expect(fonts).not.toMatch(/https?:\/\//u);
    for (const source of [
      'InterVariable.woff2',
      'IstokWeb-Regular-cyrillic.woff2',
      'IstokWeb-Regular-latin.woff2',
      'IstokWeb-Bold-cyrillic.woff2',
      'IstokWeb-Bold-latin.woff2',
    ]) {
      expect(fonts).toContain(`url('/fonts/${source}') format('woff2')`);
    }

    const normalizedTokens = tokens.replace(/\s+/gu, ' ');
    expect(normalizedTokens).toContain(
      "--font-family-inter: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;",
    );
    expect(normalizedTokens).toContain(
      "--font-family-istok-web: 'Istok Web', var(--font-family-inter);",
    );
    expect(declarationsFor(':root')).toContain(
      'font-family: var(--font-family-inter);',
    );

    for (const asset of [
      'InterVariable.woff2',
      'IstokWeb-Regular-cyrillic.woff2',
      'IstokWeb-Regular-latin.woff2',
      'IstokWeb-Bold-cyrillic.woff2',
      'IstokWeb-Bold-latin.woff2',
      'OFL-Inter.txt',
      'OFL-Istok-Web.txt',
      'README.md',
    ]) {
      expect(existsSync(new URL(asset, publicFontsUrl)), asset).toBe(true);
    }
  });

  test('preserves button variants during pending and distinguishes disabled', () => {
    const pending = declarationsFor(".button[aria-busy='true']");
    const disabled = declarationsFor(
      ".button:disabled:not([aria-busy='true'])",
    );

    expect(pending).not.toMatch(/background(?:-color)?:/u);
    expect(pending).toContain('cursor: progress;');
    expect(pending).toContain('opacity: 1;');
    expect(disabled).toContain('opacity: 0.52;');
    expect(declarationsFor('.button--primary')).toContain(
      'background: var(--color-primary);',
    );
    expect(declarationsFor('.button--secondary')).toContain(
      'background: var(--color-surface);',
    );
    expect(declarationsFor('.button--quiet')).toContain(
      'background: transparent;',
    );
    expect(declarationsFor('.button--danger')).toContain(
      'background: var(--color-danger-surface);',
    );
    expect(declarationsFor('.button--danger')).toContain(
      'border: 1px solid var(--color-danger);',
    );
    expect(stylesheet).not.toMatch(/\.button:hover:not\(:disabled\)/u);
  });

  test('defines shared icon sizing and stable circular icon controls', () => {
    expect(declarationsFor('.icon')).toContain('display: block;');
    expect(declarationsFor('.icon')).toContain('flex: 0 0 auto;');
    expect(declarationsFor('.button--icon')).toContain(
      'width: var(--control-height);',
    );
    expect(declarationsFor('.button--icon')).toContain('padding: 0;');
    expect(declarationsFor('.button--icon')).toContain('border-radius: 50%;');
  });

  test('defines the approved fixed rail, mint top bar and white Studio canvas', () => {
    expect(declarationsFor('.workflow-studio-shell')).toContain(
      'background: var(--color-chrome);',
    );
    expect(declarationsFor('.workflow-studio-shell__sidebar')).toContain(
      'position: sticky;',
    );
    expect(declarationsFor('.workflow-studio-shell__top-bar')).toContain(
      'background: var(--color-chrome);',
    );
    expect(
      declarationsFor('.workflow-studio-shell__top-bar-controls'),
    ).toContain('margin-left: auto;');
    expect(declarationsFor('.workflow-studio-shell__content')).toContain(
      'background: var(--color-surface);',
    );
    expect(
      declarationsFor('.workflow-studio-shell__workspace-label'),
    ).toContain('text-transform: uppercase;');
    expect(declarationsFor('.workflow-studio-shell__count')).toContain(
      'border-radius: 999px;',
    );
  });

  test('defines contextual Focus glass and compact responsive utility contracts', () => {
    const imageGlass = declarationsFor(
      ".focus-app__content[data-background='image']",
    );
    const colorGlass = declarationsFor(
      ".focus-app__content[data-background='color']",
    );
    expect(imageGlass).toContain(
      '--focus-glass-background: rgb(8 22 17 / 34%);',
    );
    expect(colorGlass).toMatch(
      /--focus-glass-background:\s*color-mix\(\s*in srgb,\s*var\(--focus-phase-color\) 72%,\s*rgb\(0 0 0 \/ 58%\)\s*\);/u,
    );
    expect(declarationsFor('.focus-app__content')).toContain(
      'background: var(--focus-glass-background);',
    );
    expect(declarationsFor('.focus-app__content')).toContain(
      'width: min(39.125rem, calc(100vw - 2rem), calc(100dvh - 2rem));',
    );
    expect(declarationsFor('.focus-environment__backdrop img')).toContain(
      'opacity: 1;',
    );
    expect(declarationsFor('.focus-utility-button')).toContain(
      'width: var(--control-height);',
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-header\s*\{[\s\S]*?position: relative;/u,
    );
    const rewardGlass = declarationsFor('.dialog--reward');
    expect(rewardGlass).toContain(
      'width: min(39.125rem, calc(100vw - 2rem), calc(100dvh - 2rem));',
    );
    expect(rewardGlass).toContain('background: var(--focus-glass-background);');
    expect(rewardGlass).toContain('border-radius: 50%;');
    expect(rewardGlass).toContain('align-items: center;');
    expect(rewardGlass).toContain('justify-content: center;');
    expect(declarationsFor('.dialog--reward > *')).toContain(
      'width: min(100%, 32rem);',
    );
    expect(declarationsFor('.session-controls__actions')).toContain(
      'flex-wrap: nowrap;',
    );
    expect(declarationsFor('.session-controls')).toContain('display: grid;');
    expect(declarationsFor('.reward-dialog__content')).toContain(
      'text-align: center;',
    );
    expect(declarationsFor('.dialog--reward::backdrop')).toContain(
      'background: transparent;',
    );
    expect(declarationsFor('.dialog--reward .button--primary')).toContain(
      'background: var(--color-reward-action);',
    );
    expect(
      declarationsFor('.dialog--reward .button--primary:hover:not(:disabled)'),
    ).toContain('background: var(--color-reward-action-hover);');
    expect(
      declarationsFor('.dialog--reward .button--primary:active:not(:disabled)'),
    ).toContain('background: var(--color-reward-action-active);');
  });

  test('applies accessible semantic tokens to errors, controls and selection', () => {
    expect(stylesheet).toMatch(
      /\.field__error\s*\{\s*color: var\(--color-danger-foreground\);/u,
    );
    expect(stylesheet).toMatch(
      /\.field input,[\s\S]*?border: 1px solid var\(--color-control-border\);/u,
    );
    expect(
      declarationsFor(
        ".editor-section-tabs > [role='tab'][aria-selected='true']",
      ),
    ).toContain('border-bottom-color: var(--color-selected-indicator);');
  });

  test('provides responsive Workflow Studio shell contracts without page overflow', () => {
    expect(declarationsFor('.workflow-studio-shell')).toContain(
      'min-width: 0;',
    );
    expect(declarationsFor('.workflow-studio-shell')).toContain(
      'grid-template-columns: 13.75rem minmax(0, 1fr);',
    );
    expect(declarationsFor('.workflow-studio-shell__content')).toContain(
      'min-width: 0;',
    );
    expect(declarationsFor('.workflow-studio-shell__sidebar')).toContain(
      'overflow-x: hidden;',
    );
    expect(declarationsFor('.workflow-studio-shell__tabs')).toContain(
      'flex-direction: column;',
    );
    expect(declarationsFor('.workflow-studio-shell__mode-indicator')).toContain(
      'display: inline-flex;',
    );
    expect(declarationsFor('.workflow-studio-shell__mode-indicator')).toContain(
      'background: var(--color-surface-muted);',
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.workflow-studio-shell\s*\{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.workflow-studio-shell__tabs\s*\{[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 34rem\)[\s\S]*?\.workflow-studio-shell__top-bar\s*\{[^}]*align-items: stretch;[^}]*flex-direction: column;/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 34rem\)[\s\S]*?\.workflow-studio-shell__top-bar-controls \.button\s*\{[^}]*width: 100%;/u,
    );
    expect(stylesheet).toMatch(/@media \(prefers-reduced-motion: reduce\)/u);
  });

  test('matches exact selectors rather than a more specific nested selector', () => {
    expect(declarationsFor('.button--secondary')).toContain(
      'background: var(--color-surface);',
    );
    expect(declarationsFor('.button--secondary')).not.toContain(
      'color: #10271f;',
    );
    expect(
      declarationsFor('.focus-app-surface .dialog .button--secondary'),
    ).toContain('color: #10271f;');
  });

  test('provides selected-state management controls and responsive library workspaces', () => {
    expect(declarationsFor('.side-panel-workflow-item__open span')).toContain(
      'var(--color-ink) 16%',
    );
    expect(declarationsFor('.switch-control__track')).toContain(
      'background: var(--color-surface-muted);',
    );
    expect(declarationsFor('.switch-control__track')).toContain(
      'pointer-events: none;',
    );
    expect(
      declarationsFor(
        '.switch-control__input input:checked + .switch-control__track',
      ),
    ).toContain('background: var(--color-primary);');
    expect(
      declarationsFor('.segmented-control input:checked + span'),
    ).toContain('background: var(--color-surface);');
    expect(declarationsFor('.asset-library__workspace')).toContain(
      'grid-template-columns: minmax(0, 1fr) minmax(20rem, 25rem);',
    );
    expect(declarationsFor('.asset-library__toolbar')).toContain(
      'grid-template-columns: minmax(12rem, 1fr) auto minmax(10rem, 12rem);',
    );
    expect(declarationsFor('.asset-library__toolbar')).toContain(
      'margin-right: calc(min(25rem, 32vw) + var(--space-4));',
    );
    expect(declarationsFor('.asset-library__details')).toContain(
      'position: fixed;',
    );
    expect(declarationsFor('.asset-library__details')).toContain('bottom: 0;');
    expect(
      declarationsFor('.asset-library__toolbar .segmented-control'),
    ).toContain('min-width: 14rem;');
    expect(declarationsFor('.asset-list--images')).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr));',
    );
    expect(declarationsFor('.asset-list--audio')).toContain(
      'flex-direction: column;',
    );
    expect(declarationsFor('.asset-item__overflow')).toContain(
      'z-index: var(--z-dialog);',
    );
    expect(
      declarationsFor(
        ".asset-item--image:not([data-selected='true']) .asset-item__summary",
      ),
    ).toContain('min-height: 4.75rem;');
    expect(declarationsFor('.asset-item--audio')).toContain(
      'grid-template-columns: minmax(10rem, 16rem) minmax(0, 1fr) auto;',
    );
    expect(declarationsFor('.asset-item--audio')).toContain(
      'min-height: 3.5rem;',
    );
    expect(declarationsFor('.settings-card__header')).toContain(
      'display: flex;',
    );
    expect(declarationsFor('.settings-card__divider')).toContain(
      'border-top: 1px solid var(--color-border);',
    );
    expect(declarationsFor('.settings-appearance-primary')).toContain(
      'grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);',
    );
    expect(declarationsFor('.settings-appearance-ranges')).toContain(
      'grid-template-columns: repeat(2, minmax(0, 1fr));',
    );
    expect(declarationsFor('.settings-theme-options__grid')).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr));',
    );
    expect(declarationsFor('.settings-theme-option__preview')).toContain(
      'background-image:',
    );
    expect(declarationsFor('.settings-audio-row')).toContain(
      'grid-template-columns: auto minmax(10rem, 1fr) minmax(13rem, 1fr) auto;',
    );
    expect(declarationsFor('.settings-card--audio')).toContain(
      'background: var(--color-surface-muted);',
    );
    expect(declarationsFor('.settings-application-grid')).toContain(
      'grid-template-columns: repeat(2, minmax(0, 1fr));',
    );
    expect(declarationsFor('.segmented-control label > span')).toContain(
      'white-space: nowrap;',
    );
    expect(declarationsFor(".settings-page input[type='range']")).toContain(
      'accent-color: var(--color-primary);',
    );
    expect(
      declarationsFor(".settings-page input[type='range']:focus-visible"),
    ).toContain('outline: 3px solid var(--color-focus);');
    expect(
      declarationsFor(".settings-page input[type='range']:disabled"),
    ).toContain('opacity: 0.52;');
    expect(declarationsFor('.workflow-list__metadata')).toContain(
      'display: grid;',
    );
    expect(declarationsFor('.workflow-list__item')).toContain(
      'grid-template-columns: 3.75rem minmax(20rem, 1fr) auto;',
    );
    expect(declarationsFor('.workflow-list__thumbnail')).toContain(
      'height: 3.75rem;',
    );
    expect(declarationsFor('.workflow-library__search:focus-within')).toContain(
      'outline: 3px solid var(--color-focus);',
    );
    expect(declarationsFor('.workflow-library__toolbar')).toContain(
      'grid-template-columns: minmax(0, 19rem) minmax(0, 1fr);',
    );
    expect(declarationsFor('.workflow-library__sort > span')).toContain(
      'flex: 0 0 auto;',
    );
    expect(declarationsFor('.workflow-library__sort > span')).toContain(
      'white-space: nowrap;',
    );
    expect(declarationsFor('.workflow-list__overflow')).toContain(
      'z-index: var(--z-dialog);',
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 75rem\)[\s\S]*?\.asset-library__workspace\s*\{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 56rem\)[\s\S]*?\.asset-library__toolbar\s*\{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/u,
    );
  });

  test('uses the approved shared shell, hierarchy, tabs and semantic surfaces', () => {
    expect(declarationsFor('.workflow-studio-shell__sidebar')).toContain(
      'grid-template-rows: auto auto auto minmax(0, 1fr);',
    );
    expect(declarationsFor('.workflow-studio-shell__workspace')).toContain(
      'grid-template-rows: auto minmax(0, 1fr);',
    );
    expect(declarationsFor('.workflow-studio-shell__top-bar h1')).toContain(
      'font-size: 1.25rem;',
    );
    expect(
      declarationsFor(
        ".workflow-studio-shell__tabs .tab[aria-selected='true']",
      ),
    ).toContain('border-color: transparent;');
    expect(declarationsFor('.editor-section-tabs')).toContain(
      'border-bottom: 1px solid var(--color-border);',
    );
    const editorTabsRoot = declarationsFor('.workflow-editor__tabs-root');
    expect(editorTabsRoot).toContain('display: flex;');
    expect(editorTabsRoot).toContain('flex-direction: column;');
    expect(editorTabsRoot).toContain('gap: var(--space-3);');
    expect(editorTabsRoot).toContain('min-width: 0;');
    expect(declarationsFor('.settings-group')).toContain(
      'background: var(--color-surface);',
    );
    expect(declarationsFor('.phase-editor')).toContain(
      'background: var(--color-surface);',
    );
    expect(
      declarationsFor('.focus-app-surface .dialog .button--secondary'),
    ).toContain('background: #ffffff;');
  });

  test('provides theme-neutral Focus and single-column Side Panel contracts', () => {
    const focus = declarationsFor('.focus-app-surface');
    const header = declarationsFor('.focus-header');
    const panel = declarationsFor('.side-panel-app');

    expect(focus).toContain('--color-surface: #f5faf7;');
    expect(focus).toContain('--color-ink: #f5faf7;');
    expect(focus).toContain('--color-ink-muted: #c0d0c8;');
    expect(focus).toContain('--color-primary-hover: #3b8968;');
    expect(focus).toContain('--color-primary-active: #245f47;');
    expect(focus).toContain('--color-primary-soft: #c2e9d3;');
    expect(focus).toContain('--color-accent-soft: #c2e9d3;');
    expect(focus).toContain('--color-focus-ring: #4a7aff;');
    expect(focus).toContain('--color-focus: #4a7aff;');
    expect(focus).toContain('--color-reward-surface: #fff0dc;');
    expect(focus).toContain('--color-reward-foreground: #814d0f;');
    expect(focus).toContain('--color-danger-surface: #fff4f1;');
    expect(focus).toContain('--color-danger-soft: #fff4f1;');
    expect(focus).toContain('--color-danger-foreground: #843c30;');
    expect(focus).toContain('--color-control-border: #718b80;');
    expect(focus).toContain('--color-selected-indicator: #2f7b5c;');
    expect(focus).toContain('color-scheme: light;');
    expect(focus).toContain('background: var(--color-canvas);');
    expect(declarationsFor('.focus-app__content')).toContain('color: #f5faf7;');
    expect(header).toContain('justify-content: space-between;');
    expect(panel).toContain('overflow-x: hidden;');
    expect(stylesheet).toMatch(
      /\.compact-session-summary__identity span\s*\{[^}]*color: var\(--color-ink\);/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-header\s*\{[^}]*align-items: stretch;[^}]*flex-direction: column;/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-header\s*\{[^}]*position: relative;/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-app-surface\s*\{[^}]*grid-template-rows: auto minmax\(0, 1fr\);/u,
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-app__utility-actions\s*\{[^}]*align-self: flex-end;[^}]*flex-wrap: wrap;/u,
    );
    expect(stylesheet).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.focus-app__content:has\(\.active-session\[data-transitioning='true'\]\)/u,
    );
  });

  test('uses the approved circular Focus timer panel with a narrow fallback', () => {
    const timer = declarationsFor('.focus-app__content');
    const reward = declarationsFor('.dialog--reward');

    expect(timer).toContain('aspect-ratio: 1;');
    expect(timer).toContain(
      'width: min(39.125rem, calc(100vw - 2rem), calc(100dvh - 2rem));',
    );
    expect(timer).toContain('border-radius: 50%;');
    expect(timer).toContain('place-items: center;');
    expect(reward).toContain(
      'width: min(39.125rem, calc(100vw - 2rem), calc(100dvh - 2rem));',
    );
    expect(reward).toContain(
      'min-height: min(39.125rem, calc(100vw - 2rem), calc(100dvh - 2rem));',
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 52rem\)[\s\S]*?\.focus-app__content\s*\{[^}]*aspect-ratio: auto;[^}]*border-radius: var\(--radius-surface\);/u,
    );
  });

  test('provides the approved phase sequence and atmospheric preview contracts', () => {
    const sequence = declarationsFor('.phase-sequence');
    const entry = declarationsFor('.phase-sequence__entry');
    const indicator = declarationsFor('.phase-drop-indicator');
    const dragging = declarationsFor(
      ".phase-sequence__entry[data-dragging='true']",
    );
    const preview = declarationsFor('.phase-environment-preview');
    const image = declarationsFor('.phase-environment-preview__image');

    expect(sequence).toContain('display: flex;');
    expect(sequence).toContain('overflow-x: auto;');
    expect(sequence).toContain('scroll-snap-type: inline proximity;');
    expect(entry).toContain('flex: 0 0 15.5rem;');
    expect(entry).toContain('display: block;');
    expect(indicator).toContain('flex: 0 0 0.25rem;');
    expect(indicator).toContain('width: 0.25rem;');
    expect(indicator).toContain('align-self: stretch;');
    expect(dragging).toContain('background: var(--color-accent-soft);');
    expect(dragging).toContain('border-color: var(--color-accent);');
    expect(preview).toContain('overflow: hidden;');
    expect(preview).toContain('height: clamp(11rem, 20vw, 17.25rem);');
    expect(declarationsFor('.phase-sequence__thumbnail')).toContain(
      'width: 3rem;',
    );
    expect(declarationsFor('.phase-sequence__thumbnail')).toContain(
      'grid-row: 1 / 4;',
    );
    expect(declarationsFor('.phase-sequence__duration')).toContain(
      'grid-column: 2;',
    );
    expect(declarationsFor('.phase-sequence__item strong')).toContain(
      'font-size: var(--font-size-body);',
    );
    expect(
      declarationsFor('.phase-settings__card .phase-settings__basic'),
    ).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(declarationsFor('.phase-actions-menu')).toContain(
      'z-index: var(--z-dialog);',
    );
    expect(declarationsFor('.phase-settings__cards')).toContain(
      'grid-template-columns: repeat(2, minmax(0, 1fr));',
    );
    expect(declarationsFor('.reward-editor__configuration-fields')).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr));',
    );
    expect(declarationsFor('.reward-editor__side-layout')).toContain(
      'grid-template-columns: minmax(18rem, 0.9fr) minmax(22rem, 1.1fr);',
    );
    expect(
      declarationsFor(".reward-side-list__item[aria-pressed='true']"),
    ).toContain('border-color: var(--color-reward);');
    expect(declarationsFor('.reward-side__fields')).toContain(
      'grid-template-columns: minmax(0, 1fr) minmax(7rem, 0.35fr);',
    );
    expect(declarationsFor('.quick-setup__recipe')).toContain(
      'grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);',
    );
    expect(
      declarationsFor('.quick-reward-side').replace(/\s+/gu, ' '),
    ).toContain('grid-template-columns: 2.75rem minmax(0, 1fr) 5.5rem 2.5rem;');
    expect(declarationsFor('.quick-reward-side > .button')).toContain(
      'grid-column: 4;',
    );
    expect(stylesheet).not.toContain('--motion-duration-medium');
    expect(stylesheet).not.toContain('--color-border-control');
    expect(declarationsFor('.quick-phase-asset-row')).toContain(
      'grid-template-columns: 2.75rem minmax(0, 1fr);',
    );
    expect(declarationsFor('.quick-phase-asset-row__preview')).toContain(
      'width: 2.75rem;',
    );
    expect(declarationsFor('.quick-reward-drawer')).toContain('display: flex;');
    expect(declarationsFor('.quick-reward-drawer')).toContain(
      'position: fixed;',
    );
    expect(declarationsFor('.quick-reward-drawer')).toContain(
      'flex-direction: column;',
    );
    expect(
      declarationsFor(".quick-reward-drawer[data-modal='false']"),
    ).toContain('height: 100dvh;');
    expect(stylesheet).not.toContain(
      ".quick-setup[data-reward-drawer-open='true']",
    );
    expect(declarationsFor('.quick-reward-drawer')).toContain(
      'border-radius: 0;',
    );
    expect(declarationsFor('.quick-reward-drawer')).toContain(
      '--quick-reward-drawer-duration: 280ms;',
    );
    expect(
      declarationsFor(
        ".quick-reward-drawer[data-modal='false'][data-state='open']",
      ),
    ).toContain(
      'animation: quick-reward-drawer-enter var(--quick-reward-drawer-duration)',
    );
    expect(
      declarationsFor(
        ".quick-reward-drawer[data-modal='false'][data-state='closed']",
      ),
    ).toContain(
      'animation: quick-reward-drawer-exit var(--quick-reward-drawer-duration)',
    );
    expect(stylesheet).toContain('@keyframes quick-reward-drawer-enter');
    expect(stylesheet).toContain('@keyframes quick-reward-drawer-exit');
    expect(stylesheet).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.quick-reward-drawer\[data-modal='false'\][\s\S]*?animation: none;/u,
    );
    expect(declarationsFor('.quick-reward-drawer__overlay')).toContain(
      'position: fixed;',
    );
    expect(declarationsFor('.quick-reward-drawer__sides')).toContain(
      'flex: 1 1 auto;',
    );
    expect(declarationsFor('.quick-reward-drawer__sides')).toContain(
      'overflow-y: auto;',
    );
    expect(declarationsFor('.quick-reward-drawer__footer')).toContain(
      'margin-top: auto;',
    );
    expect(image).toContain('object-fit: cover;');
    expect(
      declarationsFor(".phase-sequence__entry[data-selected='true']"),
    ).toContain('border-color: var(--color-selected-indicator);');
  });
});
