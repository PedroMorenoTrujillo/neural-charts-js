import type { PlanFrame } from '@neural-charts/core';
import type { ChartGanttTimelineLevel, ChartGanttTimelineUnit, ChartOptions } from './types.js';

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;
const day = 24 * hour;
export const ganttTimelineRowHeight = 24;
export const ganttTimelineUnits = ['day', 'hour', 'minute', 'second'] as const;
const defaultLevels: readonly ChartGanttTimelineLevel[] = [
  {unit: 'day'}, {unit: 'hour'}, {unit: 'minute'},
];
const unitSize = {day, hour, minute, second};
const clockSteps = [1, 2, 5, 10, 15, 20, 30, 60];
const hourSteps = [1, 2, 3, 4, 6, 12, 24];
const defaults: Record<ChartGanttTimelineUnit, Intl.DateTimeFormatOptions> = {
  day: {weekday: 'short', day: 'numeric', month: 'short'},
  hour: {hour: '2-digit', minute: '2-digit'},
  minute: {hour: '2-digit', minute: '2-digit', second: '2-digit'},
  second: {hour: '2-digit', minute: '2-digit', second: '2-digit'},
};

export function ganttTimelineLevels(family: string, options?: ChartOptions): readonly ChartGanttTimelineLevel[] | undefined {
  const gantt = options?.gantt;
  return family === 'gantt' && gantt?.timeline && gantt.orientation !== 'vertical' && options?.axes?.x?.visible !== false
    ? gantt.timeline.levels ?? defaultLevels : undefined;
}

function stepAtLeast(minimum: number, unit: number): number {
  const count = Math.max(1, minimum / unit);
  const steps = unit === hour ? hourSteps : unit < hour ? clockSteps : [];
  const clockStep = steps.find(step => step >= count);
  if (clockStep !== undefined) return clockStep * unit;
  const magnitude = 10 ** Math.floor(Math.log10(count));
  return unit * magnitude * ([1, 2, 5, 10].find(factor => factor * magnitude >= count) ?? 10);
}

function offsetReader(timeZone: string): (time: number) => number {
  if (timeZone === 'UTC') return () => 0;
  const formatter = new Intl.DateTimeFormat('en', {timeZone, timeZoneName: 'longOffset'});
  const offsets = new Map<number, number>();
  return time => {
    const known = offsets.get(time);
    if (known !== undefined) return known;
    const dateTime = Math.min(8.64e15, Math.max(-8.64e15, time));
    const zone = formatter.formatToParts(dateTime).find(part => part.type === 'timeZoneName')?.value ?? '';
    const match = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(zone);
    const offset = match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * hour + Number(match[3]) * minute + Number(match[4] ?? 0) * second) : 0;
    offsets.set(time, offset);
    return offset;
  };
}

function nextBoundary(time: number, step: number, end: number, offsetAt: (time: number) => number): number {
  const offset = offsetAt(time);
  const wallBoundary = (Math.floor((time + offset) / step) + 1) * step;
  const next = wallBoundary - offset;
  // A change of offset can split an hour even if its next wall-clock slot
  // would otherwise fall outside the visible interval.
  const probe = Math.min(end, next);
  const nextOffset = offsetAt(probe);
  if (offset === nextOffset) return probe;
  if (step >= day) {
    const adjusted = wallBoundary - nextOffset;
    const boundary = adjusted > time && offsetAt(adjusted) === nextOffset
      ? adjusted : next;
    return Math.min(end, boundary);
  }
  // Find the actual clock change. This preserves both occurrences of a repeated hour.
  let low = Math.floor(time), high = Math.ceil(probe);
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (offsetAt(middle) === offset) low = middle;
    else high = middle;
  }
  return Math.min(end, high);
}

export function ganttTimelineRows(frame: PlanFrame, options: ChartOptions) {
  const levels = ganttTimelineLevels(frame.family, options);
  const viewport = frame.viewport;
  const domain = viewport?.displayed.x;
  const plot = viewport?.plot;
  if (!levels || !viewport || !plot || viewport.bounds.x.type !== 'time' || !domain || domain[0] >= domain[1]) return;

  const [start, end] = domain;
  const span = end - start;
  const timeZone = options.gantt?.timeline?.timeZone ?? options.formatting?.date?.timeZone ?? 'UTC';
  const offsetAt = offsetReader(timeZone);
  const project = (time: number) => {
    const fraction = (time - start) / span;
    return plot.x + (viewport.reversed.x ? 1 - fraction : fraction) * plot.width;
  };
  const top = plot.y - levels.length * ganttTimelineRowHeight;
  return {
    x: plot.x, width: plot.width, top,
    rows: levels.map((level, index) => {
      const {unit, format} = level;
      const minimum = span / Math.max(1, Math.min(64, plot.width / (unit === 'day' ? 100 : 66)));
      const adaptiveUnit = unit === 'minute' && index === levels.length - 1 && minimum < minute ? second : unitSize[unit];
      const step = stepAtLeast(minimum, adaptiveUnit);
      const formatLabel = new Intl.DateTimeFormat(options.locale ?? 'en', {
        hourCycle: 'h23', ...(format ?? defaults[unit]), timeZone,
      }).format;
      const cells = [];
      for (let from = start, count = 0; from < end && count < 80; count++) {
        const to = nextBoundary(from, step, end, offsetAt);
        if (to <= from) break;
        const left = project(from), right = project(to), width = Math.abs(right - left);
        const offset = offsetAt(from);
        const labelTime = Math.floor((from + offset) / step) * step - offset;
        const label = formatLabel(Math.abs(labelTime) <= 8.64e15 && offsetAt(labelTime) === offset ? labelTime : from);
        cells.push({x: Math.min(left, right), width, label});
        from = to;
      }
      return {unit, y: top + index * ganttTimelineRowHeight, cells};
    }),
  };
}
