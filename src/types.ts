/** Shared domain types (frontend + worker + server contracts). */

export type ExportFormat = 'stl' | 'dxf' | 'scad' | 'off';
export type CompileFormat = 'stl' | 'dxf' | 'off';

export interface CompileRequest {
  id: number;
  code: string;
  format: CompileFormat;
  /** Mesh files to write to the OpenSCAD filesystem before compilation (for import()) */
  meshFiles?: Map<string, Uint8Array>;
}

export interface CompileSuccess {
  id: number;
  ok: true;
  format: CompileFormat;
  output: Uint8Array;
  durationMs: number;
  triangleCount: number;
  logs: string[];
}

export interface CompileFailure {
  id: number;
  ok: false;
  format: CompileFormat;
  error: string;
  logs: string[];
  durationMs: number;
}

export type CompileResponse = CompileSuccess | CompileFailure;

/** A numeric top-level OpenSCAD assignment surfaced as a control. */
export interface CadParameter {
  name: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  lineIndex: number;
  comment?: string;
  /** true when written as `// [min:max:step]` customizer syntax */
  hasHint: boolean;
}

export interface ProjectSummary {
  id: string;
  name: string;
  prompt: string;
  thumbnail: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface Project extends ProjectSummary {
  code: string;
  description: string;
}

export interface ProjectVersion {
  id: string;
  code: string;
  prompt: string;
  createdAt: string;
}

export interface ProjectDetail {
  project: Project;
  versions: ProjectVersion[];
}

export interface GenerateResult {
  name: string;
  summary: string;
  code: string;
  notes: string[];
}

export interface ServerHealth {
  ok: boolean;
  mode: 'cloud' | 'local';
  auth: { provider: 'supabase' | 'local'; configured: boolean };
  ai: { configured: boolean; provider: string; model: string; visionModel: string };
  storage: { provider: 'supabase' | 'local'; configured: boolean };
}

export interface SessionUser {
  id: string;
  email: string | null;
  mode: 'cloud' | 'local';
}

export type ViewMode = 'perspective' | 'orthographic';

export interface ViewSettings {
  viewMode: ViewMode;
  wireframe: boolean;
  showGrid: boolean;
  showAxes: boolean;
  color: string;
  metalness: number;
  roughness: number;
  flatShading: boolean;
  resetToken: number;
}

export interface ModelMetrics {
  width: number;
  depth: number;
  height: number;
  radius: number;
  triangles: number;
}
