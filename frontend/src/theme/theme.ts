export const THEME_STORAGE_KEY = 'tektribe-theme';

export const THEME_KEYS = ['ember', 'jungle', 'emerald', 'forest', 'void', 'contrast'] as const;

export type ThemeKey = (typeof THEME_KEYS)[number];

export const DEFAULT_THEME: ThemeKey = 'ember';

export interface ThemePreset {
  key: ThemeKey;
  label: string;
  swatch: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { key: 'ember', label: 'Ember', swatch: '#E08A2E' },
  { key: 'jungle', label: 'Jungle', swatch: '#00FF7F' },
  { key: 'emerald', label: 'Emerald Forest', swatch: '#1FB88A' },
  { key: 'forest', label: 'Forest', swatch: '#86B96D' },
  { key: 'void', label: 'Void', swatch: '#1FB5A8' },
  { key: 'contrast', label: 'High contrast', swatch: '#FFD23F' },
];

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === 'string' && (THEME_KEYS as readonly string[]).includes(value);
}

export function readStoredTheme(): ThemeKey {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeKey(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: ThemeKey): void {
  const next = isThemeKey(theme) ? theme : DEFAULT_THEME;
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = 'dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    /* private mode still gets the live theme */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const base = getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim();
    if (base) meta.setAttribute('content', base);
  }
}

export function initTheme(): ThemeKey {
  const theme = readStoredTheme();
  applyTheme(theme);
  return theme;
}
