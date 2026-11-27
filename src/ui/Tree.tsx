import { BoolOp, ContactType, Doc, FeatureKind, Part } from '../core/model';

interface Props {
  doc: Doc;
  selected: { partId: string | null; featureId: string | null };
  onSelect: (partId: string, featureId: string | null) => void;
  onAddFeature: (partId: string, kind: FeatureKind, op: BoolOp) => void;
  onRemoveFeature: (partId: string, featureId: string) => void;
  onAddPart: () => void;
  onRemovePart: (partId: string) => void;
  onPatchPart: (partId: string, patch: Partial<Part>) => void;
  onPatchContact: (id: string, patch: { type?: ContactType }) => void;
  onAddContact: () => void;
  onRemoveContact: (id: string) => void;
  onReset: () => void;
}

const OP_GLYPH: Record<BoolOp, string> = { base: '■', union: '＋', subtract: '−', intersect: '∩' };

const KIND_LABEL: Record<FeatureKind, string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  cone: 'Cone',
  sphere: 'Sphere',
  prism: 'Extrude',
};

export default function Tree({
  doc,
  selected,
  onSelect,
  onAddFeature,
  onRemoveFeature,
  onAddPart,
  onRemovePart,
  onPatchPart,
  onPatchContact,
  onAddContact,
  onRemoveContact,
  onReset,
}: Props) {
  const kinds: FeatureKind[] = ['box', 'cylinder', 'cone', 'sphere', 'prism'];
  return (
    <div className="tree">
      <div className="panel-head">
        <span>Feature tree</span>
        <button className="mini-btn" onClick={onReset} title="Restore the demo bracket">
          reset
        </button>
      </div>

      <div className="tree-body">
        {doc.parts.map((part) => {
          const active = selected.partId === part.id;
          return (
            <div key={part.id} className={`part ${active ? 'active' : ''}`}>
              <button className="part-row" onClick={() => onSelect(part.id, null)}>
                <span className="swatch" style={{ background: part.color }} />
                <span className="part-name">{part.name}</span>
                <span className="part-mat">{doc.materials.find((m) => m.id === part.materialId)?.name.split(' ')[0]}</span>
              </button>

              <div className="features">
                {part.features.map((f, i) => (
                  <div
                    key={f.id}
                    className={`feature ${selected.featureId === f.id ? 'active' : ''}`}
                    onClick={() => onSelect(part.id, f.id)}
                  >
                    <span className={`op ${f.op}`}>{OP_GLYPH[f.op]}</span>
                    <span className="fname">{f.name}</span>
                    <span className="fkind">{KIND_LABEL[f.kind]}</span>
                    <button
                      className="x-btn"
                      title="Delete feature"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFeature(part.id, f.id);
                      }}
                    >
                      ×
                    </button>
                    {i === 0 && <span className="tag">base</span>}
                  </div>
                ))}
              </div>

              <div className="add-row">
                {kinds.map((k) => (
                  <button
                    key={k}
                    className="add-btn"
                    title={`Add ${KIND_LABEL[k]} (union)`}
                    onClick={() => onAddFeature(part.id, k, part.features.length ? 'union' : 'base')}
                  >
                    {KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        <div className="tree-actions">
          <button className="add-part" onClick={onAddPart}>＋ New part</button>
          {selected.partId && doc.parts.length > 1 && (
            <button className="mini-btn danger" onClick={() => onRemovePart(selected.partId!)}>
              delete part
            </button>
          )}
        </div>

        <div className="panel-head sub">
          <span>Assembly contacts</span>
          <button className="mini-btn" onClick={onAddContact}>＋</button>
        </div>
        {doc.contacts.length === 0 && <div className="empty-note">No contacts. Parts fall apart in the solve.</div>}
        {doc.contacts.map((c) => {
          const a = doc.parts.find((p) => p.id === c.a);
          const b = doc.parts.find((p) => p.id === c.b);
          return (
            <div key={c.id} className="contact">
              <span className="contact-pair">
                {a?.name ?? '?'} ↔ {b?.name ?? '?'}
              </span>
              <select
                value={c.type}
                onChange={(e) => onPatchContact(c.id, { type: e.target.value as ContactType })}
              >
                <option value="bonded">bonded</option>
                <option value="free">free</option>
              </select>
              <button className="x-btn" onClick={() => onRemoveContact(c.id)}>×</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
