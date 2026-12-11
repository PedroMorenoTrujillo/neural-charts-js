import assert from 'node:assert/strict';
import test from 'node:test';
import { createFinancialViewport } from '../dist/financial.js';

test('A viewport clamps and deduplicates linked ranges and shrinks with its domain', () => {
  const viewport = createFinancialViewport([0, 100], { range: [10, 20], minimumSpan: 5 });
  const seen = [];
  const stop = viewport.subscribe(state => {
    seen.push(state.revision);
    viewport.setRange(state.range);
  });
  assert.deepEqual(viewport.setRange([95, 105]).range, [90, 100]);
  assert.deepEqual(viewport.setRange([95, 105]).range, [90, 100]);
  assert.deepEqual(viewport.setRange([83, 84]).range, [83, 88]);
  assert.deepEqual(viewport.setDomain([81, 84]).range, [81, 84]);
  assert.deepEqual(seen, [0, 1, 2, 3]);
  stop();
  assert.deepEqual(viewport.setDomain([0, 100]).range, [0, 100]);
  assert.deepEqual(seen, [0, 1, 2, 3]);
});

test('Reentrant range updates preserve revision order across subscribers', () => {
  const viewport = createFinancialViewport([0, 100]);
  const seen = [];
  viewport.subscribe(state => {
    if (state.revision === 1) viewport.setRange([20, 40]);
  });
  viewport.subscribe(state => seen.push(state.revision));
  assert.deepEqual(viewport.setRange([10, 30]).range, [20, 40]);
  assert.deepEqual(seen, [0, 2]);
});

test('Linked controls identify each accepted change and keep the origin of deduplicated revisions', () => {
  const viewport = createFinancialViewport([0,100], {range:[10,30],minimumSpan:5});
  const received = [];
  viewport.subscribe(({revision,source})=>received.push([revision,source]));
  viewport.setRange([11,30], 'price');
  viewport.setRange([11,30], 'volume');
  viewport.setDomain([15,80], 'sessions');
  viewport.reset('all');
  assert.deepEqual(received,[[0,undefined],[1,'price'],[2,'sessions'],[3,'all']]);
  assert.deepEqual(viewport.getState().range,[15,80]);
});

test('Linked viewport snaps to both sides of closed sessions while emitting raw UTC ranges', () => {
  const breaks = [[20, 50], [45, 80]];
  const viewport = createFinancialViewport([0, 100], { range: [0, 30], minimumSpan: 5, breaks });
  assert.deepEqual(viewport.getState().range, [0, 20]);
  assert.equal(viewport.getState().timeScale.duration, 40);
  assert.deepEqual(viewport.getState().timeScale.breaks, [[20, 80]]);
  assert.deepEqual(viewport.setRange([60, 90]).range, [80, 90]);
  const before = viewport.getState();
  assert.throws(() => viewport.setRange([30, 70]), /no open market time/);
  assert.throws(() => viewport.setDomain([30, 70]), /entire domain/);
  assert.equal(viewport.getState(), before);
  breaks[0][0] = 2;
  assert.deepEqual(viewport.setDomain([10, 95]).timeScale.breaks, [[20, 80]]);
  assert.deepEqual(viewport.setRange([94, 95]).range, [90, 95]);
  assert.deepEqual(viewport.reset().range, [10, 95]);
});

test('A complete compressed selection starts and ends at boundaries with open time', () => {
  const viewport = createFinancialViewport([0, 100], { breaks: [[0, 20], [80, 100]] });
  assert.deepEqual(viewport.getState().range, [20, 80]);
  assert.deepEqual(viewport.setDomain([10, 105]).range, [20, 105]);
  viewport.setRange([22, 30]);
  assert.deepEqual(viewport.reset().range, [20, 105]);
});
