import assert from 'node:assert/strict';
import test from 'node:test';
import {planWebChart,renderChartSvg} from '../dist/index.js';

const nodes = ['lead','sales','engineering','north','south','field'].map(id => ({
  id,label: id[0].toUpperCase()+id.slice(1),
}));
const links = [
  ['lead','sales'],['lead','engineering'],['sales','north'],['sales','south'],['engineering','field'],
].map(([from,to], index) => ({id: String(index),from,to}));
const size = {width: 620,height: 380};

test('Organization supports hanging children alongside row siblings', () => {
  const data = {type:'organization',nodes:nodes.map(n=>n.id==='sales'?{...n,childrenLayout:'hanging'}:n),links};
  const result = planWebChart(data,{},size);
  assert.equal(result.status,'ok',JSON.stringify(result));
  const a = result.value.observations.find(point=>point.id.pointId==='north');
  const b = result.value.observations.find(point=>point.id.pointId==='south');
  assert.equal(a.x,b.x);
  assert.ok(a.y<b.y);
  const image = renderChartSvg(data,size,{instanceId:'organization'});
  assert.equal(image.status,'ok',JSON.stringify(image));
  assert.match(image.value,/<rect data-hierarchy-node="north" data-hierarchy-shape="box" data-observation="\d+"/);
  assert.match(image.value,/data-series="links"/);
});

test('Treegraph renders mixed boxes and circles and preserves identity in SVG', () => {
  const options = {...size,hierarchy:{treeNodes:'box',orientation:'horizontal'}};
  const data = {type:'treegraph',nodes:nodes.map(n=>n.id==='sales'?{...n,shape:'circle'}:n),links};
  const result = renderChartSvg(data,options,{instanceId:'tree'});
  assert.equal(result.status,'ok',JSON.stringify(result));
  assert.match(result.value,/<rect data-hierarchy-node="lead" data-hierarchy-shape="box" data-observation="\d+"/);
  assert.match(result.value,/<circle data-hierarchy-node="sales" data-hierarchy-shape="circle" data-observation="\d+"/);
  assert.match(result.value,/>Lead<\/text>/);
  const invalid = planWebChart(data,{hierarchy:{organizationChildren:'hanging'}},size);
  assert.match(JSON.stringify(invalid),/CHILD_LAYOUT_REQUIRES_ORGANIZATION/);
});
