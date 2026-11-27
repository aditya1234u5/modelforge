import { useEffect, useMemo, useRef, useState } from 'react';
import { BoolOp, Doc, Feature, FeatureKind, Part, defaultDoc, evaluateAssembly, newFeature, uid } from './core/model';
import { StudyState, defaultStudy } from './study';
import { SimResult } from './types';
import DrawingPanel from './ui/DrawingPanel';
import FeatureEditor from './ui/FeatureEditor';
import ResultsPanel from './ui/ResultsPanel';
import StudyPanel from './ui/StudyPanel';
import Tree from './ui/Tree';
import Viewer3D from './ui/Viewer3D';

type Tab = 'study' | 'results' | 'drawing';

interface WorkerMsg {
  id: number;
  progress?: number;
  message?: string;
  result?: SimResult;
  error?: string;
}

const PALETTE = ['#7d8ea1', '#c9a227', '#6fae87', '#b06f9a', '#8f9ecb', '#c47c56'];

export default function App() {
  const [doc, setDoc] = useState<Doc>(() => defaultDoc());
  const [study, setStudy] = useState<StudyState>(() => defaultStudy());
  const [selected, setSelected] = useState<{ partId: string | null; featureId: string | null }>({
    partId: 'part_bracket',
    featureId: 'f2',
  });
  const [tab, setTab] = useState<Tab>('study');
  const [result, setResult] = useState<SimResult | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'model' | 'result'>('model');
  const [deform, setDeform] = useState(40);
  const [showEdges, setShowEdges] = useState(true);
  const workerRef = useRef<Worker | null>(null);
  const reqRef = useRef(0);

  const asm = useMemo(() => evaluateAssembly(doc), [doc]);
  const bounds = asm.bounds;
  const size = bounds
    ? [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]]
    : [0, 0, 0];

  useEffect(() => {
    const worker = new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<WorkerMsg>) => {
      const msg = ev.data;
      if (msg.id !== reqRef.current) return;
      if (typeof msg.progress === 'number') {
        setProgress(msg.progress);
        setStatus(msg.message ?? '');
      }
      if (msg.result) {
        setResult(msg.result);
        setRunning(false);
        setProgress(100);
        setStatus('');
        setTab('results');
        setMode(msg.result.kind === 'fluid' ? 'model' : 'result');
      }
      if (msg.error) {
        setError(msg.error);
        setRunning(false);
        setStatus('');
      }
    };
    worker.onerror = (e: ErrorEvent) => {
      setError(e.message || 'The solver worker crashed.');
      setRunning(false);
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, []);

  const patchFeature = (partId: string, featureId: string, patch: Partial<Feature>): void => {
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) =>
        p.id !== partId
          ? p
          : { ...p, features: p.features.map((f) => (f.id === featureId ? { ...f, ...patch } : f)) },
      ),
    }));
  };

  const patchPart = (partId: string, patch: Partial<Part>): void => {
    setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === partId ? { ...p, ...patch } : p)) }));
  };

  const addFeature = (partId: string, kind: FeatureKind, op: BoolOp): void => {
    const feature = newFeature(kind, op);
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === partId ? { ...p, features: [...p.features, feature] } : p)),
    }));
    setSelected({ partId, featureId: feature.id });
  };

  const removeFeature = (partId: string, featureId: string): void => {
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) =>
        p.id === partId ? { ...p, features: p.features.filter((f) => f.id !== featureId) } : p,
      ),
    }));
    setSelected((s) => (s.featureId === featureId ? { ...s, featureId: null } : s));
  };

  const addPart = (): void => {
    const partId = uid('part');
    const feature = newFeature('box', 'base');
    const color = PALETTE[doc.parts.length % PALETTE.length];
    setDoc((d) => ({
      ...d,
      parts: [
        ...d.parts,
        {
          id: partId,
          name: `Part ${d.parts.length + 1}`,
          color,
          materialId: d.materials[0].id,
          position: [0, 0, 40],
          rotation: [0, 0, 0],
          features: [feature],
        },
      ],
    }));
    setSelected({ partId, featureId: feature.id });
  };

  const removePart = (partId: string): void => {
    setDoc((d) => ({
      ...d,
      parts: d.parts.filter((p) => p.id !== partId),
      contacts: d.contacts.filter((c) => c.a !== partId && c.b !== partId),
    }));
    setSelected((s) => (s.partId === partId ? { partId: null, featureId: null } : s));
  };

  const addContact = (): void => {
    setDoc((d) => {
      if (d.parts.length < 2) return d;
      const a = d.parts[0].id;
      const b = d.parts[1].id;
      if (d.contacts.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a))) return d;
      return { ...d, contacts: [...d.contacts, { id: uid('contact'), a, b, type: 'bonded' }] };
    });
  };

  const solve = (): void => {
    setRunning(true);
    setError(null);
    setProgress(3);
    setStatus('Queued');
    reqRef.current += 1;
    const setup =
      study.kind === 'structural' ? study.structural : study.kind === 'thermal' ? study.thermal : study.fluid;
    workerRef.current?.postMessage({
      id: reqRef.current,
      kind: study.kind,
      doc: JSON.parse(JSON.stringify(doc)) as Doc,
      resolution: study.resolution,
      setup,
    });
  };

  const reset = (): void => {
    setDoc(defaultDoc());
    setStudy(defaultStudy());
    setSelected({ partId: 'part_bracket', featureId: 'f2' });
    setResult(null);
    setMode('model');
    setTab('study');
    setError(null);
  };

  const activePart = doc.parts.find((p) => p.id === selected.partId) ?? null;

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">◆</span>
          <div>
            <div className="brand-name">MODELFORGE</div>
            <div className="brand-sub">parametric solids · structural FEA · thermal · CFD · drawings</div>
          </div>
        </div>
        <input
          className="doc-name"
          value={doc.name}
          onChange={(e) => setDoc((d) => ({ ...d, name: e.target.value }))}
          spellCheck={false}
        />
        <div className="header-stats">
          <span>{doc.parts.length} parts</span>
          <span>{doc.parts.reduce((n, p) => n + p.features.length, 0)} features</span>
          <span>
            {size[0].toFixed(0)} × {size[1].toFixed(0)} × {size[2].toFixed(0)} mm
          </span>
        </div>
      </header>

      <div className="body">
        <aside className="left">
          <Tree
            doc={doc}
            selected={selected}
            onSelect={(partId, featureId) => setSelected({ partId, featureId })}
            onAddFeature={addFeature}
            onRemoveFeature={removeFeature}
            onAddPart={addPart}
            onRemovePart={removePart}
            onPatchPart={patchPart}
            onPatchContact={(id, patch) =>
              setDoc((d) => ({ ...d, contacts: d.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
            }
            onAddContact={addContact}
            onRemoveContact={(id) => setDoc((d) => ({ ...d, contacts: d.contacts.filter((c) => c.id !== id) }))}
            onReset={reset}
          />
          <FeatureEditor
            doc={doc}
            partId={selected.partId}
            featureId={selected.featureId}
            onPatchFeature={patchFeature}
            onPatchPart={patchPart}
          />
        </aside>

        <main className="center">
          <div className="viewport-bar">
            <div className="mode-toggle">
              <button className={mode === 'model' ? 'active' : ''} onClick={() => setMode('model')}>
                Model
              </button>
              <button
                className={mode === 'result' ? 'active' : ''}
                onClick={() => setMode('result')}
                disabled={!result || result.kind === 'fluid'}
              >
                Analysis result
              </button>
            </div>
            <div className="viewport-info">
              {result && result.kind === 'structural' && mode === 'result' && (
                <span>
                  von Mises · max {result.maxStress.toFixed(1)} MPa · disp {result.maxDisp.toFixed(3)} mm
                </span>
              )}
              {result && result.kind === 'thermal' && mode === 'result' && (
                <span>
                  Temperature · {result.minT.toFixed(0)} … {result.maxT.toFixed(0)} °C
                </span>
              )}
              {mode === 'model' && activePart && <span>{activePart.name} · {activePart.features.length} features</span>}
            </div>
          </div>
          <Viewer3D
            doc={doc}
            asm={asm}
            result={result}
            mode={mode}
            deform={deform}
            showEdges={showEdges}
            onToggleEdges={() => setShowEdges((v) => !v)}
          />
        </main>

        <aside className="right">
          <div className="right-tabs">
            <button className={tab === 'study' ? 'active' : ''} onClick={() => setTab('study')}>
              Study
            </button>
            <button className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}>
              Results
            </button>
            <button className={tab === 'drawing' ? 'active' : ''} onClick={() => setTab('drawing')}>
              Drawing
            </button>
          </div>
          <div className="panel-body">
            {tab === 'study' && (
              <StudyPanel
                doc={doc}
                study={study}
                onChange={setStudy}
                onSolve={solve}
                running={running}
                progress={progress}
                status={status}
                error={error}
              />
            )}
            {tab === 'results' && (
              <ResultsPanel result={result} deform={deform} onDeform={setDeform} running={running} />
            )}
            {tab === 'drawing' && <DrawingPanel doc={doc} />}
          </div>
        </aside>
      </div>
    </div>
  );
}
