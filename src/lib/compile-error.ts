/**
 * Turns OpenSCAD's log output into one actionable sentence.
 *
 * The engine is often terse: a 2D-only design exits with code 1 and prints
 * `Current top level object is empty.` with no ERROR line, so matching only
 * `ERROR:` would leave the UI with a useless "exited with code 1".
 */
export function describeFailure(logs: string[], exitCode: number): string {
  const errorLine =
    logs.find((line) => /^ERROR:/i.test(line)) ??
    logs.find((line) => /can't parse|could not|unknown module|not a 2d object|no top level|assertion/i.test(line));

  if (errorLine) return errorLine.replace(/^ERROR:\s*/i, '').slice(0, 600);

  // A 2D-only design (bare polygon/circle, or a hull/rotate of 2D shapes) has
  // nothing to export: OpenSCAD drops it and exits 1 with a vague message.
  if (logs.some((line) => /top level object is (?:empty|not a 3d object)|not a 3d object/i.test(line))) {
    return 'The model produced no 3D geometry. Every 2D shape (polygon, circle, square, or a hull of 2D shapes) must be extruded with linear_extrude() or rotate_extrude() before it can be exported.';
  }

  if (exitCode !== 0) {
    const detail = logs.filter((line) => !/^WARNING:/i.test(line)).at(-1);
    return detail
      ? `OpenSCAD exited with code ${exitCode}: ${detail.slice(0, 400)}`
      : `OpenSCAD exited with code ${exitCode}.`;
  }
  return 'The model did not produce any geometry.';
}
