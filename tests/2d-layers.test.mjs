import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportChartCsv, renderChartSvg, transferPackedBubblePoint} from '../dist/index.js';

const mount={instanceId:'layers-test'};
test('exports polar sectors, coincident intervals, proportional bubbles and source values', () => {
  const data={type:'radar',axes:{x:{type:'category',values:['N','S','E'].map(id=>({id}))},y:{type:'linear',domain:[0,80]}},series:[
    {id:'range',name:'Interval',mark:'range',data:[{id:'wide',x:'N',low:12,high:100},{id:'flat',x:'S',low:44,high:44}]},
    {id:'bubble',name:'Volume',mark:'bubble',data:[{id:'big',x:'E',y:60,size:31}]},
  ]};
  const svg=renderChartSvg(data,{layout:{polarBubbleRadii:[2,19]}},mount);
  assert.equal(svg.status,'ok');
  assert.match(svg.value,/data-polar-range="wide"/);
  assert.match(svg.value,/data-polar-range="flat"[^>]+fill="none" stroke="#[\da-f]+"/i);
  assert.match(svg.value,/data-polar-bubble="big"[^>]+r="19"/);
  const csv=exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.match(csv.value,/100/);
  assert.match(csv.value,/31/);
});

test('transfers exactly one bubble, preserving its value and checking destination IDs', () => {
  const data={type:'packedbubble',series:[
    {id:'a',name:'First',data:[{id:'p',value:42}]},
    {id:'b',name:'Second',data:[{id:'q',value:28}]},
  ]};
  const request={id:{seriesId:'a',pointId:'p'},toSeriesId:'b'};
  const result=transferPackedBubblePoint(data,request);
  assert.equal(result.status,'ok');
  assert.deepEqual(result.value.from,request.id);
  assert.deepEqual(result.value.to,{seriesId:'b',pointId:'p'});
  assert.equal(result.value.data.series[1].data[1],data.series[0].data[0]);
  assert.deepEqual(result.value.data.series[0].data,[]);
  assert.equal(data.series[0].data.length,1);
  assert.equal(renderChartSvg(result.value.data,{layout:{splitSeries:true}},mount).status,'ok');
  const conflicting={...data,series:[data.series[0],{...data.series[1],data:[{id:'p',value:1}]}]};
  assert.equal(transferPackedBubblePoint(conflicting,request).status,'invalid');
});
