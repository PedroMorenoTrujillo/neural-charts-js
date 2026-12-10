import test from 'node:test';
import assert from 'node:assert/strict';
import {createLineEnvelope,createDenseScatterIndex,exportDensityCsv} from '../dist/density.js';

test('Density CSV walks all immutable originals in input order and preserves gaps',async()=>{
  const points=[{id:'p1',x:0,y:-4},{id:'missing',x:1,y:null},{id:'p3',x:2,y:10}];
  const index=createLineEnvelope(points);
  assert.deepEqual([...index.originals()],points);
  assert.deepEqual([...index.originals()],points);
  const scatter=createDenseScatterIndex([points[2],points[0]]);
  assert.deepEqual([...scatter.originals()],[points[2],points[0]]);
  const blob=await exportDensityCsv(index.originals(),{delimiter:';',bom:true});
  assert.equal(blob.type,'text/csv;charset=utf-8');
  assert.deepEqual([...new Uint8Array((await blob.arrayBuffer()).slice(0,3))],[239,187,191]);
  assert.equal(await blob.text(),'"id";"x";"y"\r\n"p1";"0";"-4"\r\n"missing";"1";""\r\n"p3";"2";"10"\r\n');
});

test('Density CSV releases its input when a large download is cancelled',async()=>{
  const controller=new AbortController();
  const point={id:'p',x:5,y:2};
  let closed=false;
  function* stream(){
    try{
      for(let index=0;index<100_000;index++)yield point;
    }finally{
      closed=true;
    }
  }
  const exportPromise=exportDensityCsv(stream(),{signal:controller.signal});
  controller.abort();
  await assert.rejects(exportPromise,/EXPORT_ABORTED/);
  assert.equal(closed,true);
});
