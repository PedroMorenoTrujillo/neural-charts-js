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

test('packed bubble data labels share their circle center and skip points without a circle', () => {
  const data = {type:'packedbubble',series:[{id:'a',name:'Volume',data:[
    {id:'full',value:42}, {id:'zero',value:0},
  ]}]};
  const svg = renderChartSvg(data,{appearance:{dataLabels:true}},mount);
  assert.equal(svg.status,'ok');
  const circle = svg.value.match(/data-observation="0" cx="([^"]+)" cy="([^"]+)"/);
  const [label] = [...svg.value.matchAll(/data-label=""><text dominant-baseline="central" x="([^"]+)" y="([^"]+)"/g)];
  assert.ok(circle && label);
  assert.deepEqual(label.slice(1),circle.slice(1));
  assert.equal([...svg.value.matchAll(/data-label=""/g)].length,1);
});

test('dendrogram names occupy the leaf label column and follow the data-label setting', () => {
  const data = {type:'dendrogram',root:{id:'root',label:'Internal cluster',height:2,children:[
    {id:'a',label:'First leaf',height:0},{id:'b',label:'Second leaf',height:0},
  ]}};
  const svg = renderChartSvg(data,{appearance:{dataLabels:true}},mount);
  assert.equal(svg.status,'ok');
  const circles = [...svg.value.matchAll(/data-observation="[12]" cx="([^"]+)" cy="([^"]+)"/g)];
  const labels = [...svg.value.matchAll(/data-dendrogram-leaf-label="[ab]"><text dominant-baseline="central" x="([^"]+)" y="([^"]+)"[^>]*text-anchor="start"/g)];
  assert.equal(labels.length,2);
  for (const [i,label] of labels.entries()) {
    assert.ok(Number(label[1]) > Number(circles[i][1]));
    assert.equal(label[2],circles[i][2]);
  }
  assert.match(svg.value,/<title>First leaf<\/title>/);
  assert.doesNotMatch(svg.value,/data-dendrogram-leaf-label="root"/);
  const hidden = renderChartSvg(data,{appearance:{dataLabels:false}},mount);
  assert.equal(hidden.status,'ok');
  assert.doesNotMatch(hidden.value,/data-dendrogram-leaf-label=/);
});

test('organization labels show names at box centers without connection counts', () => {
  const data = {type:'organization',nodes:[
    {id:'root',label:'Studio'}, {id:'one',label:'Design'}, {id:'two',label:'Research'},
  ],links:[
    {id:'root-one',from:'root',to:'one'}, {id:'root-two',from:'root',to:'two'},
  ]};
  const options = {hierarchy:{organizationChildren:'hanging'},appearance:{dataLabels:true}};
  const svg = renderChartSvg(data,options,mount);
  assert.equal(svg.status,'ok');
  assert.equal([...svg.value.matchAll(/data-label=""/g)].length,3);
  for (const [id,label] of [['root','Studio'],['one','Design'],['two','Research']]) {
    const box = svg.value.match(new RegExp(`data-hierarchy-node="${id}"[^>]+x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"`));
    const text = svg.value.match(new RegExp(`data-hierarchy-label="${id}"><text dominant-baseline="central" x="([^"]+)" y="([^"]+)"[^>]*><title>${label}</title>${label}</text>`));
    assert.ok(box && text);
    assert.equal(Number(text[1]), Number(box[1]) + Number(box[3]) / 2);
    assert.equal(Number(text[2]), Number(box[2]) + Number(box[4]) / 2);
  }
  const hidden = renderChartSvg(data,{...options,appearance:{dataLabels:false}},mount);
  assert.equal(hidden.status,'ok');
  assert.doesNotMatch(hidden.value,/data-hierarchy-label=/);
});

test('sunburst separates adjacent sectors and paints one centered label per visible node', () => {
  const data = {type:'sunburst', root:{id:'root',label:'Total',children:[
    {id:'group',label:'Group',children:[{id:'one',label:'One',value:25},{id:'two',label:'Two',value:25},{id:'zero',value:0}]},
    {id:'other',label:'Other',value:50},
  ]}};
  const options = {width:480,height:380,appearance:{colors:['#009462','#7A57DF'],dataLabels:true}};
  const rendered = renderChartSvg(data,options,mount);
  assert.equal(rendered.status,'ok');
  const svg = rendered.value;
  const fill = id => svg.match(new RegExp(`data-sunburst-sector="${id}"[^>]+fill="([^"]+)"[^>]+stroke="[^"]+"`))?.[1];
  assert.equal(fill('group'),'#009462');
  assert.equal(fill('other'),'#7A57DF');
  assert.equal(new Set(['group','root','one','two'].map(fill)).size,4);
  assert.doesNotMatch(svg,/data-sunburst-(sector|label)="zero"/);
  const labels = [...svg.matchAll(/data-sunburst-label="([^"]+)"[^>]*><text dominant-baseline="central"[^>]*><title>[^<]+<\/title>([^<]+)<\/text>/g)];
  assert.ok(labels.some(([,id,label]) => id === 'root' && label === 'Total'));
  assert.equal(labels.length,[...svg.matchAll(/<g data-label=""/g)].length);
  assert.equal(new Set(labels.map(([,id])=>id)).size,labels.length);
  assert.doesNotMatch(svg,/\u2026/);
  const hidden = renderChartSvg(data,{...options,appearance:{...options.appearance,dataLabels:false}},mount);
  assert.equal(hidden.status,'ok');
  assert.doesNotMatch(hidden.value,/data-sunburst-label=/);
});
