import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

/**
 * Dark mode must be a color-only change. This guards the CSS contract so a
 * future edit cannot silently alter layout, spacing, sizing or typography.
 */
describe('Dark mode stylesheet contract', () => {
  const css = readFileSync(
    fileURLToPath(new URL('../index.css', import.meta.url)),
    'utf-8'
  );
  const darkBlock = css.slice(css.lastIndexOf('DARK MODE'));

  const allowedProperties = new Set([
    'color-scheme',
    'scrollbar-color',
    'background-color',
    'color',
    'border-color',
    '--tw-ring-color',
    '--tw-gradient-from',
    '--tw-gradient-via',
    '--tw-gradient-to',
    '--dm-bg',
    '--dm-panel',
    '--dm-surface',
    '--dm-elevated',
    '--dm-hover',
    '--dm-border',
    '--dm-border-strong',
    '--dm-text',
    '--dm-muted',
  ]);

  it('only declares color-related properties', () => {
    const properties = Array.from(darkBlock.matchAll(/([a-zA-Z-]+)\s*:\s*[^;{}]+;/g)).map(
      (match) => match[1]
    );
    expect(properties.length).toBeGreaterThan(0);
    expect(properties.filter((property) => !allowedProperties.has(property))).toEqual([]);
  });

  it('never changes layout, spacing or typography values', () => {
    expect(darkBlock).not.toMatch(
      /\b(?:width|height|min-width|max-width|min-height|max-height|padding|margin|gap|display|position|top|right|bottom|left|font-size|line-height|letter-spacing|border-width|border-radius|flex|grid|overflow|transform|opacity)\s*:/
    );
  });
});
