// Version this schema and generator together when generated boards change.
export const RUN_STORAGE_KEY = 'open-arrows:run:v1';
export const RUN_VERSION = 1;
export const GENERATOR_VERSION = 1;

/** @typedef {{ difficultyLevel: number, customDims: {cols: number, rows: number} | null, maxHearts: number }} GameConfig */
/** @typedef {{ removedArrowIds: number[], moves: number, mistakes: number }} Progress */
/** @typedef {{ version: number, generatorVersion: number, seed: number, config: GameConfig, hearts: number, elapsedSeconds: number, progress: Progress }} SavedRun */

const isInt = (value, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value >= min && value <= max;

/** Return a sanitized copy; malformed or incompatible saves never reach the engine.
 * @param {any} value
 * @returns {SavedRun | null}
 */
export function validateSavedRun(value) {
  if (!value || value.version !== RUN_VERSION || value.generatorVersion !== GENERATOR_VERSION) return null;
  const { config, progress } = value;
  if (!config || !progress || !isInt(value.seed, 0, 0xffffffff)) return null;
  if (!isInt(config.difficultyLevel, 1, 9) || !isInt(config.maxHearts, 0, 99)) return null;
  if (!isInt(value.hearts, 0, 99) || (config.maxHearts > 0 && (value.hearts === 0 || value.hearts > config.maxHearts))) return null;
  if (config.maxHearts === 0 && value.hearts !== 0) return null;
  if (!isInt(value.elapsedSeconds, 0) || !isInt(progress.moves, 0) || !isInt(progress.mistakes, 0, progress.moves)) return null;
  const dims = config.customDims;
  if (dims !== null && (!dims || !isInt(dims.cols, 1, 999) || !isInt(dims.rows, 1, 999))) return null;
  if (!Array.isArray(progress.removedArrowIds) || progress.removedArrowIds.length > 999 * 999) return null;
  const ids = progress.removedArrowIds;
  if (!ids.every(id => isInt(id, 0, 999 * 999 - 1)) || new Set(ids).size !== ids.length) return null;
  if (progress.moves < ids.length + progress.mistakes) return null;
  return {
    version: RUN_VERSION,
    generatorVersion: GENERATOR_VERSION,
    seed: value.seed,
    config: {
      difficultyLevel: config.difficultyLevel,
      customDims: dims ? { cols: dims.cols, rows: dims.rows } : null,
      maxHearts: config.maxHearts,
    },
    hearts: value.hearts,
    elapsedSeconds: value.elapsedSeconds,
    progress: { removedArrowIds: [...ids], moves: progress.moves, mistakes: progress.mistakes },
  };
}

/** Validate IDs against the regenerated board before restoring any state. */
export function canRestoreRun(run, level) {
  return Boolean(run && level && run.progress.removedArrowIds.length < level.arrows.length &&
    run.progress.removedArrowIds.every(id => id < level.arrows.length && level.arrows[id]?.id === id));
}

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function readSavedRun(storage = browserStorage()) {
  try {
    const raw = storage?.getItem(RUN_STORAGE_KEY);
    return raw ? validateSavedRun(JSON.parse(raw)) : null;
  } catch { return null; }
}

/** @param {SavedRun} run */
export function writeSavedRun(run, storage = browserStorage()) {
  const valid = validateSavedRun(run);
  if (!valid || !storage) return false;
  try {
    storage.setItem(RUN_STORAGE_KEY, JSON.stringify(valid));
    return true;
  } catch { return false; }
}

export function clearSavedRun(storage = browserStorage()) {
  try { storage?.removeItem(RUN_STORAGE_KEY); } catch { /* Storage may be disabled. */ }
}
