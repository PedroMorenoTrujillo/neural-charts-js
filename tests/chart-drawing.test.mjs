import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyChartDrawingChange, renderChartSvg} from '../dist/index.js';

const plot=(x,y)=>({kind:'plot',x,y});
const data={type:'line',axes:{x:{type:'linear',domain:[0,10]},y:{type:'linear',domain:[0,10]}},series:[]};
const mount={instanceId:'drawing-test'};
const line={id:'link',kind:'line',from:plot(.2,.2),to:plot(.7,.5),arrow:true,style:{stroke:'#135aaa'}};
const text={id:'note',kind:'text',at:plot(.4,.6),text:'<time> & quantity'};

test('validates drawing edits and leaves the input collection intact',()=>{
  const drawings=Object.freeze([line]);
  const added=applyChartDrawingChange(drawings,{type:'add',drawing:text});
  assert.equal(added.status,'ok');
  assert.equal(drawings.length,1);
  assert.deepEqual(added.value,[line,text]);
  assert.equal(applyChartDrawingChange(drawings,{type:'add',drawing:line}).status,'invalid');
  assert.equal(applyChartDrawingChange(drawings,{type:'remove',id:'unknown'}).status,'invalid');
  assert.equal(applyChartDrawingChange(drawings,{type:'replace',drawing:{...line,style:{stroke:'url(#unsafe)'}}}).status,'invalid');
  assert.equal(applyChartDrawingChange(drawings,{type:'replace',drawing:{...line,to:plot(1.1,.5)}}).status,'invalid');
  const replacement=applyChartDrawingChange(added.value,{type:'replace',drawing:{...text,text:'Updated'}});
  assert.equal(replacement.status,'ok');
  assert.equal(replacement.value[1].text,'Updated');
  assert.deepEqual(applyChartDrawingChange(replacement.value,{type:'remove',id:'note'}),{status:'ok',value:[line]});
});

test('exports a diagram with escaped text and skips unavailable point anchors',()=>{
  const circle={id:'point-circle',kind:'circle',at:{kind:'point',id:{seriesId:'samples',pointId:'p1'},dx:2,dy:-4},radius:12};
  const options={drawings:[line,text,circle]};
  const empty=renderChartSvg(data,options,mount);
  assert.equal(empty.status,'ok');
  assert.match(empty.value,/<g data-chart-drawings="" clip-path="url\(#drawing-test-clip\)"/);
  assert.match(empty.value,/<clipPath id="drawing-test-clip"/);
  assert.match(empty.value,/data-chart-drawing="link"[^]*?<polygon /);
  assert.match(empty.value,/&lt;time&gt; &amp; quantity/);
  assert.doesNotMatch(empty.value,/data-chart-drawing="point-circle"/);
  const withData=renderChartSvg({...data,series:[{id:'samples',name:'Samples',data:[{id:'p1',x:3,y:7}]}]},options,mount);
  assert.equal(withData.status,'ok');
  assert.match(withData.value,/data-chart-drawing="point-circle"[^]*?<circle [^>]+r="12"/);
});
