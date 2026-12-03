import { rasterizeChartJpeg, type PdfExportOptions } from './export.js';
import { serializeChartExport } from './export-layout.js';
import { chartPagesPdf } from './pdf.js';
import { planWith, snapshot, type ChartPlanner } from './planning.js';
import { pointColors } from './series-style.js';
import { plotSize } from './svg.js';
import type { ChartGanttData, ChartOptions } from './types.js';

export async function exportGanttSchedule(doc: Document, planner: ChartPlanner, data: ChartGanttData, original: ChartOptions,
  id: string, settings: PdfExportOptions): Promise<Blob> {
  const {signal, maxPages = 200, pixelRatio = 2, width = 900, height = 540, ...composition} = settings;
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw Error('INVALID_PDF_PAGE_LIMIT');
  if (signal?.aborted) throw Error('EXPORT_ABORTED');
  const {viewport, ...presentation} = original;
  const options: ChartOptions = {...presentation, width, height, gantt: {...original.gantt}, viewport: {axes: 'x'}};
  const schedule = snapshot({...data, tasks: data.tasks.map(task => task.collapsed ? {...task, collapsed: false} : task)});
  const colors = pointColors(options, schedule);
  const size = plotSize(schedule, options, width, composition.composition !== 'plot');
  const makeFrame = (first: number, dimensions = size) => {
    const result = planWith(planner, schedule, options, dimensions, [], {}, first);
    if (result.status === 'invalid') throw Error(result.diagnostic.message);
    return result.value;
  };
  const initial = makeFrame(0);
  const rows = initial.ganttRows;
  if (!rows) throw Error('GANTT_PDF_REQUIRES_SCHEDULE');
  const perPage = Math.max(1, rows.count);
  const pageCount = Math.max(1, Math.ceil(rows.total / perPage));
  if (pageCount > maxPages) throw Error('PDF_PAGE_LIMIT');
  const pages = [];
  for (let index = 0; index < pageCount; index++) {
    if (signal?.aborted) throw Error('EXPORT_ABORTED');
    const first = index * perPage;
    const cut = Math.max(0, perPage - (rows.total - first)) * rows.rowHeight;
    const frame = index === 0 ? initial : makeFrame(first,
      rows.orientation === 'vertical' ? {...size, width: size.width - cut} : {...size, height: size.height - cut});
    if (index && frame.ganttRows?.first !== first) throw Error('INVALID_PDF_PAGE_RANGE');
    const svg = serializeChartExport(frame, options, id + '-page-' + (index + 1), undefined, [], composition, width, colors);
    pages.push(await rasterizeChartJpeg(svg, doc, {pixelRatio, ...(settings.background ? {background: settings.background} : {}), ...(signal ? {signal} : {})}));
  }
  if (signal?.aborted) throw Error('EXPORT_ABORTED');
  return chartPagesPdf(pages, pixelRatio);
}
