// Corner bracket with stiffening gusset
// Units: millimetres.

leg_x      = 90;  // Horizontal leg length [40:180]
leg_z      = 70;  // Vertical leg length [40:180]
width      = 32;  // Bracket width [16:80]
thickness  = 6;   // Plate thickness [3:0.5:12]
gusset     = 34;  // Gusset size along each leg [0:70]
hole_d     = 6.5; // Bolt hole [3:0.5:14]
hole_count = 3;   // Holes per leg [1:5]

$fn = 48;

module bracket() {
  union() {
    cube([leg_x, width, thickness]);
    cube([thickness, width, leg_z]);
    if (gusset > 0)
      linear_extrude(height = width)
        polygon(points = [[thickness - 0.01, thickness], [gusset, thickness], [thickness, gusset]]);
  }
}

difference() {
  bracket();
  for (i = [0 : hole_count - 1])
    translate([leg_x * 0.3 + i * leg_x * 0.5 / max(hole_count - 1, 1), width / 2, -1])
      cylinder(d = hole_d, h = thickness + 2);
  for (i = [0 : hole_count - 1])
    translate([-1, width / 2, leg_z * 0.3 + i * leg_z * 0.5 / max(hole_count - 1, 1)])
      rotate([0, 90, 0])
        cylinder(d = hole_d, h = thickness + 2);
}
