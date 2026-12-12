import type {PlanCircle, PlanFrame} from '@neural-charts/core';
import type {ChartOptions} from './types.js';
import {markerPaint} from './series-style.js';

interface Batch {
  readonly circles: readonly PlanCircle[];
  readonly offset: number;
  readonly paint: string;
  readonly radius: number | undefined;
}

export interface CircleDrawing {
  readonly template: string;
  readonly batches: readonly Batch[];
  readonly nodes: NodeListOf<SVGCircleElement>;
}

/** Only retain circles if their DOM order is exactly the frame's observation order. */
export function circleBatches(frame: PlanFrame, options: ChartOptions): Batch[] | undefined {
  if (frame.space || (frame.family !== 'scatter' && frame.family !== 'bubble') ||
      frame.observations.length < 128 || options.appearance?.points?.length ||
      options.appearance?.dataLabels || options.annotations?.length) return;
  const batches: Batch[] = [];
  let offset = 0;
  for (const series of frame.series) {
    const circles = series.circles;
    if (!circles?.length) continue;
    const style = frame.family === 'scatter' ? options.appearance?.series?.find(s => s.id === series.id) : undefined;
    if (style?.marker && style.marker !== 'circle') return;
    for (let i = 0; i < circles.length; i++) {
      const point = frame.observations[offset + i], c = circles[i]!;
      if (!point || point.id.seriesId !== series.id || point.id.pointId !== c.pointId ||
          !Number.isFinite(c.cx) || !Number.isFinite(c.cy) || !Number.isFinite(c.radius)) return;
    }
    batches.push({circles, offset, paint: '', radius: style?.markerRadius});
    offset += circles.length;
  }
  return offset === frame.observations.length ? batches : undefined;
}

export function circleSlot(batches: Batch[], index: number, fill: string, style: Parameters<typeof markerPaint>[0]): string {
  const batch = batches[index]!;
  batches[index] = {...batch, paint: markerPaint(style, fill)};
  return '<!--nc-circles-' + index + '-->';
}

export function expandCircles(template: string, batches: readonly Batch[]): string {
  return template.replace(/<!--nc-circles-(\d+)-->/g, (_, key) => {
    const {circles, offset, paint, radius} = batches[Number(key)]!;
    let svg = '';
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i]!;
      svg += `<circle data-observation="${offset + i}" cx="${c.cx}" cy="${c.cy}" r="${radius ?? c.radius}" ${paint}/>`;
    }
    return svg;
  });
}

/** Keep the mounted SVG only while its entire non-point markup is identical. */
export function moveCircles(previous: CircleDrawing, template: string, batches: readonly Batch[]): boolean {
  if (template !== previous.template || previous.batches.length !== batches.length ||
      previous.nodes.length !== batches.at(-1)!.offset + batches.at(-1)!.circles.length) return false;
  for (let j = 0; j < batches.length; j++) {
    const a = previous.batches[j]!, b = batches[j]!;
    if (a.paint !== b.paint || a.circles.length !== b.circles.length) return false;
  }
  for (let j = 0; j < batches.length; j++) {
    const a = previous.batches[j]!, b = batches[j]!;
    for (let i = 0; i < b.circles.length; i++) {
      const before = a.circles[i]!, after = b.circles[i]!, node = previous.nodes[b.offset + i]!;
      if (before.cx !== after.cx) node.setAttribute('cx', String(after.cx));
      if (before.cy !== after.cy) node.setAttribute('cy', String(after.cy));
      if ((a.radius ?? before.radius) !== (b.radius ?? after.radius)) node.setAttribute('r', String(b.radius ?? after.radius));
    }
  }
  return true;
}
