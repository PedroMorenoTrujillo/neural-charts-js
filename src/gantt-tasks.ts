import { invalid } from './planning.js';
import type { ChartGanttData, ChartGanttTask, ChartResult } from './types.js';

/** Append a task to caller-owned data. The renderer validates the resulting schedule when it is applied. */
export function addGanttTask(data: ChartGanttData, task: ChartGanttTask): ChartResult<ChartGanttData> {
  if (!task || typeof task.id !== 'string' || !task.id.trim() || data.tasks.some(current => current.id === task.id))
    return invalid('INVALID_GANTT_NEW_TASK_ID', 'data.tasks');
  return {status: 'ok', value: {...data, tasks: [...data.tasks, task]}};
}

/** Remove a leaf task and its incident dependency links in one immutable operation. */
export function removeGanttTask(data: ChartGanttData, taskId: string): ChartResult<ChartGanttData> {
  const task = data.tasks.find(task => task.id === taskId);
  if (!task) return invalid('GANTT_TASK_NOT_FOUND', 'data.tasks');
  if (data.tasks.some(task => task.parentId === taskId))
    return invalid('GANTT_TASK_HAS_CHILDREN', 'data.tasks');
  if (task.parentId && data.tasks.some(parent => parent.id === task.parentId && parent.summary === 'children') &&
      !data.tasks.some(sibling => sibling.id !== taskId && sibling.parentId === task.parentId))
    return invalid('GANTT_SUMMARY_REQUIRES_CHILD', 'data.tasks');
  const tasks = [];
  for (const current of data.tasks) {
    if (current.id === taskId) continue;
    const dependencies = current.dependencies?.filter(link => (typeof link === 'string' ? link : link.from) !== taskId);
    tasks.push(dependencies?.length === current.dependencies?.length ? current : {...current, dependencies: dependencies!});
  }
  return {status: 'ok', value: {...data, tasks}};
}
