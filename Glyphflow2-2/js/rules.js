/* Glyph Specimen — rules.js : conditional module substitution engine
 * Input  : a Region (polys) or a Field, plus a rule set
 * Output : a Marks structure (module instances placed in a grid), serialised as vector paths
 * Each grid cell is classified by the glyph's anatomy:
 *   inside(depth k) · boundary(corner case) · outside · counter · junction · terminal · stroke direction
 * A rule maps each class to a module list, a sequence key, rotation, scale and inversion.
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const G = () => DF.Geo;
  const K = 0.5523;

  /* ---------- module library (unit cell 0..1, cubic paths) ---------- */
  // command lists: ['M',x,y] ['L',x,y] ['C',x1,y1,x2,y2,x,y] ['Z']
  function arc(cx, cy, r, a0, a1) { // cubic segments from angle a0 to a1 (radians), returns [startPt, ...C cmds]
    const segs = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-6)); const da = (a1 - a0) / segs; const out = [];
    const k = (4 / 3) * Math.tan(da / 4);
    for (let i = 0; i < segs; i++) {
      const t0 = a0 + da * i, t1 = t0 + da;
      const x0 = cx + r * Math.cos(t0), y0 = cy + r * Math.sin(t0), x3 = cx + r * Math.cos(t1), y3 = cy + r * Math.sin(t1);
      out.push(['C', x0 - k * r * Math.sin(t0), y0 + k * r * Math.cos(t0), x3 + k * r * Math.sin(t1), y3 - k * r * Math.cos(t1), x3, y3]);
    }
    return { start: [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], cmds: out };
  }
  const circ = (cx, cy, r) => { const a = arc(cx, cy, r, 0, Math.PI * 2); return [['M', ...a.start], ...a.cmds, ['Z']]; };
  const poly = (pts) => [['M', ...pts[0]], ...pts.slice(1).map((p) => ['L', ...p]), ['Z']];
  const P2 = Math.PI / 2, PI = Math.PI;
  /** 4-point concave star: arcs between edge midpoints, centred beyond the corners by k (k=0 → astroid) */
  function concaveStar(k) {
    const mids = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], cen = [[1 + k, -k], [1 + k, 1 + k], [-k, 1 + k], [-k, -k]];
    const c = [['M', 0.5, 0]];
    for (let i = 0; i < 4; i++) {
      const [px, py] = mids[i], [qx, qy] = mids[(i + 1) % 4], [cx, cy] = cen[i];
      const R = Math.hypot(px - cx, py - cy); let a0 = Math.atan2(py - cy, px - cx), a1 = Math.atan2(qy - cy, qx - cx);
      let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      c.push(...arc(cx, cy, R, a0, a0 + d).cmds);
    }
    c.push(['Z']); return c;
  }
  const MOD = {
    full: () => poly([[0, 0], [1, 0], [1, 1], [0, 1]]),
    empty: () => [],
    circle: () => circ(0.5, 0.5, 0.5),
    disc: () => circ(0.5, 0.5, 0.38),
    dot: () => circ(0.5, 0.5, 0.18),
    ring: () => circ(0.5, 0.5, 0.5).concat(circ(0.5, 0.5, 0.3)),
    astroid: () => concaveStar(0),
    spark: () => concaveStar(0.32),
    clover: () => [[0.27, 0.27], [0.73, 0.27], [0.73, 0.73], [0.27, 0.73]].flatMap(([x, y]) => circ(x, y, 0.225)),
    petals: () => { const out = []; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([x, y]) => { const ex = 0.5 + (x - 0.5) * 0.92, ey = 0.5 + (y - 0.5) * 0.92; const dx = ex - 0.5, dy = ey - 0.5; const nx = -dy * 0.42, ny = dx * 0.42; out.push(['M', 0.5, 0.5], ['C', 0.5 + dx * 0.25 + nx, 0.5 + dy * 0.25 + ny, 0.5 + dx * 0.75 + nx, 0.5 + dy * 0.75 + ny, ex, ey], ['C', 0.5 + dx * 0.75 - nx, 0.5 + dy * 0.75 - ny, 0.5 + dx * 0.25 - nx, 0.5 + dy * 0.25 - ny, 0.5, 0.5], ['Z']); }); return out; },
    plus: () => poly([[0.36, 0], [0.64, 0], [0.64, 0.36], [1, 0.36], [1, 0.64], [0.64, 0.64], [0.64, 1], [0.36, 1], [0.36, 0.64], [0, 0.64], [0, 0.36], [0.36, 0.36]]),
    xcross: () => { const w = 0.1; return poly([[0, w], [w, 0], [0.5, 0.5 - w], [1 - w, 0], [1, w], [0.5 + w, 0.5], [1, 1 - w], [1 - w, 1], [0.5, 0.5 + w], [w, 1], [0, 1 - w], [0.5 - w, 0.5]]); },
    diamond: () => poly([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]),
    quarter: () => { const a = arc(0, 0, 1, 0, P2); return [['M', 0, 0], ['L', ...a.start], ...a.cmds, ['Z']]; },
    pie: () => { const a = arc(0, 0, 0.5, 0, P2); return [['M', 0, 0], ['L', ...a.start], ...a.cmds, ['Z']]; },
    tri: () => poly([[0, 0], [1, 0], [0, 1]]),
    half: () => poly([[0, 0], [1, 0], [1, 0.5], [0, 0.5]]),
    truchet: () => { const w = 0.16; const A = (cx, cy, a0, a1) => { const o = arc(cx, cy, 0.5 + w, a0, a1), i = arc(cx, cy, 0.5 - w, a1, a0); return [['M', ...o.start], ...o.cmds, ['L', ...i.start], ...i.cmds, ['Z']]; }; return A(0, 0, 0, P2).concat(A(1, 1, PI, PI + P2)); },
    barH: () => poly([[0, 0.38], [1, 0.38], [1, 0.62], [0, 0.62]]),
    barV: () => poly([[0.38, 0], [0.62, 0], [0.62, 1], [0.38, 1]]),
    hair: () => poly([[0, 0.46], [1, 0.46], [1, 0.54], [0, 0.54]]),
    step: () => poly([[0, 0.12], [0.68, 0.12], [0.68, 0.7], [1, 0.7], [1, 0.95], [0.4, 0.95], [0.4, 0.38], [0, 0.38]]),
    concave: () => poly([[0, 0], [1, 0], [1, 1], [0, 1]]).concat(circ(0.5, 0.5, 0.42)),
    triplet: () => [0.12, 0.42, 0.72].flatMap((x) => poly([[x, 0], [x + 0.16, 0], [x + 0.16, 1], [x, 1]])),
    bowtie: () => poly([[0, 0], [0.5, 0.42], [1, 0], [1, 1], [0.5, 0.58], [0, 1]]),
  };
  const MOD_LABEL = { full: '■ 채움', empty: '· 비움', circle: '● 원', disc: '● 원(중)', dot: '• 점', ring: '◎ 고리', astroid: '✦ 아스트로이드', spark: '✧ 가는 별', clover: '✤ 네잎', petals: '✕ 꽃잎', plus: '✚ 십자', xcross: '✖ 엑스', diamond: '◆ 마름모', quarter: '◜ 사분원', pie: '◜ 작은 부채꼴', tri: '◤ 삼각', half: '▀ 반칸', truchet: '⌒ 트루쳇 호', barH: '— 가로 막대', barV: '| 세로 막대', hair: '- 가는 선', step: '⌐ 계단', concave: '▣ 원 구멍', triplet: '||| 세 줄', bowtie: '⋈ 나비' };
  const userMods = {}; // id → cmds
  function modCmds(id, rule) {
    if (!id || id === 'empty') return [];
    if (MOD[id]) return MOD[id]();
    if (userMods[id]) return userMods[id];
    if (id.startsWith('glyph:')) {
      const ch = id.slice(6), sh = DF.Fonts.shape(ch, (rule && rule.moduleFont) || 'inter-black', {}); if (!sh.ok) return [];
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      sh.cmds.forEach((k) => { if (k.x != null) { a = Math.min(a, k.x); c = Math.max(c, k.x); b = Math.min(b, k.y); d = Math.max(d, k.y); } });
      const s = 0.9 / Math.max(c - a, d - b), ox = 0.5 - ((a + c) / 2) * s, oy = 0.5 - ((b + d) / 2) * s;
      const out = []; let px = 0, py = 0;
      sh.cmds.forEach((k) => {
        if (k.t === 'M') out.push(['M', ox + k.x * s, oy + k.y * s]);
        else if (k.t === 'L') out.push(['L', ox + k.x * s, oy + k.y * s]);
        else if (k.t === 'Q') out.push(['C', ox + (px + (2 / 3) * (k.x1 - px)) * s, oy + (py + (2 / 3) * (k.y1 - py)) * s, ox + (k.x + (2 / 3) * (k.x1 - k.x)) * s, oy + (k.y + (2 / 3) * (k.y1 - k.y)) * s, ox + k.x * s, oy + k.y * s]);
        else if (k.t === 'C') out.push(['C', ox + k.x1 * s, oy + k.y1 * s, ox + k.x2 * s, oy + k.y2 * s, ox + k.x * s, oy + k.y * s]);
        else if (k.t === 'Z') out.push(['Z']);
        if (k.x != null) { px = k.x; py = k.y; }
      });
      return out;
    }
    return [];
  }
  function addUserSVG(name, text) {
    const r = DF.Rules.parseSVG(text);
    const id = 'svg:' + name;
    userMods[id] = r; MOD_LABEL[id] = '⬚ ' + name; return id;
  }
  /** flatten an uploaded SVG's <path>/<polygon>/<rect>/<circle> into unit-cell polygon cmds */
  function parseSVG(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const polys = [];
    doc.querySelectorAll('path').forEach((p) => polys.push(...pathPolys(p.getAttribute('d') || '')));
    doc.querySelectorAll('polygon,polyline').forEach((p) => { const nums = (p.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); const pts = []; for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]); if (pts.length > 2) polys.push(pts); });
    doc.querySelectorAll('rect').forEach((r) => { const x = +r.getAttribute('x') || 0, y = +r.getAttribute('y') || 0, w = +r.getAttribute('width'), h = +r.getAttribute('height'); polys.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); });
    doc.querySelectorAll('circle,ellipse').forEach((c) => { const cx = +c.getAttribute('cx') || 0, cy = +c.getAttribute('cy') || 0, rx = +(c.getAttribute('r') || c.getAttribute('rx')), ry = +(c.getAttribute('r') || c.getAttribute('ry')); const pts = []; for (let i = 0; i < 40; i++) { const t = (i / 40) * 2 * Math.PI; pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } polys.push(pts); });
    if (!polys.length) throw new Error('도형(path/rect/circle/polygon)이 없습니다');
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; polys.forEach((p) => p.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }));
    const s = 1 / Math.max(c - a, d - b), ox = 0.5 - ((a + c) / 2) * s, oy = 0.5 - ((b + d) / 2) * s;
    return polys.flatMap((p) => poly(p.map(([x, y]) => [ox + x * s, oy + y * s])));
  }
  function pathPolys(d) { // minimal absolute/relative path flattener (M L H V C S Q T A Z)
    const t = String(d).match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0; const out = []; let cur = null;
    const num = () => parseFloat(t[i++]); const push = (px, py) => { if (!cur) { cur = []; out.push(cur); } cur.push([px, py]); };
    while (i < t.length) {
      if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'M') { x = ox + num(); y = oy + num(); cur = [[x, y]]; out.push(cur); sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') { x = ox + num(); y = oy + num(); push(x, y); }
      else if (C === 'H') { x = ox + num(); push(x, y); } else if (C === 'V') { y = oy + num(); push(x, y); }
      else if (C === 'C' || C === 'S' || C === 'Q' || C === 'T') {
        let x1, y1, x2, y2; if (C === 'C') { x1 = ox + num(); y1 = oy + num(); x2 = ox + num(); y2 = oy + num(); } else if (C === 'S') { x1 = 2 * x - lx; y1 = 2 * y - ly; x2 = ox + num(); y2 = oy + num(); } else if (C === 'Q') { x1 = x2 = ox + num(); y1 = y2 = oy + num(); } else { x1 = x2 = 2 * x - lx; y1 = y2 = 2 * y - ly; }
        const ex = ox + num(), ey = oy + num(), x0 = x, y0 = y;
        for (let k = 1; k <= 10; k++) { const s = k / 10, m = 1 - s; if (C === 'Q' || C === 'T') push(m * m * x0 + 2 * m * s * x1 + s * s * ex, m * m * y0 + 2 * m * s * y1 + s * s * ey); else push(m * m * m * x0 + 3 * m * m * s * x1 + 3 * m * s * s * x2 + s * s * s * ex, m * m * m * y0 + 3 * m * m * s * y1 + 3 * m * s * s * y2 + s * s * s * ey); }
        lx = x2; ly = y2; x = ex; y = ey;
      } else if (C === 'A') { num(); num(); num(); num(); num(); x = ox + num(); y = oy + num(); push(x, y); }
      else if (C === 'Z') { x = sx; y = sy; cur = null; } else i++;
    }
    return out.filter((p) => p.length > 2);
  }

  /* ---------- transforms ---------- */
  function place(cmds, x, y, s, rotDeg, scale, flip) {
    const r = ((rotDeg || 0) * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r), k = scale == null ? 1 : scale;
    const T = (u, v) => { u -= 0.5; v -= 0.5; if (flip) u = -u; u *= k; v *= k; const a = u * c - v * sn, b = u * sn + v * c; return [x + (a + 0.5) * s, y + (b + 0.5) * s]; };
    const f = DF.Geo.fm; let d = '';
    cmds.forEach((m) => {
      if (m[0] === 'Z') d += 'Z';
      else if (m[0] === 'C') { const a = T(m[1], m[2]), b = T(m[3], m[4]), e = T(m[5], m[6]); d += `C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(e[0])} ${f(e[1])}`; }
      else { const a = T(m[1], m[2]); d += m[0] + f(a[0]) + ' ' + f(a[1]); }
    });
    return d;
  }
  const hash = (a, b, s) => { let h = (a * 374761393 + b * 668265263 + (s || 0) * 2654435761) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ---------- analysis ---------- */
  function analyse(src, o) {
    const g = DF.Geo; const n = 360;
    const f = src.field || g.sdf(src.polys, n, 1);
    const mask = g.F.toMask(f);
    const counter = g.enclosed(mask, f.n);
    let sk = null;
    try { sk = src.skel || g.skeleton(src.polys || maskToPolys(f), { n: 300 }); } catch (e) { sk = { nodes: [], edges: [] }; }
    const pts = []; sk.edges.forEach((e) => { for (let i = 1; i < e.pts.length; i++) pts.push([e.pts[i][0], e.pts[i][1], Math.atan2(e.pts[i][1] - e.pts[i - 1][1], e.pts[i][0] - e.pts[i - 1][0])]); });
    return { f, counter, sk, pts };
  }
  function maskToPolys(f) { return DF.Geo.contours(f, 0); }

  /**
   * rule = {
   *   grid, box:[x0,y0,x1,y1], ground:'white'|'black', ink, paper,
   *   inside:{mods:[..], key:'depth'|'row'|'col'|'checker'|'diag'|'dir'|'none', rot:'fixed'|'dir'|'flow'|'checker'|'rand4'|'row'|'none', angle, scale, depthScale, inv},
   *   boundary:{mode:'round'|'diag'|'concave'|'module'|'center', mods, rot, ...},
   *   outside:{...}, counter:{...}, junction:{...}, terminal:{...},
   *   recursion:{on, grid}, seed
   * }
   */
  function render(src, rule, ana) {
    rule = Object.assign({ grid: 18, box: [60, 60, 940, 940], ink: '#111111', paper: '#ffffff', seed: 1 }, rule);
    ana = ana || analyse(src);
    const g = DF.Geo, F = g.F;
    const N = rule.grid, [x0, y0, x1, y1] = rule.box, cs = Math.min(x1 - x0, y1 - y0) / N;
    const gx0 = (x0 + x1) / 2 - (N * cs) / 2, gy0 = (y0 + y1) / 2 - (N * cs) / 2;
    const out = []; const paths = [];
    const nodes = (ana.sk.nodes || []).map((nd, i) => ({ x: nd.x, y: nd.y, deg: nd.deg }));
    const near = (x, y, pred, rr) => nodes.some((nd) => pred(nd) && Math.hypot(nd.x - x, nd.y - y) < rr);
    const dirAt = (x, y) => { let best = null, bd = Infinity; for (const p of ana.pts) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = p; } } return best ? best[2] : 0; };
    const qdir = (a) => { let d = (((a * 180) / Math.PI) % 180 + 180) % 180; return Math.round(d / 45) % 4; }; // 0 h,1 diag \,2 v,3 diag /
    const isCounter = (x, y) => { const n = ana.f.n, st = ana.f.step; const i = Math.min(n - 1, Math.max(0, Math.floor(x / st))), j = Math.min(n - 1, Math.max(0, Math.floor(y / st))); return ana.counter[j * n + i] === 1; };
    let symbol = '';
    if (rule.recursion && rule.recursion.on) {
      const inner = Object.assign({}, rule, { grid: rule.recursion.grid || 7, recursion: null, box: [0, 0, 1000, 1000], ink: rule.ink });
      ['inside', 'boundary', 'outside', 'counter', 'junction', 'terminal'].forEach((k) => { if (inner[k] && inner[k].mods) inner[k] = Object.assign({}, inner[k], { mods: inner[k].mods.map((m) => (m === 'self' ? 'full' : m)) }); });
      const innerSvg = render(src, inner, ana);
      symbol = `<symbol id="SELFID" viewBox="0 0 1000 1000">${innerSvg.replace(/<rect[^>]*data-paper[^>]*\/>/, '')}</symbol>`;
    }
    const emit = (cls, spec, i, j, x, y, ctx) => {
      if (!spec || !spec.mods || !spec.mods.length) return;
      let key = 0;
      switch (spec.key) {
        case 'depth': key = ctx.depth; break; case 'row': key = j; break; case 'col': key = i; break; case 'checker': key = (i + j) & 1; break;
        case 'diag': key = i + j; break; case 'dir': key = ctx.dir; break; case 'rand': key = Math.floor(hash(i, j, rule.seed + 7) * spec.mods.length); break; default: key = 0;
      }
      const id = spec.mods[((key % spec.mods.length) + spec.mods.length) % spec.mods.length];
      if (!id || id === 'empty') { if (spec.inv) paths.push(`<path d="${place(MOD.full(), x, y, cs, 0, 1.012)}" fill="${rule.ink}"/>`); return; }
      let rot = spec.angle || 0;
      switch (spec.rot) {
        case 'dir': rot += [0, 45, 90, 135][ctx.dir] || 0; break; case 'flow': rot += (ctx.flow * 180) / Math.PI; break;
        case 'checker': rot += ((i + j) & 1) * 90; break; case 'rand4': rot += Math.floor(hash(i, j, rule.seed) * 4) * 90; break; case 'row': rot += (j % 4) * 90; break; case 'col': rot += (i % 4) * 90; break;
      }
      let sc = spec.scale == null ? 1 : spec.scale;
      if (spec.depthScale) sc *= Math.max(0.08, Math.min(1, spec.depthScale.a + spec.depthScale.b * ctx.dn));
      if (id === 'self') { paths.push(`<use href="#SELFID" x="${g.fm(x + cs * (1 - sc) / 2)}" y="${g.fm(y + cs * (1 - sc) / 2)}" width="${g.fm(cs * sc)}" height="${g.fm(cs * sc)}"/>`); return; }
      const cm = modCmds(id, rule);
      if (id === 'full' && sc === 1) sc = 1.012; // close anti-alias seams between neighbouring cells
      const color = spec.color || rule.ink;
      if (spec.inv) paths.push(`<path d="${place(MOD.full(), x, y, cs, 0, 1.012)}${place(cm, x, y, cs, rot, sc)}" fill="${color}" fill-rule="evenodd"/>`);
      else if (id === 'full') paths.push(`<path d="${place(cm, x, y, cs, rot, sc)}" fill="${color}"/>`);
      else paths.push(`<path d="${place(cm, x, y, cs, rot, sc)}" fill="${color}" fill-rule="evenodd"/>`);
    };
    let maxD = 1;
    const cells = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = gx0 + i * cs, y = gy0 + j * cs, cx = x + cs / 2, cy = y + cs / 2;
      const dC = F.sample(ana.f, cx, cy);
      const corners = [F.sample(ana.f, x, y), F.sample(ana.f, x + cs, y), F.sample(ana.f, x + cs, y + cs), F.sample(ana.f, x, y + cs)].map((v) => v > 0);
      const nIn = corners.filter(Boolean).length;
      const flow = dirAt(cx, cy);
      cells.push({ i, j, x, y, cx, cy, dC, corners, nIn, flow });
      if (dC > maxD) maxD = dC;
    }
    for (const c of cells) {
      const { i, j, x, y, cx, cy, dC, corners, nIn, flow } = c;
      const ctx = { depth: Math.max(0, Math.floor(dC / cs)), dn: Math.max(0, dC) / maxD, dir: qdir(flow), flow };
      const inside = dC > 0;
      if (inside && rule.junction && near(cx, cy, (nd) => nd.deg >= 3, cs * (rule.junction.radius || 0.9))) { emit('junction', rule.junction, i, j, x, y, ctx); continue; }
      if (inside && rule.terminal && near(cx, cy, (nd) => nd.deg === 1, cs * (rule.terminal.radius || 0.9))) { emit('terminal', rule.terminal, i, j, x, y, ctx); continue; }
      const B = rule.boundary || { mode: 'center' };
      if (nIn > 0 && nIn < 4 && B.mode && B.mode !== 'center') {
        if (B.mode === 'module') { const rotCase = corners[0] && !corners[2] ? 0 : corners[1] && !corners[3] ? 90 : corners[2] && !corners[0] ? 180 : 270; emit('boundary', Object.assign({}, B, { rot: 'none', angle: (B.angle || 0) + (B.orient === false ? 0 : rotCase) }), i, j, x, y, ctx); continue; }
        const piece = boundaryPiece(B.invert ? corners.map((v) => !v) : corners, B.mode);
        if (piece) paths.push(`<path d="${piece.map((p) => place(p.cmds, x, y, cs, p.rot, 1.012)).join('')}" fill="${B.color || rule.ink}" fill-rule="evenodd"/>`);
        if (B.overlay) emit('boundary', B.overlay, i, j, x, y, ctx);
        continue;
      }
      if (inside) emit('inside', rule.inside, i, j, x, y, ctx);
      else if (rule.counter && isCounter(cx, cy)) emit('counter', rule.counter, i, j, x, y, Object.assign(ctx, { depth: Math.floor(-dC / cs) }));
      else emit('outside', rule.outside, i, j, x, y, Object.assign(ctx, { depth: Math.floor(-dC / cs), dn: Math.min(1, -dC / maxD) }));
    }
    const uid = 'r' + Math.random().toString(36).slice(2, 8);
    const bg = rule.paper && rule.paper !== 'none' ? `<rect data-paper="1" x="0" y="0" width="1000" height="1000" fill="${rule.paper}"/>` : '';
    return (symbol ? `<defs>${symbol.replace(/SELFID/g, uid)}</defs>` : '') + bg + paths.join('').replace(/SELFID/g, uid);
  }
  // boundary pieces by corner case (tl,tr,br,bl): returns [{cmds, rot}]
  function boundaryPiece(c, mode) {
    const pieceFor = mode === 'diag' ? (() => poly([[0, 0], [0.5, 0], [0, 0.5]])) : mode === 'concave' ? MOD.quarter : MOD.pie;
    const missFor = mode === 'diag' ? (() => poly([[0.5, 0], [1, 0], [1, 1], [0, 1], [0, 0.5]])) : mode === 'concave' ? (() => { const a = arc(0, 0, 1, P2, 0); return [['M', 1, 0], ['L', 1, 1], ['L', 0, 1], ...a.cmds.map((m) => m), ['Z']]; }) : (() => { const a = arc(0, 0, 0.5, P2, 0); return [['M', 0.5, 0], ['L', 1, 0], ['L', 1, 1], ['L', 0, 1], ['L', 0, 0.5], ...a.cmds, ['Z']]; });
    const rotOf = [0, 90, 180, 270]; // corner index → rotation mapping tl→0, tr→90, br→180, bl→270
    const n = c.filter(Boolean).length; const out = [];
    if (n === 1) { const k = c.indexOf(true); out.push({ cmds: pieceFor(), rot: rotOf[k] }); }
    else if (n === 3) { const k = c.indexOf(false); out.push({ cmds: missFor(), rot: rotOf[k] }); }
    else if (n === 2) {
      if (c[0] && c[2]) { out.push({ cmds: pieceFor(), rot: 0 }, { cmds: pieceFor(), rot: 180 }); }
      else if (c[1] && c[3]) { out.push({ cmds: pieceFor(), rot: 90 }, { cmds: pieceFor(), rot: 270 }); }
      else { const k = c[0] && c[1] ? 0 : c[1] && c[2] ? 90 : c[2] && c[3] ? 180 : 270; out.push({ cmds: MOD.half(), rot: k }); }
    }
    return out;
  }

  /* ---------- preset rule systems ---------- */
  const S = (mods, o) => Object.assign({ mods: [].concat(mods), key: 'none', rot: 'none' }, o || {});
  const PRESETS = [
    { id: 'E01', name: '둥근 픽셀', note: '내부=채움 · 경계=모서리 사례별 부채꼴/반칸', rule: { grid: 16, inside: S('full'), boundary: { mode: 'round' } } },
    { id: 'E02', name: '아스트로이드 장', note: '내부=별 음각 · 외부=작은 별 · 경계=오목 전이', rule: { grid: 15, inside: S('astroid', { inv: true }), outside: S('spark', { scale: 0.62 }), boundary: { mode: 'concave' } } },
    { id: 'E03', name: '깊이의 고리', note: '경계로부터 깊이 k마다 모듈 순환 [채움→고리→점]', rule: { grid: 22, inside: S(['full', 'ring', 'dot', 'ring'], { key: 'depth' }), boundary: { mode: 'round' } } },
    { id: 'E04', name: '획 방향 해칭', note: '내부 칸=획 방향으로 회전한 가는 막대, 외부 비움', rule: { grid: 26, inside: S('barH', { rot: 'flow', scale: 1.15 }) } },
    { id: 'E05', name: '해부도', note: '접합부=큰 원 · 끝점=사각 · 몸통=점', rule: { grid: 20, inside: S('dot', { scale: 1.2 }), junction: S('circle', { radius: 1.3 }), terminal: S('full', { scale: 0.86, radius: 1.1 }) } },
    { id: 'E06', name: '트루쳇 패리티', note: '같은 트루쳇 호 — 내부는 체커 회전(닫힌 원), 외부는 무작위 회전(미로) → 글자가 질서의 차이로만 드러남', rule: { grid: 20, inside: S('truchet', { rot: 'checker' }), outside: S('truchet', { rot: 'rand4', scale: 0.999 }) } },
    { id: 'E07', name: '꽃밭 음각', note: '외부=검정, 내부=네잎 음각, 경계=둥근 전이', rule: { grid: 17, outside: S('full'), inside: S('clover', { inv: false, color: '#111111' }), boundary: { mode: 'round', invert: true } } },
    { id: 'E08', name: '속공간 표적', note: '카운터=동심 원 · 몸통=엑스 · 외부 비움', rule: { grid: 18, inside: S('xcross'), counter: S(['ring', 'dot'], { key: 'checker' }) } },
    { id: 'E09', name: '계단 문자', note: '내부=계단 모듈, 획 방향으로 회전', rule: { grid: 20, inside: S('step', { rot: 'dir' }), boundary: { mode: 'center' } } },
    { id: 'E10', name: '글자로 지은 글자', note: '내부 모듈=글리프 「a」, 외부=가는 점', rule: { grid: 18, inside: S('glyph:a'), outside: S('dot', { scale: 0.35 }) } },
    { id: 'E11', name: '재귀 자기복제', note: '내부 칸 = 같은 규칙으로 만든 자기 자신 (2단계)', rule: { grid: 11, inside: S('self', { scale: 0.96 }), recursion: { on: true, grid: 11 }, boundary: { mode: 'center' } } },
    { id: 'E12', name: '모자이크 패리티', note: '내부=체커 [원/마름모] · 경계=삼각 전이', rule: { grid: 20, inside: S(['circle', 'diamond'], { key: 'checker' }), boundary: { mode: 'diag' } } },
    { id: 'E13', name: '경계만', note: '경계 칸에만 모듈, 모서리 사례로 방향 결정', rule: { grid: 22, boundary: { mode: 'module', mods: ['quarter'], orient: true } } },
    { id: 'E14', name: '깊이 하프톤', note: '원 크기 = 경계로부터 깊이 (양각)', rule: { grid: 28, inside: S('circle', { depthScale: { a: 0.18, b: 1.2 } }), outside: S('circle', { depthScale: { a: 0.1, b: -0.4 } }) } },
    { id: 'E15', name: '행의 리듬', note: '행 번호에 따라 [막대/원/사각] 순환', rule: { grid: 21, inside: S(['triplet', 'disc', 'full'], { key: 'row' }), boundary: { mode: 'center' } } },
    { id: 'E16', name: '십자수', note: '내부=엑스 · 접합부=십자 · 경계=삼각', rule: { grid: 24, inside: S('xcross'), junction: S('plus', { radius: 1.2 }), boundary: { mode: 'diag' } } },
    { id: 'E17', name: '꽃잎 대비', note: '내부=꽃잎 · 외부=아스트로이드 · 경계=오목', rule: { grid: 14, inside: S('petals'), outside: S('astroid', { scale: 0.9 }), boundary: { mode: 'concave' } } },
    { id: 'E18', name: '나비 패리티', note: '내부=나비 모듈, 행마다 회전 · 외부=가는 선', rule: { grid: 19, inside: S('bowtie', { rot: 'row' }), outside: S('hair', { rot: 'checker', scale: 0.5 }) } },
  ];

  DF.Rules = { render, analyse, MOD, MOD_LABEL, userMods, addUserSVG, parseSVG, PRESETS, modCmds, place, boundaryPiece, S };
})();
