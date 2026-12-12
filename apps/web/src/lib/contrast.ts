/**
 * WCAG 2.1 contrast, used by tokens.test.ts and the /design page.
 * Colours are "#RRGGBB" strings read from tokens.css, never typed here.
 */

export interface TokenPair {
  light: string;
  dark: string;
}

const HEX = /^#[0-9a-f]{6}$/i;

function channels(hex: string): [number, number, number] {
  if (!HEX.test(hex)) throw new RangeError(`Not a #RRGGBB colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The same as CSS color-mix(in srgb, a weight, b). */
export function mix(a: string, weight: number, b: string): string {
  const ca = channels(a);
  const cb = channels(b);
  return `#${ca.map((v, i) => Math.round(v * weight + (cb[i] ?? 0) * (1 - weight)).toString(16).padStart(2, '0')).join('')}`;
}

/** Every `--name: light-dark(#light, #dark)` declaration in a stylesheet. */
export function parseTokens(css: string): Record<string, TokenPair> {
  const tokens: Record<string, TokenPair> = {};
  const declaration = /--([a-z0-9-]+):\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/gi;
  for (const [, name = '', light = '', dark = ''] of css.matchAll(declaration)) {
    tokens[name] = { light: light.toUpperCase(), dark: dark.toUpperCase() };
  }
  return tokens;
}
