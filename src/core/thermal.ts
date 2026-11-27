import { Doc } from './model';
import { SimMesh, boundaryFaceArea, selectFaceNodes, surfaceMesh } from './mesher';
import { FaceSel } from './fea';

/**
 * Steady-state heat conduction on the voxel hex mesh.
 * k∇²T = -q‴ with Dirichlet temperature faces (exact elimination, not a
 * penalty), convection faces and surface heat flux.
 */

export interface TempBC extends FaceSel {
  value: number;
}
export interface ConvBC extends FaceSel {
  h: number;
  Tinf: number;
}
export interface FluxBC extends FaceSel {
  q: number;
}
export interface ThermalSetup {
  temps: TempBC[];
  convection: ConvBC[];
  flux: FluxBC[];
  generation: number; // W/m^3
}

export interface ThermalResult {
  kind: 'thermal';
  minT: number;
  maxT: number;
  iterations: number;
  residual: number;
  ms: number;
  dofCount: number;
  elemCount: number;
  heatIn: number;
  warnings: string[];
  uniqueNodes: number[];
  positions: Float32Array;
  indices: Uint32Array;
  temp: Float32Array;
}

const SIGNS: ReadonlyArray<readonly [number, number, number]> = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];

function hexGrad(h: number, xi: number, eta: number, zeta: number): Float64Array {
  const g = new Float64Array(24);
  const jac = 2 / h;
  for (let i = 0; i < 8; i++) {
    const [sx, sy, sz] = SIGNS[i];
    g[i * 3] = (sx / 8) * (1 + sy * eta) * (1 + sz * zeta) * jac;
    g[i * 3 + 1] = (sy / 8) * (1 + sx * xi) * (1 + sz * zeta) * jac;
    g[i * 3 + 2] = (sz / 8) * (1 + sx * xi) * (1 + sy * eta) * jac;
  }
  return g;
}

function hex8KeThermal(h: number, k: number): Float64Array {
  const Ke = new Float64Array(64);
  const detJ = (h / 2) ** 3;
  const gp = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];
  for (const xi of gp) {
    for (const eta of gp) {
      for (const zeta of gp) {
        const g = hexGrad(h, xi, eta, zeta);
        for (let i = 0; i < 8; i++) {
          for (let j = 0; j < 8; j++) {
            const s = g[i * 3] * g[j * 3] + g[i * 3 + 1] * g[j * 3 + 1] + g[i * 3 + 2] * g[j * 3 + 2];
            Ke[i * 8 + j] += k * s * detJ;
          }
        }
      }
    }
  }
  return Ke;
}

export function solveThermal(doc: Doc, mesh: SimMesh, setup: ThermalSetup): ThermalResult {
  const start = performance.now();
  const warnings: string[] = [];
  const nNodes = mesh.nodeCount;
  const elemCount = mesh.elemCount;
  if (!elemCount) throw new Error('No finite elements were generated. Increase the mesh resolution.');

  const matList = Array.from(new Set(doc.parts.map((p) => p.materialId)));
  const matIndex = new Map(matList.map((id, i) => [id, i]));
  const matIdxOfPart = doc.parts.map((p) => matIndex.get(p.materialId) ?? 0);
  const keList = matList.map((id) => {
    const m = doc.materials.find((x) => x.id === id) ?? doc.materials[0];
    return hex8KeThermal(mesh.h, m.k);
  });
  const matOfElem = new Int32Array(elemCount);
  for (let e = 0; e < elemCount; e++) matOfElem[e] = matIdxOfPart[mesh.elemPart[e]];

  const dofs = new Int32Array(elemCount * 8);
  for (let e = 0; e < elemCount; e++) {
    for (let i = 0; i < 8; i++) dofs[e * 8 + i] = mesh.elements[e * 8 + i];
  }

  const diag = new Float64Array(nNodes);
  for (let e = 0; e < elemCount; e++) {
    const K = keList[matOfElem[e]];
    for (let i = 0; i < 8; i++) diag[dofs[e * 8 + i]] += K[i * 8 + i];
  }

  const extraDiag = new Float64Array(nNodes);
  const b = new Float64Array(nNodes);
  let heatFromLoads = 0;

  // boundary area is measured from the element faces lying on the selected face,
  // so holes and part edges are accounted for and total heat flow is exact
  for (const c of setup.convection) {
    const nodes = selectFaceNodes(mesh, c.part, c.axis, c.side);
    if (!nodes.length) {
      warnings.push('Convection face is empty.');
      continue;
    }
    const per = boundaryFaceArea(mesh, nodes) / nodes.length;
    for (const n of nodes) {
      extraDiag[n] += c.h * per;
      b[n] += c.h * per * c.Tinf;
    }
  }
  for (const f of setup.flux) {
    const nodes = selectFaceNodes(mesh, f.part, f.axis, f.side);
    if (!nodes.length) {
      warnings.push('Heat flux face is empty.');
      continue;
    }
    const area = boundaryFaceArea(mesh, nodes);
    const per = area / nodes.length;
    for (const n of nodes) b[n] += f.q * per;
    heatFromLoads += f.q * area;
  }
  if (setup.generation) {
    const per = (setup.generation * mesh.h ** 3) / 8;
    for (let e = 0; e < elemCount; e++) {
      for (let i = 0; i < 8; i++) b[dofs[e * 8 + i]] += per;
    }
    heatFromLoads += setup.generation * mesh.h ** 3 * elemCount;
  }

  // Dirichlet faces: exact elimination via a particular solution
  const fixedT = new Float64Array(nNodes);
  const isFixed = new Uint8Array(nNodes);
  let fixedCount = 0;
  for (const t of setup.temps) {
    const nodes = selectFaceNodes(mesh, t.part, t.axis, t.side);
    if (!nodes.length) warnings.push('Temperature face is empty.');
    for (const n of nodes) {
      isFixed[n] = 1;
      fixedT[n] = t.value;
      fixedCount++;
    }
  }
  if (!fixedCount) warnings.push('No fixed temperature — the field is only defined up to a constant.');

  for (let i = 0; i < nNodes; i++) if (diag[i] + extraDiag[i] <= 0) diag[i] = 1;

  const local = new Float64Array(8);
  const res = new Float64Array(8);
  const applyA = (x: Float64Array, out: Float64Array): void => {
    out.fill(0);
    for (let e = 0; e < elemCount; e++) {
      const K = keList[matOfElem[e]];
      const base = e * 8;
      for (let i = 0; i < 8; i++) local[i] = x[dofs[base + i]];
      for (let i = 0; i < 8; i++) {
        let s = 0;
        for (let j = 0; j < 8; j++) s += K[i * 8 + j] * local[j];
        res[i] = s;
      }
      for (let i = 0; i < 8; i++) out[dofs[base + i]] += res[i];
    }
    for (let i = 0; i < nNodes; i++) out[i] += extraDiag[i] * x[i];
  };

  const ax0 = new Float64Array(nNodes);
  applyA(fixedT, ax0);
  const rhs = new Float64Array(nNodes);
  for (let i = 0; i < nNodes; i++) rhs[i] = isFixed[i] ? 0 : b[i] - ax0[i];

  const u = new Float64Array(nNodes);
  const r = new Float64Array(nNodes);
  const z = new Float64Array(nNodes);
  const p = new Float64Array(nNodes);
  const q = new Float64Array(nNodes);
  r.set(rhs);
  let bNorm = 0;
  for (let i = 0; i < nNodes; i++) bNorm += rhs[i] * rhs[i];
  bNorm = Math.sqrt(bNorm);
  if (bNorm < 1e-12) bNorm = 1;

  for (let i = 0; i < nNodes; i++) z[i] = r[i] / (diag[i] + extraDiag[i]);
  p.set(z);
  let rz = 0;
  for (let i = 0; i < nNodes; i++) rz += r[i] * z[i];
  let iterations = 0;
  let residual = 1;
  const maxIter = Math.min(6000, Math.max(400, nNodes * 2));

  for (let it = 0; it < maxIter; it++) {
    applyA(p, q);
    for (let i = 0; i < nNodes; i++) if (isFixed[i]) q[i] = 0;
    let pq = 0;
    for (let i = 0; i < nNodes; i++) pq += p[i] * q[i];
    if (!isFinite(pq) || pq <= 0) {
      warnings.push('Thermal solver broke down — check that at least one boundary is fixed.');
      break;
    }
    const alpha = rz / pq;
    for (let i = 0; i < nNodes; i++) {
      u[i] += alpha * p[i];
      r[i] -= alpha * q[i];
    }
    for (let i = 0; i < nNodes; i++) if (isFixed[i]) r[i] = 0;
    let rNorm = 0;
    for (let i = 0; i < nNodes; i++) rNorm += r[i] * r[i];
    residual = Math.sqrt(rNorm) / bNorm;
    iterations = it + 1;
    if (residual < 1e-10) break;
    for (let i = 0; i < nNodes; i++) z[i] = r[i] / (diag[i] + extraDiag[i]);
    let rzNew = 0;
    for (let i = 0; i < nNodes; i++) rzNew += r[i] * z[i];
    const beta = rzNew / (rz || 1e-300);
    for (let i = 0; i < nNodes; i++) p[i] = z[i] + beta * p[i];
    rz = rzNew;
  }

  const T = new Float64Array(nNodes);
  for (let i = 0; i < nNodes; i++) T[i] = u[i] + fixedT[i];

  // heat entering through the fixed-temperature boundaries = reaction flux
  const fluxVec = new Float64Array(nNodes);
  applyA(T, fluxVec);
  let fixedHeat = 0;
  for (let i = 0; i < nNodes; i++) if (isFixed[i]) fixedHeat += fluxVec[i];
  const heatIn = heatFromLoads + fixedHeat;

  let minT = Infinity;
  let maxT = -Infinity;
  for (let n = 0; n < nNodes; n++) {
    if (T[n] < minT) minT = T[n];
    if (T[n] > maxT) maxT = T[n];
  }

  const skin = surfaceMesh(mesh);
  const nU = skin.uniqueNodes.length;
  const positions = new Float32Array(nU * 3);
  const temp = new Float32Array(nU);
  skin.uniqueNodes.forEach((n, i) => {
    positions[i * 3] = mesh.nodes[n * 3];
    positions[i * 3 + 1] = mesh.nodes[n * 3 + 1];
    positions[i * 3 + 2] = mesh.nodes[n * 3 + 2];
    temp[i] = T[n];
  });

  return {
    kind: 'thermal',
    minT,
    maxT,
    iterations,
    residual,
    ms: performance.now() - start,
    dofCount: nNodes,
    elemCount,
    heatIn,
    warnings,
    uniqueNodes: skin.uniqueNodes,
    positions,
    indices: skin.indices,
    temp,
  };
}
