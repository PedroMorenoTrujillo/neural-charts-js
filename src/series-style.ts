import type {PlanCircle, PlanFrame, PlanObservation} from '@neural-charts/core';
import type {ChartData, ChartFillGradient, ChartOptions, ChartSeriesStyle} from './types.js';
import {pointKey} from './identity.js';
import {hexChannels} from './text-contrast.js';

const pointStyleTypes = new Set<ChartData['type']>(['line','spline','area','areaspline','mixed','column','scatter','bubble','waterfall','radar','stellar','flags']);
const pointIdentities = new WeakMap<ChartData, ReadonlySet<string>>();
const gradientFamilies = new Set<ChartData['type']>([
  'line','spline','area','areaspline','streamgraph','arearange','areasplinerange','fan','column','columnrange','mixed',
  'scatter','bubble','pie','donut','variablepie','gauge','lollipop','dumbbell','columnpyramid','violin',
  'pictorial','waterfall','pareto','histogram','bellcurve','funnel','pyramid','sankey','dependencywheel',
  'arcdiagram','chord','sunburst','polar','radar','windrose','radialbar','variwide','bullet','packedbubble','item','polygon',
]);

export function gradientStyleError(data:ChartData,options:ChartOptions):boolean{
  return !gradientFamilies.has(data.type)&&options.appearance?.series?.some(style=>style.fillGradient!==undefined)===true;
}

export function pointStyleError(data: ChartData, options: ChartOptions): string | undefined {
  const styles = options.appearance?.points;
  if (!styles) return;
  if (data.type !== 'flags' && styles.some(style => style.flagShape !== undefined)) return 'FLAG_SHAPE_UNSUPPORTED_FOR_TYPE';
  // Treemap IDs pair a node with its projected group and are checked in the plan.
  if (data.type === 'treemap') return;
  if (!pointStyleTypes.has(data.type) || !('series' in data) || !Array.isArray(data.series)) return 'POINT_STYLE_UNSUPPORTED_FOR_TYPE';
  if (!styles.length) return;
  let known = pointIdentities.get(data);
  if (!known) {
    const ids = new Set<string>();
    for (const series of data.series) {
      if (!series || typeof series.id !== 'string' || !Array.isArray(series.data)) continue;
      for (const point of series.data) if (point && typeof point.id === 'string') ids.add(pointKey({seriesId:series.id,pointId:point.id}));
    }
    pointIdentities.set(data, known = ids);
  }
  if (styles.some(style => !known.has(pointKey(style)))) return 'UNKNOWN_POINT_STYLE_ID';
}
export function pointColors(options: ChartOptions, data?: ChartData): ReadonlyMap<string, string> {
  const colors = new Map<string, string>();
  const waterfall = options.appearance?.waterfall;
  if (waterfall && data?.type === 'waterfall') for (const series of data.series) {
    for (const point of series.data) {
      const color = point.type === 'delta' ? point.value === null ? undefined :
        point.value < 0 ? waterfall.negativeColor : waterfall.positiveColor : waterfall.totalColor;
      if (color !== undefined) colors.set(pointKey({seriesId: series.id, pointId: point.id}), color);
    }
  }
  for (const style of options.appearance?.points ?? []) colors.set(pointKey(style), style.color);
  return colors;
}
export function markerPaint(style: ChartSeriesStyle | undefined, fallback: string, fallbackStroke?: string): string {
  const stroke = style?.markerStroke ?? fallbackStroke;
  return `fill="${style?.markerFill ?? fallback}"${stroke ? ` stroke="${stroke}" stroke-width="${style?.markerStrokeWidth ?? 1}"` : ''}`;
}
export function dumbbellEndpoint(circle: PlanCircle, frame: PlanFrame, point?: PlanObservation): 'low' | 'high' {
  if ('endpoint' in circle && (circle.endpoint === 'low' || circle.endpoint === 'high')) return circle.endpoint;
  if (!point || point.lowValue === point.highValue) return 'low';
  // Older Core frames identify the low/high projections by the stem order.
  if (point.stem) return circle.cy === point.stem.startY ? 'low' : 'high';
  const first = frame.grid[0], last = frame.grid.at(-1);
  const reversed = frame.viewport?.reversed.y ?? (first !== undefined && last !== undefined && first.y < last.y);
  return (circle.cy > frame.height / 2) === reversed ? 'low' : 'high';
}
export function seriesStyles(options: ChartOptions): ReadonlyMap<string, ChartSeriesStyle> {
  return new Map(options.appearance?.series?.map(style => [style.id, style]));
}
export function patternDefinition(id:string,color:string,pattern:ChartSeriesStyle['pattern']):string {
  if(!pattern||pattern==='none')return '';
  const [red, green, blue] = hexChannels(color);
  const ink = .2126 * red + .7152 * green + .0722 * blue > 150 ? '#172438' : '#ffffff';
  const marks=pattern==='dots'?`<circle cx="2" cy="2" r="1.2" fill="${ink}"/>`:pattern==='crosshatch'?`<path d="M0,0 L8,8 M8,0 L0,8" stroke="${ink}" stroke-width="1"/>`:`<path d="M-2,2 L2,-2 M0,8 L8,0 M6,10 L10,6" stroke="${ink}" stroke-width="1.2"/>`;
  return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${color}"/>${marks}</pattern>`;
}

export function gradientDefinition(id:string,gradient:ChartFillGradient):string{
  const stops=gradient.stops.map(stop=>`<stop offset="${stop.offset}" stop-color="${stop.color}"${stop.opacity!==undefined?` stop-opacity="${stop.opacity}"`:''}/>`).join('');
  if(gradient.type==='radial')return `<radialGradient id="${id}" cx="${gradient.cx??.5}" cy="${gradient.cy??.5}" r="${gradient.radius??.5}">${stops}</radialGradient>`;
  const radians=(gradient.angle??0)*Math.PI/180,dx=Math.cos(radians),dy=Math.sin(radians);
  // Extend the line to cover the corners of the normalized paint box.
  const length=(Math.abs(dx)+Math.abs(dy))*.5;
  const coordinate=(value:number)=>Number(value.toFixed(7));
  return `<linearGradient id="${id}" x1="${coordinate(.5-dx*length)}" y1="${coordinate(.5-dy*length)}" x2="${coordinate(.5+dx*length)}" y2="${coordinate(.5+dy*length)}">${stops}</linearGradient>`;
}
/** Marker coordinates are renderer-owned finite projections, never consumer SVG. */
export function markerElement(shape: ChartSeriesStyle['marker'], x: number, y: number, radius: number, attributes: string): string {
  if (shape === 'square') return `<rect x="${x-radius}" y="${y-radius}" width="${radius*2}" height="${radius*2}" ${attributes}/>`;
  if (shape === 'diamond') return `<polygon points="${x},${y-radius} ${x+radius},${y} ${x},${y+radius} ${x-radius},${y}" ${attributes}/>`;
  if (shape === 'triangle') return `<polygon points="${x},${y-radius} ${x+radius},${y+radius} ${x-radius},${y+radius}" ${attributes}/>`;
  return `<circle cx="${x}" cy="${y}" r="${radius}" ${attributes}/>`;
}
