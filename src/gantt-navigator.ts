import type { PlanFrame, PlanViewportValue } from '@neural-charts/core';
import type { ChartGanttNavigatorOptions, ChartOptions } from './types.js';
import { dateFormatter, numberFormatter } from './format.js';

const binCount = 48;
const steps = 1000;
const ns = 'http://www.w3.org/2000/svg';

function overview(tasks: PlanFrame['ganttTasks'], minimum: number, maximum: number): string {
  const changes = new Int32Array(binCount + 1);
  const index = (value: number) => Math.min(binCount - 1, Math.floor((value - minimum) / (maximum - minimum) * binCount));
  for (const {start, end, missing} of tasks ?? []) {
    if (missing || start === null || end === null || end < minimum || start > maximum) continue;
    const first = index(Math.max(minimum, start)), last = index(Math.min(maximum, end));
    changes[first]!++;
    changes[last + 1]!--;
  }
  let highest = 1, active = 0;
  for (let i = 0; i < binCount; i++) {
    active += changes[i]!;
    changes[i] = active;
    highest = Math.max(highest, active);
  }
  let path = '';
  for (let i = 0; i < binCount; i++) {
    const height = Math.round(changes[i]! / highest * 30);
    if (height) path += `M${i} 32v-${height}h0.9v${height}Z`;
  }
  return path;
}

export function createGanttNavigator(doc: Document, propose: (value: PlanViewportValue) => void) {
  const root = doc.createElement('fieldset');
  root.dataset.ganttNavigator = '';
  root.style.cssText = 'min-width:0;margin:12px 0 0;padding:8px 12px 12px;border:1px solid var(--nc-border,#8999ae);border-radius:6px';
  const legend = doc.createElement('legend');
  const chart = doc.createElementNS(ns, 'svg');
  chart.setAttribute('viewBox', `0 0 ${binCount} 32`);
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  chart.style.cssText = 'display:block;width:100%;height:32px';
  const selected = doc.createElementNS(ns, 'rect'), bars = doc.createElementNS(ns, 'path');
  selected.setAttribute('height', '32');
  selected.setAttribute('fill', 'currentColor');
  selected.setAttribute('opacity', '0.12');
  bars.setAttribute('fill', 'currentColor');
  bars.setAttribute('opacity', '0.55');
  chart.append(selected, bars);
  const presetGroup = doc.createElement('div');
  presetGroup.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  const controls = doc.createElement('div');
  controls.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px 16px;margin-block:8px';
  const handles = [0, 1].map(() => {
    const label = doc.createElement('label'), caption = doc.createElement('span'), input = doc.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = String(steps);
    input.dir = 'ltr';
    input.style.cssText = 'display:block;width:100%;margin:4px 0 0;accent-color:var(--nc-focus,#2563eb)';
    label.append(caption, input);
    controls.append(label);
    return {input, caption};
  });
  root.append(legend, chart, controls, presetGroup);
  let config: ChartGanttNavigatorOptions | undefined, locale: string | undefined;
  let tasks: PlanFrame['ganttTasks'], minimum = NaN, maximum = NaN, minSpan = 0;
  let start = NaN, end = NaN;
  let format: (value: number) => string = String;
  let labels = ['Start', 'End'];

  function showRange(nextStart: number, nextEnd: number): void {
    const width = maximum - minimum;
    const fractions = [(nextStart - minimum) / width, (nextEnd - minimum) / width];
    selected.setAttribute('x', String(fractions[0]! * binCount));
    selected.setAttribute('width', String((fractions[1]! - fractions[0]!) * binCount));
    handles.forEach(({input, caption}, index) => {
      const label = labels[index]!, value = format(index === 0 ? nextStart : nextEnd);
      caption.textContent = label + ' · ' + value;
      input.value = String(Math.round(fractions[index]! * steps));
      input.setAttribute('aria-label', label);
      input.setAttribute('aria-valuetext', value);
    });
  }

  function preview(index: number, position: number): readonly [number, number] {
    const width = maximum - minimum;
    const value = minimum + position / steps * width;
    const gap = Math.min(end - start, Math.max(minSpan, width / steps));
    return index === 0 ? [Math.min(end - gap, value), end] : [start, Math.max(start + gap, value)];
  }

  handles.forEach(({input}, index) => {
    input.addEventListener('input', () => showRange(...preview(index, input.valueAsNumber)));
    input.addEventListener('change', () => {
      propose({x: preview(index, input.valueAsNumber)});
      showRange(start, end);
    });
  });

  return {root, paint(frame: PlanFrame, options: ChartOptions): boolean {
    const next = options.gantt?.navigator, viewport = frame.viewport, axis = viewport?.bounds.x;
    const domain = axis?.type === 'time' || axis?.type === 'linear' ? axis.domain : undefined;
    const window = viewport?.displayed.x;
    if (!next || !domain || !window) return false;
    if (minimum !== domain[0] || maximum !== domain[1] || tasks !== frame.ganttTasks) {
      [minimum, maximum] = domain;
      tasks = frame.ganttTasks;
      bars.setAttribute('d', overview(tasks, minimum, maximum));
    }
    [start, end] = window;
    minSpan = axis && 'limits' in axis ? axis.limits?.minSpan ?? 0 : 0;
    format = axis?.type === 'time' ? dateFormatter(options) : numberFormatter(options, options.axes?.x?.numberFormat);
    if (locale !== options.locale || config !== next) {
      locale = options.locale;
      config = next;
      const es = locale === 'es';
      legend.textContent = es ? 'Intervalo del cronograma' : 'Schedule time range';
      labels = es ? ['Inicio', 'Fin'] : ['Start', 'End'];
      presetGroup.replaceChildren();
      function add(label: string, select: () => void): void {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.style.cssText = 'padding:4px 10px;font:inherit;color:inherit;background:transparent;border:1px solid var(--nc-border,#8999ae);border-radius:4px;cursor:pointer';
        button.addEventListener('click', select);
        presetGroup.append(button);
      }
      for (const {label, span} of next.presets ?? []) {
        add(label, () => {
          const width = Math.min(maximum - minimum, Math.max(span, minSpan));
          const right = Math.max(minimum + width, end);
          propose({x: [Math.max(minimum, right - width), right]});
        });
      }
      add(es ? 'Todo' : 'All', () => propose({x: [minimum, maximum]}));
    }
    showRange(start, end);
    return true;
  }};
}
