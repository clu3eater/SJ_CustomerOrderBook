/**
 * Light, Dark or Automatic (follows the device), remembered on each device.
 * index.html applies the saved choice before the first paint, so there is no flash.
 */
export type ThemeChoice = 'light' | 'dark' | 'auto';

export const THEME_KEY = 'jcoms-theme';

export function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'auto') delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Private browsing: the choice lasts until the page closes.
  }
}
