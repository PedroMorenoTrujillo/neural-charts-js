import type { ChartPlotActivation, PlanFrame } from './types.js';

type Axis = NonNullable<PlanFrame['continuousPlot']>['x'];

function axisPosition(axis: Axis, pixel: number) {
  const [start, end] = axis.range;
  const [low, high] = axis.domain;
  const fraction = (pixel - start) / (end - start);
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) return;
  let value = (1 - fraction) * low + fraction * high;
  if (axis.log && fraction > 0 && fraction < 1) {
    const relative = (high - low) / low;
    value = relative < 1
      ? low * (1 + Math.expm1(fraction * Math.log1p(relative)))
      : Math.exp((1 - fraction) * Math.log(low) + fraction * Math.log(high));
  }
  if (Number.isFinite(value)) return Object.freeze({ type: axis.type, value });
}

export function plotActivation(frame: PlanFrame, x: number, y: number, revision: number): ChartPlotActivation | undefined {
  const plot = frame.continuousPlot;
  if (!plot) return;
  const transposed = frame.cartesianOrientation === 'horizontal';
  const domainX = axisPosition(plot.x, transposed ? y : x);
  const domainY = axisPosition(plot.y, transposed ? x : y);
  if (domainX && domainY) return Object.freeze({ x: domainX, y: domainY, source: 'pointer', revision });
}
