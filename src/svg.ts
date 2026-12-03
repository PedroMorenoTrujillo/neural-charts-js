import type { PlanCommand, PlanFrame, PlanBar } from '@neural-charts/core';
import type { ChartFillPattern, ChartTextStyle } from './types.js';
import type { ChartData, ChartGanttColumn, ChartOptions, ChartPointId } from './types.js';
import { samePoint, pointKey } from './identity.js';
import { isCartesianFamily } from './capabilities.js';
import { dateFormatter, formatTimeDuration, numberFormatter, tickFormatter, valueFormatter } from './format.js';
import { themeTokens } from './theme.js';
import { componentDash } from './component-lines.js';
import { axisLabelLines, axisLabelIndices } from './axis-labels.js';
import { cellTextOnSurface, textColorOnSurface } from './text-contrast.js';
import {intervalLabelBounds, markerFocusShape, observationBars, observationCircles, observationDetails, observationShape} from './observation-shape.js';
import {pointColors, seriesStyles, markerElement, markerPaint, patternDefinition} from './series-style.js';
import {contentText,titleContext} from './content.js';
import type {ChartContentPorts,ChartSvgContentTargets,ChartAxisLabelContext,ChartDataLabelContext} from './content.js';
import {systemFontFamily} from './text-style.js';
import {ganttTimelineLevels, ganttTimelineRowHeight, ganttTimelineRows} from './gantt-timeline.js';
import type {GanttDensePainter} from './gantt-dense-layer.js';
import {heatmapInterpolation} from './heatmap-interpolation.js';

export const svgNamespace = 'http://www.w3.org/2000/svg';

export function escapeXml(input: string): string {
  return input.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff&<>"']/gu,
    character => xmlEntities[character] ?? '\ufffd');
}
const xmlEntities: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const {max, min, floor, ceil} = Math;
export function chartDescription(options: ChartOptions, fallback = ''): string {
  const description = options.accessibility?.description ?? options.description ?? fallback;
  const axes = options.axes;
  if (!axes?.x?.accessibilityDescription && !axes?.y?.accessibilityDescription && !axes?.secondaryY?.accessibilityDescription) return description;
  return [description, ...[axes.x, axes.y, axes.secondaryY]
    .map(axis => axis?.visible === false ? undefined : axis?.accessibilityDescription)].filter(Boolean).join(' ');
}

function mirrorsBarLabels(family: string, axes: ChartOptions['axes']): boolean {
  return family === 'bar' && axes?.x?.visible !== false && axes?.x?.mirrorCategoryLabels === true;
}

export function svgOpening(width: number | string, height: number | string, locale: ChartOptions['locale'], id: string, scope: 'svg' | 'export'): string {
  return `<svg xmlns="${svgNamespace}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" lang="${locale ?? 'en'}" aria-labelledby="${id}-${scope}-title ${id}-${scope}-desc"`;
}
const num = (n: number) => { if (!Number.isFinite(n)) throw Error('NONFINITE_FRAME'); return String(n === 0 ? 0 : n); };
const rectBox = ({x, y, width, height}: Readonly<{x: number; y: number; width: number; height: number}>) =>
  `x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}"`;
function ganttBarPath({x, y, width, height}: PlanBar, radius: number): string {
  const right = x + width, bottom = y + height;
  // Rounded corners on subpixel pieces drive up SVG rasterization cost.
  // Detailed views and exports still use the requested corner geometry.
  if (!radius || min(width, height) < 1) return `M${x},${y}H${right}V${bottom}H${x}Z`;
  const rx = min(radius, width / 2), ry = min(radius, height / 2), arc = `a${rx},${ry} 0 0 1 `;
  return `M${x + rx},${y}H${right - rx}${arc}${rx},${ry}V${bottom - ry}${arc}${-rx},${ry}H${x + rx}${arc}${-rx},${-ry}V${y + ry}${arc}${rx},${-ry}Z`;
}
const ganttIndexes = new WeakMap<object, ReadonlyMap<string, unknown>>();
function ganttIndex<K extends string, T extends Readonly<Record<K, string>>>(entries: readonly T[] | undefined, key: K): ReadonlyMap<string, T> | undefined {
  if (!entries?.length) return;
  const immutable = Object.isFrozen(entries);
  const cached = immutable ? ganttIndexes.get(entries) : undefined;
  if (cached) return cached as ReadonlyMap<string, T>;
  const index = new Map<string, T>();
  for (const entry of entries) index.set(entry[key], entry);
  if (immutable) ganttIndexes.set(entries, index);
  return index;
}

/** Reordering across fills is safe only when the marks in each lane are disjoint. */
function disjointGanttBars(bars: readonly PlanBar[], vertical: boolean | undefined, reversed: boolean | undefined): boolean {
  const ends = new Map<number, number>();
  for (const bar of bars) {
    const lane = vertical ? bar.x : bar.y;
    const position = vertical ? bar.y : bar.x;
    const length = vertical ? bar.height : bar.width;
    const start = reversed ? -position - length : position;
    const end = reversed ? -position : position + length;
    const previous = ends.get(lane);
    if (previous !== undefined && start < previous) return false;
    ends.set(lane, end);
  }
  return true;
}
function coincidentGanttOutline(commands: readonly PlanCommand[], count: number): readonly PlanCommand[] {
  if (commands.length !== count * 5) return commands;
  const first = commands[0], opposite = commands[2];
  if (first?.type !== 'M' || opposite?.type !== 'L') return commands;
  for (let i = 5; i < commands.length; i += 5) {
    const start = commands[i], end = commands[i + 2];
    if (start?.type !== 'M' || end?.type !== 'L' || start.x !== first.x || start.y !== first.y ||
        end.x !== opposite.x || end.y !== opposite.y) return commands;
  }
  return commands.slice(0, 5);
}
const linePath = ({x1, y1, x2, y2}: Readonly<{x1: number; y1: number; x2: number; y2: number}>) =>
  `M${num(x1)},${num(y1)} L${num(x2)},${num(y2)}`;
const circleGeometry = (cx: number, cy: number, radius: number) =>
  `cx="${num(cx)}" cy="${num(cy)}" r="${num(radius)}"`;
const immutablePaths = new WeakMap<readonly PlanCommand[], string>();
export type SvgPathResources = Map<string, Readonly<{commands: readonly PlanCommand[]; data: string; reusable: boolean}>>;
export function pathData(commands: readonly PlanCommand[]): string {
  const cached = immutablePaths.get(commands); if (cached !== undefined) return cached;
  const value = commands.map(command => {
    if (command.type === 'Z') return 'Z';
    const end = `${num(command.x)},${num(command.y)}`;
    if (command.type === 'A') {
      return `A${num(command.radius)},${num(command.radiusY ?? command.radius)} 0 ${command.largeArc},${command.sweep} ${end}`;
    }
    if (command.type === 'Q') return `Q${num(command.cx)},${num(command.cy)} ${end}`;
    return command.type + end;
  }).join(' ');
  if (commands.length >= 256 && Object.isFrozen(commands) && commands.every(c => Object.isFrozen(c))) immutablePaths.set(commands, value);
  return value;
}
const ganttColumnWidth = (column: ChartGanttColumn) => column.width ?? (column.field === 'label' ? 112 : 84);

export const plotInsets = (family: string, orientation?: 'horizontal' | 'vertical', options?: ChartOptions) => {
  if (!isCartesianFamily(family)) return {left:0,right:0,top:0,bottom:family==='tilemap'?(options?.colorAxis?.type==='classes'?84:56):0};
  const verticalGantt = family === 'gantt' && options?.gantt?.orientation === 'vertical';
  const horizontal=family==='bar'||family==='vbp'||family==='bullet'&&orientation!=='vertical'||verticalGantt,valueFormat=options?.axes?.y?.numberFormat||(options?.layout?.stacking!=='percent'&&options?.formatting?.number),labels=horizontal?options?.axes?.y?.labels:options?.axes?.x?.labels,angle=Math.abs(labels?.rotation??0)*Math.PI/180;
  const rotated=angle?ceil(30+min(labels?.maxCharacters??11,options?.formatting?.date?18:11)*3.5*Math.sin(angle)+(labels?.maxLines??2)*13*Math.cos(angle)):0;
  const compact=valueFormat&&valueFormat.notation==='compact'&&valueFormat.minimumFractionDigits===0&&valueFormat.maximumFractionDigits===0&&valueFormat.currencyDisplay!=='name'&&valueFormat.unitDisplay!=='long'&&!options?.axes?.y?.title;
  const verticalTitle = horizontal ? options?.axes?.x?.titleStyle : options?.axes?.y?.titleStyle;
  const horizontalTitle = horizontal ? options?.axes?.y?.titleStyle : options?.axes?.x?.titleStyle;
  const verticalLabels = horizontal ? options?.axes?.x?.labels : options?.axes?.y?.labels;
  const extraWidth = max(0, (verticalTitle?.fontSize ?? 12) - 12) + max(0, (verticalLabels?.style?.fontSize ?? 12) - 12) * 3;
  const extraHeight = max(0, (horizontalTitle?.fontSize ?? 12) - 12) + max(0, (labels?.style?.fontSize ?? 12) - 12) * (labels?.maxLines ?? 2);
  const verticalAxis = horizontal ? options?.axes?.x : options?.axes?.y;
  const titleWidth = (horizontal || !valueFormat) && verticalAxis?.visible !== false && verticalAxis?.title ? 24 : 0;
  const secondary = options?.axes?.secondaryY;
  const secondaryTitleWidth = secondary?.visible !== false && secondary?.title
    ? 24 + max(0, (secondary.titleStyle?.fontSize ?? 12) - 12) : 0;
  const secondaryLabelWidth = max(0, (secondary?.labels?.style?.fontSize ?? 12) - 12) * 3;
  const labelBudget = !horizontal && valueFormat && verticalLabels?.maxLines === 1 &&
    !verticalLabels.rotation && verticalLabels.maxCharacters !== undefined
    ? min(128, max(64, verticalLabels.maxCharacters * 8 + 12 + (verticalAxis?.title ? 24 : 0))) : undefined;
  const rowLabels = family === 'heatmap' || family === 'timeline' || family === 'xrange' || family === 'gantt';
  const columns = family === 'gantt' && !verticalGantt ? options?.gantt?.columns : undefined;
  const tableWidth = columns?.length ? columns.reduce((sum, column) => sum + ganttColumnWidth(column), 0) + 10 : 0;
  const timeline = ganttTimelineLevels(family, options);
  const top = (tableWidth ? 36 : 22) + (timeline?.length ?? 0) * ganttTimelineRowHeight;
  const bottom = timeline && !options?.axes?.x?.title ? 16
    : max(['heatmap','contour'].includes(family)?108:options?.formatting?.date?80:56,rotated)+extraHeight;
  return {left:max(tableWidth,horizontal?112:valueFormat?labelBudget??(compact?88:128):rowLabels?112:60)+titleWidth+extraWidth,right:family==='mixed'?(secondary?.numberFormat||options?.formatting?.number?128:64)+secondaryTitleWidth+secondaryLabelWidth:family==='pareto'?58:mirrorsBarLabels(family, options?.axes)?68+extraWidth:28,top,bottom};
};
export function hasSideLegend(options: ChartOptions, width: number): boolean {
  const position = options.legend?.position;
  return width >= 600 && options.legend?.visible !== false && (position === 'left' || position === 'right');
}

export function parallelPlotWidth(dimensions: number, options: ChartOptions): number {
  return dimensions > 4 && options.layout?.coordinates !== 'polar' ? min(10000, (dimensions - 1) * 88 + 80) : 0;
}

export function plotSize(data: ChartData, options: ChartOptions, width: number, includeLegend = true) {
  const orientation = options.layout?.orientation;
  const family = data.type === 'column' && orientation === 'horizontal' ? 'bar' : data.type;
  const inset = plotInsets(family, orientation, options);
  const side = includeLegend && hasSideLegend(options, width) ? 160 : 0;
  const ganttGrid = family === 'gantt' && options.gantt?.columns?.length;
  return {
    width: max(options.appearance?.minPlotWidth ?? 0, data.type === 'parallel' && Array.isArray(data.axes) ? parallelPlotWidth(data.axes.length, options) : 0,
      ganttGrid ? 184 : 64, min(10000, width - 40 - inset.left - inset.right - side)),
    height: max(64, (options.height ?? 360) - inset.top - inset.bottom),
  };
}

/** Convert plot dimensions to the surrounding SVG viewport, including the axis insets. */
export function plotBounds(frame: PlanFrame, options: ChartOptions) {
  const inset = plotInsets(frame.family, frame.bulletOrientation, options);
  return {...inset, width: frame.width + inset.left + inset.right, height: frame.height + inset.top + inset.bottom};
}

export function chartSvg(frame: PlanFrame, options: ChartOptions, instanceId: string, active?: ChartPointId, selection: readonly ChartPointId[] = [], resources?: SvgPathResources, custom?:ChartContentPorts, targets?:ChartSvgContentTargets, colorsByPoint = pointColors(options), paintDenseGantt?: GanttDensePainter): string {
  const {appearance, axes, direction = 'ltr'} = options;
  const {family} = frame;
  const locale = options.locale ?? 'en';
  const waterfall = family === 'waterfall';
  const flame = family === 'flame', timeline = family === 'timeline';
  const gantt = family === 'gantt', rangeIntervals = family === 'xrange' || gantt;
  const intervalOverlay = waterfall || rangeIntervals || flame;
  const displayNumber = numberFormatter(options);
  const primaryValue=valueFormatter(options),secondaryValue=valueFormatter(options,'secondary');
  const dark = options.theme === 'dark', tokens = themeTokens(options), ink = tokens.foreground, muted = tokens.muted, grid = tokens.grid, background = tokens.background;
  const gridPath = (attributes: string) => `<path ${attributes} fill="none" stroke="${grid}"/>`;
  const inset = plotBounds(frame, options), { left, top, width, height } = inset;
  const physicalAnchor = (anchor: string) => direction !== 'rtl' || anchor === 'middle' ? anchor : anchor === 'end' ? 'start' : 'end';
  const id = escapeXml(instanceId);
  const textNode = (x: number, y: number, label: string, anchor: string, fill: string, outline: boolean, title = '', rotation = 0, style?: Omit<ChartTextStyle, 'align'>) =>
    `<text x="${num(x)}" y="${num(y)}" fill="${fill}"${outline ? ` stroke="${background}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"` : ''} font-size="${style?.fontSize ?? 12}"${style?.fontWeight ? ` font-weight="${style.fontWeight}"` : ''}${rotation ? ` transform="rotate(${num(rotation)} ${num(x)} ${num(y)})"` : ''} text-anchor="${physicalAnchor(anchor)}" direction="${direction}">${title}${escapeXml(label)}</text>`;
  const text = (x: number, y: number, label: string, anchor = 'middle', fill = muted, outline = false, fullLabel = label) =>
    textNode(x, y, label, anchor, fill, outline, `<title>${escapeXml(fullLabel)}</title>`);
  const target=(key:'axisLabel'|'dataLabel',context:ChartAxisLabelContext|ChartDataLabelContext,value:string)=>{if(!targets||!custom?.[key]?.render)return '';const token=String(targets.size);targets.set(token,{key,context,text:value});return ` data-nc-content="${token}"`;};
  const path = (commands: readonly PlanCommand[]): string => {
    const data = pathData(commands); if (!resources || commands.length < 256) return `d="${data}"`;
    const token = String(resources.size); resources.set(token, {commands, data, reusable: immutablePaths.has(commands)});
    return `d="M0,0" data-nc-path="${token}"`;
  };
  const axisText = (x: number, y: number, label: string, anchor: string, lines: number, limit: number, rotation = 0, fill = muted, outline = false, style?: Omit<ChartTextStyle, 'align'>) => {
    const step = (style?.fontSize ?? 12) + 1;
    const content = axisLabelLines(label, limit, lines), first = y - (content.length - 1) * step / 2, title = escapeXml(label);
    return `<g data-axis-label="" data-axis-coordinate="${num(x)}" aria-label="${title}"><title>${title}</title>${content.map((line, i) => textNode(x, first + i * step, line, anchor, style?.color ?? fill, outline, '', rotation, style)).join('')}</g>`;
  };
  const legendIndices = new Map(frame.legend.map((s, i) => [s.id, i])), seriesIndices = new Map(frame.series.map((s, i) => [s.id, i])), styles = seriesStyles(options);
  const color = (seriesId: string, fallback: string) => { const custom = styles.get(seriesId)?.color; if (custom) return custom; const i = legendIndices.get(seriesId) ?? seriesIndices.get(seriesId) ?? 0, palette = appearance?.colors; return palette?.length && (family !== 'gauge' || seriesId === 'reading') && (family !== 'treemap' || i !== 0) ? palette[max(0, family === 'treemap' ? i - 1 : i) % palette.length]! : fallback; };
  const tileText = (paint: string, opacity = 1) => cellTextOnSurface(paint, opacity, background, dark);
  const patternPaints = new Map<string,string>(); let patternDefs = '';
  if(styles.size) for(const s of new Map([...frame.legend,...frame.series].map(s=>[s.id,s])).values()) {
    const pattern=styles.get(s.id)?.pattern;if(!pattern||pattern==='none')continue;
    const token=id+'-pattern-'+patternPaints.size;patternDefs+=patternDefinition(token,escapeXml(color(s.id,s.color)),pattern);patternPaints.set(s.id,`url(#${token})`);
  }
  const cellPaints = new Map<string, Readonly<{color: string; opacity: number}>>();
  for (const series of frame.series) for (const cell of series.cells ?? []) if (cell.pointId !== undefined) cellPaints.set(pointKey({ seriesId: series.id, pointId: cell.pointId }), cell);
  const annotationPaints = new Map<string, Readonly<{color: string; opacity: number}>>();
  if (cellPaints.size) for (const point of frame.observations) { const paint = cellPaints.get(pointKey(point.id)); if (paint) annotationPaints.set(JSON.stringify([point.id.seriesId, point.x, point.y]), paint); }
  const singletons = frame.series.some(s => s.commands && (!['line', 'area', 'spline', 'areaspline'].includes(family) || s.commands.length <= 1));
  const individualMarks = singletons || !!options.annotations?.length || frame.series.some(s => s.bars?.length || s.circles?.length || s.cells?.length || s.pictorialFills?.length || s.textGlyphs?.length || s.parts?.some(p => p.bars?.length));
  let indices: Map<string, number> | undefined;
  const observationIndices = () => indices ??= new Map(frame.observations.map((point, index) => [pointKey(point.id), index]));
  const verticalGantt = frame.ganttRows?.orientation === 'vertical';
  const heatmapPaint = appearance?.heatmapInterpolation === 'bilinear' ? heatmapInterpolation(frame, id + '-heatmap') : '';
  const ganttBarRadius = gantt ? options.gantt?.barCornerRadius : undefined;
  const ganttStyles = gantt ? ganttIndex(options.gantt?.taskStyles, 'taskId') : undefined;
  const rowBands = gantt && !verticalGantt ? options.gantt?.rowBands : undefined;
  const ganttPatterns = new Map<string, string>();
  let ganttPatternDefs = '';
  const ganttPaint = (paint: string, pattern: ChartFillPattern | undefined) => {
    if (!pattern || pattern === 'none') return paint;
    const key = pattern + ':' + paint;
    const existing = ganttPatterns.get(key);
    if (existing) return existing;
    const token = id + '-gantt-pattern-' + ganttPatterns.size;
    const fill = `url(#${token})`;
    ganttPatternDefs += patternDefinition(token, paint, pattern);
    ganttPatterns.set(key, fill);
    return fill;
  };
  const ganttTable = gantt && !verticalGantt && options.gantt?.columns?.length ? options.gantt.columns : undefined;
  const ganttTimeline = gantt ? ganttTimelineRows(frame, options) : undefined;
  const horizontal = family === 'bar' || family === 'vbp' || verticalGantt;
  const horizontalValueAxis = horizontal && !verticalGantt || family === 'bullet' && frame.bulletOrientation !== 'vertical';
  // Numeric X coordinates are independent variables, not value-axis units.
  const xAxis = horizontal ? axes?.y : axes?.x, yAxis = horizontal ? axes?.x : axes?.y;
  const axisFormatter = (axis: typeof xAxis, inherit: boolean) =>
    tickFormatter(options, axis?.numberFormat ?? (inherit ? options.formatting?.number : undefined));
  const rawValues = options.layout?.stacking !== 'percent';
  const valueTickLabel = axisFormatter(yAxis,rawValues), secondaryTickLabel=axisFormatter(axes?.secondaryY,true), labelPolicy = (axis: typeof xAxis, lines: number, limit: number) => {
    const labels = axis?.labels;
    const layout = labels?.layout ?? 'auto';
    return {
      layout,
      lines: layout === 'auto' ? labels?.maxLines ?? lines : 1,
      limit: layout === 'all' ? Infinity : min(labels?.maxCharacters ?? limit, limit),
      rotation: labels?.rotation ?? 0,
    };
  };
  const dataLabelLayout = appearance?.dataLabelLayout ?? 'auto';
  const labelLimit = appearance?.labelLimit ?? (dataLabelLayout === 'auto' ? 40 : 200);
  const layoutLabelLimit = family === 'dendrogram' && dataLabelLayout === 'auto'
    ? min(labelLimit, max(1, floor(frame.height / 26))) : labelLimit;
  const labelStep = max(1, ceil(frame.observations.length / layoutLabelLimit));
  const xFirst = frame.labels[0], xLast = frame.labels.at(-1);
  const yFirst = frame.grid[0], yLast = frame.grid.at(-1);
  const reversedValue = horizontal
    ? (xLast?.x ?? 0) < (xFirst?.x ?? 0)
    : (yLast?.y ?? 0) > (yFirst?.y ?? 0);
  const dataLabel = (value: string, index: number, x: number, y: number, fill: string, outline: boolean, truncate: boolean,
    source: Pick<ChartDataLabelContext, 'observation' | 'annotation'>, horizontalBar?: Readonly<{geometry: PlanBar; paint: string}>) => {
    const context = custom?.dataLabel ? Object.freeze({family, locale, defaultText: value, index, ...source}) : undefined;
    const label = context ? contentText(custom, 'dataLabel', context) : value;
    const cellWidth = source.annotation?.box?.width;
    const available = min(cellWidth ?? Infinity, intervalOverlay ? width : frame.width);
    const limit = max(3, floor((available - 8) / 7.5));
    const proposed = truncate && dataLabelLayout === 'truncate' ? axisLabelLines(label, 12, 1)[0]! : label;
    const displayed = cellWidth !== undefined || proposed.length > limit ? axisLabelLines(proposed, limit, 1)[0]! : proposed;
    let anchor = 'middle';
    const total = source.annotation?.stackTotal;
    if (total && horizontal) {
      const right = (total.sign === 'positive') !== reversedValue;
      const gap = 7;
      const labelWidth = Array.from(displayed).length * 7.5 + 2;
      const room = right ? frame.width + inset.right - 4 - x : x + 6;
      const outside = room >= labelWidth + gap;
      const toRight = outside === right;
      anchor = toRight ? 'start' : 'end';
      x += toRight ? gap : -gap;
      y += 4;
      outline = !outside;
    } else if (horizontalBar) {
      const {geometry: bar, paint} = horizontalBar;
      const labelWidth = Array.from(displayed).length * 7.5 + 2;
      y = bar.y + bar.height / 2 + 4;
      if (bar.width >= labelWidth + 8 && bar.height >= 14) {
        x = bar.x + bar.width / 2;
        fill = tileText(paint);
        outline = false;
      } else {
        const right = ((source.observation?.value ?? 0) >= 0) !== reversedValue;
        const edge = right ? bar.x + bar.width : bar.x;
        const desired = right ? edge + 6 : edge - 6 - labelWidth;
        const start = max(0, min(frame.width + inset.right - labelWidth - 4, desired));
        x = start;
        anchor = 'start';
        outline = start !== desired;
      }
    } else if (total) {
      const halfWidth = min(frame.width / 2, Array.from(displayed).length * 3.75 + 2);
      x = max(halfWidth, min(frame.width - halfWidth, x));
      y += (total.sign === 'positive') !== reversedValue ? -7 : 16;
    } else if (!intervalOverlay) {
      const halfWidth = min(frame.width / 2, Array.from(displayed).length * 3.75 + 2);
      x = max(halfWidth, min(frame.width - halfWidth, x));
      const belowPoint = y < 14 && source.observation && cellWidth === undefined ? source.observation.y + 15 : y;
      y = max(14, min(frame.height - 3, belowPoint));
    }
    const markup = text(x, y, displayed, anchor, fill, outline, label);
    return context ? markup.replace('<text ', `<text${target('dataLabel', context, label)} `) : markup;
  };
  const xTickLabel=axisFormatter(xAxis,rawValues && horizontalValueAxis);
  const axisLabel=(axis:ChartAxisLabelContext['axis'],tick:ChartAxisLabelContext['tick'],index:number,x:number,y:number,value:string,anchor:string,p:ReturnType<typeof labelPolicy>,plain=false,mirror=false)=>{
    const style = axes?.[axis]?.labels?.style;
    const limit = style?.fontSize && style.fontSize > 12 ? max(3, floor(p.limit * 12 / style.fontSize)) : p.limit;
    if(!custom?.axisLabel)return plain && !style && p.layout === 'auto'?text(x,y,value,anchor):axisText(x,y,value,anchor,p.lines,limit,p.rotation,muted,false,style);
    const context = Object.freeze({family, locale, axis, index, tick, defaultText: value});
    const label = contentText(custom, 'axisLabel', context);
    return axisText(x, y, label, anchor, targets && custom.axisLabel.render ? 1 : p.lines, limit, p.rotation, muted, false, style)
      .replace('<text ', `<text${mirror ? '' : target('axisLabel', context, label)} `);
  };
  const referenceLabels = new Map(options.referenceLabels?.map(a => [a.id, a.text]));

  const observationColor = (seriesId: string, pointId?: string) => colorsByPoint.size && pointId !== undefined ? colorsByPoint.get(pointKey({seriesId, pointId})) : undefined;
  const bandStyles = new Map(options.referenceBandStyles?.map(style => [style.id, style]));
  const referenceStyles=new Map(options.referenceStyles?.map(style=>[style.id,style]));
  const bySeries = new Map<string, typeof frame.observations[number][]>();
  if (singletons && !gantt) for (const o of frame.observations) { const group = bySeries.get(o.id.seriesId) ?? []; group.push(o); bySeries.set(o.id.seriesId, group); }
  const observation = (seriesId: string, pointId?: string) => { const index = pointId === undefined || !individualMarks ? undefined : observationIndices().get(pointKey({ seriesId, pointId })); return index === undefined ? '' : ` data-observation="${index}"`; };
  const chartTitle=custom?.title?contentText(custom,'title',titleContext(frame,options.locale,options.title??frame.title)):options.title??frame.title;
  let svg = `${svgOpening(num(width), num(height), options.locale, id, 'svg')} style="display:block;width:${num(width)}px;max-width:${(appearance?.minPlotWidth || ganttTable || parallelPlotWidth(frame.parallel?.axes.length ?? 0, options)) ? 'none' : '100%'};height:auto;margin-inline:auto;font-family:${systemFontFamily};background:${background}"><title id="${id}-svg-title">${escapeXml(chartTitle)}</title><desc id="${id}-svg-desc">${escapeXml(chartDescription(options, frame.description))}</desc><defs><clipPath id="${id}-clip"><rect x="-1" y="-1" width="${num(frame.width + 2)}" height="${num(frame.height + 2)}"/></clipPath>${patternDefs}</defs><g transform="translate(${left},${top})">`;
  const plot = frame.viewport?.plot, displayedTime = frame.viewport?.displayed.x;
  const ganttRowTop = plot?.y ?? 18;
  const ganttRowBottom = plot ? plot.y + plot.height : frame.height - 44;
  const ganttPlotStart = plot?.x ?? 8;
  const ganttPlotEnd = plot ? plot.x + plot.width : frame.width - 12;
  let upperGanttBands = '';
  if (rowBands?.length && plot && displayedTime && frame.yLabels?.length && displayedTime[1] > displayedTime[0]) {
    const rows = new Map(frame.yLabels.map(row => [row.id, row.y]));
    const rowHeight = plot.height / rows.size;
    const [minTime, maxTime] = displayedTime;
    const reversedTime = frame.viewport?.reversed.x;
    const xAt = (value: number) => {
      const fraction = (max(minTime, min(maxTime, value)) - minTime) / (maxTime - minTime);
      return plot.x + (reversedTime ? 1 - fraction : fraction) * plot.width;
    };
    const format = frame.viewport?.bounds.x.type === 'time' ? dateFormatter(options) : displayNumber;
    let lowerGanttBands = '';
    for (const band of rowBands) {
      const center = rows.get(band.rowId);
      if (center === undefined || band.to <= minTime || band.from >= maxTime) continue;
      const from = xAt(band.from), to = xAt(band.to);
      const x = min(from, to), y = center - rowHeight / 2, width = Math.abs(to - from);
      const paint = escapeXml(band.color ?? muted);
      const boundaries = [band.from >= minTime ? from : undefined, band.to <= maxTime ? to : undefined]
        .flatMap(edge => edge === undefined ? [] : [`M${num(edge)},${num(y)} v${num(rowHeight)}`]).join(' ');
      const title = [band.label, format(band.from) + ' – ' + format(band.to)].filter(Boolean).join(' · ');
      let markup = `<g data-gantt-row-band="${escapeXml(band.id)}" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title>`
        + `<rect ${rectBox({x, y, width, height: rowHeight})} fill="${ganttPaint(paint, band.pattern)}" fill-opacity=".26"/>`
        + (boundaries ? `<path d="${boundaries}" fill="none" stroke="${muted}" stroke-dasharray="4 3"/>` : '');
      if (band.label && width >= 55 && rowHeight >= 55) {
        const label = axisLabelLines(band.label, max(4, floor((width - 10) / 7)), 1)[0]!;
        markup += text(x + width / 2, y + 13, label, 'middle', ink, true, band.label);
      }
      if (band.placement === 'above') upperGanttBands += markup + '</g>';
      else lowerGanttBands += markup + '</g>';
    }
    if (lowerGanttBands) svg += `<g data-layer="gantt-row-bands" pointer-events="none">${lowerGanttBands}</g>`;
  }
  if (frame.polarGrid) {
    const p = frame.polarGrid;
    if (axes?.grid !== false) {
      for (const ring of p.rings) svg += ring.commands ? gridPath(path(ring.commands)) : `<circle ${circleGeometry(p.cx, p.cy, ring.radius)} fill="none" stroke="${grid}"/>`;
      for (const spoke of p.spokes) svg += `<path d="${linePath({x1: p.cx, y1: p.cy, x2: spoke.x, y2: spoke.y})}" stroke="${grid}"/>`;
    }
    if (axes?.x?.visible !== false) for (const [index, spoke] of p.spokes.entries()) {
      const anchor = spoke.x < p.cx - 4 ? 'end' : spoke.x > p.cx + 4 ? 'start' : 'middle';
      const edge = anchor === 'end' ? spoke.x : anchor === 'start' ? frame.width - spoke.x : frame.width;
      const policy = labelPolicy(axes?.x, 1, min(24, max(2, floor((edge - 4) / 7.5))));
      svg += axisLabel('x', spoke, index, spoke.x, spoke.y + (spoke.y < p.cy ? -9 : 16),
        spoke.label, anchor, policy);
    }
    if (axes?.y?.visible !== false) for (const [index, ring] of p.rings.entries()) {
      svg += axisLabel('y', ring, index, p.cx + 7, p.cy - ring.radius + 12,
        ring.label, 'start', labelPolicy(axes?.y, 1, 24), true);
    }
  } else {
    if (axes?.grid !== false) {
      if (ganttTimeline && plot) {
        const boundaries = ganttTimeline.rows.at(-1)?.cells.map(cell => cell.x) ?? [];
        const lines = [...new Set([...boundaries, plot.x + plot.width])].map(x =>
          `M${num(x)},${num(plot.y)} V${num(plot.y + plot.height)}`).join(' ');
        svg += gridPath(`data-gantt-timeline-grid="" d="${lines}"`);
      } else if (!verticalGantt && (ganttStyles || rowBands?.length)) for (const tick of frame.labels)
        svg += gridPath(`d="M${num(tick.x)},0 V${num(frame.height)}"`);
      for (const t of frame.bulletGrid ?? []) svg += gridPath(`d="${linePath(t)}"`);
      if (frame.parallel) svg += gridPath(path(frame.parallel.commands));
    }
    if (frame.parallel) for (const axis of frame.parallel.axes) {
      if (axes?.x?.visible !== false) svg += text(axis.labelAnchor.x, axis.labelAnchor.y, axis.label);
      if (axes?.y?.visible === false) continue;
      for (const [index, tick] of axis.ticks.entries()) {
        const contextTick = custom?.axisLabel ? Object.freeze({label: tick.label, value: tick.value, type: 'number'}) : tick;
        svg += axisLabel('y', contextTick, index, tick.x - 7, tick.y + 4,
          tick.label, 'end', labelPolicy(axes?.y, 1, 24), true);
      }
    }
    if (horizontal && axes?.grid !== false) for (const t of frame.labels) svg += gridPath(`d="M${num(t.x)},0 V${num(frame.height)}"`);
    if (ganttTable && yAxis?.visible !== false && axes?.grid !== false && frame.yLabels?.length) {
      const count = frame.yLabels.length;
      const step = (ganttRowBottom - ganttRowTop) / count;
      for (let i = 0; i <= count; i++) {
        svg += gridPath(`data-gantt-row-divider="" d="M${num(ganttPlotStart)},${num(ganttRowTop + i * step)} H${num(ganttPlotEnd)}"`);
      }
    }
    for (const [i,t] of frame.grid.entries()) {
      if (axes?.grid !== false && (!ganttTable || yAxis?.visible === false)) svg += gridPath(`d="M0,${num(t.y)} H${num(frame.width)}"`);
      if (yAxis?.visible !== false && t.label !== '') {
        const limit = max(6, floor((left - (yAxis?.title ? 40 : 20)) / 7));
        const label = valueTickLabel(t);
        const density = family === 'bellcurve' && !custom?.axisLabel && !options.formatting?.number &&
          !yAxis?.numberFormat && label.length > limit ? Number(label) : NaN;
        svg += Number.isFinite(density)
          ? text(-12, t.y + 4, Number(density.toPrecision(3)).toExponential(), 'end', muted, false, label)
          : axisLabel(horizontal?'x':'y',t,i,-12,t.y+4,label,'end',labelPolicy(yAxis,2,limit),!(options.formatting?.number||yAxis?.numberFormat||yAxis?.labels||yAxis?.title));
      }
    }
    if (verticalGantt && xAxis?.visible !== false) {
      const slot = frame.width / (frame.labels.length || 1);
      const policy = labelPolicy(xAxis, 2, max(2, floor((slot - 5) / 7)));
      for (const [i, tick] of frame.labels.entries()) {
        svg += axisLabel('y', tick, i, tick.x, frame.height + 20, tick.label, 'middle', policy);
      }
    } else if (ganttTimeline) {
      const {x, width: timelineWidth, top: timelineTop, rows} = ganttTimeline;
      svg += '<g data-gantt-timeline="" aria-hidden="true" pointer-events="none">';
      svg += `<rect ${rectBox({x, y: timelineTop, width: timelineWidth, height: rows.length * ganttTimelineRowHeight})} fill="${grid}" fill-opacity=".15" stroke="${grid}"/>`;
      for (const [index, row] of rows.entries()) {
        svg += `<g data-gantt-timeline-row="${row.unit}">`;
        if (index) svg += gridPath(`d="M${num(x)},${num(row.y)} H${num(x + timelineWidth)}"`);
        for (const cell of row.cells) {
          if (cell.x > x + .001) svg += gridPath(`d="M${num(cell.x)},${num(row.y)} v${ganttTimelineRowHeight}"`);
          const limit = floor((cell.width - 8) / 6.4);
          if (row.unit === 'day' ? limit >= 5 : limit >= Array.from(cell.label).length) {
            const label = axisLabelLines(cell.label, limit, 1)[0]!;
            svg += text(cell.x + cell.width / 2, row.y + 16, label, 'middle', ink, false, cell.label);
          }
        }
        svg += '</g>';
      }
      svg += '</g>';
    } else if (xAxis?.visible !== false) {
      const visible = axisLabelIndices(frame.labels.length, xAxis?.labels?.layout && xAxis.labels.layout !== 'auto' ? 256 : floor(frame.width / 64) + 1);
      const p=labelPolicy(xAxis,2,options.formatting?.date?18:11);
      if (p.layout === 'all') p.limit = floor((width - 8) / 7.5);
      const ticks = frame.labels.flatMap((tick, index) => visible.has(index) ||
        (horizontalValueAxis && tick.label === '0')
        ? [{tick, index, label: xTickLabel(tick)}] : []);
      const fontSize = xAxis?.labels?.style?.fontSize ?? 12;
      const limit = fontSize > 12 ? max(3, floor(p.limit * 12 / fontSize)) : p.limit;
      const halfWidth = (label: string) => max(...axisLabelLines(label, limit, p.lines).map(line => Array.from(line).length * fontSize * .3125));
      const renderTick = ({tick, index, label}: typeof ticks[number]) => {
        const half = p.layout === 'all' && !p.rotation ? min(width / 2 - 3, halfWidth(label)) + 3 : 0;
        const x = half ? max(half - left, min(width - left - half, tick.x)) : tick.x;
        return axisLabel(horizontal ? 'y' : 'x', tick, index, x, frame.height + 22, label, 'middle', p);
      };
      if (p.layout === 'auto' && !custom?.axisLabel) {
        ticks.sort((a, b) => a.tick.x - b.tick.x);
        let rightEdge = -Infinity;
        const last = ticks.at(-1);
        const lastLeft = last ? last.tick.x - halfWidth(last.label) : Infinity;
        for (const entry of ticks) {
          const width = halfWidth(entry.label);
          if (entry.tick.x - width < rightEdge || (entry !== last && entry !== ticks[0] && entry.tick.x + width + 5 > lastLeft)) continue;
          svg += renderTick(entry);
          rightEdge = entry.tick.x + width + 5;
        }
      } else for (const entry of ticks) svg += renderTick(entry);
    }
    if (ganttTable && yAxis?.visible !== false) {
      const rows = frame.yLabels ?? [];
      const {ganttRows} = frame;
      const grouped = ganttRows?.groupBy === 'resource';
      const index = grouped ? undefined : ganttIndex(frame.ganttTasks, 'id');
      const dates = frame.unit === 'ms' || frame.labels.some(label => label.type === 'time') ? dateFormatter(options) : displayNumber;
      const progress = numberFormatter(options, {style: 'percent', maximumFractionDigits: 1});
      const numbers = numberFormatter(options);
      const firstX = -left + (yAxis?.title ? 28 : 4);
      const step = (ganttRowBottom - ganttRowTop) / max(1, rows.length);
      const lines = max(1, min(3, floor(step / 13) - 1));
      const style = options.gantt?.tableStyle;
      const rowStyles = ganttIndex(style?.rows, 'rowId');
      const headerTop = ganttTimeline?.top ?? -24;
      const headerMiddle = (headerTop + ganttRowTop) / 2;
      const anchorFor = (align: ChartTextStyle['align']) =>
        align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
      const textX = (width: number, anchor: string, indent = 0) => position +
        (anchor === 'middle' ? width / 2 : anchor === 'end' ? width - 6 : 6 + indent);
      let position = firstX;
      svg += '<g data-gantt-columns="" aria-hidden="true">';
      if (style) {
        const tableWidth = ganttPlotStart - firstX;
        if (style.headerBackground) svg += `<rect data-gantt-table-header="" ${rectBox({x: firstX, y: headerTop, width: tableWidth, height: ganttRowTop - headerTop})} fill="${escapeXml(style.headerBackground)}"/>`;
        rows.forEach((row, i) => {
          const fill = rowStyles?.get(row.id)?.background ??
            (((ganttRows?.first ?? 0) + i) % 2 ? style.alternateRowBackground : undefined) ?? style.rowBackground;
          if (fill) svg += `<rect data-gantt-table-row="${escapeXml(row.id)}" ${rectBox({x: firstX, y: ganttRowTop + i * step, width: tableWidth, height: step})} fill="${escapeXml(fill)}"/>`;
        });
      }
      for (const [columnIndex, column] of ganttTable.entries()) {
        const width = columnIndex === ganttTable.length - 1 ? ganttPlotStart - position : ganttColumnWidth(column);
        const limit = max(4, floor((width - 12) / 7));
        const values = column.field === 'custom' ? ganttIndex(column.values, 'rowId') : undefined;
        const format = column.field === 'custom' ? column.format : undefined;
        const formatCell = format === 'percent' ? progress : format === 'date' ? dateFormatter(options) : format === 'number' ? numbers : String;
        const headingText = {fontWeight: 600 as const, ...style?.headerText};
        const headingCapacity = max(3, floor(limit * 12 / (headingText.fontSize ?? 12)));
        const headingAnchor = anchorFor(headingText.align);
        svg += axisText(textX(width, headingAnchor), headerMiddle + (headingText.fontSize ?? 12) / 3, column.heading, headingAnchor, 1, headingCapacity, 0, ink, false, headingText);
        rows.forEach(row => {
          const task = index?.get(row.id);
          const raw = values?.get(row.id)?.value;
          const value = column.field === 'custom' ? raw == null ? '—' : typeof raw === 'number' ? formatCell(raw) : raw
            : column.field === 'label' ? row.label
            : column.field === 'resource' ? grouped ? row.label : task?.resourceId ?? '—'
            : column.field === 'completed' ? task?.completed == null ? '—' : progress(task.completed)
            : task?.[column.field] == null ? '—' : dates(task[column.field]!);
          const rowText = rowStyles?.get(row.id)?.text;
          const textStyle = rowText ? {...style?.cellText, ...rowText} : style?.cellText;
          const anchor = anchorFor(textStyle?.align);
          const indent = column.field === 'label' && anchor === 'start' ? min((task?.depth ?? 0) * 10, width / 3) : 0;
          const fontSize = textStyle?.fontSize ?? 12;
          const capacity = max(3, floor((limit - ceil(indent / 7)) * 12 / fontSize));
          svg += axisText(textX(width, anchor, indent), row.y + fontSize / 3, value, anchor, min(lines, max(1, floor(step / (fontSize + 1)) - 1)), capacity, 0, muted, false, textStyle);
        });
        position += width;
        svg += gridPath(`data-gantt-column-divider="" d="M${num(position)},${num(headerTop)} V${num(ganttRowBottom)}"`);
      }
      svg += '</g>';
    } else if (yAxis?.visible !== false) {
      const labels = frame.yLabels ?? [];
      const step = max(1, ceil(labels.length / (yAxis?.labels?.layout && yAxis.labels.layout !== 'auto' ? 256 : max(1, floor(frame.height / (gantt ? 20 : 48))))));
      const taskDepths = gantt && !verticalGantt && frame.ganttRows?.groupBy !== 'resource'
        ? ganttIndex(frame.ganttTasks, 'id') : undefined;
      const lines = max(1, min(3, floor(frame.height / max(1, labels.length) / 13) - 1));
      const limit = yAxis?.title ? max(6, floor(family === 'vbp' ? (left - 34) / 6.5 : (left - 40) / 7)) : 14;
      const p = labelPolicy(yAxis, lines, limit);
      const mirrored = mirrorsBarLabels(family, axes);
      const mirrorPolicy = mirrored ? {...p, limit: min(p.limit, floor((inset.right - 18) / 7))} : p;
      labels.forEach((tick, i) => {
        if (i % step !== 0 && (i !== labels.length - 1 || i % step < step / 2)) return;
        if (family === 'vbp' && !custom?.axisLabel && tick.label.length > limit) {
          const edges = tick.label.split('–').map(Number);
          if (edges.length === 2 && edges.every(Number.isFinite)) {
            const range = edges.map(value => String(Number(value.toPrecision(4)))).join('–');
            svg += text(-12, tick.y + 4, axisLabelLines(range, limit, 1)[0]!, 'end', muted, false, tick.label);
            return;
          }
        }
        if (taskDepths) {
          const labelStart = -left + (yAxis?.title ? 32 : 8);
          const indent = min((taskDepths.get(tick.id)?.depth ?? 0) * 12, max(0, -labelStart - 55));
          const x = labelStart + indent;
          const policy = {...p, limit:min(p.limit, max(4, floor((-12 - x) / 7)))};
          svg += axisLabel('y', tick, i, x, tick.y + 4, tick.label, 'start', policy);
        } else svg += axisLabel(horizontal?'x':'y',tick,i,-12,tick.y+4,tick.label,'end',p);
        if (mirrored) svg += `<g data-mirrored-category="" aria-hidden="true">${axisLabel('x', tick, i, frame.width + 12, tick.y + 4, tick.label, 'start', mirrorPolicy, false, true)}</g>`;
      });
    }
    if (axes?.secondaryY?.visible !== false) for (const [i,t] of (frame.secondaryGrid ?? []).entries()) {const axis=axes?.secondaryY,p=labelPolicy(axis,2,14);svg += axisLabel('secondaryY',t,i,frame.width+12,t.y+4,secondaryTickLabel(t),'start',p,!(axis?.labels||axis?.numberFormat||options.formatting?.number));}
  }
  for (const reference of frame.references ?? []) if (reference.status === 'visible') {const style=referenceStyles.get(reference.id),dash=style?.dash==='solid'?'':` stroke-dasharray="${style?.dash==='dotted'?'2 3':'5 4'}"`;svg += `<path data-reference="${escapeXml(reference.id)}" d="${linePath(reference.line)}" stroke="${escapeXml(style?.color??muted)}"${style?.width!==undefined?` stroke-width="${num(style.width)}"`:''}${dash} fill="none"/>`;}
  for (const reference of frame.referenceBands ?? []) if (reference.status === 'visible') {
    const style = bandStyles.get(reference.id);
    svg += `<rect data-reference-band="${escapeXml(reference.id)}" ${rectBox(reference.box)} fill="${style?.color ?? muted}" fill-opacity="${style?.opacity ?? '.12'}">${style?.label ? `<title>${escapeXml(style.label)}</title>` : ''}</rect>`;
  }
  svg += `<g data-layer="marks" clip-path="url(#${id}-clip)"><g data-layer="geometry">`;
  for (const [i, band] of (frame.bulletBands ?? []).entries()) if (band.status === 'visible' && band.rect) { const b = band.rect; svg += `<rect data-bullet-band="${escapeXml(band.id)}" ${rectBox(b)} fill="${escapeXml(appearance?.bandColors?.[i % appearance.bandColors.length] ?? band.color)}" fill-opacity=".35"><title>${escapeXml(band.label)}</title></rect>`; }
  if (options.layout?.background !== false) for (const glyph of frame.pictorialGlyphs ?? []) svg += `<path ${path(glyph.backgroundCommands)} fill="${grid}"/>`;
  if (frame.ganttDependencies?.length) {
    const count = frame.ganttDependencies.length;
    if (frame.ganttDependencies.some(link => link.style)) {
      const byStyle = new Map<string, {paint: string; width: number; dash: string; paths: string[]}>();
      for (const link of frame.ganttDependencies) {
        const paint = escapeXml(link.style?.color ?? muted), width = link.style?.width ?? 1.5;
        const dash = link.style?.dash === 'dashed' ? ' stroke-dasharray="6 4"' : link.style?.dash === 'dotted' ? ' stroke-dasharray="2 4"' : '';
        const key = `${paint}:${width}:${dash}`;
        const group = byStyle.get(key);
        if (group) group.paths.push(pathData(link.commands));
        else byStyle.set(key, {paint, width, dash, paths: [pathData(link.commands)]});
      }
      const paths = Array.from(byStyle.values(), ({paths, paint, width, dash}) =>
        `<path d="${paths.join(' ')}" stroke="${paint}" stroke-width="${num(width)}"${dash}/>`).join('');
      svg += `<g data-gantt-dependencies="${count}" aria-hidden="true" pointer-events="none" fill="none" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
    } else {
      const routes = frame.ganttDependencies.map(link => pathData(link.commands)).join(' ');
      svg += `<path data-gantt-dependencies="${count}" aria-hidden="true" pointer-events="none" d="${routes}" fill="none" stroke="${muted}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
  for (const s of frame.series) {
    const paint = escapeXml(color(s.id, s.color)), fillPaint = patternPaints.get(s.id) ?? paint, style = styles.get(s.id), dash = style?.dash === 'dashed' ? ' stroke-dasharray="6 4"' : style?.dash === 'dotted' ? ' stroke-dasharray="2 4"' : ''; svg += `<g data-series="${escapeXml(s.id)}"${dash}>`;
    const bar = (b: PlanBar): string => {
      const ganttStyle = b.pointId === undefined ? undefined : ganttStyles?.get(b.pointId);
      if (b.pointId !== undefined && (ganttStyle || ganttBarRadius !== undefined)) {
        const fill = ganttStyle ? ganttPaint(escapeXml(ganttStyle.color ?? color(s.id, s.color)), ganttStyle.pattern) : fillPaint;
        const radius = ganttBarRadius ?? 2;
        return `<rect data-gantt-task-bar="${escapeXml(b.pointId)}"${observation(s.id, b.pointId)} ${rectBox(b)} rx="${num(min(radius, b.width / 2))}" ry="${num(min(radius, b.height / 2))}" fill="${fill}"/>`;
      }
      const pointPaint = observationColor(s.id, b.pointId);
      const tone = pointPaint ?? (b.direction ? escapeXml(b.direction === 'rising' ? appearance?.risingColor ?? '#23865d' : appearance?.fallingColor ?? '#c14a5a') : paint);
      const radius = (family === 'bar' || family === 'column') && appearance?.barCornerRadius
        ? min(appearance.barCornerRadius, b.width / 2, b.height / 2) : 0;
      return `<rect${observation(s.id, b.pointId)} ${rectBox(b)}${radius ? ` rx="${num(radius)}"` : ''} fill="${b.hollow ? 'none' : pointPaint ?? (b.direction ? tone : fillPaint)}"${b.direction ? ` stroke="${tone}" stroke-width="1"` : ''}/>`;
    };
    const single = bySeries.get(s.id) ?? [];
    const exact = single.length === 1 ? observation(s.id, single[0]!.id.pointId) : '';
    if (s.areaCommands) svg += `<path ${path(s.areaCommands)} fill="${fillPaint}" fill-opacity="${num(style?.fillOpacity ?? .2)}" stroke="none"/>`;
    const linePattern = family === 'line' || family === 'spline'
      ? ` data-forced-series="${(legendIndices.get(s.id) ?? 0) % 4}"` : '';
    const bars = s.bars ?? [];
    const denseGantt = gantt && resources && bars.length >= 256;
    const front = denseGantt ? bars.at(-1) : undefined;
    const frontStyle = front?.pointId === undefined ? undefined : ganttStyles?.get(front.pointId);
    const frontColor = frontStyle?.color ?? paint;
    const coincidentFills = front && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(frontColor) && bars.every(b =>
      b.x === front.x && b.y === front.y && b.width === front.width && b.height === front.height &&
      !!(b.pointId !== undefined && ganttStyles?.has(b.pointId)) === !!frontStyle);
    const batch = denseGantt && !coincidentFills &&
      disjointGanttBars(bars, verticalGantt, frame.viewport?.reversed.x);
    const raster = batch && bars.length >= 2048 &&
      paintDenseGantt?.(bars, s.commands, ganttStyles, color(s.id, s.color), style?.pattern, ganttBarRadius);
    if (gantt && s.commands && !raster) {
      const outline = coincidentFills ? coincidentGanttOutline(s.commands, bars.length) : s.commands;
      svg += `<path data-gantt-background="" ${path(outline)} fill="${fillPaint}" fill-opacity=".12" stroke="${paint}" stroke-width="1" stroke-opacity=".7"/>`;
    } else if (!gantt && s.commands) svg += `<path${linePattern}${exact} ${path(s.commands)} fill="${s.fill ? fillPaint : 'none'}" fill-opacity="${s.fill && style?.fillOpacity !== undefined ? num(style.fillOpacity) : s.fill && ['sankey', 'dependencywheel', 'chord', 'arcdiagram'].includes(family) ? '.4' : '1'}" stroke="${waterfall ? appearance?.waterfall?.connectorColor ?? paint : paint}" stroke-width="${num(appearance?.lineWidth ?? 2.25)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const denseFlags = family === 'flags' && bars.length * 8 > frame.width;
    if (coincidentFills) {
      // Only the last opaque fill is visible when every rectangle has the
      // same geometry. Retain the full frame for focus, hit tests and export.
      svg += `<g data-gantt-occluded-count="${bars.length - 1}">${bar(front)}</g>`;
    } else if (raster) {
      svg += `<foreignObject data-nc-gantt-raster="" data-gantt-bar-count="${bars.length}" x="0" y="0" width="${num(frame.width)}" height="${num(frame.height)}" aria-hidden="true" pointer-events="none"/>`;
    } else if (batch) {
      // Interaction still uses Core regions and stable task IDs. Keep regular
      // rectangles for export, small plots, and rows with overlapping paint.
      const byFill = new Map<string, string[]>();
      for (const b of bars) {
        if (b.width <= 0 || b.height <= 0) continue;
        const override = b.pointId === undefined ? undefined : ganttStyles?.get(b.pointId);
        const fill = override ? ganttPaint(override.color === undefined ? paint : escapeXml(override.color), override.pattern) : fillPaint;
        let paths = byFill.get(fill);
        if (!paths) byFill.set(fill, paths = []);
        paths.push(ganttBarPath(b, ganttBarRadius ?? (override ? 2 : 0)));
      }
      for (const [fill, paths] of byFill)
        svg += `<path data-gantt-bar-count="${paths.length}" d="${paths.join(' ')}" fill="${fill}"/>`;
    } else for (const b of bars) {
      if (denseFlags) {
        svg += `<circle${observation(s.id, b.pointId)} ${circleGeometry(b.x + b.width / 2, b.y + b.height / 2, 1.5)} fill="${paint}"/>`;
      } else svg += bar(b);
    }
    for (const part of s.parts ?? []) {
      const dash = componentDash(family, part.key) ?? (part.dash === 'dashed' ? '5 3' : part.dash === 'dotted' ? '2 3' : '');
      if (part.commands) svg += `<path data-part="${escapeXml(part.key)}" ${path(part.commands)} fill="${part.fill ? paint : 'none'}"${part.fill ? ` fill-opacity="${num(part.opacity ?? .15)}"` : ''} stroke="${part.fill ? 'none' : paint}" stroke-width="${num(appearance?.lineWidth ?? 1.8)}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`; for (const b of part.bars ?? []) svg += bar(b); }
    for (const c of s.circles ?? []) {
      const attributes = observation(s.id, c.pointId);
      const fill = observationColor(s.id, c.pointId) ?? fillPaint;
      svg += family === 'scatter' && style
        ? markerElement(style.marker, c.cx, c.cy, style.markerRadius ?? c.radius, markerPaint(style, fill) + attributes)
        : `<circle${attributes} ${circleGeometry(c.cx, c.cy, c.radius)} fill="${fill}"${family === 'venn' ? ` fill-opacity=".18" stroke="${paint}" stroke-width="1.5"` : ''}/>`;
    }
    for (const fill of s.pictorialFills ?? []) svg += `<path${observation(s.id, fill.pointId)} ${path(fill.commands)} fill="${paint}"/>`;
    if (s.textGlyphs?.length) {
      const glyphPaint = textColorOnSurface(paint, background, dark);
      for (const glyph of s.textGlyphs) svg += `<text${observation(s.id, glyph.pointId)} x="0" y="0" transform="translate(${num(glyph.center.x)},${num(glyph.center.y)}) rotate(${num(glyph.rotation)})" text-anchor="middle" dominant-baseline="central" font-size="${num(glyph.fontSize)}" fill="${glyphPaint}">${escapeXml(glyph.text)}</text>`;
    }
    const smoothCells = heatmapPaint && s.id === 'cells' && s.cells?.length;
    if (smoothCells) svg += `<g opacity="${num(frame.heatmapLayout!.opacity)}">`;
    for (const cell of s.cells ?? []) {
      const shape = cell.geometry;
      const opacity = smoothCells ? '' : ` opacity="${num(cell.opacity)}"`;
      const attributes = `fill="${escapeXml(cell.color)}"${opacity}${observation(s.id, cell.pointId)}`;
      svg += shape.type === 'circle' ? `<circle ${circleGeometry(shape.cx, shape.cy, shape.radius)} ${attributes}/>` : `<polygon points="${shape.vertices.map(v => num(v.x) + ',' + num(v.y)).join(' ')}" ${attributes}/>`;
    }
    if (smoothCells) svg += heatmapPaint + '</g>';
    if (s.nodeCommands) svg += `<path${gantt ? ' data-gantt-milestones=""' : ''} ${path(s.nodeCommands)} fill="${paint}"/>`;
    svg += '</g>';
  }
  if (upperGanttBands) svg += `<g data-layer="gantt-row-bands-above" pointer-events="none">${upperGanttBands}</g>`;
  for (const target of frame.bulletTargets ?? []) if (target.status === 'visible' && target.line) svg += `<path data-bullet-target="${escapeXml(pointKey(target.id))}" d="${linePath(target.line)}" stroke="${ink}" stroke-width="3"><title>${escapeXml(displayNumber(target.value))}</title></path>`;
  const markers = appearance?.markers !== false && ['line', 'spline', 'area', 'areaspline', 'radar', 'mixed'].includes(family) && frame.observations.length <= 1000;
  const mixedMarkerSeries = markers && family === 'mixed'
    ? new Set(frame.mixedRanges ? frame.mixedRanges.series.filter(series => series.type === 'line').map(series => series.id)
      : frame.series.filter(series => series.commands && !series.bars).map(series => series.id))
    : undefined;
  const chosen = new Set(selection.map(pointKey));
  const hasValueAnnotations = frame.annotations?.some(annotation => annotation.role === 'value') === true;
  const barLabels = new Map<string, PlanBar>();
  const ganttOnlyLabels = gantt && !appearance?.dataLabels && !active && !selection.length;
  const intervalLabels = rangeIntervals && (appearance?.dataLabels || active || selection.length ||
    options.gantt?.labels?.some(label => label.placement === 'inside'))
    ? ganttOnlyLabels ? intervalLabelBounds(frame, 8, 15) : intervalLabelBounds(frame) : undefined;
  if ((intervalOverlay || family === 'bar') && appearance?.dataLabels) {
    for (const series of frame.series) for (const bar of series.bars ?? []) {
      if (bar.pointId !== undefined) barLabels.set(pointKey({seriesId: series.id, pointId: bar.pointId}), bar);
    }
  }
  const emphasisBars = active || selection.length
    ? new Map(frame.series.filter(series => series.bars).map(series => [series.id, observationBars(series.bars)]))
    : undefined;
  const emphasisCircles = active || selection.length
    ? new Map(frame.series.filter(series => series.circles).map(series => [series.id, observationCircles(series.circles)]))
    : undefined;
  const emphasisDetail = active || selection.length ? observationDetails(frame) : undefined;
  let uncutLabels = '';
  const ganttLabels = gantt ? ganttIndex(options.gantt?.labels, 'taskId') : undefined;
  const firstObservation = frame.observations[0];
  const coincidentGanttLabels = resources && ganttLabels && firstObservation && frame.observations.length >= 256 &&
    !custom?.dataLabel && !frame.annotations?.length && !options.annotations?.length &&
    (!appearance?.dataLabelLayout || appearance.dataLabelLayout === 'auto') && frame.observations.every(point => {
      const label = ganttLabels.get(point.id.pointId);
      return point.x === firstObservation.x && point.y === firstObservation.y && label?.placement === 'inside' && !label.symbol;
    });
  let coincidentLabelPainted = false;
  if (markers || selection.length || active || appearance?.dataLabels || ganttLabels) for (const [i, o] of frame.observations.entries()) {
    const ganttLabel = ganttLabels?.get(o.id.pointId);
    const bar = intervalLabels?.get(o.id.seriesId)?.get(o.id.pointId) ?? emphasisBars?.get(o.id.seriesId)?.get(o.id.pointId);
    if (ganttOnlyLabels && (!ganttLabel || (ganttLabel.placement === 'inside' && !bar))) continue;
    const key = pointKey(o.id), emphasized = chosen.has(key) || samePoint(active, o.id);
    const paint = escapeXml(colorsByPoint.get(key) ?? color(o.id.seriesId, o.color));
    const detail = emphasized ? emphasisDetail?.(o) : undefined;
    const circle = emphasized ? emphasisCircles?.get(o.id.seriesId)?.get(o.id.pointId) : undefined;
    const style = styles.get(o.id.seriesId);
    const selectedShape = emphasized && (family === 'scatter' && circle && style
      ? markerFocusShape(circle.cx, circle.cy, style.markerRadius ?? circle.radius, style.marker)
      : observationShape(o, bar, circle));
    if (detail?.type === 'range') {
      const {top, bottom} = detail;
      for (const y of top === bottom ? [top] : [top, bottom]) {
        svg += `<circle data-observation="${i}" ${circleGeometry(o.x, y, 5)} fill="${background}" stroke="${paint}" stroke-width="2.5"/>`;
      }
    } else if (detail?.type === 'stroke') {
      if (detail.commands.length) {
        const d = pathData(detail.commands);
        svg += `<path d="${d}" fill="none" stroke="${background}" stroke-width="5"/><path data-observation="${i}" d="${d}" fill="none" stroke="${paint}" stroke-width="2.5" stroke-linecap="round"/>`;
      }
      if (detail.filled?.length) svg += `<path d="${pathData(detail.filled)}" fill="${paint}" stroke="${background}" stroke-width="1.5" paint-order="stroke"/>`;
      for (const circle of detail.circles ?? []) {
        svg += `<circle data-observation="${i}" ${circleGeometry(circle.cx, circle.cy, circle.radius)} fill="${background}" stroke="${paint}" stroke-width="2.5"/>`;
      }
    } else if (selectedShape) {
      const attrs = Object.entries(selectedShape.attributes).map(([key,value]) => key + '="' + String(value) + '"').join(' ');
      svg += `<${selectedShape.tag} data-observation="${i}" ${attrs} fill="none" stroke="${ink}" stroke-width="2.5"/>`;
    } else if (emphasized && family === 'gauge') {
      const commands = frame.series.find(s => s.id === o.id.seriesId)?.commands;
      if (commands) svg += `<path d="${pathData(commands)}" fill="none" stroke="${paint}" stroke-width="2.5"/>`;
    } else if ((markers && (!mixedMarkerSeries || mixedMarkerSeries.has(o.id.seriesId))) || emphasized) {
      const attributes = emphasized ? `fill="${o.heatmap ? 'none' : background}" stroke="${o.heatmap ? ink : paint}" stroke-width="2.5"` : markerPaint(style, paint, paint);
      svg += markerElement(style?.marker, o.x, o.y, emphasized ? 6 : style?.markerRadius ?? appearance?.markerRadius ?? 3, `data-observation="${i}" ${attributes}`);
    }
    if (ganttLabel && o.gantt) {
      const fullText = ganttLabel.text ?? o.gantt.label;
      const chars = Array.from(fullText);
      const value = chars.length > 28 ? chars.slice(0, 27).join('') + '…' : fullText;
      const symbol = ganttLabel.symbol;
      const halfWidth = Array.from(value).length * 3.5 + (symbol ? 10 : 4);
      const inside = ganttLabel.placement === 'inside';
      if (inside && (!bar || bar.height < 15 || bar.width < halfWidth * 2)) continue;
      if (coincidentGanttLabels && /[\p{L}\p{N}]/u.test(value)) {
        // All labels share one anchor. In automatic layout, the first visible
        // one wins, with no neighboring anchors competing for the same space.
        if (coincidentLabelPainted) continue;
        coincidentLabelPainted = true;
      }
      const x = inside && bar ? bar.x + bar.width / 2 : max(-left + halfWidth, min(frame.width + inset.right - halfWidth, o.x));
      const y = inside && bar ? bar.y + bar.height / 2 + 4 : max(-top + 13, min(frame.height + 13, o.y - 13));
      const iconX = value ? x - halfWidth + 4 : x;
      const labelInk = inside ? tileText(ganttStyles?.get(o.id.pointId)?.color ?? color(o.id.seriesId, o.color)) : ink;
      const iconPaint = inside ? labelInk : paint;
      const paths = {diamond: 'M0,-5 L5,0 L0,5 L-5,0Z', check: 'M-4,0 L-1,4 L5,-4', flag: 'M-4,5 V-5 H5 L2,-1 H-4'};
      const icon = !symbol ? '' : symbol === 'circle' ? `<circle cx="${iconX}" cy="${y - 4}" r="4" fill="${iconPaint}"/>`
        : `<path d="${paths[symbol]}" transform="translate(${iconX} ${y - 4})" fill="${symbol === 'diamond' ? iconPaint : 'none'}" stroke="${iconPaint}" stroke-width="2"/>`;
      const markup = `<g data-label="" data-gantt-task-label="${escapeXml(o.id.pointId)}" pointer-events="none">${icon}${value ? dataLabel(value, i, x + (symbol ? 6 : 0), y, labelInk, !inside, true, {observation: o}) : ''}</g>`;
      if (inside) svg += markup;
      else uncutLabels += markup;
    } else if (appearance?.dataLabels && !timeline && !o.gantt?.milestone && !hasValueAnnotations && i % labelStep === 0 && !(family === 'treemap' && o.subtotal)) {
      const cell = cellPaints.get(key);
      const value = o.interval?.type === 'time' ? formatTimeDuration(options, o.interval.duration)
        : (o.valueAxis === 'secondary' ? secondaryValue : primaryValue)(o.value);
      const fill = cell ? tileText(cell.color, cell.opacity) : family === 'treemap' ? tileText(paint) : muted;
      if (intervalOverlay) {
        const progress = barLabels.get(key);
        const bar = intervalLabels ? intervalLabels.get(o.id.seriesId)?.get(o.id.pointId) : progress;
        const textWidth = Array.from(value).length * 7 + 10;
        const interval = rangeIntervals && o.interval && o.interval.duration > 0;
        const labelLeft = o.x - textWidth / 2, labelRight = o.x + textWidth / 2;
        const inside = bar && bar.height >= 20 && labelLeft >= bar.x && labelRight <= bar.x + bar.width;
        if ((flame || interval) && !inside) continue;
        const y = inside ? bar.y + bar.height / 2 + 4 :
          max(-top + 13, min(frame.height + 14, min(o.y, bar?.y ?? o.y) - 8));
        const x = max(-left + textWidth / 2, min(frame.width + inset.right - textWidth / 2, o.x));
        const onFill = progress && labelLeft >= progress.x && labelRight <= progress.x + progress.width;
        const spansFillEdge = interval && progress && !onFill &&
          labelLeft < progress.x + progress.width && labelRight > progress.x;
        const fill = inside ? interval && !onFill ? ink : tileText(paint) : muted;
        uncutLabels += `<g data-label="" pointer-events="none">${dataLabel(value, i, x, y, fill, !inside || !!spansFillEdge, true, {observation: o})}</g>`;
      } else {
        const horizontalBar = family === 'bar' ? barLabels.get(key) : undefined;
        const label = dataLabel(value, i, o.x, o.y + (cell ? 4 : -12), fill, !cell && family !== 'treemap', true, {observation: o},
          horizontalBar ? {geometry: horizontalBar, paint} : undefined);
        if (horizontalBar) uncutLabels += `<g data-label="" data-bar-label="${i}" pointer-events="none">${label}</g>`;
        else svg += `<g data-label="">${label}</g>`;
      }
    }
  }
  // Core owns sign-separated totals and their anchors. Give explicitly requested
  // totals collision priority over segment labels; otherwise pruning can hide all totals.
  const annotations=appearance?.stackLabels?[...(frame.annotations??[]).filter(a=>a.stackTotal),...(frame.annotations??[]).filter(a=>!a.stackTotal)]:frame.annotations??[];
  let forcedValueLabels = 0;
  for (const [i,a] of annotations.entries()) if ((a.stackTotal?(appearance?.stackLabels??appearance?.dataLabels):(a.role === 'label' || appearance?.dataLabels || family === 'gauge')) &&
    (!a.box || a.box.width >= (family === 'heatmap' && a.role === 'value' ? a.text.length * 6.5 + 2 : 48) && a.box.height >= (timeline ? 18 : 20))) {
    if (timeline && !appearance?.dataLabels || family === 'flags' && a.text === '•' && frame.observations.length * 8 > frame.width) continue;
    if (dataLabelLayout !== 'auto' && a.role === 'value' && forcedValueLabels++ >= labelLimit) continue;
    const s = ['treemap', 'sunburst', 'funnel', 'pyramid', 'item', 'pictorial', 'packedbubble'].includes(family) && a.box ? frame.series[seriesIndices.get(a.box!.seriesId) ?? -1] : undefined;
    const cell = a.box && annotationPaints.get(JSON.stringify([a.box.seriesId, a.x, a.y]));
    const markup = dataLabel(a.text, i, a.x, a.y, cell ? tileText(cell.color, cell.opacity) : s ? tileText(color(s.id, s.color)) : muted,
      !cell && !s, a.role === 'value', {annotation: a});
    const label = `<g data-label=""${a.stackTotal?` data-stack-total="${num(a.stackTotal.value)}"${appearance?.stackLabels?' data-label-priority="stack"':''}`:''}>${markup}</g>`;
    if (a.stackTotal) uncutLabels += label;
    else svg += label;
  }
  svg += '</g></g>';
  if (ganttPatternDefs) svg += `<defs>${ganttPatternDefs}</defs>`;
  svg += uncutLabels;
  for (const band of frame.referenceBands ?? []) if (band.status === 'visible') {
    const label = bandStyles.get(band.id)?.label, box = band.box;
    if (label && box.width >= 40 && box.height >= 20) {
      const displayed = axisLabelLines(label, max(3, floor((box.width - 12) / 7)), 1)[0]!;
      svg += text(box.x + box.width / 2, box.y + 15, displayed, 'middle', ink, true, label);
    }
  }
  for (const reference of frame.references ?? []) if (reference.status === 'visible' && referenceLabels.has(reference.id)) {
    const label=referenceLabels.get(reference.id)!,length=Array.from(label).length,paint=referenceStyles.get(reference.id)?.color??muted;
    let x=max(8,min(frame.width-8,reference.line.x2)),anchor='end';
    if(reference.line.x1===reference.line.x2&&length*8>x-8){
      const rightX=max(8,min(frame.width-8,reference.line.x2+8));
      if(frame.width-8-rightX>x-8){x=rightX;anchor='start';}
    }
    const available=anchor==='start'?frame.width-8-x:x-8,limit=max(4,floor(available/8));
    if(length>limit)svg+=`<g data-reference-label="${escapeXml(reference.id)}" clip-path="url(#${id}-clip)">${axisText(x,max(24,min(frame.height-12,reference.line.y2-6)),label,anchor,2,limit,0,paint,true)}</g>`;
    else svg+=text(x,max(12,reference.line.y2-6),label,anchor,paint,true);
  }
  for (const a of options.annotations ?? []) { const index = observationIndices().get(pointKey(a.point)), o = index === undefined ? undefined : frame.observations[index]; if (o) svg += `<g data-annotation="${escapeXml(a.id)}">${text(o.x + (a.dx ?? 0), o.y + (a.dy ?? -20), a.text)}</g>`; }
  const axisTitle = (label: string, length: number, style: ChartTextStyle | undefined, fill: string, transform: string) => {
    const x = style?.align === 'left' ? 0 : style?.align === 'right' ? length : length / 2;
    const anchor = physicalAnchor(style?.align === 'left' ? 'start' : style?.align === 'right' ? 'end' : 'middle');
    return `<text x="${num(x)}" transform="${transform}" text-anchor="${anchor}" direction="${direction}" fill="${style?.color ?? fill}" font-size="${style?.fontSize ?? 12}" font-weight="${style?.fontWeight ?? 400}">${escapeXml(label)}</text>`;
  };
  if (xAxis?.visible !== false && xAxis?.title) {
    if (!xAxis.titleStyle) svg += text(frame.width / 2, frame.height + 48, xAxis.title);
    else {
      const y = frame.height + 48 + max(0, (xAxis.titleStyle.fontSize ?? 12) - 12);
      svg += axisTitle(xAxis.title, frame.width, xAxis.titleStyle, muted, `translate(0 ${num(y)})`);
    }
  }
  // The rotated system font ascends up to13px in Firefox; retain an outer gap.
  if (yAxis?.visible !== false && yAxis?.title) {
    const x = 16 - left + max(0, (yAxis.titleStyle?.fontSize ?? 12) - 12);
    if (!yAxis.titleStyle) svg += `<text x="${num(x)}" y="${num(frame.height / 2)}" transform="rotate(-90,${num(x)},${num(frame.height / 2)})" text-anchor="middle" fill="${ink}" font-size="12">${escapeXml(yAxis.title)}</text>`;
    else svg += axisTitle(yAxis.title, frame.height, yAxis.titleStyle, ink, `translate(${num(x)} ${num(frame.height)}) rotate(-90)`);
  }
  const secondaryAxis = axes?.secondaryY;
  if (frame.secondaryGrid?.length && secondaryAxis?.visible !== false && secondaryAxis?.title) {
    const x = frame.width + inset.right - 12;
    svg += axisTitle(secondaryAxis.title, frame.height, secondaryAxis.titleStyle, ink, `translate(${num(x)} 0) rotate(90)`);
  }
  if (frame.colorAxis) {
    const axis = frame.colorAxis, y = frame.height + inset.bottom - 42, w = max(32, min(260, frame.width)), x = (frame.width - w) / 2;
    if (axis.type === 'continuous' && axis.domain) {
      svg += `<defs><linearGradient id="${id}-colors">${axis.stops.map(stop => `<stop offset="${num(stop.at * 100)}%" stop-color="${escapeXml(stop.color)}"/>`).join('')}</linearGradient></defs><rect data-color-axis="continuous" x="${num(x)}" y="${num(y)}" width="${num(w)}" height="9" rx="2" fill="url(#${id}-colors)"/>${text(x, y + 25, displayNumber(axis.domain[0]), 'start')}${text(x + w, y + 25, displayNumber(axis.domain[1]), 'end')}`;
    } else if (axis.type === 'classes') {
      const shown = axis.classes.slice(0, 6), columns = min(frame.width < 280 ? 2 : 3, shown.length), slot = frame.width / max(1, columns), labelLength = max(1, floor((slot - 20) / 8));
      svg += `<g data-color-axis="classes"><title>${escapeXml(axis.classes.map(item => item.label).join(', '))}</title>`;
      shown.forEach((item, i) => { const xx = i % columns * slot, yy = (family === 'tilemap' ? frame.height + 22 : y - (columns === 2 ? 20 : 0)) + floor(i / columns) * 20; svg += `<g><title>${escapeXml(item.label)}</title><rect x="${num(xx)}" y="${num(yy - 9)}" width="11" height="11" fill="${escapeXml(item.color)}"/>${text(xx + 17, yy, axisLabelLines(item.label, labelLength, 1)[0] ?? '', 'start')}</g>`; });
      svg += '</g>';
    }
  }
  return svg + '</g></svg>';
}
