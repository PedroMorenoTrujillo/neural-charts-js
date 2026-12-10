import type {LineEnvelopePoint} from '@neural-charts/core/density';
import {csvCell} from './csv-cell.js';
import type {CsvExportOptions} from './export.js';

export {createLineEnvelope, type LineEnvelope, type LineEnvelopePoint, type LineEnvelopeResult, type LineEnvelopeWindow} from '@neural-charts/core/density';
export {createDenseScatterIndex, type DenseScatterPoint, type DenseScatterBounds, type DenseScatterIndex} from '@neural-charts/core/density';

export interface DensityCsvOptions extends CsvExportOptions {
  readonly signal?: AbortSignal;
}

/** Export original IDs, coordinates and gaps, including observations outside the visible window. */
export async function exportDensityCsv(points:Iterable<LineEnvelopePoint>, options:DensityCsvOptions={}):Promise<Blob> {
  const {delimiter=',',bom=false,signal}=options;
  if ((delimiter!==','&&delimiter!==';')||typeof bom!=='boolean') throw new RangeError('INVALID_CSV_OPTIONS');
  if (signal?.aborted) throw Error('EXPORT_ABORTED');
  const parts=[(bom?'\ufeff':'')+['id','x','y'].map(csvCell).join(delimiter)+'\r\n'];
  let chunk:string[]=[];
  for (const point of points) {
    if (!point||typeof point.id!=='string'||!Number.isFinite(point.x)||
      (point.y!==null&&!Number.isFinite(point.y))) throw new RangeError('INVALID_DENSITY_POINT');
    chunk.push([csvCell(point.id),csvCell(String(point.x)),csvCell(point.y===null?'':String(point.y))].join(delimiter)+'\r\n');
    if (chunk.length!==16_384) continue;
    parts.push(chunk.join(''));
    chunk=[];
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    if (signal?.aborted) throw Error('EXPORT_ABORTED');
  }
  if (chunk.length) parts.push(chunk.join(''));
  return new Blob(parts,{type:'text/csv;charset=utf-8'});
}
