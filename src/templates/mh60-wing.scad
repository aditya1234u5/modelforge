// MH60 flying wing, millimetres
use <AERO/wing.scad>

/* [Wing] */
span = 1200; // Total span [600:10:2000]
root_chord = 300; // Root chord [150:5:450]
tip_chord = 140; // Tip chord [80:5:300]
sweep = 30; // Leading edge sweep [0:1:45]
dihedral = 0; // Dihedral [0:1:10]
washout = 0; // Washout [0:0.5:6]

/* [Servo] */
servo_span_fraction = 0.35; // Servo span position [0.2:0.05:0.7]
wire_width = 6; // Wire channel width [0:1:12]

mh60_wing_with_servos(span, root_chord, tip_chord, sweep, dihedral, washout,
  servo_span_fraction = servo_span_fraction, wire_width = wire_width);
