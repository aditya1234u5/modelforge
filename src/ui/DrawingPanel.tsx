import { useMemo } from 'react';
import { makeDrawing } from '../core/drawing';
import { Doc } from '../core/model';

export default function DrawingPanel({ doc }: { doc: Doc }) {
  const drawing = useMemo(() => makeDrawing(doc), [doc]);

  const download = (): void => {
    const blob = new Blob([drawing.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.replace(/\s+/g, '-').toLowerCase()}-drawing.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="drawing">
      <div className="drawing-head">
        <div>
          <div className="drawing-title">Detail drawing · third angle</div>
          <div className="drawing-sub">
            {drawing.views} views · scale {drawing.scaleText} · units mm
          </div>
        </div>
        <button className="primary-btn" onClick={download}>Download SVG</button>
      </div>
      <div className="sheet" dangerouslySetInnerHTML={{ __html: drawing.svg }} />
      <div className="hint">
        Feature edges and silhouettes are projected from the CSG solid; hidden edges are dashed. Overall dimensions
        and cut-feature callouts are generated from the model tree and update with every edit.
      </div>
    </div>
  );
}
