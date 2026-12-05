import type { ColorByMode, VisualizationMode } from '../analysis/types';

const PREF_KEY = 'deadcode_ui_prefs_v1';

export interface UserPreferences {
  visualizationMode: VisualizationMode;
  colorBy: ColorByMode;
  showLabels3D: boolean;
  showClusters3D: boolean;
}

const DEFAULT_PREFS: UserPreferences = {
  visualizationMode: 'architecture',
  colorBy: 'metric',
  showLabels3D: true,
  showClusters3D: true,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPreferences(): void {
  try {
    localStorage.removeItem(PREF_KEY);
  } catch {
    // Ignore
  }
}
