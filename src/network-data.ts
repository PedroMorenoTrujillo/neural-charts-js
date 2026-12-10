import {invalid} from './planning.js';
import type {ChartNetworkData, ChartNetworkNodeEdit, ChartNetworkPosition, ChartResult} from './types.js';

export function applyNetworkNodeEdit(
  data: ChartNetworkData,
  edit: Pick<ChartNetworkNodeEdit, 'id'> & {readonly position: ChartNetworkPosition | null},
): ChartResult<ChartNetworkData> {
  if (data?.type !== 'networkgraph' || !Array.isArray(data.nodes)) return invalid('NETWORK_DATA_REQUIRED', 'data');
  if (data.nodes.some(node => node?.layer !== undefined)) return invalid('NETWORK_EDITING_REQUIRES_FORCE_LAYOUT', 'data.nodes');
  const {id, position} = edit ?? {};
  const index = data.nodes.findIndex(node => node.id === id?.pointId && (node.groupId ?? 'nodes') === id?.seriesId);
  if (index < 0) return invalid('UNKNOWN_NETWORK_NODE', 'edit.id');
  if (position !== null && (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
      position.x < 0 || position.x > 1 || position.y < 0 || position.y > 1)) {
    return invalid('INVALID_NETWORK_POSITION', 'edit.position');
  }
  const current = data.nodes[index]!;
  if (position === null ? current.position === undefined : current.position?.x === position.x && current.position?.y === position.y) {
    return {status:'ok',value:data};
  }
  if (position && data.nodes.some(node => node !== current && node.position?.x === position.x && node.position?.y === position.y)) {
    return invalid('DUPLICATE_NETWORK_POSITION', 'edit.position');
  }
  const {position: _position, ...node} = current;
  const nodes = [...data.nodes];
  nodes[index] = position ? {...node,position:{x:position.x,y:position.y}} : node;
  return {status:'ok',value:{...data,nodes}};
}
