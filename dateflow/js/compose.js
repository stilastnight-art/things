/* Dateflow — compose.js : 조형 문법 엔진 (Composition Grammar)
 *
 * 무작위 생성의 단위를 "파라미터 값"에서 "조형 결정"으로 올린다.
 *   의도(intent) → 브리프(brief: 조형 결정 묶음) → 실현(realize: 기존 레이아웃·효과·타이포 파라미터)
 *
 * - 결정(decision)은 브리프 시드(dseed)로, 수치(number)는 수치 시드(nseed)로 뽑는다.
 *   → 같은 브리프 + 다른 수치 시드 = "같은 문법, 다른 수치" 변형
 * - 간격·크기는 모두 글자 크기(S) 단위로 정해지고, 크기는 모듈러 스케일 단계로만 존재한다.
 * - 효과는 예산(budget) 안에서만 쓰고, 예외(규칙의 파괴)는 개수와 차원이 제한된다.
 * - 화면 배치(본문 영역·제목 영역·여백)는 실제로 계산된 장면의 경계 상자를 기준으로 정한다.
 * - 생성 결과는 의도별 목표 범위로 채점해 Explore에서 선별한다.
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const I = () => DF.Explore._;
  const pickW = (r, arr) => { const list = arr.filter((a) => a[1] > 0); const tot = list.reduce((s, a) => s + a[1], 0); let x = r() * tot; for (const a of list) { x -= a[1]; if (x <= 0) return a[0]; } return list.length ? list[0][0] : arr[0][0]; };
  const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const U = (r) => { const s = Math.sin((Math.PI / 2) * r()); return s * s; }; // arcsine (U-shaped): 극단값 선호
  const mid = (r) => (r() + r() + r()) / 3; // 가운데 몰림
  const rngOf = (seed, tag) => DF.Rand.rng('cmp:' + seed + ':' + tag);
  const q = (v, st) => Math.round(v / st) * st;

  /* ------------------------------------------------------------------ */
  /*  어휘                                                               */
  /* ------------------------------------------------------------------ */
  const RATIOS = [[1.25, '장3도 1.25'], [1.333, '완전4도 1.333'], [1.5, '완전5도 1.5'], [1.618, '황금비 1.618'], [2, '옥타브 2'], [2.5, '장10도 2.5'], [3, '1:3']];
  const FONTSETS = {
    grotesk: ['inter', 'roboto-var'], heavy: ['inter-black', 'archivo-black'], condensed: ['anton'], thin: ['inter-thin'],
    serif: ['lm-roman'], italic: ['crimson-italic'], mono: ['anonymous-pro'],
  };
  const PAGE_NAME = { center: '중앙', 'stack-top': '상단 정렬', 'stack-bottom': '하단 정렬', side: '측면 분할', corner: '구석 배치', overlay: '겹침', bleed: '재단선 넘김', band: '띠 배치' };
  const HERO_NAME = { month: '월 주인공', year: '연도 주인공', day: '날짜 이탈', none: '본문 중심' };
  const EXC_TARGET = { sun: '일요일', weekend: '주말', holiday: '공휴일', offday: '휴일', hi: '강조일' };
  const EXC_DIM = { scale: '크기', drop: '낙차', rotate: '회전', color: '색', font: '서체', width: '장평', fade: '반전 흐림' };
  const KNOB_NAME = { contrast: '대비', space: '여백', density: '밀도', exc: '예외', tension: '긴장' };

  /* 의도: 무엇을 고정하고, 무엇을 극단으로 밀고, 무엇을 금지하는가 */
  const INTENTS = [
    { id: 'tension', name: '긴장', en: 'Tension', note: '맞닿기 직전의 간격, 가장자리로 쏠린 무게, 재단선을 넘는 덩어리',
      layouts: [['grid', 4], ['stair', 3], ['diagonal', 2], ['unequal', 2], ['cascade', 3], ['continuous', 2], ['perspective', 2], ['zigzag', 1], ['fan', 1]],
      pages: [['bleed', 4], ['corner', 2], ['stack-bottom', 3], ['side', 2], ['overlay', 2]],
      heroes: [['month', 3], ['day', 4], ['year', 1], ['none', 1]],
      knobs: { contrast: [0.5, 1], space: [0.15, 0.6], density: [0.45, 0.8], exc: [0.3, 0.8], tension: [0.7, 1] }, lead: ['tension', 'contrast'],
      fonts: [[['heavy', 'heavy'], 4], [['condensed', 'condensed'], 3], [['heavy', 'grotesk'], 2], [['condensed', 'heavy'], 2]],
      budget: [1, 3], gestures: [['mapScale', 3], ['mapWidth', 2], ['mapBaseline', 2], ['perspFx', 1], ['glyphStretch', 2], ['glyphKeystone', 1], ['fieldPinch', 1]],
      excDims: [['drop', 4], ['scale', 3], ['rotate', 2], ['width', 2], ['color', 1]],
      palette: [['light', 5], ['accent', 3], ['dark', 2], ['color', 1]], aux: 0.1,
      wd: [['en-1', 3], ['en-upper', 2], ['en-1-lower', 2], ['ko-1', 1]], dayN: [['num', 6], ['num2', 2]],
      show: { weekday: 0.55, week: 0.05, wdtag: 0.15 },
      target: { white: [0.3, 0.8], overlap: [0, 0.3], outside: [0, 0.3], contrast: 0.55, offset: [0.1, 0.7] } },
    { id: 'order', name: '질서', en: 'Order', note: '엄격한 그리드와 정확한 간격, 정렬 축의 공유, 효과 최소화',
      layouts: [['grid', 6], ['vertical', 3], ['continuous', 2], ['ruler', 2], ['zigzag', 1], ['planner', 2]],
      pages: [['stack-bottom', 3], ['stack-top', 2], ['center', 3], ['side', 2], ['band', 1]],
      heroes: [['none', 4], ['month', 3], ['year', 1]],
      knobs: { contrast: [0.15, 0.6], space: [0.2, 0.6], density: [0.05, 0.35], exc: [0, 0.3], tension: [0, 0.2] }, lead: ['space'],
      fonts: [[['grotesk', 'grotesk'], 5], [['mono', 'mono'], 2], [['grotesk', 'heavy'], 2], [['thin', 'grotesk'], 1], [['serif', 'serif'], 1]],
      budget: [0, 1], gestures: [['mapOpacity', 2], ['mapScale', 1]],
      excDims: [['color', 5], ['font', 2], ['scale', 1]],
      palette: [['light', 7], ['accent', 2], ['dark', 1]], aux: 0.55, auxPool: [['groupBox', 3], ['hline', 3], ['itemBox', 1]],
      wd: [['en-upper', 3], ['en-abbr', 2], ['ko-1', 2], ['en-1', 2], ['hanja', 1]], dayN: [['num', 4], ['num2', 4]],
      show: { weekday: 0.95, week: 0.35, wdtag: 0.03 },
      target: { white: [0.35, 0.75], overlap: [0, 0.02], outside: [0, 0.01], contrast: 0.2, offset: [0, 0.45] } },
    { id: 'density', name: '밀도', en: 'Density', note: '빽빽한 덩어리와 비어 있는 영역의 강한 대비',
      layouts: [['dense', 5], ['grid', 2], ['silhouette', 3], ['cluster', 2], ['unequal', 2], ['continuous', 2]],
      pages: [['corner', 3], ['stack-bottom', 3], ['side', 2], ['bleed', 2], ['band', 1]],
      heroes: [['none', 3], ['month', 3], ['year', 1]],
      knobs: { contrast: [0.2, 0.7], space: [0.35, 0.8], density: [0.7, 1], exc: [0.1, 0.4], tension: [0.3, 0.7] }, lead: ['density', 'space'],
      fonts: [[['heavy', 'heavy'], 4], [['condensed', 'condensed'], 3], [['condensed', 'grotesk'], 1]],
      budget: [1, 3], gestures: [['mapOpacity', 3], ['mapScale', 2], ['jitter', 2], ['glyphStretch', 1]],
      excDims: [['color', 4], ['fade', 2], ['scale', 1]],
      palette: [['light', 4], ['dark', 3], ['color', 2], ['accent', 1]], aux: 0,
      wd: [['en-1', 3], ['en-upper', 1]], dayN: [['num', 6], ['num2', 2]],
      show: { weekday: 0.35, week: 0, wdtag: 0 },
      target: { white: [0.35, 0.8], overlap: [0.15, 1], outside: [0, 0.2], contrast: 0.7, offset: [0.15, 0.8] } },
    { id: 'rhythm', name: '리듬', en: 'Rhythm', note: '요일·주차·날짜가 만드는 주기를 크기·굵기·위치의 박자로 번역',
      layouts: [['grid', 4], ['wave', 3], ['stair', 2], ['zigzag', 2], ['continuous', 3], ['radial', 2], ['concentric', 2], ['spiral', 1], ['ruler', 1]],
      pages: [['stack-bottom', 3], ['center', 2], ['side', 2], ['band', 2], ['stack-top', 1]],
      heroes: [['none', 4], ['month', 3], ['year', 1]],
      knobs: { contrast: [0.35, 0.85], space: [0.2, 0.55], density: [0.2, 0.6], exc: [0.05, 0.35], tension: [0.15, 0.5] }, lead: ['contrast'],
      fonts: [[['grotesk', 'grotesk'], 3], [['heavy', 'thin'], 2], [['serif', 'serif'], 1], [['condensed', 'grotesk'], 2], [['heavy', 'heavy'], 2]],
      budget: [1, 3], mapping: [1, 2], gestures: [['mapScale', 4], ['mapWidth', 2], ['mapOpacity', 2], ['mapBaseline', 2], ['mapRotate', 1], ['glyphStretch', 1]],
      excDims: [['color', 3], ['scale', 1]],
      palette: [['light', 5], ['accent', 2], ['dark', 2], ['color', 1]], aux: 0.2, auxPool: [['groupBox', 2], ['itemTicks', 1]],
      wd: [['en-1', 3], ['en-upper', 2], ['ko-1', 1], ['en-1-lower', 2]], dayN: [['num', 5], ['num2', 3]],
      show: { weekday: 0.85, week: 0.1, wdtag: 0.05 },
      target: { white: [0.3, 0.75], overlap: [0, 0.12], outside: [0, 0.03], contrast: 0.45, offset: [0, 0.6] } },
    { id: 'hierarchy', name: '위계', en: 'Hierarchy', note: '하나의 주인공과 작고 정확한 본문 — 3단계 이하의 크기 체계',
      layouts: [['grid', 5], ['continuous', 2], ['vertical', 2], ['cascade', 3], ['ruler', 1], ['unequal', 1]],
      pages: [['stack-bottom', 4], ['corner', 3], ['side', 3], ['overlay', 2], ['stack-top', 1]],
      heroes: [['month', 6], ['day', 3], ['year', 2]],
      knobs: { contrast: [0.7, 1], space: [0.3, 0.75], density: [0.15, 0.45], exc: [0, 0.3], tension: [0.1, 0.45] }, lead: ['contrast'],
      fonts: [[['grotesk', 'heavy'], 4], [['thin', 'heavy'], 2], [['grotesk', 'condensed'], 2], [['serif', 'serif'], 1], [['heavy', 'thin'], 2], [['mono', 'heavy'], 1]],
      budget: [0, 1], gestures: [['mapOpacity', 2], ['mapScale', 1]],
      excDims: [['color', 5], ['font', 1]],
      palette: [['light', 5], ['accent', 3], ['dark', 2], ['color', 1]], aux: 0.3, auxPool: [['hline', 3], ['groupBox', 1]],
      wd: [['en-1', 2], ['en-upper', 2], ['ko-1', 1], ['en-1-lower', 2]], dayN: [['num', 5], ['num2', 3]],
      show: { weekday: 0.8, week: 0.15, wdtag: 0.05 },
      target: { white: [0.35, 0.85], overlap: [0, 0.05], outside: [0, 0.12], contrast: 0.9, offset: [0.05, 0.7] } },
    { id: 'illusion', name: '착시', en: 'Illusion', note: '하나의 변형 원리를 반복에 일관되게 적용 — 원근·구면·점진적 변화',
      layouts: [['perspective', 4], ['sphere', 3], ['cylinder', 3], ['concentric', 2], ['spiral', 2], ['wave', 2], ['cascade', 2], ['grid', 2]],
      pages: [['center', 3], ['bleed', 3], ['overlay', 1], ['stack-bottom', 2]],
      heroes: [['none', 5], ['month', 2]],
      knobs: { contrast: [0.4, 0.9], space: [0.1, 0.5], density: [0.3, 0.75], exc: [0, 0.15], tension: [0.3, 0.7] }, lead: ['contrast', 'density'],
      fonts: [[['heavy', 'heavy'], 4], [['grotesk', 'grotesk'], 2], [['condensed', 'condensed'], 2]],
      budget: [2, 4], gestures: [['fieldSphere', 2], ['fieldFisheye', 2], ['fieldTwirl', 2], ['fieldWave', 2], ['fieldCylinder', 1], ['mapScale', 2], ['mapWidth', 2], ['glyphWave', 1], ['perspFx', 1]],
      excDims: [['color', 1]],
      palette: [['light', 5], ['dark', 4], ['color', 1]], aux: 0,
      wd: [['en-1', 2], ['en-upper', 2]], dayN: [['num', 4], ['num2', 4]],
      show: { weekday: 0.4, week: 0, wdtag: 0 },
      target: { white: [0.2, 0.75], overlap: [0, 0.45], outside: [0, 0.3], contrast: 0.5, offset: [0, 0.4] } },
    { id: 'deconstruct', name: '해체', en: 'Deconstruct', note: '분절·회전·이탈 — 단, 정렬 축 하나와 제목의 위치는 남겨 둔다',
      layouts: [['deconstruct', 5], ['scatter', 2], ['cluster', 2], ['diagonal', 2], ['stair', 2], ['fan', 1]],
      pages: [['corner', 2], ['bleed', 3], ['side', 2], ['stack-bottom', 2], ['overlay', 1]],
      heroes: [['day', 4], ['month', 3], ['none', 2]],
      knobs: { contrast: [0.4, 0.9], space: [0.2, 0.65], density: [0.3, 0.7], exc: [0.5, 1], tension: [0.4, 0.9] }, lead: ['exc', 'tension'],
      fonts: [[['heavy', 'serif'], 2], [['condensed', 'italic'], 2], [['grotesk', 'italic'], 2], [['mono', 'heavy'], 2], [['heavy', 'heavy'], 2]],
      budget: [1, 3], gestures: [['jitter', 2], ['mapRotate', 3], ['mapScale', 2], ['mapBaseline', 2], ['glyphTaper', 1], ['glyphBend', 1]],
      excDims: [['rotate', 4], ['drop', 3], ['font', 3], ['scale', 2], ['width', 2], ['color', 2]],
      palette: [['light', 4], ['accent', 3], ['color', 2], ['dark', 1]], aux: 0.15, auxPool: [['connect', 1], ['hline', 1]],
      wd: [['en-full', 2], ['de-abbr', 1], ['ru-abbr', 1], ['hanja', 2], ['en-1-lower', 2]], dayN: [['num', 5], ['num2', 2]],
      show: { weekday: 0.6, week: 0.1, wdtag: 0.25 },
      target: { white: [0.3, 0.8], overlap: [0, 0.3], outside: [0, 0.25], contrast: 0.55, offset: [0.05, 0.8] } },
    { id: 'restraint', name: '절제', en: 'Restraint', note: '넓은 여백 속 작은 본문, 단 하나의 몸짓',
      layouts: [['grid', 5], ['continuous', 3], ['vertical', 2], ['ruler', 1], ['zigzag', 1]],
      pages: [['corner', 5], ['stack-bottom', 2], ['side', 2], ['band', 2], ['center', 1]],
      heroes: [['none', 5], ['month', 2], ['day', 1]],
      knobs: { contrast: [0.1, 0.5], space: [0.75, 1], density: [0.1, 0.4], exc: [0, 0.35], tension: [0, 0.35] }, lead: ['space'],
      fonts: [[['thin', 'thin'], 3], [['grotesk', 'grotesk'], 3], [['serif', 'serif'], 2], [['mono', 'mono'], 2], [['thin', 'heavy'], 1]],
      budget: [0, 1], gestures: [['mapOpacity', 2]],
      excDims: [['color', 4], ['font', 2], ['drop', 1]],
      palette: [['light', 8], ['dark', 2], ['accent', 1]], aux: 0.2, auxPool: [['hline', 2], ['itemTicks', 1]],
      wd: [['en-1-lower', 3], ['en-1', 2], ['ko-1', 1], ['hanja', 1]], dayN: [['num', 6], ['num2', 3]],
      show: { weekday: 0.7, week: 0.05, wdtag: 0 },
      target: { white: [0.65, 0.95], overlap: [0, 0.02], outside: [0, 0.005], contrast: 0.25, offset: [0.15, 0.9] } },
  ];
  const INTENT = Object.fromEntries(INTENTS.map((x) => [x.id, x]));

  /* 기존 스타일 방향(알고리즘 분류)을 조형 의도와 연결 — 스타일은 레이아웃·서체 풀만 제한하고, 문법은 의도가 맡는다 */
  const STYLE_INTENTS = {
    grid: [['order', 3], ['rhythm', 2], ['hierarchy', 2], ['restraint', 1]], scale: [['hierarchy', 3], ['tension', 2], ['illusion', 1]],
    radial: [['rhythm', 3], ['illusion', 2], ['order', 1]], flow: [['rhythm', 2], ['illusion', 2], ['deconstruct', 1]],
    distort: [['illusion', 3], ['tension', 2]], scatter: [['deconstruct', 3], ['density', 1]], dense: [['density', 3], ['tension', 2]],
    minimal: [['restraint', 3], ['hierarchy', 1]],
  };

  /* ------------------------------------------------------------------ */
  /*  브리프 — 조형 결정의 묶음                                           */
  /* ------------------------------------------------------------------ */
  function okLayout(id, yearish) { return !!DF.Layouts.byId[id] && (yearish || !['planner', 'yearwheel'].includes(id)); }

  /** opt: { intent, style, X (실험 강도 0..1), data mode hint(yearish), fix: 부분 브리프(프리셋) } */
  function makeBrief(seed, opt) {
    opt = opt || {};
    const r = rngOf(seed, 'brief');
    const X = opt.X == null ? 0.5 : opt.X;
    const ST = opt.style ? DF.Explore.STYLES.find((s) => s.id === opt.style) : null;
    const fix = opt.fix || {};
    const intentId = fix.intent || opt.intent || (ST ? pickW(r, STYLE_INTENTS[ST.id] || [['order', 1]]) : pickW(r, INTENTS.map((i) => [i.id, 1])));
    const T = INTENT[intentId] || INTENTS[0];
    const yearish = !!opt.yearish;
    // knobs — 주연 변수 하나는 극단(U분포), 나머지는 가운데(조연)
    const lead = pick(r, T.lead);
    const k = {};
    Object.keys(T.knobs).forEach((key) => {
      const [lo, hi] = T.knobs[key];
      let u = key === lead ? U(r) * 0.4 + 0.6 : mid(r);
      if (key === 'tension' || key === 'exc' || key === 'contrast') u = clamp(u + (X - 0.5) * 0.5, 0, 1);
      k[key] = +lerp(lo, hi, u).toFixed(3);
    });
    let layPool = ST ? ST.layouts : T.layouts;
    if (opt.flow) layPool = [['planner', 4], ['ruler', 3], ['continuous', 3], ['yearwheel', 3], ['spiral', 2]]; // 365일 연속 흐름에 맞는 구조
    layPool = layPool.filter(([id]) => okLayout(id, yearish));
    if (!layPool.length) layPool = T.layouts.filter(([id]) => okLayout(id, yearish));
    if (!layPool.length) layPool = [['grid', 1]];
    const layout = pickW(r, layPool);
    let hero = pickW(r, T.heroes);
    if (yearish && (hero === 'month' || hero === 'day')) hero = r() < 0.6 ? 'year' : 'none';
    let page = pickW(r, T.pages);
    if (hero === 'none' && page === 'overlay') page = 'center';
    const ratio = pickW(r, k.contrast > 0.7 ? [[1.5, 1], [1.618, 3], [2, 3], [2.5, 2], [3, 1]] : k.contrast > 0.4 ? [[1.333, 2], [1.5, 3], [1.618, 3], [2, 1]] : [[1.25, 3], [1.333, 3], [1.5, 2]]);
    const fonts = pickW(r, T.fonts);
    const excN = clamp(Math.round(lerp(0, 2.4, k.exc) + (r() - 0.5) * 0.8), 0, 3);
    const exc = [];
    const targets = [['sun', 5], ['weekend', 2], ['holiday', 2], ['offday', 1]];
    for (let i = 0; i < excN; i++) {
      const dim = pickW(r, T.excDims.filter(([d]) => !exc.some((e) => e.dim === d)));
      const target = i === 0 ? pickW(r, targets) : exc[0].target; // 같은 대상에 최대 두 차원 — 예외는 드물어야 읽힌다
      if (!dim) break;
      exc.push({ target, dim, dir: r() < 0.5 ? 1 : -1, amt: +lerp(0.5, 1, r()).toFixed(2) });
      if (r() > 0.35 + 0.4 * k.exc) break;
    }
    const nMap = T.mapping ? clamp(Math.round(lerp(T.mapping[0], T.mapping[1], r())), 0, 2) : 0;
    const budget = clamp(Math.round(lerp(T.budget[0], T.budget[1], r()) + X * 1.2 - 0.6), 0, 5);
    const gestures = [];
    let left = budget;
    const gPool = T.gestures.slice();
    if (ST && ST.field) ST.field.forEach(([f, w]) => gPool.push(['field' + f[0].toUpperCase() + f.slice(1), w * 0.6]));
    for (let i = 0; i < nMap; i++) { const g = pickW(r, gPool.filter(([id]) => /^map/.test(id) && !gestures.includes(id))); if (g) { gestures.push(g); left -= GCOST[g] || 1; } }
    let guard = 0;
    while (left > 0 && guard++ < 8) {
      const avail = gPool.filter(([id]) => !gestures.includes(id) && (GCOST[id] || 1) <= left && (!/^field/.test(id) || !gestures.some((g) => /^field/.test(g))));
      if (!avail.length) break;
      const g = pickW(r, avail); gestures.push(g); left -= GCOST[g] || 1;
    }
    const mapping = gestures.filter((g) => /^map/.test(g)).map((g) => ({ g, ...pickMapping(r, g, intentId, layout) }));
    const b = {
      v: 1, intent: T.id, style: ST ? ST.id : null, lead,
      layout, page, hero, ratio, fonts,
      prop: pickW(r, [[1, 4], [1.25, 2], [0.8, 2], [1.618, 1], [0.618, 1]]),
      corner: pickW(r, [['br', 3], ['bl', 3], ['tr', 1], ['tl', 1]]),
      align: pickW(r, [[0, 5], [0.5, 2], [1, 2]]),
      headAlign: pickW(r, [['margin', 3], ['near', 2]]),
      yearAt: pickW(r, [['after', 3], ['right', 3], ['corner', 2], ['below', 1]]),
      heroDay: pickW(r, [['first', 3], ['holiday', 2], ['random', 2], ['sunday', 1]]),
      monthNote: hero === 'month' ? pickW(r, [['num', 4], ['num2', 2], ['en-full', 2], ['en-upper', 1]]) : pickW(r, [['en-full', 3], ['en-upper', 2], ['num2', 2], ['ko', 1], ['num', 1]]),
      dayNote: pickW(r, T.dayN), wdNote: pickW(r, T.wd),
      show: { weekday: r() < T.show.weekday, week: r() < T.show.week, wdtag: r() < T.show.wdtag },
      palette: pickW(r, T.palette), aux: r() < (T.aux || 0) ? pickW(r, T.auxPool || [['hline', 1]]) : null,
      exc, gestures, mapping, k,
      dseed: seed, nseed: Math.floor(r() * 99999),
    };
    // 프리셋(부분 브리프)이 지정한 결정을 덮어쓴다
    Object.keys(fix).forEach((key) => { if (key === 'k') Object.assign(b.k, fix.k); else if (fix[key] !== undefined) b[key] = clone(fix[key]); });
    if (fix.gestures && !fix.mapping) b.mapping = b.gestures.filter((g) => /^map/.test(g)).map((g) => ({ g, ...pickMapping(r, g, b.intent, b.layout) }));
    if (yearish && (b.hero === 'month' || b.hero === 'day')) b.hero = 'year';
    return b;
  }

  /* 데이터 → 조형 대응: 어떤 달력 구조가 어떤 속성의 리듬을 만드는가 */
  function pickMapping(r, g, intent, layout) {
    const polar = ['circle', 'ellipse', 'concentric', 'radial', 'spiral', 'fan', 'orbit', 'sphere'].includes(layout);
    const opts = [
      [{ drv: 'weekday', curve: 'step', steps: 7 }, 3], // 요일 = 단계
      [{ drv: 'weekday', curve: 'pingpong', freq: 1 }, 2], // 주중 가운데가 정점
      [{ drv: 'seq', curve: 'sin', freq: 'weeks' }, 3], // 날짜 순서에 7일 주기
      [{ drv: 'dom', curve: 'linear' }, 3], // 시간 = 크기
      [{ drv: 'week', curve: 'step', steps: 'rows' }, 2], // 주차 = 단계
      [{ drv: 'dom', curve: 'exp', k: 2.5 }, 1],
      [{ drv: 'dist', curve: 'linear' }, polar ? 3 : 1],
      [{ drv: 'y', curve: 'smooth' }, 1],
    ];
    if (g === 'mapRotate') return pickW(r, [[{ drv: 'weekday', curve: 'step', steps: 2 }, 2], [{ drv: 'seq', curve: 'step', steps: 4 }, 2], [{ drv: 'week', curve: 'step', steps: 'rows' }, 2]]);
    return Object.assign({}, pickW(r, opts), { inv: r() < 0.35 });
  }
  const GCOST = { mapScale: 1, mapOpacity: 1, mapWidth: 1, mapBaseline: 1, mapRotate: 1, mapTracking: 1, perspFx: 1, jitter: 2, fieldSphere: 2, fieldFisheye: 2, fieldTwirl: 2, fieldWave: 2, fieldCylinder: 2, fieldPinch: 2, fieldCloth: 2, fieldNoisewarp: 2, fieldConvex: 2, glyphStretch: 2, glyphKeystone: 2, glyphTaper: 2, glyphBend: 2, glyphWave: 2 };

  /* ------------------------------------------------------------------ */
  /*  레이아웃 레시피 — 모든 간격은 글자 크기(S) 단위                    */
  /* ------------------------------------------------------------------ */
  function pitchK(b) {
    const base = lerp(2.3, 0.6, b.k.density);
    const g = lerp(base, 1.08, b.k.tension * 0.75); // 긴장은 맞닿기 직전(≈1.08em)으로 수렴
    return ['density', 'tension', 'illusion'].includes(b.intent) ? g : Math.max(1.4, g); // 그 밖의 의도에서는 두 자리 숫자가 서로 닿지 않게
  }
  function recipe(id, r, S, b, ctx) {
    const L = DF.Layouts.byId[id]; const p = DF.Layouts.paramsFor(id, {});
    const g = pitchK(b); const cw = S * g; const ch = cw * b.prop;
    const k = b.k;
    const grid = () => Object.assign(p, { cw: q(cw, 0.5), ch: q(ch, 0.5), hg: +lerp(1.25, 0.8, k.tension).toFixed(2), wg: 1, tg: 1.6 });
    switch (id) {
      case 'grid': case 'vertical': grid(); break;
      case 'stair': grid(); p.sx = q(cw * pick(r, [0.25, 0.5, 0.5, 1, -0.5]), 0.5); p.acc = pick(r, [0, 0, 0.5, -0.4]); break;
      case 'diagonal': grid(); p.angle = pick(r, [-90, -45, -30, -15, 15, 30, 45]); p.shear = pick(r, [0, 0, 0.25, 0.5, -0.5]); p.textFollow = r() < 0.5 ? 1 : 0; break;
      case 'deconstruct': grid(); p.by = pick(r, ['week', 'week', 'weekday', 'day']); p.move = q(cw * lerp(0.15, p.by === 'day' ? 0.6 : 1.6, k.tension), 1); p.rot = pick(r, [0, 6, 12, 90, 0]); p.scl = +lerp(0, 0.6, k.contrast).toFixed(2); p.seed = Math.floor(r() * 9999); break;
      case 'unequal': grid(); p.mode = pick(r, ['grow', 'grow', 'wave', 'random']); p.vx = +lerp(0.3, 1.6, k.contrast).toFixed(2); p.vy = +lerp(0.2, 1.2, k.contrast * r()).toFixed(2); p.cellScale = +lerp(0.5, 1, r()).toFixed(2); p.seed = Math.floor(r() * 9999); break;
      case 'continuous': p.step = q(S * g, 0.5); p.wrap = pick(r, [0, 7, 7, 14, 10, 5]); p.lineGap = q(p.step * b.prop * 1.25, 0.5); p.angle = p.wrap ? 0 : pick(r, [0, 0, -90]); p.weekGap = q(p.step * pick(r, [0, 0, 0.5, 1]), 0.5); p.monthGap = q(p.step, 0.5); if (!p.wrap && !p.angle) { p.wrap = 7; } break;
      case 'zigzag': p.n = pick(r, [7, 7, 5, 10, 14]); p.cw = q(cw, 0.5); p.ch = q(ch, 0.5); p.vertical = r() < 0.3 ? 1 : 0; p.lean = q(S * pick(r, [0, 0, 1, -2]), 0.5); break;
      case 'ruler': p.step = q(S * lerp(1.7, 1.05, k.density), 0.5); p.perCol = pick(r, [0, 0, 16, 11]); p.colGap = q(S * 4, 1); p.every = pick(r, [1, 1, 1, 2, 7]); p.monthX = q(S * 2.2, 1); break;
      case 'planner': p.cw = q(S * 2.3, 1); p.ch = q(S * lerp(1.4, 1.05, k.density), 0.5); break;
      case 'cascade': {
        const R = Math.pow(b.ratio, lerp(1.5, 4, k.contrast));
        p.cw = q(cw * 0.95, 0.5); p.ch = q(cw * 0.95 * b.prop, 0.5); p.s0 = +(1 / Math.sqrt(R)).toFixed(2); p.s1 = +Math.sqrt(R).toFixed(2); p.curve = pick(r, [1, 1.5, 2.2, 0.7]);
        p.axis = pick(r, ['col', 'row', 'row', 'diag']); p.anchor = pick(r, ['bottom', 'top', 'grid', 'bottom']); p.reverse = r() < 0.5 ? 1 : 0; p.hg = 1.1; break;
      }
      case 'perspective': grid(); p.tiltX = pick(r, [-62, -52, -42, -70]); p.tiltY = pick(r, [-24, -12, 0, 12, 24]); p.rotZ = pick(r, [0, 0, -8, 8, -18]); p.focal = q(cw * 7 * pick(r, [1, 1.5, 2.5]), 1); p.dist = q(p.focal * pick(r, [1.05, 1.2, 1.5]), 1); p.onPlane = pick(r, [0.5, 0.85, 1]); break;
      case 'circle': case 'ellipse': {
        const n = ctx.nDays || 31; const rr = Math.max(S * 2, (n * S * g * 0.9) / (2 * Math.PI));
        if (id === 'circle') p.r = q(rr, 1); else { const a = pick(r, [1.35, 0.75]); p.rx = q(rr * a, 1); p.ry = q(rr / a, 1); }
        p.a0 = pick(r, [0, 0, -90, -135]); p.a1 = p.a0 + pick(r, [360, 360, 270, 180]); p.orient = pick(r, ['none', 'tangent', 'radial']); p.inner = pick(r, [0.6, 0.75]); break;
      }
      case 'concentric': p.by = pick(r, ['week', 'week', 'weekday']); p.r0 = q(S * pick(r, [1.5, 2.5, 4]), 1); p.gap = q(S * g * 0.9, 1); p.a0 = -90; p.span = pick(r, [300, 270, 180, 330]); p.orient = pick(r, ['none', 'tangent', 'radial']); p.twist = pick(r, [0, 0, 8, -12, 20]); break;
      case 'radial': p.by = pick(r, ['weekday', 'week']); p.r0 = q(S * pick(r, [1.5, 3, 4.5]), 1); p.step = q(S * g * 0.85, 1); p.span = pick(r, [360, 180, 90, 270]); p.a0 = p.span === 360 ? 0 : pick(r, [-90, 0, 90]); p.grow = +lerp(0, 0.45, k.contrast).toFixed(2); p.orient = pick(r, ['radial', 'none', 'tangent']); break;
      case 'fan': p.a0 = pick(r, [-10, -30, 0, 15]); p.a1 = p.a0 + pick(r, [60, 90, 120]); p.r0 = q(S * pick(r, [1, 3, 5]), 1); p.step = q(S * g * 0.8, 1); p.grow = +lerp(0, 0.35, k.contrast).toFixed(2); p.rays = pick(r, ['week', 'weekday']); p.textDir = pick(r, ['along', 'upright', 'across']); break;
      case 'spiral': p.r0 = q(S * pick(r, [0.5, 1, 2]), 1); p.r1 = q(S * lerp(6, 10, r()), 1); p.turns = pick(r, [1.25, 1.75, 2.5, 3.5]); p.type = pick(r, ['arch', 'log']); p.equal = 1; p.scaleR = +lerp(0, 1.2, k.contrast).toFixed(2); p.orient = pick(r, ['tangent', 'none']); break;
      case 'wave': grid(); p.amp = q(S * pick(r, [0.5, 1, 2]) * lerp(0.5, 1.4, k.tension), 1); p.len = q(cw * pick(r, [3.5, 7, 14]), 1); p.rowPhase = pick(r, [0, 30, 90, 180]); p.ampX = r() < 0.25 ? q(S * 0.5, 1) : 0; p.follow = r() < 0.5 ? 1 : 0; break;
      case 'sphere': p.rad = q(S * pick(r, [6, 8, 10]), 1); p.lon = pick(r, [120, 180, 150]); p.lat = pick(r, [90, 120]); p.yaw = pick(r, [0, -20, 20]); p.pitch = pick(r, [0, -15, 15]); p.focal = r() < 0.5 ? 0 : q(S * 30, 1); p.back = 'hide'; break;
      case 'cylinder': grid(); p.rad = q(cw * pick(r, [2.2, 3]), 1); p.wrap = pick(r, [150, 180, 240]); p.spin = pick(r, [0, -20, 20]); p.axis = pick(r, ['vertical', 'horizontal']); p.back = 'fade'; break;
      case 'scatter': p.w = q(S * pick(r, [10, 14]), 1); p.h = q(p.w * (ctx.H / ctx.W), 1); p.dist = pick(r, ['uniform', 'gauss', 'ring']); p.minD = q(S * lerp(1.4, 0.6, k.density), 1); p.rot = pick(r, [0, 0, 90, 8]); p.seed = Math.floor(r() * 9999); break;
      case 'cluster': p.by = pick(r, ['week', 'weekday', 'random']); p.k = pick(r, [3, 4, 5]); p.w = q(S * 12, 1); p.h = q(S * 12 * (ctx.H / ctx.W), 1); p.spread = q(S * lerp(2.2, 0.8, k.density), 1); p.mode = pick(r, ['gauss', 'grid', 'line']); p.seed = Math.floor(r() * 9999); break;
      case 'silhouette': p.shape = pickW(r, [['glyph', 6], ['circle', 1], ['triangle', 1], ['diamond', 1]]); p.size = q(S * 12, 1); if (p.shape === 'glyph') p.glyphText = pick(r, ['{m}', '{mm}', '{m}']); break;
      case 'dense': p.cw = q(S * lerp(0.75, 0.38, k.density), 0.5); p.ch = q(p.cw * lerp(1.3, 0.95, r()), 0.5); p.pull = +lerp(0.2, 0.6, r()).toFixed(2); p.jit = q(S * lerp(0, 0.35, k.tension), 0.5); p.rot = pick(r, [0, 0, 4, 12]); p.seed = Math.floor(r() * 9999); break;
      default: (L.params || []).forEach((qq) => { if (qq.type !== 'select' && qq.type !== 'text' && !/seed/i.test(qq.k)) p[qq.k] = I().randParam(qq, r, 0.25); });
    }
    return p;
  }

  /* ------------------------------------------------------------------ */
  /*  측정                                                               */
  /* ------------------------------------------------------------------ */
  function unionBox(items) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, n = 0;
    items.forEach((it) => { if (it.hidden || !it.bbox) return; n++; a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
    return n ? { x: a, y: b, w: c - a, h: d - b, n } : null;
  }
  function headKinds(s) { return s.data.mode === 'month' ? ['month', 'year'] : ['year']; }
  function measure(s, detail) {
    const sc = DF.Render.computeScene(s, { detail: detail || 1 });
    const hk = headKinds(s);
    const body = sc.items.filter((it) => hk.indexOf(it.kind) < 0 && !it.heroDay);
    const days = sc.items.filter((it) => it.kind === 'day' && !it.hidden && it.bbox);
    const hs = days.map((it) => it.bbox.h).sort((x, y) => x - y);
    return { sc, body: unionBox(body), month: unionBox(sc.items.filter((it) => it.kind === 'month')), year: unionBox(sc.items.filter((it) => it.kind === 'year')), dayH: hs.length ? hs[Math.floor(hs.length / 2)] : 10, days };
  }
  /** 제목 하나만 측정 — 날짜 글리프를 만들지 않아 훨씬 가볍다 */
  function measureKind(s, kind) {
    const sh = s.data.show, keep = Object.assign({}, sh);
    Object.keys(sh).forEach((k) => { sh[k] = k === kind ? keep[k] : false; });
    let box = null;
    try { const sc = DF.Render.computeScene(s, { detail: 1 }); box = unionBox(sc.items.filter((it) => it.kind === kind)); } finally { Object.assign(sh, keep); }
    return box;
  }
  /** 효과가 화면 위치에 따라 달라지는가 (필드 · x/y/거리 구동 · 소실점) — 아니면 배치는 해석적으로 계산 */
  function worldDependent(s) {
    return (s.effects || []).some((e) => { if (!e.on) return false; const d = DF.Effects.byId[e.type]; return (d && d.cat === 'field') || ['x', 'y', 'dist', 'angle'].includes(e.driver) || ['perspective', 'multivp', 'attract'].includes(e.type); });
  }
  const tBox = (bx, f, ox, oy, nx, ny) => (bx ? { x: nx + (bx.x - ox) * f, y: ny + (bx.y - oy) * f, w: bx.w * f, h: bx.h * f, n: bx.n } : null);

  /** 본문 덩어리를 영역에 맞춘다 (전역 배율·위치만 조정) */
  function fitBody(s, R, ax, ay, over) {
    const g = s.layout.global; const W = s.canvas.w, H = s.canvas.h;
    const dep = worldDependent(s);
    let m = measure(s);
    for (let pass = 0; pass < (dep ? 2 : 1); pass++) {
      if (!m.body) return m;
      const bx = m.body;
      let f = Math.min(R.w / Math.max(1, bx.w), R.h / Math.max(1, bx.h)) * (over || 1);
      if (pass > 0) f = clamp(f, 0.9, 1.1); // 위치에 따라 형태가 바뀌는 효과를 위한 미세 보정
      const nw = bx.w * f, nh = bx.h * f;
      const tx = R.x + (R.w - nw) * ax, ty = R.y + (R.h - nh) * ay;
      const ox = W / 2 + g.x, oy = H / 2 + g.y;
      g.scale = +(g.scale * f).toFixed(5);
      g.x = +(tx - W / 2 - (bx.x - ox) * f).toFixed(2);
      g.y = +(ty - H / 2 - (bx.y - oy) * f).toFixed(2);
      if (dep) m = measure(s);
      else { // 전역 변환은 모든 항목에 같은 닮음변환 → 다시 계산하지 않고 상자만 옮긴다
        const nx = tx, ny = ty;
        m = { sc: null, body: { x: nx, y: ny, w: nw, h: nh, n: bx.n }, month: tBox(m.month, f, bx.x, bx.y, nx, ny), year: tBox(m.year, f, bx.x, bx.y, nx, ny), dayH: m.dayH * f, days: null };
      }
    }
    return m;
  }

  /* ------------------------------------------------------------------ */
  /*  화면 구성 (본문 영역 · 제목 영역 · 여백)                            */
  /* ------------------------------------------------------------------ */
  function pagePlan(b, W, H, r) {
    const m = Math.min(W, H) * pick(r, [0.06, 0.07, 0.08, 0.1]);
    const C = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
    const s = b.k.space; const t = b.k.tension;
    const P = { m, C, over: 1, ax: b.align, ay: 0.5, prefer: null };
    const cr = b.corner;
    switch (b.page) {
      case 'stack-bottom': { const f = lerp(0.74, 0.3, s); P.body = { x: C.x, y: C.y + C.h * (1 - f), w: C.w * lerp(1, 0.48, s), h: C.h * f }; P.ay = 1; P.prefer = 'top'; break; }
      case 'stack-top': { const f = lerp(0.72, 0.3, s); P.body = { x: C.x, y: C.y, w: C.w * lerp(1, 0.48, s), h: C.h * f }; P.ay = 0; P.prefer = 'bottom'; break; }
      case 'side': { const f = lerp(0.75, 0.4, s); const left = r() < 0.5; P.body = { x: left ? C.x : C.x + C.w * (1 - f), y: C.y, w: C.w * f, h: C.h }; P.ax = left ? 0 : 1; P.ay = pick(r, [0, 1, 1, 0.5]); P.prefer = left ? 'right' : 'left'; break; }
      case 'corner': { const f = lerp(0.62, 0.3, s); P.body = { x: cr[1] === 'l' ? C.x : C.x + C.w * (1 - f), y: cr[0] === 't' ? C.y : C.y + C.h * (1 - f), w: C.w * f, h: C.h * f }; P.ax = cr[1] === 'l' ? 0 : 1; P.ay = cr[0] === 't' ? 0 : 1; break; }
      case 'overlay': { const f = lerp(0.9, 0.55, s); P.body = { x: C.x + C.w * (1 - f) * b.align, y: C.y + C.h * (1 - f) * 0.5, w: C.w * f, h: C.h * f }; P.overlay = true; break; }
      case 'bleed': { const o = lerp(1.08, 1.55, t); P.body = { x: C.x, y: C.y, w: C.w, h: C.h }; P.over = o; P.ax = cr[1] === 'l' ? 0 : 1; P.ay = cr[0] === 't' ? 0 : 1;
        const bw = C.w * o, bh = C.h * o; P.body = { x: P.ax ? W - bw + m * 0.2 * o : -m * 0.2 * o, y: P.ay ? H - bh * 0.92 : 0, w: bw, h: bh * 0.92 }; P.over = 1; P.bleed = true; break; }
      case 'band': { const f = lerp(0.38, 0.2, s); P.body = { x: C.x, y: C.y + C.h * pick(r, [0.5, 0.618, 0.75]) - C.h * f / 2, w: C.w, h: C.h * f }; P.ay = 0.5; P.prefer = 'top'; break; }
      default: { const f = lerp(0.95, 0.4, s); P.body = { x: C.x + C.w * (1 - f) / 2, y: C.y + C.h * (1 - f) / 2 + C.h * 0.06, w: C.w * f, h: C.h * f * 0.94 }; P.ax = 0.5; P.ay = 0.5; P.prefer = 'top'; }
    }
    return P;
  }
  /** 본문 바깥의 빈 띠(위·아래·왼쪽·오른쪽) */
  function freeBands(C, bx, gut) {
    const L = [];
    const top = { side: 'top', x: C.x, y: C.y, w: C.w, h: bx.y - gut - C.y };
    const bot = { side: 'bottom', x: C.x, y: bx.y + bx.h + gut, w: C.w, h: C.y + C.h - (bx.y + bx.h + gut) };
    const lef = { side: 'left', x: C.x, y: C.y, w: bx.x - gut - C.x, h: C.h };
    const rig = { side: 'right', x: bx.x + bx.w + gut, y: C.y, w: C.x + C.w - (bx.x + bx.w + gut), h: C.h };
    [top, bot, lef, rig].forEach((z) => { if (z.w > 4 && z.h > 4) { z.area = z.w * z.h; L.push(z); } });
    return L.sort((a, b) => b.area - a.area);
  }

  /* ------------------------------------------------------------------ */
  /*  효과(제스처)와 예외                                                 */
  /* ------------------------------------------------------------------ */
  function mappingCurve(mp, ctx) {
    const c = { type: mp.curve, k: mp.k || 3, freq: 1, phase: 0, steps: 4, pts: [[0, 0], [1, 1]], invert: !!mp.inv };
    if (mp.freq === 'weeks') c.freq = Math.max(1, ctx.rows - 0.0001); else if (mp.freq) c.freq = mp.freq;
    if (mp.steps === 'rows') c.steps = Math.max(2, ctx.rows); else if (mp.steps) c.steps = mp.steps;
    return c;
  }
  function gesture(g, mp, b, r, ctx, u) {
    const E = DF.Effects; const k = b.k;
    const R = Math.pow(b.ratio, lerp(0.6, 2, k.contrast));
    const mk = (type) => { const e = E.create(type); e.open = false; e.amount = 1; e.scope.kinds = ['day']; return e; };
    const drive = (e) => { if (mp) { e.driver = mp.drv; e.curve = mappingCurve(mp, ctx); } return e; };
    switch (g) {
      case 'mapScale': { const e = drive(mk('scale')); e.from = +(1 / Math.sqrt(R)).toFixed(3); e.to = +Math.sqrt(R).toFixed(3); return e; }
      case 'mapOpacity': { const e = drive(mk('opacity')); e.from = 1; e.to = +lerp(0.55, 0.25, k.contrast).toFixed(2); return e; }
      case 'mapWidth': { const e = drive(mk('width')); e.from = 100; e.to = Math.round(r() < 0.5 ? lerp(70, 40, k.contrast) : lerp(130, 190, k.contrast)); return e; }
      case 'mapBaseline': { const e = drive(mk('offsetY')); e.from = 0; e.to = +(u * lerp(0.4, 1.6, k.tension) * (r() < 0.5 ? 1 : -1)).toFixed(1); return e; }
      case 'mapRotate': { const e = drive(mk('rotate')); e.from = 0; e.to = pick(r, [90, -90, 180, 45]); return e; }
      case 'mapTracking': { const e = drive(mk('tracking')); e.from = 0; e.to = Math.round(lerp(-80, -200, k.tension)); return e; }
      case 'perspFx': { // 화면 밖 소실점으로 한 방향의 점진적 후퇴 — 무작위 소실점이 덩어리를 한 점에 뭉개지 않도록
        const e = mk('perspective'); e.scope.kinds = ['day', 'weekday']; const vert = r() < 0.6;
        e.driver = vert ? 'y' : 'x'; e.curve = { type: 'linear', k: 3, freq: 1, phase: 0, steps: 4, pts: [[0, 0], [1, 1]], invert: r() < 0.5 };
        e.from = 0; e.to = 1; e.p.depth = +lerp(0.4, 1.3, k.tension).toFixed(2);
        e.p.vx = vert ? pick(r, [0.5, 0.2, 0.8]) : pick(r, [-0.4, 1.4]); e.p.vy = vert ? pick(r, [-0.4, 1.4]) : pick(r, [0.5, 0.3]); return e;
      }
      case 'jitter': { const e = mk('jitter'); e.driver = 'const'; e.from = 1; e.to = 1; e.p.pos = +(u * lerp(0.05, 0.6, k.tension)).toFixed(1); e.p.rot = pick(r, [0, 4, 12, 30]); e.p.scl = +lerp(0, 0.4, k.contrast * r()).toFixed(2); e.p.wid = pick(r, [0, 0, 0.15]); e.p.seed = Math.floor(r() * 9999); return e; }
      default: {
        const type = g.replace(/^field/, '').replace(/^glyph/, '');
        const tid = /^glyph/.test(g) ? ({ Stretch: 'stretch', Keystone: 'keystone', Taper: 'taper', Bend: 'bend', Wave: 'gwave' })[type] : type.toLowerCase();
        if (!E.byId[tid]) return null;
        const e = I().randomEffect(tid, r, 0.15 + 0.5 * k.tension);
        e.amount = +lerp(0.6, 1, k.contrast).toFixed(2);
        const d = E.byId[tid];
        if (d.cat === 'field') { e.mode = 'outline'; e.scope.kinds = ['day', 'weekday', 'week']; e.driver = 'const'; e.from = 1; e.to = 1; }
        if (d.cat === 'glyph') { // 글리프 변형도 데이터에 묶는다 — 요일 단계·주기
          const mpp = mp || pickMapping(r, 'mapScale', b.intent, b.layout); e.driver = mpp.drv; e.curve = mappingCurve(mpp, ctx); e.from = +lerp(0, 0.4, r()).toFixed(2); e.to = 1;
        }
        return I().clampSafe(e);
      }
    }
  }
  function exception(x, b, s, r, u) {
    const E = DF.Effects; const k = b.k; const out = [];
    const mk = (type) => { const e = E.create(type); e.open = false; e.amount = 1; e.driver = 'const'; e.scope.kinds = ['day', 'weekday']; e.scope.cat = x.target; return e; };
    const amt = x.amt;
    switch (x.dim) {
      case 'scale': { const e = mk('scale'); const f = Math.pow(b.ratio, x.dir > 0 ? lerp(1, 2.2, amt * k.contrast + 0.3) : -1); e.from = +f.toFixed(3); e.to = e.from; e.scope.kinds = ['day']; out.push(e); break; }
      case 'drop': { const e = mk('offsetY'); e.from = +(u * lerp(0.5, 1.8, amt) * x.dir).toFixed(1); e.to = e.from; out.push(e); break; }
      case 'rotate': { const e = mk('rotate'); e.from = pick(r, [90, -90, 180, 12, -12]); e.to = e.from; out.push(e); break; }
      case 'width': { const e = mk('width'); e.from = x.dir > 0 ? Math.round(lerp(150, 220, amt)) : Math.round(lerp(60, 35, amt)); e.to = e.from; out.push(e); break; }
      case 'fade': { const e = mk('opacity'); e.scope.cat = 'weekday'; e.from = +lerp(0.4, 0.15, amt).toFixed(2); e.to = e.from; e.scope.kinds = ['day']; out.push(e); break; } // 나머지를 흐리게 → 휴일이 떠오름
      default: break; // color · font 는 범주(cats)로 처리
    }
    return out;
  }
  function applyCats(s, b, accent) {
    const C = s.cats;
    ['sat', 'sun', 'holiday', 'hi'].forEach((c) => { C[c].on = false; C[c].scale = 1; C[c].font = ''; });
    C.hi.on = true; C.hi.fill = accent; C.hi.scale = 1;
    C.other.on = true;
    const colorX = b.exc.find((x) => x.dim === 'color'); const fontX = b.exc.find((x) => x.dim === 'font');
    const targetsOf = (t) => (t === 'weekend' ? ['sat', 'sun'] : t === 'offday' ? ['sat', 'sun', 'holiday'] : t === 'holiday' ? ['holiday'] : t === 'hi' ? ['hi'] : ['sun', 'holiday']);
    if (colorX) targetsOf(colorX.target).forEach((c) => { C[c].on = true; C[c].fill = accent; });
    if (fontX) {
      const cur = s.type.day.font;
      const alt = pick(DF.Rand.rng('fx' + b.nseed), ['crimson-italic', 'lm-roman', 'anonymous-pro', 'inter-thin', 'anton'].filter((f) => f !== cur));
      targetsOf(fontX.target).forEach((c) => { C[c].on = true; C[c].font = alt; if (!colorX) C[c].fill = ''; });
    }
    // 예외가 색이 아니면 휴일 색도 쓰지 않는다 — 한 시안에 규칙 파괴는 한 종류의 목소리로
    if (!colorX && !fontX && b.intent === 'order') { C.sun.on = true; C.sun.fill = accent; C.holiday.on = true; C.holiday.fill = accent; }
  }

  /* ------------------------------------------------------------------ */
  /*  서체                                                               */
  /* ------------------------------------------------------------------ */
  function chooseFonts(s, b, r, opt) {
    const T = s.type; const mode = opt.fonts || 'style';
    if (mode === 'keep') return;
    let bodyF, headF;
    const fromSet = (set) => { const l = (FONTSETS[set] || FONTSETS.grotesk).filter((f) => DF.Fonts.list().some((x) => x.id === f)); return l.length ? pick(r, l) : 'inter'; };
    if (mode === 'style') {
      const ST = b.style ? DF.Explore.STYLES.find((x) => x.id === b.style) : null;
      if (ST) { bodyF = pick(r, ST.fonts); headF = r() < 0.5 ? bodyF : pick(r, ST.fonts); } else { bodyF = fromSet(b.fonts[0]); headF = fromSet(b.fonts[1]); }
    } else {
      let fp = mode === 'any' ? DF.Explore.FONT_POOL : mode === 'user' ? DF.Fonts.list().filter((f) => f.source === 'user' && f.font && f.font.hasOutlines).map((f) => f.id) : DF.Explore.FONT_GROUPS[mode] || DF.Explore.FONT_POOL;
      if (!fp.length) fp = DF.Explore.FONT_POOL;
      bodyF = pick(r, fp); headF = r() < 0.5 ? bodyF : pick(r, fp);
    }
    T.day.font = bodyF; T.weekday.font = b.fonts[0] === b.fonts[1] ? bodyF : (r() < 0.6 ? bodyF : headF); T.week.font = T.weekday.font; T.wdtag.font = T.weekday.font;
    T.month.font = headF; T.year.font = r() < 0.7 ? headF : bodyF;
    T.day.axes = {}; if (bodyF === 'roboto-var') T.day.axes = { wght: Math.round(lerp(300, 900, b.k.density)), wdth: Math.round(lerp(100, 75, b.k.tension)) };
  }

  /* ------------------------------------------------------------------ */
  /*  실현 — 브리프를 기존 문서 모델로                                    */
  /* ------------------------------------------------------------------ */
  function realize(base, b, opt) {
    opt = Object.assign({ data: 'keep', fonts: 'style', palette: 'auto' }, opt || {});
    const s = clone(base);
    const rL = rngOf(b.nseed, 'layout'), rT = rngOf(b.nseed, 'type'), rF = rngOf(b.nseed, 'fx'), rP = rngOf(b.nseed, 'paint'), rC = rngOf(b.nseed, 'comp');
    s.overrides = {}; s.effects = []; s.aux = []; s.seed = b.nseed % 9999;
    if (opt.data !== 'keep' && DF.Explore.DATA_PRESETS[opt.data]) { Object.assign(s.data, DF.Explore.DATA_PRESETS[opt.data]); s.data.page = 0; }
    const W = s.canvas.w, H = s.canvas.h;
    const k = b.k;
    const yearish = s.data.mode !== 'month';
    const lid = okLayout(b.layout, yearish) ? b.layout : 'grid';
    // --- 타이포 — 모듈러 스케일 단계로만 ---
    const S = 48; const T = s.type;
    chooseFonts(s, b, rT, opt);
    T.day.size = S;
    const narrow = ['anton'].includes(T.day.font);
    T.day.tracking = Math.round(lerp(b.intent === 'order' || b.intent === 'restraint' ? 30 : 0, narrow ? -30 : -90, k.tension));
    T.day.width = 100; T.day.height = 100; T.day.skew = 0; T.day.opacity = 1; T.day.blend = 'normal'; T.day.strokeW = 0; T.day.rotate = 0;
    const wantMul = b.intent === 'density' && rT() < 0.4;
    const lvl = (n) => +(S / Math.pow(b.ratio, n)).toFixed(1);
    T.weekday.size = Math.max(S * 0.3, lvl(k.contrast > 0.5 ? 2 : 1)); T.weekday.tracking = b.wdNote === 'en-upper' || b.wdNote === 'en-full' ? 60 : 0;
    T.week.size = Math.max(S * 0.24, lvl(2)); T.wdtag.size = Math.max(S * 0.22, lvl(2));
    T.month.size = S; T.year.size = S; T.month.tracking = 0; T.year.tracking = 0; T.month.opacity = 1; T.year.opacity = 1;
    ['day', 'weekday', 'week', 'wdtag', 'month', 'year'].forEach((kk) => { T[kk].rotate = 0; T[kk].skew = 0; });
    T.month.align = 'left'; T.year.align = 'left';
    s.notation.day.preset = b.dayNote; s.notation.weekday.preset = b.wdNote;
    if (s.data.mode === 'month') s.notation.month.preset = b.monthNote;
    s.data.show.weekday = b.show.weekday; s.data.show.week = b.show.week; s.data.show.wdtag = b.show.wdtag; s.data.show.month = true; s.data.show.year = true; s.data.show.day = true;
    if (s.data.show.wdtag) { s.layout.header.tagDX = Math.round(S * 0.55); s.layout.header.tagDY = -Math.round(S * 0.4); T.wdtag.align = 'left'; }
    // --- 레이아웃 ---
    const probe = DF.Render.computeScene(s, { detail: 1 });
    const nDays = probe.items.filter((it) => it.kind === 'day').length || 31;
    const rows = Math.max(1, Math.max(...probe.items.filter((it) => it.kind === 'day').map((it) => (it.el.rowG != null ? it.el.rowG : it.el.row || 0)), 0) + 1);
    const ctx = { nDays, rows, W, H };
    s.layout.id = lid; s.layout.params = recipe(lid, rL, S, b, ctx); s.layout.memory = {};
    s.layout.global = { x: 0, y: 0, scale: 1, rot: 0 };
    Object.assign(s.layout.header, { monthDX: 0, monthDY: 0, yearDX: 0, yearDY: 0, monthRot: 0, yearRot: 0, wdDX: 0, wdDY: 0, wkDX: 0, wkDY: 0 });
    // --- 색 ---
    I().applyPalette(s, rP, opt.palette === 'auto' ? b.palette : opt.palette, 0.4);
    const ink = T.day.fill, paper = s.canvas.bg;
    const accent = opt.palette === 'keep' ? (s.cats.sun.fill || '#e0301e') : (b.palette === 'color' ? (ink === '#ffffff' ? '#111111' : '#e0301e') : pick(rP, lum(paper) < 0.45 ? ['#e0301e', '#e8c86a', '#7aa2ff'] : ['#e0301e', '#e0301e', '#1d4fd8', '#f05a28']));
    if (wantMul && lum(paper) > 0.6) { T.day.opacity = 0.85; T.day.blend = 'multiply'; }
    if (opt.palette !== 'keep') { applyCats(s, b, accent); if (b.palette !== 'accent') { T.month.fill = ink; T.year.fill = ink; } }
    // --- 화면 구성 1차: 효과 없이 본문을 영역에 맞춰 기준 단위(u)를 얻는다 ---
    const P = pagePlan(b, W, H, rC);
    let m = fitBody(s, P.body, P.ax, P.ay, P.over);
    const u = m.dayH || 12;
    // --- 효과: 데이터 대응 + 예산 안의 제스처 + 예외 ---
    b.gestures.forEach((g) => { const mp = b.mapping.find((x) => x.g === g); const e = gesture(g, mp, b, rF, ctx, u); if (e) s.effects.push(e); });
    b.exc.forEach((x) => exception(x, b, s, rF, u).forEach((e) => s.effects.push(e)));
    // --- 화면 구성 2차 ---
    m = fitBody(s, P.body, P.ax, P.ay, P.over);
    // 판독 하한: 본문 날짜가 너무 작아지면 본문 영역을 키운다 (여백의 의도보다 읽힘이 먼저)
    const minDay = H * (b.intent === 'restraint' ? 0.0085 : b.intent === 'illusion' ? 0.007 : 0.011);
    if (m.dayH && m.dayH < minDay && !P.bleed) {
      const f = Math.min(minDay / m.dayH, Math.min(P.C.w / P.body.w, P.C.h / P.body.h));
      if (f > 1.01) {
        const R = P.body, nw = R.w * f, nh = R.h * f;
        P.body = { x: clamp(R.x - (nw - R.w) * P.ax, P.C.x, P.C.x + P.C.w - nw), y: clamp(R.y - (nh - R.h) * P.ay, P.C.y, P.C.y + P.C.h - nh), w: nw, h: nh };
        m = fitBody(s, P.body, P.ax, P.ay, P.over);
      }
    }
    // --- 제목(월·연도)과 주인공 ---
    placeHeads(s, b, P, m, rC, accent);
    // --- 구조 보조선 ---
    if (b.aux && !yearish) {
      const fm = measure(s);
      const col = T.day.fill;
      try {
        if (b.aux === 'hline' && fm.body) { const a = DF.Aux.create('hline', s); a.p.y = +(fm.body.y - Math.max(P.m * 0.35, fm.dayH * 0.9)).toFixed(1); a.p.inset = +P.m.toFixed(1); Object.assign(a, { sw: 0.6, stroke: col, open: false }); s.aux.push(a); }
        else if (DF.Aux && b.aux) { const a = DF.Aux.create(b.aux, s); if (a.p.group) a.p.group = 'week'; if (a.p.style && b.aux === 'groupBox') a.p.style = pick(rC, ['overline', 'underline']); Object.assign(a, { sw: 0.5, stroke: col, open: false }); s.aux.push(a); }
      } catch (e) { /* 보조 그래픽은 선택 사항 */ }
    }
    s._brief = b; s._style = b.style || null;
    return s;
  }

  function placeHeads(s, b, P, m, r, accent) {
    const T = s.type, hdr = s.layout.header, g = s.layout.global;
    const W = s.canvas.w, H = s.canvas.h, C = P.C;
    const gs = g.scale;
    const yearish = s.data.mode !== 'month';
    const gut = Math.max(P.m * 0.45, m.dayH * 0.9);
    const bands = m.body ? freeBands(C, m.body, gut) : [];
    const prefer = P.prefer ? bands.find((z) => z.side === P.prefer && z.area > C.w * C.h * 0.05) : null;
    let band = prefer || bands[0] || { side: 'top', x: C.x, y: C.y, w: C.w, h: C.h * 0.2 };
    const moveTo = (kind, bx, tx, ty) => { const kx = kind === 'month' ? 'monthDX' : 'yearDX', ky = kind === 'month' ? 'monthDY' : 'yearDY'; hdr[kx] = +(hdr[kx] + (tx - bx.x) / gs).toFixed(2); hdr[ky] = +(hdr[ky] + (ty - bx.y) / gs).toFixed(2); };
    const fitText = (kind, R, allowRot) => {
      const ty = T[kind]; let mm = measureKind(s, kind); if (!mm) return null;
      if (allowRot && R.h > R.w * 1.4 && mm.w > mm.h * 1.6) { hdr[kind === 'month' ? 'monthRot' : 'yearRot'] = pick(r, [-90, -90, 90]); mm = measureKind(s, kind); }
      const f = Math.min(R.w / Math.max(1, mm.w), R.h / Math.max(1, mm.h));
      ty.size = +(ty.size * f).toFixed(1);
      return measureKind(s, kind);
    };
    const smallHead = (kind, lv) => { // 비주인공: 날짜 크기에서 비율 단계로
      const target = m.dayH * Math.pow(b.ratio, lv); const cur = measureKind(s, kind); if (!cur) return null;
      T[kind].size = +(T[kind].size * target / Math.max(1, cur.h)).toFixed(1); return measureKind(s, kind);
    };
    const alignIn = (bx, R, ax, ay) => ({ x: R.x + (R.w - bx.w) * ax, y: R.y + (R.h - bx.h) * ay });
    const ax = band.side === 'right' ? 0 : band.side === 'left' ? (b.headAlign === 'near' ? 1 : 0) : (m.body && C.w - m.body.w > 4 ? clamp((m.body.x - C.x) / (C.w - m.body.w), 0, 1) : P.ax || 0);
    const ayNear = band.side === 'top' ? 1 : band.side === 'bottom' ? 0 : 0;
    const ay = b.headAlign === 'near' ? ayNear : (band.side === 'bottom' ? 1 : 0);

    if (yearish) { // 연간: 월 라벨은 본문, 연도가 제목
      if (b.hero === 'year') { const R = P.overlay ? C : band; const yb = fitText('year', R, true); if (yb) { const p = alignIn(yb, R, ax, ay); moveTo('year', yb, p.x, p.y); } if (P.overlay) T.year.opacity = 0.14; }
      else { const yb = smallHead('year', 2); if (yb) { const p = alignIn(yb, band, ax, ay); moveTo('year', yb, p.x, p.y); } }
      return;
    }
    let lead = 'month';
    if (b.hero === 'month' || b.hero === 'year') {
      lead = b.hero;
      const R = P.overlay ? { x: C.x - P.m * 0.5, y: C.y, w: C.w + P.m, h: C.h } : band;
      const hb = fitText(lead, R, !P.overlay);
      if (hb) { const p = alignIn(hb, R, ax, P.overlay ? 0.5 : ay); moveTo(lead, hb, p.x, p.y); }
      if (P.overlay) { T[lead].opacity = 1; T[lead].fill = mix(s.canvas.bg, T.day.fill, 0.12); }
      else if (b.palette === 'accent') T[lead].fill = accent;
      const other = lead === 'month' ? 'year' : 'month';
      const ob = smallHead(other, k2(b));
      const hm = measureKind(s, lead);
      if (ob && hm) placeSecondary(s, b, other, ob, hm, band, P, m, moveTo, r);
    } else {
      // 날짜 이탈: 주인공 날짜를 먼저 띠의 바깥쪽에 두고, 본문 쪽에 제목 한 줄 자리를 남긴다
      if (b.hero === 'day') {
        const reserve = m.dayH * Math.pow(b.ratio, k2(b)) * 1.6 + gut;
        let HB = Object.assign({}, band);
        if (band.side === 'top') HB.h -= reserve; else if (band.side === 'bottom') { HB.y += reserve; HB.h -= reserve; }
        if (HB.h < band.h * 0.35) HB = band;
        heroDay(s, b, HB, P, r, accent);
        b = Object.assign({}, b, { headAlign: 'near' });
      }
      // 제목이 주인공이 아님 — 작은 크기, 본문의 정렬축에 맞춤
      const mb = smallHead('month', k2(b));
      if (mb) {
        let p;
        if (b.headAlign === 'near' && m.body && (band.side === 'top' || band.side === 'bottom')) p = { x: m.body.x, y: band.side === 'top' ? m.body.y - gut - mb.h : m.body.y + m.body.h + gut };
        else if (b.hero === 'day' && m.body) { const above = m.body.y - gut - mb.h; p = { x: m.body.x, y: above >= C.y ? above : Math.min(m.body.y + m.body.h + gut, C.y + C.h - mb.h) }; }
        else p = alignIn(mb, band, ax, ay);
        p.x = clamp(p.x, C.x, C.x + C.w - mb.w); p.y = clamp(p.y, C.y, C.y + C.h - mb.h); // 제목은 항상 판면 안
        moveTo('month', mb, p.x, p.y);
        const yb = smallHead('year', k2(b));
        const hm = measureKind(s, 'month');
        if (yb && hm) placeSecondary(s, b, 'year', yb, hm, band, P, m, moveTo, r);
      }
    }
  }
  const k2 = (b) => (b.k.contrast > 0.6 ? 1 : 0);
  function placeSecondary(s, b, kind, ob, hm, band, P, m, moveTo, r) {
    const C = P.C; const gap = Math.max(ob.h * 0.6, 6);
    const right = m.body ? Math.min(C.x + C.w, m.body.x + m.body.w) : C.x + C.w;
    const alignY = hm.y + (hm.h - ob.h) * (hm.h > ob.h * 2.5 ? 0 : 1);
    const cand = {
      after: { x: hm.x + hm.w + gap * 1.2, y: alignY },
      right: { x: right - ob.w, y: alignY },
      below: { x: hm.x, y: hm.y + hm.h + gap },
      above: { x: hm.x, y: hm.y - gap - ob.h },
      cornerTR: { x: C.x + C.w - ob.w, y: C.y }, cornerBR: { x: C.x + C.w - ob.w, y: C.y + C.h - ob.h },
      cornerTL: { x: C.x, y: C.y }, cornerBL: { x: C.x, y: C.y + C.h - ob.h },
    };
    const order = P.overlay ? ['cornerTR', 'cornerBR', 'cornerTL', 'cornerBL']
      : [b.yearAt === 'corner' ? (band.side === 'bottom' ? 'cornerTR' : 'cornerBR') : b.yearAt, 'after', 'right', 'below', 'above', 'cornerTR', 'cornerBR', 'cornerTL', 'cornerBL'];
    const ok = (p) => {
      const R = { x: p.x, y: p.y, w: ob.w, h: ob.h };
      if (R.x < C.x - 1 || R.y < C.y - 1 || R.x + R.w > C.x + C.w + 1 || R.y + R.h > C.y + C.h + 1) return false;
      if (overlapA(R, hm) > 0) return false;
      if (!P.overlay && m.body && overlapA(R, m.body) > 0.02 * R.w * R.h) return false;
      return true;
    };
    let p = null;
    for (const key of order) { const c = cand[key]; if (c && ok(c)) { p = c; break; } }
    if (!p) {
      if ((s._shrinkN = (s._shrinkN || 0) + 1) > 3) { delete s._shrinkN; s.data.show[kind] = false; return; } // 자리가 없으면 숨긴다 (겹치는 것보다 낫다)
      T_shrink(s, kind, 0.62); const ob2 = measureKind(s, kind); if (ob2) placeSecondary(s, b, kind, ob2, hm, band, P, m, moveTo, r); return;
    }
    delete s._shrinkN;
    moveTo(kind, ob, p.x, p.y);
  }
  function T_shrink(s, kind, f) { s.type[kind].size = +(s.type[kind].size * f).toFixed(1); }
  function heroDay(s, b, band, P, r, accent) {
    const mm = measure(s);
    const days = mm.days.filter((it) => !it.el.other);
    if (!days.length) return;
    let it;
    if (b.heroDay === 'holiday') it = days.find((d) => d.el.hol);
    else if (b.heroDay === 'sunday') it = days.find((d) => d.el.sun);
    else if (b.heroDay === 'random') it = days[Math.floor(r() * days.length)];
    if (!it) it = days.find((d) => d.el.d === 1) || days[0];
    const R = P.overlay ? P.C : band;
    const id = it.id; const o = (s.overrides[id] = s.overrides[id] || {});
    const f = Math.min(R.w * 0.95 / Math.max(1, it.bbox.w), R.h * 0.95 / Math.max(1, it.bbox.h));
    o.scale = +f.toFixed(3);
    const it2 = measure(s).sc.items.find((x) => x.id === id);
    if (!it2 || !it2.bbox) return;
    const tx = R.x + (R.w - it2.bbox.w) * (band.side === 'left' ? 0 : band.side === 'right' ? 1 : (b.align || 0)), ty = R.y + (R.h - it2.bbox.h) * (band.side === 'bottom' ? 1 : 0);
    o.dx = +(tx - it2.bbox.x).toFixed(1); o.dy = +(ty - it2.bbox.y).toFixed(1);
    if (b.palette !== 'dark' || r() < 0.5) o.fill = accent;
  }
  function lum(c) { c = String(c || '#fff').replace('#', ''); if (c.length === 3) c = c.split('').map((z) => z + z).join(''); const n = parseInt(c.slice(0, 6), 16) || 0; return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  const overlapA = (a, c) => Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
  function mix(a, c, t) {
    const h = (x) => { x = String(x || '#000').replace('#', ''); if (x.length === 3) x = x.split('').map((z) => z + z).join(''); const n = parseInt(x.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const A = h(a), B = h(c); return '#' + [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], t)).toString(16).padStart(2, '0')).join('');
  }

  /* ------------------------------------------------------------------ */
  /*  채점 — 의도별 목표 범위                                             */
  /* ------------------------------------------------------------------ */
  function metrics(s, sc) {
    sc = sc || DF.Render.computeScene(s, { detail: 1 });
    const W = s.canvas.w, H = s.canvas.h;
    const vis = sc.items.filter((it) => !it.hidden && it.bbox && it.op > 0.02);
    const N = 36, M = Math.max(8, Math.round(N * H / W));
    const occ = new Float32Array(N * M);
    let outside = 0, area = 0;
    vis.forEach((it) => {
      const bb = it.bbox; const a = Math.max(1, bb.w * bb.h); area += a;
      const ix = Math.max(0, Math.min(W, bb.x + bb.w) - Math.max(0, bb.x)) * Math.max(0, Math.min(H, bb.y + bb.h) - Math.max(0, bb.y));
      outside += a - ix;
      const x0 = clamp(Math.floor(bb.x / W * N), 0, N - 1), x1 = clamp(Math.floor((bb.x + bb.w) / W * N), 0, N - 1);
      const y0 = clamp(Math.floor(bb.y / H * M), 0, M - 1), y1 = clamp(Math.floor((bb.y + bb.h) / H * M), 0, M - 1);
      if (bb.x > W || bb.y > H || bb.x + bb.w < 0 || bb.y + bb.h < 0) return;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) occ[y * N + x] = Math.min(1, occ[y * N + x] + 0.65 * (it.op || 1));
    });
    let filled = 0, mx = 0, my = 0;
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) { const v = occ[y * N + x]; filled += v > 0.3 ? 1 : 0; mx += v * (x + 0.5) / N; my += v * (y + 0.5) / M; }
    const tot = occ.reduce((a, v) => a + v, 0) || 1;
    mx /= tot; my /= tot;
    const white = 1 - filled / (N * M);
    // 3×3 영역의 밀도 대비
    const cells = Array(9).fill(0);
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) cells[Math.min(2, Math.floor(y / M * 3)) * 3 + Math.min(2, Math.floor(x / N * 3))] += occ[y * N + x];
    const mean = cells.reduce((a, v) => a + v, 0) / 9 || 1;
    const dcontrast = Math.sqrt(cells.reduce((a, v) => a + (v - mean) * (v - mean), 0) / 9) / mean;
    // 날짜끼리의 충돌 (가독성)
    const days = vis.filter((it) => it.kind === 'day');
    let ov = 0;
    for (let i = 0; i < days.length; i++) {
      const a = days[i].bbox; let hit = false;
      for (let j = 0; j < days.length && !hit; j++) { if (i === j) continue; const c = days[j].bbox; const o = overlapA(a, c); if (o > 0.3 * Math.min(a.w * a.h, c.w * c.h)) hit = true; }
      if (hit) ov++;
    }
    const overlap = days.length ? ov / days.length : 0;
    const heads = vis.filter((it) => it.kind === 'weekday' || it.kind === 'week');
    let hc = 0;
    heads.forEach((a, i) => { if (heads.some((c, j) => j !== i && overlapA(a.bbox, c.bbox) > 0.15 * Math.min(a.bbox.w * a.bbox.h, c.bbox.w * c.bbox.h)) || days.some((c) => overlapA(a.bbox, c.bbox) > 0.25 * a.bbox.w * a.bbox.h)) hc++; });
    const headerClash = heads.length ? hc / heads.length : 0;
    const hs = days.map((d) => d.bbox.h).sort((a, b) => a - b);
    const med = hs.length ? hs[Math.floor(hs.length / 2)] : 1;
    const tiny = days.length ? days.filter((d) => d.bbox.h < H * 0.0075).length / days.length : 0;
    const big = Math.max(...vis.map((it) => it.bbox.h), 1);
    const contrast = clamp(Math.log(big / Math.max(1, med)) / Math.log(14), 0, 1);
    const mon = vis.filter((it) => it.kind === 'month'), yr = vis.filter((it) => it.kind === 'year');
    let clash = 0;
    if (s.data.mode === 'month' && mon[0] && yr[0]) clash += overlapA(mon[0].bbox, yr[0].bbox) > 0 ? 1 : 0;
    const bodyB = unionBox(vis.filter((it) => ['day', 'weekday', 'week'].includes(it.kind) && !(s.overrides[it.id] && s.overrides[it.id].dx)));
    const ov2 = (x) => (x && bodyB ? overlapA(x.bbox, bodyB) / Math.max(1, x.bbox.w * x.bbox.h) : 0);
    const headOnBody = s.data.mode === 'month' ? Math.max(ov2(mon[0]), ov2(yr[0])) : ov2(yr[0]);
    const offset = Math.hypot(mx - 0.5, my - 0.5) / 0.5;
    return { white: +white.toFixed(3), outside: +(outside / Math.max(1, area)).toFixed(3), overlap: +overlap.toFixed(3), tiny: +tiny.toFixed(3), contrast: +contrast.toFixed(3), dcontrast: +dcontrast.toFixed(3), clash, headOnBody: +headOnBody.toFixed(3), headerClash: +headerClash.toFixed(3), offset: +offset.toFixed(3), n: vis.length, days: days.length };
  }
  function score(s, mt) {
    mt = mt || metrics(s);
    const b = s._brief; const T = (b && INTENT[b.intent]) || INTENT.order; const tg = T.target;
    const out = (v, [lo, hi]) => (v < lo ? (lo - v) / Math.max(0.05, lo) : v > hi ? (v - hi) / Math.max(0.05, 1 - hi) : 0);
    let p = 0; const why = [];
    const add = (w, v, label) => { if (v > 0.001) { p += w * v; why.push(label + ' ' + (w * v).toFixed(2)); } };
    if (mt.days === 0) return { score: 99, why: ['빈 화면'] };
    add(1.2, out(mt.white, tg.white), '여백');
    add(1.5, out(mt.overlap, tg.overlap), '충돌');
    add(2.0, out(mt.outside, tg.outside), '이탈');
    add(1.0, out(mt.offset, tg.offset), '무게중심');
    add(1.0, Math.max(0, tg.contrast - mt.contrast) * 1.5, '위계 부족');
    add(2.5, Math.max(0, mt.tiny - (b && b.intent === 'illusion' ? 0.4 : 0.15)) * 2, '판독 불가');
    add(1.5, mt.clash, '제목 충돌');
    add(1.2, b && b.page === 'overlay' ? 0 : Math.max(0, mt.headOnBody - 0.05) * 2, '제목/본문 겹침');
    add(0.6, Math.max(0, 0.35 - mt.dcontrast), '밀도 대비 부족');
    add(b && b.intent === 'density' ? 0.3 : 1.5, Math.max(0, mt.headerClash - 0.1), '요일 충돌');
    return { score: +p.toFixed(3), why, mt };
  }

  /* ------------------------------------------------------------------ */
  /*  생성 API                                                           */
  /* ------------------------------------------------------------------ */
  /** 하나의 시안: opt { intent, style, experimental, data, fonts, palette, fix } */
  function generate(base, seed, opt) {
    opt = opt || {};
    const D = Object.assign({}, base.data, opt.data && opt.data !== 'keep' ? DF.Explore.DATA_PRESETS[opt.data] : {});
    const yearish = D.mode !== 'month';
    const flow = D.mode === 'range' || (D.mode === 'year' && D.yearCells === 'continuous');
    const b = makeBrief(seed, { intent: opt.intent, style: opt.style, X: opt.experimental, yearish, flow, fix: opt.fix });
    try { return realize(base, b, opt); } catch (e) { console.warn('compose', e); const s = DF.Explore.randomize(base, seed, Object.assign({}, opt, { style: opt.style || 'any' })); return s; }
  }
  /** 과생성 후 선별 + 다양성: directions = [{intent|style|fix}], 반환 n개 */
  function candidate(base, directions, opt, seed0, i) {
    const d = directions[i % directions.length];
    const s = generate(base, seed0 + i * 7919, Object.assign({}, opt, d));
    let sc = { score: 50, why: [] };
    try { sc = s._brief ? score(s) : { score: 1.5, why: [] }; } catch (e) { /* noop */ }
    s._score = sc.score; s._why = sc.why;
    return { s, d: directions.indexOf(d), sc: sc.score };
  }
  function pickDiverse(cands, n, nDir) {
    const chosen = [];
    const used = { lay: {}, page: {}, hero: {}, dir: {} };
    for (let k = 0; k < n && cands.length; k++) {
      let best = -1, bv = Infinity;
      cands.forEach((c, i) => {
        const b = c.s._brief || {};
        const pen = c.sc + 0.35 * (used.lay[c.s.layout.id] || 0) + 0.2 * (used.page[b.page] || 0) + 0.15 * (used.hero[b.hero] || 0) + 0.6 * Math.max(0, (used.dir[c.d] || 0) - Math.floor(k / nDir));
        if (pen < bv) { bv = pen; best = i; }
      });
      const c = cands.splice(best, 1)[0];
      const b = c.s._brief || {};
      used.lay[c.s.layout.id] = (used.lay[c.s.layout.id] || 0) + 1; used.page[b.page] = (used.page[b.page] || 0) + 1; used.hero[b.hero] = (used.hero[b.hero] || 0) + 1; used.dir[c.d] = (used.dir[c.d] || 0) + 1;
      chosen.push(c.s);
    }
    return chosen;
  }
  /** 과생성 후 선별 + 다양성 (동기) */
  function curate(base, n, directions, opt, seed0, factor) {
    const total = Math.max(n, Math.round(n * (factor || 3)));
    const cands = []; for (let i = 0; i < total; i++) cands.push(candidate(base, directions, opt, seed0, i));
    return pickDiverse(cands, n, directions.length);
  }
  /** 비동기 — 화면을 멈추지 않고 진행률을 알린다. isStale()이 true면 중단(새 요청이 들어옴) */
  async function curateAsync(base, n, directions, opt, seed0, factor, onProgress, isStale) {
    const total = Math.max(n, Math.round(n * (factor || 3)));
    const cands = []; let t = performance.now();
    for (let i = 0; i < total; i++) {
      cands.push(candidate(base, directions, opt, seed0, i));
      if (performance.now() - t > 30) { if (onProgress) onProgress(i + 1, total); await new Promise((r) => setTimeout(r, 0)); if (isStale && isStale()) return null; t = performance.now(); }
    }
    return pickDiverse(cands, n, directions.length);
  }

  /* ---------- 문법 기반 변형 ---------- */
  const DECISIONS = [['layout', '구조'], ['page', '화면 배치'], ['hero', '주인공'], ['mapping', '데이터 대응'], ['exc', '예외'], ['fonts', '서체 조합'], ['ratio', '비율 체계'], ['palette', '색']];
  const PUSH_AXES = [['contrast', '대비 (위계)'], ['space', '여백'], ['density', '밀도'], ['exc', '예외 강도'], ['tension', '긴장']];
  /** mode: numbers | decision | push.  i: 자식 번호, n: 자식 수 */
  function vary(parent, seed, mode, i, n, opt) {
    opt = opt || {};
    const b0 = parent._brief; if (!b0) return null;
    const b = clone(b0);
    const r = rngOf(seed, 'vary');
    const base = parent;
    const keep = { data: 'keep', fonts: 'style', palette: 'auto' };
    const locks = opt.locks || {};
    if (mode === 'numbers') { b.nseed = Math.floor(r() * 99999); b._var = '수치'; }
    else if (mode === 'decision') {
      let pool = DECISIONS.filter(([k]) => !(locks.layoutType && k === 'layout') && !(locks.type && (k === 'fonts' || k === 'ratio')) && !(locks.color && k === 'palette') && !(locks.effects && (k === 'mapping' || k === 'exc')));
      if (!pool.length) pool = DECISIONS;
      const [key, label] = pool[i % pool.length];
      const mkAlt = (sd) => makeBrief(sd, { intent: b.intent, style: b.style, X: 0.5, yearish: parent.data.mode !== 'month' });
      let alt = mkAlt(Math.floor(r() * 1e6));
      for (let t = 0; t < 12 && ['fonts', 'ratio', 'palette', 'exc'].includes(key) && JSON.stringify(alt[key]) === JSON.stringify(b0[key]); t++) {
        alt = makeBrief(Math.floor(r() * 1e6), { intent: t < 6 ? b.intent : pick(r, INTENTS).id, X: 0.5, yearish: parent.data.mode !== 'month' }); // 같은 의도 안에 대안이 없으면 이웃 의도에서 빌린다
      }
      if (key === 'mapping') { b.gestures = b.gestures.filter((g) => !/^map/.test(g)).concat(alt.gestures.filter((g) => /^map/.test(g))); if (!b.gestures.some((g) => /^map/.test(g))) b.gestures.push('mapScale'); b.mapping = alt.mapping.length ? alt.mapping : [{ g: 'mapScale', ...pickMapping(r, 'mapScale', b.intent, b.layout) }]; }
      else if (key === 'exc') { b.exc = alt.exc.length ? alt.exc : [{ target: 'sun', dim: pick(r, ['scale', 'drop', 'rotate', 'color']), dir: 1, amt: 0.8 }]; }
      else if (key === 'hero') { const hs = ['month', 'day', 'year', 'none'].filter((h) => h !== b.hero && (parent.data.mode === 'month' || h === 'year' || h === 'none')); b.hero = pick(r, hs); }
      else if (key === 'page') { const ps = Object.keys(PAGE_NAME).filter((p) => p !== b.page); b.page = pick(r, ps); }
      else if (key === 'layout') { let tries = 0; do { b.layout = alt.layout; alt.layout = makeBrief(Math.floor(r() * 1e6), { intent: b.intent, yearish: parent.data.mode !== 'month' }).layout; } while (b.layout === b0.layout && tries++ < 6); }
      else b[key] = clone(alt[key]);
      b._var = label;
      if (opt.fonts == null) keep.fonts = key === 'fonts' ? 'style' : 'keep';
      if (key !== 'palette') keep.palette = 'keep';
    } else if (mode === 'push') {
      const axis = opt.axis || 'contrast';
      const t = n <= 1 ? 1 : i / (n - 1);
      b.k[axis] = +t.toFixed(3);
      if (axis === 'exc') { const cnt = Math.round(t * 3); if (b.exc.length < cnt) { const alt = makeBrief(Math.floor(r() * 1e6) + i, { intent: 'deconstruct' }); b.exc = b.exc.concat(alt.exc).slice(0, cnt); } else b.exc = b.exc.slice(0, cnt); b.exc.forEach((x) => { x.amt = +Math.max(0.3, t).toFixed(2); }); }
      b._var = KNOB_NAME[axis] + ' ' + Math.round(t * 100);
      keep.fonts = 'keep'; keep.palette = 'keep';
    }
    const s = realize(base, b, Object.assign(keep, opt.realize || {}));
    return s;
  }

  function describe(s) {
    const b = s._brief; if (!b) return '';
    const T = INTENT[b.intent]; const L = DF.Layouts.byId[s.layout.id];
    const ex = (b.exc || []).map((x) => (EXC_TARGET[x.target] || x.target) + ' ' + (EXC_DIM[x.dim] || x.dim));
    const G = b.grammar ? GRAMMARS.find((x) => x.id === b.grammar) : null;
    return '[' + (G ? G.name : T ? T.name : b.intent) + (b.style ? '·' + (DF.Explore.STYLES.find((x) => x.id === b.style) || { name: '' }).name.split(' ')[0] : '') + '] ' + (L ? L.name : s.layout.id) + ' · ' + (HERO_NAME[b.hero] || '') + ' · ' + (PAGE_NAME[b.page] || '') + (ex.length ? ' · 예외: ' + ex.join(', ') : '') + (b._var ? ' · Δ' + b._var : '');
  }
  function explain(s) { // 사람이 읽는 조형 브리프
    const b = s._brief; if (!b) return null;
    const T = INTENT[b.intent];
    return {
      의도: T ? T.name + ' — ' + T.note : b.intent,
      구조: (DF.Layouts.byId[b.layout] || { name: b.layout }).name,
      화면: PAGE_NAME[b.page], 주인공: HERO_NAME[b.hero],
      비율: '1 : ' + b.ratio + ' (모듈러 스케일)',
      데이터대응: (b.mapping || []).map((m) => m.drv + '→' + m.g.replace('map', '')).join(', ') || '없음',
      예외: (b.exc || []).map((x) => (EXC_TARGET[x.target] || x.target) + ' ' + (EXC_DIM[x.dim] || x.dim)).join(', ') || '없음',
      제스처: (b.gestures || []).filter((g) => !/^map/.test(g)).join(', ') || '없음',
      조절값: Object.keys(b.k).map((kk) => KNOB_NAME[kk] + ' ' + Math.round(b.k[kk] * 100)).join(' · '),
    };
  }

  /* ---------- 문법 프리셋 — 값이 아니라 "결정"을 저장한 씨앗 문법. 나머지 결정과 수치는 매번 새로 뽑힌다 ---------- */
  const SUN_COLOR = { target: 'sun', dim: 'color', dir: 1, amt: 1 };
  const GRAMMARS = [
    { id: 'g-numeral', name: '거대한 월 숫자', en: 'Big Numeral', note: '월 숫자가 화면의 절반을 차지하고 본문은 작고 정확하게',
      fix: { intent: 'hierarchy', layout: 'grid', page: 'stack-bottom', hero: 'month', monthNote: 'num', fonts: ['grotesk', 'heavy'], ratio: 2, exc: [SUN_COLOR], gestures: [], k: { contrast: 1, space: 0.55 } } },
    { id: 'g-overlay', name: '배경 속의 숫자', en: 'Numeral Behind', note: '옅은 월 숫자 위에 본문이 겹친다',
      fix: { intent: 'hierarchy', page: 'overlay', hero: 'month', monthNote: 'num2', fonts: ['grotesk', 'heavy'], gestures: [], k: { space: 0.45 } } },
    { id: 'g-edge', name: '맞닿은 숫자 · 재단선', en: 'Touching Edge', note: '숫자가 서로 닿기 직전까지 붙고, 덩어리는 화면 밖으로 넘친다',
      fix: { intent: 'tension', layout: 'grid', page: 'bleed', hero: 'month', fonts: ['condensed', 'condensed'], palette: 'light', gestures: [], k: { tension: 0.9, density: 0.55 } } },
    { id: 'g-breakout', name: '그리드를 이탈한 하루', en: 'Breakout Day', note: '하루가 칸을 떠나 주인공이 되고, 빈 칸이 남는다',
      fix: { intent: 'tension', layout: 'grid', hero: 'day', page: 'stack-bottom', heroDay: 'first', gestures: [], k: { contrast: 1 } } },
    { id: 'g-weekwave', name: '주간 파형', en: 'Weekly Wave', note: '날짜 순서에 7일 주기의 크기 변화',
      fix: { intent: 'rhythm', layout: 'grid', hero: 'none', gestures: ['mapScale'], mapping: [{ g: 'mapScale', drv: 'seq', curve: 'sin', freq: 'weeks' }], k: { contrast: 0.8 } } },
    { id: 'g-timesize', name: '시간 = 크기', en: 'Time as Size', note: '날짜가 커질수록 글자도 커진다',
      fix: { intent: 'rhythm', layout: 'continuous', gestures: ['mapScale'], mapping: [{ g: 'mapScale', drv: 'dom', curve: 'linear' }], k: { contrast: 0.9 } } },
    { id: 'g-steps', name: '요일의 계단', en: 'Weekday Steps', note: '요일마다 한 단계씩 커지는 스케일',
      fix: { intent: 'hierarchy', layout: 'cascade', hero: 'none', page: 'stack-bottom', gestures: [], k: { contrast: 0.85, space: 0.25 } } },
    { id: 'g-sunday', name: '어긋난 일요일', en: 'Displaced Sunday', note: '완전한 질서 속에서 일요일만 한 칸 떨어진다',
      fix: { intent: 'order', layout: 'grid', gestures: [], exc: [{ target: 'sun', dim: 'drop', dir: 1, amt: 0.8 }, SUN_COLOR], k: { space: 0.5 } } },
    { id: 'g-corner', name: '구석의 한 달', en: 'Quiet Corner', note: '넓은 여백, 작은 본문, 정렬 축 하나',
      fix: { intent: 'restraint', layout: 'grid', page: 'corner', hero: 'none', fonts: ['grotesk', 'grotesk'], palette: 'light', gestures: [], k: { space: 0.8 } } },
    { id: 'g-mass', name: '밀도의 덩어리', en: 'Dense Mass', note: '빽빽한 덩어리와 빈 면의 대비',
      fix: { intent: 'density', layout: 'dense', page: 'stack-bottom', hero: 'month', palette: 'light', k: { density: 0.85, space: 0.35 } } },
    { id: 'g-silhouette', name: '숫자 실루엣', en: 'Numeral Silhouette', note: '날짜들이 그 달의 숫자 모양을 채운다',
      fix: { intent: 'density', layout: 'silhouette', page: 'center', hero: 'none', palette: 'light', k: { space: 0.15, density: 0.7 }, gestures: ['mapOpacity'], mapping: [{ g: 'mapOpacity', drv: 'seq', curve: 'sin', freq: 'weeks' }] } },
    { id: 'g-perspective', name: '원근의 착시', en: 'Receding Plane', note: '하나의 원근 원리를 끝까지 일관되게',
      fix: { intent: 'illusion', layout: 'perspective', page: 'bleed', hero: 'none', gestures: ['mapWidth'], mapping: [{ g: 'mapWidth', drv: 'weekday', curve: 'step', steps: 7 }] } },
    { id: 'g-broken', name: '해체된 주', en: 'Broken Weeks', note: '주 단위로 어긋나되, 제목은 여백의 축에 고정',
      fix: { intent: 'deconstruct', layout: 'deconstruct', page: 'side', hero: 'month', k: { tension: 0.8 } } },
  ];
  /** 프리셋 미리보기·적용: 고정 시드 몇 개 중 의도 목표에 가장 잘 맞는 것 (결정적) */
  function grammarState(base, g, seed) {
    let best = null, bv = Infinity;
    const seeds = seed == null ? [11, 23, 37] : [seed];
    seeds.forEach((sd) => {
      const st = generate(base, sd, { fix: g.fix, fonts: 'style', palette: 'auto' });
      if (st._brief) st._brief.grammar = g.id;
      let v = 0; try { v = st._brief ? score(st).score : 9; } catch (e) { v = 9; }
      if (v < bv) { bv = v; best = st; }
    });
    return best;
  }

  DF.Compose = { GRAMMARS, grammarState, INTENTS, INTENT, STYLE_INTENTS, DECISIONS, PUSH_AXES, KNOB_NAME, PAGE_NAME, HERO_NAME, makeBrief, realize, generate, curate, curateAsync, vary, metrics, score, describe, explain };
})();
