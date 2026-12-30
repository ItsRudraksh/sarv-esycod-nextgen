export type AppPhase = 1 | 2 | 3 | 4 | 5;

function parseBoolEnv(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
}

function parseMaxPhase(value: unknown): AppPhase {
  if (value === undefined || value === null || value === "") {
    return 5;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return 5;
  const clamped = Math.min(5, Math.max(1, Math.trunc(num)));
  return clamped as AppPhase;
}

/**
 * Maximum release phase exposed in the UI (1..5).
 * Controlled via `VITE_MAX_PHASE` (or `-MaxPhase` in `scripts/03-start-dev-stack.ps1`).
 * Defaults to 5 (full platform).
 */
export const MAX_PHASE: AppPhase = parseMaxPhase(import.meta.env.VITE_MAX_PHASE);

/**
 * Debug mode flag enabling the Live Automated Test Runner & Dev Seed controls.
 * OFF by default (even in `pnpm dev`) so company demos show a clean production UI.
 * Enable via `VITE_DEBUG_MODE=true` (or `-DebugMode`).
 */
export const DEBUG_MODE: boolean = parseBoolEnv(import.meta.env.VITE_DEBUG_MODE);

/**
 * Live tab screen-recorder toggle inside Debug Mode.
 * OFF by default; enable via `VITE_ENABLE_RECORDER=true` (or `-EnableRecorder`).
 */
export const RECORDER_ENABLED: boolean =
  DEBUG_MODE && parseBoolEnv(import.meta.env.VITE_ENABLE_RECORDER);

export function isPhaseEnabled(phase: AppPhase): boolean {
  return phase <= MAX_PHASE;
}
