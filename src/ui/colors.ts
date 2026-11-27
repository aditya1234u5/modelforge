const STOPS: [number, number, number][] = [
  [0.05, 0.09, 0.32],
  [0.05, 0.42, 0.78],
  [0.05, 0.72, 0.72],
  [0.2, 0.78, 0.36],
  [0.92, 0.83, 0.18],
  [0.86, 0.36, 0.1],
  [0.75, 0.05, 0.09],
];

export function turbo(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, isFinite(t) ? t : 0));
  const scaled = x * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export function turboCss(t: number): string {
  const [r, g, b] = turbo(t);
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

export const LEGEND_GRADIENT = `linear-gradient(90deg,${[0, 0.17, 0.33, 0.5, 0.67, 0.83, 1]
  .map((t) => `${turboCss(t)} ${(t * 100).toFixed(0)}%`)
  .join(',')})`;
