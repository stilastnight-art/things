/* Glyphflow v2 — facets.js
 * Designer-facing controls ("facets") on top of the raw operator parameters, grouping of steps into
 * editable groups, and the variation (변화량 · 분포) system that makes a property change across units.
 * Nothing here changes what the engine can compute — facets only read/write step params.
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const O = () => DF.Ops.OPS;
  const getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, path, v) => { const ks = path.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; };
  const rawDef = (op, k) => (O()[op].params || []).find((d) => d.k === k) || {};
  // simple facet on a raw param
  function P(op, k, label, o) { const d = rawDef(op, k); return Object.assign({ id: k, label, type: d.type === 'range' ? 'range' : d.type || 'range', min: d.min, max: d.max, step: d.step, get: (p) => p[k], set: (p, v) => { p[k] = v; } }, o || {}); }
  const seg = (op, k, label, options, o) => P(op, k, label, Object.assign({ type: 'seg', options }, o || {}));

  /* ---------------- facets per operator ---------------- */
  const FACETS = {
    space: () => [
      seg('space', 'mode', '꺼낼 공간', [['counter', '속공간'], ['aperture', '열린 공간'], ['space', '속+열린'], ['pocket', '깊은 주머니'], ['mass', '덩어리'], ['density', '농도']], { primary: true }),
      P('space', 'close', '닫힘 정도', { primary: true, show: (p) => ['aperture', 'space', 'mass'].includes(p.mode) }),
      seg('space', 'massMode', '덩어리 표현', [['negative', '글자를 뚫기'], ['solid', '글자와 합치기']], { primary: true, show: (p) => p.mode === 'mass' }),
      P('space', 'thresh', '깊이 문턱', { primary: true, show: (p) => p.mode === 'pocket' }),
      P('space', 'reach', '둘러싸임 범위', { primary: true, show: (p) => p.mode === 'pocket' || p.mode === 'density' }),
      P('space', 'levels', '농도 단계', { primary: true, show: (p) => p.mode === 'density' }),
      P('space', 'top', '가장 짙은 농도', { show: (p) => p.mode === 'density' }),
      seg('space', 'arrange', '배치', [['inplace', '제자리'], ['alphabet', '조각 정렬']]),
    ],
    symmetry: () => [
      seg('symmetry', 'tf', '방식', [['mirrorX', '좌우 거울'], ['mirrorY', '상하 거울'], ['rotate', '회전'], ['rotN', '여러 번 회전'], ['shift', '어긋남'], ['scale', '동심 축소']], { primary: true }),
      P('symmetry', 'shift', '어긋남 거리', { primary: true, show: (p) => p.tf === 'shift', handle: 'shift' }),
      P('symmetry', 'shiftAngle', '어긋남 방향', { primary: true, show: (p) => p.tf === 'shift', handle: 'shift', unit: '°' }),
      P('symmetry', 'copies', '겹 수', { primary: true, show: (p) => ['rotN', 'shift', 'scale'].includes(p.tf) }),
      P('symmetry', 'angle', '회전 각', { primary: true, show: (p) => p.tf === 'rotate', handle: 'rotate', unit: '°' }),
      P('symmetry', 'ratio', '가장 작은 크기', { primary: true, show: (p) => p.tf === 'scale' }),
      seg('symmetry', 'combine', '남길 부분', [['xor', '반전'], ['and', '겹친 곳만'], ['exact1', '한 겹만'], ['atleast', 'k겹 이상'], ['or', '모두']], { primary: true }),
      P('symmetry', 'k', '최소 겹 수', { primary: true, show: (p) => p.combine === 'atleast' }),
      seg('symmetry', 'center', '중심', [['bbox', '형태 중심'], ['canvas', '단위 중심']]),
    ],
    skeleton: () => [
      seg('skeleton', 'arrange', '획 배치', [['inplace', '제자리'], ['explode', '획 펼치기'], ['unwind', '한 줄로 풀기']], { primary: true }),
      P('skeleton', 'rows', '풀린 줄 수', { primary: true, show: (p) => p.arrange === 'unwind' }),
      P('skeleton', 'stretch', '펼침 폭', { show: (p) => p.arrange !== 'inplace' }),
      P('skeleton', 'prune', '잔가지 정리'),
    ],
    weight: () => [
      seg('weight', 'render', '표현', [['fill', '면'], ['beads', '염주'], ['lines', '여러 줄']], { primary: true }),
      seg('weight', 'source', '굵기 규칙', [['original', '원래 굵기'], ['mono', '일정'], ['curve', '곡선에서 눌림'], ['nib', '펜 각도'], ['stroke', '획마다']], { primary: true }),
      { id: '_thick', label: '굵기', type: 'range', min: 0.05, max: 3.5, step: 0.01, primary: true, show: (p) => p.source !== 'original',
        get: (p) => (p.source === 'mono' ? p.max : (p.min + p.max) / 2), set: (p, v) => { if (p.source === 'mono') { p.max = v; return; } const c = Math.max(0, p.max - p.min); p.min = Math.max(0, v - c / 2); p.max = p.min + c; } },
      { id: '_contrast', label: '대비', type: 'range', min: 0, max: 3.5, step: 0.01, primary: true, show: (p) => ['curve', 'nib', 'stroke'].includes(p.source),
        get: (p) => p.max - p.min, set: (p, v) => { const t = (p.min + p.max) / 2; p.min = Math.max(0, t - v / 2); p.max = p.min + v; } },
      P('weight', 'gain', '굵기 배율', { primary: true, show: (p) => p.source === 'original' }),
      P('weight', 'nibAngle', '펜 각도', { primary: true, show: (p) => p.source === 'nib', handle: 'nib', unit: '°' }),
      P('weight', 'strokeW', '획마다 굵기', { type: 'text', primary: true, show: (p) => p.source === 'stroke' }),
      P('weight', 'quant', '굵기 단계', { primary: true, note: '0 = 연속' }),
      P('weight', 'beadGap', '구슬 간격', { primary: true, show: (p) => p.render === 'beads' }),
      P('weight', 'lines', '줄 수', { primary: true, show: (p) => p.render === 'lines' }),
      P('weight', 'lineW', '줄 굵기', { primary: true, show: (p) => p.render === 'lines' }),
      seg('weight', 'profile', '굵기 흐름', [['none', '그대로'], ['reverse', '뒤집기'], ['phase', '밀기']]),
      P('weight', 'phase', '밀기 정도', { show: (p) => p.profile === 'phase' }),
      P('weight', 'smooth', '부드러움'),
      seg('weight', 'pen', '펜 모양', [['round', '둥근'], ['square', '사각']], { show: (p) => p.render !== 'beads' }),
      P('weight', 'penAngle', '사각 펜 각도', { show: (p) => p.pen === 'square' && p.render !== 'beads', unit: '°' }),
      P('weight', 'stencil', '접합부 끊기', { type: 'check', show: (p) => p.render === 'fill' }),
      P('weight', 'stencilR', '끊는 크기', { show: (p) => p.stencil && p.render === 'fill' }),
    ],
    module: () => {
      const M = (path, label, o) => Object.assign({ id: path, label, get: (p) => getPath(p, path), set: (p, v) => setPath(p, path, v) }, o);
      const mod = (path, label, o) => M(path, label, Object.assign({ type: 'mod' }, o));
      return [
        { id: '_preset', label: '패턴', type: 'preset', primary: true, get: (p) => p.presetId || '', set: (p, v) => { const x = DF.Rules.PRESETS.find((q) => q.id === v); if (x) { p.rule = JSON.parse(JSON.stringify(x.rule)); p.presetId = v; } } },
        M('rule.grid', '칸 수', { type: 'range', min: 5, max: 48, step: 1, primary: true }),
        mod('rule.inside.mods.0', '모양', { primary: true }),
        mod('rule.inside.mods.1', '교대 모양', { primary: true, empty: true }),
        M('rule.inside.key', '교대 규칙', { type: 'select', primary: true, options: [['none', '고정'], ['depth', '깊이'], ['row', '행'], ['col', '열'], ['checker', '체커'], ['diag', '대각'], ['dir', '획 방향'], ['rand', '무작위']] }),
        M('rule.inside.rot', '회전', { type: 'select', primary: true, options: [['none', '없음'], ['dir', '획 방향 45°'], ['flow', '획 방향 연속'], ['checker', '체커 90°'], ['rand4', '무작위 90°'], ['row', '행마다'], ['col', '열마다']] }),
        M('rule.inside.scale', '모양 크기', { type: 'range', min: 0.1, max: 2, step: 0.01, primary: true, def: 1 }),
        mod('rule.outside.mods.0', '바탕 모양', { primary: true, empty: true }),
        M('rule.outside.scale', '바탕 크기', { type: 'range', min: 0.1, max: 2, step: 0.01, primary: true, def: 1, show: (p) => getPath(p, 'rule.outside.mods.0') }),
        M('rule.boundary.mode', '가장자리', { type: 'select', primary: true, options: [['center', '칸 단위'], ['round', '둥글게'], ['diag', '사선'], ['concave', '오목'], ['module', '모듈']] }),
        M('rule.inside.inv', '음각', { type: 'check' }),
        { id: '_halftone', label: '깊이에 따라 크기', type: 'check', get: (p) => !!getPath(p, 'rule.inside.depthScale'), set: (p, v) => setPath(p, 'rule.inside.depthScale', v ? { a: 0.15, b: 1.15 } : null) },
        M('rule.boundary.invert', '가장자리 바깥 채움', { type: 'check' }),
        mod('rule.counter.mods.0', '속공간 모양', { empty: true }),
        mod('rule.junction.mods.0', '접합부 모양', { empty: true }),
        mod('rule.terminal.mods.0', '끝점 모양', { empty: true }),
        M('char', '글리프 모양 문자', { type: 'text' }),
        M('rule.recursion.on', '재귀 (자기 자신 넣기)', { type: 'check' }),
        M('rule.recursion.grid', '재귀 칸 수', { type: 'range', min: 4, max: 20, step: 1, def: 9, show: (p) => getPath(p, 'rule.recursion.on') }),
        M('rule.seed', '무작위 시드', { type: 'range', min: 1, max: 999, step: 1, def: 1 }),
        { id: '_svg', label: 'SVG 모양 올리기', type: 'svg' },
      ];
    },
    combine: () => [
      P('combine', 'with', '합칠 대상', { type: 'ref', primary: true }),
      seg('combine', 'op', '연산', [['xor', '반전'], ['or', '합치기'], ['and', '겹친 곳만'], ['sub', '빼기'], ['rsub', '거꾸로 빼기']], { primary: true }),
      P('combine', 'dx', '대상 가로 위치', { primary: true, handle: 'offset' }),
      P('combine', 'dy', '대상 세로 위치', { primary: true, handle: 'offset' }),
    ],
    source: () => [],
  };
  const cache = {}; const facetsOf = (op) => (cache[op] = cache[op] || FACETS[op]());
  const facet = (op, id) => facetsOf(op).find((f) => f.id === id);

  /* ---------------- groups (skeleton + following weight = one 「획」 group) ---------------- */
  const GROUP_LABEL = { space: '여백', symmetry: '겹침', stroke: '획', skeleton: '골격', weight: '굵기', module: '모듈', combine: '합치기' };
  function groupsOf(steps) {
    const gs = [];
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].op === 'skeleton') { const g = { kind: 'stroke', steps: [i] }; while (i + 1 < steps.length && steps[i + 1].op === 'weight') g.steps.push(++i); gs.push(g); }
      else gs.push({ kind: steps[i].op, steps: [i] });
    }
    gs.forEach((g) => { g.label = GROUP_LABEL[g.kind]; });
    return gs;
  }

  /* ---------------- variation distributions ---------------- */
  const DIST = [['order', '순서대로'], ['sine', '사인파'], ['alt', '교대'], ['noise', '노이즈 흐름'], ['random', '무작위'], ['line', '행마다'], ['ttb', '위 → 아래'], ['ltr', '왼 → 오른'], ['center', '중심에서']];
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const sm = (t) => t * t * (3 - 2 * t); const v = (i, j) => hash(i * 7 + s, j * 13 + s * 3); const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1); const u = sm(xf), w = sm(yf); return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w; }
  /** t ∈ [0,1] for unit u among all units us */
  function distT(v, u, us) {
    const n = u.count, i = u.index, f = v.freq || 1;
    switch (v.dist) {
      case 'sine': return 0.5 - 0.5 * Math.cos((2 * Math.PI * f * i) / Math.max(1, n));
      case 'alt': return i % 2;
      case 'noise': return vnoise(u.nx * f * 4, u.ny * f * 4, v.seed || 7);
      case 'random': return hash(i + 1, (v.seed || 7) * 31);
      case 'line': return u.lineCount > 1 ? u.line / (u.lineCount - 1) : 0;
      case 'ttb': case 'ltr': case 'center': {
        const key = v.dist === 'ttb' ? 'ny' : 'nx';
        if (v.dist === 'center') { const cx = us.reduce((s, q) => s + q.nx, 0) / us.length, cy = us.reduce((s, q) => s + q.ny, 0) / us.length; const d = (q) => Math.hypot(q.nx - cx, q.ny - cy); const mx = Math.max(...us.map(d), 1e-6); return d(u) / mx; }
        const lo = Math.min(...us.map((q) => q[key])), hi = Math.max(...us.map((q) => q[key])); return hi > lo ? (u[key] - lo) / (hi - lo) : 0;
      }
      default: return n > 1 ? i / (n - 1) : 0;
    }
  }
  /** effective params of a step for one unit (base params + variations) */
  function effParams(step, u, us) {
    if (!step.vars || !Object.keys(step.vars).length || u.count < 2) return step.p;
    const p = JSON.parse(JSON.stringify(step.p));
    Object.entries(step.vars).forEach(([fid, v]) => {
      if (!v || !v.amt) return; const f = facet(step.op, fid); if (!f || f.type !== 'range') return;
      let val = f.get(step.p); if (val == null) val = f.def != null ? f.def : 0;
      val += v.amt * distT(v, u, us); val = Math.max(f.min, Math.min(f.max, val)); if (f.step >= 1) val = Math.round(val);
      f.set(p, val);
    });
    return p;
  }

  DF.Facets = { FACETS, facetsOf, facet, groupsOf, GROUP_LABEL, DIST, distT, effParams, getPath, setPath };
})();
