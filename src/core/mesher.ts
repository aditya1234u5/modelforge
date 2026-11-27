import { V3 } from './csg';
import { AssemblyEval, Doc } from './model';

/**
 * Voxel (hexahedral) mesher. The analytic inside-functions of the CSG tree are
 * sampled at cell centres, which turns any boolean solid into an all-hex mesh.
 * Nodes shared by two parts are merged when the parts are bonded, which is how
 * assembly contacts enter the finite element model.
 */
export interface SimMesh {
  h: number;
  origin: V3;
  nodes: Float32Array; // 3 * nodeCount
  nodeCount: number;
  elements: Int32Array; // 8 * elemCount (local node order)
  elemCount: number;
  elemPart: Int32Array; // part index per element
  partIds: string[];
  nodeParts: Int32Array; // bitmask of part indices touching each node
  bbox: { min: V3; max: V3 };
  cellCount: number;
}

/** Union-find over parts connected by bonded contacts. */
function regionRoots(doc: Doc): number[] {
  const idx = new Map(doc.parts.map((p, i) => [p.id, i]));
  const parent = doc.parts.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const unite = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (const c of doc.contacts) {
    if (c.type !== 'bonded') continue;
    const a = idx.get(c.a);
    const b = idx.get(c.b);
    if (a !== undefined && b !== undefined) unite(a, b);
  }
  return parent.map((_, i) => find(i));
}

export function buildMesh(doc: Doc, asm: AssemblyEval, resolution: number, maxCells = 26000): SimMesh {
  const bounds = asm.bounds ?? { min: [0, 0, 0] as V3, max: [100, 100, 100] as V3 };
  const size: V3 = [
    Math.max(bounds.max[0] - bounds.min[0], 1e-3),
    Math.max(bounds.max[1] - bounds.min[1], 1e-3),
    Math.max(bounds.max[2] - bounds.min[2], 1e-3),
  ];
  const target = Math.min(64, Math.max(8, Math.round(resolution)));
  let h = Math.max(size[0], size[1], size[2]) / target;
  let nx = 0, ny = 0, nz = 0;
  for (let guard = 0; guard < 40; guard++) {
    nx = Math.max(1, Math.ceil(size[0] / h));
    ny = Math.max(1, Math.ceil(size[1] / h));
    nz = Math.max(1, Math.ceil(size[2] / h));
    if (nx * ny * nz <= maxCells) break;
    h *= 1.1;
  }

  const origin: V3 = [bounds.min[0], bounds.min[1], bounds.min[2]];
  const root = regionRoots(doc);
  const insideFns = asm.parts.map((p) => p.insideWorld);

  const nodeMap = new Map<string, number>();
  const nodeCoords: number[] = [];
  const elementList: number[] = [];
  const elemPart: number[] = [];
  const nodeParts: number[] = [];
  const partBit = (pi: number): number => (pi < 31 ? 1 << pi : 0);

  const nodeId = (ix: number, iy: number, iz: number, part: number): number => {
    const key = `${part}|${ix}|${iy},${iz}`;
    const existing = nodeMap.get(key);
    if (existing !== undefined) return existing;
    const id = nodeCoords.length / 3;
    nodeCoords.push(origin[0] + ix * h, origin[1] + iy * h, origin[2] + iz * h);
    nodeMap.set(key, id);
    nodeParts.push(0);
    return id;
  };

  for (let k = 0; k < nz; k++) {
    const cz = origin[2] + (k + 0.5) * h;
    for (let j = 0; j < ny; j++) {
      const cy = origin[1] + (j + 0.5) * h;
      for (let i = 0; i < nx; i++) {
        const cx = origin[0] + (i + 0.5) * h;
        let part = -1;
        for (let pi = 0; pi < insideFns.length; pi++) {
          if (insideFns[pi]([cx, cy, cz])) {
            part = pi;
            break;
          }
        }
        if (part < 0) continue;
        const reg = root[part];
        const ids = [
          nodeId(i, j, k, reg),
          nodeId(i + 1, j, k, reg),
          nodeId(i + 1, j + 1, k, reg),
          nodeId(i, j + 1, k, reg),
          nodeId(i, j, k + 1, reg),
          nodeId(i + 1, j, k + 1, reg),
          nodeId(i + 1, j + 1, k + 1, reg),
          nodeId(i, j + 1, k + 1, reg),
        ];
        for (const id of ids) nodeParts[id] |= partBit(part);
        elementList.push(...ids);
        elemPart.push(part);
      }
    }
  }

  // squeeze node arrays
  return {
    h,
    origin,
    nodes: new Float32Array(nodeCoords),
    nodeCount: nodeCoords.length / 3,
    elements: new Int32Array(elementList),
    elemCount: elemPart.length,
    elemPart: new Int32Array(elemPart),
    partIds: doc.parts.map((p) => p.id),
    nodeParts: new Int32Array(nodeParts),
    bbox: {
      min: [origin[0], origin[1], origin[2]],
      max: [origin[0] + nx * h, origin[1] + ny * h, origin[2] + nz * h],
    },
    cellCount: nx * ny * nz,
  };
}

export type Axis = 0 | 1 | 2;
export type Side = 'min' | 'max';

/** Nodes on a bounding face, optionally restricted to one part. */
export function selectFaceNodes(mesh: SimMesh, partId: string | 'all', axis: Axis, side: Side): number[] {
  const partIndex = partId === 'all' ? -1 : mesh.partIds.indexOf(partId);
  if (partId !== 'all' && partIndex < 0) return [];
  let lo = Infinity;
  let hi = -Infinity;
  const count = mesh.nodeCount;
  for (let n = 0; n < count; n++) {
    if (partIndex >= 0 && (mesh.nodeParts[n] & (1 << partIndex)) === 0) continue;
    const c = mesh.nodes[n * 3 + axis];
    if (c < lo) lo = c;
    if (c > hi) hi = c;
  }
  if (!isFinite(lo)) return [];
  const limit = side === 'min' ? lo : hi;
  const tol = mesh.h * 1e-3;
  const out: number[] = [];
  for (let n = 0; n < count; n++) {
    if (partIndex >= 0 && (mesh.nodeParts[n] & (1 << partIndex)) === 0) continue;
    if (Math.abs(mesh.nodes[n * 3 + axis] - limit) <= tol) out.push(n);
  }
  return out;
}

/**
 * Area of the solid surface covering a selected bounding face, computed from
 * the element faces that lie on it (holes are excluded automatically).
 */
export function boundaryFaceArea(mesh: SimMesh, nodeIds: number[]): number {
  const set = new Set(nodeIds);
  const localFaces = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [3, 2, 6, 7],
    [1, 2, 6, 5],
    [0, 3, 7, 4],
  ];
  let count = 0;
  for (let e = 0; e < mesh.elemCount; e++) {
    for (const lf of localFaces) {
      let all = true;
      for (const k of lf) {
        if (!set.has(mesh.elements[e * 8 + k])) {
          all = false;
          break;
        }
      }
      if (all) count++;
    }
  }
  return count * mesh.h * mesh.h;
}

/** Extract the outer skin of the hex mesh (used for result rendering). */
export function surfaceMesh(mesh: SimMesh): { indices: Uint32Array; nodeMap: Int32Array; uniqueNodes: number[] } {
  const faceCount = new Map<string, number>();
  const faces: number[][] = [];
  const localFaces = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [3, 2, 6, 7],
    [1, 2, 6, 5],
    [0, 3, 7, 4],
  ];
  for (let e = 0; e < mesh.elemCount; e++) {
    const base = e * 8;
    for (const lf of localFaces) {
      const ids = lf.map((k) => mesh.elements[base + k]);
      const key = ids.slice().sort((a, b) => a - b).join(',');
      faceCount.set(key, (faceCount.get(key) ?? 0) + 1);
      faces.push(ids);
    }
  }
  // a face is on the boundary when it is not shared by two elements
  const usedNodes = new Set<number>();
  const out: number[] = [];
  for (let f = 0; f < faces.length; f++) {
    const ids = faces[f];
    const key = ids.slice().sort((a, b) => a - b).join(',');
    if ((faceCount.get(key) ?? 0) !== 1) continue;
    for (const id of ids) usedNodes.add(id);
    out.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
  const uniqueNodes = Array.from(usedNodes);
  const nodeMap = new Int32Array(mesh.nodeCount).fill(-1);
  uniqueNodes.forEach((n, i) => {
    nodeMap[n] = i;
  });
  return { indices: new Uint32Array(out), nodeMap, uniqueNodes };
}
