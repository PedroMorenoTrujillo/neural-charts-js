import type { ChartType } from './types.js';
import { isFinancialFamily } from './financial-family.js';

const gaps = ['groupGap', 'barGap', 'maxBarWidth'] as const;
/** Transport of approved presentation fields into the public Core seam, not geometry. */
export const rootLayoutKeys = Object.freeze({
  column: [...gaps, 'orientation'], scatter: ['connectPoints', 'jitter'], lollipop: [...gaps, 'markerRadius'], dumbbell: [...gaps, 'markerRadius'],
  columnpyramid: [...gaps, 'markerRadius'], columnrange: [...gaps, 'orientation'], arearange: gaps, areasplinerange: gaps,
  boxplot: [...gaps, 'whiskerWidth', 'capWidth'], errorbar: [...gaps, 'whiskerWidth', 'capWidth'],
  mixed: [...gaps, 'capWidth'], waterfall: ['groupGap', 'maxBarWidth'],
  violin: ['bandwidth', 'resolution', 'normalization', 'gapRatio'], flame: ['rowPadding', 'reversed'],
  regression: ['regressionDegree', 'regressionDegrees'],
  dendrogram: ['orientation', 'linkShape'], parallel: ['coordinates'], windrose: ['stacking', 'gapRatio'],
  radialbar: ['gapRatio', 'innerRadiusRatio'], heatmap: ['gapRatio', 'opacity', 'raster'],
  venn: ['padding'], wordcloud: ['minFontSize', 'maxFontSize', 'padding', 'rotations', 'seed', 'maxWords'],
  tilemap: ['tileShape', 'pointPadding', 'opacity'], dependencywheel: ['startAngle', 'nodePadding', 'nodeWidth'],
  chord: ['startAngle', 'nodePadding', 'nodeWidth'], arcdiagram: ['reversed', 'nodeRadius', 'linkWidth'],
  bullet: ['orientation', 'pointPadding', 'bands'], variwide: ['pointPadding'],
  xrange: ['grouping', 'rowPadding'], timeline: ['labelPosition', 'labelMaxWidth', 'markerRadius'],
  sankey: ['orientation', 'nodeWidth', 'nodePadding'], networkgraph: ['networkIterations'], packedbubble: ['splitSeries'],
  variablepie: ['minRadiusRatio', 'radiusScale'], item: ['columns'], histogram: ['binCount','sampleSeries'],
  bellcurve: ['intervals', 'standardDeviations','sampleSeries'], funnel: ['neckWidth', 'neckHeight', 'reversed'],
  pyramid: ['reversed'], donut: ['holeRatio'], gauge: ['preset'], polar: ['radiusScale'],
  radar: ['polarGrid', 'gapRatio', 'polarBubbleRadii'],
  stellar: ['stellarLayout'],
} as const satisfies Partial<Record<ChartType, readonly string[]>>);

const geometryKeys=['candleWidth','maxCandleWidth','candleWidthBy'] as const;
export const layoutKeysFor = (type: ChartType): readonly string[] => isFinancialFamily(type)
  ? ['parameters',...(['candlestick','hollowcandlestick','heikinashi','renko'].includes(type)?geometryKeys:[]),
    ...(['candlestick','hollowcandlestick','ohlc','hlc'].includes(type)?['financialOverlays']:[])]
  : rootLayoutKeys[type as keyof typeof rootLayoutKeys] ?? [];
const stacking = ['stacking'];
const angles = ['startAngle', 'endAngle'];
const transposed = ['orientation'];
export const supportsTransposition = (family: string) =>
  family === 'line' || family === 'spline' || family === 'area' || family === 'areaspline' ||
  family === 'arearange' || family === 'areasplinerange' || family === 'mixed';
/** Layout keys translated into nested planner options instead of forwarded to the spec. */
const translatedKeys: Partial<Record<ChartType, readonly string[]>> = {
  column: [...stacking, 'stackGroups', 'centerGap', 'columnPlacement'], line: transposed, spline: transposed,
  area: [...stacking, ...transposed], areaspline: [...stacking, ...transposed],
  arearange: transposed, areasplinerange: transposed, mixed: [...stacking, ...transposed, 'columnPlacement'],
  pie: angles, donut: angles, gauge: [...angles, 'style', 'tickCount', 'gaugeReadings'],
  pictorial: [...stacking, 'shape', 'gap', 'background'], contour: ['levels', 'segmentBudget'],
};
export const translatedLayoutKeysFor = (type: ChartType): readonly string[] => translatedKeys[type] ?? [];
export const allLayoutKeys = Object.freeze([...new Set([...Object.values(rootLayoutKeys).flat(), ...Object.values(translatedKeys).flat(), 'parameters', 'financialOverlays', ...geometryKeys])]);
