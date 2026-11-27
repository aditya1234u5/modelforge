import { Polygon, V3, csgIntersect, csgSubtract, csgUnion, polysBounds, transformPolygons } from './csg';
import { boxPolys, conePolys, cylinderPolys, pointInPolygon2D, prismPolys, spherePolys } from './primitives';

export type FeatureKind = 'box' | 'cylinder' | 'cone' | 'sphere' | 'prism';
export type BoolOp = 'base' | 'union' | 'subtract' | 'intersect';

export interface Feature {
  id: string;
  name: string;
  kind: FeatureKind;
  op: BoolOp;
  params: Record<string, number>;
  profile?: [number, number][];
  position: V3;
  rotation: V3;
}

export interface Part {
  id: string;
  name: string;
  color: string;
  materialId: string;
  position: V3;
  rotation: V3;
  features: Feature[];
}

export type ContactType = 'bonded' | 'free';

export interface Contact {
  id: string;
  a: string;
  b: string;
  type: ContactType;
}

export interface Material {
  id: string;
  name: string;
  E: number; // MPa
  nu: number;
  density: number; // kg/m^3
  k: number; // W/(m K)
  yieldStrength: number; // MPa
  color: string;
}

export interface Doc {
  name: string;
  parts: Part[];
  contacts: Contact[];
  materials: Material[];
}

/* ---------- rigid transforms ---------- */

const D2R = Math.PI / 180;

export function eulerMatrix(rot: V3): number[][] {
  const [rx, ry, rz] = rot.map((d) => d * D2R);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rz * Ry * Rx
  const m = [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
  return m;
}

export function applyMatrix(m: number[][], v: V3): V3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function invMatrix(m: number[][]): number[][] {
  return [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
  ];
}

/* ---------- features ---------- */

export function featurePolys(f: Feature): Polygon[] {
  let polys: Polygon[] = [];
  const p = f.params;
  switch (f.kind) {
    case 'box':
      polys = boxPolys(p.w ?? 10, p.h ?? 10, p.d ?? 10);
      break;
    case 'cylinder':
      polys = cylinderPolys(p.r ?? 5, p.h ?? 10, Math.max(8, Math.round(p.seg ?? 32)));
      break;
    case 'cone':
      polys = conePolys(p.r1 ?? 5, p.r2 ?? 2, p.h ?? 10, Math.max(8, Math.round(p.seg ?? 32)));
      break;
    case 'sphere':
      polys = spherePolys(p.r ?? 5, Math.max(8, Math.round(p.seg ?? 24)), Math.max(4, Math.round(p.rings ?? 12)));
      break;
    case 'prism':
      polys = prismPolys(f.profile ?? [], p.h ?? 10);
      break;
  }
  return transformPolygons(polys, eulerMatrix(f.rotation), f.position);
}

export function featureInside(f: Feature, p: V3): boolean {
  const m = eulerMatrix(f.rotation);
  const local = applyMatrix(invMatrix(m), [p[0] - f.position[0], p[1] - f.position[1], p[2] - f.position[2]]);
  const [x, y, z] = local;
  const pr = f.params;
  switch (f.kind) {
    case 'box':
      return Math.abs(x) <= (pr.w ?? 10) / 2 && Math.abs(y) <= (pr.h ?? 10) / 2 && Math.abs(z) <= (pr.d ?? 10) / 2;
    case 'cylinder':
      return x * x + y * y <= (pr.r ?? 5) ** 2 && Math.abs(z) <= (pr.h ?? 10) / 2;
    case 'cone': {
      const h = pr.h ?? 10;
      const r1 = pr.r1 ?? 5;
      const r2 = pr.r2 ?? 2;
      if (Math.abs(z) > h / 2) return false;
      const t = (z + h / 2) / (h || 1);
      const r = r1 + (r2 - r1) * t;
      return x * x + y * y <= r * r;
    }
    case 'sphere':
      return x * x + y * y + z * z <= (pr.r ?? 5) ** 2;
    case 'prism': {
      const h = pr.h ?? 10;
      if (z < 0 || z > h) return false;
      return pointInPolygon2D(x, y, f.profile ?? []);
    }
  }
}

export interface PartEval {
  polygons: Polygon[];
  insideLocal: (p: V3) => boolean;
}

export function evaluatePart(part: Part): PartEval {
  let polys: Polygon[] = [];
  const ops: { f: Feature; op: BoolOp }[] = [];
  for (const f of part.features) {
    const fp = featurePolys(f);
    if (f.op === 'base' || f.op === 'union') {
      polys = polys.length ? csgUnion(polys, fp) : fp;
    } else if (polys.length) {
      polys = f.op === 'subtract' ? csgSubtract(polys, fp) : csgIntersect(polys, fp);
    }
    ops.push({ f, op: f.op });
  }
  const insideLocal = (p: V3): boolean => {
    let inside = false;
    for (const { f, op } of ops) {
      const hit = featureInside(f, p);
      if (op === 'base' || op === 'union') inside = inside || hit;
      else if (op === 'subtract') inside = inside && !hit;
      else inside = inside && hit;
    }
    return inside;
  };
  return { polygons: polys, insideLocal };
}

export interface PartWorld {
  part: Part;
  eval: PartEval;
  polygons: Polygon[];
  insideWorld: (p: V3) => boolean;
}

export interface AssemblyEval {
  parts: PartWorld[];
  polygons: Polygon[];
  bounds: { min: V3; max: V3 } | null;
  inside: (p: V3) => boolean;
  volume: number;
}

export function evaluateAssembly(doc: Doc): AssemblyEval {
  const parts: PartWorld[] = doc.parts.map((part) => {
    const pe = evaluatePart(part);
    const m = eulerMatrix(part.rotation);
    const minv = invMatrix(m);
    const insideWorld = (p: V3): boolean =>
      pe.insideLocal(applyMatrix(minv, [p[0] - part.position[0], p[1] - part.position[1], p[2] - part.position[2]]));
    return {
      part,
      eval: pe,
      polygons: transformPolygons(pe.polygons, m, part.position),
      insideWorld,
    };
  });
  const polygons = parts.flatMap((p) => p.polygons);
  const inside = (p: V3): boolean => parts.some((pw) => pw.insideWorld(p));
  const bounds = polysBounds(polygons);
  return { parts, polygons, bounds, inside, volume: 0 };
}

export function materialOf(doc: Doc, id: string): Material {
  return doc.materials.find((m) => m.id === id) ?? doc.materials[0];
}

/* ---------- default demonstration document ---------- */

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}`;
}

export const MATERIALS: Material[] = [
  { id: 'steel', name: 'Structural steel', E: 210000, nu: 0.3, density: 7850, k: 45, yieldStrength: 250, color: '#9aa4b2' },
  { id: 'aluminium', name: 'Aluminium 6061', E: 69000, nu: 0.33, density: 2700, k: 167, yieldStrength: 275, color: '#b9c6d4' },
  { id: 'abs', name: 'ABS polymer', E: 2400, nu: 0.35, density: 1050, k: 0.18, yieldStrength: 40, color: '#d9c9a3' },
  { id: 'titanium', name: 'Titanium Ti-6Al-4V', E: 114000, nu: 0.34, density: 4430, k: 6.7, yieldStrength: 880, color: '#8fa3b8' },
];

export function defaultDoc(): Doc {
  const bracket: Part = {
    id: 'part_bracket',
    name: 'Mounting bracket',
    color: '#7d8ea1',
    materialId: 'steel',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    features: [
      {
        id: 'f1', name: 'Base plate', kind: 'box', op: 'base',
        params: { w: 120, h: 60, d: 16 }, position: [0, 0, 0], rotation: [0, 0, 0],
      },
      {
        id: 'f2', name: 'Bolt hole left', kind: 'cylinder', op: 'subtract',
        params: { r: 9, h: 40, seg: 32 }, position: [-44, 0, 0], rotation: [0, 0, 0],
      },
      {
        id: 'f3', name: 'Bolt hole right', kind: 'cylinder', op: 'subtract',
        params: { r: 9, h: 40, seg: 32 }, position: [44, 0, 0], rotation: [0, 0, 0],
      },
      {
        id: 'f4', name: 'Centre boss', kind: 'cylinder', op: 'union',
        params: { r: 18, h: 30, seg: 40 }, position: [0, 0, 15], rotation: [0, 0, 0],
      },
      {
        id: 'f5', name: 'Bore', kind: 'cylinder', op: 'subtract',
        params: { r: 10, h: 80, seg: 40 }, position: [0, 0, 12], rotation: [0, 0, 0],
      },
    ],
  };
  const pin: Part = {
    id: 'part_pin',
    name: 'Guide pin',
    color: '#c9a227',
    materialId: 'steel',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    features: [
      {
        id: 'p1', name: 'Pin body', kind: 'cylinder', op: 'base',
        params: { r: 10, h: 66, seg: 40 }, position: [0, 0, 10], rotation: [0, 0, 0],
      },
    ],
  };
  return {
    name: 'Bracket assembly',
    parts: [bracket, pin],
    contacts: [{ id: 'c1', a: 'part_bracket', b: 'part_pin', type: 'bonded' }],
    materials: MATERIALS,
  };
}

export function newFeature(kind: FeatureKind, op: BoolOp): Feature {
  const base = {
    id: uid('f'),
    name: `${kind[0].toUpperCase()}${kind.slice(1)}`,
    kind,
    op,
    position: [0, 0, 0] as V3,
    rotation: [0, 0, 0] as V3,
  };
  switch (kind) {
    case 'box':
      return { ...base, params: { w: 40, h: 40, d: 40 } };
    case 'cylinder':
      return { ...base, params: { r: 12, h: 40, seg: 32 } };
    case 'cone':
      return { ...base, params: { r1: 15, r2: 4, h: 40, seg: 32 } };
    case 'sphere':
      return { ...base, params: { r: 15, seg: 24, rings: 12 } };
    case 'prism':
      return {
        ...base,
        params: { h: 20 },
        profile: [
          [-20, -12],
          [20, -12],
          [20, 12],
          [0, 12],
          [0, 28],
          [-20, 28],
        ],
      };
  }
}
