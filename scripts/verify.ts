/**
 * Numerical verification of the kernel against closed-form solutions.
 * Run with: bun scripts/verify.ts
 */
import { solidVolume, csgSubtract, polysBounds } from '../src/core/csg';
import { boxPolys, cylinderPolys } from '../src/core/primitives';
import { Doc, MATERIALS, defaultDoc, evaluateAssembly, Feature, Part } from '../src/core/model';
import { buildMesh } from '../src/core/mesher';
import { solveStructural } from '../src/core/fea';
import { solveThermal } from '../src/core/thermal';
import { solveFluid } from '../src/core/fluid';
import { makeDrawing } from '../src/core/drawing';

declare const process: { exit(code: number): void };

let failures = 0;
function check(name: string, ok: boolean, detail: string): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  —  ${detail}`);
  if (!ok) failures++;
}

/* ---------- 1. CSG volumes ---------- */
const box = boxPolys(20, 20, 20);
const cyl = cylinderPolys(5, 40, 48);
const vBox = solidVolume(box);
const cut = csgSubtract(box, cyl);
const vCut = solidVolume(cut);
const expectCut = 8000 - Math.PI * 25 * 20;
check('CSG box volume', Math.abs(vBox - 8000) / 8000 < 0.01, `${vBox.toFixed(1)} vs 8000`);
check('CSG subtract volume', Math.abs(vCut - expectCut) / expectCut < 0.02, `${vCut.toFixed(1)} vs ${expectCut.toFixed(1)}`);
check('CSG inputs untouched', Math.abs(solidVolume(box) - 8000) < 1, `${solidVolume(box).toFixed(1)} after the cut`);
const bb = polysBounds(cut)!;
check('CSG bounds', Math.abs(bb.min[0] + 10) < 1e-6 && Math.abs(bb.max[2] - 10) < 1e-6, `x ${bb.min[0]}..${bb.max[0]}`);

/* ---------- 2. mesh generation ---------- */
const demo = defaultDoc();
const demoAsm = evaluateAssembly(demo);
const demoMesh = buildMesh(demo, demoAsm, 28);
check('voxel mesh', demoMesh.elemCount > 500, `${demoMesh.elemCount} elements, h=${demoMesh.h.toFixed(2)} mm`);
check(
  'per-part element assignment',
  new Set(Array.from(demoMesh.elemPart)).size === 2,
  `parts present: ${new Set(Array.from(demoMesh.elemPart)).size}`,
);

/* ---------- 3. bar under axial load ---------- */
function beamDoc(): Doc {
  const feature: Feature = {
    id: 'b1', name: 'Beam', kind: 'box', op: 'base',
    params: { w: 100, h: 10, d: 10 }, position: [0, 0, 0], rotation: [0, 0, 0],
  };
  const part: Part = {
    id: 'beam', name: 'Beam', color: '#888', materialId: 'steel',
    position: [0, 0, 0], rotation: [0, 0, 0], features: [feature],
  };
  return { name: 'beam', parts: [part], contacts: [], materials: MATERIALS };
}
const bdoc = beamDoc();
const bAsm = evaluateAssembly(bdoc);
const bMesh = buildMesh(bdoc, bAsm, 30);
const fixedFace = [{ id: 'c', part: 'beam', axis: 0 as const, side: 'min' as const }];

const axial = solveStructural(bdoc, bMesh, {
  constraints: fixedFace,
  forces: [{ id: 'f', part: 'beam', axis: 0, side: 'max', force: 100 }],
  gravity: false,
});
const axialAnalytic = (100 * 100) / (100 * 210000);
check(
  'axial bar extension',
  Math.abs(axial.maxDisp - axialAnalytic) / axialAnalytic < 0.15,
  `${axial.maxDisp.toExponential(3)} mm vs FL/AE ${axialAnalytic.toExponential(3)} mm`,
);
check(
  'global equilibrium',
  Math.abs(Math.abs(axial.reaction[0]) - 100) / 100 < 0.01,
  `reaction ${axial.reaction[0].toFixed(2)} N vs 100 N applied`,
);
// the reported peak sits on the fully clamped face, where lateral straining is
// prevented (Poisson boundary layer), so it exceeds the nominal F/A value
check(
  'axial stress',
  axial.maxStress > 0.95 && axial.maxStress < 1.8,
  `${axial.maxStress.toFixed(3)} MPa vs nominal F/A = 1.0 MPa (peak at the clamped face)`,
);

/* ---------- 4. cantilever with distributed load ---------- */
const udl = solveStructural(bdoc, bMesh, {
  constraints: fixedFace,
  // -Z over the whole top face => uniformly distributed load, total 100 N
  forces: [{ id: 'f', part: 'beam', axis: 2, side: 'max', force: 100 }],
  gravity: false,
});
const P = Math.abs(udl.reaction[2]);
const I = (10 * 10 ** 3) / 12;
const udlExpected = (P * 100 ** 3) / (8 * 210000 * I);
check(
  'cantilever UDL deflection',
  Math.abs(udl.maxDisp - udlExpected) / udlExpected < 0.2,
  `${udl.maxDisp.toFixed(4)} mm vs qL^4/8EI ${udlExpected.toFixed(4)} mm (P=${P.toFixed(1)} N)`,
);
check(
  'cantilever bending stress',
  udl.maxStress > 10 && udl.maxStress < 45,
  `${udl.maxStress.toFixed(1)} MPa (beam theory at the root ≈ ${((P * 100 * 5) / (2 * I)).toFixed(0)} MPa)`,
);

/* ---------- 5. steady conduction ---------- */
const tRes = solveThermal(bdoc, bMesh, {
  temps: [
    { id: 'a', part: 'beam', axis: 0, side: 'min', value: 100 },
    { id: 'b', part: 'beam', axis: 0, side: 'max', value: 0 },
  ],
  convection: [],
  flux: [],
  generation: 0,
});
check('thermal min/max', Math.abs(tRes.maxT - 100) < 1 && Math.abs(tRes.minT) < 1, `${tRes.minT.toFixed(2)} … ${tRes.maxT.toFixed(2)} °C`);
let midSum = 0;
let midN = 0;
for (let i = 0; i < tRes.positions.length / 3; i++) {
  if (Math.abs(tRes.positions[i * 3]) < bMesh.h * 0.51) {
    midSum += tRes.temp[i];
    midN++;
  }
}
const midT = midSum / Math.max(midN, 1);
check('thermal linear profile', midN > 0 && Math.abs(midT - 50) < 5, `mid-plane ${midT.toFixed(1)} °C vs 50 °C analytic (${midN} nodes)`);

/* ---------- 6. convection boundary ---------- */
const tConv = solveThermal(bdoc, bMesh, {
  temps: [{ id: 'a', part: 'beam', axis: 0, side: 'min', value: 100 }],
  convection: [{ id: 'v', part: 'beam', axis: 0, side: 'max', h: 10, Tinf: 0 }],
  flux: [],
  generation: 0,
});
// k(100-T)/L = h T  ->  T = 45/10.45
const expectConv = 45 / 10.45;
check(
  'convection boundary temperature',
  Math.abs(tConv.minT - expectConv) / expectConv < 0.3,
  `${tConv.minT.toFixed(2)} °C vs 1D fin ${expectConv.toFixed(2)} °C`,
);

/* ---------- 7. lattice-Boltzmann flow ---------- */
const fluid = solveFluid(demo, demoAsm, { gridX: 90, inlet: 0.075, steps: 900, sliceAxis: 'y' });
check(
  'LBM flow field',
  fluid.blocked > 50 && fluid.maxSpeed > 0.05 && Number.isFinite(fluid.maxSpeed) && fluid.maxSpeed < 0.5,
  `${fluid.nx}x${fluid.ny}, blocked=${fluid.blocked}, maxSpeed=${fluid.maxSpeed.toFixed(3)}`,
);

/* ---------- 8. drawing sheet ---------- */
const drawing = makeDrawing(demo);
check(
  'drawing sheet',
  drawing.svg.startsWith('<svg') && (drawing.svg.match(/<path/g) ?? []).length > 10 && drawing.edgeCount > 20,
  `${drawing.views} views, ${drawing.edgeCount} projected edges, scale ${drawing.scaleText}`,
);

/* ---------- 9. assembly bonded contact ---------- */
const assemblyRes = solveStructural(demo, demoMesh, {
  constraints: [{ id: 'c', part: 'part_bracket', axis: 2, side: 'min' }],
  forces: [{ id: 'f', part: 'part_pin', axis: 2, side: 'max', force: 2000 }],
  gravity: true,
});
check(
  'load path through bonded contact',
  Math.abs(Math.abs(assemblyRes.reaction[2]) - 2000) / 2000 < 0.05 && assemblyRes.maxDisp > 0,
  `reaction ${assemblyRes.reaction[2].toFixed(1)} N, max disp ${assemblyRes.maxDisp.toFixed(4)} mm, ${assemblyRes.ms.toFixed(0)} ms`,
);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
