/* Dateflow — ui-controls.js : compact control widgets */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const S = () => DF.State.Store;

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && k !== 'list' && k !== 'type' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach((c) => { if (c == null || c === false) return; el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }

  /** binding to a state path */
  function bind(path, opts) {
    opts = opts || {};
    return {
      get: () => DF.State.getPath(S().s, path),
      set: (v, commit) => { DF.State.setPath(S().s, path, v); S().emit(opts.kind || 'live'); if (commit) S().commit(); else S().autosave(); },
    };
  }
  function resolve(o) { if (o.path) { const b = bind(o.path, o); o.get = o.get || b.get; o.set = o.set || b.set; } return o; }

  const decimals = (step) => { const s = String(step || 1); return s.indexOf('.') < 0 ? 0 : s.length - s.indexOf('.') - 1; };

  function num(o) {
    resolve(o);
    const step = o.step || 1, dec = Math.min(4, decimals(step));
    const v0 = o.get();
    const val = v0 == null || isNaN(v0) ? o.def : +v0;
    const range = h('input', { type: 'range', min: o.min, max: o.max, step, value: Math.max(o.min, Math.min(o.max, val)) });
    const box = h('input', { type: 'number', step, value: +(+val).toFixed(dec) });
    const lab = h('label', { class: o.def != null ? 'reset' : '', title: (o.title ? o.title + '\n' : '') + (o.def != null ? '더블클릭: 기본값 ' + o.def + (o.unit ? ' ' + o.unit : '') : '') }, o.label);
    const apply = (v, commit) => { if (isNaN(v)) return; o.set(v, commit); };
    range.addEventListener('input', () => { const v = +range.value; box.value = +v.toFixed(dec); apply(v, false); });
    range.addEventListener('change', () => apply(+range.value, true));
    box.addEventListener('input', () => { const v = parseFloat(box.value); if (!isNaN(v)) { range.value = Math.max(o.min, Math.min(o.max, v)); apply(v, false); } });
    box.addEventListener('change', () => { const v = parseFloat(box.value); if (!isNaN(v)) apply(v, true); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') box.blur(); e.stopPropagation(); });
    const reset = () => { if (o.def == null) return; range.value = o.def; box.value = o.def; apply(o.def, true); };
    lab.addEventListener('dblclick', reset); range.addEventListener('dblclick', reset);
    const row = h('div', { class: 'row' }, lab, range, box);
    row.refresh = () => { const v = +o.get(); range.value = v; box.value = +v.toFixed(dec); };
    return row;
  }
  function sel(o) {
    resolve(o);
    const s = h('select', null);
    const add = (parent, opts) => opts.forEach((op) => {
      if (op.group) { const g = h('optgroup', { label: op.group }); add(g, op.options); parent.appendChild(g); }
      else { const [v, l] = Array.isArray(op) ? op : [op, op]; parent.appendChild(h('option', { value: String(v) }, l)); }
    });
    add(s, o.options);
    s.value = String(o.get());
    s.addEventListener('change', () => { const raw = s.value; const v = o.numeric || typeof o.get() === 'number' ? (isNaN(+raw) ? raw : +raw) : raw; o.set(v, true); if (o.after) o.after(v); });
    s.addEventListener('keydown', (e) => e.stopPropagation());
    if (o.bare) return s;
    return h('div', { class: 'row two' }, h('label', { title: o.title || '' }, o.label), s);
  }
  function chk(o) {
    resolve(o);
    const c = h('input', { type: 'checkbox' }); c.checked = !!o.get();
    c.addEventListener('change', () => { o.set(o.numeric ? (c.checked ? 1 : 0) : c.checked, true); if (o.after) o.after(c.checked); });
    return h('label', { class: 'chk', title: o.title || '' }, c, o.label);
  }
  function text(o) {
    resolve(o);
    const t = o.multiline ? h('textarea', { placeholder: o.placeholder || '', rows: o.rows || 3 }) : h('input', { type: 'text', placeholder: o.placeholder || '' });
    t.value = o.get() == null ? '' : o.get();
    t.addEventListener('input', () => o.set(t.value, false));
    t.addEventListener('change', () => { o.set(t.value, true); if (o.after) o.after(t.value); });
    t.addEventListener('keydown', (e) => e.stopPropagation());
    if (o.bare) return t;
    return h('div', { class: o.multiline || o.full ? 'row full' : 'row two' }, o.multiline || o.full ? null : h('label', { title: o.title || '' }, o.label), t);
  }
  function seg(o) {
    resolve(o);
    const wrap = h('div', { class: 'seg' });
    o.options.forEach(([v, l]) => {
      const b = h('button', { class: String(o.get()) === String(v) ? 'on' : '' }, l);
      b.addEventListener('click', () => { o.set(v, true); [...wrap.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); if (o.after) o.after(v); });
      wrap.appendChild(b);
    });
    if (o.bare) return wrap;
    return h('div', { class: 'row two' }, h('label', null, o.label), wrap);
  }
  const btn = (label, onclick, cls, title) => h('button', { class: 'btn ' + (cls || ''), onclick, title: title || null }, label);

  /* ---------- colour ---------- */
  function hexOk(v) { return /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(v).trim()); }
  function normHex(v) { v = String(v).trim(); if (v[0] !== '#') v = '#' + v; if (v.length === 4) v = '#' + v.slice(1).split('').map((c) => c + c).join(''); return v.toLowerCase(); }
  function color(o) {
    resolve(o);
    const sw = h('button', { class: 'swatch', title: '컬러피커 열기' }, h('i'));
    const inp = h('input', { type: 'text', spellcheck: false });
    const paint = () => { const v = o.get(); sw.firstChild.style.background = !v || v === 'none' ? 'transparent' : v; inp.value = !v ? '' : v; };
    paint();
    inp.addEventListener('change', () => { const v = inp.value.trim(); if (o.allowNone && (v === '' || v === 'none')) { o.set(o.noneValue != null ? o.noneValue : 'none', true); paint(); return; } if (hexOk(v)) { o.set(normHex(v), true); paint(); } else paint(); });
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    sw.addEventListener('click', (e) => { e.preventDefault(); openPicker(sw, o.get(), (v, commit) => { o.set(v, commit); paint(); }, o.allowNone); });
    const box = h('div', { class: 'color' }, sw, inp);
    if (o.bare) return box;
    return h('div', { class: 'row two' }, h('label', null, o.label), box);
  }
  function hsv2rgb(h_, s, v) { const f = (n) => { const k = (n + h_ / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5) * 255, f(3) * 255, f(1) * 255]; }
  function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0; if (d) { if (mx === r) hh = ((g - b) / d) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; hh *= 60; if (hh < 0) hh += 360; } return [hh, mx ? d / mx : 0, mx]; }
  let popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; document.removeEventListener('pointerdown', outside, true); } }
  function outside(e) { if (popEl && !popEl.contains(e.target)) closePop(); }
  function placePop(el, anchor) {
    document.body.appendChild(el);
    const r = anchor.getBoundingClientRect(), w = el.offsetWidth, hgt = el.offsetHeight;
    let x = r.left, y = r.bottom + 4;
    if (x + w > innerWidth - 6) x = innerWidth - w - 6; if (y + hgt > innerHeight - 6) y = Math.max(6, r.top - hgt - 4);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    popEl = el; setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  function recentColors() { try { return JSON.parse(localStorage.getItem('dateflow.recent') || '[]'); } catch (e) { return []; } }
  function pushRecent(c) { const r = recentColors().filter((x) => x !== c); r.unshift(c); try { localStorage.setItem('dateflow.recent', JSON.stringify(r.slice(0, 12))); } catch (e) {} }
  function openPicker(anchor, value, onChange, allowNone) {
    closePop();
    let [r, g, b] = value && value !== 'none' ? DF.Effects.hexToRgb(value) : [17, 17, 17];
    let [hh, ss, vv] = rgb2hsv(r, g, b);
    const W = 198, Hh = 132;
    const sv = h('canvas', { width: W, height: Hh }), hue = h('canvas', { class: 'hue', width: W, height: 12 });
    const hex = h('input', { type: 'text' }), R_ = h('input', { type: 'number', min: 0, max: 255 }), G_ = h('input', { type: 'number', min: 0, max: 255 }), B_ = h('input', { type: 'number', min: 0, max: 255 });
    const out = () => DF.Effects.rgbToHex(...hsv2rgb(hh, ss, vv));
    const draw = () => {
      const c = sv.getContext('2d'); const base = hsv2rgb(hh, 1, 1);
      c.fillStyle = `rgb(${base.map(Math.round).join(',')})`; c.fillRect(0, 0, W, Hh);
      let gr = c.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
      gr = c.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
      c.strokeStyle = vv > 0.5 ? '#000' : '#fff'; c.beginPath(); c.arc(ss * W, (1 - vv) * Hh, 5, 0, 7); c.stroke();
      const k = hue.getContext('2d'); const hg = k.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 6; i++) hg.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
      k.fillStyle = hg; k.fillRect(0, 0, W, 12); k.fillStyle = '#000'; k.fillRect(hh / 360 * W - 1, 0, 3, 12); k.fillStyle = '#fff'; k.fillRect(hh / 360 * W, 0, 1, 12);
      const rgb = hsv2rgb(hh, ss, vv).map(Math.round); hex.value = out(); R_.value = rgb[0]; G_.value = rgb[1]; B_.value = rgb[2];
    };
    const emit = (commit) => { draw(); onChange(out(), commit); if (commit) pushRecent(out()); };
    const drag = (el, fn) => el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); fn(e); const mv = (ev) => fn(ev); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); emit(true); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); });
    drag(sv, (e) => { const r2 = sv.getBoundingClientRect(); ss = Math.max(0, Math.min(1, (e.clientX - r2.left) / r2.width)); vv = 1 - Math.max(0, Math.min(1, (e.clientY - r2.top) / r2.height)); emit(false); });
    drag(hue, (e) => { const r2 = hue.getBoundingClientRect(); hh = Math.max(0, Math.min(359.9, ((e.clientX - r2.left) / r2.width) * 360)); emit(false); });
    hex.addEventListener('change', () => { if (hexOk(hex.value)) { [hh, ss, vv] = rgb2hsv(...DF.Effects.hexToRgb(normHex(hex.value))); emit(true); } });
    [R_, G_, B_].forEach((x) => x.addEventListener('change', () => { [hh, ss, vv] = rgb2hsv(+R_.value || 0, +G_.value || 0, +B_.value || 0); emit(true); }));
    [hex, R_, G_, B_].forEach((x) => x.addEventListener('keydown', (e) => e.stopPropagation()));
    const rec = h('div', { class: 'recent' }, recentColors().map((c) => h('button', { style: { background: c }, title: c, onclick: () => { [hh, ss, vv] = rgb2hsv(...DF.Effects.hexToRgb(c)); emit(true); } })),
      ['#111111', '#ffffff', '#f2f1ec', '#e0301e', '#1d4fd8'].map((c) => h('button', { style: { background: c }, title: c, onclick: () => { [hh, ss, vv] = rgb2hsv(...DF.Effects.hexToRgb(c)); emit(true); } })));
    const el = h('div', { class: 'pop picker' }, sv, hue,
      h('div', { class: 'vals' }, hex, R_, G_, B_, h('label', null, 'HEX'), h('label', null, 'R'), h('label', null, 'G'), h('label', null, 'B')), rec,
      allowNone ? h('div', { class: 'btns' }, btn('없음 None', () => { onChange('none', true); closePop(); }, 'sm ghost')) : null);
    draw(); placePop(el, anchor);
  }

  /* ---------- font preview & picker ---------- */
  function fontPreview(id, sample, height) {
    const sh = DF.Fonts.shape(sample || 'Aa 0123', id, {});
    if (!sh.ok) return h('span', { style: { fontFamily: DF.Fonts.cssFamily(id), fontSize: (height || 18) * 0.8 + 'px', whiteSpace: 'nowrap' } }, sample || 'Aa 0123');
    const d = DF.Render.segsToD(DF.Render.toCubics(sh.cmds).flatMap((sp) => [['M', ...sp.start]].concat(sp.segs.map((g) => ['C', g[0], g[1], g[2], g[3], g[4], g[5]]), sp.closed ? [['Z']] : [])));
    const top = -Math.max(sh.asc, sh.cap * 1.05), hh = Math.max(sh.asc, sh.cap) - sh.desc;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `-0.05 ${top} ${sh.width + 0.1} ${hh}`);
    svg.setAttribute('preserveAspectRatio', 'xMinYMid meet');
    svg.style.width = (sh.width + 0.1) / hh * (height || 22) + 'px';
    svg.innerHTML = `<path d="${d}" fill="currentColor"/>`;
    return svg;
  }
  function fontPicker(o) {
    resolve(o);
    const b = h('button', { class: 'fontbtn' });
    const paint = () => { b.innerHTML = ''; const id = o.get(); const e = DF.Fonts.get(id); b.appendChild(h('span', null, (e ? e.name : (id || (o.allowInherit ? '(그룹 서체 사용)' : id))))); if (id && e && e.ready) b.appendChild(fontPreview(id, '0123', 14)); };
    paint();
    b.addEventListener('click', () => openFontList(b, o.get(), (id) => { o.set(id, true); paint(); if (o.after) o.after(id); }, o.allowInherit));
    if (o.bare) return b;
    return h('div', { class: 'row two' }, h('label', null, o.label || '서체 Font'), b);
  }
  function openFontList(anchor, current, onPick, allowInherit) {
    closePop();
    const list = h('div', { class: 'pop fontlist' });
    const fill = () => {
      list.innerHTML = '';
      if (allowInherit) list.appendChild(h('div', { class: 'fi' + (!current ? ' on' : ''), onclick: () => { onPick(''); closePop(); } }, h('div', null, '(그룹 서체 사용)')));
      const all = DF.Fonts.list().slice().sort((a, b) => (a.source === b.source ? 0 : a.source === 'user' ? -1 : 1));
      DF.Fonts.builtinMeta().forEach((m) => { if (!all.find((e) => e.id === m.id)) all.push({ id: m.id, name: m.name, note: m.note, source: 'builtin', status: 'unloaded' }); });
      all.forEach((e) => {
        const row = h('div', { class: 'fi' + (e.id === current ? ' on' : '') },
          h('div', null, e.ready ? fontPreview(e.id, 'Aa 0123 가', 22) : h('span', null, e.name), h('div', { class: 'nm' }, e.name + (e.note ? ' · ' + e.note : '') + (e.source === 'user' ? ' · 사용자' : '') + (e.font && e.font.axes.length ? ' · 가변 ' + e.font.axes.map((a) => a.tag).join('/') : ''))),
          e.source === 'user' ? btn('삭제', (ev) => { ev.stopPropagation(); if (confirm(e.name + ' 폰트를 삭제할까요?')) DF.Fonts.removeUserFont(e.id).then(fill); }, 'sm ghost') : h('span'),
          e.warning ? h('div', { class: 'warn' }, e.warning) : null);
        row.addEventListener('click', async () => { if (!e.ready) await DF.Fonts.loadBuiltin(e.id); onPick(e.id); closePop(); });
        list.appendChild(row);
      });
      const up = h('input', { type: 'file', accept: '.otf,.ttf,.woff,.woff2,.ttc', multiple: true, style: { display: 'none' } });
      up.addEventListener('change', async () => {
        let last = null;
        for (const f of up.files) { try { const en = await DF.Fonts.addUserFont(f); last = en; if (en.warning) DF.App.toast(en.name + ': ' + en.warning, true); } catch (err) { DF.App.toast(f.name + ': ' + err.message, true); } }
        fill(); if (last) { onPick(last.id); closePop(); }
      });
      list.appendChild(h('div', { class: 'foot' }, h('button', { class: 'btn primary', onclick: () => up.click() }, '폰트 업로드 (OTF·TTF·WOFF·WOFF2)'), up));
    };
    fill(); placePop(list, anchor);
  }

  /* ---------- curve editor ---------- */
  function curveEditor(getPts, setPts) {
    const c = h('canvas', { class: 'curve', width: 520, height: 220 });
    let pts = (getPts() || [[0, 0], [1, 1]]).map((p) => p.slice());
    const P = 14;
    const toXY = ([x, y]) => [P + x * (c.width - 2 * P), c.height - P - y * (c.height - 2 * P)];
    const fromXY = (X, Y) => [Math.max(0, Math.min(1, (X - P) / (c.width - 2 * P))), Math.max(-0.5, Math.min(1.5, (c.height - P - Y) / (c.height - 2 * P)))];
    const draw = () => {
      const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
      g.strokeStyle = '#e2e2de'; g.lineWidth = 1;
      for (let i = 0; i <= 4; i++) { const [x] = toXY([i / 4, 0]); g.beginPath(); g.moveTo(x, P); g.lineTo(x, c.height - P); g.stroke(); const [, y] = toXY([0, i / 4]); g.beginPath(); g.moveTo(P, y); g.lineTo(c.width - P, y); g.stroke(); }
      const s = pts.slice().sort((a, b) => a[0] - b[0]);
      g.strokeStyle = '#111'; g.lineWidth = 2.5; g.beginPath(); s.forEach((p, i) => { const [x, y] = toXY(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      s.forEach((p) => { const [x, y] = toXY(p); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 2; g.fillRect(x - 5, y - 5, 10, 10); g.strokeRect(x - 5, y - 5, 10, 10); });
    };
    const scale = () => { const r = c.getBoundingClientRect(); return [c.width / r.width, c.height / r.height, r]; };
    let dragI = -1;
    c.addEventListener('pointerdown', (e) => {
      const [sx, sy, r] = scale(); const X = (e.clientX - r.left) * sx, Y = (e.clientY - r.top) * sy;
      dragI = pts.findIndex((p) => { const [x, y] = toXY(p); return Math.abs(x - X) < 10 && Math.abs(y - Y) < 10; });
      if (dragI >= 0 && (e.altKey || e.button === 2)) { if (pts.length > 2) pts.splice(dragI, 1); dragI = -1; draw(); setPts(pts, true); return; }
      if (dragI < 0) { pts.push(fromXY(X, Y)); dragI = pts.length - 1; }
      c.setPointerCapture(e.pointerId); draw(); setPts(pts, false);
    });
    c.addEventListener('pointermove', (e) => { if (dragI < 0) return; const [sx, sy, r] = scale(); pts[dragI] = fromXY((e.clientX - r.left) * sx, (e.clientY - r.top) * sy); draw(); setPts(pts, false); });
    c.addEventListener('pointerup', () => { if (dragI >= 0) { dragI = -1; setPts(pts, true); } });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    draw();
    return h('div', null, c, h('div', { class: 'note' }, '클릭: 점 추가 · 드래그: 이동 · Alt+클릭/우클릭: 삭제 · 가로=입력 t, 세로=출력'));
  }

  /* ---------- sections ---------- */
  function section(id, title, en, build, o) {
    o = o || {};
    let open;
    try { const st = JSON.parse(localStorage.getItem('dateflow.sections') || '{}'); open = id in st ? st[id] : o.open !== false; } catch (e) { open = o.open !== false; }
    const body = h('div', { class: 'body' });
    const head = h('h3', null, title, en ? h('span', { class: 'en' }, en) : null, o.actions ? h('span', { class: 'act', onclick: (e) => e.stopPropagation() }, o.actions) : null);
    const sec = h('div', { class: 'sec' + (open ? ' open' : ''), 'data-sec': id }, head, body);
    head.addEventListener('click', () => { sec.classList.toggle('open'); try { const st = JSON.parse(localStorage.getItem('dateflow.sections') || '{}'); st[id] = sec.classList.contains('open'); localStorage.setItem('dateflow.sections', JSON.stringify(st)); } catch (e) {} });
    build(body);
    return sec;
  }
  const sub = (t) => h('div', { class: 'sub' }, t);
  const note = (t, warn) => h('div', { class: 'note' + (warn ? ' warn' : '') }, t);

  DF.UI = { h, bind, num, sel, chk, text, seg, btn, color, fontPicker, fontPreview, curveEditor, section, sub, note, closePop, placePop, openPicker };
})();
