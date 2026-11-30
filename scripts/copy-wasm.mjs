// Copies the OpenSCAD WASM binary into public/ so the browser worker can fetch
// it from a stable URL (no bundler-specific asset resolution needed).
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'node_modules/@lofcz/openscad-wasm/openscad.wasm');
const target = resolve(root, 'public/openscad.wasm');

if (!existsSync(source)) {
  console.warn('[copy-wasm] OpenSCAD WASM not found. Run `npm install` first.');
  process.exit(0);
}

mkdirSync(dirname(target), { recursive: true });
if (existsSync(target) && statSync(target).size === statSync(source).size) {
  console.log('[copy-wasm] public/openscad.wasm already up to date.');
  process.exit(0);
}

copyFileSync(source, target);
console.log(`[copy-wasm] copied openscad.wasm (${(statSync(target).size / 1024 / 1024).toFixed(1)} MB).`);
