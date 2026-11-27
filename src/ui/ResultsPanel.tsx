import { useEffect, useRef } from 'react';
import { FluidResult } from '../core/fluid';
import { SimResult, isFluid, isStructural, isThermal } from '../types';
import { LEGEND_GRADIENT, turboCss } from './colors';

interface Props {
  result: SimResult | null;
  deform: number;
  onDeform: (v: number) => void;
  running: boolean;
}

function Card({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {unit && <em>{unit}</em>}
      </div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

function Legend({ lo, hi, unit, title }: { lo: string; hi: string; unit: string; title: string }) {
  return (
    <div className="legend">
      <div className="legend-head">
        <span>{title}</span>
        <span>{unit}</span>
      </div>
      <div className="legend-bar" style={{ background: LEGEND_GRADIENT }} />
      <div className="legend-labels">
        <span>{lo}</span>
        <span>{hi}</span>
      </div>
    </div>
  );
}

function FluidCanvas({ result }: { result: FluidResult }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const { nx, ny, speed, solid } = result;
    canvas.width = nx;
    canvas.height = ny;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(nx, ny);
    const max = result.maxSpeed || 1;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        const o = ((ny - 1 - y) * nx + x) * 4;
        if (solid[idx]) {
          img.data[o] = 28;
          img.data[o + 1] = 34;
          img.data[o + 2] = 42;
          img.data[o + 3] = 255;
        } else {
          const [r, g, b] = speedToRgb(speed[idx] / max);
          img.data[o] = r;
          img.data[o + 1] = g;
          img.data[o + 2] = b;
          img.data[o + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [result]);

  return <canvas ref={ref} className="fluid-canvas" />;
}

function speedToRgb(t: number): [number, number, number] {
  const css = turboCss(Math.max(0, Math.min(1, t)));
  const m = css.match(/\d+/g);
  if (!m) return [0, 0, 0];
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

export default function ResultsPanel({ result, deform, onDeform, running }: Props) {
  if (running) {
    return <div className="results empty"><div className="spinner" /><div>Solver running in the background worker…</div></div>;
  }
  if (!result) {
    return (
      <div className="results empty">
        <div className="empty-title">No results yet</div>
        <p>
          Set up boundary conditions in the <b>Study</b> tab and press solve. The mesh is generated from the CSG
          model, so every feature you edit changes the analysis.
        </p>
        <ul>
          <li>Static structural — displacements, von Mises stress, safety factor</li>
          <li>Steady thermal — temperature distribution and heat flow</li>
          <li>Fluid — 2D channel flow around the part cross-section</li>
        </ul>
      </div>
    );
  }

  return (
    <div className="results">
      {isStructural(result) && (
        <>
          <div className="stats">
            <Card label="Max displacement" value={result.maxDisp.toFixed(4)} unit="mm" />
            <Card label="Max von Mises" value={result.maxStress.toFixed(2)} unit="MPa" />
            <Card
              label="Safety factor"
              value={Number.isFinite(result.safetyFactor) ? result.safetyFactor.toFixed(2) : '∞'}
              note="yield / max stress"
            />
            <Card label="Mass" value={result.massKg.toFixed(3)} unit="kg" />
          </div>
          <Legend
            title="von Mises stress"
            unit="MPa"
            lo={result.minStress.toFixed(1)}
            hi={result.maxStress.toFixed(1)}
          />
          <div className="field">
            <div className="field-head">
              <span>Deformation scale</span>
              <b>×{deform.toFixed(0)}</b>
            </div>
            <input
              type="range"
              min={1}
              max={400}
              step={1}
              value={deform}
              onChange={(e) => onDeform(Number(e.target.value))}
            />
          </div>
          <div className="kv">
            <div><span>Elements</span>{result.elemCount.toLocaleString()}</div>
            <div><span>DOF</span>{result.dofCount.toLocaleString()}</div>
            <div><span>CG iterations</span>{result.iterations}</div>
            <div><span>Residual</span>{result.residual.toExponential(2)}</div>
            <div><span>Solve time</span>{result.ms.toFixed(0)} ms</div>
            <div><span>Reaction Z</span>{result.reaction[2].toFixed(1)} N</div>
          </div>
        </>
      )}

      {isThermal(result) && (
        <>
          <div className="stats">
            <Card label="Max temperature" value={result.maxT.toFixed(1)} unit="°C" />
            <Card label="Min temperature" value={result.minT.toFixed(1)} unit="°C" />
            <Card label="ΔT" value={(result.maxT - result.minT).toFixed(1)} unit="K" />
            <Card label="Heat in" value={result.heatIn.toFixed(1)} unit="W" />
          </div>
          <Legend title="Temperature" unit="°C" lo={result.minT.toFixed(1)} hi={result.maxT.toFixed(1)} />
          <div className="kv">
            <div><span>Elements</span>{result.elemCount.toLocaleString()}</div>
            <div><span>Nodes</span>{result.dofCount.toLocaleString()}</div>
            <div><span>CG iterations</span>{result.iterations}</div>
            <div><span>Residual</span>{result.residual.toExponential(2)}</div>
            <div><span>Solve time</span>{result.ms.toFixed(0)} ms</div>
          </div>
        </>
      )}

      {isFluid(result) && (
        <>
          <div className="stats">
            <Card label="Peak speed" value={(result.maxSpeed / result.inlet).toFixed(2)} unit="×U∞" />
            <Card label="Grid" value={`${result.nx}×${result.ny}`} />
            <Card label="Steps" value={result.steps.toLocaleString()} />
            <Card label="Solve time" value={(result.ms / 1000).toFixed(1)} unit="s" />
          </div>
          <FluidCanvas result={result} />
          <Legend
            title="Velocity magnitude"
            unit="lattice"
            lo="0"
            hi={result.maxSpeed.toFixed(3)}
          />
          <div className="kv">
            <div><span>Slice</span>mid-plane</div>
            <div><span>Blocked cells</span>{result.blocked.toLocaleString()}</div>
            <div><span>Domain X</span>{result.extent.x0.toFixed(0)} … {result.extent.x1.toFixed(0)} mm</div>
            <div><span>Domain Y</span>{result.extent.y0.toFixed(0)} … {result.extent.y1.toFixed(0)} mm</div>
          </div>
        </>
      )}

      {result.warnings.length > 0 && (
        <div className="warnings">
          {result.warnings.map((w, i) => (
            <div key={i}>⚠ {w}</div>
          ))}
        </div>
      )}
    </div>
  );
}
