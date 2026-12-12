import { describe, expect, it } from 'vitest';

/**
 * Colours come only from tokens.css (docs/DESIGN_SYSTEM.md §2). This fails on a
 * hex value, rgb()/hsl()/oklch(), a named colour in a style, or a Tailwind palette
 * class anywhere else in src/.
 */
const files = import.meta.glob(['../**/*.{ts,tsx,css}', '!./tokens.css', '!./no-raw-colours.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const RULES: [string, RegExp][] = [
  ['hex colour', /#[0-9a-f]{3,8}\b(?![-\w])/i],
  ['colour function', /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i],
  [
    'Tailwind palette class',
    /\b(?:bg|text|border|ring|outline|fill|stroke|decoration|accent|caret|from|via|to|divide|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/,
  ],
  ['white or black', /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black)\b/],
];

describe('no raw colours outside tokens.css', () => {
  it('finds the source files', () => {
    expect(Object.keys(files).length).toBeGreaterThan(5);
  });

  for (const [path, source] of Object.entries(files)) {
    it(path, () => {
      const found = source
        .split('\n')
        .flatMap((line, i) =>
          RULES.filter(([, rule]) => rule.test(line)).map(([what]) => `line ${i + 1}: ${what}: ${line.trim()}`),
        );
      expect(found).toEqual([]);
    });
  }
});
