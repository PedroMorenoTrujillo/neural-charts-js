import type {ChartGanttTaskLabel, ChartGanttVectorSymbol} from './types.js';

export const ganttSymbolSize = (symbol: ChartGanttVectorSymbol) => symbol.size ?? 10;
export const ganttSymbolStrokeWidth = (symbol: ChartGanttVectorSymbol) => symbol.strokeWidth ?? 1.5;

const paths = new WeakMap<ChartGanttVectorSymbol, string>();
/** The options boundary validates all numbers and commands before serialization. */
export function ganttVectorPath(symbol: ChartGanttVectorSymbol): string {
  const cached = paths.get(symbol);
  if (cached !== undefined) return cached;
  const size = ganttSymbolSize(symbol);
  const at = (x: number, y: number) => `${x * size},${y * size}`;
  const path = symbol.commands.map(command => {
    switch (command.type) {
      case 'Z': return 'Z';
      case 'M': case 'L': return command.type + at(command.x, command.y);
      case 'Q': return 'Q' + at(command.cx, command.cy) + ' ' + at(command.x, command.y);
      case 'C': return 'C' + at(command.c1x, command.c1y) + ' ' + at(command.c2x, command.c2y) + ' ' + at(command.x, command.y);
    }
  }).join(' ');
  paths.set(symbol, path);
  return path;
}

const descriptions = new WeakMap<readonly ChartGanttTaskLabel[], ReadonlyMap<string, string>>();
export function ganttSymbolDescription(labels: readonly ChartGanttTaskLabel[] | undefined, taskId: string): string | undefined {
  if (!labels) return;
  let map = descriptions.get(labels);
  if (!map) {
    const entries = new Map<string, string>();
    for (const {taskId: id, symbol} of labels) if (typeof symbol === 'object' && symbol.ariaLabel) entries.set(id, symbol.ariaLabel);
    descriptions.set(labels, map = entries);
  }
  return map.get(taskId);
}
