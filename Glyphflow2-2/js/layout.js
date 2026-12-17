/* Glyphflow v2 — layout.js
 * Typesetting: artboard, auto/manual line breaks, kerning, tracking, leading, alignment, fit-to-artboard.
 * Produces glyphs with world-space polygons and the units (글자 · 단어 · 행 · 전체) the engine operates on.
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});

  const ARTBOARDS = {
    square: { label: '정사각 200×200', w: 200, h: 200 },
    a4: { label: 'A4 세로 210×297', w: 210, h: 297 },
    a3: { label: 'A3 세로 297×420', w: 297, h: 420 },
    b2: { label: 'B2 세로 500×707', w: 500, h: 707 },
    a4l: { label: 'A4 가로 297×210', w: 297, h: 210 },
    p45: { label: '4:5 세로 240×300', w: 240, h: 300 },
    wide: { label: '16:9 가로 320×180', w: 320, h: 180 },
  };
  const DEFAULT = { text: 'a', font: 'inter-black', art: 'square', fit: 'box', size: 160, tracking: 0, leading: 1.1, align: 'center', valign: 'middle', wrap: 'auto', margin: 160, showSource: 'off' };

  // advance (em) of char a when followed by b, including kerning — cached
  const advCache = new Map();
  function adv(a, b, font) {
    const k = font + '\u0001' + a + '\u0001' + (b || ''); let v = advCache.get(k); if (v != null) return v;
    const sa = DF.Fonts.shape(a, font, {}); if (!sa.ok) return 0;
    if (b) { const sab = DF.Fonts.shape(a + b, font, {}), sb = DF.Fonts.shape(b, font, {}); v = sab.ok && sb.ok ? sab.width - sb.width : sa.width; } else v = sa.width;
    if (advCache.size > 20000) advCache.clear(); advCache.set(k, v); return v;
  }
  function metrics(font) { const s = DF.Fonts.shape('H', font, {}); return { asc: s.ok ? s.asc || 0.9 : 0.9, desc: s.ok ? Math.abs(s.desc || 0.22) : 0.22 }; }

  /** break text into lines of words (em-unit widths); maxW in em (Infinity = manual only) */
  function breakLines(text, font, track, maxW) {
    const out = []; const sp = adv(' ', null, font) + track;
    String(text).split('\n').forEach((para, pi) => {
      const words = para.split(/ +/).filter((w, i, a) => w.length || a.length === 1);
      let line = [], w = 0;
      const wordW = (wd) => { const ch = Array.from(wd); let s = 0; ch.forEach((c, i) => { s += adv(c, ch[i + 1], font) + (i < ch.length - 1 ? track : 0); }); return s; };
      const push = (last) => { out.push({ words: line, width: w, para: pi, last }); line = []; w = 0; };
      words.forEach((wd) => {
        let ww = wordW(wd);
        if (line.length && w + sp + ww > maxW) push(false);
        if (!line.length && ww > maxW && Array.from(wd).length > 1) { // hard-break an over-long word by characters
          let chunk = ''; Array.from(wd).forEach((c) => { const t = chunk + c; if (chunk && wordW(t) > maxW) { line = [chunk]; w = wordW(chunk); push(false); chunk = c; } else chunk = t; }); wd = chunk; ww = wordW(chunk);
        }
        w += (line.length ? sp : 0) + ww; line.push(wd);
      });
      push(true);
    });
    return out;
  }

  /** full layout. L = layout params. returns {W,H,size,glyphs,lines,words,block, key} */
  function layout(L) {
    L = Object.assign({}, DEFAULT, L);
    const art = ARTBOARDS[L.art] || ARTBOARDS.square; const W = 1000, H = Math.round((1000 * art.h) / art.w);
    const font = L.font, m = metrics(font), track = L.tracking / 1000;
    const availW = W - 2 * L.margin, availH = H - 2 * L.margin;
    const measure = (size) => { const maxW = L.wrap === 'auto' ? availW / size : Infinity; const lines = breakLines(L.text, font, track, maxW); const wMax = Math.max(...lines.map((l) => l.width), 0.01); const h = m.asc + m.desc + (lines.length - 1) * L.leading; return { lines, w: wMax * size, h: h * size }; };
    let size = L.size, M;
    if (L.fit && L.fit !== 'off') {
      let lo = 4, hi = 2000;
      for (let it = 0; it < 26; it++) { const mid = (lo + hi) / 2; const r = measure(mid); if (r.w <= availW + 0.5 && r.h <= availH + 0.5 && (L.wrap !== 'auto' || r.lines.every((l) => l.width * mid <= availW + 0.5))) lo = mid; else hi = mid; }
      size = lo; M = measure(size);
    } else M = measure(size);
    const lead = L.leading * size;
    const y0 = L.margin + (L.valign === 'top' ? 0 : L.valign === 'bottom' ? availH - M.h : (availH - M.h) / 2) + m.asc * size;
    const glyphs = [], lines = [], words = []; let gi = 0, wi = 0;
    M.lines.forEach((ln, li) => {
      const base = y0 + li * lead; const lw = ln.width * size;
      let x = L.margin + (L.align === 'left' || (L.align === 'justify' && ln.last) ? 0 : L.align === 'right' ? availW - lw : L.align === 'center' ? (availW - lw) / 2 : 0);
      const spEm = adv(' ', null, font) + track; let extra = 0;
      if (L.align === 'justify' && !ln.last && ln.words.length > 1) extra = (availW - lw) / (ln.words.length - 1);
      const line = { idx: li, glyphs: [], words: [] };
      ln.words.forEach((wd, wj) => {
        const word = { idx: wi++, line: li, glyphs: [] }; const ch = Array.from(wd);
        ch.forEach((c, ci) => {
          const sh = DF.Fonts.shape(c, font, {}); const a = adv(c, ch[ci + 1], font);
          if (sh.ok && sh.cmds.length) {
            const polys = DF.Geo.cmdsToPolys(sh.cmds, x, base, size);
            if (polys.length) {
              const g = { idx: gi++, ch: c, polys, line: li, word: word.idx, x, base, cell: [x, base - m.asc * size, x + sh.width * size, base + m.desc * size] };
              glyphs.push(g); word.glyphs.push(g.idx); line.glyphs.push(g.idx);
            }
          }
          x += (a + (ci < ch.length - 1 ? track : 0)) * size;
        });
        if (word.glyphs.length) { words.push(word); line.words.push(word.idx); }
        x += spEm * size + extra;
      });
      if (line.glyphs.length) lines.push(line);
    });
    // fit to ink: scale + centre the whole block so the actual outlines fill the margin box (specimen-book look)
    if (L.fit === 'ink' && glyphs.length) {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; glyphs.forEach((g) => g.polys.forEach((p) => p.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); })));
      const s = Math.min(availW / (c - a), availH / (d - b)); const ox = W / 2 - ((a + c) / 2) * s, oy = H / 2 - ((b + d) / 2) * s; const T = (x, y) => [ox + x * s, oy + y * s];
      glyphs.forEach((g) => { g.polys = g.polys.map((p) => p.map(([x, y]) => T(x, y))); const p0 = T(g.cell[0], g.cell[1]), p1 = T(g.cell[2], g.cell[3]); g.cell = [p0[0], p0[1], p1[0], p1[1]]; [g.x, g.base] = T(g.x, g.base); });
      size *= s;
    }
    return { L, W, H, art, size, lead: L.leading * size, glyphs, lines, words, m };
  }

  /* ---------------- units ---------------- */
  const PAD = 1.45; // frame = padded square around the unit (room for rotation / shift / bleed)
  function unionCell(gs) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; gs.forEach((g) => { a = Math.min(a, g.cell[0]); b = Math.min(b, g.cell[1]); c = Math.max(c, g.cell[2]); d = Math.max(d, g.cell[3]); }); return [a, b, c, d]; }
  function units(lay, scope) {
    const G = lay.glyphs; let groups;
    if (scope === 'glyph') groups = G.map((g) => ({ members: [g.idx], label: g.ch }));
    else if (scope === 'word') groups = lay.words.map((w) => ({ members: w.glyphs, label: w.glyphs.map((i) => G[i].ch).join('') }));
    else if (scope === 'line') groups = lay.lines.map((l) => ({ members: l.glyphs, label: l.glyphs.map((i) => G[i].ch).join('') }));
    else groups = [{ members: G.map((g) => g.idx), label: 'block' }];
    groups = groups.filter((u) => u.members.length);
    const count = groups.length;
    return groups.map((u, i) => {
      const gs = u.members.map((k) => G[k]); const cell = unionCell(gs);
      let cx = (cell[0] + cell[2]) / 2, cy = (cell[1] + cell[3]) / 2, side = Math.max(cell[2] - cell[0], cell[3] - cell[1]) * PAD;
      if (scope === 'block') { cx = lay.W / 2; cy = lay.H / 2; side = Math.max(lay.W, lay.H); } // whole block works in artboard space
      const k = 1000 / side;
      const g0 = gs[0];
      return { id: scope + ':' + u.members.join(','), scope, index: i, count, members: u.members, label: u.label, cell, frame: { cx, cy, k, side },
        line: g0.line, lineCount: lay.lines.length, word: g0.word, nx: cx / lay.W, ny: cy / lay.H, gh: (lay.m.asc + lay.m.desc) * lay.size * k };
    });
  }
  const toLocal = (fr) => (p) => [(p[0] - fr.cx) * fr.k + 500, (p[1] - fr.cy) * fr.k + 500];
  const toWorld = (fr) => (p) => [(p[0] - 500) / fr.k + fr.cx, (p[1] - 500) / fr.k + fr.cy];

  DF.Layout = { ARTBOARDS, DEFAULT, layout, units, toLocal, toWorld, PAD };
})();
