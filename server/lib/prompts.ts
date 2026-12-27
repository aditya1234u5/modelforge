/** Prompts that turn natural language (and images) into parametric OpenSCAD. */

export const SCAD_RULES = `
OUTPUT FORMAT — reply with a single JSON object and nothing else:
{"name": string, "summary": string, "code": string, "notes": string[]}

- "name": 2-5 word model name, no file extension.
- "summary": one or two sentences describing the geometry and key dimensions.
- "code": complete, self-contained OpenSCAD source.
- "notes": short engineering caveats or assumptions (0-4 items).

OPENSCAD RULES
1. Target OpenSCAD 2021.01+. Prefer built-in features. No import(), surface() or other file access.
1a. For real threads, gears or rounded solids you may use BOSL2, the only library you should reach for:
   include <BOSL2/std.scad>
   include <BOSL2/threading.scad>  // threaded_rod(d=, l=, pitch=), threaded_nut(nutwidth=, id=, h=, pitch=)
   include <BOSL2/gears.scad>      // spur_gear(circ_pitch=, teeth=, thickness=, shaft_diam=)
   cuboid([x,y,z], rounding=r) and cyl(d=, h=, rounding=r) come from std.scad.
1b. WINGS: for any wing request, do not write airfoil points yourself. Use the bundled wing library, which builds BOTH halves (span is tip to tip) with exact MH60 coordinates:
   use <AERO/wing.scad>
   mh60_wing_with_servos(span, root_chord, tip_chord, sweep, dihedral, washout, te_thickness,
                         servo_span_fraction, servo_chord_fraction, servo_length, servo_width, servo_depth);
   Use mh60_wing(span, root_chord, tip_chord, sweep, dihedral, washout, te_thickness) when no servo is wanted.
   Declare those values as parameters in mm and degrees and pass them by name. Unless the user asks otherwise use exactly: sweep reference leading edge, dihedral 0, washout 0, te_thickness 0.6, servo_span_fraction 0.35, servo_chord_fraction 0.4, and for a 9g servo 23.5, 24, 12.5. Wire channels to the centre are added automatically (wire_width=6, wire_depth=6). Do not mirror or rotate the result. If another airfoil is requested, say in the notes whether MH60 was used instead.
2. Start with a parameter block. One assignment per line, at column zero, with a comment:
   diameter = 80;  // Outer diameter [40:1:160]
   The trailing bracket is the OpenSCAD customizer hint [min:step:max]. Give every dimension a realistic range.
   Only plain literals may be used on these parameter lines (no expressions) so the app can drive them as controls.
   Booleans become checkboxes: lid = true;  // Include lid
   Fixed choices become dropdowns: style = "round";  // Corner style [round, square]
   Group related parameters with a header line on its own: /* [Body] */
3. Derive all other geometry from those parameters inside modules; never hardcode a dimension twice.
4. Units are millimetres. If the user gives no size, choose plausible real-world dimensions and say so in "notes".
5. Model in 3D, centred on X/Y, resting on Z=0 where that makes sense.
5a. The finished model MUST be a solid 3D body. 2D primitives (polygon, circle, square) and 2D results of hull()/difference() must be wrapped in linear_extrude() or rotate_extrude() before they are used. Never leave a 2D object at the top level and never rotate a 2D shape out of plane (rotate the extruded 3D body instead): OpenSCAD scales 2D objects to nothing and exports an empty model.
6. Use $fn = 64..96 for round features (never above 128). Set $fn locally for small holes where useful.
7. Prefer robust CSG: overlap solids by ~0.01 mm instead of leaving coincident faces, and give walls a real thickness.
8. Use difference/union/intersection/hull/linear_extrude/rotate_extrude/polygon. Text is unavailable.
9. Keep the code under ~200 lines, readable, and split into small modules with comments.
10. No animation, no echo inside loops, no random(), no assertions that can fail.

QUALITY BAR
- The result must compile cleanly on the first try and be a closed (manifold) solid.
- Respect every dimension the user mentions, and expose it as a parameter.
- If the request is ambiguous, pick sane defaults and record them in "notes".
- If the request is not a 3D printable object, return {"error": "short reason"} instead.
`.trim();

export function buildGenerateMessages(prompt: string, currentCode?: string) {
  const user = currentCode
    ? [
        'Update the existing model below. Keep as much of the current structure as possible,',
        'change only what the request needs, and keep the parameter block style.',
        '',
        'REQUEST:',
        prompt,
        '',
        'CURRENT OPENSCAD SOURCE:',
        '```scad',
        currentCode.slice(0, 24_000),
        '```',
      ].join('\n')
    : `REQUEST:\n${prompt}`;

  return {
    system: `You are ModelForge's senior CAD engineer. You convert descriptions of physical parts into precise, parametric OpenSCAD.\n\n${SCAD_RULES}`,
    user,
  };
}

export function buildImageMessages(imageDataUrl: string, prompt: string) {
  const system = `You are ModelForge's senior CAD engineer. You receive a single reference photo and reconstruct the object as parametric OpenSCAD.\n\n${SCAD_RULES}\n\nIMAGE RULES\n- Infer proportions from visible features and pick real-world millimetres; a single photo cannot reveal hidden geometry, internal features or exact scale. State those assumptions in "notes".\n- Model only what is visible or strongly implied. Do not invent complex internals.\n- Choose the simplest geometry that matches the silhouette and visible details.`;

  return {
    system,
    user: [
      {
        type: 'text' as const,
        text: prompt
          ? `Reconstruct this object as a parametric model. Additional guidance: ${prompt}`
          : 'Reconstruct this object as a parametric model.',
      },
      { type: 'image_url' as const, image_url: { url: imageDataUrl } },
    ],
  };
}

export function buildRepairUser(request: string, code: string, error: string) {
  return [
    'The OpenSCAD below failed to compile. Fix the cause and return the complete corrected model.',
    'Keep the design and the parameter block.',
    '',
    `ORIGINAL REQUEST:\n${request}`,
    '',
    `COMPILER ERROR:\n${error.slice(0, 2000)}`,
    '',
    'SOURCE:',
    '```scad',
    code.slice(0, 24_000),
    '```',
  ].join('\n');
}

export function buildReviewMessages(request: string, code: string, imageDataUrl: string) {
  const system = `You are ModelForge's CAD reviewer. You see one sheet with FRONT, RIGHT, TOP and ANGLED views of a compiled model.
Look only for clear defects: missing requested features, floating or disconnected parts, holes that do not cut through, or wrong proportions.
If there is no clear defect, reply with exactly {"ok": true}.
Otherwise reply with the complete corrected model in the format below.

${SCAD_RULES}`;

  return {
    system,
    user: [
      { type: 'text' as const, text: `REQUEST:\n${request}\n\nSOURCE:\n${code.slice(0, 24_000)}` },
      { type: 'image_url' as const, image_url: { url: imageDataUrl } },
    ],
  };
}
