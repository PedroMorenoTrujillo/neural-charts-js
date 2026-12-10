import assert from 'node:assert/strict';
import test from 'node:test';
import { planWebChart } from '../dist/index.js';
import { plotActivation } from '../dist/plot-activation.js';

const series = [{ id: 'samples', name: 'Samples', data: [
  { id: 'start', x: 1, y: 1 },
  { id: 'end', x: 100, y: 100 },
] }];

function frame(type = 'line', axes = {}, options = {}) {
  const result = planWebChart({
    type,
    axes: { x: { type: 'linear', domain: [1, 100] }, y: { type: 'linear', domain: [1, 100] }, ...axes },
    series,
  }, options, { width: 400, height: 300 }, [], { includeContinuousPlot: true });
  assert.equal(result.status, 'ok', JSON.stringify(result));
  return result.value;
}

test('A plot activation uses the data coordinates of the projected ticks', () => {
  const projected = frame();
  const left = projected.labels[0], right = projected.labels.at(-1), y = projected.grid[1];
  const activation = plotActivation(projected, (left.x + right.x) / 2, y.y, 3);
  assert.equal(activation.source, 'pointer');
  assert.equal(activation.revision, 3);
  assert.equal(activation.x.type, 'number');
  assert.ok(Math.abs(activation.x.value - (left.value + right.value) / 2) < 1e-10);
  assert.ok(Math.abs(activation.y.value - y.value) < 1e-10);
  assert.equal(plotActivation(projected, 0, 0, 3), undefined);
  assert.ok(Object.isFrozen(activation.x));
});

test('Plot activation inverts a reversed log axis without interpolating its raw values', () => {
  const options = { scales: { x: { type: 'log' } } };
  const projected = frame('scatter', { x: { type: 'linear', domain: [1, 100], reversed: true } }, options);
  const [left, right] = projected.continuousPlot.x.range;
  assert.ok(left > right);
  const activation = plotActivation(projected, (left + right) / 2, projected.grid[1].y, 4);
  assert.ok(Math.abs(activation.x.value - 10) < 1e-10);
});

test('Time coordinates use epoch milliseconds from the visible viewport', () => {
  const start = Date.UTC(2026, 0, 1), end = Date.UTC(2026, 0, 9);
  const window = [Date.UTC(2026, 0, 3), Date.UTC(2026, 0, 7)];
  const data = {
    type: 'spline',
    axes: { x: { type: 'time', domain: [start, end] }, y: { type: 'linear', domain: [0, 100] } },
    series: [{ id: 'samples', name: 'Samples', data: [
      { id: 'start', x: start, y: 1 }, { id: 'end', x: end, y: 100 },
    ] }],
  };
  const options = { viewport: { axes: 'x', value: { x: window } } };
  const size = { width: 400, height: 300 };
  assert.equal(planWebChart(data, options, size).value.continuousPlot, undefined);
  const result = planWebChart(data, options, size, [], { includeContinuousPlot: true });
  assert.equal(result.status, 'ok', JSON.stringify(result));
  const { x, y } = result.value.continuousPlot;
  const activation = plotActivation(result.value, (x.range[0] + x.range[1]) / 2, (y.range[0] + y.range[1]) / 2, 5);
  assert.deepEqual(activation.x, { type: 'time', value: Date.UTC(2026, 0, 5) });
});

test('Explicit continuous axes allow adding the first point to an empty plot', () => {
  const data = {
    type: 'scatter',
    axes: { x: { type: 'linear', domain: [0, 100] }, y: { type: 'linear', domain: [0, 100] } },
    series: [{ id: 'samples', name: 'Samples', data: [] }],
  };
  const result = planWebChart(data, {}, { width: 400, height: 300 }, [], { includeContinuousPlot: true });
  assert.equal(result.status, 'ok', JSON.stringify(result));
  assert.equal(result.value.observations.length, 0);
  assert.deepEqual(plotActivation(result.value, 200, 150, 1), {
    x: { type: 'number', value: 50 }, y: { type: 'number', value: 50 }, source: 'pointer', revision: 1,
  });
});
