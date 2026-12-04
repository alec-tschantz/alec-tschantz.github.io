// Figures for "Knowledge editing in n-gram space". SVG figures are drawn from their container's width and redrawn when it
// changes. Colours and fonts come from the page's CSS variables; data from ./data/.

const $ = (s, root = document) => root.querySelector(s);
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = { bg: css('--bg'), card: css('--card'), ink: css('--ink'), muted: css('--muted'), line: 'rgba(0, 0, 0, 0.1)',
            copper: css('--copper'), copperPale: css('--copper-pale'), slate: css('--slate'), slatePale: css('--slate-pale') };
const SANS = css('--sans'), MONO = css('--mono');

// ------------------------------------------------------------------------------------------- drawing helpers
const f1 = v => Math.round(v * 10) / 10;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ctx2d = document.createElement('canvas').getContext('2d');
const measure = (s, font) => { ctx2d.font = font; return ctx2d.measureText(s).width; };
const tokText = t => t.startsWith(' ') ? '·' + t.slice(1) : t;
const tokMarkup = (t, dot) => t.startsWith(' ') ? `<tspan fill="${dot}">·</tspan>${esc(t.slice(1))}` : esc(t);
const chipW = (t, size, padX) => measure(tokText(t), `${size}px ${MONO}`) + 2 * padX;

function text(x, y, s, { size = 12, fill = C.ink, anchor = 'start', mono = false, weight = 400, opacity = 1, raw = false } = {}) {
  return `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"`
    + (weight !== 400 ? ` font-weight="${weight}"` : '') + (mono ? ' class="mono"' : '') + (opacity !== 1 ? ` opacity="${opacity}"` : '')
    + `>${raw ? s : esc(s)}</text>`;
}
function chip(x, y, t, { size, padX, h, fill = C.card, stroke = C.line, color = C.ink, dot = C.muted }) {
  const w = chipW(t, size, padX);
  return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}"/>`
    + text(x + padX, y + h / 2 + size * 0.36, tokMarkup(t, dot), { size, mono: true, fill: color, raw: true });
}
const arrowHead = (x, y, ang, col, s = 7) =>
  `<path d="M${f1(x)},${f1(y)} L${f1(x - s * Math.cos(ang - 0.42))},${f1(y - s * Math.sin(ang - 0.42))} L${f1(x - s * Math.cos(ang + 0.42))},${f1(y - s * Math.sin(ang + 0.42))} Z" fill="${col}"/>`;
const svg = (w, h, body) => `<svg width="${w}" height="${f1(h)}" viewBox="0 0 ${w} ${f1(h)}" role="img">${body}</svg>`;

/** Draws el's figure at its current width now and whenever the width changes; returns a function that forces a redraw. */
function mount(el, draw) {
  let width = 0;
  const run = force => { const w = Math.round(el.clientWidth); if (w && (force || w !== width)) { width = w; el.innerHTML = draw(w); } };
  new ResizeObserver(() => run(false)).observe(el);
  return () => run(true);
}
const loadJSON = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

// ------------------------------------------------------------------------------------------- 1: the table at one token
let GMAX = 0.3;     // the gate's drawn scale, set from the data (the gate can reach 1)
const PAPER = [244, 240, 232], RGB = { copper: [217, 83, 26], slate: [61, 90, 128], ink: [26, 22, 18] };
let TABLE = null, posA = 4, VMAX = 0.5;
const mix = (rgb, t) => `rgb(${PAPER.map((p, i) => Math.round(p + (rgb[i] - p) * Math.min(1, t))).join(',')})`;
const shade = (v, rgb) => mix(rgb, Math.abs(v) / VMAX);
const pool = v => Array.from({ length: 32 }, (_, i) => (Math.abs(v[4 * i]) + Math.abs(v[4 * i + 1]) + Math.abs(v[4 * i + 2]) + Math.abs(v[4 * i + 3])) / 4);
const down = (x, y0, y1, col = C.ink, w = 1.1) => `<path d="M${f1(x)},${f1(y0)} V${f1(y1 - 1)}" stroke="${col}" stroke-width="${w}"/>` + arrowHead(x, y1, Math.PI / 2, col, 6.5);
/** One row of the table, 128 numbers, as a grid of `cols` columns; `fill` maps a number to a colour. Height = w * 128 / cols^2. */
function tile(x, y, w, vals, fill, cols = 16) {
  const c = w / cols; let s = '';
  for (let i = 0; i < vals.length; i++) s += `<rect x="${(x + (i % cols) * c).toFixed(2)}" y="${(y + Math.floor(i / cols) * c).toFixed(2)}" width="${(c + 0.3).toFixed(2)}" height="${(c + 0.3).toFixed(2)}" fill="${fill(vals[i], i)}"/>`;
  return s;
}

function figTable(W) {
  const D = TABLE, toks = D.tokens, narrow = W < 640, ch = narrow ? 26 : 32;
  let size = narrow ? 12 : 14.5, padX = narrow ? 5 : 9, gap = narrow ? 3 : 7, ws = [];
  const widths = () => [measure('start', `${size - 2}px ${SANS}`) + 2 * padX, ...toks.map(t => chipW(t, size, padX))];
  for (ws = widths(); size > (narrow ? 9.5 : 12) && ws.reduce((a, w) => a + w + gap, -gap) > W - 4; ws = widths()) { size -= 0.5; padX = Math.max(narrow ? 3 : 6, padX - 0.5); gap = Math.max(narrow ? 2 : 4, gap - 0.3); }
  const lines = []; { let cur = [], cw = 0; ws.forEach((w, i) => { if (cur.length && cw + gap + w > W - 4) { lines.push(cur); cur = []; cw = 0; } cw += (cur.length ? gap : 0) + w; cur.push(i); }); lines.push(cur); }
  const y0 = 58, lineH = ch + 82, P = [];
  lines.forEach((ln, li) => { let x = (W - ln.reduce((a, i) => a + ws[i], 0) - gap * (ln.length - 1)) / 2; for (const i of ln) { P[i] = { x, y: y0 + li * lineH, w: ws[i], line: li }; x += ws[i] + gap; } });
  const sel = posA + 1, bi = Math.max(0, sel - 1), tri = Math.max(0, sel - 2), base = i => P[i].y + ch + 26, barMax = 18, top = D.gates.map(g => Math.max(...g));
  let tk = '', cv = '', s = '';

  // the tokens, the bigram and trigram ending at the picked one, and under every token its largest gate
  const bracket = (a, b, y, col, label) => {
    if (P[a].line !== P[b].line) return '';
    const x1 = P[a].x + 1, x2 = P[b].x + P[b].w - 1;
    return `<path d="M${f1(x1)},${y + 6} V${y} H${f1(x2)} V${y + 6}" fill="none" stroke="${col}" stroke-width="1.3"/>`
      + text((x1 + x2) / 2, y - 6, label, { size: 12, fill: col, anchor: 'middle' });
  };
  tk += bracket(tri, sel, P[sel].y - 34, C.slate, 'trigram') + bracket(bi, sel, P[sel].y - 11, C.copper, 'bigram');
  ws.forEach((_, i) => {
    const p = P[i], on = i === sel, pale = i >= bi && i < sel ? C.copperPale : i === tri && tri < bi ? C.slatePale : null;
    if (i === 0) {
      tk += `<rect x="${f1(p.x)}" y="${p.y}" width="${f1(p.w)}" height="${ch}" rx="4" fill="${pale ?? 'none'}" stroke="${C.muted}" stroke-opacity="0.5" stroke-dasharray="3 2"/>`
         + text(p.x + p.w / 2, p.y + ch / 2 + 4, 'start', { size: size - 2, fill: C.muted, anchor: 'middle' });
      return;
    }
    const gi = top[i - 1], bh = Math.max(1, barMax * Math.min(1, gi / GMAX)), bw = narrow ? 8 : 12, cx = p.x + p.w / 2;
    tk += `<g class="tok" data-i="${i - 1}"><rect x="${f1(p.x - gap / 2)}" y="${p.y - 4}" width="${f1(p.w + gap)}" height="${ch + 34}" fill="transparent"/>`
      + chip(p.x, p.y, toks[i - 1], { size, padX, h: ch, fill: on ? C.ink : pale ?? C.card, stroke: on ? C.ink : C.line,
                                     color: on ? C.bg : C.ink, dot: on ? 'rgba(244, 240, 232, 0.6)' : C.muted })
      + `<rect x="${f1(cx - bw / 2)}" y="${f1(base(i) - bh)}" width="${bw}" height="${f1(bh)}" rx="1.5" fill="${C.ink}" fill-opacity="${on ? 0.85 : 0.3}"/></g>`;
  });
  for (const ln of lines) {
    const a = P[ln[0]], b = P[ln[ln.length - 1]], y = base(ln[0]) + 0.5;
    tk += `<path d="M${f1(a.x)},${y} H${f1(b.x + b.w)}" stroke="${C.ink}" stroke-opacity="0.18"/>`;
    if (ln === lines[0] && a.x > 46) tk += text(a.x - 8, y + 1, 'gate', { size: 11, mono: true, fill: C.muted, anchor: 'end' });
  }

  // each n-gram is hashed to one row in each of its 8 heads; each row sits over its own part of the joined vector
  const vx0 = narrow ? 0 : W * 0.08, vW = W - 2 * vx0, segW = vW / 16, hg = narrow ? 2 : 6, hw = segW - hg, th = hw / 2, vh = narrow ? 9 : 11;
  const yHash = base(lines[lines.length - 1][0]) + 44, yT = yHash + 38, yV = yT + th + 30, xm = W / 2;
  const groups = [{ col: C.copper, rgb: RGB.copper, vals: D.rows[posA].slice(0, 8), name: '8 bigram rows' },
                  { col: C.slate, rgb: RGB.slate, vals: D.rows[posA].slice(8), name: '8 trigram rows' }];
  const sx = P[sel].x + P[sel].w / 2, sy = base(sel) + 3;
  groups.forEach((gr, gi) => {
    const cxg = vx0 + (gi * 8 + 4) * segW;
    cv += `<path d="M${f1(sx)},${f1(sy)} C${f1(sx)},${f1(sy + 30)} ${f1(cxg)},${f1(yHash - 32)} ${f1(cxg)},${f1(yHash - 9)}" fill="none" stroke="${gr.col}" stroke-width="1.4"/>`;
    for (let k = 0; k < 8; k++) {
      const vx = vx0 + (gi * 8 + k) * segW, x = vx + hg / 2, cx = vx + segW / 2;
      s += `<path d="M${f1(cxg)},${yHash + 9} C${f1(cxg)},${yHash + 24} ${f1(cx)},${yT - 20} ${f1(cx)},${yT - 2}" fill="none" stroke="${gr.col}" stroke-width="1" stroke-opacity="0.55"/>`;
      s += tile(x, yT, hw, gr.vals[k], v => shade(v, gr.rgb)) + `<rect x="${f1(x)}" y="${yT}" width="${f1(hw)}" height="${f1(th)}" fill="none" stroke="${gr.col}" stroke-opacity="0.35"/>`;
      s += `<path d="M${f1(cx)},${f1(yT + th + 3)} V${f1(yV - 6)}" stroke="${gr.col}" stroke-width="1" stroke-opacity="0.55"/>` + arrowHead(cx, yV - 1.5, Math.PI / 2, gr.col, 4.5).replace('/>', ' fill-opacity="0.7"/>');
      s += tile(vx, yV, segW, pool(gr.vals[k]), v => mix(gr.rgb, v / VMAX), 32).replace(/height="[\d.]+"/g, `height="${vh}"`);
    }
    s += `<rect x="${f1(cxg - 20)}" y="${yHash - 9}" width="40" height="18" rx="9" fill="${C.bg}" stroke="${gr.col}" stroke-width="1.1"/>` + text(cxg, yHash + 3.5, 'hash', { size: 10.5, mono: true, fill: gr.col, anchor: 'middle' });
    s += narrow ? text(gi ? W : 0, yHash + 4, gr.name.slice(2), { size: 11, fill: gr.col, anchor: gi ? 'end' : 'start' })
                : text(cxg + (gi ? 30 : -30), yHash + 4.5, gr.name, { size: 13, fill: gr.col, anchor: gi ? 'start' : 'end' });
  });
  s += `<rect x="${f1(vx0)}" y="${f1(yV)}" width="${f1(vW)}" height="${vh}" fill="none" stroke="${C.ink}" stroke-opacity="0.45"/>`;
  s += text(xm, yV + vh + 18, narrow ? 'one vector, 2,048 numbers' : 'joined into one vector of 2,048 numbers', { size: 12.5, fill: C.muted, anchor: 'middle' });

  // the vector gives a key and a value; the key is compared with the hidden state h to give the gate, and the value times
  // the gate is added to h
  const xk = narrow ? W * 0.27 : W * 0.3, xv = narrow ? W * 0.73 : W * 0.7, gl = Math.max(...D.gates[posA]), r = 13;
  const yA = yV + vh + 2, yN = yV + vh + 86, yH = yN + r + 56, lineEnd = narrow ? W - 2 : vx0 + vW;
  const label = (x, a, b) => text(x + 10, yA + 48, a, { size: 13.5, weight: 500 })
    + (b && !narrow ? text(x + 10 + measure(a, `500 13.5px ${SANS}`) + 7, yA + 48, b, { size: 11.5, fill: C.muted }) : '');
  s += down(xk, yA, yN - r) + down(xv, yA, yN - r) + label(xk, 'key', 'when to add') + label(xv, 'value', 'what to add');
  s += `<path d="M${f1(vx0)},${f1(yH)} H${f1(lineEnd - 1)}" stroke="${C.ink}" stroke-opacity="0.55" stroke-width="1.3"/>` + arrowHead(lineEnd, yH, 0, C.ink, 6.5).replace('/>', ' fill-opacity="0.55"/>');
  s += `<circle cx="${f1(xk)}" cy="${f1(yH)}" r="2.4" fill="${C.ink}" fill-opacity="0.6"/>`;
  s += `<path d="M${f1(xk)},${f1(yH)} V${f1(yN + r + 7)}" stroke="${C.ink}" stroke-opacity="0.5" stroke-width="1.1" stroke-dasharray="3 3"/>` + arrowHead(xk, yN + r + 1, -Math.PI / 2, C.ink, 6).replace('/>', ' fill-opacity="0.5"/>');
  s += text(xk - 8, (yN + r + yH) / 2 + 4, 'h', { size: 12, mono: true, fill: C.muted, anchor: 'end' });
  s += `<circle cx="${f1(xk)}" cy="${f1(yN)}" r="${r}" fill="${C.bg}" stroke="${C.ink}" stroke-width="1.1"/>` + text(xk, yN + 4.5, 'σ', { size: 14, anchor: 'middle' });
  s += `<path d="M${f1(xk + r)},${f1(yN)} H${f1(xv - r - 7)}" stroke="${C.copper}" stroke-width="1.4"/>` + arrowHead(xv - r - 1, yN, 0, C.copper, 7);
  s += text((xk + xv) / 2, yN - 8, 'gate', { size: 12, fill: C.copper, anchor: 'middle' });
  s += `<circle cx="${f1(xv)}" cy="${f1(yN)}" r="${r}" fill="${C.bg}" stroke="${C.ink}" stroke-width="1.1"/><path d="M${f1(xv - 4.5)},${f1(yN - 4.5)} L${f1(xv + 4.5)},${f1(yN + 4.5)} M${f1(xv + 4.5)},${f1(yN - 4.5)} L${f1(xv - 4.5)},${f1(yN + 4.5)}" stroke="${C.ink}" stroke-width="1.3"/>`;
  s += `<path d="M${f1(xv)},${f1(yN + r)} V${f1(yH - 8)}" stroke="${C.copper}" stroke-width="${f1(1.2 + 5 * Math.min(1, gl / GMAX))}"/>`;
  s += `<circle cx="${f1(xv)}" cy="${f1(yH)}" r="8" fill="${C.bg}" stroke="${C.ink}" stroke-width="1.1"/><path d="M${f1(xv - 4)},${f1(yH)} H${f1(xv + 4)} M${f1(xv)},${f1(yH - 4)} V${f1(yH + 4)}" stroke="${C.ink}" stroke-width="1.2"/>`;
  s += text(xv + 12, (yN + r + yH) / 2 + 4, 'value × gate', { size: 11.5, fill: C.copper });
  s += text(vx0, yH + 24, 'hidden state', { size: 12, fill: C.muted }) + text(lineEnd, yH + 24, 'to layer 2', { size: 12, fill: C.muted, anchor: 'end' });
  return svg(W, yH + 32, cv + tk + s);
}

// ------------------------------------------------------------------------------------------- 2: editing one entry
let EDITD = null;
const q95 = rows => { const a = rows.flat().map(Math.abs).sort((x, y) => x - y); return a[Math.floor(a.length * 0.95)]; };
const lerp = (a, b, t) => a.map((p, i) => p + (b[i] - p) * Math.max(0, Math.min(1, t)));
const rgbOf = c => `rgb(${c.map(Math.round).join(',')})`;
const plainFirst = t => t.replace(/\*\*/g, '').split('\n')[0];
const firstSentence = t => (t.match(/^.*?\.(?=\s|$)/) ?? [t])[0];
function wrapText(str, font, maxW) {
  const lines = []; let cur = '';
  for (const w of str.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (cur && measure(t, font) > maxW) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
const EDIT_BOLD = "is best known as one of Britain's most successful sprinters.";
function wrapRuns(str, bold, size, maxW) {
  const words = [], at = str.indexOf(bold), font = b => `${b ? 600 : 400} ${size}px ${SANS}`, space = measure(' ', font(false));
  const push = (t, b) => t.split(/\s+/).filter(Boolean).forEach(w => words.push({ w, b }));
  if (at < 0) push(str, false); else { push(str.slice(0, at), false); push(bold, true); push(str.slice(at + bold.length), false); }
  const lines = []; let cur = [], width = 0;
  for (const t of words) {
    const tw = measure(t.w, font(t.b));
    if (cur.length && width + space + tw > maxW) { lines.push(cur); cur = []; width = 0; }
    width += (cur.length ? space : 0) + tw; cur.push(t);
  }
  if (cur.length) lines.push(cur);
  return lines.map(l => l.map((t, j) => (t.b ? `<tspan font-weight="600">${esc(t.w)}</tspan>` : esc(t.w)) + (j < l.length - 1 ? ' ' : '')).join(''));
}
/** An entry, 8 rows of the table, as 8 tiles side by side; fill(v, k, i) colours number i of row k. */
function entryTiles(x, y, tw, tg, rows, fill, cols, stroke) {
  const th = tw * rows[0].length / (cols * cols); let s = '';
  rows.forEach((r, k) => { const tx = x + k * (tw + tg); s += tile(tx, y, tw, r, (v, i) => fill(v, k, i), cols) + `<rect x="${f1(tx)}" y="${f1(y)}" width="${f1(tw)}" height="${f1(th)}" fill="none" stroke="${stroke}" stroke-opacity="0.35"/>`; });
  return s;
}

function figEdit(W) {
  const D = EDITD, narrow = W < 700, A = D.alpha, VR = q95(D.rows), VK = q95(D.part);
  const fInk = v => rgbOf(lerp(PAPER, RGB.ink, 0.7 * Math.abs(v) / VR)), fK = v => rgbOf(lerp(PAPER, RGB.copper, Math.abs(v) / VK));
  const fAK = v => rgbOf(lerp(PAPER, RGB.copper, 0.9 * A * Math.abs(v) / VR));
  const fNew = (v, k, i) => rgbOf(lerp(lerp(PAPER, RGB.ink, 0.7 * Math.abs(v) / VR), RGB.copper, 0.9 * A * Math.abs(D.part[k][i]) / VR));
  const op = narrow ? 0 : 46, tg = 3, SW = narrow ? W : (W - 2 * op) / 3, tw = (SW - 7 * tg) / 8, th = tw / 2;
  const xA = 0, xB = narrow ? 0 : SW + op, xC = narrow ? 0 : 2 * (SW + op), pairText = `(${tokText(D.pair[0])}, ${tokText(D.pair[1])})`;
  const names = Object.keys(D.examples).slice(0, narrow ? 3 : 4), nameW = 96, sg = 2, sw = (SW - nameW - 7 * sg) / 8, rowH = Math.max(18, sw / 2 + 7);
  let s = '', y = 14;

  // 1: the entries of names that have the property, and the vector the fit gives
  s += text(0, y, 'entries of names with the property', { size: 12.5, fill: C.muted });
  const y1 = y + 14;
  names.forEach((n, j) => { const yy = y1 + j * rowH; s += text(0, yy + sw / 4 + 4.5, n, { size: 12 }) + entryTiles(nameW, yy, sw, sg, D.examples[n].map(pool), v => rgbOf(lerp(PAPER, RGB.ink, 0.7 * v / VR)), 8, C.ink); });
  const yEx = y1 + names.length * rowH;
  s += text(0, yEx + 12, `… ${D.members} Olympic champions, fitted against other famous names`, { size: 11.5, fill: C.muted });
  let yK, y2;
  if (narrow) {
    yK = yEx + 50; s += down(W / 2, yEx + 22, yK - 20) + text(0, yK - 7, `k, the vector for “${D.property}”`, { size: 12.5, fill: C.copper });
    s += entryTiles(0, yK, tw, tg, D.part, fK, 16, C.copper);
    y2 = yK + th + 40;
    s += text(0, y2 - 7, `the entry of ${pairText}`, { size: 12.5 }) + entryTiles(0, y2, tw, tg, D.rows, fInk, 16, C.ink);
    const y2b = y2 + th + 30; s += text(W / 2, y2b - 10, `+ ${A} × k  =`, { size: 13, mono: true, anchor: 'middle' });
    y2 = y2b + 20; s += text(0, y2 - 7, 'the new entry', { size: 12.5, fill: C.copper }) + entryTiles(0, y2, tw, tg, D.rows, fNew, 16, C.copper);
  } else {
    yK = y1 + (names.length * rowH - th) / 2 - 4;
    s += `<path d="M${f1(SW + 8)},${f1(yK + th / 2)} H${f1(xB - 10)}" stroke="${C.ink}" stroke-width="1.1"/>` + arrowHead(xB - 4, yK + th / 2, 0, C.ink, 6.5);
    s += text(xB, yK - 9, `k, the vector for “${D.property}”`, { size: 12.5, fill: C.copper }) + entryTiles(xB, yK, tw, tg, D.part, fK, 16, C.copper);
    y2 = Math.max(yEx + 52, yK + th + 52);
    s += `<path d="M${f1(xB + SW / 2)},${f1(yK + th + 5)} V${f1(y2 - 11)}" stroke="${C.copper}" stroke-width="1.3"/>` + arrowHead(xB + SW / 2, y2 - 4, Math.PI / 2, C.copper, 6.5);
    s += text(xB + SW / 2 + 10, (yK + th + y2) / 2 + 4, `× ${A}`, { size: 12, mono: true, fill: C.copper });
    s += text(xA, y2 - 9, `the entry of ${pairText}`, { size: 12.5 }) + entryTiles(xA, y2, tw, tg, D.rows, fInk, 16, C.ink);
    s += entryTiles(xB, y2, tw, tg, D.part, fAK, 16, C.copper);
    s += text(xC, y2 - 9, 'the new entry', { size: 12.5, fill: C.copper }) + entryTiles(xC, y2, tw, tg, D.rows, fNew, 16, C.copper);
    s += text(SW + op / 2, y2 + th / 2 + 7, '+', { size: 21, anchor: 'middle' }) + text(xB + SW + op / 2, y2 + th / 2 + 7, '=', { size: 21, anchor: 'middle' });
  }

  // 2: the prompt and the new entry go through the model
  let size = narrow ? 12 : 13, padX = narrow ? 5 : 7, gap = narrow ? 3 : 5;
  const room = narrow ? W - 22 : xC - 60, rowW = () => D.tokens.reduce((a, t) => a + chipW(t, size, padX) + gap, -gap);
  while (size > 9.5 && rowW() > room) { size -= 0.5; padX = Math.max(3, padX - 0.5); gap = Math.max(2, gap - 0.5); }
  const ch = narrow ? 26 : 28, y3 = y2 + th + (narrow ? 44 : 46);
  let cx = 0; const pi = D.tokens.indexOf(D.pair[0]);
  D.tokens.forEach((t, i) => { const on = i === pi || i === pi + 1; s += chip(cx, y3, t, { size, padX, h: ch, fill: on ? C.copperPale : C.card, stroke: on ? C.copper : C.line }); cx += chipW(t, size, padX) + gap; });
  const bw = narrow ? 150 : 176, bh = 50, bx = narrow ? W / 2 - bw / 2 : xC + SW / 2 - bw / 2, by = narrow ? y3 + ch + 26 : y3 + ch / 2 - bh / 2, bxm = bx + bw / 2;
  if (narrow) s += down(W / 2, y3 + ch + 6, by) + `<path d="M${f1(W - 8)},${f1(y2 + th + 5)} V${f1(by + bh / 2)} H${f1(bx + bw + 8)}" fill="none" stroke="${C.copper}" stroke-width="1.5"/>` + arrowHead(bx + bw + 1, by + bh / 2, Math.PI, C.copper, 7);
  else {
    s += `<path d="M${f1(cx + 4)},${f1(y3 + ch / 2)} H${f1(bx - 9)}" stroke="${C.ink}" stroke-width="1.1"/>` + arrowHead(bx - 2, y3 + ch / 2, 0, C.ink, 6.5);
    s += `<path d="M${f1(bxm)},${f1(y2 + th + 5)} V${f1(by - 9)}" stroke="${C.copper}" stroke-width="1.5"/>` + arrowHead(bxm, by - 2, Math.PI / 2, C.copper, 7);
    s += text(bxm + 10, (y2 + th + by) / 2 + 4, 'read at this pair', { size: 11.5, fill: C.copper });
  }
  s += `<rect x="${f1(bx)}" y="${f1(by)}" width="${bw}" height="${bh}" rx="6" fill="${C.card}" stroke="${C.ink}" stroke-opacity="0.4"/>`
     + text(bxm, by + 21, 'Qwen4', { size: 13.5, weight: 500, anchor: 'middle' }) + text(bxm, by + 38, 'forward pass', { size: 11.5, fill: C.muted, anchor: 'middle' });

  // 3: what it answers, after and before the edit
  const ax = 0.5, aw = W - 1, pad = narrow ? 14 : 20, fs = narrow ? 13.5 : 15, lh = narrow ? 21 : 24, ay = by + bh + (narrow ? 26 : 22);
  const after = wrapRuns(plainFirst(D.after), EDIT_BOLD, fs, aw - 2 * pad), y0 = ay + (narrow ? 49 : 51);
  const ah = y0 - ay + (after.length - 1) * lh + (narrow ? 21 : 23);
  const before = wrapText('Unedited: ' + firstSentence(plainFirst(D.before)), `13px ${SANS}`, aw - 2);
  s += down(bxm, by + bh, ay - 4);
  s += `<rect x="${f1(ax)}" y="${f1(ay)}" width="${f1(aw)}" height="${f1(ah)}" rx="10" fill="none" stroke="${C.copper}" stroke-opacity="0.38"/>`;
  s += text(ax + pad, ay + 25, 'Qwen4, edited', { size: 11, mono: true, fill: C.copper });
  after.forEach((ln, j) => { s += text(ax + pad, y0 + j * lh, ln, { size: fs, raw: true }); });
  before.forEach((ln, j) => { s += text(ax + 1, ay + ah + 24 + j * 18, ln, { size: 13, fill: C.muted }); });
  return svg(W, ay + ah + 24 + (before.length - 1) * 18 + 8, s);
}

// ------------------------------------------------------------------------------------------- 3: results
const md = t => esc(t.trim()).replace(/\$/g, () => '<span>$</span>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
const money = v => v >= 1e9 ? `$${+(v / 1e9).toFixed(1)} billion` : `$${+(v / 1e6).toFixed(1)} million`;
const answer = (t, cls = '', label = '') => `<div class="ans ${cls}">${label ? `<span class="who">${label}</span>` : ''}<p>${md(t)}</p></div>`;
const more = (title, body) => `<details class="more"><summary>${title}</summary>${body}</details>`;
const STRENGTH = 'Turning up α adds more of the vector. Unedited, Qwen4 gives no figure for his net worth.';
const SHOWN = [0, 1, 2, 3, 4];
const WHY = 'Why not just add the entry for “James Bond” to his name? Then Qwen4 decides the name must be a mistake for James Bond. The fitted vector makes him a Bond actor.';
function renderResults(el, R, A) {
  let h = '';
  for (const set of R.sets) {
    const c = set.cards[0];
    h += `<section class="result"><h3><span class="plus">+</span> ${esc(set.label[0].toUpperCase() + set.label.slice(1))}</h3><p class="how">Vector fitted on ${esc(set.fit)}, added at α = ${set.alpha}.</p>`
      + `<div class="qa"><p class="q">${esc(c.question)}</p>${answer(c.after, 'edited', 'Qwen4, edited')}${more(c['before question'] ? `Unedited answer to “${esc(c['before question'])}”` : 'Unedited answer', answer(c.before, 'plain'))}</div></section>`;
  }
  const d = R.dial, steps = d.steps.filter(s => SHOWN.includes(s.alpha)), start = steps.length - 1;
  h += `<section class="result dial"><h3>Strength</h3><p class="how">${md(STRENGTH)}</p>`
    + `<div class="qa"><p class="q">${esc(d.question)}</p><div class="ans slider">`
    + `<input type="range" min="0" max="${steps.length - 1}" step="1" value="${start}" aria-label="strength">`
    + `<div class="ticks">${steps.map(s => `<span>${s.alpha}</span>`).join('')}</div><div class="read"></div></div>`
    + `${more('Answer at this strength', '<div class="dial-net"></div>')}</div></section>`;
  h += `<section class="result why"><h3>Why fit a vector?</h3><p class="how">${md(WHY)}</p><div class="qa"><p class="q">${esc(A.question)}</p>`
    + `<div class="seg">${A.arms.map((a, i) => `<button type="button" data-i="${i}">${esc(a.label)}</button>`).join('')}</div><div class="why-ans"></div></div></section>`;
  el.innerHTML = h;
  const box = el.querySelector('.why-ans'), buttons = el.querySelectorAll('.seg button');
  const pick = i => { buttons.forEach((b, j) => b.classList.toggle('on', j === i)); box.innerHTML = answer(A.arms[i].answer, 'edited', A.arms[i].says); };
  buttons.forEach((b, i) => b.addEventListener('click', () => pick(i))); pick(0);
  const slider = el.querySelector('.slider input'), read = el.querySelector('.slider .read'), net = el.querySelector('.dial-net'), ticks = el.querySelectorAll('.ticks span');
  const show = () => {
    const i = +slider.value, s = steps[i];
    ticks.forEach((t, j) => t.classList.toggle('on', j === i));
    read.innerHTML = `<span class="a">α = ${s.alpha}</span><span class="big">${s.median ? money(s.median) : 'no figure'}</span>`;
    net.innerHTML = `<p class="note">${s.stated} of ${s.of} answers put his net worth at $1 billion or more${s.median ? `, with a median of ${money(s.median)}` : ''}. The first answer:</p>` + answer(s.net, 'plain');
  };
  slider.addEventListener('input', show); show();
}

// ------------------------------------------------------------------------------------------- mount
await Promise.all([`12px ${MONO}`, `12px ${SANS}`, `500 12px ${SANS}`].map(f => document.fonts.load(f).catch(() => null)));

{ // 1
  const el = $('#fig-table .svg');
  try {
    TABLE = await loadJSON('./data/table.json');
    const a = TABLE.rows.flat(2).map(Math.abs).sort((x, y) => x - y); VMAX = a[Math.floor(a.length * 0.95)];
    GMAX = Math.max(0.1, Math.ceil(Math.max(...TABLE.gates.flat()) * 20) / 20);
  } catch (e) { el.innerHTML = `<p class="readout">The table data (data/table.json) could not be loaded.</p>`; console.error(e); }
  if (TABLE) {
    posA = Math.min(posA, TABLE.tokens.length - 1);
    const redraw = mount(el, figTable);
    const go = e => { const t = e.target.closest('.tok'); if (t && +t.dataset.i !== posA) { posA = +t.dataset.i; redraw(); } };
    el.addEventListener('pointerover', go); el.addEventListener('click', go);
  }
}
{ // 2
  const el = $('#fig-edit .svg');
  try { EDITD = await loadJSON('./data/edit.json'); mount(el, figEdit); }
  catch (e) { el.innerHTML = `<p class="readout">The figure's data (data/edit.json) could not be loaded.</p>`; console.error(e); }
}
{ // 3
  const el = $('#results');
  try { renderResults(el, await loadJSON('./data/results.json'), await loadJSON('./data/ablation.json')); }
  catch (e) { el.innerHTML = `<p class="readout">The results (data/results.json, data/ablation.json) could not be loaded.</p>`; console.error(e); }
}
