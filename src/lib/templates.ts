import threadedContainer from '../templates/threaded-container.scad?raw';
import spurGear from '../templates/spur-gear.scad?raw';
import phoneStand from '../templates/phone-stand.scad?raw';
import mountingBox from '../templates/mounting-box.scad?raw';
import vase from '../templates/vase.scad?raw';
import mh60Wing from '../templates/mh60-wing.scad?raw';
import lBracket from '../templates/l-bracket.scad?raw';

export interface CadTemplate {
  id: string;
  name: string;
  category: 'Enclosure' | 'Mechanical' | 'Fixture' | 'Decorative' | 'Aerospace';
  description: string;
  prompt: string;
  code: string;
}

export const TEMPLATES: CadTemplate[] = [
  {
    id: 'mh60-wing',
    name: 'MH60 flying wing',
    category: 'Aerospace',
    description: 'Swept tapered wing with 9g servo pockets and wire channels.',
    prompt: 'Design a 1.2 m MH60 wing, 30 cm root, 14 cm tip, 30 degree sweep, with 9g servo slots.',
    code: mh60Wing,
  },
  {
    id: 'threaded-container',
    name: 'Screw-thread container',
    category: 'Enclosure',
    description: 'Cylindrical jar with a swept thread and a knurled lid.',
    prompt: 'Create a cylindrical container with a screw-on lid, 80 mm diameter and 100 mm tall.',
    code: threadedContainer,
  },
  {
    id: 'spur-gear',
    name: 'Spur gear',
    category: 'Mechanical',
    description: '24-tooth gear with hub, bore and optional lightening holes.',
    prompt: 'Create a mechanical gear with 24 teeth, 10 mm face width and a 10 mm bore.',
    code: spurGear,
  },
  {
    id: 'phone-stand',
    name: 'Phone stand',
    category: 'Fixture',
    description: 'Weighted stand with an adjustable lean-back angle and cable channel.',
    prompt: 'Create a phone stand with adjustable viewing angles and a cable slot.',
    code: phoneStand,
  },
  {
    id: 'mounting-box',
    name: 'Mounting enclosure',
    category: 'Enclosure',
    description: 'Rounded enclosure with four counterbored mounting holes.',
    prompt: 'Create a rectangular box with four mounting holes and a 3 mm wall.',
    code: mountingBox,
  },
  {
    id: 'vase',
    name: 'Revolved vase',
    category: 'Decorative',
    description: 'Twist-free sine profile vase, hollowed with a parametric wall.',
    prompt: 'Create a decorative vase with a wide belly and a narrow neck.',
    code: vase,
  },
  {
    id: 'l-bracket',
    name: 'Angle bracket',
    category: 'Fixture',
    description: 'Corner bracket with a stiffening gusset and two hole patterns.',
    prompt: 'Create an L bracket with a gusset and three bolt holes per leg.',
    code: lBracket,
  },
];
