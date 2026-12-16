/* Dateflow — presets.js : built-in design presets + user preset storage */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const fx = (type, o) => { const e = DF.Effects.create(type); e.open = false; return DF.State.merge(e, o || {}); };
  const aux = (type, o) => { const a = DF.Aux.create(type); a.open = false; return DF.State.merge(a, o || {}); };
  const ink = '#111111', paper = '#f2f1ec', red = '#e0301e';
  const T = (o) => o;

  // Each preset: patch applied over a fresh default (data & canvas of the current document are kept unless the preset sets them).
  const BUILTIN = [
    { id: 'p-modern', name: '모더니즘 타이포그래피', en: 'Modernist', patch: () => ({
      layout: { id: 'grid', params: { cw: 92, ch: 86, hg: 1, wg: 1, tg: 2.2 } },
      type: { day: T({ font: 'inter', size: 52, align: 'right' }), weekday: T({ font: 'inter', size: 13, align: 'right' }), month: T({ font: 'inter-black', size: 64 }), year: T({ font: 'inter', size: 64, align: 'right' }), week: T({ font: 'inter', size: 9 }) },
      notation: { weekday: { preset: 'en-upper' }, month: { preset: 'en-full' }, week: { preset: 'W' } }, data: { show: { week: true } },
      aux: [aux('groupBox', { p: { group: 'week', style: 'overline', pad: 10, extend: 30 }, sw: 0.5 })],
    }) },
    { id: 'p-cascade', name: '비대칭 스케일 변화', en: 'Asymmetric Scale', patch: () => ({
      layout: { id: 'cascade', params: { cw: 64, ch: 66, s0: 0.32, s1: 2.4, curve: 1.5, axis: 'col', anchor: 'bottom', hg: 1.15 } },
      type: { day: T({ font: 'inter-black', size: 40, tracking: -30 }), weekday: T({ font: 'inter-black', size: 30 }), month: T({ font: 'inter-black', size: 16, align: 'center' }), year: T({ font: 'inter', size: 16, align: 'right' }) },
      notation: { weekday: { preset: 'en-1-lower' } }, cats: { sun: { on: true, fill: red } },
    }) },
    { id: 'p-perspective', name: '극단적인 원근감', en: 'Extreme Perspective', patch: () => ({
      layout: { id: 'perspective', params: { cw: 130, ch: 140, hg: 1, tg: 1.6, tiltX: -56, tiltY: -24, rotZ: 6, focal: 900, dist: 950, onPlane: 0.85 } },
      type: { day: T({ font: 'anton', size: 88 }), weekday: T({ font: 'anton', size: 30 }), month: T({ font: 'anton', size: 70 }), year: T({ font: 'anton', size: 70, align: 'right' }) },
      notation: { weekday: { preset: 'en-upper' }, month: { preset: 'en-upper' } },
    }) },
    { id: 'p-sphere', name: '구면 타이포그래피', en: 'Spherical', patch: () => ({
      layout: { id: 'grid', params: { cw: 96, ch: 92, hg: 1.05, tg: 1.8 } },
      type: { day: T({ font: 'archivo-black', size: 64, tracking: -20 }), weekday: T({ font: 'archivo-black', size: 15 }), month: T({ font: 'archivo-black', size: 34 }), year: T({ font: 'archivo-black', size: 34, align: 'right' }) },
      notation: { weekday: { preset: 'en-upper' }, month: { preset: 'en-upper' } },
      effects: [fx('sphere', { mode: 'outline', p: { cx: 0.5, cy: 0.5, rad: 0.42, str: 1 }, scope: { kinds: ['day', 'weekday', 'week'] } })],
      cats: { sun: { on: true, fill: red }, sat: { on: true, fill: '#1d4fd8' } },
    }) },
    { id: 'p-fan', name: '방사형 타이포그래피', en: 'Radial Fan', patch: () => ({
      layout: { id: 'fan', params: { a0: -6, a1: 78, r0: 110, step: 42, grow: 0.17, rays: 'week', textDir: 'along' } },
      type: { day: T({ font: 'anton', size: 40, fill: paper }), weekday: T({ fill: paper }), wdtag: T({ font: 'anton', size: 8, fill: '#e8c86a', align: 'left' }), month: T({ font: 'anton', size: 150, fill: paper, tracking: -40 }), year: T({ font: 'anton', size: 46, fill: '#e8c86a' }), week: T({ font: 'anton', size: 9, fill: '#e8c86a' }) },
      notation: { wdtag: { preset: 'de-full', case: 'upper' }, month: { preset: 'de-full', case: 'upper' }, week: { preset: 'KW' } },
      data: { show: { wdtag: true, week: true, weekday: false } }, canvas: { bg: '#262421' },
      layoutHeader: { tagDX: 0, tagDY: -26, tagRot: -90, tagFollow: 1, monthRot: -12 },
      cats: { sun: { on: true, fill: '#e8c86a' }, holiday: { on: true, fill: '#e8c86a' } },
    }) },
    { id: 'p-deconstruct', name: '해체된 그리드', en: 'Deconstructed', patch: () => ({
      layout: { id: 'deconstruct', params: { cw: 96, ch: 96, by: 'week', move: 90, rot: 14, scl: 0.3, seed: 41 } },
      type: { day: T({ font: 'inter-black', size: 58, tracking: -40 }), weekday: T({ font: 'inter-black', size: 16 }), month: T({ font: 'inter-black', size: 96, tracking: -50 }), year: T({ font: 'inter-thin', size: 96, align: 'right' }) },
      notation: { day: { preset: 'num2' }, weekday: { preset: 'en-upper' }, month: { preset: 'num2' } },
      effects: [fx('jitter', { p: { pos: 6, rot: 4, scl: 0.08, wid: 0.15 } })],
    }) },
    { id: 'p-dense', name: '밀집된 타이포그래피', en: 'Dense', patch: () => ({
      layout: { id: 'dense', params: { cw: 62, ch: 82, pull: 0.45, jit: 16, rot: 8, seed: 12 } },
      type: { day: T({ font: 'anton', size: 96, tracking: -60, opacity: 0.85, blend: 'multiply' }), weekday: T({ font: 'anton', size: 20 }), month: T({ font: 'anton', size: 40 }), year: T({ font: 'anton', size: 40, align: 'right' }) },
      cats: { sun: { on: true, fill: red }, holiday: { on: true, fill: red } }, data: { show: { weekday: false } },
      effects: [fx('scale', { from: 0.7, to: 1.4, driver: 'random', curve: { type: 'linear' } })],
    }) },
    { id: 'p-minimal', name: '미니멀리즘', en: 'Minimal', patch: () => ({
      layout: { id: 'grid', params: { cw: 34, ch: 30, hg: 1.2, tg: 2 } },
      type: { day: T({ font: 'inter', size: 10 }), weekday: T({ font: 'inter', size: 7 }), month: T({ font: 'inter-thin', size: 260, tracking: -40 }), year: T({ font: 'inter', size: 10, align: 'right' }) },
      notation: { month: { preset: 'num' }, weekday: { preset: 'en-1' } },
      layoutHeader: { monthDY: -260, monthDX: -14 },
    }) },
    { id: 'p-geometric', name: '기하학적 배열', en: 'Geometric', patch: () => ({
      layout: { id: 'concentric', params: { by: 'week', r0: 96, gap: 56, a0: -90, span: 300, orient: 'radial', twist: 0 } },
      type: { day: T({ font: 'inter', size: 22 }), weekday: T({ font: 'inter-black', size: 12 }), month: T({ font: 'inter-black', size: 30, align: 'center' }), year: T({ font: 'inter', size: 14, align: 'center' }), week: T({ font: 'inter', size: 8 }) },
      notation: { weekday: { preset: 'en-2' }, month: { preset: 'en-upper' } }, data: { show: { week: true } },
      aux: [aux('itemTicks', { p: { target: 'day', dir: 'radial', len: 10, offset: 18 }, sw: 0.5 }), aux('ellipse', { p: { cx: 420.9, cy: 595.3, rx: 360, ry: 360 }, sw: 0.5 }), aux('ticks', { p: { r: 372, n: 120, len: 6, major: 10, majorLen: 14 }, sw: 0.4 })],
    }) },
    { id: 'p-organic', name: '유동적 · 유기적 배열', en: 'Fluid', patch: () => ({
      layout: { id: 'bezier', params: { x0: -330, y0: 420, x1: -520, y1: -460, x2: 560, y2: 520, x3: 300, y3: -420, orient: 'tangent' } },
      type: { day: T({ font: 'lm-roman', size: 44 }), month: T({ font: 'crimson-italic', size: 90 }), year: T({ font: 'crimson-italic', size: 40, align: 'right' }) },
      effects: [fx('scale', { from: 0.5, to: 1.8, driver: 'seq', curve: { type: 'sin', freq: 1 } }), fx('wave', { mode: 'outline', p: { axis: 'y', amp: 14, len: 240 } })],
      data: { show: { weekday: false } },
    }) },
    { id: 'p-irregular', name: '불규칙 · 실험적 배열', en: 'Irregular', patch: () => ({
      layout: { id: 'scatter', params: { w: 660, h: 940, dist: 'uniform', minD: 70, rot: 50, seed: 77 } },
      type: { day: T({ font: 'archivo-black', size: 60 }), weekday: T({ font: 'archivo-black', size: 14 }), month: T({ font: 'archivo-black', size: 44 }), year: T({ font: 'archivo-black', size: 44, align: 'right' }) },
      effects: [fx('width', { from: 40, to: 220, driver: 'random' }), fx('gnoise', { p: { amp: 0.05, scale: 0.3 } })],
      cats: { sun: { on: true, fill: red } },
    }) },
    { id: 'p-yearviz', name: '연간 데이터 시각화', en: 'Year Wheel', patch: () => ({
      data: { mode: 'year', yearCells: 'continuous', show: { weekday: false, week: false } },
      layout: { id: 'yearwheel', params: { angleBy: 'dom', r0: 110, gap: 26, a0: 0, span: 348, orient: 'radial' } },
      type: { day: T({ font: 'inter', size: 6.5 }), month: T({ font: 'inter-black', size: 7, align: 'right' }), year: T({ font: 'inter-black', size: 56, align: 'center' }) },
      notation: { month: { preset: 'en-upper' } }, cats: { sun: { on: true, fill: red }, holiday: { on: true, fill: red } },
      aux: [aux('itemDot', { p: { target: 'day', r: 1.6, only: 'offday', dx: 0, dy: -6 }, fill: red, stroke: 'none' })],
    }) },
    { id: 'p-whitespace', name: '극단적인 여백 활용', en: 'Whitespace', patch: () => ({
      layout: { id: 'continuous', params: { step: 15, wrap: 0, angle: 0, weekGap: 8, monthGap: 0 } },
      type: { day: T({ font: 'inter', size: 8 }), month: T({ font: 'inter', size: 8 }), year: T({ font: 'inter', size: 8 }), week: T({ size: 6 }) },
      data: { show: { weekday: false } }, layoutGlobal: { y: 470, x: 0 },
    }) },
    { id: 'p-overlap', name: '글자 중첩 및 왜곡', en: 'Overlap & Distort', patch: () => ({
      layout: { id: 'grid', params: { cw: 68, ch: 78, hg: 1, tg: 1.6 } },
      type: { day: T({ font: 'archivo-black', size: 120, tracking: -120, opacity: 0.9, blend: 'multiply' }), weekday: T({ font: 'archivo-black', size: 18 }), month: T({ font: 'archivo-black', size: 40 }), year: T({ font: 'archivo-black', size: 40, align: 'right' }) },
      effects: [fx('taper', { p: { top: 0.4, bottom: 1.6 }, driver: 'week', from: 1, to: -0.6 }), fx('gmesh', { p: { n: 3, amp: 0.14, share: 'each' } })],
      cats: { sun: { on: true, fill: red }, holiday: { on: true, fill: red } },
    }) },
    { id: 'p-planner', name: '지퍼 연간 플래너', en: 'Zip Planner', patch: () => ({
      data: { mode: 'year', yearCells: 'continuous', show: { weekday: true, week: false } },
      layout: { id: 'planner', params: { cw: 52, ch: 25, labelX: -1.4, zip: 6 } },
      type: { day: T({ font: 'anonymous-pro', size: 13, fill: '#ffffff' }), weekday: T({ font: 'anonymous-pro', size: 10, fill: '#ffffff', align: 'right' }), month: T({ font: 'anonymous-pro', size: 14, fill: '#ffffff' }), year: T({ font: 'inter-black', size: 26, fill: '#ffffff', align: 'left' }) },
      notation: { day: { preset: 'num2' }, weekday: { preset: 'it-full' }, month: { preset: 'en-upper' } }, canvas: { bg: '#ee4b37' },
      cats: { sun: { on: true, fill: '#111111' }, holiday: { on: true, fill: '#111111' }, sat: { on: false } },
      aux: [aux('itemBox', { p: { target: 'day', pad: 4, style: 'box' }, stroke: '#ffffff', sw: 0.6 })],
    }) },
    { id: 'p-ruler', name: '타임라인 눈금', en: 'Ruler', patch: () => ({
      layout: { id: 'ruler', params: { step: 30, perCol: 16, colGap: 170, every: 2, monthX: 70 } },
      type: { day: T({ font: 'inter', size: 18, fill: red, align: 'right' }), month: T({ font: 'inter', size: 16, align: 'left' }), year: T({ font: 'inter', size: 230, tracking: -60, align: 'left' }) },
      notation: { year: { preset: 'short' } },
      aux: [aux('itemTicks', { p: { target: 'day', dir: 'angle', angle: 0, len: 12, offset: 14 }, sw: 1 }), aux('hline', { p: { y: 120, inset: 0 }, sw: 0.8 })],
      layoutHeader: { yearDX: -10, yearDY: 640 },
    }) },
    { id: 'p-silhouette', name: '실루엣 채우기', en: 'Silhouette', patch: () => ({
      layout: { id: 'silhouette', params: { shape: 'star', glyphText: '{mm}', size: 820, stretch: 1, autoScale: 1, fillRatio: 1, order: 'spiral' } },
      type: { day: T({ font: 'inter-black', size: 30 }), month: T({ font: 'inter-black', size: 30, font2: 0 }), year: T({ font: 'inter', size: 30, align: 'right' }) },
      data: { show: { weekday: false } }, cats: { sun: { on: true, fill: red } },
    }) },
    { id: 'p-spiral', name: '나선 흐름', en: 'Spiral', patch: () => ({
      layout: { id: 'spiral', params: { r0: 30, r1: 380, turns: 2.4, type: 'arch', equal: 1, scaleR: 0.9, orient: 'tangent' } },
      type: { day: T({ font: 'lm-roman', size: 40 }), month: T({ font: 'lm-roman', size: 60, align: 'center' }), year: T({ font: 'lm-roman', size: 22, align: 'center' }) },
      notation: { month: { preset: 'en-full' }, day: { preset: 'num2' } },
      effects: [fx('opacity', { from: 0.25, to: 1, driver: 'seq' })],
    }) },
    { id: 'p-cylinder', name: '원통 감기', en: 'Cylinder Wrap', patch: () => ({
      layout: { id: 'cylinder', params: { cw: 90, ch: 100, hg: 1, rad: 300, wrap: 150, spin: 0, axis: 'vertical', back: 'fade' } },
      type: { day: T({ font: 'anton', size: 78 }), weekday: T({ font: 'anton', size: 20 }), month: T({ font: 'anton', size: 46 }), year: T({ font: 'anton', size: 46, align: 'right' }) },
      notation: { weekday: { preset: 'en-upper' }, month: { preset: 'en-upper' } },
      effects: [fx('cylinder', { mode: 'outline', p: { axis: 'vertical', rad: 0.46, str: 0.6 }, scope: { kinds: ['day', 'weekday'] } })],
    }) },
  ];

  /** apply a preset patch over defaults, keeping current data/canvas/holidays */
  function applyPatch(current, patch) {
    const base = DF.State.defaults();
    base.data = DF.State.clone(current.data);
    base.canvas = DF.State.clone(current.canvas);
    base.canvas.bg = DF.State.defaults().canvas.bg; base.canvas.transparent = false;
    base.notation = DF.State.merge(base.notation, {});
    base.layers = DF.State.clone(current.layers); base.layerOrder = current.layerOrder.slice();
    let s = DF.State.merge(base, Object.assign({}, patch, { layoutHeader: undefined, layoutGlobal: undefined }));
    if (patch.layoutHeader) Object.assign(s.layout.header, patch.layoutHeader);
    if (patch.layoutGlobal) Object.assign(s.layout.global, patch.layoutGlobal);
    s.layout.memory = {};
    // preserve user-picked fonts? No — presets define their own type; keep custom fonts out.
    if (!patch.layoutGlobal) s = DF.Explore.fit(s, 0.08);
    return s;
  }

  /* ---------- user presets ---------- */
  const KEY = 'dateflow.presets';
  function loadUser() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function saveUser(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { alert('브라우저 저장공간이 부족합니다.'); } }
  function designOf(state) { // what a user preset stores (design, not data)
    const s = DF.State.clone(state);
    return { layout: s.layout, effects: s.effects, type: s.type, cats: s.cats, notation: s.notation, aux: s.aux, canvas: { bg: s.canvas.bg, transparent: s.canvas.transparent }, show: s.data.show, overrides: s.overrides, seed: s.seed, render: s.render, brief: s._brief || null };
  }
  function applyDesign(current, d) {
    const s = DF.State.clone(current);
    Object.assign(s, { layout: d.layout, effects: d.effects, type: d.type, cats: d.cats, notation: d.notation, aux: d.aux || [], overrides: d.overrides || {}, seed: d.seed || s.seed, render: d.render || s.render });
    Object.assign(s.canvas, d.canvas || {}); if (d.show) s.data.show = d.show; s._brief = d.brief || null;
    return DF.State.normalize(s);
  }

  DF.Presets = { BUILTIN, applyPatch, loadUser, saveUser, designOf, applyDesign };
})();
