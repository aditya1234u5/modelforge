import { Doc } from './model';
import { Axis, Side, SimMesh, selectFaceNodes, surfaceMesh } from './mesher';

/**
 * Static structural FEA on the voxel hex mesh.
 * Element stiffness is precomputed once per material (all elements are
 * identical cubes), then a matrix-free element-by-element conjugate gradient
 * solve gives displacements and von Mises stresses.
 */

const SIGN: ReadonlyArray<readonly [number, number, number]> = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];
const GP = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];

function elasticityD(E: number, nu: number): Float64Array {
  const D = new Float64Array(36);
  const c = (E * (1 - nu)) / ((1 + nu) * (1 - 2 * nu));
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      D[i * 6 + j] = i === j ? c : (E * nu) / ((1 + nu) * (1 - 2 * nu));
    }
  }
  const G = E / (2 * (1 + nu));
  D[3 * 6 + 3] = G;
  D[4 * 6 + 4] = G;
  D[5 * 6 + 5] = G;
  return D;
}

/** Strain-displacement matrix for a cube of side h (Voigt: xx yy zz xy yz xz). */
function hexB(h: number, xi: number, eta: number, zeta: number): Float64Array {
  const B = new Float64Array(6 * 24);
  const jac = 2 / h;
  for (let i = 0; i < 8; i++) {
    const [sx, sy, sz] = SIGN[i];
    const dx = (sx / 8) * (1 + sy * eta) * (1 + sz * zeta) * jac;
    const dy = (sy / 8) * (1 + sx * xi) * (1 + sz * zeta) * jac;
    const dz = (sz / 8) * (1 + sx * xi) * (1 + sy * eta) * jac;
    const c = i * 3;
    B[0 * 24 + c] = dx;
    B[1 * 24 + c + 1] = dy;
    B[2 * 24 + c + 2] = dz;
    B[3 * 24 + c] = dy;
    B[3 * 24 + c + 1] = dx;
    B[4 * 24 + c + 1] = dz;
    B[4 * 24 + c + 2] = dy;
    B[5 * 24 + c] = dz;
    B[5 * 24 + c + 2] = dx;
  }
  return B;
}

function hex8Ke(h: number, D: Float64Array): Float64Array {
  const Ke = new Float64Array(576);
  const detJ = (h / 2) ** 3;
  const DB = new Float64Array(6 * 24);
  for (const xi of GP) {
    for (const eta of GP) {
      for (const zeta of GP) {
        const B = hexB(h, xi, eta, zeta);
        for (let r = 0; r < 6; r++) {
          for (let c = 0; c < 24; c++) {
            let s = 0;
            for (let k = 0; k < 6; k++) s += D[r * 6 + k] * B[k * 24 + c];
            DB[r * 24 + c] = s;
          }
        }
        for (let i = 0; i < 24; i++) {
          for (let j = 0; j < 24; j++) {
            let s = 0;
            for (let k = 0; k < 6; k++) s += B[k * 24 + i] * DB[k * 24 + j];
            Ke[i * 24 + j] += s * detJ;
          }
        }
      }
    }
  }
  return Ke;
}

export interface FaceSel {
  id: string;
  part: string | 'all';
  axis: Axis;
  side: Side;
}
export interface ForceBC extends FaceSel {
  force: number; // newtons, applied into the body along the face normal
}
export interface StructuralSetup {
  constraints: FaceSel[];
  forces: ForceBC[];
  gravity: boolean;
}

export interface StructuralResult {
  kind: 'structural';
  maxDisp: number;
  maxStress: number;
  minStress: number;
  iterations: number;
  residual: number;
  ms: number;
  dofCount: number;
  elemCount: number;
  massKg: number;
  reaction: [number, number, number];
  safetyFactor: number;
  warnings: string[];
  uniqueNodes: number[];
  positions: Float32Array;
  indices: Uint32Array;
  disp: Float32Array;
  stress: Float32Array;
  nodeCount: number;
}

export function solveStructural(doc: Doc, mesh: SimMesh, setup: StructuralSetup): StructuralResult {
  const start = performance.now();
  const warnings: string[] = [];
  const nNodes = mesh.nodeCount;
  const nDof = nNodes * 3;
  const elemCount = mesh.elemCount;
  if (elemCount === 0) throw new Error('No finite elements were generated. Increase the mesh resolution or check the model.');

  const partIndex = new Map(mesh.partIds.map((id, i) => [id, i]));
  const matIds = Array.from(new Set(doc.parts.map((p) => p.materialId)));
  const keByMat = new Map<string, Float64Array>();
  for (const id of matIds) {
    const mat = doc.materials.find((m) => m.id === id) ?? doc.materials[0];
    keByMat.set(id, hex8Ke(mesh.h, elasticityD(mat.E, mat.nu)));
  }
  const matOfElem = new Int32Array(elemCount);
  const matList: string[] = [];
  const matIndex = new Map<string, number>();
  for (let p = 0; p < doc.parts.length; p++) {
    const mid = doc.parts[p].materialId;
    if (!matIndex.has(mid)) {
      matIndex.set(mid, matList.length);
      matList.push(mid);
    }
  }
  const matIdxOfPart = doc.parts.map((p) => matIndex.get(p.materialId) ?? 0);
  for (let e = 0; e < elemCount; e++) matOfElem[e] = matIdxOfPart[mesh.elemPart[e]];
  const keList = matList.map((id) => keByMat.get(id)!);

  // element DOF table
  const dofs = new Int32Array(elemCount * 24);
  for (let e = 0; e < elemCount; e++) {
    for (let i = 0; i < 8; i++) {
      const node = mesh.elements[e * 8 + i];
      dofs[e * 24 + i * 3] = node * 3;
      dofs[e * 24 + i * 3 + 1] = node * 3 + 1;
      dofs[e * 24 + i * 3 + 2] = node * 3 + 2;
    }
  }

  // diagonal (Jacobi preconditioner)
  const diag = new Float64Array(nDof);
  for (let e = 0; e < elemCount; e++) {
    const K = keList[matOfElem[e]];
    for (let i = 0; i < 24; i++) diag[dofs[e * 24 + i]] += K[i * 24 + i];
  }
  for (let i = 0; i < nDof; i++) if (diag[i] <= 0) diag[i] = 1;

  // loads
  const b = new Float64Array(nDof);
  let massKg = 0;
  const cellVol = mesh.h ** 3; // mm^3
  if (setup.gravity) {
    for (let e = 0; e < elemCount; e++) {
      const mat = doc.materials.find((m) => m.id === matList[matOfElem[e]]) ?? doc.materials[0];
      const m = mat.density * cellVol * 1e-9;
      massKg += m;
      const f = (m * 9.80665) / 8;
      for (let i = 0; i < 8; i++) {
        const node = mesh.elements[e * 8 + i];
        b[node * 3 + 2] -= f;
      }
    }
  } else {
    for (let e = 0; e < elemCount; e++) {
      const mat = doc.materials.find((m) => m.id === matList[matOfElem[e]]) ?? doc.materials[0];
      massKg += mat.density * cellVol * 1e-9;
    }
  }

  const fixed = new Uint8Array(nDof);
  let constrainedNodes = 0;
  for (const c of setup.constraints) {
    const nodes = selectFaceNodes(mesh, c.part, c.axis, c.side);
    if (!nodes.length) warnings.push(`Constraint face on ${c.part === 'all' ? 'model' : c.part} is empty.`);
    for (const n of nodes) {
      fixed[n * 3] = 1;
      fixed[n * 3 + 1] = 1;
      fixed[n * 3 + 2] = 1;
    }
    constrainedNodes += nodes.length;
  }
  if (!constrainedNodes) warnings.push('No fixed constraint defined — the solve is singular.');

  for (const f of setup.forces) {
    const nodes = selectFaceNodes(mesh, f.part, f.axis, f.side);
    if (!nodes.length) {
      warnings.push(`Load face on ${f.part === 'all' ? 'model' : f.part} is empty.`);
      continue;
    }
    const sign = f.side === 'max' ? -1 : 1;
    const share = f.force / nodes.length;
    let dropped = 0;
    for (const n of nodes) {
      if (fixed[n * 3 + f.axis]) {
        dropped += share;
        continue;
      }
      b[n * 3 + f.axis] += sign * share;
    }
    if (Math.abs(dropped) > Math.abs(f.force) * 0.005) {
      warnings.push(
        `${((dropped / f.force) * 100).toFixed(1)}% of one load was dropped because it sits on nodes that are also fixed.`,
      );
    }
  }

  for (let i = 0; i < nDof; i++) if (fixed[i]) b[i] = 0;

  // matrix-free element-by-element matvec
  const local = new Float64Array(24);
  const res = new Float64Array(24);
  const applyK = (x: Float64Array, out: Float64Array): void => {
    out.fill(0);
    for (let e = 0; e < elemCount; e++) {
      const K = keList[matOfElem[e]];
      const base = e * 24;
      for (let i = 0; i < 24; i++) local[i] = x[dofs[base + i]];
      for (let i = 0; i < 24; i++) {
        let s = 0;
        const row = i * 24;
        for (let j = 0; j < 24; j++) s += K[row + j] * local[j];
        res[i] = s;
      }
      for (let i = 0; i < 24; i++) out[dofs[base + i]] += res[i];
    }
  };

  const u = new Float64Array(nDof);
  const r = new Float64Array(nDof);
  const z = new Float64Array(nDof);
  const p = new Float64Array(nDof);
  const q = new Float64Array(nDof);
  r.set(b);
  for (let i = 0; i < nDof; i++) if (fixed[i]) r[i] = 0;
  let bNorm = 0;
  for (let i = 0; i < nDof; i++) bNorm += b[i] * b[i];
  bNorm = Math.sqrt(bNorm) || 1;

  for (let i = 0; i < nDof; i++) z[i] = r[i] / diag[i];
  p.set(z);
  let rz = 0;
  for (let i = 0; i < nDof; i++) rz += r[i] * z[i];
  let iterations = 0;
  let residual = 1;
  const maxIter = Math.min(4000, Math.max(400, Math.round(nDof / 4)));
  const tol = 1e-8;

  for (let it = 0; it < maxIter; it++) {
    applyK(p, q);
    for (let i = 0; i < nDof; i++) if (fixed[i]) q[i] = 0;
    let pq = 0;
    for (let i = 0; i < nDof; i++) pq += p[i] * q[i];
    if (!isFinite(pq) || pq <= 0) {
      warnings.push('Solver broke down (non-positive energy). Check constraints and contacts.');
      break;
    }
    const alpha = rz / pq;
    for (let i = 0; i < nDof; i++) {
      u[i] += alpha * p[i];
      r[i] -= alpha * q[i];
    }
    for (let i = 0; i < nDof; i++) if (fixed[i]) r[i] = 0;
    let rNorm = 0;
    for (let i = 0; i < nDof; i++) rNorm += r[i] * r[i];
    rNorm = Math.sqrt(rNorm);
    residual = rNorm / bNorm;
    iterations = it + 1;
    if (residual < tol) break;
    for (let i = 0; i < nDof; i++) z[i] = r[i] / diag[i];
    let rzNew = 0;
    for (let i = 0; i < nDof; i++) rzNew += r[i] * z[i];
    const beta = rzNew / (rz || 1e-300);
    for (let i = 0; i < nDof; i++) p[i] = z[i] + beta * p[i];
    rz = rzNew;
  }
  if (!isFinite(u[0])) warnings.push('Solution contains invalid values — the model may be unconstrained.');

  // stresses
  const vmElem = new Float64Array(elemCount);
  const Bc = hexB(mesh.h, 0, 0, 0);
  let maxStress = 0;
  for (let e = 0; e < elemCount; e++) {
    const D = elasticityD(
      (doc.materials.find((m) => m.id === matList[matOfElem[e]]) ?? doc.materials[0]).E,
      (doc.materials.find((m) => m.id === matList[matOfElem[e]]) ?? doc.materials[0]).nu,
    );
    const base = e * 24;
    for (let i = 0; i < 24; i++) local[i] = u[dofs[base + i]];
    const strain = new Float64Array(6);
    for (let rI = 0; rI < 6; rI++) {
      let s = 0;
      for (let c = 0; c < 24; c++) s += Bc[rI * 24 + c] * local[c];
      strain[rI] = s;
    }
    const st = new Float64Array(6);
    for (let rI = 0; rI < 6; rI++) {
      let s = 0;
      for (let k = 0; k < 6; k++) s += D[rI * 6 + k] * strain[k];
      st[rI] = s;
    }
    const vm = Math.sqrt(
      0.5 * ((st[0] - st[1]) ** 2 + (st[1] - st[2]) ** 2 + (st[2] - st[0]) ** 2) +
        3 * (st[3] ** 2 + st[4] ** 2 + st[5] ** 2),
    );
    vmElem[e] = vm;
    if (vm > maxStress) maxStress = vm;
  }

  const nodeStress = new Float64Array(nNodes);
  const nodeCount = new Int32Array(nNodes);
  for (let e = 0; e < elemCount; e++) {
    for (let i = 0; i < 8; i++) {
      const n = mesh.elements[e * 8 + i];
      nodeStress[n] += vmElem[e];
      nodeCount[n] += 1;
    }
  }
  for (let n = 0; n < nNodes; n++) if (nodeCount[n] > 0) nodeStress[n] /= nodeCount[n];

  let maxDisp = 0;
  let minStress = Infinity;
  for (let n = 0; n < nNodes; n++) {
    const d = Math.hypot(u[n * 3], u[n * 3 + 1], u[n * 3 + 2]);
    if (d > maxDisp) maxDisp = d;
    if (nodeCount[n] > 0) minStress = Math.min(minStress, nodeStress[n]);
  }
  if (!isFinite(minStress)) minStress = 0;

  // reactions
  applyK(u, q);
  const reaction: [number, number, number] = [0, 0, 0];
  for (let n = 0; n < nNodes; n++) {
    if (!fixed[n * 3]) continue;
    for (let k = 0; k < 3; k++) reaction[k] += q[n * 3 + k];
  }

  const yieldStress = Math.min(
    ...doc.parts.map((p) => (doc.materials.find((m) => m.id === p.materialId) ?? doc.materials[0]).yieldStrength),
  );

  const skin = surfaceMesh(mesh);
  const nU = skin.uniqueNodes.length;
  const positions = new Float32Array(nU * 3);
  const disp = new Float32Array(nU * 3);
  const stress = new Float32Array(nU);
  skin.uniqueNodes.forEach((n, i) => {
    positions[i * 3] = mesh.nodes[n * 3];
    positions[i * 3 + 1] = mesh.nodes[n * 3 + 1];
    positions[i * 3 + 2] = mesh.nodes[n * 3 + 2];
    disp[i * 3] = u[n * 3];
    disp[i * 3 + 1] = u[n * 3 + 1];
    disp[i * 3 + 2] = u[n * 3 + 2];
    stress[i] = nodeStress[n];
  });

  return {
    kind: 'structural',
    maxDisp,
    maxStress,
    minStress,
    iterations,
    residual,
    ms: performance.now() - start,
    dofCount: nDof,
    elemCount,
    massKg,
    reaction,
    safetyFactor: maxStress > 1e-9 ? yieldStress / maxStress : Infinity,
    warnings,
    uniqueNodes: skin.uniqueNodes,
    positions,
    indices: skin.indices,
    disp,
    stress,
    nodeCount: nNodes,
  };
}
