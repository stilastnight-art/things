/* Dateflow — explore.js : design exploration (random genomes) and graphic breeding (variations) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const pickW = (rnd, arr) => { const tot = arr.reduce((s, a) => s + a[1], 0); let r = rnd() * tot; for (const a of arr) { r -= a[1]; if (r <= 0) return a[0]; } return arr[0][0]; };
  const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
  const clampP = (q, v) => { if (q.min != null) v = Math.max(q.min, v); if (q.max != null) v = Math.min(q.max, v); if (q.step >= 1) v = Math.round(v); else if (q.step) v = Math.round(v / q.step) * q.step; return +v.toFixed(4); };

  const FONT_POOL = ['inter', 'inter-black', 'inter-thin', 'archivo-black', 'anton', 'roboto-var', 'lm-roman', 'crimson-italic', 'anonymous-pro'];
  const LAYOUT_W = [['grid', 4], ['vertical', 2], ['stair', 3], ['diagonal', 3], ['deconstruct', 3], ['unequal', 3], ['continuous', 2], ['zigzag', 2], ['cascade', 4], ['perspective', 4], ['circle', 3], ['ellipse', 2], ['concentric', 3], ['radial', 3], ['fan', 4], ['spiral', 3], ['orbit', 2], ['fandeck', 2], ['wave', 3], ['sphere', 3], ['cylinder', 3], ['bezier', 2], ['drawn', 1], ['scatter', 2], ['cluster', 2], ['silhouette', 3], ['dense', 3], ['ruler', 1], ['planner', 1], ['yearwheel', 1]];
  const FX_ATTR = [['scale', 4], ['rotate', 3], ['width', 3], ['height', 1], ['skew', 1], ['jitter', 3], ['opacity', 2], ['perspective', 3], ['multivp', 1], ['compress', 2], ['spacing', 2], ['attract', 2], ['baseline', 1], ['tracking', 1], ['color', 1]];
  const FX_FIELD = [['wave', 3], ['sphere', 3], ['cylinder', 2], ['convex', 2], ['concave', 1], ['fisheye', 2], ['twirl', 2], ['pinch', 2], ['cloth', 2], ['noisewarp', 2], ['meshwarp', 2]];
  const FX_GLYPH = [['taper', 3], ['bend', 2], ['keystone', 3], ['gsphere', 2], ['gwave', 2], ['asym', 2], ['gnoise', 2], ['gmesh', 2], ['stretch', 3], ['twist', 1]];
  const DRV = [['seq', 4], ['weekday', 3], ['week', 3], ['x', 2], ['y', 2], ['dist', 3], ['random', 2], ['angle', 1], ['dom', 1]];
  const CRV = [['linear', 4], ['exp', 2], ['log', 1], ['sin', 2], ['cos', 1], ['step', 2], ['pingpong', 1], ['smooth', 2], ['random', 1]];

  function randParam(q, rnd, spreadMul) {
    if (q.type === 'select') return pick(rnd, q.options)[0];
    if (q.type === 'text' || q.type === 'font') return q.def;
    if (/seed/i.test(q.k)) return Math.floor(rnd() * 9999);
    if (q.min === 0 && q.max === 1 && q.step === 1) return rnd() < 0.5 ? 0 : 1;
    const span = (q.max - q.min);
    const spread = Math.max(Math.abs(q.def) * 0.75, span * 0.06) * spreadMul;
    return clampP(q, q.def + (rnd() * 2 - 1) * spread);
  }
  function mutateParam(q, v, rnd, strength) {
    if (q.type === 'select') return rnd() < 0.25 * strength ? pick(rnd, q.options)[0] : v;
    if (q.type === 'text' || q.type === 'font') return v;
    if (/seed/i.test(q.k)) return rnd() < 0.5 * strength ? Math.floor(rnd() * 9999) : v;
    if (q.min === 0 && q.max === 1 && q.step === 1) return rnd() < 0.2 * strength ? 1 - v : v;
    const span = q.max - q.min;
    const spread = Math.max(Math.abs(v) * 0.5, Math.abs(q.def) * 0.3, span * 0.03) * strength;
    return clampP(q, v + (rnd() * 2 - 1) * spread);
  }

  /* safe random ranges — keep generated glyph/field distortions readable (manual editing can still go further) */
  const SAFE = {
    taper: { top: [0.3, 2], bottom: [0.3, 2] }, stretch: { sx: [0.45, 2.2], sy: [0.45, 2.6] }, keystone: { rx: [-55, 55], ry: [-50, 50], focal: [1.6, 8] },
    gsphere: { str: [-0.5, 1] }, gwave: { amp: [-0.12, 0.12], freq: [0.3, 3.5] }, asym: { a: [-0.7, 0.7], b: [-0.5, 0.5] }, twist: { angle: [-80, 80] },
    gnoise: { amp: [0, 0.1], scale: [0.2, 1.5] }, gmesh: { amp: [0, 0.18], n: [2, 5] }, bend: { angle: [-150, 150] },
    sphere: { rad: [0.22, 0.6], str: [-0.7, 1] }, cylinder: { rad: [0.25, 0.7] }, convex: { str: [0.1, 1.8], rad: [0.15, 0.6] }, concave: { str: [0.1, 1.8], rad: [0.15, 0.6] },
    fisheye: { str: [0.6, 7] }, twirl: { angle: [-280, 280], rad: [0.2, 0.7] }, pinch: { amt: [-0.75, 0.75] }, wave: { amp: [-50, 50], len: [120, 900] },
    cloth: { a1: [-45, 45], a2: [-25, 25], l1: [150, 900], l2: [80, 500] }, noisewarp: { amp: [0, 40], scale: [60, 600] }, meshwarp: { amp: [0, 80], n: [2, 6] },
    jitter: { pos: [0, 40], rot: [0, 60], scl: [0, 0.5], wid: [0, 0.5], skw: [0, 15], base: [0, 30] }, perspective: { depth: [0.3, 4] }, multivp: { depth: [0.3, 3] },
    attract: { str: [-0.8, 0.8] }, spacing: { rate: [-0.7, 2] }, compress: { gamma: [0.35, 3] },
  };
  function clampSafe(e) {
    const r = SAFE[e.type]; if (!r) return e;
    for (const k in r) if (typeof e.p[k] === 'number') e.p[k] = +Math.max(r[k][0], Math.min(r[k][1], e.p[k])).toFixed(4);
    const d = DF.Effects.byId[e.type];
    if (d && d.cat !== 'attr') { e.amount = Math.min(e.amount, 1.15); e.from = Math.max(-0.2, Math.min(1.3, +e.from)); e.to = Math.max(-0.2, Math.min(1.3, +e.to)); }
    if (d && d.cat === 'glyph') e.scope.kinds = ['day'];
    return e;
  }
  function randomEffect(type, rnd, X) {
    const e = DF.Effects.create(type); const d = DF.Effects.byId[type];
    (d.params || []).forEach((q) => { e.p[q.k] = randParam(q, rnd, 0.6 + X); });
    e.driver = d.intensity ? (rnd() < 0.5 ? 'const' : pickW(rnd, DRV)) : pickW(rnd, DRV);
    e.curve.type = pickW(rnd, CRV); e.curve.k = +(1 + rnd() * 4).toFixed(2); e.curve.freq = +(0.5 + rnd() * 2.5).toFixed(2); e.curve.steps = 2 + Math.floor(rnd() * 5); e.curve.invert = rnd() < 0.3;
    if (d.cat === 'attr' && !d.color) {
      const r = d.range || [-100, 100, 1];
      const base = (+d.fromDef + +d.toDef) / 2, sp = Math.abs(+d.toDef - +d.fromDef) || 1;
      e.from = +Math.max(r[0], Math.min(r[1], base + (rnd() * 2 - 1) * sp * (0.6 + X))).toFixed(3);
      e.to = +Math.max(r[0], Math.min(r[1], base + (rnd() * 2 - 1) * sp * (0.6 + X))).toFixed(3);
      if (type === 'scale') { e.from = +(0.3 + rnd() * 1.2).toFixed(2); e.to = +(0.6 + rnd() * (1.5 + 2 * X)).toFixed(2); }
      if (type === 'opacity') { e.from = 1; e.to = +(0.08 + rnd() * 0.7).toFixed(2); }
    } else if (d.intensity) {
      e.from = d.cat === 'attr' ? 1 : +(rnd() < 0.5 ? 1 : rnd()).toFixed(2); e.to = +(0.4 + rnd() * 0.8).toFixed(2);
      if (e.driver === 'const') { e.from = 1; e.to = 1; }
    } else if (d.color) { e.from = '#111111'; e.to = pick(rnd, ['#e0301e', '#1d4fd8', '#8a8a8a', '#d9d9d9', '#f2a900']); }
    e.amount = +(0.5 + rnd() * (0.6 + X)).toFixed(2);
    if (d.cat === 'field') e.mode = rnd() < 0.65 ? 'outline' : 'position';
    e.scope.kinds = rnd() < 0.7 ? ['day'] : ['day', 'weekday', 'week'];
    e.open = false;
    return clampSafe(e);
  }

  function fit(state, margin) {
    const sc = DF.Render.computeScene(state, { detail: 3 });
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, n = 0;
    sc.items.forEach((it) => { if (it.hidden || !it.bbox) return; n++; a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
    if (!n || !isFinite(a)) return state;
    const m = margin == null ? 0.08 : margin;
    const W = state.canvas.w, H = state.canvas.h;
    const bw = c - a, bh = d - b;
    const f = Math.min((W * (1 - 2 * m)) / Math.max(1, bw), (H * (1 - 2 * m)) / Math.max(1, bh));
    const g = state.layout.global;
    const cx = (a + c) / 2, cy = (b + d) / 2;
    // scale about canvas centre + global offset, then recentre
    const ox = W / 2 + g.x, oy = H / 2 + g.y;
    g.scale = +(g.scale * f).toFixed(5);
    g.x = +(g.x + (ox + (cx - ox) * f) * -1 + W / 2).toFixed(2) ;
    g.y = +(g.y + (oy + (cy - oy) * f) * -1 + H / 2).toFixed(2);
    return state;
  }

  /* ---------- style directions ---------- */
  const STYLES = [
    { id: 'grid', name: '그리드 · 모더니즘', en: 'Modernist Grid',
      layouts: [['grid', 5], ['vertical', 2], ['unequal', 3], ['stair', 2], ['diagonal', 1], ['zigzag', 1], ['planner', 3], ['ruler', 2]],
      fx: [0, 1.2], cat: [['attr', 6], ['field', 0.5], ['glyph', 0.5]], attr: [['scale', 2], ['width', 2], ['opacity', 2], ['baseline', 1], ['tracking', 1], ['color', 1]],
      fonts: ['inter', 'inter-black', 'archivo-black', 'roboto-var', 'anonymous-pro', 'inter-thin'], size: [22, 72], track: [-30, 40], aux: 0.5, auxPool: ['groupBox', 'itemBox', 'hline', 'border', 'grid'], tame: true },
    { id: 'scale', name: '스케일 · 원근', en: 'Scale & Perspective',
      layouts: [['cascade', 5], ['perspective', 5], ['unequal', 1], ['stair', 1]],
      fx: [1, 2.5], cat: [['attr', 6], ['field', 1], ['glyph', 1]], attr: [['scale', 4], ['perspective', 4], ['multivp', 2], ['compress', 2], ['spacing', 3], ['width', 1]],
      fonts: ['inter-black', 'archivo-black', 'anton', 'inter', 'roboto-var'], size: [30, 100], track: [-50, 20] },
    { id: 'radial', name: '원형 · 방사', en: 'Circular & Radial',
      layouts: [['circle', 3], ['ellipse', 2], ['concentric', 4], ['radial', 4], ['fan', 4], ['spiral', 3], ['orbit', 2], ['fandeck', 2], ['yearwheel', 3]],
      fx: [0, 2], cat: [['attr', 5], ['field', 2], ['glyph', 1]], attr: [['scale', 3], ['rotate', 2], ['opacity', 2], ['twirl', 0]],
      field: [['twirl', 3], ['fisheye', 2], ['convex', 2], ['wave', 1]],
      fonts: ['inter', 'lm-roman', 'anton', 'inter-black', 'crimson-italic', 'roboto-var'], size: [16, 64], track: [-20, 60], aux: 0.45, auxPool: ['itemTicks', 'ticks', 'ellipse', 'connect'] },
    { id: 'flow', name: '곡선 · 흐름', en: 'Curves & Flow',
      layouts: [['wave', 4], ['bezier', 4], ['drawn', 3], ['continuous', 2], ['spiral', 2], ['cylinder', 2], ['zigzag', 1]],
      fx: [1, 2.5], cat: [['attr', 3], ['field', 4], ['glyph', 2]], attr: [['scale', 3], ['opacity', 2], ['rotate', 1]],
      field: [['wave', 4], ['cloth', 4], ['noisewarp', 3], ['twirl', 1]], glyph: [['bend', 3], ['gwave', 3], ['stretch', 1]],
      fonts: ['lm-roman', 'crimson-italic', 'inter', 'roboto-var', 'anton'], size: [24, 80], track: [-30, 40] },
    { id: 'distort', name: '왜곡 · 변형', en: 'Distortion',
      layouts: [['grid', 4], ['cascade', 2], ['vertical', 1], ['circle', 1], ['dense', 1], ['stair', 1]],
      fx: [2, 4], cat: [['attr', 1], ['field', 4], ['glyph', 4]], outline: 0.95,
      fonts: ['archivo-black', 'inter-black', 'anton', 'roboto-var'], size: [44, 120], track: [-60, 10] },
    { id: 'scatter', name: '해체 · 흩뿌림', en: 'Deconstructed',
      layouts: [['deconstruct', 4], ['scatter', 4], ['cluster', 3], ['silhouette', 3]],
      fx: [1, 3], cat: [['attr', 5], ['field', 1], ['glyph', 2]], attr: [['jitter', 5], ['rotate', 2], ['width', 3], ['scale', 2], ['attract', 2]],
      fonts: ['archivo-black', 'anton', 'inter-black', 'lm-roman', 'anonymous-pro'], size: [26, 90], track: [-40, 60] },
    { id: 'dense', name: '밀집 · 중첩', en: 'Dense Overlap',
      layouts: [['dense', 5], ['grid', 2], ['cascade', 1], ['cluster', 1]],
      fx: [1, 2.5], cat: [['attr', 4], ['field', 1], ['glyph', 3]], attr: [['scale', 3], ['jitter', 3], ['opacity', 2], ['width', 2]],
      fonts: ['anton', 'archivo-black', 'inter-black'], size: [80, 160], track: [-160, -60], dense: true },
    { id: 'minimal', name: '미니멀 · 여백', en: 'Minimal & Space',
      layouts: [['grid', 4], ['continuous', 3], ['ruler', 2], ['circle', 1], ['vertical', 2]],
      fx: [0, 0.6], cat: [['attr', 1]], attr: [['opacity', 2], ['scale', 1]],
      fonts: ['inter', 'inter-thin', 'lm-roman', 'anonymous-pro'], size: [7, 18], track: [0, 80], minimal: true, tame: true },
  ];
  const FONT_GROUPS = {
    sans: ['inter', 'inter-thin', 'roboto-var'], heavy: ['inter-black', 'archivo-black'], condensed: ['anton', 'roboto-var'],
    serif: ['lm-roman', 'crimson-italic'], mono: ['anonymous-pro'],
  };
  const DATA_PRESETS = {
    month: { mode: 'month' },
    yearCells: { mode: 'year', yearArrange: 'single', yearCells: 'cells' },
    yearFlow: { mode: 'year', yearArrange: 'single', yearCells: 'continuous' },
  };
  const COLOR_BG = ['#e8452c', '#ee4b37', '#9c8448', '#1d4fd8', '#2f6b4f', '#f2a900', '#d9d4c7'];

  function applyPalette(s, rnd, mode, X) {
    const T = s.type;
    const set = (ink, paper, acc) => {
      s.canvas.bg = paper; s.canvas.transparent = false;
      Object.values(T).forEach((t) => { t.fill = ink; t.stroke = ink; });
      s.cats.sun.fill = acc; s.cats.holiday.fill = acc; s.cats.hi.fill = acc;
      s.cats.sat.on = false;
    };
    if (mode === 'keep') return;
    if (mode === 'auto') mode = pickW(rnd, [['light', 6], ['dark', 2], ['color', 1 + X], ['accent', 2]]);
    if (mode === 'light') set('#111111', pick(rnd, ['#f2f1ec', '#ffffff', '#ecebe6', '#f6f5f1']), pick(rnd, ['#e0301e', '#e0301e', '#1d4fd8', '#111111']));
    else if (mode === 'dark') set(pick(rnd, ['#f2f1ec', '#ffffff']), pick(rnd, ['#111111', '#1b1b1b', '#24262b', '#262421']), pick(rnd, ['#e0301e', '#e8c86a', '#7aa2ff', '#f2f1ec']));
    else if (mode === 'accent') { set('#111111', pick(rnd, ['#f2f1ec', '#ffffff']), '#e0301e'); T.month.fill = '#e0301e'; if (rnd() < 0.5) T.weekday.fill = '#e0301e'; }
    else if (mode === 'color') { const bg = pick(rnd, COLOR_BG); const light = ['#f2a900', '#d9d4c7'].includes(bg); set(light ? '#111111' : '#ffffff', bg, light ? '#e0301e' : '#111111'); }
    s.cats.sun.on = rnd() < 0.85;
  }

  /** random design from base.
   *  opt: { experimental, style:id|'any', data:'keep'|'month'|'yearCells'|'yearFlow', fonts:'style'|'keep'|'sans'|…|'user'|'any', palette:'auto'|'keep'|'light'|'dark'|'accent'|'color' } */
  function randomize(base, seed, opt) {
    opt = Object.assign({ experimental: 0.5, style: 'any', data: 'keep', fonts: 'style', palette: 'auto' }, opt || {});
    if (opt.keepFonts) opt.fonts = 'keep';
    if (opt.keepColors) opt.palette = 'keep';
    const X = opt.experimental;
    const rnd = DF.Rand.rng('explore:' + seed + ':' + opt.style);
    const s = clone(base);
    s.overrides = {}; s.effects = []; s.seed = Math.floor(rnd() * 9999);
    if (opt.data !== 'keep' && DATA_PRESETS[opt.data]) { Object.assign(s.data, DATA_PRESETS[opt.data]); s.data.page = 0; }
    const yearish = s.data.mode === 'year' || s.data.mode === 'range';
    const ST = STYLES.find((x) => x.id === opt.style) || null;
    const okLayout = ([id]) => DF.Layouts.byId[id] && (yearish || !['planner', 'yearwheel'].includes(id));
    let pool = (ST ? ST.layouts : LAYOUT_W).filter(okLayout);
    if (!pool.length) pool = LAYOUT_W.filter(okLayout);
    const lid = opt.layout || pickW(rnd, pool);
    const L = DF.Layouts.byId[lid];
    const params = {};
    const spreadL = ST && ST.tame ? 0.15 + X * 0.5 : 0.25 + X * 0.8;
    L.params.forEach((q) => { params[q.k] = randParam(q, rnd, spreadL); });
    if (lid === 'drawn') { const pts = []; const n = 4 + Math.floor(rnd() * 5); for (let i = 0; i < n; i++) pts.push([(-0.5 + i / (n - 1)) * 600, (rnd() - 0.5) * 700]); params.points = pts; }
    if (lid === 'perspective' && params.tiltX > 0 && rnd() < 0.7) params.tiltX = -params.tiltX;
    s.layout.id = lid; s.layout.params = params;
    s.layout.global = { x: 0, y: 0, scale: 1, rot: !(ST && ST.tame) && rnd() < 0.15 * X ? Math.round((rnd() * 2 - 1) * 30) : 0 };
    s.layout.header = Object.assign(s.layout.header, { monthDX: 0, monthDY: 0, yearDX: 0, yearDY: 0, monthRot: !(ST && ST.tame) && rnd() < 0.15 ? pick(rnd, [-90, 90]) : 0, yearRot: 0 });
    // effects
    const fr = ST ? ST.fx : [0, 1.5 + 3 * X];
    const nfx = Math.floor(fr[0] + rnd() * (fr[1] - fr[0]) * (0.5 + X) + (ST ? 0 : 0));
    const cats = ST ? ST.cat : [['attr', 5], ['field', 2 + 3 * X], ['glyph', 1 + 3 * X]];
    for (let i = 0; i < nfx; i++) {
      const cat = pickW(rnd, cats);
      const poolF = cat === 'attr' ? (ST && ST.attr ? ST.attr.filter(([t]) => DF.Effects.byId[t]) : FX_ATTR) : cat === 'field' ? (ST && ST.field) || FX_FIELD : (ST && ST.glyph) || FX_GLYPH;
      const e = randomEffect(pickW(rnd, poolF.filter(([, w]) => w > 0)), rnd, X);
      if (ST && ST.outline && DF.Effects.byId[e.type].cat === 'field') e.mode = rnd() < ST.outline ? 'outline' : 'position';
      s.effects.push(e);
    }
    // typography
    const T = s.type;
    if (opt.fonts !== 'keep') {
      let fp = opt.fonts === 'style' ? (ST ? ST.fonts : FONT_POOL) : opt.fonts === 'any' ? FONT_POOL : opt.fonts === 'user' ? DF.Fonts.list().filter((f) => f.source === 'user' && f.font && f.font.hasOutlines).map((f) => f.id) : FONT_GROUPS[opt.fonts] || FONT_POOL;
      if (!fp.length) fp = FONT_POOL;
      const f = pick(rnd, fp);
      T.day.font = f;
      const hf = rnd() < 0.55 ? f : pick(rnd, fp);
      T.weekday.font = hf; T.month.font = rnd() < 0.5 ? f : hf; T.year.font = T.month.font; T.week.font = hf; T.wdtag.font = hf;
      if (f === 'roboto-var' && rnd() < 0.6) T.day.axes = { wght: Math.round(100 + rnd() * 800), wdth: Math.round(75 + rnd() * 25) };
    }
    const sz = ST ? ST.size : [22, 82 + 60 * X];
    const yearMul = s.data.mode === 'year' && s.data.yearCells !== 'cells' ? 0.35 : s.data.mode === 'year' ? 0.6 : 1;
    T.day.size = Math.round((sz[0] + rnd() * (sz[1] - sz[0])) * yearMul * 10) / 10;
    const tr = ST ? ST.track : [-(40 + 80 * X), 40 + 80 * X];
    T.day.tracking = Math.round(tr[0] + rnd() * (tr[1] - tr[0]));
    const wild = ST && ST.tame ? 0.4 : 1;
    T.day.width = rnd() < (0.3 + 0.3 * X) * wild ? Math.round(55 + rnd() * 120) : 100;
    T.day.height = rnd() < 0.15 * X * wild ? Math.round(70 + rnd() * 90) : 100;
    T.day.skew = rnd() < 0.12 * X * wild ? Math.round((rnd() * 2 - 1) * 18) : 0;
    T.weekday.size = Math.max(4, Math.round(T.day.size * (0.18 + rnd() * 0.45)));
    T.month.size = Math.max(5, Math.round(T.day.size * (0.4 + rnd() * (rnd() < 0.2 ? 4 : 1))));
    T.year.size = Math.max(5, Math.round(T.month.size * (0.5 + rnd() * 0.8)));
    T.week.size = Math.max(4, Math.round(T.day.size * 0.2 + 3));
    T.wdtag.size = Math.round(Math.max(4, T.day.size * (0.12 + rnd() * 0.15)));
    if (ST && ST.dense) { T.day.opacity = +(0.7 + rnd() * 0.3).toFixed(2); if (rnd() < 0.6) T.day.blend = 'multiply'; }
    if (ST && ST.minimal && rnd() < 0.5) { T.month.font = pick(rnd, ['inter-thin', 'lm-roman', 'inter']); T.month.size = Math.round(120 + rnd() * 220); }
    s.data.show.wdtag = rnd() < (ST && ST.tame ? 0.1 : 0.18 + 0.15 * X);
    s.data.show.week = rnd() < (ST && ST.id === 'grid' ? 0.4 : 0.15);
    s.data.show.weekday = rnd() < 0.85;
    if (s.data.show.wdtag) { s.layout.header.tagDX = Math.round(T.day.size * 0.55); s.layout.header.tagDY = -Math.round(T.day.size * 0.35); T.wdtag.align = 'left'; }
    const wdP = ['en-1-lower', 'en-1', 'en-upper', 'en-abbr', 'en-2', 'hanja', 'ko-1', 'de-abbr', 'en-full', 'ru-abbr'];
    if (rnd() < 0.5) s.notation.weekday.preset = pick(rnd, wdP);
    if (rnd() < 0.3) s.notation.day.preset = pick(rnd, ['num', 'num2', 'num2', 'num', 'roman', 'cn']);
    if (rnd() < 0.3) s.notation.month.preset = pick(rnd, ['en-full', 'en-upper', 'num', 'num2', 'roman', 'ko', 'de-full']);
    // colour
    applyPalette(s, rnd, opt.palette, X);
    if (opt.palette !== 'keep' && !(ST && ST.tame) && rnd() < 0.12 * X) { T.day.strokeW = +(0.4 + rnd()).toFixed(2); T.day.stroke = T.day.fill; T.day.fill = s.canvas.bg; }
    const auxP = ST && ST.auxPool ? ST.aux : 0.25;
    s.aux = rnd() < auxP ? [Object.assign(DF.Aux.create(pick(rnd, (ST && ST.auxPool) || ['connect', 'itemTicks', 'groupBox', 'border', 'ticks']), s), { sw: 0.6, stroke: s.type.day.fill === s.canvas.bg ? s.type.day.stroke : s.type.day.fill })] : [];
    fit(s);
    if (ST && ST.minimal) { // push into whitespace: shrink and move toward an edge/corner
      const g = s.layout.global; const k = 0.35 + rnd() * 0.3; g.scale *= k;
      g.x = +(g.x * k + (rnd() < 0.5 ? -1 : 1) * s.canvas.w * (0.5 - k / 2 - 0.08) * rnd()).toFixed(1);
      g.y = +(g.y * k + (rnd() < 0.6 ? 1 : -1) * s.canvas.h * (0.5 - k / 2 - 0.08) * (0.4 + rnd() * 0.6)).toFixed(1);
    }
    s._style = ST ? ST.id : null;
    return s;
  }

  /** derive a variation. locks: {layoutType, layoutParams, effects, effectParams, type, color, glyph, aux} */
  function mutate(base, seed, strength, locks) {
    locks = locks || {};
    const k = strength == null ? 0.4 : strength;
    const rnd = DF.Rand.rng('var:' + seed);
    const s = clone(base);
    if (!locks.layoutType && rnd() < 0.12 * k) {
      const lid = pickW(rnd, LAYOUT_W.filter(([id]) => DF.Layouts.byId[id] && !['planner', 'yearwheel', 'drawn'].includes(id)));
      s.layout.id = lid; s.layout.params = {}; DF.Layouts.byId[lid].params.forEach((q) => { s.layout.params[q.k] = randParam(q, rnd, 0.5); });
    } else if (!locks.layoutParams) {
      const L = DF.Layouts.byId[s.layout.id]; const p = DF.Layouts.paramsFor(s.layout.id, s.layout.params);
      L.params.forEach((q) => { if (rnd() < 0.35 + 0.5 * k) p[q.k] = mutateParam(q, p[q.k], rnd, k); });
      if (s.layout.id === 'drawn' && p.points) p.points = p.points.map(([x, y]) => [x + (rnd() * 2 - 1) * 80 * k, y + (rnd() * 2 - 1) * 80 * k]);
      s.layout.params = p;
    }
    const isGlyph = (e) => DF.Effects.byId[e.type] && DF.Effects.byId[e.type].cat === 'glyph';
    if (!locks.effects) {
      if (rnd() < 0.25 * k && s.effects.length) { const cand = s.effects.map((e, i) => i).filter((i) => !(locks.glyph && isGlyph(s.effects[i]))); if (cand.length) s.effects.splice(pick(rnd, cand), 1); }
      if (rnd() < 0.3 * k) { const cat = pickW(rnd, [['attr', 4], ['field', 2], ['glyph', locks.glyph ? 0 : 2]]); s.effects.push(randomEffect(pickW(rnd, cat === 'attr' ? FX_ATTR : cat === 'field' ? FX_FIELD : FX_GLYPH), rnd, k)); }
    }
    if (!locks.effectParams) {
      s.effects.forEach((e) => {
        if (locks.glyph && isGlyph(e)) return;
        const d = DF.Effects.byId[e.type]; if (!d) return;
        (d.params || []).forEach((q) => { if (rnd() < 0.5) e.p[q.k] = mutateParam(q, e.p[q.k] !== undefined ? e.p[q.k] : q.def, rnd, k); });
        if (!d.color) { const r = d.range || [-1e6, 1e6]; if (rnd() < 0.5) e.from = +Math.max(r[0], Math.min(r[1], +e.from + (rnd() * 2 - 1) * Math.max(0.1, Math.abs(+e.from) * 0.5) * k)).toFixed(3); if (rnd() < 0.5) e.to = +Math.max(r[0], Math.min(r[1], +e.to + (rnd() * 2 - 1) * Math.max(0.1, Math.abs(+e.to) * 0.5) * k)).toFixed(3); }
        if (rnd() < 0.4) e.amount = +Math.max(0, e.amount + (rnd() * 2 - 1) * 0.4 * k).toFixed(2);
        if (rnd() < 0.15 * k) e.driver = pickW(rnd, DRV);
        if (rnd() < 0.15 * k) e.curve.type = pickW(rnd, CRV);
        clampSafe(e);
      });
    }
    if (!locks.type) {
      const T = s.type;
      T.day.size = Math.max(4, Math.round(T.day.size * (1 + (rnd() * 2 - 1) * 0.35 * k)));
      T.day.tracking = Math.round(T.day.tracking + (rnd() * 2 - 1) * 60 * k);
      if (rnd() < 0.5) T.day.width = Math.max(10, Math.round(T.day.width * (1 + (rnd() * 2 - 1) * 0.3 * k)));
      if (rnd() < 0.12 * k) { const f = pick(rnd, FONT_POOL); T.day.font = f; if (rnd() < 0.5) { T.month.font = f; T.year.font = f; } }
      T.weekday.size = Math.max(3, Math.round(T.weekday.size * (1 + (rnd() * 2 - 1) * 0.3 * k)));
      T.month.size = Math.max(3, Math.round(T.month.size * (1 + (rnd() * 2 - 1) * 0.4 * k)));
    }
    if (!locks.color && rnd() < 0.12 * k) {
      const acc = pick(rnd, ['#e0301e', '#1d4fd8', '#f05a28', '#111111', '#8a8a8a']);
      s.cats.sun.fill = acc; s.cats.holiday.fill = acc; s.cats.hi.fill = acc;
    }
    s.seed = locks.layoutParams ? s.seed : Math.floor(rnd() * 9999);
    return fit(s);
  }

  /** short human description of a design */
  function describe(s) {
    if (s._brief && DF.Compose) return DF.Compose.describe(s);
    const L = DF.Layouts.byId[s.layout.id];
    const st = s._style ? STYLES.find((x) => x.id === s._style) : null;
    const fx = s.effects.filter((e) => e.on).map((e) => (DF.Effects.byId[e.type] ? DF.Effects.byId[e.type].name.split(' ')[0] : e.type));
    return (st ? '[' + st.name.split(' ')[0] + '] ' : '') + (L ? L.name : s.layout.id) + (fx.length ? ' · ' + fx.join(' · ') : '');
  }

  DF.Explore = { randomize, mutate, fit, describe, FONT_POOL, STYLES, FONT_GROUPS, DATA_PRESETS,
    // internals shared with compose.js (조형 문법 엔진)
    _: { randParam, mutateParam, randomEffect, clampSafe, applyPalette, pickW, pick, LAYOUT_W, FX_ATTR, FX_FIELD, FX_GLYPH, SAFE } };
})();
