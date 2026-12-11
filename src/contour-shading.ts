import type {PlanFrame, PlanHeatmapBand, PlanHeatmapSummary} from '@neural-charts/core';
import {heatmapInterpolation} from './heatmap-interpolation.js';
import {hexChannels} from './text-contrast.js';

type AxisPoint = readonly [value:number, pixel:number];

function projector(ticks: readonly AxisPoint[]) {
  const first = ticks[0], last = ticks.at(-1);
  if (!first || !last || first[0] === last[0]) return;
  const slope = (last[1] - first[1]) / (last[0] - first[0]);
  return (value:number) => first[1] + (value - first[0]) * slope;
}

function sampleBands(centers: readonly number[]): readonly PlanHeatmapBand[] {
  const order = centers.map((pixel,index) => ({pixel,index})).sort((a,b) => a.pixel - b.pixel);
  return order.map(({pixel,index},rank) => ({
    id:String(index), index,
    from:rank === 0 ? pixel : (pixel + order[rank - 1]!.pixel) / 2,
    to:rank === order.length - 1 ? pixel : (pixel + order[rank + 1]!.pixel) / 2,
  })).sort((a,b) => a.index - b.index);
}

/** Project the original scalar grid, independently of the visible isoline geometry. */
export function contourShading(frame:PlanFrame,id:string):string {
  const contour = frame.contour;
  if (!contour || contour.knownSamples < 2) return '';
  const x = projector((frame.labels ?? []).flatMap(tick => tick.type === 'number' && typeof tick.value === 'number' ? [[tick.value,tick.x] as const] : []));
  const y = projector((frame.grid ?? []).flatMap(tick => tick.type === 'number' && typeof tick.value === 'number' ? [[tick.value,tick.y] as const] : []));
  if (!x || !y) return '';
  const palette = new Map(frame.legend.map(level => [level.id,level.color]));
  const levels = contour.levels.map(level => ({...level,rgb:hexChannels(palette.get(level.id) ?? '#4774b3')}));
  const colorAt = (value:number) => {
    const upper = levels.findIndex(level => level.value >= value);
    const high = levels[upper < 0 ? levels.length - 1 : upper]!;
    const low = upper > 0 ? levels[upper - 1]! : high;
    const t = high === low ? 0 : (value - low.value) / (high.value - low.value);
    return '#' + low.rgb.map((channel,index) =>
      Math.round(channel + (high.rgb[index]! - channel) * t).toString(16).padStart(2,'0')).join('');
  };
  const xCenters = contour.samples.slice(0,contour.columns).map(sample => x(sample.x));
  const yCenters = Array.from({length:contour.rows},(_,i) => y(contour.samples[i * contour.columns]!.y));
  const minimum = levels[0]!.value, maximum = levels.at(-1)!.value;
  const cells:PlanHeatmapSummary[] = contour.samples.flatMap(({id,value},index) => {
    if (value === null) return [];
    const row = Math.floor(index / contour.columns), column = index % contour.columns;
    const ratio = maximum === minimum ? 0 : Math.max(0,Math.min(1,(value - minimum) / (maximum - minimum)));
    return [{
      id,value,row,column,rowId:String(row),columnId:String(column),rowLabel:'',columnLabel:'',painted:true,
      color:{type:'continuous',color:colorAt(value),value,ratio,clamped:value < minimum || value > maximum},
    }];
  });
  const paint = heatmapInterpolation({
    width:frame.width,height:frame.height,heatmapData:cells,
    heatmapLayout:{
      status:'ready',rowCount:contour.rows,columnCount:contour.columns,
      sourceCount:contour.samples.length,knownCount:cells.length,missingCount:contour.samples.length - cells.length,
      absentCount:0,paintedCellCount:cells.length,gapRatio:0,opacity:1,
      columns:sampleBands(xCenters),rows:sampleBands(yCenters),
    },
  },id,{x:xCenters,y:yCenters});
  return paint ? `<g data-contour-shading="" opacity=".38" pointer-events="none">${paint}</g>` : '';
}
