/* Dateflow — app.js : bootstrapping, render loop, header/toolbar, export dialog, shortcuts */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const Store = DF.State.Store;
  const s = () => Store.s;
  const h = (...a) => DF.UI.h(...a);
  const $ = (q) => document.querySelector(q);

  const App = {
    ui: { notTab: 'day', typeTab: 'day', autoFit: localStorage.getItem('dateflow.autofit') !== '0' },
    scene: null, mode: 'edit', raf: 0,

    async init() {
      const startup = localStorage.getItem('dateflow.startup') || 'last';
      if (startup !== 'last') { try { const prev = localStorage.getItem('dateflow.state'); if (prev) localStorage.setItem('dateflow.state.prev', prev); } catch (e) {} }
      const saved = startup === 'last' ? Store.restore() : null;
      Store.init(saved || DF.State.defaults());
      // fonts: UI + fallback + those used by state
      const need = new Set(['inter', 'noto-sans-kr', 'anonymous-pro']);
      Object.values(s().type).forEach((t) => need.add(t.font));
      await DF.Fonts.restoreUserFonts().catch(() => {});
      await DF.Fonts.ensure([...need]);
      DF.Fonts.onChange(() => { this.schedule(); clearTimeout(this.fontRB); this.fontRB = setTimeout(() => this.rebuild(), 120); });
      this.buildChrome();
      DF.Editor.init($('#viewport'));
      Store.on((k) => {
        if (k === 'live' || k === 'change' || k === 'history') this.schedule();
        else if (k === 'structure') { this.rebuild(); this.schedule(); }
        this.updateHistory();
      });
      if (!saved) { await DF.Fonts.ensure(DF.Fonts.BUILTIN.map((b) => b.id).filter((id) => id !== 'noto-sans-kr')); Store.s = this.startState(startup); Store.lastCommit = JSON.stringify(Store.s); }
      // load any builtin fonts referenced lazily
      this.ensureStateFonts();
      this.rebuild(); this.render();
      DF.Editor.fitView();
      this.keys();
      window.addEventListener('beforeunload', () => { try { localStorage.setItem('dateflow.state', JSON.stringify(s())); } catch (e) {} });
      document.body.classList.add('ready');
    },
    /** document to show on launch / new document */
    startState(mode) {
      mode = mode || localStorage.getItem('dateflow.startup') || 'last';
      const base = DF.State.defaults();
      if (mode === 'blank') return base;
      if (mode === 'random') { const st = DF.Explore.STYLES[Math.floor(Math.random() * DF.Explore.STYLES.length)]; return DF.Explore.randomize(base, Math.floor(Math.random() * 1e6), { style: st.id, experimental: 0.45 }); }
      const id = mode.startsWith('preset:') ? mode.slice(7) : 'p-modern';
      const P = DF.Presets.BUILTIN.find((x) => x.id === id) || DF.Presets.BUILTIN[0];
      return DF.Presets.applyPatch(base, P.patch());
    },
    startupDialog() {
      const cur = localStorage.getItem('dateflow.startup') || 'last';
      const bg = h('div', { class: 'modal-bg', onpointerdown: (e) => { if (e.target === bg) bg.remove(); } });
      const sel = h('select', null, h('option', { value: 'last' }, '마지막 작업 이어서 (자동 저장본)'), h('option', { value: 'blank' }, '기본 그리드 (빈 문서)'), h('option', { value: 'random' }, '매번 무작위 시안'),
        h('optgroup', { label: '프리셋으로 시작' }, DF.Presets.BUILTIN.map((p) => h('option', { value: 'preset:' + p.id }, p.name))));
      sel.value = cur;
      const save = () => { localStorage.setItem('dateflow.startup', sel.value); bg.remove(); this.toast('시작 화면 설정을 저장했습니다.'); };
      bg.append(h('div', { class: 'modal', style: { width: 'min(440px, 94vw)' } }, h('h2', null, '시작 화면 Startup', DF.UI.btn('×', () => bg.remove(), 'sm icon ghost')),
        h('div', { class: 'mb' }, h('div', { class: 'row two' }, h('label', null, '사이트를 열 때'), sel),
          DF.UI.note('「마지막 작업 이어서」 외의 설정에서도 작업은 계속 자동 저장되며, 「파일 → 마지막 자동 저장본 열기」로 언제든 되돌아갈 수 있습니다. 「새 문서」도 이 설정으로 시작합니다.')),
        h('div', { class: 'mf' }, DF.UI.btn('취소', () => bg.remove(), 'ghost'), DF.UI.btn('지금 이 화면으로 시작', () => { save(); this.applyState(this.startState(sel.value === 'last' ? 'p-modern' : sel.value), '새 문서'); DF.Editor.fitView(); }, ''), DF.UI.btn('저장', save, 'primary'))));
      document.body.append(bg);
    },
    ensureStateFonts() {
      const ids = new Set(); Object.values(s().type).forEach((t) => ids.add(t.font)); Object.values(s().cats).forEach((c) => c && c.font && ids.add(c.font)); Object.values(s().overrides).forEach((o) => o.font && ids.add(o.font)); (s().aux || []).forEach((a) => a.p && a.p.font && ids.add(a.p.font));
      const miss = [...ids].filter((id) => !DF.Fonts.get(id));
      if (miss.length) DF.Fonts.ensure(miss);
    },

    /* ---------- render ---------- */
    schedule() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); },
    render() {
      if (this.mode !== 'edit') return;
      try {
        this.scene = DF.Render.computeScene(s(), { selected: DF.Editor.selection });
        DF.Editor.draw(this.scene);
      } catch (e) { console.error(e); this.toast('렌더링 오류: ' + e.message, true); }
      this.status(); this.pagebar();
    },
    rebuild() {
      const L = $('#left'), R = $('#right');
      const ls = L.scrollTop, rs = R.scrollTop;
      DF.Panels.buildLeft(L); DF.Panels.buildRight(R);
      L.scrollTop = ls; R.scrollTop = rs;
      this.updateHistory(); this.schedule();
    },
    rebuildRight() { const R = $('#right'); const rs = R.scrollTop; DF.Panels.buildRight(R); R.scrollTop = rs; },
    applyState(st, msg) {
      DF.Editor.selection.clear();
      Store.replace(st);
      this.ensureStateFonts();
      if (msg) this.toast(msg);
    },
    fit(margin, centerOnly) {
      if (centerOnly) this.centerOnly();
else DF.Explore.fit(s(), margin == null ? 0.08 : margin);
      Store.commit(); Store.emit('structure');
    },
    centerOnly() {
      const sc = DF.Render.computeScene(s(), { detail: 3 });
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      sc.items.forEach((it) => { if (it.hidden || !it.bbox) return; a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
      if (!isFinite(a)) return;
      const g = s().layout.global; g.x += s().canvas.w / 2 - (a + c) / 2; g.y += s().canvas.h / 2 - (b + d) / 2; g.x = +g.x.toFixed(2); g.y = +g.y.toFixed(2);
    },
    fitView() { DF.Editor.fitView(); },

    /* ---------- chrome ---------- */
    buildChrome() {
      const top = $('#top');
      const tab = (id, label) => h('button', { 'data-mode': id, class: id === 'edit' ? 'on' : '', onclick: () => this.setMode(id) }, label);
      top.append(
        h('div', { class: 'brand' }, 'Dateflow', h('small', null, 'EXPERIMENTAL CALENDAR GENERATOR')),
        h('div', { class: 'tabs' }, tab('edit', '편집 Edit'), tab('explore', '탐색 Explore'), tab('variations', '변형 Variations')),
        h('div', { class: 'sp' }),
        h('button', { class: 'tb', id: 'undo', title: '실행 취소 (Ctrl+Z)', onclick: () => Store.undo() }, '↶ 실행 취소'),
        h('button', { class: 'tb', id: 'redo', title: '다시 실행 (Ctrl+Shift+Z)', onclick: () => Store.redo() }, '↷ 다시 실행'),
        h('button', { class: 'tb', onclick: (e) => this.fileMenu(e.currentTarget) }, '파일 ▾'),
        h('button', { class: 'tb', onclick: () => this.shortcuts() }, '단축키'),
        h('button', { class: 'tb strong', onclick: () => this.exportDialog() }, '내보내기 Export'));
      // toolbar
      const tb = $('#toolbar');
      const tool = (t, label, title) => h('button', { class: 'btn sm' + (t === 'select' ? ' on' : ''), 'data-tool': t, title, onclick: () => DF.Editor.setTool(t) }, label);
      const quick = h('select', { title: '일괄 선택' }, h('option', { value: '' }, '일괄 선택…'),
        h('option', { value: 'all-day' }, '모든 날짜'), h('option', { value: 'all' }, '모든 문자'),
        h('optgroup', { label: '요일별' }, ['일', '월', '화', '수', '목', '금', '토'].map((n, i) => h('option', { value: 'dow:' + i }, n + '요일'))),
        h('optgroup', { label: '주차별' }, [1, 2, 3, 4, 5, 6].map((n) => h('option', { value: 'week:' + (n - 1) }, n + '주'))),
        h('optgroup', { label: '월별' }, Array.from({ length: 12 }, (_, i) => h('option', { value: 'month:' + i }, (i + 1) + '월'))),
        h('optgroup', { label: '구분' }, h('option', { value: 'hol' }, '공휴일'), h('option', { value: 'weekend' }, '주말'), h('option', { value: 'kind:weekday' }, '요일 머리글'), h('option', { value: 'kind:month' }, '월'), h('option', { value: 'kind:year' }, '연도'), h('option', { value: 'kind:week' }, '주차'), h('option', { value: 'kind:wdtag' }, '요일 태그')));
      quick.addEventListener('change', () => {
        const v = quick.value; quick.value = ''; const E = DF.Editor;
        if (v === 'all-day') E.selectWhere((it) => it.kind === 'day');
        else if (v === 'all') E.selectWhere(() => true);
        else if (v.startsWith('dow:')) E.selectWhere((it) => it.kind === 'day' && it.el.dow === +v.slice(4));
        else if (v.startsWith('week:')) E.selectWhere((it) => it.kind === 'day' && (it.el.row === +v.slice(5)));
        else if (v.startsWith('month:')) E.selectWhere((it) => it.kind === 'day' && it.el.m === +v.slice(6));
        else if (v === 'hol') E.selectWhere((it) => it.kind === 'day' && it.el.hol);
        else if (v === 'weekend') E.selectWhere((it) => it.kind === 'day' && (it.el.sat || it.el.sun));
        else if (v.startsWith('kind:')) E.selectWhere((it) => it.kind === v.slice(5));
      });
      const zl = h('input', { id: 'zoomlabel', class: 'zoom', type: 'text', value: '100%', onchange: (e) => { const z = parseFloat(e.target.value); if (z > 0) { DF.Editor.zoomAt(z / 100 / DF.Editor.view.z); } }, onkeydown: (e) => e.stopPropagation() });
      tb.append(
        h('div', { class: 'g' }, tool('select', '선택 V', '선택 · 이동 (V)'), tool('hand', '이동 H', '화면 이동 (H, 또는 Space+드래그)'), tool('pen', '패스 P', '자유 곡선 그리기 (P)')),
        h('div', { class: 'g' }, DF.UI.btn('−', () => DF.Editor.zoomAt(1 / 1.25), 'sm icon ghost', '축소 (-)'), zl, DF.UI.btn('+', () => DF.Editor.zoomAt(1.25), 'sm icon ghost', '확대 (+)'), DF.UI.btn('화면 맞춤', () => DF.Editor.fitView(), 'sm ghost', '캔버스를 화면에 맞추기 (0)'), DF.UI.btn('100%', () => DF.Editor.zoomAt(1 / DF.Editor.view.z), 'sm ghost')),
        h('div', { class: 'g' }, DF.UI.btn('그래픽 맞춤 F', () => this.fit(), 'sm', '그래픽 전체를 캔버스 안에 맞추고 중앙 정렬 (F)')),
        h('div', { class: 'g' }, quick, DF.UI.btn('해제', () => DF.Editor.clear(), 'sm ghost')),
        h('div', { class: 'g', id: 'pagebar' }),
        h('div', { class: 'g', style: { marginLeft: 'auto' } }, DF.UI.btn('◧ 좌측', () => this.togglePanel('left'), 'sm ghost', '좌측 패널 (Tab: 양쪽)'), DF.UI.btn('◨ 우측', () => this.togglePanel('right'), 'sm ghost')));
      // resizers
      [['#rz-left', '--lw', 1], ['#rz-right', '--rw', -1]].forEach(([sel, v, dir]) => {
        const el = $(sel);
        el.addEventListener('pointerdown', (e) => {
          el.setPointerCapture(e.pointerId); el.classList.add('drag');
          const sx = e.clientX, sw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v));
          const mv = (ev) => { const w = Math.max(220, Math.min(560, sw + (ev.clientX - sx) * dir)); document.documentElement.style.setProperty(v, w + 'px'); };
          const up = () => { el.classList.remove('drag'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); try { localStorage.setItem('dateflow' + v, getComputedStyle(document.documentElement).getPropertyValue(v)); } catch (e2) {} };
          el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
        });
        const sv = localStorage.getItem('dateflow' + v); if (sv) document.documentElement.style.setProperty(v, sv);
      });
    },
    togglePanel(which) { $('#app').classList.toggle('no-' + which); setTimeout(() => DF.Editor.fitView(), 30); },
    pagebar() {
      const pb = $('#pagebar'); if (!pb || !this.scene) return;
      pb.innerHTML = '';
      const sc = this.scene;
      if (sc.pageCount > 1) {
        const go = (i) => { s().data.page = (i + sc.pageCount) % sc.pageCount; Store.commit(); this.render(); };
        pb.append(DF.UI.btn('◀', () => go(sc.pageIndex - 1), 'sm icon ghost'), h('span', { style: { padding: '0 6px', font: '10px var(--mono)' } }, sc.page.label + '  ' + (sc.pageIndex + 1) + '/' + sc.pageCount), DF.UI.btn('▶', () => go(sc.pageIndex + 1), 'sm icon ghost'));
        pb.style.display = '';
      } else pb.style.display = 'none';
    },
    status() {
      const st = $('#status'); if (!st || !this.scene) return;
      const sc = this.scene; const n = sc.items.filter((i) => !i.hidden).length;
      const fontsLoading = DF.Fonts.list().some((f) => f.status === 'loading');
      st.innerHTML = '';
      st.append(...[h('span', null, sc.page.label), h('span', null, n + ' 오브젝트'), h('span', null, DF.Layouts.byId[s().layout.id].name), h('span', null, s().effects.filter((e) => e.on).length + ' 효과'),
        DF.Editor.selection.size ? h('span', { style: { color: '#0a84ff' } }, DF.Editor.selection.size + ' 선택') : null,
        h('span', null, sc.ms.toFixed(0) + 'ms'),
        h('span', { class: 'msg' + (sc.notes.length ? ' warn' : '') }, fontsLoading ? '폰트 불러오는 중…' : sc.notes.join(' · '))].filter(Boolean));
    },
    updateHistory() { const u = $('#undo'), r = $('#redo'); if (u) u.disabled = !Store.undoStack.length && JSON.stringify(Store.s) === Store.lastCommit; if (r) r.disabled = !Store.redoStack.length; },
    setMode(m) {
      this.mode = m;
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
      const ex = $('#explore');
      if (m === 'edit') { ex.classList.remove('show'); DF.ExploreUI.close(); this.render(); }
      else { ex.classList.add('show'); DF.ExploreUI.open(m); }
    },
    toast(msg, warn) {
      const t = h('div', { class: 'toast' + (warn ? ' warn' : '') }, msg); document.body.append(t);
      setTimeout(() => t.remove(), warn ? 5200 : 2600);
    },
    busy(on, msg) { const b = $('.busy'); if (b) b.remove(); if (on) document.body.append(h('div', { class: 'busy' }, h('span', null, msg || '처리 중…'))); },

    /* ---------- file ---------- */
    menu(anchor, items) {
      document.querySelectorAll('.menu').forEach((m) => m.remove());
      const m = h('div', { class: 'menu' }, items.filter(Boolean).map((it) => (it === '-' ? h('hr') : h('button', { onclick: () => { m.remove(); it[1](); } }, it[0], it[2] ? h('kbd', null, it[2]) : null))));
      document.body.append(m);
      const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 'px'; m.style.left = Math.min(r.left, innerWidth - m.offsetWidth - 6) + 'px';
      setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
    },
    fileMenu(anchor) {
      const open = h('input', { type: 'file', accept: '.json', style: { display: 'none' } });
      open.addEventListener('change', async () => { const f = open.files[0]; if (!f) return; try { await this.openProject(await f.text()); } catch (e) { this.toast('프로젝트를 열 수 없습니다: ' + e.message, true); } });
      document.body.append(open);
      this.menu(anchor, [
        ['새 문서', () => { if (confirm('현재 작업을 지우고 새 문서를 시작할까요? (실행 취소로 되돌릴 수 있습니다)')) { const m = localStorage.getItem('dateflow.startup') || 'last'; this.applyState(this.startState(m === 'last' ? 'preset:p-modern' : m), '새 문서'); DF.Editor.fitView(); } }],
        ['시작 화면 설정…', () => this.startupDialog()],
        localStorage.getItem('dateflow.state.prev') ? ['마지막 자동 저장본 열기', () => { try { this.applyState(DF.State.normalize(JSON.parse(localStorage.getItem('dateflow.state.prev'))), '이전 세션의 자동 저장본을 열었습니다.'); DF.Editor.fitView(); } catch (e) { this.toast('자동 저장본을 열 수 없습니다.', true); } }] : null,
        '-',
        ['프로젝트 저장 (JSON)', () => this.saveProject(false), 'Ctrl+S'],
        ['프로젝트 저장 — 사용자 폰트 포함', () => this.saveProject(true)],
        ['프로젝트 열기…', () => open.click(), 'Ctrl+O'],
        '-',
        ['현재 디자인을 프리셋으로 저장', () => { const n = prompt('프리셋 이름'); if (!n) return; const u = DF.Presets.loadUser(); u.unshift({ name: n, t: Date.now(), d: DF.Presets.designOf(s()) }); DF.Presets.saveUser(u); this.rebuild(); this.toast('프리셋을 저장했습니다.'); }],
        ['브라우저 자동 저장 초기화', () => { if (confirm('자동 저장된 작업을 지우고 새로고침할까요?')) { localStorage.removeItem('dateflow.state'); location.reload(); } }],
      ]);
    },
    saveProject(embed) {
      const name = 'dateflow-' + (this.scene ? this.scene.page.label.replace(/[^\w.-]+/g, '-') : 'project') + '.dateflow.json';
      DF.Export.download(DF.Export.projectJSON(s(), { embedFonts: embed }), name, 'application/json');
    },
    async openProject(text) {
      const r = await DF.Export.loadProject(text);
      this.applyState(DF.State.normalize(r.state), '프로젝트를 불러왔습니다.');
      DF.Editor.fitView();
      if (r.missing.length) this.toast('사용자 폰트가 필요합니다: ' + r.missing.join(', ') + ' — 타이포그래피 패널에서 같은 폰트 파일을 다시 업로드하면 자동으로 연결됩니다. (지금은 기본 폰트로 표시)', true);
    },
    exportLayer(l) {
      const sc = DF.Render.computeScene(s(), {});
      DF.Export.download(DF.Export.svg(sc, { layers: new Set([l]), bg: false }), `dateflow-layer-${l}.svg`, 'image/svg+xml');
    },

    /* ---------- export dialog ---------- */
    exportDialog() {
      const st = s();
      const prev = (() => { try { return JSON.parse(localStorage.getItem('dateflow.export') || '{}'); } catch (e) { return {}; } })();
      const o = Object.assign({ fmts: { 'svg-outline': true }, scope: 'canvas', bg: true, dpi: 300, quality: 0.92, batch: 'current', json: false, embedFonts: false, layers: DF.State.LAYERS.filter((l) => l !== 'background') }, prev);
      const sc = this.scene;
      const bg = h('div', { class: 'modal-bg' });
      const close = () => { bg.remove(); try { localStorage.setItem('dateflow.export', JSON.stringify(o)); } catch (e) {} };
      const ck = (label, get, set, title) => { const c = h('input', { type: 'checkbox' }); c.checked = !!get(); c.addEventListener('change', () => set(c.checked)); return h('label', { class: 'chk', title: title || '' }, c, label); };
      const fm = [['svg-outline', 'SVG — 윤곽선 변환', '모든 문자를 벡터 패스로. 왜곡 형태 그대로. Illustrator에서 숫자·문자별 개별 오브젝트'],
        ['svg-text', 'SVG — 편집 가능한 텍스트', '<text> 오브젝트로 저장. 글리프 왜곡이 적용된 문자는 자동으로 윤곽선 처리'],
        ['pdf', 'PDF — 인쇄용 벡터', '벡터 패스로 구성된 PDF (CMYK 변환은 InDesign/Illustrator에서)'],
        ['png', 'PNG — 고해상도', ''], ['png-t', 'PNG — 투명 배경', ''], ['jpg', 'JPG', '']];
      const radio = (name, val, label) => { const r = h('input', { type: 'radio', name }); r.checked = o[name] === val; r.addEventListener('change', () => { o[name] = val; }); return h('label', { class: 'chk' }, r, label); };
      const pages = sc ? sc.pageCount : 1;
      const isYearish = st.data.mode !== 'custom' && st.data.mode !== 'range';
      const body = h('div', { class: 'mb' },
        h('div', { class: 'cols' },
          h('div', null, h('div', { class: 'sub' }, '형식 Format'), fm.map(([k, l, t]) => ck(l, () => o.fmts[k], (v) => { o.fmts[k] = v; }, t)), ck('작업 설정 JSON', () => o.json, (v) => { o.json = v; }), ck('JSON에 사용자 폰트 데이터 포함', () => o.embedFonts, (v) => { o.embedFonts = v; }),
            h('div', { class: 'sub' }, '래스터 Raster'),
            h('div', { class: 'row two' }, h('label', null, '해상도 DPI'), h('input', { type: 'number', value: o.dpi, min: 18, max: 2400, onchange: (e) => { o.dpi = +e.target.value || 300; upd(); } })),
            h('div', { class: 'row two' }, h('label', null, 'JPG 품질'), h('input', { type: 'number', value: o.quality, min: 0.1, max: 1, step: 0.01, onchange: (e) => { o.quality = +e.target.value || 0.92; } })),
            h('div', { class: 'note', id: 'pxinfo' })),
          h('div', null, h('div', { class: 'sub' }, '범위 Scope'), radio('scope', 'canvas', '전체 캔버스'), radio('scope', 'content', '그래픽 영역만 (여백 제거)'), radio('scope', 'selection', '선택한 오브젝트만 (' + DF.Editor.selection.size + ')'), radio('scope', 'layers', '선택한 레이어만'),
            h('div', { class: 'chks', style: { paddingLeft: '18px' } }, DF.State.LAYERS.map((l) => ck(DF.State.LAYER_LABEL[l].split(' ')[0], () => o.layers.indexOf(l) >= 0, (v) => { const a = new Set(o.layers); if (v) a.add(l); else a.delete(l); o.layers = [...a]; }))),
            ck('배경 포함', () => o.bg, (v) => { o.bg = v; }),
            h('div', { class: 'sub' }, '페이지 Pages'), radio('batch', 'current', '현재 페이지 (' + (sc ? sc.page.label : '') + ')'),
            pages > 1 ? radio('batch', 'pages', '모든 페이지 (' + pages + '개)') : null,
            isYearish ? radio('batch', 'months', st.data.year + '년 12개월 개별 파일 (현재 디자인 적용)') : null,
            h('div', { class: 'note' }, '파일이 2개 이상이면 ZIP으로 묶어 저장합니다.'))));
      const upd = () => { const el = body.querySelector('#pxinfo'); if (el) el.textContent = `캔버스 기준 ${Math.round(st.canvas.w / 72 * o.dpi)} × ${Math.round(st.canvas.h / 72 * o.dpi)} px`; };
      const go = h('button', { class: 'btn primary', onclick: async () => { close(); await this.runExport(o); } }, '내보내기');
      bg.append(h('div', { class: 'modal' }, h('h2', null, '내보내기 Export', DF.UI.btn('×', close, 'sm icon ghost')), body, h('div', { class: 'mf' }, h('span', { class: 'note', style: { marginRight: 'auto' } }, '모든 처리는 브라우저 안에서 이루어지며 외부로 전송되지 않습니다.'), DF.UI.btn('취소', close, 'ghost'), go)));
      bg.addEventListener('pointerdown', (e) => { if (e.target === bg) close(); });
      document.body.append(bg); upd();
    },
    async runExport(o) {
      const st = DF.State.clone(s()); st.render.mode = 'outline'; // exports always build real outlines (svg-text uses its own text mode)
      const fmts = Object.keys(o.fmts).filter((k) => o.fmts[k]);
      if (!fmts.length && !o.json) { this.toast('형식을 하나 이상 선택하세요.', true); return; }
      this.busy(true, '내보내는 중…');
      try {
        const scenes = [];
        if (o.batch === 'pages') { for (let i = 0; i < this.scene.pageCount; i++) scenes.push(DF.Render.computeScene(st, { pageIndex: i })); }
        else if (o.batch === 'months') { for (let m = 0; m < 12; m++) { const st2 = DF.State.clone(st); st2.data.mode = 'month'; st2.data.month = m; scenes.push(DF.Render.computeScene(st2, {})); } }
        else scenes.push(DF.Render.computeScene(st, { pageIndex: this.scene ? this.scene.pageIndex : 0, selected: DF.Editor.selection }));
        const opts = { bg: o.bg, dpi: o.dpi, quality: o.quality, crop: o.scope === 'content' ? 'content' : o.scope === 'selection' ? 'selection' : 'canvas' };
        if (o.scope === 'selection') { if (!DF.Editor.selection.size) throw new Error('선택한 오브젝트가 없습니다'); opts.ids = new Set(DF.Editor.selection); }
        if (o.scope === 'layers') opts.layers = new Set(o.layers.concat(o.bg ? ['background'] : []));
        const files = []; let warn = [];
        for (const sc of scenes) {
          const base = 'dateflow-' + String(sc.page.label).replace(/[^\w.-]+/g, '-');
          for (const f of fmts) { const r = await DF.Export.file(sc, f, opts, base); files.push(r); if (r.info && r.info.skipped) warn.push(`PDF: 윤곽선 없는 문자 ${r.info.skipped}개 제외`); if (r.info && r.info.clamped) warn.push('PNG 크기가 브라우저 한계를 넘어 축소됨'); }
        }
        if (o.json) files.push({ name: 'dateflow-project.dateflow.json', data: DF.Export.projectJSON(s(), { embedFonts: o.embedFonts }) });
        if (files.length === 1) DF.Export.download(files[0].data, files[0].name);
        else DF.Export.download(await DF.Export.zip(files), 'dateflow-export.zip');
        this.toast(files.length + '개 파일을 저장했습니다.' + (warn.length ? ' (' + [...new Set(warn)].join(', ') + ')' : ''), !!warn.length);
      } catch (e) { console.error(e); this.toast('내보내기 실패: ' + e.message, true); }
      this.busy(false);
    },

    shortcuts() {
      const list = [['V / H / P', '선택 · 화면 이동 · 패스 그리기'], ['Space + 드래그', '화면 이동'], ['마우스 휠', '확대 / 축소 (Shift: 가로 이동)'], ['0', '화면에 맞추기'], ['+ / −', '확대 / 축소'], ['F', '그래픽을 캔버스에 맞춤'],
        ['Ctrl+Z / Ctrl+Shift+Z', '실행 취소 / 다시 실행'], ['Ctrl+S', '프로젝트 JSON 저장'], ['Ctrl+O', '프로젝트 열기'], ['Ctrl+E', '내보내기'], ['Ctrl+A', '모든 날짜 선택'], ['Esc', '선택 해제 · 창 닫기'],
        ['방향키 (+Shift)', '선택 이동 1pt (10pt)'], ['Delete', '선택 숨기기'], ['L', '선택 잠금 토글'], ['R', '선택 개별 수정 초기화'], ['Tab', '좌우 패널 숨기기/보이기'], ['1 / 2 / 3', '편집 / 탐색 / 변형 화면'], ['G', '탐색·변형: 새 시안 생성'],
        ['라벨 더블클릭', '설정값 초기화'], ['빈 곳 더블클릭', '화면 맞춤']];
      const bg = h('div', { class: 'modal-bg', onpointerdown: (e) => { if (e.target === bg) bg.remove(); } });
      bg.append(h('div', { class: 'modal' }, h('h2', null, '단축키 Shortcuts', DF.UI.btn('×', () => bg.remove(), 'sm icon ghost')), h('div', { class: 'mb' }, h('div', { class: 'kbd-list' }, list.map(([k, v]) => [h('kbd', null, k), h('span', null, v)])))));
      document.body.append(bg);
    },

    keys() {
      const E = DF.Editor;
      window.addEventListener('keydown', (e) => {
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const mod = e.ctrlKey || e.metaKey;
        const modal = $('.modal-bg');
        if (e.key === 'Escape') { if (modal) modal.remove(); else { DF.UI.closePop(); E.clear(); } return; }
        if (modal) return;
        if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) Store.redo(); else Store.undo(); return; }
        if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); Store.redo(); return; }
        if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveProject(false); return; }
        if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); this.exportDialog(); return; }
        if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); this.fileMenu($('#top .tb:nth-of-type(3)') || document.body); return; }
        if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); E.selectWhere((it) => it.kind === 'day'); return; }
        if (mod) return;
        if (e.key === '1') return this.setMode('edit');
        if (e.key === '2') return this.setMode('explore');
        if (e.key === '3') return this.setMode('variations');
        if (this.mode !== 'edit') { if (e.key.toLowerCase() === 'g') DF.ExploreUI.regenerate(); return; }
        if (e.key === ' ') { if (!E.space) { E.space = true; E.vp.classList.add('space'); } e.preventDefault(); return; }
        const k = e.key.toLowerCase();
        if (k === 'v') E.setTool('select'); else if (k === 'h') E.setTool('hand'); else if (k === 'p') E.setTool('pen');
        else if (k === '0') E.fitView(); else if (k === '=' || k === '+') E.zoomAt(1.25); else if (k === '-') E.zoomAt(0.8);
        else if (k === 'f') this.fit();
        else if (k === 'tab') { e.preventDefault(); const a = $('#app'); const both = a.classList.contains('no-left') && a.classList.contains('no-right'); a.classList.toggle('no-left', !both); a.classList.toggle('no-right', !both); setTimeout(() => E.fitView(), 30); }
        else if (e.key.startsWith('Arrow') && E.selection.size) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; E.nudge(e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0); }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && E.selection.size) { const ov = s().overrides; E.selection.forEach((id) => { if (id.startsWith('aux:')) { const a = s().aux.find((x) => 'aux:' + x.uid === id); if (a) a.on = false; return; } (ov[id] = ov[id] || {}).hidden = true; }); Store.commit(); Store.emit('structure'); }
        else if (k === 'l' && E.selection.size) { const ov = s().overrides; const any = [...E.selection].some((id) => !(ov[id] && ov[id].locked)); E.selection.forEach((id) => { if (id.startsWith('aux:')) return; ov[id] = ov[id] || {}; if (any) ov[id].locked = true; else delete ov[id].locked; }); Store.commit(); Store.emit('structure'); }
        else if (k === 'r' && E.selection.size) { E.selection.forEach((id) => delete s().overrides[id]); Store.commit(); Store.emit('structure'); }
      });
      window.addEventListener('keyup', (e) => { if (e.key === ' ') { E.space = false; E.vp.classList.remove('space'); } });
    },
  };
  DF.App = App;
  window.addEventListener('DOMContentLoaded', () => App.init().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<div class="toast warn">초기화 오류: ' + e.message + '</div>'); }));
})();
