import { Polygon, V3, vdot, vnorm, vsub } from './csg';
import { Doc, evaluateAssembly } from './model';

/**
 * 2D drawing sheet generator: orthographic projected views with silhouette and
 * feature edges, hidden lines and linear dimensions, laid out on an A3 sheet.
 */

interface Edge {
  a: V3;
  b: V3;
  normals: V3[];
}

const r3 = (v: number): string => (Math.abs(v) < 1e-9 ? '0.000' : v.toFixed(3));

function edgeKey(a: V3, b: V3): [string, boolean] {
  const ka = `${r3(a[0])},${r3(a[1])},${r3(a[2])}`;
  const kb = `${r3(b[0])},${r3(b[1])},${r3(b[2])}`;
  return ka < kb ? [`${ka}|${kb}`, true] : [`${kb}|${ka}`, false];
}

export function extractEdges(polys: Polygon[]): Edge[] {
  const map = new Map<string, Edge>();
  for (const p of polys) {
    const n = vnorm(p.plane.n);
    for (let i = 0; i < p.verts.length; i++) {
      const a = p.verts[i];
      const b = p.verts[(i + 1) % p.verts.length];
      const [key, aFirst] = edgeKey(a, b);
      let e = map.get(key);
      if (!e) {
        e = { a: aFirst ? a : b, b: aFirst ? b : a, normals: [] };
        map.set(key, e);
      }
      e.normals.push(n);
    }
  }
  return Array.from(map.values());
}

interface ViewDef {
  label: string;
  sx: (p: V3) => number;
  sy: (p: V3) => number;
  dir: V3; // direction towards the viewer
}

const VIEWS: ViewDef[] = [
  { label: 'FRONT', sx: (p) => p[0], sy: (p) => p[1], dir: [0, 0, 1] },
  { label: 'TOP', sx: (p) => p[0], sy: (p) => p[2], dir: [0, 1, 0] },
  { label: 'RIGHT', sx: (p) => p[1], sy: (p) => p[2], dir: [1, 0, 0] },
];

interface ProjectedEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  hidden: boolean;
}

function projectEdges(edges: Edge[], view: ViewDef, inside: (p: V3) => boolean, probe: number): ProjectedEdge[] {
  const out: ProjectedEdge[] = [];
  for (const e of edges) {
    const n = e.normals;
    let keep = false;
    if (n.length === 1) keep = true;
    for (let i = 0; i < n.length; i++) {
      for (let j = i + 1; j < n.length; j++) {
        const d = vdot(n[i], n[j]);
        if (d < 0.94) keep = true; // feature edge (dihedral > 20 deg)
        if (vdot(n[i], view.dir) * vdot(n[j], view.dir) < 0) keep = true; // silhouette
      }
    }
    if (!keep) continue;
    const pa: V3 = [view.sx(e.a), view.sy(e.a), 0];
    const pb: V3 = [view.sx(e.b), view.sy(e.b), 0];
    const mid: V3 = [
      (e.a[0] + e.b[0]) / 2,
      (e.a[1] + e.b[1]) / 2,
      (e.a[2] + e.b[2]) / 2,
    ];
    let hidden = 0;
    let samples = 0;
    for (const t of [0.3, 0.5, 0.7]) {
      const p: V3 = [
        e.a[0] + (e.b[0] - e.a[0]) * t + view.dir[0] * probe,
        e.a[1] + (e.b[1] - e.a[1]) * t + view.dir[1] * probe,
        e.a[2] + (e.b[2] - e.a[2]) * t + view.dir[2] * probe,
      ];
      samples++;
      if (inside(p)) hidden++;
    }
    void mid;
    out.push({ x1: pa[0], y1: pa[1], x2: pb[0], y2: pb[1], hidden: hidden === samples });
  }
  return out;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const num = (v: number): string => (Math.round(v * 100) / 100).toString();

export interface DrawingResult {
  svg: string;
  scaleText: string;
  views: number;
  edgeCount: number;
}

export function makeDrawing(doc: Doc): DrawingResult {
  const asm = evaluateAssembly(doc);
  const bounds = asm.bounds ?? { min: [0, 0, 0] as V3, max: [1, 1, 1] as V3 };
  const size: V3 = [
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
    bounds.max[2] - bounds.min[2],
  ];
  const edges = extractEdges(asm.polygons);
  const probe = Math.max(0.6, Math.max(size[0], size[1], size[2]) * 0.01);

  const sheetW = 1188;
  const sheetH = 840;
  const zone = { x: 60, y: 70, w: 760, h: 600 };

  const dims = {
    FRONT: { w: size[0], h: size[1] },
    TOP: { w: size[0], h: size[2] },
    RIGHT: { w: size[1], h: size[2] },
  };
  const gap = 70;
  const totalW = dims.FRONT.w + gap + dims.RIGHT.w;
  const totalH = dims.FRONT.h + gap + dims.TOP.h;
  let scale = Math.min((zone.w - 170) / Math.max(totalW, 1), (zone.h - 150) / Math.max(totalH, 1));
  if (!isFinite(scale) || scale <= 0) scale = 1;
  if (scale > 6) scale = 6;

  const viewW: Record<string, number> = {
    FRONT: size[0] * scale,
    TOP: size[0] * scale,
    RIGHT: size[1] * scale,
  };
  const viewH: Record<string, number> = {
    FRONT: size[1] * scale,
    TOP: size[2] * scale,
    RIGHT: size[2] * scale,
  };

  const baseX = zone.x + 120;
  const frontY = zone.y + zone.h - 90 - viewH.FRONT;
  const originX: Record<string, number> = {
    FRONT: baseX,
    TOP: baseX,
    RIGHT: baseX + viewW.FRONT + gap + 60,
  };
  const originY: Record<string, number> = {
    FRONT: frontY + viewH.FRONT,
    TOP: frontY - gap - 40,
    RIGHT: frontY + viewH.FRONT,
  };

  const project = (view: ViewDef, p: V3): { x: number; y: number } => {
    const ox = originX[view.label] - (view.sx(bounds.min) as number) * scale;
    const oy = originY[view.label] + (view.sy(bounds.min) as number) * scale;
    return { x: ox + view.sx(p) * scale, y: oy - view.sy(p) * scale };
  };

  let edgeCount = 0;
  const parts: string[] = [];
  for (const view of VIEWS) {
    const pe = projectEdges(edges, view, asm.inside, probe);
    edgeCount += pe.length;
    const visible: string[] = [];
    const hidden: string[] = [];
    for (const e of pe) {
      const p1 = project(view, [e.x1, e.y1, 0]);
      const p2 = project(view, [e.x2, e.y2, 0]);
      const seg = `M${num(p1.x)} ${num(p1.y)}L${num(p2.x)} ${num(p2.y)}`;
      (e.hidden ? hidden : visible).push(seg);
    }
    if (hidden.length) parts.push(`<path d="${hidden.join('')}" stroke="#8fa0b4" stroke-width="0.7" stroke-dasharray="4 3" fill="none" opacity="0.75"/>`);
    parts.push(`<path d="${visible.join('')}" stroke="#1b2530" stroke-width="1.3" fill="none" stroke-linejoin="round"/>`);
    parts.push(
      `<text x="${num(originX[view.label] + viewW[view.label] / 2)}" y="${num(originY[view.label] + 26)}" text-anchor="middle" font-family="ui-sans-serif, system-ui" font-size="13" fill="#4b5b6b" letter-spacing="2">${view.label}</text>`,
    );
  }

  const dimLine = (x1: number, y1: number, x2: number, y2: number, label: string, off: number, vertical: boolean): string => {
    const ex = vertical ? off : 0;
    const ey = vertical ? 0 : off;
    const text = `<text x="${num((x1 + x2) / 2 + (vertical ? -8 : 0))}" y="${num((y1 + y2) / 2 + (vertical ? 0 : -6))}" text-anchor="${vertical ? 'end' : 'middle'}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#243140">${esc(label)}</text>`;
    return (
      `<g stroke="#39485a" stroke-width="0.8" fill="none">` +
      `<path d="M${num(x1)} ${num(y1 + ey)}L${num(x2)} ${num(y2 + ey)}"/>` +
      `<path d="M${num(x1)} ${num(y1)}L${num(x1)} ${num(y1 + ey)}"/>` +
      `<path d="M${num(x2)} ${num(y2)}L${num(x2)} ${num(y2 + ey)}"/>` +
      `</g>` +
      `<path d="M${num(x1)} ${num(y1 + ey)}l${vertical ? 0 : 8} ${vertical ? 8 : 0}M${num(x2)} ${num(y2 + ey)}l${vertical ? 0 : -8} ${vertical ? -8 : 0}" stroke="#39485a" stroke-width="1.2"/>` +
      text
    );
  };

  const f = (view: ViewDef): { x0: number; y0: number; x1: number; y1: number } => {
    const a = project(view, [bounds.min[0], bounds.min[1], bounds.min[2]]);
    const b = project(view, [bounds.max[0], bounds.max[1], bounds.max[2]]);
    return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
  };

  const fv = f(VIEWS[0]);
  const tv = f(VIEWS[1]);
  const rv = f(VIEWS[2]);

  parts.push(dimLine(fv.x0, fv.y1 + 24, fv.x1, fv.y1 + 24, `${size[0].toFixed(1)}`, 34, false));
  parts.push(dimLine(fv.x0 - 24, fv.y0, fv.x0 - 24, fv.y1, `${size[1].toFixed(1)}`, -34, true));
  parts.push(dimLine(tv.x0, tv.y1 + 24, tv.x1, tv.y1 + 24, `${size[0].toFixed(1)}`, 34, false));
  parts.push(dimLine(tv.x0 - 24, tv.y0, tv.x0 - 24, tv.y1, `${size[2].toFixed(1)}`, -34, true));
  parts.push(dimLine(rv.x1 + 24, rv.y0, rv.x1 + 24, rv.y1, `${size[2].toFixed(1)}`, 34, true));

  // feature callouts (holes and diameters from the model tree)
  const notes: string[] = [];
  for (const part of doc.parts) {
    for (const ft of part.features) {
      if (ft.op !== 'subtract') continue;
      if (ft.kind === 'cylinder') notes.push(`\u2300${(2 * (ft.params.r ?? 0)).toFixed(1)} THRU \u2014 ${ft.name.toUpperCase()}`);
      if (ft.kind === 'box') notes.push(`${(ft.params.w ?? 0).toFixed(1)} \u00d7 ${(ft.params.h ?? 0).toFixed(1)} CUTOUT \u2014 ${ft.name.toUpperCase()}`);
    }
  }
  if (!notes.length) notes.push('NO CUT FEATURES');
  parts.push(
    `<text x="${zone.x + 40}" y="${zone.y + 20}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#4b5b6b" letter-spacing="1">NOTES</text>`,
  );
  notes.slice(0, 8).forEach((note, i) => {
    parts.push(
      `<text x="${zone.x + 40}" y="${zone.y + 42 + i * 19}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#1b2530">${esc(note)}</text>`,
    );
  });

  const tbX = sheetW - 420;
  const tbY = sheetH - 190;
  const ratio = scale >= 1 ? `1:${(1 / scale).toFixed(2).replace(/0+$/, '').replace(/\\.$/, '')}` : `${scale.toFixed(2)}:1`;
  parts.push(
    `<g stroke="#1b2530" fill="none" stroke-width="1.2"><rect x="${tbX}" y="${tbY}" width="360" height="140"/><path d="M${tbX} ${tbY + 56}H${tbX + 360}M${tbX} ${tbY + 98}H${tbX + 360}M${tbX + 120} ${tbY}V${tbY + 140}"/></g>`,
  );
  parts.push(
    `<text x="${tbX + 12}" y="${tbY + 22}" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="1">TITLE</text>` +
      `<text x="${tbX + 12}" y="${tbY + 44}" font-family="ui-sans-serif, system-ui" font-size="16" fill="#101a24">${esc(doc.name.toUpperCase())}</text>` +
      `<text x="${tbX + 132}" y="${tbY + 22}" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="1">SCALE</text>` +
      `<text x="${tbX + 132}" y="${tbY + 44}" font-family="ui-sans-serif, system-ui" font-size="14" fill="#101a24">${esc(ratio)}</text>` +
      `<text x="${tbX + 12}" y="${tbY + 76}" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="1">MATERIAL</text>` +
      `<text x="${tbX + 12}" y="${tbY + 92}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#101a24">${esc(
        doc.parts.map((p) => doc.materials.find((m) => m.id === p.materialId)?.name ?? '').join(', '),
      )}</text>` +
      `<text x="${tbX + 12}" y="${tbY + 120}" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="1">UNITS</text>` +
      `<text x="${tbX + 12}" y="${tbY + 134}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#101a24">mm / N / MPa</text>` +
      `<text x="${tbX + 132}" y="${tbY + 120}" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="1">SHEET</text>` +
      `<text x="${tbX + 132}" y="${tbY + 134}" font-family="ui-sans-serif, system-ui" font-size="12" fill="#101a24">1 / 1</text>`,
  );

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW} ${sheetH}" width="100%" style="background:#f7f8fa">` +
    `<rect x="18" y="18" width="${sheetW - 36}" height="${sheetH - 36}" fill="#ffffff" stroke="#c9d2dc" stroke-width="2"/>` +
    `<rect x="34" y="34" width="${sheetW - 68}" height="${sheetH - 68}" fill="none" stroke="#e3e8ee" stroke-width="1"/>` +
    `<text x="52" y="54" font-family="ui-sans-serif, system-ui" font-size="11" fill="#6b7b8c" letter-spacing="2">MODELFORGE \u2014 DETAIL DRAWING \u00b7 THIRD ANGLE PROJECTION</text>` +
    parts.join('') +
    `</svg>`;

  return { svg, scaleText: ratio, views: VIEWS.length, edgeCount };
}
