import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderChartSvg} from '../dist/index.js';

const scatter = {
  type: 'scatter', axes: {x: {type: 'linear'}, y: {type: 'linear'}},
  series: [{id: 'series', name: 'Sample', data: [
    {id: 'a', x: 22, y: 35, z: 8}, {id: 'b', x: 88, y: 78, z: 70},
  ]}],
};
function render(width, camera, zAxis = {}, axes = {}) {
  const options = {
    width, height: 440, locale: 'en',
    axes: {grid: true, x: {title: 'Alcance'}, y: {title: 'Interacción'}, ...axes},
    space: {...(camera ? {camera} : {}), depth: .86, zAxis: {domain: [0,80], title: 'Coste (€)', ...zAxis}},
  };
  const svg = renderChartSvg(scatter, options, {instanceId: 'spatial-axes'});
  assert.equal(svg.status, 'ok', JSON.stringify(svg.diagnostic));
  return svg.value;
}
const depth = svg => [...svg.matchAll(/data-spatial-tick="z"[^>]*>([^<]+)<\/text>/g)].map(m => Number(m[1]));

test('XYZ titles stay separate and depth ticks follow the visible edge', () => {
  for (const [rotation, tilt] of [[-25,24],[-45,32],[45,32],[0,78]]) {
    for (const width of [290,912]) {
      const svg = render(width, {rotation, tilt});
      for (const axis of ['x','y','z']) {
        assert.equal(svg.split('data-spatial-title="' + axis + '"').length, 2);
      }
      const values = depth(svg);
      for (const v of [0,40,80]) assert.ok(values.includes(v), [width,rotation,tilt,v].join(','));
      if (width === 912) assert.deepEqual(values.sort((a,b) => a-b), [0,20,40,60,80]);
    }
  }
});

test('depth direction, hidden axes and XML escaping survive SVG export', () => {
  const normal = render(912);
  const inverse = render(912, undefined, {reversed:true, title:'Cost <A> & B'});
  assert.deepEqual(depth(inverse), depth(normal).map(value => 80-value));
  assert.match(inverse, /Cost &lt;A&gt; &amp; B/);
  const hidden = render(912, undefined, {visible:false}, {x:{visible:false,title:'Hidden'}});
  assert.doesNotMatch(hidden, /data-spatial-(tick|title)="[xz]"/);
  assert.match(hidden, /data-spatial-title="y"/);
});

test('a pyramid does not display Cartesian titles', () => {
  const svg = renderChartSvg({type:'pyramid', data:[{id:'a', label:'Item', value:1}]}, {
    axes:{x:{title:'Day'}, y:{title:'Visits'}}, space:{depth:.7},
  }, {instanceId:'pyramid-axes'});
  assert.equal(svg.status, 'ok');
  assert.doesNotMatch(svg.value, /data-spatial-(tick|title)|Day · Visits/);
});
