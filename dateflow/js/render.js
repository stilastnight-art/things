/* Dateflow — render.js : scene computation, glyph geometry (affine + nonlinear), SVG serialisation */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const R = Math.PI / 180;
  const lerp = (a, b, t) => a + (b - a) * t;
  const fmt = (n) => { const s = (Math.round(n * 100) / 100).toString(); return s === '-0' ? '0' : s; };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- pages (memo) ---------- */
  let pageMemo = { key: '', res: null };
  function pages(state) {
    const key = JSON.stringify(state.data);
    if (pageMemo.key !== key) pageMemo = { key, res: DF.Calendar.build(state.data) };
    return pageMemo.res.pages;
  }
  function currentPage(state, idx) {
    const ps = pages(state);
    const i = Math.max(0, Math.min(ps.length - 1, idx != null ? idx : state.data.page || 0));
    return { page: ps[i], index: i, count: ps.length };
  }

  /* ---------- styles ---------- */
  function catOf(el, cats) {
    if (!el) return null;
    if (el.hi && cats.hi.on) return 'hi';
    if (el.other && cats.other.on) return 'other';
    if (el.hol && cats.holiday.on) return 'holiday';
    if (el.sun && cats.sun.on) return 'sun';
    if (el.sat && cats.sat.on) return 'sat';
    return null;
  }

  /* ---------- geometry ---------- */
  function toCubics(cmds) {
    // → list of subpaths: [{start:[x,y], segs:[[x1,y1,x2,y2,x,y,isLine]], closed}]
    const subs = []; let cur = null, x = 0, y = 0;
    for (const c of cmds) {
      if (c.t === 'M') { cur = { start: [c.x, c.y], segs: [], closed: false }; subs.push(cur); x = c.x; y = c.y; }
      else if (c.t === 'L') { cur.segs.push([x, y, c.x, c.y, c.x, c.y, 1]); x = c.x; y = c.y; }
      else if (c.t === 'Q') { cur.segs.push([x + (2 / 3) * (c.x1 - x), y + (2 / 3) * (c.y1 - y), c.x + (2 / 3) * (c.x1 - c.x), c.y + (2 / 3) * (c.y1 - c.y), c.x, c.y, 0]); x = c.x; y = c.y; }
      else if (c.t === 'C') { cur.segs.push([c.x1, c.y1, c.x2, c.y2, c.x, c.y, 0]); x = c.x; y = c.y; }
      else if (c.t === 'Z') { if (cur) { if (x !== cur.start[0] || y !== cur.start[1]) cur.segs.push([x, y, cur.start[0], cur.start[1], cur.start[0], cur.start[1], 1]); cur.closed = true; x = cur.start[0]; y = cur.start[1]; } }
    }
    return subs;
  }
  function splitCubic(p0, s, n) {
    // returns n sub-cubics of cubic (p0, s[0..5])
    const out = []; let P0 = p0, P1 = [s[0], s[1]], P2 = [s[2], s[3]], P3 = [s[4], s[5]];
    for (let i = 0; i < n; i++) {
      const t = 1 / (n - i);
      const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const a = L(P0, P1), b = L(P1, P2), c = L(P2, P3), d = L(a, b), e = L(b, c), f = L(d, e);
      out.push([a, d, f]);
      P0 = f; P1 = e; P2 = c;
    }
    return out;
  }

  /** returns { segs:[['M',x,y],['L',x,y],['C',...],['Z']], bbox } in world space */
  function buildGeometry(it, sh, ty, detail) {
    const S = ty.size * it.scale;
    const sx = (ty.width / 100) * it.sx, sy = (ty.height / 100) * it.sy;
    let ax = 0, ay = 0;
    const W = sh.width;
    if (ty.vertical) {
      ax = 0;
      ay = ty.vAlign === 'top' ? 0 : ty.vAlign === 'baseline' ? W : W / 2;
      if (ty.align === 'left') ax = -(sh.lines - 1) * (ty.leading || 1.2) * 0 - 0; else if (ty.align === 'right') ax = (sh.lines - 1) * (ty.leading || 1.2);
      else ax = ((sh.lines - 1) * (ty.leading || 1.2)) / 2;
    } else {
      ax = ty.align === 'left' ? 0 : ty.align === 'right' ? W : W / 2;
      const lead = ty.leading || 1.2, block = (sh.lines - 1) * lead;
      ay = ty.vAlign === 'baseline' ? 0 : ty.vAlign === 'top' ? -sh.cap : ty.vAlign === 'bottom' ? block : -sh.cap / 2 + block / 2;
    }
    const tk = Math.tan((it.skew || 0) * R);
    const rot = it.rot * R, cr = Math.cos(rot), sr = Math.sin(rot);
    const bsh = it.bshift || 0;
    const local = (x, y) => { let u = (x - ax) * S * sx, v = (y - ay) * S * sy + bsh; u -= v * tk; return [u, v]; };
    const subs = toCubics(sh.cmds);
    // local coordinates
    subs.forEach((sp) => { sp.start = local(sp.start[0], sp.start[1]); sp.segs = sp.segs.map((s) => { const a = local(s[0], s[1]), b = local(s[2], s[3]), c = local(s[4], s[5]); return [a[0], a[1], b[0], b[1], c[0], c[1], s[6]]; }); });
    let deformFns = [];
    if (it.deforms.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      subs.forEach((sp) => { const all = [sp.start].concat(sp.segs.map((s) => [s[4], s[5]])); all.forEach(([u, v]) => { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }); });
      const info = { em: S, b: { x0, y0, x1, y1 }, id: it.id, index: it.index };
      deformFns = it.deforms.map((d) => d.make(d.p, d.k, info));
    }
    const warps = it.warps;
    const nonlinear = deformFns.length || warps.length;
    const world = (u, v) => {
      for (const f of deformFns) [u, v] = f(u, v);
      let x = it.x + u * cr - v * sr, y = it.y + u * sr + v * cr;
      for (const w of warps) { const [nx, ny] = w.f(x, y); x += (nx - x) * w.k; y += (ny - y) * w.k; }
      return [x, y];
    };
    const segs = []; let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    const bb = (x, y) => { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; };
    const n = Math.max(1, detail | 0);
    subs.forEach((sp) => {
      const st = world(sp.start[0], sp.start[1]); segs.push(['M', st[0], st[1]]); bb(st[0], st[1]);
      let prev = sp.start;
      sp.segs.forEach((s) => {
        if (!nonlinear) {
          if (s[6]) { const e = world(s[4], s[5]); segs.push(['L', e[0], e[1]]); bb(e[0], e[1]); }
          else { const a = world(s[0], s[1]), b = world(s[2], s[3]), c = world(s[4], s[5]); segs.push(['C', a[0], a[1], b[0], b[1], c[0], c[1]]); bb(c[0], c[1]); bb((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
        } else if (s[6]) {
          const len = Math.hypot(s[4] - prev[0], s[5] - prev[1]); const m = Math.max(1, Math.min(n * 2, Math.ceil(len / (S * 0.08 + 0.01))));
          for (let i = 1; i <= m; i++) { const t = i / m; const e = world(prev[0] + (s[4] - prev[0]) * t, prev[1] + (s[5] - prev[1]) * t); segs.push(['L', e[0], e[1]]); bb(e[0], e[1]); }
        } else {
          splitCubic(prev, s, n).forEach(([a, b, c]) => { const A = world(a[0], a[1]), B = world(b[0], b[1]), C = world(c[0], c[1]); segs.push(['C', A[0], A[1], B[0], B[1], C[0], C[1]]); bb(C[0], C[1]); });
        }
        prev = [s[4], s[5]];
      });
      if (sp.closed) segs.push(['Z']);
    });
    return { segs, bbox: isFinite(bx0) ? { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 } : null };
  }
  function segsToD(segs) {
    let d = '';
    for (const s of segs) {
      if (s[0] === 'Z') d += 'Z';
      else { d += s[0]; for (let i = 1; i < s.length; i++) d += (i > 1 ? ' ' : '') + fmt(s[i]); }
    }
    return d;
  }

  /* ---------- scene ---------- */
  /**
   * opts: { pageIndex, detail, selected:Set, forThumb }
   */
  function computeScene(state, opts) {
    opts = opts || {};
    const t0 = performance.now();
    const W = state.canvas.w, H = state.canvas.h;
    const { page, index, count } = currentPage(state, opts.pageIndex);
    const D = state.data, show = D.show;
    const L = state.layout, hdr = L.header, gl = L.global;
    const ov = state.overrides || {};
    let els = page.els.filter((e) => e.kind !== 'wdtag');
    const lay = DF.Layouts.layoutPage(L, page, els, { W, H, size: state.type.day.size, data: D, weekStart: D.weekStart, seed: state.seed, headFont: state.type.month.font,
      shapeText: (t, f) => DF.Fonts.shape(t, f || state.type.day.font, {}) });
    els = els.concat(lay.extra || []);
    const cx = W / 2 + gl.x, cy = H / 2 + gl.y, gs = gl.scale, gr = gl.rot * R, gc = Math.cos(gr), gsn = Math.sin(gr);
    const items = []; let idx = 0;
    const cats = state.cats;
    const N = state.notation;
    const notes = [];
    for (const el of els) {
      if (!show[el.kind]) continue;
      const q = lay.pos.get(el.id);
      if (!q || q.hide || q.x == null) continue;
      let x = q.x, y = q.y, rot = q.rot || 0;
      if (el.kind === 'month') { x += hdr.monthDX; y += hdr.monthDY; rot += hdr.monthRot; }
      else if (el.kind === 'year') { x += hdr.yearDX; y += hdr.yearDY; rot += hdr.yearRot; }
      else if (el.kind === 'weekday') { x += hdr.wdDX; y += hdr.wdDY; }
      else if (el.kind === 'week') { x += hdr.wkDX; y += hdr.wkDY; }
      const wx = cx + (x * gc - y * gsn) * gs, wy = cy + (x * gsn + y * gc) * gs;
      const ty = state.type[el.kind];
      const cat = (el.kind === 'day' || (cats.headers && (el.kind === 'weekday'))) ? catOf(el, cats) : null;
      const cs = cat ? cats[cat] : null;
      const o = ov[el.id] || {};
      const it = {
        id: el.id, el, kind: el.kind, index: idx++, x: wx, y: wy, rot: rot + gl.rot + (ty.rotate || 0), scale: (q.scale == null ? 1 : q.scale) * gs * (cs ? cs.scale : 1),
        sx: q.sx || 1, sy: q.sy || 1, skew: ty.skew || 0, op: (ty.opacity == null ? 1 : ty.opacity) * (cs ? cs.opacity : 1) * (q.op == null ? 1 : q.op),
        fill: (cs && cs.fill) || ty.fill, stroke: ty.stroke, strokeW: ty.strokeW, font: (cs && cs.font) || ty.font, bshift: ty.baseline || 0, tracking: ty.tracking || 0,
        text: o.text != null && o.text !== '' ? o.text : DF.Notation.text(el, N, D), warps: [], deforms: [], hidden: !!(el.hidden || o.hidden), locked: !!o.locked, cat,
      };
      items.push(it);
    }
    // effects
    const fxctx = { W, H, seed: state.seed, selected: opts.selected || new Set() };
    DF.Effects.apply(items, state.effects, fxctx);
    // manual overrides
    for (const it of items) {
      const o = ov[it.id]; if (!o) continue;
      if (o.dx) it.x += o.dx; if (o.dy) it.y += o.dy;
      if (o.rot) it.rot += o.rot; if (o.scale != null) it.scale *= o.scale; if (o.sx != null) it.sx *= o.sx;
      if (o.fill) it.fill = o.fill; if (o.stroke) it.stroke = o.stroke; if (o.strokeW != null) it.strokeW = o.strokeW;
      if (o.font) it.font = o.font; if (o.op != null) it.op *= o.op;
    }
    // attached weekday tags follow their date
    if (show.wdtag) {
      const byId = new Map(items.map((i) => [i.id, i]));
      const ty = state.type.wdtag;
      page.els.filter((e) => e.kind === 'wdtag').forEach((el) => {
        const d = byId.get(el.ref); if (!d || d.hidden && !opts.showHidden) return;
        const r = d.rot * R, k = hdr.tagFollow ? d.scale : 1;
        const dx = hdr.tagDX * k, dy = hdr.tagDY * k;
        const o = ov[el.id] || {};
        const cat = catOf(el, cats); const cs = cat ? cats[cat] : null;
        const it = {
          id: el.id, el, kind: 'wdtag', index: idx++, x: d.x + dx * Math.cos(r) - dy * Math.sin(r) + (o.dx || 0), y: d.y + dx * Math.sin(r) + dy * Math.cos(r) + (o.dy || 0),
          rot: d.rot + hdr.tagRot + (ty.rotate || 0) + (o.rot || 0), scale: k * (o.scale != null ? o.scale : 1) * (cs ? cs.scale : 1), sx: o.sx || 1, sy: 1, skew: ty.skew || 0,
          op: (ty.opacity == null ? 1 : ty.opacity) * d.op / ((state.type.day.opacity || 1)) * (cs ? cs.opacity : 1), fill: o.fill || (cs && cs.fill) || ty.fill, stroke: ty.stroke, strokeW: ty.strokeW, font: o.font || (cs && cs.font) || ty.font,
          bshift: ty.baseline || 0, tracking: ty.tracking || 0, text: o.text || DF.Notation.text(el, N, D), warps: d.warps.slice(), deforms: [], hidden: !!o.hidden || d.hidden, locked: !!o.locked, cat,
        };
        items.push(it);
      });
    }
    // geometry
    const detail = opts.detail || (state.render && state.render.detail) || 8;
    const textMode = state.render && state.render.mode === 'text';
    let missingFonts = new Set(), noOutline = 0;
    for (const it of items) {
      const ty = state.type[it.kind];
      const axes = ty.axes && Object.keys(ty.axes).length ? ty.axes : null;
      if (!DF.Fonts.get(it.font)) { missingFonts.add(it.font); it.font = state.type.day.font && DF.Fonts.get(state.type.day.font) ? state.type.day.font : 'inter'; }
      const sh = textMode ? { ok: false } : DF.Fonts.shape(it.text, it.font, { tracking: it.tracking, vertical: ty.vertical, leading: ty.leading, axes });
      it.ty = ty;
      if (sh.ok) {
        const g = buildGeometry(it, sh, ty, detail);
        it.segs = g.segs; it.bbox = g.bbox; it.d = segsToD(g.segs);
      } else {
        it.textMode = true; if (!textMode) noOutline++;
        const S = ty.size * it.scale; const w = Math.max(1, it.text.length) * S * 0.55;
        it.bbox = { x: it.x - w / 2, y: it.y - S / 2, w, h: S };
      }
      it.sw = (it.strokeW || 0) + (ty.weight ? ty.weight * ty.size * it.scale / 1000 : 0);
      it.strokeC = it.strokeW ? it.stroke : it.fill;
    }
    if (missingFonts.size) notes.push('누락된 폰트: ' + [...missingFonts].join(', ') + ' — 기본 폰트로 대체됨. 폰트를 다시 등록하세요.');
    if (noOutline) notes.push(noOutline + '개 오브젝트가 텍스트 렌더링으로 표시됨 (윤곽선 없는 폰트) — 글리프 왜곡 미적용.');
    const scene = { W, H, items, state, page, pageIndex: index, pageCount: count, notes, ms: 0 };
    scene.aux = DF.Aux ? DF.Aux.compute(state, scene) : [];
    scene.ms = performance.now() - t0;
    return scene;
  }

  /* ---------- SVG serialisation ---------- */
  function itemStyleAttrs(it, o) {
    let a = ` fill="${it.fill}"`;
    if (it.sw > 0) a += ` stroke="${it.strokeC}" stroke-width="${fmt(it.sw)}" stroke-linejoin="round"`;
    if (it.op < 0.999) a += ` opacity="${fmt(it.op)}"`;
    if (it.ty.blend && it.ty.blend !== 'normal') a += ` style="mix-blend-mode:${it.ty.blend}"`;
    return a;
  }
  function textElement(it, o) {
    const ty = it.ty; const S = ty.size * it.scale;
    const sx = (ty.width / 100) * it.sx, sy = (ty.height / 100) * it.sy;
    const anchor = ty.align === 'left' ? 'start' : ty.align === 'right' ? 'end' : 'middle';
    const fam = o.exportFamilies ? (DF.Fonts.familyName(it.font)) : null;
    const famCss = o.exportFamilies ? `'${esc(fam)}', ${DF.Fonts.cssFamily(it.font)}` : DF.Fonts.cssFamily(it.font);
    const axes = ty.axes && Object.keys(ty.axes).length ? Object.entries(ty.axes).map(([k, v]) => `'${k}' ${v}`).join(', ') : '';
    const dy = ty.vAlign === 'baseline' ? 0 : ty.vAlign === 'top' ? S * 0.72 : S * 0.36;
    let tf = `translate(${fmt(it.x)} ${fmt(it.y)})`;
    if (it.rot) tf += ` rotate(${fmt(it.rot)})`;
    if (it.skew) tf += ` skewX(${fmt(-it.skew)})`;
    if (sx !== 1 || sy !== 1) tf += ` scale(${fmt(sx)} ${fmt(sy)})`;
    let style = `font-family:${famCss};font-size:${fmt(S)}px;`;
    if (axes) style += `font-variation-settings:${axes};`;
    if (it.tracking) style += `letter-spacing:${fmt(it.tracking / 1000 * S)}px;`;
    if (ty.vertical) style += 'writing-mode:vertical-rl;text-orientation:upright;';
    if (ty.blend && ty.blend !== 'normal') style += `mix-blend-mode:${ty.blend};`;
    const lines = String(it.text).split('\n');
    const body = lines.length === 1 ? esc(lines[0]) : lines.map((l, i) => `<tspan x="0" dy="${i ? fmt(S * (ty.leading || 1.2)) : 0}">${esc(l)}</tspan>`).join('');
    let a = ` fill="${it.fill}"`;
    if (it.sw > 0) a += ` stroke="${it.strokeC}" stroke-width="${fmt(it.sw / Math.max(0.01, Math.sqrt(sx * sy)))}"`;
    if (it.op < 0.999) a += ` opacity="${fmt(it.op)}"`;
    return `<text transform="${tf}" y="${fmt(bshiftY(it, ty) + dy)}" text-anchor="${anchor}" style="${style}"${a}>${body}</text>`;
  }
  const bshiftY = (it) => it.bshift || 0;

  /**
   * o: { screen, textMode:'outline'|'text', bg:true, layers:Set|null, ids:Set|null, crop:'canvas'|'content'|'selection', showHidden, embedFonts }
   */
  function toSVG(scene, o) {
    o = o || {};
    const st = scene.state;
    const W = scene.W, H = scene.H;
    let vb = [0, 0, W, H];
    const pick = (it) => (!o.ids || o.ids.has(it.id)) && (!it.hidden || o.showHidden);
    const visItems = scene.items.filter(pick);
    if (o.crop === 'content' || o.crop === 'selection') {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      visItems.forEach((it) => { if (!it.bbox) return; a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
      if (o.crop === 'content') (scene.aux || []).forEach((p) => { if (p.bbox) { a = Math.min(a, p.bbox.x); b = Math.min(b, p.bbox.y); c = Math.max(c, p.bbox.x + p.bbox.w); d = Math.max(d, p.bbox.y + p.bbox.h); } });
      if (isFinite(a)) { const m = o.padding == null ? 6 : o.padding; vb = [a - m, b - m, c - a + 2 * m, d - b + 2 * m]; }
    }
    const unit = st.canvas.unit;
    const toU = (pt) => unit === 'mm' ? fmt(pt / 72 * 25.4) + 'mm' : unit === 'cm' ? fmt(pt / 72 * 2.54) + 'cm' : unit === 'in' ? fmt(pt / 72) + 'in' : fmt(pt / 72 * 96) + 'px';
    const out = [];
    const wAttr = o.screen ? '' : ` width="${toU(vb[2])}" height="${toU(vb[3])}"`;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.map(fmt).join(' ')}"${wAttr}${o.screen ? ' class="df-art"' : ''}>`);
    if (!o.screen) out.push(`<title>Dateflow — ${esc(scene.page.label)}</title>`);
    if (o.embedFonts) {
      const used = new Set(visItems.filter((i) => i.textMode || o.textMode === 'text').map((i) => i.font));
      let css = '';
      used.forEach((id) => { const e = DF.Fonts.get(id); const buf = e && (e.buffer || e.rawBuffer); if (buf) css += `@font-face{font-family:${e.css};src:url(data:font/otf;base64,${DF.Fonts.bufToB64(buf)});}`; });
      if (css) out.push(`<defs><style>${css}</style></defs>`);
    }
    if (o.clip) out.push(`<defs><clipPath id="dfclip"><rect x="0" y="0" width="${fmt(W)}" height="${fmt(H)}"/></clipPath></defs>`);
    const order = st.layerOrder || DF.State.LAYERS;
    const layerOK = (l) => (!o.layers || o.layers.has(l)) && (o.screen ? true : st.layers[l].visible);
    if (o.clip) out.push('<g clip-path="url(#dfclip)">');
    for (const L of order) {
      if (!layerOK(L)) continue;
      const lp = st.layers[L];
      if (o.screen && !lp.visible) continue;
      const lop = lp.opacity < 0.999 ? ` opacity="${fmt(lp.opacity)}"` : '';
      if (L === 'background') {
        if (o.bg !== false && !st.canvas.transparent) out.push(`<rect id="background" x="${fmt(vb[0])}" y="${fmt(vb[1])}" width="${fmt(vb[2])}" height="${fmt(vb[3])}" fill="${st.canvas.bg}"${lop}${o.screen ? ' data-bg="1"' : ''}/>`);
        continue;
      }
      if (L === 'graphics' || L === 'graphicsFront') {
        const prims = (scene.aux || []).filter((p) => (p.front ? 'graphicsFront' : 'graphics') === L && (!o.ids || o.ids.has(p.id)));
        if (!prims.length) continue;
        out.push(`<g id="${L === 'graphics' ? 'Graphics' : 'Graphics_Front'}"${lop}>`);
        prims.forEach((p) => out.push(DF.Aux.toSVG(p, o)));
        out.push('</g>');
        continue;
      }
      const list = visItems.filter((it) => it.kind === L);
      if (!list.length) continue;
      out.push(`<g id="${({ day: 'Dates', weekday: 'Weekdays', wdtag: 'Weekday_Tags', month: 'Month', year: 'Year', week: 'Weeks' })[L]}"${lop}>`);
      for (const it of list) {
        const sid = it.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const dataAttr = o.screen ? ` data-id="${esc(it.id)}"${it.hidden ? ' class="is-hidden"' : ''}` : ` id="${sid}"`;
        const forceText = o.textMode === 'text' && !(it.deforms.length || it.warps.length);
        if (it.d && !forceText) out.push(`<path${dataAttr} d="${it.d}"${itemStyleAttrs(it, o)}/>`);
        else out.push(`<g${dataAttr}>${textElement(it, o)}</g>`);
      }
      out.push('</g>');
    }
    if (o.clip) out.push('</g>');
    out.push('</svg>');
    return out.join('\n');
  }

  DF.Render = { computeScene, toSVG, pages, currentPage, segsToD, buildGeometry, fmt, esc, toCubics };
})();
