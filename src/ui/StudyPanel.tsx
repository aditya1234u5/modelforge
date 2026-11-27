import { Doc } from '../core/model';
import { FaceSel } from '../core/fea';
import { StudyKind, StudyState, nextId } from '../study';

interface Props {
  doc: Doc;
  study: StudyState;
  onChange: (s: StudyState) => void;
  onSolve: () => void;
  running: boolean;
  progress: number;
  status: string;
  error: string | null;
}

const AXES = [
  { v: 0, label: 'X' },
  { v: 1, label: 'Y' },
  { v: 2, label: 'Z' },
];

function FaceSelect({
  doc,
  value,
  onChange,
}: {
  doc: Doc;
  value: FaceSel;
  onChange: (v: FaceSel) => void;
}) {
  return (
    <div className="bc-faces">
      <select value={value.part} onChange={(e) => onChange({ ...value, part: e.target.value })}>
        <option value="all">Whole model</option>
        {doc.parts.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <select value={value.axis} onChange={(e) => onChange({ ...value, axis: Number(e.target.value) as 0 | 1 | 2 })}>
        {AXES.map((a) => (
          <option key={a.v} value={a.v}>{a.label} face</option>
        ))}
      </select>
      <select value={value.side} onChange={(e) => onChange({ ...value, side: e.target.value as 'min' | 'max' })}>
        <option value="min">min</option>
        <option value="max">max</option>
      </select>
    </div>
  );
}

function Small({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="inline-num">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) onChange(v);
        }}
      />
    </label>
  );
}

export default function StudyPanel({ doc, study, onChange, onSolve, running, progress, status, error }: Props) {
  const kinds: { id: StudyKind; label: string }[] = [
    { id: 'structural', label: 'Structural' },
    { id: 'thermal', label: 'Thermal' },
    { id: 'fluid', label: 'Fluid (2D)' },
  ];

  return (
    <div className="study">
      <div className="segmented">
        {kinds.map((k) => (
          <button
            key={k.id}
            className={study.kind === k.id ? 'active' : ''}
            onClick={() => onChange({ ...study, kind: k.id })}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="field">
        <div className="field-head">
          <span>Mesh resolution</span>
          <b>{study.resolution}</b>
        </div>
        <input
          type="range"
          min={10}
          max={48}
          step={2}
          value={study.resolution}
          onChange={(e) => onChange({ ...study, resolution: Number(e.target.value) })}
        />
        <div className="hint">
          Voxel size ≈ longest dimension / {study.resolution}. Higher values resolve holes and walls more
          accurately but solve slower.
        </div>
      </div>

      {study.kind === 'structural' && (
        <>
          <div className="subhead">Fixed constraints</div>
          {study.structural.constraints.map((c) => (
            <div key={c.id} className="bc-row">
              <FaceSelect
                doc={doc}
                value={c}
                onChange={(v) =>
                  onChange({
                    ...study,
                    structural: {
                      ...study.structural,
                      constraints: study.structural.constraints.map((x) => (x.id === c.id ? { ...x, ...v } : x)),
                    },
                  })
                }
              />
              <button
                className="x-btn"
                onClick={() =>
                  onChange({
                    ...study,
                    structural: {
                      ...study.structural,
                      constraints: study.structural.constraints.filter((x) => x.id !== c.id),
                    },
                  })
                }
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="addbc"
            onClick={() =>
              onChange({
                ...study,
                structural: {
                  ...study.structural,
                  constraints: [
                    ...study.structural.constraints,
                    { id: nextId('k'), part: doc.parts[0]?.id ?? 'all', axis: 2, side: 'min' },
                  ],
                },
              })
            }
          >
            ＋ fix another face
          </button>

          <div className="subhead">Face loads — total N, inward normal</div>
          {study.structural.forces.map((f) => (
            <div key={f.id} className="bc-row stack">
              <FaceSelect
                doc={doc}
                value={f}
                onChange={(v) =>
                  onChange({
                    ...study,
                    structural: {
                      ...study.structural,
                      forces: study.structural.forces.map((x) => (x.id === f.id ? { ...x, ...v } : x)),
                    },
                  })
                }
              />
              <div className="bc-controls">
                <Small
                  label="F"
                  value={f.force}
                  step={50}
                  onChange={(v) =>
                    onChange({
                      ...study,
                      structural: {
                        ...study.structural,
                        forces: study.structural.forces.map((x) => (x.id === f.id ? { ...x, force: v } : x)),
                      },
                    })
                  }
                />
                <span className="unit">N</span>
                <button
                  className="x-btn"
                  onClick={() =>
                    onChange({
                      ...study,
                      structural: {
                        ...study.structural,
                        forces: study.structural.forces.filter((x) => x.id !== f.id),
                      },
                    })
                  }
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            className="addbc"
            onClick={() =>
              onChange({
                ...study,
                structural: {
                  ...study.structural,
                  forces: [
                    ...study.structural.forces,
                    { id: nextId('l'), part: doc.parts[0]?.id ?? 'all', axis: 2, side: 'max', force: 1000 },
                  ],
                },
              })
            }
          >
            ＋ add force
          </button>

          <label className="checkline">
            <input
              type="checkbox"
              checked={study.structural.gravity}
              onChange={(e) =>
                onChange({ ...study, structural: { ...study.structural, gravity: e.target.checked } })
              }
            />
            Include self-weight ({'g'} = 9.81 m/s²)
          </label>
        </>
      )}

      {study.kind === 'thermal' && (
        <>
          <div className="subhead">Fixed temperature</div>
          {study.thermal.temps.map((t) => (
            <div key={t.id} className="bc-row stack">
              <FaceSelect
                doc={doc}
                value={t}
                onChange={(v) =>
                  onChange({
                    ...study,
                    thermal: { ...study.thermal, temps: study.thermal.temps.map((x) => (x.id === t.id ? { ...x, ...v } : x)) },
                  })
                }
              />
              <div className="bc-controls">
                <Small
                  label="T"
                  value={t.value}
                  step={5}
                  onChange={(v) =>
                    onChange({
                      ...study,
                      thermal: { ...study.thermal, temps: study.thermal.temps.map((x) => (x.id === t.id ? { ...x, value: v } : x)) },
                    })
                  }
                />
                <span className="unit">°C</span>
                <button
                  className="x-btn"
                  onClick={() =>
                    onChange({ ...study, thermal: { ...study.thermal, temps: study.thermal.temps.filter((x) => x.id !== t.id) } })
                  }
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            className="addbc"
            onClick={() =>
              onChange({
                ...study,
                thermal: {
                  ...study.thermal,
                  temps: [...study.thermal.temps, { id: nextId('t'), part: doc.parts[0]?.id ?? 'all', axis: 2, side: 'max', value: 100 }],
                },
              })
            }
          >
            ＋ add fixed temperature
          </button>

          <div className="subhead">Convection</div>
          {study.thermal.convection.map((c) => (
            <div key={c.id} className="bc-row stack">
              <FaceSelect
                doc={doc}
                value={c}
                onChange={(v) =>
                  onChange({
                    ...study,
                    thermal: { ...study.thermal, convection: study.thermal.convection.map((x) => (x.id === c.id ? { ...x, ...v } : x)) },
                  })
                }
              />
              <div className="bc-controls">
                <Small
                  label="h"
                  value={c.h}
                  step={5}
                  onChange={(v) =>
                    onChange({
                      ...study,
                      thermal: { ...study.thermal, convection: study.thermal.convection.map((x) => (x.id === c.id ? { ...x, h: v } : x)) },
                    })
                  }
                />
                <Small
                  label="T∞"
                  value={c.Tinf}
                  step={5}
                  onChange={(v) =>
                    onChange({
                      ...study,
                      thermal: { ...study.thermal, convection: study.thermal.convection.map((x) => (x.id === c.id ? { ...x, Tinf: v } : x)) },
                    })
                  }
                />
                <button
                  className="x-btn"
                  onClick={() =>
                    onChange({
                      ...study,
                      thermal: { ...study.thermal, convection: study.thermal.convection.filter((x) => x.id !== c.id) },
                    })
                  }
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            className="addbc"
            onClick={() =>
              onChange({
                ...study,
                thermal: {
                  ...study.thermal,
                  convection: [
                    ...study.thermal.convection,
                    { id: nextId('v'), part: doc.parts[0]?.id ?? 'all', axis: 2, side: 'min', h: 20, Tinf: 20 },
                  ],
                },
              })
            }
          >
            ＋ add convection face
          </button>

          <div className="subhead">Heat generation</div>
          <div className="bc-controls">
            <Small
              label="q‴"
              value={study.thermal.generation / 1e5}
              step={0.5}
              onChange={(v) => onChange({ ...study, thermal: { ...study.thermal, generation: v * 1e5 } })}
            />
            <span className="unit">×10⁵ W/m³</span>
          </div>
        </>
      )}

      {study.kind === 'fluid' && (
        <>
          <div className="subhead">Channel flow settings</div>
          <div className="bc-controls wrap">
            <Small
              label="Grid X"
              value={study.fluid.gridX}
              step={10}
              onChange={(v) => onChange({ ...study, fluid: { ...study.fluid, gridX: v } })}
            />
            <Small
              label="Inlet"
              value={study.fluid.inlet}
              step={0.005}
              onChange={(v) => onChange({ ...study, fluid: { ...study.fluid, inlet: v } })}
            />
            <Small
              label="Steps"
              value={study.fluid.steps}
              step={500}
              onChange={(v) => onChange({ ...study, fluid: { ...study.fluid, steps: v } })}
            />
            <label className="inline-num">
              <span>Slice</span>
              <select
                value={study.fluid.sliceAxis}
                onChange={(e) =>
                  onChange({ ...study, fluid: { ...study.fluid, sliceAxis: e.target.value as 'y' | 'z' } })
                }
              >
                <option value="y">XZ (side)</option>
                <option value="z">XY (top)</option>
              </select>
            </label>
          </div>
          <div className="hint">
            A lattice-Boltzmann D2Q9 solve of a channel through the mid-plane of the assembly. Inlet velocity is in
            lattice units (0.01–0.15 is stable); the solid cross-section is immersed as a no-slip obstacle.
          </div>
        </>
      )}

      <button className="solve-btn" onClick={onSolve} disabled={running}>
        {running ? 'Solving…' : `Solve ${study.kind}`}
      </button>
      {running && (
        <div className="progress">
          <div className="progress-bar" style={{ width: `${Math.max(6, progress)}%` }} />
          <span>{status || 'Working…'}</span>
        </div>
      )}
      {error && <div className="error">{error}</div>}

      <div className="assumptions">
        <b>Numerical model</b>
        <ul>
          <li>Linear-elastic hex8 elements on a voxel mesh</li>
          <li>Matrix-free element-by-element conjugate gradient</li>
          <li>Bonded contacts merge coincident interface nodes</li>
          <li>Small-strain, isotropic, steady-state</li>
        </ul>
      </div>
    </div>
  );
}
