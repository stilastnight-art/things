/* Glyphflow v2 — recipes.js : the 33 chosen specimens as v2 documents (whole-block scope = same look as the specimen book) */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  /** convert a v1 pipeline (source step + ops) into a v2 document */
  function fromV1(steps) {
    const src = steps[0]; const E = DF.Engine;
    const layout = { text: src.p.text, font: src.p.font, art: 'square', fit: 'ink', margin: Math.round(src.p.margin * 1000), tracking: Math.round((src.p.tracking || 0) * 1000), leading: 1.1, align: 'center', valign: 'middle', wrap: 'manual', showSource: src.display || 'off' };
    const rest = steps.slice(1).map((s) => { const n = E.step(s.op, JSON.parse(JSON.stringify(s.p)), { display: s.display || 'off', uid: s.uid }); if (s.op === 'combine') n.p.with = s.p.with - 1; return n; });
    return E.newDoc(layout, rest);
  }
  const V1 = DF.RecipesV1;
  const list = V1.list.map((r) => ({ id: r.id, fam: r.fam, name: r.name, build: () => fromV1(V1.build(r)) }));
  DF.Recipes = { list, FAM: V1.FAM, fromV1 };
})();
