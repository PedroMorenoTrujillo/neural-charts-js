import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportChartCsv,planWebChart,renderChartSvg} from '../dist/index.js';

const data={
  type:'mixed',
  axes:{x:{type:'linear',domain:[0,10]},y:{type:'linear',domain:[0,10]}},
  series:[
    {type:'scatter',id:'samples',name:'Samples',data:[{id:'p',x:5,y:5},{id:'q',x:7,y:8}]},
    {type:'polygon',id:'region',name:'Target',data:[
      {id:'a',x:1,y:1},{id:'b',x:9,y:1},{id:'c',x:9,y:9},{id:'d',x:1,y:9},
    ]},
  ],
};
const options={width:640,height:360,appearance:{series:[{id:'samples',marker:'diamond',markerRadius:5}]}};
const size={width:460,height:300};

test('Web paints decorative polygons before interactive scatter observations with a visible legend',()=>{
  const image=renderChartSvg(data,options,{instanceId:'numeric-mixed',composition:'chart'});
  assert.equal(image.status,'ok',JSON.stringify(image));
  assert.match(image.value,/data-mixed-layer="polygon" pointer-events="none" aria-hidden="true"/);
  assert.match(image.value,/data-mixed-layer="scatter"><polygon[^>]*data-observation="0"/);
  assert.ok(image.value.indexOf('data-mixed-layer="polygon"')<image.value.indexOf('data-mixed-layer="scatter"'));
  assert.match(image.value,/data-export-legend="samples"/);
  assert.match(image.value,/data-export-legend="region"/);
  const csv=exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.match(csv.value,/"Target","a","1","1"/);
  assert.match(csv.value,/"Samples","p","5","5"/);
});

test('mixed numeric layers share viewport and reference geometry, and visibility only hides the chosen layer',()=>{
  const result=planWebChart(data,{viewport:{axes:'xy',value:{x:[4,6],y:[4,6]}},references:[{id:'quality',axis:'y',value:5}]},size);
  assert.equal(result.status,'ok',JSON.stringify(result));
  assert.equal(result.value.observations.length,1);
  assert.equal(result.value.references[0].line.y1,result.value.observations[0].y);
  assert.ok(result.value.series[0].areaCommands.length);
  const hidden=planWebChart(data,options,size,['region']);
  assert.equal(hidden.status,'ok');
  assert.deepEqual(hidden.value.series.map(layer=>layer.id),['samples']);
  assert.equal(hidden.value.legend.find(item=>item.id==='region').visible,false);
});
