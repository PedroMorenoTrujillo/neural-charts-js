import assert from 'node:assert/strict';
import {test} from 'node:test';
import {describeChartData, exportChartCsv, planWebChart, renderChartSvg} from '../dist/index.js';

const values = ['a','b','c','d'].map(id=>({id,label:id.toUpperCase()}));
const series = (id,mark,pointValues)=>({
  id,name:id,mark,data:pointValues.map((y,i)=>({id:id+'-'+i,x:values[i].id,y})),
});
const data = {type:'radar',axes:{x:{type:'category',values},y:{type:'linear',domain:[0,20]}},series:[
  series('requests','column',[16,11,0,9]),
  series('baseline','area',[5,8,7,6]),
  series('target','line',[9,9,9,9]),
  series('observed','scatter',[null,14,12,null]),
]};
const size = {width:560,height:420};
const options = {...size,layout:{polarGrid:'circle',gapRatio:.3},appearance:{markers:false,series:[
  {id:'observed',marker:'diamond',markerRadius:5},
],points:[{seriesId:'requests',pointId:'requests-0',color:'#57209a'}]}};

test('mixed polar marks support source table, export and independent SVG geometry',()=>{
  const planned = planWebChart(data,options,size);
  assert.equal(planned.status,'ok',JSON.stringify(planned));
  assert.deepEqual(planned.value.series.map(s=>s.polarMark),['column','area','line','scatter']);
  const chart = renderChartSvg(data,options,{instanceId:'mixed-polar'});
  assert.equal(chart.status,'ok',JSON.stringify(chart));
  const svg = chart.value;
  for (const mark of ['column','area','line','scatter']) assert.match(svg,new RegExp('data-polar-mark="'+mark+'"'));
  assert.match(svg,/<path data-polar-column="requests-0"(?=[^>]*data-observation)(?=[^>]*fill="#57209a")/);
  assert.doesNotMatch(svg,/data-polar-column="requests-2"/);
  assert.match(svg,/<g data-series="observed" data-polar-mark="scatter"><polygon/);
  const table = describeChartData(data);
  assert.equal(table.status,'ok');
  assert.ok(table.value.rows.some(row=>row.includes('observed-0')));
  const csv = exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.match(csv.value,/"observed-1"/);
});

test('grid shape and spacing belong in options, and reject unsupported shapes and spacing',()=>{
  for (const input of [{...data,polarGrid:'circle'},{...data,gapRatio:.25}])
    assert.equal(planWebChart(input,options,size).status,'invalid');
  for (const layout of [{polarGrid:'square'},{gapRatio:1}])
    assert.equal(planWebChart(data,{...options,layout},size).status,'invalid');
});
