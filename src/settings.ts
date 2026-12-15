export type GameSettings = { quality: 'performance' | 'balanced'; mouseSensitivity: number; fov: number; };
export const GAME_SETTINGS_KEY = 'the-last-choice-settings-v1';
export const DEFAULT_GAME_SETTINGS: GameSettings = { quality: 'performance', mouseSensitivity: 0.0022, fov: 58 };
export function sanitizeGameSettings(value: Partial<GameSettings> | null | undefined): GameSettings {
  const sensitivity = Number(value?.mouseSensitivity); const fov = Number(value?.fov);
  return { quality: value?.quality === 'balanced' ? 'balanced' : 'performance', mouseSensitivity: Number.isFinite(sensitivity) ? Math.max(0.001, Math.min(0.004, sensitivity)) : DEFAULT_GAME_SETTINGS.mouseSensitivity, fov: Number.isFinite(fov) ? Math.round(Math.max(50, Math.min(72, fov))) : DEFAULT_GAME_SETTINGS.fov };
}
export function loadGameSettings(): GameSettings { try { const raw = localStorage.getItem(GAME_SETTINGS_KEY); return raw ? sanitizeGameSettings(JSON.parse(raw) as Partial<GameSettings>) : { ...DEFAULT_GAME_SETTINGS }; } catch { return { ...DEFAULT_GAME_SETTINGS }; } }
export function saveGameSettings(settings: GameSettings): void { try { localStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(sanitizeGameSettings(settings))); } catch { /* Settings storage is optional. */ } }
