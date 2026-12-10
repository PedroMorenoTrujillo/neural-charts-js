import {invalid} from './planning.js';
import type {ChartData, ChartPointId, ChartResult} from './types.js';

export type ChartPackedBubbleData = Extract<ChartData, {type:'packedbubble'}>;
export interface ChartPackedBubbleTransfer {
  readonly id: ChartPointId;
  readonly toSeriesId: string;
}
export interface ChartPackedBubbleTransferResult {
  readonly data: ChartPackedBubbleData;
  readonly from: ChartPointId;
  readonly to: ChartPointId;
}
const isList = (value:unknown):boolean => Array.isArray(value);

/** Reassigns a bubble without changing its point ID or measurement. */
export function transferPackedBubblePoint(
  data: ChartPackedBubbleData,
  transfer: ChartPackedBubbleTransfer,
): ChartResult<ChartPackedBubbleTransferResult> {
  if (data?.type !== 'packedbubble' || !isList(data.series)) return invalid('PACKED_BUBBLE_DATA_REQUIRED','data');
  const {id,toSeriesId} = transfer ?? {};
  const source = data.series.find(series => series.id === id?.seriesId);
  const target = data.series.find(series => series.id === toSeriesId);
  if (!source || !target || !isList(source.data) || !isList(target.data)) return invalid('UNKNOWN_PACKED_BUBBLE_GROUP','transfer');
  if (source === target) return invalid('SAME_PACKED_BUBBLE_GROUP','transfer.toSeriesId');
  const point = source.data.find(entry => entry.id === id?.pointId);
  if (!point) return invalid('UNKNOWN_PACKED_BUBBLE_POINT','transfer.id');
  if (target.data.some(entry => entry.id === point.id)) return invalid('DUPLICATE_PACKED_BUBBLE_POINT','transfer.toSeriesId');
  const series = data.series.map(entry => entry === source ? {...entry,data:entry.data.filter(item => item !== point)}
    : entry === target ? {...entry,data:[...entry.data,point]} : entry);
  return {status:'ok',value:{data:{...data,series},from:{seriesId:source.id,pointId:point.id},to:{seriesId:target.id,pointId:point.id}}};
}
