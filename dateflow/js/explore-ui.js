/* Dateflow — explore-ui.js : Explore & Variations gallery screens */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const s = () => DF.State.Store.s;
  const h = (...a) => DF.UI.h(...a);

  const X = {
    mode: 'explore', count: 9, exp: 0.55, batch: 0, items: [], sel: -1,
    opt: Object.assign({ data: 'keep', styles: [], intents: [], fonts: 'style', palette: 'auto', engine: 'grammar', curate: 3, fix: '' }, (() => { try { return JSON.parse(localStorage.getItem('dateflow.exploreOpts') || '{}'); } catch (e) { return {}; } })()),
    v: { parent: null, lineage: [], children: [], strength: 0.65, locks: { layoutType: true }, seed: 1, sel: -1, mode: 'numbers', axis: 'contrast' },
    root: null, token: 0, job: 0, busy: false,
  };

  function favs() { try { return JSON.parse(localStorage.getItem('dateflow.favs') || '[]'); } catch (e) { return []; } }
  function saveFavs(f) { try { localStorage.setItem('dateflow.favs', JSON.stringify(f.slice(0, 80))); } catch (e) { DF.App.toast('저장공간이 부족합니다', true); } }
  function addFav(state, label) { const f = favs(); f.unshift({ t: Date.now(), name: label || DF.Explore.describe(state), state }); saveFavs(f); DF.App.toast('즐겨찾기에 저장했습니다.'); renderSide(); }

  function thumb(el, state) {
    const tk = X.token;
    el.innerHTML = '<span class="spin">…</span>';
    return new Promise((res) => setTimeout(() => {
      if (tk !== X.token && !el.isConnected) return res();
      try {
        const sc = DF.Render.computeScene(state, { detail: 3 });
        el.innerHTML = DF.Render.toSVG(sc, { screen: false, clip: true }).replace(/ width="[^"]*" height="[^"]*"/, '').replace(/dfclip/g, 'c' + Math.random().toString(36).slice(2, 8));
      } catch (e) { el.innerHTML = '<span class="spin">오류</span>'; console.warn(e); }
      res();
    }, 0));
  }
  async function renderTiles(container, list, onTile) {
    const tk = ++X.token;
    container.innerHTML = '';
    const nodes = list.map((it, i) => { const t = onTile(it, i); container.appendChild(t.tile); return t; });
    for (const t of nodes) { if (tk !== X.token) return; await thumb(t.th, t.state); }
  }
  function cols(n) { return Math.ceil(Math.sqrt(n)); }

  function tile(state, caption, buttons, onClick, selected) {
    const th = h('div', { class: 'th', onclick: onClick });
    let tip = caption;
    try { const ex = DF.Compose && state && state._brief ? DF.Compose.explain(state) : null; if (ex) tip += '\n\n' + Object.entries(ex).map(([k, v]) => k + ': ' + v).join('\n'); } catch (e) { /* noop */ }
    const t = h('div', { class: 'tile' + (selected ? ' sel' : '') }, th, h('div', { class: 'cap' }, h('span', { class: 'd', title: tip }, caption), buttons));
    return { tile: t, th, state };
  }

  /* ---------- explore ---------- */
  function saveOpt() { try { localStorage.setItem('dateflow.exploreOpts', JSON.stringify(Object.assign({}, X.opt, { exp: X.exp, count: X.count }))); } catch (e) {} }
  function generate() {
    X.batch++; saveOpt();
    const base = s();
    X.items = [];
    const O = X.opt;
    if (!O.intents) O.intents = [];
    const seed0 = X.batch * 1000 + Math.floor(Date.now() / 1000) % 100000;
    if (O.engine === 'legacy' || !DF.Compose) {
      const styles = O.styles.length ? O.styles.slice() : ['any'];
      const r = DF.Rand.rng('order' + X.batch + Date.now());
      for (let i = styles.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [styles[i], styles[j]] = [styles[j], styles[i]]; }
      for (let i = 0; i < X.count; i++) {
        const seed = seed0 + i;
        X.items.push({ seed, state: DF.Explore.randomize(base, seed, { experimental: X.exp, style: styles[i % styles.length], data: O.data, fonts: O.fonts, palette: O.palette }) });
      }
    } else {
      // 조형 문법: 의도·스타일 방향을 고르게 나눠 과생성 → 의도별 목표로 채점 → 다양성을 고려해 선별
      let dirs = [];
      const fix = fixedGrammar();
      if (fix) dirs = [{ fix: fix.fix, _g: fix.id }];
      else {
        O.intents.forEach((id) => dirs.push({ intent: id }));
        O.styles.forEach((id) => dirs.push({ style: id }));
        if (!dirs.length) dirs = DF.Compose.INTENTS.map((t) => ({ intent: t.id }));
      }
      // 선별은 3배수 고정 · 생성은 비동기(화면이 멈추지 않음) — 새 요청이 오면 이전 작업은 버린다
      const job = ++X.job;
      X.busy = true; renderMain();
      DF.Compose.curateAsync(base, X.count, dirs, { experimental: X.exp, data: O.data, fonts: O.fonts, palette: O.palette }, seed0, CURATE,
        (i, n) => { const el = X.root && X.root.querySelector('.genprog'); if (el) el.textContent = '생성 중 ' + Math.round((i / n) * 100) + '%'; },
        () => job !== X.job).then((list) => {
        if (!list || job !== X.job) return;
        X.items = list.map((st, i) => { if (fix && fix.id && st._brief) st._brief.grammar = fix.id; return { seed: seed0 + i, state: st }; });
        X.busy = false; X.sel = -1; renderMain();
      });
      return;
    }
    X.sel = -1; renderMain();
  }
  const CURATE = 3;
  function fixedGrammar() {
    const f = X.opt.fix || '';
    if (f.startsWith('preset:')) return DF.Compose.GRAMMARS.find((g) => 'preset:' + g.id === f) || null;
    if (f === 'current') {
      const b = s()._brief; if (!b) return null;
      const keep = {}; ['intent', 'style', 'layout', 'page', 'hero', 'ratio', 'fonts', 'exc', 'gestures', 'mapping', 'palette', 'monthNote', 'dayNote', 'wdNote', 'grammar'].forEach((k) => { if (b[k] !== undefined) keep[k] = b[k]; });
      return { id: b.grammar || null, fix: keep };
    }
    return null;
  }
  function useInEditor(state, label) { DF.App.applyState(DF.State.clone(state), label || '시안을 편집 화면으로 가져왔습니다'); DF.App.setMode('edit'); }
  function startVariations(state) { X.v.parent = DF.State.clone(state); X.v.lineage = [DF.State.clone(state)]; X.v.children = []; X.v.sel = -1; DF.App.setMode('variations'); breed(); }
  function breed() {
    if (!X.v.parent) X.v.parent = DF.State.clone(s());
    X.v.seed = (X.v.seed || 1) + 1;
    X.v.children = [];
    const gm = X.v.mode !== 'free' && DF.Compose && X.v.parent._brief;
    if (X.v.mode !== 'free' && !gm && !X.v._warned) { X.v._warned = true; DF.App.toast('이 부모 시안에는 조형 문법 정보가 없어 「자유 변형」으로 파생합니다. 조형 문법으로 만든 시안이나 문법 프리셋에서 시작하면 문법 기반 변형을 쓸 수 있습니다.', true); }
    for (let i = 0; i < X.count; i++) {
      const seed = X.v.seed * 100 + i;
      let st = null;
      if (gm) { try { st = DF.Compose.vary(X.v.parent, seed, X.v.mode, i, X.count, { axis: X.v.axis, locks: X.v.locks }); } catch (e) { console.warn(e); } }
      if (!st) st = DF.Explore.mutate(X.v.parent, seed, X.v.strength, X.v.locks);
      X.v.children.push({ seed, state: st });
    }
    X.v.sel = -1; renderMain();
  }

  function bar() {
    const { chk, btn, seg } = DF.UI;
    const b = h('div', { class: 'bar' });
    const cnt = seg({ bare: true, get: () => X.count, set: (v) => { X.count = +v; }, options: [[4, '4'], [9, '9'], [16, '16'], [25, '25']], after: () => (X.mode === 'explore' ? generate() : breed()) });
    if (X.mode === 'explore') {
      const O = X.opt;
      const selx = (label, key, options) => { const el = h('select', { style: { width: 'auto' }, onchange: (e) => { O[key] = e.target.value; saveOpt(); }, onkeydown: (e) => e.stopPropagation() }, options.map(([v, l]) => h('option', { value: v }, l))); el.value = O[key]; return [h('span', { class: 'lab' }, label), el]; };
      b.append(...selx('데이터', 'data', [['keep', '현재 설정 그대로'], ['month', '월간'], ['yearCells', '연간 · 월별 셀'], ['yearFlow', '연간 · 연속 흐름']]),
        ...selx('서체', 'fonts', [['style', '스타일 기본'], ['keep', '현재 서체 유지'], ['sans', '산세리프'], ['heavy', '헤비 · 블랙'], ['condensed', '콘덴스드'], ['serif', '세리프'], ['mono', '모노스페이스'], ['user', '업로드한 폰트'], ['any', '무작위 전체']]),
        ...selx('색상', 'palette', [['auto', '자동'], ['keep', '현재 색상 유지'], ['light', '밝은 모노크롬'], ['dark', '어두운 반전'], ['accent', '포인트 컬러'], ['color', '컬러 배경']]),
        h('span', { class: 'lab' }, '기본형'), h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: X.exp, style: { width: '110px' }, title: '각 스타일 안에서의 실험 강도', onchange: (e) => { X.exp = +e.target.value; saveOpt(); } }), h('span', { class: 'lab' }, '실험형'),
        h('span', { class: 'lab' }, '시안 수'), cnt, btn('새로 생성 (G)', generate, 'primary'), btn('모두 ZIP 저장', () => batchExport(X.items.map((x) => x.state), 'explore'), 'ghost'),
        h('span', { class: 'lab genprog' }, X.busy ? '생성 중…' : ''));
      if (!O.intents) O.intents = [];
      const grammarOn = O.engine !== 'legacy' && DF.Compose;
      const b2 = h('div', { class: 'bar', style: { borderTop: '0', paddingTop: '0' } });
      const reb = () => { saveOpt(); renderMain(); };
      const selx2 = (label, key, options, after, title) => { const el = h('select', { style: { width: 'auto' }, title: title || '', onchange: (e) => { O[key] = e.target.value; after ? after() : saveOpt(); }, onkeydown: (e) => e.stopPropagation() }, options.map(([v, l]) => h('option', { value: v }, l))); el.value = String(O[key]); return [h('span', { class: 'lab' }, label), el]; };
      b2.append(...selx2('생성 규칙', 'engine', [['grammar', '조형 문법 (변수 연동 · 선별)'], ['legacy', '기존 무작위 (변수 독립)']], reb, '조형 문법: 크기·간격·여백·효과·예외가 하나의 결정에서 함께 유도됩니다'));
      if (grammarOn) {
        // 문법 고정: 고를 것이 있을 때만 보인다
        const fg = O.fix && O.fix.startsWith('preset:') ? DF.Compose.GRAMMARS.find((g) => 'preset:' + g.id === O.fix) : null;
        if (O.fix === 'current' && !s()._brief) O.fix = '';
        if (O.fix && O.fix !== 'current' && !fg) O.fix = '';
        if (fg) { // 프리셋 패널의 「계열 탐색」으로 들어온 상태
          b2.append(h('span', { class: 'lab' }, '문법 고정: ' + fg.name), DF.UI.btn('고정 해제', () => { O.fix = ''; reb(); }, 'sm ghost'));
        } else if (s()._brief) { // 편집 중인 시안이 조형 문법으로 만든 것일 때만
          b2.append(DF.UI.chk({ label: '현재 편집 시안의 문법으로 고정', get: () => O.fix === 'current', set: (v) => { O.fix = v ? 'current' : ''; reb(); } }));
        }
      }
      const rows = [b, b2];
      if (grammarOn && !O.fix) {
        const ichips = h('div', { class: 'bar', style: { borderTop: '0', paddingTop: '0', gap: '4px' } }, h('span', { class: 'lab', style: { marginRight: '4px' } }, '조형 의도'));
        const paintI = () => [...ichips.querySelectorAll('button')].forEach((bt) => bt.classList.toggle('on', bt.dataset.k === '' ? !O.intents.length && !O.styles.length : O.intents.includes(bt.dataset.k)));
        ichips.append(h('button', { class: 'btn sm', 'data-k': '', title: '8가지 의도를 고르게 섞어 생성', onclick: () => { O.intents = []; O.styles = []; paintAll(); saveOpt(); } }, '전체 의도'));
        DF.Compose.INTENTS.forEach((it) => ichips.append(h('button', { class: 'btn sm', 'data-k': it.id, title: it.en + ' — ' + it.note, onclick: () => { const i = O.intents.indexOf(it.id); if (i >= 0) O.intents.splice(i, 1); else O.intents.push(it.id); paintAll(); saveOpt(); } }, it.name)));
        rows.push(ichips);
        var paintAllI = paintI;
      }
      const chips = h('div', { class: 'bar', style: { borderTop: '0', paddingTop: '0', gap: '4px' } }, h('span', { class: 'lab', style: { marginRight: '4px' } }, grammarOn ? '알고리즘 방향' : '스타일 방향'));
      const paint = () => [...chips.querySelectorAll('button')].forEach((bt) => bt.classList.toggle('on', bt.dataset.k === '' ? !O.styles.length && !(grammarOn && O.intents.length) : O.styles.includes(bt.dataset.k)));
      const paintAll = () => { paint(); if (paintAllI) paintAllI(); };
      if (!grammarOn) chips.append(h('button', { class: 'btn sm', 'data-k': '', onclick: () => { O.styles = []; paint(); saveOpt(); } }, '전체 무작위'));
      DF.Explore.STYLES.forEach((st) => chips.append(h('button', { class: 'btn sm', 'data-k': st.id, title: st.en, onclick: () => { const i = O.styles.indexOf(st.id); if (i >= 0) O.styles.splice(i, 1); else O.styles.push(st.id); paintAll(); saveOpt(); } }, st.name)));
      chips.append(h('span', { class: 'lab', style: { marginLeft: 'auto' } }, grammarOn ? '의도와 알고리즘 방향을 함께 고를 수 있음 · 알고리즘 방향은 레이아웃·서체 풀을, 의도는 조형 문법을 정함' : '여러 방향을 고르면 시안을 방향별로 고르게 나눠 생성 · 설정 후 「새로 생성」'));
      if (!(grammarOn && O.fix)) rows.push(chips);
      paintAll();
      return rows;
    } else {
      const V = X.v;
      const modeSel = h('select', { style: { width: 'auto' }, title: '문법 기반 변형은 조형 문법으로 만든 시안에서 작동합니다', onchange: (e) => { V.mode = e.target.value; V._warned = false; breed(); }, onkeydown: (e) => e.stopPropagation() },
        [['numbers', '같은 문법 · 다른 수치'], ['decision', '결정 하나만 바꾸기'], ['push', '한 방향으로 밀기 (스펙트럼)'], ['free', '자유 변형 (기존)']].map(([v, l]) => h('option', { value: v }, l)));
      modeSel.value = V.mode;
      b.append(h('span', { class: 'lab' }, '변형 방식'), modeSel);
      if (V.mode === 'push' && DF.Compose) {
        const ax = h('select', { style: { width: 'auto' }, onchange: (e) => { V.axis = e.target.value; breed(); }, onkeydown: (e) => e.stopPropagation() }, DF.Compose.PUSH_AXES.map(([v, l]) => h('option', { value: v }, l)));
        ax.value = V.axis; b.append(h('span', { class: 'lab' }, '축'), ax);
      }
      b.append(h('span', { class: 'lab' }, '시안 수'), cnt,
        h('span', { class: 'lab' }, '변형 강도'), h('input', { type: 'range', min: 0.02, max: 1.2, step: 0.01, value: X.v.strength, style: { width: '110px' }, onchange: (e) => { X.v.strength = +e.target.value; breed(); } }),
        h('span', { class: 'lab' }, '잠금:'));
      [['layoutType', '구조'], ['layoutParams', '레이아웃 변수'], ['effects', '효과 구성'], ['effectParams', '효과 변수'], ['glyph', '글리프 변형'], ['type', '타이포'], ['color', '색상']].forEach(([k, l]) => b.append(chk({ label: l, get: () => !!X.v.locks[k], set: (v) => { X.v.locks[k] = v; } })));
      const seedIn = h('input', { type: 'number', value: X.v.seed, style: { width: '64px' }, title: '랜덤 시드 — 같은 부모·강도·잠금·시드면 같은 결과', onchange: (e) => { X.v.seed = (+e.target.value || 1) - 1; breed(); }, onkeydown: (e) => e.stopPropagation() });
      b.append(h('span', { class: 'lab' }, '시드'), seedIn, btn('파생 생성 (G)', breed, 'primary'), btn('현재 편집 화면에서 시작', () => startVariations(s()), 'ghost'), btn('모두 ZIP 저장', () => batchExport(X.v.children.map((x) => x.state), 'variations'), 'ghost'));
    }
    return b;
  }

  function renderMain() {
    const main = X.root.querySelector('.main'); main.innerHTML = '';
    [].concat(bar()).forEach((x) => main.append(x));
    const ar = s().canvas.w / s().canvas.h;
    if (X.mode === 'explore') {
      if (!X.items.length) { if (!X.busy) generate(); else main.append(h('div', { class: 'lab', style: { padding: '40px', textAlign: 'center' } }, '시안을 만드는 중…')); return; }
      const gal = h('div', { class: 'gal', style: { gridTemplateColumns: `repeat(${cols(X.count)}, minmax(0, 1fr))`, '--ar': ar, opacity: X.busy ? '0.35' : '1', transition: 'opacity .15s' } });
      gal.style.setProperty('--ar', ar);
      main.append(gal);
      renderTiles(gal, X.items, (it, i) => tile(it.state, (i + 1) + '. ' + DF.Explore.describe(it.state), [
        h('button', { title: '즐겨찾기', onclick: () => addFav(it.state) }, '★'),
        h('button', { title: '이 시안에서 파생 시안 만들기', onclick: () => startVariations(it.state) }, '변형'),
        h('button', { title: '편집 화면으로', onclick: () => useInEditor(it.state) }, '편집'),
      ], () => useInEditor(it.state)));
    } else {
      if (!X.v.parent) X.v.parent = DF.State.clone(s());
      if (!X.v.children.length) { breed(); return; }
      const wrap = h('div', { class: 'varwrap' });
      const par = h('div', { class: 'parent' });
      const pt = tile(X.v.parent, '부모 시안 · ' + DF.Explore.describe(X.v.parent), [h('button', { onclick: () => useInEditor(X.v.parent) }, '편집'), h('button', { onclick: () => addFav(X.v.parent) }, '★')], null);
      pt.tile.style.setProperty('--ar', ar);
      par.append(h('div', { class: 'sub' }, '현재 부모 Parent'), pt.tile);
      thumb(pt.th, X.v.parent);
      if (X.v.sel >= 0 && X.v.children[X.v.sel]) {
        const c = X.v.children[X.v.sel];
        const cmp = h('div', { class: 'compare' });
        const a = h('div', { class: 'tile' }, h('div', { class: 'th', style: { '--ar': ar } })), bb = h('div', { class: 'tile' }, h('div', { class: 'th', style: { '--ar': ar } }));
        a.firstChild.style.setProperty('--ar', ar); bb.firstChild.style.setProperty('--ar', ar);
        cmp.append(h('div', null, h('div', { class: 'lab' }, '이전 (부모)'), a), h('div', null, h('div', { class: 'lab' }, '선택한 파생 #' + (X.v.sel + 1)), bb));
        par.append(h('div', { class: 'sub' }, '비교 Compare'), cmp,
          h('div', { class: 'btns' }, DF.UI.btn('이 시안을 부모로 → 다음 세대', () => { X.v.parent = DF.State.clone(c.state); X.v.lineage.push(DF.State.clone(c.state)); breed(); }, 'sm primary'), DF.UI.btn('편집으로 가져오기', () => useInEditor(c.state), 'sm'), DF.UI.btn('★ 저장', () => addFav(c.state), 'sm ghost')));
        thumb(a.firstChild, X.v.parent); thumb(bb.firstChild, c.state);
      }
      if (X.v.lineage.length > 1) {
        const lin = h('div', { class: 'lineage' });
        X.v.lineage.forEach((st, i) => { const t = tile(st, '', [], () => { X.v.parent = DF.State.clone(st); X.v.lineage = X.v.lineage.slice(0, i + 1); breed(); }); t.tile.title = (i + 1) + '세대 — 클릭하면 이 세대로 돌아감'; lin.append(t.tile); thumb(t.th, st); });
        par.append(h('div', { class: 'sub' }, '계보 Lineage (' + X.v.lineage.length + '세대)'), lin);
      }
      par.append(DF.UI.note(X.v.mode === 'numbers' ? '같은 문법 · 다른 수치: 의도·구조·주인공·예외·데이터 대응은 그대로 두고 간격·각도·비율 같은 수치만 다시 뽑습니다.' : X.v.mode === 'decision' ? '결정 하나만 바꾸기: 시안마다 구조 · 화면 배치 · 주인공 · 데이터 대응 · 예외 · 서체 · 비율 · 색 중 하나만 바꿉니다. 잠금은 해당 결정을 제외합니다.' : X.v.mode === 'push' ? '한 방향으로 밀기: 같은 문법과 수치에서 선택한 축만 0 → 100으로 이동한 스펙트럼입니다. 왼쪽 위가 0, 오른쪽 아래가 100.' : '파생 시안을 클릭하면 부모와 비교합니다. 「구조」를 잠그면 원형·그리드 등 배열 방식을 유지한 채 크기·회전·간격·왜곡만 변합니다.'));
      const gal = h('div', { class: 'gal', style: { gridTemplateColumns: `repeat(${cols(X.count)}, minmax(0, 1fr))` } });
      gal.style.setProperty('--ar', ar);
      wrap.append(par, gal); main.append(wrap);
      renderTiles(gal, X.v.children, (it, i) => tile(it.state, '#' + (i + 1) + ' · ' + DF.Explore.describe(it.state), [
        h('button', { title: '즐겨찾기', onclick: (e) => { e.stopPropagation(); addFav(it.state); } }, '★'),
        h('button', { title: '부모로 삼아 다음 세대 생성', onclick: (e) => { e.stopPropagation(); X.v.parent = DF.State.clone(it.state); X.v.lineage.push(DF.State.clone(it.state)); breed(); } }, '부모로'),
        h('button', { title: '편집 화면으로', onclick: (e) => { e.stopPropagation(); useInEditor(it.state); } }, '편집'),
      ], () => { X.v.sel = i; renderMain(); }, X.v.sel === i));
    }
  }

  function renderSide() {
    const side = X.root.querySelector('.side'); side.innerHTML = '';
    const f = favs();
    side.append(h('div', { class: 'sec open' }, h('h3', null, '즐겨찾기 ', h('span', { class: 'en' }, 'Favorites · ' + f.length)), h('div', { class: 'body', style: { display: 'block' } },
      f.length ? h('div', { class: 'btns' }, DF.UI.btn('모두 ZIP 저장', () => batchExport(f.map((x) => x.state), 'favorites'), 'sm ghost'), DF.UI.btn('비우기', () => { if (confirm('즐겨찾기를 모두 삭제할까요?')) { saveFavs([]); renderSide(); } }, 'sm ghost')) : DF.UI.note('★ 버튼으로 마음에 드는 시안을 저장하세요. 브라우저에 보관됩니다.'))));
    const list = h('div', { style: { padding: '0 10px 10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } });
    side.append(list);
    f.forEach((fv, i) => {
      const st = DF.State.normalize(fv.state);
      const t = tile(st, fv.name, [h('button', { title: '편집', onclick: () => useInEditor(st) }, '편집'), h('button', { title: '변형', onclick: () => startVariations(st) }, '변형'), h('button', { title: '삭제', onclick: () => { const ff = favs(); ff.splice(i, 1); saveFavs(ff); renderSide(); } }, '×')], () => useInEditor(st));
      t.tile.style.setProperty('--ar', st.canvas.w / st.canvas.h);
      list.append(t.tile); thumb(t.th, st);
    });
  }

  async function batchExport(states, prefix) {
    if (!states.length) return;
    DF.App.busy(true, states.length + '개 시안 SVG 생성 중…');
    try {
      const files = states.map((st, i) => { const sc = DF.Render.computeScene(st, {}); return { name: `${prefix}-${String(i + 1).padStart(2, '0')}.svg`, data: DF.Export.svg(sc, { textMode: 'outline' }) }; });
      states.forEach((st, i) => files.push({ name: `${prefix}-${String(i + 1).padStart(2, '0')}.dateflow.json`, data: DF.Export.projectJSON(st, {}) }));
      DF.Export.download(await DF.Export.zip(files), `dateflow-${prefix}.zip`);
    } catch (e) { DF.App.toast('내보내기 실패: ' + e.message, true); }
    DF.App.busy(false);
  }

  DF.ExploreUI = {
    X,
    open(mode) {
      X.mode = mode; X.root = document.getElementById('explore');
      if (X.opt.exp != null) X.exp = X.opt.exp; if (X.opt.count) X.count = X.opt.count;
      if (!X.root.querySelector('.main')) X.root.append(h('div', { class: 'main' }), h('div', { class: 'side' }));
      if (mode === 'variations' && !X.v.parent) { X.v.parent = DF.State.clone(s()); X.v.lineage = [DF.State.clone(s())]; X.v.children = []; }
      renderMain(); renderSide();
    },
    regenerate() { if (X.mode === 'explore') generate(); else breed(); },
    close() { X.token++; },
    startVariations,
  };
})();
