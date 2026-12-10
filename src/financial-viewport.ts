import { createFinancialTimeScale, type FinancialTimeRange, type FinancialTimeScale } from '@neural-charts/core/financial';
export type { FinancialTimeRange } from '@neural-charts/core/financial';

export interface FinancialViewportState {
  readonly domain: FinancialTimeRange;
  readonly range: FinancialTimeRange;
  readonly revision: number;
  /** Caller-supplied identifier for the control that produced this revision. */
  readonly source?: string;
  readonly timeScale?: FinancialTimeScale;
}

export interface FinancialViewportOptions {
  readonly range?: FinancialTimeRange;
  readonly minimumSpan?: number;
  readonly breaks?: readonly FinancialTimeRange[];
}

export interface FinancialViewport {
  readonly minimumSpan: number;
  getState(): FinancialViewportState;
  setRange(range: FinancialTimeRange, source?: string): FinancialViewportState;
  setDomain(domain: FinancialTimeRange, source?: string): FinancialViewportState;
  reset(source?: string): FinancialViewportState;
  subscribe(listener: (state: FinancialViewportState) => void): () => void;
}

function checkedRange(range: FinancialTimeRange): FinancialTimeRange {
  if (!Array.isArray(range) || range.length !== 2 ||
      !range.every(value => Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15) ||
      range[1] <= range[0] || !Number.isSafeInteger(range[1] - range[0])) {
    throw new RangeError('Expected an ascending UTC millisecond range');
  }
  return Object.freeze([range[0], range[1]]);
}

function fit(range: FinancialTimeRange, domain: FinancialTimeRange, minimumSpan: number): FinancialTimeRange {
  const maximumSpan = domain[1] - domain[0];
  const span = Math.min(maximumSpan, Math.max(minimumSpan, range[1] - range[0]));
  const start = Math.min(domain[1] - span, Math.max(domain[0], range[0]));
  return Object.freeze([start, start + span]);
}

function equalRange(left: FinancialTimeRange, right: FinancialTimeRange) {
  return left[0] === right[0] && left[1] === right[1];
}

function elapsedBoundary(scale: FinancialTimeScale, timestamp: number): number {
  if (timestamp <= scale.domain[0]) return timestamp - scale.domain[0];
  if (timestamp >= scale.domain[1]) return scale.duration + (timestamp - scale.domain[1]);
  const mapped = scale.toElapsed(timestamp);
  if (mapped !== null) return mapped;
  const gap = scale.breaks.find(([start, end]) => timestamp > start && timestamp < end)!;
  return scale.toElapsed(gap[0])!;
}

function rawRange(scale: FinancialTimeScale, elapsed: FinancialTimeRange): FinancialTimeRange {
  return Object.freeze([scale.fromElapsed(elapsed[0], 'later')!, scale.fromElapsed(elapsed[1], 'earlier')!]);
}

/** Share one UTC viewport between chart owners and independent navigators. */
export function createFinancialViewport(
  initialDomain: FinancialTimeRange,
  options: FinancialViewportOptions = {},
): FinancialViewport {
  const minimumSpan = options.minimumSpan ?? 1;
  if (!Number.isSafeInteger(minimumSpan) || minimumSpan < 1) throw new RangeError('Expected a positive minimum span');
  if (options.breaks !== undefined && (!Array.isArray(options.breaks) || options.breaks.length > 512)) {
    throw new RangeError('Expected up to 512 financial time breaks');
  }
  const breaks = options.breaks?.map(checkedRange);
  const domain = checkedRange(initialDomain);
  const scale = breaks?.length ? createFinancialTimeScale(domain, breaks) : undefined;

  function fullRange(bounds: FinancialTimeRange, timeScale?: FinancialTimeScale) {
    return timeScale ? rawRange(timeScale, [0, timeScale.duration]) : bounds;
  }
  function fitWindow(range: FinancialTimeRange, bounds: FinancialTimeRange, timeScale?: FinancialTimeScale,
                     checkClosedWindow = false): FinancialTimeRange {
    if (!timeScale) return fit(range, bounds, minimumSpan);
    const elapsed: FinancialTimeRange = [elapsedBoundary(timeScale, range[0]), elapsedBoundary(timeScale, range[1])];
    if (checkClosedWindow && elapsed[0] === elapsed[1]) throw new RangeError('Financial viewport has no open market time');
    return rawRange(timeScale, fit(elapsed, [0, timeScale.duration], minimumSpan));
  }

  let state: FinancialViewportState = Object.freeze({
    domain, range: options.range ? fitWindow(checkedRange(options.range), domain, scale, true) : fullRange(domain, scale),
    revision: 0, ...(scale ? {timeScale: scale} : {}),
  });
  const listeners = new Set<(value: FinancialViewportState) => void>();

  function apply(nextDomain: FinancialTimeRange, nextRange: FinancialTimeRange, timeScale?: FinancialTimeScale,
                 source?:string): FinancialViewportState {
    if (equalRange(nextRange, state.range) && equalRange(nextDomain, state.domain)) return state;
    const next = Object.freeze({
      domain: nextDomain, range: nextRange, revision: state.revision + 1, ...(timeScale ? {timeScale} : {}),
      ...(source !== undefined ? {source} : {}),
    });
    state = next;
    for (const listener of [...listeners]) {
      if (state !== next) break;
      if (listeners.has(listener)) listener(next);
    }
    return state;
  }

  return {
    minimumSpan,
    getState: () => state,
    setRange: (range, source) => apply(state.domain, fitWindow(checkedRange(range), state.domain, state.timeScale, true), state.timeScale, source),
    setDomain(value, source) {
      const next = checkedRange(value);
      if (equalRange(next, state.domain)) return state;
      const timeScale = breaks?.length ? createFinancialTimeScale(next, breaks) : undefined;
      const showingAll = equalRange(state.range, fullRange(state.domain, state.timeScale));
      return apply(next, showingAll ? fullRange(next, timeScale) : fitWindow(state.range, next, timeScale), timeScale, source);
    },
    reset: source => apply(state.domain, fullRange(state.domain, state.timeScale), state.timeScale, source),
    subscribe(listener) {
      listener(state);
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
