import type { PlanFrame, PlanViewportValue } from '@neural-charts/core';
import type { ChartGanttNavigatorOptions, ChartOptions } from './types.js';
import { numberFormatter } from './format.js';
import { themeTokens } from './theme.js';
import { ganttDay as day, ganttDefaultPresets, ganttPresetLabel, ganttPresetWindow, type GanttPreset } from './gantt-range.js';

const binCount = 48;
const steps = 1000;
const ns = 'http://www.w3.org/2000/svg';
const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

function overview(tasks: PlanFrame['ganttTasks'], minimum: number, maximum: number) {
  const changes = new Int32Array(binCount + 1);
  let daily = minimum % day === 0 && maximum % day === 0;
  const index = (value: number) => Math.min(binCount - 1, Math.floor((value - minimum) / (maximum - minimum) * binCount));
  for (const {start, end, missing} of tasks ?? []) {
    if (missing || start === null || end === null || end < minimum || start > maximum) continue;
    daily &&= start % day === 0 && end % day === 0;
    const first = index(Math.max(minimum, start)), last = index(Math.min(maximum, end));
    changes[first]!++;
    changes[last + 1]!--;
  }
  let highest = 0, active = 0;
  for (let i = 0; i < binCount; i++) {
    active += changes[i]!;
    changes[i] = active;
    highest = Math.max(highest, active);
  }
  if (!highest) return {path: '', daily};
  let path = 'M0 32';
  for (let i = 0; i < binCount; i++) {
    path += `V${32 - Math.round(changes[i]! / highest * 30)}H${i + 1}`;
  }
  return {path: path + 'V32Z', daily};
}

export function createGanttNavigator(doc: Document, propose: (value: PlanViewportValue) => void) {
  const root = doc.createElement('section');
  root.dataset.ganttNavigator = '';
  const title = doc.createElement('h3');
  const toolbar = doc.createElement('div');
  toolbar.className = 'nc-range-toolbar';
  const fields = doc.createElement('div');
  fields.className = 'nc-range-fields';
  const presetGroup = doc.createElement('div');
  presetGroup.className = 'nc-range-presets';
  toolbar.append(fields, presetGroup);
  const rail = doc.createElement('div');
  rail.className = 'nc-range-rail';
  rail.dir = 'ltr';
  const chart = doc.createElementNS(ns, 'svg');
  chart.setAttribute('viewBox', `0 0 ${binCount} 32`);
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  const selected = doc.createElementNS(ns, 'rect'), bars = doc.createElementNS(ns, 'path');
  selected.setAttribute('height', '32');
  chart.append(selected, bars);
  const windowControl = doc.createElement('button');
  windowControl.type = 'button';
  windowControl.className = 'nc-range-window';
  rail.append(chart, windowControl);
  const ruler = doc.createElement('div');
  ruler.className = 'nc-range-ruler';
  ruler.dir = 'ltr';
  ruler.setAttribute('aria-hidden', 'true');
  const bounds = [doc.createElement('span'), doc.createElement('span')];
  ruler.append(...bounds);
  const handles = [0, 1].map(() => {
    const label = doc.createElement('label'), caption = doc.createElement('span');
    const date = doc.createElement('input'), input = doc.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = String(steps);
    label.append(caption, date);
    fields.append(label);
    rail.append(input);
    return {input, caption, date};
  });
  root.append(title, toolbar, rail, ruler);
  let config: ChartGanttNavigatorOptions | undefined, locale: string | undefined;
  let timedPresets = false;
  let tasks: PlanFrame['ganttTasks'], minimum = NaN, maximum = NaN, minSpan = 0;
  let start = NaN, end = NaN, daily = false, canPan = false;
  let inputType = '', divisions = steps;
  let drag: {id: number; x: number; width: number; next: readonly [number, number]} | undefined;
  let format: (value: number) => string = String;
  let shortcuts: {button: HTMLButtonElement; preset: GanttPreset | undefined}[] = [];

  function fieldValue(value: number): string {
    if (inputType === 'number') return String(value);
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return inputType === 'date' ? date.toISOString().split('T')[0]! : date.toISOString().slice(0, -1);
  }

  function showRange(nextStart: number, nextEnd: number): void {
    const width = maximum - minimum;
    const fractions = [(nextStart - minimum) / width, (nextEnd - minimum) / width];
    selected.setAttribute('x', String(fractions[0]! * binCount));
    selected.setAttribute('width', String((fractions[1]! - fractions[0]!) * binCount));
    windowControl.style.left = fractions[0]! * 100 + '%';
    windowControl.style.right = (1 - fractions[1]!) * 100 + '%';
    const full = nextStart === minimum && nextEnd === maximum;
    windowControl.setAttribute('aria-disabled', String(full || !canPan));
    windowControl.tabIndex = full || !canPan ? -1 : 0;
    handles.forEach(({input, date}, index) => {
      const value = index === 0 ? nextStart : nextEnd;
      input.value = String(Math.round(fractions[index]! * divisions));
      input.setAttribute('aria-valuetext', format(value));
      date.value = fieldValue(value);
    });
  }

  function resize(index: number, value: number, gap: number): readonly [number, number] {
    // Pointer positions are continuous, but the time axis uses whole milliseconds.
    if (inputType !== 'number') {
      value = Math.round(value);
      gap = Math.ceil(gap);
    }
    return index === 0 ? [clamp(value, minimum, end - gap), end] : [start, clamp(value, start + gap, maximum)];
  }

  function preview(index: number, position: number): readonly [number, number] {
    const width = maximum - minimum;
    let value = minimum + position / divisions * width;
    if (inputType === 'date') value = Math.round(value / day) * day;
    return resize(index, value, Math.min(end - start, Math.max(minSpan, width / divisions)));
  }

  function apply(next: readonly [number, number]): void {
    if (next[0] !== start || next[1] !== end) propose({x: next});
    showRange(start, end);
  }

  handles.forEach(({input, date}, index) => {
    input.addEventListener('input', () => showRange(...preview(index, input.valueAsNumber)));
    input.addEventListener('change', () => apply(preview(index, input.valueAsNumber)));
    date.addEventListener('change', () => {
      const value = date.valueAsNumber;
      const precision = inputType === 'date' ? day : inputType === 'datetime-local' ? 1 : (maximum - minimum) * 1e-9;
      if (!Number.isFinite(value)) return showRange(start, end);
      apply(resize(index, value, Math.min(end - start, Math.max(minSpan, precision))));
    });
  });

  function pan(delta: number): readonly [number, number] {
    if (inputType !== 'number') {
      const offset = Math.sign(delta) * Math.round(Math.abs(delta));
      const shift = clamp(offset, minimum - start, maximum - end);
      return [start + shift, end + shift];
    }
    const span = end - start;
    const x = clamp(start + delta, minimum, maximum - span);
    return [x, x + span];
  }
  windowControl.addEventListener('keydown', event => {
    if (!canPan || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    const step = (end - start) / (event.shiftKey ? 2 : 10);
    const amount = inputType === 'date' ? Math.max(day, Math.round(step / day) * day)
      : inputType === 'datetime-local' ? Math.max(1, step) : step;
    apply(pan(event.key === 'ArrowLeft' ? -amount : amount));
  });
  windowControl.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || windowControl.tabIndex < 0) return;
    drag = {id: event.pointerId, x: event.clientX, width: rail.getBoundingClientRect().width, next: [start, end]};
    windowControl.setPointerCapture(event.pointerId);
  });
  windowControl.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id || drag.width <= 0) return;
    const delta = (event.clientX - drag.x) / drag.width * (maximum - minimum);
    drag.next = pan(inputType === 'date' ? Math.round(delta / day) * day : delta);
    showRange(...drag.next);
  });
  windowControl.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const {next} = drag;
    drag = undefined;
    apply(next);
  });
  windowControl.addEventListener('lostpointercapture', () => {
    if (!drag) return;
    drag = undefined;
    showRange(start, end);
  });

  return {root, paint(frame: PlanFrame, options: ChartOptions): boolean {
    const next = options.gantt?.navigator, viewport = frame.viewport, axis = viewport?.bounds.x;
    const domain = axis?.type === 'time' || axis?.type === 'linear' ? axis.domain : undefined;
    const window = viewport?.displayed.x;
    if (!next || !domain || !window || domain[1] <= domain[0]) return false;
    const rangeChanged = minimum !== domain[0] || maximum !== domain[1];
    if (rangeChanged || tasks !== frame.ganttTasks) {
      [minimum, maximum] = domain;
      tasks = frame.ganttTasks;
      const density = overview(tasks, minimum, maximum);
      bars.setAttribute('d', density.path);
      daily = density.daily;
    }
    [start, end] = window;
    const timed = axis?.type === 'time';
    minSpan = axis && 'limits' in axis ? axis.limits?.minSpan ?? 0 : 0;
    if (timed) minSpan = Math.ceil(minSpan);
    canPan = options.viewport?.pan !== false;
    const type = timed ? daily && start % day === 0 && end % day === 0 ? 'date' : 'datetime-local' : 'number';
    divisions = type === 'number' ? steps : Math.min((maximum - minimum) / (type === 'date' ? day : 1), steps);
    for (const {input} of handles) input.max = String(divisions);
    const languageChanged = locale !== options.locale || inputType !== type;
    if (languageChanged) {
      inputType = type;
      const es = options.locale === 'es';
      title.textContent = es ? 'Periodo visible' : 'Visible range';
      root.setAttribute('aria-label', title.textContent);
      windowControl.setAttribute('aria-label', es ? 'Desplazar el intervalo visible' : 'Move the visible range');
      if (timed) {
        const formatter = new Intl.DateTimeFormat(options.locale ?? 'en', {
          timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
          ...(type === 'datetime-local' ? {hour: '2-digit', minute: '2-digit', second: '2-digit'} : {}),
        });
        format = value => Math.abs(value) <= 8.64e15 ? formatter.format(value) : String(value);
      }
      handles.forEach(({input, date, caption}, index) => {
        const label = (es ? ['Desde', 'Hasta'] : ['From', 'To'])[index]!;
        caption.textContent = type === 'datetime-local' ? label + ' · UTC' : label;
        input.setAttribute('aria-label', label);
        date.type = type;
      });
    }
    const fieldStep = type === 'date' || type === 'datetime-local' && options.formatting?.date?.second ? '1' : 'any';
    for (const {date} of handles) if (date.step !== fieldStep) date.step = fieldStep;
    const tokens = themeTokens(options);
    root.style.setProperty('--nc-range-border', tokens.grid);
    root.style.setProperty('--nc-range-muted', tokens.muted);
    root.style.colorScheme = options.theme === 'dark' ? 'dark' : 'light';
    if (!timed) format = numberFormatter(options, options.axes?.x?.numberFormat);
    if (rangeChanged || languageChanged) {
      bounds[0]!.textContent = format(minimum);
      bounds[1]!.textContent = format(maximum);
      for (const {date} of handles) {
        date.min = fieldValue(minimum);
        date.max = fieldValue(maximum);
      }
    }
    if (locale !== options.locale || config !== next || timedPresets !== timed) {
      locale = options.locale;
      config = next;
      timedPresets = timed;
      presetGroup.replaceChildren();
      shortcuts = [];
      function add(label: string, preset?: GanttPreset): void {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', () => apply(preset
          ? ganttPresetWindow(preset, minimum, maximum, end, minSpan)
          : [minimum, maximum]));
        presetGroup.append(button);
        shortcuts.push({button, preset});
      }
      for (const preset of next.presets ?? (timed ? ganttDefaultPresets : [])) {
        const applied = timed && preset.span !== undefined ? {...preset, span: Math.ceil(preset.span)} : preset;
        add(ganttPresetLabel(preset, options.locale ?? 'en'), applied);
      }
      if (next.showReset !== false) add(locale === 'es' ? 'Todo' : 'All');
    }
    showRange(start, end);
    const full = start === minimum && end === maximum;
    windowControl.toggleAttribute('data-compact', (end - start) * 25 < maximum - minimum);
    const tolerance = (maximum - minimum) * 1e-9;
    for (const {button, preset} of shortcuts) {
      const [from, to] = preset ? ganttPresetWindow(preset, minimum, maximum, end, minSpan) : domain;
      button.setAttribute('aria-pressed', String(preset
        ? !full && Math.abs(start - from) <= tolerance && Math.abs(end - to) <= tolerance
        : full));
    }
    return true;
  }};
}
