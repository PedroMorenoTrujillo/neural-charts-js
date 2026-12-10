import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportChartCsv,planWebChart,renderChartSvg} from '../dist/index.js';

const data={
  type:'heatmap',
  axes:{x:{type:'category',values:[{id:'a',label:'A'},{id:'b',label:'B'}]},
    y:{type:'category',values:[{id:'first',label:'4'},{id:'last',label:'5'}]}},
  data:[
    {id:'a4',rowId:'first',columnId:'a',value:22},
    {id:'b4',rowId:'first',columnId:'b',value:28},
    {id:'a5',rowId:'last',columnId:'a',value:null},
  ],
};
const size={width:640,height:340};
const options={...size,locale:'es',appearance:{heatmapInterpolation:'bilinear'},layout:{gapRatio:0},
  colorAxis:{type:'continuous',domain:[18,32],stops:[{at:0,color:'#3045a0'},{at:1,color:'#b3295e'}],missingColor:'#ccddee'},
  formatting:{number:{maximumFractionDigits:1,suffix:' °C'}}};

function markup(patch={}) {
  const image=renderChartSvg(data,{...options,...patch},{instanceId:'heatmap-missing'});
  assert.equal(image.status,'ok',JSON.stringify(image));
  return image.value;
}

test('heatmap tooltip targets can include painted source null while observations and CSV keep it missing',()=>{
  const html=markup({tooltip:{showMissing:true}});
  const frame=planWebChart(data,{...options,tooltip:{showMissing:true}},size);
  assert.equal(frame.status,'ok');
  assert.equal(frame.value.observations.length,2);
  assert.equal(frame.value.heatmapData.find(cell=>cell.id==='a5').value,null);
  assert.equal((html.match(/data-heatmap-missing=/g)??[]).length,1);
  assert.match(html,/<polygon[^>]*data-heatmap-missing="2"/);
  assert.doesNotMatch(html,/<polygon(?=[^>]*data-heatmap-missing)(?=[^>]*data-observation)/);
  const csv=exportChartCsv(data);
  assert.equal(csv.status,'ok');
  assert.match(csv.value,/"a5","last","a","Missing measurement"/);
});

test('showMissing defaults off and ignores disabled or unpainted heatmaps',()=>{
  assert.doesNotMatch(markup(),/data-heatmap-missing=/);
  assert.doesNotMatch(markup({tooltip:{showMissing:true,enabled:false}}),/data-heatmap-missing=/);
  assert.doesNotMatch(markup({tooltip:{showMissing:true},layout:{gapRatio:0,opacity:0}}),/data-heatmap-missing=/);
  assert.equal(planWebChart(data,{...options,tooltip:{showMissing:'true'}},size).status,'invalid');
});

test('the continuous scale labels 25 °C between the source endpoints',()=>{
  const html=markup();
  assert.match(html,/data-color-axis-midpoint=""/);
  assert.match(html,/>25 °C<\/text>/);
});
