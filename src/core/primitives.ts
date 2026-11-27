import { Polygon, V3, polygon, fixOutward } from './csg';

const TAU = Math.PI * 2;

export function boxPolys(w: number, h: number, d: number): Polygon[] {
  const x = w / 2;
  const y = h / 2;
  const z = d / 2;
  const c: V3[] = [
    [-x, -y, -z],
    [x, -y, -z],
    [x, y, -z],
    [-x, y, -z],
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
    [-x, y, z],
  ];
  const faces = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [1, 2, 6, 5],
    [0, 3, 7, 4],
  ];
  const polys = faces
    .map((f) => polygon(f.map((i) => c[i])))
    .filter((p): p is Polygon => !!p);
  return fixOutward(polys, [0, 0, 0]);
}

/** Cylinder along +Z, centred on the origin. */
export function cylinderPolys(r: number, h: number, seg = 32): Polygon[] {
  const z0 = -h / 2;
  const z1 = h / 2;
  const bot: V3[] = [];
  const top: V3[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    bot.push([x, y, z0]);
    top.push([x, y, z1]);
  }
  const polys: Polygon[] = [];
  const cb: V3 = [0, 0, z0];
  const ct: V3 = [0, 0, z1];
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const p1 = polygon([cb, bot[i], bot[j]]);
    const p2 = polygon([ct, top[i], top[j]]);
    const p3 = polygon([bot[i], bot[j], top[j], top[i]]);
    if (p1) polys.push(p1);
    if (p2) polys.push(p2);
    if (p3) polys.push(p3);
  }
  return fixOutward(polys, [0, 0, 0]);
}

/** Cone / truncated cone along +Z: r1 at -h/2, r2 at +h/2. */
export function conePolys(r1: number, r2: number, h: number, seg = 32): Polygon[] {
  const z0 = -h / 2;
  const z1 = h / 2;
  const bot: V3[] = [];
  const top: V3[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    bot.push([Math.cos(a) * r1, Math.sin(a) * r1, z0]);
    top.push([Math.cos(a) * r2, Math.sin(a) * r2, z1]);
  }
  const polys: Polygon[] = [];
  if (r1 > 1e-9) {
    const cb: V3 = [0, 0, z0];
    for (let i = 0; i < seg; i++) {
      const p = polygon([cb, bot[i], bot[(i + 1) % seg]]);
      if (p) polys.push(p);
    }
  }
  if (r2 > 1e-9) {
    const ct: V3 = [0, 0, z1];
    for (let i = 0; i < seg; i++) {
      const p = polygon([ct, top[i], top[(i + 1) % seg]]);
      if (p) polys.push(p);
    }
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    if (r1 < 1e-9) {
      const p = polygon([bot[i], top[j], top[i]]);
      if (p) polys.push(p);
    } else if (r2 < 1e-9) {
      const p = polygon([bot[i], bot[j], top[i]]);
      if (p) polys.push(p);
    } else {
      const p = polygon([bot[i], bot[j], top[j], top[i]]);
      if (p) polys.push(p);
    }
  }
  return fixOutward(polys, [0, 0, 0]);
}

export function spherePolys(r: number, seg = 24, rings = 12): Polygon[] {
  const verts: V3[][] = [];
  for (let j = 0; j <= rings; j++) {
    const phi = (j / rings) * Math.PI;
    const row: V3[] = [];
    for (let i = 0; i < seg; i++) {
      const theta = (i / seg) * TAU;
      row.push([
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi),
      ]);
    }
    verts.push(row);
  }
  const polys: Polygon[] = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      const a = verts[j][i];
      const b = verts[j][i2];
      const c = verts[j + 1][i2];
      const d = verts[j + 1][i];
      if (j === 0) {
        const p = polygon([a, c, d]);
        if (p) polys.push(p);
      } else if (j === rings - 1) {
        const p = polygon([a, b, c]);
        if (p) polys.push(p);
      } else {
        const p = polygon([a, b, c, d]);
        if (p) polys.push(p);
      }
    }
  }
  return fixOutward(polys, [0, 0, 0]);
}

/** Extrude a 2D profile (in XY) from z=0 to z=h. */
export function prismPolys(profile: [number, number][], h: number): Polygon[] {
  if (profile.length < 3) return [];
  let pts = profile.slice();
  if (signedArea(pts) < 0) pts = pts.slice().reverse();
  const tris = triangulate2D(pts);
  const polys: Polygon[] = [];
  for (const t of tris) {
    const bottom = polygon([
      [t[0][0], t[0][1], 0],
      [t[2][0], t[2][1], 0],
      [t[1][0], t[1][1], 0],
    ]);
    const top = polygon([
      [t[0][0], t[0][1], h],
      [t[1][0], t[1][1], h],
      [t[2][0], t[2][1], h],
    ]);
    if (bottom) polys.push(bottom);
    if (top) polys.push(top);
  }
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = polygon([
      [pts[i][0], pts[i][1], 0],
      [pts[j][0], pts[j][1], 0],
      [pts[j][0], pts[j][1], h],
      [pts[i][0], pts[i][1], h],
    ]);
    if (p) polys.push(p);
  }
  return polys;
}

export function signedArea(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
  }
  return a / 2;
}

export function pointInPolygon2D(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cross2(a: [number, number], b: [number, number]): number {
  return a[0] * b[1] - a[1] * b[0];
}
function sub2(a: [number, number], b: [number, number]): [number, number] {
  return [a[0] - b[0], a[1] - b[1]];
}
function inTri(p: [number, number], a: [number, number], b: [number, number], c: [number, number]): boolean {
  const d1 = cross2(sub2(b, a), sub2(p, a));
  const d2 = cross2(sub2(c, b), sub2(p, b));
  const d3 = cross2(sub2(a, c), sub2(p, c));
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/** Ear-clipping triangulation of a simple polygon (CCW expected). */
export function triangulate2D(poly: [number, number][]): [number, number][][] {
  const n = poly.length;
  if (n < 3) return [];
  if (n === 3) return [[poly[0], poly[1], poly[2]]];
  const idx = Array.from({ length: n }, (_, i) => i);
  if (signedArea(poly) < 0) idx.reverse();
  const out: [number, number][][] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 4000) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length];
      const ib = idx[i];
      const ic = idx[(i + 1) % idx.length];
      const A = poly[ia];
      const B = poly[ib];
      const C = poly[ic];
      if (cross2(sub2(B, A), sub2(C, B)) <= 0) continue;
      let ok = true;
      for (const k of idx) {
        if (k === ia || k === ib || k === ic) continue;
        if (inTri(poly[k], A, B, C)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      out.push([A, B, C]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) out.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]);
  return out;
}

/** Regular-polygon profile helper used by the sketch tool. */
export function regularProfile(
  kind: 'rect' | 'circle' | 'hex' | 'triangle' | 'lshape',
  a: number,
  b: number,
  segments = 32,
): [number, number][] {
  if (kind === 'rect') {
    const x = a / 2;
    const y = b / 2;
    return [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ];
  }
  if (kind === 'circle') {
    const pts: [number, number][] = [];
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * TAU;
      pts.push([Math.cos(t) * a, Math.sin(t) * a]);
    }
    return pts;
  }
  if (kind === 'hex') {
    const pts: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * TAU;
      pts.push([Math.cos(t) * a, Math.sin(t) * a]);
    }
    return pts;
  }
  if (kind === 'triangle') {
    const pts: [number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * TAU + Math.PI / 2;
      pts.push([Math.cos(t) * a, Math.sin(t) * a]);
    }
    return pts;
  }
  // lshape
  const w = a;
  const h = b;
  const t = Math.min(a, b) * 0.4;
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, -h / 2 + t],
    [-w / 2 + t, -h / 2 + t],
    [-w / 2 + t, h / 2],
    [-w / 2, h / 2],
  ];
}
