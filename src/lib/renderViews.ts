import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

const VIEWS: Array<{ label: string; dir: [number, number, number]; up: [number, number, number] }> = [
  { label: 'FRONT', dir: [0, -1, 0], up: [0, 0, 1] },
  { label: 'RIGHT', dir: [1, 0, 0], up: [0, 0, 1] },
  { label: 'TOP', dir: [0, 0, 1], up: [0, 1, 0] },
  { label: 'ANGLED', dir: [1, -1, 0.8], up: [0, 0, 1] },
];

const TILE = 384;

/** Renders an STL from four directions into one 2x2 PNG, independent of the on-screen camera. */
export function renderViews(stl: Uint8Array): string | null {
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const buffer = stl.slice().buffer as ArrayBuffer;
    const geometry = new STLLoader().parse(buffer);
    geometry.computeVertexNormals();
    geometry.center();
    geometry.computeBoundingSphere();
    const radius = Math.max(geometry.boundingSphere?.radius ?? 1, 0.5);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(TILE, TILE);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ffffff');
    const material = new THREE.MeshStandardMaterial({ color: '#7d93ab', roughness: 0.7 });
    scene.add(new THREE.Mesh(geometry, material));
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const light = new THREE.DirectionalLight(0xffffff, 1.6);
    scene.add(light);

    const sheet = document.createElement('canvas');
    sheet.width = TILE * 2;
    sheet.height = TILE * 2;
    const context = sheet.getContext('2d');
    if (!context) return null;

    const half = radius * 1.15;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, radius * 10);

    VIEWS.forEach((view, index) => {
      camera.up.set(...view.up);
      camera.position.set(...view.dir).normalize().multiplyScalar(radius * 4);
      camera.lookAt(0, 0, 0);
      light.position.copy(camera.position).add(new THREE.Vector3(radius, radius, radius * 2));
      renderer!.render(scene, camera);
      const x = (index % 2) * TILE;
      const y = Math.floor(index / 2) * TILE;
      context.drawImage(renderer!.domElement, x, y);
      context.fillStyle = '#000000';
      context.font = '16px sans-serif';
      context.fillText(view.label, x + 10, y + 22);
    });

    geometry.dispose();
    material.dispose();
    return sheet.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}
