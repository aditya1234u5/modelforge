// Screw-thread container
// Units: millimetres. Every dimension below is a live parameter.

diameter       = 80;   // Body outer diameter [40:160]
height         = 100;  // Body height [40:220]
wall_thickness = 3;    // Wall thickness [1.2:0.2:8]
base_thickness = 4;    // Base thickness [2:0.5:10]
thread_pitch   = 4;    // Thread pitch [2:0.5:6]
lid_height     = 16;   // Lid skirt height [8:30]
lid_clearance  = 0.4;  // Thread clearance [0.1:0.05:1]
knurl_count    = 28;   // Grip ridges [12:64]

$fn = 96;

eps = 0.01;
inner_d = diameter - 2 * wall_thickness;
lid_d = diameter + 2 * wall_thickness + 2 * lid_clearance;
thread_r = 1.2;

module body() {
  difference() {
    cylinder(d = diameter, h = height);
    translate([0, 0, base_thickness])
      cylinder(d = inner_d, h = height);
  }
}

module body_thread() {
  translate([0, 0, height - lid_height + 2])
    linear_extrude(
      height = lid_height - 4,
      twist = (lid_height - 4) / thread_pitch * 360,
      slices = 120
    )
      translate([diameter / 2 - 0.2, 0])
        circle(r = thread_r, $fn = 16);
}

module lid() {
  translate([0, 0, height - lid_height + 1]) {
    difference() {
      union() {
        cylinder(d = lid_d, h = lid_height);
        for (i = [0 : knurl_count - 1])
          rotate([0, 0, i * 360 / knurl_count])
            translate([lid_d / 2, 0, lid_height / 2])
              cube([2, 2.6, lid_height * 0.78], center = true);
      }
      translate([0, 0, wall_thickness])
        cylinder(d = lid_d - 2 * wall_thickness, h = lid_height);
      translate([0, 0, -1])
        linear_extrude(
          height = lid_height + 2,
          twist = (lid_height + 2) / thread_pitch * 360,
          slices = 140
        )
          translate([lid_d / 2 - wall_thickness + 0.35, 0])
            circle(r = thread_r * 1.12, $fn = 16);
    }
  }
}

body();
body_thread();
lid();
