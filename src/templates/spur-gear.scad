// Spur gear (straight teeth)
// Units: millimetres. Pitch diameter = teeth x module.

teeth         = 24;   // Tooth count [8:64]
module_size   = 2;    // Gear module (mm per tooth) [0.8:0.2:6]
thickness     = 10;   // Face width [3:0.5:30]
bore_diameter = 10;   // Shaft bore [3:0.5:30]
hub_diameter  = 26;   // Hub outside diameter [0:50]
hub_height    = 16;   // Hub total height [0:30]
spoke_holes   = 0;    // Lightening holes [0:8]
tooth_flank   = 0.75; // Tooth width factor [0.4:0.05:1]

$fn = 72;

pitch_r = teeth * module_size / 2;
root_r  = pitch_r - 1.25 * module_size;
tip_r   = pitch_r + module_size;
hole_r  = max((root_r - hub_diameter / 2) / 2 - 4, 0);

module gear_blank() {
  union() {
    cylinder(r = root_r, h = thickness, center = true);
    for (i = [0 : teeth - 1])
      rotate([0, 0, i * 360 / teeth])
        hull() {
          translate([root_r - 1, 0])
            cylinder(r = module_size * tooth_flank, h = thickness, center = true, $fn = 20);
          translate([tip_r - module_size * 0.35, 0])
            cylinder(r = module_size * 0.55, h = thickness, center = true, $fn = 20);
        }
    if (hub_diameter > 0)
      cylinder(d = hub_diameter, h = hub_height, center = true);
  }
}

difference() {
  gear_blank();
  translate([0, 0, -thickness])
    cylinder(d = bore_diameter, h = thickness * 3 + 2, $fn = 48);
  for (i = [0 : spoke_holes - 1])
    rotate([0, 0, i * 360 / max(spoke_holes, 1) + 360 / max(spoke_holes, 1) / 2])
      translate([root_r * 0.62, 0, -thickness])
        cylinder(r = hole_r, h = thickness * 3, $fn = 40);
}
