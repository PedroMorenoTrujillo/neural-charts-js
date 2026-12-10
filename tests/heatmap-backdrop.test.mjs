import assert from 'node:assert/strict';
import test from 'node:test';
import { renderChartSvg } from '../dist/index.js';
import { validateOptions } from '../dist/planning.js';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3iQAAAAASUVORK5CYII=';

test('Image underlay remains aligned with heatmap geometry in SVG', () => {
  const data = { type: 'heatmap', axes: {
    x: { type: 'category', values: [{ id: 'x' }] }, y: { type: 'category', values: [{ id: 'y' }] },
  }, data: [{ id: 'heat', columnId: 'x', rowId: 'y', value: 21 }] };
  const result = renderChartSvg(data, { appearance: { heatmapBackdrop: { dataUrl: image, opacity: .8 } },
    layout: { opacity: .65 } }, { instanceId: 'underlay' });
  assert.equal(result.status, 'ok', JSON.stringify(result));
  assert.match(result.value, /<image data-heatmap-backdrop=""[^>]+opacity="0.8"[^>]+preserveAspectRatio="none"/);
  assert.ok(result.value.indexOf('data-heatmap-backdrop') < result.value.indexOf('data-layer="marks"'));
});

test('Image underlays accept embedded raster data and reject URLs or SVG', () => {
  for (const dataUrl of ['https://example.test/a.png', 'data:image/svg+xml;base64,AAAA', image + '"']) {
    const result = validateOptions({ appearance: { heatmapBackdrop: { dataUrl } } });
    assert.equal(result.diagnostic.reason, 'INVALID_HEATMAP_BACKDROP');
  }
});
