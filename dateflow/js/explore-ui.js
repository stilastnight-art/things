/* Dateflow — explore-ui.js : Explore & Variations gallery screens */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const s = () => DF.State.Store.s;
  const h = (...a) => DF.UI.h(...a);

  const X = {
    mode: 'explore', count: 9, exp: 0.55, batch: 0, items: [], sel: -1,
    opt: Object.assign({ data: 'keep', styles: [], fonts: 'style', palette: 'auto' }, (() => { try { return JSON.parse(localStorage.getItem('dateflow.exploreOpts') || '{}'); } catch (e) { return {}; } })()),
    v: { parent: null, lineage: [], children: [], strength: 0.65, locks: { layoutType: true }, seed: 1, sel: -1 },
    root: null, token: 0,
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
    const t = h('div', { class: 'tile' + (selected ? ' sel' : '') }, th, h('div', { class: 'cap' }, h('span', { class: 'd', title: caption }, caption), buttons));
    return { tile: t, th, state };
  }

  /* ---------- explore ---------- */
  function saveOpt() { try { localStorage.setItem('dateflow.exploreOpts', JSON.stringify(Object.assign({}, X.opt, { exp: X.exp, count: X.count }))); } catch (e) {} }
  function generate() {
    X.batch++; saveOpt();
    const base = s();
    X.items = [];
    const styles = X.opt.styles.length ? X.opt.styles.slice() : ['any'];
    const r = DF.Rand.rng('order' + X.batch + Date.now());
    for (let i = styles.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [styles[i], styles[j]] = [styles[j], styles[i]]; }
    for (let i = 0; i < X.count; i++) {
      const seed = X.batch * 1000 + i + Math.floor(Date.now() / 1000) % 100000;
      X.items.push({ seed, state: DF.Explore.randomize(base, seed, { experimental: X.exp, style: styles[i % styles.length], data: X.opt.data, fonts: X.opt.fonts, palette: X.opt.palette }) });
    }
    X.sel = -1; renderMain();
  }
  function useInEditor(state, label) { DF.App.applyState(DF.State.clone(state), label || '시안을 편집 화면으로 가져왔습니다'); DF.App.setMode('edit'); }
  function startVariations(state) { X.v.parent = DF.State.clone(state); X.v.lineage = [DF.State.clone(state)]; X.v.children = []; X.v.sel = -1; DF.App.setMode('variations'); breed(); }
  function breed() {
    if (!X.v.parent) X.v.parent = DF.State.clone(s());
    X.v.seed = (X.v.seed || 1) + 1;
    X.v.children = [];
    for (let i = 0; i < X.count; i++) X.v.children.push({ seed: X.v.seed * 100 + i, state: DF.Explore.mutate(X.v.parent, X.v.seed * 100 + i, X.v.strength, X.v.locks) });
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
        h('span', { class: 'lab' }, '시안 수'), cnt, btn('새로 생성 (G)', generate, 'primary'), btn('모두 ZIP 저장', () => batchExport(X.items.map((x) => x.state), 'explore'), 'ghost'));
      const chips = h('div', { class: 'bar', style: { borderTop: '0', paddingTop: '0', gap: '4px' } }, h('span', { class: 'lab', style: { marginRight: '4px' } }, '스타일 방향'));
      const paint = () => [...chips.querySelectorAll('button')].forEach((bt) => bt.classList.toggle('on', bt.dataset.k === '' ? !O.styles.length : O.styles.includes(bt.dataset.k)));
      chips.append(h('button', { class: 'btn sm', 'data-k': '', onclick: () => { O.styles = []; paint(); saveOpt(); } }, '전체 무작위'));
      DF.Explore.STYLES.forEach((st) => chips.append(h('button', { class: 'btn sm', 'data-k': st.id, title: st.en, onclick: () => { const i = O.styles.indexOf(st.id); if (i >= 0) O.styles.splice(i, 1); else O.styles.push(st.id); paint(); saveOpt(); } }, st.name)));
      chips.append(h('span', { class: 'lab', style: { marginLeft: 'auto' } }, '여러 방향을 고르면 시안을 방향별로 고르게 나눠 생성 · 설정 후 「새로 생성」'));
      paint();
      return [b, chips];
    } else {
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
      if (!X.items.length) { generate(); return; }
      const gal = h('div', { class: 'gal', style: { gridTemplateColumns: `repeat(${cols(X.count)}, minmax(0, 1fr))`, '--ar': ar } });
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
      par.append(DF.UI.note('파생 시안을 클릭하면 부모와 비교합니다. 「구조」를 잠그면 원형·그리드 등 배열 방식을 유지한 채 크기·회전·간격·왜곡만 변합니다.'));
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
