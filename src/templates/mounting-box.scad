// Rectangular enclosure with four mounting holes
// Units: millimetres.

width          = 120;  // Outside width [40:260]
depth          = 80;   // Outside depth [40:200]
height         = 40;   // Inside height [15:120]
wall_thickness = 3;    // Wall thickness [1.2:0.2:8]
corner_radius  = 8;    // Corner radius [0:30]
hole_diameter  = 4.5;  // Mounting hole [2:0.5:12]
hole_inset     = 10;   // Hole centre inset [4:40]
counterbore    = 8.5;  // Counterbore diameter [0:0.5:16]

$fn = 48;

module rounded_rect(w, d, r) {
  rr = max(min(r, min(w, d) / 2 - 0.1), 0.01);
  hull() {
    translate([-w / 2 + rr, -d / 2 + rr]) circle(r = rr);
    translate([w / 2 - rr, -d / 2 + rr]) circle(r = rr);
    translate([-w / 2 + rr, d / 2 - rr]) circle(r = rr);
    translate([w / 2 - rr, d / 2 - rr]) circle(r = rr);
  }
}

module shell() {
  difference() {
    linear_extrude(height = height + wall_thickness)
      rounded_rect(width, depth, corner_radius);
    translate([0, 0, wall_thickness])
      linear_extrude(height = height + wall_thickness)
        rounded_rect(
          width - 2 * wall_thickness,
          depth - 2 * wall_thickness,
          max(corner_radius - wall_thickness, 0.5)
        );
  }
}

difference() {
  shell();
  for (sx = [-1, 1])
    for (sy = [-1, 1]) {
      translate([sx * (width / 2 - hole_inset), sy * (depth / 2 - hole_inset), -1])
        cylinder(d = hole_diameter, h = wall_thickness + 2);
      if (counterbore > 0)
        translate([sx * (width / 2 - hole_inset), sy * (depth / 2 - hole_inset), -1])
          cylinder(d = counterbore, h = 2.2);
    }
}
