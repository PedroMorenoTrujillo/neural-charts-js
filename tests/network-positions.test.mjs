import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyNetworkNodeEdit, renderChartSvg} from '../dist/index.js';

const graph = {type:'networkgraph',nodes:[
  {id:'a',label:'A',position:{x:.2,y:.2}},
  {id:'b',label:'B',position:{x:.8,y:.8}},
],links:[{id:'a-b',from:'a',to:'b'}]};
const mount = {instanceId:'network-test'};
const options = {width:480,height:300,layout:{networkIterations:0}};

test('renders explicitly positioned network nodes and validates the iteration budget', () => {
  const result = renderChartSvg(graph,options,mount);
  assert.equal(result.status,'ok');
  const marker = result.value.match(/<circle[^>]+cx="([^"]+)"[^>]+cy="([^"]+)"/);
  assert.ok(marker);
  assert.ok(Math.abs(Number(marker[1]) - 97.6) < 1e-8);
  assert.ok(Math.abs(Number(marker[2]) - 68.4) < 1e-8);
  assert.equal(renderChartSvg(graph,{...options,layout:{networkIterations:2.5}},mount).status,'invalid');
  assert.equal(renderChartSvg({type:'line',axes:{x:{type:'linear'},y:{type:'linear'}},series:[]},options,mount).status,'invalid');
});

test('applies node position changes and releases without mutating identities or links', () => {
  const id = {pointId:'a',seriesId:'nodes'};
  const position = {x:.15,y:.7};
  const edit = applyNetworkNodeEdit(graph,{id,position});
  assert.equal(edit.status,'ok');
  assert.deepEqual(edit.value.nodes[0].position,position);
  assert.equal(edit.value.nodes[1],graph.nodes[1]);
  assert.equal(edit.value.links,graph.links);
  assert.deepEqual(graph.nodes[0].position,{x:.2,y:.2});
  position.x = 1;
  assert.equal(edit.value.nodes[0].position.x,.15);
  const release = applyNetworkNodeEdit(edit.value,{id,position:null});
  assert.equal(release.status,'ok');
  assert.equal(Object.hasOwn(release.value.nodes[0],'position'),false);
  assert.equal(applyNetworkNodeEdit(graph,{id:{pointId:'a',seriesId:'other'},position:null}).status,'invalid');
  assert.equal(applyNetworkNodeEdit(graph,{id,position:{x:.8,y:.8}}).status,'invalid');
  assert.equal(applyNetworkNodeEdit(graph,{id,position:{x:1.1,y:.3}}).status,'invalid');
  assert.equal(renderChartSvg(graph,{networkEditing:{keyboardStep:.75}},mount).status,'invalid');
  assert.equal(renderChartSvg(graph,{networkEditing:{}},mount).status,'ok');
});
