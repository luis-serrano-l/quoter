import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeLink, decodeLink, cleanCompany, cleanQuote } from '../js/store.js';
import { DEFAULT_COMPANY, DEFAULT_QUOTE } from '../js/data.js';

const sample = {
  lang: 'es',
  day: 20808,
  company: { ...DEFAULT_COMPANY, name: 'Energía Ñandú & Co. ☀', whatsapp: '525512345678' },
  quote: { ...DEFAULT_QUOTE, customer: 'José Ángel "Pepe"', panels: 9 },
};

test('link round trip keeps accents and symbols', () => {
  const code = encodeLink(sample);
  assert.match(code, /^[\w-]+$/);
  assert.deepEqual(decodeLink(code), sample);
});

test('damaged links return null', () => {
  for (const bad of ['', 'x', '%%%', 'e30', btoa('[2]'), encodeLink(sample).slice(0, 40)]) assert.equal(decodeLink(bad), null);
});

test('hostile values are replaced or clamped', () => {
  const c = cleanCompany({ name: 5, color: 'red;background:url(x)', whatsapp: '+52 (55) 1234<script>', pricePerWatt: 1e9, panelW: NaN });
  assert.equal(c.name, DEFAULT_COMPANY.name);
  assert.equal(c.color, DEFAULT_COMPANY.color);
  assert.equal(c.whatsapp, '52551234');
  assert.equal(c.pricePerWatt, 200);
  assert.equal(c.panelW, DEFAULT_COMPANY.panelW);
  const q = cleanQuote({ city: '__proto__', tariff: 'constructor', bill: Infinity, panels: 1e9 });
  assert.equal(q.city, DEFAULT_QUOTE.city);
  assert.equal(q.tariff, DEFAULT_QUOTE.tariff);
  assert.equal(q.bill, DEFAULT_QUOTE.bill);
  assert.equal(q.panels, 200);
});

test('ten-digit numbers get the Mexican country code', () => {
  assert.equal(cleanCompany({ whatsapp: '55 1234 5678' }).whatsapp, '525512345678');
  assert.equal(cleanCompany({ whatsapp: '+52 55 1234 5678' }).whatsapp, '525512345678');
});
