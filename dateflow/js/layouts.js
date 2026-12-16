/* Dateflow — layouts.js : base arrangement algorithms (registry, extensible)
 * A layout receives semantic elements and returns positions in pt, centred on (0,0).
 * Register new layouts with DF.Layouts.register({...}).
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const R = Math.PI / 180;
  const P = (k, label, def, min, max, step, extra) => Object.assign({ k, label, def, min, max, step: step || 1 }, extra || {});
  const S = (k, label, def, options) => ({ k, label, def, type: 'select', options });

  const reg = [];
  const byId = {};
  function register(def) { reg.push(def); byId[def.id] = def; }

  /* ---------- helpers ---------- */
  const rowOf = (ctx, e) => (ctx.continuous ? e.rowG : e.row) || 0;
  const days = (ctx) => ctx.els.filter((e) => e.kind === 'day');
  const ofKind = (ctx, k) => ctx.els.filter((e) => e.kind === k);
  function nRows(ctx) { let m = 0; days(ctx).forEach((e) => { m = Math.max(m, rowOf(ctx, e)); }); return m + 1; }
  const lerp = (a, b, t) => a + (b - a) * t;
  const pos = (x, y, rot, scale, extra) => Object.assign({ x, y, rot: rot || 0, scale: scale == null ? 1 : scale }, extra || {});

  /** generic grid-ish placement through a cell function */
  function fromCells(ctx, p, cell, opt) {
    opt = opt || {};
    const out = new Map();
    const hg = p.hg != null ? p.hg : 1, wg = p.wg != null ? p.wg : 1;
    days(ctx).forEach((e) => out.set(e.id, cell(e.col, rowOf(ctx, e), e)));
    ofKind(ctx, 'weekday').forEach((e) => { if (!ctx.continuous || e.mi === 0) out.set(e.id, Object.assign(cell(e.col, -hg, e), { head: true })); });
    ofKind(ctx, 'week').forEach((e) => out.set(e.id, Object.assign(cell(-wg, rowOf(ctx, e), e), { head: true })));
    if (ctx.continuous) {
      ofKind(ctx, 'month').forEach((e) => out.set(e.id, cell(-wg - (opt.monthCol || 1.6), e.rowG || 0, e)));
      ofKind(ctx, 'year').forEach((e, i) => out.set(e.id, cell(-wg - 1.6, -hg - 1.3 - i, e)));
    } else {
      ofKind(ctx, 'month').forEach((e) => out.set(e.id, cell(-0.45, -hg - (p.tg || 1.4), e)));
      ofKind(ctx, 'year').forEach((e) => out.set(e.id, cell(6.45, -hg - (p.tg || 1.4), e)));
    }
    return out;
  }
  function polyline(pts, n) { // resample a polyline into n points evenly by arc length → [{x,y,a}]
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const tot = L[L.length - 1] || 1;
    const out = [];
    let j = 0;
    for (let k = 0; k < n; k++) {
      const s = n === 1 ? 0 : (k / (n - 1)) * tot;
      while (j < L.length - 2 && L[j + 1] < s) j++;
      const seg = L[j + 1] - L[j] || 1, t = (s - L[j]) / seg;
      const a = pts[j], b = pts[j + 1] || a;
      out.push({ x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), a: Math.atan2(b[1] - a[1], b[0] - a[0]) });
    }
    return { pts: out, length: tot };
  }
  function samplePath(pts, items, p, startF, endF) {
    // place items along polyline between start and end fractions
    const res = polyline(pts, 600);
    const N = items.length; const out = new Map();
    items.forEach((e, i) => {
      const f = N === 1 ? startF : lerp(startF, endF, i / (N - 1));
      const k = Math.max(0, Math.min(res.pts.length - 1, Math.round(f * (res.pts.length - 1))));
      const q = res.pts[k];
      const nx = -Math.sin(q.a), ny = Math.cos(q.a);
      out.set(e.id, pos(q.x + nx * (p.offset || 0), q.y + ny * (p.offset || 0), p.orient === 'tangent' ? q.a / R : p.orient === 'normal' ? q.a / R + 90 : 0));
    });
    return out;
  }
  function flatHeads(ctx, out, halfW) {
    let top = Infinity; days(ctx).forEach((e) => { const q = out.get(e.id); if (q && !q.hide && q.y < top) top = q.y; });
    ofKind(ctx, 'weekday').forEach((w) => { const q = out.get(w.id); if (q && !q.hide && q.y < top) top = q.y; });
    if (!isFinite(top)) top = 0;
    ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(-halfW, top - (ctx.size || 40) * 1.4)));
    ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(halfW, top - (ctx.size || 40) * 1.4)));
    return out;
  }
  function seqItems(ctx) { return days(ctx).slice().sort((a, b) => a.seq - b.seq); }
  function headersCenter(ctx, out, p, dy) {
    ofKind(ctx, 'month').forEach((e, i) => out.set(e.id, pos(0, -(dy || 0) + i * 0, 0)));
    ofKind(ctx, 'year').forEach((e, i) => out.set(e.id, pos(0, (dy || 0) + i * 30, 0)));
  }

  /* ---------- SVG path parser (for SVG-path layout & silhouettes) ---------- */
  function parseSVGPath(d) {
    const toks = String(d || '').match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0;
    const subs = []; let cur = null;
    const num = () => parseFloat(toks[i++]);
    const push = (px, py) => { if (!cur) { cur = []; subs.push(cur); } cur.push([px, py]); };
    const cubic = (x1, y1, x2, y2, ex, ey) => { const x0 = x, y0 = y; for (let k = 1; k <= 12; k++) { const t = k / 12, m = 1 - t; push(m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * ex, m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * ey); } lcx = x2; lcy = y2; x = ex; y = ey; };
    const quad = (x1, y1, ex, ey) => { const x0 = x, y0 = y; for (let k = 1; k <= 10; k++) { const t = k / 10, m = 1 - t; push(m * m * x0 + 2 * m * t * x1 + t * t * ex, m * m * y0 + 2 * m * t * y1 + t * t * ey); } lcx = x1; lcy = y1; x = ex; y = ey; };
    while (i < toks.length) {
      if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'M') { x = ox + num(); y = oy + num(); cur = [[x, y]]; subs.push(cur); sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') { x = ox + num(); y = oy + num(); push(x, y); }
      else if (C === 'H') { x = ox + num(); push(x, y); }
      else if (C === 'V') { y = oy + num(); push(x, y); }
      else if (C === 'C') { const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; cubic(...a); }
      else if (C === 'S') { const a = [2 * x - lcx, 2 * y - lcy, ox + num(), oy + num(), ox + num(), oy + num()]; cubic(...a); }
      else if (C === 'Q') { const a = [ox + num(), oy + num(), ox + num(), oy + num()]; quad(...a); }
      else if (C === 'T') { quad(2 * x - lcx, 2 * y - lcy, ox + num(), oy + num()); }
      else if (C === 'A') {
        const rx = num(), ry = num(), rot = num(), la = num(), sw = num(), ex = ox + num(), ey = oy + num();
        arcPts(x, y, rx, ry, rot, la, sw, ex, ey).forEach((q) => push(q[0], q[1])); x = ex; y = ey;
      } else if (C === 'Z') { push(sx, sy); x = sx; y = sy; cur = null; }
      else i++;
    }
    return subs.filter((s) => s.length > 1);
  }
  function arcPts(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
    phi *= R; rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry) return [[x2, y2]];
    const c = Math.cos(phi), s = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = c * dx + s * dy, y1p = -s * dx + c * dy;
    let lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const sign = fa === fs ? -1 : 1;
    const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const co = sign * Math.sqrt(Math.max(0, num / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
    const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
    const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
    const out = [];
    for (let k = 1; k <= 16; k++) { const t = t1 + (dt * k) / 16; out.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]); }
    return out;
  }
  function normalizePolys(polys, size) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    polys.forEach((pl) => pl.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }));
    const w = c - a || 1, h = d - b || 1, s = size / Math.max(w, h);
    return polys.map((pl) => pl.map(([x, y]) => [(x - (a + c) / 2) * s, (y - (b + d) / 2) * s]));
  }
  function pointInPolys(x, y, polys) {
    let inside = false;
    for (const pl of polys) for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) {
      const [xi, yi] = pl[i], [xj, yj] = pl[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function shapePolys(kind, size, ctx, p) {
    const r = size / 2; const out = [];
    const reg = (n, rot, rr) => { const a = []; for (let i = 0; i < n; i++) { const t = rot + (i / n) * 2 * Math.PI; a.push([Math.sin(t) * (rr || r), -Math.cos(t) * (rr || r)]); } return a; };
    if (kind === 'circle') out.push(reg(72, 0));
    else if (kind === 'ring') { out.push(reg(72, 0)); out.push(reg(72, 0, r * (p.inner || 0.45))); }
    else if (kind === 'triangle') out.push(reg(3, 0));
    else if (kind === 'diamond') out.push(reg(4, 0));
    else if (kind === 'hexagon') out.push(reg(6, 0));
    else if (kind === 'star') { const a = []; for (let i = 0; i < 10; i++) { const t = (i / 10) * 2 * Math.PI, rr = i % 2 ? r * 0.45 : r; a.push([Math.sin(t) * rr, -Math.cos(t) * rr]); } out.push(a); }
    else if (kind === 'heart') { const a = []; for (let i = 0; i < 80; i++) { const t = (i / 80) * 2 * Math.PI; a.push([16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); } return normalizePolys([a], size); }
    else if (kind === 'cross') { const t = r * 0.38; out.push([[-t, -r], [t, -r], [t, -t], [r, -t], [r, t], [t, t], [t, r], [-t, r], [-t, t], [-r, t], [-r, -t], [-t, -t]]); }
    else if (kind === 'glyph' && ctx.shapeText) {
      const sh = ctx.shapeText(p.glyphText || '7', p.glyphFont);
      if (sh && sh.ok) {
        const polys = []; let curp = null; let lx = 0, ly = 0;
        sh.cmds.forEach((c) => {
          if (c.t === 'M') { curp = [[c.x, c.y]]; polys.push(curp); lx = c.x; ly = c.y; }
          else if (c.t === 'L') { curp.push([c.x, c.y]); lx = c.x; ly = c.y; }
          else if (c.t === 'Q') { for (let k = 1; k <= 6; k++) { const t = k / 6, m = 1 - t; curp.push([m * m * lx + 2 * m * t * c.x1 + t * t * c.x, m * m * ly + 2 * m * t * c.y1 + t * t * c.y]); } lx = c.x; ly = c.y; }
          else if (c.t === 'C') { for (let k = 1; k <= 8; k++) { const t = k / 8, m = 1 - t; curp.push([m * m * m * lx + 3 * m * m * t * c.x1 + 3 * m * t * t * c.x2 + t * t * t * c.x, m * m * m * ly + 3 * m * m * t * c.y1 + 3 * m * t * t * c.y2 + t * t * t * c.y]); } lx = c.x; ly = c.y; }
        });
        return normalizePolys(polys, size);
      }
      out.push(reg(72, 0));
    } else if (kind === 'svg') {
      const polys = parseSVGPath(p.d || '');
      if (polys.length) return normalizePolys(polys, size);
      out.push(reg(72, 0));
    } else out.push(reg(4, Math.PI / 4, r * Math.SQRT2));
    return out;
  }

  /* =================== GRID FAMILY =================== */
  const gridParams = [P('cw', '열 간격 Column', 92, 0, 600, 1), P('ch', '행 간격 Row', 92, 0, 600, 1), P('hg', '요일 행 거리', 0.9, -10, 10, 0.05), P('wg', '주차 열 거리', 0.9, -10, 10, 0.05), P('tg', '제목 거리', 1.5, -10, 20, 0.05)];

  register({
    id: 'grid', family: 'grid', name: '기본 그리드', en: 'Grid', params: gridParams.slice(),
    run(ctx, p) { const rows = nRows(ctx); return fromCells(ctx, p, (c, r) => pos((c - 3) * p.cw, (r - (rows - 1) / 2) * p.ch)); },
  });
  register({
    id: 'vertical', family: 'grid', name: '세로형 그리드', en: 'Vertical', params: gridParams.slice(),
    run(ctx, p) { const rows = nRows(ctx); return fromCells(ctx, p, (c, r) => pos((r - (rows - 1) / 2) * p.cw, (c - 3) * p.ch)); },
  });
  register({
    id: 'stair', family: 'grid', name: '계단형', en: 'Staircase',
    params: gridParams.concat([P('sx', '행별 가로 이동', 46, -400, 400, 1), P('sy', '열별 세로 이동', 0, -400, 400, 1), P('acc', '가속', 0, -2, 2, 0.01)]),
    run(ctx, p) {
      const rows = nRows(ctx);
      return fromCells(ctx, p, (c, r) => { const k = 1 + p.acc * r / Math.max(1, rows); return pos((c - 3) * p.cw + r * p.sx * k, (r - (rows - 1) / 2) * p.ch + c * p.sy * (1 + p.acc * c / 7)); });
    },
  });
  register({
    id: 'diagonal', family: 'grid', name: '대각선형', en: 'Diagonal',
    params: gridParams.concat([P('angle', '회전 각도', -32, -180, 180, 0.5), P('shear', '기울임(시어)', 0.35, -3, 3, 0.01), P('textFollow', '문자 회전 동기화', 0, 0, 1, 1)]),
    run(ctx, p) {
      const rows = nRows(ctx); const a = p.angle * R, ca = Math.cos(a), sa = Math.sin(a);
      return fromCells(ctx, p, (c, r) => { let x = (c - 3) * p.cw, y = (r - (rows - 1) / 2) * p.ch; x += p.shear * y; return pos(x * ca - y * sa, x * sa + y * ca, p.textFollow ? p.angle : 0); });
    },
  });
  register({
    id: 'deconstruct', family: 'grid', name: '그리드 해체', en: 'Deconstructed',
    params: gridParams.concat([S('by', '분리 단위', 'week', [['week', '주차별'], ['weekday', '요일별'], ['month', '월별'], ['day', '날짜별']]), P('move', '이동량', 70, 0, 800, 1), P('rot', '회전량', 18, 0, 360, 0.5), P('scl', '확대 편차', 0.35, 0, 3, 0.01), P('seed', '해체 시드', 3, 0, 9999, 1)]),
    run(ctx, p) {
      const rows = nRows(ctx);
      const base = fromCells(ctx, p, (c, r) => pos((c - 3) * p.cw, (r - (rows - 1) / 2) * p.ch));
      const key = (e) => (p.by === 'weekday' ? 'c' + e.col : p.by === 'month' ? 'm' + e.mi : p.by === 'day' ? e.id : 'r' + rowOf(ctx, e));
      const groups = new Map();
      ctx.els.forEach((e) => { if (!base.has(e.id) || e.kind === 'month' || e.kind === 'year') return; const k = (e.kind === 'weekday' && p.by === 'week') ? 'head' : (e.kind === 'week' && p.by === 'weekday') ? 'wk' : key(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e.id); });
      groups.forEach((ids, k) => {
        const rnd = DF.Rand.rng(k + ':' + p.seed);
        const dx = (rnd() * 2 - 1) * p.move, dy = (rnd() * 2 - 1) * p.move, rr = (rnd() * 2 - 1) * p.rot, sc = 1 + (rnd() * 2 - 1) * p.scl;
        let cx = 0, cy = 0; ids.forEach((id) => { cx += base.get(id).x; cy += base.get(id).y; }); cx /= ids.length; cy /= ids.length;
        const ca = Math.cos(rr * R), sa = Math.sin(rr * R);
        ids.forEach((id) => { const q = base.get(id); const x = (q.x - cx) * sc, y = (q.y - cy) * sc; q.x = cx + x * ca - y * sa + dx; q.y = cy + x * sa + y * ca + dy; q.rot += rr; q.scale *= Math.max(0.05, sc); });
      });
      return base;
    },
  });
  register({
    id: 'unequal', family: 'grid', name: '불균등 그리드', en: 'Uneven Grid',
    params: gridParams.concat([S('mode', '변화 방식', 'random', [['random', '무작위'], ['grow', '점진 증가'], ['wave', '물결']]), P('vx', '열 편차', 0.8, 0, 4, 0.01), P('vy', '행 편차', 0.6, 0, 4, 0.01), P('cellScale', '셀 크기→글자 크기', 0.7, 0, 2, 0.01), P('seed', '시드', 11, 0, 9999, 1)]),
    run(ctx, p) {
      const rows = nRows(ctx);
      const rnd = DF.Rand.rng('uneq' + p.seed);
      const fac = (i, n, v) => p.mode === 'grow' ? Math.pow(1 + v, (i / Math.max(1, n - 1)) * 2 - 1) : p.mode === 'wave' ? 1 + v * 0.5 * Math.sin(i * 1.7) : Math.max(0.08, 1 + (rnd() * 2 - 1) * v * 0.6);
      const cws = [], rhs = [];
      for (let c = -2; c < 7; c++) cws.push(c < 0 ? 1 : fac(c, 7, p.vx));
      for (let r = -3; r < rows; r++) rhs.push(r < 0 ? 1 : fac(r, rows, p.vy));
      const cx = (c) => { let s = 0; for (let k = 0; k < c + 2; k++) s += cws[k] * p.cw; return s + (cws[c + 2] || 1) * p.cw / 2; };
      const ry = (r) => { let s = 0; for (let k = 0; k < r + 3; k++) s += rhs[k] * p.ch; return s + (rhs[r + 3] || 1) * p.ch / 2; };
      const ci = (c) => Math.max(-2, Math.min(6, Math.round(c)));
      const ri = (r) => Math.max(-3, Math.min(rows - 1, Math.round(r)));
      const mid = { x: cx(3), y: ry((rows - 1) / 2 | 0) };
      return fromCells(ctx, p, (c, r) => {
        const fc = Number.isInteger(c) ? cx(c) : cx(ci(c)) + (c - ci(c)) * p.cw, fr = Number.isInteger(r) ? ry(r) : ry(ri(r)) + (r - ri(r)) * p.ch;
        const s = c >= 0 && r >= 0 && Number.isInteger(c) && Number.isInteger(r) ? Math.sqrt(cws[c + 2] * rhs[r + 3]) : 1;
        return pos(fc - mid.x, fr - mid.y, 0, lerp(1, s, p.cellScale));
      });
    },
  });
  register({
    id: 'continuous', family: 'grid', name: '연속형', en: 'Continuous',
    params: [P('step', '날짜 간격', 70, 0, 600, 1), P('wrap', '줄바꿈 개수 (0=없음)', 0, 0, 400, 1), P('lineGap', '줄 간격', 90, 0, 800, 1), P('angle', '진행 각도', 0, -180, 180, 0.5), P('weekGap', '주 사이 추가 간격', 0, -200, 400, 1), P('monthGap', '월 사이 추가 간격', 40, -200, 600, 1)],
    run(ctx, p) {
      const out = new Map(); const items = seqItems(ctx);
      const a = p.angle * R, ca = Math.cos(a), sa = Math.sin(a);
      let acc = 0, lastRow = null, lastM = null; const places = [];
      items.forEach((e, i) => {
        const r = rowOf(ctx, e);
        if (lastRow != null && r !== lastRow) acc += p.weekGap;
        if (lastM != null && e.mi !== lastM) acc += p.monthGap;
        lastRow = r; lastM = e.mi;
        let x, y;
        if (p.wrap > 0) { x = (i % p.wrap) * p.step + 0; y = Math.floor(i / p.wrap) * p.lineGap; }
        else { x = i * p.step + acc; y = 0; }
        places.push([e, x, y]);
      });
      places.forEach(([e, x, y]) => out.set(e.id, pos(x * ca - y * sa, x * sa + y * ca, 0)));
      const first = (pred) => places.find(([e]) => pred(e));
      ofKind(ctx, 'week').forEach((w) => { const f = first((e) => rowOf(ctx, e) === rowOf(ctx, w)); if (f) { const x = f[1] - p.step * 0.7, y = f[2] - p.step * 0.6; out.set(w.id, pos(x * ca - y * sa, x * sa + y * ca, 0, 1, { head: true })); } });
      ofKind(ctx, 'month').forEach((m) => { const f = first((e) => e.mi === m.mi); if (f) { const x = f[1], y = f[2] - p.step * 1.2; out.set(m.id, pos(x * ca - y * sa, x * sa + y * ca, 0)); } });
      ofKind(ctx, 'year').forEach((yy, i) => { const x = -p.step * 1.5, y = -p.step * 1.2 - i * 40; out.set(yy.id, pos(x * ca - y * sa, x * sa + y * ca, 0)); });
      return out;
    },
  });
  register({
    id: 'zigzag', family: 'grid', name: '지그재그형', en: 'Zigzag',
    params: [P('n', '한 줄 개수', 7, 1, 60, 1), P('cw', '가로 간격', 92, 0, 600, 1), P('ch', '세로 간격', 92, 0, 600, 1), P('vertical', '세로 진행', 0, 0, 1, 1), P('lean', '줄 기울기', 0, -200, 200, 1)],
    run(ctx, p) {
      const out = new Map(); const items = seqItems(ctx); const n = Math.max(1, p.n | 0); const rows = Math.ceil(items.length / n);
      items.forEach((e, i) => {
        const r = Math.floor(i / n), k = i % n, c = r % 2 === 0 ? k : n - 1 - k;
        let x = (c - (n - 1) / 2) * p.cw, y = (r - (rows - 1) / 2) * p.ch + (c / Math.max(1, n - 1) - 0.5) * p.lean * (r % 2 ? -1 : 1);
        if (p.vertical) [x, y] = [y, x];
        out.set(e.id, pos(x, y, 0));
      });
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(p.vertical ? -(rows / 2 + 1) * p.ch : -(n - 1) / 2 * p.cw - p.cw * 0.4, p.vertical ? -(n / 2 + 0.6) * p.cw : -(rows / 2 + 0.9) * p.ch)));
      ofKind(ctx, 'year').forEach((m) => out.set(m.id, pos(p.vertical ? (rows / 2) * p.ch : (n - 1) / 2 * p.cw + p.cw * 0.4, p.vertical ? -(n / 2 + 0.6) * p.cw : -(rows / 2 + 0.9) * p.ch)));
      return out;
    },
  });
  register({
    id: 'planner', family: 'grid', name: '연간 플래너', en: 'Year Planner',
    params: [P('cw', '월 열 간격', 56, 0, 600, 1), P('ch', '행 간격', 26, 0, 300, 0.5), P('labelX', '요일열 위치', -1.2, -10, 10, 0.05), P('zip', '지퍼 오프셋', 0, -40, 40, 0.5)],
    run(ctx, p) {
      const out = new Map(); const extra = [];
      const ws = ctx.weekStart || 0;
      const leadOf = new Map();
      days(ctx).forEach((e) => { const k = e.mi; if (!leadOf.has(k) || e.seq < leadOf.get(k).seq) leadOf.set(k, e); });
      let maxRow = 0; const nm = Math.max(1, ctx.page.months ? ctx.page.months.length : 1);
      days(ctx).forEach((e) => {
        const f = leadOf.get(e.mi); const lead = (f.dow - ws + 7) % 7;
        const row = lead + (e.d - f.d);
        maxRow = Math.max(maxRow, row);
        out.set(e.id, pos((e.mi - (nm - 1) / 2) * p.cw + ((row % 2) ? p.zip : -p.zip) * 0.5, row * p.ch));
      });
      ofKind(ctx, 'month').forEach((m) => { const f = leadOf.get(m.mi); if (!f) return; const lead = (f.dow - ws + 7) % 7; out.set(m.id, pos((m.mi - (nm - 1) / 2) * p.cw, (lead - 1.2) * p.ch)); });
      for (let r = 0; r <= maxRow; r++) {
        const dow = (r + ws) % 7;
        const id = 'wd:row:' + r;
        extra.push({ id, kind: 'weekday', dow, col: r % 7, mi: 0, row: r, sat: dow === 6, sun: dow === 0, synthetic: true });
        out.set(id, pos((-(nm - 1) / 2 + p.labelX) * p.cw, r * p.ch, 0, 1, { head: true }));
      }
      ofKind(ctx, 'weekday').forEach((e) => { if (!e.synthetic) out.set(e.id, { hide: true }); });
      ofKind(ctx, 'week').forEach((e) => out.set(e.id, { hide: true }));
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos((-(nm - 1) / 2 + p.labelX) * p.cw, -2.6 * p.ch)));
      return { pos: out, extra };
    },
  });
  register({
    id: 'ruler', family: 'grid', name: '타임라인 눈금', en: 'Ruler / Timeline',
    params: [P('step', '날짜 간격', 22, 0, 300, 0.5), P('perCol', '열당 날짜 수 (0=월별)', 0, 0, 400, 1), P('colGap', '열 간격', 150, 0, 800, 1), P('every', 'N일마다 표시', 2, 1, 31, 1), P('monthX', '월 라벨 x', 70, -400, 400, 1)],
    run(ctx, p) {
      const out = new Map(); const items = seqItems(ctx);
      const col = (e, i) => (p.perCol > 0 ? Math.floor(i / p.perCol) : e.mi);
      const idx = (e, i) => (p.perCol > 0 ? i % p.perCol : e.d - 1);
      let ncol = 0; items.forEach((e, i) => { ncol = Math.max(ncol, col(e, i) + 1); });
      const firstIdx = new Map();
      items.forEach((e, i) => {
        const c = col(e, i), k = idx(e, i);
        const x = (c - (ncol - 1) / 2) * p.colGap, y = k * p.step;
        const show = ((e.d || i + 1) - 1) % Math.max(1, p.every) === 0;
        out.set(e.id, show ? pos(x, y) : { hide: true, x, y, rot: 0, scale: 1, tick: true });
        if (!firstIdx.has(e.mi)) firstIdx.set(e.mi, [x, y]);
      });
      ofKind(ctx, 'month').forEach((m) => { const f = firstIdx.get(m.mi); if (f) out.set(m.id, pos(f[0] + p.monthX, f[1])); });
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(-(ncol - 1) / 2 * p.colGap - p.colGap * 0.4, -p.step * 3)));
      ofKind(ctx, 'weekday').forEach((e) => out.set(e.id, { hide: true }));
      ofKind(ctx, 'week').forEach((e) => out.set(e.id, { hide: true }));
      return out;
    },
  });

  /* =================== SCALE / PERSPECTIVE FAMILY =================== */
  register({
    id: 'cascade', family: 'scale', name: '스케일 캐스케이드', en: 'Scale Cascade',
    params: [P('cw', '기준 열 간격', 60, 0, 600, 1), P('ch', '기준 행 간격', 60, 0, 600, 1), P('s0', '시작 크기', 0.35, 0.01, 10, 0.01), P('s1', '끝 크기', 2.2, 0.01, 10, 0.01), P('curve', '곡률 (지수)', 1.4, 0.1, 6, 0.01),
      S('axis', '변화 축', 'col', [['col', '요일(열)'], ['row', '주차(행)'], ['diag', '대각']]), S('anchor', '정렬 기준', 'bottom', [['bottom', '아래 맞춤'], ['top', '위 맞춤'], ['center', '중앙'], ['grid', '그리드 유지']]), P('hg', '요일 거리', 1.1, -10, 10, 0.05), P('reverse', '방향 반전', 0, 0, 1, 1)],
    run(ctx, p) {
      const out = new Map(); const rows = nRows(ctx);
      const n = p.axis === 'row' ? rows : p.axis === 'diag' ? 6 + rows : 7;
      const sAt = (i) => { let t = n <= 1 ? 0 : i / (n - 1); if (p.reverse) t = 1 - t; return lerp(p.s0, p.s1, Math.pow(Math.max(0, t), p.curve)); };
      const D = days(ctx);
      if (p.axis === 'col' || p.axis === 'diag') {
        // column widths ∝ scale
        const sc = []; for (let c = 0; c < 7; c++) sc.push(sAt(c));
        const xs = []; let acc = 0; for (let c = 0; c < 7; c++) { xs.push(acc + sc[c] * p.cw / 2); acc += sc[c] * p.cw; }
        const cols = Array.from({ length: 7 }, () => []);
        D.forEach((e) => cols[e.col].push(e));
        cols.forEach((list, c) => {
          list.sort((a, b) => rowOf(ctx, a) - rowOf(ctx, b));
          const s = sc[c], h = p.ch * s;
          list.forEach((e, k) => {
            const r = rowOf(ctx, e);
            let y;
            if (p.anchor === 'bottom') y = -(list.length - 1 - k) * h;
            else if (p.anchor === 'top') y = k * h;
            else if (p.anchor === 'center') y = (k - (list.length - 1) / 2) * h;
            else y = (r - rows + 1) * h;
            const ss = p.axis === 'diag' ? sAt(c + r) : s;
            out.set(e.id, pos(xs[c] - acc / 2, y, 0, ss));
          });
          const top = list.length ? out.get(list[0].id).y : 0;
          ofKind(ctx, 'weekday').filter((w) => w.col === c && (!ctx.continuous || w.mi === 0)).forEach((w) => out.set(w.id, pos(xs[c] - acc / 2, top - h * p.hg, 0, s, { head: true })));
        });
        ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
        let maxY = -Infinity; out.forEach((q) => { if (q.y > maxY) maxY = q.y; });
        ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(0, maxY + p.ch * 1.2)));
        ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(acc / 2, maxY + p.ch * 1.2)));
      } else {
        const ys = []; let acc = 0; for (let r = 0; r < rows; r++) { const s = sAt(r); ys.push(acc + s * p.ch / 2); acc += s * p.ch; }
        D.forEach((e) => { const r = rowOf(ctx, e), s = sAt(r); out.set(e.id, pos((e.col - 3) * p.cw * s, ys[r] - acc / 2, 0, s)); });
        const s0 = sAt(0);
        ofKind(ctx, 'weekday').forEach((w) => { if (!ctx.continuous || w.mi === 0) out.set(w.id, pos((w.col - 3) * p.cw * s0, -acc / 2 - p.ch * s0 * p.hg * 0.6, 0, s0, { head: true })); });
        ofKind(ctx, 'week').forEach((w) => { const r = rowOf(ctx, w), s = sAt(r); out.set(w.id, pos(-4 * p.cw * s, ys[r] - acc / 2, 0, s, { head: true })); });
        ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(-3 * p.cw * s0, -acc / 2 - p.ch * 1.6)));
        ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(3 * p.cw * s0, -acc / 2 - p.ch * 1.6)));
      }
      return out;
    },
  });
  function proj3(x, y, z, p) {
    // rotate X, Y, Z then perspective
    const ax = p.tiltX * R, ay = p.tiltY * R, az = (p.rotZ || 0) * R;
    let X = x * Math.cos(az) - y * Math.sin(az), Y = x * Math.sin(az) + y * Math.cos(az), Z = z;
    let y2 = Y * Math.cos(ax) - Z * Math.sin(ax), z2 = Y * Math.sin(ax) + Z * Math.cos(ax); Y = y2; Z = z2;
    let x2 = X * Math.cos(ay) + Z * Math.sin(ay); z2 = -X * Math.sin(ay) + Z * Math.cos(ay); X = x2; Z = z2;
    const zz = Z + p.dist; const k = p.focal / Math.max(1, zz);
    return { x: X * k, y: Y * k, k, z: zz };
  }
  register({
    id: 'perspective', family: 'scale', name: '원근 평면', en: 'Perspective Plane',
    params: gridParams.slice(0, 3).concat([P('tiltX', 'X축 기울기', -58, -89, 89, 0.5), P('tiltY', 'Y축 기울기', -18, -89, 89, 0.5), P('rotZ', '평면 회전', 0, -180, 180, 0.5), P('focal', '초점 거리', 700, 50, 6000, 1), P('dist', '카메라 거리', 820, 50, 8000, 1), P('onPlane', '문자 평면 정렬', 0.6, 0, 1, 0.01)]),
    run(ctx, p) {
      const rows = nRows(ctx);
      return fromCells(ctx, p, (c, r) => {
        const x = (c - 3) * p.cw, y = (r - (rows - 1) / 2) * p.ch;
        const q = proj3(x, y, 0, p), qx = proj3(x + 5, y, 0, p), qy = proj3(x, y + 5, 0, p);
        const ang = Math.atan2(qx.y - q.y, qx.x - q.x) / R;
        const ly = Math.hypot(qy.x - q.x, qy.y - q.y) / Math.max(1e-6, Math.hypot(qx.x - q.x, qx.y - q.y));
        if (q.z < p.focal * 0.08) return pos(q.x, q.y, 0, 1, { hide: true });
        return pos(q.x, q.y, ang * p.onPlane, q.k, { sy: lerp(1, Math.min(1, ly), p.onPlane) });
      });
    },
  });

  /* =================== CIRCULAR FAMILY =================== */
  const orient = S('orient', '문자 방향', 'none', [['none', '정립'], ['tangent', '접선'], ['radial', '방사(바깥)'], ['radial-in', '방사(안쪽)']]);
  const orientRot = (o, ang) => (o === 'tangent' ? ang / R : o === 'radial' ? ang / R - 90 : o === 'radial-in' ? ang / R + 90 : 0);
  function circleLayout(ctx, p, rx, ry) {
    const out = new Map(); const items = seqItems(ctx); const N = items.length;
    const full = Math.abs(p.a1 - p.a0) >= 359.9;
    const dir = p.dir ? -1 : 1;
    items.forEach((e, i) => {
      const t = N <= 1 ? 0 : i / (full ? N : N - 1);
      const th = (p.a0 + (p.a1 - p.a0) * t * dir) * R;
      const x = Math.sin(th) * rx, y = -Math.cos(th) * ry;
      const ang = Math.atan2(y, x);
      out.set(e.id, pos(x, y, orientRot(p.orient, p.orient === 'tangent' ? ang + Math.PI / 2 : ang)));
    });
    const ir = p.inner;
    ofKind(ctx, 'weekday').forEach((w) => { if (ctx.continuous && w.mi) return; const th = (p.a0 + (w.col / 7) * 360 * dir) * R; const x = Math.sin(th) * rx * ir, y = -Math.cos(th) * ry * ir; out.set(w.id, pos(x, y, orientRot(p.orient, Math.atan2(y, x) + (p.orient === 'tangent' ? Math.PI / 2 : 0)), 1, { head: true })); });
    ofKind(ctx, 'week').forEach((w) => { const f = items.find((e) => rowOf(ctx, e) === rowOf(ctx, w)); if (!f) return; const q = out.get(f.id); out.set(w.id, pos(q.x * ir * 1.15, q.y * ir * 1.15, 0, 1, { head: true })); });
    headersCenter(ctx, out, p, 22);
    return out;
  }
  const circParams = [P('a0', '시작 각도', 0, -720, 720, 0.5), P('a1', '종료 각도', 360, -720, 720, 0.5), P('dir', '반시계 방향', 0, 0, 1, 1), orient, P('inner', '요일 링 비율', 0.72, 0, 3, 0.01)];
  register({ id: 'circle', family: 'circle', name: '원형', en: 'Circle', center: true, params: [P('r', '반지름', 300, 0, 3000, 1)].concat(circParams), run: (ctx, p) => circleLayout(ctx, p, p.r, p.r) });
  register({ id: 'ellipse', family: 'circle', name: '타원형', en: 'Ellipse', center: true, params: [P('rx', '가로 반지름', 340, 0, 3000, 1), P('ry', '세로 반지름', 200, 0, 3000, 1)].concat(circParams), run: (ctx, p) => circleLayout(ctx, p, p.rx, p.ry) });
  register({
    id: 'concentric', family: 'circle', name: '동심원', en: 'Concentric', center: true,
    params: [S('by', '링 기준', 'week', [['week', '주차 = 링'], ['weekday', '요일 = 링'], ['month', '월 = 링']]), P('r0', '안쪽 반지름', 90, 0, 3000, 1), P('gap', '링 간격', 62, -500, 1000, 1), P('a0', '시작 각도', -90, -720, 720, 0.5), P('span', '펼침 각도', 300, 1, 360, 0.5), orient, P('twist', '링별 회전', 0, -180, 180, 0.5)],
    run(ctx, p) {
      const out = new Map(); const rows = nRows(ctx); const D = days(ctx);
      const ring = (e) => (p.by === 'weekday' ? e.col : p.by === 'month' ? e.mi : rowOf(ctx, e));
      const ringN = p.by === 'weekday' ? 7 : p.by === 'month' ? Math.max(1, ctx.page.months.length) : rows;
      const ang = (e) => {
        if (p.by === 'week') return e.col / 6;
        if (p.by === 'weekday') return rows <= 1 ? 0 : rowOf(ctx, e) / (rows - 1);
        return ((e.d || 1) - 1) / 30;
      };
      const P2 = (rr, t, tw) => { const th = (p.a0 + 90 + p.span * t + tw) * R; return [Math.sin(th) * rr, -Math.cos(th) * rr, th]; };
      D.forEach((e) => { const k = ring(e); const [x, y] = P2(p.r0 + k * p.gap, ang(e), k * p.twist); const a = Math.atan2(y, x); out.set(e.id, pos(x, y, orientRot(p.orient, p.orient === 'tangent' ? a + Math.PI / 2 : a))); });
      if (p.by === 'week') ofKind(ctx, 'weekday').forEach((w) => { if (ctx.continuous && w.mi) return; const [x, y] = P2(p.r0 + ringN * p.gap, w.col / 6, ringN * p.twist); const a = Math.atan2(y, x); out.set(w.id, pos(x, y, orientRot(p.orient, p.orient === 'tangent' ? a + Math.PI / 2 : a), 1, { head: true })); });
      else ofKind(ctx, 'weekday').forEach((w) => { if (p.by !== 'weekday' || (ctx.continuous && w.mi)) { out.set(w.id, { hide: true }); return; } const [x, y] = P2(p.r0 + w.col * p.gap, -0.06, w.col * p.twist); out.set(w.id, pos(x, y, 0, 1, { head: true })); });
      ofKind(ctx, 'week').forEach((w) => { if (p.by !== 'week') { out.set(w.id, { hide: true }); return; } const k = rowOf(ctx, w); const [x, y] = P2(p.r0 + k * p.gap, -0.07, k * p.twist); out.set(w.id, pos(x, y, 0, 1, { head: true })); });
      ofKind(ctx, 'month').forEach((m) => { if (p.by === 'month') { const [x, y] = P2(p.r0 + m.mi * p.gap, -0.05, m.mi * p.twist); out.set(m.id, pos(x, y, 0)); } else out.set(m.id, pos(0, -14)); });
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(0, 22)));
      return out;
    },
  });
  register({
    id: 'radial', family: 'circle', name: '방사형', en: 'Radial', center: true,
    params: [S('by', '광선 기준', 'weekday', [['weekday', '요일 = 광선'], ['week', '주차 = 광선'], ['day', '날짜 = 광선']]), P('r0', '안쪽 반지름', 70, -1000, 3000, 1), P('step', '바깥 간격', 64, -500, 1000, 1), P('a0', '시작 각도', 0, -720, 720, 0.5), P('span', '펼침 각도', 360, 1, 720, 0.5), P('grow', '바깥 크기 증가', 0.18, -1, 3, 0.01), orient],
    run(ctx, p) {
      const out = new Map(); const D = seqItems(ctx); const rows = nRows(ctx);
      const nRay = p.by === 'weekday' ? 7 : p.by === 'week' ? rows : D.length;
      const full = p.span >= 359.9;
      const rayAng = (i) => (p.a0 + p.span * (nRay <= 1 ? 0 : i / (full ? nRay : nRay - 1))) * R;
      D.forEach((e, i) => {
        const ray = p.by === 'weekday' ? e.col : p.by === 'week' ? rowOf(ctx, e) : i;
        const dist = p.by === 'weekday' ? rowOf(ctx, e) : p.by === 'week' ? e.col : 0;
        const th = rayAng(ray), rr = p.r0 + dist * p.step;
        const x = Math.sin(th) * rr, y = -Math.cos(th) * rr;
        out.set(e.id, pos(x, y, orientRot(p.orient, Math.atan2(y, x) + (p.orient === 'tangent' ? Math.PI / 2 : 0)), 1 + dist * p.grow));
      });
      ofKind(ctx, 'weekday').forEach((w) => { if (p.by !== 'weekday' || (ctx.continuous && w.mi)) { out.set(w.id, { hide: true }); return; } const th = rayAng(w.col), rr = p.r0 - p.step * 0.85; const x = Math.sin(th) * rr, y = -Math.cos(th) * rr; out.set(w.id, pos(x, y, orientRot(p.orient, Math.atan2(y, x) + (p.orient === 'tangent' ? Math.PI / 2 : 0)), 1, { head: true })); });
      ofKind(ctx, 'week').forEach((w) => { if (p.by !== 'week') { out.set(w.id, { hide: true }); return; } const th = rayAng(rowOf(ctx, w)), rr = p.r0 - p.step * 0.85; out.set(w.id, pos(Math.sin(th) * rr, -Math.cos(th) * rr, 0, 1, { head: true })); });
      headersCenter(ctx, out, p, 16);
      return out;
    },
  });
  register({
    id: 'fan', family: 'circle', name: '부채꼴 광선', en: 'Fan Rays',
    params: [P('a0', '시작 각도', -10, -360, 360, 0.5), P('a1', '종료 각도', 80, -360, 360, 0.5), P('r0', '피벗 거리', 120, -1000, 3000, 1), P('step', '날짜 간격', 44, -400, 600, 1), P('grow', '바깥 증가율', 0.16, -1, 3, 0.01), S('rays', '광선 기준', 'week', [['week', '주차'], ['weekday', '요일']]), S('textDir', '문자 방향', 'along', [['along', '광선 방향'], ['upright', '정립'], ['across', '광선 직교']])],
    run(ctx, p) {
      const out = new Map(); const D = days(ctx); const rows = nRows(ctx);
      const nr = p.rays === 'week' ? rows : 7;
      const rayOf = (e) => (p.rays === 'week' ? rowOf(ctx, e) : e.col);
      const along = (e) => (p.rays === 'week' ? e.col : rowOf(ctx, e));
      const firstAlong = new Map(); D.forEach((e) => { const r = rayOf(e); firstAlong.set(r, Math.min(firstAlong.has(r) ? firstAlong.get(r) : 99, along(e))); });
      const place = (ray, k, extra) => {
        const th = (p.a0 + (p.a1 - p.a0) * (nr <= 1 ? 0 : ray / (nr - 1))) * R;
        let d = p.r0; for (let i = 0; i < k; i++) d += p.step * (1 + p.grow * i);
        const s = 1 + p.grow * k;
        const ux = Math.cos(-th), uy = Math.sin(-th);
        const rot = p.textDir === 'along' ? -th / R : p.textDir === 'across' ? -th / R + 90 : 0;
        return pos(ux * d, uy * d, rot, s, extra);
      };
      D.forEach((e) => out.set(e.id, place(rayOf(e), along(e))));
      ofKind(ctx, 'week').forEach((w) => { if (p.rays !== 'week') { out.set(w.id, { hide: true }); return; } out.set(w.id, place(rowOf(ctx, w), (firstAlong.get(rowOf(ctx, w)) || 0) - 1, { head: true })); });
      ofKind(ctx, 'weekday').forEach((w) => { if (p.rays !== 'weekday' || (ctx.continuous && w.mi)) { out.set(w.id, { hide: true }); return; } out.set(w.id, place(w.col, -1, { head: true })); });
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(-p.r0 * 0.3, p.r0 * 0.9, -((p.a0 + p.a1) / 2) * 0.3)));
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(p.r0 * 0.6, p.r0 * 1.5)));
      return out;
    },
  });
  register({
    id: 'spiral', family: 'circle', name: '나선형', en: 'Spiral', center: true,
    params: [P('r0', '시작 반지름', 40, 0, 3000, 1), P('r1', '끝 반지름', 360, 0, 4000, 1), P('turns', '회전 수', 2.6, 0.05, 40, 0.01), P('a0', '시작 각도', 0, -720, 720, 0.5), S('type', '나선 종류', 'arch', [['arch', '아르키메데스'], ['log', '로그']]), P('equal', '등간격 배치', 1, 0, 1, 1), P('scaleR', '반지름→크기', 0.6, -2, 3, 0.01), P('dir', '반시계 방향', 0, 0, 1, 1), orient],
    run(ctx, p) {
      const out = new Map(); const items = seqItems(ctx); const N = items.length;
      const rAt = (t) => (p.type === 'log' ? Math.max(0.01, p.r0) * Math.pow(Math.max(0.01, p.r1) / Math.max(0.01, p.r0), t) : lerp(p.r0, p.r1, t));
      const dir = p.dir ? -1 : 1;
      const pt = (t) => { const th = (p.a0 * R) + dir * t * p.turns * 2 * Math.PI; const r = rAt(t); return [Math.sin(th) * r, -Math.cos(th) * r]; };
      let ts = items.map((e, i) => (N <= 1 ? 0 : i / (N - 1)));
      if (p.equal) {
        const M = 1200; const L = [0]; let prev = pt(0);
        for (let k = 1; k <= M; k++) { const q = pt(k / M); L.push(L[k - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1])); prev = q; }
        const tot = L[M]; let j = 0;
        ts = ts.map((t) => { const s = t * tot; while (j < M && L[j + 1] < s) j++; const f = (s - L[j]) / ((L[j + 1] - L[j]) || 1); return (j + f) / M; });
      }
      const rmax = Math.max(p.r0, p.r1, 1);
      items.forEach((e, i) => {
        const t = ts[i]; const [x, y] = pt(t); const [x2, y2] = pt(Math.min(1, t + 0.001)); const tang = Math.atan2(y2 - y, x2 - x);
        const rot = p.orient === 'tangent' ? tang / R : orientRot(p.orient, Math.atan2(y, x));
        out.set(e.id, pos(x, y, rot, lerp(1, Math.max(0.05, rAt(t) / (rmax * 0.5)), p.scaleR)));
      });
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      headersCenter(ctx, out, p, 0);
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(0, rmax + 60)));
      return out;
    },
  });
  register({
    id: 'orbit', family: 'circle', name: '궤도형', en: 'Orbits', center: true,
    params: [P('R0', '기본 반지름', 120, 0, 3000, 1), P('dR', '반지름 증가', 34, -500, 500, 1), P('cdx', '중심 이동 x', 26, -500, 500, 1), P('cdy', '중심 이동 y', -10, -500, 500, 1), P('arc', '호 각도', 150, 1, 360, 0.5), P('a0', '시작 각도', 200, -720, 720, 0.5), P('aStep', '궤도별 회전', 14, -180, 180, 0.5), orient],
    run(ctx, p) {
      const out = new Map(); const D = days(ctx); const rows = nRows(ctx);
      D.forEach((e) => {
        const r = rowOf(ctx, e);
        const cx = (r - (rows - 1) / 2) * p.cdx, cy = (r - (rows - 1) / 2) * p.cdy, RR = p.R0 + r * p.dR;
        const th = (p.a0 + r * p.aStep + p.arc * (e.col / 6)) * R;
        const x = cx + Math.sin(th) * RR, y = cy - Math.cos(th) * RR;
        out.set(e.id, pos(x, y, orientRot(p.orient, Math.atan2(y - cy, x - cx) + (p.orient === 'tangent' ? Math.PI / 2 : 0))));
      });
      ofKind(ctx, 'week').forEach((w) => { const r = rowOf(ctx, w); const cx = (r - (rows - 1) / 2) * p.cdx, cy = (r - (rows - 1) / 2) * p.cdy, RR = p.R0 + r * p.dR; const th = (p.a0 + r * p.aStep - 14) * R; out.set(w.id, pos(cx + Math.sin(th) * RR, cy - Math.cos(th) * RR, 0, 1, { head: true })); });
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true }));
      headersCenter(ctx, out, p, 14);
      return out;
    },
  });
  register({
    id: 'yearwheel', family: 'circle', name: '연간 휠', en: 'Year Wheel', center: true,
    params: [S('angleBy', '각도 기준', 'dom', [['dom', '월 내 날짜 (링=월)'], ['doy', '연중 일수 (링=월)'], ['doyFlat', '연중 일수 (단일 링)']]), P('r0', '안쪽 반지름', 120, 0, 3000, 1), P('gap', '링 간격', 26, -300, 600, 0.5), P('a0', '시작 각도', 0, -720, 720, 0.5), P('span', '펼침 각도', 345, 1, 360, 0.5), orient],
    run(ctx, p) {
      const out = new Map(); const D = days(ctx);
      const total = D.length;
      D.forEach((e, i) => {
        let t, ring;
        if (p.angleBy === 'dom') { t = (e.d - 1) / 30; ring = e.mi; }
        else if (p.angleBy === 'doy') { t = (e.seq != null ? e.seq : i) / Math.max(1, total - 1); ring = e.mi; }
        else { t = i / Math.max(1, total); ring = 0; }
        const th = (p.a0 + p.span * t) * R, rr = p.r0 + ring * p.gap;
        const x = Math.sin(th) * rr, y = -Math.cos(th) * rr;
        out.set(e.id, pos(x, y, orientRot(p.orient, Math.atan2(y, x) + (p.orient === 'tangent' ? Math.PI / 2 : 0))));
      });
      ofKind(ctx, 'month').forEach((m) => { const rr = p.r0 + (p.angleBy === 'doyFlat' ? 1.2 : m.mi) * p.gap; const th = (p.a0 - 6) * R; const fd = D.find((e) => e.mi === m.mi); const th2 = p.angleBy === 'doyFlat' && fd ? (p.a0 + p.span * D.indexOf(fd) / Math.max(1, total)) * R : th; out.set(m.id, pos(Math.sin(th2) * (p.angleBy === 'doyFlat' ? p.r0 + p.gap * 1.5 : rr), -Math.cos(th2) * (p.angleBy === 'doyFlat' ? p.r0 + p.gap * 1.5 : rr), 0)); });
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(0, 0)));
      return out;
    },
  });
  register({
    id: 'fandeck', family: 'circle', name: '카드 부채', en: 'Fan Deck', center: true,
    params: [S('by', '카드 단위', 'week', [['week', '주차'], ['month', '월']]), P('px', '피벗 x', 0, -2000, 2000, 1), P('py', '피벗 y', 160, -2000, 2000, 1), P('a0', '시작 각도', -70, -360, 360, 0.5), P('astep', '카드 간 각도', 26, -180, 180, 0.5), P('cw', '카드 내 가로 간격', 34, 0, 400, 0.5), P('ch', '카드 내 세로 간격', 30, 0, 400, 0.5), P('dist', '피벗 거리', 140, -1000, 3000, 1)],
    run(ctx, p) {
      const out = new Map(); const D = days(ctx);
      const card = (e) => (p.by === 'month' ? e.mi : rowOf(ctx, e) + (ctx.continuous ? 0 : 0));
      const local = (e) => (p.by === 'month' ? [e.col * p.cw, rowOf(ctx, e) * p.ch] : [e.col * p.cw, 0]);
      const put = (id, k, lx, ly, extra) => {
        const th = (p.a0 + k * p.astep) * R;
        const x0 = lx, y0 = -p.dist - ly;
        const x = p.px + x0 * Math.cos(th) - y0 * Math.sin(th), y = p.py + x0 * Math.sin(th) + y0 * Math.cos(th);
        out.set(id, pos(x, y, th / R, 1, extra));
      };
      D.forEach((e) => { const [lx, ly] = local(e); put(e.id, card(e), lx, ly); });
      ofKind(ctx, 'weekday').forEach((w) => { if (p.by !== 'month') { out.set(w.id, { hide: true }); return; } put(w.id, w.mi, w.col * p.cw, -p.ch, { head: true }); });
      ofKind(ctx, 'week').forEach((w) => { if (p.by !== 'week') { out.set(w.id, { hide: true }); return; } put(w.id, rowOf(ctx, w), -p.cw, 0, { head: true }); });
      ofKind(ctx, 'month').forEach((m) => { if (p.by === 'month') put(m.id, m.mi, 0, -p.ch * 2.2); else out.set(m.id, pos(p.px, p.py + 40)); });
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(p.px, p.py + 80)));
      return out;
    },
  });

  /* =================== CURVE FAMILY =================== */
  register({
    id: 'wave', family: 'curve', name: '웨이브 그리드', en: 'Wave Grid',
    params: gridParams.concat([P('amp', '진폭', 40, -800, 800, 1), P('len', '파장', 380, 10, 4000, 1), P('phase', '위상', 0, -360, 360, 1), P('rowPhase', '행별 위상차', 40, -360, 360, 1), P('ampX', '가로 진폭', 0, -800, 800, 1), P('follow', '기울기 따라 회전', 1, 0, 1, 0.01)]),
    run(ctx, p) {
      const rows = nRows(ctx);
      return fromCells(ctx, p, (c, r) => {
        const x = (c - 3) * p.cw, y = (r - (rows - 1) / 2) * p.ch;
        const ph = (p.phase + r * p.rowPhase) * R, k = (2 * Math.PI) / p.len;
        const dy = p.amp * Math.sin(k * x + ph), dx = p.ampX * Math.sin(k * y + ph);
        const slope = Math.atan(p.amp * k * Math.cos(k * x + ph)) / R;
        return pos(x + dx, y + dy, slope * p.follow);
      });
    },
  });
  register({
    id: 'sphere', family: 'curve', name: '구면 투영', en: 'Sphere', center: true,
    params: [P('rad', '구 반지름', 300, 10, 4000, 1), P('lon', '경도 범위', 150, 1, 360, 0.5), P('lat', '위도 범위', 110, 1, 180, 0.5), P('yaw', '좌우 회전', 0, -180, 180, 0.5), P('pitch', '상하 회전', 0, -90, 90, 0.5), P('focal', '원근 (0=정사영)', 0, 0, 8000, 1), S('back', '뒷면', 'hide', [['hide', '숨김'], ['fade', '흐리게'], ['show', '표시']]), P('squash', '가장자리 압축', 1, 0, 1, 0.01)],
    run(ctx, p) {
      const out = new Map(); const rows = nRows(ctx);
      const proj = (c, r) => {
        const lam = ((c - 3) / 6) * p.lon * R + p.yaw * R, phi = (rows <= 1 ? 0 : ((r - (rows - 1) / 2) / (rows - 1)) * p.lat) * R;
        let X = Math.cos(phi) * Math.sin(lam), Y = Math.sin(phi), Z = Math.cos(phi) * Math.cos(lam);
        const pa = p.pitch * R; const Y2 = Y * Math.cos(pa) - Z * Math.sin(pa), Z2 = Y * Math.sin(pa) + Z * Math.cos(pa); Y = Y2; Z = Z2;
        const k = p.focal > 0 ? p.focal / (p.focal + p.rad * (1 - Z)) : 1;
        const sx = lerp(1, Math.sqrt(Math.max(0, 1 - X * X)), p.squash), sy = lerp(1, Math.sqrt(Math.max(0, 1 - Y * Y)), p.squash);
        const front = Z >= 0;
        const extra = { sx: Math.max(0.02, sx), sy: Math.max(0.02, sy) };
        if (!front) { if (p.back === 'hide') extra.hide = true; else if (p.back === 'fade') extra.op = 0.18; }
        return pos(X * p.rad * k, Y * p.rad * k, 0, k, extra);
      };
      return flatHeads(ctx, fromCells(ctx, p, proj), p.rad);
    },
  });
  register({
    id: 'cylinder', family: 'curve', name: '원통형', en: 'Cylinder', center: true,
    params: gridParams.slice(0, 3).concat([P('rad', '원통 반지름', 260, 10, 4000, 1), P('wrap', '감김 각도', 170, 1, 360, 0.5), P('spin', '회전', 0, -180, 180, 0.5), S('axis', '축', 'vertical', [['vertical', '세로축'], ['horizontal', '가로축']]), S('back', '뒷면', 'fade', [['hide', '숨김'], ['fade', '흐리게'], ['show', '표시']])]),
    run(ctx, p) {
      const rows = nRows(ctx);
      return flatHeads(ctx, fromCells(ctx, p, (c, r) => {
        const u = p.axis === 'vertical' ? (c - 3) / 6 : rows <= 1 ? 0 : (r - (rows - 1) / 2) / (rows - 1);
        const lam = u * p.wrap * R + p.spin * R;
        const X = Math.sin(lam) * p.rad, Z = Math.cos(lam);
        const extra = {};
        if (Z < 0) { if (p.back === 'hide') extra.hide = true; else if (p.back === 'fade') extra.op = 0.18; }
        if (p.axis === 'vertical') { extra.sx = Math.max(0.03, Math.abs(Z)); return pos(X, (r - (rows - 1) / 2) * p.ch, 0, 1, extra); }
        extra.sy = Math.max(0.03, Math.abs(Z)); return pos((c - 3) * p.cw, X, 0, 1, extra);
      }), p.axis === 'vertical' ? p.rad : 3.5 * p.cw);
    },
  });
  register({
    id: 'bezier', family: 'curve', name: '자유 곡선 (베지어)', en: 'Bezier Path', center: true, handles: true,
    params: [P('x0', 'P0 x', -320, -4000, 4000, 1), P('y0', 'P0 y', 300, -4000, 4000, 1), P('x1', 'P1 x', -260, -4000, 4000, 1), P('y1', 'P1 y', -420, -4000, 4000, 1), P('x2', 'P2 x', 300, -4000, 4000, 1), P('y2', 'P2 y', 420, -4000, 4000, 1), P('x3', 'P3 x', 320, -4000, 4000, 1), P('y3', 'P3 y', -300, -4000, 4000, 1),
      P('start', '시작 위치', 0, 0, 1, 0.001), P('end', '끝 위치', 1, 0, 1, 0.001), S('orient', '문자 방향', 'tangent', [['none', '정립'], ['tangent', '접선'], ['normal', '법선']]), P('offset', '법선 오프셋', 0, -400, 400, 1)],
    run(ctx, p) {
      const pts = []; for (let k = 0; k <= 200; k++) { const t = k / 200, m = 1 - t; pts.push([m * m * m * p.x0 + 3 * m * m * t * p.x1 + 3 * m * t * t * p.x2 + t * t * t * p.x3, m * m * m * p.y0 + 3 * m * m * t * p.y1 + 3 * m * t * t * p.y2 + t * t * t * p.y3]); }
      const out = samplePath(pts, seqItems(ctx), p, p.start, p.end);
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true })); ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(p.x0, p.y0 + 60))); ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(p.x3, p.y3 - 60)));
      return out;
    },
  });
  register({
    id: 'drawn', family: 'curve', name: '직접 그린 패스', en: 'Drawn Path', center: true, drawable: true,
    params: [P('start', '시작 위치', 0, 0, 1, 0.001), P('end', '끝 위치', 1, 0, 1, 0.001), S('orient', '문자 방향', 'tangent', [['none', '정립'], ['tangent', '접선'], ['normal', '법선']]), P('offset', '법선 오프셋', 0, -400, 400, 1), P('smooth', '스무딩', 1, 0, 1, 1)],
    run(ctx, p) {
      let pts = (p.points && p.points.length > 1) ? p.points : [[-300, 200], [-150, -250], [0, 150], [150, -250], [300, 200]];
      if (p.smooth && pts.length > 2) { const sm = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; sm.push([0, 1].map((j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); } } sm.push(pts[pts.length - 1]); pts = sm; }
      const out = samplePath(pts, seqItems(ctx), p, p.start, p.end);
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true })); ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(pts[0][0], pts[0][1] - 50))); ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(pts[pts.length - 1][0], pts[pts.length - 1][1] + 50)));
      return out;
    },
  });
  register({
    id: 'svgpath', family: 'curve', name: 'SVG 패스 배열', en: 'SVG Path', center: true, svgUpload: true,
    params: [P('size', '패스 크기', 640, 10, 6000, 1), P('start', '시작 위치', 0, 0, 1, 0.001), P('end', '끝 위치', 1, 0, 1, 0.001), S('orient', '문자 방향', 'tangent', [['none', '정립'], ['tangent', '접선'], ['normal', '법선']]), P('offset', '법선 오프셋', 0, -400, 400, 1)],
    run(ctx, p) {
      let polys = parseSVGPath(p.d || 'M0,0 C100,-200 300,200 400,0 S700,-200 800,0');
      polys = normalizePolys(polys, p.size);
      const pts = [].concat(...polys);
      const out = samplePath(pts, seqItems(ctx), p, p.start, p.end);
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true })); ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(pts[0][0], pts[0][1] - 50))); ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(pts[pts.length - 1][0], pts[pts.length - 1][1] + 50)));
      return out;
    },
  });

  /* =================== EXPERIMENTAL FAMILY =================== */
  register({
    id: 'scatter', family: 'exp', name: '흩뿌리기', en: 'Scatter', center: true,
    params: [P('w', '영역 가로', 640, 0, 6000, 1), P('h', '영역 세로', 900, 0, 6000, 1), S('dist', '분포', 'uniform', [['uniform', '균등'], ['gauss', '가우시안'], ['ring', '고리']]), P('minD', '최소 간격', 40, 0, 600, 1), P('rot', '랜덤 회전', 0, 0, 360, 0.5), P('seed', '시드', 5, 0, 99999, 1)],
    run(ctx, p) {
      const out = new Map(); const rnd = DF.Rand.rng('sc' + p.seed); const placed = [];
      const sample = () => {
        if (p.dist === 'gauss') { const u = Math.max(1e-9, rnd()), v = rnd(); const g = Math.sqrt(-2 * Math.log(u)); return [g * Math.cos(2 * Math.PI * v) * p.w / 5, g * Math.sin(2 * Math.PI * v) * p.h / 5]; }
        if (p.dist === 'ring') { const a = rnd() * 2 * Math.PI, rr = 0.75 + rnd() * 0.25; return [Math.cos(a) * p.w / 2 * rr, Math.sin(a) * p.h / 2 * rr]; }
        return [(rnd() - 0.5) * p.w, (rnd() - 0.5) * p.h];
      };
      ctx.els.forEach((e) => {
        let best = null, bd = -1;
        for (let k = 0; k < 24; k++) { const q = sample(); let md = Infinity; for (const o of placed) md = Math.min(md, Math.hypot(o[0] - q[0], o[1] - q[1])); if (md >= p.minD) { best = q; break; } if (md > bd) { bd = md; best = q; } }
        placed.push(best);
        out.set(e.id, pos(best[0], best[1], (rnd() * 2 - 1) * p.rot, 1, e.kind === 'weekday' || e.kind === 'week' ? { head: true } : null));
      });
      return out;
    },
  });
  register({
    id: 'cluster', family: 'exp', name: '집중 / 군집', en: 'Clusters', center: true,
    params: [S('by', '군집 기준', 'week', [['week', '주차'], ['weekday', '요일'], ['month', '월'], ['random', '무작위']]), P('k', '무작위 군집 수', 4, 1, 40, 1), P('w', '영역 가로', 620, 0, 6000, 1), P('h', '영역 세로', 860, 0, 6000, 1), P('spread', '군집 퍼짐', 46, 0, 1000, 1), S('mode', '군집 내 배열', 'gauss', [['gauss', '가우시안'], ['grid', '미니 그리드'], ['line', '한 줄']]), P('seed', '시드', 9, 0, 99999, 1)],
    run(ctx, p) {
      const out = new Map(); const rnd = DF.Rand.rng('cl' + p.seed);
      const key = (e) => (p.by === 'weekday' ? e.col : p.by === 'month' ? e.mi : p.by === 'random' ? Math.floor(DF.Rand.hash01(e.id, p.seed) * p.k) : rowOf(ctx, e));
      const groups = new Map(); days(ctx).forEach((e) => { const k = key(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
      groups.forEach((list, k) => {
        const cx = (rnd() - 0.5) * p.w, cy = (rnd() - 0.5) * p.h;
        const n = list.length, side = Math.ceil(Math.sqrt(n));
        list.forEach((e, i) => {
          let x, y;
          if (p.mode === 'grid') { x = cx + ((i % side) - (side - 1) / 2) * p.spread * 0.8; y = cy + (Math.floor(i / side) - (side - 1) / 2) * p.spread * 0.8; }
          else if (p.mode === 'line') { x = cx + (i - (n - 1) / 2) * p.spread * 0.7; y = cy; }
          else { const u = Math.max(1e-9, rnd()), v = rnd(), g = Math.sqrt(-2 * Math.log(u)); x = cx + g * Math.cos(2 * Math.PI * v) * p.spread; y = cy + g * Math.sin(2 * Math.PI * v) * p.spread; }
          out.set(e.id, pos(x, y));
        });
        if (p.by === 'week') ofKind(ctx, 'week').filter((w) => rowOf(ctx, w) === k).forEach((w) => out.set(w.id, pos(cx, cy - p.spread * 1.6, 0, 1, { head: true })));
        if (p.by === 'weekday') ofKind(ctx, 'weekday').filter((w) => w.col === k && (!ctx.continuous || w.mi === 0)).forEach((w) => out.set(w.id, pos(cx, cy - p.spread * 1.6, 0, 1, { head: true })));
      });
      ctx.els.forEach((e) => { if (!out.has(e.id) && (e.kind === 'weekday' || e.kind === 'week')) out.set(e.id, { hide: true }); });
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(-p.w / 2, -p.h / 2 - 40)));
      ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(p.w / 2, -p.h / 2 - 40)));
      return out;
    },
  });
  register({
    id: 'silhouette', family: 'exp', name: '실루엣 채우기', en: 'Silhouette Fill', center: true, svgUpload: true,
    params: [S('shape', '형태', 'glyph', [['glyph', '글자 형태'], ['circle', '원'], ['ring', '고리'], ['triangle', '삼각형'], ['diamond', '마름모'], ['hexagon', '육각형'], ['star', '별'], ['heart', '하트'], ['cross', '십자'], ['svg', 'SVG 업로드']]),
      { k: 'glyphText', label: '형태 문자 {m} {mm} {y}', def: '{mm}', type: 'text' }, P('size', '형태 크기', 760, 10, 6000, 1), P('stretch', '세로 비율', 1, 0.1, 5, 0.01), P('autoScale', '간격에 맞춰 글자 크기', 1, 0, 1, 0.01), P('fillRatio', '밀도', 1, 0.3, 3, 0.01), S('order', '채움 순서', 'rows', [['rows', '가로 줄'], ['cols', '세로 줄'], ['spiral', '중심부터'], ['random', '무작위']])],
    run(ctx, p) {
      const out = new Map(); const items = seqItems(ctx); const N = items.length;
      const mm = ctx.page.months && ctx.page.months[0] ? ctx.page.months[0].m + 1 : 7;
      const txt = String(p.glyphText || '{m}').replace(/\{mm\}/g, String(mm).padStart(2, '0')).replace(/\{m\}/g, String(mm)).replace(/\{y\}/g, String(ctx.data && ctx.data.year || ''));
      let polys = shapePolys(p.shape, p.size, ctx, Object.assign({}, p, { glyphText: txt, glyphFont: ctx.headFont }));
      polys = polys.map((pl) => pl.map(([x, y]) => [x, y * p.stretch]));
      let lo = 2, hi = p.size, best = null;
      const grid = (s) => { const pts = []; const half = (p.size * Math.max(1, p.stretch)) / 2 + s; for (let y = -half; y <= half; y += s) for (let x = -half; x <= half; x += s) if (pointInPolys(x, y, polys)) pts.push([x, y]); return pts; };
      const target = Math.max(1, Math.round(N * p.fillRatio));
      for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; const g = grid(mid); if (g.length >= target) { best = { s: mid, g }; lo = mid; } else hi = mid; }
      if (!best) best = { s: lo, g: grid(lo) };
      let pts = best.g;
      if (p.order === 'cols') pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      else if (p.order === 'spiral') pts.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
      else if (p.order === 'random') { const r = DF.Rand.rng('sil'); pts = pts.map((q) => [r(), q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); }
      if (pts.length > N && p.fillRatio <= 1.0001) { const step = pts.length / N; pts = items.map((_, i) => pts[Math.floor(i * step)]); }
      const sc = lerp(1, best.s / Math.max(1, (ctx.size || 48) * 1.15), p.autoScale);
      items.forEach((e, i) => { const q = pts[i % Math.max(1, pts.length)] || [0, 0]; out.set(e.id, pos(q[0], q[1], 0, sc)); });
      ofKind(ctx, 'weekday').forEach((w) => out.set(w.id, { hide: true })); ofKind(ctx, 'week').forEach((w) => out.set(w.id, { hide: true }));
      ofKind(ctx, 'month').forEach((m) => out.set(m.id, pos(-p.size / 2, (-p.size * p.stretch) / 2 - 30))); ofKind(ctx, 'year').forEach((y) => out.set(y.id, pos(p.size / 2, (-p.size * p.stretch) / 2 - 30)));
      return out;
    },
  });
  register({
    id: 'dense', family: 'exp', name: '밀집 중첩', en: 'Dense Overlap', center: true,
    params: [P('cw', '열 간격', 34, -200, 400, 0.5), P('ch', '행 간격', 40, -200, 400, 0.5), P('pull', '중심 수렴', 0.45, 0, 1, 0.01), P('jit', '흔들림', 14, 0, 300, 0.5), P('rot', '회전 흔들림', 6, 0, 180, 0.5), P('seed', '시드', 4, 0, 99999, 1)],
    run(ctx, p) {
      const rows = nRows(ctx); const rnd = DF.Rand.rng('dn' + p.seed);
      const out = fromCells(ctx, Object.assign({ hg: 1, wg: 1 }, p), (c, r) => { let x = (c - 3) * p.cw, y = (r - (rows - 1) / 2) * p.ch; const d = Math.hypot(x, y); const f = 1 - p.pull * Math.min(1, d / (Math.max(p.cw * 4, p.ch * rows / 2) || 1)); return pos(x * f + (rnd() - 0.5) * p.jit, y * f + (rnd() - 0.5) * p.jit, (rnd() - 0.5) * 2 * p.rot); });
      return out;
    },
  });

  /* ---------- run with year-cells arrangement + header offsets ---------- */
  const FAMILIES = [['grid', '기본 그리드 계열'], ['scale', '크기 · 원근 계열'], ['circle', '원형 · 방사형 계열'], ['curve', '곡선 · 왜곡 계열'], ['exp', '실험적 배열 계열']];

  function paramsFor(id, stored) {
    const def = byId[id] || byId.grid; const p = {};
    def.params.forEach((q) => { p[q.k] = stored && stored[q.k] !== undefined ? stored[q.k] : q.def; });
    if (stored) for (const k in stored) if (p[k] === undefined) p[k] = stored[k];
    return p;
  }
  function bboxOf(map, ids) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    map.forEach((q, id) => { if (q.hide || (ids && !ids.has(id))) return; a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x); d = Math.max(d, q.y); });
    if (!isFinite(a)) return { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
    return { x: a, y: b, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2 };
  }
  function runOne(def, ctx, p) {
    let r = def.run(ctx, p);
    let extra = [];
    if (r && r.pos) { extra = r.extra || []; r = r.pos; }
    if (!def.center) {
      const dayIds = new Set(ctx.els.filter((e) => e.kind === 'day').map((e) => e.id));
      const bb = bboxOf(r, dayIds);
      r.forEach((q) => { if (q.x != null) { q.x -= bb.cx; q.y -= bb.cy; } });
    }
    return { pos: r, extra };
  }

  /** main entry: layout a page. state.layout, page, ctx extras → {pos: Map, extra: []} */
  function layoutPage(L, page, els, base) {
    const def = byId[L.id] || byId.grid;
    const p = paramsFor(L.id, L.params);
    let result;
    if (page.cells) {
      const D = base.data;
      const all = new Map(); const extra = [];
      const months = page.months;
      const per = months.map((mo) => {
        const sub = els.filter((e) => e.mi === mo.mi && e.kind !== 'year');
        const ctx = Object.assign({}, base, { page: Object.assign({}, page, { months: [mo], rows: mo.rows }), els: sub, continuous: false });
        const r = runOne(def, ctx, p);
        return { r, bb: bboxOf(r.pos) };
      });
      let cw = 0, chh = 0; per.forEach(({ bb }) => { cw = Math.max(cw, bb.w); chh = Math.max(chh, bb.h); });
      cw += (base.size || 50) * 1.2; chh += (base.size || 50) * 1.4;
      const cols = Math.max(1, D.cellCols | 0), rowsN = Math.ceil(months.length / cols);
      const sc = D.cellScale || 1;
      per.forEach(({ r }, i) => {
        const cx = ((i % cols) - (cols - 1) / 2) * (cw + D.cellGapX), cy = (Math.floor(i / cols) - (rowsN - 1) / 2) * (chh + D.cellGapY);
        r.pos.forEach((q, id) => { if (q.x == null) { all.set(id, q); return; } all.set(id, Object.assign({}, q, { x: (q.x + cx) * sc, y: (q.y + cy) * sc, scale: (q.scale == null ? 1 : q.scale) * sc })); });
        r.extra.forEach((e) => { e.id = e.id + ':' + i; e.mi = i; extra.push(e); });
        r.pos.forEach((q, id) => { if (id.startsWith('wd:row:')) { all.delete(id); all.set(id + ':' + i, Object.assign({}, q, { x: (q.x + cx) * sc, y: (q.y + cy) * sc })); } });
      });
      els.filter((e) => e.kind === 'year').forEach((e) => all.set(e.id, { x: 0, y: (-(rowsN) / 2 * (chh + D.cellGapY) - 10) * sc, rot: 0, scale: 1 }));
      result = { pos: all, extra };
    } else {
      const ctx = Object.assign({}, base, { page, els, continuous: !!page.continuous });
      result = runOne(def, ctx, p);
    }
    return result;
  }

  DF.Layouts = { register, list: reg, byId, FAMILIES, layoutPage, paramsFor, parseSVGPath, normalizePolys, bboxOf, polyline };
})();
