/* Glyphflow — ops.js
 * Typed structural operators, pipeline evaluation with per-step cache, and SVG output (curve-fitted).
 * Types: region (signed field + optional exact polys) · skeleton (strokes with width/tangent/curvature) · marks (final SVG).
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const G = () => DF.Geo;

  /* ---------------- small helpers ---------------- */
  const smoothArr = (a, w) => { if (!w) return a.slice(); return a.map((_, i) => { let s = 0, c = 0; for (let k = -w; k <= w; k++) { const j = i + k; if (j >= 0 && j < a.length) { s += a[j]; c++; } } return s / c; }); };
  const tang = (P, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const curv = (P, i) => { const a = P[Math.max(0, i - 3)], b = P[i], c = P[Math.min(P.length - 1, i + 3)]; const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]); let d = t2 - t1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return d / L; };
  function tangents(P) { const t = P.map((_, i) => tang(P, i)); for (let i = 1; i < t.length; i++) { while (t[i] - t[i - 1] > Math.PI) t[i] -= 2 * Math.PI; while (t[i] - t[i - 1] < -Math.PI) t[i] += 2 * Math.PI; } return smoothArr(t, 4); }
  const perim = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); } return s; };
  const clean = (loops, minA) => loops.filter((p) => { const ar = Math.abs(G().area(p)); return ar > (minA || 90) && ar / (perim(p) || 1) > 1.6; });
  const emptyField = (N) => G().newField(N, -50);
  function bboxOf(f) {
    const n = f.n, st = f.step; let x0 = n, y0 = n, x1 = -1, y1 = -1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (f.v[y * n + x] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return [400, 400, 600, 600];
    return [x0 * st, y0 * st, (x1 + 1) * st, (y1 + 1) * st];
  }
  function strokeWidth(f) { const P = clean(G().contours(f, 0)); let A = 0, L = 0; P.forEach((p) => { A += G().area(p); L += perim(p); }); return L ? Math.max(8, (2 * Math.abs(A)) / L) : 40; }
  // per-point interpolation over a concatenated profile
  const interp = (S, V, s) => { let lo = 0, hi = S.length - 1; if (s <= S[0]) return V[0]; if (s >= S[hi]) return V[hi]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const t = (s - S[lo]) / ((S[hi] - S[lo]) || 1); return V[lo] + (V[hi] - V[lo]) * t; };
  function region(f, extra) { const bb = bboxOf(f); return Object.assign({ type: 'region', f, bb, h: Math.max(40, bb[3] - bb[1]) }, extra || {}); }
  const regPolys = (v) => v.polys || clean(G().contours(v.f, 0), 40);
  function enclosure(mask, n, L, q) {
    q = q || {}; const cn = q.cn || 150, st = 1000 / n, cst = 1000 / cn, R = q.rays || 56; const E = new Float32Array(cn * cn);
    const dirs = []; for (let k = 0; k < R; k++) { const a = (k / R) * 2 * Math.PI; dirs.push([Math.cos(a), Math.sin(a)]); }
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
      const x = (i + 0.5) * cst, y = (j + 0.5) * cst;
      if (mask[Math.floor(y / st) * n + Math.floor(x / st)]) { E[j * cn + i] = 1; continue; }
      let acc = 0;
      const rs = Math.max(3, L / (q.steps || 40));
      for (const [dx, dy] of dirs) { for (let s = rs; s < L; s += rs) { const px = x + dx * s, py = y + dy * s; if (px < 0 || py < 0 || px >= 1000 || py >= 1000) break; if (mask[Math.floor(py / st) * n + Math.floor(px / st)]) { acc += 1 - s / L; break; } } }
      E[j * cn + i] = acc / R;
    }
    const f = G().newField(n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let gx = ((x + 0.5) * st) / cst - 0.5, gy = ((y + 0.5) * st) / cst - 0.5; gx = Math.max(0, Math.min(cn - 1.001, gx)); gy = Math.max(0, Math.min(cn - 1.001, gy));
      const i = Math.floor(gx), j = Math.floor(gy), a = gx - i, b = gy - j;
      f.v[y * n + x] = (E[j * cn + i] * (1 - a) + E[j * cn + i + 1] * a) * (1 - b) + (E[(j + 1) * cn + i] * (1 - a) + E[(j + 1) * cn + i + 1] * a) * b;
    }
    f.v = G().blur(f.v, n, Math.max(2, Math.round(4 * n / 400)));
    return f;
  }
  const transformField = (f, inv) => { const F = G().F; return F.fn(f.n, (x, y) => { const [u, v] = inv(x, y); return F.sample(f, u, v); }); };

  /* ---------------- operators ---------------- */
  const OPS = {};

  OPS.source = {
    label: '원본 글자', short: '원본', in: null, out: 'region',
    params: [
      { k: 'text', label: '글자', type: 'text', def: 'a', max: 6 },
      { k: 'font', label: '서체', type: 'font', def: 'inter-black' },
      { k: 'margin', label: '여백', type: 'range', min: 0.06, max: 0.34, step: 0.01, def: 0.17 },
      { k: 'tracking', label: '자간', type: 'range', min: -0.1, max: 0.4, step: 0.01, def: 0.08, show: (p) => Array.from(p.text || '').length > 1 },
    ],
    summary: (p) => `「${p.text}」 ${p.font}`,
    run(p, input, ctx) {
      const m = p.margin * 1000; const T = G().text(p.text || 'a', p.font, { box: [m, m, 1000 - m, 1000 - m], tracking: p.tracking });
      if (!T.all.length) throw new Error('이 서체에 없는 글자예요');
      return region(G().sdf(T.all, ctx.N), { polys: T.all, T });
    },
  };

  OPS.space = {
    label: '공간', short: '공간', in: 'region', out: 'region', family: '①',
    desc: '글자가 만든 빈 공간을 형태로 꺼냅니다.',
    params: [
      { k: 'mode', label: '추출 대상', type: 'select', def: 'aperture', options: [['counter', '카운터 (닫힌 속공간)'], ['aperture', '어퍼처 (열린 속공간)'], ['space', '카운터 + 어퍼처'], ['pocket', '깊은 주머니 (둘러싸임 문턱)'], ['mass', '질량 (형태 닫기 덩어리)'], ['density', '공간의 농도 (명도 단계)']] },
      { k: 'close', label: '닫기 반경', type: 'range', min: 0.05, max: 0.5, step: 0.01, def: 0.13, show: (p) => ['aperture', 'space', 'mass'].includes(p.mode), note: '글자 높이 대비' },
      { k: 'massMode', label: '질량 표현', type: 'select', def: 'negative', options: [['negative', '덩어리 − 글자 (음각)'], ['solid', '덩어리 + 글자']], show: (p) => p.mode === 'mass' },
      { k: 'reach', label: '둘러싸임 반경', type: 'range', min: 0.25, max: 1.2, step: 0.05, def: 0.6, show: (p) => p.mode === 'pocket' || p.mode === 'density' },
      { k: 'thresh', label: '문턱값', type: 'range', min: 0.1, max: 0.6, step: 0.01, def: 0.3, show: (p) => p.mode === 'pocket' },
      { k: 'levels', label: '단계 수', type: 'range', min: 2, max: 7, step: 1, def: 4, show: (p) => p.mode === 'density' },
      { k: 'top', label: '가장 짙은 문턱', type: 'range', min: 0.25, max: 0.7, step: 0.01, def: 0.44, show: (p) => p.mode === 'density' },
      { k: 'arrange', label: '배치', type: 'select', def: 'inplace', options: [['inplace', '제자리'], ['alphabet', '조각을 꺼내 한 줄로 정렬']] },
    ],
    summary: (p) => (OPS.space.params[0].options.find((o) => o[0] === p.mode) || [, ''])[1].split(' (')[0],
    run(p, v, ctx) {
      const g = G(), F = g.F, N = ctx.N; const U = v.f, h = v.h, Um = F.toMask(U);
      const counter = () => g.sdfMask(g.enclosed(Um, N), N);
      const closing = (r) => F.offset(F.resdf(F.offset(U, r)), -r);
      let out, tones = null;
      if (p.mode === 'counter') out = counter();
      else if (p.mode === 'aperture') out = F.and(closing(p.close * h), F.not(U), F.not(F.offset(counter(), 2)));
      else if (p.mode === 'space') out = F.and(F.or(closing(p.close * h), counter()), F.not(U));
      else if (p.mode === 'mass') { const m = F.or(closing(p.close * h), U); out = p.massMode === 'negative' ? F.sub(m, U) : m; }
      else {
        const E = enclosure(Um, N, p.reach * h, ctx.enc);
        if (p.mode === 'pocket') out = F.and(F.offset(E, -p.thresh), F.not(U));
        else {
          const K = Math.round(p.levels); tones = [];
          for (let i = 0; i < K; i++) { const t = 0.08 + ((p.top - 0.08) * i) / Math.max(1, K - 1); tones.push({ f: F.and(F.offset(E, -t), F.not(U)), tone: (i + 1) / (K + 0.6) }); }
          out = tones[0].f;
        }
      }
      if (p.arrange === 'alphabet') {
        const comps = g.components(F.toMask(out), N, Math.round(25 * (N / 400) ** 2)).map((cp) => ({ polys: clean(g.contours(g.sdfMask(cp.mask, N), 0)) })).filter((o) => o.polys.length);
        comps.forEach((o) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; o.polys.forEach((pp) => pp.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); })); o.bb = [a, b, c, d]; });
        comps.sort((q, r) => q.bb[0] - r.bb[0]);
        const H = comps.length > 8 ? 110 : 150, gap = 28, maxW = 820; const rows = [[]]; let w = 0;
        comps.forEach((o) => { const s = H / Math.max(1, o.bb[3] - o.bb[1]); const ww = (o.bb[2] - o.bb[0]) * s; if (w + ww > maxW && rows[rows.length - 1].length) { rows.push([]); w = 0; } rows[rows.length - 1].push({ o, s, ww }); w += ww + gap; });
        const polys = []; const y0 = 500 - (rows.length * (H + 60) - 60) / 2;
        rows.forEach((row, ri) => { const tw = row.reduce((s, r) => s + r.ww, 0) + gap * (row.length - 1); let x = 500 - tw / 2; row.forEach((r) => { g.xform(r.o.polys, (px, py) => [x + (px - r.o.bb[0]) * r.s, y0 + ri * (H + 60) + (py - r.o.bb[1]) * r.s]).forEach((q) => polys.push(q)); x += r.ww + gap; }); });
        return region(polys.length ? g.sdf(polys, N) : emptyField(N), { polys });
      }
      return region(out, tones ? { tones } : null);
    },
  };

  OPS.symmetry = {
    label: '대칭', short: '대칭', in: 'region', out: 'region', family: '②',
    desc: '같은 형태의 변환 사본들을 겹쳐 논리식으로 남길 부분을 고릅니다.',
    params: [
      { k: 'tf', label: '변환', type: 'select', def: 'mirrorX', options: [['mirrorX', '좌우 거울'], ['mirrorY', '상하 거울'], ['rotate', '회전 (사본 1개)'], ['rotN', 'N회전 (사본 여러 개)'], ['shift', '이동 (획 두께 단위)'], ['scale', '동심 축소']] },
      { k: 'angle', label: '회전각', type: 'range', min: 5, max: 180, step: 1, def: 90, show: (p) => p.tf === 'rotate' },
      { k: 'copies', label: '사본 수', type: 'range', min: 2, max: 8, step: 1, def: 3, show: (p) => ['rotN', 'shift', 'scale'].includes(p.tf) },
      { k: 'shift', label: '이동 거리', type: 'range', min: 0.2, max: 3, step: 0.05, def: 1, show: (p) => p.tf === 'shift', note: '획 두께 배수' },
      { k: 'shiftAngle', label: '이동 방향', type: 'range', min: 0, max: 180, step: 5, def: 0, show: (p) => p.tf === 'shift' },
      { k: 'ratio', label: '가장 작은 사본', type: 'range', min: 0.05, max: 0.9, step: 0.01, def: 0.2, show: (p) => p.tf === 'scale' },
      { k: 'combine', label: '결합', type: 'select', def: 'xor', options: [['xor', '패리티 (XOR)'], ['and', '핵 (모두 겹친 곳)'], ['or', '합집합'], ['exact1', '정확히 1겹'], ['atleast', 'k겹 이상']] },
      { k: 'k', label: 'k', type: 'range', min: 2, max: 7, step: 1, def: 2, show: (p) => p.combine === 'atleast' },
      { k: 'center', label: '중심', type: 'select', def: 'bbox', options: [['bbox', '형태의 중심'], ['canvas', '화면 중심']] },
    ],
    summary: (p) => (OPS.symmetry.params[0].options.find((o) => o[0] === p.tf) || [, ''])[1] + ' · ' + (OPS.symmetry.params[6].options.find((o) => o[0] === p.combine) || [, ''])[1].split(' (')[0],
    run(p, v, ctx) {
      const g = G(), F = g.F; const f = v.f;
      const cx = p.center === 'canvas' ? 500 : (v.bb[0] + v.bb[2]) / 2, cy = p.center === 'canvas' ? 500 : (v.bb[1] + v.bb[3]) / 2;
      const invs = [];
      const n = Math.round(p.copies);
      if (p.tf === 'mirrorX') invs.push(null, (x, y) => [2 * cx - x, y]);
      else if (p.tf === 'mirrorY') invs.push(null, (x, y) => [x, 2 * cy - y]);
      else if (p.tf === 'rotate') invs.push(null, g.rotAbout(cx, cy, -p.angle));
      else if (p.tf === 'rotN') for (let i = 0; i < n; i++) invs.push(i ? g.rotAbout(cx, cy, (-360 * i) / n) : null);
      else if (p.tf === 'shift') { const sw = strokeWidth(f) * p.shift, a = (p.shiftAngle * Math.PI) / 180; for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * sw; invs.push((x, y) => [x - Math.cos(a) * d, y - Math.sin(a) * d]); } }
      else if (p.tf === 'scale') for (let i = 0; i < n; i++) { const s = 1 - ((1 - p.ratio) * i) / Math.max(1, n - 1); invs.push(i ? g.scaleAbout(cx, cy, 1 / s) : null); }
      const fs = invs.map((inv) => (inv ? transformField(f, inv) : f));
      let out;
      switch (p.combine) {
        case 'and': out = F.and(...fs); break; case 'or': out = F.or(...fs); break;
        case 'exact1': out = F.exactK(fs, 1); break; case 'atleast': out = F.kth(fs, Math.min(fs.length, Math.round(p.k))); break;
        default: out = F.xorN(fs);
      }
      return region(out);
    },
  };

  OPS.skeleton = {
    label: '골격', short: '골격', in: 'region', out: 'skeleton', family: '③',
    desc: '영역의 중심선을 획으로 바꾸고 필순을 추정합니다. 펴거나 한 줄로 풀 수 있습니다.',
    params: [
      { k: 'prune', label: '가지 정리', type: 'range', min: 0.4, max: 2, step: 0.05, def: 1.0 },
      { k: 'arrange', label: '배치', type: 'select', def: 'inplace', options: [['inplace', '제자리'], ['explode', '획 분해 (한 획씩 펴서 나열)'], ['unwind', '한 줄로 풀기 (여러 행으로 접음)']] },
      { k: 'rows', label: '행 수', type: 'range', min: 1, max: 8, step: 1, def: 4, show: (p) => p.arrange === 'unwind' },
      { k: 'stretch', label: '펼침 폭', type: 'range', min: 0.4, max: 1, step: 0.01, def: 0.8, show: (p) => p.arrange !== 'inplace' },
    ],
    summary: (p) => ({ inplace: '제자리', explode: '획 분해', unwind: `한 줄로 · ${p.rows}행` })[p.arrange],
    run(p, v, ctx) {
      const g = G(); const polys = regPolys(v);
      if (!polys.length) throw new Error('골격을 만들 영역이 비어 있어요');
      const sk = g.skeleton(polys, { n: ctx.skN || 400, prune: p.prune }); let st = g.strokes(sk).filter((s) => s.pts.length > 2);
      if (!st.length) throw new Error('골격을 찾지 못했어요 — 가지 정리 값을 낮춰 보세요');
      st.forEach((s) => { s.th = tangents(s.pts); s.k = smoothArr(s.pts.map((_, i) => Math.abs(curv(s.pts, i))), 6); });
      const u = v.h * 0.052; let nodes = sk.nodes.filter((nd) => nd.deg >= 3);
      if (p.arrange === 'explode') {
        const W = 1000 * p.stretch, maxL = Math.max(...st.map((s) => s.len)), sc = W / maxL, gapY = Math.min(170, 720 / st.length);
        st = st.map((s, i) => { const y = 500 - ((st.length - 1) * gapY) / 2 + i * gapY; return Object.assign({}, s, { pts: s.cum.map((c) => [500 - W / 2 + c * sc, y]), r: s.r.map((r) => r * sc), cum: s.cum.map((c) => c * sc), len: s.len * sc, closed: false }); });
        nodes = [];
      } else if (p.arrange === 'unwind') {
        const S = [], R = [], K = [], TH = []; let off = 0; st.forEach((s) => { s.pts.forEach((_, j) => { S.push(off + s.cum[j]); R.push(s.r[j]); K.push(s.k[j]); TH.push(s.th[j]); }); off += s.len; S.push(off + 1e-3); R.push(0); K.push(0); TH.push(0); off += 14; });
        const total = off, rows = Math.round(p.rows), W = 1000 * p.stretch, sc = (W * rows) / total, rowH = Math.min(200, 760 / rows);
        st = [];
        for (let r = 0; r < rows; r++) { const y = 500 - ((rows - 1) * rowH) / 2 + r * rowH; const pts = [], rr = [], kk = [], tt = [], cum = []; for (let x = 0; x <= W; x += 2) { const s = (r * W + x) / sc; pts.push([500 - W / 2 + x, y]); rr.push(interp(S, R, s) * sc); kk.push(interp(S, K, s)); tt.push(interp(S, TH, s)); cum.push(x); } st.push({ pts, r: rr, k: kk, th: tt, cum, len: W, closed: false }); }
        nodes = [];
      }
      return { type: 'skeleton', st, u, nodes, h: v.h };
    },
  };

  OPS.weight = {
    label: '두께', short: '두께', in: 'skeleton', out: 'region', family: '④',
    desc: '골격에 새 두께 규칙으로 다시 잉크를 입힙니다. 원천 × 양자화 × 그리기 방식의 조합입니다.',
    params: [
      { k: 'source', label: '두께 원천', type: 'select', def: 'nib', options: [['original', '원래 두께'], ['mono', '일정 (모노라인)'], ['curve', '곡률 압력 (굽은 곳이 두꺼움)'], ['nib', '넓은 펜 각도'], ['stroke', '획별 무게']] },
      { k: 'gain', label: '배율', type: 'range', min: 0.3, max: 4, step: 0.05, def: 1, show: (p) => p.source === 'original' },
      { k: 'min', label: '최소 두께', type: 'range', min: 0, max: 2, step: 0.02, def: 0.25, show: (p) => p.source !== 'original' && p.source !== 'mono' },
      { k: 'max', label: p0 => (p0.source === 'mono' ? '두께' : '최대 두께'), type: 'range', min: 0.1, max: 4, step: 0.02, def: 1.6, show: (p) => p.source !== 'original' },
      { k: 'nibAngle', label: '펜 각도', type: 'range', min: -90, max: 90, step: 1, def: 30, show: (p) => p.source === 'nib' },
      { k: 'strokeW', label: '획별 무게 목록', type: 'text', def: '1.8, .4, 1.1, .3, .8', show: (p) => p.source === 'stroke' },
      { k: 'profile', label: '프로필 변형', type: 'select', def: 'none', options: [['none', '없음'], ['reverse', '획마다 역순'], ['phase', '위상 이동 (전체 길이 기준)']] },
      { k: 'phase', label: '위상', type: 'range', min: 0.05, max: 0.95, step: 0.01, def: 0.5, show: (p) => p.profile === 'phase' },
      { k: 'quant', label: '양자화 단계', type: 'range', min: 0, max: 6, step: 1, def: 0, note: '0 = 연속' },
      { k: 'smooth', label: '부드럽게', type: 'range', min: 0, max: 12, step: 1, def: 3 },
      { k: 'render', label: '그리기', type: 'select', def: 'fill', options: [['fill', '채움'], ['beads', '염주 (원 연속)'], ['lines', 'N중선']] },
      { k: 'beadGap', label: '구슬 간격', type: 'range', min: 0.6, max: 3, step: 0.05, def: 1, show: (p) => p.render === 'beads' },
      { k: 'lines', label: '선 수', type: 'range', min: 2, max: 7, step: 1, def: 3, show: (p) => p.render === 'lines' },
      { k: 'lineW', label: '선 굵기', type: 'range', min: 0.05, max: 0.8, step: 0.01, def: 0.2, show: (p) => p.render === 'lines' },
      { k: 'pen', label: '펜 모양', type: 'select', def: 'round', options: [['round', '둥근 펜'], ['square', '사각 펜']], show: (p) => p.render !== 'beads' },
      { k: 'penAngle', label: '사각 펜 각도', type: 'range', min: 0, max: 90, step: 1, def: 0, show: (p) => p.pen === 'square' && p.render !== 'beads' },
      { k: 'stencil', label: '접합부 절단 (스텐실)', type: 'check', def: false, show: (p) => p.render === 'fill' },
      { k: 'stencilR', label: '절단 반경', type: 'range', min: 0.6, max: 3, step: 0.05, def: 1.4, show: (p) => p.stencil && p.render === 'fill' },
    ],
    summary: (p) => { const s = (OPS.weight.params[0].options.find((o) => o[0] === p.source) || [, ''])[1].split(' (')[0]; return s + (p.quant ? ` × ${p.quant}단` : '') + (p.profile !== 'none' ? (p.profile === 'reverse' ? ' · 역순' : ' · 위상') : '') + (p.render !== 'fill' ? ' · ' + (p.render === 'beads' ? '염주' : `${p.lines}중선`) : ''); },
    run(p, v, ctx) {
      const g = G(), F = g.F, N = ctx.N, st = v.st, u = v.u;
      if (!st.length) return region(emptyField(N));
      let wl = []; if (p.source === 'stroke') { wl = String(p.strokeW).split(/[,\s]+/).map(Number).filter((x) => isFinite(x) && x >= 0); if (!wl.length) wl = [1]; }
      const wlMax = Math.max(...wl, 1e-6);
      const kmax = Math.max(...st.flatMap((s) => s.k), 1e-4) * 0.85; const rmax = Math.max(...st.flatMap((s) => s.r), 1e-3);
      const na = (p.nibAngle * Math.PI) / 180;
      let T = st.map((s, si) => s.pts.map((_, i) => {
        switch (p.source) {
          case 'original': return s.r[i] / rmax; case 'mono': return 1;
          case 'curve': return Math.min(1, s.k[i] / kmax); case 'nib': return Math.abs(Math.sin(s.th[i] - na));
          case 'stroke': return wl[si % wl.length] / wlMax; default: return 1;
        }
      }));
      if (p.profile === 'reverse') T = T.map((t) => t.slice().reverse());
      else if (p.profile === 'phase') {
        const S = [], V = []; let off = 0; st.forEach((s, si) => { s.cum.forEach((c, j) => { S.push(off + c); V.push(T[si][j]); }); off += s.len + 1e-3; });
        const L = off; T = st.map((s, si) => { const base = S[st.slice(0, si).reduce((a, x) => a + x.pts.length, 0)]; return s.cum.map((c) => interp(S, V, (base + c + p.phase * L) % L)); });
      }
      T = T.map((t) => smoothArr(t, Math.round(p.smooth)));
      const q = Math.round(p.quant); if (q >= 2) T = T.map((t) => t.map((x) => Math.min(q - 1, Math.floor(x * q)) / (q - 1)));
      const wOf = (t) => (p.source === 'original' ? rmax * p.gain * t : p.source === 'mono' ? u * p.max : u * (p.min + (p.max - p.min) * t));
      const W = T.map((t) => t.map(wOf));
      const pen = p.pen === 'square' && p.render !== 'beads' ? { square: true, angle: p.penAngle } : {};
      let out;
      if (p.render === 'beads') {
        const ls = []; st.forEach((s, si) => { let next = 0; for (let j = 0; j < s.pts.length; j++) { if (s.cum[j] < next) continue; const r = Math.max(1.5, W[si][j]); ls.push({ pts: [s.pts[j], s.pts[j]], w: [r * 0.92, r * 0.92] }); next = s.cum[j] + r * 2 * p.beadGap; } });
        out = g.inkField(ls, N);
      } else if (p.render === 'lines') {
        const n = Math.round(p.lines), ls = []; st.forEach((s, si) => { for (let k = 0; k < n; k++) { const o = n === 1 ? 0 : (k / (n - 1)) * 2 - 1; const pts = s.pts.map((pt, i) => [pt[0] - Math.sin(s.th[i]) * o * W[si][i], pt[1] + Math.cos(s.th[i]) * o * W[si][i]]); ls.push({ pts, w: pts.map(() => p.lineW * u) }); } });
        out = g.inkField(ls, N, pen);
      } else {
        out = g.inkField(st.map((s, si) => ({ pts: s.pts, w: W[si].map((w) => Math.max(0, w)) })), N, pen);
        if (p.stencil && v.nodes && v.nodes.length) out = F.sub(out, F.or(...v.nodes.map((nd) => F.circle(N, nd.x, nd.y, u * p.stencilR))));
      }
      return region(out);
    },
  };

  // merge single-contour same-fill paths into one nonzero path with clockwise winding:
  // removes anti-alias seams between cells and gives Illustrator one compound shape instead of hundreds
  function parseD(d) { const segs = []; const re = /([MLCZ])([^MLCZ]*)/g; let m, cur = null; while ((m = re.exec(d))) { const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : []; if (m[1] === 'M') { cur = [n[0], n[1]]; segs.push({ t: 'M', p: [cur] }); } else if (m[1] === 'L') { for (let i = 0; i < n.length; i += 2) segs.push({ t: 'L', p: [[n[i], n[i + 1]]] }); } else if (m[1] === 'C') { for (let i = 0; i < n.length; i += 6) segs.push({ t: 'C', p: [[n[i], n[i + 1]], [n[i + 2], n[i + 3]], [n[i + 4], n[i + 5]]] }); } } return segs; }
  function clockwise(d) {
    const segs = parseD(d); if (!segs.length) return d; const pts = segs.map((s) => s.p[s.p.length - 1]);
    let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A >= 0) return d; // already clockwise in screen space (y down)
    const out = [pts[pts.length - 1]]; let s2 = `M${pts[pts.length - 1].join(' ')}`;
    for (let i = segs.length - 1; i >= 1; i--) { const sg = segs[i], prev = segs[i - 1].p[segs[i - 1].p.length - 1]; if (sg.t === 'C') s2 += `C${sg.p[1].join(' ')} ${sg.p[0].join(' ')} ${prev.join(' ')}`; else s2 += `L${prev.join(' ')}`; }
    return s2 + 'Z';
  }
  function mergeSimple(svg) {
    return svg.replace(/(?:<path d="[^"]*" fill="#[0-9a-fA-F]{6}"(?: fill-rule="evenodd")?\/>)+/g, (run) => {
      const groups = new Map(), rest = []; const re = /<path d="([^"]*)" fill="(#[0-9a-fA-F]{6})"(?: fill-rule="evenodd")?\/>/g; let m;
      while ((m = re.exec(run))) { const subs = m[1].split('M').length - 1; if (subs === 1 && !/[a-zA-Y]/.test(m[1].replace(/[MLCZ]/g, ''))) { if (!groups.has(m[2])) groups.set(m[2], []); groups.get(m[2]).push(clockwise(m[1])); } else rest.push(m[0]); }
      return [...groups].map(([c, ds]) => `<path d="${ds.join('')}" fill="${c}"/>`).join('') + rest.join('');
    });
  }
  OPS.module = {
    label: '모듈', short: '모듈', in: 'region', out: 'marks', family: '⑤',
    desc: '영역을 격자로 해부해 칸마다 조건에 맞는 모듈을 놓습니다. 결과는 최종 마크입니다.',
    params: [], custom: true,
    defaults: () => ({ rule: JSON.parse(JSON.stringify(DF.Rules.PRESETS[0].rule)), char: 'a', presetId: 'E01' }),
    summary: (p) => { const pr = p.presetId && DF.Rules.PRESETS.find((x) => x.id === p.presetId); return pr ? `${pr.id} ${pr.name} · 격자 ${p.rule.grid}` : `사용자 규칙 · 격자 ${p.rule.grid}`; },
    run(p, v, ctx) {
      const polys = regPolys(v); if (!polys.length) throw new Error('모듈을 놓을 영역이 비어 있어요');
      const rule = Object.assign({ paper: 'none' }, p.rule, { paper: 'none', ink: ctx.ink, seed: p.rule.seed || 1 });
      const svg = DF.Rules.render({ field: v.f, polys }, rule);
      return { type: 'marks', svg: mergeSimple(svg.replace(/<rect[^>]*data-paper[^>]*\/>/g, '')) };
    },
  };

  OPS.combine = {
    label: '합치기', short: '합치기', in: 'region', out: 'region', family: '⊕',
    desc: '지금까지의 결과를 앞 단계의 다른 결과와 논리 연산합니다.',
    params: [
      { k: 'with', label: '합칠 대상', type: 'stepref', def: 0 },
      { k: 'op', label: '연산', type: 'select', def: 'xor', options: [['xor', 'XOR (반전)'], ['or', '합집합'], ['and', '교집합'], ['sub', '현재 − 대상'], ['rsub', '대상 − 현재']] },
      { k: 'dx', label: '대상 가로 이동', type: 'range', min: -300, max: 300, step: 1, def: 0 },
      { k: 'dy', label: '대상 세로 이동', type: 'range', min: -300, max: 300, step: 1, def: 0 },
    ],
    summary: (p) => `${({ xor: 'XOR', or: '합집합', and: '교집합', sub: '빼기', rsub: '역빼기' })[p.op]} · ${p.with === 0 ? '원본' : p.with + '단계'}`,
    run(p, v, ctx) {
      const F = G().F; const ref = ctx.ref ? ctx.ref(p.with) : ctx.outputs[p.with];
      if (!ref || ref.type !== 'region') throw new Error('합칠 대상은 앞쪽의 영역 단계여야 해요');
      let b = ref.f; if (p.dx || p.dy) b = transformField(b, (x, y) => [x - p.dx, y - p.dy]);
      const a = v.f; let out;
      switch (p.op) { case 'or': out = F.or(a, b); break; case 'and': out = F.and(a, b); break; case 'sub': out = F.sub(a, b); break; case 'rsub': out = F.sub(b, a); break; default: out = F.xor(a, b); }
      return region(out);
    },
  };

  const ORDER = ['space', 'symmetry', 'skeleton', 'weight', 'module', 'combine'];
  const TYPE_LABEL = { region: '영역', skeleton: '골격', marks: '마크' };

  function defaults(op) {
    const O = OPS[op]; if (O.defaults) return O.defaults();
    const p = {}; O.params.forEach((d) => { p[d.k] = d.def; }); return p;
  }
  function makeStep(op, p) { return { uid: Math.random().toString(36).slice(2, 9), op, p: Object.assign(defaults(op), p || {}), display: op === 'source' ? 'off' : 'off' }; }

  /* ---------------- evaluation with cache ---------------- */
  const cache = new Map(); const CACHE_MAX = 80;
  function key(steps, i, N) { return N + '|' + JSON.stringify(steps.slice(0, i + 1).map((s) => [s.op, s.p])); }
  /** evaluate steps; returns {outputs[], types[], errors[], lastValid} */
  function evaluate(steps, o) {
    o = o || {}; const N = o.N || 400, upto = o.upto == null ? steps.length - 1 : o.upto;
    const ctx = { N, outputs: [], ink: o.ink || '#111111' }; const types = [], errors = [], times = [];
    let lastValid = -1;
    for (let i = 0; i <= upto; i++) {
      const s = steps[i], O = OPS[s.op]; const prev = i ? ctx.outputs[i - 1] : null;
      if (i === 0 && s.op !== 'source') { errors[i] = '첫 단계는 원본 글자여야 해요'; break; }
      if (i > 0) {
        if (!prev) { errors[i] = '앞 단계 오류'; break; }
        if (prev.type !== O.in) { errors[i] = `${TYPE_LABEL[O.in]}을 받는 단계인데 앞 단계가 ${TYPE_LABEL[prev.type]}을 내보내요`; break; }
      }
      const k = key(steps, i, N) + (s.op === 'module' ? '|' + ctx.ink : '');
      let out = cache.get(k);
      const t0 = performance.now();
      if (!out) {
        try { out = O.run(s.p, prev, ctx); } catch (e) { console.warn(e); errors[i] = e.message || String(e); break; }
        cache.set(k, out); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      }
      times[i] = performance.now() - t0;
      ctx.outputs[i] = out; types[i] = out.type; lastValid = i;
    }
    return { outputs: ctx.outputs, types, errors, times, lastValid };
  }
  function outType(steps, i) { // static type of step i (without running)
    let t = null; for (let j = 0; j <= i; j++) { const O = OPS[steps[j].op]; if (j && O.in !== t) return null; t = O.out; } return t;
  }

  /* ---------------- curve fitting (Schneider) ---------------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
  const bez = (c, t) => { const mt = 1 - t; return add(add(mul(c[0], mt * mt * mt), mul(c[1], 3 * mt * mt * t)), add(mul(c[2], 3 * mt * t * t), mul(c[3], t * t * t))); };
  function chordParam(d) { const u = [0]; for (let i = 1; i < d.length; i++) u.push(u[i - 1] + Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1])); const L = u[u.length - 1] || 1; return u.map((x) => x / L); }
  function genBez(d, u, t1, t2) {
    const p0 = d[0], p3 = d[d.length - 1]; let C00 = 0, C01 = 0, C11 = 0, X0 = 0, X1 = 0;
    for (let i = 0; i < d.length; i++) { const t = u[i], mt = 1 - t; const A1 = mul(t1, 3 * mt * mt * t), A2 = mul(t2, 3 * mt * t * t); C00 += dot(A1, A1); C01 += dot(A1, A2); C11 += dot(A2, A2); const tmp = sub(d[i], add(mul(p0, mt * mt * mt + 3 * mt * mt * t), mul(p3, 3 * mt * t * t + t * t * t))); X0 += dot(A1, tmp); X1 += dot(A2, tmp); }
    const det = C00 * C11 - C01 * C01; let al = det ? (X0 * C11 - X1 * C01) / det : 0, ar = det ? (C00 * X1 - C01 * X0) / det : 0;
    const seg = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), eps = 1e-6 * seg;
    if (al < eps || ar < eps || al > seg * 1.1 || ar > seg * 1.1) { al = ar = seg / 3; }
    return [p0, add(p0, mul(t1, al)), add(p3, mul(t2, ar)), p3];
  }
  function maxErr(d, c, u) { let m = 0, at = Math.floor(d.length / 2); for (let i = 1; i < d.length - 1; i++) { const p = bez(c, u[i]); const e = (p[0] - d[i][0]) ** 2 + (p[1] - d[i][1]) ** 2; if (e > m) { m = e; at = i; } } return [m, at]; }
  function newton(c, p, t) { const mt = 1 - t; const q = bez(c, t); const q1 = add(add(mul(sub(c[1], c[0]), 3 * mt * mt), mul(sub(c[2], c[1]), 6 * mt * t)), mul(sub(c[3], c[2]), 3 * t * t)); const q2 = add(mul(add(sub(c[2], mul(c[1], 2)), c[0]), 6 * mt), mul(add(sub(c[3], mul(c[2], 2)), c[1]), 6 * t)); const num = dot(sub(q, p), q1), den = dot(q1, q1) + dot(sub(q, p), q2); return den ? Math.max(0, Math.min(1, t - num / den)) : t; }
  function fitCubic(d, t1, t2, err, out, depth) {
    if (d.length === 2) { const dist = Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1]) / 3; out.push([d[0], add(d[0], mul(t1, dist)), add(d[1], mul(t2, dist)), d[1]]); return; }
    let u = chordParam(d), c = genBez(d, u, t1, t2), [e, split] = maxErr(d, c, u); const e2 = err * err;
    if (e < e2) { out.push(c); return; }
    if (e < e2 * 9) { for (let it = 0; it < 4; it++) { u = u.map((t, i) => newton(c, d[i], t)); c = genBez(d, u, t1, t2); [e, split] = maxErr(d, c, u); if (e < e2) { out.push(c); return; } } }
    if (depth > 14 || d.length < 4) { out.push(c); return; }
    const tc = norm(sub(d[split - 1], d[split + 1]));
    fitCubic(d.slice(0, split + 1), t1, tc, err, out, depth + 1); fitCubic(d.slice(split), mul(tc, -1), t2, err, out, depth + 1);
  }
  function fitLoop(P, err) {
    const n = P.length; if (n < 4) return 'M' + P.map((q) => q.map(G().fm).join(' ')).join('L') + 'Z';
    // corners: turn angle over ~6 units of arc
    const cum = [0]; for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
    const L = cum[n]; const W = Math.min(7, L / 8);
    const nb = (i, dir) => { let j = i, s = 0; for (let k = 0; k < n && s < W; k++) { const jn = (j + dir + n) % n; s += Math.hypot(P[jn][0] - P[j][0], P[jn][1] - P[j][1]); j = jn; } return j; };
    const corners = [];
    for (let i = 0; i < n; i++) { const a = P[nb(i, -1)], b = P[i], c = P[nb(i, 1)]; const v1 = norm(sub(b, a)), v2 = norm(sub(c, b)); const turn = Math.acos(Math.max(-1, Math.min(1, dot(v1, v2)))); if (turn > 1.0) corners.push([i, turn]); }
    // non-max suppression
    const cs = []; corners.forEach(([i, t]) => { const a = corners.find(([j, s]) => j !== i && s > t && Math.min(Math.abs(j - i), n - Math.abs(j - i)) < 4); if (!a) cs.push(i); });
    const segs = []; const fm = G().fm;
    const chain = (a, b) => { const d = []; for (let i = a; ; i = (i + 1) % n) { d.push(P[i]); if (i === b) break; } return d; };
    const tanAt = (i, dir) => norm(sub(P[nb(i, dir)], P[i]));
    if (!cs.length) { const d = P.concat([P[0]]); const t = norm(sub(P[1], P[n - 1])); fitCubic(d, t, mul(t, -1), err, segs, 0); }
    else for (let k = 0; k < cs.length; k++) { const a = cs[k], b = cs[(k + 1) % cs.length]; const d = chain(a, b === a ? (a - 1 + n) % n : b); if (d.length < 2) continue; fitCubic(d, tanAt(a, 1), tanAt(b, -1), err, segs, 0); }
    if (!segs.length) return '';
    let s = `M${fm(segs[0][0][0])} ${fm(segs[0][0][1])}`; segs.forEach((c) => { s += `C${fm(c[1][0])} ${fm(c[1][1])} ${fm(c[2][0])} ${fm(c[2][1])} ${fm(c[3][0])} ${fm(c[3][1])}`; }); return s + 'Z';
  }
  function fieldPath(f, o) {
    o = o || {}; let loops = clean(G().contours(f, 0), o.minA); let err = Math.max(0.35, 0.32 * f.step);
    if (o.xf) { loops = loops.map((p) => p.map(o.xf)); err *= o.scale || 1; }
    return loops.map((p) => (o.curves === false ? G().polysD([p]) : fitLoop(p, err))).join('');
  }

  /* ---------------- SVG rendering of a value ---------------- */
  const mix = (a, b, t) => { const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const A = h(a), B = h(b); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join(''); };
  function valueSVG(v, style, col, o) {
    o = o || {}; const ink = col.ink, paper = col.paper;
    if (!v) return '';
    if (v.type === 'marks') return style === 'off' ? '' : style === 'gray' ? `<g opacity="0.25">${v.svg}</g>` : v.svg;
    if (v.type === 'skeleton') { if (style === 'off') return ''; const d = v.st.map((s) => G().lineD(s.pts)).join(''); return `<path d="${d}" fill="none" stroke="${style === 'black' ? ink : mix(ink, paper, 0.55)}" stroke-width="${style === 'black' ? 3 : 1.6}" stroke-linecap="round" stroke-linejoin="round"/>`; }
    if (style === 'off') return '';
    if (style === 'outline') return `<path d="${fieldPath(v.f, o)}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (v.tones && style === 'black') return v.tones.map((t) => `<path d="${fieldPath(t.f, o)}" fill="${mix(paper, ink, t.tone)}" fill-rule="evenodd"/>`).join('');
    return `<path d="${fieldPath(v.f, o)}" fill="${style === 'gray' ? mix(paper, ink, 0.2) : ink}" fill-rule="evenodd"/>`;
  }
  /** composite: earlier steps with display != off under, final (upto) on top in black */
  function composeSVG(steps, res, upto, col, o) {
    o = o || {}; const layers = [];
    const last = Math.min(upto, res.lastValid);
    for (let i = 0; i <= last; i++) {
      const style = i === last ? 'black' : steps[i].display || 'off';
      const svg = valueSVG(res.outputs[i], style, col, o);
      if (svg) layers.push({ i, name: `${String(i).padStart(2, '0')}_${OPS[steps[i].op].label}${i === last ? '_결과' : ''}`, svg });
    }
    return layers;
  }

  DF.Ops = { region, emptyField, OPS, ORDER, TYPE_LABEL, defaults, makeStep, evaluate, outType, composeSVG, valueSVG, fieldPath, mix, cache, clean, RANGE_FIX: true };
})();
