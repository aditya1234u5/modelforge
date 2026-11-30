// Phone stand with adjustable viewing angle
// Units: millimetres.

stand_width   = 92;   // Overall width [60:140]
base_depth    = 96;   // Footprint depth [60:150]
base_height   = 6;    // Base plate thickness [3:0.5:12]
back_height   = 130;  // Back rest length [80:200]
tilt_angle    = 18;   // Lean-back angle from vertical [5:40]
plate_gap     = 12;   // Phone cradle depth [8:24]
lip_height    = 18;   // Front retaining lip [8:35]
cable_slot    = 18;   // Cable channel width [0:40]
corner_radius = 12;   // Base corner radius [2:24]

$fn = 64;

module rounded_base() {
  hull() {
    translate([-stand_width / 2 + corner_radius, -base_depth / 2 + corner_radius, 0])
      cylinder(r = corner_radius, h = base_height);
    translate([stand_width / 2 - corner_radius, -base_depth / 2 + corner_radius, 0])
      cylinder(r = corner_radius, h = base_height);
    translate([-stand_width / 2 + corner_radius, base_depth / 2 - corner_radius, 0])
      cylinder(r = corner_radius, h = base_height);
    translate([stand_width / 2 - corner_radius, base_depth / 2 - corner_radius, 0])
      cylinder(r = corner_radius, h = base_height);
  }
}

module back_rest() {
  translate([0, base_depth / 2 - 14, base_height - 2])
    rotate([-tilt_angle, 0, 0])
      cube([stand_width, 6, back_height]);
}

module front_lip() {
  translate([0, -base_depth / 2 + 6, base_height - 2])
    cube([stand_width, 12, lip_height], center = false);
}

difference() {
  union() {
    rounded_base();
    back_rest();
    front_lip();
  }
  // cable channel through the base and lip
  translate([-cable_slot / 2, -base_depth / 2 + 6, -1])
    cube([cable_slot, 30, base_height + lip_height + 4]);
  // weight-relief pockets in the base
  for (x = [-1, 1])
    translate([x * stand_width * 0.28, base_depth * 0.1, base_height - 3])
      cylinder(d = stand_width * 0.3, h = 5, $fn = 48);
}
