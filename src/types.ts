import { FluidResult } from './core/fluid';
import { StructuralResult } from './core/fea';
import { ThermalResult } from './core/thermal';

export type SimResult = StructuralResult | ThermalResult | FluidResult;

export function isStructural(r: SimResult): r is StructuralResult {
  return r.kind === 'structural';
}
export function isThermal(r: SimResult): r is ThermalResult {
  return r.kind === 'thermal';
}
export function isFluid(r: SimResult): r is FluidResult {
  return r.kind === 'fluid';
}
