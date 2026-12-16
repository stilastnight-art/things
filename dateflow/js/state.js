/* Dateflow — state.js : document model, defaults, history (undo/redo), persistence */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  const KINDS = ['day', 'weekday', 'wdtag', 'month', 'year', 'week'];
  const KIND_LABEL = { day: '날짜 Date', weekday: '요일 Weekday', wdtag: '요일 태그 Tag', month: '월 Month', year: '연도 Year', week: '주차 Week' };
  const LAYERS = ['background', 'graphics', 'year', 'month', 'week', 'weekday', 'wdtag', 'day', 'graphicsFront'];
  const LAYER_LABEL = { background: '배경 Background', graphics: '보조 그래픽 (뒤)', year: '연도 Year', month: '월 Month', week: '주차 Week', weekday: '요일 Weekday', wdtag: '요일 태그 Tag', day: '날짜 Date', graphicsFront: '보조 그래픽 (앞)' };

  function typo(o) {
    return Object.assign({
      font: 'inter', size: 48, weight: 0, tracking: 0, leading: 1.15, width: 100, height: 100, skew: 0, rotate: 0, baseline: 0,
      fill: '#111111', stroke: '#111111', strokeW: 0, opacity: 1, align: 'center', vAlign: 'middle', vertical: false, blend: 'normal', axes: {},
    }, o || {});
  }

  function defaults() {
    return {
      v: 1,
      seed: 7,
      data: {
        mode: 'month', year: 2027, month: 0, yearArrange: 'single', yearCells: 'cells', page: 0,
        cellCols: 3, cellGapX: 60, cellGapY: 60, cellScale: 1,
        rangeStart: '2027-01-01', rangeEnd: '2027-03-31',
        customText: 'DATEFLOW 2027', customSplit: 'char', customCols: 7,
        weekStart: 0, showOther: false, fixedRows: false, repeatHeaders: false, weekBasis: 'month',
        show: { day: true, weekday: true, wdtag: false, month: true, year: true, week: false },
        holidays: DF.Calendar.krHolidays(2027).list, hidden: [], highlight: [],
      },
      notation: DF.Notation.defaults(),
      type: {
        day: typo({ font: 'inter', size: 54 }),
        weekday: typo({ font: 'inter', size: 18 }),
        wdtag: typo({ font: 'inter', size: 8, align: 'left' }),
        month: typo({ font: 'inter', size: 30, align: 'left' }),
        year: typo({ font: 'inter', size: 30, align: 'left' }),
        week: typo({ font: 'inter', size: 10 }),
      },
      cats: {
        sat: { on: false, fill: '#1d4fd8', scale: 1, opacity: 1, font: '' },
        sun: { on: true, fill: '#e0301e', scale: 1, opacity: 1, font: '' },
        holiday: { on: true, fill: '#e0301e', scale: 1, opacity: 1, font: '' },
        other: { on: true, fill: '', scale: 1, opacity: 0.25, font: '' },
        hi: { on: true, fill: '#e0301e', scale: 1.25, opacity: 1, font: '' },
        headers: true,
      },
      layout: {
        id: 'grid', params: {}, memory: {},
        header: { monthDX: 0, monthDY: 0, monthRot: 0, yearDX: 0, yearDY: 0, yearRot: 0, wdDX: 0, wdDY: 0, wkDX: 0, wkDY: 0, tagDX: 0, tagDY: 0, tagRot: 0, tagFollow: 1 },
        global: { x: 0, y: 0, scale: 1, rot: 0 },
      },
      effects: [],
      overrides: {},
      groups: [],
      aux: [],
      canvas: { w: 841.89, h: 1190.55, unit: 'mm', paper: 'A3', orient: 'portrait', bg: '#f2f1ec', transparent: false, showOutside: true, guides: { grid: false, center: false, margin: false, spacing: 28.35, marginSize: 42.5 } },
      layers: Object.fromEntries(LAYERS.map((l) => [l, { visible: true, locked: false, opacity: 1 }])),
      layerOrder: LAYERS.slice(),
      render: { mode: 'outline', detail: 8 },
    };
  }

  /* deep-merge loaded state over defaults so older files keep working */
  function merge(base, src) {
    if (src == null) return base;
    if (Array.isArray(base) || Array.isArray(src)) return clone(src);
    if (typeof base !== 'object' || typeof src !== 'object') return src;
    const out = Object.assign({}, base);
    for (const k of Object.keys(src)) out[k] = k in base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) ? merge(base[k], src[k]) : clone(src[k]);
    return out;
  }
  function normalize(s) { return merge(defaults(), s); }

  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
  function setPath(obj, path, val) {
    const ks = path.split('.'); let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  }

  /* ---------- store ---------- */
  const Store = {
    s: null, undoStack: [], redoStack: [], listeners: [], lastCommit: null, saveTimer: 0,
    init(initial) { this.s = normalize(initial || defaults()); this.lastCommit = JSON.stringify(this.s); },
    get() { return this.s; },
    on(fn) { this.listeners.push(fn); },
    emit(kind) { this.listeners.forEach((f) => f(kind || 'change')); },
    /** live update (no history entry) */
    set(path, val, kind) { setPath(this.s, path, val); this.emit(kind); this.autosave(); },
    /** mutate via function then emit; commit=true writes history */
    update(fn, kind, commit = true) { fn(this.s); this.emit(kind); if (commit) this.commit(); else this.autosave(); },
    commit() {
      const now = JSON.stringify(this.s);
      if (now === this.lastCommit) return;
      this.undoStack.push(this.lastCommit);
      if (this.undoStack.length > 150) this.undoStack.shift();
      this.redoStack = [];
      this.lastCommit = now;
      this.autosave();
      this.emit('history');
    },
    replace(next, kind) { this.s = normalize(next); this.commit(); this.emit(kind || 'structure'); },
    undo() {
      this.commit();
      if (!this.undoStack.length) return false;
      this.redoStack.push(this.lastCommit);
      this.lastCommit = this.undoStack.pop();
      this.s = JSON.parse(this.lastCommit);
      this.emit('structure'); this.autosave(); return true;
    },
    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(this.lastCommit);
      this.lastCommit = this.redoStack.pop();
      this.s = JSON.parse(this.lastCommit);
      this.emit('structure'); this.autosave(); return true;
    },
    autosave() {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => { try { localStorage.setItem('dateflow.state', JSON.stringify(this.s)); } catch (e) {} }, 500);
    },
    restore() {
      try { const t = localStorage.getItem('dateflow.state'); if (t) return JSON.parse(t); } catch (e) {}
      return null;
    },
  };

  /* ---------- seeded random ---------- */
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rng = (seed) => mulberry(typeof seed === 'string' ? hashStr(seed) : (seed * 2654435761) >>> 0);
  const hash01 = (s, seed) => mulberry(hashStr(String(s) + '|' + (seed || 0)))();

  DF.State = { defaults, normalize, merge, clone, getPath, setPath, Store, KINDS, KIND_LABEL, LAYERS, LAYER_LABEL, typo };
  DF.Rand = { rng, hash01, hashStr };
})();
