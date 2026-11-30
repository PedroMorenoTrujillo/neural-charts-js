
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chartCapabilities, chartTypes, describeChartData, exportChartCsv, planWebChart, renderChartSvg} from '../dist/index.js';
import {ganttDefaultPresets, ganttPresetLabel, ganttPresetWindow} from '../dist/gantt-range.js';
import {applyGanttTaskEdit} from '../dist/index.js';
import {ganttEditedPlacement} from '../dist/gantt-edit.js';

const day = 86_400_000;
const data = {
  type: 'gantt',
  axes: {x: {type: 'time', domain: [0, 8 * day]}},
  tasks: [
    {id: 'phase', label: 'Delivery & launch', start: 0, end: 6 * day, completed: 0.5},
    {id: 'design', label: 'Design', parentId: 'phase', start: day, end: 3 * day, completed: 0},
    {id: 'ready', label: 'Ready', parentId: 'phase', start: 4 * day, milestone: true, dependencies: ['design']},
    {id: 'review', label: 'Review at an instant', start: 5 * day, end: 5 * day, dependencies: ['ready']},
    {id: 'release', label: 'Release', start: 6 * day, end: 7 * day, dependencies: ['review']},
  ],
};
const size = {width: 680, height: 380};
const options = {title: 'Release plan', width: 760, height: 380, viewport: {axes: 'x'}};

test('plans Gantt via the public Web dispatcher and exposes the x-only capability', () => {
  assert(chartTypes.includes('gantt'));
  assert.deepEqual(chartCapabilities.gantt, {axes: 'cartesian', viewport: 'x', measured: true});
  const result = planWebChart(data, options, size);
  assert.equal(result.status, 'ok');
  assert.equal(result.value.family, 'gantt');
  assert.deepEqual(result.value.ganttTasks.map(task => [task.id, task.depth]), [
    ['phase', 0], ['design', 1], ['ready', 1], ['review', 0], ['release', 0],
  ]);
  assert.deepEqual(result.value.ganttDependencies.map(({fromId, toId}) => [fromId, toId]), [
    ['design', 'ready'], ['ready', 'review'], ['review', 'release'],
  ]);
  assert.equal(result.value.observations[2].gantt.milestone, true);
  assert.equal(result.value.observations[1].interval.completed, 0);
  assert.equal(planWebChart(data, {...options, viewport: {axes: 'xy'}}, size).status, 'invalid');
});

test('hides graphical descendants on collapse while preserving their original table and CSV values', () => {
  const collapsed = {...data, tasks: data.tasks.map(task => task.id === 'phase' ? {...task, collapsed: true} : task)};
  const result = planWebChart(collapsed, options, size);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.observations.map(point => point.id.pointId), ['phase', 'review', 'release']);
  assert.deepEqual(result.value.ganttDependencies.map(({fromId, toId}) => [fromId, toId]), [['review', 'release']]);
  const table = describeChartData(collapsed, [], 'es');
  assert.equal(table.status, 'ok');
  assert(table.value.columns.includes('Inicio (UTC)'));
  assert(table.value.columns.includes('Fin (UTC)'));
  assert.deepEqual(table.value.rows.map(row => row.at(-1)), ['Sí', 'No', 'No', 'Sí', 'Sí']);
  assert.equal(table.value.rows[1][table.value.columns.indexOf('Inicio (UTC)')], '1970-01-02T00:00:00.000Z');
  assert.equal(table.value.rows[2][table.value.columns.indexOf('dependencies')], '["design"]');
  const csv = exportChartCsv(collapsed);
  assert.equal(csv.status, 'ok');
  assert.match(csv.value, /"Design"/);
  assert.match(csv.value, /"1970-01-02T00:00:00.000Z"/);
  assert.deepEqual(describeChartData(collapsed, ['tasks']).value.rows.map(row => row.at(-1)), Array(5).fill('No'));
});

test('exports Gantt backgrounds, milestones, links and an exact selected task outline', () => {
  const svg = renderChartSvg(data, {
    ...options,
    selectedPoints: [{seriesId: 'tasks', pointId: 'release'}],
    appearance: {dataLabels: true},
  }, {instanceId: 'gantt-export'});
  assert.equal(svg.status, 'ok');
  assert.match(svg.value, /data-gantt-dependencies="3" aria-hidden="true" pointer-events="none"/);
  assert.match(svg.value, /data-gantt-background=""/);
  assert.match(svg.value, /data-gantt-milestones=""/);
  assert(svg.value.indexOf('data-gantt-dependencies') < svg.value.indexOf('data-gantt-background'));
  assert.match(svg.value, /Delivery &amp; launch/);
  assert.match(svg.value, /<rect data-observation="4" [^>]*fill="none" stroke="#[\da-f]+" stroke-width="2\.5"/i);
});

test('renders resource lanes, connector overrides and side columns through the Web contracts', () => {
  const schedule = {...data, resources: [{id: 'studio', label: 'Studio'}, {id: 'crew', label: 'Crew'}],
    tasks: [
      {id: 'first', label: 'First', resourceId: 'studio', start: day, end: 3 * day},
      {id: 'second', label: 'Second', resourceId: 'studio', start: 4 * day, end: 5 * day, completed: 0.25,
        dependencies: [{from: 'first', color: '#17349b', dash: 'dashed', width: 3}]},
    ]};
  const frame = planWebChart(schedule, options, size);
  assert.equal(frame.status, 'ok');
  assert.deepEqual(frame.value.yLabels.map(row => row.label), ['Studio', 'Crew']);
  assert.equal(frame.value.observations[0].y, frame.value.observations[1].y);
  const svg = renderChartSvg(schedule, {...options, gantt: {groupBy: 'task', columns: [
    {field: 'label', heading: 'Task'}, {field: 'completed', heading: 'Progress'},
  ]}}, {instanceId: 'gantt-columns'});
  assert.equal(svg.status, 'ok');
  assert.match(svg.value, /data-gantt-columns=""/);
  assert.match(svg.value, /<title>Progress<\/title>/);
  assert.match(svg.value, /25%/);
  assert.match(svg.value, /stroke="#17349b" stroke-width="3" stroke-dasharray="6 4"/);
});

test('displays the Gantt time axis vertically and keeps visible tasks selectable', () => {
  const vertical = {...options, gantt: {orientation: 'vertical'}, axes: {x: {title: 'Time axis'}, y: {title: 'Task axis'}}};
  const frame = planWebChart(data, vertical, size);
  assert.equal(frame.status, 'ok');
  assert.equal(frame.value.ganttRows.orientation, 'vertical');
  assert.notEqual(frame.value.observations[0].x, frame.value.observations[1].x);
  const svg = renderChartSvg(data, vertical, {instanceId: 'gantt-vertical'});
  assert.equal(svg.status, 'ok');
  assert.match(svg.value, /<text[^>]+transform="rotate\(-90,[^"]+"[^>]*>Time axis<\/text>/);
  assert.match(svg.value, /<title>Delivery &amp; launch<\/title>/);
});

test('requires a time viewport and positive durations for the Gantt navigator', () => {
  const navigator = {presets: [{label: 'One day', span: day}]};
  assert.equal(planWebChart(data, {...options, viewport: {axes: 'x'}, gantt: {navigator}}, size).status, 'ok');
  assert.equal(planWebChart(data, {gantt: {navigator}}, size).diagnostic.reason, 'GANTT_NAVIGATOR_REQUIRES_TIME_VIEWPORT');
  assert.equal(planWebChart(data, {...options, viewport: {axes: 'x'}, gantt: {
    navigator: {presets: [{label: 'Zero', span: 0}]},
  }}, size).diagnostic.reason, 'INVALID_GANTT_PRESET');
  assert.equal(planWebChart(data, {...options, gantt: {navigator: {presets: [{unit: 'month', amount: 2}]} }}, size).status, 'ok');
  assert.equal(planWebChart(data, {...options, gantt: {navigator: {presets: [{unit: 'month', amount: 0}]} }}, size).diagnostic.reason, 'INVALID_GANTT_PRESET');
  assert.equal(planWebChart({...data, axes: {x: {...data.axes.x, type: 'linear'}}}, {
    ...options, gantt: {navigator: {presets: [{unit: 'year'}]}},
  }, size).diagnostic.reason, 'GANTT_CALENDAR_PRESETS_REQUIRE_TIME_AXIS');
});

test('calendar presets clamp month ends and preserve UTC time across leap years', () => {
  const timestamp = (value) => Date.parse(value);
  const min = timestamp('2023-01-01'), max = timestamp('2025-12-31');
  function range(preset, end, expected, minimum = min) {
    assert.deepEqual(ganttPresetWindow(preset, minimum, max, timestamp(end), 0), expected.map(timestamp));
  }
  range({unit: 'month'}, '2024-03-31T14:30:00Z', ['2024-02-29T14:30:00Z', '2024-03-31T14:30:00Z']);
  range({unit: 'year'}, '2024-02-29', ['2023-02-28', '2024-02-29']);
  range({unit: 'month'}, '2024-02-01', ['2024-01-31', '2024-02-29'], timestamp('2024-01-31'));
  range({unit: 'day', amount: 10}, '2025-03-12T23:00:00Z', ['2025-03-02T23:00:00Z', '2025-03-12T23:00:00Z']);
  range({label: 'Fixed', span: 3 * day}, '2025-03-12', ['2025-03-09', '2025-03-12']);
  assert.deepEqual(ganttDefaultPresets.map(preset => ganttPresetLabel(preset, 'es')), ['Día', 'Semana', 'Mes', 'Año']);
  assert.equal(ganttPresetLabel({unit: 'month', amount: 2}, 'en'), '2 months');
  assert.equal(ganttPresetLabel({unit: 'week', label: 'Sprint'}, 'es'), 'Sprint');
});

test('Gantt editing validates its viewport, step and operation switches', () => {
  const editing = {step: day, minDuration: day, resize: false};
  assert.equal(planWebChart(data, {...options, gantt: {editing}}, size).status, 'ok');
  assert.equal(planWebChart(data, {gantt: {editing}}, size).diagnostic.reason, 'GANTT_EDITING_REQUIRES_TIME_VIEWPORT');
  assert.equal(planWebChart(data, {...options, gantt: {editing: {step: 0}}}, size).diagnostic.reason, 'INVALID_GANTT_EDITING');
  assert.equal(planWebChart(data, {...options, gantt: {editing: {reassign: 'yes'}}}, size).diagnostic.reason, 'INVALID_GANTT_EDITING');
});

test('clips moves and resizing to the timeline and preserves duration on resource-only changes', () => {
  const placement = {start: 20, end: 45, resourceId: 'a'};
  assert.deepEqual(ganttEditedPlacement(placement, 'move', 100, [0, 100], 10, true, 'b'), {start: 75, end: 100, resourceId: 'b'});
  assert.deepEqual(ganttEditedPlacement(placement, 'move', 100, [0, 100], 10, false, 'b'), {...placement, resourceId: 'b'});
  assert.deepEqual(ganttEditedPlacement(placement, 'resize-start', 100, [0, 100], 10, true), {...placement, start: 35});
  assert.deepEqual(ganttEditedPlacement(placement, 'resize-end', -100, [0, 100], 10, true), {...placement, end: 30});
  assert.deepEqual(ganttEditedPlacement({start: 1, end: 3}, 'resize-end', -20, [0, 100], 10, true), {start: 1, end: 3});
});

test('applies edits immutably and retains milestone semantics and untouched task fields', () => {
  const resources = [{id: 'studio', label: 'Studio'}, {id: 'booth', label: 'Booth'}];
  const tasks = [{id: 'task', label: 'Assembly', resourceId: 'studio', start: day, end: 3 * day, completed: 0.5},
    {id: 'meeting', label: 'Handover', resourceId: 'booth', start: 4 * day, milestone: true, dependencies: ['task']}];
  const schedule = {...data, resources, tasks};
  const edit = {taskId: 'task', action: 'move', source: 'pointer', previous: {start: day, end: 3 * day, resourceId: 'studio'},
    next: {start: 2 * day, end: 4 * day, resourceId: 'booth'}};
  const result = applyGanttTaskEdit(schedule, edit);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.tasks[0], {...tasks[0], ...edit.next});
  assert.equal(result.value.tasks[1], tasks[1]);
  assert.equal(schedule.tasks[0].start, day);
  assert.equal(applyGanttTaskEdit(result.value, edit).diagnostic.reason, 'GANTT_EDIT_STALE_TASK');
  assert.equal(applyGanttTaskEdit(schedule, {...edit, next: {...edit.next, resourceId: 'unknown'}}).diagnostic.reason, 'INVALID_GANTT_TASK_EDIT');
  const milestone = {taskId: 'meeting', action: 'move', source: 'keyboard', previous: {start: 4 * day, end: 4 * day, resourceId: 'booth'},
    next: {start: 5 * day, end: 5 * day, resourceId: 'booth'}};
  const moved = applyGanttTaskEdit(result.value, milestone);
  assert.equal(moved.status, 'ok');
  assert.deepEqual(moved.value.tasks[1], {...tasks[1], start: 5 * day});
  assert.equal(planWebChart(moved.value, options, size).status, 'ok');
});
