import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { polysToTrimesh } from '../core/csg';
import { extractEdges } from '../core/drawing';
import { AssemblyEval, Doc } from '../core/model';
import { SimResult } from '../types';
import { turbo } from './colors';

interface Props {
  doc: Doc;
  asm: AssemblyEval;
  result: SimResult | null;
  mode: 'model' | 'result';
  deform: number;
  showEdges: boolean;
  onToggleEdges: () => void;
}

interface ViewState {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  grid: THREE.GridHelper;
  modelGroup: THREE.Group;
  resultGroup: THREE.Group;
}

function disposeGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) mat.dispose();
  }
}

export default function Viewer3D({ doc, asm, result, mode, deform, showEdges, onToggleEdges }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<Partial<ViewState>>({});
  const fittedRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a0f14');

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200000);
    camera.up.set(0, 0, 1);
    camera.position.set(200, -260, 170);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.screenSpacePanning = true;

    scene.add(new THREE.HemisphereLight(0xe8f3ff, 0x0b1017, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(1, -1.3, 1.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9dc4ff, 1.1);
    fill.position.set(-1.4, 0.7, 0.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd08a, 0.85);
    rim.position.set(0.2, 1.4, -1);
    scene.add(rim);

    const grid = new THREE.GridHelper(1000, 40, 0x243441, 0x16212b);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);

    const modelGroup = new THREE.Group();
    const resultGroup = new THREE.Group();
    scene.add(modelGroup);
    scene.add(resultGroup);

    stateRef.current = { renderer, scene, camera, controls, grid, modelGroup, resultGroup };

    let raf = 0;
    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    const resize = (): void => {
      const w = host.clientWidth || 640;
      const h = host.clientHeight || 480;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.modelGroup || !st.scene) return;
    disposeGroup(st.modelGroup);
    for (const pw of asm.parts) {
      const { positions, normals, indices } = polysToTrimesh(pw.polygons);
      if (!positions.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(pw.part.color),
        metalness: 0.32,
        roughness: 0.44,
        emissive: new THREE.Color(pw.part.color).multiplyScalar(0.06),
      });
      st.modelGroup.add(new THREE.Mesh(geo, mat));
      if (showEdges) {
        const verts: number[] = [];
        for (const e of extractEdges(pw.polygons)) verts.push(...e.a, ...e.b);
        if (verts.length) {
          const eg = new THREE.BufferGeometry();
          eg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          st.modelGroup.add(
            new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0b1118, transparent: true, opacity: 0.55 })),
          );
        }
      }
    }
    if (asm.bounds && st.grid) {
      const g = st.grid;
      const size = Math.max(
        asm.bounds.max[0] - asm.bounds.min[0],
        asm.bounds.max[1] - asm.bounds.min[1],
        asm.bounds.max[2] - asm.bounds.min[2],
      );
      g.scale.setScalar(Math.max(size / 500, 0.2) * 3);
      g.position.set(
        (asm.bounds.min[0] + asm.bounds.max[0]) / 2,
        (asm.bounds.min[1] + asm.bounds.max[1]) / 2,
        asm.bounds.min[2] - size * 0.001,
      );
    }
    if (!fittedRef.current && asm.bounds && st.camera && st.controls) {
      fittedRef.current = true;
      const c: [number, number, number] = [
        (asm.bounds.min[0] + asm.bounds.max[0]) / 2,
        (asm.bounds.min[1] + asm.bounds.max[1]) / 2,
        (asm.bounds.min[2] + asm.bounds.max[2]) / 2,
      ];
      const r = Math.hypot(
        asm.bounds.max[0] - asm.bounds.min[0],
        asm.bounds.max[1] - asm.bounds.min[1],
        asm.bounds.max[2] - asm.bounds.min[2],
      );
      st.controls.target.set(c[0], c[1], c[2]);
      st.camera.position.set(c[0] + r * 1.1, c[1] - r * 1.5, c[2] + r * 0.95);
      st.camera.near = Math.max(r / 500, 0.1);
      st.camera.far = r * 100;
      st.camera.updateProjectionMatrix();
      st.controls.update();
    }
  }, [asm, showEdges]);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.resultGroup || !st.scene) return;
    disposeGroup(st.resultGroup);
    if (!result || result.kind === 'fluid') return;
    const pos = result.positions;
    const n = pos.length / 3;
    const disp = result.kind === 'structural' ? result.disp : null;
    const scalar = result.kind === 'structural' ? result.stress : result.temp;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      if (scalar[i] < lo) lo = scalar[i];
      if (scalar[i] > hi) hi = scalar[i];
    }
    const span = hi - lo || 1;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = pos[i * 3] + (disp ? disp[i * 3] * deform : 0);
      positions[i * 3 + 1] = pos[i * 3 + 1] + (disp ? disp[i * 3 + 1] * deform : 0);
      positions[i * 3 + 2] = pos[i * 3 + 2] + (disp ? disp[i * 3 + 2] * deform : 0);
      const [r, g, b] = turbo((scalar[i] - lo) / span);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(result.indices, 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.1,
      roughness: 0.62,
      side: THREE.DoubleSide,
      flatShading: false,
    });
    st.resultGroup.add(new THREE.Mesh(geo, mat));
  }, [result, deform]);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.modelGroup || !st.resultGroup) return;
    st.modelGroup.visible = mode === 'model';
    st.resultGroup.visible = mode === 'result' && !!result && result.kind !== 'fluid';
  }, [mode, result, doc]);

  const fit = (): void => {
    const st = stateRef.current;
    if (!st.camera || !st.controls) return;
    if (!asm.bounds) return;
    const c: [number, number, number] = [
      (asm.bounds.min[0] + asm.bounds.max[0]) / 2,
      (asm.bounds.min[1] + asm.bounds.max[1]) / 2,
      (asm.bounds.min[2] + asm.bounds.max[2]) / 2,
    ];
    const r = Math.hypot(
      asm.bounds.max[0] - asm.bounds.min[0],
      asm.bounds.max[1] - asm.bounds.min[1],
      asm.bounds.max[2] - asm.bounds.min[2],
    );
    st.controls.target.set(c[0], c[1], c[2]);
    st.camera.position.set(c[0] + r * 1.1, c[1] - r * 1.5, c[2] + r * 0.95);
    st.camera.updateProjectionMatrix();
    st.controls.update();
  };
  void doc;

  return (
    <div className="viewer">
      <div ref={hostRef} className="viewer-canvas" />
      <div className="viewer-overlay">
        <button className="ghost-btn" onClick={fit}>Fit view</button>
        <button className={`ghost-btn ${showEdges ? 'on' : ''}`} onClick={onToggleEdges}>
          Edges
        </button>
      </div>
      <div className="viewer-hint">Orbit: drag · Pan: right-drag · Zoom: wheel · Z-up</div>
    </div>
  );
}
