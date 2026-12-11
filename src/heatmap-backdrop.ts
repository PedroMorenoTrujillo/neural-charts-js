import type { PlanFrame } from './types.js';

export interface ChartHeatmapBackdrop {
  /** Embedded PNG or JPEG as a base64 data URL. */
  readonly dataUrl: string;
  readonly opacity?: number;
}

export function validHeatmapImage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 700_000) return false;
  const comma = value.indexOf(',');
  if (!['data:image/png;base64', 'data:image/jpeg;base64'].includes(value.slice(0, comma))) return false;
  const data = value.slice(comma + 1);
  return data.length >= 16 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}

export function heatmapBackdropSvg(frame: PlanFrame, backdrop: ChartHeatmapBackdrop) {
  const layout = frame.heatmapLayout;
  if (!layout?.rows.length || !layout.columns.length || !validHeatmapImage(backdrop.dataUrl)) return '';
  const bounds = (bands: typeof layout.rows) => {
    let first = Infinity, last = -Infinity;
    for (const band of bands) {
      first = Math.min(first, band.from);
      last = Math.max(last, band.to);
    }
    return { start: first, span: last - first };
  };
  const x = bounds(layout.columns), y = bounds(layout.rows);
  const opacity = typeof backdrop.opacity === 'number' && Number.isFinite(backdrop.opacity)
    ? Math.max(0, Math.min(1, backdrop.opacity)) : 1;
  return `<image data-heatmap-backdrop="" aria-hidden="true" pointer-events="none" href="${backdrop.dataUrl}" x="${x.start}" y="${y.start}" width="${x.span}" height="${y.span}" opacity="${opacity}" preserveAspectRatio="none"/>`;
}
