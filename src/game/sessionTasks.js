/** Owns work whose result is valid only for the current game session.
 * @param {{ generator: {generate: Function, cancel: Function, dispose: Function}, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} options
 */
export function createSessionTasks({ generator, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let revision = 0;
  let outcomeTimer = null;
  let disposed = false;

  function cancel() {
    revision++;
    if (outcomeTimer !== null) clearTimer(outcomeTimer);
    outcomeTimer = null;
    generator.cancel();
  }

  return {
    /** Commit a generated board only after success, and only for the latest request. */
    async startLevel(request, apply) {
      if (disposed) return false;
      cancel();
      const requestRevision = revision;
      try {
        const level = await generator.generate(request);
        if (disposed || revision !== requestRevision) return false;
        apply(level);
        return true;
      } catch (error) {
        if (disposed || revision !== requestRevision || error?.name === 'AbortError') return false;
        throw error;
      }
    },
    scheduleOutcome(callback, delay) {
      if (disposed) return;
      if (outcomeTimer !== null) clearTimer(outcomeTimer);
      const scheduledRevision = revision;
      outcomeTimer = setTimer(() => {
        outcomeTimer = null;
        if (!disposed && revision === scheduledRevision) callback();
      }, delay);
    },
    cancel,
    dispose() {
      cancel();
      disposed = true;
      generator.dispose();
    },
  };
}
