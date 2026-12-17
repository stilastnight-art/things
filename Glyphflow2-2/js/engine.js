/* Glyphflow v2 — engine.js
 * Evaluates a document = typeset text + free pipeline of operators. Each step runs on units of its scope
 * (글자 · 단어 · 행 · 전체) in a local 1000-frame; results move between scopes through world-space outlines.
 * Every computed value is cached by a content key, so dragging a slider only recomputes what depends on it.
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const Ops = () => DF.Ops, OPS = () => DF.Ops.OPS, Lay = () => DF.Layout, Fac = () => DF.Facets;
  const SCOPES = [['glyph', '글자'], ['word', '단어'], ['line', '행'], ['block', '전체']];
  const SKN = { thumb: 200, draft: 280, full: 400, export: 400 }, ENC = { thumb: { cn: 70, rays: 28 }, draft: { cn: 70, rays: 28, steps: 28 }, full: { rays: 40 }, export: {} };
  const QUALITY = { thumb: [95, 120, 420], draft: [120, 140, 480], full: [220, 170, 680], export: [620, 260, 1400] };
  const cyrb = (str) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };

  const cache = new Map(); const CMAX = 1600;
  const cget = (k) => cache.get(k); const cset = (k, v) => { cache.set(k, v); if (cache.size > CMAX) { const it = cache.keys(); for (let i = 0; i < 200; i++) cache.delete(it.next().value); } return v; };
  const layCache = new Map();
  function layoutOf(L) { const k = JSON.stringify(L); let r = layCache.get(k); if (!r) { r = Lay().layout(L); r.key = cyrb(k); layCache.set(k, r); if (layCache.size > 40) layCache.delete(layCache.keys().next().value); } return r; }

  function withN(us, q, sc) { let [Q, lo, hi] = QUALITY[q] || QUALITY.full; if (sc && sc < 1) { Q *= sc; lo = Math.round(lo * Math.max(0.6, sc)); hi = Math.round(hi * sc); } return us.map((u) => Object.assign({}, u, { N: Math.max(lo, Math.min(hi, Math.round((Q * 1000) / Math.max(40, u.gh)))) })); }
  const emptyOf = (type, N, u) => (type === 'region' ? Ops().region(Ops().emptyField(N)) : type === 'skeleton' ? { type: 'skeleton', st: [], u: 10, nodes: [], h: 100 } : { type: 'marks', svg: '' });

  /** evaluate doc synchronously. o = { quality, upto, scale } */
  function evaluate(doc, o) { const g = run(doc, o); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
  /** time-sliced evaluation: yields to the browser every ~12ms; returns null if cancelled */
  async function evaluateAsync(doc, o, cancelled) {
    const g = run(doc, o); let r = g.next(), t = performance.now();
    while (!r.done) { if (performance.now() - t > 12) { await new Promise((res) => setTimeout(res, 0)); if (cancelled && cancelled()) return null; t = performance.now(); } r = g.next(); }
    return r.value;
  }
  function* run(doc, o) {
    o = o || {}; const q = o.quality || 'full';
    const lay = layoutOf(doc.layout); const G = DF.Geo;
    const steps = doc.steps; const upto = o.upto == null ? steps.length - 1 : o.upto;
    const scale = q === 'draft' ? Math.max(0.35, Math.min(1, o.scale || 1)) : 1;
    const unitsBy = {}; const unitsFor = (sc) => (unitsBy[sc] = unitsBy[sc] || withN(Lay().units(lay, sc), q, scale));
    const skN = Math.round(SKN[q] * (scale < 1 ? Math.max(0.6, scale) : 1)); const enc = scale < 1 ? { cn: Math.max(30, Math.round(70 * scale)), rays: Math.max(12, Math.round(28 * scale)), steps: 20 } : ENC[q];
    const res = []; const errors = []; let warn = 0, lastValid = -1;
    // world outlines of a region value in unit u (cached on value)
    const worldPolys = (v, u) => { if (!v._wp) v._wp = {}; return (v._wp[u.id] = v._wp[u.id] || Ops().clean(G.contours(v.f, 0), 20).map((p) => p.map(Lay().toWorld(u.frame)))); };
    function textRegion(u) {
      // identical letters (or words) share computation: their local outlines are identical
      const k = u.scope === 'glyph' ? `TG|${lay.L.font}|${u.label}|${lay.size.toFixed(2)}|${u.N}` : u.scope === 'word' ? `TW|${lay.L.font}|${u.label}|${lay.size.toFixed(2)}|${lay.L.tracking}|${u.N}` : `T|${lay.key}|${u.id}|${u.N}`;
      let v = cget(k); if (v) return v;
      const loc = []; u.members.forEach((m) => lay.glyphs[m].polys.forEach((p) => loc.push(p.map(Lay().toLocal(u.frame)))));
      v = Ops().region(G.sdf(loc, u.N), { polys: loc }); v.key = k; return cset(k, v);
    }
    function valueIn(j, u) {
      if (j < 0) return textRegion(u);
      const R = res[j]; if (!R) throw new Error('앞 단계 결과가 없어요');
      if (R.scope === u.scope) return R.vals.get(u.id);
      if (R.type !== 'region') throw new Error('골격·모듈 결과는 다른 단위로 넘길 수 없어요');
      const set = new Set(u.members); const src = R.units.filter((su) => su.members.some((m) => set.has(m)));
      const k = `C|${src.map((su) => R.vals.get(su.id).key).join(',')}|${u.id}|${u.N}`; let v = cget(k); if (v) return v;
      const loc = []; src.forEach((su) => worldPolys(R.vals.get(su.id), su).forEach((p) => loc.push(p.map(Lay().toLocal(u.frame)))));
      let f = loc.length ? G.sdf(loc, u.N) : Ops().emptyField(u.N);
      const superset = src.every((su) => su.members.every((m) => set.has(m)));
      if (!superset) { const fr = u.frame, toL = Lay().toLocal(fr); const padY = Math.max(0, (lay.lead - (u.cell[3] - u.cell[1])) / 2) + 2, padX = lay.size * 0.03; const a = toL([u.cell[0] - padX, u.cell[1] - padY]), b = toL([u.cell[2] + padX, u.cell[3] + padY]); f = G.F.and(f, G.F.box(u.N, a[0], a[1], b[0], b[1])); }
      v = Ops().region(f); v.key = k; return cset(k, v);
    }
    let prevScope = null;
    for (let i = 0; i <= upto && i < steps.length; i++) {
      const s = steps[i], Op = OPS()[s.op]; if (!Op) { errors[i] = '알 수 없는 단계'; break; }
      const scope = Op.in === 'skeleton' && prevScope ? prevScope : s.scope || 'block';
      const us = unitsFor(scope); const vals = new Map(); let type = null, failed = false;
      for (const u of us) {
        let input;
        try { input = valueIn(i - 1, u); } catch (e) { errors[i] = e.message; failed = true; break; }
        if (s.off) { vals.set(u.id, input); type = input.type; continue; }
        if (input.type !== Op.in) { errors[i] = `${Ops().TYPE_LABEL[Op.in]}을 받는 단계인데 앞 결과가 ${Ops().TYPE_LABEL[input.type]}이에요`; failed = true; break; }
        const p = Fac().effParams(s, u, us);
        let refKey = '';
        const ctx = { N: u.N, skN, enc, ink: o.ink || '#111111', ref: (w) => { const v = valueIn(Math.min(w, i - 1), u); refKey = v.key; return v; } };
        if (s.op === 'combine') { try { refKey = valueIn(Math.min(p.with, i - 1), u).key; } catch (e) { /* reported by run */ } }
        const k = `S|${cyrb(input.key + '|' + s.op + JSON.stringify(p) + refKey + (s.op === 'module' ? ctx.ink : ''))}|${u.N}|${q === 'thumb' ? 't' : ''}${skN}`;
        let out = cget(k);
        if (!out) {
          if (Op.in === 'skeleton' && !input.st.length) out = emptyOf(Op.out, u.N);
          else { try { out = Op.run(p, input, ctx); } catch (e) { warn++; out = emptyOf(Op.out, u.N); if (us.length === 1) { errors[i] = e.message || String(e); failed = true; } } }
          out.key = k; if (!failed) cset(k, out);
        }
        if (failed) break;
        vals.set(u.id, out); type = out.type;
        yield;
      }
      if (failed) break;
      res[i] = { scope, units: us, vals, type }; prevScope = scope; lastValid = i;
    }
    return { lay, res, errors, warn, lastValid, unitsFor, textRegion };
  }

  /* ---------------- composition ---------------- */
  const mix = (a, b, t) => Ops().mix(a, b, t);
  function glyphPath(g, lay) {
    const sh = DF.Fonts.shape(g.ch, lay.L.font, {}); const s = lay.size, f = (v) => Math.round(v * 10) / 10; const X = (x) => f(g.x + x * s), Y = (y) => f(g.base + y * s);
    return sh.cmds.map((c) => (c.t === 'M' ? `M${X(c.x)} ${Y(c.y)}` : c.t === 'L' ? `L${X(c.x)} ${Y(c.y)}` : c.t === 'Q' ? `Q${X(c.x1)} ${Y(c.y1)} ${X(c.x)} ${Y(c.y)}` : c.t === 'C' ? `C${X(c.x1)} ${Y(c.y1)} ${X(c.x2)} ${Y(c.y2)} ${X(c.x)} ${Y(c.y)}` : 'Z')).join('');
  }
  function unitSVG(v, u, style, col, o) {
    if (!v || style === 'off') return '';
    const ink = col.ink, paper = col.paper, fr = u.frame, fp = (f) => Ops().fieldPath(f, { xf: Lay().toWorld(fr), scale: 1 / fr.k, curves: o.curves, minA: 20 });
    if (v.type === 'marks') { if (!v.svg) return ''; const t = `translate(${(fr.cx - 500 / fr.k).toFixed(2)} ${(fr.cy - 500 / fr.k).toFixed(2)}) scale(${(1 / fr.k).toFixed(5)})`; const inner = v.svg.replace(/#111111/g, ink); return `<g transform="${t}"${style === 'gray' ? ' opacity="0.25"' : ''}>${inner}</g>`; }
    if (v.type === 'skeleton') { const tw = Lay().toWorld(fr); const d = v.st.map((s) => DF.Geo.lineD(s.pts.map(tw))).join(''); return d ? `<path d="${d}" fill="none" stroke="${style === 'black' ? ink : mix(ink, paper, 0.55)}" stroke-width="${style === 'black' ? 2.4 / 1 : 1.2}" stroke-linecap="round" stroke-linejoin="round"/>` : ''; }
    if (style === 'outline') { const d = fp(v.f); return d ? `<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>` : ''; }
    if (v.tones && style === 'black') return v.tones.map((t) => { const d = fp(t.f); return d ? `<path d="${d}" fill="${mix(paper, ink, t.tone)}" fill-rule="evenodd"/>` : ''; }).join('');
    const d = fp(v.f); return d ? `<path d="${d}" fill="${style === 'gray' ? mix(paper, ink, 0.2) : ink}" fill-rule="evenodd"/>` : '';
  }
  /** layers: [{name, kind:'source'|'step'|'final', parts:[{label, svg}]}] */
  function compose(doc, ev, o) {
    o = o || {}; const col = o.col || { ink: '#111111', paper: '#ffffff' }; const lay = ev.lay; const layers = [];
    const last = Math.min(o.upto == null ? doc.steps.length - 1 : o.upto, ev.lastValid);
    const ss = doc.layout.showSource || 'off';
    if (ss !== 'off' || last < 0) {
      const style = last < 0 ? 'black' : ss;
      const parts = lay.glyphs.map((g) => { const d = glyphPath(g, lay); return { label: g.ch, svg: style === 'outline' ? `<path d="${d}" fill="none" stroke="${col.ink}" stroke-width="1.4"/>` : `<path d="${d}" fill="${style === 'gray' ? mix(col.paper, col.ink, 0.2) : col.ink}"/>` }; });
      layers.push({ name: '원래 글자', kind: 'source', parts });
    }
    for (let j = 0; j <= last; j++) {
      const R = ev.res[j]; const style = j === last ? 'black' : doc.steps[j].display || 'off'; if (style === 'off') continue;
      let parts;
      const toned = style === 'black' && R.type === 'region' && R.units.some((u) => R.vals.get(u.id).tones);
      if (toned && R.units.length > 1) { // tone levels across all units, lightest first, so neighbouring units merge instead of covering each other
        const K = Math.max(...R.units.map((u) => (R.vals.get(u.id).tones || []).length)); parts = [];
        for (let t = 0; t < K; t++) R.units.forEach((u) => { const v = R.vals.get(u.id); const tn = v.tones && v.tones[t]; if (!tn) return; const d = Ops().fieldPath(tn.f, { xf: Lay().toWorld(u.frame), scale: 1 / u.frame.k, curves: o.curves, minA: 20 }); if (d) parts.push({ label: `${u.label}_농도${t + 1}`, svg: `<path d="${d}" fill="${mix(col.paper, col.ink, tn.tone)}" fill-rule="evenodd"/>` }); });
      } else parts = R.units.map((u) => ({ label: u.label, svg: unitSVG(R.vals.get(u.id), u, style, col, o) })).filter((p) => p.svg);
      layers.push({ name: j === last ? '결과' : `${j + 1}_${OPS()[doc.steps[j].op].label}`, kind: j === last ? 'final' : 'step', parts });
    }
    return layers;
  }
  const esc = (s) => String(s).replace(/[^\w가-힣]+/g, '_').slice(0, 24) || 'x';
  /** mode: 'preview' | 'units' (글자별 그룹) | 'steps' (단계별 레이어) | 'flat' (하나의 그룹) */
  function svgDoc(ev, layers, col, mode) {
    const W = ev.lay.W, H = ev.lay.H, art = ev.lay.art;
    if (mode === 'preview' || !mode) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${col.paper}"/>${layers.map((l) => l.parts.map((p) => p.svg).join('')).join('')}</svg>`;
    let body = '';
    if (mode === 'flat') body = `<g id="Glyphflow">${layers.map((l) => l.parts.map((p) => p.svg).join('')).join('')}</g>`;
    else if (mode === 'steps') body = layers.map((l, i) => `<g id="${String(i + 1).padStart(2, '0')}_${esc(l.name)}">${l.parts.map((p) => p.svg).join('')}</g>`).join('');
    else body = layers.map((l, i) => `<g id="${String(i + 1).padStart(2, '0')}_${esc(l.name)}">${l.parts.map((p, k) => `<g id="${esc(l.name)}_${String(k + 1).padStart(3, '0')}_${esc(p.label)}">${p.svg}</g>`).join('')}</g>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${art.w}mm" height="${art.h}mm" viewBox="0 0 ${W} ${H}"><g id="00_바탕"><rect width="${W}" height="${H}" fill="${col.paper}"/></g>${body.replace(/ href="#/g, ' xlink:href="#')}</svg>`;
  }

  /* ---------------- document helpers ---------------- */
  function newDoc(layout, steps) { return { v: 2, layout: Object.assign({}, Lay().DEFAULT, layout || {}), steps: steps || [], userSvgs: {} }; }
  function step(op, p, extra) { const s = Ops().makeStep(op, p); s.scope = 'block'; s.vars = {}; s.off = false; return Object.assign(s, extra || {}); }

  DF.Engine = { evaluate, evaluateAsync, compose, svgDoc, newDoc, step, SCOPES, cache, layoutOf, cyrb, QUALITY };
})();
