import assert from 'node:assert/strict';
import test from 'node:test';
import { withChartCss } from '../dist/css-chart-style.js';

test('CSS mode resolves safe presentation values without modifying the input', () => {
  const tokens = {
    '--nc-chart-background': ' #fff ',
    '--nc-chart-foreground': '#123457',
    '--nc-chart-series-colors': '#dc9 #3789ab',
    '--nc-chart-line-width': '4px',
    '--nc-chart-marker-radius': '99999',
    '--nc-chart-rising-color': '#23785a',
    '--nc-chart-falling-color': '#a46',
  };
  const host = { ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: key => tokens[key] ?? '' }) } } };
  const input = { styledMode: true, appearance: { markerRadius: 5 }, themeTokens: { focus: '#000000' } };
  assert.deepEqual(withChartCss(host, input), {
    styledMode: true, themeTokens: { background: '#ffffff', foreground: '#123457', focus: '#000000' },
    appearance: { markerRadius: 5, colors: ['#ddcc99', '#3789ab'], lineWidth: 4, risingColor:'#23785a',fallingColor:'#aa4466' },
  });
  assert.deepEqual(input, { styledMode: true, appearance: { markerRadius: 5 }, themeTokens: { focus: '#000000' } });
  assert.deepEqual(withChartCss(host, {}), {});
});

test('Gantt CSS supplies table colors and bar radius without replacing row-level overrides', () => {
  const tokens = {'--nc-chart-gantt-bar-radius': '5px', '--nc-chart-gantt-header-background': '#abc',
    '--nc-chart-gantt-row-background': 'url(invalid)'};
  const host = {ownerDocument: {defaultView: {getComputedStyle: () => ({getPropertyValue: key => tokens[key] ?? ''})}}};
  const input = {styledMode: true, gantt: {tableStyle: {rows: [{rowId: 'A', background: '#112233'}]}}};
  assert.deepEqual(withChartCss(host, input, 'gantt').gantt, {
    barCornerRadius: 5, tableStyle: {headerBackground: '#aabbcc', rows: [{rowId: 'A', background: '#112233'}]},
  });
  assert.equal(withChartCss(host, {styledMode: true}, 'column').gantt, undefined);
});
