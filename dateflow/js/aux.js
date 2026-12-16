/* Dateflow — aux.js : auxiliary graphics (free shapes + data-bound graphics) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const R = Math.PI / 180;
  const P = (k, label, def, min, max, step, extra) => Object.assign({ k, label, def, min, max, step: step || 1 }, extra || {});
  const S = (k, label, def, options) => ({ k, label, def, type: 'select', options });
  const T = (k, label, def) => ({ k, label, def, type: 'text' });
  const fmt = (n) => DF.Render.fmt(n);
  const GROUP = S('group', '그룹 기준', 'none', [['none', '전체 하나'], ['week', '주차별'], ['weekday', '요일별'], ['month', '월별']]);
  const KIND = S('target', '대상', 'day', [['day', '날짜'], ['weekday', '요일'], ['week', '주차'], ['all', '전체 문자']]);

  const TYPES = {
    line: { name: '직선 Line', free: true, params: [P('x1', 'x1', 60, -9999, 9999, 0.5), P('y1', 'y1', 100, -9999, 9999, 0.5), P('x2', 'x2', 780, -9999, 9999, 0.5), P('y2', 'y2', 100, -9999, 9999, 0.5)] },
    hline: { name: '가로선 (전폭)', free: true, params: [P('y', 'y 위치', 120, -9999, 9999, 0.5), P('inset', '좌우 여백', 40, -2000, 2000, 0.5)] },
    vline: { name: '세로선 (전고)', free: true, params: [P('x', 'x 위치', 120, -9999, 9999, 0.5), P('inset', '상하 여백', 40, -2000, 2000, 0.5)] },
    rect: { name: '사각형 Rect', free: true, params: [P('x', 'x', 100, -9999, 9999, 0.5), P('y', 'y', 100, -9999, 9999, 0.5), P('w', '가로', 300, 0, 9999, 0.5), P('h', '세로', 200, 0, 9999, 0.5), P('rot', '회전', 0, -360, 360, 0.5), P('r', '모서리', 0, 0, 999, 0.5)] },
    ellipse: { name: '원 · 타원 Ellipse', free: true, params: [P('cx', '중심 x', 420, -9999, 9999, 0.5), P('cy', '중심 y', 590, -9999, 9999, 0.5), P('rx', '가로 반지름', 200, 0, 9999, 0.5), P('ry', '세로 반지름', 200, 0, 9999, 0.5)] },
    dot: { name: '점 Dot', free: true, params: [P('cx', '중심 x', 420, -9999, 9999, 0.5), P('cy', '중심 y', 590, -9999, 9999, 0.5), P('r', '반지름', 30, 0, 9999, 0.5)] },
    ticks: { name: '원형 눈금 Ticks', free: true, params: [P('cx', '중심 x (0–1)', 0.5, -2, 3, 0.001), P('cy', '중심 y (0–1)', 0.5, -2, 3, 0.001), P('r', '반지름', 330, 0, 9999, 0.5), P('n', '눈금 수', 60, 1, 2000, 1), P('len', '눈금 길이', 12, -999, 999, 0.5), P('major', 'N마다 긴 눈금', 5, 0, 500, 1), P('majorLen', '긴 눈금 길이', 26, -999, 999, 0.5), P('a0', '시작 각도', 0, -720, 720, 0.5), P('span', '범위 각도', 360, 0, 720, 0.5)] },
    ruler: { name: '직선 눈금 Ruler', free: true, params: [P('x', 'x', 420, -9999, 9999, 0.5), P('y', 'y', 100, -9999, 9999, 0.5), P('len', '길이', 900, 0, 9999, 0.5), P('angle', '방향 각도', 90, -360, 360, 0.5), P('n', '눈금 수', 31, 1, 2000, 1), P('tick', '눈금 길이', 10, -999, 999, 0.5), P('major', 'N마다 긴 눈금', 7, 0, 500, 1), P('majorLen', '긴 눈금 길이', 22, -999, 999, 0.5), P('axis', '축선 표시', 1, 0, 1, 1)] },
    border: { name: '테두리 Border', free: true, params: [P('inset', '안쪽 여백', 24, -2000, 2000, 0.5), P('r', '모서리', 0, 0, 999, 0.5)] },
    grid: { name: '그리드 선 Grid', free: true, params: [P('cols', '열 수', 7, 1, 200, 1), P('rows', '행 수', 6, 1, 200, 1), P('inset', '여백', 40, -2000, 2000, 0.5)] },
    text: { name: '사용자 텍스트 Text', free: true, params: [T('text', '내용', 'DATEFLOW'), P('x', 'x', 40, -9999, 9999, 0.5), P('y', 'y', 60, -9999, 9999, 0.5), P('size', '크기', 14, 1, 4000, 0.5), P('rot', '회전', 0, -360, 360, 0.5), P('tracking', '자간', 0, -500, 3000, 1), { k: 'font', label: '서체', def: 'inter', type: 'font' }, S('align', '정렬', 'left', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']])] },
    svg: { name: 'SVG 그래픽', free: true, params: [P('x', 'x', 420, -9999, 9999, 0.5), P('y', 'y', 590, -9999, 9999, 0.5), P('scale', '배율', 1, 0, 100, 0.01), P('rot', '회전', 0, -360, 360, 0.5), P('useColor', '선/면 색 덮어쓰기', 0, 0, 1, 1)] },
    connect: { name: '날짜 연결선 Connect', bound: true, params: [KIND, GROUP, P('smooth', '곡선 스무딩', 0, 0, 1, 1), P('close', '닫힌 경로', 0, 0, 1, 1)] },
    itemTicks: { name: '날짜별 눈금 Item Ticks', bound: true, params: [KIND, S('dir', '방향', 'radial', [['radial', '중심 방사'], ['angle', '고정 각도'], ['item', '글자 회전 방향']]), P('angle', '고정 각도', 0, -360, 360, 0.5), P('len', '길이', 14, -2000, 2000, 0.5), P('offset', '시작 오프셋', 30, -2000, 2000, 0.5), P('cx', '방사 중심 x (0–1)', 0.5, -2, 3, 0.001), P('cy', '방사 중심 y (0–1)', 0.5, -2, 3, 0.001)] },
    itemBox: { name: '날짜 테두리 상자 Boxes', bound: true, params: [KIND, P('pad', '여백', 4, -200, 400, 0.5), S('style', '형태', 'box', [['box', '사각형'], ['circle', '원'], ['underline', '밑줄'], ['left', '왼쪽 선']])] },
    itemDot: { name: '날짜 점 Dots', bound: true, params: [KIND, P('r', '반지름', 2.5, 0, 500, 0.1), P('dx', '오프셋 x', 0, -2000, 2000, 0.5), P('dy', '오프셋 y', 0, -2000, 2000, 0.5), S('only', '대상 날짜', 'all', [['all', '전체'], ['hol', '공휴일'], ['sun', '일요일'], ['offday', '주말+공휴일'], ['hi', '강조 날짜']])] },
    groupBox: { name: '그룹 구분선 Dividers', bound: true, params: [KIND, S('group', '그룹 기준', 'week', [['week', '주차별'], ['weekday', '요일별'], ['month', '월별']]), S('style', '형태', 'underline', [['box', '상자'], ['underline', '아래 선'], ['overline', '위 선'], ['left', '왼쪽 선']]), P('pad', '여백', 6, -400, 400, 0.5), P('extend', '선 연장', 0, -2000, 2000, 0.5)] },
  };

  let uidc = 0;
  function create(type, state) {
    const d = TYPES[type]; const p = {};
    d.params.forEach((q) => { p[q.k] = q.def; });
    if (state && d.free) {
      const W = state.canvas.w, H = state.canvas.h;
      if (type === 'ellipse' || type === 'dot') { p.cx = W / 2; p.cy = H / 2; }
      if (type === 'line') { p.x1 = W * 0.08; p.x2 = W * 0.92; p.y1 = p.y2 = H * 0.1; }
      if (type === 'svg') { p.x = W / 2; p.y = H / 2; }
      if (type === 'ruler') { p.x = W * 0.5; p.y = H * 0.1; p.len = H * 0.8; }
    }
    return { uid: 'a' + Date.now().toString(36) + (uidc++), type, on: true, front: false, open: true, p, stroke: '#111111', fill: type === 'dot' || type === 'itemDot' ? '#111111' : 'none', sw: 1, op: 1, dash: '' };
  }

  function targets(scene, kind) {
    return scene.items.filter((it) => !it.hidden && (kind === 'all' ? true : it.kind === kind));
  }
  function groupKey(it, g) { const e = it.el; return g === 'week' ? 'w' + (e.mi || 0) + ':' + (e.rowG != null ? e.rowG : e.row) : g === 'weekday' ? 'c' + e.col : g === 'month' ? 'm' + (e.mi || 0) : 'all'; }
  const poly = (pts, close) => pts.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]).concat(close ? [['Z']] : []);
  function ellipseSegs(cx, cy, rx, ry) {
    const k = 0.5522847498;
    return [['M', cx + rx, cy], ['C', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry], ['C', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy], ['C', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry], ['C', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ['Z']];
  }
  function rectSegs(x, y, w, h, rot, r) {
    const c = Math.cos(rot * R), s = Math.sin(rot * R), cx = x + w / 2, cy = y + h / 2;
    const tf = (px, py) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c];
    if (!r) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((q) => tf(q[0], q[1])), true);
    r = Math.min(r, w / 2, h / 2); const k = 0.5522847498 * r;
    const pts = [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - r + k, y, x + w, y + r - k, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h], ['L', x + r, y + h], ['C', x + r - k, y + h, x, y + h - r + k, x, y + h - r], ['L', x, y + r], ['C', x, y + r - k, x + r - k, y, x + r, y], ['Z']];
    return pts.map((sg) => { if (sg[0] === 'Z') return sg; const o = [sg[0]]; for (let i = 1; i < sg.length; i += 2) o.push(...tf(sg[i], sg[i + 1])); return o; });
  }
  function smoothPts(pts) {
    if (pts.length < 3) return pts; const out = [];
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); } }
    out.push(pts[pts.length - 1]); return out;
  }
  const center = (it) => (it.bbox ? [it.bbox.x + it.bbox.w / 2, it.bbox.y + it.bbox.h / 2] : [it.x, it.y]);

  function computeOne(a, state, scene) {
    const p = Object.assign({}, a.p); TYPES[a.type].params.forEach((q) => { if (p[q.k] === undefined) p[q.k] = q.def; });
    const W = scene.W, H = scene.H; const segs = [];
    let fillable = true; let extra = null;
    switch (a.type) {
      case 'line': segs.push(['M', p.x1, p.y1], ['L', p.x2, p.y2]); fillable = false; break;
      case 'hline': segs.push(['M', p.inset, p.y], ['L', W - p.inset, p.y]); fillable = false; break;
      case 'vline': segs.push(['M', p.x, p.inset], ['L', p.x, H - p.inset]); fillable = false; break;
      case 'rect': segs.push(...rectSegs(p.x, p.y, p.w, p.h, p.rot, p.r)); break;
      case 'ellipse': segs.push(...ellipseSegs(p.cx, p.cy, p.rx, p.ry)); break;
      case 'dot': segs.push(...ellipseSegs(p.cx, p.cy, p.r, p.r)); break;
      case 'border': segs.push(...rectSegs(p.inset, p.inset, W - 2 * p.inset, H - 2 * p.inset, 0, p.r)); break;
      case 'grid': { const x0 = p.inset, y0 = p.inset, w = W - 2 * p.inset, h = H - 2 * p.inset; for (let i = 0; i <= p.cols; i++) segs.push(['M', x0 + (w * i) / p.cols, y0], ['L', x0 + (w * i) / p.cols, y0 + h]); for (let j = 0; j <= p.rows; j++) segs.push(['M', x0, y0 + (h * j) / p.rows], ['L', x0 + w, y0 + (h * j) / p.rows]); fillable = false; break; }
      case 'ticks': {
        const cx = W * p.cx, cy = H * p.cy;
        for (let i = 0; i < p.n; i++) { const full = Math.abs(p.span) >= 359.9; const th = (p.a0 + p.span * (i / (full ? p.n : Math.max(1, p.n - 1)))) * R; const L = p.major && i % p.major === 0 ? p.majorLen : p.len; const s = Math.sin(th), c = -Math.cos(th); segs.push(['M', cx + s * p.r, cy + c * p.r], ['L', cx + s * (p.r + L), cy + c * (p.r + L)]); }
        fillable = false; break;
      }
      case 'ruler': {
        const th = p.angle * R, ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux;
        const x0 = p.x - ux * p.len / 2 * 0, y0 = p.y;
        if (p.axis) segs.push(['M', x0, y0], ['L', x0 + ux * p.len, y0 + uy * p.len]);
        for (let i = 0; i < p.n; i++) { const t = p.n <= 1 ? 0 : i / (p.n - 1); const L = p.major && i % p.major === 0 ? p.majorLen : p.tick; const bx = x0 + ux * p.len * t, by = y0 + uy * p.len * t; segs.push(['M', bx, by], ['L', bx + nx * L, by + ny * L]); }
        fillable = false; break;
      }
      case 'text': {
        const sh = DF.Fonts.shape(String(p.text || ''), p.font || 'inter', { tracking: p.tracking });
        if (sh.ok) {
          const ax = p.align === 'center' ? sh.width / 2 : p.align === 'right' ? sh.width : 0;
          const c = Math.cos(p.rot * R), s = Math.sin(p.rot * R);
          const tf = (x, y) => { const u = (x - ax) * p.size, v = y * p.size; return [p.x + u * c - v * s, p.y + u * s + v * c]; };
          DF.Render.toCubics(sh.cmds).forEach((sp) => { segs.push(['M', ...tf(sp.start[0], sp.start[1])]); sp.segs.forEach((g) => segs.push(['C', ...tf(g[0], g[1]), ...tf(g[2], g[3]), ...tf(g[4], g[5])])); if (sp.closed) segs.push(['Z']); });
        }
        extra = { isText: true }; break;
      }
      case 'svg': {
        extra = { svg: a.svg || null, p }; break;
      }
      case 'connect': {
        const list = targets(scene, p.target); const groups = new Map();
        list.forEach((it) => { const k = groupKey(it, p.group); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); });
        groups.forEach((g) => { g.sort((x, y) => (x.el.seq != null && y.el.seq != null ? x.el.seq - y.el.seq : x.index - y.index)); let pts = g.map(center); if (p.smooth) pts = smoothPts(pts); if (pts.length > 1) segs.push(...poly(pts, !!p.close)); });
        fillable = !!p.close; break;
      }
      case 'itemTicks': {
        const cx = W * p.cx, cy = H * p.cy;
        targets(scene, p.target).forEach((it) => {
          const [x, y] = center(it);
          let th = p.dir === 'radial' ? Math.atan2(y - cy, x - cx) : p.dir === 'item' ? (it.rot - 90) * R : p.angle * R;
          const ux = Math.cos(th), uy = Math.sin(th);
          segs.push(['M', x + ux * p.offset, y + uy * p.offset], ['L', x + ux * (p.offset + p.len), y + uy * (p.offset + p.len)]);
        });
        fillable = false; break;
      }
      case 'itemBox': {
        targets(scene, p.target).forEach((it) => {
          const b = it.bbox; if (!b) return; const x = b.x - p.pad, y = b.y - p.pad, w = b.w + 2 * p.pad, h = b.h + 2 * p.pad;
          if (p.style === 'circle') segs.push(...ellipseSegs(x + w / 2, y + h / 2, Math.max(w, h) / 2, Math.max(w, h) / 2));
          else if (p.style === 'underline') segs.push(['M', x, y + h], ['L', x + w, y + h]);
          else if (p.style === 'left') segs.push(['M', x, y], ['L', x, y + h]);
          else segs.push(...rectSegs(x, y, w, h, 0, 0));
        });
        fillable = p.style === 'box' || p.style === 'circle'; break;
      }
      case 'itemDot': {
        targets(scene, p.target).forEach((it) => {
          const e = it.el;
          if (p.only === 'hol' && !e.hol) return; if (p.only === 'sun' && !e.sun) return; if (p.only === 'hi' && !e.hi) return; if (p.only === 'offday' && !(e.sat || e.sun || e.hol)) return;
          const [x, y] = center(it); segs.push(...ellipseSegs(x + p.dx, y + p.dy, p.r, p.r));
        });
        break;
      }
      case 'groupBox': {
        const groups = new Map();
        targets(scene, p.target).forEach((it) => { if (!it.bbox) return; const k = groupKey(it, p.group); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); });
        groups.forEach((g) => {
          let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; g.forEach((it) => { a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
          a -= p.pad; b -= p.pad; c += p.pad; d += p.pad;
          if (p.style === 'box') segs.push(...rectSegs(a, b, c - a, d - b, 0, 0));
          else if (p.style === 'underline') segs.push(['M', a - p.extend, d], ['L', c + p.extend, d]);
          else if (p.style === 'overline') segs.push(['M', a - p.extend, b], ['L', c + p.extend, b]);
          else segs.push(['M', a, b - p.extend], ['L', a, d + p.extend]);
        });
        fillable = p.style === 'box'; break;
      }
    }
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    segs.forEach((s) => { for (let i = 1; i < s.length; i += 2) { bx0 = Math.min(bx0, s[i]); bx1 = Math.max(bx1, s[i]); by0 = Math.min(by0, s[i + 1]); by1 = Math.max(by1, s[i + 1]); } });
    if (a.type === 'svg' && a.svg) { const sc = p.scale; bx0 = p.x - a.svg.w * sc / 2; by0 = p.y - a.svg.h * sc / 2; bx1 = bx0 + a.svg.w * sc; by1 = by0 + a.svg.h * sc; }
    return {
      id: 'aux:' + a.uid, uid: a.uid, type: a.type, front: !!a.front, segs, d: DF.Render.segsToD(segs),
      fill: a.type === 'text' ? (a.fill && a.fill !== 'none' ? a.fill : a.stroke) : fillable ? a.fill : 'none', stroke: a.type === 'text' ? 'none' : a.stroke, sw: a.sw, op: a.op, dash: a.dash,
      bbox: isFinite(bx0) ? { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 } : null, extra, locked: !!a.locked,
    };
  }

  function compute(state, scene) {
    return (state.aux || []).filter((a) => a.on && TYPES[a.type]).map((a) => { try { return computeOne(a, state, scene); } catch (e) { console.warn(e); return null; } }).filter(Boolean);
  }

  function toSVG(pr, o) {
    const id = o && o.screen ? ` data-id="${pr.id}"` : ` id="${pr.id.replace(/[^a-zA-Z0-9_-]/g, '_')}"`;
    const op = pr.op < 0.999 ? ` opacity="${fmt(pr.op)}"` : '';
    if (pr.type === 'svg') {
      const s = pr.extra && pr.extra.svg; if (!s) return '';
      const p = pr.extra.p;
      const tf = `translate(${fmt(p.x)} ${fmt(p.y)}) rotate(${fmt(p.rot)}) scale(${fmt(p.scale)}) translate(${fmt(-s.vx - s.w / 2)} ${fmt(-s.vy - s.h / 2)})`;
      let inner = s.markup;
      if (p.useColor) inner = `<g fill="${pr.fill === 'none' ? 'none' : pr.fill}" stroke="${pr.stroke}">` + inner.replace(/\s(fill|stroke)="[^"]*"/g, '') + '</g>';
      return `<g${id} transform="${tf}"${op}>${inner}</g>`;
    }
    const dash = pr.dash ? ` stroke-dasharray="${DF.Render.esc(pr.dash)}"` : '';
    const st = pr.stroke && pr.stroke !== 'none' && pr.sw > 0 ? ` stroke="${pr.stroke}" stroke-width="${fmt(pr.sw)}"${dash}` : '';
    return `<path${id} d="${pr.d}" fill="${pr.fill || 'none'}"${st}${op}/>`;
  }

  /** parse uploaded SVG file text → {markup, vx, vy, w, h} */
  function parseSVGFile(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const svg = doc.querySelector('svg'); if (!svg) throw new Error('SVG가 아닙니다');
    svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
    svg.querySelectorAll('*').forEach((n) => { [...n.attributes].forEach((at) => { if (/^on/i.test(at.name) || (/href$/i.test(at.name) && /^\s*javascript:/i.test(at.value))) n.removeAttribute(at.name); }); });
    let vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(isNaN)) vb = [0, 0, parseFloat(svg.getAttribute('width')) || 100, parseFloat(svg.getAttribute('height')) || 100];
    const paths = [...svg.querySelectorAll('path')].map((n) => n.getAttribute('d')).filter(Boolean);
    return { markup: svg.innerHTML, vx: vb[0], vy: vb[1], w: vb[2], h: vb[3], firstPath: paths.join(' ') };
  }

  DF.Aux = { TYPES, create, compute, toSVG, parseSVGFile, ellipseSegs };
})();
