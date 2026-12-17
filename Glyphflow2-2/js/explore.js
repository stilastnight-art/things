/* Glyphflow v2 — explore.js : generate whole documents (free operator combinations), pick, narrow down, save, or open in the editor.
 * Tiles are rendered by the same engine as the editor, so a picked result opens unchanged. */
(function () {
  'use strict';
  const DF = window.DF, E = () => DF.Engine, M = () => DF.Mutate;
  const $ = (q, r) => (r || document).querySelector(q);
  const h = (tag, props, ...kids) => { const el = document.createElement(tag); if (props) for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v); } kids.flat().forEach((c) => { if (c == null || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); }); return el; };
  const wait = () => new Promise((r) => setTimeout(r, 0));
  const hasKorean = (s) => /[ㄱ-힝]/.test(s);
  const OPLABEL = { space: '여백', symmetry: '겹침', skeleton: '골격', weight: '획', module: '모듈', combine: '합치기' };
  const SCOPE = { glyph: '글자', word: '단어', line: '행', block: '전체' };

  /* ---------- document generation ---------- */
  const st = (op, p, extra) => E().step(op, Object.assign(DF.Ops.defaults(op), p || M().RAND[op]()), extra);
  const T = [
    { fam: 'space', w: 3, make: () => [st('space')] },
    { fam: 'sym', w: 3, make: () => [st('symmetry')] },
    { fam: 'stroke', w: 4, make: () => [st('skeleton'), st('weight')] },
    { fam: 'module', w: 3, make: () => [st('module')] },
    { fam: 'pipe', w: 1.5, src: 'outline', make: () => [st('space', Object.assign(M().RAND.space(), { mode: M().pick(['space', 'aperture', 'counter']), arrange: 'inplace' })), st('skeleton'), st('weight')] },
    { fam: 'pipe', w: 2, make: () => [st('symmetry', null, { display: M().rnd() < 0.6 ? 'gray' : 'off' }), st('skeleton'), st('weight')] },
    { fam: 'pipe', w: 1.5, make: () => [st('skeleton', { prune: M().r2(M().U(0.8, 1.2)), arrange: 'inplace' }), st('weight', Object.assign(M().RAND.weight(), { render: 'fill', profile: 'none' })), st('module')] },
    { fam: 'pipe', w: 1.5, make: () => [st('symmetry'), st('module')] },
    { fam: 'pipe', w: 1, make: () => [st('space', Object.assign(M().RAND.space(), { mode: M().pick(['mass', 'space']), arrange: 'inplace' })), st('module')] },
    { fam: 'pipe', w: 1.5, make: () => [st('skeleton', { arrange: 'inplace', prune: M().r2(M().U(0.8, 1.2)) }), st('weight'), st('symmetry', Object.assign(M().RAND.symmetry(), { combine: M().pick(['xor', 'xor', 'exact1']) }))] },
    { fam: 'pipe', w: 1, make: () => [st('symmetry'), st('space', Object.assign(M().RAND.space(), { mode: M().pick(['counter', 'space', 'mass']) }))] },
    { fam: 'pipe', w: 1.5, make: () => [st('skeleton', { arrange: 'inplace' }), st('weight'), st('combine')] },
  ];
  const isShort = (t) => !/\s/.test(t.trim()) && Array.from(t.trim()).length <= 6;
  function layoutFor(text, font, art) {
    const f = hasKorean(text) ? 'noto-sans-kr' : font === 'random' ? M().pick(M().FONTS) : font;
    if (isShort(text)) { const n = Array.from(text.trim()).length; return { text: text.trim(), font: f, art, fit: 'ink', margin: Math.round((n === 1 ? M().U(0.15, 0.2) : M().U(0.1, 0.14)) * 1000), tracking: Math.round(M().U(40, 140)), wrap: 'manual', align: 'center', valign: 'middle', leading: 1.1 }; }
    return { text, font: f, art, fit: 'box', margin: Math.round(M().U(50, 90)), tracking: Math.round(M().U(-20, 60)), wrap: 'auto', align: M().pick(['left', 'left', 'center', 'justify']), valign: M().pick(['top', 'middle']), leading: M().r2(M().U(0.95, 1.2)) };
  }
  // pick a primary numeric facet of a step to vary along the text
  function addVariation(steps) {
    const cands = []; steps.forEach((s, i) => { DF.Facets.facetsOf(s.op).filter((f) => f.type === 'range' && f.primary && !f.handle !== false && f.handle !== 'offset' && (!f.show || f.show(s.p))).forEach((f) => cands.push([i, f])); });
    if (!cands.length) return; const [i, f] = M().pick(cands); const span = f.max - f.min;
    steps[i].vars[f.id] = { amt: M().r2((M().rnd() < 0.5 ? -1 : 1) * span * M().U(0.25, 0.6)), dist: M().wpick([['order', 4], ['sine', 2], ['alt', 1.5], ['noise', 1.5], ['line', 1], ['center', 0.7], ['random', 0.6]]), freq: M().r2(M().U(0.6, 2.5)), seed: M().I(1, 99) };
  }
  function randomDoc(text, font, art, fams) {
    const pool = T.filter((t) => !fams.length || fams.includes(t.fam)); let t = pool[0], x = M().rnd() * pool.reduce((s, q) => s + q.w, 0); for (const q of pool) { x -= q.w; if (x <= 0) { t = q; break; } }
    const L = layoutFor(text, font, art); const steps = t.make();
    if (t.src || (t.fam === 'space' && M().rnd() < 0.4)) L.showSource = 'outline';
    const multi = Array.from(text.replace(/\s/g, '')).length > 1;
    if (multi) { const sc = isShort(text) ? M().wpick([['block', 5], ['glyph', 3]]) : M().wpick([['glyph', 4], ['word', 1.5], ['line', 1.5], ['block', 2]]); steps.forEach((s) => { s.scope = sc; }); if (sc !== 'block' && M().rnd() < 0.55) addVariation(steps); }
    return E().newDoc(L, steps);
  }
  function similar(doc, strength) {
    const d = M().clone(doc); const k = M().rnd(); const S = d.steps;
    if (k < 0.62 || !S.length) { const idx = S.map((_, i) => i); const n = M().rnd() < 0.6 ? 1 : 2; for (let j = 0; j < n && idx.length; j++) { const i = idx.splice(Math.floor(M().rnd() * idx.length), 1)[0]; const m = M().mutate(S[i], strength); S[i].p = m.p; } if (M().rnd() < 0.1 && !hasKorean(d.layout.text)) d.layout.font = M().pick(M().FONTS.filter((f) => f !== d.layout.font)); }
    else if (k < 0.74) { const i = Math.floor(M().rnd() * S.length); S[i] = Object.assign(M().reroll(S[i], true), {}); }
    else if (k < 0.86 && Array.from(d.layout.text.replace(/\s/g, '')).length > 1) { // vary along the text
      const withVar = S.filter((s) => Object.keys(s.vars || {}).length);
      if (withVar.length && M().rnd() < 0.6) { const s = M().pick(withVar); const v = s.vars[M().pick(Object.keys(s.vars))]; if (M().rnd() < 0.5) v.dist = M().pick(DF.Facets.DIST)[0]; else v.amt = M().r2(v.amt * M().U(0.4, 1.8)); }
      else { if (S.every((s) => s.scope === 'block')) S.forEach((s) => { s.scope = M().pick(['glyph', 'word', 'line']); }); addVariation(S); }
    } else { const last = S[S.length - 1]; const outT = last ? DF.Ops.OPS[last.op].out : 'region';
      if (outT === 'region') S.push(st(M().pick(['combine', 'symmetry', 'space']), null, { scope: last ? last.scope : 'block' }));
      else S.splice(S.length - 1, 0, st('symmetry', null, { scope: last.scope })); }
    return d;
  }

  /* ---------- quality gate ---------- */
  function stats(ev) {
    const R = ev.res[ev.lastValid]; if (!R) return null;
    if (R.type === 'marks') { let len = 0; R.vals.forEach((v) => { len += v.svg.length; }); return { marks: true, len, sig: 'm' + len }; }
    let cov = 0, cx = 0, loops = 0, A = 0, P = 0; const us = R.units;
    us.forEach((u) => { const v = R.vals.get(u.id); let c = 0; const a = v.f.v; for (let i = 0; i < a.length; i++) if (a[i] > 0) c++; cov += c / a.length; });
    if (us.length === 1) { const v = R.vals.get(us[0].id); DF.Geo.contours(v.f, 0).filter((p) => Math.abs(DF.Geo.area(p)) > 60).forEach((p) => { loops++; A += DF.Geo.area(p); for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; P += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); } }); cx = Math.abs(A) > 1 ? (P * P) / (4 * Math.PI * Math.abs(A)) : 0; }
    // world signature on a 30×30 grid
    const W = ev.lay.W, H = ev.lay.H; let sig = '';
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) { const wx = ((x + 0.5) * W) / 30, wy = ((y + 0.5) * H) / 30; let ins = false; for (const u of us) { const fr = u.frame; const lx = (wx - fr.cx) * fr.k + 500, ly = (wy - fr.cy) * fr.k + 500; if (lx < 0 || ly < 0 || lx > 1000 || ly > 1000) continue; if (DF.Geo.F.sample(R.vals.get(u.id).f, lx, ly) > 0) { ins = true; break; } } sig += ins ? '1' : '0'; }
    return { cov: cov / us.length, cx, loops, single: us.length === 1, sig };
  }
  const near = (a, b) => { if (a[0] === 'm' || b[0] === 'm') return a === b; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d < a.length * 0.02; };
  function accept(ev, sigs) {
    if (ev.errors.some(Boolean)) return false; const s = stats(ev); if (!s) return false;
    if (s.marks) { if (s.len < 400) return false; } else { if (s.cov < 0.02 || s.cov > 0.68) return false; if (s.single && s.cx < 1.9 && s.loops <= 2) return false; }
    if (sigs.some((q) => near(q, s.sig))) return false; sigs.push(s.sig); return true;
  }

  /* ---------- view ---------- */
  const X = { gens: [], tok: 0, ar: 1, auto: true, size: 360, refineTok: 0 }; const COUNT = 20;
  const GAP = 12;
  /** choose columns so the artwork is as large as the viewport allows.
   *  auto: if every result fits on one screen at a comfortable size, show them all; otherwise aim for ~2 rows per screen. */
  function layoutGrid() {
    const grid = $('#x-grid'); if (!grid) return;
    const cw = grid.clientWidth; const top = grid.getBoundingClientRect().top - $('#explore').getBoundingClientRect().top;
    const ah = Math.max(240, $('#explore').clientHeight - top - 16);
    const n = Math.max(1, grid.children.length); const ar = X.ar; let cols;
    if (X.auto) {
      let best = 0, bestC = 1;
      for (let c = 1; c <= n; c++) { const w = (cw - GAP * (c - 1)) / c; const hgt = w / ar; const rows = Math.ceil(n / c); if (rows * hgt + GAP * (rows - 1) <= ah && w > best) { best = w; bestC = c; } }
      if (best / ar >= ah * 0.4) cols = bestC;
      else { const target = ah * 0.46 * ar; cols = Math.max(2, Math.round((cw + GAP) / (target + GAP))); }
      cols = Math.min(cols, n);
    } else cols = Math.max(1, Math.round((cw + GAP) / (X.size + GAP)));
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    const tw = (cw - GAP * (cols - 1)) / cols; X.tileW = tw;
    const lab = $('#x-size-val'); if (lab) lab.textContent = `${cols}열 · ${Math.round(tw)}px`;
    if (!X.auto) { const r = $('#x-size'); if (r && +r.value !== X.size) r.value = X.size; }
    scheduleRefine();
  }
  // redraw tiles at higher resolution once they are shown large (background, cancellable)
  let refineT = 0;
  function scheduleRefine() { clearTimeout(refineT); refineT = setTimeout(refine, 250); }
  async function refine() {
    const tok = ++X.refineTok; const want = X.tileW > 520 ? 'full' : X.tileW > 260 ? 'draft' : null; if (!want) return;
    const tiles = [...document.querySelectorAll('#x-grid .xt')];
    for (const el of tiles) {
      if (tok !== X.refineTok) return; if (!el._doc || el._q === want || (el._q === 'full' && want === 'draft')) continue;
      await wait(); if (tok !== X.refineTok) return;
      try { const ev = E().evaluate(el._doc, { quality: want }); const col = { ink: '#111111', paper: '#ffffff' }; el.querySelector('.xa').innerHTML = E().svgDoc(ev, E().compose(el._doc, ev, { col, curves: want === 'full' }), col, 'preview'); el._q = want; } catch (e) { /* keep thumb */ }
    }
  }
  const chain = (doc) => { const sc = new Set(doc.steps.map((s) => s.scope)); const vars = doc.steps.some((s) => Object.keys(s.vars || {}).length); return doc.steps.map((s) => OPLABEL[s.op]).filter((l, i, a) => !(l === '획' && a[i - 1] === '골격')).map((l) => (l === '골격' ? '획' : l)).join(' → ') + (sc.size === 1 && !sc.has('block') ? ` · ${SCOPE[[...sc][0]]}마다` : '') + (vars ? ' · 변화' : ''); };
  function settings() { return { text: ($('#x-text').value || 'a').slice(0, 400), font: $('#x-font').value, art: $('#x-art').value, fams: [...document.querySelectorAll('#x-fams input:checked')].map((i) => i.value), strength: +$('#x-strength').value }; }
  async function generate(seed) {
    const tok = ++X.tok; const S = settings(); const grid = $('#x-grid'); grid.innerHTML = ''; const tiles = [];
    const tall = (DF.Layout.ARTBOARDS[seed ? seed.layout.art : S.art] || {}).h / ((DF.Layout.ARTBOARDS[seed ? seed.layout.art : S.art] || {}).w || 1);
    X.ar = 1 / (tall || 1); grid.style.setProperty('--ar', String(X.ar)); X.refineTok++;
    for (let i = 0; i < COUNT; i++) { const el = h('div', { class: 'xt' + (seed && i === 0 ? ' seed' : '') }, h('div', { class: 'xa' }, h('span', { class: 'wait' }, '…'))); grid.append(el); tiles.push(el); }
    layoutGrid();
    const text = seed ? seed.layout.text : S.text;
    await DF.Fonts.ensure(hasKorean(text) ? ['noto-sans-kr', 'inter-black'] : M().FONTS);
    const items = []; const sigs = []; $('#x-status').textContent = '생성 중…';
    for (let i = 0; i < COUNT; i++) {
      if (tok !== X.tok) return; await wait();
      let doc = null, ev = null;
      for (let t = 0; t < 8; t++) {
        const d = seed ? (i === 0 ? M().clone(seed) : similar(seed, S.strength)) : randomDoc(S.text, S.font, S.art, S.fams);
        const e = E().evaluate(d, { quality: 'thumb' });
        if ((seed && i === 0) || accept(e, sigs)) { doc = d; ev = e; if (seed && i === 0) { const st0 = stats(e); if (st0) sigs.push(st0.sig); } break; }
      }
      if (!doc) { tiles[i].remove(); layoutGrid(); continue; }
      items.push(doc); drawTile(tiles[i], doc, ev, seed && i === 0);
      $('#x-status').textContent = `생성 중 ${i + 1} / ${COUNT}`;
    }
    $('#x-status').textContent = seed ? `굵은 테두리가 고른 것 — 나머지 ${items.length - 1}개는 비슷한 변형` : `${items.length}개 — 마음에 드는 걸 누르면 비슷한 것들이 다시 나와요`;
    layoutGrid();
    X.gens.push({ seed: seed || null, items }); if (X.gens.length > 30) X.gens.shift(); $('#x-back').disabled = X.gens.length < 2;
    try { localStorage.setItem('glyphflow.v2.explore', JSON.stringify({ s: { text: S.text, font: S.font, art: S.art }, seed: seed || null })); } catch (e) { /* ignore */ }
  }
  function drawTile(el, doc, ev, isSeed) {
    const col = { ink: '#111111', paper: '#ffffff' }; const L = E().compose(doc, ev, { col, curves: false });
    el.innerHTML = ''; el._doc = doc; el._q = 'thumb';
    el.append(h('div', { class: 'xa', html: E().svgDoc(ev, L, col, 'preview'), title: '클릭: 이것과 비슷한 것 더 보기', onclick: () => generate(doc) }),
      h('div', { class: 'xc' }, h('span', null, (isSeed ? '고른 것 · ' : '') + chain(doc)), h('div', { class: 'xacts' },
        h('button', { title: 'Illustrator용 SVG (글자별 그룹, 고해상도)', onclick: (e) => { e.stopPropagation(); DF.App.exportDoc(doc, e.currentTarget); } }, 'SVG'),
        h('button', { title: '편집 화면에서 다듬기', onclick: (e) => { e.stopPropagation(); DF.App.openInEditor(doc); } }, '다듬기'))));
    if (isSeed) el.append(h('span', { class: 'xseed' }, '고른 것'));
  }
  function back() {
    if (X.gens.length < 2) return; X.gens.pop(); const g = X.gens[X.gens.length - 1]; const tok = ++X.tok; const grid = $('#x-grid'); grid.innerHTML = '';
    const a0 = DF.Layout.ARTBOARDS[(g.items[0] || {}).layout ? g.items[0].layout.art : 'square'] || { w: 1, h: 1 }; X.ar = a0.w / a0.h; grid.style.setProperty('--ar', String(X.ar));
    g.items.forEach((doc, i) => { const el = h('div', { class: 'xt' + (g.seed && i === 0 ? ' seed' : '') }); grid.append(el); const ev = E().evaluate(doc, { quality: 'thumb' }); if (tok === X.tok) drawTile(el, doc, ev, g.seed && i === 0); });
    layoutGrid();
    $('#x-back').disabled = X.gens.length < 2;
  }
  function sizeCtl() {
    const auto = h('button', { class: 'chipb on', id: 'x-auto', title: '화면 크기와 결과 개수에 맞춰 자동으로' }, '자동');
    const r = h('input', { type: 'range', id: 'x-size', min: 160, max: 1100, step: 10, value: X.size, title: '썸네일 크기' });
    auto.addEventListener('click', () => { X.auto = !X.auto; auto.classList.toggle('on', X.auto); if (!X.auto) X.size = Math.round(X.tileW || X.size); layoutGrid(); });
    r.addEventListener('input', () => { X.auto = false; auto.classList.remove('on'); X.size = +r.value; layoutGrid(); });
    return h('div', { class: 'sizectl' }, h('span', { class: 'muted' }, '크기'), auto, r, h('span', { id: 'x-size-val', class: 'mono muted' }));
  }
  function build() {
    const fams = [['space', '여백'], ['sym', '겹침'], ['stroke', '획'], ['module', '모듈'], ['pipe', '결합']];
    const fontSel = h('select', { id: 'x-font' }, h('option', { value: 'random' }, '서체 섞기'), ...DF.App.FONTS.map(([v, l]) => h('option', { value: v }, l)));
    const artSel = h('select', { id: 'x-art' }, ...Object.entries(DF.Layout.ARTBOARDS).map(([k, a]) => h('option', { value: k }, a.label)));
    const txt = h('textarea', { id: 'x-text', rows: 1, placeholder: '글자, 단어, 문장 — 줄바꿈도 됩니다' }); txt.value = 'a';
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); generate(); } });
    txt.addEventListener('input', () => { txt.rows = Math.min(4, txt.value.split('\n').length); });
    $('#explore').append(h('div', { class: 'xbar' }, txt, fontSel, artSel,
      h('div', { id: 'x-fams', class: 'chips' }, fams.map(([v, l]) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: v }), h('span', null, l)))),
      h('button', { class: 'b primary', onclick: () => generate() }, '새로 생성'),
      h('button', { class: 'b', id: 'x-back', disabled: true, onclick: back }, '← 이전'),
      h('label', { class: 'tg', title: '비슷한 것을 만들 때 얼마나 멀리 벗어날지' }, '변화 폭', h('input', { type: 'range', id: 'x-strength', min: 0.15, max: 0.9, step: 0.05, value: 0.4 })),
      h('span', { class: 'grow' }),
      sizeCtl(),
      h('span', { id: 'x-status', class: 'muted', title: 'Enter로 생성, Shift+Enter로 줄바꿈. 방향을 안 고르면 전부 섞어요. 칸을 누르면 비슷한 것들, 칸 위에 올리면 SVG 저장 · 다듬기.' })),
      h('div', { id: 'x-grid', class: 'xgrid' }));
    window.addEventListener('resize', () => { if (!$('#explore').hidden) layoutGrid(); });
    let saved = null; try { saved = JSON.parse(localStorage.getItem('glyphflow.v2.explore') || 'null'); } catch (e) { /* ignore */ }
    if (saved && saved.s) { txt.value = saved.s.text || 'a'; txt.rows = Math.min(4, txt.value.split('\n').length); fontSel.value = saved.s.font || 'random'; artSel.value = saved.s.art || 'square'; }
    generate(saved && saved.seed ? saved.seed : null);
  }
  DF.Explore = { build, generate, similar, randomDoc, layoutGrid };
})();
