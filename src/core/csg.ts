/**
 * Constructive solid geometry kernel: BSP-based boolean operations on
 * convex planar polygons (union / subtract / intersect).
 * Faces of every solid are closed and outward-oriented, which lets the same
 * representation drive rendering, drawings and voxel meshing.
 */

export type V3 = [number, number, number];

export const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vmul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const vdot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vcross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vlen = (a: V3): number => Math.sqrt(vdot(a, a));
export const vnorm = (a: V3): V3 => {
  const l = vlen(a);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
export const vlerp = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const EPS = 1e-5;

export interface Plane {
  n: V3;
  w: number;
}
export interface Polygon {
  verts: V3[];
  plane: Plane;
}

export function planeFromPoints(a: V3, b: V3, c: V3): Plane | null {
  const n = vcross(vsub(b, a), vsub(c, a));
  const l = vlen(n);
  if (!isFinite(l) || l < 1e-12) return null;
  const un: V3 = [n[0] / l, n[1] / l, n[2] / l];
  return { n: un, w: vdot(un, a) };
}

export function polygon(verts: V3[], plane?: Plane): Polygon | null {
  if (verts.length < 3) return null;
  // strip duplicate consecutive vertices
  const clean: V3[] = [];
  for (const v of verts) {
    const prev = clean[clean.length - 1];
    if (!prev || vlen(vsub(v, prev)) > 1e-9) clean.push(v);
  }
  if (clean.length >= 3 && vlen(vsub(clean[0], clean[clean.length - 1])) < 1e-9) clean.pop();
  if (clean.length < 3) return null;
  const p = plane ?? planeFromPoints(clean[0], clean[1], clean[2]);
  if (!p) return null;
  return { verts: clean, plane: p };
}

export function flipPolygon(p: Polygon): Polygon {
  return { verts: [...p.verts].reverse(), plane: { n: vmul(p.plane.n, -1), w: -p.plane.w } };
}

/** Re-orient every face away from `center` (cheap winding repair for primitives). */
export function fixOutward(polys: Polygon[], center: V3): Polygon[] {
  return polys.map((p) => {
    const c = p.verts.reduce((acc, v) => vadd(acc, v), [0, 0, 0] as V3);
    const mid: V3 = [c[0] / p.verts.length, c[1] / p.verts.length, c[2] / p.verts.length];
    return vdot(p.plane.n, vsub(mid, center)) < 0 ? flipPolygon(p) : p;
  });
}

const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

function splitPolygon(
  plane: Plane,
  poly: Polygon,
  coFront: Polygon[],
  coBack: Polygon[],
  front: Polygon[],
  back: Polygon[],
): void {
  let polyType = 0;
  const types: number[] = [];
  for (const v of poly.verts) {
    const t = vdot(plane.n, v) - plane.w;
    const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
    polyType |= type;
    types.push(type);
  }
  switch (polyType) {
    case COPLANAR:
      (vdot(plane.n, poly.plane.n) > 0 ? coFront : coBack).push(poly);
      break;
    case FRONT:
      front.push(poly);
      break;
    case BACK:
      back.push(poly);
      break;
    case SPANNING: {
      const f: V3[] = [];
      const b: V3[] = [];
      const n = poly.verts.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ti = types[i];
        const tj = types[j];
        const vi = poly.verts[i];
        const vj = poly.verts[j];
        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(vi);
        if ((ti | tj) === SPANNING) {
          const denom = vdot(plane.n, vsub(vj, vi));
          const t = Math.abs(denom) < 1e-12 ? 0.5 : (plane.w - vdot(plane.n, vi)) / denom;
          const v = vlerp(vi, vj, t);
          f.push(v);
          b.push(v);
        }
      }
      if (f.length >= 3) {
        const p = polygon(f, poly.plane);
        if (p) front.push(p);
      }
      if (b.length >= 3) {
        const p = polygon(b, poly.plane);
        if (p) back.push(p);
      }
      break;
    }
  }
}

class BSPNode {
  plane: Plane | null = null;
  front: BSPNode | null = null;
  back: BSPNode | null = null;
  polygons: Polygon[] = [];

  constructor(polygons?: Polygon[]) {
    if (polygons && polygons.length) this.build(polygons);
  }

  invert(): void {
    for (const p of this.polygons) {
      p.verts.reverse();
      p.plane = { n: vmul(p.plane.n, -1), w: -p.plane.w };
    }
    if (this.plane) this.plane = { n: vmul(this.plane.n, -1), w: -this.plane.w };
    this.front?.invert();
    this.back?.invert();
    const f = this.front;
    this.front = this.back;
    this.back = f;
  }

  clipPolygons(polys: Polygon[]): Polygon[] {
    if (!this.plane) return polys.slice();
    let front: Polygon[] = [];
    let back: Polygon[] = [];
    for (const p of polys) splitPolygon(this.plane, p, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(bsp: BSPNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    this.front?.clipTo(bsp);
    this.back?.clipTo(bsp);
  }

  allPolygons(): Polygon[] {
    let result = this.polygons.slice();
    if (this.front) result = result.concat(this.front.allPolygons());
    if (this.back) result = result.concat(this.back.allPolygons());
    return result;
  }

  build(polys: Polygon[]): void {
    if (!polys.length) return;
    if (!this.plane) this.plane = polys[0].plane;
    const front: Polygon[] = [];
    const back: Polygon[] = [];
    for (const p of polys) splitPolygon(this.plane, p, this.polygons, this.polygons, front, back);
    if (front.length) {
      if (!this.front) this.front = new BSPNode();
      this.front.build(front);
    }
    if (back.length) {
      if (!this.back) this.back = new BSPNode();
      this.back.build(back);
    }
  }
}

function clonePolygon(p: Polygon): Polygon {
  return {
    verts: p.verts.map((v) => [v[0], v[1], v[2]] as V3),
    plane: { n: [p.plane.n[0], p.plane.n[1], p.plane.n[2]], w: p.plane.w },
  };
}

/** Boolean ops work on private copies so the caller's solids are never mutated. */
function solid(polys: Polygon[]): BSPNode {
  return new BSPNode(polys.filter((p) => p.verts.length >= 3).map(clonePolygon));
}

export function csgUnion(a: Polygon[], b: Polygon[]): Polygon[] {
  if (!a.length) return b;
  if (!b.length) return a;
  const A = solid(a);
  const B = solid(b);
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  return A.allPolygons();
}

export function csgSubtract(a: Polygon[], b: Polygon[]): Polygon[] {
  if (!a.length || !b.length) return a;
  const A = solid(a);
  const B = solid(b);
  A.invert();
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  A.invert();
  return A.allPolygons();
}

export function csgIntersect(a: Polygon[], b: Polygon[]): Polygon[] {
  if (!a.length || !b.length) return [];
  const A = solid(a);
  const B = solid(b);
  A.invert();
  B.clipTo(A);
  B.invert();
  A.clipTo(B);
  B.clipTo(A);
  A.build(B.allPolygons());
  A.invert();
  return A.allPolygons();
}

/** Triangle soup for rendering / export. */
export function polysToTrimesh(polys: Polygon[]): {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
} {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const p of polys) {
    const v = p.verts;
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[0];
      const b = v[i];
      const c = v[i + 1];
      const n = planeFromPoints(a, b, c);
      if (!n) continue;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      nor.push(n.n[0], n.n[1], n.n[2], n.n[0], n.n[1], n.n[2], n.n[0], n.n[1], n.n[2]);
      idx.push(base, base + 1, base + 2);
      base += 3;
    }
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    indices: new Uint32Array(idx),
  };
}

/** Signed volume via the divergence theorem (positive for outward-oriented solids). */
export function solidVolume(polys: Polygon[]): number {
  let vol = 0;
  for (const p of polys) {
    const v = p.verts;
    for (let i = 1; i < v.length - 1; i++) {
      vol += vdot(v[0], vcross(v[i], v[i + 1])) / 6;
    }
  }
  return Math.abs(vol);
}

export function polysBounds(polys: Polygon[]): { min: V3; max: V3 } | null {
  if (!polys.length) return null;
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of polys) {
    for (const v of p.verts) {
      for (let k = 0; k < 3; k++) {
        if (v[k] < min[k]) min[k] = v[k];
        if (v[k] > max[k]) max[k] = v[k];
      }
    }
  }
  return { min, max };
}

export function transformPolygons(polys: Polygon[], rot: number[][], pos: V3): Polygon[] {
  return polys.map((p) => {
    const verts: V3[] = p.verts.map((v) => {
      const r: V3 = [
        rot[0][0] * v[0] + rot[0][1] * v[1] + rot[0][2] * v[2],
        rot[1][0] * v[0] + rot[1][1] * v[1] + rot[1][2] * v[2],
        rot[2][0] * v[0] + rot[2][1] * v[1] + rot[2][2] * v[2],
      ];
      return [r[0] + pos[0], r[1] + pos[1], r[2] + pos[2]];
    });
    const nRaw: V3 = [
      rot[0][0] * p.plane.n[0] + rot[0][1] * p.plane.n[1] + rot[0][2] * p.plane.n[2],
      rot[1][0] * p.plane.n[0] + rot[1][1] * p.plane.n[1] + rot[1][2] * p.plane.n[2],
      rot[2][0] * p.plane.n[0] + rot[2][1] * p.plane.n[1] + rot[2][2] * p.plane.n[2],
    ];
    const n = vnorm(nRaw);
    return { verts, plane: { n, w: vdot(n, verts[0]) } };
  });
}
