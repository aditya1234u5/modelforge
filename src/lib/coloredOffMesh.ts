import * as THREE from 'three';

/**
 * Parses OFF format text and builds a colored THREE.Group with per-face colors.
 * Based on CADAM's buildColoredGroupFromOff.
 */
export function buildColoredGroupFromOff(
  offText: string,
  fallbackColor: number = 0x00a6ff
): THREE.Group | null {
  const lines = offText.trim().split('\n');
  if (lines.length === 0 || !lines[0].startsWith('OFF')) {
    console.warn('[OFF] Invalid OFF header');
    return null;
  }

  // Parse header
  let lineIdx = 1;
  // Skip comments
  while (lineIdx < lines.length && lines[lineIdx].startsWith('#')) {
    lineIdx++;
  }
  if (lineIdx >= lines.length) return null;

  const headerParts = lines[lineIdx].trim().split(/\s+/);
  const vertexCount = parseInt(headerParts[0], 10);
  const faceCount = parseInt(headerParts[1], 10);
  lineIdx++;

  if (vertexCount === 0 || faceCount === 0) return null;

  // Parse vertices
  const vertices: number[] = [];
  for (let i = 0; i < vertexCount && lineIdx < lines.length; i++, lineIdx++) {
    const parts = lines[lineIdx].trim().split(/\s+/);
    if (parts.length >= 3) {
      vertices.push(parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2]));
    }
  }

  if (vertices.length !== vertexCount * 3) {
    console.warn('[OFF] Vertex count mismatch');
    return null;
  }

  // Parse faces with colors
  const faceVertices: number[][] = [];
  const faceColors: number[] = [];

  for (let i = 0; i < faceCount && lineIdx < lines.length; i++, lineIdx++) {
    const parts = lines[lineIdx].trim().split(/\s+/);
    if (parts.length < 4) continue; // Need at least: n v1 v2 v3 ...

    const n = parseInt(parts[0], 10);
    if (n < 3) continue;

    const faceVerts: number[] = [];
    for (let j = 0; j < n && j + 1 < parts.length; j++) {
      faceVerts.push(parseInt(parts[j + 1], 10));
    }

    // Check for color info (after vertex indices)
    // OFF format with colors: n v1 v2 v3 r g b a (or r g b)
    let color = fallbackColor;
    if (parts.length >= 4 + n + 3) {
      const r = parseInt(parts[4 + n], 10);
      const g = parseInt(parts[4 + n + 1], 10);
      const b = parseInt(parts[4 + n + 2], 10);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
        color = (r << 16) | (g << 8) | b;
      }
    }

    faceVertices.push(faceVerts);
    faceColors.push(color);
  }

  if (faceVertices.length === 0) return null;

  // Build geometry - create separate meshes per color for efficiency
  const colorToGeometry = new Map<number, { positions: number[]; indices: number[] }>();

  let globalVertexIndex = 0;
  for (let i = 0; i < faceVertices.length; i++) {
    const verts = faceVertices[i];
    const color = faceColors[i];

    if (!colorToGeometry.has(color)) {
      colorToGeometry.set(color, { positions: [], indices: [] });
    }
    const geom = colorToGeometry.get(color)!;

    // Triangulate polygon (fan triangulation)
    for (let j = 1; j < verts.length - 1; j++) {
      const a = verts[0];
      const b = verts[j];
      const c = verts[j + 1];

      geom.indices.push(globalVertexIndex, globalVertexIndex + 1, globalVertexIndex + 2);

      // Add vertices
      [a, b, c].forEach((vi) => {
        const vx = vertices[vi * 3];
        const vy = vertices[vi * 3 + 1];
        const vz = vertices[vi * 3 + 2];
        geom.positions.push(vx, vy, vz);
      });

      globalVertexIndex += 3;
    }
  }

  // Create group with meshes
  const group = new THREE.Group();

  colorToGeometry.forEach((geomData, color) => {
    if (geomData.positions.length === 0) return;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(geomData.positions, 3));
    geometry.setIndex(geomData.indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      metalness: 0.25,
      roughness: 0.45,
      flatShading: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // Center the group
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.position.sub(center);

  return group;
}

/**
 * Disposes all geometries and materials in a colored group.
 */
export function disposeColoredGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}