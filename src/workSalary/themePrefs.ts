export type AccentTheme = 'emerald' | 'blue' | 'indigo' | 'amber' | 'rose';
export type FontScale = 'normal' | 'large' | 'xlarge';

export interface AppearancePrefs {
  accent: AccentTheme;
  fontScale: FontScale;
}

const APPEARANCE_KEY = 'hodory_appearance_v1';

export const ACCENT_OPTIONS: Array<{
  id: AccentTheme;
  label: string;
  swatch: string;
}> = [
  { id: 'emerald', label: 'أخضر زمردي', swatch: '#047857' },
  { id: 'blue', label: 'أزرق ملكي', swatch: '#1d4ed8' },
  { id: 'indigo', label: 'نيلي كحلي', swatch: '#4338ca' },
  { id: 'amber', label: 'ذهبي كهرماني', swatch: '#b45309' },
  { id: 'rose', label: 'عنّابي وردي', swatch: '#be123c' },
];

export const FONT_SCALE_OPTIONS: Array<{
  id: FontScale;
  label: string;
  sample: string;
}> = [
  { id: 'normal', label: 'عادي', sample: 'أ ب' },
  { id: 'large', label: 'كبير', sample: 'أ ب' },
  { id: 'xlarge', label: 'كبير جداً', sample: 'أ ب' },
];

export function loadAppearancePrefs(): AppearancePrefs {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearancePrefs>;
      const validAccents: AccentTheme[] = ['emerald', 'blue', 'indigo', 'amber', 'rose'];
      const validScales: FontScale[] = ['normal', 'large', 'xlarge'];
      return {
        accent: validAccents.includes(parsed.accent as AccentTheme)
          ? (parsed.accent as AccentTheme)
          : 'emerald',
        fontScale: validScales.includes(parsed.fontScale as FontScale)
          ? (parsed.fontScale as FontScale)
          : 'normal',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { accent: 'emerald', fontScale: 'normal' };
}

export function saveAndApplyAppearancePrefs(prefs: AppearancePrefs): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  applyAppearancePrefsToDom(prefs);
}

export function applyAppearancePrefsToDom(prefs: AppearancePrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (prefs.accent === 'emerald') {
    root.removeAttribute('data-accent');
  } else {
    root.setAttribute('data-accent', prefs.accent);
  }

  if (prefs.fontScale === 'normal') {
    root.removeAttribute('data-font-scale');
  } else {
    root.setAttribute('data-font-scale', prefs.fontScale);
  }
}
