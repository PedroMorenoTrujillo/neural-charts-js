import assert from 'node:assert/strict';
import test from 'node:test';
import {planWebChart, renderChartSvg, exportChartCsv} from '../dist/index.js';
import {valueFormatter} from '../dist/format.js';
import {validateOptions} from '../dist/planning.js';
import {resolveResponsive} from '../dist/responsive.js';
import {plotBounds, plotSize} from '../dist/svg.js';

const data = {
  type: 'mixed',
  axes: {
    x: {type: 'category', values: [{id: 'mon', label: 'Monday'}, {id: 'tue', label: 'Tuesday'}]},
    y: {type: 'linear', domain: [0, 40]},
    secondaryY: {type: 'linear', domain: [0, 30]},
    additionalY: [
      {id: 'pressure', side: 'left', axis: {type: 'linear', domain: [900, 1100]}},
      {id: 'wind', side: 'right', axis: {type: 'linear', domain: [0, 100]}},
    ],
  },
  series: [
    {type: 'column', id: 'rain', name: 'Rain', data: [{id: 'a', x: 'mon', y: 12}]},
    {type: 'line', id: 'temp', name: 'Temperature', yAxis: 'secondary', data: [{id: 'b', x: 'mon', y: 22}]},
    {type: 'line', id: 'sea-level', name: 'Pressure', yAxis: 'pressure', data: [{id: 'c', x: 'mon', y: 1015.25}]},
    {type: 'line', id: 'gust', name: 'Wind', yAxis: 'wind', data: [{id: 'd', x: 'mon', y: 60}]},
  ],
};

const options = {
  locale: 'en',
  appearance: {dataLabels: true},
  axes: {
    y: {title: 'Rainfall'},
    secondaryY: {title: 'Temperature'},
    additionalY: [
      {id: 'pressure', title: 'Air pressure', accessibilityDescription: 'Sea-level pressure',
        numberFormat: {useGrouping: false, suffix: ' hPa', maximumFractionDigits: 0}},
      {id: 'wind', title: 'Wind gust', numberFormat: {suffix: ' km/h'}},
    ],
  },
  references: [{id: 'standard', axis: 'y', value: 1000, valueAxisId: 'pressure'}],
};

test('named axes render on their physical sides with independent formatting and uncropped plot sizing', () => {
  const size = plotSize(data, options, 640);
  const result = planWebChart(data, options, size);
  assert.equal(result.status, 'ok', JSON.stringify(result));
  assert.equal(plotBounds(result.value, options).width, 600);
  assert.deepEqual(result.value.additionalYAxes.map(axis => [axis.id, axis.side, axis.title]),
    [['pressure', 'left', 'Air pressure'], ['wind', 'right', 'Wind gust']]);
  assert.equal(result.value.references[0].status, 'visible');
  const exported = renderChartSvg(data, {...options, width: 640}, {instanceId: 'weather'});
  assert.equal(exported.status, 'ok', JSON.stringify(exported));
  assert.match(exported.value, /data-additional-y-axis="pressure" data-side="left"/);
  assert.match(exported.value, /data-additional-y-axis="wind" data-side="right"/);
  assert.match(exported.value, /data-additional-y-title="pressure"[^>]*>.*Air pressure/);
  assert.match(exported.value, /1000 hPa/);
  assert.match(exported.value, /100 km\/h/);
  assert.match(exported.value, /Sea-level pressure/);
  assert.match(exported.value, /data-reference="standard"/);
  assert.equal(valueFormatter(options, undefined, 'pressure')(1015.25), '1015 hPa');
  assert.match(exportChartCsv(data).value, /1015\.25/);
});

test('responsive axis options merge by ID and hiding an axis preserves the observations', () => {
  const responsive = {
    ...options,
    responsive: [{maxWidth: 480, options: {axes: {additionalY: [{id: 'wind', visible: false}]}}}],
  };
  const effective = resolveResponsive(responsive, 390);
  assert.equal(effective.axes.additionalY[0].title, 'Air pressure');
  assert.deepEqual(effective.axes.additionalY[1], {...options.axes.additionalY[1], visible: false});
  const result = planWebChart(data, responsive, {width: 390, height: 300});
  assert.equal(result.status, 'ok', JSON.stringify(result));
  assert.ok(result.value.observations.some(observation => observation.valueAxisId === 'wind'));
  const exported = renderChartSvg(data, {...responsive, width: 390}, {instanceId: 'weather-mobile'});
  assert.equal(exported.status, 'ok', JSON.stringify(exported));
  assert.match(exported.value, /data-additional-y-axis="pressure"/);
  assert.doesNotMatch(exported.value, /data-additional-y-axis="wind"/);
});

test('Web rejects duplicate or unknown named settings and nested presentation in chart data', () => {
  assert.equal(validateOptions({axes: {additionalY: [{id: 'pressure'}, {id: 'pressure'}]}}).status, 'invalid');
  const size = {width: 640, height: 300};
  assert.match(JSON.stringify(planWebChart(data, {axes: {additionalY: [{id: 'typo'}]}}, size)), /UNKNOWN_ADDITIONAL_Y_AXIS/);
  const themedData = {...data, axes: {...data.axes, additionalY: data.axes.additionalY.map(axis =>
    ({...axis, axis: {...axis.axis, title: 'Presentation in data'}}))}};
  assert.match(JSON.stringify(planWebChart(themedData, {}, size)), /PRESENTATION_IN_DATA/);
});
