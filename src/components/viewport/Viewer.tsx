import { Grid, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import type { ModelMetrics, ViewSettings } from '@/types';
import type { Geometry, ColoredGeometry } from '@/hooks/useCadCompiler';
import { buildColoredGroupFromOff, disposeColoredGroup } from '@/lib/coloredOffMesh';

interface PreparedGeometry {
  geometry: THREE.BufferGeometry;
  center: [number, number, number];
  radius: number;
  metrics: ModelMetrics;
}

function prepare(geometry: Geometry): PreparedGeometry | null {
  try {
    const buffer = geometry.bytes.buffer.slice(
      geometry.bytes.byteOffset,
      geometry.bytes.byteOffset + geometry.bytes.byteLength,
    ) as ArrayBuffer;
    const loaded = new STLLoader().parse(buffer);
    loaded.computeVertexNormals();
    loaded.computeBoundingBox();

    const box = loaded.boundingBox;
    if (!box) return null;

    const size = new THREE.Vector3();
    box.getSize(size);
    const centerX = (box.min.x + box.max.x) / 2;
    const centerY = (box.min.y + box.max.y) / 2;
    // Sit the model on the grid plane (Z = 0), centred in X/Y.
    loaded.translate(-centerX, -centerY, -box.min.z);
    loaded.computeBoundingBox();
    loaded.computeBoundingSphere();

    const radius = loaded.boundingSphere?.radius ?? Math.max(size.x, size.y, size.z) / 2;
    const bounds = loaded.boundingBox!;

    return {
      geometry: loaded,
      center: [0, 0, (bounds.min.z + bounds.max.z) / 2],
      radius: Math.max(radius, 0.5),
      metrics: {
        width: size.x,
        depth: size.y,
        height: size.z,
        radius,
        triangles: Math.max(0, loaded.attributes.position.count / 3),
      },
    };
  } catch {
    return null;
  }
}

function CameraRig({
  radius,
  center,
  settings,
}: {
  radius: number;
  center: [number, number, number];
  settings: ViewSettings;
}) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as { target: THREE.Vector3; update: () => void } | null;
  const size = useThree((state) => state.size);
  const cameraRef = useRef<THREE.Camera | null>(null);

  // Store camera reference
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  // Reframe whenever the model, the projection or the reset button changes.
  useEffect(() => {
    // Ensure camera is ready
    if (!camera || !cameraRef.current) return;
    
    const cam = cameraRef.current;
    const target = new THREE.Vector3(...center);
    const distance = Math.max(radius * 2.9, 18);
    const direction = new THREE.Vector3(0.95, -1.25, 0.8).normalize();

    cam.up.set(0, 0, 1);
    cam.position.copy(target).addScaledVector(direction, distance);
    
    if (cam instanceof THREE.PerspectiveCamera) {
      const perspective = cam;
      perspective.fov = 32;
      perspective.near = Math.max(distance / 500, 0.05);
      perspective.far = distance * 40;
      perspective.updateProjectionMatrix();
    }

    const ctrl = controls;
    if (ctrl) {
      ctrl.target.copy(target);
      ctrl.update();
    }
    cam.lookAt(target);
  }, [camera, radius, settings.viewMode, settings.resetToken]);

  // Keep the orthographic frustum proportional to the canvas.
  useEffect(() => {
    if (settings.viewMode !== 'orthographic') return;
    const cam = cameraRef.current;
    if (!cam || !(cam instanceof THREE.OrthographicCamera)) return;
    
    const aspect = size.width / Math.max(size.height, 1);
    const half = Math.max(radius * 1.45, 8);
    const ortho = cam as THREE.OrthographicCamera;
    ortho.left = -half * aspect;
    ortho.right = half * aspect;
    ortho.top = half;
    ortho.bottom = -half;
    ortho.near = -20_000;
    ortho.far = 20_000;
    ortho.updateProjectionMatrix();
  }, [camera, radius, settings.viewMode, size.width, size.height]);

  return null;
}

function Scene({
  prepared,
  coloredGroup,
  settings,
}: {
  prepared: PreparedGeometry | null;
  coloredGroup: THREE.Group | null;
  settings: ViewSettings;
}) {
  const axes = useMemo(() => {
    const radius = prepared?.radius ?? 40;
    const helper = new THREE.AxesHelper(Math.max(radius * 0.7, 6));
    helper.setColors(new THREE.Color('#f87171'), new THREE.Color('#4ade80'), new THREE.Color('#60a5fa'));
    return helper;
  }, [prepared?.radius]);

  useEffect(() => () => axes.dispose(), [axes]);

  const cell = Math.max(Math.round((prepared?.radius ?? 40) / 4), 1);
  const extent = Math.max((prepared?.radius ?? 40) * 18, 120);

  // Calculate radius for camera from either prepared geometry or colored group
  const radius = prepared?.radius ?? 40;
  const center = prepared?.center ?? [0, 0, 0];

  return (
    <>
      {/* Professional Studio Lighting */}
      <ambientLight intensity={0.4} />
      <hemisphereLight intensity={0.6} groundColor="#080b0e" color="#cfe9ff" />
      <directionalLight
        position={[radius * 2, -radius * 2.6, radius * 3.2]}
        intensity={2.4}
        color="#eef8ff"
        castShadow
        shadow-map-size={2048}
        shadow-camera-near={0.1}
        shadow-camera-far={radius * 10}
        shadow-camera-left={-radius * 3}
        shadow-camera-right={radius * 3}
        shadow-camera-top={radius * 3}
        shadow-camera-bottom={-radius * 3}
        shadow-bias={-0.0001}
      />
      <directionalLight
        position={[-radius * 2.6, radius * 1.6, radius * 1.4]}
        intensity={0.75}
        color="#7dd3fc"
      />
      <directionalLight position={[0, radius, -radius * 2]} intensity={0.45} color="#99f6e4" />

      {/* Professional Engineering Grid */}
      {settings.showGrid && (
        <Grid
          args={[extent, extent]}
          rotation={[Math.PI / 2, 0, 0]}
          cellSize={cell}
          cellThickness={0.6}
          cellColor="#26313c"
          sectionSize={cell * 5}
          sectionThickness={1.1}
          sectionColor="#33475a"
          fadeDistance={extent * 0.9}
          fadeStrength={1.5}
          infiniteGrid
          followCamera={false}
        />
      )}

      {/* Axes Gizmo */}
      {settings.showAxes && <primitive object={axes} />}

      {/* Model Rendering */}
      {coloredGroup ? (
        <primitive object={coloredGroup} />
      ) : prepared ? (
        <mesh geometry={prepared.geometry} castShadow receiveShadow>
          <meshStandardMaterial
            color={settings.color}
            metalness={settings.metalness}
            roughness={settings.roughness}
            wireframe={settings.wireframe}
            flatShading={settings.flatShading}
            envMapIntensity={0.8}
          />
        </mesh>
      ) : null}

      <CameraRig radius={radius} center={center} settings={settings} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.09}
        rotateSpeed={0.85}
        zoomSpeed={0.9}
        panSpeed={0.9}
        minDistance={Math.max(radius * 0.3, 1)}
        maxDistance={radius * 24}
        screenSpacePanning
      />

      {settings.viewMode === 'perspective' ? (
        <PerspectiveCamera makeDefault fov={32} near={0.1} far={40_000} up={[0, 0, 1]} />
      ) : (
        <OrthographicCamera makeDefault near={-20_000} far={20_000} up={[0, 0, 1]} />
      )}
    </>
  );
}

export interface ViewerProps {
  geometry: Geometry | null;
  coloredGeometry: ColoredGeometry | null;
  settings: ViewSettings;
  onMetrics: (metrics: ModelMetrics | null) => void;
}

export function Viewer({ geometry, coloredGeometry, settings, onMetrics }: ViewerProps) {
  const prepared = useMemo(() => (geometry ? prepare(geometry) : null), [geometry?.version]);
  const group = useMemo(
    () => (coloredGeometry ? buildColoredGroupFromOff(coloredGeometry.offText) : null),
    [coloredGeometry?.version]
  );

  useEffect(() => {
    onMetrics(prepared?.metrics ?? null);
    return () => {
      prepared?.geometry.dispose();
      if (group) disposeColoredGroup(group);
    };
  }, [prepared, group, onMetrics]);

  return (
    <Canvas
      dpr={[1, 2]}
      shadows
      gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 32, near: 0.1, far: 40_000, position: [140, -180, 130], up: [0, 0, 1] }}
      className="!absolute inset-0"
    >
      {prepared || group ? (
        <Scene prepared={prepared} coloredGroup={group} settings={settings} />
      ) : (
        <>
          <ambientLight intensity={0.4} />
          <CameraRig radius={40} center={[0, 0, 0]} settings={settings} />
          <OrbitControls makeDefault enableDamping />
          <PerspectiveCamera makeDefault fov={32} near={0.1} far={40_000} up={[0, 0, 1]} />
        </>
      )}
    </Canvas>
  );
}