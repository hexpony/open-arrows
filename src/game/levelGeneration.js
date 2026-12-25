function createAbortError() {
  return new DOMException('Level generation was cancelled.', 'AbortError');
}

function createWorker() {
  return new Worker(new URL('./level.worker.js', import.meta.url), { type: 'module' });
}

/**
 * Generates one level at a time off the UI thread. Superseding or cancelling a
 * request terminates its worker, including synchronous generation already in
 * progress. Each request owns a worker so a late event cannot affect a new job.
 */
export function createLevelGenerator({ workerFactory = createWorker } = {}) {
  let pending = null;
  let nextId = 0;
  let disposed = false;

  const releaseWorker = (worker) => {
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  };

  const cancel = () => {
    if (!pending) return;
    const job = pending;
    pending = null;
    releaseWorker(job.worker);
    job.reject(createAbortError());
  };

  const generate = (request) => {
    if (disposed) return Promise.reject(createAbortError());
    cancel();

    return new Promise((resolve, reject) => {
      let worker;
      try {
        worker = workerFactory();
      } catch (error) {
        reject(error);
        return;
      }

      const job = { id: ++nextId, worker, reject };
      pending = job;

      const settle = (error, level) => {
        if (pending !== job) return;
        pending = null;
        releaseWorker(worker);
        if (error) reject(error);
        else resolve(level);
      };

      worker.onmessage = ({ data }) => {
        if (pending !== job || data?.id !== job.id) return;
        if (data.error) {
          const error = new Error(data.error.message || 'Level generation failed.');
          error.name = data.error.name || 'Error';
          settle(error);
        } else if (data.level) {
          settle(null, data.level);
        } else {
          settle(new Error('The level generator returned an invalid response.'));
        }
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        settle(new Error(event.message || 'The level generator stopped unexpectedly.'));
      };
      worker.onmessageerror = () => {
        settle(new Error('The generated level could not be read.'));
      };

      try {
        worker.postMessage({ id: job.id, request });
      } catch (error) {
        settle(error);
      }
    });
  };

  return {
    generate,
    cancel,
    dispose() {
      disposed = true;
      cancel();
    },
  };
}
