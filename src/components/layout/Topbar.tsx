import {
  ChevronDown,
  Download,
  FileCode2,
  Menu,
  PanelRight,
  Save,
  Settings,
  Box,
  Layers,
  LogOut,
  UserRound,
  RotateCcw,
  Palette,
  Undo2,
  Redo2,
  RotateCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Hint } from '@/components/ui/tooltip';
import type { ExportFormat, SessionUser } from '@/types';
import { cn, initials } from '@/lib/utils';

export interface TopbarProps {
  projectName: string;
  onRename: (name: string) => void;
  status: 'new' | 'saved' | 'dirty';
  saving: boolean;
  onSave: () => void;
  onExport: (format: ExportFormat) => void;
  exporting: ExportFormat | null;
  canExport: boolean;
  user: SessionUser | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
  onToggleInspector: () => void;
  onOpenMobileNav: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetView: () => void;
  onFrameModel: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function Topbar({
  projectName,
  onRename,
  status,
  saving,
  onSave,
  onExport,
  exporting,
  canExport,
  user,
  onOpenAuth,
  onSignOut,
  onOpenSettings,
  onToggleInspector,
  onOpenMobileNav,
  onUndo,
  onRedo,
  onResetView,
  onFrameModel,
  canUndo,
  canRedo,
}: TopbarProps) {
  const [draft, setDraft] = useState(projectName);

  useEffect(() => {
    setDraft(projectName);
  }, [projectName]);

  const commit = (): void => {
    const next = draft.trim() || 'Untitled model';
    setDraft(next);
    if (next !== projectName) onRename(next);
  };

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border/70 bg-panel/60 px-3 backdrop-blur-xl">
      {/* Mobile Menu */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
      >
        <Menu className="h-4 w-4" />
      </Button>

      {/* Project Name & Status */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              setDraft(projectName);
              event.currentTarget.blur();
            }
          }}
          aria-label="Project name"
          className="min-w-0 max-w-[280px] flex-1 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold tracking-tight text-foreground transition-colors hover:border-border/70 hover:bg-black/20 focus:border-primary/50 focus:bg-black/30 focus:outline-none focus:ring-1 focus:ring-primary/20 sm:max-w-[360px]"
        />
        <Badge
          variant={status === 'saved' ? 'success' : status === 'dirty' ? 'warning' : 'default'}
          className="hidden shrink-0 sm:inline-flex"
        >
          <span
            className={cn(
              'h-1 w-1 rounded-full',
              status === 'saved' ? 'bg-success' : status === 'dirty' ? 'bg-warning' : 'bg-muted-foreground',
            )}
          />
          {saving ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'dirty' ? 'Unsaved changes' : 'Not saved'}
        </Badge>
      </div>

      {/* Toolbar Actions */}
      <div className="flex shrink-0 items-center gap-1">
        {/* Undo/Redo */}
        <div className="flex items-center gap-0.5 border-r border-border/70 pr-2 mr-1">
          <Hint label="Undo (Ctrl/Cmd + Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
          </Hint>
          <Hint label="Redo (Ctrl/Cmd + Shift + Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
          </Hint>
        </div>

        {/* Save */}
        <Hint label="Save project (Ctrl/Cmd + S)">
          <Button variant="subtle" size="sm" onClick={onSave} disabled={saving} aria-label="Save project">
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save</span>
          </Button>
        </Hint>

        {/* Export Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={!canExport}>
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Export Model</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onExport('stl')} disabled={Boolean(exporting)}>
              <Box className="h-3.5 w-3.5 text-muted-foreground" />
              STL Mesh
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.stl</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('off')} disabled={Boolean(exporting)}>
              <Palette className="h-3.5 w-3.5 text-muted-foreground" />
              Colored Mesh (OFF)
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.off</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('scad')} disabled={Boolean(exporting)}>
              <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
              OpenSCAD Source
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.scad</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('dxf')} disabled={Boolean(exporting)}>
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              DXF Projection
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.dxf</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* View Controls */}
        <div className="flex items-center gap-0.5 border-l border-border/70 pl-2 ml-1">
          <Hint label="Reset View (F)">
            <Button variant="ghost" size="icon-sm" onClick={onResetView} aria-label="Reset View">
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </Hint>
          <Hint label="Frame Model (F)">
            <Button variant="ghost" size="icon-sm" onClick={onFrameModel} aria-label="Frame Model">
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
          </Hint>
          <Hint label="Maximize Viewport">
            <Button variant="ghost" size="icon-sm" onClick={onToggleInspector} aria-label="Toggle Inspector">
              <PanelRight className="h-4 w-4" />
            </Button>
          </Hint>
        </div>

        {/* User Menu */}
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/15"
                aria-label="Account menu"
              >
                {initials(user.email)}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{user.email ?? 'Local workspace'}</DropdownMenuLabel>
              <div className="px-2.5 pb-2 text-2xs text-muted-foreground/70">
                {user.mode === 'local' ? 'Local mode — no account required' : 'Signed in with Supabase'}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onOpenSettings}>
                <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                Settings
              </DropdownMenuItem>
              {user.mode === 'cloud' ? (
                <DropdownMenuItem onSelect={onSignOut} destructive>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={onOpenAuth}>
                  <UserRound className="h-3.5 w-3.5 text-muted-foreground" />
                  Connect Supabase
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button size="sm" variant="subtle" onClick={onOpenAuth}>
            <UserRound className="h-3.5 w-3.5" />
            Sign In
          </Button>
        )}
      </div>
    </header>
  );
}