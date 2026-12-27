// Verifies the OpenSCAD WASM engine used by the app's browser worker.
// Run with: node scripts/verify-openscad.mjs
// Mirrors src/workers/openscad.worker.ts: one instance per compile, compiled
// module cached, 2D projection wrapper for DXF, log capture for errors.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import createOpenSCAD from '@lofcz/openscad-wasm';

const wasmBinary = readFileSync(
  fileURLToPath(new URL('../node_modules/@lofcz/openscad-wasm/openscad.wasm', import.meta.url)),
);
const compiled = await WebAssembly.compile(wasmBinary);

async function compile(code, format) {
  const logs = [];
  const t0 = performance.now();
  const instance = await createOpenSCAD({
    noInitialRun: true,
    print: (s) => logs.push(String(s)),
    printErr: (s) => logs.push(String(s)),
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(compiled, imports).then((inst) => done(inst));
      return {};
    },
  });
  const t1 = performance.now();
  instance.FS.writeFile('/input.scad', code);
  const args = format === '3mf'
    ? ['/input.scad', '--backend', 'Manifold', '-o', `/out.${format}`]
    : ['/input.scad', '--backend', 'Manifold', '--export-format', format === 'dxf' ? 'binstl' : 'binstl', '-o', '/out.stl'];
  let exit = 0;
  try {
    exit = instance.callMain(format === 'dxf' ? ['/input.scad', '-o', '/out.dxf'] : [...args]);
  } catch (err) {
    exit = -1;
    logs.push(String(err));
  }
  const t2 = performance.now();
  let out = new Uint8Array(0);
  const path = format === 'dxf' ? '/out.dxf' : '/out.stl';
  try {
    out = instance.FS.readFile(path);
  } catch { /* no output produced */ }
  return { exit, out, logs, initMs: Math.round(t1 - t0), runMs: Math.round(t2 - t1) };
}

const NOISE = /localization|Geometry cache|Geometries in cache|rendering time|CGAL cache|CGAL Polyhedrons/i;

const model = `
diameter = 80;
height = 100;
wall_thickness = 3;
$fn = 64;
difference() {
  cylinder(d = diameter, h = height, center = true);
  translate([0, 0, wall_thickness])
    cylinder(d = diameter - 2 * wall_thickness, h = height, center = true);
}
`;

let fail = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fail++;
};

let r = await compile(model, 'stl');
check('STL compile', r.exit === 0 && r.out.length > 1000, `${r.out.length} bytes, init ${r.initMs}ms, run ${r.runMs}ms`);

// Second compile on a brand new instance (worker recreates per run)
r = await compile(model.replace('wall_thickness = 3', 'wall_thickness = 6'), 'stl');
check('STL compile #2 (fresh instance)', r.exit === 0 && r.out.length > 1000, `${r.out.length} bytes, run ${r.runMs}ms`);

// Parameter change must change geometry
const small = await compile(model.replace('diameter = 80', 'diameter = 30').replace('height = 100', 'height = 20'), 'stl');
check('Parametric change alters mesh', small.out.length > 0 && !Buffer.from(small.out).equals(Buffer.from(r.out)), `${small.out.length} vs ${r.out.length} bytes`);

// DXF needs a 2D top-level object
r = await compile('circle(d=40);', 'dxf');
const dxfText = new TextDecoder().decode(r.out);
check('DXF 2D export', r.exit === 0 && dxfText.includes('SECTION'), `${r.out.length} bytes`);

// Projection wrapper converts a 3D model to a 2D drawing
const wrapped = 'module __mf_root() {\n' + model + '\n}\nprojection() __mf_root();\n';
r = await compile(wrapped, 'dxf');
const wrappedText = new TextDecoder().decode(r.out);
check('DXF projection of 3D model', r.exit === 0 && wrappedText.includes('SECTION'), `${r.out.length} bytes, entities=${(wrappedText.match(/LWPOLYLINE/g) || []).length}`);
if (r.exit !== 0) console.log('    logs:', r.logs.filter((l) => !NOISE.test(l)).slice(0, 6));

// Errors must be reported, with a message
r = await compile('cube(10)\nthis is not valid', 'stl');
const errText = r.logs.join('\n');
check('Syntax error detected', r.exit !== 0, `exit=${r.exit}`);
check('Syntax error message captured', /error|unknown|syntax|parse/i.test(errText), JSON.stringify(r.logs.filter((l) => !NOISE.test(l)).slice(-2)));

// A model referencing an undefined module should fail too
r = await compile('nonexistent_module();', 'stl');
check('Unknown module detected', r.exit !== 0, `exit=${r.exit}`);

console.log(fail === 0 ? '\nAll OpenSCAD engine checks passed.' : `\n${fail} check(s) failed.`);
process.exit(fail === 0 ? 0 : 1);
