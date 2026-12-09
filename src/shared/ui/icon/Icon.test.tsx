import { render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { describe, expect, test } from 'vitest';

import * as iconExports from './index';
import type { IconProps } from './index';

const iconComponents = Object.entries(iconExports).filter(
  ([name, value]) => name.endsWith('Icon') && typeof value === 'function',
) as [string, ComponentType<IconProps>][];

describe('icon components', () => {
  test('exports every approved icon as a standalone component', () => {
    expect(iconComponents).toHaveLength(50);
    expect(Object.keys(iconExports)).toEqual(
      expect.arrayContaining(iconComponents.map(([name]) => name)),
    );
    expect(iconExports).not.toHaveProperty('Icon');
    expect(iconExports).not.toHaveProperty('iconNames');
  });

  test.each(iconComponents)(
    '%s renders one decorative SVG with normalized runtime markup',
    (_name, IconComponent) => {
      const { container } = render(<IconComponent />);
      const svg = container.querySelector('svg');
      const markup = container.innerHTML;

      expect(container.querySelectorAll('svg')).toHaveLength(1);
      expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
      expect(svg).toHaveAttribute('fill', 'none');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('focusable', 'false');
      expect(svg).not.toHaveAttribute('role');
      expect(svg?.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(svg?.textContent).toBe('');
      expect(markup).not.toMatch(/#[\da-f]{3,8}|white|black/iu);
      expect(markup).not.toMatch(/\bid=/u);
      expect(markup).not.toMatch(/url\(#/u);
      expect(markup).not.toMatch(/<text\b/iu);
      expect(markup).toContain('currentColor');
    },
  );

  test('supports shared size and className presentation', () => {
    const PlayIcon = iconExports.PlayIcon;
    const { container } = render(
      <PlayIcon size="1.5rem" className="custom-icon" />,
    );
    const svg = container.querySelector('svg');

    expect(svg).toHaveClass('icon', 'custom-icon');
    expect(svg).toHaveStyle({ '--icon-size': '1.5rem' });
    expect(container.innerHTML).toContain('currentColor');
  });

  test('preserves the approved overflow geometry for the more action', () => {
    const MoreIcon = iconExports.MoreIcon;
    const { container } = render(<MoreIcon />);

    expect(
      [...container.querySelectorAll('path')].map((path) =>
        path.getAttribute('d'),
      ),
    ).toEqual([
      'M10.5 12C10.5 12.8284 11.1716 13.5 12 13.5C12.8284 13.5 13.5 12.8284 13.5 12C13.5 11.1716 12.8284 10.5 12 10.5C11.1716 10.5 10.5 11.1716 10.5 12Z',
      'M16.5 12C16.5 12.8284 17.1716 13.5 18 13.5C18.8284 13.5 19.5 12.8284 19.5 12C19.5 11.1716 18.8284 10.5 18 10.5C17.1716 10.5 16.5 11.1716 16.5 12Z',
      'M4.5 12C4.5 12.8284 5.17157 13.5 6 13.5C6.82843 13.5 7.5 12.8284 7.5 12C7.5 11.1716 6.82843 10.5 6 10.5C5.17157 10.5 4.5 11.1716 4.5 12Z',
    ]);
  });
});
