import { useCallback, useRef, useState } from 'react';
import type { CompileFormat, CompileResponse } from '@/types';

interface Pending {
  resolve: (response: CompileResponse) => void;
  reject: (error: Error) => void;
  timer: number;
}

const COMPILE_TIMEOUT_MS = 45_000;

let worker: Worker | null = null;
let sequence = 0;
const pending = new Map<number, Pending>();

function failAll(error: Error): void {
  for (const [, entry] of pending) {
    window.clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

function handleMessage(event: MessageEvent<CompileResponse>): void {
  const response = event.data;
  const entry = pending.get(response.id);
  if (!entry) return;
  window.clearTimeout(entry.timer);
  pending.delete(response.id);
  entry.resolve(response);
}

function disposeWorker(reason: Error): void {
  worker?.terminate();
  worker = null;
  failAll(reason);
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL('../workers/openscad.worker.ts', import.meta.url), {
    type: 'module',
    name: 'modelforge-openscad',
  });
  created.addEventListener('message', handleMessage);
  created.addEventListener('error', (event) => {
    disposeWorker(new Error(event.message || 'The CAD engine crashed.'));
  });
  worker = created;
  return created;
}

/** Runs one compile in the worker. Rejects only on transport/timeout failures. */
export function compileScad(
  code: string,
  format: CompileFormat,
  meshFiles?: Map<string, Uint8Array>
): Promise<CompileResponse> {
  const active = ensureWorker();
  const id = ++sequence;

  return new Promise<CompileResponse>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      disposeWorker(new Error('Compilation timed out — the model may be too complex.'));
    }, COMPILE_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });

    try {
      active.postMessage({ id, code, format, meshFiles });
    } catch (error) {
      window.clearTimeout(timer);
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Could not send the model to the compiler.'));
    }
  });
}

export interface Geometry {
  bytes: Uint8Array;
  version: number;
}

export interface ColoredGeometry {
  offText: string;
  version: number;
}

export interface CompilerState {
  status: 'idle' | 'compiling' | 'ready' | 'error';
  error: string | null;
  logs: string[];
  metrics: { triangles: number; bytes: number; durationMs: number } | null;
  geometry: Geometry | null;
  coloredGeometry: ColoredGeometry | null;
}

const INITIAL: CompilerState = {
  status: 'idle',
  error: null,
  logs: [],
  metrics: null,
  geometry: null,
  coloredGeometry: null,
};

export function useCadCompiler() {
  const [state, setState] = useState<CompilerState>(INITIAL);
  const versionRef = useRef(0);
  const requestRef = useRef(0);

  const compile = useCallback(
    async (
      code: string,
      format: CompileFormat = 'stl',
      options: { silent?: boolean; meshFiles?: Map<string, Uint8Array> } = {}
    ) => {
      const requestId = ++requestRef.current;
      if (!options.silent) {
        setState((current) => ({ ...current, status: 'compiling', error: null }));
      }

      try {
        const response = await compileScad(code, format, options.meshFiles);
        if (requestId !== requestRef.current && !options.silent) return response;

        if (!options.silent) {
          if (response.ok) {
            versionRef.current += 1;
            setState({
              status: 'ready',
              error: null,
              logs: response.logs,
              metrics: {
                triangles: response.triangleCount,
                bytes: response.output.byteLength,
                durationMs: response.durationMs,
              },
              geometry:
                format === 'stl'
                  ? { bytes: response.output, version: versionRef.current }
                  : null,
              coloredGeometry:
                format === 'off'
                  ? { offText: new TextDecoder().decode(response.output), version: versionRef.current }
                  : null,
            });
          } else {
            setState((current) => ({
              ...current,
              status: 'error',
              error: response.error,
              logs: response.logs,
            }));
          }
        }
        return response;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Compilation failed.';
        if (!options.silent) {
          setState((current) => ({ ...current, status: 'error', error: message, logs: [] }));
        }
        return null;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    requestRef.current += 1;
    setState(INITIAL);
  }, []);

  return { state, compile, reset };
}