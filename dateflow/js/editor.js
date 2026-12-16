/* Dateflow — editor.js : canvas view, selection & direct manipulation */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const R = Math.PI / 180;
  const s = () => DF.State.Store.s;
  const NS = 'http://www.w3.org/2000/svg';

  const E = {
    selection: new Set(), tool: 'select', view: { z: 0.5, x: 40, y: 40 }, vp: null, stage: null, art: null, overlay: null, hover: null,
    init(vp) {
      this.vp = vp;
      this.stage = document.createElement('div'); this.stage.id = 'stage';
      this.checker = document.createElement('div'); this.checker.className = 'checker';
      this.artWrap = document.createElement('div');
      this.overlay = document.createElementNS(NS, 'svg'); this.overlay.id = 'overlay';
      this.shadow = document.createElement('div'); this.shadow.className = 'artboard-shadow';
      this.stage.append(this.checker, this.artWrap, this.shadow, this.overlay);
      vp.appendChild(this.stage);
      vp.tabIndex = 0;
      vp.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
      vp.addEventListener('pointerdown', (e) => this.onDown(e));
      vp.addEventListener('pointermove', (e) => this.onHover(e));
      vp.addEventListener('dblclick', (e) => { const t = e.target.closest && e.target.closest('[data-id]'); if (!t) DF.App.fitView(); });
      new ResizeObserver(() => { if (!this.didFit) { this.didFit = true; DF.App.fitView(); } }).observe(vp);
    },
    applyView() {
      const v = this.view;
      this.stage.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
      const zl = document.getElementById('zoomlabel'); if (zl) zl.value = Math.round(v.z * 100) + '%';
    },
    fitView() {
      const st = s(); const r = this.vp.getBoundingClientRect();
      const z = Math.min((r.width - 60) / st.canvas.w, (r.height - 60) / st.canvas.h);
      this.view.z = Math.max(0.02, z); this.view.x = (r.width - st.canvas.w * this.view.z) / 2; this.view.y = (r.height - st.canvas.h * this.view.z) / 2;
      this.applyView();
    },
    zoomAt(f, cx, cy) {
      const v = this.view; const r = this.vp.getBoundingClientRect();
      if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
      const nz = Math.max(0.02, Math.min(40, v.z * f));
      v.x = cx - (cx - v.x) * (nz / v.z); v.y = cy - (cy - v.y) * (nz / v.z); v.z = nz; this.applyView();
    },
    onWheel(e) {
      e.preventDefault();
      const r = this.vp.getBoundingClientRect();
      if (e.shiftKey && !e.ctrlKey) { this.view.x -= e.deltaY; this.applyView(); return; }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) { this.view.x -= e.deltaX; this.applyView(); return; }
      this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    },
    toCanvas(e) { const r = this.vp.getBoundingClientRect(); return [(e.clientX - r.left - this.view.x) / this.view.z, (e.clientY - r.top - this.view.y) / this.view.z]; },
    setTool(t) {
      this.tool = t; this.vp.classList.toggle('pan', t === 'hand'); this.vp.classList.toggle('pen', t === 'pen');
      document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
      if (t === 'pen' && !DF.Layouts.byId[s().layout.id].drawable) { DF.Panels.setLayout('drawn'); DF.App.toast('「직접 그린 패스」 레이아웃으로 전환했습니다. 캔버스에 드래그해 경로를 그리세요.'); }
      DF.App.rebuildRight();
    },

    /* ---------- drawing ---------- */
    draw(scene) {
      const st = s();
      const svg = DF.Render.toSVG(scene, { screen: true, clip: !st.canvas.showOutside, showHidden: true });
      this.artWrap.innerHTML = svg;
      this.art = this.artWrap.firstChild;
      const W = st.canvas.w, H = st.canvas.h;
      this.art.setAttribute('width', W); this.art.setAttribute('height', H);
      [this.stage, this.checker, this.shadow].forEach((el) => { el.style.width = W + 'px'; el.style.height = H + 'px'; });
      this.checker.style.display = st.canvas.transparent ? 'block' : 'none';
      this.overlay.setAttribute('width', W); this.overlay.setAttribute('height', H); this.overlay.setAttribute('viewBox', `0 0 ${W} ${H}`);
      // locked layers: no pointer events
      Object.entries(st.layers).forEach(([l, lp]) => { if (!lp.locked) return; const id = { day: 'Dates', weekday: 'Weekdays', wdtag: 'Weekday_Tags', month: 'Month', year: 'Year', week: 'Weeks', graphics: 'Graphics', graphicsFront: 'Graphics_Front' }[l]; const g = id && this.art.querySelector('#' + id); if (g) g.style.pointerEvents = 'none'; });
      this.art.querySelectorAll('g[id] > [data-id]').forEach((n) => { n.setAttribute('pointer-events', 'bounding-box'); });
      this.scene = scene;
      this.drawOverlay();
    },
    worldOfLocal(x, y) { const g = s().layout.global, st = s(); const c = Math.cos(g.rot * R), sn = Math.sin(g.rot * R); return [st.canvas.w / 2 + g.x + (x * c - y * sn) * g.scale, st.canvas.h / 2 + g.y + (x * sn + y * c) * g.scale]; },
    localOfWorld(x, y) { const g = s().layout.global, st = s(); const dx = (x - st.canvas.w / 2 - g.x) / g.scale, dy = (y - st.canvas.h / 2 - g.y) / g.scale; const c = Math.cos(-g.rot * R), sn = Math.sin(-g.rot * R); return [dx * c - dy * sn, dx * sn + dy * c]; },
    drawOverlay() {
      const st = s(); const W = st.canvas.w, H = st.canvas.h; const G = st.canvas.guides;
      let o = '';
      if (G.grid) { const sp = Math.max(2, G.spacing); for (let x = sp; x < W; x += sp) o += `<line class="gridl" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`; for (let y = sp; y < H; y += sp) o += `<line class="gridl" x1="0" y1="${y}" x2="${W}" y2="${y}"/>`; }
      if (G.center) o += `<line class="guide" x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}"/><line class="guide" x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}"/>`;
      if (G.margin) o += `<rect class="guide" x="${G.marginSize}" y="${G.marginSize}" width="${Math.max(0, W - 2 * G.marginSize)}" height="${Math.max(0, H - 2 * G.marginSize)}"/>`;
      const sc = this.scene;
      if (sc) {
        const byId = new Map(sc.items.map((i) => [i.id, i])); (sc.aux || []).forEach((p) => byId.set(p.id, p));
        this.selection.forEach((id) => { const it = byId.get(id); if (!it || !it.bbox) return; const b = it.bbox; o += `<rect class="sel${it.locked ? ' locked' : ''}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`; });
        if (this.hover && !this.selection.has(this.hover)) { const it = byId.get(this.hover); if (it && it.bbox) o += `<rect class="hover" x="${it.bbox.x}" y="${it.bbox.y}" width="${it.bbox.w}" height="${it.bbox.h}"/>`; }
      }
      if (this.marq) { const m = this.marq; o += `<rect class="marq" x="${Math.min(m[0], m[2])}" y="${Math.min(m[1], m[3])}" width="${Math.abs(m[2] - m[0])}" height="${Math.abs(m[3] - m[1])}"/>`; }
      const L = st.layout;
      if (L.id === 'bezier' && this.tool !== 'pen') {
        const p = DF.Layouts.paramsFor('bezier', L.params);
        const pts = [0, 1, 2, 3].map((i) => this.worldOfLocal(p['x' + i], p['y' + i]));
        o += `<path class="hline" d="M${pts[0]}L${pts[1]}M${pts[3]}L${pts[2]}"/>`;
        const r = 5 / this.view.z;
        pts.forEach((q, i) => { o += `<rect class="handle" data-handle="${i}" x="${q[0] - r}" y="${q[1] - r}" width="${2 * r}" height="${2 * r}"/>`; });
      }
      if (this.penPts && this.penPts.length > 1) o += `<path class="penpath" d="M${this.penPts.map((q) => q.join(',')).join('L')}"/>`;
      else if (L.id === 'drawn' && this.tool === 'pen' && L.params.points) o += `<path class="hline" d="M${L.params.points.map((q) => this.worldOfLocal(q[0], q[1]).join(',')).join('L')}"/>`;
      this.overlay.innerHTML = o;
    },

    /* ---------- selection ---------- */
    select(ids, add) { if (!add) this.selection.clear(); (ids || []).forEach((i) => this.selection.add(i)); this.drawOverlay(); DF.App.rebuildRight(); DF.App.status(); },
    toggle(id) { if (this.selection.has(id)) this.selection.delete(id); else this.selection.add(id); this.drawOverlay(); DF.App.rebuildRight(); DF.App.status(); },
    clear() { if (!this.selection.size) return; this.selection.clear(); this.drawOverlay(); DF.App.rebuildRight(); DF.App.status(); },
    selectWhere(fn, add) { const sc = this.scene; if (!sc) return; this.select(sc.items.filter((it) => !it.hidden && fn(it)).map((it) => it.id), add); },
    selectRelated(kind) {
      const sc = this.scene; if (!sc) return; const src = sc.items.filter((i) => this.selection.has(i.id)); if (!src.length) return;
      const keys = new Set(src.map((i) => kind === 'weekday' ? i.el.dow : kind === 'week' ? (i.el.mi || 0) + ':' + (i.el.rowG != null ? i.el.rowG : i.el.row) : kind === 'month' ? i.el.mi : i.kind));
      this.selectWhere((it) => (kind === 'kind' ? keys.has(it.kind) : it.kind === 'day' && keys.has(kind === 'weekday' ? it.el.dow : kind === 'week' ? (it.el.mi || 0) + ':' + (it.el.rowG != null ? it.el.rowG : it.el.row) : it.el.mi)));
    },

    /* ---------- pointer ---------- */
    onHover(e) {
      if (this.dragging) return;
      const t = e.target.closest && e.target.closest('[data-id]');
      const id = t ? t.getAttribute('data-id') : null;
      if (id !== this.hover) { this.hover = id; this.drawOverlay(); }
    },
    onDown(e) {
      this.vp.focus({ preventScroll: true });
      DF.UI.closePop();
      const st = s();
      const panMode = this.tool === 'hand' || e.button === 1 || this.space;
      if (panMode) return this.panDrag(e);
      if (e.button !== 0) return;
      const [cx, cy] = this.toCanvas(e);
      const hnd = e.target.getAttribute && e.target.getAttribute('data-handle');
      if (hnd != null) return this.handleDrag(e, +hnd);
      if (this.tool === 'pen') return this.penDrag(e);
      const t = e.target.closest && e.target.closest('[data-id]');
      if (t && !e.altKey) {
        const id = t.getAttribute('data-id');
        if (e.shiftKey || e.metaKey || e.ctrlKey) { this.toggle(id); return; }
        if (!this.selection.has(id)) this.select([id]);
        return this.moveDrag(e, cx, cy);
      }
      // marquee
      this.marq = [cx, cy, cx, cy]; this.dragging = true;
      const add = e.shiftKey;
      this.vp.setPointerCapture(e.pointerId);
      const mv = (ev) => { const [x, y] = this.toCanvas(ev); this.marq[2] = x; this.marq[3] = y; this.drawOverlay(); };
      const up = () => {
        this.vp.removeEventListener('pointermove', mv); this.vp.removeEventListener('pointerup', up); this.dragging = false;
        const m = this.marq; this.marq = null;
        const x0 = Math.min(m[0], m[2]), x1 = Math.max(m[0], m[2]), y0 = Math.min(m[1], m[3]), y1 = Math.max(m[1], m[3]);
        if (x1 - x0 < 2 && y1 - y0 < 2) { if (!add) this.clear(); else this.drawOverlay(); return; }
        const ids = this.scene.items.filter((it) => !it.hidden && it.bbox && !st.layers[it.kind].locked && it.bbox.x < x1 && it.bbox.x + it.bbox.w > x0 && it.bbox.y < y1 && it.bbox.y + it.bbox.h > y0).map((it) => it.id);
        this.select(ids, add);
      };
      this.vp.addEventListener('pointermove', mv); this.vp.addEventListener('pointerup', up);
    },
    panDrag(e) {
      const sx = e.clientX, sy = e.clientY, vx = this.view.x, vy = this.view.y;
      this.vp.classList.add('panning'); this.vp.setPointerCapture(e.pointerId);
      const mv = (ev) => { this.view.x = vx + ev.clientX - sx; this.view.y = vy + ev.clientY - sy; this.applyView(); };
      const up = () => { this.vp.classList.remove('panning'); this.vp.removeEventListener('pointermove', mv); this.vp.removeEventListener('pointerup', up); };
      this.vp.addEventListener('pointermove', mv); this.vp.addEventListener('pointerup', up);
    },
    moveDrag(e, sx, sy) {
      const st = s(); const ov = st.overrides;
      const ids = [...this.selection].filter((id) => { if (id.startsWith('aux:')) { const a = st.aux.find((x) => 'aux:' + x.uid === id); return a && !a.locked; } const o = ov[id]; const it = this.scene.items.find((i) => i.id === id); return !(o && o.locked) && !(it && st.layers[it.kind].locked); });
      if (!ids.length) return;
      const start = {};
      ids.forEach((id) => {
        if (id.startsWith('aux:')) { const a = st.aux.find((x) => 'aux:' + x.uid === id); start[id] = DF.State.clone(a.p); }
        else start[id] = { dx: (ov[id] && ov[id].dx) || 0, dy: (ov[id] && ov[id].dy) || 0 };
      });
      this.dragging = true; this.vp.setPointerCapture(e.pointerId);
      let moved = false;
      const mv = (ev) => {
        let [x, y] = this.toCanvas(ev); let dx = x - sx, dy = y - sy;
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        if (!moved && Math.hypot(dx, dy) * this.view.z < 2) return; moved = true;
        ids.forEach((id) => {
          if (id.startsWith('aux:')) { const a = st.aux.find((q) => 'aux:' + q.uid === id); const p0 = start[id]; const W = st.canvas.w, H = st.canvas.h;
            const mvk = { line: [['x1', 'y1'], ['x2', 'y2']], hline: [[null, 'y']], vline: [['x', null]], rect: [['x', 'y']], ellipse: [['cx', 'cy']], dot: [['cx', 'cy']], ruler: [['x', 'y']], text: [['x', 'y']], svg: [['x', 'y']], ticks: [['cx', 'cy', 1]] }[a.type] || [];
            mvk.forEach(([kx, ky, frac]) => { if (kx) a.p[kx] = +(((p0[kx] != null ? p0[kx] : DF.Aux.TYPES[a.type].params.find((q) => q.k === kx).def)) + (frac ? dx / W : dx)).toFixed(frac ? 4 : 2); if (ky) a.p[ky] = +(((p0[ky] != null ? p0[ky] : DF.Aux.TYPES[a.type].params.find((q) => q.k === ky).def)) + (frac ? dy / H : dy)).toFixed(frac ? 4 : 2); });
          } else { ov[id] = ov[id] || {}; ov[id].dx = +(start[id].dx + dx).toFixed(2); ov[id].dy = +(start[id].dy + dy).toFixed(2); }
        });
        DF.State.Store.emit('live');
      };
      const up = () => { this.dragging = false; this.vp.removeEventListener('pointermove', mv); this.vp.removeEventListener('pointerup', up); if (moved) { DF.State.Store.commit(); DF.App.rebuildRight(); } };
      this.vp.addEventListener('pointermove', mv); this.vp.addEventListener('pointerup', up);
    },
    handleDrag(e, i) {
      const L = s().layout; this.dragging = true; this.vp.setPointerCapture(e.pointerId);
      const mv = (ev) => { const [x, y] = this.toCanvas(ev); const [lx, ly] = this.localOfWorld(x, y); L.params['x' + i] = +lx.toFixed(1); L.params['y' + i] = +ly.toFixed(1); DF.State.Store.emit('live'); };
      const up = () => { this.dragging = false; this.vp.removeEventListener('pointermove', mv); this.vp.removeEventListener('pointerup', up); DF.State.Store.commit(); DF.App.rebuildRight(); };
      this.vp.addEventListener('pointermove', mv); this.vp.addEventListener('pointerup', up);
    },
    penDrag(e) {
      this.penPts = [this.toCanvas(e)]; this.dragging = true; this.vp.setPointerCapture(e.pointerId);
      const mv = (ev) => { const q = this.toCanvas(ev); const l = this.penPts[this.penPts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) * this.view.z > 4) { this.penPts.push(q); this.drawOverlay(); } };
      const up = () => {
        this.dragging = false; this.vp.removeEventListener('pointermove', mv); this.vp.removeEventListener('pointerup', up);
        const pts = this.penPts; this.penPts = null;
        if (pts.length < 2) { this.drawOverlay(); return; }
        // simplify: keep points ≥ 10pt apart
        const out = [pts[0]]; pts.forEach((q) => { const l = out[out.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 10) out.push(q); }); if (out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
        const L = s().layout; if (L.id !== 'drawn') DF.Panels.setLayout('drawn');
        s().layout.params.points = out.map(([x, y]) => this.localOfWorld(x, y).map((v) => +v.toFixed(1)));
        DF.State.Store.commit(); DF.State.Store.emit('live'); DF.App.toast('경로를 적용했습니다 — 다시 그리면 교체됩니다. (V: 선택 도구)');
      };
      this.vp.addEventListener('pointermove', mv); this.vp.addEventListener('pointerup', up);
    },
    nudge(dx, dy) {
      const ov = s().overrides; let n = 0;
      this.selection.forEach((id) => { if (id.startsWith('aux:')) return; const o = (ov[id] = ov[id] || {}); if (o.locked) return; o.dx = (o.dx || 0) + dx; o.dy = (o.dy || 0) + dy; n++; });
      if (n) { DF.State.Store.emit('live'); DF.State.Store.commit(); }
    },
  };
  DF.Editor = E;
})();
