/// <reference lib="webworker" />

import createOpenSCAD from '@lofcz/openscad-wasm';
import type { CompileRequest, CompileResponse } from '../types';
import { mountLibrary, referencedLibraries } from '../lib/mountLibraries';
import { describeFailure } from '../lib/compile-error';

const post = (message: CompileResponse, transfer: Transferable[] = []): void => {
  (self as unknown as { postMessage: (msg: CompileResponse, transfer?: Transferable[]) => void }).postMessage(
    message,
    transfer,
  );
};

let engineModule: Promise<WebAssembly.Module> | null = null;

async function loadEngine(): Promise<WebAssembly.Module> {
  if (!engineModule) {
    engineModule = (async () => {
      const response = await fetch(`${import.meta.env.BASE_URL}openscad.wasm`);
      if (!response.ok) {
        throw new Error(
          `Could not load the OpenSCAD engine (HTTP ${response.status}). Run "npm run postinstall" to copy openscad.wasm into public/.`,
        );
      }
      const buffer = await response.arrayBuffer();
      return WebAssembly.compile(buffer);
    })().catch((error: unknown) => {
      engineModule = null;
      throw error;
    });
  }
  return engineModule;
}

/**
 * DXF export only accepts a 2D top-level object, so a 3D model is wrapped in a
 * module and projected. `use`/`include` directives stay at file scope.
 */
function wrapForProjection(code: string): string {
  const externals: string[] = [];
  const body: string[] = [];
  for (const line of code.split('\n')) {
    if (/^\s*(use|include)\s*</.test(line)) externals.push(line.trim());
    else body.push(line);
  }
  return [
    externals.join('\n'),
    'module __modelforge_projection_root() {',
    body.join('\n'),
    '}',
    'projection() __modelforge_projection_root();',
    '',
  ].join('\n');
}

const NOISE = [
  /^Could not initialize localization/i,
  /Geometry cache/i,
  /Geometries in cache/i,
  /Total rendering time/i,
  /CGAL cache/i,
  /CGAL Polyhedrons/i,
  /^Compiling design/i,
  /^Rendering design/i,
  /^Normalized tree/i,
  /^Rendering Polygon Mesh/i,
  /^Geometries in cache/i,
  /^$/,
];

function cleanLogs(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    for (const line of entry.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || seen.has(trimmed) || NOISE.some((pattern) => pattern.test(trimmed))) continue;
      seen.add(trimmed);
      out.push(trimmed.slice(0, 400));
      if (out.length >= 40) return out;
    }
  }
  return out;
}

function triangleCount(stl: Uint8Array): number {
  if (stl.byteLength < 84) return 0;
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const declared = view.getUint32(80, true);
  const fits = (stl.byteLength - 84) % 50 === 0 && 84 + declared * 50 === stl.byteLength;
  return fits ? declared : Math.max(0, Math.floor((stl.byteLength - 84) / 50));
}

/**
 * Write mesh files to the OpenSCAD filesystem before compilation.
 */
async function writeMeshFiles(instance: any, meshFiles: Map<string, Uint8Array>): Promise<void> {
  for (const [filename, content] of meshFiles) {
    instance.FS.writeFile(filename, content);
  }
}

const libraryZips = new Map<string, Promise<Uint8Array>>();

function loadLibrary(name: string): Promise<Uint8Array> {
  let zip = libraryZips.get(name);
  if (!zip) {
    zip = fetch(`${import.meta.env.BASE_URL}libraries/${name}.zip`).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load the ${name} library (HTTP ${response.status}).`);
      return new Uint8Array(await response.arrayBuffer());
    });
    zip.catch(() => libraryZips.delete(name));
    libraryZips.set(name, zip);
  }
  return zip;
}

async function compile(request: CompileRequest): Promise<void> {
  const startedAt = performance.now();
  const logBuffer: string[] = [];
  const isDxf = request.format === 'dxf';
  const isOff = request.format === 'off';
  const source = isDxf ? wrapForProjection(request.code) : request.code;
  const outputPath = isDxf ? '/out.dxf' : isOff ? '/out.off' : '/out.stl';

  try {
    const module = await loadEngine();
    const instance = await createOpenSCAD({
      noInitialRun: true,
      print: (text: string) => logBuffer.push(String(text)),
      printErr: (text: string) => logBuffer.push(String(text)),
      instantiateWasm(
        imports: WebAssembly.Imports,
        done: (instance: WebAssembly.Instance) => void,
      ) {
        void WebAssembly.instantiate(module, imports).then((result) => done(result));
        return {};
      },
    });

    // Write mesh files if provided
    if (request.meshFiles && request.meshFiles.size > 0) {
      await writeMeshFiles(instance, request.meshFiles);
    }

    for (const name of referencedLibraries(request.code)) {
      mountLibrary(instance.FS, name, await loadLibrary(name));
    }

    instance.FS.writeFile('/input.scad', source);

    let args: string[];
    if (isDxf) {
      args = ['/input.scad', '-o', outputPath];
    } else if (isOff) {
      // OFF export for colored meshes
      args = ['/input.scad', '-o', outputPath];
    } else {
      args = ['/input.scad', '--backend', 'Manifold', '--export-format', 'binstl', '-o', outputPath];
    }

    let exitCode = 0;
    try {
      exitCode = instance.callMain([...args]);
    } catch (error) {
      exitCode = -1;
      logBuffer.push(String(error));
    }

    const logs = cleanLogs(logBuffer);

    let output: Uint8Array | null = null;
    try {
      output = instance.FS.readFile(outputPath) as Uint8Array;
    } catch {
      output = null;
    }

    if (exitCode !== 0 || !output || output.byteLength === 0) {
      post({
        id: request.id,
        ok: false,
        format: request.format,
        error: describeFailure(logs, exitCode),
        logs,
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }

    const bytes = output.slice();
    post(
      {
        id: request.id,
        ok: true,
        format: request.format,
        output: bytes,
        durationMs: Math.round(performance.now() - startedAt),
        triangleCount: isDxf || isOff ? 0 : triangleCount(bytes),
        logs,
      },
      [bytes.buffer as ArrayBuffer],
    );
  } catch (error) {
    post({
      id: request.id,
      ok: false,
      format: request.format,
      error: error instanceof Error ? error.message : 'The CAD engine failed to start.',
      logs: cleanLogs(logBuffer),
      durationMs: Math.round(performance.now() - startedAt),
    });
  }
}

self.addEventListener('message', (event: MessageEvent<CompileRequest>) => {
  const data = event.data;
  if (!data || typeof data.id !== 'number') return;
  void compile(data);
});