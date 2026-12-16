/* Dateflow — effects.js : stackable effects (attribute / field distortion / glyph outline)
 * attr  : changes item attributes (position, size, rotation, width, color…)
 * field : a world-space distortion field. mode 'position' moves anchors only;
 *         mode 'outline' bends the actual glyph contours.
 * glyph : local outline deformation of each glyph (always contour-level).
 * Register new effects with DF.Effects.register({...}).
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const R = Math.PI / 180;
  const P = (k, label, def, min, max, step, extra) => Object.assign({ k, label, def, min, max, step: step || 1 }, extra || {});
  const S = (k, label, def, options) => ({ k, label, def, type: 'select', options });
  const lerp = (a, b, t) => a + (b - a) * t;
  const reg = []; const byId = {};
  function register(d) { reg.push(d); byId[d.id] = d; }

  /* ---------- drivers & curves ---------- */
  const DRIVERS = [['seq', '날짜 순서'], ['weekday', '요일 순서'], ['week', '주차 순서'], ['month', '월 순서'], ['dom', '일(日) 숫자'], ['x', '가로축'], ['y', '세로축'], ['dist', '중심으로부터 거리'], ['angle', '중심 기준 각도'], ['random', '무작위'], ['const', '일정 (변화 없음)']];
  const CURVES = [['linear', '선형'], ['exp', '지수형'], ['log', '로그형'], ['sin', '사인파'], ['cos', '코사인파'], ['step', '계단형'], ['pingpong', '왕복(삼각)'], ['smooth', '부드러운 S'], ['random', '랜덤'], ['custom', '사용자 지정 곡선']];

  function curveFn(c, t, id, seed) {
    c = c || {};
    const k = c.k == null ? 3 : c.k;
    let v;
    switch (c.type) {
      case 'exp': v = Math.abs(k) < 1e-4 ? t : (Math.exp(k * t) - 1) / (Math.exp(k) - 1); break;
      case 'log': v = k <= 0 ? t : Math.log(1 + k * t) / Math.log(1 + k); break;
      case 'sin': v = 0.5 + 0.5 * Math.sin(2 * Math.PI * ((c.freq || 1) * t + (c.phase || 0) / 360)); break;
      case 'cos': v = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((c.freq || 1) * t + (c.phase || 0) / 360)); break;
      case 'step': { const n = Math.max(2, c.steps | 0 || 4); v = Math.min(n - 1, Math.floor(t * n)) / (n - 1); break; }
      case 'pingpong': v = 1 - Math.abs(2 * ((t * (c.freq || 1)) % 1) - 1); break;
      case 'smooth': v = t * t * (3 - 2 * t); break;
      case 'random': v = DF.Rand.hash01(id, (seed || 0) + 77); break;
      case 'custom': {
        const pts = (c.pts && c.pts.length ? c.pts : [[0, 0], [1, 1]]).slice().sort((a, b) => a[0] - b[0]);
        if (t <= pts[0][0]) v = pts[0][1];
        else if (t >= pts[pts.length - 1][0]) v = pts[pts.length - 1][1];
        else for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a0, b0] = pts[i - 1], [a1, b1] = pts[i]; v = b0 + (t - a0) / ((a1 - a0) || 1) * (b1 - b0); break; }
        break;
      }
      default: v = t;
    }
    return c.invert ? 1 - v : v;
  }

  function driverValues(items, eff, ctx) {
    const d = eff.driver || 'seq';
    const out = new Map();
    if (!items.length) return out;
    let raw;
    const cx = ctx.W * (eff.dcx == null ? 0.5 : eff.dcx), cy = ctx.H * (eff.dcy == null ? 0.5 : eff.dcy);
    switch (d) {
      case 'seq': raw = (it) => (it.el.seq != null ? it.el.seq : it.index); break;
      case 'weekday': raw = (it) => (it.el.col != null ? it.el.col : 0); break;
      case 'week': raw = (it) => (it.el.rowG != null ? it.el.rowG : it.el.row || 0); break;
      case 'month': raw = (it) => it.el.mi || 0; break;
      case 'dom': raw = (it) => it.el.d || 0; break;
      case 'x': raw = (it) => it.x; break;
      case 'y': raw = (it) => it.y; break;
      case 'dist': raw = (it) => Math.hypot(it.x - cx, it.y - cy); break;
      case 'angle': raw = (it) => (Math.atan2(it.y - cy, it.x - cx) / (2 * Math.PI) + 1.25) % 1; break;
      case 'random': raw = (it) => DF.Rand.hash01(it.id, (ctx.seed || 0) + (eff.seed || 0)); break;
      default: raw = () => 0;
    }
    let lo = Infinity, hi = -Infinity;
    const vals = items.map((it) => { const v = raw(it); if (v < lo) lo = v; if (v > hi) hi = v; return v; });
    const fixedRange = d === 'weekday' ? [0, 6] : d === 'angle' || d === 'random' ? [0, 1] : d === 'dist' ? [0, Math.hypot(ctx.W, ctx.H) / 2] : d === 'dom' ? [1, 31] : null;
    if (fixedRange) { lo = fixedRange[0]; hi = fixedRange[1]; }
    items.forEach((it, i) => {
      const t = d === 'const' ? 0 : hi - lo < 1e-9 ? 0 : (vals[i] - lo) / (hi - lo);
      out.set(it.id, t);
    });
    return out;
  }

  function inScope(it, sc, ctx) {
    if (!sc) return true;
    if (sc.kinds && sc.kinds.length && sc.kinds.indexOf(it.kind) < 0) return false;
    const e = it.el;
    switch (sc.cat) {
      case 'weekday': if (e.sat || e.sun || e.hol) return false; break;
      case 'sat': if (!e.sat) return false; break;
      case 'sun': if (!e.sun) return false; break;
      case 'weekend': if (!e.sat && !e.sun) return false; break;
      case 'holiday': if (!e.hol) return false; break;
      case 'offday': if (!e.sat && !e.sun && !e.hol) return false; break;
      case 'hi': if (!e.hi) return false; break;
      case 'other': if (!e.other) return false; break;
      case 'selected': if (!ctx.selected || !ctx.selected.has(it.id)) return false; break;
      case 'unselected': if (ctx.selected && ctx.selected.has(it.id)) return false; break;
      case 'odd': if (!((e.d || e.seq || 0) % 2)) return false; break;
      case 'even': if ((e.d || e.seq || 0) % 2) return false; break;
      default:
    }
    if (sc.min > 0 || sc.max < 1) {
      const f = ctx.seqNorm(it);
      if (f < (sc.min || 0) - 1e-9 || f > (sc.max == null ? 1 : sc.max) + 1e-9) return false;
    }
    return true;
  }

  /* ---------- colour helpers ---------- */
  function hexToRgb(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function mixHex(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }

  /* ---------- value noise ---------- */
  function noise2(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const h = (a, b) => { let n = (a * 374761393 + b * 668265263 + seed * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const s = (t) => t * t * (3 - 2 * t);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return lerp(lerp(a, b, s(xf)), lerp(c, d, s(xf)), s(yf)) * 2 - 1;
  }

  /* =================== ATTRIBUTE EFFECTS =================== */
  const A = (id, name, fromDef, toDef, unit, apply, extra) => register(Object.assign({ id, cat: 'attr', name, fromDef, toDef, unit, apply, params: [] }, extra || {}));
  A('scale', '크기 그라데이션 Scale', 0.5, 2, '배', (it, v, k) => { it.scale *= Math.max(0, lerp(1, v, k)); }, { range: [-5, 20, 0.01] });
  A('rotate', '회전 Rotation', 0, 90, '°', (it, v, k) => { it.rot += v * k; }, { range: [-1440, 1440, 0.5] });
  A('width', '장평 Width', 50, 180, '%', (it, v, k) => { it.sx *= Math.max(0.001, lerp(1, v / 100, k)); }, { range: [-400, 1000, 1] });
  A('height', '글자 높이 Height', 60, 160, '%', (it, v, k) => { it.sy *= Math.max(0.001, lerp(1, v / 100, k)); }, { range: [-400, 1000, 1] });
  A('skew', '기울기 Skew', -20, 20, '°', (it, v, k) => { it.skew += v * k; }, { range: [-85, 85, 0.5] });
  A('baseline', '기준선 이동 Baseline', -30, 30, 'pt', (it, v, k) => { it.bshift += v * k; }, { range: [-2000, 2000, 0.5] });
  A('offsetX', '가로 이동 Offset X', -60, 60, 'pt', (it, v, k) => { it.x += v * k; }, { range: [-4000, 4000, 0.5] });
  A('offsetY', '세로 이동 Offset Y', -60, 60, 'pt', (it, v, k) => { it.y += v * k; }, { range: [-4000, 4000, 0.5] });
  A('opacity', '투명도 Opacity', 1, 0.1, '', (it, v, k) => { it.op *= Math.max(0, Math.min(1, lerp(1, v, k))); }, { range: [0, 1, 0.01] });
  A('tracking', '자간 Tracking', -50, 200, '/1000em', (it, v, k) => { it.tracking += v * k; }, { range: [-1000, 3000, 1] });
  register({
    id: 'color', cat: 'attr', name: '색상 그라데이션 Color', color: true, fromDef: '#111111', toDef: '#e0301e', params: [S('target', '대상', 'fill', [['fill', '채우기'], ['stroke', '외곽선']])],
    apply(it, v, k, eff, t) { const c = mixHex(eff.from, eff.to, t); if (eff.p.target === 'stroke') it.stroke = k >= 1 ? c : mixHex(it.stroke || '#000', c, k); else it.fill = k >= 1 ? c : mixHex(it.fill || '#000', c, k); },
  });
  register({
    id: 'jitter', cat: 'attr', name: '불규칙 변형 Jitter', fromDef: 1, toDef: 1, intensity: true,
    params: [P('pos', '위치 흔들림', 12, 0, 2000, 0.5), P('rot', '회전 흔들림', 20, 0, 720, 0.5), P('scl', '크기 흔들림', 0.25, 0, 5, 0.01), P('wid', '장평 흔들림', 0.2, 0, 5, 0.01), P('skw', '기울기 흔들림', 0, 0, 80, 0.5), P('base', '기준선 흔들림', 0, 0, 500, 0.5), P('seed', '시드', 1, 0, 99999, 1)],
    apply(it, v, k, eff) {
      const r = DF.Rand.rng(it.id + ':' + eff.p.seed); const q = v * k; const p = eff.p;
      it.x += (r() * 2 - 1) * p.pos * q; it.y += (r() * 2 - 1) * p.pos * q; it.rot += (r() * 2 - 1) * p.rot * q;
      it.scale *= Math.max(0.02, 1 + (r() * 2 - 1) * p.scl * q); it.sx *= Math.max(0.02, 1 + (r() * 2 - 1) * p.wid * q);
      it.skew += (r() * 2 - 1) * p.skw * q; it.bshift += (r() * 2 - 1) * p.base * q;
    },
  });
  register({
    id: 'perspective', cat: 'attr', name: '원근 소실점 Perspective', fromDef: 0, toDef: 1, intensity: true,
    params: [P('vx', '소실점 x (0–1)', 0.5, -2, 3, 0.001), P('vy', '소실점 y (0–1)', 0.08, -2, 3, 0.001), P('depth', '깊이', 2.2, 0, 40, 0.01)],
    apply(it, v, k, eff, t, ctx) {
      const Vx = ctx.W * eff.p.vx, Vy = ctx.H * eff.p.vy; const z = eff.p.depth * v * k; const f = 1 / (1 + Math.max(-0.95, z));
      it.x = Vx + (it.x - Vx) * f; it.y = Vy + (it.y - Vy) * f; it.scale *= f;
    },
  });
  register({
    id: 'multivp', cat: 'attr', name: '다중 소실점 Multi-VP', fromDef: 0, toDef: 1, intensity: true,
    params: [P('n', '소실점 수', 3, 2, 6, 1), S('assign', '배정 방식', 'nearest', [['nearest', '가까운 점'], ['week', '주차별'], ['weekday', '요일별'], ['alternate', '번갈아']]), P('depth', '깊이', 1.6, 0, 40, 0.01), P('spread', '소실점 분포', 0.75, 0, 3, 0.01), P('seed', '시드', 2, 0, 99999, 1)],
    apply(it, v, k, eff, t, ctx) {
      const p = eff.p; const r = DF.Rand.rng('mvp' + p.seed); const vps = [];
      for (let i = 0; i < p.n; i++) { const a = r() * 2 * Math.PI, d = r() * p.spread; vps.push([ctx.W * (0.5 + Math.cos(a) * d * 0.5), ctx.H * (0.5 + Math.sin(a) * d * 0.5)]); }
      let idx = 0;
      if (p.assign === 'week') idx = (it.el.rowG || it.el.row || 0) % p.n;
      else if (p.assign === 'weekday') idx = (it.el.col || 0) % p.n;
      else if (p.assign === 'alternate') idx = it.index % p.n;
      else { let bd = Infinity; vps.forEach((q, i) => { const d = Math.hypot(q[0] - it.x, q[1] - it.y); if (d < bd) { bd = d; idx = i; } }); }
      const V = vps[idx]; const f = 1 / (1 + Math.max(-0.95, p.depth * v * k));
      it.x = V[0] + (it.x - V[0]) * f; it.y = V[1] + (it.y - V[1]) * f; it.scale *= f;
    },
  });
  register({
    id: 'compress', cat: 'attr', name: '압축 / 팽창 Compress', fromDef: 1, toDef: 1, intensity: true,
    params: [S('axis', '축', 'x', [['x', '가로'], ['y', '세로'], ['radial', '방사']]), P('cx', '중심 x (0–1)', 0.5, -2, 3, 0.001), P('cy', '중심 y (0–1)', 0.5, -2, 3, 0.001), P('gamma', '감마 (<1 팽창, >1 압축)', 2, 0.05, 8, 0.01), P('range', '영향 범위', 0.6, 0.01, 4, 0.01)],
    apply(it, v, k, eff, t, ctx) {
      const p = eff.p, cx = ctx.W * p.cx, cy = ctx.H * p.cy, D = Math.max(ctx.W, ctx.H) * p.range / 2;
      const g = lerp(1, p.gamma, Math.max(0, v * k));
      const m = (d) => Math.sign(d) * D * Math.pow(Math.abs(d) / D, g);
      if (p.axis === 'x') it.x = cx + m(it.x - cx);
      else if (p.axis === 'y') it.y = cy + m(it.y - cy);
      else { const dx = it.x - cx, dy = it.y - cy, d = Math.hypot(dx, dy); if (d > 0) { const nd = Math.abs(m(d)); it.x = cx + dx / d * nd; it.y = cy + dy / d * nd; } }
    },
  });
  register({
    id: 'spacing', cat: 'attr', name: '간격 증감 Spacing Ramp', fromDef: 1, toDef: 1, intensity: true,
    params: [S('axis', '축', 'x', [['x', '가로'], ['y', '세로'], ['radial', '방사']]), P('rate', '증가율 (음수=감소)', 0.8, -0.99, 10, 0.01), P('cx', '기준 x (0–1)', 0.5, -2, 3, 0.001), P('cy', '기준 y (0–1)', 0.5, -2, 3, 0.001)],
    apply(it, v, k, eff, t, ctx) {
      const p = eff.p, cx = ctx.W * p.cx, cy = ctx.H * p.cy, D = Math.max(ctx.W, ctx.H) / 2;
      const f = (d) => d * (1 + p.rate * v * k * Math.abs(d) / D);
      if (p.axis === 'x') it.x = cx + f(it.x - cx); else if (p.axis === 'y') it.y = cy + f(it.y - cy);
      else { it.x = cx + f(it.x - cx); it.y = cy + f(it.y - cy); }
    },
  });
  register({
    id: 'attract', cat: 'attr', name: '집중 / 흩어짐 Attract', fromDef: 1, toDef: 1, intensity: true,
    params: [P('ax', '지점 x (0–1)', 0.3, -2, 3, 0.001), P('ay', '지점 y (0–1)', 0.7, -2, 3, 0.001), P('str', '강도 (음수=흩어짐)', 0.6, -3, 1, 0.01), P('rad', '영향 반경 (0=전체)', 0.5, 0, 4, 0.01), P('shrink', '집중 시 축소', 0.4, 0, 1, 0.01)],
    apply(it, v, k, eff, t, ctx) {
      const p = eff.p, ax = ctx.W * p.ax, ay = ctx.H * p.ay, d = Math.hypot(it.x - ax, it.y - ay);
      const Rr = p.rad * Math.max(ctx.W, ctx.H); const fall = p.rad > 0 ? Math.exp(-(d * d) / (Rr * Rr)) : 1;
      const s = p.str * v * k * fall;
      it.x += (ax - it.x) * s; it.y += (ay - it.y) * s;
      if (s > 0) it.scale *= 1 - p.shrink * s;
    },
  });

  /* =================== FIELD (DISTORTION) EFFECTS =================== */
  const centerParams = () => [P('cx', '중심 x (0–1)', 0.5, -2, 3, 0.001), P('cy', '중심 y (0–1)', 0.5, -2, 3, 0.001)];
  const F = (id, name, params, make) => register({ id, cat: 'field', name, params, make, fromDef: 1, toDef: 1, intensity: true });
  function radialField(p, ctx, fn) {
    const cx = ctx.W * p.cx, cy = ctx.H * p.cy, Rr = Math.max(1, Math.min(ctx.W, ctx.H) * p.rad);
    return (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r < 1e-9) return [x, y]; const nr = fn(r / Rr) * Rr; return [cx + dx / r * nr, cy + dy / r * nr]; };
  }
  F('wave', '웨이브 Wave', [S('axis', '방향', 'y', [['y', '세로 진동 (x 따라)'], ['x', '가로 진동 (y 따라)'], ['radial', '동심 파동']]), P('amp', '진폭', 30, -2000, 2000, 0.5), P('len', '파장', 260, 2, 6000, 1), P('phase', '위상', 0, -360, 360, 1), ...centerParams()],
    (p, ctx) => {
      const k = (2 * Math.PI) / p.len, ph = p.phase * R, cx = ctx.W * p.cx, cy = ctx.H * p.cy;
      if (p.axis === 'x') return (x, y) => [x + p.amp * Math.sin(k * y + ph), y];
      if (p.axis === 'radial') return (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) || 1e-9; const nr = r + p.amp * Math.sin(k * r + ph); return [cx + dx / r * nr, cy + dy / r * nr]; };
      return (x, y) => [x, y + p.amp * Math.sin(k * x + ph)];
    });
  F('sphere', '구면 왜곡 Sphere', [...centerParams(), P('rad', '반지름 (화면 비율)', 0.42, 0.01, 4, 0.001), P('str', '강도', 1, -1, 1, 0.01)],
    (p, ctx) => radialField(p, ctx, (r) => { if (r >= 1) return r; const s = Math.max(0.0001, Math.abs(p.str)); const m = Math.sin(r * Math.PI / 2 * s) / Math.sin(Math.PI / 2 * s); return p.str >= 0 ? lerp(r, m, 1) : lerp(r, Math.asin(Math.min(1, r * Math.sin(Math.PI / 2 * s))) / (Math.PI / 2 * s), 1); }));
  F('cylinder', '원통 왜곡 Cylinder', [S('axis', '축', 'vertical', [['vertical', '세로축 (가로 압축)'], ['horizontal', '가로축 (세로 압축)']]), ...centerParams(), P('rad', '반지름 (화면 비율)', 0.45, 0.01, 4, 0.001), P('str', '강도', 1, 0, 1, 0.01)],
    (p, ctx) => {
      const cx = ctx.W * p.cx, cy = ctx.H * p.cy, Rr = Math.max(1, Math.min(ctx.W, ctx.H) * p.rad); const s = Math.max(0.001, p.str);
      const m = (d) => { const u = d / Rr; if (Math.abs(u) >= 1) return d; return Math.sin(u * Math.PI / 2 * s) / Math.sin(Math.PI / 2 * s) * Rr; };
      return p.axis === 'vertical' ? (x, y) => [cx + m(x - cx), y] : (x, y) => [x, cy + m(y - cy)];
    });
  F('convex', '볼록렌즈 Convex', [...centerParams(), P('rad', '반지름', 0.35, 0.01, 4, 0.001), P('str', '강도', 0.6, 0, 5, 0.01)],
    (p, ctx) => radialField(p, ctx, (r) => (r >= 1 ? r : Math.pow(r, 1 / (1 + p.str)))));
  F('concave', '오목렌즈 Concave', [...centerParams(), P('rad', '반지름', 0.35, 0.01, 4, 0.001), P('str', '강도', 0.8, 0, 5, 0.01)],
    (p, ctx) => radialField(p, ctx, (r) => (r >= 1 ? r : Math.pow(r, 1 + p.str))));
  F('fisheye', '어안렌즈 Fisheye', [...centerParams(), P('rad', '반지름', 0.5, 0.01, 4, 0.001), P('str', '강도', 3, 0.01, 30, 0.01)],
    (p, ctx) => radialField(p, ctx, (r) => Math.atan(p.str * r) / Math.atan(p.str)));
  F('twirl', '소용돌이 Twirl', [...centerParams(), P('rad', '반지름', 0.45, 0.01, 4, 0.001), P('angle', '회전 각도', 120, -1440, 1440, 1)],
    (p, ctx) => { const cx = ctx.W * p.cx, cy = ctx.H * p.cy, Rr = Math.max(1, Math.min(ctx.W, ctx.H) * p.rad); return (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r >= Rr) return [x, y]; const a = p.angle * R * Math.pow(1 - r / Rr, 2); const c = Math.cos(a), s = Math.sin(a); return [cx + dx * c - dy * s, cy + dx * s + dy * c]; }; });
  F('pinch', '핀치 / 팽창 Pinch', [...centerParams(), P('rad', '반지름', 0.4, 0.01, 4, 0.001), P('amt', '양 (+핀치 / −팽창)', 0.6, -1, 1, 0.01)],
    (p, ctx) => radialField(p, ctx, (r) => (r >= 1 ? r : r * (1 - p.amt * Math.pow(1 - r, 2) * 0.9))));
  F('cloth', '천 · 종이 휨 Cloth', [P('a1', '주름 진폭 1', 26, -1000, 1000, 0.5), P('l1', '주름 파장 1', 420, 5, 6000, 1), P('a2', '주름 진폭 2', 14, -1000, 1000, 0.5), P('l2', '주름 파장 2', 190, 5, 6000, 1), P('angle', '주름 방향', 24, -180, 180, 0.5), P('phase', '위상', 0, -360, 360, 1)],
    (p) => { const a = p.angle * R, c = Math.cos(a), s = Math.sin(a), ph = p.phase * R; return (x, y) => { const u = x * c + y * s, v = -x * s + y * c; const dv = p.a1 * Math.sin((2 * Math.PI * u) / p.l1 + ph) + p.a2 * Math.sin((2 * Math.PI * (u * 0.6 + v * 0.8)) / p.l2 + ph * 1.7); const du = p.a2 * 0.6 * Math.sin((2 * Math.PI * v) / p.l2 + ph); return [x + du * c - dv * s, y + du * s + dv * c]; }; });
  F('noisewarp', '노이즈 왜곡 Noise Warp', [P('amp', '진폭', 24, 0, 2000, 0.5), P('scale', '노이즈 크기', 160, 4, 6000, 1), P('seed', '시드', 3, 0, 99999, 1)],
    (p) => (x, y) => [x + p.amp * noise2(x / p.scale, y / p.scale, p.seed), y + p.amp * noise2(x / p.scale + 31.7, y / p.scale - 17.3, p.seed + 9)]);
  F('meshwarp', '메쉬 왜곡 Mesh', [P('n', '메쉬 분할', 4, 1, 20, 1), P('amp', '노드 이동량', 60, 0, 2000, 0.5), P('seed', '시드', 6, 0, 99999, 1)],
    (p, ctx) => {
      const n = Math.max(1, p.n | 0), r = DF.Rand.rng('mesh' + p.seed); const off = [];
      for (let j = 0; j <= n; j++) { off.push([]); for (let i = 0; i <= n; i++) off[j].push([(r() * 2 - 1) * p.amp, (r() * 2 - 1) * p.amp]); }
      const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      const g = (j, i, k) => off[Math.max(0, Math.min(n, j))][Math.max(0, Math.min(n, i))][k];
      return (x, y) => {
        const u = Math.max(0, Math.min(n - 1e-6, (x / ctx.W) * n)), v = Math.max(0, Math.min(n - 1e-6, (y / ctx.H) * n));
        const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j; const res = [0, 0];
        for (let k = 0; k < 2; k++) { const rows = []; for (let jj = -1; jj <= 2; jj++) rows.push(cr(g(j + jj, i - 1, k), g(j + jj, i, k), g(j + jj, i + 1, k), g(j + jj, i + 2, k), fu)); res[k] = cr(rows[0], rows[1], rows[2], rows[3], fv); }
        return [x + res[0], y + res[1]];
      };
    });

  /* =================== GLYPH (LOCAL OUTLINE) EFFECTS =================== */
  const G = (id, name, params, make) => register({ id, cat: 'glyph', name, params, make, fromDef: 1, toDef: 1, intensity: true });
  // make(p, k, info) → (u,v) => [u,v]; info: {em, b:{x0,y0,x1,y1}, id}
  G('stretch', '늘이기 · 압축 Stretch', [P('sx', '가로 배율', 1, -10, 10, 0.01), P('sy', '세로 배율', 1.8, -10, 10, 0.01), S('anchor', '기준점', 'bottom', [['bottom', '아래'], ['center', '중앙'], ['top', '위']])],
    (p, k, I) => { const ay = p.anchor === 'top' ? I.b.y0 : p.anchor === 'center' ? (I.b.y0 + I.b.y1) / 2 : I.b.y1; const sx = lerp(1, p.sx, k), sy = lerp(1, p.sy, k); return (u, v) => [u * sx, ay + (v - ay) * sy]; });
  G('taper', '상하 폭 변형 Taper', [P('top', '상단 폭', 0.5, -5, 10, 0.01), P('bottom', '하단 폭', 1.5, -5, 10, 0.01)],
    (p, k, I) => { const h = I.b.y1 - I.b.y0 || 1; const cx = (I.b.x0 + I.b.x1) / 2; return (u, v) => { const t = (v - I.b.y0) / h; const w = lerp(1, lerp(p.top, p.bottom, t), k); return [cx + (u - cx) * w, v]; }; });
  G('bend', '곡선 휘기 Arc Bend', [P('angle', '휘는 각도', 90, -720, 720, 0.5)],
    (p, k, I) => {
      const a = p.angle * k * R; const w = I.b.x1 - I.b.x0 || 1; if (Math.abs(a) < 1e-4) return (u, v) => [u, v];
      const Rr = w / a; const cx = (I.b.x0 + I.b.x1) / 2, base = I.b.y1;
      return (u, v) => { const th = (u - cx) / Rr; const rr = Rr - (v - base); return [cx + Math.sin(th) * rr, base + Rr - Math.cos(th) * rr]; };
    });
  G('keystone', '원근 형태 Keystone', [P('rx', 'X축 회전', 45, -89, 89, 0.5), P('ry', 'Y축 회전', 0, -89, 89, 0.5), P('focal', '초점 (em)', 3, 0.3, 50, 0.01)],
    (p, k, I) => { const ax = p.rx * k * R, ay = p.ry * k * R, f = p.focal * I.em; const cx = (I.b.x0 + I.b.x1) / 2, cy = (I.b.y0 + I.b.y1) / 2;
      return (u, v) => { let x = u - cx, y = v - cy, z = 0; let y2 = y * Math.cos(ax) - z * Math.sin(ax), z2 = y * Math.sin(ax) + z * Math.cos(ax); y = y2; z = z2; const x2 = x * Math.cos(ay) + z * Math.sin(ay); z = -x * Math.sin(ay) + z * Math.cos(ay); x = x2; const s = f / Math.max(f * 0.05, f + z); return [cx + x * s, cy + y * s]; }; });
  G('gsphere', '구면 글자 Sphere', [P('str', '볼록 강도', 0.9, -1, 1, 0.01)],
    (p, k, I) => { const cx = (I.b.x0 + I.b.x1) / 2, cy = (I.b.y0 + I.b.y1) / 2, Rr = Math.max(I.b.x1 - I.b.x0, I.b.y1 - I.b.y0) / 2 * 1.08 || 1; const s = Math.max(0.001, Math.abs(p.str * k));
      return (u, v) => { const dx = u - cx, dy = v - cy, r = Math.hypot(dx, dy) / Rr; if (r < 1e-9 || r >= 1) return [u, v]; const nr = p.str * k >= 0 ? Math.sin(r * Math.PI / 2 * s) / Math.sin(Math.PI / 2 * s) : Math.asin(Math.min(1, r * Math.sin(Math.PI / 2 * s))) / (Math.PI / 2 * s); return [cx + dx / r * nr, cy + dy / r * nr]; }; });
  G('gwave', '물결 글자 Wave', [S('axis', '방향', 'y', [['y', '세로 진동'], ['x', '가로 진동']]), P('amp', '진폭 (em)', 0.08, -3, 3, 0.001), P('freq', '주파수 (회/em)', 1.5, 0, 30, 0.01), P('phase', '위상', 0, -360, 360, 1), P('perItem', '날짜별 위상차', 0, -360, 360, 1)],
    (p, k, I) => { const A = p.amp * I.em * k, f = (2 * Math.PI * p.freq) / I.em, ph = (p.phase + p.perItem * (I.index || 0)) * R; return p.axis === 'x' ? (u, v) => [u + A * Math.sin(f * v + ph), v] : (u, v) => [u, v + A * Math.sin(f * u + ph)]; });
  G('asym', '비대칭 왜곡 Asymmetric', [P('a', '가로 휨 (상단)', 0.35, -5, 5, 0.01), P('b', '세로 휨 (우측)', 0.15, -5, 5, 0.01)],
    (p, k, I) => { const cx = I.b.x0, cy = I.b.y1, w = (I.b.x1 - I.b.x0) || 1, h = (I.b.y1 - I.b.y0) || 1; return (u, v) => { const tx = (u - cx) / w, ty = (cy - v) / h; return [u + p.a * k * ty * ty * w, v - p.b * k * tx * tx * h]; }; });
  G('twist', '비틀기 Twist', [P('angle', '비틀림 각도', 40, -720, 720, 0.5)],
    (p, k, I) => { const cx = (I.b.x0 + I.b.x1) / 2, cy = (I.b.y0 + I.b.y1) / 2, h = (I.b.y1 - I.b.y0) || 1; return (u, v) => { const a = ((cy - v) / h) * p.angle * k * R; const c = Math.cos(a), s = Math.sin(a), dx = u - cx; return [cx + dx * c, v + dx * s * 0.35]; }; });
  G('gnoise', '숫자별 불규칙 변형 Noise', [P('amp', '진폭 (em)', 0.06, 0, 3, 0.001), P('scale', '노이즈 크기 (em)', 0.35, 0.01, 10, 0.01), P('seed', '시드', 1, 0, 99999, 1)],
    (p, k, I) => { const A = p.amp * I.em * k, sc = p.scale * I.em, sd = DF.Rand.hashStr(I.id + ':' + p.seed) % 100000; return (u, v) => [u + A * noise2(u / sc, v / sc, sd), v + A * noise2(u / sc + 13.1, v / sc - 7.7, sd + 3)]; });
  G('gmesh', '글자 메쉬 왜곡 Mesh', [P('n', '분할', 3, 1, 12, 1), P('amp', '노드 이동 (em)', 0.12, 0, 3, 0.001), S('share', '변형 공유', 'each', [['each', '날짜마다 다르게'], ['shared', '모두 동일']]), P('seed', '시드', 4, 0, 99999, 1)],
    (p, k, I) => {
      const n = Math.max(1, p.n | 0); const r = DF.Rand.rng((p.share === 'shared' ? 'gm' : I.id) + ':' + p.seed); const A = p.amp * I.em * k; const off = [];
      for (let j = 0; j <= n; j++) { off.push([]); for (let i = 0; i <= n; i++) off[j].push([(r() * 2 - 1) * A, (r() * 2 - 1) * A]); }
      const w = (I.b.x1 - I.b.x0) || 1, h = (I.b.y1 - I.b.y0) || 1;
      return (u, v) => { const fu = Math.max(0, Math.min(n - 1e-6, ((u - I.b.x0) / w) * n)), fv = Math.max(0, Math.min(n - 1e-6, ((v - I.b.y0) / h) * n)); const i = Math.floor(fu), j = Math.floor(fv), a = fu - i, b = fv - j; const g = (jj, ii, kk) => off[jj][ii][kk]; const ip = (kk) => lerp(lerp(g(j, i, kk), g(j, i + 1, kk), a), lerp(g(j + 1, i, kk), g(j + 1, i + 1, kk), a), b); return [u + ip(0), v + ip(1)]; };
    });

  /* ---------- instance creation & pipeline ---------- */
  let uidc = 0;
  function create(type) {
    const d = byId[type];
    const p = {}; (d.params || []).forEach((q) => { p[q.k] = q.def; });
    return {
      uid: 'e' + Date.now().toString(36) + (uidc++), type, on: true, amount: 1, mode: d.cat === 'field' ? 'outline' : d.cat === 'glyph' ? 'outline' : 'position',
      from: d.fromDef, to: d.toDef, driver: d.intensity ? 'const' : 'seq', curve: { type: 'linear', k: 3, freq: 1, phase: 0, steps: 4, pts: [[0, 0], [1, 1]], invert: false },
      scope: { kinds: ['day'], cat: 'all', min: 0, max: 1 }, p, open: true, seed: 0,
      follow: { scale: 1, rot: 0 },
    };
  }

  function apply(items, effects, ctx) {
    const seqNorm = (() => {
      let max = 1; items.forEach((it) => { const s = it.el.seq != null ? it.el.seq : it.index; if (s > max) max = s; });
      return (it) => (it.el.seq != null ? it.el.seq : it.index) / max;
    })();
    ctx.seqNorm = seqNorm;
    (effects || []).forEach((eff) => {
      if (!eff.on) return;
      const d = byId[eff.type]; if (!d) return;
      const p = {}; (d.params || []).forEach((q) => { p[q.k] = eff.p && eff.p[q.k] !== undefined ? eff.p[q.k] : q.def; });
      const E = Object.assign({}, eff, { p });
      const scoped = items.filter((it) => !it.hidden && inScope(it, eff.scope, ctx));
      if (!scoped.length) return;
      const tv = driverValues(scoped, eff, ctx);
      const k = eff.amount == null ? 1 : eff.amount;
      if (d.cat === 'attr') {
        scoped.forEach((it) => {
          const t = curveFn(eff.curve, tv.get(it.id) || 0, it.id, ctx.seed);
          const v = d.color ? t : lerp(+eff.from, +eff.to, t);
          d.apply(it, v, k, E, t, ctx);
        });
      } else if (d.cat === 'field') {
        const field = d.make(p, ctx);
        scoped.forEach((it) => {
          const t = curveFn(eff.curve, tv.get(it.id) || 0, it.id, ctx.seed);
          const kk = k * lerp(+eff.from, +eff.to, t);
          if (Math.abs(kk) < 1e-6) return;
          if (eff.mode === 'outline') it.warps.push({ f: field, k: kk });
          else {
            const [nx, ny] = field(it.x, it.y);
            const tx = it.x + (nx - it.x) * kk, ty = it.y + (ny - it.y) * kk;
            const fs = eff.follow || {};
            if (fs.scale || fs.rot) {
              const e = 2; const [ax, ay] = field(it.x + e, it.y), [bx, by] = field(it.x, it.y + e);
              const jx = [(ax - nx) / e, (ay - ny) / e], jy = [(bx - nx) / e, (by - ny) / e];
              const det = Math.abs(jx[0] * jy[1] - jx[1] * jy[0]);
              if (fs.scale) it.scale *= lerp(1, Math.sqrt(Math.max(0.0001, det)), fs.scale * Math.min(1, Math.abs(kk)));
              if (fs.rot) it.rot += Math.atan2(jx[1], jx[0]) / R * fs.rot * kk;
            }
            it.x = tx; it.y = ty;
          }
        });
      } else if (d.cat === 'glyph') {
        scoped.forEach((it) => {
          const t = curveFn(eff.curve, tv.get(it.id) || 0, it.id, ctx.seed);
          const kk = k * lerp(+eff.from, +eff.to, t);
          if (Math.abs(kk) < 1e-6) return;
          it.deforms.push({ make: d.make, p, k: kk });
        });
      }
    });
  }

  DF.Effects = { register, list: reg, byId, create, apply, curveFn, DRIVERS, CURVES, mixHex, hexToRgb, rgbToHex, noise2,
    CATS: [['attr', '위치 · 속성 효과'], ['field', '필드 왜곡 (위치 / 윤곽선)'], ['glyph', '글리프 윤곽선 변형']],
    SCOPE_CATS: [['all', '전체'], ['weekday', '평일'], ['sat', '토요일'], ['sun', '일요일'], ['weekend', '주말'], ['holiday', '공휴일'], ['offday', '주말+공휴일'], ['hi', '강조 날짜'], ['other', '이전/다음 달'], ['odd', '홀수'], ['even', '짝수'], ['selected', '선택한 오브젝트'], ['unselected', '선택 제외']] };
})();
