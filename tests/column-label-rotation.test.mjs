import assert from 'node:assert/strict';
import test from 'node:test';
import {renderChartSvg} from '../dist/index.js';

const data = {
  type: 'column',
  axes: {x: {type: 'category', values: [{id: 'north', label: 'North'}, {id: 'south', label: 'South'}]}, y: {type: 'linear'}},
  series: [{id: 'orders', name: 'Orders', data: [{id: 'north', x: 'north', y: 145}, {id: 'south', x: 'south', y: -7}]}],
};

test('column value rotation is independent of category rotation and preserves complete SVG text', () => {
  const options = {width: 350, height: 320, axes: {x: {labels: {rotation: -45}}}};
  const render = angle => renderChartSvg(data, {...options, appearance: {dataLabels: true, columnDataLabelRotation: angle}}, {instanceId: 'rotated-columns'});
  const markup = angle => {
    const result = render(angle);
    assert.equal(result.status, 'ok');
    return result.value;
  };
  const rotated = markup(-90);
  assert.match(rotated, /transform="rotate\(-45 [^"]+\)"[^>]*>North<\/text>/);
  assert.match(rotated, /transform="rotate\(-90 [^"]+\)"[^>]*><title>145<\/title>145<\/text>/);
  assert.match(rotated, /transform="rotate\(-90 [^"]+\)"[^>]*><title>[-−]7<\/title>[-−]7<\/text>/);
  assert.doesNotMatch(markup(0), /transform="rotate\(-90 [^"]+\)"[^>]*><title>145<\/title>/);
  assert.equal(markup(0), markup(360));
  assert.equal(render(Infinity).status, 'invalid');
});
