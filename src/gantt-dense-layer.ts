import type {PlanBar, PlanCommand, PlanFrame} from '@neural-charts/core';
import {hexChannels} from './text-contrast.js';
import type {ChartFillPattern, ChartGanttTaskStyle} from './types.js';

type Paint = string | CanvasPattern;

function subpixelBars(context: CanvasRenderingContext2D, scaleX: number, reversed: boolean) {
  const coverage = new Map<Paint, number>();
  let column = -1, top = 0, height = 0, total = 0;
  const flush = () => {
    if (!total) return;
    let remaining = Math.min(1, total);
    for (const [paint, weight] of coverage) {
      remaining = Math.max(0, remaining - weight);
      context.globalAlpha = Math.min(1, weight / (1 - remaining));
      context.fillStyle = paint;
      context.fillRect(column / scaleX, top, 1 / scaleX, height);
    }
    context.globalAlpha = 1;
    coverage.clear();
    total = 0;
    column = -1;
  };
  function accumulate(pixel: number, y: number, h: number, paint: Paint, weight: number): void {
    if (weight <= 0) return;
    if (pixel !== column || y !== top || h !== height) {
      flush();
      column = pixel;
      top = y;
      height = h;
    }
    coverage.set(paint, (coverage.get(paint) ?? 0) + weight);
    total += weight;
  }
  const append = ({x, y, width, height: h}: PlanBar, paint: Paint): void => {
    const left = x * scaleX, right = (x + width) * scaleX, pixel = Math.floor(left);
    const first = Math.min(right, pixel + 1) - left, second = right - left - first;
    // Keep the traversal direction when a bar crosses into a neighboring pixel.
    if (reversed) accumulate(pixel + 1, y, h, paint, second);
    accumulate(pixel, y, h, paint, first);
    if (!reversed) accumulate(pixel + 1, y, h, paint, second);
  };
  return {append, flush};
}

function patternPaint(context: CanvasRenderingContext2D, color: string, pattern: ChartFillPattern | undefined, scale: number): Paint | undefined {
  if (!pattern || pattern === 'none') return color;
  const tile = context.canvas.ownerDocument.createElement('canvas');
  tile.width = tile.height = 8 * scale;
  const ink = tile.getContext('2d');
  if (!ink) return;
  ink.scale(scale, scale);
  ink.fillStyle = color;
  ink.fillRect(0, 0, 8, 8);
  const [red, green, blue] = hexChannels(color);
  ink.fillStyle = ink.strokeStyle = .2126 * red + .7152 * green + .0722 * blue > 150 ? '#172438' : '#ffffff';
  ink.beginPath();
  if (pattern === 'dots') {
    ink.arc(2, 2, 1.2, 0, 2 * Math.PI);
    ink.fill();
  } else {
    ink.moveTo(0, 8); ink.lineTo(8, 0);
    if (pattern === 'crosshatch') {
      ink.moveTo(0, 0); ink.lineTo(8, 8);
    } else {
      ink.moveTo(-2, 2); ink.lineTo(2, -2);
      ink.moveTo(6, 10); ink.lineTo(10, 6);
      ink.lineWidth = 1.2;
    }
    ink.stroke();
  }
  const paint = context.createPattern(tile, 'repeat');
  if (!paint) return;
  paint.setTransform({a: 1 / scale, d: 1 / scale});
  return paint;
}

export type GanttDensePainter = (
  bars: readonly PlanBar[], outline: readonly PlanCommand[] | undefined,
  styleByTask: ReadonlyMap<string, ChartGanttTaskStyle> | undefined,
  color: string, pattern: ChartFillPattern | undefined, radius: number | undefined,
) => boolean;

export function createGanttDensePainter(doc: Document, frame: PlanFrame): Readonly<{canvas: HTMLCanvasElement; paint: GanttDensePainter}> | undefined {
  const {width, height} = frame;
  const win = doc.defaultView;
  if (!win || win.matchMedia('(forced-colors: active)').matches || width * height > 4_000_000) return;
  const scale = Math.min(2, win.devicePixelRatio || 1, Math.sqrt(4_000_000 / (width * height)));
  const canvas = doc.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  canvas.style.cssText = `display:block;width:${width}px;height:${height}px;`;
  const context = canvas.getContext('2d');
  if (!context?.roundRect) return;
  const scaleX = canvas.width / width;
  context.setTransform(scaleX, 0, 0, canvas.height / height, 0, 0);
  const patternScale = Math.ceil(scale);
  const paints = new Map<string, Paint>();
  const lookup = (fill: string, pattern: ChartFillPattern | undefined) => {
    if (!pattern || pattern === 'none') return fill;
    const key = pattern + ':' + fill;
    const existing = paints.get(key);
    if (existing) return existing;
    if (paints.size >= 128) return;
    const paint = patternPaint(context, fill, pattern, patternScale);
    if (paint) paints.set(key, paint);
    return paint;
  };
  const paint: GanttDensePainter = (bars, outline, styleByTask, color, pattern, radius) => {
    const base = lookup(color, pattern);
    if (!base) return false;
    if (outline?.length) {
      if (outline.length % 5) return false;
      context.strokeStyle = color;
      context.fillStyle = base;
      let runLeft = 0, runRight = 0, runTop = 0, runBottom = 0;
      let hasRun = false;
      const flush = () => {
        if (!hasRun) return;
        // A 1px stroke covers the complete interior of subpixel rectangles.
        // Merge touching strokes to avoid overblending densely sampled lanes.
        context.globalAlpha = .7;
        context.fillStyle = color;
        context.fillRect(runLeft - .5, runTop - .5, runRight - runLeft + 1, runBottom - runTop + 1);
        context.fillStyle = base;
        hasRun = false;
      };
      for (let i = 0; i < outline.length; i += 5) {
        const from = outline[i], to = outline[i + 2];
        if (from?.type !== 'M' || to?.type !== 'L' || outline[i + 4]?.type !== 'Z') return false;
        const w = to.x - from.x, h = to.y - from.y;
        if (w >= 0 && w < 1) {
          if (hasRun && from.y === runTop && to.y === runBottom && from.x <= runRight + 1 && to.x >= runLeft - 1) {
            runLeft = Math.min(runLeft, from.x);
            runRight = Math.max(runRight, to.x);
          } else {
            flush();
            runLeft = from.x; runRight = to.x; runTop = from.y; runBottom = to.y;
            hasRun = true;
          }
          continue;
        }
        flush();
        context.globalAlpha = .12;
        context.fillRect(from.x, from.y, w, h);
        context.globalAlpha = .7;
        context.strokeRect(from.x, from.y, w, h);
      }
      flush();
      context.globalAlpha = 1;
    }
    const subpixel = frame.ganttRows?.orientation === 'vertical' ? undefined
      : subpixelBars(context, scaleX, frame.viewport?.reversed.x ?? false);
    let activePaint: Paint | undefined;
    for (const bar of bars) {
      const {pointId, x, y, width, height} = bar;
      if (width <= 0 || height <= 0) continue;
      const style = pointId === undefined ? undefined : styleByTask?.get(pointId);
      const fill = style ? lookup(style.color ?? color, style.pattern) : base;
      if (!fill) return false;
      if (subpixel && width * scaleX < .125) {
        subpixel.append(bar, fill);
        activePaint = undefined;
        continue;
      }
      subpixel?.flush();
      if (activePaint !== fill) context.fillStyle = activePaint = fill;
      const corner = radius ?? (style ? 2 : 0);
      if (!corner || Math.min(width, height) < 1) context.fillRect(x, y, width, height);
      else {
        context.beginPath();
        context.roundRect(x, y, width, height, {x: Math.min(corner, width / 2), y: Math.min(corner, height / 2)});
        context.fill();
      }
    }
    subpixel?.flush();
    return true;
  };
  return {canvas, paint};
}
