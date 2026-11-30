import type { PlanFrame, PlanObservation } from '@neural-charts/core';
import type { ChartGanttData, ChartGanttEditingOptions, ChartGanttTaskEdit, ChartResult } from './types.js';
import { bindListeners } from './listeners.js';
import { ganttDay } from './gantt-range.js';
import { invalid } from './planning.js';

type Placement = ChartGanttTaskEdit['next'];
type Action = Exclude<ChartGanttTaskEdit['action'], 'reassign'>;
type Bounds = readonly [number, number];
type Box = Readonly<{x: number; y: number; width: number; height: number}>;
const ns = 'http://www.w3.org/2000/svg';
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function placement(task: NonNullable<PlanObservation['gantt']>): Placement {
  return {start: task.start!, end: task.milestone ? task.start! : task.end!,
    ...(task.resourceId === undefined ? {} : {resourceId: task.resourceId})};
}

/** Apply a proposal to the same source revision without changing caller-owned objects. */
export function applyGanttTaskEdit(data: ChartGanttData, edit: ChartGanttTaskEdit): ChartResult<ChartGanttData> {
  if (!edit || !edit.previous || !edit.next || typeof edit.taskId !== 'string') return invalid('INVALID_GANTT_TASK_EDIT', 'data.tasks');
  const index = data.tasks.findIndex(task => task.id === edit.taskId);
  const task = data.tasks[index], before = edit.previous, after = edit.next;
  if (!task || task.summary === 'children' || task.start !== before.start ||
      (task.milestone ? task.start : task.end) !== before.end || task.resourceId !== before.resourceId) {
    return invalid('GANTT_EDIT_STALE_TASK', 'data.tasks');
  }
  if (!Number.isFinite(after.start) || !Number.isFinite(after.end) || after.end < after.start ||
      task.milestone && after.start !== after.end ||
      after.resourceId !== before.resourceId && !data.resources?.some(resource => resource.id === after.resourceId)) {
    return invalid('INVALID_GANTT_TASK_EDIT', 'data.tasks');
  }
  const assigned = after.resourceId === undefined ? {} : {resourceId: after.resourceId};
  const next: ChartGanttData['tasks'][number] = task.milestone
    ? {...task, ...assigned, start: after.start}
    : {...task, ...assigned, start: after.start, end: after.end};
  const tasks = data.tasks.slice();
  tasks[index] = next;
  return {status: 'ok', value: {...data, tasks}};
}

export function ganttEditedPlacement(current: Placement, action: Action, delta: number, bounds: Bounds,
  minimumDuration: number, allowMove: boolean, resourceId?: string): Placement {
  const [minimum, maximum] = bounds;
  const {start, end} = current;
  if (action === 'resize-start') return {...current, start: clamp(start + delta, Math.min(minimum, start), Math.max(start, end - minimumDuration))};
  if (action === 'resize-end') return {...current, end: clamp(end + delta, Math.min(end, start + minimumDuration), Math.max(maximum, end))};
  const offset = allowMove ? clamp(delta, Math.min(0, minimum - start), Math.max(0, maximum - end)) : 0;
  return {...current, start: start + offset, end: end + offset, ...(resourceId === undefined ? {} : {resourceId})};
}

interface Context {
  readonly frame: PlanFrame;
  readonly options: ChartGanttEditingOptions | undefined;
  readonly resources: ChartGanttData['resources'];
  readonly locale: 'es' | 'en' | undefined;
  readonly keyboard: boolean;
  readonly svg: SVGSVGElement | null;
  readonly inset: Readonly<{left: number; top: number; width: number; height: number}>;
}
interface Scale {
  readonly displayed: Bounds;
  readonly bounds: Bounds;
  readonly vertical: boolean;
  readonly direction: number;
  readonly timeOrigin: number;
  readonly timeLength: number;
  readonly laneOrigin: number;
  readonly laneLength: number;
}

function scaleOf(frame: PlanFrame): Scale | undefined {
  const viewport = frame.viewport, axis = viewport?.bounds.x, displayed = viewport?.displayed.x, plot = viewport?.plot;
  if (!axis || axis.type === 'category' || !axis.domain || !displayed || !plot || displayed[0] >= displayed[1]) return undefined;
  const vertical = frame.ganttRows?.orientation === 'vertical';
  return {displayed, bounds: axis.domain, vertical, direction: viewport?.reversed.x ? -1 : 1,
    timeOrigin: vertical ? plot.y : plot.x, timeLength: vertical ? plot.height : plot.width,
    laneOrigin: vertical ? plot.x : plot.y, laneLength: vertical ? plot.width : plot.height};
}

function point(geometry: Scale, time: number, lane: number) {
  return geometry.vertical ? {x: lane, y: time} : {x: time, y: lane};
}

function at(geometry: Scale, value: number): number {
  const [a, b] = geometry.displayed;
  const fraction = clamp((value - a) / (b - a), 0, 1);
  return geometry.timeOrigin + (geometry.direction === -1 ? 1 - fraction : fraction) * geometry.timeLength;
}

function resourceRow(context: Context, geometry: Scale, lane: number) {
  const rows = context.frame.ganttRows;
  if (!rows?.groupBy || context.options?.reassign === false || !context.resources?.length ||
      lane < geometry.laneOrigin || lane >= geometry.laneOrigin + geometry.laneLength) return undefined;
  const index = Math.floor((lane - geometry.laneOrigin) / geometry.laneLength * rows.count);
  const resource = context.resources[rows.first + index];
  return resource && {id: resource.id, center: geometry.laneOrigin + (index + .5) * geometry.laneLength / rows.count};
}

function editStep(context: Context, observation: PlanObservation): number {
  return context.options?.step ?? (observation.interval?.type === 'time' ? ganttDay : 1);
}

type Selection = Readonly<{observation: PlanObservation; context: Context; scale: Scale}>;
type Session = {
  pointer: number; x: number; y: number; box: DOMRect; selection: Selection; action: Action;
  moved: boolean; ghost: SVGRectElement;
};

export function createGanttEditor(target: HTMLElement, get: () => Context, locate: (event: PointerEvent) => PlanObservation | undefined,
  begin: () => void, emit: (event: ChartGanttTaskEdit) => void, restoreFocus: () => void) {
  const doc = target.ownerDocument, win = doc.defaultView!;
  let editor: SVGGElement | undefined, selected: Selection | undefined, drag: Session | undefined;
  let suppressClick = false, focusAction: string | undefined;

  const node = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) => {
    const element = doc.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    return element;
  };

  function editable(observation: PlanObservation | undefined, context: Context): Selection | undefined {
    const task = observation?.gantt, scale = scaleOf(context.frame);
    return context.options && observation && task && !task.missing && !task.dateSource && scale && scale.timeLength > 0
      ? {observation, context, scale} : undefined;
  }

  function moveEnabled(context: Context): boolean {
    return context.options?.move !== false ||
      context.options?.reassign !== false && context.frame.ganttRows?.groupBy === 'resource' && (context.resources?.length ?? 0) > 1;
  }

  function canResize(context: Context, task: NonNullable<PlanObservation['gantt']>): boolean {
    return context.options?.resize !== false && !task.milestone;
  }

  function paint(observation: PlanObservation | undefined): void {
    if (drag) return;
    const context = get(), potential = editable(observation, context);
    if (potential && selected && selected.observation === observation && selected.context.svg === context.svg &&
        selected.context.options === context.options && selected.context.keyboard === context.keyboard && editor?.isConnected) return;
    editor?.remove();
    selected = potential;
    const marks = context.svg?.querySelector('[data-layer="marks"]');
    if (potential && marks) {
      const {scale, observation: point} = potential, task = point.gantt!, es = context.locale === 'es';
      const lane = scale.vertical ? point.x : point.y;
      const date = placement(task), first = at(scale, date.start), last = at(scale, date.end);
      editor = node('g', {'data-gantt-edit-controls': scale.vertical ? 'vertical' : 'horizontal', 'data-gantt-task': task.id});
      marks.append(editor);
      const step = editStep(context, point);
      const formatter = point.interval?.type === 'time' ? new Intl.DateTimeFormat(context.locale ?? 'en', {
        dateStyle: 'medium', timeZone: 'UTC',
        ...(step % ganttDay || date.start % ganttDay || date.end % ganttDay ? {timeStyle: 'medium'} : {}),
      }) : undefined;
      function handle(action: Action, time: number, lanePosition: number, label: string, value: number): void {
        const position = scale.vertical ? {x: lanePosition, y: time} : {x: time, y: lanePosition};
        const accessibleValue = formatter && Math.abs(value) <= 8.64e15 ? formatter.format(value) : String(value);
        const valueText = action === 'move' && context.frame.ganttRows?.groupBy
          ? accessibleValue + ' · ' + (point.interval?.rowLabel ?? '') : accessibleValue;
        const g = node('g', {transform: `translate(${position.x} ${position.y})`, 'data-gantt-edit': action, role: 'slider',
          tabindex: context.keyboard ? 0 : -1, 'aria-label': label + ' · ' + task.label,
          'aria-orientation': scale.vertical ? 'vertical' : 'horizontal',
          'aria-valuemin': Math.min(value, scale.bounds[0]), 'aria-valuemax': Math.max(value, scale.bounds[1]), 'aria-valuenow': value,
          'aria-valuetext': valueText});
        g.append(node('rect', {x: -12, y: -12, width: 24, height: 24, fill: 'transparent'}));
        if (action === 'move') {
          g.append(node('circle', {cx: 0, cy: 0, r: 6, 'data-gantt-edit-grip': ''}));
        } else {
          g.append(node('rect', {x: -4, y: -6, width: 8, height: 12, rx: 2, 'data-gantt-edit-grip': ''}));
        }
        editor!.append(g);
      }
      if (moveEnabled(context)) handle('move', (first + last) / 2, lane, es ? 'Mover tarea' : 'Move task', date.start);
      if (canResize(context, task)) {
        const offset = Math.abs(last - first) < 48 ? 16 : 0;
        if (date.start >= scale.displayed[0]) handle('resize-start', first, lane - offset, es ? 'Ajustar inicio' : 'Resize start', date.start);
        if (date.end <= scale.displayed[1]) handle('resize-end', last, lane + offset, es ? 'Ajustar fin' : 'Resize end', date.end);
      }
    }
    if (focusAction) {
      const control = editor?.querySelector<SVGGElement>(`[data-gantt-edit="${focusAction}"]`);
      focusAction = undefined;
      if (control) control.focus({preventScroll: true}); else restoreFocus();
    }
  }

  function proposal(selection: Selection, action: Action, delta: number, source: ChartGanttTaskEdit['source'], row?: string): ChartGanttTaskEdit | undefined {
    const task = selection.observation.gantt!, before = placement(task);
    const step = editStep(selection.context, selection.observation);
    const snapped = Number.isFinite(delta) ? Math.round(delta / step) * step : delta;
    const after = ganttEditedPlacement(before, action, snapped, selection.scale.bounds, selection.context.options?.minDuration ?? 0,
      selection.context.options?.move !== false, row);
    if (before.start === after.start && before.end === after.end && before.resourceId === after.resourceId) return undefined;
    const kind = before.start === after.start && before.end === after.end && before.resourceId !== after.resourceId ? 'reassign' : action;
    return Object.freeze({taskId: task.id, action: kind, source, previous: Object.freeze(before), next: Object.freeze(after)});
  }

  function down(event: PointerEvent): void {
    if (drag?.pointer === event.pointerId) cancel();
    if (drag || event.button !== 0 || !event.isPrimary) return;
    suppressClick = false;
    const context = get(), element = (event.target as Element).closest?.('[data-gantt-edit]');
    if (!context.options || !context.svg || !element && event.pointerType !== 'mouse') return;
    const pick = editable(element ? selected?.observation : locate(event), context);
    if (!pick) return;
    const action = element?.getAttribute('data-gantt-edit') as Action | null ?? 'move';
    if (action === 'move' && !moveEnabled(context)) return;
    begin();
    const box = context.svg.getBoundingClientRect(), marks = context.svg.querySelector('[data-layer="marks"]');
    if (!marks || !box.width || !box.height) return;
    const ghost = node('rect', {'data-gantt-edit-preview': '', 'pointer-events': 'none', visibility: 'hidden'});
    marks.append(ghost);
    drag = {pointer: event.pointerId, x: event.clientX, y: event.clientY, box, selection: pick, action, ghost, moved: false};
    suppressClick = !!element;
    target.setPointerCapture(event.pointerId);
    event.stopImmediatePropagation();
  }

  function read(session: Session, event: PointerEvent) {
    const {selection, x, y, box, action} = session, {scale, context, observation} = selection;
    const {inset} = context;
    const delta = scale.vertical
      ? (event.clientY - y) * inset.height / box.height
      : (event.clientX - x) * inset.width / box.width;
    const lane = scale.vertical
      ? (event.clientX - box.left) * inset.width / box.width - inset.left
      : (event.clientY - box.top) * inset.height / box.height - inset.top;
    const row = action === 'move' ? resourceRow(context, scale, lane) : undefined;
    const time = delta / scale.timeLength * (scale.displayed[1] - scale.displayed[0]) * scale.direction;
    return {edit: proposal(selection, action, time, 'pointer', row?.id), lane: row?.center ?? (scale.vertical ? observation.x : observation.y)};
  }

  function move(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (event.pointerType !== 'touch' && (event.buttons & 1) === 0) { cancel(); return; }
    event.stopImmediatePropagation();
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    drag.moved = suppressClick = true;
    const {edit, lane} = read(drag, event);
    const {scale, observation} = drag.selection, next = edit?.next ?? placement(observation.gantt!);
    const first = at(scale, next.start), last = at(scale, next.end);
    const position = point(scale, Math.min(first, last), lane - 11);
    const size = point(scale, Math.max(4, Math.abs(last - first)), 22);
    const box: Box = {...position, width: size.x, height: size.y};
    for (const [key, value] of Object.entries(box)) drag.ghost.setAttribute(key, String(value));
    drag.ghost.removeAttribute('visibility');
  }

  function cancel(): void {
    const session = drag;
    if (!session) return;
    drag = undefined;
    session.ghost.remove();
    if (target.hasPointerCapture(session.pointer)) target.releasePointerCapture(session.pointer);
  }

  function up(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointer) return;
    event.stopImmediatePropagation();
    const edit = drag.moved ? read(drag, event).edit : undefined;
    cancel();
    if (edit) emit(edit);
  }

  function key(event: KeyboardEvent): void {
    if (event.key === 'Escape' && drag) { cancel(); event.stopImmediatePropagation(); return; }
    if (!(event.target instanceof win.Element) || !editor?.contains(event.target)) return;
    const action = (event.target as Element).getAttribute?.('data-gantt-edit') as Action | null;
    if (!action || !selected || !selected.context.keyboard) return;
    const logical = selected.scale.vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const other = selected.scale.vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    let delta = 0, resource: string | undefined;
    if (logical.includes(event.key)) delta = (event.key === logical[0] ? -1 : 1) * selected.scale.direction * editStep(selected.context, selected.observation);
    else if (event.key === 'Home' || event.key === 'End') delta = event.key === 'Home' ? -Infinity : Infinity;
    else if (action === 'move' && other.includes(event.key) && selected.context.options?.reassign !== false &&
        selected.context.frame.ganttRows?.groupBy === 'resource') {
      const {resources, frame} = selected.context, rows = frame.ganttRows!;
      const current = resources?.findIndex(row => row.id === selected!.observation.gantt?.resourceId) ?? -1;
      const index = current + (event.key === other[0] ? -1 : 1);
      if (index >= rows.first && index < rows.first + rows.count) resource = resources?.[index]?.id;
    } else return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const edit = proposal(selected, action, delta, 'keyboard', resource);
    if (edit) emit(edit);
  }

  const stop = bindListeners([
    [target, 'pointerdown', down, true],
    [target, 'pointermove', move, true],
    [target, 'pointerup', up, true],
    // Some touch hosts still start a page scroll from SVG descendants despite touch-action.
    [target, 'touchstart', (event: TouchEvent) => {
      if (drag && event.touches.length === 1 && event.cancelable) event.preventDefault();
    }, {capture: true, passive: false}],
    [target, 'pointercancel', (event: PointerEvent) => { if (drag?.pointer === event.pointerId) cancel(); }, true],
    [target, 'lostpointercapture', (event: PointerEvent) => { if (drag?.pointer === event.pointerId) cancel(); }, true],
    [target, 'click', (event: MouseEvent) => {
      if (suppressClick || (event.target as Element).closest?.('[data-gantt-edit]')) {
        suppressClick = false; event.preventDefault(); event.stopImmediatePropagation();
      }
    }, true],
  ]);
  win.addEventListener('keydown', key, true);
  return {paint, cancel, beforeDraw() {
    if (target.contains(doc.activeElement)) focusAction = (doc.activeElement as Element).getAttribute('data-gantt-edit') ?? undefined;
  }, destroy() { cancel(); stop(); win.removeEventListener('keydown', key, true); editor?.remove(); }};
}
