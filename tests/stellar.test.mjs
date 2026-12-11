import assert from 'node:assert/strict';
import {test} from 'node:test';
import {describeChartData, planWebChart} from '../dist/index.js';
import {chartSvg} from '../dist/svg.js';

const data = {type:'stellar', radialDomain:[0,30], series:[
  {type:'bubbles', id:'beacons', name:'Beacons', data:[
    {id:'north', label:'North', angle:360, distance:14, size:20, colorValue:0},
    {id:'hidden', label:'Outside', angle:150, distance:44, size:6, colorValue:100},
  ]},
  {type:'ring', id:'counts', name:'Counts', data:[{id:'ready', label:'Ready', value:1}]},
]};
const options = {layout:{stellarLayout:{centerRatio:.45,centerLabel:'<Ready>'}},
  colorAxis:{type:'continuous',title:'Signal',domain:[0,100],stops:[{at:0,color:'#345678'},{at:1,color:'#bcddec'}],missingColor:'#a5adbd'}};
const size = {width:380,height:390};

test('renders original bubble color and the center ring on one exportable scene', () => {
  const result = planWebChart(data, options, size);
  assert.equal(result.status, 'ok');
  const svg = chartSvg(result.value, options, 'stellar-test');
  assert.match(svg, /data-stellar-bubble="north"[^>]+fill="#345678"/i);
  assert.match(svg, /data-stellar-slice="ready"/);
  assert.match(svg, /&lt;Ready&gt;/);
  assert.doesNotMatch(svg, /data-stellar-bubble="hidden"/);
  const table = describeChartData(data);
  assert.equal(table.status, 'ok');
  assert.ok(table.value.rows.some(row => row.includes('44') && row.includes('Outside')));
  assert.ok(table.value.rows.some(row => row.includes('Ready')));
});

test('rejects presentation in Stellar data and unsupported Cartesian options', () => {
  assert.equal(planWebChart({...data, stellarLayout:{}}, {}, size).status, 'invalid');
  assert.equal(planWebChart(data, {layout:{stellarLayout:{ringCount:2.5}}}, size).status, 'invalid');
  assert.equal(planWebChart(data, {viewport:{axes:'x'}}, size).status, 'invalid');
});
