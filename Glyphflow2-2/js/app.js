/* Glyphflow v2 — app.js : editor (Typeflow-style property panel over a free pipeline), recipes, export, modes */
(function () {
  'use strict';
  const DF = window.DF, E = DF.Engine, F = DF.Facets, O = DF.Ops, M = DF.Mutate;
  const $ = (q, r) => (r || document).querySelector(q);
  const h = (tag, props, ...kids) => { const el = document.createElement(tag); if (props) for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v); } kids.flat().forEach((c) => { if (c == null || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); }); return el; };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const wait = () => new Promise((r) => setTimeout(r, 0));
  const hasKorean = (s) => /[ㄱ-힝]/.test(s);
  const FONTS = [['inter-black', 'Inter Black'], ['inter', 'Inter Regular'], ['archivo-black', 'Archivo Black'], ['anton', 'Anton'], ['lm-roman', 'Latin Modern Roman'], ['noto-sans-kr', 'Noto Sans KR (한글)']];
  const LS = 'glyphflow.v2.doc';
  const fmt = (v, step) => { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2; return (+v).toFixed(d); };

  /* ---------------- state & history ---------------- */
  const S = { doc: null, focus: -1, invert: false, more: {}, structOpen: false, rawOpen: {}, compare: null, exportMode: 'units', exportQ: 'export' };
  const hist = { stack: [], i: -1 };
  function commit() {
    const s = JSON.stringify(S.doc); if (hist.stack[hist.i] === s) return;
    hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(s); if (hist.stack.length > 150) hist.stack.shift(); hist.i = hist.stack.length - 1;
    try { localStorage.setItem(LS, s); } catch (e) { /* storage unavailable */ } syncUndo();
  }
  function restore(s) { S.doc = normDoc(JSON.parse(s)); registerSvgs(); }
  function undo() { if (hist.i > 0) { hist.i--; restore(hist.stack[hist.i]); rebuild(); syncUndo(); } }
  function redo() { if (hist.i < hist.stack.length - 1) { hist.i++; restore(hist.stack[hist.i]); rebuild(); syncUndo(); } }
  function syncUndo() { $('#btn-undo').disabled = hist.i <= 0; $('#btn-redo').disabled = hist.i >= hist.stack.length - 1; }
  function normDoc(d) { d.layout = Object.assign({}, DF.Layout.DEFAULT, d.layout); d.userSvgs = d.userSvgs || {}; d.steps.forEach((s) => { s.uid = s.uid || Math.random().toString(36).slice(2, 9); s.vars = s.vars || {}; s.scope = s.scope || 'block'; s.display = s.display || 'off'; s.p = Object.assign(O.defaults(s.op), s.p); }); return d; }
  function registerSvgs() { Object.entries(S.doc.userSvgs || {}).forEach(([n, t]) => { try { DF.Rules.addUserSVG(n, t); } catch (e) { /* ignore */ } }); }
  const colors = () => (S.invert ? { ink: '#f4f3ef', paper: '#111111' } : { ink: '#111111', paper: '#ffffff' });
  const fontsOf = (doc) => { const f = new Set(['inter-black', doc.layout.font]); if (hasKorean(doc.layout.text)) f.add('noto-sans-kr'); doc.steps.forEach((s) => { if (s.op === 'module') f.add('inter-black'); }); return [...f]; };

  /* ---------------- rendering ---------------- */
  // draft while the hand is moving (resolution adapts to keep ~60–100ms per frame), full quality only after release / idle
  let last = null, rafId = 0, fullT = 0, renderTok = 0, busyDraft = false, pendingDraft = false;
  const R = { scale: 1, down: false };
  document.addEventListener('pointerdown', () => { R.down = true; }, true);
  document.addEventListener('pointerup', () => { R.down = false; }, true);
  function requestRender(q) {
    if (q === 'draft') {
      clearTimeout(fullT);
      if (busyDraft) { pendingDraft = true; return; }
      cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => renderNow('draft'));
      armFull(450);
    } else { clearTimeout(fullT); $('#busy').hidden = false; fullT = setTimeout(() => renderNow('full'), 10); }
  }
  function armFull(ms) { clearTimeout(fullT); fullT = setTimeout(() => { if (R.down) armFull(300); else { $('#busy').hidden = false; renderNow('full'); } }, ms); }
  async function renderNow(q) {
    const tok = ++renderTok; await DF.Fonts.ensure(fontsOf(S.doc)); if (tok !== renderTok) return;
    const t0 = performance.now(); const col = colors();
    const upto = S.compare != null ? S.compare : undefined;
    if (q === 'draft') busyDraft = true;
    let ev; try { ev = q === 'draft' ? E.evaluate(S.doc, { quality: q, upto, scale: R.scale }) : await E.evaluateAsync(S.doc, { quality: q, upto }, () => tok !== renderTok); if (!ev) return; } catch (e) { busyDraft = false; console.error(e); $('#status').textContent = '계산 오류: ' + e.message; $('#busy').hidden = true; return; }
    if (S.compare == null && q !== 'draft') last = ev; else if (!last) last = ev;
    const L = E.compose(S.doc, ev, { col, curves: q !== 'draft', upto });
    const W = ev.lay.W, H = ev.lay.H; const wrap = $('#art-wrap'); wrap.style.aspectRatio = `${W} / ${H}`;
    $('#art').innerHTML = E.svgDoc(ev, L, col, 'preview');
    const ms = performance.now() - t0; const err = ev.errors.findIndex(Boolean);
    const units = ev.res[ev.lastValid] ? ev.res[ev.lastValid].units.length : ev.lay.glyphs.length;
    $('#status').textContent = (S.compare != null ? '적용 전 · ' : '') + (err >= 0 ? `${err + 1}단계 오류: ${ev.errors[err]}` : `${ev.lay.glyphs.length}자 · ${units}단위 · ${ms.toFixed(0)}ms${q === 'draft' ? ' (빠른 미리보기)' : ''}`) + (ev.warn ? ` · ${ev.warn}개 단위는 비어 있음` : '');
    $('#busy').hidden = q !== 'draft' ? true : $('#busy').hidden; drawHandles(ev);
    if (q === 'draft') {
      busyDraft = false;
      const LV = [1, 0.75, 0.55, 0.4, 0.3]; let li = LV.indexOf(R.scale); if (li < 0) li = 0; // fixed levels keep cache keys stable
      if (ms > 70) li = Math.min(LV.length - 1, li + (ms > 200 ? 2 : 1)); else if (ms < 30) li = Math.max(0, li - 1); R.scale = LV[li];
      if (pendingDraft) { pendingDraft = false; requestAnimationFrame(() => renderNow('draft')); armFull(450); }
    }
  }

  /* ---------------- panel ---------------- */
  const groups = () => F.groupsOf(S.doc.steps);
  function rebuild() { renderPanel(); renderStruct(); requestRender('full'); }
  function changed(q) { requestRender(q || 'full'); if (q !== 'draft') commit(); }
  function renderPanel() {
    const P = $('#panel'); const sc = P.scrollTop; P.innerHTML = '';
    P.append(typeGroup());
    groups().forEach((g, gi) => P.append(groupEl(g, gi)));
    P.append(addProcessing());
    P.scrollTop = sc;
  }
  /* controls */
  function rangeRow(label, val, d, onInput, onChange, extra) {
    const r = h('input', { type: 'range', min: d.min, max: d.max, step: d.step || 0.01, value: val });
    const n = h('input', { type: 'number', min: d.min, max: d.max, step: d.step || 0.01, value: fmt(val, d.step || 0.01) });
    r.addEventListener('input', () => { n.value = fmt(r.value, d.step || 0.01); onInput(+r.value); });
    r.addEventListener('change', () => onChange(+r.value));
    n.addEventListener('change', () => { const v = Math.max(d.min, Math.min(d.max, +n.value || 0)); r.value = v; n.value = fmt(v, d.step || 0.01); onInput(v); onChange(v); });
    const lab = h('label', { title: d.def != null ? '더블클릭: 기본값' : null }, label);
    if (d.def != null) { const reset = () => { r.value = d.def; n.value = fmt(d.def, d.step || 0.01); onInput(d.def); onChange(d.def); }; lab.addEventListener('dblclick', reset); r.addEventListener('dblclick', reset); }
    return h('div', { class: 'row' + (extra && extra.cls ? ' ' + extra.cls : '') }, lab, r, n, extra && extra.tail ? extra.tail : h('span'));
  }
  function segRow(label, options, val, on) {
    const box = h('div', { class: 'seg' }, options.map(([v, l]) => h('button', { class: v === val ? 'on' : '', onclick: () => on(v) }, l)));
    return h('div', { class: 'row seg-row' }, h('label', null, label), box);
  }
  function selRow(label, options, val, on) { const s = h('select', null, options.map(([v, l]) => h('option', { value: v }, l))); s.value = val == null ? '' : val; s.addEventListener('change', () => on(s.value)); return h('div', { class: 'row sel-row' }, h('label', null, label), s); }

  /* 조판 group (always first) */
  function typeGroup() {
    const L = S.doc.layout; const set = (k, v, q) => { L[k] = v; changed(q); }; const re = (k, v) => { L[k] = v; changed(); renderPanel(); };
    const body = h('div', { class: 'gbody' });
    const ta = h('textarea', { rows: Math.min(6, Math.max(2, L.text.split('\n').length)), spellcheck: 'false' }); ta.value = L.text;
    ta.addEventListener('input', () => { L.text = ta.value || ' '; requestRender('draft'); }); ta.addEventListener('change', () => { if (hasKorean(L.text) && L.font !== 'noto-sans-kr') { L.font = 'noto-sans-kr'; renderPanel(); } changed(); });
    body.append(ta);
    body.append(selRow('서체', FONTS, L.font, (v) => re('font', v)));
    body.append(selRow('판형', Object.entries(DF.Layout.ARTBOARDS).map(([k, a]) => [k, a.label]), L.art, (v) => re('art', v)));
    body.append(segRow('크기', [['ink', '잉크에 맞춤'], ['box', '판에 맞춤'], ['off', '직접']], L.fit === true ? 'box' : L.fit, (v) => { if (v === 'off' && last) L.size = Math.round(last.lay.size); re('fit', v); }));
    if (L.fit === 'off') body.append(rangeRow('글자 크기', L.size, { min: 10, max: 900, step: 1, def: 160 }, (v) => set('size', v, 'draft'), () => changed()));
    body.append(rangeRow('자간', L.tracking, { min: -150, max: 500, step: 1, def: 0 }, (v) => set('tracking', v, 'draft'), () => changed()));
    body.append(rangeRow('행간', L.leading, { min: 0.6, max: 2.4, step: 0.01, def: 1.1 }, (v) => set('leading', v, 'draft'), () => changed()));
    body.append(rangeRow('여백', L.margin, { min: 0, max: 360, step: 1, def: 80 }, (v) => set('margin', v, 'draft'), () => changed()));
    body.append(segRow('정렬', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽'], ['justify', '양끝']], L.align, (v) => re('align', v)));
    body.append(segRow('세로', [['top', '위'], ['middle', '가운데'], ['bottom', '아래']], L.valign, (v) => re('valign', v)));
    body.append(segRow('줄바꿈', [['auto', '판 너비에 맞춰'], ['manual', '입력한 대로']], L.wrap, (v) => re('wrap', v)));
    body.append(segRow('원래 글자', [['off', '숨김'], ['outline', '윤곽'], ['gray', '회색'], ['black', '검정']], L.showSource || 'off', (v) => re('showSource', v)));
    return h('section', { class: 'grp' }, h('div', { class: 'ghead' }, h('b', null, '조판')), body);
  }

  /* processing groups */
  const SCOPES = E.SCOPES;
  function groupEl(g, gi) {
    const steps = g.steps.map((i) => S.doc.steps[i]); const first = steps[0]; const off = steps.every((s) => s.off);
    const scope = first.scope || 'block';
    const head = h('div', { class: 'ghead' },
      h('b', null, g.label),
      h('div', { class: 'seg mini', title: '이 처리를 적용할 단위' }, SCOPES.map(([v, l]) => h('button', { class: v === scope ? 'on' : '', onclick: (e) => { e.stopPropagation(); steps.forEach((s) => { s.scope = v; }); changed(); renderPanel(); renderStruct(); } }, l))),
      h('span', { class: 'grow' }),
      h('button', { class: 'ib' + (off ? ' off' : ''), title: off ? '다시 켜기' : '잠시 끄기', onclick: (e) => { e.stopPropagation(); steps.forEach((s) => { s.off = !off; }); changed(); renderPanel(); renderStruct(); } }, off ? '꺼짐' : '켜짐'),
      h('button', { class: 'ib', title: '누르고 있는 동안: 이 처리 적용 전', onmousedown: (e) => { e.stopPropagation(); S.compare = g.steps[0] - 1; requestRender('draft'); }, onmouseup: endCompare, onmouseleave: endCompare }, '전/후'),
      h('button', { class: 'ib', title: '이 그룹 값 무작위 (Shift: 방식까지)', onclick: (e) => { e.stopPropagation(); g.steps.forEach((i) => { const s = S.doc.steps[i]; const r = M.reroll(s, !e.shiftKey); s.p = r.p; }); changed(); renderPanel(); } }, '주사위'),
      h('button', { class: 'ib', title: '이 처리 지우기', onclick: (e) => { e.stopPropagation(); removeGroup(g); } }, '✕'));
    const body = h('div', { class: 'gbody' + (off ? ' dim' : '') });
    const ord = g.kind === 'stroke' ? g.steps.slice(1).concat([g.steps[0]]) : g.steps; // weight controls first, then 획 배치
    const blockOnly = scope === 'block';
    const secondary = [];
    ord.forEach((si) => { const s = S.doc.steps[si]; F.facetsOf(s.op).forEach((f) => { if (f.show && !f.show(s.p)) return; const el = facetEl(s, si, f, blockOnly); if (!el) return; if (f.primary) body.append(el); else secondary.push(el); }); });
    if (secondary.length) {
      const open = !!S.more[first.uid];
      body.append(h('button', { class: 'more', onclick: () => { S.more[first.uid] = !open; renderPanel(); } }, open ? '▾ 세부 접기' : `▸ 세부 ${secondary.length}개`));
      if (open) secondary.forEach((el) => body.append(el));
    }
    const sec = h('section', { class: 'grp' + (S.focus === gi ? ' focus' : ''), onmousedown: () => { if (S.focus !== gi) { S.focus = gi; document.querySelectorAll('.grp').forEach((x) => x.classList.remove('focus')); sec.classList.add('focus'); if (last) drawHandles(last); } } }, head, body);
    return sec;
  }
  function endCompare() { if (S.compare != null) { S.compare = null; requestRender('full'); } }
  function facetEl(s, si, f, blockOnly) {
    const set = (v, q) => { f.set(s.p, v); if (s.op === 'module' && f.id !== '_preset') s.p.presetId = null; changed(q); };
    const reP = (v) => { f.set(s.p, v); if (s.op === 'module' && f.id !== '_preset') s.p.presetId = null; changed(); renderPanel(); };
    if (f.type === 'range') {
      const def = f.def != null ? f.def : f.get(O.defaults(s.op));
      const v = s.vars[f.id]; const hasVar = !!(v && v.amt);
      const tail = h('button', { class: 'vb' + (v ? ' on' : ''), title: blockOnly ? '변화량은 글자·단어·행 단위에서 쓸 수 있어요' : '글자 순서·위치에 따라 이 값을 점점 바꾸기', disabled: blockOnly && !v,
        onclick: () => { if (v) delete s.vars[f.id]; else s.vars[f.id] = { amt: M.r2((f.max - f.min) * 0.35), dist: 'order', freq: 1, seed: 7 }; changed(); renderPanel(); } }, '~');
      const val = f.get(s.p); const row = rangeRow(f.label + (f.unit ? '' : ''), val == null ? def : val, { min: f.min, max: f.max, step: f.step, def }, (x) => set(x, 'draft'), () => { changed(); if (f.id === '_thick' || f.id === '_contrast') renderPanel(); }, { tail, cls: hasVar ? 'has-var' : '' });
      if (!v) return row;
      const span = f.max - f.min;
      const vbox = h('div', { class: 'var' + (blockOnly ? ' dim' : '') },
        rangeRow('변화량', v.amt, { min: -span, max: span, step: f.step, def: 0 }, (x) => { v.amt = x; changed('draft'); }, () => changed()),
        selRow('분포', F.DIST, v.dist, (x) => { v.dist = x; changed(); renderPanel(); }),
        ['sine', 'noise'].includes(v.dist) ? rangeRow(v.dist === 'sine' ? '주기' : '흐름 크기', v.freq || 1, { min: 0.25, max: 8, step: 0.05, def: 1 }, (x) => { v.freq = x; changed('draft'); }, () => changed()) : null,
        ['noise', 'random'].includes(v.dist) ? rangeRow('시드', v.seed || 7, { min: 1, max: 99, step: 1, def: 7 }, (x) => { v.seed = x; changed('draft'); }, () => changed()) : null,
        blockOnly ? h('p', { class: 'note' }, '지금은 전체 단위라 변화가 보이지 않아요. 글자·단어·행 단위로 바꾸면 적용돼요.') : null);
      return h('div', { class: 'facet' }, row, vbox);
    }
    if (f.type === 'seg') return segRow(f.label, f.options, f.get(s.p), reP);
    if (f.type === 'select') return selRow(f.label, f.options, f.get(s.p), reP);
    if (f.type === 'check') { const c = h('input', { type: 'checkbox' }); c.checked = !!f.get(s.p); c.addEventListener('change', () => reP(c.checked)); return h('div', { class: 'row sel-row' }, h('label', null, f.label), h('div', null, c)); }
    if (f.type === 'text') { const t = h('input', { type: 'text', value: f.get(s.p) == null ? '' : f.get(s.p) }); t.addEventListener('change', () => reP(t.value)); return h('div', { class: 'row sel-row' }, h('label', null, f.label), t); }
    if (f.type === 'ref') { const opts = [[-1, '원래 글자']]; for (let j = 0; j < si; j++) if (O.OPS[S.doc.steps[j].op].out === 'region') opts.push([j, `${j + 1}단계 결과 (${O.OPS[S.doc.steps[j].op].label})`]); return selRow(f.label, opts, f.get(s.p), (x) => reP(+x)); }
    if (f.type === 'mod') { const opts = (f.empty ? [['', '—']] : []).concat(Object.keys(DF.Rules.MOD).filter((k) => k !== 'empty').map((k) => [k, DF.Rules.MOD_LABEL[k] || k]), [['glyph:' + (s.p.char || 'a'), `「${s.p.char || 'a'}」 글리프`], ['self', '↻ 자기 자신']], Object.keys(DF.Rules.userMods).map((k) => [k, DF.Rules.MOD_LABEL[k] || k])); return selRow(f.label, opts, f.get(s.p) || '', (x) => { const path = f.id; if (!x) { const arr = F.getPath(s.p, path.replace(/\.\d+$/, '')); if (Array.isArray(arr)) arr.splice(+path.split('.').pop()); } else f.set(s.p, x); s.p.presetId = null; changed(); renderPanel(); }); }
    if (f.type === 'preset') return selRow(f.label, [['', '— 사용자 규칙 —']].concat(DF.Rules.PRESETS.map((x) => [x.id, `${x.id} ${x.name}`])), f.get(s.p), (x) => { if (x) reP(x); });
    if (f.type === 'svg') { const up = h('input', { type: 'file', accept: '.svg,image/svg+xml', multiple: true }); up.addEventListener('change', async () => { let id = null; for (const file of up.files) { const name = file.name.replace(/\.svg$/i, '').replace(/[^\w가-힣-]/g, '').slice(0, 16) || 'svg'; try { const t = await file.text(); id = DF.Rules.addUserSVG(name, t); S.doc.userSvgs[name] = t; } catch (e) { alert(`${file.name}: 이 SVG에서 도형을 읽지 못했어요`); } } if (id) { F.setPath(s.p, 'rule.inside.mods.0', id); s.p.presetId = null; changed(); renderPanel(); } }); return h('div', { class: 'row sel-row' }, h('label', null, f.label), up); }
    return null;
  }

  /* add / remove processing */
  const ADD = [['space', '여백 꺼내기', ['space']], ['symmetry', '겹침', ['symmetry']], ['stroke', '획으로 다시 쓰기', ['skeleton', 'weight']], ['module', '모듈로 채우기', ['module']], ['combine', '원래 글자와 합치기', ['combine']]];
  function addProcessing() {
    const menu = h('div', { class: 'menu add-menu', hidden: true });
    const steps = S.doc.steps; const lastOut = steps.length ? O.OPS[steps[steps.length - 1].op].out : 'region';
    const defScope = steps.length ? steps[steps.length - 1].scope : last && last.lay.glyphs.length > 6 ? 'glyph' : 'block';
    ADD.forEach(([k, label, ops]) => {
      const ok = !(k === 'module' && lastOut === 'marks');
      menu.append(h('button', { disabled: !ok, title: ok ? '' : '모듈은 마지막에 하나만 둘 수 있어요', onclick: () => {
        const ns = ops.map((op) => E.step(op, null, { scope: defScope })); let at = steps.length;
        if (lastOut === 'marks' && k !== 'module') at = steps.length - 1;
        steps.splice(at, 0, ...ns); S.focus = F.groupsOf(steps).findIndex((g) => g.steps.includes(at)); changed(); rebuild();
      } }, label));
    });
    const btn = h('button', { class: 'b add', onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, '＋ 처리 추가');
    return h('div', { class: 'add-wrap' }, btn, menu);
  }
  function removeGroup(g) {
    const idx = g.steps.slice().sort((a, b) => b - a); idx.forEach((i) => S.doc.steps.splice(i, 1));
    S.doc.steps.forEach((s) => { if (s.op === 'combine' && s.p.with >= g.steps[0]) s.p.with = Math.max(-1, s.p.with - g.steps.length); });
    S.focus = -1; changed(); rebuild();
  }

  /* ---------------- structure drawer (raw pipeline, full freedom) ---------------- */
  function renderStruct() {
    const D = $('#struct'); D.innerHTML = '';
    const head = h('button', { class: 'struct-head', onclick: () => { S.structOpen = !S.structOpen; renderStruct(); } }, (S.structOpen ? '▾ ' : '▸ ') + '구조 펼치기', h('span', { class: 'muted' }, ` · ${S.doc.steps.length}단계`));
    D.append(head); if (!S.structOpen) return;
    D.append(h('p', { class: 'note' }, '연산 순서와 조합을 직접 바꾸는 곳이에요. 평소에는 위 패널만으로 충분해요.'));
    const ol = h('ol', { class: 'raw' });
    S.doc.steps.forEach((s, i) => {
      const Op = O.OPS[s.op]; const err = last && last.errors[i];
      const scSel = h('select', null, SCOPES.map(([v, l]) => h('option', { value: v }, l))); scSel.value = s.scope; scSel.disabled = Op.in === 'skeleton'; scSel.addEventListener('change', () => { s.scope = scSel.value; changed(); rebuild(); });
      const dSel = h('select', { title: '최종 결과 아래에 이 단계 결과 깔기' }, [['off', '보기: 숨김'], ['outline', '보기: 윤곽'], ['gray', '보기: 회색'], ['black', '보기: 검정']].map(([v, l]) => h('option', { value: v }, l))); dSel.value = s.display || 'off'; dSel.addEventListener('change', () => { s.display = dSel.value; changed(); });
      const li = h('li', { class: err ? 'err' : '' },
        h('div', { class: 'r1' }, h('b', null, `${i + 1} ${Op.label}`), h('span', { class: 'muted' }, `${O.TYPE_LABEL[Op.in]}→${O.TYPE_LABEL[Op.out]}`), h('span', { class: 'grow' }),
          h('button', { onclick: () => { if (i > 0) { [S.doc.steps[i - 1], S.doc.steps[i]] = [S.doc.steps[i], S.doc.steps[i - 1]]; changed(); rebuild(); } } }, '↑'),
          h('button', { onclick: () => { if (i < S.doc.steps.length - 1) { [S.doc.steps[i + 1], S.doc.steps[i]] = [S.doc.steps[i], S.doc.steps[i + 1]]; changed(); rebuild(); } } }, '↓'),
          h('button', { onclick: () => { S.doc.steps.splice(i, 1); changed(); rebuild(); } }, '✕')),
        h('div', { class: 'r2' }, scSel, dSel, h('label', { class: 'tg' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = !s.off; c.addEventListener('change', () => { s.off = !c.checked; changed(); rebuild(); }); return c; })(), '켜짐'),
          h('button', { onclick: () => { S.rawOpen[s.uid] = !S.rawOpen[s.uid]; renderStruct(); } }, S.rawOpen[s.uid] ? '원래 값 접기' : '원래 값')),
        err ? h('div', { class: 'em' }, err) : null);
      if (S.rawOpen[s.uid] && !Op.custom) Op.params.forEach((d) => { if (d.show && !d.show(s.p)) return; const lbl = typeof d.label === 'function' ? d.label(s.p) : d.label;
        if (d.type === 'range') li.append(rangeRow(lbl, s.p[d.k], d, (v) => { s.p[d.k] = v; changed('draft'); }, () => { changed(); renderPanel(); }));
        else if (d.type === 'select') li.append(selRow(lbl, d.options, s.p[d.k], (v) => { s.p[d.k] = v; changed(); rebuild(); }));
        else if (d.type === 'check') { const c = h('input', { type: 'checkbox' }); c.checked = !!s.p[d.k]; c.addEventListener('change', () => { s.p[d.k] = c.checked; changed(); rebuild(); }); li.append(h('div', { class: 'row sel-row' }, h('label', null, lbl), c)); }
        else if (d.type === 'text') { const t = h('input', { type: 'text', value: s.p[d.k] }); t.addEventListener('change', () => { s.p[d.k] = t.value; changed(); rebuild(); }); li.append(h('div', { class: 'row sel-row' }, h('label', null, lbl), t)); }
        else if (d.type === 'stepref') { const opts = [[-1, '원래 글자']]; for (let j = 0; j < i; j++) opts.push([j, `${j + 1} ${O.OPS[S.doc.steps[j].op].label}`]); li.append(selRow(lbl, opts, s.p[d.k], (v) => { s.p[d.k] = +v; changed(); rebuild(); })); }
      });
      ol.append(li);
    });
    D.append(ol);
    const menu = h('div', { class: 'raw-add' }, h('span', { class: 'muted' }, '끝에 추가:'), O.ORDER.map((op) => h('button', { onclick: () => { S.doc.steps.push(E.step(op, null, { scope: S.doc.steps.length ? S.doc.steps[S.doc.steps.length - 1].scope : 'block' })); changed(); rebuild(); } }, O.OPS[op].label)));
    D.append(menu);
  }

  /* ---------------- canvas handles ---------------- */
  function handleTarget() {
    const gs = groups(); const g = gs[S.focus]; if (!g) return null;
    for (const si of g.steps) { const s = S.doc.steps[si]; const f = F.facetsOf(s.op).find((x) => x.handle && (!x.show || x.show(s.p))); if (f) return { s, si, kind: f.handle }; }
    return null;
  }
  function drawHandles(ev) {
    const svg = $('#handles'); svg.setAttribute('viewBox', `0 0 ${ev.lay.W} ${ev.lay.H}`); svg.innerHTML = '';
    const t = handleTarget(); if (!t || !ev.lay.glyphs.length) return;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; ev.lay.glyphs.forEach((g) => { a = Math.min(a, g.cell[0]); b = Math.min(b, g.cell[1]); c = Math.max(c, g.cell[2]); d = Math.max(d, g.cell[3]); });
    const cx = (a + c) / 2, cy = (b + d) / 2, size = ev.lay.size, p = t.s.p; const R = Math.min(ev.lay.W, ev.lay.H);
    let kx, ky, line = '', note = '';
    if (t.kind === 'shift') { const L = p.shift * size * 0.22, an = (p.shiftAngle * Math.PI) / 180; kx = cx + Math.cos(an) * L; ky = cy + Math.sin(an) * L; line = `M${cx - Math.cos(an) * L} ${cy - Math.sin(an) * L}L${kx} ${ky}`; note = '끌어서 어긋남 방향 · 거리'; }
    else if (t.kind === 'rotate') { const r = R * 0.32, an = (p.angle * Math.PI) / 180 - Math.PI / 2; kx = cx + Math.cos(an) * r; ky = cy + Math.sin(an) * r; line = `M${cx} ${cy - r}A${r} ${r} 0 ${p.angle > 180 ? 1 : 0} 1 ${kx} ${ky}`; note = '끌어서 회전 각'; }
    else if (t.kind === 'nib') { const r = R * 0.2, an = (p.nibAngle * Math.PI) / 180; kx = cx + Math.cos(an) * r; ky = cy + Math.sin(an) * r; line = `M${cx - Math.cos(an) * r} ${cy - Math.sin(an) * r}L${kx} ${ky}`; note = '끌어서 펜 각도'; }
    else if (t.kind === 'offset') { const u = ev.res[t.si] && ev.res[t.si].units[0]; const k = u ? u.frame.k : 1; kx = cx + p.dx / k; ky = cy + p.dy / k; line = `M${cx} ${cy}L${kx} ${ky}`; note = '끌어서 합칠 대상 위치'; }
    const sw = R / 260;
    svg.innerHTML = `<path d="${line}" fill="none" stroke="#2f6fd6" stroke-width="${sw * 1.6}" stroke-dasharray="${sw * 4} ${sw * 3}"/><circle cx="${cx}" cy="${cy}" r="${sw * 3}" fill="#fff" stroke="#2f6fd6" stroke-width="${sw}"/><circle class="knob" cx="${kx}" cy="${ky}" r="${sw * 5}" fill="#2f6fd6" fill-opacity="0.85" stroke="#fff" stroke-width="${sw}"/><text x="${kx + sw * 8}" y="${ky + sw * 2.5}" font-size="${sw * 7}" fill="#2f6fd6" font-family="sans-serif">${note}</text>`;
    const knob = svg.querySelector('.knob');
    knob.addEventListener('pointerdown', (e) => {
      e.preventDefault(); knob.setPointerCapture(e.pointerId);
      const toW = (ev2) => { const pt = svg.createSVGPoint(); pt.x = ev2.clientX; pt.y = ev2.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
      const fc = (id) => F.facet(t.s.op, id);
      const move = (ev2) => {
        const w = toW(ev2); const dx = w.x - cx, dy = w.y - cy; let an = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (t.kind === 'shift') { if (an < 0) an += 180; if (an >= 180) an -= 180; p.shiftAngle = Math.round(an); p.shift = Math.max(fc('shift').min, Math.min(fc('shift').max, Math.hypot(dx, dy) / (size * 0.22))); }
        else if (t.kind === 'rotate') { an += 90; if (an < 0) an += 360; p.angle = Math.round(Math.max(5, Math.min(180, an > 180 ? 360 - an : an))); }
        else if (t.kind === 'nib') { if (an > 90) an -= 180; if (an < -90) an += 180; p.nibAngle = Math.round(an); }
        else if (t.kind === 'offset') { const u = last.res[t.si] && last.res[t.si].units[0]; const k = u ? u.frame.k : 1; p.dx = Math.round(Math.max(-300, Math.min(300, dx * k))); p.dy = Math.round(Math.max(-300, Math.min(300, dy * k))); }
        requestRender('draft');
      };
      const up = () => { knob.removeEventListener('pointermove', move); knob.removeEventListener('pointerup', up); changed(); renderPanel(); };
      knob.addEventListener('pointermove', move); knob.addEventListener('pointerup', up);
    });
  }

  /* ---------------- export ---------------- */
  function download(blob, name) { const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  const baseName = (doc) => 'glyphflow-' + ((doc.layout.text.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)) || 'text') + '-' + Date.now().toString(36).slice(-4);
  async function exportDoc(doc, btn, mode, q) {
    const lbl = btn && btn.textContent; if (btn) btn.textContent = '계산 중…'; await wait(); await wait();
    try { await DF.Fonts.ensure(fontsOf(doc)); const col = btn && btn.closest && btn.closest('#explore') ? { ink: '#111111', paper: '#ffffff' } : colors(); const ev = E.evaluate(doc, { quality: q || 'export' }); const L = E.compose(doc, ev, { col, curves: true }); download(new Blob([E.svgDoc(ev, L, col, mode || 'units')], { type: 'image/svg+xml' }), baseName(doc) + '.svg'); }
    finally { if (btn) btn.textContent = lbl; }
  }
  function exportPNG() {
    const svg = $('#art svg'); if (!svg || !last) return; const W = last.lay.W, H = last.lay.H, sc = 3000 / Math.max(W, H);
    const s = new XMLSerializer().serializeToString(svg).replace('<svg ', `<svg width="${Math.round(W * sc)}" height="${Math.round(H * sc)}" `);
    const img = new Image(); img.onload = () => { const c = h('canvas', { width: Math.round(W * sc), height: Math.round(H * sc) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => download(b, baseName(S.doc) + '.png'), 'image/png'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }
  function exportJSON() { download(new Blob([JSON.stringify(Object.assign({ app: 'glyphflow' }, S.doc), null, 1)], { type: 'application/json' }), baseName(S.doc) + '.json'); }
  async function importJSON(file) {
    try { const d = JSON.parse(await file.text()); if (d.v === 2 && Array.isArray(d.steps) && d.layout) S.doc = normDoc(d); else if (Array.isArray(d.steps) && d.steps[0] && d.steps[0].op === 'source') S.doc = normDoc(DF.Recipes.fromV1(d.steps)); else throw new Error(); registerSvgs(); S.focus = -1; rebuild(); commit(); }
    catch (e) { alert('Glyphflow 파일이 아니에요'); }
  }
  function buildExportMenu() {
    const m = $('#menu-export'); m.innerHTML = '';
    const radio = (name, val, label, cur, on) => h('label', { class: 'rad' }, (() => { const r = h('input', { type: 'radio', name, value: val }); r.checked = cur === val; r.addEventListener('change', () => on(val)); return r; })(), label);
    m.append(h('div', { class: 'mh' }, 'SVG 구성'),
      radio('xm', 'units', '글자별 그룹 (단위마다 묶음)', S.exportMode, (v) => { S.exportMode = v; }),
      radio('xm', 'steps', '단계별 레이어', S.exportMode, (v) => { S.exportMode = v; }),
      radio('xm', 'flat', '하나의 그룹 (최종 형태만 필요할 때)', S.exportMode, (v) => { S.exportMode = v; }),
      h('div', { class: 'mh' }, '해상도'),
      radio('xq', 'export', '고해상도 (Illustrator용, 느림)', S.exportQ, (v) => { S.exportQ = v; }),
      radio('xq', 'full', '화면 해상도 (빠름)', S.exportQ, (v) => { S.exportQ = v; }),
      h('button', { class: 'b primary wide', onclick: (e) => exportDoc(S.doc, e.currentTarget, S.exportMode, S.exportQ) }, 'SVG 저장'),
      h('hr'), h('button', { onclick: exportPNG }, 'PNG — 긴 변 3000px'), h('button', { onclick: exportJSON }, '작업 저장 (.json)'), h('button', { onclick: () => $('#file-json').click() }, '작업 불러오기…'));
  }

  /* ---------------- recipes ---------------- */
  let rTok = 0; const thumbs = {};
  async function openRecipes() {
    const Mo = $('#recipes'); Mo.hidden = false; const L = $('#recipe-list'); L.innerHTML = ''; const tok = ++rTok; const cards = [];
    Object.entries(DF.Recipes.FAM).forEach(([fk, fl]) => {
      L.append(h('div', { class: 'fam' }, fl)); const g = h('div', { class: 'rgrid' }); L.append(g);
      DF.Recipes.list.filter((r) => r.fam === fk).forEach((r) => { const th = h('div', { class: 'th', html: thumbs[r.id] || '…' }); g.append(h('div', { class: 'rc', onclick: () => { Mo.hidden = true; openInEditor(r.build()); } }, th, h('div', { class: 'cap' }, h('i', null, r.id), r.name))); cards.push({ r, th }); });
    });
    await DF.Fonts.ensure(['inter', 'inter-black', 'lm-roman']);
    for (const { r, th } of cards) { if (tok !== rTok || Mo.hidden) return; if (thumbs[r.id]) continue; await wait(); const d = r.build(); const ev = E.evaluate(d, { quality: 'thumb' }); thumbs[r.id] = E.svgDoc(ev, E.compose(d, ev, { curves: false }), { ink: '#111111', paper: '#ffffff' }, 'preview'); th.innerHTML = thumbs[r.id]; }
  }

  /* ---------------- modes ---------------- */
  function setMode(m) {
    document.body.classList.toggle('mode-explore', m === 'explore'); document.body.classList.toggle('mode-edit', m === 'edit');
    document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $('#explore').hidden = m !== 'explore'; $('#editor').hidden = m !== 'edit';
    if (m === 'edit') rebuild();
  }
  function openInEditor(doc) { S.doc = normDoc(clone(doc)); registerSvgs(); S.focus = groups().length ? 0 : -1; S.more = {}; setMode('edit'); commit(); }

  /* ---------------- wiring ---------------- */
  document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#btn-similar').addEventListener('click', () => { setMode('explore'); DF.Explore.generate(clone(S.doc)); });
  $('#btn-undo').addEventListener('click', undo); $('#btn-redo').addEventListener('click', redo);
  $('#btn-recipes').addEventListener('click', openRecipes); $('#recipes-close').addEventListener('click', () => { $('#recipes').hidden = true; });
  $('#recipes').addEventListener('click', (e) => { if (e.target.id === 'recipes') $('#recipes').hidden = true; });
  $('#invert').addEventListener('change', (e) => { S.invert = e.target.checked; requestRender('full'); });
  $('#btn-export').addEventListener('click', (e) => { e.stopPropagation(); const m = $('#menu-export'); if (m.hidden) buildExportMenu(); m.hidden = !m.hidden; });
  $('#menu-export').addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => { $('#menu-export').hidden = true; document.querySelectorAll('.add-menu').forEach((m) => { m.hidden = true; }); });
  $('#file-json').addEventListener('change', (e) => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ''; });
  const cmpBtn = $('#btn-compare'); cmpBtn.addEventListener('mousedown', () => { S.compare = -1; requestRender('draft'); }); cmpBtn.addEventListener('mouseup', endCompare); cmpBtn.addEventListener('mouseleave', endCompare);
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input[type=text], input[type=number], textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.key === '\\' && !e.repeat && document.body.classList.contains('mode-edit')) { S.compare = -1; requestRender('draft'); }
    else if (e.key === 'Escape') $('#recipes').hidden = true;
  });
  window.addEventListener('keyup', (e) => { if (e.key === '\\') endCompare(); });

  DF.App = { FONTS, exportDoc, openInEditor, setMode, get doc() { return S.doc; }, render: () => renderNow('full') };

  (async function init() {
    let saved = null; try { saved = localStorage.getItem(LS); } catch (e) { /* no storage */ }
    if (saved) { try { restore(saved); } catch (e) { saved = null; } }
    if (!saved) S.doc = normDoc(DF.Recipes.list.find((r) => r.id === 'F01').build());
    commit(); setMode('explore');
    await DF.Fonts.ensure(['inter-black']);
    DF.Explore.build();
  })();
})();
