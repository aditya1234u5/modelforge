import {
  AlertTriangle,
  Box,
  ChevronDown,
  CircleDot,
  Focus,
  Grid3x3,
  Loader2,
  Move3d,
  RotateCcw,
  Ruler,
  Scan,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/tooltip';
import type { ModelMetrics, ViewSettings } from '@/types';
import type { CompilerState } from '@/hooks/useCadCompiler';
import { cn, formatNumber } from '@/lib/utils';
import { Viewer } from './Viewer';
import { ErrorBoundary, ViewportErrorFallback } from '@/components/ui/ErrorBoundary';

interface ViewportPanelProps {
  settings: ViewSettings;
  onSettingsChange: (patch: Partial<ViewSettings>) => void;
  compiler: CompilerState;
  metrics: ModelMetrics | null;
  onMetrics: (metrics: ModelMetrics | null) => void;
  onOpenPrompt: () => void;
  hasCode: boolean;
  onFixError?: (error: string) => void;
}

function ToolButton({
  active,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onClick}
        aria-label={label}
        aria-pressed={active}
        className={cn(
          'text-muted-foreground hover:text-foreground',
          active && 'bg-primary/12 text-primary hover:bg-primary/15 hover:text-primary',
        )}
      >
        {children}
      </Button>
    </Hint>
  );
}

export function ViewportPanel({
  settings,
  onSettingsChange,
  compiler,
  metrics,
  onMetrics,
  onOpenPrompt,
  hasCode,
  onFixError,
}: ViewportPanelProps) {
  const [showLogs, setShowLogs] = useState(false);
  const geometry = compiler.geometry;
  const coloredGeometry = compiler.coloredGeometry;
  const busy = compiler.status === 'compiling';
  const error = compiler.status === 'error' ? compiler.error : null;

  return (
    <div data-viewport className="viewport-grid relative min-h-0 flex-1 overflow-hidden">
      <ErrorBoundary fallback={<ViewportErrorFallback error={new Error('Viewport error')} resetErrorBoundary={() => {}} />}>
        <Viewer geometry={geometry} coloredGeometry={coloredGeometry} settings={settings} onMetrics={onMetrics} />
      </ErrorBoundary>

      {/* View Controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border/70 bg-panel/85 p-1 shadow-panel-elevated backdrop-blur-xl">
          <ToolButton
            label="Perspective view"
            active={settings.viewMode === 'perspective'}
            onClick={() => onSettingsChange({ viewMode: 'perspective' })}
          >
            <Box className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            label="Orthographic view"
            active={settings.viewMode === 'orthographic'}
            onClick={() => onSettingsChange({ viewMode: 'orthographic' })}
          >
            <Scan className="h-3.5 w-3.5" />
          </ToolButton>
          <div className="mx-0.5 h-5 w-px bg-border/70" />
          <ToolButton
            label="Wireframe"
            active={settings.wireframe}
            onClick={() => onSettingsChange({ wireframe: !settings.wireframe })}
          >
            <Grid3x3 className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            label="Construction grid"
            active={settings.showGrid}
            onClick={() => onSettingsChange({ showGrid: !settings.showGrid })}
          >
            <Ruler className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            label="Origin axes"
            active={settings.showAxes}
            onClick={() => onSettingsChange({ showAxes: !settings.showAxes })}
          >
            <Move3d className="h-3.5 w-3.5" />
          </ToolButton>
          <div className="mx-0.5 h-5 w-px bg-border/70" />
          <ToolButton
            label="Reset camera"
            onClick={() => onSettingsChange({ resetToken: settings.resetToken + 1 })}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            label="Centre model"
            onClick={() => onSettingsChange({ resetToken: settings.resetToken + 1 })}
          >
            <Focus className="h-3.5 w-3.5" />
          </ToolButton>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {busy && (
            <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-panel/85 px-2.5 py-1.5 text-2xs text-muted-foreground shadow-panel-elevated backdrop-blur-xl">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              Compiling geometry…
            </div>
          )}
          {geometry && compiler.metrics && !busy && (
            <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-panel/85 px-2.5 py-1.5 text-2xs text-muted-foreground shadow-panel-elevated backdrop-blur-xl">
              <CircleDot className="h-3 w-3 text-success" />
              {compiler.metrics.triangles.toLocaleString()} triangles
              <span className="text-border">·</span>
              {compiler.metrics.durationMs} ms
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {!geometry && !busy && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm animate-fade-in rounded-2xl border border-border/60 bg-panel/70 p-7 text-center shadow-panel-elevated backdrop-blur-xl">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-primary/25 bg-primary/10">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <h2 className="mt-4 text-[15px] font-semibold tracking-tight text-foreground">
              {hasCode ? 'No geometry yet' : 'Describe a part to begin'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {hasCode
                ? 'Fix the compile error or edit the source, then run it again.'
                : 'Type a description below, or start from a template. The model is generated as parametric OpenSCAD and compiled locally in your browser.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <Button size="sm" onClick={onOpenPrompt} variant="subtle">
                <Sparkles className="h-3.5 w-3.5" />
                Open prompt
              </Button>
            </div>
            <p className="mt-4 text-2xs uppercase tracking-[0.12em] text-muted-foreground/70">
              Drag to orbit · scroll to zoom · right-drag to pan
            </p>
          </div>
        </div>
      )}

      {/* Compiling State */}
      {!geometry && busy && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-border/60 bg-panel/80 px-6 py-5 backdrop-blur-xl">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Building geometry with OpenSCAD</p>
          </div>
        </div>
      )}

      {/* Compile Error */}
      {error && (
        <div className="absolute bottom-3 left-3 right-3 z-10 sm:right-auto sm:max-w-md">
          <div className="overflow-hidden rounded-lg border border-destructive/40 bg-[hsl(0_40%_8%/0.92)] shadow-panel-elevated backdrop-blur-md">
            <button
              type="button"
              onClick={() => setShowLogs((current) => !current)}
              className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
              <span className="min-w-0 flex-1">
                <span className="block text-2xs font-semibold uppercase tracking-[0.12em] text-destructive">
                  Compile failed
                </span>
                <span className="mt-0.5 block break-words text-xs leading-relaxed text-destructive-foreground/90">
                  {error}
                </span>
              </span>
              <ChevronDown
                className={cn('mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', showLogs && 'rotate-180')}
              />
            </button>
            {showLogs && compiler.logs.length > 0 && (
              <pre className="max-h-40 overflow-auto border-t border-destructive/20 bg-black/40 px-3 py-2 text-2xs leading-relaxed text-muted-foreground">
                {compiler.logs.slice(-12).join('\n')}
              </pre>
            )}
            {onFixError && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full group relative flex items-center gap-2 rounded-lg border bg-gradient-to-br from-destructive/20 to-transparent p-3 border-destructive/30 text-destructive-foreground"
                onClick={() => onFixError(error)}
              >
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-destructive/20 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <Wrench className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
                <span className="relative text-sm font-medium">Fix with AI</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Quick Dimensions */}
      {geometry && metrics && compiler.status !== 'error' && (
        <div className="pointer-events-none absolute bottom-3 right-3 hidden items-center gap-2 rounded-lg border border-border/60 bg-panel/80 px-2.5 py-1.5 font-mono text-[11px] text-foreground/80 backdrop-blur-md sm:flex">
          {formatNumber(metrics.width, 1)} × {formatNumber(metrics.depth, 1)} × {formatNumber(metrics.height, 1)}
          <span className="text-2xs font-sans text-muted-foreground">mm</span>
        </div>
      )}
    </div>
  );
}