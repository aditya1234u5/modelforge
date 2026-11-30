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
  inspectorOpen: boolean;
  onOpenMobileNav: () => void;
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
  inspectorOpen,
  onOpenMobileNav,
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
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/70 bg-panel/60 px-2.5 backdrop-blur-xl">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
      >
        <Menu className="h-4 w-4" />
      </Button>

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
          className="min-w-0 max-w-[240px] flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] font-semibold tracking-tight text-foreground transition-colors hover:border-border/70 hover:bg-black/20 focus:border-primary/50 focus:bg-black/30 focus:outline-none focus:ring-1 focus:ring-primary/20 sm:max-w-[320px]"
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

      <div className="flex shrink-0 items-center gap-1.5">
        <Hint label="Save project (Ctrl/Cmd + S)">
          <Button variant="subtle" size="sm" onClick={onSave} disabled={saving} aria-label="Save project">
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save</span>
          </Button>
        </Hint>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={!canExport}>
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Export model</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onExport('stl')} disabled={Boolean(exporting)}>
              <Box className="h-3.5 w-3.5 text-muted-foreground" />
              STL mesh
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.stl</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('scad')} disabled={Boolean(exporting)}>
              <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
              OpenSCAD source
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.scad</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('dxf')} disabled={Boolean(exporting)}>
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              DXF projection
              <span className="ml-auto font-mono text-2xs text-muted-foreground/60">.dxf</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Hint label="Toggle inspector">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleInspector}
            aria-pressed={inspectorOpen}
            className="xl:hidden"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </Hint>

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
                  Sign out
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
            Sign in
          </Button>
        )}
      </div>
    </header>
  );
}
