import { Box, Download, FileCode2, History, Layers, Loader2, Palette, RotateCcw, Ruler } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import type { ExportFormat, ModelMetrics, ProjectVersion, ViewSettings } from '@/types';
import type { CompilerState } from '@/hooks/useCadCompiler';
import { cn, formatBytes, formatNumber, formatRelative } from '@/lib/utils';

const SWATCHES = ['#cbd5e1', '#8fa3b8', '#2dd4bf', '#60a5fa', '#f59e0b', '#fb7185', '#e5e7eb', '#243040'];

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-border/60 px-1 py-4 first:pt-1 last:border-0">
      <h3 className="mb-2.5 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-black/20 px-2 py-1.5">
      <dt className="text-2xs text-muted-foreground/70">{label}</dt>
      <dd className="mt-0.5 truncate font-mono text-[11.5px] text-foreground/90">{value}</dd>
    </div>
  );
}

export interface PropertiesPanelProps {
  settings: ViewSettings;
  onSettingsChange: (patch: Partial<ViewSettings>) => void;
  metrics: ModelMetrics | null;
  compiler: CompilerState;
  parameterCount: number;
  modelName: string;
  summary: string;
  onExport: (format: ExportFormat) => void;
  exporting: ExportFormat | null;
  versions: ProjectVersion[];
  onRestoreVersion: (version: ProjectVersion) => void;
}

export function PropertiesPanel({
  settings,
  onSettingsChange,
  metrics,
  compiler,
  parameterCount,
  modelName,
  summary,
  onExport,
  exporting,
  versions,
  onRestoreVersion,
}: PropertiesPanelProps) {
  return (
    <div className="space-y-1 pb-4">
      <Section title="Model" icon={<Box className="h-3 w-3" />}>
        <p className="mb-2 truncate text-[12.5px] font-medium text-foreground">{modelName || 'Untitled model'}</p>
        {summary ? (
          <p className="mb-2.5 line-clamp-4 text-[11px] leading-relaxed text-muted-foreground">{summary}</p>
        ) : (
          <p className="mb-2.5 text-[11px] leading-relaxed text-muted-foreground/70">
            No description yet — generate a model or pick a template.
          </p>
        )}
        <dl className="grid grid-cols-3 gap-1.5">
          <Stat label="Width" value={metrics ? `${formatNumber(metrics.width, 1)} mm` : '—'} />
          <Stat label="Depth" value={metrics ? `${formatNumber(metrics.depth, 1)} mm` : '—'} />
          <Stat label="Height" value={metrics ? `${formatNumber(metrics.height, 1)} mm` : '—'} />
        </dl>
      </Section>

      <Section title="Mesh" icon={<Layers className="h-3 w-3" />}>
        <dl className="grid grid-cols-2 gap-1.5">
          <Stat label="Triangles" value={metrics ? metrics.triangles.toLocaleString() : '—'} />
          <Stat label="STL size" value={compiler.metrics ? formatBytes(compiler.metrics.bytes) : '—'} />
          <Stat label="Compile" value={compiler.metrics ? `${compiler.metrics.durationMs} ms` : '—'} />
          <Stat label="Parameters" value={String(parameterCount)} />
        </dl>
        <p className="mt-2 flex items-center gap-1.5 text-2xs text-muted-foreground/60">
          <Ruler className="h-3 w-3" />
          OpenSCAD WebAssembly · manifold backend · millimetres
        </p>
      </Section>

      {versions.length > 0 && (
        <Section title="History" icon={<History className="h-3 w-3" />}>
          <div className="space-y-1">
            {versions.slice(0, 6).map((version, index) => (
              <div
                key={version.id}
                className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-black/20 px-2 py-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[11px] text-foreground/85">
                    {index === 0 ? 'Current version' : `Revision ${versions.length - index}`}
                  </p>
                  <p className="text-2xs text-muted-foreground/60">{formatRelative(version.createdAt)}</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 shrink-0 px-2 text-2xs"
                  onClick={() => onRestoreVersion(version)}
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </Button>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Appearance" icon={<Box className="h-3 w-3" />}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => onSettingsChange({ color })}
              aria-label={`Material colour ${color}`}
              aria-pressed={settings.color === color}
              className={cn(
                'h-5 w-5 rounded-full border border-black/40 transition-transform hover:scale-110',
                settings.color === color && 'ring-2 ring-primary ring-offset-2 ring-offset-panel',
              )}
              style={{ backgroundColor: color }}
            />
          ))}
          <label className="relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-border bg-white/[0.04]">
            <span className="text-2xs text-muted-foreground">+</span>
            <input
              type="color"
              value={settings.color}
              onChange={(event) => onSettingsChange({ color: event.target.value })}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label="Custom material colour"
            />
          </label>
        </div>

        <div className="space-y-2.5">
          <div>
            <div className="flex items-center justify-between">
              <Label className="text-[11px]">Metalness</Label>
              <span className="font-mono text-2xs text-muted-foreground">{settings.metalness.toFixed(2)}</span>
            </div>
            <Slider
              value={[settings.metalness]}
              min={0}
              max={1}
              step={0.05}
              onValueChange={([value]) => onSettingsChange({ metalness: value })}
              aria-label="Metalness"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label className="text-[11px]">Roughness</Label>
              <span className="font-mono text-2xs text-muted-foreground">{settings.roughness.toFixed(2)}</span>
            </div>
            <Slider
              value={[settings.roughness]}
              min={0}
              max={1}
              step={0.05}
              onValueChange={([value]) => onSettingsChange({ roughness: value })}
              aria-label="Roughness"
            />
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {[
            { key: 'wireframe' as const, label: 'Wireframe' },
            { key: 'flatShading' as const, label: 'Flat shading' },
            { key: 'showGrid' as const, label: 'Construction grid' },
          ].map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between">
              <Label htmlFor={`toggle-${key}`} className="text-[11px] text-foreground/80">
                {label}
              </Label>
              <Switch
                id={`toggle-${key}`}
                checked={settings[key]}
                onCheckedChange={(checked) => onSettingsChange({ [key]: checked })}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Export" icon={<Download className="h-3 w-3" />}>
        <div className="grid grid-cols-1 gap-1.5">
          <Button
            variant="subtle"
            size="sm"
            className="justify-start"
            disabled={Boolean(exporting) || compiler.status !== 'ready'}
            onClick={() => onExport('stl')}
          >
            {exporting === 'stl' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Box className="h-3.5 w-3.5" />}
            Mesh · STL
            <span className="ml-auto text-2xs text-muted-foreground">binary</span>
          </Button>
          <Button
            variant="subtle"
            size="sm"
            className="justify-start"
            disabled={Boolean(exporting) || compiler.status !== 'ready'}
            onClick={() => onExport('off')}
          >
            {exporting === 'off' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Palette className="h-3.5 w-3.5" />}
            Colored Mesh · OFF
            <span className="ml-auto text-2xs text-muted-foreground">per-face colors</span>
          </Button>
          <Button
            variant="subtle"
            size="sm"
            className="justify-start"
            disabled={Boolean(exporting)}
            onClick={() => onExport('scad')}
          >
            {exporting === 'scad' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCode2 className="h-3.5 w-3.5" />}
            Source · SCAD
            <span className="ml-auto text-2xs text-muted-foreground">text</span>
          </Button>
          <Button
            variant="subtle"
            size="sm"
            className="justify-start"
            disabled={Boolean(exporting) || compiler.status !== 'ready'}
            onClick={() => onExport('dxf')}
          >
            {exporting === 'dxf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
            Drawing · DXF
            <span className="ml-auto text-2xs text-muted-foreground">projection</span>
          </Button>
        </div>
        <p className="mt-2 text-2xs leading-relaxed text-muted-foreground/60">
          DXF is a top-down projection of the solid. OFF preserves per-face colors from OpenSCAD color().
        </p>
      </Section>
    </div>
  );
}
