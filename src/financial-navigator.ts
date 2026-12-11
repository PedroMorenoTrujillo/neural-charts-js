import type { FinancialTimeRange, FinancialViewport, FinancialViewportState } from './financial-viewport.js';

export interface FinancialNavigatorOptions {
  /** Identifier attached to viewport revisions initiated by this navigator. */
  readonly source?: string;
  readonly orientation?: 'horizontal' | 'vertical';
  readonly mask?: 'inside' | 'outside';
  readonly locale?: string;
  readonly summary?: readonly Readonly<{ x: number; y: number }>[];
  readonly keyboardStep?: number;
  readonly labels?: Readonly<{ range: string; start: string; end: string }>;
  readonly formatTime?: (timestamp: number) => string;
}

const keySteps: Partial<Record<string, number>> = {
  ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5,
};

function axisDomain({ domain, timeScale }: FinancialViewportState): FinancialTimeRange {
  return timeScale ? [0, timeScale.duration] : domain;
}

function axisRange({ range, timeScale }: FinancialViewportState): FinancialTimeRange {
  return timeScale ? [timeScale.toElapsed(range[0])!, timeScale.toElapsed(range[1])!] : range;
}

/**
 * Mount an independent navigator. Multiple navigators can share one viewport.
 * The native sliders provide equivalent keyboard and touch access.
 */
export function createFinancialNavigator(
  host: HTMLElement, viewport: FinancialViewport, options: FinancialNavigatorOptions = {},
): { destroy(): void } {
  const doc = host.ownerDocument;
  const vertical = options.orientation === 'vertical';
  if (options.keyboardStep !== undefined &&
      (!Number.isSafeInteger(options.keyboardStep) || options.keyboardStep < 1)) {
    throw new RangeError('Expected a positive keyboard step');
  }
  const outside = options.mask !== 'inside';
  const locale = options.locale ?? 'en';
  const labels = options.labels ?? (locale.startsWith('es')
    ? { range: 'Ventana visible', start: 'Inicio', end: 'Fin' }
    : { range: 'Visible window', start: 'Start', end: 'End' });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' });
  const format = options.formatTime ?? (timestamp => date.format(timestamp));
  const root = doc.createElement('div');
  root.dataset.financialNavigator = options.orientation ?? 'horizontal';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', labels.range);
  root.style.cssText = 'display:grid;gap:.5rem;min-width:0;color:inherit;font:inherit';
  const track = doc.createElement('div');
  track.dataset.financialTrack = '';
  track.setAttribute('aria-hidden', 'true');
  track.style.cssText = 'position:relative;touch-action:none;border-radius:4px;overflow:hidden;background:var(--nc-navigator-track,#edf2f8);' +
    (vertical ? 'width:var(--nc-navigator-track-thickness,2rem);height:var(--nc-navigator-track-length,9rem)' :
      'width:var(--nc-navigator-track-length,100%);height:var(--nc-navigator-track-thickness,2rem)');
  const frame = doc.createElement('div');
  frame.dataset.financialWindow = '';
  frame.style.cssText = 'position:absolute;box-sizing:border-box;cursor:grab;border:2px solid var(--nc-navigator-outline,#275bc0);border-radius:3px;' +
    (vertical ? 'left:0;right:0;' : 'top:0;bottom:0;') +
    (outside ? 'box-shadow:0 0 0 200vmax var(--nc-navigator-mask,#36445438);' : 'background:var(--nc-navigator-mask,#36445438);');
  const namespace = 'http://www.w3.org/2000/svg';
  const summary = doc.createElementNS(namespace, 'svg');
  const line = doc.createElementNS(namespace, 'polyline');
  const points = options.summary?.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y)) ?? [];
  let summaryDomain: FinancialTimeRange | undefined;
  summary.setAttribute('viewBox', '0 0 1000 1000');
  summary.setAttribute('preserveAspectRatio', 'none');
  summary.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  line.setAttribute('stroke', 'var(--nc-navigator-series,#6a92cf)');
  line.setAttribute('stroke-width', '1');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  line.setAttribute('fill', 'none');
  summary.append(line);
  track.append(summary, frame);
  const slider = (text: string) => {
    const label = doc.createElement('label');
    const input = doc.createElement('input');
    input.type = 'range';
    input.step = '1';
    input.style.cssText = 'display:block;width:100%;margin:0;accent-color:var(--nc-navigator-outline,#275bc0)';
    label.append(text, input);
    return { label, input };
  };
  const start = slider(labels.start), end = slider(labels.end);
  root.append(track, start.label, end.label);

  function draw(state: FinancialViewportState) {
    const { domain, range, timeScale } = state;
    const [first, last] = axisDomain(state), [startAt, endAt] = axisRange(state);
    const duration = last - first;
    if (summaryDomain !== domain) {
      summaryDomain = domain;
      const visible: { x: number; y: number }[] = [];
      let minimum = Infinity, maximum = -Infinity;
      for (const point of points) {
        if (point.x < domain[0] || point.x > domain[1]) continue;
        const x = timeScale ? timeScale.toElapsed(point.x) : point.x;
        if (x === null) continue;
        visible.push({ x, y: point.y });
        minimum = Math.min(minimum, point.y);
        maximum = Math.max(maximum, point.y);
      }
      const mid = minimum / 2 + maximum / 2;
      const span = maximum / 2 - minimum / 2 || 1;
      line.setAttribute('points', visible.map(point => {
        const time = Math.round((point.x - first) / duration * 1000);
        const value = Math.round(500 - (point.y / 2 - mid / 2) / span * 800);
        return vertical ? `${1000 - value},${time}` : `${time},${value}`;
      }).join(' '));
    }
    const low = (startAt - first) / duration * 100;
    const high = (endAt - first) / duration * 100;
    frame.style[vertical ? 'top' : 'left'] = low + '%';
    frame.style[vertical ? 'height' : 'width'] = high - low + '%';
    const gap = Math.min(viewport.minimumSpan, duration);
    start.input.min = String(first);
    start.input.max = String(endAt - gap);
    end.input.min = String(startAt + gap);
    end.input.max = String(last);
    start.input.value = String(startAt);
    end.input.value = String(endAt);
    start.input.setAttribute('aria-valuetext', format(range[0]));
    end.input.setAttribute('aria-valuetext', format(range[1]));
  }

  function setRange(state: FinancialViewportState, first: number, last: number) {
    const scale = state.timeScale;
    viewport.setRange(scale ? [scale.fromElapsed(first, 'later')!, scale.fromElapsed(last, 'earlier')!] : [first, last], options.source);
  }
  function updateFromInput(input: HTMLInputElement) {
    const state = viewport.getState(), [first, last] = axisRange(state);
    if (input === start.input) setRange(state, input.valueAsNumber, last);
    else setRange(state, first, input.valueAsNumber);
  }
  start.input.addEventListener('input', () => updateFromInput(start.input));
  end.input.addEventListener('input', () => updateFromInput(end.input));
  for (const {input} of [start, end]) input.addEventListener('keydown', event => {
    const direction = keySteps[event.key];
    if (typeof direction !== 'number') return;
    event.preventDefault();
    const [first, last] = axisDomain(viewport.getState());
    const step = options.keyboardStep ?? Math.max(1, Math.round((last - first) / 100));
    input.value = String(Math.min(Number(input.max), Math.max(Number(input.min), input.valueAsNumber + direction * step)));
    updateFromInput(input);
  });

  function location(event: PointerEvent) {
    const rect = track.getBoundingClientRect();
    return vertical ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
  }
  function moveRange(center: number, state: FinancialViewportState) {
    const range = axisRange(state), domain = axisDomain(state);
    const width = range[1] - range[0];
    const start = Math.min(domain[1] - width, Math.max(domain[0], Math.round(center - width / 2)));
    setRange(state, start, start + width);
  }

  let drag: { pointer: number; fraction: number; state: FinancialViewportState } | undefined;
  function finishDrag(pointer: number) {
    if (drag?.pointer !== pointer) return;
    drag = undefined;
    track.style.removeProperty('cursor');
    frame.style.cursor = 'grab';
    if (track.hasPointerCapture(pointer)) track.releasePointerCapture(pointer);
  }
  track.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    const fraction = location(event);
    if (!Number.isFinite(fraction)) return;
    const state = viewport.getState();
    if (event.target !== frame) {
      const [first, last] = axisDomain(state);
      moveRange(first + fraction * (last - first), state);
      return;
    }
    track.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, fraction, state };
    track.style.cursor = frame.style.cursor = 'grabbing';
  });
  track.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    const fraction = location(event);
    if (!Number.isFinite(fraction)) return;
    if (viewport.getState().domain !== drag.state.domain) { finishDrag(event.pointerId); return; }
    const domain = axisDomain(drag.state), range = axisRange(drag.state);
    const center = range[0] + (range[1] - range[0]) / 2;
    moveRange(center + (fraction - drag.fraction) * (domain[1] - domain[0]), drag.state);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    track.addEventListener(type, event => finishDrag(event.pointerId));
  }
  const unsubscribe = viewport.subscribe(draw);
  host.append(root);
  return { destroy() { if (drag) finishDrag(drag.pointer); unsubscribe(); root.remove(); } };
}
