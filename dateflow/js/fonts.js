/* Dateflow — fonts.js : font registry, built-in lazy loading, user uploads (IndexedDB), text shaping */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});

  const BUILTIN = [
    { id: 'inter', name: 'Inter', note: 'Grotesk' },
    { id: 'inter-black', name: 'Inter Black', note: 'Grotesk Heavy' },
    { id: 'inter-thin', name: 'Inter Display Thin', note: 'Hairline' },
    { id: 'archivo-black', name: 'Archivo Black', note: 'Heavy Grotesk' },
    { id: 'anton', name: 'Anton', note: 'Condensed' },
    { id: 'roboto-var', name: 'Roboto Variable', note: 'Variable wght·wdth' },
    { id: 'lm-roman', name: 'Latin Modern Roman', note: 'Modern Serif' },
    { id: 'crimson-italic', name: 'Crimson Text Italic', note: 'Italic Serif' },
    { id: 'anonymous-pro', name: 'Anonymous Pro', note: 'Mono' },
    { id: 'noto-sans-kr', name: 'Noto Sans KR', note: '한글·CJK' },
  ];
  const FALLBACK = ['noto-sans-kr', 'inter'];

  const reg = new Map(); // id -> entry
  const waiters = new Map();
  let onChange = () => {};

  function b64ToBuf(b64) {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function bufToB64(buf) {
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function hashBuf(buf) {
    try {
      const h = await crypto.subtle.digest('SHA-1', buf);
      return Array.from(new Uint8Array(h)).slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { return Math.random().toString(36).slice(2, 10); }
  }

  async function registerFace(entry, buf) {
    entry.css = 'df-' + entry.id;
    try {
      const ff = new FontFace(entry.css, buf);
      await ff.load(); document.fonts.add(ff);
    } catch (e) { entry.cssError = true; }
  }

  async function addEntry(id, name, buf, source, extra) {
    const entry = Object.assign({ id, name, source, status: 'loading', buffer: source === 'user' ? buf : null, rawBuffer: buf }, extra || {});
    reg.set(id, entry);
    try {
      entry.font = await DF.FontParser.parse(buf.slice(0));
      if (!name || source === 'user') entry.name = entry.font.axes.length ? entry.font.familyName + ' (Variable)' : (entry.font.fullName || name);
      entry.status = entry.font.hasOutlines ? 'ready' : 'text-only';
      if (!entry.font.hasOutlines) entry.warning = entry.font.outlineType === 'cff2' ? 'CFF2 가변 폰트: 윤곽선 변환 미지원, 텍스트 렌더링으로 표시' : '윤곽선 없음';
    } catch (e) {
      entry.font = null; entry.status = 'text-only';
      entry.warning = e.code === 'woff2' ? 'WOFF2: 브라우저 텍스트 렌더링만 가능 (윤곽선 변환·글리프 왜곡 불가). TTF/OTF/WOFF 권장' : '파싱 실패: ' + e.message;
    }
    await registerFace(entry, buf);
    entry.ready = true;
    const w = waiters.get(id); if (w) { w.forEach((f) => f()); waiters.delete(id); }
    onChange(id);
    return entry;
  }

  DF.registerBuiltinFontData = function (id, b64) {
    const meta = BUILTIN.find((b) => b.id === id) || { name: id };
    addEntry(id, meta.name, b64ToBuf(b64), 'builtin', { note: meta.note });
  };

  function loadBuiltin(id) {
    if (reg.has(id)) return whenReady(id);
    const meta = BUILTIN.find((b) => b.id === id);
    if (!meta) return Promise.resolve(null);
    reg.set(id, { id, name: meta.name, source: 'builtin', status: 'loading', note: meta.note });
    const s = document.createElement('script');
    s.src = 'fonts/' + id + '.js';
    s.onerror = () => { const e = reg.get(id); e.status = 'error'; e.warning = '폰트 파일을 불러오지 못했습니다'; e.ready = true; onChange(id); };
    document.head.appendChild(s);
    return whenReady(id);
  }
  function whenReady(id) {
    const e = reg.get(id);
    if (e && e.ready) return Promise.resolve(e);
    return new Promise((res) => {
      if (!waiters.has(id)) waiters.set(id, []);
      waiters.get(id).push(() => res(reg.get(id)));
    });
  }

  /* ---------- IndexedDB for user fonts ---------- */
  const DB = 'dateflow-fonts', STORE = 'fonts';
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function dbPut(rec) { try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(rec); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { console.warn('font store', e); } }
  async function dbDel(id) { try { const d = await db(); const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(id); } catch (e) {} }
  async function dbAll() {
    try { const d = await db(); return await new Promise((res) => { const t = d.transaction(STORE, 'readonly'); const r = t.objectStore(STORE).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); } catch (e) { return []; }
  }

  async function addUserFont(file) {
    const buf = await file.arrayBuffer();
    return addUserBuffer(buf, file.name.replace(/\.(otf|ttf|woff2?|ttc)$/i, ''), file.name);
  }
  async function addUserBuffer(buf, name, fileName, forceId) {
    const id = forceId || 'u-' + (await hashBuf(buf));
    if (reg.has(id) && reg.get(id).ready) return reg.get(id);
    const entry = await addEntry(id, name, buf, 'user', { fileName });
    if (entry.font) entry.name = entry.font.axes.length ? entry.font.familyName + ' (Variable)' : entry.font.fullName || name;
    await dbPut({ id, name: entry.name, fileName, data: buf });
    return entry;
  }
  async function removeUserFont(id) { reg.delete(id); await dbDel(id); onChange(id); }
  async function restoreUserFonts() {
    const all = await dbAll();
    await Promise.all(all.map((r) => addEntry(r.id, r.name, r.data, 'user', { fileName: r.fileName })));
  }

  /* ---------- shaping ---------- */
  const shapeCache = new Map();
  function fontFor(id) { const e = reg.get(id); return e && e.font && e.font.hasOutlines ? e.font : null; }

  /** shape text → { ok, cmds (em units, y-down, origin at baseline-left of first line), width, lines, asc, cap } */
  function shape(text, fontId, o) {
    o = o || {};
    const key = [text, fontId, o.tracking || 0, o.vertical ? 1 : 0, o.leading || 1.2, JSON.stringify(o.axes || null), o.kern === false ? 0 : 1].join('\u0001');
    const c = shapeCache.get(key); if (c) return c;
    const primary = fontFor(fontId);
    const entry = reg.get(fontId);
    if (!primary) {
      const r = { ok: false, reason: entry ? (entry.status === 'loading' ? 'loading' : 'nooutline') : 'missing' };
      if (!entry || entry.status !== 'loading') shapeCache.set(key, r);
      return r;
    }
    const chain = [primary].concat(FALLBACK.map(fontFor).filter((f) => f && f !== primary));
    const coords = primary.normCoords(o.axes);
    const track = (o.tracking || 0) / 1000;
    const leading = o.leading || 1.2;
    const cmds = [];
    const lines = String(text).split('\n');
    let maxW = 0, missing = false;
    const lineWidths = [];
    lines.forEach((line, li) => {
      const chars = Array.from(line);
      let x = 0, y = o.vertical ? 0 : li * leading;
      let prev = null, prevFont = null;
      const vx = o.vertical ? li * leading : 0;
      chars.forEach((ch, ci) => {
        const cp = ch.codePointAt(0);
        let f = chain.find((ff) => ff.hasChar(cp));
        if (!f) { f = primary; missing = true; }
        const gid = f.gidFor(cp);
        const g = f.glyph(gid, f === primary ? coords : null);
        const s = 1 / f.unitsPerEm;
        if (!o.vertical && prev != null && prevFont === f && o.kern !== false) x += f.kerning(prev, gid) * s;
        let ox, oy;
        if (o.vertical) { ox = vx - (g.advance * s) / 2; oy = y + ((f.capHeight || f.unitsPerEm * 0.7) * s); }
        else { ox = x; oy = y; }
        for (const k of g.cmds) {
          const n = { t: k.t };
          if (k.x != null) { n.x = ox + k.x * s; n.y = oy - k.y * s; }
          if (k.x1 != null) { n.x1 = ox + k.x1 * s; n.y1 = oy - k.y1 * s; }
          if (k.x2 != null) { n.x2 = ox + k.x2 * s; n.y2 = oy - k.y2 * s; }
          cmds.push(n);
        }
        if (o.vertical) y += ((f.capHeight || 700) * s) * 1.0 + track + 0.18;
        else x += g.advance * s + (ci < chars.length - 1 ? track : 0);
        prev = gid; prevFont = f;
      });
      const w = o.vertical ? y : x;
      lineWidths.push(w); if (w > maxW) maxW = w;
    });
    const upm = primary.unitsPerEm;
    const r = {
      ok: true, cmds, width: maxW, lines: lines.length, lineWidths, missing,
      asc: primary.ascender / upm, desc: primary.descender / upm, cap: primary.capHeight / upm, xh: primary.xHeight / upm,
    };
    if (shapeCache.size > 3000) shapeCache.clear();
    shapeCache.set(key, r);
    return r;
  }

  DF.Fonts = {
    BUILTIN, FALLBACK,
    get: (id) => reg.get(id),
    list: () => Array.from(reg.values()),
    builtinMeta: () => BUILTIN,
    loadBuiltin, whenReady, addUserFont, addUserBuffer, removeUserFont, restoreUserFonts,
    shape, fontFor, bufToB64, b64ToBuf,
    cssFamily(id) { const e = reg.get(id); return e && e.css ? "'" + e.css + "'" : 'sans-serif'; },
    familyName(id) { const e = reg.get(id); return e ? (e.font ? e.font.familyName : e.name) : id; },
    onChange(fn) { const prev = onChange; onChange = (id) => { shapeCache.clear(); prev(id); fn(id); }; },
    clearCache() { shapeCache.clear(); },
    async ensure(ids) {
      await Promise.all(ids.filter(Boolean).map((id) => (BUILTIN.find((b) => b.id === id) ? loadBuiltin(id) : reg.has(id) ? whenReady(id) : null)));
    },
    exists(id) { return reg.has(id) || !!BUILTIN.find((b) => b.id === id); },
  };
})();
