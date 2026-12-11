import assert from 'node:assert/strict';
import test from 'node:test';
import {exportChartCsv, planWebChart, renderChartSvg} from '../dist/index.js';

const data = {type: 'treemap', root: {id: 'market', label: 'Market', children: [
  {id: 'energy', label: 'Energy', children: [
    {id: 'first', label: 'Northern Grid', value: 20, colorValue: -2},
    {id: 'second', label: 'Solar Fields', value: 20, colorValue: 4},
    {id: 'missing', label: 'Wind Coast', value: 10, colorValue: null},
  ]},
]}};
const colorAxis = {type: 'continuous', title: 'Change', numberFormat: {suffix: ' %'}, domain: [-2, 8], midpoint: 0,
  stops: [{at: 0, color: '#b00020'}, {at: .5, color: '#ffffff'}, {at: 1, color: '#005a32'}], missingColor: '#dddddd'};
const size = {width: 480, height: 300};
const svg = (options = {}) => {
  const result = renderChartSvg(data, {...size, ...options}, {instanceId: 'treemap-color'});
  assert.equal(result.status, 'ok', JSON.stringify(result));
  return result.value;
};

test('Treemap paints its color metric and labels the asymmetric divergence', () => {
  const result = svg({colorAxis});
  assert.match(result, /data-treemap-depth="2"[^>]+fill="#B00020"/);
  assert.match(result, /data-treemap-depth="2"[^>]+fill="#dddddd"/);
  assert.match(result, /<stop offset="20%" stop-color="#ffffff"/);
  assert.match(result, /data-color-axis-title=""[^>]*>.*Change/);
  assert.match(result, /data-color-axis-midpoint=""[^>]*>.*0 %/);
  const raw = exportChartCsv(data);
  assert.equal(raw.status, 'ok');
  assert.match(raw.value, /colorValue/);
  assert.match(raw.value, /Northern Grid/);
});

test('depth styles control borders, filling, and labels with point overrides taking priority', () => {
  const result = svg({colorAxis, appearance: {
    points: [{seriesId: 'energy', pointId: 'first', color: '#123456'}],
    treemapLevels: [
      {depth: 1, fill: '#112233', stroke: '#778899', strokeWidth: 3, labelColor: '#ffffff'},
      {depth: 2, fill: '#b9c9d9', labels: false},
    ],
  }});
  assert.match(result, /data-treemap-depth="1"[^>]+fill="#112233" stroke="#778899" stroke-width="3"/);
  assert.match(result, /data-treemap-depth="2"[^>]+fill="#123456"/);
  assert.match(result, /data-treemap-depth="2"[^>]+fill="#b9c9d9"/);
  assert.doesNotMatch(result, /Northern Grid|Solar Fields|Wind Coast/);
  assert.match(result, /fill="#ffffff"[^>]*>.*Energy/);
});

test('Treemap omits labels when explicitly disabled', () => {
  const chart = {type:'treemap',root:{id:'all',children:[{id:'one',label:'One',value:8},{id:'two',label:'Two',value:5}]}};
  const normal = renderChartSvg(chart,size,{instanceId:'treemap-labels'});
  assert.equal(normal.status,'ok');
  assert.match(normal.value,/data-label=""/);
  const hidden = renderChartSvg(chart,{...size,appearance:{dataLabels:false}},{instanceId:'treemap-labels'});
  assert.equal(hidden.status,'ok');
  assert.doesNotMatch(hidden.value,/data-label=""/);
});

test('Treemap-specific presentation and invalid depth or color declarations are rejected', () => {
  const malformed = planWebChart(data, {appearance: {treemapLevels: [{depth: 2}, {depth: 2}]}}, size);
  assert.match(JSON.stringify(malformed), /INVALID_TREEMAP_LEVEL_DEPTH/);
  const invalidColorAxis = planWebChart(data, {colorAxis: {...colorAxis, midpoint: 12}}, size);
  assert.match(JSON.stringify(invalidColorAxis), /INVALID_TREEMAP_COLOR_AXIS/);
  const line = {type: 'line', axes: {x: {type: 'linear'}, y: {type: 'linear'}}, series: []};
  assert.match(JSON.stringify(planWebChart(line, {appearance: {treemapLevels: [{depth: 2}]}}, size)), /TREEMAP_LEVELS_UNSUPPORTED/);
});
