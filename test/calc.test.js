import test from 'node:test';
import assert from 'node:assert/strict';
import { regularBill, dacBill, readBill, billForKwh, computeQuote } from '../js/calc.js';
import { DEFAULT_COMPANY, DEFAULT_QUOTE, TARIFFS, CITIES, BILL } from '../js/data.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);
const quote = (q = {}, c = {}) => computeQuote({ ...DEFAULT_QUOTE, ...q }, { ...DEFAULT_COMPANY, ...c });

test('tarifa 1 tiers match a bill worked out by hand', () => {
  near(regularBill('1', 75), 2 * 75 * 1.148 * 1.16);
  near(regularBill('1', 140), 2 * (75 * 1.148 + 65 * 1.393) * 1.16);
  near(regularBill('1', 200), 2 * (75 * 1.148 + 65 * 1.393 + 60 * 4.08) * 1.16);
});

test('hot-climate tariffs average summer and winter', () => {
  const summer = 150 * 1.013 + 150 * 1.175 + 100 * 1.51;
  const winter = 75 * 1.148 + 100 * 1.393 + 225 * 4.08;
  near(regularBill('1C', 400), (summer + winter) * 1.16);
});

test('DAC is a fixed charge plus energy', () => {
  near(dacBill('central', 400), 2 * (148.43 + 400 * 6.837) * 1.16);
});

test('CFE minimum is billed even with no consumption', () => {
  assert.equal(regularBill('1', 0), regularBill('1', 25));
  assert.equal(dacBill('sur', 0), dacBill('sur', 25));
});

test('bill to kWh and back, for every city and tariff', () => {
  for (const city of Object.keys(CITIES)) {
    for (const tariff of ['DAC', ...Object.keys(TARIFFS)]) {
      for (const bill of [800, 4200, 25000]) {
        const { kwh } = readBill({ bill, tariff, city });
        near(billForKwh({ kwhMonth: kwh, tariff, city }), bill, 0.05);
      }
    }
  }
});

test('consumption never drops as the bill rises', () => {
  for (const city of Object.keys(CITIES)) {
    let last = 0;
    for (let bill = BILL.min; bill <= BILL.max; bill += BILL.step) {
      const { kwh } = readBill({ bill, tariff: 'auto', city });
      assert.ok(kwh >= last - 1e-6, `${city} at ${bill}`);
      last = kwh;
    }
  }
});

test('auto detects DAC from the amount', () => {
  assert.equal(readBill({ bill: 1000, tariff: 'auto', city: 'cdmx' }).dac, false);
  assert.equal(readBill({ bill: 9000, tariff: 'auto', city: 'cdmx' }).dac, true);
  assert.equal(readBill({ bill: 3000, tariff: 'auto', city: 'mty' }).dac, false);
});

test('a DAC home pays DAC in year one and the regular tariff after', () => {
  const r = quote();
  assert.ok(r.isDac && r.leavesDac);
  assert.ok(r.firstYearBill > r.newBill);
  near(r.firstYearBill, dacBill('central', r.kwhMonth - r.produced / 12));
});

test('leaving DAC needs fewer panels and really gets under the limit', () => {
  const full = quote();
  const exit = quote({ goal: 'dac' });
  assert.ok(exit.panels < full.panels);
  assert.ok(exit.leavesDac);
  assert.ok(exit.payback < full.payback);
});

test('extra panels raise the price but do not invent savings', () => {
  const a = quote({ panels: 30 });
  const b = quote({ panels: 60 });
  assert.ok(b.price > a.price);
  near(a.yearSaving, b.yearSaving);
});

test('subsidised homes get a longer payback', () => {
  assert.ok(quote({ bill: 1000 }).payback > 2 * quote().payback);
});

test('price adds 16% IVA', () => {
  const r = quote({ panels: 10 });
  near(r.subtotal, 10 * 550 * 22);
  near(r.price, r.subtotal * 1.16);
  near(r.flow[0], -r.price);
});

test('extremes stay finite and never negative', () => {
  for (const city of Object.keys(CITIES)) {
    for (const bill of [BILL.hardMin, BILL.hardMax]) {
      for (const goal of ['full', 'dac']) {
        const r = quote({ bill, goal, city });
        assert.ok(r.panels >= 1 && Number.isFinite(r.price) && Number.isFinite(r.totalSaving));
        assert.ok(r.newBill >= 0 && r.newBill <= bill && r.yearSaving >= 0);
      }
    }
  }
});

test('the DAC-exit suggestion lasts for the whole forecast', () => {
  for (const city of Object.keys(CITIES)) for (const bill of [9000, 15000, 25000]) {
    const r = computeQuote({ ...DEFAULT_QUOTE, city, bill, tariff: 'auto', goal: 'dac', panels: null }, DEFAULT_COMPANY);
    if (r.canLeaveDac) assert.equal(r.dacReturns, null, `${city} ${bill}`);
  }
});

test('a return to DAC is reported when panels are too few', () => {
  const r = computeQuote({ ...DEFAULT_QUOTE, city: 'gdl', bill: 25000, goal: 'dac', panels: 20 }, DEFAULT_COMPANY);
  assert.equal(r.leavesDac, true);
  assert.equal(r.dacReturns, 6);
});
