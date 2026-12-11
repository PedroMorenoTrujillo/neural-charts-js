import assert from 'node:assert/strict';
import test from 'node:test';
import {renderChartSvg} from '../dist/index.js';

const axes = {x:{type:'linear'},y:{type:'linear'}};
const mount = {instanceId:'reference-interactions'};
function svg(data,options) {
  const result = renderChartSvg(data,options,mount);
  assert.equal(result.status,'ok',JSON.stringify(result));
  return result.value;
}

test('contour shading adds a clipped color field to a nonuniform grid without replacing isolines', () => {
  const contour = {
    type:'contour',axes,
    grid:{id:'grid',x:[0,1,7],y:[0,3,8],ids:'abcdefghi'.split(''),values:[1,3,5,3,null,9,7,9,11]},
  };
  const options = {layout:{levels:[{id:'mild',value:4},{id:'warm',value:8}]}};
  const original = svg(contour,options);
  const shaded = svg(contour,{...options,appearance:{contourShading:true}});
  assert.doesNotMatch(original,/data-contour-shading/);
  assert.match(shaded,/data-contour-shading.*data-heatmap-interpolation/s);
  assert.deepEqual(shaded.match(/<path[^>]+stroke="#2[Cc]6[Dd][Cc][Dd]"[^>]*>/g),
    original.match(/<path[^>]+stroke="#2[Cc]6[Dd][Cc][Dd]"[^>]*>/g));
});

test('a point annotation flag attaches to the selected series and remains clipped from a zoomed range', () => {
  const line = {
    type:'line',axes,
    series:[{id:'price',name:'Price',data:[{id:'early',x:0,y:8},{id:'event',x:2,y:9},{id:'late',x:4,y:7}]}],
  };
  const annotations = [{id:'release',point:{seriesId:'price',pointId:'event'},shape:'flag',text:'A',details:'Release'}];
  assert.match(svg(line,{annotations}),/data-annotation="release" data-annotation-flag=""><desc>Release<\/desc>/);
  assert.doesNotMatch(svg(line,{annotations,viewport:{axes:'x',value:{x:[3,4]}}}),/data-annotation-flag/);
});
