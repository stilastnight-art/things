/* Dateflow — font-parser.js
 * Self-contained OpenType parser: TrueType (glyf + gvar variations), CFF (incl. CID-keyed),
 * WOFF (via DecompressionStream), TTC (first face or by index). Produces glyph outlines as
 * path commands in font units (y-up). WOFF2 / CFF2 outlines are not supported (reported).
 */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});

  function tag(dv, o) {
    return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  }
  const f2dot14 = (dv, o) => dv.getInt16(o) / 16384;
  const fixed = (dv, o) => dv.getInt32(o) / 65536;

  async function inflate(u8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 WOFF 압축 해제를 지원하지 않습니다.');
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /* ---------- table directory ---------- */
  function readSfntDirectory(dv, base) {
    const numTables = dv.getUint16(base + 4);
    const tables = {};
    for (let i = 0; i < numTables; i++) {
      const o = base + 12 + i * 16;
      tables[tag(dv, o)] = { offset: dv.getUint32(o + 8), length: dv.getUint32(o + 12) };
    }
    return tables;
  }

  async function prepare(buffer, faceIndex) {
    const dv = new DataView(buffer);
    const sig = tag(dv, 0);
    if (sig === 'wOF2') return { error: 'woff2' };
    if (sig === 'wOFF') {
      const flavor = tag(dv, 4);
      const numTables = dv.getUint16(12);
      const tables = {};
      for (let i = 0; i < numTables; i++) {
        const o = 44 + i * 20;
        const t = tag(dv, o);
        const off = dv.getUint32(o + 4), comp = dv.getUint32(o + 8), orig = dv.getUint32(o + 12);
        let bytes = new Uint8Array(buffer, off, comp);
        if (comp < orig) bytes = await inflate(bytes);
        else bytes = bytes.slice();
        tables[t] = { dv: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), base: 0, length: orig };
      }
      return { tables, flavor };
    }
    let base = 0;
    if (sig === 'ttcf') {
      const n = dv.getUint32(8);
      const idx = Math.min(faceIndex || 0, n - 1);
      base = dv.getUint32(12 + idx * 4);
    }
    const flavorTag = tag(dv, base);
    const dir = readSfntDirectory(dv, base);
    const tables = {};
    for (const k in dir) tables[k] = { dv, base: dir[k].offset, length: dir[k].length };
    return { tables, flavor: flavorTag, faceCount: sig === 'ttcf' ? dv.getUint32(8) : 1 };
  }

  /* ---------- name ---------- */
  function parseName(t) {
    if (!t) return {};
    const { dv, base } = t;
    const count = dv.getUint16(base + 2), strOff = base + dv.getUint16(base + 4);
    const names = {};
    for (let i = 0; i < count; i++) {
      const o = base + 6 + i * 12;
      const pid = dv.getUint16(o), eid = dv.getUint16(o + 2), lang = dv.getUint16(o + 4), nid = dv.getUint16(o + 6);
      const len = dv.getUint16(o + 8), off = dv.getUint16(o + 10);
      let s = '';
      if (pid === 3 || pid === 0) {
        for (let j = 0; j < len; j += 2) s += String.fromCharCode(dv.getUint16(strOff + off + j));
        if (pid === 3 && lang !== 0x409 && names[nid]) continue;
      } else if (pid === 1 && eid === 0) {
        if (names[nid]) continue;
        for (let j = 0; j < len; j++) s += String.fromCharCode(dv.getUint8(strOff + off + j));
      } else continue;
      if (!names[nid] || (pid === 3 && lang === 0x409)) names[nid] = s;
    }
    return names;
  }

  /* ---------- cmap ---------- */
  function parseCmap(t) {
    const { dv, base } = t;
    const n = dv.getUint16(base + 2);
    let best = null, bestScore = -1;
    for (let i = 0; i < n; i++) {
      const o = base + 4 + i * 8;
      const pid = dv.getUint16(o), eid = dv.getUint16(o + 2), off = dv.getUint32(o + 4);
      const fmt = dv.getUint16(base + off);
      let score = -1;
      if (fmt === 12 && (pid === 3 && eid === 10 || pid === 0)) score = 5;
      else if (fmt === 4 && pid === 3 && (eid === 1 || eid === 0)) score = 4;
      else if (fmt === 4 && pid === 0) score = 3;
      else if (fmt === 6) score = 1;
      else if (fmt === 0) score = 0;
      if (score > bestScore) { bestScore = score; best = { off: base + off, fmt, symbol: pid === 3 && eid === 0 }; }
    }
    const map = new Map();
    if (!best) return { map };
    const o = best.off;
    if (best.fmt === 4) {
      const segX2 = dv.getUint16(o + 6), seg = segX2 / 2;
      const ends = o + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ros = deltas + segX2;
      for (let s = 0; s < seg; s++) {
        const end = dv.getUint16(ends + s * 2), start = dv.getUint16(starts + s * 2);
        const delta = dv.getInt16(deltas + s * 2), ro = dv.getUint16(ros + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xffff;
          else {
            const go = ros + s * 2 + ro + (c - start) * 2;
            g = dv.getUint16(go);
            if (g !== 0) g = (g + delta) & 0xffff;
          }
          if (g) map.set(c, g);
        }
      }
    } else if (best.fmt === 12) {
      const ng = dv.getUint32(o + 12);
      for (let i = 0; i < ng; i++) {
        const go = o + 16 + i * 12;
        const s = dv.getUint32(go), e = dv.getUint32(go + 4), g = dv.getUint32(go + 8);
        for (let c = s; c <= e; c++) map.set(c, g + c - s);
      }
    } else if (best.fmt === 6) {
      const first = dv.getUint16(o + 6), cnt = dv.getUint16(o + 8);
      for (let i = 0; i < cnt; i++) { const g = dv.getUint16(o + 10 + i * 2); if (g) map.set(first + i, g); }
    } else if (best.fmt === 0) {
      for (let i = 0; i < 256; i++) { const g = dv.getUint8(o + 6 + i); if (g) map.set(i, g); }
    }
    if (best.symbol) { // symbol fonts map to F000 range
      const extra = [];
      map.forEach((g, c) => { if (c >= 0xf000 && c <= 0xf0ff) extra.push([c - 0xf000, g]); });
      extra.forEach(([c, g]) => { if (!map.has(c)) map.set(c, g); });
    }
    return { map };
  }

  /* ---------- CFF ---------- */
  function readIndex(dv, o) {
    const count = dv.getUint16(o);
    if (count === 0) return { items: [], end: o + 2 };
    const offSize = dv.getUint8(o + 2);
    const rd = (p) => { let v = 0; for (let i = 0; i < offSize; i++) v = v * 256 + dv.getUint8(p + i); return v; };
    const offs = [];
    for (let i = 0; i <= count; i++) offs.push(rd(o + 3 + i * offSize));
    const dataStart = o + 3 + (count + 1) * offSize - 1;
    const items = [];
    for (let i = 0; i < count; i++) items.push([dataStart + offs[i], dataStart + offs[i + 1]]);
    return { items, end: dataStart + offs[count] };
  }
  function readDict(dv, s, e) {
    const d = {}; let ops = [];
    let p = s;
    while (p < e) {
      const b = dv.getUint8(p);
      if (b <= 21) {
        let key = b; p++;
        if (b === 12) { key = 1200 + dv.getUint8(p); p++; }
        d[key] = ops; ops = [];
      } else if (b === 28) { ops.push(dv.getInt16(p + 1)); p += 3; }
      else if (b === 29) { ops.push(dv.getInt32(p + 1)); p += 5; }
      else if (b === 30) {
        let str = ''; p++;
        const nib = ['0','1','2','3','4','5','6','7','8','9','.','E','E-','','-',''];
        outer: while (true) {
          const by = dv.getUint8(p++);
          for (const n of [by >> 4, by & 15]) { if (n === 15) break outer; str += nib[n]; }
        }
        ops.push(parseFloat(str));
      } else if (b >= 32 && b <= 246) { ops.push(b - 139); p++; }
      else if (b >= 247 && b <= 250) { ops.push((b - 247) * 256 + dv.getUint8(p + 1) + 108); p += 2; }
      else if (b >= 251 && b <= 254) { ops.push(-(b - 251) * 256 - dv.getUint8(p + 1) - 108); p += 2; }
      else p++;
    }
    return d;
  }
  const subrBias = (n) => (n < 1240 ? 107 : n < 33900 ? 1131 : 32768);

  function parseCFF(t) {
    const { dv, base } = t;
    const hdrSize = dv.getUint8(base + 2);
    const nameIdx = readIndex(dv, base + hdrSize);
    const topIdx = readIndex(dv, nameIdx.end);
    const strIdx = readIndex(dv, topIdx.end);
    const gsubrIdx = readIndex(dv, strIdx.end);
    const [ts, te] = topIdx.items[0];
    const top = readDict(dv, ts, te);
    const cs = readIndex(dv, base + top[17][0]);
    const mkPriv = (pd) => {
      if (!pd || pd.length < 2) return { subrs: [], bias: 0, dflt: 0, nominal: 0 };
      const size = pd[0], off = base + pd[1];
      const pr = readDict(dv, off, off + size);
      let subrs = [];
      if (pr[19]) subrs = readIndex(dv, off + pr[19][0]).items;
      return { subrs, bias: subrBias(subrs.length), dflt: pr[20] ? pr[20][0] : 0, nominal: pr[21] ? pr[21][0] : 0 };
    };
    const cff = { dv, charStrings: cs.items, gsubrs: gsubrIdx.items, gbias: subrBias(gsubrIdx.items.length) };
    if (top[1236] && top[1237]) { // CID: FDArray / FDSelect
      const fdArr = readIndex(dv, base + top[1236][0]);
      cff.fds = fdArr.items.map(([s, e]) => mkPriv(readDict(dv, s, e)[18]));
      const fso = base + top[1237][0];
      const fmt = dv.getUint8(fso);
      const n = cs.items.length;
      const sel = new Uint16Array(n);
      if (fmt === 0) { for (let i = 0; i < n; i++) sel[i] = dv.getUint8(fso + 1 + i); }
      else if (fmt === 3) {
        const nr = dv.getUint16(fso + 1);
        for (let r = 0; r < nr; r++) {
          const first = dv.getUint16(fso + 3 + r * 3), fd = dv.getUint8(fso + 5 + r * 3);
          const next = dv.getUint16(fso + 3 + (r + 1) * 3);
          for (let g = first; g < next && g < n; g++) sel[g] = fd;
        }
      }
      cff.fdSelect = sel;
    } else cff.priv = mkPriv(top[18]);
    if (top[1207]) cff.fontMatrix = top[1207];
    return cff;
  }

  function cffGlyph(cff, gid) {
    const { dv } = cff;
    const priv = cff.fds ? cff.fds[cff.fdSelect[gid]] || cff.fds[0] : cff.priv;
    const cmds = [];
    let stack = [], nStems = 0, x = 0, y = 0, haveWidth = false, open = false, width = priv.dflt;
    const close = () => { if (open) { cmds.push({ t: 'Z' }); open = false; } };
    const moveTo = (nx, ny) => { close(); x = nx; y = ny; cmds.push({ t: 'M', x, y }); open = true; };
    const lineTo = (nx, ny) => { x = nx; y = ny; cmds.push({ t: 'L', x, y }); };
    const curveTo = (x1, y1, x2, y2, nx, ny) => { x = nx; y = ny; cmds.push({ t: 'C', x1, y1, x2, y2, x, y }); };
    const parseStems = () => {
      if (stack.length % 2 !== 0 && !haveWidth) width = stack.shift() + priv.nominal;
      nStems += stack.length >> 1; stack = []; haveWidth = true;
    };
    let depth = 0;
    const run = (s, e) => {
      if (++depth > 12) return true;
      let p = s;
      while (p < e) {
        const v = dv.getUint8(p++);
        if (v >= 32) {
          if (v <= 246) stack.push(v - 139);
          else if (v <= 250) stack.push((v - 247) * 256 + dv.getUint8(p++) + 108);
          else if (v <= 254) stack.push(-(v - 251) * 256 - dv.getUint8(p++) - 108);
          else { stack.push(dv.getInt32(p) / 65536); p += 4; }
          continue;
        }
        if (v === 28) { stack.push(dv.getInt16(p)); p += 2; continue; }
        switch (v) {
          case 1: case 3: case 18: case 23: parseStems(); break;
          case 19: case 20: parseStems(); p += (nStems + 7) >> 3; break;
          case 21:
            if (stack.length > 2 && !haveWidth) width = stack.shift() + priv.nominal;
            haveWidth = true; moveTo(x + stack[0], y + stack[1]); stack = []; break;
          case 22:
            if (stack.length > 1 && !haveWidth) width = stack.shift() + priv.nominal;
            haveWidth = true; moveTo(x + stack[0], y); stack = []; break;
          case 4:
            if (stack.length > 1 && !haveWidth) width = stack.shift() + priv.nominal;
            haveWidth = true; moveTo(x, y + stack[0]); stack = []; break;
          case 5: for (let i = 0; i + 1 < stack.length; i += 2) lineTo(x + stack[i], y + stack[i + 1]); stack = []; break;
          case 6: case 7: {
            let horiz = v === 6;
            for (let i = 0; i < stack.length; i++) { if (horiz) lineTo(x + stack[i], y); else lineTo(x, y + stack[i]); horiz = !horiz; }
            stack = []; break;
          }
          case 8: for (let i = 0; i + 5 < stack.length; i += 6) {
              const a = x + stack[i], b = y + stack[i + 1], c = a + stack[i + 2], d = b + stack[i + 3];
              curveTo(a, b, c, d, c + stack[i + 4], d + stack[i + 5]);
            } stack = []; break;
          case 24: {
            let i = 0;
            for (; i + 5 < stack.length - 2; i += 6) {
              const a = x + stack[i], b = y + stack[i + 1], c = a + stack[i + 2], d = b + stack[i + 3];
              curveTo(a, b, c, d, c + stack[i + 4], d + stack[i + 5]);
            }
            lineTo(x + stack[i], y + stack[i + 1]); stack = []; break;
          }
          case 25: {
            let i = 0;
            for (; i + 1 < stack.length - 6; i += 2) lineTo(x + stack[i], y + stack[i + 1]);
            const a = x + stack[i], b = y + stack[i + 1], c = a + stack[i + 2], d = b + stack[i + 3];
            curveTo(a, b, c, d, c + stack[i + 4], d + stack[i + 5]); stack = []; break;
          }
          case 26: { // vvcurveto
            let i = 0, dx1 = 0;
            if (stack.length % 2) { dx1 = stack[0]; i = 1; }
            for (; i + 3 < stack.length; i += 4) {
              const a = x + dx1, b = y + stack[i], c = a + stack[i + 1], d = b + stack[i + 2];
              curveTo(a, b, c, d, c, d + stack[i + 3]); dx1 = 0;
            }
            stack = []; break;
          }
          case 27: { // hhcurveto
            let i = 0, dy1 = 0;
            if (stack.length % 2) { dy1 = stack[0]; i = 1; }
            for (; i + 3 < stack.length; i += 4) {
              const a = x + stack[i], b = y + dy1, c = a + stack[i + 1], d = b + stack[i + 2];
              curveTo(a, b, c, d, c + stack[i + 3], d); dy1 = 0;
            }
            stack = []; break;
          }
          case 30: case 31: { // vhcurveto / hvcurveto
            let horiz = v === 31, i = 0;
            const st = stack, L = st.length;
            while (i + 3 < L) {
              const lastArg = (L - i === 5);
              if (horiz) {
                const a = x + st[i], b = y, c = a + st[i + 1], d = b + st[i + 2];
                const ny = d + st[i + 3], nx = c + (lastArg ? st[i + 4] : 0);
                curveTo(a, b, c, d, nx, ny);
              } else {
                const a = x, b = y + st[i], c = a + st[i + 1], d = b + st[i + 2];
                const nx = c + st[i + 3], ny = d + (lastArg ? st[i + 4] : 0);
                curveTo(a, b, c, d, nx, ny);
              }
              i += lastArg ? 5 : 4; horiz = !horiz;
            }
            stack = []; break;
          }
          case 10: {
            const idx = stack.pop() + priv.bias; const sr = priv.subrs[idx];
            if (sr && run(sr[0], sr[1])) return true; break;
          }
          case 29: {
            const idx = stack.pop() + cff.gbias; const sr = cff.gsubrs[idx];
            if (sr && run(sr[0], sr[1])) return true; break;
          }
          case 11: depth--; return false;
          case 14:
            if (stack.length > 0 && stack.length !== 4 && !haveWidth) width = stack.shift() + priv.nominal;
            haveWidth = true; close(); return true;
          case 12: {
            const v2 = dv.getUint8(p++);
            const s = stack;
            if (v2 === 35) { // flex
              curveTo(x + s[0], y + s[1], x + s[0] + s[2], y + s[1] + s[3], x + s[0] + s[2] + s[4], y + s[1] + s[3] + s[5]);
              curveTo(x + s[6], y + s[7], x + s[6] + s[8], y + s[7] + s[9], x + s[6] + s[8] + s[10], y + s[7] + s[9] + s[11]);
            } else if (v2 === 34) { // hflex
              const y0 = y;
              curveTo(x + s[0], y, x + s[0] + s[1], y + s[2], x + s[0] + s[1] + s[3], y + s[2]);
              curveTo(x + s[4], y, x + s[4] + s[5], y0, x + s[4] + s[5] + s[6], y0);
            } else if (v2 === 36) { // hflex1
              const y0 = y;
              curveTo(x + s[0], y + s[1], x + s[0] + s[2], y + s[1] + s[3], x + s[0] + s[2] + s[4], y + s[1] + s[3]);
              const yy = y;
              curveTo(x + s[5], yy, x + s[5] + s[6], yy + s[7], x + s[5] + s[6] + s[8], y0);
            } else if (v2 === 37) { // flex1
              const sx = x, sy = y;
              const a = x + s[0], b = y + s[1], c = a + s[2], d = b + s[3], e1 = c + s[4], f1 = d + s[5];
              curveTo(a, b, c, d, e1, f1);
              const g = e1 + s[6], h = f1 + s[7], i2 = g + s[8], j = h + s[9];
              const dx = Math.abs(i2 + 0 - sx), dy = Math.abs(j - sy);
              if (dx > dy) curveTo(g, h, i2, j, i2 + s[10], sy);
              else curveTo(g, h, i2, j, sx, j + s[10]);
            } else if (v2 === 9) { s.push(Math.abs(s.pop())); }
            else if (v2 === 10) { const b2 = s.pop(), a2 = s.pop(); s.push(a2 + b2); }
            else if (v2 === 11) { const b2 = s.pop(), a2 = s.pop(); s.push(a2 - b2); }
            else if (v2 === 14) { s.push(-s.pop()); }
            else if (v2 === 18) { s.pop(); }
            else if (v2 === 28) { const b2 = s.pop(), a2 = s.pop(); s.push(b2, a2); }
            else if (v2 === 27) { s.push(s[s.length - 1]); }
            if (v2 >= 34 && v2 <= 37) stack = [];
            break;
          }
          default: stack = [];
        }
      }
      depth--;
      return false;
    };
    const item = cff.charStrings[gid];
    if (item) run(item[0], item[1]);
    close();
    return { cmds, width };
  }

  /* ---------- TrueType glyf ---------- */
  function ttSimplePoints(dv, o, nContours) {
    const ends = [];
    for (let i = 0; i < nContours; i++) ends.push(dv.getUint16(o + 10 + i * 2));
    const nPts = nContours ? ends[nContours - 1] + 1 : 0;
    const insLen = dv.getUint16(o + 10 + nContours * 2);
    let p = o + 12 + nContours * 2 + insLen;
    const flags = new Uint8Array(nPts);
    for (let i = 0; i < nPts;) {
      const f = dv.getUint8(p++); flags[i++] = f;
      if (f & 8) { let r = dv.getUint8(p++); while (r-- > 0 && i < nPts) flags[i++] = f; }
    }
    const xs = new Float64Array(nPts), ys = new Float64Array(nPts);
    let v = 0;
    for (let i = 0; i < nPts; i++) {
      const f = flags[i];
      if (f & 2) { const d = dv.getUint8(p++); v += f & 16 ? d : -d; }
      else if (!(f & 16)) { v += dv.getInt16(p); p += 2; }
      xs[i] = v;
    }
    v = 0;
    for (let i = 0; i < nPts; i++) {
      const f = flags[i];
      if (f & 4) { const d = dv.getUint8(p++); v += f & 32 ? d : -d; }
      else if (!(f & 32)) { v += dv.getInt16(p); p += 2; }
      ys[i] = v;
    }
    const on = new Uint8Array(nPts);
    for (let i = 0; i < nPts; i++) on[i] = flags[i] & 1;
    return { xs, ys, on, ends };
  }

  function ttContoursToCmds(xs, ys, on, ends, out) {
    let start = 0;
    for (const end of ends) {
      const n = end - start + 1;
      if (n <= 0) { start = end + 1; continue; }
      const P = (i) => { const k = start + ((i % n) + n) % n; return [xs[k], ys[k], on[k]]; };
      // find start on-curve point
      let s0 = -1;
      for (let i = 0; i < n; i++) if (P(i)[2]) { s0 = i; break; }
      let sx, sy;
      if (s0 < 0) { // all off-curve
        const a = P(0), b = P(1); sx = (a[0] + b[0]) / 2; sy = (a[1] + b[1]) / 2; s0 = 0;
        out.push({ t: 'M', x: sx, y: sy });
        for (let i = 1; i <= n; i++) {
          const c = P(i), d = P(i + 1);
          out.push({ t: 'Q', x1: c[0], y1: c[1], x: (c[0] + d[0]) / 2, y: (c[1] + d[1]) / 2 });
        }
        out.push({ t: 'Z' }); start = end + 1; continue;
      }
      const sp = P(s0); out.push({ t: 'M', x: sp[0], y: sp[1] });
      let ctrl = null;
      for (let i = 1; i <= n; i++) {
        const pt = P(s0 + i);
        if (pt[2]) {
          if (ctrl) { out.push({ t: 'Q', x1: ctrl[0], y1: ctrl[1], x: pt[0], y: pt[1] }); ctrl = null; }
          else out.push({ t: 'L', x: pt[0], y: pt[1] });
        } else {
          if (ctrl) {
            const mx = (ctrl[0] + pt[0]) / 2, my = (ctrl[1] + pt[1]) / 2;
            out.push({ t: 'Q', x1: ctrl[0], y1: ctrl[1], x: mx, y: my });
          }
          ctrl = pt;
        }
      }
      out.push({ t: 'Z' });
      start = end + 1;
    }
  }

  /* ---------- gvar ---------- */
  function parseGvar(t, axisCount) {
    const { dv, base } = t;
    const sharedCount = dv.getUint16(base + 6), sharedOff = dv.getUint32(base + 8);
    const glyphCount = dv.getUint16(base + 12), flags = dv.getUint16(base + 14);
    const dataOff = dv.getUint32(base + 16);
    const shared = [];
    for (let i = 0; i < sharedCount; i++) {
      const tpl = [];
      for (let a = 0; a < axisCount; a++) tpl.push(f2dot14(dv, base + sharedOff + (i * axisCount + a) * 2));
      shared.push(tpl);
    }
    const offs = [];
    for (let i = 0; i <= glyphCount; i++)
      offs.push(flags & 1 ? dv.getUint32(base + 20 + i * 4) : dv.getUint16(base + 20 + i * 2) * 2);
    return { dv, base, shared, offs, dataOff, axisCount };
  }
  function readPackedPoints(dv, p) {
    let count = dv.getUint8(p++);
    if (count & 0x80) count = ((count & 0x7f) << 8) | dv.getUint8(p++);
    if (count === 0) return { pts: null, p };
    const pts = []; let last = 0;
    while (pts.length < count) {
      const ctl = dv.getUint8(p++);
      const n = (ctl & 0x7f) + 1;
      for (let i = 0; i < n && pts.length < count; i++) {
        if (ctl & 0x80) { last += dv.getUint16(p); p += 2; } else { last += dv.getUint8(p++); }
        pts.push(last);
      }
    }
    return { pts, p };
  }
  function readPackedDeltas(dv, p, count) {
    const out = [];
    while (out.length < count) {
      const ctl = dv.getUint8(p++);
      const n = (ctl & 0x3f) + 1;
      for (let i = 0; i < n && out.length < count; i++) {
        if (ctl & 0x80) out.push(0);
        else if (ctl & 0x40) { out.push(dv.getInt16(p)); p += 2; }
        else { out.push(dv.getInt8(p)); p += 1; }
      }
    }
    return { d: out, p };
  }
  function tupleScalar(coords, peak, start, end) {
    let s = 1;
    for (let a = 0; a < peak.length; a++) {
      const pk = peak[a]; if (pk === 0) continue;
      const c = coords[a] || 0;
      if (c === pk) continue;
      if (start) {
        const st = start[a], en = end[a];
        if (st > pk || pk > en || (st < 0 && en > 0 && pk !== 0)) continue;
        if (c < st || c > en) return 0;
        s *= c < pk ? (c - st) / (pk - st) : (en - c) / (en - pk);
      } else {
        if (c === 0 || (c < 0 && pk > 0) || (c > 0 && pk < 0) || Math.abs(c) > Math.abs(pk)) return 0;
        s *= c / pk;
      }
    }
    return s;
  }
  function iup(dx, dy, touched, xs, ys, ends) {
    let start = 0;
    for (const end of ends) {
      const idx = [];
      for (let i = start; i <= end; i++) if (touched[i]) idx.push(i);
      if (idx.length === 0) { start = end + 1; continue; }
      if (idx.length === 1) {
        for (let i = start; i <= end; i++) if (!touched[i]) { dx[i] = dx[idx[0]]; dy[i] = dy[idx[0]]; }
        start = end + 1; continue;
      }
      const n = end - start + 1;
      for (let k = 0; k < idx.length; k++) {
        const a = idx[k], b = idx[(k + 1) % idx.length];
        let i = a + 1;
        const steps = ((b - a - 1 + n) % n);
        for (let s = 0; s < steps; s++) {
          if (i > end) i = start;
          for (const [arr, co] of [[dx, xs], [dy, ys]]) {
            const c1 = co[a], c2 = co[b], d1 = arr[a], d2 = arr[b], c = co[i];
            let d;
            if (c1 === c2) d = d1 === d2 ? d1 : 0;
            else {
              const lo = c1 < c2 ? [c1, d1] : [c2, d2], hi = c1 < c2 ? [c2, d2] : [c1, d1];
              if (c <= lo[0]) d = lo[1];
              else if (c >= hi[0]) d = hi[1];
              else d = lo[1] + (c - lo[0]) * (hi[1] - lo[1]) / (hi[0] - lo[0]);
            }
            arr[i] = d;
          }
          i++;
        }
      }
      start = end + 1;
    }
  }
  function gvarDeltas(gv, gid, nPoints, coords, xs, ys, ends) {
    const { dv } = gv;
    const s = gv.offs[gid], e = gv.offs[gid + 1];
    if (s === e) return null;
    const g = gv.base + gv.dataOff + s;
    let tvc = dv.getUint16(g);
    const sharedPts = tvc & 0x8000; tvc &= 0x0fff;
    let dataP = g + dv.getUint16(g + 2);
    let hp = g + 4;
    let sharedList = null;
    if (sharedPts) { const r = readPackedPoints(dv, dataP); sharedList = r.pts; dataP = r.p; }
    const DX = new Float64Array(nPoints), DY = new Float64Array(nPoints);
    let any = false;
    for (let t = 0; t < tvc; t++) {
      const size = dv.getUint16(hp), ti = dv.getUint16(hp + 2); hp += 4;
      let peak;
      if (ti & 0x8000) { peak = []; for (let a = 0; a < gv.axisCount; a++) { peak.push(f2dot14(dv, hp)); hp += 2; } }
      else peak = gv.shared[ti & 0x0fff] || [];
      let st = null, en = null;
      if (ti & 0x4000) {
        st = []; en = [];
        for (let a = 0; a < gv.axisCount; a++) { st.push(f2dot14(dv, hp)); hp += 2; }
        for (let a = 0; a < gv.axisCount; a++) { en.push(f2dot14(dv, hp)); hp += 2; }
      }
      const thisData = dataP; dataP += size;
      const scalar = tupleScalar(coords, peak, st, en);
      if (scalar === 0) continue;
      let p = thisData, pts = sharedList;
      if (ti & 0x2000) { const r = readPackedPoints(dv, p); pts = r.pts; p = r.p; }
      const cnt = pts ? pts.length : nPoints;
      const rx = readPackedDeltas(dv, p, cnt); p = rx.p;
      const ry = readPackedDeltas(dv, p, cnt);
      if (!pts) {
        for (let i = 0; i < nPoints; i++) { DX[i] += rx.d[i] * scalar; DY[i] += ry.d[i] * scalar; }
      } else {
        const tdx = new Float64Array(nPoints), tdy = new Float64Array(nPoints), touched = new Uint8Array(nPoints);
        for (let i = 0; i < cnt; i++) { const k = pts[i]; if (k < nPoints) { tdx[k] = rx.d[i]; tdy[k] = ry.d[i]; touched[k] = 1; } }
        if (xs && ends) iup(tdx, tdy, touched, xs, ys, ends);
        for (let i = 0; i < nPoints; i++) { DX[i] += tdx[i] * scalar; DY[i] += tdy[i] * scalar; }
      }
      any = true;
    }
    return any ? { DX, DY } : null;
  }

  /* ---------- GPOS pair kerning ---------- */
  function coverageIndex(dv, o, gid) {
    const fmt = dv.getUint16(o);
    if (fmt === 1) {
      const n = dv.getUint16(o + 2);
      let lo = 0, hi = n - 1;
      while (lo <= hi) { const m = (lo + hi) >> 1, g = dv.getUint16(o + 4 + m * 2); if (g === gid) return m; if (g < gid) lo = m + 1; else hi = m - 1; }
      return -1;
    }
    if (fmt === 2) {
      const n = dv.getUint16(o + 2);
      for (let i = 0; i < n; i++) {
        const r = o + 4 + i * 6, s = dv.getUint16(r), e = dv.getUint16(r + 2);
        if (gid >= s && gid <= e) return dv.getUint16(r + 4) + gid - s;
        if (s > gid) break;
      }
    }
    return -1;
  }
  function classOf(dv, o, gid) {
    const fmt = dv.getUint16(o);
    if (fmt === 1) { const s = dv.getUint16(o + 2), n = dv.getUint16(o + 4); return gid >= s && gid < s + n ? dv.getUint16(o + 6 + (gid - s) * 2) : 0; }
    if (fmt === 2) {
      const n = dv.getUint16(o + 2);
      for (let i = 0; i < n; i++) { const r = o + 4 + i * 6; if (gid >= dv.getUint16(r) && gid <= dv.getUint16(r + 2)) return dv.getUint16(r + 4); }
    }
    return 0;
  }
  const vrSize = (f) => { let n = 0; for (let i = 0; i < 8; i++) if (f & (1 << i)) n += 2; return n; };
  function vrXAdv(dv, o, f) { // x advance of value record
    if (!(f & 4)) return 0;
    let off = 0; if (f & 1) off += 2; if (f & 2) off += 2;
    return dv.getInt16(o + off);
  }
  function parseGPOSKern(t) {
    if (!t) return null;
    const { dv, base } = t;
    try {
      const featList = base + dv.getUint16(base + 6), lookupList = base + dv.getUint16(base + 8);
      const nf = dv.getUint16(featList);
      const lookups = new Set();
      for (let i = 0; i < nf; i++) {
        const r = featList + 2 + i * 6;
        if (tag(dv, r) !== 'kern') continue;
        const fo = featList + dv.getUint16(r + 4);
        const lc = dv.getUint16(fo + 2);
        for (let j = 0; j < lc; j++) lookups.add(dv.getUint16(fo + 4 + j * 2));
      }
      const subs = [];
      lookups.forEach((li) => {
        const lo = lookupList + dv.getUint16(lookupList + 2 + li * 2);
        const type = dv.getUint16(lo), sc = dv.getUint16(lo + 4);
        for (let s = 0; s < sc; s++) {
          let so = lo + dv.getUint16(lo + 6 + s * 2), tp = type;
          if (tp === 9) { tp = dv.getUint16(so + 2); so = so + dv.getUint32(so + 4); }
          if (tp === 2) subs.push(so);
        }
      });
      if (!subs.length) return null;
      return (g1, g2) => {
        for (const so of subs) {
          const fmt = dv.getUint16(so), cov = so + dv.getUint16(so + 2);
          const vf1 = dv.getUint16(so + 4), vf2 = dv.getUint16(so + 6);
          const ci = coverageIndex(dv, cov, g1);
          if (ci < 0) continue;
          if (fmt === 1) {
            const ps = so + dv.getUint16(so + 10 + ci * 2);
            const n = dv.getUint16(ps), rs = 2 + vrSize(vf1) + vrSize(vf2);
            let lo = 0, hi = n - 1;
            while (lo <= hi) {
              const m = (lo + hi) >> 1, r = ps + 2 + m * rs, g = dv.getUint16(r);
              if (g === g2) return vrXAdv(dv, r + 2, vf1);
              if (g < g2) lo = m + 1; else hi = m - 1;
            }
          } else if (fmt === 2) {
            const cd1 = so + dv.getUint16(so + 8), cd2 = so + dv.getUint16(so + 10);
            const c2c = dv.getUint16(so + 14);
            const c1 = classOf(dv, cd1, g1), c2 = classOf(dv, cd2, g2);
            const rs = vrSize(vf1) + vrSize(vf2);
            const r = so + 16 + (c1 * c2c + c2) * rs;
            const v = vrXAdv(dv, r, vf1);
            if (v) return v;
          }
        }
        return 0;
      };
    } catch (e) { return null; }
  }
  function parseKernTable(t) {
    if (!t) return null;
    const { dv, base } = t;
    try {
      const ver = dv.getUint16(base);
      if (ver !== 0) return null;
      const n = dv.getUint16(base + 2); let p = base + 4;
      const map = new Map();
      for (let i = 0; i < n; i++) {
        const len = dv.getUint16(p + 2), cov = dv.getUint16(p + 4);
        if ((cov >> 8) === 0 && (cov & 1)) {
          const np = dv.getUint16(p + 6);
          for (let k = 0; k < np; k++) { const r = p + 14 + k * 6; map.set(dv.getUint16(r) * 65536 + dv.getUint16(r + 2), dv.getInt16(r + 4)); }
        }
        p += len;
      }
      return (a, b) => map.get(a * 65536 + b) || 0;
    } catch (e) { return null; }
  }

  /* ---------- Font object ---------- */
  class Font {
    constructor(prep) {
      const T = prep.tables;
      this.tables = T;
      const head = T.head, hhea = T.hhea, maxp = T.maxp;
      if (!head || !hhea || !maxp || !T.cmap) throw new Error('필수 테이블(head/hhea/maxp/cmap)이 없습니다.');
      this.unitsPerEm = head.dv.getUint16(head.base + 18);
      this.indexToLoc = head.dv.getInt16(head.base + 50);
      this.ascender = hhea.dv.getInt16(hhea.base + 4);
      this.descender = hhea.dv.getInt16(hhea.base + 6);
      this.numHMetrics = hhea.dv.getUint16(hhea.base + 34);
      this.numGlyphs = maxp.dv.getUint16(maxp.base + 4);
      this.names = parseName(T.name);
      this.familyName = this.names[16] || this.names[1] || 'Font';
      this.styleName = this.names[17] || this.names[2] || '';
      this.fullName = this.names[4] || (this.familyName + ' ' + this.styleName).trim();
      this.cmap = parseCmap(T.cmap).map;
      const os2 = T['OS/2'];
      this.capHeight = 0; this.xHeight = 0;
      if (os2) {
        const ver = os2.dv.getUint16(os2.base);
        if (ver >= 2 && os2.length >= 96) { this.xHeight = os2.dv.getInt16(os2.base + 86); this.capHeight = os2.dv.getInt16(os2.base + 88); }
        this.typoAscender = os2.dv.getInt16(os2.base + 68); this.typoDescender = os2.dv.getInt16(os2.base + 70);
      }
      this.outlineType = T.glyf ? 'truetype' : T['CFF '] ? 'cff' : T.CFF2 ? 'cff2' : 'none';
      if (this.outlineType === 'cff') this.cff = parseCFF(T['CFF ']);
      this.axes = [];
      if (T.fvar) this.parseFvar(T.fvar);
      if (T.avar) this.parseAvar(T.avar);
      if (T.gvar && this.axes.length && this.outlineType === 'truetype') this.gvar = parseGvar(T.gvar, this.axes.length);
      this.kernFn = parseGPOSKern(T.GPOS) || parseKernTable(T.kern);
      this.cache = new Map();
      if (!this.capHeight) {
        const g = this.cmap.get(72);
        if (g != null) { const gl = this.glyph(g); this.capHeight = gl.yMax || this.unitsPerEm * 0.7; }
        else this.capHeight = this.unitsPerEm * 0.7;
      }
      if (!this.xHeight) this.xHeight = this.capHeight * 0.72;
    }
    get hasOutlines() { return this.outlineType === 'truetype' || this.outlineType === 'cff'; }
    parseFvar(t) {
      const { dv, base } = t;
      const axesOff = dv.getUint16(base + 4), count = dv.getUint16(base + 8), size = dv.getUint16(base + 10);
      for (let i = 0; i < count; i++) {
        const o = base + axesOff + i * size;
        const nameID = dv.getUint16(o + 18);
        this.axes.push({ tag: tag(dv, o), min: fixed(dv, o + 4), def: fixed(dv, o + 8), max: fixed(dv, o + 12), name: this.names[nameID] || tag(dv, o) });
      }
    }
    parseAvar(t) {
      const { dv, base } = t;
      const n = dv.getUint16(base + 6); let p = base + 8;
      this.avar = [];
      for (let a = 0; a < n; a++) {
        const c = dv.getUint16(p); p += 2;
        const m = [];
        for (let i = 0; i < c; i++) { m.push([f2dot14(dv, p), f2dot14(dv, p + 2)]); p += 4; }
        this.avar.push(m);
      }
    }
    normCoords(axisValues) {
      if (!this.axes.length || !axisValues) return null;
      let nonDefault = false;
      const out = this.axes.map((ax, i) => {
        let v = axisValues[ax.tag]; if (v == null) v = ax.def;
        v = Math.max(ax.min, Math.min(ax.max, v));
        let n = 0;
        if (v < ax.def) n = (v - ax.def) / (ax.def - ax.min || 1);
        else if (v > ax.def) n = (v - ax.def) / (ax.max - ax.def || 1);
        if (this.avar && this.avar[i] && this.avar[i].length) {
          const m = this.avar[i];
          for (let k = 1; k < m.length; k++) {
            if (n <= m[k][0]) { const [a0, b0] = m[k - 1], [a1, b1] = m[k]; n = a1 === a0 ? b0 : b0 + (n - a0) * (b1 - b0) / (a1 - a0); break; }
          }
        }
        if (n !== 0) nonDefault = true;
        return Math.round(n * 16384) / 16384;
      });
      return nonDefault ? out : null;
    }
    advanceOf(gid) {
      const h = this.tables.hmtx; if (!h) return this.unitsPerEm / 2;
      const i = Math.min(gid, this.numHMetrics - 1);
      return h.dv.getUint16(h.base + i * 4);
    }
    lsbOf(gid) {
      const h = this.tables.hmtx; if (!h) return 0;
      if (gid < this.numHMetrics) return h.dv.getInt16(h.base + gid * 4 + 2);
      return h.dv.getInt16(h.base + this.numHMetrics * 4 + (gid - this.numHMetrics) * 2);
    }
    gidFor(cp) { const g = this.cmap.get(cp); return g == null ? 0 : g; }
    hasChar(cp) { return this.cmap.has(cp); }
    kerning(g1, g2) { return this.kernFn ? this.kernFn(g1, g2) : 0; }
    glyph(gid, coords) {
      const key = coords ? gid + '|' + coords.join(',') : gid;
      let g = this.cache.get(key);
      if (g) return g;
      g = this.buildGlyph(gid, coords, 0);
      let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
      for (const c of g.cmds) {
        if (c.x == null) continue;
        if (c.x < xMin) xMin = c.x; if (c.x > xMax) xMax = c.x; if (c.y < yMin) yMin = c.y; if (c.y > yMax) yMax = c.y;
      }
      g.xMin = isFinite(xMin) ? xMin : 0; g.xMax = isFinite(xMax) ? xMax : 0; g.yMin = isFinite(yMin) ? yMin : 0; g.yMax = isFinite(yMax) ? yMax : 0;
      if (this.cache.size > 4000) this.cache.clear();
      this.cache.set(key, g);
      return g;
    }
    buildGlyph(gid, coords, depth) {
      if (this.outlineType === 'cff') {
        const r = cffGlyph(this.cff, gid);
        return { cmds: r.cmds, advance: this.advanceOf(gid) };
      }
      if (this.outlineType !== 'truetype') return { cmds: [], advance: this.advanceOf(gid) };
      const loca = this.tables.loca, glyf = this.tables.glyf;
      const lo = (i) => this.indexToLoc === 0 ? loca.dv.getUint16(loca.base + i * 2) * 2 : loca.dv.getUint32(loca.base + i * 4);
      const s = lo(gid), e = lo(gid + 1);
      let advance = this.advanceOf(gid);
      const cmds = [];
      if (s === e || depth > 8) {
        if (coords && this.gvar) {
          const d = gvarDeltas(this.gvar, gid, 4, coords, null, null, null);
          if (d) advance += d.DX[1] - d.DX[0];
        }
        return { cmds, advance };
      }
      const dv = glyf.dv, o = glyf.base + s;
      const nc = dv.getInt16(o);
      const xMin = dv.getInt16(o + 2);
      if (nc >= 0) {
        const pts = ttSimplePoints(dv, o, nc);
        let { xs, ys } = pts;
        if (coords && this.gvar) {
          const n = xs.length;
          const ax = new Float64Array(n + 4), ay = new Float64Array(n + 4);
          ax.set(xs); ay.set(ys);
          const pp1 = xMin - this.lsbOf(gid);
          ax[n] = pp1; ax[n + 1] = pp1 + advance;
          const d = gvarDeltas(this.gvar, gid, n + 4, coords, ax, ay, pts.ends);
          if (d) {
            xs = new Float64Array(n); ys = new Float64Array(n);
            for (let i = 0; i < n; i++) { xs[i] = ax[i] + d.DX[i]; ys[i] = ay[i] + d.DY[i]; }
            advance = (ax[n + 1] + d.DX[n + 1]) - (ax[n] + d.DX[n]);
            const shift = d.DX[n];
            if (shift) for (let i = 0; i < n; i++) xs[i] -= shift;
          }
        }
        ttContoursToCmds(xs, ys, pts.on, pts.ends, cmds);
        return { cmds, advance };
      }
      // composite
      let p = o + 10, more = true;
      const comps = [];
      while (more) {
        const flags = dv.getUint16(p), cg = dv.getUint16(p + 2); p += 4;
        let a1, a2;
        if (flags & 1) { a1 = flags & 2 ? dv.getInt16(p) : dv.getUint16(p); a2 = flags & 2 ? dv.getInt16(p + 2) : dv.getUint16(p + 2); p += 4; }
        else { a1 = flags & 2 ? dv.getInt8(p) : dv.getUint8(p); a2 = flags & 2 ? dv.getInt8(p + 1) : dv.getUint8(p + 1); p += 2; }
        let m = [1, 0, 0, 1];
        if (flags & 8) { const sc = f2dot14(dv, p); m = [sc, 0, 0, sc]; p += 2; }
        else if (flags & 0x40) { m = [f2dot14(dv, p), 0, 0, f2dot14(dv, p + 2)]; p += 4; }
        else if (flags & 0x80) { m = [f2dot14(dv, p), f2dot14(dv, p + 2), f2dot14(dv, p + 4), f2dot14(dv, p + 6)]; p += 8; }
        comps.push({ cg, dx: flags & 2 ? a1 : 0, dy: flags & 2 ? a2 : 0, m });
        more = !!(flags & 0x20);
      }
      if (coords && this.gvar) {
        const n = comps.length;
        const d = gvarDeltas(this.gvar, gid, n + 4, coords, null, null, null);
        if (d) {
          comps.forEach((c, i) => { c.dx += d.DX[i]; c.dy += d.DY[i]; });
          advance += d.DX[n + 1] - d.DX[n];
        }
      }
      for (const c of comps) {
        const sub = this.buildGlyph(c.cg, coords, depth + 1);
        const [a, b, cc, d2] = c.m;
        const tx = (x, y) => [a * x + cc * y + c.dx, b * x + d2 * y + c.dy];
        for (const k of sub.cmds) {
          const n = { t: k.t };
          if (k.x != null) [n.x, n.y] = tx(k.x, k.y);
          if (k.x1 != null) [n.x1, n.y1] = tx(k.x1, k.y1);
          if (k.x2 != null) [n.x2, n.y2] = tx(k.x2, k.y2);
          cmds.push(n);
        }
      }
      return { cmds, advance };
    }
  }

  DF.FontParser = {
    async parse(buffer, faceIndex) {
      const prep = await prepare(buffer, faceIndex);
      if (prep.error === 'woff2') {
        const e = new Error('WOFF2는 윤곽선 추출을 지원하지 않습니다 (텍스트 렌더링으로만 사용).');
        e.code = 'woff2'; throw e;
      }
      const font = new Font(prep);
      font.faceCount = prep.faceCount || 1;
      return font;
    },
  };
})();
