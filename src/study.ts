import { FluidSetup } from './core/fluid';
import { StructuralSetup } from './core/fea';
import { ThermalSetup } from './core/thermal';

export type StudyKind = 'structural' | 'thermal' | 'fluid';

export interface StudyState {
  kind: StudyKind;
  resolution: number;
  structural: StructuralSetup;
  thermal: ThermalSetup;
  fluid: FluidSetup;
}

let idn = 100;
export const nextId = (prefix: string): string => `${prefix}${++idn}`;

export function defaultStudy(): StudyState {
  return {
    kind: 'structural',
    resolution: 28,
    structural: {
      constraints: [{ id: 'k1', part: 'part_bracket', axis: 2, side: 'min' }],
      forces: [{ id: 'l1', part: 'part_pin', axis: 2, side: 'max', force: 2000 }],
      gravity: true,
    },
    thermal: {
      temps: [{ id: 't1', part: 'part_pin', axis: 2, side: 'max', value: 120 }],
      convection: [{ id: 'v1', part: 'part_bracket', axis: 2, side: 'min', h: 25, Tinf: 20 }],
      flux: [],
      generation: 0,
    },
    fluid: { gridX: 110, inlet: 0.075, steps: 2500, sliceAxis: 'y' },
  };
}
