import {planFinancialChart,type PlanFinancialSpec} from '@neural-charts/core/financial';
import {createChartWithPlanner} from './owner.js';
import type {ChartData,ChartOptions,ChartMountOptions} from './types.js';
export type FinancialChartData=Extract<ChartData,{type:PlanFinancialSpec['family']}>;
export function createFinancialChart(host:HTMLElement,data:FinancialChartData,options:ChartOptions,mount:ChartMountOptions){
  return createChartWithPlanner((spec,settings)=>planFinancialChart(spec as PlanFinancialSpec,settings),host,data,options,mount);
}
export {createFinancialTimeScale, createFinancialOhlcGrouping, groupFinancialOhlc, groupFinancialOhlcForWindow, transformFinancialWindow} from '@neural-charts/core/financial';
export {groupFinancialScalarForWindow} from '@neural-charts/core/financial';
export type {ChartFinancialOverlay} from './types.js';
export type {FinancialRangeChunk,FinancialRangeReuse} from './financial-range-source.js';
export type {FinancialScalarGroupingRule,FinancialScalarGroupingOptions,FinancialScalarBucket,FinancialScalarWindowResult} from '@neural-charts/core/financial';
export {compileFinancialCalendar} from '@neural-charts/core/financial';
export type {
  FinancialGroupingUnit, FinancialOhlcBucket, FinancialOhlcGrouping, FinancialOhlcWindowOptions, FinancialOhlcWindowResult,
  FinancialTimeBoundaryBias, FinancialTimeScale, PlanFinancialXAxis,
  FinancialCalendarOptions, FinancialCalendarSession, FinancialCalendarWindow,
  FinancialWindowPoint, FinancialWindowResult, FinancialWindowTransform,
} from '@neural-charts/core/financial';
export type {ChartData,ChartOptions,ChartMountOptions,ChartController} from './types.js';
export { createFinancialRangeSource } from './financial-range-source.js';
export type { FinancialRangeRequest, FinancialRangeResult, FinancialRangeSource, FinancialRangeSourceOptions } from './financial-range-source.js';
export { createFinancialViewport } from './financial-viewport.js';
export type { FinancialTimeRange, FinancialViewport, FinancialViewportOptions, FinancialViewportState } from './financial-viewport.js';
export { createFinancialNavigator } from './financial-navigator.js';
export type { FinancialNavigatorOptions } from './financial-navigator.js';
