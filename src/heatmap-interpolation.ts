import type { PlanFrame } from '@neural-charts/core';

type Bands = NonNullable<PlanFrame['heatmapLayout']>['columns'];

/** Include the outer half cells by extending their original sample colors. */
function spans(bands: Bands) {
  const ordered = [...bands].sort((a, b) => a.from - b.from);
  const center = (band: Bands[number]) => (band.from + band.to) / 2;
  return Array.from({length: ordered.length + 1}, (_, index) => {
    const first = ordered[Math.max(0, index - 1)]!;
    const last = ordered[Math.min(ordered.length - 1, index)]!;
    const start = index === 0 ? first.from : center(first);
    const end = index === ordered.length ? last.to : center(last);
    return {start, end, size: end - start, first: first.index, last: last.index};
  });
}

/**
 * Draw continuous vertical gradients on the two sides of each strip. A
 * horizontal alpha ramp blends them to produce bilinear sRGB color.
 */
export function heatmapInterpolation(frame: PlanFrame, id: string): string {
  const layout = frame.heatmapLayout, cells = frame.heatmapData;
  if (!layout || layout.status !== 'ready' || !cells || layout.knownCount < 2) return '';
  const {columnCount, rowCount} = layout;
  const samples = new Array<string | undefined>(columnCount * rowCount);
  for (const cell of cells) {
    if (cell.painted && cell.color.type === 'continuous') {
      samples[cell.row * columnCount + cell.column] = cell.color.color;
    }
  }
  const needsClip = layout.gapRatio > 0;
  const parts: string[] = [], gradients: string[] = [];
  const gradientIds = new Map<string, string>();
  const rows = spans(layout.rows);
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
  for (const x of spans(layout.columns)) {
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
      // Missing measurements and absent cells never enter a gradient.
      if (!topLeft || !topRight || !bottomLeft || !bottomRight) {
        drawStrip();
        continue;
      }
      if (!positions.length) {
        positions.push(y.start);
        leftColors.push(topLeft);
        rightColors.push(topRight);
      }
      positions.push(y.end);
      leftColors.push(bottomLeft);
      rightColors.push(bottomRight);
    }
    drawStrip();
  }
  if (!parts.length) return '';
  const clip = id + '-cells';
  if (needsClip) {
    // Clip only once for the whole layer to preserve both row and column gutters.
    const rectangles = [];
    for (const cell of cells) {
      if (!samples[cell.row * columnCount + cell.column]) continue;
      const x = layout.columns[cell.column]!, y = layout.rows[cell.row]!;
      rectangles.push(`M${x.from},${y.from}H${x.to}V${y.to}H${x.from}Z`);
    }
    gradients.push(`<clipPath id="${clip}"><path d="${rectangles.join('')}"/></clipPath>`);
  }
  if (usesMask) {
    gradients.push(`<linearGradient id="${ramp}"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${mask}" maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1"><rect width="1" height="1" fill="url(#${ramp})" shape-rendering="crispEdges"/></mask>`);
  }
  return `<defs>${gradients.join('')}</defs><g data-heatmap-interpolation="bilinear" aria-hidden="true" pointer-events="none"${needsClip ? ` clip-path="url(#${clip})"` : ''} shape-rendering="crispEdges">${parts.join('')}</g>`;
}
