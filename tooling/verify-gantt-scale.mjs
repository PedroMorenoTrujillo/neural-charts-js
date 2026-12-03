import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium, firefox, webkit} from 'playwright';

const {outputFiles: [bundle]} = await build({
  stdin: {contents: "export {createChart} from './dist/index.js';", resolveDir: process.cwd()},
  bundle: true, write: false, platform: 'browser', target: 'es2022', format: 'iife', globalName: 'Neural',
});
const count = 100_000;
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport: {width: 900, height: 730}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<main id="chart"></main>');
    await page.addScriptTag({content: bundle.text});
    const initial = await page.evaluate(count => {
      const tasks = Array.from({length: count}, (_, i) => ({
        id: String(i), label: 'Task ' + i, start: i % 23, end: 25 + i % 23, completed: (i % 11) / 10,
        ...(i ? {dependencies: [String(i - 1)]} : {}),
      }));
      const start = performance.now();
      const result = Neural.createChart(document.querySelector('#chart'), {type: 'gantt', tasks, axes: {x: {type: 'linear'}}},
        {title: 'Large schedule', height: 400, capacity: {points: count}, viewport: {axes: 'x'}}, {
          instanceId: 'large-schedule', onDiagnostic: diagnostic => { throw Error(diagnostic.reason); },
        });
      if (result.status !== 'ok') throw Error(JSON.stringify(result.diagnostic));
      globalThis.chart = result.value;
      const frame = chart.getFrame();
      return {ms: performance.now() - start, total: frame.ganttRows.total, rows: frame.ganttRows.count,
        nodes: document.querySelectorAll('svg *').length};
    }, count);
    assert.equal(initial.total, count);
    assert(initial.rows > 6 && initial.rows < 20);
    assert(initial.nodes < 250);
    const samples = [];
    for (const index of [143, 50_000, 80_004, count - initial.rows, 0]) {
      const start = await page.evaluate(index => {
        const port = document.querySelector('[data-gantt-scroll]');
        return (port.scrollTop = index * 24, performance.now());
      }, index);
      await page.waitForFunction(index => chart.getFrame().ganttRows.first === index, index, {timeout: 5000});
      const state = await page.evaluate(start => {
        const port = document.querySelector('[data-gantt-scroll]'), svg = port.querySelector('svg');
        const frame = chart.getFrame();
        return {ms: performance.now() - start, first: frame.observations[0]?.id.pointId,
          rendered: frame.observations.length, svgTop: svg.getBoundingClientRect().top,
          portTop: port.getBoundingClientRect().top, nodes: svg.querySelectorAll('*').length};
      }, start);
      assert.equal(state.first, String(index));
      assert.equal(state.rendered, initial.rows);
      assert(Math.abs(state.svgTop - state.portTop) < 2, JSON.stringify(state));
      assert(state.nodes < 250);
      samples.push(Math.round(state.ms));
    }
    const pointer = await page.evaluate(() => {
      const marks = document.querySelector('[data-layer="marks"]');
      const point = chart.getFrame().observations[0];
      const position = new DOMPoint(point.x, point.y).matrixTransform(marks.getScreenCTM());
      return {x: position.x, y: position.y};
    });
    await page.mouse.move(pointer.x, pointer.y);
    await page.waitForFunction(() => document.querySelector('[role="tooltip"]:not([hidden])')?.textContent.startsWith('Task 0\n'), undefined, {timeout: 3000});
    await page.mouse.click(pointer.x, pointer.y);
    assert.deepEqual(await page.evaluate(() => chart.getSelection()), [{seriesId: 'tasks', pointId: '0'}]);
    await page.evaluate(() => { document.querySelector('[data-gantt-scroll]').scrollTop = 50_000 * 24; });
    await page.waitForFunction(() => chart.getFrame().ganttRows.first === 50_000);
    assert.deepEqual(await page.evaluate(() => chart.getSelection()), [{seriesId: 'tasks', pointId: '0'}]);
    const zoom = await page.evaluate(() => {
      const initialTasks = chart.getFrame().ganttTasks;
      const start = performance.now();
      const result = chart.zoomBy(2);
      const frame = chart.getFrame();
      return {status: result.status, ms: performance.now() - start, retained: frame.ganttTasks === initialTasks, rows: frame.ganttRows.total,
        applied: frame.viewport.value.x};
    });
    assert.equal(zoom.status, 'ok');
    assert.equal(zoom.rows, count);
    assert(zoom.retained && zoom.applied);
    const exported = await page.evaluate(() => {
      const result = chart.exportCsv(), svg = chart.exportSvg();
      return {status: result.status, csvEnd: result.status === 'ok' && result.value.includes('"Task 99999"'),
        svgWindow: !svg.includes('Task 99999') && svg.includes('Task 50000')};
    });
    assert.deepEqual(exported, {status: 'ok', csvEnd: true, svgWindow: true});
    const resized = await page.evaluate(count => {
      const result = chart.updateOptions({title: 'Large schedule', height: 400, capacity: {points: count},
        viewport: {axes: 'x', value: chart.getFrame().viewport.value}, gantt: {rowHeight: 32}});
      const rows = chart.getFrame().ganttRows;
      return {status: result.status, rows, scrollTop: document.querySelector('[data-gantt-scroll]').scrollTop};
    }, count);
    assert.equal(resized.status, 'ok');
    assert.equal(resized.rows.first, 50_000);
    assert(resized.rows.count < initial.rows);
    assert.equal(resized.scrollTop, 50_000 * 32);
    await page.setViewportSize({width: 375, height: 650});
    await page.waitForFunction(() => document.querySelector('#chart svg').getBoundingClientRect().width < 375);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({browser: engine.name(), initial, scrollMs: samples, zoom}));
  } finally {
    await browser.close();
  }
}
