import { unzipSync } from 'fflate';

export const LIBRARY_NAMES = ['BOSL2', 'BOSL', 'MCAD', 'AERO'] as const;

/** Libraries referenced by include<>/use<> lines in the source. */
export function referencedLibraries(code: string): string[] {
  const found = new Set<string>();
  for (const match of code.matchAll(/\b(?:include|use)\s*<\s*([^/>]+)\//g)) {
    if ((LIBRARY_NAMES as readonly string[]).includes(match[1])) found.add(match[1]);
  }
  return [...found];
}

/** Writes a GitHub-style library zip ("Name-master/...") to /Name in the WASM filesystem. */
export function mountLibrary(
  fs: { mkdir(path: string): void; writeFile(path: string, data: Uint8Array): void },
  name: string,
  zip: Uint8Array,
): void {
  const made = new Set<string>();
  const mkdir = (path: string) => {
    if (made.has(path)) return;
    made.add(path);
    try {
      fs.mkdir(path);
    } catch {
      /* already exists */
    }
  };

  mkdir(`/${name}`);
  const files = unzipSync(zip, { filter: (file) => file.name.endsWith('.scad') });
  for (const [entry, data] of Object.entries(files)) {
    const parts = entry.split('/').slice(1);
    if (parts.length === 0 || parts.includes('..')) continue;
    for (let i = 1; i < parts.length; i += 1) mkdir(`/${name}/${parts.slice(0, i).join('/')}`);
    fs.writeFile(`/${name}/${parts.join('/')}`, data);
  }
}
