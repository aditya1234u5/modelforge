import type { CadParameter } from '../types';

const ASSIGNMENT =
  /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?(?:\d+\.?\d*|\.\d+))\s*;\s*(?:(?:\/\/|\/\*)\s*(.*?)(?:\*\/)?)?\s*$/;

const HINT = /\[\s*(-?[\d.]+)\s*(?::\s*(-?[\d.]+)\s*)?(?::\s*(-?[\d.]+)\s*)?\]/;

const SKIP = new Set(['eps', 'epsilon', 'tolerance']);

function humanize(name: string): string {
  return name
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function unitFor(name: string, comment: string): string {
  const haystack = `${name} ${comment}`.toLowerCase();
  if (/(angle|degrees?|tilt|deg\b)/.test(haystack)) return '°';
  if (/(teeth|count|number|segments|sides|steps|quantity|holes\b|divisions)/.test(haystack)) return '';
  if (/(thickness|wall|radius|diameter|width|height|length|depth|size|offset|gap|pitch|chamfer|fillet|bore)/.test(haystack)) {
    return 'mm';
  }
  return '';
}

function clampStep(value: number): number {
  if (Number.isInteger(value)) return 1;
  if (Math.abs(value) >= 10) return 0.5;
  if (Math.abs(value) >= 1) return 0.1;
  return 0.01;
}

function niceRange(value: number): { min: number; max: number } {
  if (value === 0) return { min: -10, max: 10 };
  if (value > 0) return { min: 0, max: Number((value * 2).toFixed(4)) };
  return { min: Number((value * 2).toFixed(4)), max: 0 };
}

/** Net brace depth change of a line, ignoring braces in strings and comments. */
function braceDelta(line: string): number {
  let delta = 0;
  let inString = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (inString) {
      if (char === '\\') index += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '/' && line[index + 1] === '/') break;
    if (char === '{') delta += 1;
    else if (char === '}') delta -= 1;
  }
  return delta;
}

/**
 * Extracts top-level numeric assignments from OpenSCAD source.
 * Deterministic: no model call is needed when a slider moves.
 * Supports the OpenSCAD customizer hint syntax `// [min:max:step]`.
 */
export function extractParameters(code: string): CadParameter[] {
  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  const params: CadParameter[] = [];
  let inBlockComment = false;
  let depth = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*') && !trimmed.includes('*/')) {
      inBlockComment = true;
      continue;
    }
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) {
      depth += braceDelta(trimmed);
      continue;
    }

    // Parameters must live at file scope, not inside a module or a block.
    if (depth !== 0) {
      depth += braceDelta(trimmed);
      continue;
    }

    depth += braceDelta(trimmed);
    if (trimmed.startsWith('$')) continue;

    const match = ASSIGNMENT.exec(trimmed);
    if (!match) continue;

    const [, name, rawValue, rawComment] = match;
    if (SKIP.has(name)) continue;

    const value = Number(rawValue);
    if (!Number.isFinite(value)) continue;

    const comment = (rawComment ?? '').replace(HINT, '').trim();
    const hint = HINT.exec(rawComment ?? '');

    let min: number;
    let max: number;
    let step: number;

    if (hint) {
      const a = Number(hint[1]);
      const b = Number(hint[2]);
      const c = Number(hint[3]);
      if (Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c)) {
        min = a;
        step = b;
        max = c;
      } else {
        min = a;
        max = Number.isFinite(b) ? b : a + Math.abs(a);
        step = clampStep(value);
      }
      if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
        const range = niceRange(value);
        min = range.min;
        max = range.max;
        step = clampStep(value);
      }
      if (!Number.isFinite(step) || step <= 0) step = clampStep(value);
    } else {
      const range = niceRange(value);
      min = range.min;
      max = range.max;
      step = clampStep(value);
    }

    if (params.some((p) => p.name === name)) continue;

    params.push({
      name,
      label: comment ? humanize(comment).slice(0, 42) : humanize(name),
      value,
      min,
      max,
      step,
      unit: unitFor(name, comment),
      lineIndex: i,
      comment: comment || undefined,
      hasHint: Boolean(hint),
    });

    if (params.length >= 32) break;
  }

  return params;
}

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(4)));
}

/**
 * Rewrites a single parameter assignment in place, preserving formatting,
 * comments and everything else in the document.
 */
export function updateParameter(code: string, parameter: CadParameter, nextValue: number): string {
  const lines = code.split('\n');
  const line = lines[parameter.lineIndex];
  if (line === undefined) return code;

  const match = ASSIGNMENT.exec(line.trim());
  if (!match || match[1] !== parameter.name) {
    // line drifted (user edited code) — find the assignment by name instead
    const fallback = lines.findIndex((l) => ASSIGNMENT.exec(l.trim())?.[1] === parameter.name);
    if (fallback === -1) return code;
    const fallbackMatch = ASSIGNMENT.exec(lines[fallback].trim());
    if (!fallbackMatch) return code;
    const start = lines[fallback].indexOf(fallbackMatch[2]);
    lines[fallback] =
      lines[fallback].slice(0, start) +
      formatNumber(nextValue) +
      lines[fallback].slice(start + fallbackMatch[2].length);
    return lines.join('\n');
  }

  const start = line.indexOf(match[2]);
  lines[parameter.lineIndex] = line.slice(0, start) + formatNumber(nextValue) + line.slice(start + match[2].length);
  return lines.join('\n');
}

/** Returns true when the code contains at least one parametric assignment. */
export function hasParameters(code: string): boolean {
  return extractParameters(code).length > 0;
}
