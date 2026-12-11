import {
  FolderOpen,
  LayoutTemplate,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Box,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/tooltip';
import type { ProjectSummary, SessionUser } from '@/types';
import { cn, formatRelative, initials } from '@/lib/utils';

interface NavItemProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  collapsed: boolean;
  shortcut?: string;
  isActive?: boolean;
}

function NavItem({ icon, label, onClick, collapsed, shortcut, isActive }: NavItemProps) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors',
        'hover:bg-white/[0.04] hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/50',
        isActive && 'bg-white/[0.05] text-primary',
        collapsed && 'justify-center px-0',
      )}
    >
      <span className={cn('text-muted-foreground/70 transition-colors', isActive && 'text-primary', 'group-hover:text-foreground')}>
        {icon}
      </span>
      {!collapsed && (
        <>
          <span className="truncate">{label}</span>
          {shortcut && (
            <kbd className="ml-auto rounded border border-border/70 px-1 font-mono text-[9px] text-muted-foreground/60">
              {shortcut}
            </kbd>
          )}
        </>
      )}
    </button>
  );

  return collapsed ? <Hint label={label} side="right">{button}</Hint> : button;
}

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  projects: ProjectSummary[];
  projectsLoading: boolean;
  activeProjectId: string | null;
  onNewProject: () => void;
  onOpenProjects: () => void;
  onOpenTemplates: () => void;
  onOpenSettings: () => void;
  onOpenProject: (id: string) => void;
  onOpenAuth: () => void;
  user: SessionUser | null;
  onSignOut: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  projects,
  projectsLoading,
  activeProjectId,
  onNewProject,
  onOpenProjects,
  onOpenTemplates,
  onOpenSettings,
  onOpenProject,
  onOpenAuth,
  user,
  onSignOut,
}: SidebarProps) {
  const recent = projects.slice(0, 5);

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex h-full shrink-0 flex-col border-r border-border/70 bg-panel/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          collapsed ? 'w-[68px]' : 'w-[220px]',
        )}
      >
        {/* Header */}
        <div className={cn('flex h-12 shrink-0 items-center border-b border-border/70 px-3', collapsed && 'justify-center px-0')}>
          <button type="button" onClick={onNewProject} className="min-w-0 text-left" aria-label="ModelForge home">
            <Logo collapsed={collapsed} />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary Actions */}
        <div className={cn('px-2 py-3', collapsed && 'px-1.5')}>
          <Button onClick={onNewProject} className={cn('w-full', collapsed && 'px-0')} size="sm">
            <Plus className="h-3.5 w-3.5" />
            {!collapsed && 'New Project'}
          </Button>
        </div>

        {/* Main Navigation */}
        <nav className={cn('space-y-0.5 px-2', collapsed && 'px-1.5')}>
          <NavItem
            icon={<FolderOpen className="h-4 w-4" />}
            label="Saved Models"
            onClick={onOpenProjects}
            collapsed={collapsed}
            isActive={false}
            shortcut="⌘O"
          />
          <NavItem
            icon={<LayoutTemplate className="h-4 w-4" />}
            label="Templates"
            onClick={onOpenTemplates}
            collapsed={collapsed}
            shortcut="⌘T"
          />
          <NavItem
            icon={<Box className="h-4 w-4" />}
            label="Components"
            onClick={() => {}}
            collapsed={collapsed}
            shortcut="⌘C"
          />
          <NavItem
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            onClick={onOpenSettings}
            collapsed={collapsed}
            shortcut="⌘,"
          />
        </nav>

        {/* Recent Projects */}
        {!collapsed && (
          <div className="mt-5 flex min-h-0 flex-1 flex-col px-2">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-2xs uppercase tracking-[0.14em] text-muted-foreground/60">Recent Projects</span>
              <button
                type="button"
                onClick={onOpenProjects}
                className="text-2xs text-muted-foreground/60 transition-colors hover:text-primary"
              >
                View all
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2">
              {projectsLoading && projects.length === 0 && (
                <div className="space-y-1.5 px-1">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-8 animate-pulse rounded-md bg-white/[0.04]" />
                  ))}
                </div>
              )}
              {!projectsLoading && recent.length === 0 && (
                <p className="px-1 py-2 text-[11px] leading-relaxed text-muted-foreground/60">
                  Nothing saved yet. Generate a model, then press Save.
                </p>
              )}
              {recent.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors',
                    'hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/50',
                    activeProjectId === project.id && 'bg-white/[0.05]',
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      activeProjectId === project.id ? 'bg-primary' : 'bg-muted-foreground/30',
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground/85">{project.name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground/55">
                      {formatRelative(project.updatedAt)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* User Section */}
        {!collapsed && (
          <div className="mt-auto border-t border-border/70 px-2 py-2.5">
            {user ? (
              <div className="flex items-center gap-2 rounded-md px-1 py-1">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-[10px] font-semibold text-primary">
                  {initials(user.email)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground/85">{user.email ?? 'Local workspace'}</p>
                  <p className="text-[9.5px] uppercase tracking-wide text-muted-foreground/60">
                    {user.mode === 'local' ? 'Local mode' : 'Cloud account'}
                  </p>
                </div>
                {user.mode === 'cloud' && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground/70 hover:text-foreground"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            ) : (
              <Button variant="subtle" size="sm" className="w-full justify-start" onClick={onOpenAuth}>
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Button>
            )}
          </div>
        )}

        {/* Collapse Toggle */}
        <div className={cn('flex items-center border-t border-border/70 px-2 py-1.5', collapsed ? 'justify-center' : 'justify-end')}>
          <Hint label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
            <Button variant="ghost" size="icon-sm" onClick={onToggleCollapsed} aria-label="Toggle sidebar">
              {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
            </Button>
          </Hint>
        </div>
      </aside>
    </>
  );
}