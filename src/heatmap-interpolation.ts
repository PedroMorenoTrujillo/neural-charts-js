import type { PlanFrame } from '@neural-charts/core';
import {hexChannels} from './text-contrast.js';

type Bands = NonNullable<PlanFrame['heatmapLayout']>['columns'];

/** Include the outer half cells by extending their original sample colors. */
function spans(bands: Bands, centers?: readonly number[]) {
  const ordered = [...bands].sort((a, b) => a.from - b.from);
  const center = (band: Bands[number]) => centers?.[band.index] ?? (band.from + band.to) / 2;
  return Array.from({length: ordered.length + 1}, (_, index) => {
    const first = ordered[Math.max(0, index - 1)]!;
    const last = ordered[Math.min(ordered.length - 1, index)]!;
    const start = index === 0 ? first.from : center(first);
    const end = index === ordered.length ? last.to : center(last);
    return {start, end, size: end - start, first: first.index, last: last.index};
  }).filter(span => span.size > 0);
}

function extendedColor(samples: readonly (string | undefined)[], row: number, column: number, rows: number, columns: number): string {
  let red = 0, green = 0, blue = 0, count = 0;
  for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y++) {
    for (let x = Math.max(0, column - 1); x <= Math.min(columns - 1, column + 1); x++) {
      const sample = samples[y * columns + x];
      if (!sample) continue;
      const [r, g, b] = hexChannels(sample);
      red += r; green += g; blue += b; count++;
    }
  }
  const channel = (sum: number) => Math.round(sum / count).toString(16).padStart(2, '0');
  return '#' + channel(red) + channel(green) + channel(blue);
}

function clipKnownCells(columns: Bands, rows: Bands, samples: readonly (string | undefined)[], preserveGutters: boolean, missing?: ReadonlySet<number>): string {
  const rectangles: string[] = [];
  for (const row of rows) {
    let first: Bands[number] | undefined;
    let last: Bands[number] | undefined;
    const flush = () => {
      if (first && last) {
        const from = Math.min(first.from, last.from);
        const to = Math.max(first.to, last.to);
        rectangles.push(`M${from},${row.from}H${to}V${row.to}H${from}Z`);
      }
      first = last = undefined;
    };
    for (const column of columns) {
      const index = row.index * columns.length + column.index;
      if (samples[index] || missing?.has(index)) {
        first ??= column;
        last = column;
        if (preserveGutters) flush();
      } else {
        flush();
      }
    }
    flush();
  }
  return rectangles.join('');
}

/**
 * Draw continuous vertical gradients on the two sides of each strip. A
 * horizontal alpha ramp blends them to produce bilinear sRGB color.
 */
export function heatmapInterpolation(
  frame: Pick<PlanFrame,'height'|'width'|'heatmapLayout'|'heatmapData'>,
  id: string,
  centers?: Readonly<{x:readonly number[];y:readonly number[]}>,
): string {
  const layout = frame.heatmapLayout, cells = frame.heatmapData;
  if (!layout || layout.status !== 'ready' || !cells || layout.knownCount < 2) return '';
  const {columnCount, rowCount} = layout;
  const samples = new Array<string | undefined>(columnCount * rowCount);
  const missingPaths: string[] = [];
  let explicitMissing: Set<number> | undefined;
  let missingColor: string | undefined;
  let sampleCount = 0;
  for (const cell of cells) {
    if (!cell.painted) continue;
    if (cell.color.type === 'continuous') {
      samples[cell.row * columnCount + cell.column] = cell.color.color;
      sampleCount++;
    } else if (layout.gapRatio === 0 && cell.color.type === 'missing') {
      const {from: left, to: right} = layout.columns[cell.column]!;
      const {from: top, to: bottom} = layout.rows[cell.row]!;
      missingPaths.push(`M${left},${top}H${right}V${bottom}H${left}Z`);
      (explicitMissing ??= new Set()).add(cell.row * columnCount + cell.column);
      missingColor = cell.color.color;
    }
  }
  const needsClip = layout.gapRatio > 0 || sampleCount < samples.length;
  let extensions: Map<number, string> | undefined;
  const extend = (row: number, column: number): string => {
    const index = row * columnCount + column;
    extensions ??= new Map();
    const existing = extensions.get(index);
    if (existing) return existing;
    const color = extendedColor(samples, row, column, rowCount, columnCount);
    extensions.set(index, color);
    return color;
  };
  const parts: string[] = [], gradients: string[] = [];
  const gradientIds = new Map<string, string>();
  const rows = spans(layout.rows, centers?.y);
  const ramp = id + '-ramp', mask = id + '-blend';
  let usesMask = false;
  const gradient = (positions: readonly number[], colors: readonly string[]): string => {
    if (colors.every(color => color === colors[0])) return colors[0]!;
    const start = positions[0]!, height = positions.at(-1)! - start;
    const stops = colors.map((color, i) => `<stop offset="${(positions[i]! - start) / height}" stop-color="${color}"/>`).join('');
    const key = stops;
    let paint = gradientIds.get(key);
    if (!paint) {
      const gradientId = id + '-gradient-' + gradients.length;
      paint = `url(#${gradientId})`;
      gradientIds.set(key, paint);
      gradients.push(`<linearGradient id="${gradientId}" x2="0" y2="1" color-interpolation="sRGB">${stops}</linearGradient>`);
    }
    return paint;
  };
  for (const x of spans(layout.columns, centers?.x)) {
    const positions: number[] = [], leftColors: string[] = [], rightColors: string[] = [];
    const drawStrip = () => {
      if (!positions.length) return;
      const top = positions[0]!, height = positions.at(-1)! - top;
      const left = gradient(positions, leftColors), right = gradient(positions, rightColors);
      if (left !== right || left !== leftColors[0]) {
        const rect = `x="${x.start}" y="${top}" width="${x.size}" height="${height}"`;
        parts.push(`<rect ${rect} fill="${left}"/>`);
        if (left !== right) {
          usesMask = true;
          parts.push(`<rect ${rect} fill="${right}" mask="url(#${mask})"/>`);
        }
      }
      positions.length = leftColors.length = rightColors.length = 0;
    };
    for (const y of rows) {
      const upper = y.first * columnCount, lower = y.last * columnCount;
      const topLeft = samples[upper + x.first], topRight = samples[upper + x.last];
      const bottomLeft = samples[lower + x.first], bottomRight = samples[lower + x.last];
      // Extend neighboring paint only where a strip touches a sample. The clip
      // keeps missing cells free of interpolation and preserves their own fill.
      if (!topLeft && !topRight && !bottomLeft && !bottomRight) {
        drawStrip();
        continue;
      }
      if (!positions.length) {
        positions.push(y.start);
        leftColors.push(topLeft ?? extend(y.first, x.first));
        rightColors.push(topRight ?? extend(y.first, x.last));
      }
      positions.push(y.end);
      leftColors.push(bottomLeft ?? extend(y.last, x.first));
      rightColors.push(bottomRight ?? extend(y.last, x.last));
    }
    drawStrip();
  }
  if (!parts.length) return '';
  const clip = id + '-cells';
  if (needsClip) {
    const known = clipKnownCells(layout.columns, layout.rows, samples, layout.gapRatio > 0);
    gradients.push(`<clipPath id="${clip}"><path d="${known}"/></clipPath>`);
  }
  if (usesMask) {
    gradients.push(`<linearGradient id="${ramp}"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${mask}" maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1"><rect width="1" height="1" fill="url(#${ramp})" shape-rendering="crispEdges"/></mask>`);
  }
  let feather = '';
  if (explicitMissing && missingColor) {
    const column = layout.columns[0]!, row = layout.rows[0]!;
    const blur = Math.min(2, (column.to - column.from) / 12, (row.to - row.from) / 12);
    // Keep the original missing fill and feather only into measured cells.
    const filter = id + '-missing-edge', featherClip = id + '-missing-edge-cells';
    gradients.push(`<clipPath id="${featherClip}"><path d="${clipKnownCells(layout.columns, layout.rows, samples, false, explicitMissing)}"/></clipPath>`);
    gradients.push(`<filter id="${filter}" filterUnits="userSpaceOnUse" x="0" y="0" width="${frame.width}" height="${frame.height}"><feMorphology operator="dilate" radius="${2 * blur}"/><feGaussianBlur stdDeviation="${blur}"/></filter>`);
    feather = `<g data-heatmap-missing-edge="" aria-hidden="true" pointer-events="none" clip-path="url(#${featherClip})"><path d="${missingPaths.join('')}" fill="${missingColor}" filter="url(#${filter})"/></g>`;
  }
  return `<defs>${gradients.join('')}</defs><g data-heatmap-interpolation="bilinear" aria-hidden="true" pointer-events="none"${needsClip ? ` clip-path="url(#${clip})"` : ''} shape-rendering="crispEdges">${parts.join('')}</g>${feather}`;
}
