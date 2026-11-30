import { Check, FolderOpen, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { ProjectSummary } from '@/types';
import { cn, formatRelative } from '@/lib/utils';

export interface ProjectsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: ProjectSummary[];
  loading: boolean;
  error: string | null;
  activeId: string | null;
  onRefresh: () => void;
  onOpenProject: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onCreate: () => void;
}

export function ProjectsDialog({
  open,
  onOpenChange,
  projects,
  loading,
  error,
  activeId,
  onRefresh,
  onOpenProject,
  onDelete,
  onRename,
  onCreate,
}: ProjectsDialogProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(needle) || project.prompt.toLowerCase().includes(needle),
    );
  }, [projects, query]);

  const commitRename = async (project: ProjectSummary): Promise<void> => {
    const next = editingName.trim();
    setEditingId(null);
    if (!next || next === project.name) return;
    setBusyId(project.id);
    try {
      await onRename(project.id, next);
    } finally {
      setBusyId(null);
    }
  };

  const commitDelete = async (project: ProjectSummary): Promise<void> => {
    setConfirmId(null);
    setBusyId(project.id);
    try {
      await onDelete(project.id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-8">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-primary" />
                Saved models
              </DialogTitle>
              <DialogDescription>
                Projects store the OpenSCAD source, prompt and revision history.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={onRefresh} aria-label="Refresh projects">
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              </Button>
              <Button size="sm" onClick={onCreate}>
                <Plus className="h-3.5 w-3.5" />
                New
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="border-b border-border/60 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or prompt"
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <DialogBody className="space-y-1.5">
          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/[0.06] px-3 py-2 text-xs text-destructive-foreground/85">
              {error}
            </p>
          )}

          {loading && projects.length === 0 && (
            <div className="space-y-2 py-2">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-16 animate-pulse rounded-lg bg-white/[0.04]" />
              ))}
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <FolderOpen className="h-6 w-6 text-muted-foreground/40" />
              <p className="text-[13px] font-medium text-foreground">
                {projects.length === 0 ? 'No saved models yet' : 'No matches'}
              </p>
              <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                {projects.length === 0
                  ? 'Generate a model, then press Save in the top bar to keep it here.'
                  : 'Try a different search term.'}
              </p>
            </div>
          )}

          {filtered.map((project) => (
            <div
              key={project.id}
              className={cn(
                'group flex items-center gap-3 rounded-lg border border-border/60 bg-black/15 p-2 transition-colors hover:border-border hover:bg-white/[0.03]',
                activeId === project.id && 'border-primary/30 bg-primary/[0.04]',
              )}
            >
              <div className="flex h-12 w-[68px] shrink-0 items-center justify-center overflow-hidden rounded border border-border/60 bg-[#0a0c0f]">
                {project.thumbnail ? (
                  <img src={project.thumbnail} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-2xs text-muted-foreground/40">no preview</span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                {editingId === project.id ? (
                  <div className="flex items-center gap-1">
                    <Input
                      autoFocus
                      value={editingName}
                      onChange={(event) => setEditingName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void commitRename(project);
                        if (event.key === 'Escape') setEditingId(null);
                      }}
                      className="h-7 text-xs"
                    />
                    <Button variant="ghost" size="icon-sm" onClick={() => void commitRename(project)} aria-label="Save name">
                      <Check className="h-3.5 w-3.5 text-success" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setEditingId(null)} aria-label="Cancel rename">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <p className="truncate text-[12.5px] font-medium text-foreground">{project.name}</p>
                )}
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">
                  {project.prompt || 'No prompt stored'}
                </p>
                <p className="mt-0.5 text-2xs text-muted-foreground/50">
                  Updated {formatRelative(project.updatedAt)}
                  {activeId === project.id && <Badge variant="primary" className="ml-2">Open</Badge>}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                {busyId === project.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                ) : confirmId === project.id ? (
                  <>
                    <Button variant="destructive" size="sm" onClick={() => void commitDelete(project)}>
                      Delete
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setConfirmId(null)} aria-label="Cancel delete">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Rename project"
                      onClick={() => {
                        setEditingId(project.id);
                        setEditingName(project.name);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete project"
                      onClick={() => setConfirmId(project.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="subtle" onClick={() => onOpenProject(project.id)}>
                      Open
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
