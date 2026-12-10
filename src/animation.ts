import type { PlanBar, PlanFrame } from '@neural-charts/core';
import type { ChartOptions } from './types.js';

// Browsers refresh matches when evaluating media changes for the next render.
const motionPreferences = new WeakMap<Window, MediaQueryList>();
function prefersReducedMotion(window: Window): boolean {
  let query = motionPreferences.get(window);
  if (!query) {
    query = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionPreferences.set(window, query);
  }
  return query.matches;
}

function barKey(seriesId: string, pointId: string): string {
  return JSON.stringify([seriesId, pointId]);
}

function trackedBars(frame: PlanFrame | undefined): Map<string, PlanBar> | undefined {
  if (frame?.family !== 'bar' || frame.observations.length > 128) return;
  const result = new Map<string, PlanBar>();
  for (const series of frame.series) for (const bar of series.bars ?? []) {
    if (bar.pointId !== undefined) result.set(barKey(series.id, bar.pointId), bar);
  }
  return result;
}

function trackedBarLabels(frame: PlanFrame, target: HTMLElement) {
  const positions = new Map<string, {node: SVGTextElement; x: number; y: number}>();
  for (const node of target.querySelectorAll<SVGTextElement>('[data-bar-label] > text')) {
    const index = node.parentElement?.getAttribute('data-bar-label');
    const point = index == null ? undefined : frame.observations[Number(index)];
    if (point) positions.set(barKey(point.id.seriesId, point.id.pointId), {
      node, x: Number(node.getAttribute('x')), y: Number(node.getAttribute('y')),
    });
  }
  return positions;
}

function growBars(frame:PlanFrame,node:SVGGraphicsElement):Keyframe[]{
  const horizontal=frame.family==='bar';
  const zero=horizontal?frame.labels.find(tick=>tick.value===0)?.x:frame.grid.find(tick=>tick.value===0)?.y;
  const bounds=node.getBBox();
  const origin=horizontal?`${(zero??0)-bounds.x}px 0px`:`0px ${(zero??frame.height)-bounds.y}px`;
  return [
    {transformBox:'fill-box',transformOrigin:origin,transform:horizontal?'scaleX(0)':'scaleY(0)'},
    {transformBox:'fill-box',transformOrigin:origin,transform:'scale(1)'},
  ];
}

function wipe(direction:ChartOptions['direction'], transposed = false):Keyframe[]{
  if (transposed) return [{clipPath:'inset(0 0 100%)'}, {clipPath:'inset(0)'}];
  return [{clipPath:direction==='rtl'?'inset(0 0 0 100%)':'inset(0 100% 0 0)'},{clipPath:'inset(0)'}];
}

/** Owns chart animations and bounded, opt-in interpolation for horizontal bars. */
export function chartMotion(window: Window, target: HTMLElement, getFrame: () => PlanFrame) {
  const current = new Set<Animation>();
  let initialized = false, disposed = false;
  let previousBars: Map<string, PlanBar> | undefined;
  let previousBarLabels: ReturnType<typeof trackedBarLabels> | undefined;
  const cancel = () => { for (const animation of current) animation.cancel(); current.clear(); };
  return {
    apply(options: ChartOptions, changed: boolean, previousGanttRange?: readonly [number, number], replay = false): void {
      cancel(); const initial = !initialized; initialized = true;
      const oldBars = previousBars;
      const oldLabels = previousBarLabels;
      const trackedFrame = options.animation?.interpolateBars && options.animation.enabled ? getFrame() : undefined;
      previousBars = trackedBars(trackedFrame);
      previousBarLabels = trackedFrame && previousBars ? trackedBarLabels(trackedFrame, target) : undefined;
      if (disposed || !changed || !options.animation?.enabled || prefersReducedMotion(window) || typeof target.animate !== 'function') return;
      const duration = options.animation.duration ?? (previousGanttRange ? 320 : initial ? 240 : 160);
      const styled = options.appearance?.series?.filter(style=>style.entranceAnimation!==undefined);
      if (!duration && !styled?.some(style=>!!style.entranceAnimation?.duration)) return;
      const frame = getFrame();
      const marks = target.querySelector<SVGGElement>('[data-layer="marks"]');
      if (!marks || !frame.observations.length) return;
      const geometry = marks.querySelector<SVGGElement>('[data-layer="geometry"]') ?? marks;
      if (frame.family === 'gantt' && frame.observations.length > 512) return;
      const ganttRange = previousGanttRange && frame.viewport?.displayed.x;
      if (previousGanttRange && ganttRange && duration) {
        const plot = frame.viewport?.plot;
        const previousSpan = previousGanttRange[1] - previousGanttRange[0];
        const nextSpan = ganttRange[1] - ganttRange[0];
        const overlap = Math.min(previousGanttRange[1], ganttRange[1]) - Math.max(previousGanttRange[0], ganttRange[0]);
        if (!plot || overlap <= 0) {
          animate(geometry, [{opacity: .9}, {opacity: 1}], duration);
          return;
        }
        const vertical = frame.ganttRows?.orientation === 'vertical';
        const reversed = frame.viewport?.reversed.x === true;
        const width = vertical ? plot.height : plot.width;
        if (previousSpan === nextSpan) {
          const direction = reversed ? -1 : 1;
          const delta = direction * (ganttRange[0] - previousGanttRange[0]) / previousSpan * width;
          const offset = Math.max(-28, Math.min(28, delta));
          const translation = vertical ? `0px ${offset}px` : `${offset}px 0px`;
          animate(geometry, [{translate: translation}, {translate: '0px 0px'}], duration);
        } else {
          const fraction = ganttRange[0] === previousGanttRange[0] ? 0 : ganttRange[1] === previousGanttRange[1] ? 1 : .5;
          const pivot = (vertical ? plot.y : plot.x) + width * (reversed ? 1 - fraction : fraction);
          const scale = Math.max(.94, Math.min(1.06, nextSpan / previousSpan));
          const origin = vertical ? `0px ${pivot}px` : `${pivot}px 0px`;
          animate(geometry, [
            {transformOrigin: origin, transform: vertical ? `scaleY(${scale})` : `scaleX(${scale})`},
            {transformOrigin: origin, transform: 'scale(1)'},
          ], duration);
        }
        return;
      }
      let keyframes: Keyframe[];
      if (frame.family === 'gantt') {
        const vertical = frame.ganttRows?.orientation === 'vertical';
        const reversed = frame.viewport?.reversed.x === true;
        const start = vertical ? reversed ? 'inset(100% 0 0)' : 'inset(0 0 100%)'
          : reversed ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)';
        keyframes = initial || replay ? [{clipPath: start}, {clipPath: 'inset(0)'}] : [{opacity: .9}, {opacity: 1}];
      } else if (frame.family === 'bar' || frame.family === 'column') {
        if (oldBars && previousBars && !replay && duration) {
          for (const node of geometry.querySelectorAll<SVGRectElement>('rect[data-observation]')) {
            const point = frame.observations[Number(node.getAttribute('data-observation'))];
            if (!point) continue;
            const key = barKey(point.id.seriesId, point.id.pointId);
            const prior = oldBars.get(key), next = previousBars.get(key);
            if (!prior || !next || !next.width) continue;
            if (prior.x === next.x && prior.y === next.y && prior.width === next.width) continue;
            animate(node, [
              {transformBox: 'fill-box', transformOrigin: '0 0', transform: `translate(${prior.x - next.x}px, ${prior.y - next.y}px) scaleX(${prior.width / next.width})`},
              {transformBox: 'fill-box', transformOrigin: '0 0', transform: 'none'},
            ], duration);
          }
          if (oldLabels && previousBarLabels) for (const [key, next] of previousBarLabels) {
            const prior = oldLabels.get(key);
            if (!prior || (prior.x === next.x && prior.y === next.y)) continue;
            animate(next.node, [
              {transform: `translate(${prior.x - next.x}px, ${prior.y - next.y}px)`},
              {transform: 'none'},
            ], duration);
          }
          return;
        }
        keyframes = styled?.length ? [] : growBars(frame,geometry);
      } else if (['pie', 'donut', 'variablepie', 'sunburst', 'radar', 'polar', 'gauge', 'radialbar', 'windrose'].includes(frame.family)) {
        keyframes = [{ clipPath: 'circle(0%)' }, { clipPath: 'circle(72%)' }];
      } else if (['line', 'spline', 'area', 'areaspline', 'streamgraph', 'mixed', 'fan'].includes(frame.family)) {
        keyframes = wipe(options.direction, frame.cartesianOrientation === 'horizontal');
      } else {
        keyframes = [{ opacity: initial ? 0 : .55 }, { opacity: 1 }];
      }
      if(!styled?.length){animate(geometry,keyframes,duration);return;}
      const styles=new Map(styled.map(style=>[style.id,style.entranceAnimation!]));
      for(const node of geometry.querySelectorAll<SVGGElement>('[data-series]')){
        const id=node.getAttribute('data-series'),style=id===null?undefined:styles.get(id);
        const seriesDuration=style?.duration??duration;
        if(!seriesDuration||style?.type==='none')continue;
        const entrance=style?.type==='fade'?[{opacity:0},{opacity:1}]:style?.type==='wipe'?wipe(options.direction, frame.cartesianOrientation === 'horizontal'):
          frame.family==='bar'||frame.family==='column'?growBars(frame,node):keyframes;
        animate(node,entrance,seriesDuration,style?.delay??0);
      }
    },
    cancel,
    destroy(): void { disposed = true; previousBars = undefined; previousBarLabels = undefined; cancel(); },
  };

  function animate(node: Element, keyframes: Keyframe[], duration: number, delay = 0): void {
    const timing:KeyframeAnimationOptions={duration,easing:'linear',...(delay>0?{delay,fill:'backwards'}:{})};
    const animation = node.animate(keyframes, timing);
    current.add(animation);
    animation.onfinish = () => { current.delete(animation); animation.cancel(); };
  }
}
