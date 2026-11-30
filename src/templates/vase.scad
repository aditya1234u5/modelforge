// Revolved vase
// Units: millimetres. Radius follows a sine profile you can retune.

height      = 180;   // Overall height [80:300]
base_d      = 54;    // Foot diameter [30:90]
belly_d     = 96;    // Widest diameter [50:160]
wall        = 2.4;   // Shell thickness [1.2:0.2:6]
squash      = 0.22;  // Neck taper [0:0.02:0.6]
segments    = 48;    // Profile resolution [12:96]
twist       = 0;     // Decorative twist [0:360]

$fn = 128;

function radius(t) =
  (base_d / 2 + (belly_d / 2 - base_d / 2) * sin(t * 180)) * (1 - squash * t * t);

outer_pts = [for (i = [0 : segments]) let (t = i / segments) [radius(t), t * height]];
inner_pts = [for (i = [0 : segments]) let (t = i / segments) [max(radius(t) - wall, 0.8), wall + t * (height - wall)]];

module solid_of_revolution(points, top) {
  rotate_extrude(angle = 360, $fn = 128)
    polygon(points = concat([[0, 0]], points, [[0, top]]));
}

difference() {
  solid_of_revolution(outer_pts, height);
  solid_of_revolution(inner_pts, height + 2);
}
