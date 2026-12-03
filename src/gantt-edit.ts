import type { PlanFrame, PlanObservation } from '@neural-charts/core';
import type { ChartGanttData, ChartGanttDragEvent, ChartGanttEditRules, ChartGanttEditingOptions, ChartGanttTaskChange, ChartGanttTaskEdit, ChartResult } from './types.js';
import { bindListeners } from './listeners.js';
import { ganttDay } from './gantt-range.js';
import { invalid } from './planning.js';

type Placement = ChartGanttTaskEdit['next'];
type Action = Exclude<ChartGanttTaskEdit['action'], 'reassign'>;
type Bounds = readonly [number, number];
const ns = 'http://www.w3.org/2000/svg';
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function placement(task: Pick<NonNullable<PlanObservation['gantt']>, 'start' | 'end' | 'resourceId' | 'milestone'>): Placement {
  return {start: task.start!, end: task.milestone ? task.start! : task.end!,
    ...(task.resourceId === undefined ? {} : {resourceId: task.resourceId})};
}

/** Apply a proposal to the same source revision without changing caller-owned objects. */
export function applyGanttTaskEdit(data: ChartGanttData, edit: ChartGanttTaskEdit): ChartResult<ChartGanttData> {
  if (!edit || edit.related !== undefined && (!Array.isArray(edit.related) || edit.related.length >= data.tasks.length))
    return invalid('INVALID_GANTT_TASK_EDIT', 'data.tasks');
  const changes = [edit, ...(edit.related ?? [])];
  const indices = changes.length > 1 ? new Map(data.tasks.map((task, index) => [task.id, index])) : undefined;
  const seen = new Set<string>();
  const tasks = data.tasks.slice();
  for (const change of changes) {
    if (!change || !change.previous || !change.next || typeof change.taskId !== 'string' || seen.has(change.taskId))
      return invalid('INVALID_GANTT_TASK_EDIT', 'data.tasks');
    seen.add(change.taskId);
    const index = indices ? indices.get(change.taskId) ?? -1 : tasks.findIndex(task => task.id === change.taskId);
    const task = tasks[index], before = change.previous, after = change.next;
    if (!task || task.summary === 'children' || task.start == null || !task.milestone && task.end == null ||
        task.start !== before.start || (task.milestone ? task.start : task.end) !== before.end || task.resourceId !== before.resourceId)
      return invalid('GANTT_EDIT_STALE_TASK', 'data.tasks');
    if (!Number.isFinite(after.start) || !Number.isFinite(after.end) || after.end < after.start ||
        task.milestone && after.start !== after.end ||
        after.resourceId !== before.resourceId && !data.resources?.some(resource => resource.id === after.resourceId))
      return invalid('INVALID_GANTT_TASK_EDIT', 'data.tasks');
    const assigned = after.resourceId === undefined ? {} : {resourceId: after.resourceId};
    tasks[index] = task.milestone ? {...task, ...assigned, start: after.start} : {...task, ...assigned, start: after.start, end: after.end};
  }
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
  if (rows?.groupBy !== 'resource' || !context.resources?.length ||
      lane < geometry.laneOrigin || lane >= geometry.laneOrigin + geometry.laneLength) return undefined;
  const index = Math.floor((lane - geometry.laneOrigin) / geometry.laneLength * rows.count);
  const resource = context.resources[rows.first + index];
  return resource && {id: resource.id, center: geometry.laneOrigin + (index + .5) * geometry.laneLength / rows.count};
}

function limits(bounds: Bounds, rules: ChartGanttEditRules): Bounds {
  return [Math.max(bounds[0], rules.minStart ?? -Infinity), Math.min(bounds[1], rules.maxEnd ?? Infinity)];
}

function movementBounds(date: Placement, bounds: Bounds): Bounds {
  return [Math.min(0, bounds[0] - date.start), Math.max(0, bounds[1] - date.end)];
}

type Peer = Readonly<{id: string; date: Placement; observation?: PlanObservation}>;
type Selection = Readonly<{
  observation: PlanObservation; context: Context; scale: Scale; rules: ChartGanttEditRules;
  bounds: Bounds; offset: Bounds; peers: readonly Peer[]; step: number;
}>;
type Session = {
  pointer: number; x: number; y: number; box: DOMRect; selection: Selection; action: Action;
  moved: boolean; ghost: SVGGElement; last?: ChartGanttTaskEdit; previewed: boolean;
};

export function createGanttEditor(target: HTMLElement, get: () => Context, locate: (event: PointerEvent) => PlanObservation | undefined,
  begin: () => void, emit: (event: ChartGanttTaskEdit) => void, progress: (event: ChartGanttDragEvent) => void, restoreFocus: () => void) {
  const doc = target.ownerDocument, win = doc.defaultView!;
  let editor: SVGGElement | undefined, selected: Selection | undefined, drag: Session | undefined;
  let suppressClick = false, focusAction: string | undefined;

  const node = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) => {
    const element = doc.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    return element;
  };

  function editable(observation: PlanObservation | undefined, context: Context): Selection | undefined {
    const task = observation?.gantt, scale = scaleOf(context.frame), options = context.options;
    if (!options || !observation || !task || task.missing || task.dateSource || !scale || scale.timeLength <= 0) return undefined;
    const individual = options.tasks?.find(rule => rule.taskId === task.id);
    const rules = individual ? {...options, ...individual} : options;
    const bounds = limits(scale.bounds, rules), step = rules.step ?? (observation.interval?.type === 'time' ? ganttDay : 1);
    let [minimum, maximum] = movementBounds(placement(task), bounds);
    const peers: Peer[] = [];
    if (individual?.group) {
      const members = new Map(options.tasks?.filter(rule => rule.group === individual.group && rule.taskId !== task.id)
        .map(rule => [rule.taskId, rule]));
      const visible = new Map(context.frame.observations.map(item => [item.id.pointId, item]));
      for (const member of context.frame.ganttTasks ?? []) {
        const override = members.get(member.id);
        if (!override || member.missing || member.dateSource) continue;
        const date = placement(member), rule = {...options, ...override};
        const [low, high] = rule.move === false ? [0, 0] : movementBounds(date, limits(scale.bounds, rule));
        minimum = Math.max(minimum, low);
        maximum = Math.min(maximum, high);
        const item = visible.get(member.id);
        peers.push({id: member.id, date, ...(item ? {observation: item} : {})});
      }
    }
    return {observation, context, scale, rules, bounds, offset: [minimum, maximum], peers, step};
  }

  function moveEnabled({rules, context, offset}: Selection): boolean {
    return rules.move !== false && (offset[0] < 0 || offset[1] > 0) ||
      rules.reassign !== false && context.frame.ganttRows?.groupBy === 'resource' && (context.resources?.length ?? 0) > 1;
  }

  function canResize(selection: Selection, action: 'resize-start' | 'resize-end'): boolean {
    const {rules, observation} = selection;
    return !observation.gantt?.milestone && (rules[action === 'resize-start' ? 'resizeStart' : 'resizeEnd'] ?? rules.resize) !== false;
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
      const {step, bounds} = potential;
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
          'aria-valuemin': Math.min(value, bounds[0]), 'aria-valuemax': Math.max(value, bounds[1]), 'aria-valuenow': value,
          'aria-valuetext': valueText});
        g.append(node('rect', {x: -12, y: -12, width: 24, height: 24, fill: 'transparent'}));
        if (action === 'move') {
          g.append(node('circle', {cx: 0, cy: 0, r: 6, 'data-gantt-edit-grip': ''}));
        } else {
          g.append(node('rect', {x: -4, y: -6, width: 8, height: 12, rx: 2, 'data-gantt-edit-grip': ''}));
        }
        editor!.append(g);
      }
      if (moveEnabled(potential)) handle('move', (first + last) / 2, lane, es ? 'Mover tarea' : 'Move task', date.start);
      const offset = Math.abs(last - first) < 48 ? 16 : 0;
      if (canResize(potential, 'resize-start') && date.start >= scale.displayed[0])
        handle('resize-start', first, lane - offset, es ? 'Ajustar inicio' : 'Resize start', date.start);
      if (canResize(potential, 'resize-end') && date.end <= scale.displayed[1])
        handle('resize-end', last, lane + offset, es ? 'Ajustar fin' : 'Resize end', date.end);
    }
    if (focusAction) {
      const control = editor?.querySelector<SVGGElement>(`[data-gantt-edit="${focusAction}"]`);
      focusAction = undefined;
      if (control) control.focus({preventScroll: true}); else restoreFocus();
    }
  }

  function proposal(selection: Selection, action: Action, delta: number, source: ChartGanttTaskEdit['source'], row?: string): ChartGanttTaskEdit | undefined {
    const task = selection.observation.gantt!, before = placement(task);
    const {step, rules, offset, bounds, peers} = selection;
    const snapped = Number.isFinite(delta) ? Math.round(delta / step) * step : delta;
    const amount = action === 'move' ? clamp(snapped, offset[0], offset[1]) : snapped;
    const after = ganttEditedPlacement(before, action, amount, bounds, rules.minDuration ?? 0, rules.move !== false, row);
    if (before.start === after.start && before.end === after.end && before.resourceId === after.resourceId) return undefined;
    const kind = before.start === after.start && before.end === after.end && before.resourceId !== after.resourceId ? 'reassign' : action;
    const related = kind === 'move' && peers.length ? peers.map(({id, date}): ChartGanttTaskChange => Object.freeze({
      taskId: id, previous: Object.freeze(date),
      next: Object.freeze({...date, start: date.start + amount, end: date.end + amount}),
    })) : undefined;
    return Object.freeze({taskId: task.id, action: kind, source, previous: Object.freeze(before), next: Object.freeze(after),
      ...(related ? {related: Object.freeze(related)} : {})});
  }

  function down(event: PointerEvent): void {
    if (drag?.pointer === event.pointerId) cancel();
    if (drag || event.button !== 0 || !event.isPrimary) return;
    suppressClick = false;
    const context = get(), element = (event.target as Element).closest?.('[data-gantt-edit]');
    if (!context.options || !context.svg || !element && event.pointerType !== 'mouse') return;
    const pick = element ? selected : editable(locate(event), context);
    if (!pick) return;
    const action = element?.getAttribute('data-gantt-edit') as Action | null ?? 'move';
    if (action === 'move' ? !moveEnabled(pick) : !canResize(pick, action)) return;
    begin();
    const box = context.svg.getBoundingClientRect(), marks = context.svg.querySelector('[data-layer="marks"]');
    if (!marks || !box.width || !box.height) return;
    const ghost = node('g', {'data-gantt-edit-preview': '', 'pointer-events': 'none'});
    marks.append(ghost);
    drag = {pointer: event.pointerId, x: event.clientX, y: event.clientY, box, selection: pick, action, ghost, moved: false, previewed: false};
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
    const row = action === 'move' && selection.rules.reassign !== false ? resourceRow(context, scale, lane) : undefined;
    const time = delta / scale.timeLength * (scale.displayed[1] - scale.displayed[0]) * scale.direction;
    return {edit: proposal(selection, action, time, 'pointer', row?.id), lane: row?.center ?? (scale.vertical ? observation.x : observation.y)};
  }

  function drawPreview(session: Session, primary: Placement, lane: number, related: ChartGanttTaskEdit['related']): void {
    const {scale, context, observation, peers} = session.selection;
    const live = context.options?.livePreview === true;
    const bars = [{date: primary, lane, observation}];
    if (session.action === 'move') {
      const placements = related && new Map(related.map(change => [change.taskId, change.next]));
      for (const peer of peers) {
        const item = peer.observation;
        if (item) bars.push({date: placements?.get(peer.id) ?? peer.date, lane: scale.vertical ? item.x : item.y, observation: item});
      }
    }
    const livePaint = 'var(--nc-focus, #2563eb)';
    session.ghost.toggleAttribute('data-live', live);
    const nodes = bars.flatMap(bar => {
      const start = at(scale, bar.date.start), end = at(scale, bar.date.end);
      const first = Math.min(start, end), length = Math.max(4, Math.abs(end - start));
      const thickness = Math.min(22, scale.laneLength / (context.frame.ganttRows?.count || 1) * .75);
      if (live && bar.observation.gantt?.milestone) {
        const {x, y} = point(scale, start, bar.lane), radius = Math.max(3, thickness / 3);
        return [node('path', {d: `M${x},${y-radius} L${x+radius},${y} L${x},${y+radius} L${x-radius},${y} Z`})];
      }
      const rect = (time: number, width: number, opacity: number) => {
        const size = point(scale, width, thickness);
        return node('rect', {...point(scale, time, bar.lane - thickness / 2), width: size.x, height: size.y, rx: 2,
          ...(live ? {fill: livePaint, 'fill-opacity': opacity} : {})});
      };
      const barNode = rect(first, length, .42);
      const completed = bar.observation.gantt?.completed ?? 0;
      if (!live || completed <= 0) return [barNode];
      const progressEnd = at(scale, bar.date.start + (bar.date.end - bar.date.start) * completed);
      return [barNode, rect(Math.min(start, progressEnd), Math.abs(progressEnd - start), .86)];
    });
    session.ghost.replaceChildren(...nodes);
  }

  function emitProgress(session: Session, phase: ChartGanttDragEvent['phase'], proposal?: ChartGanttTaskEdit): void {
    progress(Object.freeze({phase, taskId: session.selection.observation.gantt!.id, action: session.action,
      ...(proposal ? {proposal} : {})}));
  }

  function sameEdit(first: ChartGanttTaskEdit | undefined, second: ChartGanttTaskEdit | undefined): boolean {
    if (!first || !second) return first === second;
    return first.next.start === second.next.start && first.next.end === second.next.end && first.next.resourceId === second.next.resourceId;
  }

  function move(event: PointerEvent): void {
    const session = drag;
    if (!session || event.pointerId !== session.pointer) return;
    if (event.pointerType !== 'touch' && (event.buttons & 1) === 0) { cancel(); return; }
    event.stopImmediatePropagation();
    if (!session.moved) {
      if (Math.hypot(event.clientX - session.x, event.clientY - session.y) <= (session.selection.context.options?.dragThreshold ?? 4)) return;
      session.moved = suppressClick = true;
      emitProgress(session, 'start');
      if (drag !== session) return;
    }
    const {edit, lane} = read(session, event);
    if (session.previewed && sameEdit(session.last, edit)) return;
    session.previewed = true;
    if (edit) session.last = edit; else delete session.last;
    drawPreview(session, edit?.next ?? placement(session.selection.observation.gantt!), lane, edit?.related);
    emitProgress(session, 'preview', edit);
  }

  function finish(): Session | undefined {
    const session = drag;
    if (!session) return;
    drag = undefined;
    session.ghost.remove();
    if (target.hasPointerCapture(session.pointer)) target.releasePointerCapture(session.pointer);
    return session;
  }

  function cancel(): void {
    const session = finish();
    if (session?.moved) emitProgress(session, 'cancel');
  }

  function up(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointer) return;
    event.stopImmediatePropagation();
    const session = drag;
    const edit = session.moved ? read(session, event).edit : undefined;
    finish();
    if (edit) emit(edit);
    else if (session.moved) emitProgress(session, 'cancel');
  }

  function key(event: KeyboardEvent): void {
    if (event.key === 'Escape' && drag) { cancel(); event.stopImmediatePropagation(); return; }
    if (!(event.target instanceof win.Element) || !editor?.contains(event.target)) return;
    const action = (event.target as Element).getAttribute?.('data-gantt-edit') as Action | null;
    if (!action || !selected || !selected.context.keyboard) return;
    const logical = selected.scale.vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const other = selected.scale.vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    let delta = 0, resource: string | undefined;
    if (logical.includes(event.key)) delta = (event.key === logical[0] ? -1 : 1) * selected.scale.direction * selected.step;
    else if (event.key === 'Home' || event.key === 'End') delta = event.key === 'Home' ? -Infinity : Infinity;
    else if (action === 'move' && other.includes(event.key) && selected.rules.reassign !== false &&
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
