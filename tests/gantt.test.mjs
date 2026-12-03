
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chartCapabilities, chartTypes, describeChartData, exportChartCsv, planWebChart, renderChartSvg} from '../dist/index.js';
import {ganttDefaultPresets, ganttPresetLabel, ganttPresetWindow} from '../dist/gantt-range.js';
import {addGanttTask, applyGanttTaskEdit, removeGanttTask} from '../dist/index.js';
import {ganttEditedPlacement} from '../dist/gantt-edit.js';
import {chartSvg} from '../dist/svg.js';
import {ganttTimelineRows} from '../dist/gantt-timeline.js';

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

test('renders three calendar rows and adds distinct seconds as the viewport narrows', () => {
  const start = Date.UTC(2026, 1, 16, 23, 58), end = start + 5 * 60_000;
  const schedule = {
    type: 'gantt', axes: {x: {type: 'time', domain: [start, end]}},
    tasks: [{id: 'part', label: 'Part', start, end}],
  };
  const timeline = {...options, gantt: {timeline: {}}};
  const svg = renderChartSvg(schedule, timeline, {instanceId: 'gantt-timeline'});
  assert.equal(svg.status, 'ok');
  assert.deepEqual([...svg.value.matchAll(/data-gantt-timeline-row="([^"]+)"/g)].map(match => match[1]), ['day', 'hour', 'minute']);
  const zoom = planWebChart(schedule, {...timeline, viewport: {axes: 'x', value: {x: [start + 13_000, start + 34_000]}}}, size);
  assert.equal(zoom.status, 'ok');
  const header = ganttTimelineRows(zoom.value, timeline);
  const plot = zoom.value.viewport.plot;
  assert.equal(header.x, plot.x);
  assert.equal(header.width, plot.width);
  const minuteRow = header.rows[2];
  assert(minuteRow.cells.some(cell => cell.label === '23:58:20'));
  assert.equal(minuteRow.cells[0].x, plot.x);
  assert(Math.abs(minuteRow.cells.at(-1).x + minuteRow.cells.at(-1).width - plot.x - plot.width) < 1e-8);
  assert.equal(planWebChart(schedule, {...timeline, viewport: undefined}, size).status, 'invalid');
  const outOfOrder = {...options, gantt:{timeline:{levels:[{unit:'hour'},{unit:'day'}]}}};
  assert.equal(planWebChart(schedule, outOfOrder, size).diagnostic.reason, 'INVALID_GANTT_TIMELINE_LEVELS');
});

test('keeps both occurrences of a repeated local hour aligned with the time plot', () => {
  const start = Date.UTC(2026, 9, 25), end = start + 4 * 3_600_000;
  const schedule = {
    type: 'gantt', axes: {x: {type: 'time', domain: [start, end], reversed: true}},
    tasks: [{id: 'overnight', label: 'Overnight', start, end}],
  };
  const timeline = {...options, gantt: {timeline: {timeZone: 'Europe/Madrid', levels: [{unit: 'hour'}]}}};
  const plan = planWebChart(schedule, timeline, size);
  assert.equal(plan.status, 'ok');
  const cells = ganttTimelineRows(plan.value, timeline).rows[0].cells;
  assert.deepEqual(cells.map(cell => cell.label), ['02:00', '02:00', '03:00', '04:00']);
  assert(cells[0].x > cells[1].x);
});

test('exports configured bar corners and side table fills and text', () => {
  const configured = {...options, gantt: {
    barHeightRatio: 'auto', barCornerRadius: 0, columns: [{field: 'label', heading: 'Work lanes'}],
    labels: [{taskId:'release', text:'Batch E', placement:'inside'}],
    taskStyles: [{taskId:'release', color:'#507D42'}],
    tableStyle: {
      headerBackground: '#D9E5F5', rowBackground: '#F3F6FB', alternateRowBackground: '#E5EDF8',
      headerText: {color: '#203251', fontSize: 13},
      rows: [{rowId: 'release', background: '#E0F7F1', text: {color: '#345648', fontWeight: 700}}],
    },
  }};
  const svg = renderChartSvg(data, configured, {instanceId: 'gantt-table-styles'});
  assert.equal(svg.status, 'ok');
  assert.match(svg.value, /data-gantt-task-bar="release"[^>]+rx="0"/);
  assert.match(svg.value, /data-gantt-table-header=""[^>]+fill="#D9E5F5"/);
  assert.match(svg.value, /data-gantt-table-row="release"[^>]+fill="#E0F7F1"/);
  assert.match(svg.value, /fill="#203251" font-size="13"[^>]*>Work lanes<\/text>/);
  assert.match(svg.value, /fill="#345648" font-size="12" font-weight="700"[^>]*>Release<\/text>/);
  const inside = /data-gantt-task-label="release"[^>]*>(.*?)<\/g>/.exec(svg.value)?.[1];
  assert.match(inside, /Batch E/);
  assert.doesNotMatch(inside, /stroke=/);
  const round = renderChartSvg(data, {...configured, gantt: {...configured.gantt, barHeightRatio: .65, barCornerRadius: 4}}, {instanceId: 'gantt-round'});
  assert.equal(round.status, 'ok');
  assert.match(round.value, /data-gantt-task-bar="release"[^>]+rx="4"/);
});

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

test('validates inherited bounds and applies group edits atomically', () => {
  const editing = {minStart: day, maxEnd: 7 * day, resizeStart: false, livePreview: true, dragThreshold: 16,
    tasks: [{taskId: 'design', group: 'phase', maxEnd: 4 * day}, {taskId: 'ready', group: 'phase', resizeEnd: false}]};
  assert.equal(planWebChart(data, {...options, gantt: {editing}}, size).status, 'ok');
  for (const invalid of [{...editing, tasks: [editing.tasks[0], editing.tasks[0]]},
    {...editing, tasks: [{taskId: 'design', maxEnd: 0}]}, {...editing, dragThreshold: -1}]) {
    assert.equal(planWebChart(data, {...options, gantt: {editing: invalid}}, size).diagnostic.reason, 'INVALID_GANTT_EDITING');
  }
  const related = [{taskId: 'ready', previous: {start: 4 * day, end: 4 * day}, next: {start: 5 * day, end: 5 * day}}];
  const edit = {taskId: 'design', action: 'move', source: 'keyboard',
    previous: {start: day, end: 3 * day}, next: {start: 2 * day, end: 4 * day}, related};
  const applied = applyGanttTaskEdit(data, edit);
  assert.equal(applied.status, 'ok');
  assert.equal(applied.value.tasks.find(task => task.id === 'ready').start, 5 * day);
  assert.equal(applied.value.tasks.find(task => task.id === 'design').start, 2 * day);
  assert.equal(applyGanttTaskEdit(data, {...edit, related: [{...related[0], previous: {start: 2 * day, end: 2 * day}}]}).diagnostic.reason,
    'GANTT_EDIT_STALE_TASK');
  assert.equal(applyGanttTaskEdit(data, {...edit, related: [edit]}).diagnostic.reason, 'INVALID_GANTT_TASK_EDIT');
  assert.equal(data.tasks.find(task => task.id === 'design').start, day);
});

test('adding or removing a task preserves source objects and cleans dangling dependencies', () => {
  assert.equal(addGanttTask(data, data.tasks[0]).diagnostic.reason, 'INVALID_GANTT_NEW_TASK_ID');
  assert.equal(removeGanttTask(data, 'phase').diagnostic.reason, 'GANTT_TASK_HAS_CHILDREN');
  const added = addGanttTask(data, {id: 'new', label: 'New', start: day, end: 2 * day,
    dependencies: [{from: 'design', routing: 'straight'}]});
  const removed = removeGanttTask(added.value, 'design');
  assert.deepEqual(removed.value.tasks.find(task => task.id === 'new').dependencies, []);
  assert.deepEqual(removed.value.tasks.find(task => task.id === 'ready').dependencies, []);
  assert.equal(removed.value.tasks.find(task => task.id === 'release'), data.tasks.at(-1));
  assert.equal(planWebChart(removed.value, options, size).status, 'ok');
  const summary = {...data, tasks: [{id: 'phase', label: 'Phase', summary: 'children'}, data.tasks[1]]};
  assert.equal(removeGanttTask(summary, 'design').diagnostic.reason, 'GANTT_SUMMARY_REQUIRES_CHILD');
});

test('renders custom Gantt cells and optional label symbols with safe SVG text', () => {
  const gantt = {columns: [{field: 'custom', heading: 'Quality <check>', width: 150, format: 'percent', values: [{rowId: 'design', value: 0.5}]}],
    labels: [{taskId: 'ready', text: 'Ready & reviewed', symbol: 'flag'}]};
  const output = renderChartSvg(data, {...options, gantt}, {instanceId: 'gantt-custom'});
  assert.equal(output.status, 'ok');
  assert.match(output.value, /Quality &lt;check&gt;|Quality &lt;ch…/);
  assert.match(output.value, /50%/);
  assert.match(output.value, /data-gantt-task-label="ready"/);
  assert.match(output.value, /Ready &amp; reviewed/);
  assert.equal(renderChartSvg(data, {...options, gantt: {...gantt, columns: [{...gantt.columns[0],
    values: [{rowId: 'design', value: 'half'}]}]}}, {instanceId: 'invalid'}).diagnostic.reason, 'INVALID_GANTT_COLUMN_FORMAT');
});

test('clips patterned row bands and preserves second precision in a production schedule', () => {
  const schedule = {
    type: 'gantt', axes: {x: {type: 'time', domain: [0, 180000]}},
    resources: [{id: 'line', label: 'Line 01'}, {id: 'idle', label: 'Idle line'}],
    tasks: [{id: 'part', label: 'P-01', resourceId: 'line', start: 13000, end: 100000}],
  };
  const production = {...options, viewport: {axes: 'x', value: {x: [30000, 120000]}},
    formatting: {date: {hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}},
    gantt: {rowHeight: 64, taskStyles: [{taskId: 'part', color: '#83ccb9', pattern: 'dots'}],
      labels: [{taskId: 'part', placement: 'inside'}],
      rowBands: [
        {id: 'control', rowId: 'idle', from: 15000, to: 87000, pattern: 'crosshatch', label: 'QC <check>'},
        {id: 'outside', rowId: 'line', from: 130000, to: 150000, pattern: 'diagonal'},
      ]},
  };
  const output = renderChartSvg(schedule, production, {instanceId: 'production'});
  assert.equal(output.status, 'ok');
  const band = output.value.match(/data-gantt-row-band="control"[^>]*>.*?<\/g>/)?.[0];
  assert.match(band, /QC &lt;check&gt; · 00:00:15 – 00:01:27/);
  assert.match(band, /<rect x="8"[^>]*fill="url\(#production-gantt-pattern-0\)"/);
  assert.match(band, /<path d="M[^M"]+" fill="none" stroke="[^"]+" stroke-dasharray="4 3"/);
  assert.doesNotMatch(output.value, /data-gantt-row-band="outside"/);
  assert.match(output.value, /data-gantt-task-bar="part"[^>]*fill="url\(#production-gantt-pattern-1\)"/);
  assert.match(output.value, /data-gantt-task-label="part"/);
  assert.equal((output.value.match(/<pattern /g) ?? []).length, 2);
  const invalid = {...production, gantt: {...production.gantt, rowBands: [{...production.gantt.rowBands[0], to: 5000}]}};
  assert.equal(renderChartSvg(schedule, invalid, {instanceId: 'production'}).diagnostic.reason, 'INVALID_GANTT_ROW_BAND');
});

test('batches dense disjoint live Gantt fills while preserving exact SVG export and overlap layering', () => {
  const tasks = Array.from({length: 300}, (_, i) => ({id: 'p' + i, label: 'Part ' + i,
    resourceId: 'line', start: i * 2, end: i * 2 + 1}));
  const production = {...options, gantt: {
    taskStyles: tasks.map(({id: taskId}, i) => ({taskId, pattern: i % 2 ? 'dots' : 'diagonal'})),
    labels: tasks.map(({id: taskId}) => ({taskId, placement: 'inside'})),
  }};
  const schedule = {type: 'gantt', resources: [{id: 'line', label: 'Line'}],
    axes: {x: {type: 'linear', domain: [0, 600]}}, tasks};
  const plan = planWebChart(schedule, production, size);
  assert.equal(plan.status, 'ok');
  assert.equal(plan.value.observations.length, 300);
  const live = chartSvg(plan.value, production, 'batched', undefined, [], new Map());
  assert.equal((live.match(/data-gantt-bar-count="150"/g) ?? []).length, 2);
  assert.equal((live.match(/<pattern /g) ?? []).length, 2);
  assert.doesNotMatch(live, /data-gantt-task-bar=/);
  const exported = renderChartSvg(schedule, production, {instanceId:'unbatched'});
  assert.equal(exported.status, 'ok');
  assert.equal((exported.value.match(/data-gantt-task-bar=/g) ?? []).length, 300);
  const overlapping = planWebChart({...schedule, tasks: tasks.map(task => ({...task, start: 5, end: 105}))}, production, size);
  assert.equal(overlapping.status, 'ok');
  const overlapped = chartSvg(overlapping.value, production, 'overlap', undefined, [], new Map());
  assert.match(overlapped, /data-gantt-occluded-count="299"/);
  assert.match(overlapped, /data-gantt-task-bar="p299"/);
  const translucent = {...production, gantt: {...production.gantt,
    taskStyles: [...production.gantt.taskStyles.slice(0, -1), {taskId: 'p299', color: '#83ccb980'}]}};
  const uncollapsed = chartSvg(overlapping.value, translucent, 'transparent-overlap', undefined, [], new Map());
  assert.equal((uncollapsed.match(/data-gantt-task-bar=/g) ?? []).length, 300);
  assert.equal((overlapped.match(/data-gantt-task-label=/g) ?? []).length, 1);
  const all = chartSvg(overlapping.value, {...production, appearance: {dataLabelLayout: 'all'}},
    'all-overlap', undefined, [], new Map());
  assert.equal((all.match(/data-gantt-task-label=/g) ?? []).length, 300);
});
