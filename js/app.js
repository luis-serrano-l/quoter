import { BILL, CITIES, COLORS, DEFAULT_COMPANY, DEFAULT_QUOTE, TARIFFS } from './data.js';
import { MAX_PANELS, billForKwh, computeQuote } from './calc.js';
import { cleanCompany, cleanQuote, decodeLink, encodeLink, load, save, today } from './store.js';
import { STRINGS, dec } from './i18n.js';
import { balanceChart, roofSvg } from './visuals.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let state = load();
let shownPanels = 0;

/* ---------- formatting ---------- */

const formatter = (lang) => {
  const t = STRINGS[lang];
  const int = (n) => Math.round(n).toLocaleString(t.locale);
  const money = (n) => `${Math.round(n) < 0 ? '-' : ''}$${int(Math.abs(n))}`;
  const compact = (n) => {
    const a = Math.abs(n);
    if (a < 1000) return money(n);
    // Pick the unit after rounding, so 999,900 does not become "1,000 mil".
    const s = a >= 999500 ? t.millions(dec(a / 1e6, t.locale, 2)) : t.thousands(dec(a / 1000, t.locale, a < 10000 ? 1 : 0));
    return n < 0 ? `-${s}` : s;
  };
  const date = (day) =>
    new Date(day * 86400000).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { t, int, money, compact, date };
};

const companyName = (company, t) => company.name || t.unnamed;
const initials = (name) =>
  name.split(' ').filter((w) => w.length > 2 || /^[A-ZÁÉÍÓÚÑ\d]/.test(w)).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('') || '☀';

function setBrand(company) {
  document.documentElement.style.setProperty('--brand', COLORS[company.color]);
}

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('on'), 2600);
}

/* ---------- quote screen ---------- */

function applyStrings() {
  const { t } = formatter(state.lang);
  document.documentElement.lang = state.lang;
  document.title = t.appTitle;
  $$('[data-t]').forEach((el) => (el.textContent = t[el.dataset.t]));
  $$('[data-label]').forEach((el) => el.setAttribute('aria-label', t[el.dataset.label]));
  $$('[data-placeholder]').forEach((el) => (el.placeholder = t[el.dataset.placeholder]));
  $('#lang').lang = state.lang === 'es' ? 'en' : 'es';

  $('#city').innerHTML = Object.entries(CITIES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join('');
  $('#tariff').innerHTML =
    `<option value="auto">${t.tariffAuto}</option><option value="DAC">${t.tariffDac}</option>` +
    Object.keys(TARIFFS).map((k) => `<option>${k}</option>`).join('');
  $('#swatches').innerHTML = Object.keys(COLORS)
    .map((k) => `<label style="--c:${COLORS[k]}"><input type="radio" name="color" value="${k}"><span>${t.colors[k]}</span></label>`)
    .join('');
}

/** Writes a value unless the person is typing in that field. */
function put(sel, value) {
  const el = $(sel);
  if (document.activeElement !== el) el.value = value;
}

function renderEditor() {
  const { t, int, money } = formatter(state.lang);
  const { quote, company } = state;
  const r = computeQuote(quote, company);
  setBrand(company);

  const name = companyName(company, t);
  $$('[data-co=name]').forEach((el) => (el.textContent = name));
  $$('[data-co=initials]').forEach((el) => (el.textContent = initials(name)));

  $('#headline').textContent = t.headline(r.panels, money(r.bill), money(r.newBill));
  const roof = $('#roof');
  roof.setAttribute('aria-label', t.roofAlt(r.panels));
  if (shownPanels !== r.panels) {
    roof.innerHTML = roofSvg(r.panels, shownPanels || r.panels);
    shownPanels = r.panels;
  }

  put('#bill', int(quote.bill));
  const range = $('#bill-range');
  const pos = Math.min(BILL.max, Math.max(BILL.min, quote.bill));
  range.value = pos;
  range.style.setProperty('--fill', `${((pos - BILL.min) / (BILL.max - BILL.min)) * 100}%`);
  range.setAttribute('aria-valuetext', money(quote.bill));

  const status = $('#status');
  status.textContent = r.isDac ? t.statusDac : t.statusRegular(r.base);
  status.classList.toggle('dac', r.isDac);

  $('#r-price').textContent = money(r.price);
  $('#r-saving').textContent = money(r.yearSaving);
  $('#r-payback').textContent = t.years(r.payback);

  let note = '';
  if (r.coverage > 1.15) note = t.noteOver;
  else if (r.isDac && !r.leavesDac) note = t.noteStaysDac;
  else if (r.dacReturns) note = t.dacReturns(r.dacReturns);
  else if (r.isDac) note = t.noteDac(money(r.firstYearBill));
  else if (r.payback === null || r.payback > 6) note = t.noteLong;
  $('#note').textContent = note;

  put('#customer', quote.customer);
  $('#city').value = quote.city;
  $('#tariff').value = quote.tariff;
  put('#kwh', int(r.kwhMonth * 2));
  $$('[name=goal]').forEach((el) => {
    el.checked = el.value === (r.canLeaveDac ? quote.goal : 'full');
    if (el.value === 'dac') el.disabled = !r.canLeaveDac;
  });
  $('#goal-off').hidden = r.canLeaveDac;
  $('#goal-off').textContent = r.isDac ? t.goalDacUnder : t.goalDacOff;
  $('#panels').textContent = r.panels;
  $('#fewer').disabled = r.panels <= 1;
  $('#more').disabled = r.panels >= MAX_PANELS;
  const sug = $('#suggested');
  const custom = r.panels !== r.suggestedPanels;
  sug.textContent = custom ? t.useSuggested(r.suggestedPanels) : t.suggested(r.suggestedPanels);
  sug.disabled = !custom;
}

function renderCompanyForm() {
  const c = state.company;
  put('#co-name', c.name);
  put('#co-whatsapp', c.whatsapp);
  put('#co-price', c.pricePerWatt);
  put('#co-panel', c.panelW);
  put('#co-inflation', c.inflation);
  $$('[name=color]').forEach((el) => (el.checked = el.value === c.color));
}

function changeQuote(patch) {
  // A new bill, city, tariff or goal means a new suggestion.
  const keepPanels = 'panels' in patch || 'customer' in patch;
  state.quote = cleanQuote({ ...state.quote, ...(keepPanels ? {} : { panels: null }), ...patch });
  save(state);
  renderEditor();
}

function changeCompany(patch) {
  state.company = cleanCompany({ ...state.company, ...patch });
  save(state);
  renderEditor();
}

/** "$1,850.50" becomes 1851: commas group thousands, the point marks decimals. */
const amount = (v) => Math.round(Number(String(v).replace(/[^\d.]/g, '')));
/** Accepts "22.5" and "22,5". Returns null for anything unusable. */
const decimal = (v) => {
  const n = Number(String(v).trim().replace(',', '.'));
  return String(v).trim() !== '' && Number.isFinite(n) ? n : null;
};

function openCompany() {
  renderCompanyForm();
  $('#company').showModal();
}

function bindEditor() {
  const range = $('#bill-range');
  Object.assign(range, { min: BILL.min, max: BILL.max, step: BILL.step });
  range.addEventListener('input', () => changeQuote({ bill: Number(range.value) }));

  const bill = $('#bill');
  bill.addEventListener('input', () => amount(bill.value) >= BILL.hardMin && changeQuote({ bill: amount(bill.value) }));

  const kwh = $('#kwh');
  kwh.addEventListener('input', () => {
    const n = amount(kwh.value);
    if (n >= 50) changeQuote({ bill: billForKwh({ kwhMonth: n / 2, tariff: state.quote.tariff, city: state.quote.city }) });
  });

  $('#customer').addEventListener('input', (e) => changeQuote({ customer: e.target.value }));
  $('#city').addEventListener('change', (e) => changeQuote({ city: e.target.value }));
  $('#tariff').addEventListener('change', (e) => changeQuote({ tariff: e.target.value }));
  $$('[name=goal]').forEach((el) => el.addEventListener('change', () => changeQuote({ goal: el.value })));
  const step = (d) => changeQuote({ panels: computeQuote(state.quote, state.company).panels + d });
  $('#fewer').addEventListener('click', () => step(-1));
  $('#more').addEventListener('click', () => step(1));
  $('#suggested').addEventListener('click', () => changeQuote({ panels: null }));

  $('#co-name').addEventListener('input', (e) => changeCompany({ name: e.target.value }));
  $('#co-whatsapp').addEventListener('input', (e) => changeCompany({ whatsapp: e.target.value }));
  for (const [sel, key] of [['#co-price', 'pricePerWatt'], ['#co-panel', 'panelW'], ['#co-inflation', 'inflation']]) {
    $(sel).addEventListener('input', (e) => {
      const n = decimal(e.target.value);
      if (n !== null && (n > 0 || key === 'inflation')) changeCompany({ [key]: n });
    });
  }
  $('#swatches').addEventListener('change', (e) => changeCompany({ color: e.target.value }));

  // Show the value actually in use once the person leaves a field.
  $('#editor').addEventListener('focusout', () => setTimeout(renderEditor));
  const sheet = $('#company');
  sheet.addEventListener('focusout', () => setTimeout(renderCompanyForm));
  $('#open-company').addEventListener('click', openCompany);
  // The sheet also opens from the proposal, which then needs the new details.
  sheet.addEventListener('close', () => location.hash === '#propuesta' && route());
  // Enter in a field closes the sheet through the first submit button; Safari lacks closedby.
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet && !('closedBy' in HTMLDialogElement.prototype)) sheet.close();
  });

  $('#reset').addEventListener('click', () => {
    state = { ...state, company: { ...DEFAULT_COMPANY }, quote: { ...DEFAULT_QUOTE } };
    save(state);
    sheet.close();
    document.activeElement?.blur();
    renderEditor();
    toast(formatter(state.lang).t.resetDone);
  });
  $('#lang').addEventListener('click', () => {
    state.lang = state.lang === 'es' ? 'en' : 'es';
    save(state);
    applyStrings();
    renderEditor();
  });
  $('#to-proposal').addEventListener('click', () => (location.hash = 'propuesta'));
}

/* ---------- proposal ---------- */

const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const whatsappUrl = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
/** Fixes the panel count in the link, so a sent price does not move if the suggestion changes later. */
const linkTo = (doc) => {
  const { panels } = computeQuote(doc.quote, doc.company);
  return `${location.origin}${location.pathname}#p=${encodeLink({ ...doc, quote: { ...doc.quote, panels } })}`;
};

function bars(r, t, money) {
  const rows = [[t.today, r.bill, 'old']];
  if (r.isDac && r.leavesDac) rows.push([t.firstYear, r.firstYearBill, 'new'], [t.afterDac, r.newBill, 'new']);
  else rows.push([t.withSolar, r.newBill, 'new']);
  return rows
    .map(([label, v, cls]) =>
      `<div class="bar-row"><dt>${label}</dt><dd><span class="bar ${cls}" style="--w:${Math.max(0.8, (v / r.bill) * 100).toFixed(1)}%"></span><b>${money(v)}</b></dd></div>`)
    .join('');
}

/** doc: { company, quote, lang, day }. The installer previews it; the customer opens it from a link. */
function renderProposal(doc, isCustomer) {
  const { t, int, money, compact, date } = formatter(doc.lang);
  const { company, quote } = doc;
  const r = computeQuote(quote, company);
  const name = companyName(company, t);
  const city = CITIES[quote.city];
  setBrand(company);
  document.documentElement.lang = doc.lang;
  document.title = `${t.proposalFor(quote.customer)}, ${name}`;

  const actions = isCustomer
    ? `${company.whatsapp ? `<a class="primary" href="${esc(whatsappUrl(company.whatsapp, t.acceptText(quote.customer, name, r.panels, money(r.price))))}" target="_blank" rel="noopener">${icon('whatsapp')}${t.accept}</a>` : ''}
       <button type="button" class="secondary" data-act="pdf" aria-label="${t.pdf}">${icon('file')}<span>${t.pdf}</span></button>`
    : `<a class="primary" href="${esc(whatsappUrl('', t.sendText(quote.customer, name, linkTo(doc))))}" target="_blank" rel="noopener">${icon('whatsapp')}${t.send}</a>
       <button type="button" class="secondary" data-act="copy" aria-label="${t.copy}">${icon('link')}<span>${t.copy}</span></button>
       <button type="button" class="secondary" data-act="pdf" aria-label="${t.pdf}">${icon('file')}<span>${t.pdf}</span></button>`;

  const spec = [
    [t.sysPanels, t.sysPanelsV(r.panels, int(company.panelW))],
    [t.sysPower, `${dec(r.kwp, t.locale, 2)} kW`],
    [t.sysProduction, `${int(r.produced)} kWh`],
    [t.sysCoverage, `${int(Math.min(1, r.coverage) * 100)}%`],
    [t.sysArea, `${int(r.area)} m²`],
  ];
  const basis = t.basis({ tariff: r.base, dac: r.isDac, kwh: int(r.kwhMonth), yield: int(city.yield), city: city.name });

  const root = $('#proposal');
  root.innerHTML = `
    ${isCustomer ? '' : `<nav class="preview-bar"><button type="button" class="quiet" data-act="back">${icon('back')}${t.back}</button><span>${t.previewHint}</span></nav>`}
    ${isCustomer || company.whatsapp ? '' : `<p class="missing"><button type="button" data-act="company">${t.addWhatsapp}</button></p>`}
    <article>
      <header class="cover">
        <div class="letterhead"><span class="mark" aria-hidden="true">${esc(initials(name))}</span><strong>${esc(name)}</strong></div>
        <div class="cover-text">
          <p class="for">${esc(t.proposalFor(quote.customer))}</p>
          <h1>${t.pHeadline(money(r.bill), money(r.newBill))}</h1>
          <p class="lead">${t.pLead(money(r.yearSaving))}</p>
        </div>
        <div class="roof" role="img" aria-label="${t.roofAlt(r.panels)}">${roofSvg(r.panels)}</div>
      </header>

      <section class="s-bill"><h2>${t.billTitle}</h2>
        <dl class="bars">${bars(r, t, money)}</dl>
        ${r.isDac && r.leavesDac ? `<p class="hint">${t.dacWhy}${r.dacReturns ? ` ${t.dacReturns(r.dacReturns)}` : ''}</p>` : ''}
      </section>

      <section class="s-price"><h2>${t.priceTitle}</h2>
        <dl class="lines">
          <div><dt>${t.priceSystem}</dt><dd>${money(r.subtotal)}</dd></div>
          <div><dt>${t.priceIva}</dt><dd>${money(r.iva)}</dd></div>
          <div class="total"><dt>${t.priceTotal}</dt><dd>${money(r.price)}</dd></div>
        </dl>
        <p class="hint">${t.priceIncludes}</p>
      </section>

      <section class="s-balance"><h2>${t.balanceTitle}</h2>
        <p class="hint">${t.balanceSub(dec(company.inflation, t.locale))}</p>
        <div class="chart" tabindex="0" role="group" aria-label="${t.balanceTitle}"><div class="plot"></div><p class="tip" hidden></p></div>
        <details class="more"><summary>${t.tableOpen}</summary>
          <table><thead><tr><th scope="col">${t.yearCol}</th><th scope="col">${t.balanceCol}</th></tr></thead>
          <tbody>${r.flow.map((v, i) => `<tr><td>${i}</td><td>${money(v)}</td></tr>`).join('')}</tbody></table>
        </details>
      </section>

      <section class="s-system"><h2>${t.systemTitle}</h2>
        <dl class="lines">${spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      </section>

      <section class="s-steps"><h2>${t.stepsTitle}</h2><ol>${[company.whatsapp ? t.steps[0] : t.stepAccept, ...t.steps.slice(1)].map((s) => `<li>${s}</li>`).join('')}</ol></section>

      <section class="s-basis"><h2>${t.basisTitle}</h2><ul>${basis.map((s) => `<li>${s}</li>`).join('')}</ul>
        <p class="valid">${t.validUntil(date(doc.day), date(doc.day + 15))}</p>
      </section>
    </article>
    <div class="actionbar">${actions}</div>`;

  bindChart($('.chart', root), r, t, { money, compact });
  root.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'pdf') print();
    if (act === 'back') location.hash = '';
    if (act === 'company') openCompany();
    if (act === 'copy') {
      try {
        await navigator.clipboard.writeText(linkTo(doc));
        toast(t.copied);
      } catch {
        prompt(t.copyFailed, linkTo(doc));
      }
    }
  };
}

let redrawChart = null;

function bindChart(box, r, t, { money, compact }) {
  const plot = $('.plot', box);
  const tip = $('.tip', box);
  let chart;
  let index = null;

  const draw = (width) => {
    chart = balanceChart(r.flow, r.payback, { compact, paid: t.paidOff(t.years(r.payback).toLowerCase()), title: t.balanceTitle }, width);
    plot.innerHTML = chart.svg;
    index = null;
    tip.hidden = true;
  };
  const show = (i) => {
    index = i;
    const cursor = $('.cursor', plot);
    cursor.toggleAttribute('hidden', i === null);
    tip.hidden = i === null;
    if (i === null) return;
    const x = chart.x(i);
    $('line', cursor).setAttribute('x1', x);
    $('line', cursor).setAttribute('x2', x);
    $('circle', cursor).setAttribute('cx', x);
    $('circle', cursor).setAttribute('cy', chart.y(r.flow[i]));
    tip.innerHTML = `<b>${money(r.flow[i])}</b> ${t.yearN(i)}`;
    tip.style.left = `${Math.min(chart.width - 75, Math.max(75, x))}px`;
  };

  draw(plot.clientWidth);
  redrawChart = (width = plot.clientWidth) => draw(width);
  box.onpointermove = box.onpointerdown = (e) => {
    const rect = plot.getBoundingClientRect();
    show(chart.indexAt((e.clientX - rect.left) / rect.width));
  };
  box.onpointerleave = box.onblur = () => show(null);
  box.onkeydown = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    show(Math.max(0, Math.min(r.flow.length - 1, (index ?? (d > 0 ? -1 : 1)) + d)));
  };
}

/* ---------- routing ---------- */

/** Customers land here when a link is cut short; the quoting tool would only confuse them. */
function renderBadLink() {
  const { t } = formatter(state.lang);
  document.documentElement.lang = state.lang;
  document.title = t.badLinkTitle;
  $('#editor').hidden = true;
  $('#proposal').hidden = false;
  $('#proposal').innerHTML = `<div class="bad-link"><h1>${t.badLinkTitle}</h1><p>${t.badLink}</p></div>`;
}

function route() {
  const hash = location.hash.slice(1);
  const editor = $('#editor');
  const proposal = $('#proposal');
  if ($('#company').open) $('#company').close();
  redrawChart = null;

  let doc = null;
  if (hash.startsWith('p=')) {
    doc = decodeLink(hash.slice(2));
    if (!doc) return renderBadLink();
  }
  const isCustomer = doc !== null;
  if (hash === 'propuesta') doc = { ...state, day: today() };

  editor.hidden = doc !== null;
  proposal.hidden = doc === null;
  if (doc) {
    renderProposal(doc, isCustomer);
  } else {
    proposal.innerHTML = '';
    applyStrings();
    renderEditor();
  }
  scrollTo(0, 0);
}

if (matchMedia('(min-width: 900px)').matches) $('#editor .more').open = true;
applyStrings();
bindEditor();
route();
addEventListener('hashchange', route);

let lastWidth = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === lastWidth) return; // phone toolbars change only the height
  lastWidth = innerWidth;
  redrawChart?.();
});
// Paper has a fixed width, whatever the screen was.
addEventListener('beforeprint', () => redrawChart?.(640));
addEventListener('afterprint', () => redrawChart?.());

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
