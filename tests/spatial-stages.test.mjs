import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planWebChart, renderChartSvg} from '../dist/index.js';

const stages = [480, 300, 160, 60].map((value, i) => ({id: 'p' + i, label: 'Stage ' + i, value}));
const options = camera => ({
  layout: {reversed: true}, appearance: {dataLabels: true}, space: {depth: .88, camera},
});

test('pyramid faces share edges and stage labels follow their visible faces', () => {
  for (const [width, height] of [[660, 360], [286, 440]]) {
    for (const [rotation, tilt] of [[-25,24], [0,78], [45,32], [-45,32], [150,18]]) {
      const result = planWebChart({type:'pyramid',data:stages}, options({rotation,tilt}), {width,height});
      assert.equal(result.status, 'ok');
      const {observations, space} = result.value;
      const apex = space.faces.filter(face => face.id.pointId === 'p0');
      assert(apex.length && apex.every(face => face.points.length === 3));
      for (const obs of observations) {
        const faces = space.faces.filter(face => face.id.pointId === obs.id.pointId);
        assert.equal(faces.length, apex.length, 'no internal caps between stages');
        assert.equal(obs.hit.type, 'polygon');
        const vertices = obs.hit.vertices;
        for (const axis of ['x','y']) {
          const mean = vertices.reduce((sum,p) => sum + p[axis], 0) / vertices.length;
          assert(Math.abs(obs[axis] - mean) < 1e-6);
        }
      }
    }
  }
});

test('only the base value is drawn from underneath an opaque pyramid', () => {
  const result = renderChartSvg({type:'pyramid',data:stages},options({tilt:-80,rotation:90}),{instanceId:'below'});
  assert.equal(result.status,'ok');
  const labels = result.value.split('data-spatial-axis-labels')[1].split('</g>')[0];
  assert.match(labels, />60<\/text>/);
  assert.doesNotMatch(labels, />(480|300|160)<\/text>/);
});

test('the 3D funnel has just one open-facing end cap', () => {
  const result = planWebChart({type:'funnel',data:stages}, options({rotation:-20,tilt:28}), {width:660,height:360});
  assert.equal(result.status,'ok');
  assert.equal(result.value.space.faces.filter(face => face.points.length > 4).length,1);
});
