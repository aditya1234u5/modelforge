import { AlertTriangle, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { ImageToCadDialog } from '@/components/image/ImageToCadDialog';
import { ImageGeneratorDialog } from '@/components/ai/ImageGeneratorDialog';
import { Sidebar } from '@/components/layout/Sidebar';
import { StatusBar } from '@/components/layout/StatusBar';
import { Topbar } from '@/components/layout/Topbar';
import { RightPanel, type InspectorTab } from '@/components/panels/RightPanel';
import { ProjectsDialog } from '@/components/projects/ProjectsDialog';
import { TemplatesDialog } from '@/components/projects/TemplatesDialog';
import { SettingsDialog } from '@/components/settings/SettingsDialog';
import { ToastProvider, useToast } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ViewportPanel } from '@/components/viewport/ViewportPanel';
import { useCadCompiler } from '@/hooks/useCadCompiler';
import { useProjectList } from '@/hooks/useProjectList';
import { api } from '@/lib/api';
import { refineModel } from '@/lib/refine';
import { StartScreen } from '@/components/start/StartScreen';
import { ChatPanel, type ChatMessage } from '@/components/panels/ChatPanel';
import { DEMO, DEMO_MESSAGE } from '@/lib/demo';
import { AuthProvider, useAuth } from '@/lib/auth';
import { downloadBytes, downloadText, safeFileName } from '@/lib/download';
import { extractParameters, updateParameter } from '@/lib/parameters';
import { TEMPLATES, type CadTemplate } from '@/lib/templates';
import { captureViewport } from '@/lib/thumbnail';
import { extractImportFilenames } from '@/lib/libraries';
import { cn } from '@/lib/utils';
import type {
  CadParameter,
  ExportFormat,
  GenerateResult,
  ModelMetrics,
  ProjectVersion,
  ViewSettings,
} from '@/types';

const DEFAULT_SETTINGS: ViewSettings = {
  viewMode: 'perspective',
  wireframe: false,
  showGrid: true,
  showAxes: true,
  color: '#b9c6d4',
  metalness: 0.25,
  roughness: 0.45,
  flatShading: false,
  resetToken: 0,
};

const INITIAL_TEMPLATE = TEMPLATES.find((template) => template.id === (DEMO ? 'mh60-wing' : 'mounting-box')) ?? TEMPLATES[0];

function Workspace() {
  const auth = useAuth();
  const { toast } = useToast();
  const { projects, loading: projectsLoading, error: projectsError, refresh: refreshProjects } = useProjectList(
    auth.user?.id,
  );
  const { state: compiler, compile, reset: resetCompiler } = useCadCompiler();

  const [code, setCode] = useState(INITIAL_TEMPLATE.code);
  const [prompt, setPrompt] = useState('');
  const [modelName, setModelName] = useState(INITIAL_TEMPLATE.name);
  const [summary, setSummary] = useState(INITIAL_TEMPLATE.description);
  const [projectName, setProjectName] = useState(INITIAL_TEMPLATE.name);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [saved, setSaved] = useState({ name: INITIAL_TEMPLATE.name, code: INITIAL_TEMPLATE.code });
  const [interacted, setInteracted] = useState(false);
  const [versions, setVersions] = useState<ProjectVersion[]>([]);

  const [settings, setSettings] = useState<ViewSettings>(DEFAULT_SETTINGS);
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [tab, setTab] = useState<InspectorTab>('parameters');

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [imageGenOpen, setImageGenOpen] = useState(false);

  const openImageGenerator = useCallback(() => {
    if (!auth.user) {
      setAuthOpen(true);
      return;
    }
    setImageGenOpen(true);
  }, [auth.user]);

  // Opening screen first; the editor appears once there is a model.
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stage, setStage] = useState<string | null>(null);
  const openEditor = useCallback(() => {
    setStarted(true);
    setSidebarCollapsed(true);
  }, []);

  // Undo/Redo history
  const [history, setHistory] = useState<string[]>([INITIAL_TEMPLATE.code]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const codeRef = useRef(code);
  const lastCompiled = useRef('');
  const meshFilesRef = useRef<Map<string, Uint8Array>>(new Map());

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  // Load mesh files referenced by import() statements
  useEffect(() => {
    const filenames = extractImportFilenames(code);
    const loadedFiles = new Map<string, Uint8Array>();

    const loadFiles = async () => {
      for (const filename of filenames) {
        try {
          const response = await fetch(`/meshes/${filename}`);
          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            loadedFiles.set(filename, new Uint8Array(arrayBuffer));
          }
        } catch {
          // Ignore missing files
        }
      }
      meshFilesRef.current = loadedFiles;
    };

    loadFiles();
  }, [code]);

  const parameters = useMemo(() => extractParameters(code), [code]);
  const dirty = projectId === null || code !== saved.code || projectName !== saved.name;
  const unsaved = Boolean(code.trim()) && dirty;
  const status: 'new' | 'saved' | 'dirty' = projectId === null ? 'new' : dirty ? 'dirty' : 'saved';

  /* ------------------------------------------------------------ compiling */

  const runCode = useCallback(
    (value?: string) => {
      const next = value ?? codeRef.current;
      if (!next.trim()) return;
      lastCompiled.current = next;
      void compile(next, 'stl', { meshFiles: meshFilesRef.current });
    },
    [compile],
  );

  useEffect(() => {
    if (!code.trim()) {
      lastCompiled.current = '';
      resetCompiler();
      return;
    }
    if (lastCompiled.current === code) return;
    const timer = window.setTimeout(() => {
      lastCompiled.current = code;
      void compile(code, 'stl', { meshFiles: meshFilesRef.current });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [code, compile, resetCompiler]);

  const handleMetrics = useCallback((next: ModelMetrics | null) => {
    setMetrics(next);
  }, []);

  const handleSettingsChange = useCallback((patch: Partial<ViewSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  // History management for undo/redo
  const pushHistory = useCallback((newCode: string) => {
    setHistory((prev) => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push(newCode);
      return newHistory.slice(-50); // Keep last 50 states
    });
    setHistoryIndex((prev) => Math.min(prev + 1, 49));
  }, [historyIndex]);

  const setCodeWithHistory = useCallback((newCode: string | ((prev: string) => string)) => {
    setCode((current) => {
      const next = typeof newCode === 'function' ? newCode(current) : newCode;
      if (next !== current) {
        pushHistory(next);
      }
      return next;
    });
  }, [pushHistory, historyIndex]);

  const handleParameterChange = useCallback((parameter: CadParameter, value: number | string) => {
    setCodeWithHistory((current) => updateParameter(current, parameter, value));
  }, [setCodeWithHistory]);

  /* ------------------------------------------------------------ projects */

  const applyGenerated = useCallback(
    (result: GenerateResult) => {
      openEditor();
      setCodeWithHistory(result.code);
      setModelName(result.name);
      setSummary(result.summary);
      setProjectName((current) => (projectId ? current : result.name));
      setSettings((current) => ({ ...current, resetToken: current.resetToken + 1 }));
      setTab('parameters');
      setGenerateError(null);
      if (result.notes.length > 0) {
        toast({ title: 'Model generated', description: result.notes.join(' · '), tone: 'success' });
      } else {
        toast({ title: 'Model generated', description: result.summary || result.name, tone: 'success' });
      }
    },
    [openEditor, projectId, toast, setCodeWithHistory],
  );

  const generate = useCallback(async (followUp?: string) => {
    const trimmed = (followUp ?? prompt).trim();
    if (!trimmed || generating) return;
    if (!auth.user) {
      setAuthOpen(true);
      return;
    }
    // From the opening screen this is a new model, not an edit of the one behind it.
    const current = started && code.trim() ? code : undefined;
    setGenerating(true);
    setGenerateError(null);
    setStage(null);
    setMessages((list) => [...(started ? list : []), { role: 'you', text: trimmed }]);
    try {
      const result = await api.generate(trimmed, current);
      const refined = await refineModel(result, trimmed, setStage);
      if (!started) {
        setProjectId(null);
        setVersions([]);
      }
      applyGenerated(refined);
      const reply = [refined.summary || refined.name, ...refined.notes].join('\n');
      setMessages((list) => [...list, { role: 'forge', text: reply }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Generation failed.';
      setGenerateError(message);
      setMessages((list) => [...list, { role: 'error', text: message }]);
    } finally {
      setGenerating(false);
      setStage(null);
    }
  }, [applyGenerated, auth.user, code, generating, prompt, started]);

  const handleFixError = useCallback(async (error: string) => {
    if (!auth.user) {
      setAuthOpen(true);
      return;
    }
    setGenerating(true);
    try {
      const result = await api.generate(
        `Fix this OpenSCAD compilation error: ${error}\n\nCurrent code:\n${code}`,
        code,
      );
      applyGenerated(result);
      toast({ title: 'Fix applied', description: 'The model has been regenerated with the fix.', tone: 'success' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Fix failed.';
      toast({ title: 'Fix failed', description: message, tone: 'error' });
    } finally {
      setGenerating(false);
    }
  }, [applyGenerated, auth.user, code, toast]);

  // Undo/Redo functions
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setCode(history[newIndex]);
    }
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setCode(history[newIndex]);
    }
  }, [history, historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const refreshVersions = useCallback(async (id: string) => {
    try {
      const detail = await api.getProject(id);
      setVersions(detail.versions);
    } catch {
      /* history is informational */
    }
  }, []);

  const save = useCallback(async () => {
    if (saving) return;
    if (!auth.user) {
      setAuthOpen(true);
      return;
    }
    if (!code.trim()) {
      toast({ title: 'Nothing to save', description: 'Generate a model or load a template first.' });
      return;
    }

    setSaving(true);
    const name = projectName.trim() || 'Untitled model';
    const thumbnail = captureViewport();

    try {
      if (projectId) {
        const updated = await api.updateProject(projectId, {
          name,
          prompt,
          description: summary,
          code,
          thumbnail,
        });
        setProjectName(updated.name);
        setSaved({ name: updated.name, code: updated.code });
        toast({ title: 'Project saved', description: updated.name, tone: 'success' });
        void refreshVersions(projectId);
      } else {
        const created = await api.createProject({
          name,
          prompt,
          description: summary,
          code,
          thumbnail,
        });
        setProjectId(created.id);
        setProjectName(created.name);
        setSaved({ name: created.name, code: created.code });
        setVersions([]);
        toast({ title: 'Project created', description: created.name, tone: 'success' });
      }
      await refreshProjects();
    } catch (error) {
      toast({
        title: 'Save failed',
        description: error instanceof Error ? error.message : 'Could not save the project.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }, [auth.user, code, projectId, projectName, prompt, refreshProjects, refreshVersions, saving, summary, toast]);

  const newProject = useCallback(() => {
    lastCompiled.current = '';
    setStarted(false);
    setMessages([]);
    setCode('');
    setPrompt('');
    setModelName('Untitled model');
    setSummary('');
    setProjectName('Untitled model');
    setProjectId(null);
    setSaved({ name: 'Untitled model', code: '' });
    setVersions([]);
    setGenerateError(null);
    setMetrics(null);
    setTab('parameters');
    setMobileNavOpen(false);
    resetCompiler();
      }, [resetCompiler, toast]);

  const openProject = useCallback(
    async (id: string) => {
      setProjectsOpen(false);
      setMobileNavOpen(false);
      try {
        const detail = await api.getProject(id);
        const project = detail.project;
        openEditor();
        setMessages([]);
        setCode(project.code);
        setPrompt(project.prompt);
        setProjectName(project.name);
        setModelName(project.name);
        setSummary(project.description ?? '');
        setProjectId(project.id);
        setSaved({ name: project.name, code: project.code });
        setVersions(detail.versions);
        setSettings((current) => ({ ...current, resetToken: current.resetToken + 1 }));
        setTab('parameters');
        toast({ title: 'Project opened', description: project.name });
      } catch (error) {
        toast({
          title: 'Could not open project',
          description: error instanceof Error ? error.message : 'Unknown error.',
          tone: 'error',
        });
      }
    },
    [openEditor, toast],
  );

  const renameProject = useCallback(
    async (id: string, name: string) => {
      try {
        const updated = await api.updateProject(id, { name });
        if (id === projectId) {
          setProjectName(updated.name);
          setSaved((current) => ({ ...current, name: updated.name }));
        }
        await refreshProjects();
        toast({ title: 'Project renamed', description: updated.name, tone: 'success' });
      } catch (error) {
        toast({
          title: 'Rename failed',
          description: error instanceof Error ? error.message : 'Unknown error.',
          tone: 'error',
        });
      }
    },
    [projectId, refreshProjects, toast],
  );

  const deleteProject = useCallback(
    async (id: string) => {
      try {
        await api.deleteProject(id);
        await refreshProjects();
        if (id === projectId) {
          newProject();
        }
        toast({ title: 'Project deleted', tone: 'success' });
      } catch (error) {
        toast({
          title: 'Delete failed',
          description: error instanceof Error ? error.message : 'Unknown error.',
          tone: 'error',
        });
      }
    },
    [newProject, projectId, refreshProjects, toast],
  );

  const renameCurrent = useCallback(
    (name: string) => {
      setProjectName(name);
      if (!projectId) return;
      void api
        .updateProject(projectId, { name })
        .then(() => {
          setSaved((current) => ({ ...current, name }));
          void refreshProjects();
        })
        .catch((error: unknown) => {
          toast({
            title: 'Rename failed',
            description: error instanceof Error ? error.message : 'Unknown error.',
            tone: 'error',
          });
        });
    },
    [projectId, refreshProjects, toast],
  );

  const restoreVersion = useCallback(
    (version: ProjectVersion) => {
      setCode(version.code);
      if (version.prompt) setPrompt(version.prompt);
      setTab('parameters');
      toast({
        title: 'Version restored',
        description: 'Save the project to keep this revision as the current one.',
        tone: 'success',
      });
    },
    [toast],
  );

  /* -------------------------------------------------------------- exports */

  const exportModel = useCallback(
    async (format: ExportFormat) => {
      if (exporting) return;
      if (!code.trim()) return;
      setExporting(format);
      const base = safeFileName(projectName || modelName || 'model');
      try {
        if (format === 'scad') {
          downloadText(`${base}.scad`, code, 'text/plain');
          toast({ title: 'SCAD exported', description: `${base}.scad`, tone: 'success' });
          return;
        }
        if (format === 'off') {
          const response = await compile(code, 'off', { silent: true, meshFiles: meshFilesRef.current });
          if (!response || !response.ok) {
            throw new Error(response?.error ?? 'The model could not be compiled for export.');
          }
          downloadBytes(`${base}.off`, response.output, 'application/octet-stream');
          toast({
            title: 'OFF exported',
            description: `${base}.off · ${(response.output.byteLength / 1024).toFixed(1)} KB`,
            tone: 'success',
          });
          return;
        }
        const response = await compile(code, format, { silent: true, meshFiles: meshFilesRef.current });
        if (!response || !response.ok) {
          throw new Error(response?.error ?? 'The model could not be compiled for export.');
        }
        if (format === 'stl') {
          downloadBytes(`${base}.stl`, response.output, 'model/stl');
        } else {
          downloadBytes(`${base}.dxf`, response.output, 'image/vnd.dxf');
        }
        toast({
          title: `${format.toUpperCase()} exported`,
          description: `${base}.${format} · ${(response.output.byteLength / 1024).toFixed(1)} KB`,
          tone: 'success',
        });
      } catch (error) {
        toast({
          title: 'Export failed',
          description: error instanceof Error ? error.message : 'Unknown error.',
          tone: 'error',
        });
      } finally {
        setExporting(null);
      }
    },
    [code, compile, exporting, modelName, projectName, toast],
  );

  const applyTemplate = useCallback(
    (template: CadTemplate) => {
      lastCompiled.current = '';
      openEditor();
      setMessages([]);
      setCodeWithHistory(template.code);
      setPrompt(template.prompt);
      setModelName(template.name);
      setSummary(template.description);
      setProjectName(template.name);
      setProjectId(null);
      setSaved({ name: template.name, code: template.code });
      setVersions([]);
      setTemplatesOpen(false);
      setTab('parameters');
      setGenerateError(null);
      setSettings((current) => ({ ...current, resetToken: current.resetToken + 1 }));
      toast({ title: 'Template loaded', description: `${template.name} · all dimensions are parametric` });
    },
    [openEditor, toast, setCodeWithHistory],
  );

  /* ---------------------------------------------------------- shortcuts */

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [save]);

  useEffect(() => {
    const markInteracted = (): void => setInteracted(true);
    window.addEventListener('pointerdown', markInteracted, { once: true });
    window.addEventListener('keydown', markInteracted, { once: true });
    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
    };
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent): void => {
      if (!unsaved || !interacted) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [unsaved, interacted]);

  useEffect(() => {
    if (!projectId) {
      setVersions([]);
      return;
    }
    void refreshVersions(projectId);
  }, [projectId, refreshVersions]);

  if (!auth.ready) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground">Starting ModelForge…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <div className={cn('flex h-full w-full', !started && 'invisible')}>
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((current) => !current)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        projects={projects}
        projectsLoading={projectsLoading}
        activeProjectId={projectId}
        onNewProject={newProject}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenProject={(id) => void openProject(id)}
        onOpenAuth={() => setAuthOpen(true)}
        user={auth.user}
        onSignOut={() => {
          void auth.signOut();
          newProject();
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          projectName={projectName}
          onRename={renameCurrent}
          status={status}
          saving={saving}
          onSave={() => void save()}
          onExport={(format) => void exportModel(format)}
          exporting={exporting}
          canExport={Boolean(code.trim())}
          user={auth.user}
          onOpenAuth={() => setAuthOpen(true)}
          onSignOut={() => {
            void auth.signOut();
            newProject();
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleInspector={() => setInspectorOpen((current) => !current)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onUndo={undo}
          onRedo={redo}
          onResetView={() => setSettings((current) => ({ ...current, resetToken: current.resetToken + 1 }))}
          onFrameModel={() => setSettings((current) => ({ ...current, resetToken: current.resetToken + 1 }))}
          canUndo={canUndo}
          canRedo={canRedo}
        />

        {DEMO && (
          <div className="border-b border-primary/30 bg-primary/10 px-3 py-1.5 text-2xs text-foreground/85">
            {DEMO_MESSAGE}{' '}
            <a className="underline" href="https://github.com/aditya1234u5/modelforge" target="_blank" rel="noreferrer">
              Get the code
            </a>
          </div>
        )}

        {auth.healthError && (
          <div className="flex items-center gap-2 border-b border-destructive/30 bg-destructive/[0.08] px-3 py-1.5 text-2xs text-destructive-foreground/85">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span className="truncate">API unreachable: {auth.healthError}</span>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
          <ChatPanel
            messages={messages}
            busy={generating}
            stage={stage}
            onSend={(text) => void generate(text)}
            onImage={() => (auth.user ? setImageOpen(true) : setAuthOpen(true))}
            onImageGenerator={openImageGenerator}
          />
          <main className="order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2">
            <ViewportPanel
              settings={settings}
              onSettingsChange={handleSettingsChange}
              compiler={compiler}
              metrics={metrics}
              onMetrics={handleMetrics}
              onOpenPrompt={() => {
                document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Describe the model to generate"]')?.focus();
              }}
              hasCode={Boolean(code.trim())}
              onFixError={handleFixError}
            />

          </main>

          <div
            className={cn(
              'order-3 absolute inset-0 z-30 w-full xl:static xl:z-auto xl:block xl:w-[384px] xl:shrink-0',
              inspectorOpen ? 'block' : 'hidden',
            )}
          >
            <RightPanel
              tab={tab}
              onTabChange={setTab}
              parameters={parameters}
              onParameterChange={handleParameterChange}
              code={code}
              onCodeChange={setCode}
              onRun={runCode}
              compiler={compiler}
              metrics={metrics}
              settings={settings}
              onSettingsChange={handleSettingsChange}
              modelName={modelName}
              summary={summary}
              onExport={(format) => void exportModel(format)}
              exporting={exporting}
              versions={versions}
              onRestoreVersion={restoreVersion}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        </div>

        <StatusBar compiler={compiler} parameterCount={parameters.length} user={auth.user} unsaved={unsaved} />
      </div>
      </div>

      {!started && (
        <StartScreen
          prompt={prompt}
          onPromptChange={setPrompt}
          onCreate={() => void generate()}
          onTemplate={(id) => {
            const template = TEMPLATES.find((item) => item.id === id);
            if (template) applyTemplate(template);
          }}
          onImage={() => (auth.user ? setImageOpen(true) : setAuthOpen(true))}
          onSkip={openEditor}
          busy={generating}
          stage={stage}
          error={generateError}
          notice={DEMO ? DEMO_MESSAGE : null}
        />
      )}

      <ProjectsDialog
        open={projectsOpen}
        onOpenChange={setProjectsOpen}
        projects={projects}
        loading={projectsLoading}
        error={projectsError}
        activeId={projectId}
        onRefresh={() => void refreshProjects()}
        onOpenProject={(id) => void openProject(id)}
        onDelete={deleteProject}
        onRename={renameProject}
        onCreate={() => {
          setProjectsOpen(false);
          newProject();
        }}
      />

      <TemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} onSelect={applyTemplate} />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        health={auth.health}
        healthError={auth.healthError}
        user={auth.user}
        onRefreshHealth={auth.refreshHealth}
      />

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />

      <ImageToCadDialog open={imageOpen} onOpenChange={setImageOpen} onGenerated={applyGenerated} />

      <ImageGeneratorDialog open={imageGenOpen} onOpenChange={setImageGenOpen} projectId={projectId ?? undefined} onImagesGenerated={urls => {
        // Could apply as texture or just notify
        console.log('Generated images:', urls);
      }} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TooltipProvider delayDuration={280}>
        <ToastProvider>
          <Workspace />
        </ToastProvider>
      </TooltipProvider>
    </AuthProvider>
  );
}