/** Current state of a serialized polling session. */
export type LiveChartState<T> =
  | Readonly<{ status: 'idle' }>
  | Readonly<{ status: 'loading'; value?: T }>
  | Readonly<{ status: 'ready'; value: T }>
  | Readonly<{ status: 'error'; error: unknown; value?: T }>;

/** Transport and notifications for a chart that receives periodic snapshots. */
export interface LiveChartSourceOptions<T> {
  readonly load: (signal: AbortSignal) => Promise<T>;
  readonly onState: (state: LiveChartState<T>) => void;
  /** Delay between requests in milliseconds. Defaults to 1,000. */
  readonly interval?: number;
}

export interface LiveChartSource {
  start(): void;
  stop(): void;
  /** Abort the active request and load again immediately. */
  refresh(): void;
  destroy(): void;
}

/** Poll without overlap and preserve the last valid snapshot on transport errors. */
export function createLiveChartSource<T>({load, onState, interval = 1000}: LiveChartSourceOptions<T>): LiveChartSource {
  if (!Number.isInteger(interval) || interval < 100 || interval > 3_600_000) {
    throw new RangeError('Polling interval must be between 100 and 3600000 milliseconds');
  }
  if (typeof load !== 'function' || typeof onState !== 'function') throw new TypeError('Expected polling callbacks');
  let running = false, disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: AbortController | undefined;
  let last: {value: T} | undefined;

  function clear() {
    clearTimeout(timer);
    timer = undefined;
    abort?.abort();
    abort = undefined;
  }

  function run(notifyLoading: boolean) {
    const request = new AbortController();
    abort = request;
    if (notifyLoading) onState({status: 'loading', ...last});
    async function requestSnapshot() {
      let state: LiveChartState<T>;
      try {
        const value = await load(request.signal);
        if (request.signal.aborted) return;
        last = {value};
        state = {status: 'ready', value};
      } catch (error) {
        if (request.signal.aborted) return;
        state = {status: 'error', error, ...last};
      }
      if (abort !== request) return;
      abort = undefined;
      timer = setTimeout(() => {
        timer = undefined;
        run(false);
      }, interval);
      onState(state);
    }
    if (!request.signal.aborted) void requestSnapshot();
  }

  return {
    start() {
      if (disposed || running) return;
      running = true;
      run(true);
    },
    stop() {
      if (!running || disposed) return;
      running = false;
      clear();
      onState({status: 'idle'});
    },
    refresh() {
      if (disposed) return;
      running = true;
      clear();
      run(true);
    },
    destroy() {
      disposed = true;
      running = false;
      clear();
      last = undefined;
    },
  };
}
