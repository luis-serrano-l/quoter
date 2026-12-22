// SVG drawings. Everything here works on numbers only; no user text goes in.

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const iso = (x, y, z = 0) => [(x - y) * COS, (x + y) * SIN - z];
const f = (n) => n.toFixed(2);
const poly = (pts, attrs) => `<polygon points="${pts.map((p) => p.map(f).join()).join(' ')}" ${attrs}/>`;
const line = (a, b, attrs) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" ${attrs}/>`;

const PANEL_W = 1.13;
const PANEL_D = 1.95;
const ROW_GAP = 0.65;
const TILT = 0.55;
const WALL = 2.7;
const SERVICE = 2.3; // strip at the back for the water tank

function layout(count) {
  let cols = 6;
  let rows = 2;
  while (cols * rows < count) {
    if (cols * PANEL_W <= rows * (PANEL_D + ROW_GAP) * 1.25) cols++;
    else rows++;
  }
  return { cols, rows };
}

function box(x, y, z, w, d, h, fills) {
  const [top, left, right] = fills;
  return (
    poly([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], `fill="${left}"`) +
    poly([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], `fill="${right}"`) +
    poly([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], `fill="${top}"`)
  );
}

function panel(x, y, isNew) {
  const at = (u, v) => iso(x + u * PANEL_W, y + v * PANEL_D, TILT * (1 - v) + 0.12);
  const g = 0.03;
  let s = line(iso(x + PANEL_W, y, 0), at(1, 0), 'class="leg"');
  s += poly([at(g, 0), at(1 - g, 0), at(1 - g, 1), at(g, 1)], 'class="panel"');
  s += line(at(0.5, 0), at(0.5, 1), 'class="cell"');
  for (const v of [0.25, 0.5, 0.75]) s += line(at(g, v), at(1 - g, v), 'class="cell"');
  s += poly([at(0.12, 0), at(0.42, 0), at(0.2, 1), at(g, 1), at(g, 0.4)], 'class="glint"');
  return `<g class="pv${isNew ? ' pv-new' : ''}">${s}</g>`;
}

function tank(x, y) {
  const [cx, cy] = iso(x, y, 0);
  const r = 0.78;
  const ry = r * 0.55;
  const h = 1.45;
  return `<g>
    <path d="M${f(cx - r)} ${f(cy)} v${-h} a${r} ${ry} 0 0 1 ${2 * r} 0 v${h} a${r} ${ry} 0 0 1 ${-2 * r} 0z" class="tank"/>
    <ellipse cx="${f(cx)}" cy="${f(cy - h)}" rx="${r}" ry="${ry}" class="tank-top"/>
    <ellipse cx="${f(cx)}" cy="${f(cy - h - 0.14)}" rx="0.3" ry="0.16" class="tank"/>
    <path d="M${f(cx - r)} ${f(cy - 0.5)} a${r} ${ry} 0 0 0 ${2 * r} 0 M${f(cx - r)} ${f(cy - 0.95)} a${r} ${ry} 0 0 0 ${2 * r} 0" class="tank-rib"/>
  </g>`;
}

/** A Mexican azotea: flat roof, parapet, water tank, and the panels of the quote. */
export function roofSvg(count, previous = count) {
  const { cols, rows } = layout(count);
  const W = Math.max(8.2, cols * PANEL_W + 1.4);
  const D = SERVICE + rows * (PANEL_D + ROW_GAP) + 0.5;
  const parapet = 0.28;
  const wall = 'var(--brand)';

  let s = poly([iso(-0.4, -0.4, -WALL), iso(W + 0.8, -0.4, -WALL), iso(W + 0.8, D + 0.8, -WALL), iso(-0.4, D + 0.8, -WALL)], 'class="ground"');
  s += box(0, 0, -WALL, W, D, WALL + parapet, ['var(--parapet)', wall, wall]);
  // shade the right-hand wall
  s += poly([iso(W, 0, -WALL), iso(W, D, -WALL), iso(W, D, parapet), iso(W, 0, parapet)], 'class="shade"');
  // roof surface sits inside the parapet
  const e = 0.22;
  s += poly([iso(e, e, parapet), iso(W - e, e, parapet), iso(W - e, D - e, parapet), iso(e, D - e, parapet)], 'class="roof"');
  // front door and windows on the left-hand face (y = D)
  const face = (x, z, w, h, cls) =>
    poly([iso(x, D, -WALL + z), iso(x + w, D, -WALL + z), iso(x + w, D, -WALL + z + h), iso(x, D, -WALL + z + h)], `class="${cls}"`);
  s += face(W * 0.62, 0, 1.15, 2, 'door');
  s += face(W * 0.14, 0.85, 1.9, 1.1, 'window') + face(W * 0.14 + 0.93, 0.85, 0.06, 1.1, 'frame');
  const side = (y, w) =>
    poly([iso(W, y, -WALL + 0.85), iso(W, y + w, -WALL + 0.85), iso(W, y + w, -WALL + 1.95), iso(W, y, -WALL + 1.95)], 'class="window"');
  s += side(D * 0.2, 1.4) + side(D * 0.62, 1.4);

  s += tank(1.5, 1.35);
  s += box(W - 2.3, 0.6, parapet, 1.5, 1.2, 0.95, ['var(--parapet)', wall, wall]);
  s += poly([iso(W - 0.8, 0.6, parapet), iso(W - 0.8, 1.8, parapet), iso(W - 0.8, 1.8, parapet + 0.95), iso(W - 0.8, 0.6, parapet + 0.95)], 'class="shade"');

  const x0 = (W - cols * PANEL_W) / 2;
  let panels = '';
  // Numbered down each column, so rows stay even and panels never move as more are
  // added. Painted back row first, so nearer panels cover farther ones.
  for (let row = 0; row < rows; row++) {
    for (let i = row; i < count; i += rows) {
      panels += panel(x0 + ((i - row) / rows) * PANEL_W, SERVICE + row * (PANEL_D + ROW_GAP), i >= previous);
    }
  }
  s += `<g transform="translate(0 ${-parapet})">${panels}</g>`;

  const left = iso(-0.4, D + 0.8)[0];
  const right = iso(W + 0.8, -0.4)[0];
  const top = Math.min(iso(1.5, 1.35, 2.4)[1], iso(0, 0, 1)[1]) - 0.3;
  const bottom = iso(W + 0.8, D + 0.8, -WALL)[1];
  return `<svg class="roof-svg" viewBox="${f(left)} ${f(top)} ${f(right - left)} ${f(bottom - top)}" aria-hidden="true" focusable="false">${s}</svg>`;
}

function niceStep(range, ticks) {
  const raw = range / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
}

/**
 * Cumulative balance over 25 years, one series.
 * labels: { compact(n), paid, title }
 */
export function balanceChart(flow, payback, labels, width) {
  const w = Math.max(280, Math.round(width)); // drawn at real size so text is never scaled
  const h = Math.round(Math.max(210, w / 2.2));
  const m = { l: 68, r: 12, t: 28, b: 28 };
  const last = flow.length - 1;
  const max = Math.max(...flow, 0);
  const min = Math.min(...flow, 0);
  const step = niceStep(max - min || 1, 4);
  const y1 = Math.ceil(max / step) * step || step;
  // The dip below zero is usually small: give it only the room it needs, plus the payback label.
  const y0 = Math.min(min * 1.05, -y1 * (34 / (h - m.t - m.b - 34)));
  const X = (i) => m.l + (i / last) * (w - m.l - m.r);
  const Y = (v) => m.t + ((y1 - v) / (y1 - y0)) * (h - m.t - m.b);

  let s = '';
  for (let v = Math.ceil(y0 / step) * step; v <= y1 + step / 2; v += step) {
    s += `<line x1="${m.l}" x2="${w - m.r}" y1="${f(Y(v))}" y2="${f(Y(v))}" class="${Math.abs(v) < step / 1e6 ? 'zero' : 'grid'}"/>`;
    s += `<text x="${m.l - 10}" y="${f(Y(v) + 5)}" text-anchor="end">${labels.compact(Math.abs(v) < step / 1e6 ? 0 : v)}</text>`;
  }
  for (const i of [0, 5, 10, 15, 20, 25]) {
    s += `<text x="${f(X(i))}" y="${h - 6}" text-anchor="middle">${i}</text>`;
  }
  const pts = flow.map((v, i) => `${f(X(i))} ${f(Y(v))}`);
  s += `<path d="M${X(0)} ${f(Y(0))}L${pts.join('L')}L${f(X(last))} ${f(Y(0))}Z" class="area"/>`;
  s += `<path d="M${pts.join('L')}" class="series"/>`;
  if (payback !== null) {
    const px = X(payback);
    const end = payback > 15;
    s += `<circle cx="${f(px)}" cy="${f(Y(0))}" r="6" class="dot"/>`;
    s += `<text x="${f(px + (end ? -12 : 12))}" y="${f(Y(0) + 20)}" text-anchor="${end ? 'end' : 'start'}" class="note">${labels.paid}</text>`;
  }
  s += `<circle cx="${f(X(last))}" cy="${f(Y(flow[last]))}" r="5" class="dot"/>`;
  s += `<text x="${f(X(last) - 8)}" y="${f(Y(flow[last]) - 12)}" text-anchor="end" class="note">${labels.compact(flow[last])}</text>`;
  s += `<g class="cursor" hidden><line y1="${m.t}" y2="${h - m.b}" class="cross"/><circle r="5" class="dot"/></g>`;
  return {
    svg: `<svg class="balance-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${labels.title}">${s}</svg>`,
    x: X,
    y: Y,
    width: w,
    indexAt: (ratio) => Math.max(0, Math.min(last, Math.round(((ratio * w - m.l) / (w - m.l - m.r)) * last))),
  };
}
