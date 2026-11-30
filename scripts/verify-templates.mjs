// Compiles every bundled template with the real OpenSCAD WASM engine.
// Run with: node scripts/verify-templates.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import createOpenSCAD from '@lofcz/openscad-wasm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const templatesDir = join(root, 'src/templates');
const wasmBinary = readFileSync(join(root, 'node_modules/@lofcz/openscad-wasm/openscad.wasm'));
const compiled = await WebAssembly.compile(wasmBinary);

async function compile(code) {
  const logs = [];
  const instance = await createOpenSCAD({
    noInitialRun: true,
    print: (s) => logs.push(String(s)),
    printErr: (s) => logs.push(String(s)),
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(compiled, imports).then((inst) => done(inst));
      return {};
    },
  });
  instance.FS.writeFile('/input.scad', code);
  let exit = 0;
  const t0 = performance.now();
  try {
    exit = instance.callMain(['/input.scad', '--backend', 'Manifold', '--export-format', 'binstl', '-o', '/out.stl']);
  } catch (err) {
    exit = -1;
    logs.push(String(err));
  }
  const ms = Math.round(performance.now() - t0);
  let bytes = 0;
  try {
    bytes = instance.FS.readFile('/out.stl').byteLength;
  } catch { /* nothing produced */ }
  return { exit, bytes, ms, logs };
}

const noise = /localization|Geometry cache|Geometries in cache|rendering time|CGAL/i;
const files = readdirSync(templatesDir).filter((f) => f.endsWith('.scad')).sort();
let failed = 0;

for (const file of files) {
  const code = readFileSync(join(templatesDir, file), 'utf8');
  const params = (code.match(/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*-?\d/gm) || []).length;
  const result = await compile(code);
  const ok = result.exit === 0 && result.bytes > 500;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${file.padEnd(24)} ${String(result.bytes).padStart(7)} bytes  ${String(result.ms).padStart(4)}ms  params=${params}`);
  if (!ok) {
    failed++;
    console.log('      logs:', result.logs.filter((l) => !noise.test(l)).slice(-6));
  }
}

console.log(failed === 0 ? `\nAll ${files.length} templates compiled.` : `\n${failed} template(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
