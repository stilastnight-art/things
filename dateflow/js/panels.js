/* Dateflow — panels.js : left & right control panels */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const U = () => DF.UI;
  const St = () => DF.State.Store;
  const s = () => DF.State.Store.s;
  const rebuild = () => DF.App.rebuild();
  const commit = () => St().commit();
  const live = () => { St().emit('live'); St().autosave(); };
  const KL = DF.State.KIND_LABEL;

  /* =================== LEFT =================== */
  function dataSection() {
    const { h, num, sel, chk, text, seg, btn, sub, note } = U();
    return U().section('data', '날짜 데이터', 'Data', (b) => {
      const D = s().data;
      b.append(seg({ label: '입력 모드', path: 'data.mode', options: [['month', '월간'], ['year', '연간'], ['range', '기간'], ['custom', '커스텀']], after: () => { s().data.page = 0; rebuild(); } }));
      if (D.mode !== 'range') b.append(num({ label: '연도 Year', path: 'data.year', min: 1900, max: 2100, step: 1, def: 2027 }));
      if (D.mode === 'month' || D.mode === 'custom') b.append(sel({ label: '월 Month', path: 'data.month', numeric: true, options: Array.from({ length: 12 }, (_, i) => [i, (i + 1) + '월 · ' + DF.Notation.M['en-full'][i]]) }));
      if (D.mode === 'year') {
        b.append(seg({ label: '연간 구성', path: 'data.yearArrange', options: [['single', '하나의 그래픽'], ['separate', '12개 개별']], after: () => { s().data.page = 0; rebuild(); } }));
        if (D.yearArrange === 'single') {
          b.append(seg({ label: '월 배치', path: 'data.yearCells', options: [['cells', '월별 셀'], ['continuous', '연속 흐름']], after: rebuild }));
          if (D.yearCells === 'cells') {
            b.append(num({ label: '셀 열 수', path: 'data.cellCols', min: 1, max: 12, step: 1, def: 3 }), num({ label: '셀 가로 간격', path: 'data.cellGapX', min: -400, max: 600, step: 1, def: 60 }), num({ label: '셀 세로 간격', path: 'data.cellGapY', min: -400, max: 600, step: 1, def: 60 }), num({ label: '셀 배율', path: 'data.cellScale', min: 0.05, max: 3, step: 0.01, def: 1 }));
          }
        } else b.append(note('캔버스 상단 페이지 버튼으로 월을 전환합니다. 내보내기에서 12개월을 일괄 저장할 수 있습니다.'));
      }
      if (D.mode === 'range') {
        const r = h('div', { class: 'row two' }, h('label', null, '시작일'), h('input', { type: 'date', value: D.rangeStart, onchange: (e) => { s().data.rangeStart = e.target.value; commit(); live(); } }));
        const r2 = h('div', { class: 'row two' }, h('label', null, '종료일'), h('input', { type: 'date', value: D.rangeEnd, onchange: (e) => { s().data.rangeEnd = e.target.value; commit(); live(); } }));
        b.append(r, r2);
      }
      if (D.mode === 'custom') {
        b.append(text({ label: '텍스트', path: 'data.customText', multiline: true, placeholder: '임의의 숫자, 문자, 텍스트' }));
        b.append(sel({ label: '분리 단위', path: 'data.customSplit', options: [['char', '글자'], ['word', '단어'], ['line', '줄'], ['comma', '쉼표']] }));
        b.append(num({ label: '열 수 (그리드)', path: 'data.customCols', min: 1, max: 60, step: 1, def: 7 }));
        b.append(note('커스텀 데이터도 동일한 레이아웃 · 효과 알고리즘을 그대로 사용합니다.'));
      }
      if (D.mode !== 'custom') {
        b.append(seg({ label: '주 시작', path: 'data.weekStart', options: [[0, '일요일'], [1, '월요일']] }));
        b.append(chk({ label: '이전·다음 달 날짜 표시', path: 'data.showOther', after: rebuild }));
        if (D.showOther) b.append(chk({ label: '항상 6주(행) 고정', path: 'data.fixedRows' }));
        b.append(sel({ label: '주차 기준', path: 'data.weekBasis', options: [['month', '월 내 주차 (1–6)'], ['iso', 'ISO 연간 주차'], ['year', '연간 주차 (주 시작 기준)']] }));
      }
      b.append(sub('표시 요소 Visibility'));
      const vis = h('div', { class: 'chks' });
      [['day', '날짜'], ['weekday', '요일 머리글'], ['wdtag', '요일 태그'], ['month', '월'], ['year', '연도'], ['week', '주차']].forEach(([k, l]) => vis.append(chk({ label: l, path: 'data.show.' + k })));
      b.append(vis, h('div', { class: 'btns' }, btn('날짜만 남기기', () => { Object.keys(s().data.show).forEach((k) => { s().data.show[k] = k === 'day'; }); commit(); rebuild(); }, 'sm ghost'), btn('모두 표시', () => { Object.keys(s().data.show).forEach((k) => { s().data.show[k] = true; }); commit(); rebuild(); }, 'sm ghost')));
      b.append(note('요일 태그 Tag = 각 날짜에 붙는 작은 요일 표기'));
      if (D.mode === 'year' && D.yearArrange === 'single' && D.yearCells === 'continuous' || D.mode === 'range') b.append(chk({ label: '월마다 요일 머리글 반복', path: 'data.repeatHeaders' }));
    });
  }

  function daysSection() {
    const { h, chk, btn, sub, note } = U();
    return U().section('days', '공휴일 · 숨김 · 강조', 'Holidays', (b) => {
      const D = s().data;
      const cat = s().cats;
      b.append(sub('구분 표시'), h('div', { class: 'chks' }, chk({ label: '토요일', path: 'cats.sat.on' }), chk({ label: '일요일', path: 'cats.sun.on' }), chk({ label: '공휴일', path: 'cats.holiday.on' }), chk({ label: '강조', path: 'cats.hi.on' }), chk({ label: '요일 머리글에도', path: 'cats.headers' })));
      b.append(sub('공휴일 Holidays (' + D.holidays.length + ')'));
      const list = h('div', { style: { maxHeight: '190px', overflowY: 'auto', border: '1px solid var(--line)', background: '#fff' } });
      D.holidays.slice().sort((a, c) => (a.date < c.date ? -1 : 1)).forEach((hd) => {
        const i = D.holidays.indexOf(hd);
        list.append(h('div', { style: { display: 'grid', gridTemplateColumns: '98px 1fr 18px', gap: '2px', padding: '1px' } },
          h('input', { type: 'date', value: hd.date, onchange: (e) => { D.holidays[i].date = e.target.value; commit(); live(); } }),
          h('input', { type: 'text', value: hd.name, onchange: (e) => { D.holidays[i].name = e.target.value; commit(); live(); }, onkeydown: (e) => e.stopPropagation() }),
          h('button', { class: 'btn sm icon ghost', title: '삭제', onclick: () => { D.holidays.splice(i, 1); commit(); rebuild(); } }, '×')));
      });
      b.append(list, h('div', { class: 'btns' },
        btn('+ 추가', () => { D.holidays.push({ date: `${D.year}-01-01`, name: '휴일' }); commit(); rebuild(); }, 'sm'),
        btn('한국 공휴일 ' + D.year, () => { const r = DF.Calendar.krHolidays(D.year); const have = new Set(D.holidays.map((x) => x.date)); r.list.forEach((x) => { if (!have.has(x.date)) D.holidays.push(x); }); commit(); rebuild(); DF.App.toast(r.complete ? D.year + '년 월력요항 기준 공휴일을 불러왔습니다.' : D.year + '년은 고정 공휴일만 포함됩니다 (음력·대체공휴일은 직접 추가).', !r.complete); }, 'sm ghost'),
        btn('모두 삭제', () => { if (confirm('공휴일 목록을 비울까요?')) { D.holidays = []; commit(); rebuild(); } }, 'sm ghost')));
      b.append(note('한국 공휴일: 2027년은 우주항공청 2027 월력요항(설·추석·부처님오신날·대체공휴일 포함) 기준, 그 외 연도는 양력 고정 공휴일만 자동 입력됩니다.'));
      b.append(sub('특정 날짜 숨기기 · 강조'));
      const ta = (key, label) => h('div', { class: 'row full' }, h('textarea', { rows: 2, placeholder: label + ' — 예: 2027-01-05, 2027-01-12', value: (D[key] || []).join(', '), onchange: (e) => { D[key] = e.target.value.split(/[\s,]+/).map((x) => x.trim()).filter((x) => DF.Calendar.parseISO(x)).map((x) => { const p = DF.Calendar.parseISO(x); return DF.Calendar.iso(p.y, p.m, p.d); }); commit(); live(); }, onkeydown: (e) => e.stopPropagation() }));
      b.append(ta('hidden', '숨길 날짜'), ta('highlight', '강조할 날짜'));
      b.append(note('캔버스에서 날짜를 선택한 뒤 우측 선택 패널에서도 숨기기 · 강조 · 문자 수정이 가능합니다.'));
    }, { open: false });
  }

  function notationSection() {
    const { h, sel, text, btn, sub, note } = U();
    return U().section('notation', '문자 표기', 'Notation', (b) => {
      const tab = DF.App.ui.notTab || 'day';
      const tabs = h('div', { class: 'tabsm' });
      [['day', '날짜'], ['weekday', '요일'], ['wdtag', '요일 태그'], ['month', '월'], ['year', '연도'], ['week', '주차']].forEach(([k, l]) => tabs.append(h('button', { class: tab === k ? 'on' : '', onclick: () => { DF.App.ui.notTab = k; rebuild(); } }, l)));
      b.append(tabs);
      const base = 'notation.' + tab + '.';
      const N = s().notation[tab];
      const presets = { day: DF.Notation.DAY_PRESETS, weekday: DF.Notation.WEEKDAY_PRESETS, wdtag: DF.Notation.WEEKDAY_PRESETS, month: DF.Notation.MONTH_PRESETS, year: DF.Notation.YEAR_PRESETS, week: DF.Notation.WEEK_PRESETS }[tab];
      b.append(sel({ label: '프리셋', path: base + 'preset', options: presets, after: rebuild }));
      if (tab === 'weekday' || tab === 'wdtag') {
        const names = ['일 Sun', '월 Mon', '화 Tue', '수 Wed', '목 Thu', '금 Fri', '토 Sat'];
        const g = h('div', { class: 'grid7' });
        for (let i = 0; i < 7; i++) g.append(h('div', { class: 'mini' }, names[i].split(' ')[0]));
        for (let i = 0; i < 7; i++) {
          const auto = DF.Notation.weekdayValue(i, { preset: N.preset, custom: [] });
          g.append(h('input', { type: 'text', value: (N.custom && N.custom[i]) || '', placeholder: auto, title: '비워두면 프리셋 값', oninput: (e) => { N.custom = N.custom || []; N.custom[i] = e.target.value; live(); }, onchange: commit, onkeydown: (e) => e.stopPropagation() }));
        }
        b.append(g, note('각 요일 칸에 직접 입력하면 문자 체계를 섞을 수 있습니다 (예: 日 · MON · ●).'));
      }
      if (tab === 'month' && N.preset === 'custom') {
        const g = h('div', { class: 'grid6' });
        for (let i = 0; i < 12; i++) g.append(h('input', { type: 'text', value: (N.custom && N.custom[i]) || '', placeholder: String(i + 1), oninput: (e) => { N.custom = N.custom || []; N.custom[i] = e.target.value; live(); }, onchange: commit, onkeydown: (e) => e.stopPropagation() }));
        b.append(g);
      }
      if (tab === 'day' && N.preset === 'custom') {
        const g = h('div', { class: 'grid7' });
        for (let i = 0; i < 31; i++) g.append(h('input', { type: 'text', value: (N.custom && N.custom[i]) || '', placeholder: String(i + 1), oninput: (e) => { N.custom = N.custom || []; N.custom[i] = e.target.value; live(); }, onchange: commit, onkeydown: (e) => e.stopPropagation() }));
        b.append(g, note('날짜별 출력 문자 (1–31일). 특정 날짜 하나만 바꾸려면 캔버스에서 선택 후 문자를 수정하세요.'));
      }
      if (tab === 'year' && N.preset === 'custom') b.append(text({ label: '연도 서식', path: base + 'customText', placeholder: '{y}' }));
      if (tab === 'week' && N.preset === 'custom') b.append(text({ label: '주차 서식', path: base + 'customText', placeholder: 'W{nn}' }), note('{n} = 주차 숫자, {nn} = 두 자리'));
      if (tab === 'week') b.append(sel({ label: '주차 기준', path: 'data.weekBasis', options: [['month', '월 내 주차'], ['iso', 'ISO 연간 주차'], ['year', '연간 주차']] }));
      if (tab === 'wdtag') b.append(U().chk({ label: '요일(머리글) 표기 사용', path: base + 'useWeekday' }));
      b.append(sub('조합 · 접두 · 접미'));
      b.append(text({ label: '접두사 Prefix', path: base + 'prefix' }), text({ label: '접미사 Suffix', path: base + 'suffix' }));
      b.append(text({ label: '서식 Template', path: base + 'template', placeholder: '{v}' }));
      b.append(note(tab === 'day' ? '{v}=값 {m}=월 {y}=연도 {w}=요일 {wk}=주차 · \\n=줄바꿈 · 예) {m}.{v}  D{v}  [{v}]  —{v}—' : '{v}=값' + (tab === 'month' ? ' {y}=연도' : '') + ' · \\n=줄바꿈'));
      b.append(text({ label: '글자 사이 구분자', path: base + 'charSep', placeholder: '예: · 또는 공백' }));
      b.append(sel({ label: '대소문자', path: base + 'case', options: [['none', '원본'], ['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title']] }));
      b.append(note('가로·세로쓰기, 회전, 방향은 타이포그래피 패널에서 설정합니다.'));
      b.append(sub('표기 프리셋 저장'));
      const saved = (() => { try { return JSON.parse(localStorage.getItem('dateflow.notations') || '[]'); } catch (e) { return []; } })();
      const pick = h('select', null, h('option', { value: '' }, saved.length ? '저장된 표기 선택…' : '(없음)'), saved.map((x, i) => h('option', { value: i }, x.name)));
      b.append(h('div', { class: 'btns' }, pick,
        btn('불러오기', () => { const x = saved[+pick.value]; if (!x) return; s().notation = DF.State.merge(DF.Notation.defaults(), x.n); commit(); rebuild(); }, 'sm'),
        btn('현재 저장', () => { const n = prompt('표기 프리셋 이름', '내 표기 ' + (saved.length + 1)); if (!n) return; saved.push({ name: n, n: DF.State.clone(s().notation) }); localStorage.setItem('dateflow.notations', JSON.stringify(saved)); rebuild(); }, 'sm ghost'),
        btn('삭제', () => { if (pick.value === '') return; saved.splice(+pick.value, 1); localStorage.setItem('dateflow.notations', JSON.stringify(saved)); rebuild(); }, 'sm ghost')));
    }, { open: false });
  }

  /* layout thumbnails (dots) */
  let thumbCache = null;
  function layoutThumbs() {
    if (thumbCache) return thumbCache;
    thumbCache = {};
    const pg = DF.Calendar.build({ mode: 'month', year: 2027, month: 1, weekStart: 0, show: {}, holidays: [] }).pages[0];
    const els = pg.els.filter((e) => e.kind === 'day');
    DF.Layouts.list.forEach((L) => {
      try {
        const r = DF.Layouts.layoutPage({ id: L.id, params: {} }, pg, els, { W: 842, H: 1190, size: 40, data: { cellCols: 3 }, weekStart: 0, shapeText: (t) => DF.Fonts.shape(t, 'inter', {}) });
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const pts = [];
        r.pos.forEach((q) => { if (q.hide || q.x == null) return; pts.push(q); a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x); d = Math.max(d, q.y); });
        const w = Math.max(1, c - a), hh = Math.max(1, d - b), sc = Math.min(86 / w, 34 / hh);
        thumbCache[L.id] = `<svg viewBox="0 0 100 40">${pts.map((q) => `<circle cx="${(50 + (q.x - (a + c) / 2) * sc).toFixed(1)}" cy="${(20 + (q.y - (b + d) / 2) * sc).toFixed(1)}" r="${Math.max(0.6, Math.min(3.2, 1.3 * (q.scale || 1) * Math.sqrt((q.sx || 1) * (q.sy || 1)))).toFixed(2)}" fill="#111"/>`).join('')}</svg>`;
      } catch (e) { thumbCache[L.id] = '<svg viewBox="0 0 100 40"></svg>'; }
    });
    return thumbCache;
  }
  function setLayout(id) {
    const L = s().layout;
    if (L.id === id) return;
    L.memory = L.memory || {}; L.memory[L.id] = DF.State.clone(L.params);
    L.id = id; L.params = DF.State.clone(L.memory[id] || {});
    commit(); rebuild();
    if (DF.App.ui.autoFit) DF.App.fit();
  }
  function layoutSection() {
    const { h, chk } = U();
    return U().section('layout', '레이아웃 모드', 'Layout', (b) => {
      const th = layoutThumbs();
      DF.Layouts.FAMILIES.forEach(([fam, label]) => {
        b.append(U().sub(label));
        const g = h('div', { class: 'lgrid' });
        DF.Layouts.list.filter((L) => L.family === fam).forEach((L) => {
          const btn = h('button', { class: 'lbtn' + (s().layout.id === L.id ? ' on' : ''), title: L.name + ' · ' + L.en, onclick: () => setLayout(L.id), html: th[L.id] || '' });
          btn.append(h('span', null, L.name));
          g.append(btn);
        });
        b.append(g);
      });
      b.append(h('div', { style: { marginTop: '6px' } }, U().chk({ get: () => DF.App.ui.autoFit, set: (v) => { DF.App.ui.autoFit = v; localStorage.setItem('dateflow.autofit', v ? '1' : '0'); }, label: '레이아웃 변경 시 화면에 자동 맞춤' })));
      b.append(U().note('세부 변수는 우측 「레이아웃 변수」에서 조절합니다. 기본 배열 위에 효과를 레이어처럼 쌓을 수 있습니다.'));
    });
  }

  function presetThumb(state) {
    try {
      const sc = DF.Render.computeScene(state, { detail: 2 });
      return DF.Render.toSVG(sc, { screen: false, clip: false }).replace(/ width="[^"]*" height="[^"]*"/, '');
    } catch (e) { return ''; }
  }
  const thumbStore = new Map();
  function presetsSection() {
    const { h, btn, note } = U();
    return U().section('presets', '프리셋', 'Presets', (b) => {
      const user = DF.Presets.loadUser();
      const mk = (name, en, getState, acts, key) => {
        const card = h('div', { class: 'pcard', title: name });
        const tb = h('div', { class: 'th' });
        card.append(tb, h('div', { class: 'nm', onclick: () => DF.App.applyState(getState(), name + ' 적용') }, name, en ? h('small', null, en) : null));
        tb.addEventListener('click', () => DF.App.applyState(getState(), name + ' 적용'));
        if (acts) card.append(h('div', { class: 'acts' }, acts));
        const ck = key + '|' + JSON.stringify(s().data) + s().canvas.w + 'x' + s().canvas.h;
        if (thumbStore.has(ck)) tb.innerHTML = thumbStore.get(ck);
        else setTimeout(() => { const svg = presetThumb(getState()); thumbStore.set(ck, svg); tb.innerHTML = svg; tb.firstChild && tb.firstChild.setAttribute && tb.firstChild.setAttribute('preserveAspectRatio', 'xMidYMid meet'); }, 30 + Math.random() * 400);
        return card;
      };
      if (user.length) {
        b.append(U().sub('사용자 프리셋 (' + user.length + ')'));
        const g = h('div', { class: 'plist' });
        user.forEach((p, i) => {
          const save = () => DF.Presets.saveUser(user);
          g.append(mk(p.name, new Date(p.t || Date.now()).toLocaleDateString(), () => DF.Presets.applyDesign(s(), p.d), [
            h('button', { onclick: () => { const n = prompt('프리셋 이름', p.name); if (n) { p.name = n; save(); rebuild(); } } }, '이름'),
            h('button', { onclick: () => { user.splice(i + 1, 0, Object.assign(DF.State.clone(p), { name: p.name + ' 복제', t: Date.now() })); save(); rebuild(); } }, '복제'),
            h('button', { onclick: () => DF.Export.download(JSON.stringify({ app: 'Dateflow', presets: [p] }, null, 1), p.name.replace(/[^\w가-힣 .-]/g, '') + '.dateflow-preset.json', 'application/json') }, '저장'),
            h('button', { onclick: () => { if (confirm(p.name + ' 프리셋을 삭제할까요?')) { user.splice(i, 1); save(); rebuild(); } } }, '삭제'),
          ], 'u' + i + JSON.stringify(p.d).length));
        });
        b.append(g);
      }
      const imp = h('input', { type: 'file', accept: '.json', style: { display: 'none' }, onchange: async (e) => {
        try { const doc = JSON.parse(await e.target.files[0].text()); const ps = doc.presets || (doc.state ? [{ name: e.target.files[0].name, d: DF.Presets.designOf(DF.State.normalize(doc.state)) }] : []); ps.forEach((p) => user.push(Object.assign({ t: Date.now() }, p))); DF.Presets.saveUser(user); rebuild(); DF.App.toast(ps.length + '개 프리셋을 불러왔습니다.'); } catch (err) { DF.App.toast('프리셋 파일을 읽을 수 없습니다: ' + err.message, true); }
      } });
      b.append(h('div', { class: 'btns' },
        btn('현재 디자인 저장', () => { const n = prompt('프리셋 이름', '내 프리셋 ' + (user.length + 1)); if (!n) return; user.unshift({ name: n, t: Date.now(), d: DF.Presets.designOf(s()) }); DF.Presets.saveUser(user); rebuild(); }, 'sm primary'),
        btn('JSON 불러오기', () => imp.click(), 'sm ghost'),
        user.length ? btn('전체 내보내기', () => DF.Export.download(JSON.stringify({ app: 'Dateflow', presets: user }, null, 1), 'dateflow-presets.json', 'application/json'), 'sm ghost') : null, imp));
      if (DF.Compose) {
        b.append(U().sub('조형 문법 프리셋 (' + DF.Compose.GRAMMARS.length + ') — 값이 아닌 결정을 저장'));
        const g3 = h('div', { class: 'plist' });
        DF.Compose.GRAMMARS.forEach((g) => g3.append(mk(g.name, g.en, () => DF.Compose.grammarState(s(), g), [
          h('button', { title: g.note + ' — 이 문법으로 Explore에서 같은 계열 시안을 생성', onclick: () => { const X = DF.ExploreUI.X; X.opt.engine = 'grammar'; X.opt.fix = 'preset:' + g.id; X.items = []; try { localStorage.setItem('dateflow.exploreOpts', JSON.stringify(Object.assign({}, X.opt, { exp: X.exp, count: X.count }))); } catch (e) {} DF.App.setMode('explore'); } }, '계열 탐색'),
        ], g.id)));
        b.append(g3, note('조형 문법 프리셋은 의도·구조·주인공·예외 같은 결정만 고정합니다. 「계열 탐색」을 누르면 같은 문법 안에서 수치와 나머지 결정을 바꾼 시안들이 생성됩니다.'));
      }
      b.append(U().sub('기본 프리셋 (' + DF.Presets.BUILTIN.length + ')'));
      const g2 = h('div', { class: 'plist' });
      DF.Presets.BUILTIN.forEach((p) => g2.append(mk(p.name, p.en, () => DF.Presets.applyPatch(s(), p.patch()), null, p.id)));
      b.append(g2, note('프리셋 적용 후 모든 설정을 자유롭게 수정할 수 있습니다. 날짜 데이터와 캔버스 크기는 유지됩니다.'));
    });
  }

  function buildLeft(el) {
    el.innerHTML = '';
    el.append(dataSection(), daysSection(), notationSection(), layoutSection(), presetsSection());
  }

  /* =================== RIGHT =================== */
  function selectionSection() {
    const { h, num, btn, color, fontPicker, text, note, sub } = U();
    const sel = DF.Editor.selection;
    if (!sel.size) return null;
    return U().section('selection', '선택 오브젝트', 'Selection · ' + sel.size, (b) => {
      const ids = [...sel];
      const ov = s().overrides;
      const first = ov[ids[0]] || {};
      const auxSel = ids.filter((i) => i.startsWith('aux:'));
      const itemIds = ids.filter((i) => !i.startsWith('aux:'));
      const setAll = (k, v, isCommit) => { itemIds.forEach((id) => { ov[id] = ov[id] || {}; if (v === null || v === '' || v === undefined) delete ov[id][k]; else ov[id][k] = v; if (!Object.keys(ov[id]).length) delete ov[id]; }); St().emit('live'); if (isCommit) commit(); };
      const g = (k, d) => (first[k] != null ? first[k] : d);
      if (itemIds.length) {
        const sc = DF.App.scene; const it = sc && sc.items.find((x) => x.id === itemIds[0]);
        b.append(note(itemIds.length === 1 ? (it ? `${KL[it.kind] || it.kind} · ${it.el.date || it.id}${it.el.holName ? ' · ' + it.el.holName : ''}` : itemIds[0]) : itemIds.length + '개 선택됨 — 값은 모두에게 적용'));
        b.append(text({ label: '문자 수정', get: () => (itemIds.length === 1 ? g('text', '') : ''), set: (v, c) => setAll('text', v, c), placeholder: it ? it.text : '' }));
        b.append(num({ label: '이동 x', get: () => g('dx', 0), set: (v, c) => setAll('dx', v, c), min: -800, max: 800, step: 0.5, def: 0 }));
        b.append(num({ label: '이동 y', get: () => g('dy', 0), set: (v, c) => setAll('dy', v, c), min: -800, max: 800, step: 0.5, def: 0 }));
        b.append(num({ label: '회전 (추가)', get: () => g('rot', 0), set: (v, c) => setAll('rot', v, c), min: -360, max: 360, step: 0.5, def: 0 }));
        b.append(num({ label: '크기 배율', get: () => g('scale', 1), set: (v, c) => setAll('scale', v, c), min: 0.05, max: 8, step: 0.01, def: 1 }));
        b.append(num({ label: '장평 배율', get: () => g('sx', 1), set: (v, c) => setAll('sx', v, c), min: 0.05, max: 6, step: 0.01, def: 1 }));
        b.append(num({ label: '투명도 배율', get: () => g('op', 1), set: (v, c) => setAll('op', v, c), min: 0, max: 1, step: 0.01, def: 1 }));
        b.append(color({ label: '채우기', get: () => g('fill', ''), set: (v, c) => setAll('fill', v === 'none' ? null : v, c), allowNone: true, noneValue: '' }));
        b.append(color({ label: '외곽선', get: () => g('stroke', ''), set: (v, c) => setAll('stroke', v === 'none' ? null : v, c), allowNone: true, noneValue: '' }));
        b.append(num({ label: '외곽선 두께', get: () => g('strokeW', 0), set: (v, c) => setAll('strokeW', v || null, c), min: 0, max: 20, step: 0.05, def: 0 }));
        b.append(fontPicker({ label: '서체', get: () => g('font', ''), set: (v) => { setAll('font', v || null, true); rebuild(); }, allowInherit: true }));
        b.append(h('div', { class: 'btns' },
          btn(first.hidden ? '보이기' : '숨기기', () => { const v = !first.hidden; setAll('hidden', v || null, true); rebuild(); }, 'sm'),
          btn(first.locked ? '잠금 해제' : '잠금', () => { const v = !first.locked; setAll('locked', v || null, true); rebuild(); }, 'sm'),
          btn('강조 토글', () => { const D = s().data; itemIds.forEach((id) => { const m = /^d:(.+)$/.exec(id); if (!m) return; const i = D.highlight.indexOf(m[1]); if (i >= 0) D.highlight.splice(i, 1); else D.highlight.push(m[1]); }); commit(); live(); }, 'sm ghost'),
          btn('개별 수정 초기화', () => { itemIds.forEach((id) => delete ov[id]); commit(); rebuild(); }, 'sm ghost')));
        b.append(sub('관련 선택'), h('div', { class: 'btns' },
          btn('같은 요일', () => DF.Editor.selectRelated('weekday'), 'sm ghost'), btn('같은 주', () => DF.Editor.selectRelated('week'), 'sm ghost'), btn('같은 월', () => DF.Editor.selectRelated('month'), 'sm ghost'), btn('같은 종류', () => DF.Editor.selectRelated('kind'), 'sm ghost')));
        b.append(h('div', { class: 'btns' }, btn('선택을 그룹으로 저장', () => { const n = prompt('그룹 이름', '그룹 ' + (s().groups.length + 1)); if (!n) return; s().groups.push({ name: n, ids: itemIds.slice() }); commit(); rebuild(); }, 'sm ghost')));
      }
      if (auxSel.length) b.append(note('보조 그래픽 ' + auxSel.length + '개 선택 — 드래그로 이동, 속성은 「보조 그래픽」 패널에서 수정'));
      b.append(note('드래그: 이동 · Shift+클릭: 추가 선택 · 방향키: 1pt 이동 (Shift 10pt) · Delete: 숨기기 · Esc: 선택 해제'));
    });
  }

  function groupsBlock(b) {
    const { h, btn } = U();
    const G = s().groups || [];
    if (!G.length) return;
    b.append(U().sub('저장된 그룹'));
    G.forEach((g, i) => b.append(h('div', { class: 'btns' }, btn(g.name + ' (' + g.ids.length + ')', () => DF.Editor.select(g.ids), 'sm'), btn('×', () => { G.splice(i, 1); commit(); rebuild(); }, 'sm ghost icon'))));
  }

  function typographySection() {
    const { h, num, sel, chk, color, fontPicker, seg, sub, note, btn } = U();
    return U().section('type', '타이포그래피', 'Typography', (b) => {
      const tab = DF.App.ui.typeTab || 'day';
      const tabs = h('div', { class: 'tabsm' });
      [['day', '날짜'], ['weekday', '요일'], ['wdtag', '태그'], ['month', '월'], ['year', '연도'], ['week', '주차'], ['cats', '구분 스타일']].forEach(([k, l]) => tabs.append(h('button', { class: tab === k ? 'on' : '', onclick: () => { DF.App.ui.typeTab = k; rebuild(); } }, l)));
      b.append(tabs);
      if (tab === 'cats') {
        const C = s().cats;
        [['sat', '토요일'], ['sun', '일요일'], ['holiday', '공휴일'], ['other', '이전·다음 달'], ['hi', '강조 날짜']].forEach(([k, l]) => {
          b.append(sub(l), U().chk({ label: '사용', path: `cats.${k}.on` }));
          b.append(color({ label: '색상', path: `cats.${k}.fill`, allowNone: true, noneValue: '' }), num({ label: '크기 배율', path: `cats.${k}.scale`, min: 0.05, max: 6, step: 0.01, def: 1 }), num({ label: '투명도', path: `cats.${k}.opacity`, min: 0, max: 1, step: 0.01, def: 1 }), fontPicker({ label: '서체', path: `cats.${k}.font`, allowInherit: true }));
        });
        b.append(chk({ label: '요일 머리글에도 토·일 스타일 적용', path: 'cats.headers' }));
        return;
      }
      const P = 'type.' + tab + '.';
      const T = s().type[tab];
      b.append(fontPicker({ path: P + 'font', after: () => { DF.Fonts.ensure([T.font]).then(() => { rebuild(); }); } }));
      const fe = DF.Fonts.get(T.font);
      if (fe && fe.warning) b.append(note(fe.warning, true));
      if (fe && fe.font && fe.font.axes.length) {
        b.append(sub('가변 축 Variable Axes'));
        fe.font.axes.forEach((ax) => b.append(num({ label: ax.name + ' (' + ax.tag + ')', get: () => (T.axes && T.axes[ax.tag] != null ? T.axes[ax.tag] : ax.def), set: (v, c) => { T.axes = T.axes || {}; T.axes[ax.tag] = v; DF.Fonts.clearCache(); live(); if (c) commit(); }, min: ax.min, max: ax.max, step: (ax.max - ax.min) > 50 ? 1 : 0.1, def: ax.def })));
        b.append(note('가변 축은 실제 윤곽선(gvar)에 적용되어 벡터로 내보내집니다. (CFF2 가변 폰트는 미지원)'));
      }
      b.append(sub('크기 · 간격'));
      b.append(num({ label: '글자 크기 pt', path: P + 'size', min: 1, max: 400, step: 0.5, def: { day: 54, weekday: 18, wdtag: 8, month: 30, year: 30, week: 10 }[tab] }));
      b.append(num({ label: '굵기 (확장)', path: P + 'weight', min: -50, max: 200, step: 1, def: 0, title: '윤곽선 확장으로 굵기를 더합니다 (같은 색 외곽선). 가변 폰트는 wght 축 사용 권장' }));
      b.append(num({ label: '자간 /1000em', path: P + 'tracking', min: -500, max: 1500, step: 1, def: 0 }));
      b.append(num({ label: '행간', path: P + 'leading', min: 0, max: 4, step: 0.01, def: 1.15 }));
      b.append(num({ label: '장평 %', path: P + 'width', min: 5, max: 400, step: 1, def: 100 }));
      b.append(num({ label: '글자 높이 %', path: P + 'height', min: 5, max: 400, step: 1, def: 100 }));
      b.append(num({ label: '기울기 °', path: P + 'skew', min: -60, max: 60, step: 0.5, def: 0 }));
      b.append(num({ label: '회전 °', path: P + 'rotate', min: -360, max: 360, step: 0.5, def: 0 }));
      b.append(num({ label: '기준선 이동', path: P + 'baseline', min: -300, max: 300, step: 0.5, def: 0 }));
      b.append(sub('색 · 선'));
      b.append(color({ label: '채우기', path: P + 'fill', allowNone: true }), color({ label: '외곽선', path: P + 'stroke' }), num({ label: '외곽선 두께', path: P + 'strokeW', min: 0, max: 40, step: 0.05, def: 0 }), num({ label: '투명도', path: P + 'opacity', min: 0, max: 1, step: 0.01, def: 1 }));
      b.append(sel({ label: '혼합 Blend', path: P + 'blend', options: [['normal', '표준'], ['multiply', '곱하기 Multiply'], ['screen', '스크린'], ['difference', '차이 Difference'], ['exclusion', '제외'], ['overlay', '오버레이']] }));
      b.append(sub('정렬 · 방향'));
      b.append(seg({ label: '가로 정렬', path: P + 'align', options: [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']] }));
      b.append(seg({ label: '세로 기준', path: P + 'vAlign', options: [['top', '위'], ['middle', '중앙'], ['baseline', '기준선'], ['bottom', '아래']] }));
      b.append(seg({ label: '쓰기 방향', path: P + 'vertical', options: [[false, '가로쓰기'], [true, '세로쓰기']], after: () => {} }));
      b.append(note('자간을 음수로 하면 글자가 겹칩니다. 겹침·캔버스 밖으로 나감도 그대로 내보내집니다.'));
      b.append(h('div', { class: 'btns' }, btn('이 스타일을 모든 그룹에 복사', () => { ['day', 'weekday', 'wdtag', 'month', 'year', 'week'].forEach((k) => { if (k !== tab) { const t = s().type[k]; ['font', 'fill', 'stroke', 'strokeW', 'tracking', 'width', 'skew', 'blend', 'axes'].forEach((q) => { t[q] = DF.State.clone(T[q]); }); } }); commit(); live(); }, 'sm ghost')));
    });
  }

  function layoutParamsSection() {
    const { h, num, sel, text, btn, sub, note, chk } = U();
    return U().section('lparams', '레이아웃 변수', 'Layout Variables', (b) => {
      const L = s().layout; const def = DF.Layouts.byId[L.id];
      b.append(h('div', { class: 'note' }, def.name + ' · ' + def.en));
      def.params.forEach((q) => {
        const path = 'layout.params.' + q.k;
        if (q.type === 'select') b.append(sel({ label: q.label, get: () => (L.params[q.k] !== undefined ? L.params[q.k] : q.def), set: (v, c) => { L.params[q.k] = v; live(); if (c) commit(); }, options: q.options }));
        else if (q.type === 'text') b.append(text({ label: q.label, get: () => (L.params[q.k] !== undefined ? L.params[q.k] : q.def), set: (v, c) => { L.params[q.k] = v; live(); if (c) commit(); } }));
        else b.append(num(Object.assign({ path }, q, { get: () => (L.params[q.k] !== undefined ? L.params[q.k] : q.def) })));
      });
      if (def.drawable) {
        b.append(h('div', { class: 'btns' }, U().btn(DF.Editor.tool === 'pen' ? '그리기 종료' : '패스 그리기 (P)', () => DF.Editor.setTool(DF.Editor.tool === 'pen' ? 'select' : 'pen'), DF.Editor.tool === 'pen' ? 'sm on' : 'sm primary'), btn('패스 초기화', () => { delete L.params.points; commit(); live(); }, 'sm ghost')));
        b.append(note('캔버스 위에서 드래그하여 자유 곡선을 그리면 날짜가 그 경로를 따라 배치됩니다.'));
      }
      if (def.handles) b.append(note('캔버스 위의 파란 핸들(P0–P3)을 드래그해 곡선을 직접 편집할 수 있습니다.'));
      if (def.svgUpload) {
        const up = h('input', { type: 'file', accept: '.svg,image/svg+xml', style: { display: 'none' }, onchange: async (e) => { try { const r = DF.Aux.parseSVGFile(await e.target.files[0].text()); if (!r.firstPath) throw new Error('path 요소가 없습니다'); L.params.d = r.firstPath; if (L.id === 'silhouette') L.params.shape = 'svg'; commit(); rebuild(); DF.App.toast('SVG 패스를 불러왔습니다.'); } catch (err) { DF.App.toast('SVG 오류: ' + err.message, true); } } });
        b.append(h('div', { class: 'btns' }, btn('SVG 파일 업로드', () => up.click(), 'sm primary'), up), note(L.id === 'silhouette' ? '형태를 「SVG 업로드」로 두면 업로드한 SVG의 path 윤곽 내부를 날짜로 채웁니다.' : 'SVG 파일 안의 path 경로를 따라 날짜를 배치합니다.'));
      }
      b.append(sub('머리글 위치 Header'));
      const H = 'layout.header.';
      b.append(num({ label: '월 x', path: H + 'monthDX', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '월 y', path: H + 'monthDY', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '월 회전', path: H + 'monthRot', min: -360, max: 360, step: 0.5, def: 0 }));
      b.append(num({ label: '연도 x', path: H + 'yearDX', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '연도 y', path: H + 'yearDY', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '연도 회전', path: H + 'yearRot', min: -360, max: 360, step: 0.5, def: 0 }));
      b.append(num({ label: '요일 머리글 x', path: H + 'wdDX', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '요일 머리글 y', path: H + 'wdDY', min: -1000, max: 1000, step: 0.5, def: 0 }));
      b.append(num({ label: '주차 x', path: H + 'wkDX', min: -1000, max: 1000, step: 0.5, def: 0 }), num({ label: '주차 y', path: H + 'wkDY', min: -1000, max: 1000, step: 0.5, def: 0 }));
      b.append(num({ label: '요일 태그 x', path: H + 'tagDX', min: -400, max: 400, step: 0.5, def: 0 }), num({ label: '요일 태그 y', path: H + 'tagDY', min: -400, max: 400, step: 0.5, def: 0 }), num({ label: '요일 태그 회전', path: H + 'tagRot', min: -360, max: 360, step: 0.5, def: 0 }), U().chk({ label: '태그가 날짜 크기를 따름', path: H + 'tagFollow', numeric: true }));
      b.append(sub('전체 그래픽 Transform'));
      const G = 'layout.global.';
      b.append(num({ label: '위치 x', path: G + 'x', min: -2000, max: 2000, step: 0.5, def: 0 }), num({ label: '위치 y', path: G + 'y', min: -2000, max: 2000, step: 0.5, def: 0 }), num({ label: '크기', path: G + 'scale', min: 0.02, max: 8, step: 0.001, def: 1 }), num({ label: '회전', path: G + 'rot', min: -360, max: 360, step: 0.5, def: 0 }));
      b.append(num({ label: '랜덤 시드 Seed', path: 'seed', min: 0, max: 9999, step: 1, def: 7 }));
      b.append(h('div', { class: 'btns stretch' }, btn('화면에 맞춤 Fit', () => DF.App.fit(), 'sm primary'), btn('중앙 정렬', () => DF.App.fit(null, true), 'sm'), btn('위치 초기화', () => { s().layout.global = { x: 0, y: 0, scale: 1, rot: 0 }; commit(); rebuild(); }, 'sm ghost')));
      b.append(h('div', { class: 'btns stretch' }, btn('레이아웃 변수 초기화', () => { L.params = {}; commit(); rebuild(); }, 'sm ghost')));
    });
  }

  function effectCard(e, i) {
    const { h, num, sel, chk, color, btn, sub, note, seg } = U();
    const d = DF.Effects.byId[e.type];
    const E = s().effects;
    const card = h('div', { class: 'card' + (e.open ? ' open' : '') + (e.on ? '' : ' off') });
    const on = h('input', { type: 'checkbox', title: '활성화', onclick: (ev) => ev.stopPropagation(), onchange: (ev) => { e.on = ev.target.checked; commit(); rebuild(); } }); on.checked = e.on;
    const catLabel = d.cat === 'attr' ? '속성' : d.cat === 'field' ? (e.mode === 'outline' ? '윤곽선' : '위치') : '윤곽선';
    const head = h('div', { class: 'ch', onclick: () => { e.open = !e.open; card.classList.toggle('open'); St().autosave(); } }, on, h('span', { class: 't' }, (i + 1) + '. ' + d.name), h('span', { class: 'badge' + (d.cat !== 'attr' && (d.cat === 'glyph' || e.mode === 'outline') ? ' g' : '') }, catLabel),
      btn('▲', (ev) => { ev.stopPropagation(); if (i > 0) { [E[i - 1], E[i]] = [E[i], E[i - 1]]; commit(); rebuild(); } }, 'sm icon ghost', '순서 위로'),
      btn('▼', (ev) => { ev.stopPropagation(); if (i < E.length - 1) { [E[i + 1], E[i]] = [E[i], E[i + 1]]; commit(); rebuild(); } }, 'sm icon ghost', '순서 아래로'),
      btn('↺', (ev) => { ev.stopPropagation(); const n = DF.Effects.create(e.type); n.uid = e.uid; n.open = true; E[i] = n; commit(); rebuild(); }, 'sm icon ghost', '이 효과 초기화'),
      btn('⧉', (ev) => { ev.stopPropagation(); const n = DF.State.clone(e); n.uid = 'e' + Date.now().toString(36); E.splice(i + 1, 0, n); commit(); rebuild(); }, 'sm icon ghost', '복제'),
      btn('×', (ev) => { ev.stopPropagation(); E.splice(i, 1); commit(); rebuild(); }, 'sm icon ghost', '삭제'));
    const body = h('div', { class: 'cb' });
    const P = `effects.${i}.`;
    body.append(num({ label: '강도 Amount', path: P + 'amount', min: 0, max: 2, step: 0.01, def: 1 }));
    if (d.cat === 'field') {
      body.append(seg({ label: '적용 방식', path: P + 'mode', options: [['position', '위치만 이동'], ['outline', '윤곽선 변형']], after: rebuild }));
      if (e.mode === 'position') body.append(h('div', { class: 'chks' }, chk({ label: '확대율 반영', get: () => (e.follow || {}).scale, set: (v, c) => { e.follow = e.follow || {}; e.follow.scale = v ? 1 : 0; live(); if (c) commit(); } }), chk({ label: '방향 반영', get: () => (e.follow || {}).rot, set: (v, c) => { e.follow = e.follow || {}; e.follow.rot = v ? 1 : 0; live(); if (c) commit(); } })));
    }
    (d.params || []).forEach((q) => {
      const path = P + 'p.' + q.k;
      if (q.type === 'select') body.append(sel({ label: q.label, path, options: q.options }));
      else body.append(num(Object.assign({}, q, { path, get: () => (e.p[q.k] !== undefined ? e.p[q.k] : q.def) })));
    });
    body.append(sub(d.cat === 'attr' && !d.intensity ? '변화 Gradient' : '강도 변화 Modulation'));
    if (d.color) body.append(color({ label: '시작 색', path: P + 'from' }), color({ label: '끝 색', path: P + 'to' }));
    else if (d.cat === 'attr' && !d.intensity) {
      const r = d.range || [-100, 100, 1];
      body.append(num({ label: '시작값 ' + (d.unit || ''), path: P + 'from', min: r[0], max: r[1], step: r[2], def: d.fromDef }), num({ label: '끝값 ' + (d.unit || ''), path: P + 'to', min: r[0], max: r[1], step: r[2], def: d.toDef }));
    } else body.append(num({ label: '시작 배율', path: P + 'from', min: -3, max: 3, step: 0.01, def: 1 }), num({ label: '끝 배율', path: P + 'to', min: -3, max: 3, step: 0.01, def: 1 }));
    body.append(sel({ label: '적용 기준 Driver', path: P + 'driver', options: DF.Effects.DRIVERS, after: rebuild }));
    if (e.driver === 'dist' || e.driver === 'angle') body.append(num({ label: '기준점 x (0–1)', get: () => (e.dcx == null ? 0.5 : e.dcx), set: (v, c) => { e.dcx = v; live(); if (c) commit(); }, min: -1, max: 2, step: 0.01, def: 0.5 }), num({ label: '기준점 y (0–1)', get: () => (e.dcy == null ? 0.5 : e.dcy), set: (v, c) => { e.dcy = v; live(); if (c) commit(); }, min: -1, max: 2, step: 0.01, def: 0.5 }));
    if (e.driver === 'random') body.append(num({ label: '무작위 시드', path: P + 'seed', min: 0, max: 9999, step: 1, def: 0 }));
    if (e.driver !== 'const') {
      body.append(sel({ label: '변화 방식 Curve', path: P + 'curve.type', options: DF.Effects.CURVES, after: rebuild }));
      const ct = e.curve.type;
      if (ct === 'exp' || ct === 'log') body.append(num({ label: '곡률 k', path: P + 'curve.k', min: -20, max: 20, step: 0.01, def: 3 }));
      if (ct === 'sin' || ct === 'cos' || ct === 'pingpong') body.append(num({ label: '주파수', path: P + 'curve.freq', min: 0, max: 40, step: 0.01, def: 1 }));
      if (ct === 'sin' || ct === 'cos') body.append(num({ label: '위상 °', path: P + 'curve.phase', min: -360, max: 360, step: 1, def: 0 }));
      if (ct === 'step') body.append(num({ label: '단계 수', path: P + 'curve.steps', min: 2, max: 60, step: 1, def: 4 }));
      if (ct === 'custom') body.append(U().curveEditor(() => e.curve.pts, (pts, c) => { e.curve.pts = pts.map((p) => [+p[0].toFixed(4), +p[1].toFixed(4)]); live(); if (c) commit(); }));
      body.append(chk({ label: '방향 반전', path: P + 'curve.invert' }));
    }
    body.append(sub('적용 범위 Scope'));
    const kinds = h('div', { class: 'chks' });
    ['day', 'weekday', 'month', 'year', 'week'].forEach((k) => kinds.append(chk({ label: KL[k].split(' ')[0], get: () => e.scope.kinds.indexOf(k) >= 0, set: (v, c) => { const a = new Set(e.scope.kinds); if (v) a.add(k); else a.delete(k); e.scope.kinds = [...a]; live(); if (c) commit(); } })));
    body.append(kinds, sel({ label: '대상', path: P + 'scope.cat', options: DF.Effects.SCOPE_CATS }));
    body.append(num({ label: '구간 시작 (순서 %)', path: P + 'scope.min', min: 0, max: 1, step: 0.01, def: 0 }), num({ label: '구간 끝 (순서 %)', path: P + 'scope.max', min: 0, max: 1, step: 0.01, def: 1 }));
    card.append(head, body);
    return card;
  }
  function effectsSection() {
    const { h, btn, note } = U();
    return U().section('effects', '변형 효과', 'Effects Stack', (b) => {
      const add = h('select', null, h('option', { value: '' }, '+ 효과 추가…'),
        DF.Effects.CATS.map(([cat, label]) => h('optgroup', { label }, DF.Effects.list.filter((d) => d.cat === cat).map((d) => h('option', { value: d.id }, d.name)))));
      add.addEventListener('change', () => { if (!add.value) return; const e = DF.Effects.create(add.value); s().effects.push(e); commit(); rebuild(); });
      b.append(h('div', { class: 'btns' }, add, btn('전체 초기화', () => { if (s().effects.length && confirm('모든 효과를 삭제할까요?')) { s().effects = []; commit(); rebuild(); } }, 'sm ghost')));
      if (!s().effects.length) b.append(note('효과가 없습니다. 위 목록에서 추가하세요. 효과는 위에서 아래 순서로 적용되며, 순서를 바꾸면 결과가 달라집니다.'));
      s().effects.forEach((e, i) => { if (DF.Effects.byId[e.type]) b.append(effectCard(e, i)); });
      if (s().effects.length) b.append(note('「윤곽선」 배지: 글자의 실제 벡터 윤곽선을 변형합니다. 「위치」: 글자 위치·크기만 바뀝니다.'));
    });
  }

  function auxSection() {
    const { h, num, sel, chk, color, text, btn, note, fontPicker } = U();
    return U().section('aux', '보조 그래픽', 'Graphics', (b) => {
      const A = s().aux;
      const add = h('select', null, h('option', { value: '' }, '+ 그래픽 추가…'),
        h('optgroup', { label: '자유 도형' }, Object.entries(DF.Aux.TYPES).filter(([, d]) => d.free).map(([k, d]) => h('option', { value: k }, d.name))),
        h('optgroup', { label: '데이터 연동 (날짜 위치를 따라감)' }, Object.entries(DF.Aux.TYPES).filter(([, d]) => d.bound).map(([k, d]) => h('option', { value: k }, d.name))));
      add.addEventListener('change', () => { if (!add.value) return; A.push(DF.Aux.create(add.value, s())); commit(); rebuild(); });
      b.append(h('div', { class: 'btns' }, add));
      if (!A.length) b.append(note('선, 원, 눈금, 연결선, 테두리, 텍스트, SVG를 추가할 수 있습니다. 데이터 연동 그래픽은 레이아웃이 바뀌어도 날짜를 따라갑니다.'));
      A.forEach((a, i) => {
        const d = DF.Aux.TYPES[a.type]; if (!d) return;
        const card = h('div', { class: 'card' + (a.open ? ' open' : '') + (a.on ? '' : ' off') });
        const on = h('input', { type: 'checkbox', onclick: (ev) => ev.stopPropagation(), onchange: (ev) => { a.on = ev.target.checked; commit(); rebuild(); } }); on.checked = a.on;
        card.append(h('div', { class: 'ch', onclick: () => { a.open = !a.open; card.classList.toggle('open'); } }, on, h('span', { class: 't' }, d.name), h('span', { class: 'badge' }, a.front ? '앞' : '뒤'),
          btn('⧉', (ev) => { ev.stopPropagation(); const n = DF.State.clone(a); n.uid = 'a' + Date.now().toString(36); A.splice(i + 1, 0, n); commit(); rebuild(); }, 'sm icon ghost', '복제'),
          btn('×', (ev) => { ev.stopPropagation(); A.splice(i, 1); commit(); rebuild(); }, 'sm icon ghost', '삭제')));
        const body = h('div', { class: 'cb' });
        const P = `aux.${i}.`;
        d.params.forEach((q) => {
          if (q.type === 'select') body.append(sel({ label: q.label, path: P + 'p.' + q.k, options: q.options }));
          else if (q.type === 'text') body.append(text({ label: q.label, path: P + 'p.' + q.k }));
          else if (q.type === 'font') body.append(fontPicker({ label: q.label, path: P + 'p.' + q.k }));
          else body.append(num(Object.assign({}, q, { path: P + 'p.' + q.k, get: () => (a.p[q.k] !== undefined ? a.p[q.k] : q.def) })));
        });
        if (a.type === 'svg') {
          const up = h('input', { type: 'file', accept: '.svg,image/svg+xml', style: { display: 'none' }, onchange: async (e) => { try { a.svg = DF.Aux.parseSVGFile(await e.target.files[0].text()); commit(); rebuild(); } catch (err) { DF.App.toast('SVG 오류: ' + err.message, true); } } });
          body.append(h('div', { class: 'btns' }, btn(a.svg ? 'SVG 교체' : 'SVG 업로드', () => up.click(), 'sm primary'), up));
        }
        body.append(color({ label: a.type === 'text' ? '글자 색' : '선 색', path: P + (a.type === 'text' ? 'fill' : 'stroke'), allowNone: a.type !== 'text' }));
        if (a.type !== 'text') body.append(color({ label: '면 색', path: P + 'fill', allowNone: true }), num({ label: '선 두께', path: P + 'sw', min: 0, max: 60, step: 0.05, def: 1 }), text({ label: '점선 패턴', path: P + 'dash', placeholder: '예: 4 2' }));
        body.append(num({ label: '투명도', path: P + 'op', min: 0, max: 1, step: 0.01, def: 1 }), chk({ label: '문자 위(앞)에 배치', path: P + 'front' }), chk({ label: '잠금 (캔버스에서 드래그 불가)', path: P + 'locked' }));
        card.append(body); b.append(card);
      });
    }, { open: false });
  }

  function layersSection() {
    const { h, btn, note } = U();
    return U().section('layers', '레이어', 'Layers', (b) => {
      const order = s().layerOrder; const Ly = s().layers;
      order.slice().reverse().forEach((l) => {
        const lp = Ly[l]; const i = order.indexOf(l);
        const op = h('input', { type: 'number', min: 0, max: 1, step: 0.05, value: lp.opacity, title: '레이어 투명도', onchange: (e) => { lp.opacity = Math.max(0, Math.min(1, +e.target.value)); commit(); live(); }, onkeydown: (e) => e.stopPropagation() });
        b.append(h('div', { class: 'layer' },
          h('button', { class: 'ico' + (lp.visible ? '' : ' off'), title: lp.visible ? '숨기기' : '보이기', onclick: () => { lp.visible = !lp.visible; commit(); rebuild(); } }, lp.visible ? '●' : '○'),
          h('button', { class: 'ico' + (lp.locked ? '' : ' off'), title: lp.locked ? '잠금 해제' : '잠금', onclick: () => { lp.locked = !lp.locked; commit(); rebuild(); } }, lp.locked ? '■' : '□'),
          h('span', { class: 'nm', title: DF.State.LAYER_LABEL[l] }, DF.State.LAYER_LABEL[l]), op,
          h('button', { class: 'ico', title: '위로', onclick: () => { if (i < order.length - 1) { [order[i], order[i + 1]] = [order[i + 1], order[i]]; commit(); rebuild(); } } }, '▲'),
          h('button', { class: 'ico', title: '아래로', onclick: () => { if (i > 0) { [order[i], order[i - 1]] = [order[i - 1], order[i]]; commit(); rebuild(); } } }, '▼'),
          h('button', { class: 'ico', title: '이 레이어만 SVG로 내보내기', onclick: () => DF.App.exportLayer(l) }, '↓')));
      });
      b.append(h('div', { class: 'btns' }, btn('날짜만 보이기', () => { order.forEach((l) => { Ly[l].visible = l === 'day' || l === 'background'; }); commit(); rebuild(); }, 'sm ghost'), btn('모두 보이기', () => { order.forEach((l) => { Ly[l].visible = true; }); commit(); rebuild(); }, 'sm ghost')));
      groupsBlock(b);
      b.append(note('● 표시 · ■ 잠금 · ↓ 레이어 단독 SVG 저장'));
    }, { open: false });
  }

  const PAPERS = { A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], 'B3 (JIS)': [364, 515], 'B4 (JIS)': [257, 364], 'B5 (JIS)': [182, 257], 'B4 (ISO)': [250, 353], 'B5 (ISO)': [176, 250], Letter: [215.9, 279.4], Tabloid: [279.4, 431.8], '50×70 cm': [500, 700], '18×24 in': [457.2, 609.6], '정방형 300': [300, 300], '인스타 4:5 (1080px)': [285.75, 357.19], '스크린 16:9 (1920px)': [508, 285.75] };
  const mm2pt = (v) => (v / 25.4) * 72;
  function canvasSection() {
    const { h, num, sel, chk, color, seg, btn, sub, note } = U();
    return U().section('canvas', '캔버스', 'Canvas', (b) => {
      const C = s().canvas;
      const k = { mm: 72 / 25.4, cm: 72 / 2.54, in: 72, px: 72 / 96, pt: 1 }[C.unit] || 1;
      b.append(sel({ label: '규격 Paper', get: () => C.paper || '', set: (v, c) => { if (!PAPERS[v]) return; let [w, hh] = PAPERS[v]; if (C.orient === 'landscape' && w < hh) [w, hh] = [hh, w]; C.paper = v; C.w = +mm2pt(w).toFixed(2); C.h = +mm2pt(hh).toFixed(2); commit(); rebuild(); DF.App.fitView(); }, options: [['', '사용자 지정']].concat(Object.keys(PAPERS).map((p) => [p, p])) }));
      b.append(seg({ label: '방향', get: () => (C.w > C.h ? 'landscape' : C.w < C.h ? 'portrait' : 'square'), set: (v) => { if ((v === 'landscape' && C.w < C.h) || (v === 'portrait' && C.w > C.h)) { [C.w, C.h] = [C.h, C.w]; } if (v === 'square') C.h = C.w; C.orient = v; commit(); rebuild(); DF.App.fitView(); }, options: [['portrait', '세로형'], ['landscape', '가로형'], ['square', '정방형']] }));
      b.append(sel({ label: '단위 Unit', path: 'canvas.unit', options: [['mm', 'mm'], ['cm', 'cm'], ['in', 'inch'], ['px', 'px (96dpi)'], ['pt', 'pt']], after: rebuild }));
      const dims = h('div', { class: 'row', style: { gridTemplateColumns: '92px 1fr 1fr' } }, h('label', null, '가로 × 세로'),
        h('input', { type: 'number', step: 0.1, value: +(C.w / k).toFixed(2), onchange: (e) => { C.w = Math.max(10, +e.target.value * k); C.paper = ''; commit(); rebuild(); DF.App.fitView(); }, onkeydown: (e) => e.stopPropagation() }),
        h('input', { type: 'number', step: 0.1, value: +(C.h / k).toFixed(2), onchange: (e) => { C.h = Math.max(10, +e.target.value * k); C.paper = ''; commit(); rebuild(); DF.App.fitView(); }, onkeydown: (e) => e.stopPropagation() }));
      b.append(dims);
      const ratio = h('input', { type: 'text', placeholder: '비율 예: 2:3, 1:1.414', onchange: (e) => { const m = /^\s*([\d.]+)\s*[:x×\/]\s*([\d.]+)\s*$/.exec(e.target.value); if (!m) return; C.h = +(C.w * (+m[2] / +m[1])).toFixed(2); C.paper = ''; commit(); rebuild(); DF.App.fitView(); }, onkeydown: (e) => e.stopPropagation() });
      b.append(h('div', { class: 'row two' }, h('label', null, '사용자 비율'), ratio));
      b.append(color({ label: '배경색', path: 'canvas.bg' }), chk({ label: '투명 배경', path: 'canvas.transparent' }));
      b.append(sub('보기 View'));
      b.append(h('div', { class: 'chks' }, chk({ label: '캔버스 밖 오브젝트 표시', path: 'canvas.showOutside' }), chk({ label: '그리드', path: 'canvas.guides.grid' }), chk({ label: '중심선', path: 'canvas.guides.center' }), chk({ label: '여백 가이드', path: 'canvas.guides.margin' })));
      b.append(num({ label: '그리드 간격 pt', path: 'canvas.guides.spacing', min: 2, max: 400, step: 0.5, def: 28.35 }), num({ label: '여백 pt', path: 'canvas.guides.marginSize', min: 0, max: 600, step: 0.5, def: 42.5 }));
      b.append(sub('렌더링 Render'));
      b.append(seg({ label: '문자 렌더', path: 'render.mode', options: [['outline', '벡터 윤곽선'], ['text', '텍스트']] }), num({ label: '왜곡 정밀도', path: 'render.detail', min: 1, max: 24, step: 1, def: 8, title: '비선형 왜곡 시 곡선 분할 수 (높을수록 정밀, 느림)' }));
      b.append(note('「텍스트」 렌더는 브라우저 글꼴로 표시되며 글리프 왜곡이 적용되지 않습니다. 내보내기 형식과는 별개입니다.'));
    }, { open: false });
  }

  function buildRight(el) {
    el.innerHTML = '';
    const sel = selectionSection();
    if (sel) el.append(sel);
    el.append(typographySection(), layoutParamsSection(), effectsSection(), auxSection(), layersSection(), canvasSection());
  }

  DF.Panels = { buildLeft, buildRight, setLayout, PAPERS, layoutThumbs };
})();
