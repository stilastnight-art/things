/* Glyph Specimen — geo.js
 * Geometric foundation shared by all algorithms.
 * World space: 0..1000 × 0..1000 (one specimen tile). Fields are sampled on an N×N grid.
 * Types used across algorithms:
 *   Polys    : array of closed polylines [[x,y],...]   (Region)
 *   Field    : {n, step, v: Float32Array}  value > 0 = inside      (Field)
 *   Skeleton : {nodes:[{x,y,deg}], edges:[{a,b,pts:[[x,y]],r:[..]}]} (Skeleton)
 *   Strokes  : [{pts, r, closed}] ordered writing trajectories     (Trajectory)
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const EXT = 1000;

  /* ---------------- glyph → polygons ---------------- */
  function cmdsToPolys(cmds, ox, oy, s) {
    const polys = []; let cur = null, x = 0, y = 0;
    const P = (px, py) => [ox + px * s, oy + py * s];
    for (const c of cmds) {
      if (c.t === 'M') { cur = [P(c.x, c.y)]; polys.push(cur); x = c.x; y = c.y; }
      else if (c.t === 'L') { cur.push(P(c.x, c.y)); x = c.x; y = c.y; }
      else if (c.t === 'Q') { for (let k = 1; k <= 8; k++) { const t = k / 8, m = 1 - t; cur.push(P(m * m * x + 2 * m * t * c.x1 + t * t * c.x, m * m * y + 2 * m * t * c.y1 + t * t * c.y)); } x = c.x; y = c.y; }
      else if (c.t === 'C') { for (let k = 1; k <= 10; k++) { const t = k / 10, m = 1 - t; cur.push(P(m * m * m * x + 3 * m * m * t * c.x1 + 3 * m * t * t * c.x2 + t * t * t * c.x, m * m * m * y + 3 * m * m * t * c.y1 + 3 * m * t * t * c.y2 + t * t * t * c.y)); } x = c.x; y = c.y; }
    }
    return polys.filter((p) => p.length > 2);
  }
  /** lay out text as separate glyphs, fitted into box. returns {glyphs:[polys], all:polys, bbox, scale} */
  function text(str, font, o) {
    o = Object.assign({ box: [90, 90, 910, 910], tracking: 0.02, lineGap: 1.1 }, o || {});
    const lines = String(str).split('\n');
    const raw = []; let y = 0;
    lines.forEach((line) => {
      let x = 0;
      Array.from(line).forEach((ch) => {
        const sh = DF.Fonts.shape(ch, font, {});
        if (!sh.ok) return;
        raw.push({ ch, polys: cmdsToPolys(sh.cmds, x, y, 1) });
        x += sh.width + o.tracking;
      });
      y += o.lineGap;
    });
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    raw.forEach((g) => g.polys.forEach((p) => p.forEach(([px, py]) => { a = Math.min(a, px); b = Math.min(b, py); c = Math.max(c, px); d = Math.max(d, py); })));
    const [bx0, by0, bx1, by1] = o.box;
    const s = Math.min((bx1 - bx0) / (c - a), (by1 - by0) / (d - b));
    const ox = (bx0 + bx1) / 2 - ((a + c) / 2) * s, oy = (by0 + by1) / 2 - ((b + d) / 2) * s;
    const glyphs = raw.map((g) => g.polys.map((p) => p.map(([px, py]) => [ox + px * s, oy + py * s])));
    return { glyphs, chars: raw.map((g) => g.ch), all: [].concat(...glyphs), scale: s, bbox: [ox + a * s, oy + b * s, ox + c * s, oy + d * s] };
  }
  const xform = (polys, f) => polys.map((p) => p.map(([x, y]) => f(x, y)));
  const rotAbout = (cx, cy, deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return (x, y) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
  const scaleAbout = (cx, cy, sx, sy) => (x, y) => [cx + (x - cx) * sx, cy + (y - cy) * (sy == null ? sx : sy)];

  /* ---------------- fields ---------------- */
  function grid(n) { return { n, step: EXT / n }; }
  function newField(n, fill) { const f = { n, step: EXT / n, v: new Float32Array(n * n) }; if (fill) f.v.fill(fill); return f; }
  function rasterize(polys, n) {
    const cv = document.createElement('canvas'); cv.width = n; cv.height = n;
    const g = cv.getContext('2d'); g.setTransform(n / EXT, 0, 0, n / EXT, 0, 0);
    g.beginPath(); polys.forEach((p) => { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); });
    g.fillStyle = '#000'; g.fill('nonzero');
    const a = g.getImageData(0, 0, n, n).data; const m = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) m[i] = a[i * 4 + 3] > 127 ? 1 : 0;
    return m;
  }
  // Felzenszwalb squared EDT
  function edt1(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  }
  /** distance (pixels) from each pixel to nearest pixel where mask===target */
  function edt(mask, n, target) {
    const INF = 1e20, out = new Float32Array(n * n);
    const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let i = 0; i < n * n; i++) out[i] = mask[i] === target ? 0 : INF;
    for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = out[y * n + x]; edt1(f, n, d, v, z); for (let y = 0; y < n; y++) out[y * n + x] = d[y]; }
    for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = out[y * n + x]; edt1(f, n, d, v, z); for (let x = 0; x < n; x++) out[y * n + x] = Math.sqrt(d[x]); }
    return out;
  }
  function blur(v, n, passes) {
    let a = v, b = new Float32Array(n * n);
    for (let p = 0; p < (passes || 1); p++) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= n) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= n) continue; s += a[yy * n + xx]; c++; } }
        b[y * n + x] = s / c;
      }
      const t = a; a = b; b = t === v ? new Float32Array(n * n) : t;
    }
    return a;
  }
  /** signed distance field from mask: + inside, − outside, world units */
  function sdfMask(mask, n, smooth) {
    const din = edt(mask, n, 0), dout = edt(mask, n, 1), st = EXT / n;
    const f = newField(n);
    for (let i = 0; i < n * n; i++) f.v[i] = mask[i] ? (din[i] - 0.5) * st : -(dout[i] - 0.5) * st;
    if (smooth !== 0) f.v = blur(f.v, n, smooth || 2);
    return f;
  }
  const sdf = (polys, n, smooth) => sdfMask(rasterize(polys, n), n, smooth);
  // field algebra (zero-set exact for booleans)
  const op = (fn) => (...fs) => { const n = fs[0].n, r = newField(n); for (let i = 0; i < n * n; i++) r.v[i] = fn(...fs.map((f) => f.v[i])); return r; };
  const F = {
    and: (...fs) => op(Math.min)(...fs), or: (...fs) => op(Math.max)(...fs), not: (a) => op((x) => -x)(a),
    sub: (a, b) => op((x, y) => Math.min(x, -y))(a, b),
    xor: (a, b) => op((x, y) => Math.max(Math.min(x, -y), Math.min(-x, y)))(a, b),
    xorN: (fs) => fs.slice(1).reduce((acc, f) => F.xor(acc, f), fs[0]),
    offset: (a, d) => op((x) => x + d)(a),
    band: (a, w) => op((x) => w / 2 - Math.abs(x))(a), // outline band of width w along zero-set
    kth: (fs, k) => { const n = fs[0].n, r = newField(n), tmp = new Float32Array(fs.length); for (let i = 0; i < n * n; i++) { for (let j = 0; j < fs.length; j++) tmp[j] = fs[j].v[i]; tmp.sort(); r.v[i] = tmp[fs.length - k]; } return r; }, // ≥k inside
    exactK: (fs, k) => { const a = F.kth(fs, k); if (k >= fs.length) return a; const b = F.kth(fs, k + 1); return F.sub(a, b); },
    fn(n, g) { const f = newField(n), st = EXT / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) f.v[y * n + x] = g((x + 0.5) * st, (y + 0.5) * st); return f; },
    box: (n, x0, y0, x1, y1) => F.fn(n, (x, y) => Math.min(x - x0, x1 - x, y - y0, y1 - y)),
    circle: (n, cx, cy, r) => F.fn(n, (x, y) => r - Math.hypot(x - cx, y - cy)),
    stripes: (n, period, duty, angle, phase) => { const a = ((angle || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return F.fn(n, (x, y) => { const u = x * c + y * s + (phase || 0); const m = ((u % period) + period) % period; return (duty * period) / 2 - Math.abs(m - period / 2); }); },
    rings: (n, cx, cy, period, duty) => F.fn(n, (x, y) => { const u = Math.hypot(x - cx, y - cy); const m = u % period; return (duty * period) / 2 - Math.abs(m - period / 2); }),
    dots: (n, period, r, ox, oy) => F.fn(n, (x, y) => { const u = (((x - (ox || 0)) % period) + period) % period - period / 2, v = (((y - (oy || 0)) % period) + period) % period - period / 2; return r - Math.hypot(u, v); }),
    sample(f, x, y) { const n = f.n, st = f.step; let gx = x / st - 0.5, gy = y / st - 0.5; gx = Math.max(0, Math.min(n - 1.001, gx)); gy = Math.max(0, Math.min(n - 1.001, gy)); const i = Math.floor(gx), j = Math.floor(gy), a = gx - i, b = gy - j; const v = f.v; return (v[j * n + i] * (1 - a) + v[j * n + i + 1] * a) * (1 - b) + (v[(j + 1) * n + i] * (1 - a) + v[(j + 1) * n + i + 1] * a) * b; },
    toMask(f) { const m = new Uint8Array(f.n * f.n); for (let i = 0; i < m.length; i++) m[i] = f.v[i] > 0 ? 1 : 0; return m; },
    resdf(f, smooth) { return sdfMask(F.toMask(f), f.n, smooth); },
  };

  /* ---------------- marching squares ---------------- */
  function contours(f, level, o) {
    o = o || {};
    const n = f.n, st = f.step, L = level || 0;
    const val = (x, y) => (x <= 0 || y <= 0 || x >= n - 1 || y >= n - 1 ? -1e9 : f.v[y * n + x] - L);
    const segs = new Map(); // key edge → [otherKey, point]
    const pts = new Map();
    const ekey = (x, y, h) => (h ? 'h' : 'v') + x + ',' + y;
    const epoint = (x, y, h) => {
      const k = ekey(x, y, h); if (pts.has(k)) return k;
      const a = val(x, y), b = h ? val(x + 1, y) : val(x, y + 1); const t = a / (a - b);
      pts.set(k, h ? [(x + 0.5 + t) * st, (y + 0.5) * st] : [(x + 0.5) * st, (y + 0.5 + t) * st]); return k;
    };
    const link = (a, b) => { if (!segs.has(a)) segs.set(a, []); if (!segs.has(b)) segs.set(b, []); segs.get(a).push(b); segs.get(b).push(a); };
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
      const a = val(x, y) > 0, b = val(x + 1, y) > 0, c = val(x + 1, y + 1) > 0, d = val(x, y + 1) > 0;
      const cs = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
      if (cs === 0 || cs === 15) continue;
      const T = () => epoint(x, y, true), R = () => epoint(x + 1, y, false), B = () => epoint(x, y + 1, true), Lf = () => epoint(x, y, false);
      switch (cs) {
        case 1: case 14: link(Lf(), B()); break;
        case 2: case 13: link(B(), R()); break;
        case 3: case 12: link(Lf(), R()); break;
        case 4: case 11: link(T(), R()); break;
        case 6: case 9: link(T(), B()); break;
        case 7: case 8: link(Lf(), T()); break;
        case 5: case 10: {
          const ctr = (val(x, y) + val(x + 1, y) + val(x + 1, y + 1) + val(x, y + 1)) / 4 > 0;
          if ((cs === 5) === ctr) { link(Lf(), T()); link(B(), R()); } else { link(Lf(), B()); link(T(), R()); }
          break;
        }
      }
    }
    const used = new Set(); const loops = [];
    segs.forEach((_, start) => {
      if (used.has(start)) return;
      const loop = []; let cur = start, prev = null;
      while (cur && !used.has(cur)) {
        used.add(cur); loop.push(pts.get(cur));
        const nb = segs.get(cur).filter((k) => k !== prev && !used.has(k));
        prev = cur; cur = nb[0];
      }
      if (loop.length > 2) loops.push(loop);
    });
    let out = loops;
    if (o.simplify !== 0) out = out.map((l) => simplify(l, o.simplify || 0.45));
    if (o.minArea) out = out.filter((l) => Math.abs(area(l)) > o.minArea);
    return out.filter((l) => l.length > 2);
  }
  function area(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return s / 2; }
  function simplify(pts, tol) { // RDP on closed loop (split at 0 / far point)
    if (pts.length < 8) return pts;
    let far = 0, fd = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
    const a = rdp(pts.slice(0, far + 1), tol), b = rdp(pts.slice(far).concat([pts[0]]), tol);
    return a.slice(0, -1).concat(b.slice(0, -1));
  }
  function rdp(pts, tol) {
    if (pts.length < 3) return pts;
    const [x1, y1] = pts[0], [x2, y2] = pts[pts.length - 1]; const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
    let idx = 0, md = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - x1) * dy - (pts[i][1] - y1) * dx) / L; if (d > md) { md = d; idx = i; } }
    if (md <= tol) return [pts[0], pts[pts.length - 1]];
    const l = rdp(pts.slice(0, idx + 1), tol), r = rdp(pts.slice(idx), tol);
    return l.slice(0, -1).concat(r);
  }

  /* ---------------- skeleton ---------------- */
  function thin(mask, n) {
    const m = mask.slice(); let changed = true; const del = [];
    while (changed) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        del.length = 0;
        for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
          const i = y * n + x; if (!m[i]) continue;
          const p2 = m[i - n], p3 = m[i - n + 1], p4 = m[i + 1], p5 = m[i + n + 1], p6 = m[i + n], p7 = m[i + n - 1], p8 = m[i - 1], p9 = m[i - n - 1];
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
          const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
          if (A !== 1) continue;
          if (pass === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
          del.push(i);
        }
        for (const i of del) m[i] = 0; if (del.length) changed = true;
      }
    }
    return m;
  }
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  /** skeleton graph from region polys */
  function skeleton(polys, o) {
    o = Object.assign({ n: 360, prune: 1.05, smooth: 4, step: 5 }, o || {});
    const n = o.n, st = EXT / n;
    const mask = rasterize(polys, n);
    const din = edt(mask, n, 0);
    const sk = thin(mask, n);
    const on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && sk[y * n + x] === 1;
    // adjacency with redundant diagonals removed (staircase → clean 1-px chains)
    const adj = (x, y) => { const out = []; for (const [dx, dy] of NB) { const xx = x + dx, yy = y + dy; if (!on(xx, yy)) continue; if (dx && dy && (on(x + dx, y) || on(x, y + dy))) continue; out.push([xx, yy]); } return out; };
    const deg = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (sk[y * n + x]) deg[y * n + x] = adj(x, y).length;
    const nodeId = new Int32Array(n * n).fill(-1); const nodes = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (!sk[i] || deg[i] === 2 || nodeId[i] >= 0) continue;
      const id = nodes.length, stack = [[x, y]], px = []; nodeId[i] = id;
      while (stack.length) { const [cx, cy] = stack.pop(); px.push([cx, cy]); for (const [xx, yy] of adj(cx, cy)) { if (deg[yy * n + xx] !== 2 && nodeId[yy * n + xx] < 0) { nodeId[yy * n + xx] = id; stack.push([xx, yy]); } } }
      const mx = px.reduce((s, p) => s + p[0], 0) / px.length, my = px.reduce((s, p) => s + p[1], 0) / px.length;
      nodes.push({ x: (mx + 0.5) * st, y: (my + 0.5) * st, px });
    }
    const visited = new Uint8Array(n * n); const edges = [];
    const W = (x, y) => [(x + 0.5) * st, (y + 0.5) * st];
    const rad = (x, y) => din[y * n + x] * st;
    function walk(sx, sy, px0, py0) {
      const pts = [], r = []; let x = sx, y = sy, px = px0, py = py0;
      while (true) {
        visited[y * n + x] = 1; pts.push(W(x, y)); r.push(rad(x, y));
        let nx = -1, ny = -1, end = -1;
        for (const [xx, yy] of adj(x, y)) { if (xx === px && yy === py) continue; const id = nodeId[yy * n + xx]; if (id >= 0) { end = id; continue; } if (!visited[yy * n + xx]) { nx = xx; ny = yy; } }
        if (nx < 0) return { pts, r, end };
        px = x; py = y; x = nx; y = ny;
      }
    }
    nodes.forEach((nd, id) => nd.px.forEach(([x, y]) => {
      for (const [xx, yy] of adj(x, y)) {
        if (nodeId[yy * n + xx] >= 0 || visited[yy * n + xx]) continue;
        const w = walk(xx, yy, x, y);
        edges.push({ a: id, b: w.end, pts: [[nd.x, nd.y]].concat(w.pts, w.end >= 0 ? [[nodes[w.end].x, nodes[w.end].y]] : []), r: [w.r[0]].concat(w.r, w.end >= 0 ? [w.r[w.r.length - 1]] : []) });
      }
    }));
    // direct node-node adjacency is negligible (clusters merged); pure loops:
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (sk[y * n + x] && !visited[y * n + x] && nodeId[y * n + x] < 0) { const w = walk(x, y, -9, -9); if (w.pts.length > 3) edges.push({ a: -1, b: -1, loop: true, pts: w.pts.concat([w.pts[0]]), r: w.r.concat([w.r[0]]) }); }
    let G = { nodes: nodes.map((nd) => ({ x: nd.x, y: nd.y, r: rad(Math.round(nd.x / st - 0.5), Math.round(nd.y / st - 0.5)) })), edges: edges.filter((e) => e.pts.length > 1) };
    G = prune(G, o.prune);
    G.edges.forEach((e) => { smoothLine(e, o.smooth); resampleEdge(e, o.step); });
    G.nodes.forEach((nd, i) => { nd.deg = G.edges.reduce((s, e) => s + (e.a === i) + (e.b === i), 0); });
    G.mask = mask; G.n = n;
    return G;
  }
  const elen = (e) => { let s = 0; for (let i = 1; i < e.pts.length; i++) s += Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]); return s; };
  function prune(G, k) {
    for (let it = 0; it < 4; it++) {
      const deg = G.nodes.map(() => 0); G.edges.forEach((e) => { if (e.a >= 0) deg[e.a]++; if (e.b >= 0) deg[e.b]++; });
      const keep = G.edges.filter((e) => {
        if (e.loop) return true;
        const leafA = e.a < 0 || deg[e.a] === 1, leafB = e.b < 0 || deg[e.b] === 1;
        if (leafA === leafB) return !(leafA && elen(e) < 4);
        const j = leafA ? e.b : e.a; const rj = G.nodes[j] ? G.nodes[j].r : 0;
        return elen(e) > k * rj;
      });
      const changed = keep.length !== G.edges.length; G.edges = keep;
      // merge degree-2 nodes
      const deg2 = G.nodes.map(() => 0); G.edges.forEach((e) => { if (e.a >= 0) deg2[e.a]++; if (e.b >= 0) deg2[e.b]++; });
      let merged = true;
      while (merged) {
        merged = false;
        for (let i = 0; i < G.nodes.length; i++) {
          if (deg2[i] !== 2) continue;
          const inc = G.edges.filter((e) => e.a === i || e.b === i); if (inc.length !== 2 || inc[0] === inc[1]) continue;
          let [e1, e2] = inc;
          const p1 = e1.b === i ? e1 : rev(e1), p2 = e2.a === i ? e2 : rev(e2);
          const ne = { a: p1.a, b: p2.b, pts: p1.pts.concat(p2.pts.slice(1)), r: p1.r.concat(p2.r.slice(1)) };
          if (ne.a === ne.b && ne.a === i) { ne.loop = true; ne.a = ne.b = -1; }
          G.edges = G.edges.filter((e) => e !== e1 && e !== e2); G.edges.push(ne); deg2[i] = 0; merged = true;
        }
      }
      if (!changed) break;
    }
    return G;
  }
  function rev(e) { return { a: e.b, b: e.a, pts: e.pts.slice().reverse(), r: e.r.slice().reverse(), loop: e.loop }; }
  function smoothLine(e, w) {
    if (e.pts.length < 5) return;
    for (let pass = 0; pass < 2; pass++) {
      const P = e.pts, R = e.r, out = [P[0]], outR = [R[0]];
      for (let i = 1; i < P.length - 1; i++) { let sx = 0, sy = 0, sr = 0, c = 0; for (let k = -w; k <= w; k++) { let j = i + k; if (e.loop) j = (j + P.length - 1) % (P.length - 1); else j = Math.max(0, Math.min(P.length - 1, j)); sx += P[j][0]; sy += P[j][1]; sr += R[j]; c++; } out.push([sx / c, sy / c]); outR.push(sr / c); }
      out.push(e.loop ? out[0] : P[P.length - 1]); outR.push(R[R.length - 1]); e.pts = out; e.r = outR;
    }
  }
  function resampleEdge(e, step) {
    const P = e.pts, R = e.r; if (P.length < 2) return;
    const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = L[L.length - 1]; const m = Math.max(2, Math.round(tot / step) + 1); const out = [], outR = []; let j = 0;
    for (let k = 0; k < m; k++) { const s = (k / (m - 1)) * tot; while (j < L.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / ((L[j + 1] - L[j]) || 1); out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]); outR.push(R[j] + (R[j + 1] - R[j]) * t); }
    e.pts = out; e.r = outR; e.len = tot;
  }

  /** pair edges at junctions by straightest continuation → ordered strokes (writing trajectories) */
  function strokes(G) {
    const dirAt = (e, atStart) => { const P = e.pts, k = Math.min(P.length - 1, 4); const a = atStart ? P[0] : P[P.length - 1], b = atStart ? P[k] : P[P.length - 1 - k]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const pair = new Map(); // `${edgeIdx}:${end}` → `${edgeIdx}:${end}`
    G.nodes.forEach((nd, i) => {
      const inc = []; G.edges.forEach((e, k) => { if (e.a === i) inc.push([k, 0]); if (e.b === i) inc.push([k, 1]); });
      const used = new Set();
      const cand = [];
      for (let p = 0; p < inc.length; p++) for (let q = p + 1; q < inc.length; q++) { const d1 = dirAt(G.edges[inc[p][0]], inc[p][1] === 0), d2 = dirAt(G.edges[inc[q][0]], inc[q][1] === 0); cand.push([d1[0] * d2[0] + d1[1] * d2[1], p, q]); }
      cand.sort((a, b) => a[0] - b[0]);
      cand.forEach(([dot, p, q]) => { if (dot > -0.35 || used.has(p) || used.has(q)) return; used.add(p); used.add(q); pair.set(inc[p].join(':'), inc[q].join(':')); pair.set(inc[q].join(':'), inc[p].join(':')); });
    });
    const done = new Set(); const out = [];
    const startScore = (e, end) => { const p = end === 0 ? e.pts[0] : e.pts[e.pts.length - 1]; return p[1] * 1.0 + p[0] * 0.6; };
    // start from unpaired ends first
    const ends = []; G.edges.forEach((e, k) => { [0, 1].forEach((end) => { if (!pair.has(k + ':' + end)) ends.push([startScore(e, end), k, end]); }); });
    ends.sort((a, b) => a[0] - b[0]);
    const follow = (k, end) => {
      const pts = [], r = []; let ek = k, en = end; let guard = 0;
      while (ek != null && !done.has(ek) && guard++ < 200) {
        done.add(ek); let e = G.edges[ek]; if (en === 1) e = rev(e);
        pts.push(...(pts.length ? e.pts.slice(1) : e.pts)); r.push(...(r.length ? e.r.slice(1) : e.r));
        const nxt = pair.get(ek + ':' + (en === 0 ? 1 : 0));
        if (!nxt) break; const [nk, ne] = nxt.split(':').map(Number); ek = nk; en = ne;
      }
      return { pts, r };
    };
    ends.forEach(([, k, end]) => { if (!done.has(k)) out.push(follow(k, end)); });
    G.edges.forEach((e, k) => { if (!done.has(k)) { let s = follow(k, 0); if (e.loop) { // rotate loop to start at top
      let mi = 0; s.pts.forEach((p, i) => { if (p[1] < s.pts[mi][1]) mi = i; }); s = { pts: s.pts.slice(mi).concat(s.pts.slice(1, mi + 1)), r: s.r.slice(mi).concat(s.r.slice(1, mi + 1)), closed: true }; }
      out.push(s); } });
    out.forEach((s) => { s.len = 0; s.cum = [0]; for (let i = 1; i < s.pts.length; i++) { s.len += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); s.cum.push(s.len); } });
    return out.filter((s) => s.len > 3);
  }

  /* ---------------- stroke → region ---------------- */
  /** union of variable-radius capsules along polylines → field.
   * lines: [{pts, w:[radius]}]   shape: 'round' | 'square' (angle) */
  function inkField(lines, n, o) {
    o = o || {};
    const f = newField(n, -1e4), st = EXT / n;
    const sq = o.square, ca = Math.cos(((o.angle || 0) * Math.PI) / 180), sa = Math.sin(((o.angle || 0) * Math.PI) / 180);
    lines.forEach((L) => {
      const P = L.pts, Wd = L.w;
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1], ra = Wd[i], rb = Wd[i + 1];
        if (ra <= 0 && rb <= 0) continue;
        const R = Math.max(ra, rb) * (sq ? 1.5 : 1) + 2;
        const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R) / st)), x1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + R) / st));
        const y0 = Math.max(0, Math.floor((Math.min(ay, by) - R) / st)), y1 = Math.min(n - 1, Math.ceil((Math.max(ay, by) + R) / st));
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = (x + 0.5) * st, py = (y + 0.5) * st;
          let t = ((px - ax) * dx + (py - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = px - (ax + dx * t), qy = py - (ay + dy * t), r = ra + (rb - ra) * t;
          let d;
          if (sq) { const u = qx * ca + qy * sa, v = -qx * sa + qy * ca; d = r - Math.max(Math.abs(u), Math.abs(v)); }
          else d = r - Math.hypot(qx, qy);
          const k = y * n + x; if (d > f.v[k]) f.v[k] = d;
        }
      }
    });
    return f;
  }
  /** ribbon polygon along polyline with half-widths w */
  function ribbon(pts, w) {
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      L.push([pts[i][0] - ty * w[i], pts[i][1] + tx * w[i]]); R.push([pts[i][0] + ty * w[i], pts[i][1] - tx * w[i]]);
    }
    return L.concat(R.reverse());
  }
  function polyline(pts, n) { // resample polyline to n points by arclength
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const tot = L[L.length - 1] || 1, out = []; let j = 0;
    for (let k = 0; k < n; k++) { const s = (k / (n - 1)) * tot; while (j < L.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / ((L[j + 1] - L[j]) || 1); out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]); }
    return out;
  }

  /* ---------------- SVG helpers ---------------- */
  const fm = (v) => Math.round(v * 10) / 10;
  const polysD = (polys) => polys.map((p) => 'M' + p.map((q) => fm(q[0]) + ' ' + fm(q[1])).join('L') + 'Z').join('');
  const lineD = (pts) => 'M' + pts.map((q) => fm(q[0]) + ' ' + fm(q[1])).join('L');
  const circleD = (cx, cy, r) => { const k = 0.5523 * r; return `M${fm(cx + r)} ${fm(cy)}C${fm(cx + r)} ${fm(cy + k)} ${fm(cx + k)} ${fm(cy + r)} ${fm(cx)} ${fm(cy + r)}C${fm(cx - k)} ${fm(cy + r)} ${fm(cx - r)} ${fm(cy + k)} ${fm(cx - r)} ${fm(cy)}C${fm(cx - r)} ${fm(cy - k)} ${fm(cx - k)} ${fm(cy - r)} ${fm(cx)} ${fm(cy - r)}C${fm(cx + k)} ${fm(cy - r)} ${fm(cx + r)} ${fm(cy - k)} ${fm(cx + r)} ${fm(cy)}Z`; };
  /** region from field → path d (evenodd) */
  const fieldD = (f, level, o) => polysD(contours(f, level || 0, o));

  /** connected components of a mask (4-conn) → array of masks */
  function components(mask, n, minPx) {
    const lab = new Int32Array(n * n).fill(-1); const comps = [];
    for (let i = 0; i < n * n; i++) {
      if (!mask[i] || lab[i] >= 0) continue;
      const id = comps.length, st = [i], px = []; lab[i] = id;
      while (st.length) { const k = st.pop(); px.push(k); const x = k % n, y = (k / n) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) return; const j = yy * n + xx; if (mask[j] && lab[j] < 0) { lab[j] = id; st.push(j); } }); }
      comps.push(px);
    }
    return comps.filter((c) => c.length >= (minPx || 1)).map((px) => { const m = new Uint8Array(n * n); px.forEach((k) => { m[k] = 1; }); return { mask: m, size: px.length }; });
  }
  /** outside pixels not reachable from the border = counters */
  function enclosed(mask, n) {
    const reach = new Uint8Array(n * n), st = [];
    for (let i = 0; i < n; i++) [i, (n - 1) * n + i, i * n, i * n + n - 1].forEach((k) => { if (!mask[k] && !reach[k]) { reach[k] = 1; st.push(k); } });
    while (st.length) { const k = st.pop(), x = k % n, y = (k / n) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) return; const j = yy * n + xx; if (!mask[j] && !reach[j]) { reach[j] = 1; st.push(j); } }); }
    const out = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) out[i] = !mask[i] && !reach[i] ? 1 : 0; return out;
  }

  DF.Geo = { EXT, text, cmdsToPolys, xform, rotAbout, scaleAbout, grid, newField, rasterize, edt, sdf, sdfMask, F, contours, simplify, area, skeleton, strokes, inkField, ribbon, polyline, polysD, lineD, circleD, fieldD, components, enclosed, elen, blur, fm };
})();
