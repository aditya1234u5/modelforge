import { V3 } from './csg';
import { AssemblyEval, Doc } from './model';

/**
 * 2D lattice-Boltzmann (D2Q9) flow solver. A cross-section of the assembly is
 * extracted from the CSG field and used as an immersed obstacle in a channel,
 * so flow patterns around the actual part geometry are resolved.
 */

export interface FluidSetup {
  gridX: number;
  inlet: number; // m/s
  steps: number;
  sliceAxis: 'z' | 'y'; // plane normal for the extracted cross-section
}

export interface FluidResult {
  kind: 'fluid';
  nx: number;
  ny: number;
  speed: Float32Array;
  u: Float32Array;
  v: Float32Array;
  solid: Uint8Array;
  inlet: number;
  extent: { x0: number; x1: number; y0: number; y1: number };
  maxSpeed: number;
  steps: number;
  ms: number;
  blocked: number;
  warnings: string[];
}

const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];

export function solveFluid(doc: Doc, asm: AssemblyEval, setup: FluidSetup): FluidResult {
  const start = performance.now();
  const bounds = asm.bounds ?? { min: [0, 0, 0] as V3, max: [100, 100, 100] as V3 };
  const sz: V3 = [
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
    bounds.max[2] - bounds.min[2],
  ];
  // cross-section plane: (x, z) when slicing through Y, else (x, y)
  // 'xy' shows flow across the XY plane, 'xz' across the XZ plane (Z vertical)
  const plane = setup.sliceAxis === 'z'
    ? { a: 0, b: 1, fixedAxis: 2, fixed: (bounds.min[2] + bounds.max[2]) / 2, lenA: sz[0], lenB: sz[1] }
    : { a: 0, b: 2, fixedAxis: 1, fixed: (bounds.min[1] + bounds.max[1]) / 2, lenA: sz[0], lenB: sz[2] };

  const padX = Math.max(plane.lenA * 0.45, 1e-3);
  const padB = Math.max(plane.lenB * 0.8, 1e-3);
  const x0 = bounds.min[plane.a] - padX;
  const x1 = bounds.max[plane.a] + padX;
  const y0 = bounds.min[plane.b] - padB;
  const y1 = bounds.max[plane.b] + padB;

  const gridX = Math.max(40, Math.min(260, Math.round(setup.gridX)));
  const h = (x1 - x0) / gridX;
  const ny = Math.max(12, Math.round((y1 - y0) / h));
  const nx = gridX;
  const N = nx * ny;

  const solid = new Uint8Array(N);
  const toWorld = (x: number, y: number): V3 => {
    const p: V3 = [0, 0, 0];
    p[plane.a] = x0 + (x + 0.5) * h;
    p[plane.b] = y0 + (y + 0.5) * h;
    p[plane.fixedAxis] = plane.fixed;
    return p;
  };
  let blocked = 0;
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      if (asm.inside(toWorld(x, y))) {
        solid[y * nx + x] = 1;
        blocked++;
      }
    }
  }

  const U0 = Math.max(0.001, Math.min(0.18, setup.inlet)); // lattice units
  const tau = 0.62;
  const omega = 1 / tau;
  const f = new Float64Array(9 * N);
  const g = new Float64Array(9 * N);
  const rho = new Float64Array(N);
  const ux = new Float64Array(N);
  const uy = new Float64Array(N);

  for (let idx = 0; idx < N; idx++) {
    rho[idx] = 1;
    ux[idx] = solid[idx] ? 0 : U0;
    uy[idx] = 0;
    for (let i = 0; i < 9; i++) {
      const eu = EX[i] * U0;
      f[i * N + idx] = W[i] * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * U0 * U0);
    }
  }

  const steps = Math.max(50, Math.min(20000, Math.round(setup.steps)));
  for (let step = 0; step < steps; step++) {
    // collide, then stream with half-way bounce-back on walls and obstacles
    g.fill(0);
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        if (solid[idx]) continue;
        let r = 0, vx = 0, vy = 0;
        for (let i = 0; i < 9; i++) {
          const fi = f[i * N + idx];
          r += fi;
          vx += fi * EX[i];
          vy += fi * EY[i];
        }
        if (r <= 0 || !isFinite(r)) {
          r = 1;
          vx = 0;
          vy = 0;
        }
        vx /= r;
        vy /= r;
        const cl = Math.hypot(vx, vy);
        if (cl > 0.25) {
          vx = (vx / cl) * 0.25;
          vy = (vy / cl) * 0.25;
        }
        rho[idx] = r;
        ux[idx] = vx;
        uy[idx] = vy;
        const u2 = vx * vx + vy * vy;
        for (let i = 0; i < 9; i++) {
          const ex = EX[i];
          const ey = EY[i];
          const eu = ex * vx + ey * vy;
          const fEq = W[i] * r * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * u2);
          const post = f[i * N + idx] + omega * (fEq - f[i * N + idx]);
          const x2 = x + ex;
          const y2 = y + ey;
          if (x2 < 0 || x2 >= nx || y2 < 0 || y2 >= ny || solid[y2 * nx + x2] === 1) {
            g[OPP[i] * N + idx] += post;
          } else {
            g[i * N + (y2 * nx + x2)] += post;
          }
        }
      }
    }
    // inlet / outlet
    for (let y = 0; y < ny; y++) {
      const a = y * nx;
      const bIdx = y * nx + (nx - 1);
      if (!solid[a]) {
        for (let i = 0; i < 9; i++) {
          const eu = EX[i] * U0;
          g[i * N + a] = W[i] * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * U0 * U0) + 0.02 * g[i * N + a];
        }
      }
      if (!solid[bIdx]) {
        const src = y * nx + (nx - 2);
        for (let i = 0; i < 9; i++) g[i * N + bIdx] = g[i * N + src] || f[i * N + src];
      }
    }
    f.set(g);
  }

  const speed = new Float32Array(N);
  const uu = new Float32Array(N);
  const vv = new Float32Array(N);
  let maxSpeed = 0;
  for (let idx = 0; idx < N; idx++) {
    const u = ux[idx];
    const v = uy[idx];
    const s = Math.hypot(u, v);
    uu[idx] = u;
    vv[idx] = v;
    speed[idx] = s;
    if (!solid[idx] && s > maxSpeed) maxSpeed = s;
  }

  return {
    kind: 'fluid',
    nx,
    ny,
    speed,
    u: uu,
    v: vv,
    solid,
    inlet: U0,
    extent: { x0, x1, y0, y1 },
    maxSpeed,
    steps,
    ms: performance.now() - start,
    blocked,
    warnings:
      blocked === 0
        ? ['The mid-plane slice does not intersect the model, so there is no obstacle in the flow.']
        : [],
  };
}

function equilib(rho: number, ux: number, uy: number, i: number): number {
  const eu = EX[i] * ux + EY[i] * uy;
  const u2 = ux * ux + uy * uy;
  return W[i] * rho * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * u2);
}
