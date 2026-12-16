/* Dateflow — export.js : SVG (outlines / editable text), PNG, JPG, vector PDF, JSON, ZIP */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const fmt = (n) => DF.Render.fmt(n);

  function svg(scene, o) {
    o = Object.assign({ textMode: 'outline', bg: true, crop: 'canvas' }, o || {});
    const s = DF.Render.toSVG(scene, Object.assign({}, o, { screen: false, exportFamilies: o.textMode === 'text', embedFonts: o.embedFonts }));
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + s;
  }

  function rasterSize(scene, o) {
    const sv = svg(scene, Object.assign({}, o, { textMode: 'outline', embedFonts: true }));
    const m = /viewBox="([^"]+)"/.exec(sv); const vb = m[1].split(' ').map(Number);
    return { sv, vb };
  }
  async function raster(scene, o) {
    o = Object.assign({ dpi: 300, format: 'png', quality: 0.92 }, o || {});
    const bg = o.format === 'jpg' ? true : o.bg;
    const { sv, vb } = rasterSize(scene, Object.assign({}, o, { bg }));
    let scale = (o.scale || o.dpi / 72);
    let w = Math.round(vb[2] * scale), h = Math.round(vb[3] * scale);
    const maxSide = 16000, maxArea = 200e6;
    const f = Math.min(1, maxSide / Math.max(w, h), Math.sqrt(maxArea / (w * h)));
    if (f < 1) { w = Math.floor(w * f); h = Math.floor(h * f); scale *= f; o.clamped = true; }
    const sized = sv.replace(/<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`);
    const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.decoding = 'sync';
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('SVG 래스터화 실패')); img.src = url; });
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      if (o.format === 'jpg') { g.fillStyle = scene.state.canvas.transparent || o.bg === false ? '#ffffff' : scene.state.canvas.bg; g.fillRect(0, 0, w, h); }
      g.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((res) => c.toBlob(res, o.format === 'jpg' ? 'image/jpeg' : 'image/png', o.quality));
      return { blob, w, h, clamped: !!o.clamped };
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- vector PDF ---------- */
  const rgb = (hex) => DF.Effects.hexToRgb(hex).map((v) => fmt(v / 255)).join(' ');
  function segsToPDF(segs) {
    let s = ''; let cx = 0, cy = 0;
    for (const g of segs) {
      if (g[0] === 'M') { s += `${fmt(g[1])} ${fmt(g[2])} m\n`; cx = g[1]; cy = g[2]; }
      else if (g[0] === 'L') { s += `${fmt(g[1])} ${fmt(g[2])} l\n`; cx = g[1]; cy = g[2]; }
      else if (g[0] === 'C') { s += `${fmt(g[1])} ${fmt(g[2])} ${fmt(g[3])} ${fmt(g[4])} ${fmt(g[5])} ${fmt(g[6])} c\n`; cx = g[5]; cy = g[6]; }
      else if (g[0] === 'Z') s += 'h\n';
    }
    return s;
  }
  async function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return null;
    const cs = new CompressionStream('deflate');
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(cs)).arrayBuffer());
  }
  async function pdf(scene, o) {
    o = Object.assign({ bg: true, crop: 'canvas' }, o || {});
    const st = scene.state;
    const pick = (it) => (!o.ids || o.ids.has(it.id)) && !it.hidden;
    const items = scene.items.filter(pick);
    let vb = [0, 0, scene.W, scene.H];
    if (o.crop === 'content' || o.crop === 'selection') {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      items.forEach((it) => { if (!it.bbox) return; a = Math.min(a, it.bbox.x); b = Math.min(b, it.bbox.y); c = Math.max(c, it.bbox.x + it.bbox.w); d = Math.max(d, it.bbox.y + it.bbox.h); });
      if (o.crop === 'content') (scene.aux || []).forEach((p) => { if (p.bbox) { a = Math.min(a, p.bbox.x); b = Math.min(b, p.bbox.y); c = Math.max(c, p.bbox.x + p.bbox.w); d = Math.max(d, p.bbox.y + p.bbox.h); } });
      if (isFinite(a)) vb = [a - 6, b - 6, c - a + 12, d - b + 12];
    }
    const [X, Y, W, H] = vb;
    const gstates = new Map(); const gs = (a) => { const k = fmt(a); if (!gstates.has(k)) gstates.set(k, 'GS' + gstates.size); return gstates.get(k); };
    let c = `1 0 0 -1 ${fmt(-X)} ${fmt(H + Y)} cm\n`;
    let skipped = 0;
    const order = st.layerOrder;
    for (const L of order) {
      const lp = st.layers[L]; if (!lp.visible || (o.layers && !o.layers.has(L))) continue;
      const lop = lp.opacity;
      if (L === 'background') { if (o.bg !== false && !st.canvas.transparent) c += `q /${gs(lop)} gs ${rgb(st.canvas.bg)} rg ${fmt(X)} ${fmt(Y)} ${fmt(W)} ${fmt(H)} re f Q\n`; continue; }
      if (L === 'graphics' || L === 'graphicsFront') {
        (scene.aux || []).filter((p) => (p.front ? 'graphicsFront' : 'graphics') === L && (!o.ids || o.ids.has(p.id))).forEach((p) => {
          let segs = p.segs;
          if (p.type === 'svg') {
            const s = p.extra && p.extra.svg; if (!s || !s.firstPath) { skipped++; return; }
            const pp = p.extra.p, R = pp.rot * Math.PI / 180, cr = Math.cos(R), sr = Math.sin(R);
            const polys = DF.Layouts.parseSVGPath(s.firstPath);
            segs = [];
            polys.forEach((pl) => pl.forEach((q, i) => { const u = (q[0] - s.vx - s.w / 2) * pp.scale, v = (q[1] - s.vy - s.h / 2) * pp.scale; segs.push([i ? 'L' : 'M', pp.x + u * cr - v * sr, pp.y + u * sr + v * cr]); }));
            if (!segs.length) return;
          }
          const hasF = p.fill && p.fill !== 'none' || p.type === 'svg', hasS = p.stroke && p.stroke !== 'none' && p.sw > 0;
          if (!hasF && !hasS) return;
          c += `q /${gs(lop * p.op)} gs\n`;
          if (hasF) c += `${rgb(p.fill && p.fill !== 'none' ? p.fill : '#000000')} rg\n`;
          if (hasS) { c += `${rgb(p.stroke)} RG ${fmt(p.sw)} w\n`; if (p.dash) c += `[${String(p.dash).split(/[ ,]+/).filter(Boolean).map(Number).filter((n) => !isNaN(n)).join(' ')}] 0 d\n`; }
          c += segsToPDF(segs) + (hasF && hasS ? 'B\n' : hasF ? 'f\n' : 'S\n') + 'Q\n';
        });
        continue;
      }
      items.filter((it) => it.kind === L).forEach((it) => {
        if (!it.segs) { skipped++; return; }
        c += `q /${gs(lop * it.op)} gs ${rgb(it.fill)} rg\n`;
        if (it.sw > 0) c += `${rgb(it.strokeC)} RG ${fmt(it.sw)} w 1 j\n`;
        c += segsToPDF(it.segs) + (it.sw > 0 ? 'B\n' : 'f\n') + 'Q\n';
      });
    }
    const enc = new TextEncoder();
    let content = enc.encode(c); let filter = '';
    const z = await deflate(content); if (z) { content = z; filter = '/Filter /FlateDecode '; }
    const objs = [];
    objs.push(enc.encode('<< /Type /Catalog /Pages 2 0 R >>'));
    objs.push(enc.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    let ext = ''; gstates.forEach((name, a) => { ext += `/${name} << /Type /ExtGState /ca ${a} /CA ${a} >> `; });
    objs.push(enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(W)} ${fmt(H)}] /Resources << /ExtGState << ${ext}>> >> /Contents 4 0 R >>`));
    const head = enc.encode(`<< ${filter}/Length ${content.length} >>\nstream\n`), tail = enc.encode('\nendstream');
    const so = new Uint8Array(head.length + content.length + tail.length); so.set(head); so.set(content, head.length); so.set(tail, head.length + content.length);
    objs.push(so);
    objs.push(enc.encode(`<< /Producer (Dateflow) /Title (Dateflow ${String(scene.page.label).replace(/[()\\]/g, '')}) >>`));
    const parts = [enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')]; let off = parts[0].length; const xref = [];
    objs.forEach((ob, i) => { xref.push(off); const h = enc.encode(`${i + 1} 0 obj\n`), t = enc.encode('\nendobj\n'); parts.push(h, ob, t); off += h.length + ob.length + t.length; });
    let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`; xref.forEach((v) => { x += String(v).padStart(10, '0') + ' 00000 n \n'; });
    x += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${off}\n%%EOF`;
    parts.push(enc.encode(x));
    return { blob: new Blob(parts, { type: 'application/pdf' }), skipped };
  }

  /* ---------- project JSON ---------- */
  function projectJSON(state, o) {
    o = o || {};
    const fonts = new Set();
    Object.values(state.type).forEach((t) => fonts.add(t.font));
    Object.values(state.cats).forEach((c) => c && c.font && fonts.add(c.font));
    Object.values(state.overrides || {}).forEach((v) => v.font && fonts.add(v.font));
    (state.aux || []).forEach((a) => a.p && a.p.font && fonts.add(a.p.font));
    const userFonts = [...fonts].filter((id) => id && id.startsWith('u-'));
    const doc = { app: 'Dateflow', version: 1, saved: new Date().toISOString(), state, fonts: userFonts.map((id) => { const e = DF.Fonts.get(id); return { id, name: e ? e.name : id, fileName: e && e.fileName, data: o.embedFonts && e && e.buffer ? DF.Fonts.bufToB64(e.buffer) : undefined }; }) };
    return JSON.stringify(doc, null, 1);
  }
  /** returns {state, missing:[names]} after registering embedded fonts */
  async function loadProject(text) {
    const doc = JSON.parse(text);
    const st = doc.state || doc;
    const missing = [];
    for (const f of doc.fonts || []) {
      if (DF.Fonts.get(f.id)) continue;
      if (f.data) { await DF.Fonts.addUserBuffer(DF.Fonts.b64ToBuf(f.data), f.name, f.fileName, f.id); }
      else missing.push(f.name || f.id);
    }
    return { state: st, missing };
  }

  function download(data, name, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function zip(files) {
    if (typeof JSZip === 'undefined') throw new Error('ZIP 라이브러리를 불러오지 못했습니다');
    const z = new JSZip();
    files.forEach((f) => z.file(f.name, f.data));
    return z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  /** render one file in a format → {name, data} */
  async function file(scene, fmtName, o, base) {
    o = o || {};
    switch (fmtName) {
      case 'svg-outline': return { name: base + '.svg', data: new Blob([svg(scene, Object.assign({}, o, { textMode: 'outline' }))], { type: 'image/svg+xml' }) };
      case 'svg-text': return { name: base + '-text.svg', data: new Blob([svg(scene, Object.assign({}, o, { textMode: 'text' }))], { type: 'image/svg+xml' }) };
      case 'png': { const r = await raster(scene, Object.assign({}, o, { format: 'png' })); return { name: base + '.png', data: r.blob, info: r }; }
      case 'png-t': { const r = await raster(scene, Object.assign({}, o, { format: 'png', bg: false })); return { name: base + '-transparent.png', data: r.blob, info: r }; }
      case 'jpg': { const r = await raster(scene, Object.assign({}, o, { format: 'jpg' })); return { name: base + '.jpg', data: r.blob, info: r }; }
      case 'pdf': { const r = await pdf(scene, o); return { name: base + '.pdf', data: r.blob, info: r }; }
      default: throw new Error('unknown format ' + fmtName);
    }
  }

  DF.Export = { svg, raster, pdf, projectJSON, loadProject, download, zip, file };
})();
