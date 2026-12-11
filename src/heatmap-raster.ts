import {rasterPngUrl} from './raster-png.js';
import type {PlanFrame,PlanObservation} from './types.js';

type Bands = NonNullable<PlanFrame['heatmapLayout']>['rows'];
function extent(bands: Bands) {
  if (!bands.length) return;
  const start = bands[0]!, end = bands[bands.length - 1]!, reversed = start.from > end.from;
  const from = (reversed ? end : start).from, to = (reversed ? start : end).to;
  return {from, to, span: to - from, reversed, count: bands.length};
}

function rasterAxes(frame: PlanFrame) {
  const layout = frame.heatmapLayout;
  if (!layout?.raster) return;
  const x = extent(layout.columns), y = extent(layout.rows);
  if (x && y && x.span > 0 && y.span > 0) return {x, y, opacity: layout.opacity};
}

function sourceIndex(axis: NonNullable<ReturnType<typeof extent>>, pixel: number): number {
  const index = Math.min(axis.count - 1, Math.floor((pixel - axis.from) / axis.span * axis.count));
  return axis.reversed ? axis.count - 1 - index : index;
}

const lookupCache = new WeakMap<PlanFrame, Int32Array>();
const rasterCache = new WeakMap<PlanFrame, string>();
export function heatmapRasterBar(frame: PlanFrame, point: PlanObservation) {
  const axes = rasterAxes(frame);
  if (!axes) return;
  const column = frame.heatmapLayout!.columns[sourceIndex(axes.x,point.x)];
  const row = frame.heatmapLayout!.rows[sourceIndex(axes.y,point.y)];
  if (row && column) return {pointId:point.id.pointId,x:column.from,y:row.from,width:column.to-column.from,height:row.to-row.from};
}

export function heatmapRasterCell(frame: PlanFrame, point: Readonly<{x: number; y: number}>): number | undefined {
  const axes = rasterAxes(frame);
  if (!axes || point.x < axes.x.from || point.x > axes.x.to || point.y < axes.y.from || point.y > axes.y.to) return;
  const {x, y} = axes;
  let lookup = lookupCache.get(frame);
  if (!lookup) {
    lookup = new Int32Array(x.count * y.count).fill(-1);
    for (const [index, cell] of (frame.heatmapData ?? []).entries()) {
      if (cell.painted) lookup[cell.row * x.count + cell.column] = index;
    }
    lookupCache.set(frame, lookup);
  }
  const index = lookup[sourceIndex(y, point.y) * x.count + sourceIndex(x, point.x)];
  return index === undefined || index < 0 ? undefined : index;
}

export function heatmapRasterSvg(frame: PlanFrame): string {
  const axes = rasterAxes(frame);
  if (!axes || !axes.opacity || !frame.heatmapLayout?.paintedCellCount) return '';
  const {x, y, opacity} = axes;
  let url = rasterCache.get(frame);
  if (!url) {
    const stride = x.count * 4 + 1;
    const pixels = new Uint8Array(stride * y.count);
    for (const cell of frame.heatmapData ?? []) {
      if (!cell.painted) continue;
      const row = y.reversed ? y.count - 1 - cell.row : cell.row;
      const column = x.reversed ? x.count - 1 - cell.column : cell.column;
      const index = row * stride + column * 4 + 1;
      const color = Number.parseInt(cell.color.color.slice(1), 16);
      pixels[index] = color >>> 16;
      pixels[index + 1] = color >>> 8;
      pixels[index + 2] = color & 255;
      pixels[index + 3] = 255;
    }
    url = rasterPngUrl(x.count, y.count, pixels);
    rasterCache.set(frame, url);
  }
  return `<image data-heatmap-raster="" x="${x.from}" y="${y.from}" width="${x.span}" height="${y.span}" opacity="${opacity}" style="image-rendering:pixelated" preserveAspectRatio="none" href="${url}"/>`;
}
