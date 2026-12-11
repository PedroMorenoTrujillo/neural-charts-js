import assert from 'node:assert/strict';
import test from 'node:test';
import { createFinancialRangeSource } from '../dist/financial.js';

const request = (i, series = 'A') => ({ window: [i, i + 10], series, resolution: 'minute' });

test('fetches only missing intervals when a compatible cached window overlaps',async()=>{
  const seen=[];
  const source=createFinancialRangeSource({
    fetch:async range=>{
      seen.push(range.window);
      return Array.from({length:range.window[1]-range.window[0]+1},(_,i)=>range.window[0]+i);
    },
    reuse:{
      slice:({value},target)=>value.filter(x=>x>=target.window[0]&&x<=target.window[1]),
      merge:(chunks)=>chunks.flatMap(chunk=>chunk.value),
    },
  });
  const first=request(12);
  const covered={...first,window:[14,17]};
  assert.equal((await source.load(first)).cached,false);
  assert.deepEqual(await source.load(covered),{status:'ok',value:[14,15,16,17],cached:true});
  const next={...first,window:[10,24]};
  const result=await source.load(next);
  assert.deepEqual(result.value,Array.from({length:15},(_,i)=>i+10));
  assert.equal(result.cached,false);
  assert.deepEqual(seen,[[12,22],[10,11],[23,24]]);
  assert.equal((await source.load(next)).cached,true);
  await source.load({...next,series:'B'});
  assert.deepEqual(seen.at(-1),[10,24]);
  source.destroy();
});

test('refetches the requested window when the provider identifies a new revision',async()=>{
  const seen=[];
  let revision=1;
  const source=createFinancialRangeSource({
    fetch:async range=>{seen.push(range.window);return {revision};},
    reuse:{
      slice:({value})=>value,
      merge:(chunks)=>chunks.every(({value})=>value.revision===chunks[0].value.revision)?chunks[0].value:undefined,
    },
  });
  await source.load(request(1));
  revision=2;
  assert.deepEqual(await source.load(request(5)),{status:'ok',value:{revision:2},cached:false});
  assert.deepEqual(seen,[[1,11],[12,15],[5,15]]);
  source.destroy();
});

test('New range cancels unfinished work and old results never enter the cache', async () => {
  const pending = [];
  const source = createFinancialRangeSource({
    fetch: (range, signal) => new Promise(resolve => pending.push({ range, signal, resolve })),
  });
  const earlier = source.load(request(1));
  assert.equal(earlier, source.load(request(1)));
  await Promise.resolve();
  const later = source.load(request(2));
  assert.deepEqual(await earlier, { status: 'superseded' });
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve('new');
  assert.deepEqual(await later, { status: 'ok', value: 'new', cached: false });
  pending[0].resolve('stale');
  assert.deepEqual(await source.load(request(2)), { status: 'ok', value: 'new', cached: true });
  const retry = source.load(request(1));
  await Promise.resolve();
  assert.equal(pending.length, 3);
  source.destroy();
  assert.deepEqual(await retry, { status: 'superseded' });
  assert.equal(pending[2].signal.aborted, true);
});

test('Range cache is bounded by recent usage per series and refresh invalidates a successful entry', async () => {
  let calls = 0;
  const source = createFinancialRangeSource({ fetch: async () => ++calls, maxCachedWindows: 2 });
  assert.equal((await source.load(request(1))).value, 1);
  assert.equal((await source.load(request(1, 'B'))).value, 2);
  assert.equal((await source.load(request(1))).cached, true);
  await source.load(request(3));
  assert.equal((await source.load(request(1, 'B'))).value, 4);
  assert.equal((await source.load(request(1, 'B'), { refresh: true })).value, 5);
  source.destroy();
  assert.deepEqual(await source.load(request(1)), { status: 'superseded' });
});

test('A provider can fail and retry, and receives a snapshot of the requested window', async () => {
  const source = createFinancialRangeSource({ fetch: async ({window}) => {
    if (window[0] === 1) throw new Error('unavailable');
    return window[0];
  } });
  const invalid = await source.load(request(1));
  assert.equal(invalid.status, 'error');
  assert.match(invalid.error.message, /unavailable/);
  const input = request(3);
  const result = source.load(input);
  input.window[0] = 4;
  assert.deepEqual(await result, { status: 'ok', value: 3, cached: false });
  assert.throws(() => source.load({ window: [10, 0] }), RangeError);
});
