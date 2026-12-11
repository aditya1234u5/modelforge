/** OpenSCAD library definitions for inclusion in the WASM filesystem. */

export interface OpenSCADLibrary {
  name: string;
  description: string;
  url: string;
  /** Optional: specific path within the zip where the library root is */
  rootPath?: string;
}

export const libraries: OpenSCADLibrary[] = [
  {
    // https://github.com/openscad/MCAD
    name: 'MCAD',
    description: 'A library for OpenSCAD that includes a number of utilities.',
    url: `${import.meta.env.BASE_URL}libraries/MCAD.zip`,
  },
  {
    // https://github.com/BelfrySCAD/BOSL2/
    name: 'BOSL2',
    description: 'A library for OpenSCAD that includes a number of utilities.',
    url: `${import.meta.env.BASE_URL}libraries/BOSL2.zip`,
  },
  {
    // https://github.com/revarbat/BOSL
    name: 'BOSL',
    description: 'A library for OpenSCAD that includes a number of utilities.',
    url: `${import.meta.env.BASE_URL}libraries/BOSL.zip`,
  },
];

/**
 * Extracts library import statements from OpenSCAD code.
 * Returns the library names that are referenced via use/include.
 */
export function extractLibraryImports(code: string): string[] {
  const importRegex = /^\s*(use|include)\s*<([^>]+)>/gim;
  const imports: string[] = [];
  let match;
  while ((match = importRegex.exec(code)) !== null) {
    const path = match[2].trim();
    // Extract library name from path like "MCAD/boxes.scad" or "BOSL2/std.scad"
    const libName = path.split('/')[0];
    if (libraries.some(l => l.name === libName)) {
      imports.push(libName);
    }
  }
  return [...new Set(imports)];
}

/**
 * Returns the list of library names that should be preloaded based on code analysis.
 */
export function getRequiredLibraries(code: string): string[] {
  return extractLibraryImports(code);
}

/**
 * Extract import() filenames from OpenSCAD code.
 * Used for loading mesh files (STL, OBJ, etc.) referenced via import().
 */
export function extractImportFilenames(code: string): string[] {
  const importRegex = /import\s*\(\s*"([^"]+)"\s*\)/g;
  const filenames: string[] = [];
  let match;
  while ((match = importRegex.exec(code)) !== null) {
    filenames.push(match[1]);
  }
  return filenames;
}