// The few colours that can't use the tokens (the browser reads them before any CSS loads)
// must still equal the tokens.
import { describe, expect, it } from 'vitest';
import { parseTokens } from '../lib/contrast';
import indexHtml from '../../index.html?raw';
import manifestText from '../../public/manifest.webmanifest?raw';
import tokensCss from './tokens.css?raw';

const tokens = parseTokens(tokensCss);
const manifest = JSON.parse(manifestText) as { theme_color: string; background_color: string; icons: { src: string }[] };
const same = (a: string | undefined, b: string | undefined) => expect(a?.toLowerCase()).toBe(b?.toLowerCase());

describe('colours outside the stylesheet', () => {
  it('the installed app\'s title bar is the maroon binding, its splash screen the page', () => {
    same(manifest.theme_color, tokens.binding?.light);
    same(manifest.background_color, tokens.page?.light);
  });

  it('the browser bar is the maroon binding in light and dark', () => {
    const meta = (scheme: string) =>
      new RegExp(`<meta name="theme-color" content="(#[0-9A-Fa-f]{6})" media="\\(prefers-color-scheme: ${scheme}\\)"`).exec(indexHtml)?.[1];
    same(meta('light'), tokens.binding?.light);
    same(meta('dark'), tokens.binding?.dark);
  });

  it('the page links the manifest, which lists the icons Edge needs to install the app', () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(manifest.icons.map((i) => i.src)).toEqual(expect.arrayContaining(['/icon-192.png', '/icon-512.png']));
  });
});
