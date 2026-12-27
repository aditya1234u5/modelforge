/** Request validation and OpenSCAD source sanitization. */

export class ValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function requireString(value: unknown, field: string, opts: { min?: number; max?: number } = {}): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a string.`);
  const trimmed = value.trim();
  const min = opts.min ?? 0;
  const max = opts.max ?? 20_000;
  if (trimmed.length < min) throw new ValidationError(`${field} must be at least ${min} characters.`);
  if (value.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`);
  return trimmed;
}

export function optionalString(value: unknown, field: string, max = 200): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a string.`);
  if (value.length > max) throw new ValidationError(`${field} is too long.`);
  return value;
}

export function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${field} must be a valid number.`);
  }
  return value;
}

export function optionalNumber(value: unknown, field: string, max?: number): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${field} must be a valid number.`);
  }
  if (max !== undefined && value > max) {
    throw new ValidationError(`${field} must be at most ${max}.`);
  }
  return value;
}

const MAX_CODE_LENGTH = 60_000;

/** Features that could read files, stall the browser or escape the sandbox. */
const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bimport\s*\(/i, reason: 'import() is not allowed' },
  { pattern: /\bsurface\s*\(/i, reason: 'surface() is not allowed' },
  {
    // Only the bundled libraries, with no parent-directory segments.
    pattern: /\b(?:use|include)\s*<(?!\s*(?:BOSL2|BOSL|MCAD|AERO)\/(?![^>]*\.\.)[A-Za-z0-9_./-]+\.scad\s*>)/i,
    reason: 'only the bundled AERO, BOSL2, BOSL and MCAD libraries are available',
  },
  { pattern: /\bdxf_linear_extrude\s*\(/i, reason: 'file-backed extrusion is not allowed' },
  { pattern: /\broof\s*\(/i, reason: 'roof() is not available in this build' },
];

export interface CodeCheck {
  code: string;
  warnings: string[];
}

/**
 * Validates generated OpenSCAD before it reaches the browser compiler.
 * The WASM sandbox is already isolated from the network and the host, but we
 * still reject file access and keep models bounded so the UI cannot be stalled.
 */
export function sanitizeScad(input: string): CodeCheck {
  if (typeof input !== 'string') throw new ValidationError('code must be a string.');
  let code = input.replace(/\r\n/g, '\n').trim();
  if (!code) throw new ValidationError('The generated model was empty.');
  if (code.length > MAX_CODE_LENGTH) throw new ValidationError('The generated model is too large.');

  if (code.startsWith('```')) code = stripFences(code);

  for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
    if (pattern.test(code)) throw new ValidationError(`Generated code rejected: ${reason}.`);
  }

  if (!/[a-z_]+\s*\(/i.test(code)) {
    throw new ValidationError('Generated code does not contain any OpenSCAD geometry.');
  }

  const warnings: string[] = [];
  if (/\$fn\s*=\s*(?:[4-9]\d{2}|\d{4,})\s*;/.test(code)) {
    warnings.push('Very high $fn detected — rendering may be slow.');
  }
  if ((code.match(/\bminkowski\s*\(/g) ?? []).length > 2) {
    warnings.push('Multiple minkowski() operations can be slow.');
  }

  return { code, warnings };
}

export function stripFences(input: string): string {
  return input
    .replace(/^```[a-zA-Z]*\s*\n?/, '')
    .replace(/```\s*$/, '')
    .trim();
}

export function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(value)) return false;
  return value.length <= 9_000_000;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
