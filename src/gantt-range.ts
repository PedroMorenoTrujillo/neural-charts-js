import type { ChartGanttNavigatorOptions } from './types.js';

export type GanttPreset = NonNullable<ChartGanttNavigatorOptions['presets']>[number];
type CalendarPreset = Extract<GanttPreset, {unit: string}>;

export const ganttDefaultPresets: readonly CalendarPreset[] = [
  {unit: 'day'}, {unit: 'week'}, {unit: 'month'}, {unit: 'year'},
];

export const ganttDay = 86_400_000;

const names = {
  es: {day: ['Día', 'días'], week: ['Semana', 'semanas'], month: ['Mes', 'meses'], year: ['Año', 'años']},
  en: {day: ['Day', 'days'], week: ['Week', 'weeks'], month: ['Month', 'months'], year: ['Year', 'years']},
} as const;

export function ganttPresetLabel(preset: GanttPreset, locale: 'es' | 'en'): string {
  if (preset.span !== undefined) return preset.label;
  if (preset.label !== undefined) return preset.label;
  const [singular, plural] = names[locale][preset.unit];
  const amount = preset.amount ?? 1;
  return amount === 1 ? singular : amount + ' ' + plural;
}

function shift(origin: number, preset: GanttPreset, direction: -1 | 1): number {
  if (preset.span !== undefined) return origin + direction * preset.span;
  const amount = (preset.amount ?? 1) * direction;
  if (preset.unit === 'day' || preset.unit === 'week') return origin + amount * ganttDay * (preset.unit === 'week' ? 7 : 1);
  const date = new Date(origin);
  const day = date.getUTCDate();
  // Find the last day of the destination month before restoring the day.
  const months = preset.unit === 'year' ? amount * 12 : amount;
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  const result = date.setUTCDate(Math.min(day, date.getUTCDate()));
  return Number.isFinite(result) ? result : direction * Infinity;
}

export function ganttPresetWindow(preset: GanttPreset, minimum: number, maximum: number, end: number, minSpan: number): readonly [number, number] {
  const start = Math.min(shift(end, preset, -1), end - minSpan);
  return start >= minimum ? [start, end] : [minimum, Math.min(maximum, Math.max(shift(minimum, preset, 1), minimum + minSpan))];
}
