import { BoolOp, Doc, Feature } from '../core/model';

interface Props {
  doc: Doc;
  partId: string | null;
  featureId: string | null;
  onPatchFeature: (partId: string, featureId: string, patch: Partial<Feature>) => void;
  onPatchPart: (partId: string, patch: { materialId?: string; name?: string; color?: string; position?: [number, number, number]; rotation?: [number, number, number] }) => void;
}

function Num({
  label,
  value,
  onChange,
  step = 1,
  unit,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  unit?: string;
}) {
  return (
    <label className="num">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) onChange(v);
        }}
      />
      {unit && <em>{unit}</em>}
    </label>
  );
}

const PARAMS: Record<Feature['kind'], { key: string; label: string; unit?: string; step?: number }[]> = {
  box: [
    { key: 'w', label: 'Width X', unit: 'mm' },
    { key: 'h', label: 'Depth Y', unit: 'mm' },
    { key: 'd', label: 'Height Z', unit: 'mm' },
  ],
  cylinder: [
    { key: 'r', label: 'Radius', unit: 'mm', step: 0.5 },
    { key: 'h', label: 'Length', unit: 'mm' },
    { key: 'seg', label: 'Segments', step: 4 },
  ],
  cone: [
    { key: 'r1', label: 'Radius base', unit: 'mm', step: 0.5 },
    { key: 'r2', label: 'Radius top', unit: 'mm', step: 0.5 },
    { key: 'h', label: 'Length', unit: 'mm' },
    { key: 'seg', label: 'Segments', step: 4 },
  ],
  sphere: [
    { key: 'r', label: 'Radius', unit: 'mm', step: 0.5 },
    { key: 'seg', label: 'Segments', step: 4 },
    { key: 'rings', label: 'Rings', step: 2 },
  ],
  prism: [{ key: 'h', label: 'Extrude height', unit: 'mm' }],
};

export default function FeatureEditor({ doc, partId, featureId, onPatchFeature, onPatchPart }: Props) {
  const part = doc.parts.find((p) => p.id === partId) ?? null;
  const feature = part?.features.find((f) => f.id === featureId) ?? null;

  if (!part) {
    return (
      <div className="editor">
        <div className="panel-head"><span>Properties</span></div>
        <div className="empty-note">Select a part or feature in the tree.</div>
      </div>
    );
  }

  return (
    <div className="editor">
      <div className="panel-head"><span>{feature ? 'Feature' : 'Part'} properties</span></div>

      {!feature && (
        <div className="props">
          <label className="num wide">
            <span>Part name</span>
            <input value={part.name} onChange={(e) => onPatchPart(part.id, { name: e.target.value })} />
          </label>
          <label className="num wide">
            <span>Material</span>
            <select
              value={part.materialId}
              onChange={(e) => onPatchPart(part.id, { materialId: e.target.value })}
            >
              {doc.materials.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
          <label className="num wide">
            <span>Display colour</span>
            <input type="color" value={part.color} onChange={(e) => onPatchPart(part.id, { color: e.target.value })} />
          </label>
          <div className="subhead">Placement</div>
          <div className="grid3">
            {(['X', 'Y', 'Z'] as const).map((ax, i) => (
              <Num
                key={ax}
                label={ax}
                value={part.position[i]}
                unit="mm"
                onChange={(v) => {
                  const p = [...part.position] as [number, number, number];
                  p[i] = v;
                  onPatchPart(part.id, { position: p });
                }}
              />
            ))}
          </div>
          <div className="grid3">
            {(['RX', 'RY', 'RZ'] as const).map((ax, i) => (
              <Num
                key={ax}
                label={ax}
                value={part.rotation[i]}
                unit="°"
                onChange={(v) => {
                  const r = [...part.rotation] as [number, number, number];
                  r[i] = v;
                  onPatchPart(part.id, { rotation: r });
                }}
              />
            ))}
          </div>
          <div className="subhead">Material data</div>
          {(() => {
            const m = doc.materials.find((x) => x.id === part.materialId);
            if (!m) return null;
            return (
              <div className="matdata">
                <div><span>E</span>{m.E.toLocaleString()} MPa</div>
                <div><span>ν</span>{m.nu}</div>
                <div><span>ρ</span>{m.density} kg/m³</div>
                <div><span>k</span>{m.k} W/m·K</div>
                <div><span>σy</span>{m.yieldStrength} MPa</div>
              </div>
            );
          })()}
        </div>
      )}

      {feature && (
        <div className="props">
          <label className="num wide">
            <span>Feature name</span>
            <input value={feature.name} onChange={(e) => onPatchFeature(part.id, feature.id, { name: e.target.value })} />
          </label>
          <label className="num wide">
            <span>Boolean operation</span>
            <select
              value={feature.op}
              onChange={(e) => onPatchFeature(part.id, feature.id, { op: e.target.value as BoolOp })}
            >
              <option value="base">Base — start the body</option>
              <option value="union">Union — add material</option>
              <option value="subtract">Subtract — cut away</option>
              <option value="intersect">Intersect — keep common</option>
            </select>
          </label>

          <div className="subhead">Dimensions</div>
          <div className="grid2">
            {PARAMS[feature.kind].map((p) => (
              <Num
                key={p.key}
                label={p.label}
                unit={p.unit}
                step={p.step ?? 1}
                value={feature.params[p.key] ?? 0}
                onChange={(v) =>
                  onPatchFeature(part.id, feature.id, { params: { ...feature.params, [p.key]: v } })
                }
              />
            ))}
          </div>

          {feature.kind === 'prism' && feature.profile && (
            <div className="profile-note">
              Sketch profile: {feature.profile.length} vertices, closed loop, extruded along +Z.
            </div>
          )}

          <div className="subhead">Placement (local)</div>
          <div className="grid3">
            {(['X', 'Y', 'Z'] as const).map((ax, i) => (
              <Num
                key={ax}
                label={ax}
                value={feature.position[i]}
                unit="mm"
                onChange={(v) => {
                  const p = [...feature.position] as [number, number, number];
                  p[i] = v;
                  onPatchFeature(part.id, feature.id, { position: p });
                }}
              />
            ))}
          </div>
          <div className="grid3">
            {(['RX', 'RY', 'RZ'] as const).map((ax, i) => (
              <Num
                key={ax}
                label={ax}
                value={feature.rotation[i]}
                unit="°"
                onChange={(v) => {
                  const r = [...feature.rotation] as [number, number, number];
                  r[i] = v;
                  onPatchFeature(part.id, feature.id, { rotation: r });
                }}
              />
            ))}
          </div>
          <div className="hint">
            Subtracted features are applied in tree order, so a cut removes material from everything above it.
          </div>
        </div>
      )}
    </div>
  );
}
