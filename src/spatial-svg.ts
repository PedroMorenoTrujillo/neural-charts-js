import {spatialLabels} from './spatial-labels.js';
import type {PlanFrame} from '@neural-charts/core';
import type {ChartOptions, ChartPointId} from './types.js';
import {escapeXml} from './xml.js';
import {pointKey} from './identity.js';
import {seriesStyles} from './series-style.js';
import {themeTokens} from './theme.js';
import {numberFormatter} from './format.js';

const n = (value: number) => String(Math.round(value * 100) / 100);

function shade(color: string, value: number): string {
  const paint = /^#([\da-f]{6})$/i.exec(color);
  if (!paint) return color;
  const rgb = Number.parseInt(paint[1]!, 16);
  return '#' + [16, 8, 0].map(shift => {
    const channel = (rgb >> shift) & 255;
    return Math.round(channel + value * (value < 0 ? channel : 255 - channel)).toString(16).padStart(2, '0');
  }).join('');
}

export function spatialSvgLayers(frame: PlanFrame, options: ChartOptions, id: string, colorsByPoint: ReadonlyMap<string, string>,
    left: number, active?: ChartPointId, selected: readonly ChartPointId[] = []): string {
  const scene = frame.space!;
  const tokens = themeTokens(options), series = seriesStyles(options);
  const observations = new Map(frame.observations.map((observation, index) => [pointKey(observation.id), index]));
  const order = new Map(frame.legend.map((item, index) => [item.id, index]));
  const selection = new Set([...selected, ...(active ? [active] : [])].map(pointKey));
  const gradients = new Map<string, string>();
  const valueColored = scene.mode !== 'volume';
  const style = (id: ChartPointId | undefined, color: string) => {
    const key = id ? pointKey(id) : undefined;
    const index = key === undefined ? undefined : observations.get(key);
    const palette = options.appearance?.colors;
    const seriesIndex = id === undefined ? undefined : order.get(id.seriesId);
    const paint = key === undefined || valueColored ? color : colorsByPoint.get(key) ??
      series.get(id!.seriesId)?.color ?? (seriesIndex !== undefined && palette?.length ? palette[seriesIndex % palette.length]! : color);
    return {paint, picked: key !== undefined && selection.has(key), attr: index === undefined ? '' : ` data-observation="${index}"`};
  };
  const shapes = [
    ...scene.faces.filter(face => face.color || options.axes?.grid !== false).map(face => {
      const {paint, picked, attr} = style(face.id, face.color);
      const points = face.points.map(point => n(point.x) + ',' + n(point.y)).join(' ');
      if (face.kind === 'wire') return {depth: face.depth, markup: `<path data-spatial-wire="" d="M${points}" fill="none" stroke="${escapeXml(paint || tokens.grid)}" stroke-width="${picked ? 3 : paint ? 1.65 : 1}"${attr}/>`};
      const area = ['area', 'areaspline', 'arearange', 'areasplinerange'].includes(frame.family);
      const fill = escapeXml(shade(paint, face.shade));
      const solid = scene.mode === 'surface' || frame.family === 'pie' || frame.family === 'donut' || frame.family === 'variablepie';
      const edge = picked ? ` stroke="${escapeXml(tokens.foreground)}" stroke-width="1.6"`
        : solid ? ` stroke="${fill}" stroke-width=".5" stroke-linejoin="round"` : '';
      return {depth: face.depth, markup: `<polygon points="${points}" fill="${fill}"${area ? ' fill-opacity=".72"' : ''}${edge}${attr}/>`};
    }),
    ...scene.marks.map(mark => {
      const {paint, picked, attr} = style(mark.id, mark.color);
      const spatialBubble = frame.family === 'bubble' || frame.family === 'scatter';
      let fill = escapeXml(paint);
      if (spatialBubble) {
        let gradient = gradients.get(paint);
        if (gradient === undefined) {
          gradient = id + '-sphere-' + gradients.size;
          gradients.set(paint, gradient);
        }
        fill = `url(#${gradient})`;
      }
      const sample = scene.mode === 'surface' && !picked;
      const minRadius = picked ? 4 : frame.family === 'scatter' ? 3 : 1;
      return {depth: mark.depth - .01, markup: `<circle cx="${n(mark.x)}" cy="${n(mark.y)}" r="${n(Math.max(minRadius, mark.radius))}" fill="${fill}"${sample ? ' fill-opacity=".001"' : ''}${picked ? ` stroke="${escapeXml(tokens.foreground)}" stroke-width="2"` : ''}${attr}/>`};
    }),
  ];
  shapes.sort((a, b) => b.depth - a.depth);
  const defs = [...gradients].map(([color, gradient]) =>
    `<radialGradient id="${gradient}" cx="34%" cy="28%" r="74%"><stop stop-color="${escapeXml(shade(color, .47))}"/><stop offset="70%" stop-color="${escapeXml(color)}"/><stop offset="100%" stop-color="${escapeXml(shade(color, -.31))}"/></radialGradient>`).join('');
  const labels = spatialLabels(frame,options,left);
  const format = numberFormatter(options);
  const stage = frame.family === 'pyramid' || frame.family === 'funnel';
  if (options.appearance?.dataLabels) {
    for (const item of frame.observations.slice(0, options.appearance.labelLimit ?? 48)) {
      if (stage && !item.hit) continue;
      labels.addValue(item.x, item.y + (stage ? 0 : -12), format(item.value));
    }
  }
  return `<defs>${defs}<clipPath id="${id}-space-clip"><rect x="-2" y="-2" width="${frame.width + 4}" height="${frame.height + 4}"/></clipPath></defs>` +
    `<g data-layer="marks" clip-path="url(#${id}-space-clip)"><g data-layer="geometry">${shapes.map(shape => shape.markup).join('')}</g></g>` +
    `<g data-spatial-axis-labels="" pointer-events="none">${labels.markup()}</g>`;
}
