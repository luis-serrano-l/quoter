// Pure calculation. No DOM, no storage.
import { TARIFFS, DAC_FIXED, DAC_ENERGY, IVA, MIN_KWH, CITIES } from './data.js';

export const YEARS = 25;
export const MAX_PANELS = 200;
const DEGRADATION = 0.005; // panel output lost per year
const FULL_COVERAGE = 0.95;
const DAC_TARGET = 0.9; // stay 10% under the DAC limit
const M2_PER_PANEL = 2.6;

function tierCost(tiers, kwh) {
  let left = kwh;
  let cost = 0;
  for (const [size, price] of tiers) {
    const used = Math.min(left, size);
    cost += used * price;
    left -= used;
    if (left <= 0) break;
  }
  return cost;
}

/** Two-month bill with IVA on a subsidised tariff, averaged over six summer and six winter months. */
export function regularBill(tariff, kwhMonth) {
  const kwh = Math.max(kwhMonth, MIN_KWH);
  const t = TARIFFS[tariff];
  return (tierCost(t.summer, kwh) + tierCost(t.winter, kwh)) * (1 + IVA);
}

/** Two-month bill with IVA on DAC. */
export function dacBill(region, kwhMonth) {
  const kwh = Math.max(kwhMonth, MIN_KWH);
  return 2 * (DAC_FIXED + kwh * DAC_ENERGY[region]) * (1 + IVA);
}

/** Inverse of an increasing bill function, by bisection. */
function invert(billFn, bill) {
  let lo = MIN_KWH;
  let hi = 100000;
  if (bill <= billFn(lo)) return lo;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (billFn(mid) < bill) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Works out the monthly consumption behind a bill.
 *
 * With tariff 'auto' there is a band of bills too high for the subsidised tariff
 * (the home would be over its limit) and too low for DAC. Those homes are moving
 * between the two, so consumption is held at the limit. That keeps the result
 * continuous while the bill slider moves.
 */
export function readBill({ bill, tariff, city }) {
  const c = CITIES[city];
  const base = TARIFFS[tariff] ? tariff : c.tariff;
  const limit = TARIFFS[base].dacLimit;
  const asDac = () => ({ base, limit, dac: true, kwh: invert((k) => dacBill(c.region, k), bill) });
  const asRegular = () => ({ base, limit, dac: false, kwh: invert((k) => regularBill(base, k), bill) });

  if (tariff === 'DAC') return asDac();
  if (tariff !== 'auto') return asRegular();
  if (bill <= regularBill(base, limit)) return asRegular();
  if (bill >= dacBill(c.region, limit)) return asDac();
  return { base, limit, dac: true, kwh: limit };
}

/** Bill for a known consumption, choosing DAC or not by the limit unless the tariff is fixed. */
export function billForKwh({ kwhMonth, tariff, city }) {
  const c = CITIES[city];
  const base = TARIFFS[tariff] ? tariff : c.tariff;
  const dac = tariff === 'DAC' || (tariff === 'auto' && kwhMonth > TARIFFS[base].dacLimit);
  return dac ? dacBill(c.region, kwhMonth) : regularBill(base, kwhMonth);
}

export function computeQuote(quote, company) {
  const { bill, city, tariff, goal } = quote;
  const c = CITIES[city];
  const use = readBill({ bill, tariff, city });

  const panelYear = (company.panelW / 1000) * c.yield; // kWh per panel per year
  const useYear = use.kwh * 12;
  const canLeaveDac = use.dac && use.kwh > use.limit * DAC_TARGET;
  const leaveDacOnly = goal === 'dac' && canLeaveDac;
  // Leaving DAC must get under the target now, and under the limit with worn panels in the last year.
  const lastYear = (1 - DEGRADATION) ** (YEARS - 1);
  const suggested = leaveDacOnly
    ? Math.ceil(Math.max(
        (useYear - use.limit * DAC_TARGET * 12) / panelYear,
        (useYear - use.limit * 12) / (panelYear * lastYear)))
    : Math.round((useYear * FULL_COVERAGE) / panelYear);
  const clampPanels = (n) => Math.min(MAX_PANELS, Math.max(1, n));
  const suggestedPanels = clampPanels(suggested);
  const panels = quote.panels == null ? suggestedPanels : clampPanels(quote.panels);

  const kwp = (panels * company.panelW) / 1000;
  const produced = panels * panelYear;

  const net = (year) => Math.max(0, use.kwh - (produced * (1 - DEGRADATION) ** (year - 1)) / 12);
  // CFE looks at a 12-month average, so a DAC home stays on DAC for the first year.
  const billAfter = (year) => {
    const kwh = net(year);
    const dac = use.dac && (year === 1 || kwh > use.limit);
    return Math.min(bill, dac ? dacBill(c.region, kwh) : regularBill(use.base, kwh));
  };

  const subtotal = kwp * 1000 * company.pricePerWatt;
  const iva = subtotal * IVA;
  const price = subtotal + iva;

  const flow = [-price];
  let payback = null;
  for (let year = 1; year <= YEARS; year++) {
    const saving = (bill - billAfter(year)) * 6 * (1 + company.inflation / 100) ** (year - 1);
    const prev = flow[year - 1];
    flow.push(prev + saving);
    if (payback === null && flow[year] >= 0) payback = year - 1 + -prev / saving;
  }

  const newBill = billAfter(2);
  const leavesDac = use.dac && net(2) <= use.limit;
  // Worn panels can push a very high user back over the limit years later.
  let dacReturns = null;
  for (let year = 3; leavesDac && dacReturns === null && year <= YEARS; year++) if (net(year) > use.limit) dacReturns = year;
  return {
    kwhMonth: use.kwh,
    base: use.base,
    limit: use.limit,
    isDac: use.dac,
    leavesDac,
    dacReturns,
    canLeaveDac,
    panels,
    suggestedPanels,
    kwp,
    area: panels * M2_PER_PANEL,
    produced,
    coverage: produced / useYear,
    subtotal,
    iva,
    price,
    bill,
    firstYearBill: billAfter(1),
    newBill,
    yearSaving: (bill - newBill) * 6,
    payback,
    flow,
    totalSaving: flow[YEARS],
  };
}
