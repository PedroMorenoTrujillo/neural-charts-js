import assert from 'node:assert/strict';
import test from 'node:test';
import { describeChartData, renderChartSvg } from '../dist/index.js';
import { messages } from '../dist/locale.js';
import { validateOptions } from '../dist/planning.js';

const data = { type: 'line', axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{ id: 'samples', name: 'Mesures', data: [
    { id: 'a', x: 1, y: 1 }, { id: 'b', x: 2, y: null },
  ] }] };

test('A partial catalog extends the selected language without replacing built-in defaults', () => {
  const overrides = { missing: 'Mesure manquante', table: 'Données originales' };
  assert.equal(messages('en', overrides).missing, 'Mesure manquante');
  assert.equal(messages('es', overrides).previous, 'Página anterior');
  assert.equal(messages('en', overrides).previous, 'Previous page');
  assert.ok(describeChartData(data, [], 'en', undefined, overrides).value.rows.flat().includes('Mesure manquante'));
  const svg = renderChartSvg(data, { messages: overrides, messagesLocale: 'fr', formatting: { locale: 'fr-FR' } }, { instanceId: 'localized' });
  assert.equal(svg.status, 'ok', JSON.stringify(svg));
  assert.match(svg.value, /lang="fr"/);
});

test('Catalog keys and language tags are validated before rendering', () => {
  assert.equal(validateOptions({ messages: { undocumented: 'Label' } }).diagnostic.reason, 'INVALID_CHART_MESSAGES');
  assert.equal(validateOptions({ messages: { help: '' } }).diagnostic.reason, 'INVALID_CHART_MESSAGES');
  assert.equal(validateOptions({ messagesLocale: 'fr<script>' }).diagnostic.reason, 'INVALID_MESSAGES_LOCALE');
});
