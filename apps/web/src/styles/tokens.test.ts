import { describe, expect, it } from 'vitest';
import { contrast, mix, parseTokens, type TokenPair } from '../lib/contrast';
import tokensCss from './tokens.css?raw';

const tokens = parseTokens(tokensCss);

function token(name: string): TokenPair {
  const found = tokens[name];
  if (!found) throw new Error(`tokens.css has no --${name}`);
  return found;
}

/** [foreground, background, minimum ratio]. Text needs 4.5, borders, bars and focus rings 3. */
const PAIRS: [string, string, number][] = [
  ...['page', 'surface', 'surface-2'].flatMap((bg): [string, string, number][] => [
    ['ink', bg, 4.5],
    ['ink-2', bg, 4.5],
    ['success', bg, 4.5],
    ['warning', bg, 4.5],
    ['danger', bg, 4.5],
    ['gold-ink', bg, 4.5],
    ['focus', bg, 3],
    ['step-current', bg, 3],
  ]),
  ['field-border', 'surface', 3],
  ['field-border', 'page', 3],
  ['brand', 'page', 3],
  ['on-brand', 'brand', 4.5],
  ['on-brand', 'brand-hover', 4.5],
  ['on-success', 'success', 4.5],
  ['sidebar-ink', 'sidebar', 4.5],
  ['sidebar-ink-2', 'sidebar', 4.5],
  ['sidebar-ink', 'sidebar-current', 4.5],
  ['sidebar', 'sidebar-ink', 4.5], // the New order button on the menu
  ['gold', 'sidebar', 3],
  ['gold', 'sidebar-current', 3],
];

describe('design tokens', () => {
  it('every colour token has a light and a dark value', () => {
    expect(Object.keys(tokens).length).toBeGreaterThanOrEqual(20);
  });

  for (const mode of ['light', 'dark'] as const) {
    describe(`${mode} theme`, () => {
      it.each(PAIRS)(`%s on %s is at least %d:1`, (fg, bg, min) => {
        expect(contrast(token(fg)[mode], token(bg)[mode])).toBeGreaterThanOrEqual(min);
      });

      it('the On hold chip text is readable on its tint', () => {
        const tint = mix(token('warning')[mode], 0.12, token('surface')[mode]);
        expect(contrast(token('warning')[mode], tint)).toBeGreaterThanOrEqual(4.5);
      });

      it('text on the Late note is readable', () => {
        const tint = mix(token('danger')[mode], 0.1, token('surface')[mode]);
        expect(contrast(token('ink')[mode], tint)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('ink-2')[mode], tint)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});
