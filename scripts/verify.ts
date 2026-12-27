/**
 * Deterministic checks for the parts of ModelForge that do not need a network.
 * Run with: npm run verify   (or: npx tsx scripts/verify.ts)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractParameters, hasParameters, updateParameter } from '../src/lib/parameters';
import { buildGenerateMessages, buildImageMessages } from '../server/lib/prompts';
import { isValidImageDataUrl, sanitizeScad } from '../server/lib/validate';
import { normalizeGenerated } from '../server/lib/ai';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
let checks = 0;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function test(name: string, fn: () => void): void {
  checks += 1;
  try {
    fn();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

function expectThrows(fn: () => unknown, pattern?: RegExp): void {
  try {
    fn();
  } catch (error) {
    if (pattern && !pattern.test(error instanceof Error ? error.message : String(error))) {
      throw new Error(`threw the wrong error: ${String(error)}`);
    }
    return;
  }
  throw new Error('expected a failure but none was thrown');
}

const sample = `// Container
diameter = 80;   // Outer diameter [40:1:160]
height = 100;    // Height [40:1:220]
wall = 3;        // Wall [1.2:0.2:8]
$fn = 96;

difference() {
  cylinder(d = diameter, h = height);
  cylinder(d = diameter - 2 * wall, h = height);
}
`;

test('extracts top-level numeric parameters', () => {
  const params = extractParameters(sample);
  assert(params.length === 3, `expected 3 parameters, got ${params.length}`);
  assert(
    params.map((param) => param.name).join(',') === 'diameter,height,wall',
    'parameter order or names are wrong',
  );
  assert(params[0].value === 80, 'diameter value is wrong');
  assert(params[0].min === 40 && params[0].max === 160 && params[0].step === 1, 'customizer hint was not parsed');
  assert(params[0].label === 'Outer Diameter', `unexpected label: ${params[0].label}`);
  assert(params[0].unit === 'mm', 'diameter should be millimetres');
});

test('ignores $globals, comments and assignments inside braces', () => {
  const code = `$fn = 64;\n// width = 5;\nmodule part() {\n  inner = 12;\n  cube(inner);\n}\nwidth = 22; // Width [5:1:50]\npart();\n`;
  const params = extractParameters(code);
  assert(params.length === 1 && params[0].name === 'width', `unexpected parameters: ${JSON.stringify(params.map((p) => p.name))}`);
});

test('updateParameter rewrites one literal and keeps the comment', () => {
  const params = extractParameters(sample);
  const next = updateParameter(sample, params[0], 120);
  assert(next.includes('diameter = 120;   // Outer diameter [40:1:160]'), 'assignment was not rewritten correctly');
  assert(next.includes('height = 100;'), 'another parameter was modified');
  assert(sample.includes('diameter = 80;'), 'the input source was mutated');
});

test('updateParameter falls back to a name lookup when lines shift', () => {
  const params = extractParameters(sample);
  const shifted = `// added a line\n\n${sample}`;
  const next = updateParameter(shifted, params[1], 150);
  assert(next.includes('height = 150;'), 'fallback rewrite failed');
});

test('detects models with no parameters', () => {
  assert(hasParameters('cube([1,2,3]);') === false, 'plain geometry should have no parameters');
});

test('every bundled template exposes usable parameters', () => {
  const dir = join(root, 'src/templates');
  const files = readdirSync(dir).filter((file) => file.endsWith('.scad'));
  assert(files.length >= 6, 'expected the bundled template set');
  for (const file of files) {
    const code = readFileSync(join(dir, file), 'utf8');
    const params = extractParameters(code);
    assert(params.length >= 5, `${file}: only ${params.length} parameters`);
    for (const param of params) {
      assert(param.min < param.max, `${file}.${param.name}: min ${param.min} >= max ${param.max}`);
      assert(param.step > 0, `${file}.${param.name}: step must be positive`);
      assert(
        param.value >= param.min && param.value <= param.max,
        `${file}.${param.name}: default ${param.value} outside [${param.min}, ${param.max}]`,
      );
    }
  }
});

test('sanitizeScad accepts a real model and strips markdown fences', () => {
  const { code } = sanitizeScad('```scad\ncube(10);\n```');
  assert(code === 'cube(10);', `unexpected sanitized code: ${code}`);
});

test('sanitizeScad rejects file access and external libraries', () => {
  expectThrows(() => sanitizeScad('import("x.stl");'), /rejected/);
  expectThrows(() => sanitizeScad('use <other/gears.scad>\ngear();'), /rejected/);
  expectThrows(() => sanitizeScad('include <BOSL2/../secret.scad>\ncube(1);'), /rejected/);
  sanitizeScad('include <BOSL2/std.scad>\ncuboid(10);');
  expectThrows(() => sanitizeScad('surface(file="a.png");'), /rejected/);
  expectThrows(() => sanitizeScad('   '), /empty/i);
  expectThrows(() => sanitizeScad('just text'), /geometry/);
});

test('generate prompt carries the rules and the request', () => {
  const { system, user } = buildGenerateMessages('a 20 mm cube');
  assert(system.includes('OpenSCAD') && system.includes('JSON'), 'system prompt is missing rules');
  assert(user.includes('a 20 mm cube'), 'user prompt is missing the request');
  assert(!user.includes('CURRENT OPENSCAD SOURCE'), 'new generation should not include source');
});

test('edit prompt includes the current source', () => {
  const { user } = buildGenerateMessages('make it taller', 'cube(10);');
  assert(user.includes('CURRENT OPENSCAD SOURCE') && user.includes('cube(10);'), 'edit prompt lost the source');
});

test('image prompt sends an image part', () => {
  const { user } = buildImageMessages('data:image/png;base64,AAAA', 'a bracket');
  assert(Array.isArray(user), 'image message content should be an array');
  const parts = user as Array<{ type: string }>;
  assert(parts.some((part) => part.type === 'image_url'), 'missing image_url part');
  assert(parts.some((part) => part.type === 'text'), 'missing text part');
});

test('image data URLs are validated', () => {
  assert(isValidImageDataUrl('data:image/png;base64,AAAA'), 'valid PNG data URL rejected');
  assert(!isValidImageDataUrl('https://example.com/a.png'), 'remote URL should be rejected');
  assert(!isValidImageDataUrl('data:text/html;base64,AAAA'), 'HTML data URL should be rejected');
});

test('AI results are normalized and sanitized', () => {
  const result = normalizeGenerated({
    name: '  Test bracket ',
    summary: 'A bracket.',
    code: 'cube([10, 20, 30]);',
    notes: ['Assumes 3 mm wall', 42],
  });
  assert(result.name === 'Test bracket', 'name was not trimmed');
  assert(result.code.includes('cube'), 'code was lost');
  assert(result.notes.length === 1, 'non-string notes should be dropped');
});

test('AI results without code or with an error are rejected', () => {
  expectThrows(() => normalizeGenerated({ error: 'not a solid object' }), /not be built/i);
  expectThrows(() => normalizeGenerated({ name: 'x' }), /did not include/i);
  expectThrows(() => normalizeGenerated('nope'), /not a JSON object/i);
});

console.log(failures === 0 ? `\nAll ${checks} checks passed.` : `\n${failures} of ${checks} checks failed.`);
process.exit(failures === 0 ? 0 : 1);
