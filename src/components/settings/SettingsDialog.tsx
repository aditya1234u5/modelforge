import { AlertTriangle, CheckCircle2, Cpu, Database, KeyRound, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ServerHealth, SessionUser } from '@/types';
import { cn } from '@/lib/utils';

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/40 py-1.5 last:border-0">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className={cn('min-w-0 truncate text-[11.5px] text-foreground/90', mono && 'font-mono text-[11px]')}>
        {value}
      </span>
    </div>
  );
}

function Section({
  title,
  icon,
  status,
  children,
}: {
  title: string;
  icon: ReactNode;
  status?: { ok: boolean; label: string };
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border/70 bg-black/15 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
          <span className="text-muted-foreground">{icon}</span>
          {title}
        </h3>
        {status && (
          <Badge variant={status.ok ? 'success' : 'warning'}>
            {status.ok ? <CheckCircle2 className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
            {status.label}
          </Badge>
        )}
      </div>
      {children}
    </section>
  );
}

const ENV_SNIPPET = `# .env (server-side only)
AI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_VISION_MODEL=gpt-4o-mini`;

export interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  health: ServerHealth | null;
  healthError: string | null;
  user: SessionUser | null;
  onRefreshHealth: () => Promise<void>;
}

export function SettingsDialog({ open, onOpenChange, health, healthError, user, onRefreshHealth }: SettingsDialogProps) {
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    try {
      await onRefreshHealth();
    } finally {
      setRefreshing(false);
    }
  };

  const ai = health?.ai;
  const mode = health?.mode ?? (user?.mode === 'local' ? 'local' : 'cloud');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-8">
            <div>
              <DialogTitle>Settings &amp; diagnostics</DialogTitle>
              <DialogDescription>Server-side configuration for AI, storage and the CAD engine.</DialogDescription>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={() => void refresh()} aria-label="Re-check server">
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            </Button>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-2.5">
          {healthError && (
            <div className="rounded-md border border-destructive/35 bg-destructive/[0.07] px-3 py-2 text-[11px] leading-relaxed text-destructive-foreground/85">
              {healthError}
            </div>
          )}

          <Section
            title="AI provider"
            icon={<KeyRound className="h-3.5 w-3.5" />}
            status={{ ok: Boolean(ai?.configured), label: ai?.configured ? 'Configured' : 'Missing API key' }}
          >
            <Row label="Provider host" value={ai?.provider ?? 'unknown'} mono />
            <Row label="Text model" value={ai?.model ?? '—'} mono />
            <Row label="Vision model" value={ai?.visionModel ?? '—'} mono />
            <Row label="Requests" value="Server-side only" />
            {!ai?.configured && (
              <div className="mt-2.5 space-y-2">
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Add an OpenAI-compatible key to <span className="font-mono text-foreground/85">.env</span> at the
                  project root, then restart the server. The key never reaches the browser.
                </p>
                <pre className="overflow-x-auto rounded-md border border-border/60 bg-black/40 p-2.5 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                  {ENV_SNIPPET}
                </pre>
              </div>
            )}
          </Section>

          <Section
            title="Storage &amp; accounts"
            icon={<Database className="h-3.5 w-3.5" />}
            status={{ ok: mode === 'cloud', label: mode === 'cloud' ? 'Supabase' : 'Local mode' }}
          >
            <Row label="Project storage" value={health?.storage.provider === 'supabase' ? 'PostgreSQL (Supabase)' : 'data/local-projects.json'} />
            <Row label="Authentication" value={user?.mode === 'cloud' ? 'Supabase Auth' : 'Local workspace (no sign-in)'} />
            <Row label="Tables" value="projects · project_versions" mono />
            {mode === 'local' && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                To enable accounts and cross-device saves, add your Supabase URL, anon key and service-role key to{' '}
                <span className="font-mono text-foreground/85">.env</span>, run{' '}
                <span className="font-mono text-foreground/85">supabase/schema.sql</span> in the SQL editor, then
                restart the dev server.
              </p>
            )}
          </Section>

          <Section
            title="CAD engine"
            icon={<Cpu className="h-3.5 w-3.5" />}
            status={{ ok: true, label: 'In-browser' }}
          >
            <Row label="Compiler" value="OpenSCAD compiled to WebAssembly" />
            <Row label="Backend" value="manifold (STL) · projection (DXF)" />
            <Row label="Execution" value="Web Worker, 45 s timeout" />
            <Row label="Sandbox" value="No network, no filesystem, no import()" />
          </Section>

          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              API keys and the Supabase service-role key stay on the Node server. Generated OpenSCAD is validated and
              compiled inside an isolated worker, never on the host.
            </p>
          </div>

          <p className="flex items-center gap-1.5 text-2xs text-muted-foreground/60">
            <Server className="h-3 w-3" />
            API mode: <span className="font-mono">{mode}</span>
            {health && <> · health OK</>}
          </p>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
