# Web consumption contract

## 3D

Set `options.space` to enable 3D in Web, Angular, React or Vue. Omit it for 2D. Keep the family's data format. Use `z` for scatter depth and `spatialZ` for bubble depth because bubble `z` sets size.

Activa la vista 3D con `options.space` en Web, Angular, React o Vue. Omite la propiedad para volver a 2D. Se conserva el formato de datos de cada familia. La profundidad se indica con `z` en dispersión y con `spatialZ` en burbujas, donde `z` determina el tamaño.

| `space.mode` | Supported types / Tipos compatibles |
| --- | --- |
| `volume` (default / por defecto) | `column`, `bar`, `columnrange`, `columnpyramid`, `histogram`, `waterfall`, `area`, `areaspline`, `arearange`, `areasplinerange`, `pie`, `donut`, `variablepie`, `funnel`, `pyramid`, `scatter`, `bubble` |
| `surface`, `wireframe` | `contour` |
| `matrix` | `heatmap` |

```ts
import type {ChartSpaceOptions} from '@neural-charts/web';

const space: ChartSpaceOptions = {
  mode: 'volume',
  camera: {tilt: 18, rotation: -12, zoom: 1, projection: 'perspective', distance: 2.8},
  interactive: true,
};
```

- **Camera** — Drag or press Alt + arrows to rotate. Alt + plus/minus zooms and Alt + 0 resets the view. Angles are in degrees. Use `orthographic` to remove perspective. `interactive: false` disables camera gestures and shortcuts. SVG and PNG preserve the active view. CSV keeps the original data.
- **Cámara** — Arrastra o pulsa Alt + flechas para girar. Alt + más/menos ajusta el zoom y Alt + 0 recupera la vista inicial. Los ángulos se expresan en grados. Usa `orthographic` para eliminar la perspectiva. `interactive: false` desactiva los gestos y atajos de cámara. SVG y PNG conservan la vista activa. CSV mantiene los datos originales.

| Option / Opción | Meaning | Uso |
| --- | --- | --- |
| `depth` | Fraction of the smaller plot dimension | Fracción de la dimensión menor del área de dibujo |
| `thickness` | Fraction of the available depth | Fracción de la profundidad disponible para el sólido |
| `arrangement` | `side-by-side` or `depth` | Series contiguas o separadas en profundidad |
| `columnShape` | `prism` or `cylinder` | Columnas prismáticas o cilíndricas |
| `frame` | Show the reference frame | Mostrar el marco de referencia |
| `zAxis` | `title`, `domain`, `reversed`, `visible` | Título, dominio, sentido y visibilidad del eje de profundidad |

The titles `axes.x.title`, `axes.y.title` and `space.zAxis.title` follow the outer edges as the camera rotates. Z measures depth in XYZ scatter plots and height in surfaces and matrices. A domain of `[0, 80]` gives ticks at 0, 20, 40, 60 and 80. When space is tight, endpoints and the midpoint take priority. Extruded pie, funnel and pyramid charts have no Cartesian axes.

Los títulos `axes.x.title`, `axes.y.title` y `space.zAxis.title` siguen las aristas exteriores al girar la cámara. En la dispersión XYZ, Z mide la profundidad. En superficies y matrices mide la altura. Con un dominio `[0, 80]` se marcan 0, 20, 40, 60 y 80. Si falta espacio se priorizan los extremos y el punto medio. Los sectores, embudos y pirámides con volumen se muestran sin ejes cartesianos.

Web's `ChartController` exposes `getSpaceCamera()` (undefined in 2D), `setSpaceCamera({rotation: 35})` (partial update) and `resetSpaceCamera()`. The `neural-chart-camera-change` event carries the applied camera in `detail`. For declarative updates replace `options.space.camera` immutably.

En Web, `getSpaceCamera()` devuelve la cámara actual o `undefined` en 2D. `setSpaceCamera({rotation: 35})` modifica solo el giro y `resetSpaceCamera()` recupera la cámara inicial. El evento `neural-chart-camera-change` entrega la cámara aplicada en `detail`. En las integraciones declarativas, actualiza `options.space.camera` creando un objeto nuevo.

## Stellar

Use `ChartStellarData` (`type: 'stellar'`) with one or more
`ChartStellarSeries` of type `bubbles` and an optional `ring`. Bubble
`angle` is measured in degrees clockwise from the top. The `distance`
determines its radial position, `size` controls its area within the configured
limits, and `colorValue` optionally feeds a continuous or class-based
`options.colorAxis`. The ring divides its own positive values into shares.

`data.radialDomain` sets the distance range. Outside points and zero-size
bubbles stay in the original-data table and CSV. Layout options live under
`options.layout.stellarLayout`. `centerRatio` is the ring radius relative to
the plot, `holeRatio` is relative to the ring, and `bubbleRadii` sets the
minimum and maximum bubble radii in pixels. `ringCount` sets the number of grid
intervals. `centerLabel` and `centerDetail` supply labels for the hole. Use
`options.appearance.points` to override a bubble or slice by its two IDs.
Angular, React and Vue accept the same data and options through their chart
components.

Usa `ChartStellarData` (`type: 'stellar'`) con una o varias
`ChartStellarSeries` de tipo `bubbles` y una opcional de tipo `ring`.
`angle` indica el ángulo en grados en sentido horario desde arriba.
`distance` determina la posición radial, `size` controla el área de la
burbuja dentro de los límites configurados y `colorValue` se puede representar
con una escala continua o por clases en `options.colorAxis`. El anillo divide
sus propios valores positivos en proporciones.

`data.radialDomain` fija el intervalo de distancias. La tabla de datos
originales y el CSV conservan las burbujas de tamaño cero y las observaciones
fuera del dominio. En `options.layout.stellarLayout`, `centerRatio` fija la
proporción del radio de la gráfica que ocupa el anillo y `holeRatio` fija la
proporción del anillo que ocupa el hueco. `bubbleRadii` fija los radios en
píxeles y `ringCount` define los intervalos de la rejilla. `centerLabel` y
`centerDetail` añaden texto dentro del hueco. `options.appearance.points`
permite ajustar el color de una burbuja o un sector por sus dos identificadores.
Los componentes Angular, React y Vue aceptan los mismos datos y opciones.

```ts
import { createChart, type ChartStellarData, type ChartOptions } from '@neural-charts/web';

const data: ChartStellarData = {
  type: 'stellar',
  radialDomain: [0, 40],
  series: [
    { type: 'bubbles', id: 'samples', name: 'Beacons', data: [
      { id: 'north', label: 'North', angle: 0, distance: 18, size: 12 },
      { id: 'east', label: 'East', angle: 90, distance: 27, size: 24 },
    ] },
    { type: 'ring', id: 'maintenance', name: 'Maintenance', data: [
      { id: 'ready', label: 'Ready', value: 16 },
      { id: 'review', label: 'Review', value: 4 },
    ] },
  ],
};
const options: ChartOptions<'stellar'> = {
  title: 'Signal beacons',
  unit: 'km',
  layout: { stellarLayout: { centerRatio: .42, holeRatio: .72, centerLabel: '20' } },
};
const host = document.querySelector<HTMLElement>('#chart');
if (host) createChart(host, data, options, { instanceId: 'stellar-chart' });
```

## Inverted Cartesian axes / Ejes cartesianos invertidos

On line, spline, area and area-spline charts, set
`options.layout.orientation: 'horizontal'` to draw the source X axis
vertically and the value axis horizontally. Axis options, callbacks, references,
viewports and exported data still use their original X and Y roles. The chart
also projects the filled area, crosshair and hit coordinates in the chosen
orientation.

En líneas, líneas suaves, áreas y áreas suaves, usa
`options.layout.orientation: 'horizontal'` para dibujar el eje X original en
vertical y el eje de valores en horizontal. Las opciones de los ejes, los
eventos, las referencias, las ventanas y los datos exportados mantienen sus
ejes X e Y originales. El relleno, la guía del cursor y las coordenadas de
interacción siguen la orientación del trazado.

## Combined error bars / Barras de error combinadas

Add a `ChartMixedErrorbarSeries` with `type: 'errorbar'` to a
`type: 'mixed'` chart containing a line, area or column. Its points contain
`id`, category `x` and measured bounds `low` and `high`. Use `linkedTo`
to align it to a visible grouped column and `options.layout.capWidth` to
set the cap width from 0 to 1 of the column or category band (default 0.35).
The legend toggles error bars and the other marks independently. Tooltips
and data exports expose the original bounds.

Añade una serie `ChartMixedErrorbarSeries` con `type: 'errorbar'` a una
gráfica `type: 'mixed'` con líneas, áreas o columnas. Usa `id`, la categoría
`x` y los límites originales `low` y `high` en cada punto. `linkedTo`
alinea la barra con la columna agrupada visible y `options.layout.capWidth`
ajusta los extremos horizontales de 0 a 1 (0,35 por defecto). La leyenda
permite ocultar cada serie por separado. El tooltip y el CSV conservan
los límites originales.

```ts
const data = {
  type: 'mixed',
  axes: {x: {type: 'category', values: [{id: 'q1', label: 'Q1'}]}, y: {type: 'linear'}},
  series: [
    {type: 'column', id: 'measured', name: 'Measured', data: [{id: 'm1', x: 'q1', y: 12}]},
    {type: 'errorbar', id: 'uncertainty', name: 'Uncertainty', linkedTo: 'measured',
      data: [{id: 'e1', x: 'q1', low: 10, high: 14}]},
  ],
} as const;
const options = {layout: {capWidth: .5}, tooltip: {content: 'shared'}} as const;
```

## Mixed polar charts / Gráficas polares combinadas

Use `ChartRadarData` (`type: 'radar'`) and choose a `ChartRadarMark` per
`ChartRadarSeries`. Area, line, column and scatter share the category and
radius axes. To combine several column series, their angular slots are
assigned in source order. The order also controls painting, so an area placed
before a line or scatter mark appears behind them. Use
`options.layout.polarGrid` (`ChartRadarGridShape`) to select circular or
polygonal rings and `options.layout.gapRatio` to adjust the space between
groups of columns. With `tooltip.content: 'shared'`, observations at the
same category share a tooltip.

Usa `ChartRadarData` (`type: 'radar'`) con una marca `ChartRadarMark` por
`ChartRadarSeries` para combinar áreas, líneas, columnas y puntos en los
mismos ejes. Las columnas se agrupan por categoría y respetan el orden de las
series. El orden de las series también determina qué elementos aparecen por
encima de otros. `options.layout.polarGrid` (`ChartRadarGridShape`) permite
elegir anillos circulares o poligonales y `options.layout.gapRatio` ajusta la
separación entre grupos de columnas. Con `tooltip.content: 'shared'`, el
tooltip muestra las observaciones de la misma categoría.

```ts
import {createChart, type ChartRadarData} from '@neural-charts/web';

const categories = ['north', 'east', 'south', 'west'];
const data: ChartRadarData = {
  type: 'radar',
  axes: {x: {type: 'category', values: categories.map(id => ({id}))}, y: {type: 'linear'}},
  series: [
    {id: 'measurements', name: 'Measurements', mark: 'column',
      data: categories.map((x, i) => ({id: x, x, y: (i + 1) * 2}))},
    {id: 'target', name: 'Target', mark: 'line',
      data: categories.map(x => ({id: x, x, y: 7}))},
  ],
};

createChart(host, data, {
  layout: {polarGrid: 'circle', gapRatio: .25},
  tooltip: {content: 'shared'},
}, {instanceId: 'mixed-polar'});
```

## CSS presentation / Estilos mediante CSS

Enable `styledMode: true` and set custom properties on the mounting
element or its ancestors. Web snapshots these properties on mount and on
updates, including a resize. The resolved theme is used by live SVG and
controller exports. In server SVG rendering, set ordinary theme options
for the static fallback.

Activa `styledMode: true` y define las variables en el contenedor o en
uno de sus ancestros. Web lee los valores al montar y en las
actualizaciones, incluidos los cambios de tamaño. El tema resuelto se usa
en la vista y las exportaciones del controlador. Para SVG en servidor,
proporciona las opciones de tema del contenido estático.

| Properties | Format |
|---|---|
| `--nc-chart-background`, `--nc-chart-foreground`, `--nc-chart-muted`, `--nc-chart-grid`, `--nc-chart-focus` | `#RGB` or `#RRGGBB` |
| `--nc-chart-series-colors` | Space-separated hex colors |
| `--nc-chart-line-width`, `--nc-chart-marker-radius`, `--nc-chart-title-size` | Logical pixels, optional `px` |
| `--nc-chart-title-color` | Hex color |

`messages` overrides the supplied control and accessibility strings.
Use `locale` for the English or Spanish fallback, `messagesLocale`
for the chart's language tag, and `formatting.locale` for formatting
numbers and dates. Missing catalog keys use the fallback. Gantt-specific
control labels retain their dedicated settings.

For Gantt, CSS mode also resolves `--nc-chart-gantt-bar-radius` (0–48 px), `--nc-chart-gantt-header-background`, `--nc-chart-gantt-row-background` and `--nc-chart-gantt-alternate-row-background`. Per-row table styles and per-task options continue to control the corresponding items.

Use `--nc-chart-rising-color` and `--nc-chart-falling-color` to set the colors for rising and falling financial marks. The controller resolves their hexadecimal values for on-screen rendering and export.

Para Gantt, el modo CSS también resuelve `--nc-chart-gantt-bar-radius` (0–48 px), `--nc-chart-gantt-header-background`, `--nc-chart-gantt-row-background` y `--nc-chart-gantt-alternate-row-background`. Las opciones de cada fila o tarea siguen controlando sus elementos.

Usa `--nc-chart-rising-color` y `--nc-chart-falling-color` para los colores de las marcas financieras de subida y bajada. El controlador resuelve sus valores hexadecimales para la vista y las exportaciones.

## Dense lines / Líneas densas

`@neural-charts/web/density` exports `createLineEnvelope(points)` and the types `LineEnvelopePoint`, `LineEnvelopeWindow`, `LineEnvelopeResult` and `LineEnvelope`. Supply immutable points sorted by finite X. A null Y represents a gap. Call `select({min, max, buckets, maxPoints})` for each viewport. The index returns the original points, including local extrema, gap boundaries and the immediate neighbours used for clipping. The defaults are 1,000 buckets and at most 8,000 points. A result with status `budget` requires a smaller window or a higher limit. Mount the selected points through your integration's existing data input. Standard chart exports represent that data input. The application can export all originals separately from its source.

`@neural-charts/web/density` exporta `createLineEnvelope(points)` y los tipos `LineEnvelopePoint`, `LineEnvelopeWindow`, `LineEnvelopeResult` y `LineEnvelope`. Pasa puntos inmutables ordenados por X finita. Una Y nula indica un hueco. Llama a `select({min, max, buckets, maxPoints})` para cada ventana. El índice devuelve los puntos originales, incluidos los extremos locales, los huecos y los vecinos inmediatos que permiten recortar los extremos. Por defecto utiliza 1 000 cubetas y devuelve hasta 8 000 puntos. Un resultado con estado `budget` requiere una ventana menor o aumentar el límite. Pasa los puntos seleccionados a la entrada de datos habitual de tu integración. Las exportaciones de la gráfica contienen esos datos. La aplicación puede exportar todos los originales por separado desde la fuente.

For dense scatter, the same entry exports `createDenseScatterIndex(points)`, `DenseScatterPoint`, `DenseScatterBounds` and `DenseScatterIndex`. Its `sample(bounds, columns, rows)` returns exact counts in row-major order from bottom left. All coordinates in the closed rectangle are included. `nearest(bounds, x, y)` returns the original observation nearest to the query in that rectangle, with X and Y distances normalized to its spans. A scatter heatmap's built-in CSV contains the counts rendered by the chart.

Para dispersión densa, la misma entrada exporta `createDenseScatterIndex(points)`, `DenseScatterPoint`, `DenseScatterBounds` y `DenseScatterIndex`. `sample(bounds, columns, rows)` devuelve recuentos exactos por filas desde la esquina inferior izquierda. Incluye todas las coordenadas del rectángulo cerrado. `nearest(bounds, x, y)` devuelve la observación original más próxima a la consulta dentro del rectángulo, con distancias X e Y normalizadas según su amplitud. El CSV del mapa de densidad contiene los recuentos que pinta la gráfica.

## Sonification / Sonificación

Use the optional `@neural-charts/web/audio` entry. `planSonification` maps
samples from up to 16 tracks to timed notes and retains their original
values. Null samples keep their place on the timeline. A cue gives a fixed
pitch and label to a threshold, window boundary or other event.

Usa el punto de entrada opcional `@neural-charts/web/audio`.
`planSonification` convierte las muestras de hasta 16 pistas en notas y
conserva sus valores originales. Las muestras nulas mantienen su posición.
Puedes asignar un tono fijo y una etiqueta a un umbral u otro evento.

```ts
import { createChartSonification, planSonification } from '@neural-charts/web/audio';

const plan = planSonification({
  tracks: [{ id: 'samples', instrument: 'triangle', samples: [
    { id: 'a', time: 0, value: 12, label: 'First sample' },
    { id: 'b', time: 1, value: 25, label: 'Second sample' },
  ] }],
  cues: [{ id: 'target', time: 1, midi: 91, label: 'Target reached' }],
});

const player = createChartSonification(plan);
document.querySelector('#play')?.addEventListener('click', () => void player.play());
```

`play()` starts or resumes, `pause()` retains the position, and
`stop()` returns it to zero. `seek(positionMs)` selects a time and
`preview(index)` plays one event from the sorted plan. Attach controls
to deliberate mouse, touch or keyboard actions and provide the data as text.
Use `destroy()` to close the audio context and cancel pending playback.

`play()` inicia o reanuda. `pause()` mantiene la posición y `stop()`
vuelve a cero. `seek(positionMs)` selecciona un instante y `preview(index)`
reproduce un evento del plan ordenado. Vincula estas funciones a controles
de ratón, tacto o teclado y ofrece los datos en texto. Usa `destroy()`
al desmontar el componente para cerrar el contexto de audio.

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

Use `gantt.columns` with `field: 'custom'` to add text, numeric, percentage, or UTC date cells. Populate `values` by `rowId`, meaning the task ID in task view or resource ID in resource view. Numeric formats expect numbers and percentages use fractions. A `null` cell is blank. Columns are available with horizontal time.

#### Custom task symbols / Símbolos de tarea personalizados

Set `gantt.labels` by task ID. A label can show text and a built-in `circle`, `diamond`, `check`, or `flag`. Supply a `ChartGanttVectorSymbol` for a custom path. It accepts 2–64 typed `M`, `L`, `Q`, `C`, and `Z` commands with coordinates from 0 to 1. Start the path with `M` and use `Z` to close a subpath. The icon size defaults to 10 logical pixels and accepts 4–32. Stroke width defaults to 1.5 and accepts 0–4. The path uses the label color and `fill` defaults to false. Use `ariaLabel` to describe a meaningful symbol in the SVG and task detail. Use `placement: 'inside'` for bars with enough floor space or above for larger symbols. The same geometry is used in the live chart and SVG, PNG and multipage PDF exports.

Configura cada etiqueta de `gantt.labels` con el ID de la tarea. Puedes usar texto, un icono predefinido (`circle`, `diamond`, `check` o `flag`) o un trazado `ChartGanttVectorSymbol`. El trazado admite entre 2 y 64 comandos tipados `M`, `L`, `Q`, `C` y `Z` con coordenadas de 0 a 1. Empieza con `M` y cierra cada subtrazado con `Z`. `size` va de 4 a 32 píxeles lógicos y toma 10 por defecto. `strokeWidth` va de 0 a 4 y toma 1.5 por defecto. `fill` está desactivado inicialmente. El icono usa el color de la etiqueta, y `ariaLabel` añade una descripción al SVG y al detalle de la tarea. La colocación `inside` requiere espacio dentro del bloque. Usa la colocación `above` para símbolos más grandes. El gráfico y las exportaciones SVG, PNG y PDF multipágina usan el mismo trazado.

```ts
import type {ChartGanttTaskLabel} from '@neural-charts/web';

const safetyLabel: ChartGanttTaskLabel = {
  taskId: 'assembly', text: 'Ready', placement: 'inside',
  symbol: {
    type: 'path', size: 12, strokeWidth: 1.5, ariaLabel: 'Safety check complete',
    commands: [{type: 'M', x: .1, y: .5}, {type: 'L', x: .4, y: .8}, {type: 'L', x: .9, y: .2}],
  },
};
```

For assembly lines, group by resource and give each part a start and end. Use `gantt.taskStyles` to set the color and pattern of a bar by `taskId`. For tasks with explicit progress, the override paints the completed fill. Set `placement: 'inside'` on a task label to center it if the bar is large enough.

Use `gantt.rowBands` with `viewport.axes: 'x'` to mark an interval on a horizontal schedule row. Bands are drawn below the bars by default. Set `placement: 'above'` to draw a band over the bars and under the bar labels. Give each band a unique ID, a resource or task ID matching the grouping, and a `from` and `to` in the same units as the axis. Time axes take UTC timestamps in milliseconds. Use `formatting.date` with `hour`, `minute` and `second` to display the clock to the second. Both fills support `none`, `diagonal`, `dots` and `crosshatch`. Bands are clipped to the visible window and the boundary markers show where their actual endpoints are visible.

Add `ChartToolbarAction.Pdf` to `toolbar.actions` to enable PDF downloads in JS/TS or Angular. The default PDF rasterizes the current view. With `gantt.pdfScope: 'schedule'` the button expands collapsed phases, uses the full time extent, and paginates all rows or columns. `controller.exportPdf({scope: 'schedule', maxPages: 40})` returns an `application/pdf` Blob. Full exports default to a 200-page limit and reject a larger schedule before rasterizing. Use SVG for vector output.

## Owner lifecycle and events

`mount.instanceId` must be stable, unique in the document and match `[A-Za-z][\w-]{0,95}`. A controller offers `update`, `updateOptions`, `getFrame`, `getSelection`, `getHiddenSeriesIds`, `exportSvg`, `exportCsv`, `exportPng`, and `destroy`. `getFrame` exposes a readonly owned snapshot. Destroy disconnects its observer, listeners, gesture preview, wheel timer, animation, synchronization channel and pending exports.

Domain callbacks are `onPointActivate`, `onSelectionChange`, `onHiddenSeriesChange`, `onViewportChange`, and `onDiagnostic`. They contain logical identities and values, never business state encoded in a DOM Event. With `selectedPoints`, `hiddenSeriesIds`, or `viewport.value` supplied, the consumer owns that applied state: events are proposals. Rejected proposals do not self-apply. Without those inputs, the owner manages the corresponding local state.

## Interaction

Set `options.viewport` to enable zoom controls on a compatible chart. A layout can have an internal viewport without showing any zoom buttons.

Keyboard: arrows traverse observations/series, Home/End choose endpoints, Enter/Space activates, Escape closes detail, `+`/`-` zoom, and `0` resets when viewport is available. Set `ChartToolbarAction.Zoom` in `toolbar.actions` to place the three icon buttons together. By default the slider is hidden. The magnifiers and the `+`/`-` keys change the applied zoom by 1×, from 1× to at most 20×, subject to the chart’s domain. Reset returns to 1×.

Set `viewport.zoom.showSlider: true` to place the slider to the left of the zoom buttons. Moving it selects the increment for both magnifiers without changing the viewport. In this mode, `ChartZoomOptions` supports `min`, `max`, `step`, `increment` and `label`, with defaults of 0.1, 15, 0.1, 1 and “Zoom”. For example, `zoom: { showSlider: true, max: 50, label: 'Magnification' }` lets you select an increment up to 50×. The chart’s domain still constrains the applied zoom. With a viewport and default controls, the zoom group is added automatically when omitted. Use `viewport.controls: false` to opt out of that automatic group. The horizontal scrollbar appears when the physical horizontal axis has room to pan. Arrow keys on the scrollbar and Shift+arrows on the chart pan the applied viewport. Mouse drag pans; Ctrl/Cmd plus wheel zooms, or `viewport.wheel:'always'` explicitly opts into unmodified wheel. Two fingers pan/pinch while one finger preserves document scrolling. `pan:false`, `pinch:false`, and `wheel:false` disable the corresponding gesture.

Choose `viewport.zoom.position: ChartZoomPosition.Below` for a dedicated row after the chart. `ChartZoomPosition.Toolbar` groups zoom with the download buttons and follows `toolbar.position`. The separate row stays below the chart even if the download toolbar is above it. If both rows are below, zoom comes before downloads.

Gesture moves show a physical preview without rebuilding Core geometry; completion proposes one represented viewport. Reset, data changes and destruction cancel stale previews. Tooltips use logical identity, can share category values, support docking, RTL and financial source values. The mobile dock occupies layout space rather than covering the selected datum.

`createChartSyncGroup()` provides an explicit local synchronization port. Pass it as `mount.synchronization`, then destroy the group at its owner's end of life. There is no global registry and receiving a point never republishes it.

## Presentation and accessibility

`theme:'light'|'dark'` establishes defaults. `themeTokens` overrides background, foreground, muted, grid and focus with validated hex colors. `appearance.colors` is the series palette; rising/falling and band colors are separate. `locale:'en'|'es'` localizes built-in controls and data-table metadata and declares the chart language for assistive technology. Consumer text is preserved.

`appearance.series` applies presentation by stable `id`: HEX `color`, `dash:'solid'|'dashed'|'dotted'`, `marker:'circle'|'square'|'diamond'|'triangle'`, marker radius, area `fillOpacity`, and `pattern:'none'|'diagonal'|'dots'|'crosshatch'`. Marker shapes apply to ordered curves and Scatter; quantitative bubble sizes are not replaced. Patterns use internal SVG definitions, including in exports. Legends/focus retain the series color.

Each `axes.x`, `axes.y` and `axes.secondaryY` accepts `numberFormat` and `labels:{maxLines,maxCharacters,rotation,layout}`. Maximum lines are1–3, character limits are upper bounds constrained by available space, and rotation is between−90 and90 degrees. `layout` accepts `auto`, `all` or `truncate`. `all` shows full labels within renderer limits. `truncate` reserves one line with the complete text in the SVG title. Parallel coordinates use `axes.x.visible` for dimension names and `axes.y.visible` for value ticks. Full axis text remains available in SVG titles/descriptions. `formatting.number` controls value formatting using cached Intl decimal/currency/percent/notation options; numeric X retains its own units unless explicitly formatted. `formatting.date` formats raw time ticks and defaults to UTC. Precomposed semantic annotation strings retain their Core wording. Raw table/CSV values are never rounded by display formatting.

Mixed charts can declare several independent linear Y scales. In `data.axes.additionalY` each entry supplies an `id`, a linear `axis` definition and an optional `side` of `left` or `right`. The default side is `right`. Assign a line, area or column to the scale with `series[].yAxis`. The IDs `primary` and `secondary` identify the existing axes. Each declared scale needs at least one source series. Set titles, units, visibility and label styles in `options.axes.additionalY` using the same ID. Responsive axis options merge by ID.

```ts
import type {ChartData, ChartOptions} from '@neural-charts/web';

const weather = {
  type: 'mixed',
  axes: {
    x: {type: 'category', values: [{id: 'mon'}, {id: 'tue'}]},
    y: {type: 'linear', domain: [0, 40]},
    secondaryY: {type: 'linear', domain: [0, 30]},
    additionalY: [{id: 'pressure', side: 'left', axis: {type: 'linear', domain: [900, 1100]}}],
  },
  series: [
    {type: 'column', id: 'rain', name: 'Rain', data: [{id: 'r1', x: 'mon', y: 12}]},
    {type: 'line', id: 'temp', name: 'Temperature', yAxis: 'secondary', data: [{id: 't1', x: 'mon', y: 22}]},
    {type: 'line', id: 'station', name: 'Station pressure', yAxis: 'pressure', data: [{id: 'p1', x: 'mon', y: 1015.25}]},
  ],
} as const satisfies ChartData;

const options = {
  title: 'Station readings',
  axes: {
    y: {title: 'Rain (mm)'},
    secondaryY: {title: 'Temperature (°C)'},
    additionalY: [{id: 'pressure', title: 'Pressure (hPa)', numberFormat: {suffix: ' hPa'}}],
  },
  references: [{id: 'standard', axis: 'y', value: 1013.25, valueAxisId: 'pressure'}],
} as const satisfies ChartOptions;
```

Tooltip values and labels use the named axis's display format. Each scale shares the physical zoom window and keeps its original values. A reference line or band targets the scale with `valueAxisId`. Custom axis-label content receives `axis: 'y'` and the named `valueAxisId`. Hiding an axis presentation keeps its observations available to tooltips and exports.

### Treemap with independent color / Treemap con color independiente

A Treemap leaf uses `value` for area and optional `colorValue` for a separate measure. Assign a continuous `ChartTreemapColorAxisOptions` to `options.colorAxis`. It accepts `domain`, two to eight ordered `stops`, `missingColor`, optional `midpoint`, and the legend and tooltip `title` and `numberFormat`. Use a midpoint strictly inside an explicit domain to make a diverging scale. Supply that same domain in each drilldown panel to keep the measure comparable. A missing color measurement retains its area and uses the missing fill and translated tooltip text. Original area and color measurements remain separate in CSV.

En cada hoja, `value` indica el área y `colorValue` indica la medición de color. La escala `options.colorAxis` acepta `domain`, entre dos y ocho paradas ordenadas (`stops`), `missingColor` y los textos y formatos de la leyenda y el tooltip. Con `midpoint` se puede crear una escala divergente. El punto central debe quedar dentro de un dominio explícito. Para mantener los colores comparables, usa ese dominio también en los paneles de exploración. Una medición de color ausente conserva el área y su valor aparece como ausente en el tooltip. El CSV conserva ambas medidas.

Set `appearance.treemapLevels` with `ChartTreemapLevelStyle` entries at depths 0–16. Each entry can set `fill`, `stroke`, `strokeWidth`, `labelColor` and `labels`. The point fill has priority, followed by the depth fill, the color scale for leaves, and the group palette. Label visibility affects rendered labels while the original names remain available to assistive technology and CSV.

`appearance.treemapLevels` personaliza `fill`, `stroke`, `strokeWidth`, `labelColor` y `labels` de cada profundidad entre 0 y 16. El relleno del punto tiene prioridad, seguido del relleno del nivel, el color de la escala en las hojas y la paleta del grupo. Ocultar las etiquetas conserva los nombres originales para lectores de pantalla y CSV.

```ts
import type {ChartData, ChartOptions} from '@neural-charts/web';

const data: ChartData = {
  type: 'treemap',
  root: {id: 'market', children: [
    {id: 'north', label: 'Northern Grid', value: 20, colorValue: -2},
    {id: 'sun', label: 'Solar Fields', value: 20, colorValue: 4},
    {id: 'wind', label: 'Wind Coast', value: 10, colorValue: null},
  ]},
};
const options: ChartOptions<'treemap'> = {
  colorAxis: {
    type: 'continuous', title: 'Change', domain: [-2, 8], midpoint: 0,
    stops: [{at: 0, color: '#b00020'}, {at: .5, color: '#ffffff'}, {at: 1, color: '#005a32'}],
    missingColor: '#dddddd', numberFormat: {suffix: ' %'},
  },
  appearance: {treemapLevels: [{depth: 1, stroke: '#ffffff', strokeWidth: 2}]},
};
```

### Organization and Treegraph nodes / Nodos de organigrama y árbol

Set `options.hierarchy.organizationChildren` to `hanging` to stack each Organization parent's children in a shared lane. The default `row` places siblings side by side. Set `childrenLayout` on an individual source parent to override the chart default. Secondary links of nodes with multiple parents remain visible. Set `options.hierarchy.treeNodes` to `box` to draw rectangular Treegraph nodes. The default `circle` draws a circle. Set `shape` on an individual node when mixing the two geometries. Both charts continue to support `options.hierarchy.orientation`. The same options and data apply to JS/TS, Angular, React and Vue.

En un organigrama, `options.hierarchy.organizationChildren: 'hanging'` apila los hijos de cada padre en un carril. El valor predeterminado `row` los coloca en una fila. Usa `childrenLayout` en un padre para cambiar solo su disposición. Los nodos con varios padres mantienen sus conexiones. En un árbol, `options.hierarchy.treeNodes: 'box'` dibuja cajas y `circle` dibuja círculos por defecto. Usa `shape` para elegir la forma de un nodo concreto. Los dos tipos admiten `options.hierarchy.orientation` con los mismos datos y opciones en JS/TS, Angular, React y Vue.

```ts
import type {ChartData, ChartOptions} from '@neural-charts/web';

const departments: ChartData = {
  type: 'organization',
  nodes: [
    {id: 'sales', label: 'Sales', childrenLayout: 'hanging'},
    {id: 'north', label: 'North'},
    {id: 'south', label: 'South'},
  ],
  links: [{id: 'north-team', from: 'sales', to: 'north'}, {id: 'south-team', from: 'sales', to: 'south'}],
};

const decisionTree: ChartData = {
  type: 'treegraph',
  nodes: [{id: 'start', label: 'Start'}, {id: 'success', label: 'Success', shape: 'circle'}],
  links: [{id: 'approve', from: 'start', to: 'success'}],
};
const treeOptions: ChartOptions<'treegraph'> = {hierarchy: {orientation: 'horizontal', treeNodes: 'box'}};
```

### Polygon regions with scatter / Regiones poligonales con dispersión

Use `type: 'mixed'` with linear X and Y axes and series of type `polygon` and `scatter`. Give the polygon its boundary vertices in order. A polygon is a decorative region with its own color, fill opacity and legend visibility. Scatter points appear above it and retain their original X/Y, hit region and tooltip. The series share references, plot activation and zoom. Both source series are included in CSV and the geometry is retained in SVG and PNG.

Usa `type: 'mixed'` con ejes X e Y lineales y series `polygon` y `scatter`. Pasa los vértices del contorno en orden. El polígono es una región decorativa con color, opacidad y visibilidad configurables. Los puntos se dibujan encima y conservan sus coordenadas, su área interactiva y su tooltip. Las series comparten referencias, activación del área de dibujo y zoom. El CSV conserva ambas series, y SVG y PNG reproducen la geometría.

```ts
import type {ChartData, ChartOptions} from '@neural-charts/web';

const observations: ChartData = {
  type: 'mixed',
  axes: {x: {type: 'linear', domain: [0, 10]}, y: {type: 'linear', domain: [0, 10]}},
  series: [
    {type: 'polygon', id: 'target', name: 'Target region', data: [
      {id: 'lower-left', x: 2, y: 1}, {id: 'lower-right', x: 9, y: 1},
      {id: 'upper-right', x: 9, y: 8}, {id: 'upper-left', x: 2, y: 8},
    ]},
    {type: 'scatter', id: 'samples', name: 'Measurements', data: [{id: 'reading', x: 4, y: 6}]},
  ],
};
const controls: ChartOptions<'mixed'> = {
  viewport: {axes: 'xy'},
  appearance: {series: [{id: 'target', fillOpacity: .15}, {id: 'samples', marker: 'diamond'}]},
};
```

`legend` additionally accepts `interactive`, `reverse`, `maxLabelCharacters` and `itemSpacing`. A static legend has no fake pressed-button ARIA; truncated names retain full labels. Reversal changes presentation, not data identity. Without itemSpacing, the original8px row/16px column gap is preserved.

Up to32 ordered `responsive` rules use inclusive `minWidth`/`maxWidth` conditions against the owning container. Overrides are limited to height, axes, legend, appearance and tooltip; nested axis label/format fields merge. Widening restores the original base options. Rules cannot replace data, selection, viewport or observed width. Pure SVG rendering resolves against configured width or640px; browser rendering uses the actual container. Merged options are validated before application.

Labels are sampled within `labelLimit` and collision-pruned using actual rendered SVG bounds. Full original values remain in the accessible table. `annotations` anchor escaped text to series/point IDs; reference lines, bands and labels use represented axis values. SVG color axes and Bullet targets/bands use Core-projected geometry. Custom palettes require the consumer to preserve suitable contrast.

Heatmap/Tilemap cell labels choose black or white against the actual cell color composited with its opacity and the configured chart background. The bounded renderer tests verify at least4.5:1 for opaque/translucent light,dark and custom surfaces. This does not certify arbitrary consumer palettes for every other visual element.

Set `appearance.heatmapInterpolation` to `'bilinear'` to blend neighboring rendered cell colors in a heatmap with a continuous color scale. The surface blends colors in sRGB between measured cell centers. Near unavailable samples, only neighboring measured colors contribute to the shading. Explicitly missing cells retain their missing color, and absent cells remain empty. With `layout: { gapRatio: 0 }`, a narrow transition softens the edge where an explicitly missing cell meets a measured cell. Opacity, tooltips and exported data still use the original cells. The default `'none'` draws each cell in a single color.

Set `tooltip.showMissing: true` to show the row, column and missing measurement message when a painted heatmap cell contains an explicit `null`. It defaults to false. Missing cells keep their original value and remain outside point selection. The continuous legend adds a labeled midpoint when the formatted values fit.

Activa `tooltip.showMissing` para mostrar la fila, la columna y el mensaje de medición ausente al pasar el puntero o tocar una celda pintada con valor `null`. La opción está desactivada por defecto. La celda conserva su valor original y queda fuera de la selección de puntos. La leyenda continua marca el valor intermedio cuando sus etiquetas caben.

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

### Dumbbell endpoint markers

Set `appearance.series[].dumbbellMarkers` on a dumbbell series to style its lower and upper values independently. `ChartDumbbellMarkers` accepts optional `low` and `high` objects typed as `ChartDumbbellMarkerStyle`.

```ts
const appearance = {
  series: [{
    id: 'intervals',
    dumbbellMarkers: {
      low: { shape: 'square', radius: 5, fill: '#2c6dcd' },
      high: { shape: 'diamond', radius: 6, fill: '#2d815d', stroke: '#ffffff', strokeWidth: 2 },
    },
  }],
} satisfies NonNullable<ChartOptions<'dumbbell'>['appearance']>;
```

Shapes are `circle`, `square`, `diamond` and `triangle`. The default shape is `circle`. `radius` is measured in pixels from 1 to 16 and defaults to the chart's planned marker radius. Fill defaults to the series paint. An explicit stroke defaults to 1 px and accepts `strokeWidth` from 0 to 8. `low` and `high` follow the data values when the axis is reversed. When the ends coincide, the chart draws the `low` marker once. Both ends activate the same observation and keep the original interval values in tooltips and data exports. The SVG and PNG exports preserve their individual presentation.

## Presentation by observation

Set `appearance.points` to at most 256 entries with `seriesId`, `pointId` and a hexadecimal `color`. The IDs are the original data IDs, including known zero and absent values. A hidden or absent observation produces no extra mark. Lines and areas apply the override to point markers while keeping the connected stroke and area paint. Columns, horizontal bars, mixed columns, waterfall, scatter and bubble apply it to their individual marks. A point fill takes priority over the series pattern or palette. The legend continues to describe the series.

Keep the geometry in `referenceBands` and key `referenceBandStyles` by the same ID. Each style accepts `color`, `opacity` and `label`. An interval outside the window stays hidden. A label uses the available width and preserves its full text in the SVG.

With `tooltip.pinnable: true`, activate an observation and use the Pin detail control. The detail docks while pinned, survives pointer movement, and closes with Escape or the same control. Changing the data, replaying animation, or removing the observation from the visible frame releases it.

`setViewport(value)`, `zoomBy(factor)` and `resetViewport()` use the same viewport validation and proposal callback as built-in controls. With an applied `options.viewport.value`, update that value from the accepted proposal. A new `animation.revision` replays the enabled animation, clears transient exploration and releases a pinned detail. Controlled selection remains under the consumer's ownership.

## Drilldown

Import `createChartDrilldown` from `@neural-charts/web/drilldown`. Pass a root ID, nodes containing chart data and links keyed by source node, series ID and point ID. A link with a zero-valued point remains usable. Use `options.chart` for defaults and `options.nodes` for per-view overrides.

The default `activation: 'button'` presents a detail action after selection. Use `activation: 'point'` to open a linked node with a click, tap or Enter on its observation. Each mode keeps one chart mounted at a time. Going back restores the parent viewport, hidden series and focus. Call `exportSvg`, `exportPng` or `exportCsv` for the current view and call `destroy` when the host unmounts. `resolveChartDrilldownRoot` resolves the initial chart for server rendering. Angular consumers can use `NeuralChartDrilldown` from `@neural-charts/angular`.

## Contours and dendrogram links

For contours, set the exact threshold values in `layout.levels` and set `appearance.lineWidth` for the stroke. To implement interval and offset controls, keep the same level IDs and replace their values with a strictly increasing sequence. Set `appearance.contourShading: true` to add a smooth color field beneath the contour lines. Tooltips continue to expose the samples around each segment.

On dendrograms, `layout.linkShape` accepts `'orthogonal'`, `'straight'` or `'curved'`. The default is orthogonal. The shape applies in either orientation and leaves merge heights and node positions intact.

For flame charts, `layout.reversed: true` puts roots below descendants. Span IDs, the time axis and self duration stay the same when the rows are reversed.

Use an annotation with `shape: 'flag'` to mark an event at a visible observation. Set `point.seriesId` and `point.pointId` to choose the anchor, `text` for the short marker and `details` for the tooltip. The same tooltip is available when exploring the anchored point by keyboard.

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

### Fill gradients and series entrances

Set `appearance.series[].fillGradient` to a `ChartFillGradient`. Use `ChartLinearGradient` for `{ type: 'linear', angle, stops }`. The optional `angle` goes from `-360` to `360` degrees clockwise. The default `0` runs left to right. Use `ChartRadialGradient` for `{ type: 'radial', cx, cy, radius, stops }`. `cx` and `cy` are fractions of the painted shape from `0` to `1`, default `0.5`. `radius` is a relative radius between `0.05` and `2`, default `0.5`. Provide 2 to 16 ordered `ChartGradientStop` objects with `offset` from `0` to `1`, a hex `color` and optional `opacity` in the same interval. Repeated offsets create hard transitions. The gradient scales to each painted shape. The slice ID is the series ID for pie, donut and variable-radius pie.

This applies to filled shapes in the common Cartesian, range, radial and relationship families. A line's markers can use it when markers are enabled. Solid strokes and legend swatches continue to use series colors. Patterns and explicit marker or point fills take priority. Color-mapped matrices, treemaps, Gantt and financial families retain their existing semantic fills. SVG and PNG exports preserve gradient definitions and appearance.

Enable `animation.enabled` and set `appearance.series[].entranceAnimation` to a `ChartSeriesEntranceAnimation` to vary how a series or slice enters. `type` defaults to `auto`, which follows the family. `fade` changes opacity, `wipe` reveals from the start edge and `none` displays the series directly. Optional `duration` and `delay` accept milliseconds from `0` to `2000`. A missing duration inherits the chart timing. All animations interpolate linearly and respect reduced motion. Gantt window transitions and horizontal bar interpolation retain their own update behavior. Exported graphics use the completed state.

### Degradados y entrada por serie

`appearance.series[].fillGradient` admite `ChartLinearGradient` y `ChartRadialGradient`. En el degradado lineal, `angle` se mide en grados de `-360` a `360` y `0` avanza de izquierda a derecha. En el radial, `cx` y `cy` sitúan el centro entre `0` y `1`, con `0.5` por defecto. `radius` admite de `0.05` a `2`, con `0.5` por defecto. Ambos reciben de 2 a 16 `ChartGradientStop` ordenados, con posición `offset`, color hexadecimal y opacidad opcional, de `0` a `1`. Usa el ID del sector para circular y donut. El degradado adapta el tamaño a la forma, mantiene los trazos y el color de la leyenda, y queda por debajo de un patrón o relleno explícito. SVG y PNG incluyen el relleno final.

Con `animation.enabled`, `appearance.series[].entranceAnimation` controla la entrada de cada serie o sector. `ChartSeriesEntranceAnimation.type` admite `auto` para usar el efecto de la familia, `fade` para cambiar opacidad, `wipe` para revelar desde el inicio y `none` para mostrar directamente. `duration` y `delay` se indican en milisegundos entre `0` y `2000`. La interpolación es lineal y respeta la preferencia de movimiento reducido. Las exportaciones usan el resultado final.

### Fixed column placement and horizontal intervals

Set `layout.columnPlacement` with `ChartColumnPlacement` on an unstacked column chart or a mixed chart that contains scalar columns. `grouping: 'grouped'` is the default and assigns separate series slots. `grouping: 'overlay'` shares one category center. Each `ChartColumnPlacementSeries` entry has a column series `id`, an optional `width` from `0.25` to `1024` logical pixels and an optional `offset` from `-0.5` to `0.5` of the category band. An offset shifts the assigned slot in the category direction. The final rectangle stays inside its band and respects `layout.maxBarWidth`. A later series is painted and picked in front when marks overlap. The original points, axes and domains are retained. The same option works for horizontal bars and independent value axes on mixed columns. Stacks use their existing layout.

For `data.type: 'columnrange'`, set `layout.orientation: 'horizontal'` to place the original `axes.x` categories or positions on the physical vertical axis. `axes.y` remains the value domain and is drawn horizontally. The viewport and reference options still use the original axis IDs. Exports and tooltips keep the original `low` and `high` values, including under reversal and clipping.

### Colocación fija e intervalos horizontales

Usa `layout.columnPlacement` en columnas sin apilar o gráficas mixtas con columnas escalares. `ChartColumnPlacement.grouping` acepta `grouped` para conservar las posiciones separadas o `overlay` para compartir el centro de la categoría. `ChartColumnPlacementSeries` se aplica por `id`. `width` admite entre `0.25` y `1024` píxeles lógicos y `offset` desplaza la marca entre `-0.5` y `0.5` del ancho de su categoría. La marca se limita a su banda y respeta `layout.maxBarWidth`. Si hay solapamiento, la última serie queda delante y se puede seleccionar en la zona que cubre. Funciona con barras horizontales y con escalas de valores independientes en gráficas mixtas. El apilado sigue usando su disposición habitual.

Para intervalos de columna, `layout.orientation: 'horizontal'` sitúa las categorías o posiciones de `axes.x` en el eje vertical y los valores de `axes.y` en horizontal. El zoom, las referencias, el tooltip y las exportaciones siguen usando los ejes y los extremos `low` y `high` originales.

### Scatter trajectories and bar ranks

Set `layout.connectPoints: true` on scatter data with linear axes to draw a trajectory in input order. Missing and clipped observations break the path. Legend visibility, tooltips and data exports continue to use the original series and observations.

For overlapping scatter observations, set `layout.jitter` with a `ChartScatterJitter` configuration such as `{ seed: 23, x: 8, y: 5 }`. The seed is a required unsigned 32-bit integer. Each optional axis value accepts 0 to 64 logical pixels and defaults to zero. The same seed and series/point IDs keep the displacement consistent across redraws and input order changes. The displacement stays inside the plot. Zoom keeps the visual displacement where space allows and determines which observations to display from their original coordinates. Linear trajectories follow the displayed markers. Tooltips, selection events, tables and CSV report the original values. SVG and PNG preserve the displayed positions. Scatter supports jitter with linear and logarithmic scales.

For temporal rankings, sort the category axis and update the values while keeping each series and point ID stable. Set `animation.interpolateBars: true` on horizontal bars along with `animation.enabled: true`. The renderer interpolates position and length between updates for up to 128 bar observations, and observes the browser's reduced-motion preference.

### Regression degree / Grados de regresión

With `data.type: 'regression'`, use `layout.regressionDegree` to choose degree `1`, `2` or `3`. `ChartRegressionDegree` is the exported option type and the default is `1`. All source series use the selected degree. Change it with the regular options update, including the same Angular input or React and Vue prop. Each series and its fit retain their IDs between updates. Original samples keep their measured coordinates and appear in the data table and CSV. The fitted curve is a separate legend entry and only draws within the observed X interval.

Read `controller.getFrame().regression.models` for statistics and status. Linear fits have status `ready`, and polynomial fits have `polynomial-ready`. Polynomial coefficients use the normalized X and Y basis provided in `polynomial`. As a minimum, degree 2 needs three distinct X values and degree 3 needs four. The frame reports `insufficient-data`, `constant-x` or `singular` when it cannot produce that curve. The remaining original measurements stay available for interaction and export.

Set `options.layout.regressionDegrees: [1, 2, 3]` to compare several fits
against the same measurements. `ChartRegressionDegrees` accepts one to
three distinct values in draw order and cannot be combined with
`layout.regressionDegree`. Each fit has an independent legend entry and
tooltip. In comparison mode, use `ols:<degree>:<sourceSeriesId>` to refer to
a fit in series options and read `observation.regression.fitDegree` in a
tooltip template. Visible fits are included in image exports. The table
and CSV contain the original XY points.

Para comparar ajustes sobre los mismos datos, usa
`options.layout.regressionDegrees: [1, 2, 3]`. `ChartRegressionDegrees`
admite de uno a tres grados distintos y aplica su orden al dibujar. Elige
entre esa opción y `layout.regressionDegree`. Cada curva tiene su propia
leyenda y su tooltip indica el grado y la estimación. Las opciones por
serie usan `ols:<grado>:<idDeSerie>` y las plantillas de tooltip pueden
leer `observation.regression.fitDegree`. La exportación de imágenes
incluye las curvas visibles. La tabla y el CSV recogen las mediciones XY
originales.

### Composite gauges

Supply `ChartGaugeCompositionData` with `type: 'gauge'` and one to six `readings`. A `ChartGaugeReading` has an `id`, `label`, `value` and ascending numeric `domain`. It can include a `unit` and a `target` with a `value` and optional `label`. A `null` value keeps a scale or track and reads as missing. Over- and under-range readings keep the original value and stop the marker at the relevant end. A target outside its domain stays available in the tooltip and CSV when the reading has a value. Its mark is hidden.

```ts
import type { ChartGaugeCompositionData, ChartOptions } from '@neural-charts/web';

const data = {
  type: 'gauge',
  readings: [
    { id: 'output', label: 'Output', value: 72, domain: [0, 100], unit: 'pcs', target: { value: 80 } },
    { id: 'quality', label: 'Quality', value: 0.96, domain: [0, 1], target: { value: 0.95 } },
  ],
} as const satisfies ChartGaugeCompositionData;

const options = {
  layout: {
    preset: 'ring', style: 'solid',
    gaugeReadings: [
      { id: 'output', thickness: 0.85, ends: 'round', trackColor: '#dde5ef' },
      { id: 'quality', thickness: 0.60, ends: 'square', targetColor: '#663838' },
    ],
  },
} as const satisfies ChartOptions<'gauge'>;
```

The default `style: 'solid'` draws concentric KPI tracks. A `ChartGaugeReadingStyle` entry targets an existing ID. `thickness` is a fraction of that track's allotted radial slot from `0.1` to `1`, default `0.76`. `ends` chooses square or round caps and defaults to `square`. A complete track wraps without cap seams. `style: 'needle'` draws independent scales and needles around the same center. `radiusRatio` controls needle length from `0.2` to `1` times the shared dial radius. By default, needles follow the radius of their scale. `tickCount` requests from 2 to 12 ticks for a reading, with `0` hiding that scale. The default comes from `layout.tickCount`, or 5 when omitted. `trackColor` paints the track or scale and `targetColor` paints the target. `appearance.series` overrides the reading color by ID. The common `preset`, `startAngle` and `endAngle` set the sweep. Readouts, tooltips and exports retain each reading's numeric value and unit. `controller.getFrame().gaugeComposition` exposes scale geometry and visible states.

### Medidores compuestos

`ChartGaugeCompositionData` admite de una a seis `readings`. Cada `ChartGaugeReading` lleva `id`, `label`, `value` y un `domain` numérico ascendente. Admite `unit` y `target` con un valor y una etiqueta opcional. Con `value: null`, la escala o pista sigue visible y el texto indica que la medición está ausente. Si el valor queda fuera de su dominio, la marca se dibuja en el extremo correspondiente y los datos originales conservan la lectura. Los objetivos fuera del dominio quedan disponibles en los datos y se oculta su marca.

`style: 'solid'` dibuja pistas concéntricas. En `layout.gaugeReadings`, cada `ChartGaugeReadingStyle` se aplica por ID. `thickness` ocupa una fracción entre `0.1` y `1` de la pista asignada, con `0.76` por defecto. `ends` elige `square` o `round`. Con `style: 'needle'`, todas las agujas comparten centro y cada lectura conserva su escala. `radiusRatio` ajusta la longitud de la aguja entre `0.2` y `1`. `tickCount` solicita entre 2 y 12 marcas o usa `0` para ocultar esa escala. Se toma `layout.tickCount` como valor común y 5 como valor predeterminado. `trackColor` y `targetColor` controlan el color de la pista o escala y del objetivo. Para personalizar la lectura, usa `appearance.series` con el mismo ID. El arco común se define con `preset`, `startAngle` y `endAngle`. El tooltip, la tabla accesible y las exportaciones muestran los valores y unidades de origen de cada lectura.

### Financial time breaks

On a time-based financial chart, set `data.axes.x.breaks` to up to 512 ascending UTC epoch-millisecond pairs. List market closures such as nights, weekends or holidays. Breaks can overlap or appear in any order. The planner clips and merges them against the time domain. For example, `[Date.UTC(2026, 0, 9, 17), Date.UTC(2026, 0, 12, 9)]` joins Friday 17:00 to Monday 09:00 UTC. Supply an explicit calendar from your application when market hours vary by date or time zone.

Ticks, viewport controls and gestures use time remaining after removing the breaks. Tooltips, observations, source data and CSV keep their UTC timestamps. A time strictly inside a break is not drawn. The two boundary times share the same position. A window edge inside a break snaps inward to an active boundary, with the start on the later side and the end on the earlier side. A window entirely within a break is rejected with `EMPTY_FINANCIAL_TIME_WINDOW`. The `PlanFinancialXAxis` type is also available from `@neural-charts/web/financial`. Numeric axes, ordinal Renko and point-and-figure charts, and volume profiles use their own scales.

### Cortes temporales en gráficas financieras

En un eje de tiempo financiero, `data.axes.x.breaks` admite hasta 512 pares de milisegundos UTC. Pasa los cierres de mercado, como noches, fines de semana o festivos. Los cortes solapados se unen y se recortan al dominio. La aplicación puede generar los intervalos reales para un calendario o zona horaria. Las marcas, el zoom, el desplazamiento y la barra recorren el tiempo de mercado, mientras que los datos, los tooltips y el CSV mantienen sus timestamps.

Los dos extremos de un corte ocupan la misma posición. Un dato en el interior queda fuera del dibujo. Si una ventana empieza o termina dentro de un corte, su extremo se ajusta al límite activo hacia el interior. Se rechaza una ventana que queda por completo dentro de un cierre. `PlanFinancialXAxis` está disponible en `@neural-charts/web/financial`. Renko, punto y figura, los perfiles de volumen y los ejes numéricos conservan sus escalas propias.

## Plot activation

`ChartMountOptions.onPlotActivate` receives a `ChartPlotActivation` when the
pointer activates an empty position on a line, spline or scatter chart with
continuous axes. A point hit uses `onPointActivate`. Pan and pinch gestures
suppress the synthetic click that can follow them.

The event includes `x` and `y`, each with a numeric `value` and a `type`
of `number` or `time`. Time values are epoch milliseconds. The event also
includes the mounted chart's `revision` and the source `pointer`. Values
refer to the displayed axes and account for zoom, reversal and logarithmic
scales. Update your data through the chart's normal update method, props or
inputs. Provide a form or other explicit control for keyboard insertion.

JS/TS and React use `onPlotActivate`. Angular emits `plotActivate`. Vue
emits `plotActivate`, which can be wired as `@plot-activate` in a template.

## Financial window transforms and grouping

Import `transformFinancialWindow` from `@neural-charts/web/financial` or
`@neural-charts/core/financial`. Pass points with stable `id`, ascending
UTC epoch-millisecond `x`, and numeric or null `value`, a closed interval,
and `difference`, `percent`, or `cumulative`. Each result point preserves
its input identity and `sourceValue`. Run the same transform independently
for each series.

Difference and percent use the first present value in the displayed window.
Percent divides the signed difference by the magnitude of that baseline.
A zero baseline yields null percentages. Cumulative sums start at the
window's first present value and preserve gaps without resetting the sum.
Invalid inputs and results outside representable numeric limits throw a
`RangeError`.

`groupFinancialOhlcForWindow(data, {window, width, minPixelsPerGroup, unit})`
uses the visible window and available plot width to choose the finest UTC
grouping that fits. The default budget is eight pixels per group.
It preserves individual observations when they fit and returns the chosen unit,
the target bucket count, and each bucket's original point IDs. The largest
supported bucket is a month. If even that exceeds the budget, the result sets
`fitsTarget` to false and still returns all visible data. Set `unit` for
fixed UTC buckets or use `'none'` to preserve each original session explicitly.
`createFinancialOhlcGrouping(data).group(options)` accepts the same options and
reuses an index across window changes.

`groupFinancialOhlcForWindow` elige la agrupación UTC a partir del ancho
disponible. Usa `unit` para fijar el intervalo y `'none'` para conservar las
sesiones originales. `createFinancialOhlcGrouping(data).group(options)` reutiliza
el índice para consultar distintas ventanas. Si la agrupación supera la
densidad objetivo, `fitsTarget` indica el resultado y se conservan todos los ID.

## Linked financial navigators

`createFinancialViewport(domain, {range, minimumSpan, breaks})` creates a shared
UTC millisecond range. Subscribe to its state and pass the reported range
to the chart's controlled X viewport. Identical ranges produce no new event.
Calling `setDomain` fits the current selection inside the updated domain.

`createFinancialNavigator(host, viewport, options)` attaches a navigator
to a viewport. Two controls can use the same viewport and follow the same
range. Use horizontal or vertical tracks, an inside or outside mask, a
summary series, localized labels, and a keyboard increment in milliseconds.
The native range inputs and draggable window share that state. Call
`destroy()` to remove one navigator and its subscription. CSS custom
properties `--nc-navigator-track`, `--nc-navigator-outline`,
`--nc-navigator-mask` and `--nc-navigator-series` style the control.

`createFinancialTimeScale(domain, breaks)` supplies elapsed coordinates
for explicitly declared UTC breaks. `fromElapsed` offers earlier or later
bias when a break collapses two timestamps onto a shared coordinate.

Pass the same explicit `breaks` to `createFinancialViewport` and the chart's
`data.axes.x`. The current `state.timeScale` supplies the active duration and
conversions. The navigator scales its summary, mask and sliders to open
market time. `minimumSpan` and `keyboardStep` are open-market milliseconds
with breaks enabled. State ranges, formatted labels and callbacks carry
UTC timestamps. Setting a range entirely inside a break throws a
`RangeError` without changing the state.

### Navegadores financieros enlazados

`createFinancialViewport(domain, {range, minimumSpan, breaks})` comparte un
dominio y rango UTC entre el gráfico y uno o varios navegadores. Usa los
mismos `breaks` que en `data.axes.x` para que el resumen, la máscara, los
deslizadores y el arrastre recorran únicamente el tiempo de mercado.
`state.timeScale` convierte entre ese tiempo y el UTC original.
`minimumSpan` y `keyboardStep` se expresan en milisegundos de mercado
abierto cuando hay cortes. El estado, las etiquetas y las notificaciones
conservan el UTC. Un rango completamente cerrado provoca un `RangeError`
y conserva el estado anterior.

## Financial range loading

For periodic feeds, `@neural-charts/web/live` provides `createLiveChartSource({load, onState, interval})`. Pass the provided `AbortSignal` to the transport and parse the feed before returning a snapshot. `start()` loads immediately. The next request waits until the previous result settles plus the polling interval. The error state carries the last successful snapshot when available. `refresh()` aborts an active request and loads immediately. Call `destroy()` when the owner unmounts. All four integrations receive snapshots through their usual data input.

Para fuentes periódicas, `@neural-charts/web/live` ofrece `createLiveChartSource({load, onState, interval})`. Pasa el `AbortSignal` al transporte y procesa la respuesta antes de devolver los datos. `start()` carga de inmediato. El sondeo siguiente espera a que se resuelva la petición anterior y transcurra el intervalo. El estado de error incluye los últimos datos válidos si están disponibles. `refresh()` cancela la petición activa y vuelve a cargar de inmediato. Llama a `destroy()` al desmontar el componente. Las cuatro integraciones reciben los datos a través de su entrada habitual.

Import `createFinancialRangeSource` from `@neural-charts/web/financial`.
Create one source per chart owner. Supply a `fetch(request, signal)`
function and call `load` when the visible range changes. Each request
contains a closed UTC epoch-millisecond `window` and optional `series`
and `resolution` identifiers. Apply an `ok` result to the chart and use
the error result to offer a retry. The source returns `superseded` for a
pending request replaced by a newer one. It aborts obsolete work even if
the provider needs time to stop.

The source shares identical in-flight loads and keeps a bounded cache of
successful results. Use `{refresh: true}` for a fresh fetch and `destroy()`
when the chart owner unmounts. Cache entries hold the result the provider
returned. Treat a cached result as read-only.

## Network placement / Posición de los nodos de una red

Use `ChartNetworkData` for `type: 'networkgraph'`. A `ChartNetworkNode`
can have a `ChartNetworkPosition` with `x` and `y` from 0 to 1, measured
from the plot's top-left. Pinned coordinates must be distinct.
Set `options.layout.networkIterations` to an integer from 0 to 160
to cap the simulation. The default is 160. Use 0 for the deterministic
starting layout. Update the chart data to move or release a node.

Usa `ChartNetworkData` para `type: 'networkgraph'`. Un
`ChartNetworkNode` puede tener un `ChartNetworkPosition` con `x` e
`y` entre 0 y 1, medidos desde la esquina superior izquierda del
área de dibujo. Las coordenadas de los nodos fijos deben ser distintas.
Configura un entero entre 0 y 160 en `options.layout.networkIterations`
para limitar la simulación. El valor predeterminado es 160. Usa 0 para
conservar la distribución inicial reproducible. Actualiza los datos
para mover o soltar un nodo.

Set `networkEditing: {}` in the chart options to drag nodes directly.
With a node active, Alt and Shift plus an arrow key moves it by
`keyboardStep` from 0.001 to 0.5 of the full axis. The default is 0.02.
Escape cancels an active drag. Zoom and pan start in empty plot space.
`ChartNetworkNodeEdit` provides the node ID, its proposed normalized
position and input source. Handle it with Web's `onNetworkNodeEdit`,
Angular's `(networkNodeEdit)`, React's `onNetworkNodeEdit`, or Vue's
`@network-node-edit`. Web emits the bubbling `neural-network-node-edit`
DOM event when no callback is supplied. Use `applyNetworkNodeEdit` and
update the chart with its successful result. Passing `position: null`
to the helper returns the node to automatic placement.

Añade `networkEditing: {}` a las opciones para arrastrar nodos. Con un
nodo activo, Alt y Mayús más una flecha lo mueven según `keyboardStep`,
entre 0,001 y 0,5 del eje completo. El valor predeterminado es 0,02.
Escape cancela el arrastre en curso. El zoom y el desplazamiento con
gestos empiezan en un espacio libre. `ChartNetworkNodeEdit` incluye el
ID del nodo, la posición propuesta y el origen de la interacción.
Recíbelo en `onNetworkNodeEdit` de Web, `(networkNodeEdit)` de Angular,
`onNetworkNodeEdit` de React o `@network-node-edit` de Vue. Si no pasas
un callback a Web, emite el evento DOM `neural-network-node-edit`.
Usa `applyNetworkNodeEdit` y actualiza la gráfica si devuelve un
resultado válido. Pasa `position: null` al helper para devolver el nodo
a la disposición automática.

Assign `layer` to every node for stable columns in stage order.
The stage is an integer from 0 to 31. The source order determines
each node's position within its stage. The layered layout retains
its positions when groups are hidden and uses declared stages for
placement. Manual position and direct editing apply to the force layout.

Asigna `layer` a todos los nodos para mostrar las etapas en columnas
estables. La etapa es un entero de 0 a 31. El orden de los datos
determina la posición dentro de cada etapa. Ocultar un grupo mantiene
la disposición. La posición manual y la edición directa están
disponibles en la disposición por fuerzas.

## Polar layers / Capas polares

Use `ChartRadarData` with `mark: 'range'` and two source limits,
`low` and `high`, on a categorical direction. Set both limits to null
for a missing interval. Equal limits draw a thin arc. A bubble uses
`mark: 'bubble'`, a radial value `y` and a separate `size` to scale the
circle's area. Set `layout.polarBubbleRadii` to an ordered pixel pair
from 1 to 24. Tooltips and CSV retain the original interval and size.

Usa `ChartRadarData` con `mark: 'range'` y los límites originales
`low` y `high` para cada dirección. Usa dos valores nulos si falta el
intervalo. Los límites iguales se dibujan como un arco fino. Una burbuja
usa `mark: 'bubble'`, un valor radial `y` y una magnitud `size` que
escala el área del círculo. Define `layout.polarBubbleRadii` como dos
radios ordenados de 1 a 24 píxeles. El tooltip y el CSV conservan el
intervalo y el tamaño originales.

## Bubble transfers / Traslado de burbujas

`transferPackedBubblePoint(data, {id, toSeriesId})` moves the point to
another series and returns updated data plus `from` and `to` references.
Apply the returned data through the chart's normal update path. The
point ID and measurement stay the same. A destination that already
contains the ID produces a diagnostic and leaves the input intact.

`transferPackedBubblePoint(data, {id, toSeriesId})` mueve la burbuja a
otra serie y devuelve los datos actualizados junto con las referencias
`from` y `to`. Aplica el resultado con la actualización habitual de
la gráfica. Se conservan el identificador y la medición. Si el destino
ya contiene el identificador, la función devuelve un diagnóstico y
mantiene los datos de entrada.

```ts
import {transferPackedBubblePoint, type ChartPackedBubbleData} from '@neural-charts/web';

const data: ChartPackedBubbleData = {
  type:'packedbubble',
  series:[
    {id:'direct',name:'Direct',data:[{id:'mobile',value:120}]},
    {id:'partners',name:'Partners',data:[{id:'referral',value:65}]},
  ],
};

const result = transferPackedBubblePoint(data, {
  id:{seriesId:'direct',pointId:'mobile'},
  toSeriesId:'partners',
});
```

```ts
import { createChart, type ChartNetworkData, type ChartOptions } from '@neural-charts/web';

const data: ChartNetworkData = {
  type: 'networkgraph',
  nodes: [
    { id: 'api', label: 'API', position: { x: .25, y: .5 } },
    { id: 'worker', label: 'Worker' },
  ],
  links: [{ id: 'api-worker', from: 'api', to: 'worker' }],
};
const options: ChartOptions<'networkgraph'> = { layout: { networkIterations: 80 } };
const host = document.querySelector<HTMLElement>('#services');
if (host) createChart(host, data, options, { instanceId: 'services' });
```

## Drawing and annotations / Dibujo y anotaciones

Set `options.drawings` in JS/TS, Angular, React or Vue. A `ChartDrawing` is a line, rectangle, circle, path or text with a unique ID. Use a `ChartDrawingAnchor` with `kind: 'plot'` for proportional coordinates from 0 to 1, measured from the top left. Use `kind: 'point'` with a `ChartPointId` to follow an observation through zoom and resize. If the observation is outside the viewport or absent, the shape is omitted. Offsets and shape sizes are in pixels.

`applyChartDrawingChange` validates an add, replace or remove operation and returns the collection to use in the next options update. Shapes are clipped to the plot and included in SVG and PNG. They leave chart interaction available underneath. Text is plain text. The [drawing example](/drawing) shows editing, cancellation, attaching to an observation and SVG downloads.

Configura `options.drawings` en JS/TS, Angular, React o Vue. Cada `ChartDrawing` tiene un ID único y representa una línea, rectángulo, círculo, trayectoria o texto. Usa un `ChartDrawingAnchor` con `kind: 'plot'` para coordenadas proporcionales de 0 a 1 desde la esquina superior izquierda. Con `kind: 'point'` y un `ChartPointId`, la forma sigue a una observación al hacer zoom o redimensionar. Si la observación desaparece o queda fuera de la vista, se omite la forma. Los desplazamientos y tamaños de las formas se expresan en píxeles.

`applyChartDrawingChange` valida operaciones de alta, sustitución y baja y devuelve la colección para la siguiente actualización de opciones. Las formas se recortan al trazado, se incluyen en SVG y PNG y dejan disponibles los datos para interacción. El texto es plano. El [ejemplo de dibujo](/drawing?lang=es) permite editar, cancelar, anclar una forma y descargar el SVG.

## Trading sessions and axis zoom / Sesiones y zoom desde el eje

Import `compileFinancialCalendar` from `@neural-charts/web/financial`. It compiles weekly local sessions and holidays into UTC `sessions` and `breaks` for the supplied window. Use the breaks for the financial axis or navigator. Set `viewport: { axes: 'x', axisZoom: true }` to drag an interval directly on the X axis. On the focused axis, use plus or minus to zoom and Home to reset. Escape cancels an active selection. [Trading calendar](/financial-calendar).

Importa `compileFinancialCalendar` desde `@neural-charts/web/financial`. Convierte sesiones semanales y festivos locales en los intervalos UTC `sessions` y `breaks` de la ventana indicada. Usa los cierres en el eje financiero o el navegador. Con `viewport: { axes: 'x', axisZoom: true }` puedes arrastrar para elegir un intervalo sobre el propio eje X. Con foco en el eje, usa más o menos para acercar o alejar e Inicio para restablecer. Escape cancela una selección en curso. [Calendario de negociación](/financial-calendar?lang=es).

## Candle body width / Ancho del cuerpo de las velas

`layout.candleWidth` sets the desired body width in pixels and `layout.maxCandleWidth` caps it. The renderer also respects each session's available space. `layout.candleWidthBy: 'volume'` scales widths by the original volumes, including hidden series in the scale. Zero volume receives up to one pixel and missing volume uses the base width. These options work for regular and hollow candles, Heikin Ashi and Renko. [Volume-weighted candles](/charts/candlestick/volume-width).

`layout.candleWidth` fija el ancho deseado en píxeles y `layout.maxCandleWidth` lo limita. El trazado también respeta el espacio de cada sesión. `layout.candleWidthBy: 'volume'` pondera los anchos con el volumen original, incluidas las series ocultas en el cálculo de la escala. Un cero recibe hasta un píxel y un volumen ausente usa el ancho base. Válido para velas normales y huecas, Heikin Ashi y Renko. [Velas ponderadas por volumen](/charts/candlestick/volume-width?lang=es).

## Distribution with source observations / Distribución con observaciones

On a histogram or bell curve, `layout.sampleSeries` adds an independently toggleable scatter layer. Set its `name` and optional `color`. Each horizontal value comes directly from `data.samples` and the right axis shows its one-based order in that array. Repeated measurements share X and retain distinct IDs and Y positions. The CSV contains the original data. SVG and PNG include the visible layers. [Distribution example](/distribution-samples).

En un histograma o una campana, `layout.sampleSeries` añade una capa de dispersión que se puede ocultar por separado. Configura su `name` y su `color` opcional. En horizontal se representa el valor original de `data.samples`. El eje derecho muestra su posición en el array a partir de 1. Las mediciones repetidas comparten X y conservan sus propios ID y posición vertical. El CSV conserva los datos originales. SVG y PNG incluyen las capas visibles. [Ejemplo de distribución](/distribution-samples?lang=es).

## Uncertainty on independent scales / Incertidumbre con escalas independientes

In mixed charts, `type: 'errorbar'` accepts `low` and `high` for each category. A `linkedTo` ID inherits the linked series' Y axis and centers the caps on its column, if visible. An unlinked series uses the primary axis or its explicit `yAxis`, which can be a named additional axis. A linked series must use the same axis as its target. The tooltip keeps both original endpoints and applies that axis's format, even when the visible geometry is clipped. [Four scales example](/additional-axes).

En las gráficas mixtas, `type: 'errorbar'` acepta `low` y `high` por categoría. Con `linkedTo`, el intervalo hereda el eje Y de la serie vinculada y se centra en su columna si está visible. Un intervalo independiente usa el eje primario o su `yAxis`, que admite el identificador de un eje adicional. Cuando existe un vínculo, ambos elementos deben usar el mismo eje. El tooltip conserva ambos extremos originales y aplica el formato de ese eje aunque se recorte el dibujo. [Ejemplo de cuatro escalas](/additional-axes?lang=es).

## Large raster heatmaps / Mapas de calor rasterizados

Set `layout.raster: true` to draw a discrete heatmap using one lossless bitmap. The grid supports up to 512 categories on each axis and 100,000 positions in total, including positions without a supplied value. The bitmap uses one pixel per cell, with transparent pixels for absent positions. The normal missing-value treatment applies to explicit nulls. The tooltip and CSV keep the original measurements and IDs. SVG embeds the bitmap, and PNG captures the visible plot at the requested export size. For cell gutters or bilinear interpolation, use the standard vector renderer. [Large heatmap example](/dense-heatmap).

Activa `layout.raster: true` para dibujar el mapa de calor discreto en una imagen sin pérdida. La matriz admite hasta 512 categorías por eje y 100.000 posiciones en total, incluidas las que carecen de dato. La imagen usa un píxel por celda. Las posiciones ausentes quedan transparentes y los valores nulos explícitos conservan el tratamiento habitual. El tooltip y el CSV mantienen los datos e ID originales. El SVG incorpora la imagen y el PNG captura el trazado al tamaño solicitado. Para usar separación entre celdas o interpolación bilineal, utiliza el trazado vectorial estándar. [Ejemplo de mapa de calor de gran volumen](/dense-heatmap?lang=es).

## Scalar financial aggregation / Agregación financiera escalar

`groupFinancialScalarForWindow` from `@neural-charts/web/financial` accepts strictly time-ordered observations with unique IDs. Pass an inclusive UTC window and a `rule` of `first`, `last`, `minimum`, `maximum`, `sum` or `mean`. Omit `unit` for grouping based on the visible width, use `'none'` to keep original rows, or select a specific unit. An integer `origin` anchors fixed-duration groups. Calendar months use their UTC boundaries. Each bucket retains every source ID and ignores missing measurements when calculating. A bucket with no known measurement stays null. [Financial navigator](/stock-navigator).

`groupFinancialScalarForWindow` de `@neural-charts/web/financial` recibe observaciones estrictamente ordenadas en el tiempo y con ID únicos. Usa una ventana UTC inclusiva y una `rule` con valor `first`, `last`, `minimum`, `maximum`, `sum` o `mean`. Si omites `unit`, se elige la granularidad según el ancho visible. Con `'none'` se conservan las filas originales y también se puede elegir una unidad. Un `origin` entero fija el comienzo de los grupos de duración fija. Los meses de calendario usan sus límites UTC. Cada grupo conserva todos sus ID de origen, ignora los valores ausentes al calcular y queda en nulo si no hay ninguna medición conocida. [Navegador financiero](/stock-navigator?lang=es).

## Financial overlays / Indicadores sobre cotizaciones

`layout.financialOverlays` accepts up to six moving averages with unique IDs. `ChartFinancialOverlay` takes the source series ID, method (`sma`, `ema` or `wma`), period and optional color. Set `index` to `open`, `high`, `low` or `close` to choose the price field. The default is `close`. The layer follows the candle positions, trading calendar and viewport. Hiding the source also hides its averages. Use `appearance.series` with the overlay ID to set the line style. OHLC, HLC and standard or hollow candle charts support these overlays. [Financial workspace](/stock-workspace).

`layout.financialOverlays` admite hasta seis medias móviles con ID únicos. Cada `ChartFinancialOverlay` recibe el ID de la serie de origen, el método (`sma`, `ema` o `wma`), el período y un color opcional. Selecciona el campo de precio con `index` (`open`, `high`, `low` o `close`). Usa `close` por defecto. La capa sigue la posición de las velas, el calendario y la ventana visible. Al ocultar la cotización también se ocultan sus medias. Usa `appearance.series` con el ID de la media para configurar el trazo. Se puede aplicar a OHLC, HLC y velas estándar o huecas. [Puesto de trabajo financiero](/stock-workspace?lang=es).

## Reusing overlapping financial windows / Reutilización de ventanas financieras solapadas

`createFinancialRangeSource` accepts optional `reuse.slice` and `reuse.merge` callbacks for measurements with stable timestamps. For the same series and resolution, it can slice a cached window or fetch the missing intervals around an overlap. `merge` receives ordered `FinancialRangeChunk` objects. Return `undefined` when their revisions or spacing differ to request the full window. Explicit refresh revalidates the whole window. [History on demand](/financial-loading).

`createFinancialRangeSource` admite los callbacks opcionales `reuse.slice` y `reuse.merge` para mediciones con tiempos estables. Para la misma serie y resolución, puede recortar una ventana en caché o pedir los tramos que faltan alrededor de un solape. `merge` recibe objetos `FinancialRangeChunk` ordenados. Devuelve `undefined` si sus revisiones o intervalos difieren para pedir la ventana completa. Un refresco explícito vuelve a solicitarla entera. [Histórico bajo demanda](/financial-loading?lang=es).
