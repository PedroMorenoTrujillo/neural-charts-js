import type { PlanSpec, PlanOptions, PlanFrame, PlanObservation, PlanViewportValue } from '@neural-charts/core';

export type ChartType = PlanSpec['family'];
type Source = PlanSpec;
export type RootLayoutKey = 'parameters' | 'orientation' | 'groupGap' | 'barGap' | 'maxBarWidth' | 'holeRatio' | 'bandwidth' | 'resolution' | 'normalization' | 'gapRatio' | 'rowPadding' | 'coordinates' | 'stacking' | 'innerRadiusRatio' | 'opacity' | 'padding' | 'minFontSize' | 'maxFontSize' | 'rotations' | 'seed' | 'maxWords' | 'startAngle' | 'nodePadding' | 'nodeWidth' | 'reversed' | 'nodeRadius' | 'linkWidth' | 'pointPadding' | 'grouping' | 'labelPosition' | 'labelMaxWidth' | 'markerRadius' | 'splitSeries' | 'minRadiusRatio' | 'radiusScale' | 'columns' | 'whiskerWidth' | 'capWidth' | 'binCount' | 'intervals' | 'standardDeviations' | 'neckWidth' | 'neckHeight' | 'preset' | 'tileShape' | 'connectPoints';
type Value<S, K extends PropertyKey> = S extends unknown ? K extends keyof S ? S[K] : never : never;
type RootLayout = { readonly [K in RootLayoutKey]?: Value<PlanSpec, K> };
type Pictorial = NonNullable<Extract<PlanSpec, { family: 'pictorial' }>['pictorial']>;
type Contour = Extract<PlanSpec, { family: 'contour' }>['contour'];
export type ChartLayoutOptions = RootLayout & Partial<Omit<NonNullable<PlanOptions['circular']>, 'gaugeStyle'>> & Readonly<{
  style?: 'solid' | 'needle';
  stackGroups?: PlanOptions['stackGroups'];
  /** Total width in pixels of the space at zero in a horizontal stack. Defaults to 0. */
  centerGap?: PlanOptions['centerGap'];
  bands?: Extract<PlanSpec, { family: 'bullet' }>['bands'];
  shape?: Pictorial['shape']; gap?: number; background?: boolean;
  levels?: Contour['levels']; segmentBudget?: number;
}>;
type Point<P> = P extends readonly (infer V)[] ? readonly Point<V>[] : P extends object ? { readonly [K in keyof P as K extends 'color' | 'datum' | 'markers' | 'dash' ? never : K]: Point<P[K]> } & { readonly color?: never; readonly datum?: never } : P;
type Series<S> = S extends { readonly data: readonly (infer P)[] } ? Omit<S, 'color' | 'markers' | 'dash' | 'data'> & { readonly data: readonly Point<P>[]; readonly color?: never; readonly markers?: never; readonly dash?: never } : S;
type Axis<A> = A extends object ? Omit<A, 'title' | 'grid' | 'labels'> & { readonly title?: never; readonly grid?: never; readonly labels?: never } : A;
type Data<S> = S extends Source ? { readonly [K in keyof S as K extends RootLayoutKey | 'title' | 'description' | 'color' | 'unit' | 'pictorial' | 'colorAxis' | 'contour' | 'centerName' | 'centerColor' | (S['family'] extends 'bullet' ? 'bands' : never) ? never : K extends 'family' ? 'type' : K]:
  K extends 'axes' ? { readonly [A in keyof S[K]]: Axis<S[K][A]> }
    : K extends 'series' ? S[K] extends readonly (infer R)[] ? readonly Series<R>[] : S[K]
    : K extends 'tasks' ? S['family'] extends 'gantt' ? S[K] : Point<S[K]>
    : Point<S[K]>
} & { readonly family?: never; readonly title?: never; readonly description?: never } : never;
/** Numeric data and stable identities. Presentation belongs to options. */
export type ChartData = Data<Source>;
export type ChartGanttData = Extract<ChartData, {type: 'gantt'}>;
export type ChartGanttTask = ChartGanttData['tasks'][number];
export type ChartPointId = Readonly<{ seriesId: string; pointId: string }>;
export interface ChartNumberFormat {
  readonly style?: 'decimal' | 'percent' | 'currency' | 'unit'; readonly currency?: string;
  readonly currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
  readonly currencySign?: 'standard' | 'accounting';
  readonly unit?: string; readonly unitDisplay?: 'short' | 'narrow' | 'long';
  readonly prefix?:string; readonly suffix?:string;
  readonly notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
  readonly minimumFractionDigits?: number; readonly maximumFractionDigits?: number;
  readonly useGrouping?: boolean; readonly signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
}
export type ChartFillPattern = 'none' | 'diagonal' | 'dots' | 'crosshatch';
export interface ChartSeriesStyle {
  readonly id: string; readonly color?: string;
  readonly dash?: 'solid' | 'dashed' | 'dotted';
  readonly marker?: 'circle' | 'square' | 'diamond' | 'triangle';
  readonly markerRadius?: number; readonly fillOpacity?: number;
  readonly markerFill?: string;
  readonly markerStroke?: string;
  readonly markerStrokeWidth?: number;
  readonly pattern?: ChartFillPattern;
}
export interface ChartPointStyle extends ChartPointId {
  readonly color: string;
}
export interface ChartReferenceBandStyle {
  readonly id: string;
  readonly label?: string;
  readonly color?: string;
  readonly opacity?: number;
}
export type ChartLabelLayout = 'auto' | 'all' | 'truncate';
export interface ChartTextStyle {
  readonly align?: 'left' | 'center' | 'right';
  readonly color?: string;
  readonly fontSize?: number;
  readonly fontWeight?: 400 | 500 | 600 | 700;
}
export interface ChartWaterfallStyle {
  readonly positiveColor?: string;
  readonly negativeColor?: string;
  readonly totalColor?: string;
  readonly connectorColor?: string;
}
export interface ChartAxisOptions {
  readonly visible?: boolean; readonly title?: string;
  /** Accessible explanation of the values shown on this axis. */
  readonly accessibilityDescription?: string;
  /** Repeat the category labels on the right of a horizontal bar chart. Set this on axes.x. */
  readonly mirrorCategoryLabels?: boolean;
  readonly titleStyle?: ChartTextStyle;
  readonly numberFormat?: ChartNumberFormat;
  readonly labels?: Readonly<{maxLines?: 1 | 2 | 3; maxCharacters?: number; rotation?: number; layout?: ChartLabelLayout; style?: Omit<ChartTextStyle, 'align'>}>;
}
export interface ChartReferenceStyle {
  readonly id:string; readonly color?:string;
  readonly dash?:'solid'|'dashed'|'dotted'; readonly width?:number;
}
export interface ChartDateFormat {
  readonly timeZone?: string;
  readonly year?: 'numeric' | '2-digit'; readonly month?: 'numeric' | '2-digit' | 'short' | 'long' | 'narrow';
  readonly day?: 'numeric' | '2-digit'; readonly hour?: 'numeric' | '2-digit';
  readonly minute?: 'numeric' | '2-digit'; readonly second?: 'numeric' | '2-digit';
  readonly weekday?: 'short' | 'long' | 'narrow'; readonly hourCycle?: 'h11' | 'h12' | 'h23' | 'h24';
}
/** Presentation rules resolve against the owning container, in declaration order. */
export interface ChartResponsiveRule {
  readonly minWidth?: number; readonly maxWidth?: number;
  readonly options: Pick<ChartOptions, 'height' | 'legend' | 'axes' | 'appearance' | 'tooltip'>;
}
export interface ChartAccessibilityOptions {
  readonly description?: string;
  readonly keyboard?: boolean;
  readonly announceDataChanges?: boolean;
  readonly seriesDescriptions?: readonly Readonly<{id: string; description: string}>[];
  readonly pointDescriptions?: readonly Readonly<{id: ChartPointId; description: string}>[];
}
export enum ChartDownloadFormat {
  Csv = 'csv',
  Png = 'png',
  Svg = 'svg',
  Pdf = 'pdf',
}

export enum ChartDownloadMenuPosition {
  Top = 'top',
  Bottom = 'bottom',
}

export enum ChartToolbarAction {
  Csv = 'download-csv',
  Png = 'download-png',
  Svg = 'download-svg',
  Pdf = 'download-pdf',
  Zoom = 'zoom',
  /** @deprecated Use Zoom to place all three zoom controls together. */
  ZoomIn = 'zoom-in',
  /** @deprecated Use Zoom to place all three zoom controls together. */
  ZoomOut = 'zoom-out',
  /** @deprecated Use Zoom to place all three zoom controls together. */
  ResetZoom = 'reset',
}

export {ChartDownloadMenuPosition as ChartToolbarPosition};

export enum ChartZoomPosition {
  Toolbar = 'toolbar',
  Below = 'below',
}

/** Settings for the optional zoom increment slider. */
export interface ChartZoomOptions {
  /** Show the slider before the three zoom buttons. Defaults to false. */
  readonly showSlider?: boolean;
  /** Keep the controls in the main toolbar or place them on a separate row below the chart. Defaults to Toolbar. */
  readonly position?: ChartZoomPosition;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly increment?: number;
  readonly label?: string;
}

export interface ChartGanttOptions extends Omit<NonNullable<PlanOptions['gantt']>, 'firstRow'> {
  /** Minimum height of a visible task row in pixels. Defaults to 24. */
  readonly rowHeight?: number;
  /** Corner radius for all bars in pixels. Use 0 for straight corners. */
  readonly barCornerRadius?: number;
  readonly columns?: readonly ChartGanttColumn[];
  /** Fill and text styling for the side table. */
  readonly tableStyle?: ChartGanttTableStyle;
  /** Per-task labels drawn with the chart in SVG and exports. */
  readonly labels?: readonly ChartGanttTaskLabel[];
  /** Fill overrides for task bars, keyed by stable task ID. */
  readonly taskStyles?: readonly ChartGanttTaskStyle[];
  /** Background intervals on individual rows of a horizontal Gantt. Requires an X viewport. */
  readonly rowBands?: readonly ChartGanttRowBand[];
  /** Make the PDF menu item export all schedule pages. */
  readonly pdfScope?: 'view' | 'schedule';
  /** Display an overview and time range controls. Requires viewport.axes = 'x'. */
  readonly navigator?: ChartGanttNavigatorOptions;
  /** Draw a calendar header on a horizontal time axis with an X viewport. */
  readonly timeline?: ChartGanttTimelineOptions;
  /** Enable schedule editing for visible tasks. Requires a time-axis viewport. */
  readonly editing?: ChartGanttEditingOptions;
}

export interface ChartGanttEditRules {
  readonly move?: boolean;
  readonly resize?: boolean;
  readonly resizeStart?: boolean;
  readonly resizeEnd?: boolean;
  readonly reassign?: boolean;
  /** Snap relative changes to this step. Defaults to a UTC day or one numeric unit. */
  readonly step?: number;
  readonly minDuration?: number;
  /** Inclusive limits in the units of the time axis. */
  readonly minStart?: number;
  readonly maxEnd?: number;
}

export interface ChartGanttTaskEditRules extends ChartGanttEditRules {
  readonly taskId: string;
  /** Tasks with the same group move by the same time delta. */
  readonly group?: string;
}

export interface ChartGanttEditingOptions extends ChartGanttEditRules {
  readonly tasks?: readonly ChartGanttTaskEditRules[];
  /** Minimum pointer travel in CSS pixels. Defaults to 4. */
  readonly dragThreshold?: number;
  /** Draw the proposed bars and their progress while dragging. Defaults to an outline. */
  readonly livePreview?: boolean;
}

export interface ChartGanttTaskChange {
  readonly taskId: string;
  /** Milestones have matching start and end here. */
  readonly previous: Readonly<{start: number; end: number; resourceId?: string}>;
  readonly next: ChartGanttTaskChange['previous'];
}

export interface ChartGanttTaskEdit extends ChartGanttTaskChange {
  readonly action: 'move' | 'resize-start' | 'resize-end' | 'reassign';
  readonly source: 'pointer' | 'keyboard';
  /** Other tasks in the same move. Apply all changes in one transaction. */
  readonly related?: readonly ChartGanttTaskChange[];
}

export interface ChartGanttDragEvent {
  readonly phase: 'start' | 'preview' | 'cancel';
  readonly taskId: string;
  readonly action: Exclude<ChartGanttTaskEdit['action'], 'reassign'>;
  readonly proposal?: ChartGanttTaskEdit;
}

interface GanttColumnHeading {
  readonly heading: string;
  readonly width?: number;
}
type GanttTableTextStyle = ChartTextStyle;

export interface ChartGanttTableRowStyle {
  /** Task or resource ID according to the chart's grouping. */
  readonly rowId: string;
  readonly background?: string;
  readonly text?: GanttTableTextStyle;
}

export interface ChartGanttTableStyle {
  readonly headerBackground?: string;
  readonly rowBackground?: string;
  readonly alternateRowBackground?: string;
  readonly headerText?: GanttTableTextStyle;
  readonly cellText?: GanttTableTextStyle;
  readonly rows?: readonly ChartGanttTableRowStyle[];
}


export type ChartGanttColumn = GanttColumnHeading & (Readonly<{
  field: 'label' | 'start' | 'end' | 'completed' | 'resource';
}> | Readonly<{
  field: 'custom';
  format?: 'text' | 'number' | 'percent' | 'date';
  values: readonly Readonly<{rowId: string; value: string | number | null}>[];
}>);

export interface ChartGanttTaskLabel {
  readonly taskId: string;
  readonly text?: string;
  readonly symbol?: 'circle' | 'diamond' | 'check' | 'flag';
  /** Use `inside` for compact text on bars with enough room. */
  readonly placement?: 'above' | 'inside';
}

export interface ChartGanttTaskStyle {
  readonly taskId: string;
  readonly color?: string;
  readonly pattern?: ChartFillPattern;
}

export interface ChartGanttRowBand {
  readonly id: string;
  /** Task or resource ID according to the chart's grouping. */
  readonly rowId: string;
  /** Same units as the time axis. Time axes use UTC milliseconds. */
  readonly from: number;
  readonly to: number;
  readonly label?: string;
  readonly color?: string;
  readonly pattern?: ChartFillPattern;
  /** Draw the interval below the bars by default, or over them with `above`. */
  readonly placement?: 'below' | 'above';
}

export type ChartGanttTimelineUnit = 'day' | 'hour' | 'minute' | 'second';

export interface ChartGanttTimelineLevel {
  readonly unit: ChartGanttTimelineUnit;
  readonly format?: Omit<ChartDateFormat, 'timeZone'>;
}

export interface ChartGanttTimelineOptions {
  /** One to three levels, ordered from coarsest to finest. Defaults to day, hour and minute. */
  readonly levels?: readonly ChartGanttTimelineLevel[];
  /** Inherits formatting.date.timeZone, or UTC. */
  readonly timeZone?: string;
}

export interface ChartGanttNavigatorOptions {
  /** Replaces the default Day, Week, Month and Year shortcuts on time axes. */
  readonly presets?: readonly (
    | Readonly<{label: string; span: number; unit?: never; amount?: never}>
    | Readonly<{label?: string; unit: 'day' | 'week' | 'month' | 'year'; amount?: number; span?: never}>
  )[];
  /** Show the full-range reset. On by default. */
  readonly showReset?: boolean;
}

export interface ChartOptions<T extends ChartType = ChartType> {
  readonly title?: string; readonly description?: string;
  readonly animation?: Readonly<{ enabled?: boolean; duration?: number; revision?: number; interpolateBars?: boolean }>;
  readonly capacity?: PlanOptions['capacity'];
  readonly scales?: PlanOptions['scales'];
  readonly hierarchy?: PlanOptions['hierarchy'];
  readonly gantt?: ChartGanttOptions;
  readonly referenceBands?: PlanOptions['referenceBands'];
  readonly referenceBandStyles?: readonly ChartReferenceBandStyle[];
  readonly referenceLabels?: readonly Readonly<{ id: string; text: string }>[];
  readonly referenceStyles?: readonly ChartReferenceStyle[];
  readonly annotations?: readonly Readonly<{ id: string; point: ChartPointId; text: string; dx?: number; dy?: number }>[];
  readonly unit?: string;
  readonly theme?: 'light' | 'dark'; readonly direction?: 'ltr' | 'rtl';
  readonly themeTokens?: import('./theme.js').ChartTheme;
  readonly locale?: 'en' | 'es';
  readonly width?: number; readonly height?: number;
  readonly responsive?: readonly ChartResponsiveRule[];
  readonly accessibility?: ChartAccessibilityOptions;
  readonly formatting?: Readonly<{locale?: string; number?: ChartNumberFormat; date?: ChartDateFormat}>;
  readonly layout?: ChartLayoutOptions;
  readonly appearance?: Readonly<{ colors?: readonly string[]; series?: readonly ChartSeriesStyle[]; points?: readonly ChartPointStyle[]; bandColors?: readonly string[]; risingColor?: string; fallingColor?: string; lineWidth?: number; markers?: boolean; markerRadius?: number; dataLabels?: boolean; stackLabels?: boolean; centerName?: string; labelLimit?: number; dataLabelLayout?: ChartLabelLayout;
    titleStyle?: ChartTextStyle; descriptionStyle?: ChartTextStyle;
    /** Minimum width of the data area. Narrower hosts scroll the SVG. */
    minPlotWidth?: number;
    waterfall?: 'waterfall' extends T ? ChartWaterfallStyle : never;
    /** Smooth the colors between measured heatmap cells. Defaults to 'none'. */
    heatmapInterpolation?: 'heatmap' extends T ? 'none' | 'bilinear' : never;
    /** Radius in pixels for Bar and Column marks. Defaults to square corners. */
    barCornerRadius?: 'column' extends T ? number : never;
  }>;
  readonly colorAxis?: T extends 'heatmap' | 'tilemap' ? Extract<PlanSpec, { family: 'tilemap' }>['colorAxis'] : never;
  readonly axes?: Readonly<{ grid?: boolean; x?: ChartAxisOptions; y?: ChartAxisOptions; secondaryY?: ChartAxisOptions }>;
  readonly legend?: Readonly<{ visible?: boolean; position?: 'top' | 'bottom' | 'left' | 'right'; interactive?: boolean; reverse?: boolean; maxLabelCharacters?: number; itemSpacing?: number; maxHeight?: number }>;
  readonly tooltip?: Readonly<{ enabled?: boolean; content?: 'point' | 'shared'; placement?: 'auto' | 'docked' | 'below'; crosshair?: boolean; pinnable?: boolean; background?: string; foreground?: string; maxWidth?: number; maxHeight?: number }>;
  /** Built-in download buttons in display order. Omit or pass [] to hide them. */
  readonly downloadMenu?: readonly `${ChartDownloadFormat}`[];
  /** Places the download toolbar above or below the chart and its legend. Defaults to Bottom. */
  readonly downloadMenuPosition?: `${ChartDownloadMenuPosition}`;
  /** When supplied, replaces the download menu and the default zoom buttons. */
  readonly toolbar?: Readonly<{actions: readonly ChartToolbarAction[]; position?: ChartDownloadMenuPosition}>;
  readonly viewport?: Readonly<{ axes: 'x' | 'y' | 'xy'; value?: PlanViewportValue; controls?: boolean; zoom?: Readonly<ChartZoomOptions>; pan?: boolean; pinch?: boolean; wheel?: false | 'ctrl' | 'always' }>;
  readonly hiddenSeriesIds?: readonly string[];
  readonly selectedPoints?: readonly ChartPointId[];
  readonly references?: PlanOptions['references'];
}
/** Real renderer measurements; Core remains responsible for word sizing and packing. */
export interface ChartPlanningPorts { readonly measureWords?: (requests: readonly import('@neural-charts/core').PlanWordCloudMeasurementRequest[]) => readonly import('@neural-charts/core').PlanWordCloudMeasurement[]; readonly fontKey?: string; }
export type ChartDiagnostic = Readonly<{ code: string; reason: string; path: string; message: string }>;
export type ChartResult<T> = Readonly<{ status: 'ok'; value: T }> | Readonly<{ status: 'invalid'; diagnostic: ChartDiagnostic }>;
export interface ChartMountOptions {
  readonly instanceId: string;
  readonly content?: import('./content.js').ChartContentPorts;
  readonly onPointActivate?: (event: Readonly<{ id: ChartPointId; observation: PlanObservation; source: 'pointer' | 'keyboard'; revision: number }>) => void;
  readonly onHiddenSeriesChange?: (ids: readonly string[]) => void;
  readonly onSelectionChange?: (ids: readonly ChartPointId[]) => void;
  readonly onViewportChange?: (value: PlanViewportValue) => void;
  readonly onGanttTaskEdit?: (event: ChartGanttTaskEdit) => void;
  readonly onGanttDrag?: (event: ChartGanttDragEvent) => void;
  readonly onDiagnostic?: (diagnostic: ChartDiagnostic) => void;
  readonly synchronization?: import('./synchronization.js').ChartSynchronization;
}
export interface ChartController {
  update(data: ChartData, options?: ChartOptions, content?:import('./content.js').ChartContentPorts): ChartResult<number>;
  /** Apply presentation/interaction options to the last owned data without replacing it. */
  updateOptions(options: ChartOptions, content?:import('./content.js').ChartContentPorts): ChartResult<number>;
  /** Apply presentation capabilities without changing data, viewport or selection ownership. */
  updateContent(content?:import('./content.js').ChartContentPorts):ChartResult<number>;
  getFrame(): PlanFrame;
  getSelection(): readonly ChartPointId[];
  getHiddenSeriesIds(): readonly string[];
  setViewport(value: PlanViewportValue): ChartResult<PlanViewportValue>;
  zoomBy(factor: number): ChartResult<PlanViewportValue>;
  resetViewport(): ChartResult<PlanViewportValue>;
  exportSvg(options?: import('./export-layout.js').SvgExportOptions): string;
  exportCsv(options?: import('./export.js').CsvExportOptions): ChartResult<string>;
  exportPng(options?: import('./export.js').PngExportOptions): Promise<Blob>;
  exportPdf(options?: import('./export.js').PdfExportOptions): Promise<Blob>;
  destroy(): void;
}
export type { PlanFrame, PlanObservation };
