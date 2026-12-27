// Runs 10 fixed prompts through the configured model and compiles each result.
// Usage: npm run eval   (needs AI_API_KEY in .env; makes 10 API calls)
import { readFileSync } from 'node:fs';
import createOpenSCAD from '@lofcz/openscad-wasm';
import { generateFromPrompt } from '../server/lib/ai';
import { mountLibrary, referencedLibraries } from '../src/lib/mountLibraries';

const PROMPTS = [
  'L bracket 60x40 mm, 4 mm thick, two M4 holes on each leg',
  'spur gear with 24 teeth, 8 mm thick, 5 mm bore',
  'jar 60 mm wide and 70 mm tall with a screw-on lid',
  'M10 hex bolt 40 mm long with real threads',
  'electronics box 100x60x30 mm with four screw posts and a lid',
  'phone stand tilted 65 degrees',
  'mug with a handle, 85 mm wide',
  'hexagonal vase 150 mm tall with a 2 mm wall',
  'wall hook with two countersunk screw holes',
  'cable clip for a 6 mm cable',
];

const wasm = await WebAssembly.compile(
  readFileSync(new URL('../node_modules/@lofcz/openscad-wasm/openscad.wasm', import.meta.url)),
);

async function compiles(code: string): Promise<boolean> {
  const instance: any = await createOpenSCAD({
    noInitialRun: true,
    print: () => {},
    printErr: () => {},
    instantiateWasm(imports: WebAssembly.Imports, done: (i: WebAssembly.Instance) => void) {
      void WebAssembly.instantiate(wasm, imports).then(done);
      return {};
    },
  });
  for (const name of referencedLibraries(code)) {
    mountLibrary(instance.FS, name, readFileSync(new URL(`../public/libraries/${name}.zip`, import.meta.url)));
  }
  instance.FS.writeFile('/input.scad', code);
  try {
    return instance.callMain(['/input.scad', '--backend', 'Manifold', '-o', '/out.stl']) === 0;
  } catch {
    return false;
  }
}

let passed = 0;
for (const prompt of PROMPTS) {
  let outcome: string;
  try {
    const ok = await compiles((await generateFromPrompt(prompt)).code);
    if (ok) passed += 1;
    outcome = ok ? 'PASS' : 'FAIL';
  } catch (error) {
    outcome = `ERROR ${error instanceof Error ? error.message : error}`;
  }
  console.log(`${outcome}  ${prompt}`);
}
console.log(`\n${passed}/${PROMPTS.length} compiled on the first try.`);
