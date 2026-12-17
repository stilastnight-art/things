/* Glyphflow — recipes.js : the 33 specimens chosen from the specimen book, rebuilt as pipelines */
(function () {
  'use strict';
  const DF = (window.DF = window.DF || {});
  const src = (text, font, margin, extra) => ['source', Object.assign({ text, font, margin }, extra || {})];
  const preset = (id) => { const p = DF.Rules.PRESETS.find((x) => x.id === id); return { rule: JSON.parse(JSON.stringify(p.rule)), char: 'a', presetId: id }; };
  const AG = () => src('ag', 'inter-black', 0.12, { tracking: 0.1 });
  const R = () => src('R', 'lm-roman', 0.14);
  const Gg = () => src('G', 'inter-black', 0.2);
  const AMP = () => src('&', 'inter', 0.15);
  const RB = () => src('R', 'inter-black', 0.13);
  const A = () => src('a', 'inter-black', 0.16);
  const FAM = { space: '① 공간', sym: '② 대칭', stroke: '③④ 골격 · 두께', module: '⑤ 모듈', pipe: '결합 파이프라인' };
  const L = [
    { id: 'A02', fam: 'space', name: '어퍼처만', steps: [AG(), ['space', { mode: 'aperture', close: 0.13 }]] },
    { id: 'A08', fam: 'space', name: '깊은 주머니', steps: [AG(), ['space', { mode: 'pocket', thresh: 0.3, reach: 0.6 }]], disp: { 0: 'outline' } },
    { id: 'A11', fam: 'space', name: '여백의 알파벳', steps: [AG(), ['space', { mode: 'space', close: 0.13, arrange: 'alphabet' }]] },
    { id: 'A12', fam: 'space', name: '단어의 질량', steps: [AG(), ['space', { mode: 'mass', close: 0.32, massMode: 'negative' }]] },
    { id: 'A16', fam: 'space', name: '공간의 농도', steps: [AG(), ['space', { mode: 'density', levels: 4, top: 0.44, reach: 0.6 }]], disp: { 0: 'black' } },
    { id: 'C01', fam: 'sym', name: '좌우 거울 XOR', steps: [Gg(), ['symmetry', { tf: 'mirrorX', combine: 'xor', center: 'canvas' }]] },
    { id: 'C02', fam: 'sym', name: '90° 회전 XOR', steps: [Gg(), ['symmetry', { tf: 'rotate', angle: 90, combine: 'xor', center: 'canvas' }]] },
    { id: 'C03', fam: 'sym', name: '획 두께만큼 어긋남', steps: [Gg(), ['symmetry', { tf: 'shift', copies: 2, shift: 1.15, combine: 'xor' }]] },
    { id: 'C06', fam: 'sym', name: '3회전 패리티', steps: [Gg(), ['symmetry', { tf: 'rotN', copies: 3, combine: 'xor', center: 'canvas' }]] },
    { id: 'C09', fam: 'sym', name: '동심 축소 패리티', steps: [Gg(), ['symmetry', { tf: 'scale', copies: 5, ratio: 0.2, combine: 'xor', center: 'canvas' }]] },
    { id: 'C11', fam: 'sym', name: '대칭의 핵', steps: [Gg(), ['symmetry', { tf: 'mirrorX', combine: 'and', center: 'canvas' }]] },
    { id: 'B03', fam: 'stroke', name: '획의 표본', steps: [R(), ['skeleton', { prune: 0.9, arrange: 'explode', stretch: 0.78 }], ['weight', { source: 'original', gain: 2.6, smooth: 0 }]] },
    { id: 'B04', fam: 'stroke', name: '한 줄로 풀린 글자', steps: [R(), ['skeleton', { prune: 0.9, arrange: 'unwind', rows: 4, stretch: 0.8 }], ['weight', { source: 'original', gain: 0.9, smooth: 0 }]] },
    { id: 'B09', fam: 'stroke', name: '위상 이동', steps: [R(), ['skeleton', { prune: 0.9 }], ['weight', { source: 'original', gain: 1, profile: 'phase', phase: 0.5, smooth: 0 }]] },
    { id: 'B10', fam: 'stroke', name: '두께 역순', steps: [R(), ['skeleton', { prune: 0.9 }], ['weight', { source: 'original', gain: 1, profile: 'reverse', smooth: 0 }]] },
    { id: 'B12', fam: 'stroke', name: '염주', steps: [R(), ['skeleton', { prune: 0.9 }], ['weight', { source: 'original', gain: 1, render: 'beads', beadGap: 1, smooth: 0 }]] },
    { id: 'B16', fam: 'stroke', name: '속도의 두께', steps: [R(), ['skeleton', { prune: 0.9 }], ['weight', { source: 'curve', min: 0.14, max: 1.05, smooth: 4 }]] },
    { id: 'D05', fam: 'stroke', name: '곡률 압력', steps: [AMP(), ['skeleton', { prune: 1.2 }], ['weight', { source: 'curve', min: 0.3, max: 2.3, smooth: 6 }]] },
    { id: 'D06', fam: 'stroke', name: '3단 두께', steps: [AMP(), ['skeleton', { prune: 1.2 }], ['weight', { source: 'nib', nibAngle: 30, min: 0.35, max: 1.6, quant: 3, smooth: 2 }]] },
    { id: 'D11', fam: 'stroke', name: '삼중선', steps: [AMP(), ['skeleton', { prune: 1.2 }], ['weight', { source: 'mono', max: 1.15, render: 'lines', lines: 3, lineW: 0.2 }]] },
    { id: 'D16', fam: 'stroke', name: '획별 무게', steps: [AMP(), ['skeleton', { prune: 1.2 }], ['weight', { source: 'stroke', strokeW: '1.8, .4, 1.1, .3, .8', min: 0, max: 1.8, smooth: 3 }]] },
    ...['E01', 'E02', 'E03', 'E04', 'E09', 'E10', 'E14', 'E15', 'E17'].map((id) => ({ id, fam: 'module', name: null, steps: [RB(), ['module', preset(id)]] })),
    { id: 'F01', fam: 'pipe', name: '여백으로 쓴 획', steps: [A(), ['space', { mode: 'space', close: 0.1 }], ['skeleton', { prune: 0.8 }], ['weight', { source: 'nib', nibAngle: 30, min: 0.17, max: 1.1, smooth: 3 }]], disp: { 0: 'outline' } },
    { id: 'F04', fam: 'pipe', name: '어긋남을 다시 쓰기', steps: [A(), ['symmetry', { tf: 'shift', copies: 2, shift: 1, combine: 'xor' }], ['skeleton', { prune: 1.0 }], ['weight', { source: 'nib', nibAngle: 30, min: 0.11, max: 0.82, smooth: 3 }]], disp: { 1: 'gray' } },
    { id: 'F05', fam: 'pipe', name: '스텐실을 모듈로', steps: [A(), ['skeleton', { prune: 1.0 }], ['weight', { source: 'mono', max: 1.55, stencil: true, stencilR: 1.35 }], ['module', { rule: { grid: 24, inside: DF.Rules.S(['full', 'ring', 'dot'], { key: 'depth' }), boundary: { mode: 'round' } }, char: 'a', presetId: null }]] },
  ];
  L.forEach((r) => { if (!r.name) r.name = DF.Rules.PRESETS.find((x) => x.id === r.id).name; });
  function build(r) {
    return r.steps.map(([op, p], i) => { const s = DF.Ops.makeStep(op, JSON.parse(JSON.stringify(p))); if (r.disp && r.disp[i]) s.display = r.disp[i]; return s; });
  }
  DF.RecipesV1 = { list: L, FAM, build };
})();
