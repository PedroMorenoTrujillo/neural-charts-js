import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportChartCsv,planWebChart,renderChartSvg} from '../dist/index.js';

const data={type:'mixed',axes:{x:{type:'category',values:[{id:'q1',label:'Q1'},{id:'q2',label:'Q2'}]},y:{type:'linear'}},series:[
  {id:'forecast',type:'line',name:'Forecast',data:[{id:'f1',x:'q1',y:8},{id:'f2',x:'q2',y:12}]},
  {id:'measured',type:'column',name:'Measured',data:[{id:'m1',x:'q1',y:12},{id:'m2',x:'q2',y:9}]},
  {id:'error',type:'errorbar',name:'Uncertainty',linkedTo:'measured',data:[
    {id:'q1-error',x:'q1',low:10,high:14},{id:'q2-error',x:'q2',low:7,high:11},
  ]},
]};
const size={width:680,height:400};
const options={...size,layout:{capWidth:.5}};

test('renders original error values as topmost selectable strokes',()=>{
  const planned=planWebChart(data,options,size);
  assert.equal(planned.status,'ok',JSON.stringify(planned));
  assert.equal(planned.value.mixedErrorbars.mode,'errorbar');
  assert.equal(planned.value.mixedRanges,undefined);
  assert.deepEqual(planned.value.series.map(s=>s.id),['measured','forecast','error']);
  const svg=renderChartSvg(data,options,{instanceId:'error-combo'});
  assert.equal(svg.status,'ok',JSON.stringify(svg));
  assert.match(svg.value,/<path data-mixed-errorbar="q1-error"[^>]+><path data-observation="\d+"[^>]+stroke="transparent"/);
  const hidden=renderChartSvg(data,{...options,hiddenSeriesIds:['error']},{instanceId:'error-combo-hidden'});
  assert.equal(hidden.status,'ok');
  assert.doesNotMatch(hidden.value,/data-mixed-errorbar/);
  const csv=exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.ok(csv.value.split('\n').some(row=>row.includes('"q1-error"')&&row.includes('"10"')&&row.includes('"14"')));
});

test('requires cap width within the category width envelope',()=>{
  assert.equal(planWebChart(data,{...options,layout:{capWidth:1.1}},size).status,'invalid');
  assert.equal(planWebChart(data,{...options,layout:{capWidth:0}},size).status,'ok');
});
