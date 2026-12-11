/**
 * Prompt Engineering Library
 * Based on CADAM benchmarks: https://github.com/Adam-CAD/CADAM/tree/main/benchmarks
 * 
 * Patterns extracted from CADAM's 13 benchmark models:
 * - Specific dimensions with units
 * - Geometric relationships (taper, sweep, twist)
 * - Manufacturing features (spars, holes, threads)
 * - Material/appearance specifications
 * - Mathematical precision (NACA equations, kinematics)
 */

export interface PromptTemplate {
  id: string;
  name: string;
  category: 'mechanical' | 'aerospace' | 'enclosure' | 'fixture' | 'decorative' | 'complex';
  prompt: string;
  description: string;
  parameters: PromptParameter[];
  expectedOutput: string;
  tips: string[];
}

export interface PromptParameter {
  name: string;
  type: 'dimension' | 'angle' | 'count' | 'boolean' | 'material' | 'color';
  description: string;
  example: string;
}

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  // ============= MECHANICAL =============
  {
    id: 'spur-gear',
    name: 'Spur Gear',
    category: 'mechanical',
    prompt: 'Create a spur gear with {teeth} teeth, module {module}mm, pressure angle {pressure_angle}°, face width {face_width}mm, bore diameter {bore}mm with keyway. Include optional lightening holes ({lightening_holes} holes) and hub.',
    description: 'Standard spur gear with parametric tooth profile',
    parameters: [
      { name: 'teeth', type: 'count', description: 'Number of teeth', example: '24' },
      { name: 'module', type: 'dimension', description: 'Gear module (mm)', example: '2.0' },
      { name: 'pressure_angle', type: 'angle', description: 'Pressure angle (degrees)', example: '20' },
      { name: 'face_width', type: 'dimension', description: 'Face width (mm)', example: '10' },
      { name: 'bore', type: 'dimension', description: 'Bore diameter (mm)', example: '10' },
      { name: 'lightening_holes', type: 'count', description: 'Number of lightening holes', example: '6' },
    ],
    expectedOutput: 'Parametric gear with involute tooth profile, hub, keyway, and optional lightening holes',
    tips: [
      'Specify module and pressure angle for standard tooth profiles',
      'Include bore and keyway for shaft mounting',
      'Lightening holes reduce weight for high-speed applications',
      'Use involute gear equations for accurate meshing',
    ],
  },
  {
    id: 'helical-gear',
    name: 'Helical Gear',
    category: 'mechanical',
    prompt: 'Create a helical gear with {teeth} teeth, module {module}mm, helix angle {helix_angle}°, face width {face_width}mm, bore {bore}mm. Generate the twisted tooth profile using linear_extrude with twist.',
    description: 'Helical gear with angled teeth for smoother operation',
    parameters: [
      { name: 'teeth', type: 'count', description: 'Number of teeth', example: '30' },
      { name: 'module', type: 'dimension', description: 'Gear module (mm)', example: '2.5' },
      { name: 'helix_angle', type: 'angle', description: 'Helix angle (degrees)', example: '15' },
      { name: 'face_width', type: 'dimension', description: 'Face width (mm)', example: '20' },
      { name: 'bore', type: 'dimension', description: 'Bore diameter (mm)', example: '15' },
    ],
    expectedOutput: 'Helical gear with twisted tooth profile',
    tips: [
      'Helix angle typically 15-30° for parallel shafts',
      'Twist angle = face_width * tan(helix_angle)',
      'Requires thrust bearings due to axial forces',
    ],
  },
  {
    id: 'bevel-gear-pair',
    name: 'Bevel Gear Pair',
    category: 'mechanical',
    prompt: 'Create a bevel gear pair: {pinion_teeth}-tooth pinion and {gear_teeth}-tooth gear, module {module}mm, shaft angle {shaft_angle}° (typically 90°), face width {face_width}mm. Model the conical pitch surfaces and generate both gears positioned correctly.',
    description: 'Matching bevel gear pair for right-angle drives',
    parameters: [
      { name: 'pinion_teeth', type: 'count', description: 'Pinion teeth count', example: '16' },
      { name: 'gear_teeth', type: 'count', description: 'Gear teeth count', example: '24' },
      { name: 'module', type: 'dimension', description: 'Gear module (mm)', example: '2.0' },
      { name: 'shaft_angle', type: 'angle', description: 'Shaft angle (degrees)', example: '90' },
      { name: 'face_width', type: 'dimension', description: 'Face width (mm)', example: '12' },
    ],
    expectedOutput: 'Pair of bevel gears with conical pitch surfaces',
    tips: [
      'Shaft angle typically 90° for right-angle drives',
      'Pitch cone angles: γ₁ = atan(sin(Σ)/(z₂/z₁ + cos(Σ)))',
      'Generate both gears in correct mesh position',
    ],
  },
  {
    id: 'threaded-fastener',
    name: 'Threaded Bolt & Nut',
    category: 'mechanical',
    prompt: 'Create an M{size} bolt with {length}mm length, {pitch}mm thread pitch, {thread_length}mm thread length, hex head (width across flats {waf}mm, head height {head_height}mm), plus matching hex nut (height {nut_height}mm). Use real thread profile with trapezoidal thread form.',
    description: 'Metric bolt and nut with real thread profiles',
    parameters: [
      { name: 'size', type: 'dimension', description: 'Thread size (M)', example: '12' },
      { name: 'length', type: 'dimension', description: 'Bolt length (mm)', example: '50' },
      { name: 'pitch', type: 'dimension', description: 'Thread pitch (mm)', example: '1.75' },
      { name: 'thread_length', type: 'dimension', description: 'Threaded portion length (mm)', example: '36' },
      { name: 'waf', type: 'dimension', description: 'Width across flats (mm)', example: '19' },
      { name: 'head_height', type: 'dimension', description: 'Head height (mm)', example: '7.5' },
      { name: 'nut_height', type: 'dimension', description: 'Nut height (mm)', example: '10' },
    ],
    expectedOutput: 'Bolt and nut with accurate trapezoidal threads',
    tips: [
      'Use ISO metric thread profile (60° thread angle)',
      'Trapezoidal thread form for accurate printing',
      'Include chamfers on thread start/end',
      'Nut height typically 0.8x diameter',
    ],
  },

  // ============= AEROSPACE =============
  {
    id: 'tapered-wing',
    name: 'Tapered Wing with NACA Airfoil',
    category: 'aerospace',
    prompt: 'Design a tapered aircraft wing: root chord {root_chord}mm, tip chord {tip_chord}mm, span {span}mm, sweep angle {sweep}°. Use NACA {naca_series} airfoil (m={camber}%, p={camber_pos}%, t={thickness}%). Include {spar_count} spanwise spar tubes (diameter {spar_dia}mm) at {spar_positions}% chord, and {lightening_holes} lightening holes between spars.',
    description: 'Tapered wing with NACA 4-digit airfoil, spars, and lightening holes',
    parameters: [
      { name: 'root_chord', type: 'dimension', description: 'Root chord length (mm)', example: '120' },
      { name: 'tip_chord', type: 'dimension', description: 'Tip chord length (mm)', example: '80' },
      { name: 'span', type: 'dimension', description: 'Wing span (mm)', example: '200' },
      { name: 'sweep', type: 'angle', description: 'Leading edge sweep angle (deg)', example: '30' },
      { name: 'naca_series', type: 'dimension', description: 'NACA 4-digit series', example: '2412' },
      { name: 'camber', type: 'dimension', description: 'Max camber % (1st digit)', example: '2' },
      { name: 'camber_pos', type: 'dimension', description: 'Camber position % (2nd digit)', example: '40' },
      { name: 'thickness', type: 'dimension', description: 'Max thickness % (last 2 digits)', example: '12' },
      { name: 'spar_count', type: 'count', description: 'Number of spar tubes', example: '2' },
      { name: 'spar_dia', type: 'dimension', description: 'Spar tube diameter (mm)', example: '4' },
      { name: 'spar_positions', type: 'dimension', description: 'Spar positions % chord', example: '25,70' },
      { name: 'lightening_holes', type: 'count', description: 'Number of lightening holes', example: '5' },
    ],
    expectedOutput: 'Tapered swept wing with NACA airfoil, spar tubes, and lightening holes',
    tips: [
      'Use cosine-spaced points for airfoil coordinate generation',
      'NACA 4-digit: m=camber%, p=position%, tt=thickness%',
      'Spars typically at 25% and 70% chord',
      'Lightening holes proportional to local chord',
      'Sweep calculated as tan(sweep) * half_span offset',
    ],
  },
  {
    id: 'radial-engine',
    name: 'Radial Aircraft Engine',
    category: 'aerospace',
    prompt: 'Design a {cylinder_count}-cylinder radial aircraft engine: {cylinders} cylinders arranged radially around a central crankcase, each with bore {bore}mm, stroke {stroke}mm, cooling fins ({fin_count} fins, {fin_height}mm height), domed cylinder head, and central propeller shaft hub. Include crankshaft with counterweights, pistons, connecting rods, and master/slave connecting rods.',
    description: 'Radial engine with master-slave rod arrangement',
    parameters: [
      { name: 'cylinder_count', type: 'count', description: 'Number of cylinders (odd)', example: '9' },
      { name: 'bore', type: 'dimension', description: 'Cylinder bore (mm)', example: '10' },
      { name: 'stroke', type: 'dimension', description: 'Piston stroke (mm)', example: '15' },
      { name: 'fin_count', type: 'count', description: 'Cooling fins per cylinder', example: '12' },
      { name: 'fin_height', type: 'dimension', description: 'Fin height (mm)', example: '5' },
    ],
    expectedOutput: 'Radial engine with master/slave rods, cooling fins, propeller hub',
    tips: [
      'Radial engines use odd cylinder counts for firing order',
      'Master rod connects directly to crankpin',
      'Slave rods articulate around master rod',
      'Cooling fins critical for air-cooled operation',
    ],
  },

  // ============= ENCLOSURES =============
  {
    id: 'mounting-enclosure',
    name: 'Mounting Enclosure with PCB Standoffs',
    category: 'enclosure',
    prompt: 'Create a rectangular mounting enclosure: {width}mm × {depth}mm × {height}mm external, {wall_thickness}mm walls, {mount_holes} mounting holes ({hole_dia}mm) on bottom flange at {flange_thickness}mm thickness. Include {standoff_count} PCB standoffs ({standoff_height}mm tall, {standoff_thread}M thread) inside, lid with {lid_screws} screws, and {gasket}mm gasket groove.',
    description: 'Electronics enclosure with mounting flange and PCB standoffs',
    parameters: [
      { name: 'width', type: 'dimension', description: 'External width (mm)', example: '100' },
      { name: 'depth', type: 'dimension', description: 'External depth (mm)', example: '80' },
      { name: 'height', type: 'dimension', description: 'External height (mm)', example: '40' },
      { name: 'wall_thickness', type: 'dimension', description: 'Wall thickness (mm)', example: '3' },
      { name: 'mount_holes', type: 'count', description: 'Mounting holes count', example: '4' },
      { name: 'hole_dia', type: 'dimension', description: 'Mounting hole diameter (mm)', example: '5' },
      { name: 'flange_thickness', type: 'dimension', description: 'Bottom flange thickness (mm)', example: '5' },
      { name: 'standoff_count', type: 'count', description: 'PCB standoffs', example: '4' },
      { name: 'standoff_height', type: 'dimension', description: 'Standoff height (mm)', example: '10' },
      { name: 'standoff_thread', type: 'dimension', description: 'Standoff thread size (M)', example: '3' },
      { name: 'lid_screws', type: 'count', description: 'Lid screw count', example: '4' },
      { name: 'gasket', type: 'dimension', description: 'Gasket groove width (mm)', example: '2' },
    ],
    expectedOutput: 'Enclosure with mounting flange, PCB standoffs, gasket groove, screw-on lid',
    tips: [
      'Include draft angles (1-2°) for molding/printing',
      'Standoffs: self-tapping for plastic, threaded inserts for metal',
      'Gasket groove: 1.5x gasket diameter for compression',
      'Lid screws: counterbored for flush finish',
    ],
  },
  {
    id: 'threaded-container',
    name: 'Threaded Container with Screw Lid',
    category: 'enclosure',
    prompt: 'Create a cylindrical container with screw-on lid: body diameter {body_dia}mm, body height {body_height}mm, wall thickness {wall_thickness}mm. External threads on body neck ({thread_pitch}mm pitch, {thread_height}mm height), matching internal threads in lid. Include {gasket}mm O-ring groove on lid face, knurled grip on lid ({knurl_pitch}mm pitch), and {lid_height}mm lid height.',
    description: 'Storage container with matched screw threads and O-ring seal',
    parameters: [
      { name: 'body_dia', type: 'dimension', description: 'Body outer diameter (mm)', example: '60' },
      { name: 'body_height', type: 'dimension', description: 'Body height (mm)', example: '70' },
      { name: 'wall_thickness', type: 'dimension', description: 'Wall thickness (mm)', example: '2.5' },
      { name: 'thread_pitch', type: 'dimension', description: 'Thread pitch (mm)', example: '3' },
      { name: 'thread_height', type: 'dimension', description: 'Thread engagement height (mm)', example: '10' },
      { name: 'gasket', type: 'dimension', description: 'O-ring groove width (mm)', example: '2' },
      { name: 'knurl_pitch', type: 'dimension', description: 'Knurl pitch (mm)', example: '1' },
      { name: 'lid_height', type: 'dimension', description: 'Lid height (mm)', example: '15' },
    ],
    expectedOutput: 'Container and lid with matching threads, O-ring groove, knurled lid',
    tips: [
      'Thread clearance: 0.1-0.2mm for 3D printing',
      'O-ring groove: width = 1.5x cord diameter, depth = 0.8x cord diameter',
      'Knurling: diamond pattern for grip',
      'Include thread relief at start/end',
    ],
  },

  // ============= FIXTURES =============
  {
    id: 'phone-stand',
    name: 'Adjustable Phone Stand',
    category: 'fixture',
    prompt: 'Create a phone stand: base {base_width}×{base_depth}mm, {base_height}mm tall. Adjustable cradle with angle range {min_angle}°-{max_angle}° in {angle_step}° increments using {mechanism} mechanism (detent/gear/friction). Cradle width {cradle_width}mm, depth {cradle_depth}mm, supports phone up to {max_phone_width}mm wide. Include cable slot ({slot_width}×{slot_depth}mm) and non-slip pads.',
    description: 'Phone stand with adjustable viewing angle',
    parameters: [
      { name: 'base_width', type: 'dimension', description: 'Base width (mm)', example: '80' },
      { name: 'base_depth', type: 'dimension', description: 'Base depth (mm)', example: '90' },
      { name: 'base_height', type: 'dimension', description: 'Base height (mm)', example: '20' },
      { name: 'min_angle', type: 'angle', description: 'Minimum viewing angle', example: '15' },
      { name: 'max_angle', type: 'angle', description: 'Maximum viewing angle', example: '75' },
      { name: 'angle_step', type: 'angle', description: 'Angle increment (deg)', example: '5' },
      { name: 'mechanism', type: 'boolean', description: 'Detent (true) or friction (false)', example: 'true' },
      { name: 'cradle_width', type: 'dimension', description: 'Cradle width (mm)', example: '85' },
      { name: 'cradle_depth', type: 'dimension', description: 'Cradle depth (mm)', example: '15' },
      { name: 'max_phone_width', type: 'dimension', description: 'Max phone width (mm)', example: '80' },
      { name: 'slot_width', type: 'dimension', description: 'Cable slot width (mm)', example: '10' },
      { name: 'slot_depth', type: 'dimension', description: 'Cable slot depth (mm)', example: '8' },
    ],
    expectedOutput: 'Phone stand with adjustable angle, cable slot, non-slip pads',
    tips: [
      'Detent mechanism: use ball/spring or printed flexures',
      'Center of gravity must stay within base footprint',
      'Cradle depth ≥ 12mm for phone stability',
      'Cable slot behind cradle for clean routing',
    ],
  },
  {
    id: 'l-bracket',
    name: 'L-Bracket with Gusset',
    category: 'fixture',
    prompt: 'Create an L-bracket: leg length {leg_length}mm, leg width {leg_width}mm, thickness {thickness}mm. Include gusset at {gusset_angle}° (typically 45°) with {gusset_thickness}mm thickness, {hole_count} mounting holes per leg ({hole_dia}mm diameter, {hole_spacing}mm from edges), and filleted inside corner ({fillet_radius}mm radius).',
    description: 'Right-angle bracket with reinforcing gusset',
    parameters: [
      { name: 'leg_length', type: 'dimension', description: 'Leg length (mm)', example: '80' },
      { name: 'leg_width', type: 'dimension', description: 'Leg width/flange (mm)', example: '40' },
      { name: 'thickness', type: 'dimension', description: 'Material thickness (mm)', example: '5' },
      { name: 'gusset_angle', type: 'angle', description: 'Gusset angle (deg)', example: '45' },
      { name: 'gusset_thickness', type: 'dimension', description: 'Gusset thickness (mm)', example: '5' },
      { name: 'hole_count', type: 'count', description: 'Holes per leg', example: '2' },
      { name: 'hole_dia', type: 'dimension', description: 'Hole diameter (mm)', example: '6' },
      { name: 'hole_spacing', type: 'dimension', description: 'Edge spacing (mm)', example: '15' },
      { name: 'fillet_radius', type: 'dimension', description: 'Inside fillet radius (mm)', example: '8' },
    ],
    expectedOutput: 'L-bracket with gusset reinforcement, mounting holes, filleted corner',
    tips: [
      'Gusset: triangular reinforcement at 45°',
      'Hole pattern: symmetrical for reversible mounting',
      'Fillet reduces stress concentration',
      'Hole spacing ≥ 2x diameter from edge',
    ],
  },

  // ============= DECORATIVE =============
  {
    id: 'twisted-vase',
    name: 'Twisted Polygonal Vase',
    category: 'decorative',
    prompt: 'Create a twisted vase: {sides}-sided polygonal cross-section, height {height}mm, base radius {base_radius}mm, top radius {top_radius}mm, total twist {twist_angle}°, wall thickness {wall_thickness}mm. Use linear_extrude with twist and scale. Hollow with solid base (wall_thickness thick floor).',
    description: 'Twisted vase using linear_extrude with twist and scale',
    parameters: [
      { name: 'sides', type: 'count', description: 'Polygon sides (3-8)', example: '6' },
      { name: 'height', type: 'dimension', description: 'Vase height (mm)', example: '150' },
      { name: 'base_radius', type: 'dimension', description: 'Base circumradius (mm)', example: '35' },
      { name: 'top_radius', type: 'dimension', description: 'Top circumradius (mm)', example: '25' },
      { name: 'twist_angle', type: 'angle', description: 'Total twist (deg)', example: '120' },
      { name: 'wall_thickness', type: 'dimension', description: 'Wall thickness (mm)', example: '2' },
    ],
    expectedOutput: 'Twisted hollow vase with solid base',
    tips: [
      'Use circle($fn=sides) for polygon cross-section',
      'Inner radius = outer_radius - wall_thickness/cos(180/sides)',
      'Base floor: intersect twisted hollow with lifted cylinder',
      'Slices = height * 2 for smooth twist',
    ],
  },
  {
    id: 'revolved-vase',
    name: 'Revolved Sine-Profile Vase',
    category: 'decorative',
    prompt: 'Create a revolved vase using sine-wave profile: height {height}mm, max diameter {max_dia}mm at {max_dia_pos}% height, base diameter {base_dia}mm, top diameter {top_dia}mm, wall thickness {wall_thickness}mm. Profile: r(z) = base + (max-base)*sin(π*z/height) with custom profile function. Revolve 360° with rotate_extrude.',
    description: 'Vase with mathematical sine-wave profile',
    parameters: [
      { name: 'height', type: 'dimension', description: 'Vase height (mm)', example: '180' },
      { name: 'max_dia', type: 'dimension', description: 'Maximum diameter (mm)', example: '100' },
      { name: 'max_dia_pos', type: 'dimension', description: 'Max diameter position %', example: '40' },
      { name: 'base_dia', type: 'dimension', description: 'Base diameter (mm)', example: '50' },
      { name: 'top_dia', type: 'dimension', description: 'Top diameter (mm)', example: '40' },
      { name: 'wall_thickness', type: 'dimension', description: 'Wall thickness (mm)', example: '2.5' },
    ],
    expectedOutput: 'Vase with smooth sine-wave profile',
    tips: [
      'Use rotate_extrude for revolution',
      'Profile function: polygon points with sine modulation',
      'Inner profile offset by wall_thickness',
      'High $fn for smooth curves',
    ],
  },

  // ============= COMPLEX =============
  {
    id: 'v8-engine',
    name: 'V8 Internal Combustion Engine',
    category: 'complex',
    prompt: 'Create a complete V8 engine: {bank_angle}° V-angle (typically 90°), {cylinders} cylinders ({cylinders_per_bank} per bank), bore {bore}mm, stroke {stroke}mm. Include: cylinder block with bores, cylinder heads, ribbed valve covers, intake manifold in valley, exhaust headers per bank, crankshaft with counterweights, pistons, connecting rods, front pulley, alternator, belt, water pump, flywheel, oil pan with ribs, engine stand. Animate with crank_angle parameter.',
    description: 'Complete V8 with rotating assembly, valve train, accessories',
    parameters: [
      { name: 'bank_angle', type: 'angle', description: 'V-angle (deg)', example: '90' },
      { name: 'cylinders', type: 'count', description: 'Total cylinders', example: '8' },
      { name: 'cylinders_per_bank', type: 'count', description: 'Cylinders per bank', example: '4' },
      { name: 'bore', type: 'dimension', description: 'Cylinder bore (mm)', example: '10' },
      { name: 'stroke', type: 'dimension', description: 'Piston stroke (mm)', example: '15' },
    ],
    expectedOutput: 'Complete V8 with block, heads, internals, accessories, animation',
    tips: [
      'Crank angle drives piston position via kinematics',
      'Piston position: D = get_D(crank_ang, bank_ang)',
      'Master/slave rods not needed for V8 (separate crankpins)',
      'Counterweights opposite crankpins',
      'Cutaway view reveals internals',
    ],
  },
  {
    id: 'planetary-gearbox',
    name: 'Planetary Gearbox Stage',
    category: 'complex',
    prompt: 'Create a planetary gear stage: sun gear {sun_teeth} teeth, {planet_count} planet gears ({planet_teeth} teeth each), ring gear {ring_teeth} teeth, module {module}mm. Include carrier plate with {planet_count} planet axles, sun gear shaft, ring gear fixed/housing. Herringbone teeth (helix angle {helix_angle}°) to cancel axial thrust. Color each component differently.',
    description: 'Planetary stage with herringbone gears',
    parameters: [
      { name: 'sun_teeth', type: 'count', description: 'Sun gear teeth', example: '18' },
      { name: 'planet_count', type: 'count', description: 'Number of planets', example: '3' },
      { name: 'planet_teeth', type: 'count', description: 'Planet teeth', example: '18' },
      { name: 'ring_teeth', type: 'count', description: 'Ring gear teeth', example: '54' },
      { name: 'module', type: 'dimension', description: 'Gear module (mm)', example: '1.5' },
      { name: 'helix_angle', type: 'angle', description: 'Helix angle (deg)', example: '15' },
    ],
    expectedOutput: 'Planetary stage with sun, planets, ring, carrier, herringbone teeth',
    tips: [
      'Ring teeth = sun + 2 × planet (for equal spacing)',
      'Herringbone: two opposite helices cancel thrust',
      'Carrier: 3 holes at 120° for 3 planets',
      'Color coding: sun, planets, ring, carrier',
    ],
  },
];

// ============= PROMPT PATTERNS FOR AI =============

export const PROMPT_PATTERNS = {
  // Structure: "Create a [what] with [specifics]"
  structure: [
    'Create a {object} with {specifications}',
    'Design a {object} that {functionality}',
    'Model a {object} featuring {features}',
  ],

  // Dimensions pattern
  dimensions: [
    '{dimension}mm {feature}',
    '{value}mm {feature} tapering to {value}mm',
    '{value}mm {feature} with {value}mm {detail}',
  ],

  // Geometric relationships
  geometry: [
    'taper from {value} to {value}',
    'sweep of {value}°',
    'twist {value}° from bottom to top',
    'twist {value}° over {length}mm',
    'sweep angle {value}°',
    'helix angle {value}°',
  ],

  // Manufacturing features
  manufacturing: [
    '{count} mounting holes ({diameter}mm)',
    '{count} spar tubes ({diameter}mm) at {position}% chord',
    '{count} lightening holes between spars',
    'M{size} thread ({pitch}mm pitch)',
    'counterbored holes for M{size} bolts',
    'O-ring groove ({width}mm wide)',
    'keyway ({width}×{depth}mm)',
    'snap-fit clips',
    'living hinge',
  ],

  // Mathematical precision
  math: [
    'NACA {series} airfoil (m={camber}%, p={pos}%, t={thick}%)',
    'involute gear profile (module {mod}, pressure angle {pa}°)',
    'trapezoidal thread form (60° angle, {pitch}mm pitch)',
    'sine-wave profile: r(z) = {formula}',
    'cosine-spaced points for {feature}',
    'kinematics: {formula}',
  ],

  // Materials/appearance
  appearance: [
    'color: {color_name}',
    'knurled grip ({pitch}mm pitch)',
    'ribbed surface ({rib_count} ribs)',
    'filleted corners ({radius}mm radius)',
    'chamfered edges ({angle}° × {depth}mm)',
    'polished/matte/textured finish',
  ],
};

// Helper to build prompts from templates
export function buildPrompt(templateId: string, values: Record<string, string>): string {
  const template = PROMPT_TEMPLATES.find(t => t.id === templateId);
  if (!template) return '';

  let prompt = template.prompt;
  for (const [key, value] of Object.entries(values)) {
    prompt = prompt.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
  }
  return prompt;
}

// Get templates by category
export function getTemplatesByCategory(category: PromptTemplate['category']): PromptTemplate[] {
  return PROMPT_TEMPLATES.filter(t => t.category === category);
}

// Get all categories
export function getCategories(): PromptTemplate['category'][] {
  return ['mechanical', 'aerospace', 'enclosure', 'fixture', 'decorative', 'complex'];
}