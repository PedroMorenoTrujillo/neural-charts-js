import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLiveChartSource} from '../dist/live.js';

test('refresh cancels the previous result, failures preserve the last snapshot, and teardown suppresses updates', async () => {
  const states = [];
  const pending = [];
  const source = createLiveChartSource({
    load: signal => new Promise((resolve, reject) => pending.push({signal, resolve, reject})),
    onState: state => states.push(state),
    interval: 60_000,
  });
  source.start();
  source.start();
  assert.equal(pending.length, 1);
  source.refresh();
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve(2);
  pending[0].resolve(1);
  await Promise.resolve();
  assert.deepEqual(states.at(-1), {status: 'ready', value: 2});
  source.refresh();
  const error = Error('offline');
  pending[2].reject(error);
  await Promise.resolve();
  assert.deepEqual(states.at(-1), {status: 'error', value: 2, error});
  source.refresh();
  source.destroy();
  assert.equal(pending[3].signal.aborted, true);
  pending[3].resolve(3);
  await Promise.resolve();
  assert.deepEqual(states.at(-1), {status: 'loading', value: 2});
  source.start();
  source.refresh();
  assert.equal(pending.length, 4);
});
