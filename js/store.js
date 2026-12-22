// Settings on this device, and quotes packed into a link.
import { BILL, CITIES, COLORS, DEFAULT_COMPANY, DEFAULT_QUOTE, TARIFFS } from './data.js';
import { MAX_PANELS } from './calc.js';

const KEY = 'quoter:v1';

const text = (v, max, fallback) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : fallback);
const number = (v, min, max, fallback) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const oneOf = (v, options, fallback) => (options.includes(v) ? v : fallback);

/** wa.me needs a country code; ten digits is a Mexican number without one. */
const phone = (v) => {
  const n = String(v ?? '').replace(/\D/g, '').slice(0, 15);
  return n.length === 10 ? `52${n}` : n;
};

// Anything read from a link or from storage goes through these two.
export function cleanCompany(c = {}) {
  const d = DEFAULT_COMPANY;
  return {
    name: text(c.name, 60, d.name),
    color: oneOf(c.color, Object.keys(COLORS), d.color),
    whatsapp: phone(c.whatsapp),
    pricePerWatt: number(c.pricePerWatt, 1, 200, d.pricePerWatt),
    panelW: Math.round(number(c.panelW, 100, 1000, d.panelW)),
    inflation: number(c.inflation, 0, 15, d.inflation),
  };
}

export function cleanQuote(q = {}) {
  const d = DEFAULT_QUOTE;
  return {
    customer: text(q.customer, 80, d.customer),
    city: oneOf(q.city, Object.keys(CITIES), d.city),
    tariff: oneOf(q.tariff, ['auto', 'DAC', ...Object.keys(TARIFFS)], d.tariff),
    bill: number(q.bill, BILL.hardMin, BILL.hardMax, d.bill),
    goal: oneOf(q.goal, ['full', 'dac'], d.goal),
    panels: q.panels == null ? null : Math.round(number(q.panels, 1, MAX_PANELS, 1)),
  };
}

export function load() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    // Storage blocked or damaged: start from the example.
  }
  return { company: cleanCompany(raw.company), quote: cleanQuote(raw.quote), lang: raw.lang === 'en' ? 'en' : 'es' };
}

export function save({ company, quote, lang }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ company, quote, lang }));
  } catch {
    // Private mode: the app still works, it just forgets.
  }
}

const DAY = 86400000;
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY);

/** Packs a quote into URL-safe text. The day is days since 1970. */
export function encodeLink({ company: c, quote: q, lang, day }) {
  const data = [1, lang, day, q.customer, q.city, q.tariff, Math.round(q.bill * 100) / 100, q.goal, q.panels,
    c.name, c.color, c.whatsapp, c.pricePerWatt, c.panelW, c.inflation];
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null when the link is damaged. */
export function decodeLink(code) {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
    if (!Array.isArray(d) || d[0] !== 1 || d.length !== 15) return null;
    return {
      lang: d[1] === 'en' ? 'en' : 'es',
      day: Math.round(number(d[2], 18000, 40000, today())),
      quote: cleanQuote({ customer: d[3], city: d[4], tariff: d[5], bill: d[6], goal: d[7], panels: d[8] }),
      company: cleanCompany({ name: d[9], color: d[10], whatsapp: d[11], pricePerWatt: d[12], panelW: d[13], inflation: d[14] }),
    };
  } catch {
    return null;
  }
}
