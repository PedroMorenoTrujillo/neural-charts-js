# Web consumption contract

Neural Charts Web provides ESM JavaScript and TypeScript declarations. It uses @neural-charts/core for scales, layouts and data calculations.

## Installation and boundaries

Run `npm install @neural-charts/web` in your application. npm installs Core automatically.

Public entrypoints:

| Import | Purpose |
| --- | --- |
| `@neural-charts/web` | Full catalogue, pure planning, mounting, exports, synchronization, types |
| `@neural-charts/web/cartesian` | `createCartesianChart`, `createLineChart`, `createColumnChart`, `createBarChart`, and pure `renderCartesianChartSvg` using the public Cartesian Core planner |
| `@neural-charts/web/financial` | `createFinancialChart` using the public financial Core planner |

The granular entries remove unrelated engines. Cartesian still shares its ordered-family capabilities; it is not represented as an individually isolated Line engine. Raw/gzip/Brotli and actual module contributions are recorded by `tooling/verify.mjs`. Historical B/C budgets remain pending; no budget is changed by creating a new measurement scenario.

## Data and presentation

`ChartData` is a readonly discriminated union. `type` selects a supported family. Series and points have stable IDs; category labels are presentation, not unique identity. Axes in data describe the represented domain. `ChartOptions` owns titles, descriptions, layout, palette, labels, axes presentation, legend, tooltip, animation, references, selection and viewport.

`planWebChart(data, options, size, hiddenSeriesIds?, ports?)` returns a contained result. `createChart(host, data, options, mount)` returns either `{status:'ok', value:controller}` or `{status:'invalid', diagnostic}`. An invalid update preserves the previous valid render.

Default resource limits remain 10,000 points and 64 categories. Explicit `capacity` permits up to 50,000 points and 10,000 categories through Web where the selected Core family supports them. Larger limits are not silently enabled. Line and Column capacity scenarios are tested independently; a family with a narrower contract still returns a diagnostic.

### Gantt schedules

Use the main entrypoint and type the data as `ChartGanttData`. Set `axes.x.type` to `'time'` for UTC timestamps or `'linear'` for numeric intervals. Each task has a stable `id`, a `label` and a `start`. A regular task has an `end` and may have `completed` between zero and one. A milestone sets `milestone: true` and has a start date only.

Link predecessor tasks by ID in `dependencies`. Use `parentId` for hierarchy and set `collapsed: true` on a parent to hide its descendants. Pass a new data object to `update` when the group changes. The time scale and original table and CSV rows are preserved when a group is collapsed. The chart displays predecessor names in detail and exposes the visible links and task summaries on `getFrame()`. Use `viewport: {axes: 'x'}` to enable time navigation. Up and Down move through the plotted tasks.

Long schedules scroll vertically and keep the time axis in view. Configure the minimum row height through `ChartGanttOptions.rowHeight` (16–96 px, default 24). Gantt accepts 10,000 tasks by default and up to 100,000 through `capacity.points`. For example:

```ts
import type { ChartOptions } from '@neural-charts/web';

const options: ChartOptions<'gantt'> = {
  height: 440,
  gantt: {rowHeight: 28},
  capacity: {points: 100_000},
  viewport: {axes: 'x'},
};
```

The row viewport draws only the current slice and links whose endpoints are visible. SVG and PNG capture the current view. The original-data table and CSV include all input tasks. The same options can be bound to the Angular component.

Use `summary: 'children'` to derive a parent interval from the earliest scheduled descendant start and latest descendant end. Collapsing a phase keeps those bounds. To show assignments on shared rows, declare `data.resources` with stable `id` and `label` values, then set `resourceId` on tasks. Resource rows follow the order of `data.resources` and include empty resources. Set `gantt.groupBy: 'task'` to show every task on its own row.

`gantt.columns` adds a grid beside the timeline. Choose `label`, `start`, `end`, `completed` or `resource` and set a `heading` and optional pixel `width` on each column. Columns require horizontal time. Use `gantt.orientation: 'vertical'` to place time on the vertical axis and the task or resource lanes across the chart. Dedicated lane scrolling keeps those columns virtualized.

Set `gantt.barHeightRatio` to `'auto'` to fill the row or use a fraction from `0.1` to `1`. For example, `0.9` leaves a small gap around each bar. Set `gantt.barCornerRadius` in pixels, with `0` for straight corners. Use `gantt.tableStyle` to set the header and row fills, alternating rows, and text alignment, color, size and weight. For example, `headerText: { align: 'center' }` centers the headings. Add entries in `tableStyle.rows` by row ID to override the fill or text style for selected rows. Set the text itself with column headings and custom column values.

Set default link styling through `gantt.connectors`. A dependency can override those defaults with `{from: 'predecessor-id', routing: 'straight', color: '#5b4bc4', dash: 'dashed', endMarker: 'arrow'}`. String dependency IDs remain valid. Routes support `straight` and `orthogonal`, and endpoints support `none`, `arrow`, `circle` and `diamond`.

Enable `gantt.navigator: {}` alongside `viewport: {axes: 'x'}` to show the schedule overview. Drag either handle or enter the start and end directly. The date inputs follow UTC on time axes. Drag the selected window or use its arrow keys to move it without changing its duration. Controlled charts receive navigator changes through the existing viewport callback.

On time axes the default shortcuts are Day, Week, Month and Year. Use `gantt.navigator.presets` to replace them. The list controls the order. Calendar shortcuts support `unit`, a positive integer `amount` (default 1) and an optional `label`. Months and years follow the UTC calendar, clamping to the last day of a shorter month. Use `{label, span}` for a fixed amount in axis units, which are milliseconds on time axes. A shortcut keeps the current end where possible. The All button restores the full range. Set `showReset: false` to hide it.

Use `gantt.timeline: {}` on a horizontal time Gantt with `viewport: {axes: 'x'}` to show day, hour and minute rows above the bars. The finest minute row adds marks at second precision when the visible range and available width allow it. Set `levels` to choose one to three units ordered from coarsest to finest, and pass `format` on a level to change its labels. Set `timeZone` on the timeline to override `formatting.date.timeZone`. Both default to UTC. The header uses the same visible range as the bars and is included in SVG export.

```ts
import type { ChartGanttTimelineOptions, ChartOptions } from '@neural-charts/web';

const timeline: ChartGanttTimelineOptions = {
  timeZone: 'Europe/Madrid',
  levels: [
    {unit: 'day', format: {weekday: 'short', day: 'numeric', month: 'short'}},
    {unit: 'hour'},
    {unit: 'minute'},
  ],
};

const ganttOptions: ChartOptions<'gantt'> = {
  viewport: {axes: 'x'},
  gantt: {timeline},
};
```

```ts
import type { ChartOptions } from '@neural-charts/web';

const options: ChartOptions<'gantt'> = {
  viewport: {axes: 'x'},
  gantt: {
    navigator: {
      presets: [
        {unit: 'day', amount: 3},
        {unit: 'week', label: '7 days'},
        {unit: 'day', amount: 10},
      ],
    },
  },
  animation: {enabled: true},
};
```

With animation enabled, changing the visible Gantt range uses a 320 ms linear transition by default. `animation.duration` overrides it. Reduced-motion preferences apply the range immediately.

#### Edit tasks

Set `gantt.editing: {}` and `viewport: {axes: 'x'}` to make visible tasks editable. Select a task to show its handles. Drag the center to move the task or drop it on another visible resource row. Drag either endpoint to change the duration. The move handle retains the duration, and a milestone has only a move handle. Unscheduled and automatically dated summary tasks remain read-only.

- Disable operations individually with `move: false`, `resize: false` or `reassign: false`. Reassignment requires resource grouping.
- Set `step` to the snap increment and `minDuration` to the shortest allowed interval. Use milliseconds on time axes and axis units on numeric axes. The default step is one day or one numeric unit.
- With a handle focused, arrow keys along the time axis change the date. With the move handle focused, arrows across the rows change the resource. Escape cancels a drag.
- In JS/TS, receive a `ChartGanttTaskEdit` with `onGanttTaskEdit`. Without that callback the renderer emits the bubbling `neural-gantt-task-edit` DOM event, which can be bound on the Angular chart. The proposal contains previous and next dates and resource IDs. Use `applyGanttTaskEdit` to create the updated data and pass it back to the chart.
- Updating an editable schedule preserves its current zoom when the timeline axis stays the same. Set an explicit viewport value or call `resetViewport()` to change the zoom.

```ts
import { applyGanttTaskEdit, createChart, type ChartGanttData } from '@neural-charts/web';

export function mountSchedule(host: HTMLElement, initial: ChartGanttData) {
  let data = initial;
  const result = createChart(host, data, {
    viewport: {axes: 'x'},
    gantt: {editing: {step: 86400000, minDuration: 86400000}},
  }, {
    instanceId: 'editable-schedule',
    onGanttTaskEdit(edit) {
      const next = applyGanttTaskEdit(data, edit);
      if (next.status === 'ok' && result.status === 'ok' && result.value.update(next.value).status === 'ok') {
        data = next.value;
      }
    },
  });
  return result;
}
```

The schedule-level options and each entry in `editing.tasks` accept `move`, `resizeStart`, `resizeEnd`, `reassign`, `step`, `minDuration`, `minStart`, and `maxEnd`. Task rules inherit unspecified properties. The endpoint-specific switch takes precedence over the shared `resize` switch. Bounds are expressed in the time axis unit, milliseconds for a UTC timeline. Group tasks with the same `group` string to move them together. The initiating task sets the snap step, the whole group shares the permitted delta, and a resource change applies only to the initiating task. The proposal's `related` array contains the other changes. Applying a stale group proposal returns an error before any task changes.

Use `dragThreshold` to choose when pointer movement becomes a drag. Use `livePreview: true` to show the proposed bars, milestones and progress over the committed schedule. The renderer emits `onGanttDrag` in JS/TS or the bubbling `neural-gantt-drag` DOM event in Angular with phases `start`, `preview`, and `cancel`. The preview contains the current proposal when a change is possible. Commit from `onGanttTaskEdit` or `neural-gantt-task-edit` after release or a keyboard adjustment.

`addGanttTask(data, task)` appends a uniquely identified task to an immutable schedule candidate. The renderer validates the candidate when it is applied. `removeGanttTask(data, taskId)` removes a leaf and any dependency links that refer to it. Removing a parent or the only child of a derived summary is rejected. Pass the successful result back to the same chart instance to retain the application's ownership of data.

Use `gantt.columns` with `field: 'custom'` to add text, numeric, percentage, or UTC date cells. Populate `values` by `rowId`, meaning the task ID in task view or resource ID in resource view. Numeric formats expect numbers and percentages use fractions. A `null` cell is blank. Columns are available with horizontal time. Set `gantt.labels` by task ID to render optional text and a circle, diamond, check mark, or flag. These labels are also rendered in SVG and PDF.

For assembly lines, group by resource and give each part a start and end. Use `gantt.taskStyles` to set the color and pattern of a bar by `taskId`. For tasks with explicit progress, the override paints the completed fill. Set `placement: 'inside'` on a task label to center it if the bar is large enough.

Use `gantt.rowBands` with `viewport.axes: 'x'` to mark an interval on a horizontal schedule row. Bands are drawn below the bars by default. Set `placement: 'above'` to draw a band over the bars and under the bar labels. Give each band a unique ID, a resource or task ID matching the grouping, and a `from` and `to` in the same units as the axis. Time axes take UTC timestamps in milliseconds. Use `formatting.date` with `hour`, `minute` and `second` to display the clock to the second. Both fills support `none`, `diagonal`, `dots` and `crosshatch`. Bands are clipped to the visible window and the boundary markers show where their actual endpoints are visible.

Add `ChartToolbarAction.Pdf` to `toolbar.actions` to enable PDF downloads in JS/TS or Angular. The default PDF rasterizes the current view. With `gantt.pdfScope: 'schedule'` the button expands collapsed phases, uses the full time extent, and paginates all rows or columns. `controller.exportPdf({scope: 'schedule', maxPages: 40})` returns an `application/pdf` Blob. Full exports default to a 200-page limit and reject a larger schedule before rasterizing. Use SVG for vector output.

## Owner lifecycle and events

`mount.instanceId` must be stable, unique in the document and match `[A-Za-z][\w-]{0,95}`. A controller offers `update`, `updateOptions`, `getFrame`, `getSelection`, `getHiddenSeriesIds`, `exportSvg`, `exportCsv`, `exportPng`, and `destroy`. `getFrame` exposes a readonly owned snapshot. Destroy disconnects its observer, listeners, gesture preview, wheel timer, animation, synchronization channel and pending exports.

Domain callbacks are `onPointActivate`, `onSelectionChange`, `onHiddenSeriesChange`, `onViewportChange`, and `onDiagnostic`. They contain logical identities and values, never business state encoded in a DOM Event. With `selectedPoints`, `hiddenSeriesIds`, or `viewport.value` supplied, the consumer owns that applied state: events are proposals. Rejected proposals do not self-apply. Without those inputs, the owner manages the corresponding local state.

## Interaction

Keyboard: arrows traverse observations/series, Home/End choose endpoints, Enter/Space activates, Escape closes detail, `+`/`-` zoom, and `0` resets when viewport is available. Set `ChartToolbarAction.Zoom` in `toolbar.actions` to place the three icon buttons together. By default the slider is hidden. The magnifiers and the `+`/`-` keys change the applied zoom by 1×, from 1× to at most 20×, subject to the chart’s domain. Reset returns to 1×.

Set `viewport.zoom.showSlider: true` to place the slider to the left of the zoom buttons. Moving it selects the increment for both magnifiers without changing the viewport. In this mode, `ChartZoomOptions` supports `min`, `max`, `step`, `increment` and `label`, with defaults of 0.1, 15, 0.1, 1 and “Zoom”. For example, `zoom: { showSlider: true, max: 50, label: 'Magnification' }` lets you select an increment up to 50×. The chart’s domain still constrains the applied zoom. With a viewport and default controls, the zoom group is added automatically when omitted. Use `viewport.controls: false` to opt out of that automatic group. The horizontal scrollbar appears when the physical horizontal axis has room to pan. Arrow keys on the scrollbar and Shift+arrows on the chart pan the applied viewport. Mouse drag pans; Ctrl/Cmd plus wheel zooms, or `viewport.wheel:'always'` explicitly opts into unmodified wheel. Two fingers pan/pinch while one finger preserves document scrolling. `pan:false`, `pinch:false`, and `wheel:false` disable the corresponding gesture.

Choose `viewport.zoom.position: ChartZoomPosition.Below` for a dedicated row after the chart. `ChartZoomPosition.Toolbar` groups zoom with the download buttons and follows `toolbar.position`. The separate row stays below the chart even if the download toolbar is above it. If both rows are below, zoom comes before downloads.

Gesture moves show a physical preview without rebuilding Core geometry; completion proposes one represented viewport. Reset, data changes and destruction cancel stale previews. Tooltips use logical identity, can share category values, support docking, RTL and financial source values. The mobile dock occupies layout space rather than covering the selected datum.

`createChartSyncGroup()` provides an explicit local synchronization port. Pass it as `mount.synchronization`, then destroy the group at its owner's end of life. There is no global registry and receiving a point never republishes it.

## Presentation and accessibility

`theme:'light'|'dark'` establishes defaults. `themeTokens` overrides background, foreground, muted, grid and focus with validated hex colors. `appearance.colors` is the series palette; rising/falling and band colors are separate. `locale:'en'|'es'` localizes built-in controls and data-table metadata and declares the chart language for assistive technology. Consumer text is preserved.

`appearance.series` applies presentation by stable `id`: HEX `color`, `dash:'solid'|'dashed'|'dotted'`, `marker:'circle'|'square'|'diamond'|'triangle'`, marker radius, area `fillOpacity`, and `pattern:'none'|'diagonal'|'dots'|'crosshatch'`. Marker shapes apply to ordered curves and Scatter; quantitative bubble sizes are not replaced. Patterns use internal SVG definitions, including in exports. Legends/focus retain the series color.

Each `axes.x`, `axes.y` and `axes.secondaryY` accepts `numberFormat` and `labels:{maxLines,maxCharacters,rotation,layout}`. Maximum lines are1–3, character limits are upper bounds constrained by available space, and rotation is between−90 and90 degrees. `layout` accepts `auto`, `all` or `truncate`. `all` shows full labels within renderer limits. `truncate` reserves one line with the complete text in the SVG title. Parallel coordinates use `axes.x.visible` for dimension names and `axes.y.visible` for value ticks. Full axis text remains available in SVG titles/descriptions. `formatting.number` controls value formatting using cached Intl decimal/currency/percent/notation options; numeric X retains its own units unless explicitly formatted. `formatting.date` formats raw time ticks and defaults to UTC. Precomposed semantic annotation strings retain their Core wording. Raw table/CSV values are never rounded by display formatting.

`legend` additionally accepts `interactive`, `reverse`, `maxLabelCharacters` and `itemSpacing`. A static legend has no fake pressed-button ARIA; truncated names retain full labels. Reversal changes presentation, not data identity. Without itemSpacing, the original8px row/16px column gap is preserved.

Up to32 ordered `responsive` rules use inclusive `minWidth`/`maxWidth` conditions against the owning container. Overrides are limited to height, axes, legend, appearance and tooltip; nested axis label/format fields merge. Widening restores the original base options. Rules cannot replace data, selection, viewport or observed width. Pure SVG rendering resolves against configured width or640px; browser rendering uses the actual container. Merged options are validated before application.

Labels are sampled within `labelLimit` and collision-pruned using actual rendered SVG bounds. Full original values remain in the accessible table. `annotations` anchor escaped text to series/point IDs; reference lines, bands and labels use represented axis values. SVG color axes and Bullet targets/bands use Core-projected geometry. Custom palettes require the consumer to preserve suitable contrast.

Heatmap/Tilemap cell labels choose black or white against the actual cell color composited with its opacity and the configured chart background. The bounded renderer tests verify at least4.5:1 for opaque/translucent light,dark and custom surfaces. This does not certify arbitrary consumer palettes for every other visual element.

Set `appearance.heatmapInterpolation` to `'bilinear'` to blend neighboring rendered cell colors in a heatmap with a continuous color scale. The surface blends colors in sRGB between measured cell centers. Near unavailable samples, only neighboring measured colors contribute to the shading. Explicitly missing cells retain their missing color, and absent cells remain empty. With `layout: { gapRatio: 0 }`, a narrow transition softens the edge where an explicitly missing cell meets a measured cell. Opacity, tooltips and exported data still use the original cells. The default `'none'` draws each cell in a single color.

```ts
import type { ChartOptions } from '@neural-charts/web';

const options: ChartOptions<'heatmap'> = {
  appearance: { heatmapInterpolation: 'bilinear' },
  layout: { gapRatio: 0 },
};
```

The SVG and image exports use the same rendered surface. Tooltips, point selection, keyboard navigation, the accessible table and CSV use only the original measurements.

Labels without a known filled-cell/box background use a thin chart-surface-colored text outline. It preserves legibility when a Sankey node, link or other ink passes underneath, without moving Core-projected anchors. Axes and labels with a calculated contrasting fill do not receive this outline.

The chart exposes a name, description, visible focus, keyboard navigation, live detail and an original-data table with100-row DOM pagination. Closed disclosures defer table construction. `describeChartData(data, hidden?, locale?, {offset,limit})` formats only the requested page and returns totalRows; CSV still exports all originals. Contours retain every original sample's ID, x/y coordinates and value.

`accessibility.description` supplies chart context; `seriesDescriptions` and `pointDescriptions` add keyboard/activation descriptions by stable identity. Hover stays quiet in the live region. `announceDataChanges` optionally announces actual dataset replacements. `keyboard:false` disables the plot tab stop/navigation while retaining the table and accessible controls. Automated axe checks are separate from manual VoiceOver/NVDA review, which remains pending. No manual approval is inferred.

`animation:{enabled:true,duration:180}` uses one cancellable opacity transition. Reduced motion always disables it. It does not create a second geometry owner or animate on the server.

## Presentation by observation

Set `appearance.points` to at most 256 entries with `seriesId`, `pointId` and a hexadecimal `color`. The IDs are the original data IDs, including known zero and absent values. A hidden or absent observation produces no extra mark. Lines and areas apply the override to point markers while keeping the connected stroke and area paint. Columns, horizontal bars, mixed columns, waterfall, scatter and bubble apply it to their individual marks. A point fill takes priority over the series pattern or palette. The legend continues to describe the series.

Keep the geometry in `referenceBands` and key `referenceBandStyles` by the same ID. Each style accepts `color`, `opacity` and `label`. An interval outside the window stays hidden. A label uses the available width and preserves its full text in the SVG.

With `tooltip.pinnable: true`, activate an observation and use the Pin detail control. The detail docks while pinned, survives pointer movement, and closes with Escape or the same control. Changing the data, replaying animation, or removing the observation from the visible frame releases it.

`setViewport(value)`, `zoomBy(factor)` and `resetViewport()` use the same viewport validation and proposal callback as built-in controls. With an applied `options.viewport.value`, update that value from the accepted proposal. A new `animation.revision` replays the enabled animation, clears transient exploration and releases a pinned detail. Controlled selection remains under the consumer's ownership.

## Drilldown

Import `createChartDrilldown` from `@neural-charts/web/drilldown`. Pass a root ID, nodes containing chart data and links keyed by source node, series ID and point ID. A link with a zero-valued point remains usable. Use `options.chart` for defaults and `options.nodes` for per-view overrides.

The owner presents an explicit detail action after selection and keeps one chart mounted at a time. Going back restores the parent viewport, hidden series and focus. Call `exportSvg`, `exportPng` or `exportCsv` for the current view and call `destroy` when the host unmounts. `resolveChartDrilldownRoot` resolves the initial chart for server rendering. Angular consumers can use `NeuralChartDrilldown` from `@neural-charts/angular`.

## Linked chart panels

Import `createChartPanels` from `@neural-charts/web/panels`. Give each panel a stable ID and chart data. Declare a link with `axis: 'x'` and the member panel IDs. Category links require the same ordered category IDs. Numeric and time links require matching explicit domains. Each panel owns its Y range and series visibility.

`setViewport(panelId, value)` applies a viewport and synchronizes the linked X range. `getViewport(panelId)` reads the applied value. Use `update` for a new data snapshot and `destroy` when the host unmounts. `resolveChartPanels` resolves panel data and options for server rendering. Angular consumers can use `NeuralChartPanels` from `@neural-charts/angular`.

## Export and server use

For stacked Column, Bar, Area, Area spline and scalar Mixed, `appearance.stackLabels:true` displays Core stack-total annotations independently of `appearance.dataLabels`. Totals receive collision priority; crowded labels can still be omitted while original values remain accessible. `stackLabels:false` suppresses totals. The renderer does not recalculate stack sums or positions. `layout.stacking:'sum'|'percent'` supports smooth stacked areas and mixed columns. In Mixed, line/area values remain independent; columns accumulate within their value axis. Two Y-axis stacks occupy separate category subslots. Percent columns require nonnegative, complete displayed rows and preserve original tooltip/table values.

`renderChartSvg(data, options, {instanceId, ports?, composition?})` is a pure server-safe SVG serializer. Its default remains plot-only for SSR; composition:'chart' produces a complete image. Controller `exportSvg()` and `exportPng()` default to a composition containing visible title, context, plot and legend. SVG export options are composition:'chart'|'plot', legend and description. PNG additionally accepts width, height, pixelRatio, background and signal and returns a Blob. Both preserve theme, RTL, patterns, selection and legend ordering. Export labels wrap at word boundaries, splitting only oversized words. Canvas only rasterizes exports. `exportChartCsv(data,{delimiter,bom})` retains original precision, missing values and spreadsheet-formula protection.

WordCloud requires actual font measurements on the server through `ChartPlanningPorts`. The browser renderer supplies SVG `getBBox` measurements. A server host must supply matching measured metrics or accept the explicit diagnostic; the package does not fabricate font widths. The showcase contains a measured build-time font cache and its provenance.

The Angular adapter consumes this package, owns inputs/outputs and lifecycle, and delegates all calculation to Core/Web. Its static SSR SVG is an Angular-owned projection whose nodes hydrate, followed by one interactive Web owner. It does not use `innerHTML`, `ngSkipHydration`, source aliases or a parallel Angular geometry engine.

`renderCartesianChartSvg` has the same SVG settings/result as `renderChartSvg`, but accepts `CartesianChartData` (Line, Spline, Area, Area spline and Column, including horizontal Bar/stacking options). It supports server rendering without retaining unrelated chart engines. The Angular package also offers `NeuralCartesianChart` / `<nc-cartesian-chart>` with the same inputs, domain outputs and export methods as the generic component.

Dense lines preserve complete command paths and original observations, keyboard targets, tables and CSV. No geometric downsampling or segment compaction is enabled. Validation of presentation fields can be reused only for a detached deeply immutable dataset constructed by the snapshot copier; caller-borrowed frozen graphs and changed mutable data still go through inspection and Core validation.
# Options-only updates

`controller.updateOptions(options)` applies a complete options object to the last owned immutable data. Use it for title, selection, tooltip or theme changes that do not replace the dataset. It preserves the same validation and controlled-state semantics as `update(data, options)` and returns the new revision or a contained diagnostic. Rejected updates leave the previous frame and DOM intact.

`update(data, options)` still validates caller data, including mutations made to a previously passed object; matching object identity alone is never treated as evidence that data are unchanged. Equal validated snapshots reuse the owned data and geometry. The options-only method avoids the necessarily linear inspection of replacement data. Both methods fail after destroy.
### Gap at zero in horizontal stacks

Set `layout.centerGap` to a non-negative number of pixels with `orientation: 'horizontal'` and `stacking: 'sum'` or `'percent'` on column data. Use the same typed options with `@neural-charts/web` or `@neural-charts/angular`.

```ts
import type { ChartOptions } from '@neural-charts/web';

export const options: ChartOptions<'column'> = {
  layout: {
    orientation: 'horizontal',
    stacking: 'sum',
    centerGap: 24,
  },
};
```

The value is the total space between the two sides. The zero reference sits in the middle and both sides use the same pixels per unit. The default is `0`. The gap applies when the visible value domain spans zero, is limited to half of the plot width, and requires a single stack. Tooltips and CSV retain the original values.

Use `axes.x.mirrorCategoryLabels` to repeat the horizontal chart's category labels on the right, with the same category viewport. Set `axes.x.accessibilityDescription` and `axes.y.accessibilityDescription` to describe the two axes. Set `appearance.barCornerRadius` in pixels on column data to round marks. The radius is limited by the size of each mark.

### Scatter trajectories and bar ranks

Set `layout.connectPoints: true` on scatter data with linear axes to draw a trajectory in input order. Missing and clipped observations break the path. Legend visibility, tooltips and data exports continue to use the original series and observations.

For temporal rankings, sort the category axis and update the values while keeping each series and point ID stable. Set `animation.interpolateBars: true` on horizontal bars along with `animation.enabled: true`. The renderer interpolates position and length between updates for up to 128 bar observations, and observes the browser's reduced-motion preference.
