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

/**
 * Calculates intuitive min and max values for a parameter based on its default value.
 * Creates ranges like: 94mm -> 0-100, 2.7 -> 0-10, 0.5 -> 0-1
 * Range is fixed based on default value to prevent runaway expansion.
 * Based on CADAM's calculateParameterRange.
 */
function calculateParameterRange(value: number): { min: number; max: number } {
  const referenceValue = Math.abs(value);

  // Handle zero or very small values
  if (referenceValue <= 0.001) {
    return { min: 0, max: 1 };
  }

  // Calculate the order of magnitude
  const magnitude = Math.floor(Math.log10(referenceValue));
  const normalizedValue = referenceValue / Math.pow(10, magnitude);

  let rangeMultiplier: number;

  // Determine appropriate range based on normalized value
  // Round up to next nice number: 1, 2, 5, or 10
  if (normalizedValue <= 1) {
    rangeMultiplier = 1;
  } else if (normalizedValue <= 2) {
    rangeMultiplier = 2;
  } else if (normalizedValue <= 5) {
    rangeMultiplier = 5;
  } else {
    rangeMultiplier = 10;
  }

  let maxValue = rangeMultiplier * Math.pow(10, magnitude);

  // Special handling for values that should round up to next nice range
  // e.g., 94 -> 100, 2.7 -> 10 (since 2.7 is closer to 10 than 5)
  if (referenceValue > maxValue * 0.5) {
    if (rangeMultiplier === 1) {
      rangeMultiplier = 2;
    } else if (rangeMultiplier === 2) {
      rangeMultiplier = 5;
    } else if (rangeMultiplier === 5) {
      rangeMultiplier = 10;
    } else {
      rangeMultiplier = 10;
      maxValue = Math.pow(10, magnitude + 1);
    }
    maxValue = rangeMultiplier * Math.pow(10, magnitude);
  }

  // Determine minimum value
  // For negative default values, use symmetric range
  // For positive default values, start from 0
  let minValue: number;
  if (value < 0) {
    minValue = -maxValue;
  } else {
    minValue = 0;
  }

  return { min: minValue, max: maxValue };
}

/**
 * Calculates an appropriate step size for a parameter based on its range.
 * Based on CADAM's calculateParameterStep.
 */
function calculateParameterStep(min: number, max: number): number {
  const range = max - min;

  // Handle very small ranges
  if (range <= 0.001) {
    return 0.001;
  }

  // Calculate step as 1% of the range, rounded to a nice number
  const rawStep = range / 100;
  const magnitude = Math.floor(Math.log10(rawStep));
  const normalizedStep = rawStep / Math.pow(10, magnitude);

  let stepMultiplier: number;
  if (normalizedStep <= 1) {
    stepMultiplier = 1;
  } else if (normalizedStep <= 2) {
    stepMultiplier = 2;
  } else if (normalizedStep <= 5) {
    stepMultiplier = 5;
  } else {
    stepMultiplier = 10;
  }

  return stepMultiplier * Math.pow(10, magnitude);
}

function clampStep(value: number): number {
  if (Number.isInteger(value)) return 1;
  if (Math.abs(value) >= 10) return 0.5;
  if (Math.abs(value) >= 1) return 0.1;
  return 0.01;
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
 * Now uses smart range calculation like CADAM.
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
        const range = calculateParameterRange(value);
        min = range.min;
        max = range.max;
        step = clampStep(value);
      }
      if (!Number.isFinite(step) || step <= 0) step = calculateParameterStep(min, max);
    } else {
      const range = calculateParameterRange(value);
      min = range.min;
      max = range.max;
      step = calculateParameterStep(min, max);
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