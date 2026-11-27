/// <reference lib="webworker" />
import { Doc, evaluateAssembly } from './core/model';
import { buildMesh } from './core/mesher';
import { solveStructural, StructuralSetup } from './core/fea';
import { solveThermal, ThermalSetup } from './core/thermal';
import { solveFluid, FluidSetup } from './core/fluid';

interface Req {
  id: number;
  kind: 'structural' | 'thermal' | 'fluid';
  doc: Doc;
  resolution: number;
  setup: StructuralSetup | ThermalSetup | FluidSetup;
}

const post = (msg: unknown): void => {
  (self as unknown as Worker).postMessage(msg);
};

self.onmessage = (ev: MessageEvent<Req>) => {
  const { id, kind, doc, resolution, setup } = ev.data;
  try {
    post({ id, progress: 8, message: 'Building solid model' });
    const asm = evaluateAssembly(doc);
    if (!asm.bounds) throw new Error('Nothing to analyse — add at least one feature.');

    if (kind === 'fluid') {
      post({ id, progress: 30, message: 'Initialising lattice-Boltzmann field' });
      const result = solveFluid(doc, asm, setup as FluidSetup);
      post({ id, result });
      return;
    }

    post({ id, progress: 20, message: 'Voxelising to hexahedral mesh' });
    const mesh = buildMesh(doc, asm, resolution);
    if (!mesh.elemCount) {
      throw new Error('No elements could be generated. Increase the mesh resolution or enlarge the geometry.');
    }
    post({ id, progress: 40, message: `Solving ${mesh.elemCount.toLocaleString()} elements` });
    const result =
      kind === 'structural'
        ? solveStructural(doc, mesh, setup as StructuralSetup)
        : solveThermal(doc, mesh, setup as ThermalSetup);
    post({ id, result });
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) });
  }
};

export {};
