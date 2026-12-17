/* Glyphflow v2 — mutate.js : random rolls and mutations of operator params (shared by explore and the group dice) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const rnd = Math.random, pick = (a) => a[Math.floor(rnd() * a.length)], U = (a, b) => a + rnd() * (b - a), I = (a, b) => Math.floor(U(a, b + 1));
  const wpick = (pairs) => { let t = rnd() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) { t -= w; if (t <= 0) return v; } return pairs[0][0]; };
  const r2 = (x) => Math.round(x * 100) / 100, clone = (x) => JSON.parse(JSON.stringify(x));
  const FONTS = ['inter-black', 'inter', 'archivo-black', 'anton', 'lm-roman'];

  /* fresh rolls (ranges tuned for strong, legible results) */
  const RAND = {
    space: () => { const mode = wpick([['aperture', 2], ['counter', 0.8], ['space', 2], ['pocket', 1.5], ['mass', 2], ['density', 1.3]]); return { mode, close: r2(mode === 'mass' ? U(0.2, 0.42) : U(0.08, 0.3)), massMode: 'negative', reach: r2(U(0.45, 0.9)), thresh: r2(U(0.2, 0.4)), levels: I(3, 5), top: r2(U(0.36, 0.5)), arrange: rnd() < 0.1 ? 'alphabet' : 'inplace' }; },
    symmetry: () => { const tf = wpick([['mirrorX', 2], ['mirrorY', 1], ['rotate', 1.5], ['rotN', 2], ['shift', 2], ['scale', 1.5]]); return { tf, angle: pick([45, 60, 90, 90, 120, 180, I(15, 170)]), copies: tf === 'scale' ? I(3, 6) : I(2, 5), shift: r2(U(0.6, 1.6)), shiftAngle: pick([0, 0, 45, 90, 135]), ratio: r2(U(0.12, 0.5)), combine: wpick([['xor', 5], ['and', 1.5], ['exact1', 1.5], ['atleast', 1], ['or', tf === 'shift' || tf === 'mirrorX' ? 0.2 : 1]]), k: 2, center: rnd() < 0.5 ? 'canvas' : 'bbox' }; },
    skeleton: () => ({ prune: r2(U(0.75, 1.3)), arrange: wpick([['inplace', 8], ['explode', 1], ['unwind', 1]]), rows: I(2, 5), stretch: r2(U(0.7, 0.85)) }),
    weight: () => { const source = wpick([['original', 1.5], ['mono', 1], ['curve', 1.5], ['nib', 2.5], ['stroke', 1]]); const mn = r2(U(0.05, 0.5)); return { source, gain: r2(U(0.9, 2.2)), min: mn, max: r2(mn + U(0.6, 2)), nibAngle: I(-60, 60), strokeW: Array.from({ length: 5 }, () => U(0.2, 2).toFixed(1)).join(', '), profile: wpick([['none', 6], ['reverse', 2], ['phase', 2]]), phase: r2(U(0.2, 0.8)), quant: rnd() < 0.6 ? 0 : I(2, 4), smooth: I(2, 5), render: wpick([['fill', 7], ['beads', 1.5], ['lines', 1.5]]), beadGap: r2(U(0.9, 1.6)), lines: I(2, 4), lineW: r2(U(0.12, 0.3)), pen: rnd() < 0.8 ? 'round' : 'square', penAngle: pick([0, 45]), stencil: rnd() < 0.15, stencilR: r2(U(1.1, 1.8)) }; },
    module: () => { const pr = pick(DF.Rules.PRESETS.filter((p) => p.id !== 'E11')); let p = { rule: clone(pr.rule), char: pick(['a', 'g', 'e', 'R', 'o']), presetId: pr.id }; p.rule.grid = I(12, 26); if (rnd() < 0.35) p = mutateModule(p, 0.3); return p; },
    combine: () => ({ with: -1, op: wpick([['xor', 6], ['sub', 1.5], ['rsub', 1], ['and', 1.5]]), dx: 0, dy: 0 }),
  };
  // keys that define the "kind" of a step (kept by the plain dice, re-rolled by shift+dice)
  const KIND = { space: ['mode'], symmetry: ['tf'], skeleton: ['arrange'], weight: ['source', 'render'], module: [], combine: ['with'] };

  const snapTo = (v, d) => { const s = d.step || 0.01; return Math.max(d.min, Math.min(d.max, Math.round(v / s) * s)); };
  function mutate(step, amt) {
    const s = clone(step); const Op = DF.Ops.OPS[s.op];
    if (s.op === 'module') { s.p = mutateModule(s.p, amt); return s; }
    const vis = (Op.params || []).filter((d) => (!d.show || d.show(s.p)) && ['range', 'select', 'check'].includes(d.type));
    if (!vis.length) return s;
    const n = Math.max(1, Math.round(vis.length * amt * 0.6)); const chosen = vis.slice().sort(() => rnd() - 0.5).slice(0, n);
    chosen.forEach((d) => {
      if (d.type === 'range') { const span = d.max - d.min; s.p[d.k] = snapTo(amt > 0.7 ? d.min + rnd() * span : s.p[d.k] + (rnd() * 2 - 1) * span * amt * 0.8, d); }
      else if (d.type === 'select') { const o = d.options.filter((x) => x[0] !== s.p[d.k]); if (o.length) s.p[d.k] = pick(o)[0]; }
      else if (d.type === 'check') s.p[d.k] = !s.p[d.k];
    });
    return s;
  }
  const KEYS = ['none', 'depth', 'row', 'col', 'checker', 'diag', 'dir', 'rand'], ROTS = ['none', 'dir', 'flow', 'checker', 'rand4', 'row', 'col'], BM = ['center', 'round', 'diag', 'concave', 'module'];
  function normRule(r) {
    ['inside', 'outside', 'counter', 'junction', 'terminal'].forEach((k) => { r[k] = Object.assign({ mods: [], key: 'none', rot: 'none', scale: 1, inv: false }, r[k] || {}); });
    r.boundary = Object.assign({ mode: 'center', mods: ['quarter'], invert: false }, r.boundary || {}); r.recursion = Object.assign({ on: false, grid: 9 }, r.recursion || {}); r.grid = r.grid || 18; r.seed = r.seed || 1; return r;
  }
  function mutateModule(p, amt) {
    p = clone(p); const r = normRule(p.rule); const mods = Object.keys(DF.Rules.MOD).filter((m) => m !== 'empty');
    if (rnd() < 0.25 * amt) { const x = pick(DF.Rules.PRESETS); p.rule = normRule(clone(x.rule)); p.rule.grid = r.grid; p.presetId = null; return p; }
    const ops = [
      () => { r.grid = Math.max(6, Math.min(44, Math.round(r.grid * (0.6 + rnd() * 0.9)))); },
      () => { r.inside.mods = rnd() < 0.5 ? [pick(mods)] : [pick(mods), pick(mods)]; },
      () => { r.outside.mods = rnd() < 0.45 ? [] : [pick(['dot', 'spark', 'astroid', 'hair', 'circle', 'plus', 'truchet'])]; r.outside.scale = r2(0.3 + rnd() * 0.7); },
      () => { r.inside.key = pick(KEYS); }, () => { r.inside.rot = pick(ROTS); }, () => { r.boundary.mode = pick(BM); },
      () => { r.inside.inv = !r.inside.inv; }, () => { r.inside.depthScale = r.inside.depthScale ? null : { a: 0.15, b: 1.15 }; },
      () => { r.counter.mods = rnd() < 0.4 ? [] : [pick(mods)]; }, () => { r.junction.mods = rnd() < 0.5 ? [] : [pick(['circle', 'plus', 'full', 'ring'])]; r.junction.radius = 1.2; },
      () => { r.seed = 1 + Math.floor(rnd() * 999); },
    ];
    const n = Math.max(1, Math.round(1 + amt * 3)); for (let i = 0; i < n; i++) pick(ops)();
    p.rule = r; p.presetId = null; return p;
  }
  /** re-roll a step; keepKind keeps the step's variant (e.g. 어긋남 stays 어긋남) */
  function reroll(step, keepKind) {
    const s = clone(step); const fresh = RAND[s.op] ? RAND[s.op]() : {};
    if (keepKind) (KIND[s.op] || []).forEach((k) => { fresh[k] = s.p[k]; });
    s.p = Object.assign({}, s.p, fresh); return s;
  }
  DF.Mutate = { RAND, KIND, mutate, mutateModule, reroll, normRule, FONTS, rnd, pick, U, I, wpick, r2, clone };
})();
