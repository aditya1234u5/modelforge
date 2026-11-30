import { AlertTriangle, Loader2, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup';

export interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AuthDialog({ open, onOpenChange }: AuthDialogProps) {
  const { signIn, signUp, mode: workspaceMode, cloudMessages } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { needsConfirmation } = await signUp(email.trim(), password);
        if (needsConfirmation) {
          setNotice('Check your email to confirm the account, then sign in.');
        } else {
          onOpenChange(false);
        }
      } else {
        await signIn(email.trim(), password);
        onOpenChange(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const localMode = workspaceMode === 'local';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{localMode ? 'Local workspace' : mode === 'signin' ? 'Sign in' : 'Create account'}</DialogTitle>
          <DialogDescription>
            {localMode
              ? 'Accounts are optional in local mode. Projects are stored on this machine.'
              : 'Cloud saves use Supabase auth. Your password is never sent to the ModelForge API.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {localMode ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.05] px-3 py-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Everything already works: projects are persisted by the Node server in{' '}
                  <span className="font-mono text-foreground/85">data/local-projects.json</span>. No sign-in needed.
                </p>
              </div>
              <div className="space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                <p className="font-medium text-foreground">Enable accounts and cloud saves:</p>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>Create a Supabase project.</li>
                  <li>
                    Run <span className="font-mono text-foreground/85">supabase/schema.sql</span> in the SQL editor.
                  </li>
                  <li>
                    Add the project URL, anon key and service-role key to{' '}
                    <span className="font-mono text-foreground/85">.env</span>.
                  </li>
                  <li>Restart the dev server and reload this page.</li>
                </ol>
              </div>
            </div>
          ) : (
            <form onSubmit={(event) => void submit(event)} className="space-y-3">
              {cloudMessages && (
                <div className="flex items-start gap-2 rounded-md border border-warning/35 bg-warning/[0.07] px-2.5 py-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  <p className="text-[11px] leading-relaxed text-warning/90">{cloudMessages}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border/60 bg-black/25 p-0.5">
                {(['signin', 'signup'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setMode(value);
                      setError(null);
                      setNotice(null);
                    }}
                    className={cn(
                      'rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
                      mode === value
                        ? 'bg-white/[0.07] text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {value === 'signin' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-email">Email</Label>
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@studio.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password">Password</Label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 6 characters"
                />
              </div>

              {error && (
                <p className="rounded-md border border-destructive/35 bg-destructive/[0.07] px-2.5 py-2 text-[11px] leading-relaxed text-destructive-foreground/85">
                  {error}
                </p>
              )}
              {notice && (
                <p className="rounded-md border border-success/35 bg-success/[0.07] px-2.5 py-2 text-[11px] leading-relaxed text-success">
                  {notice}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={busy || !email || password.length < 6}>
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : mode === 'signin' ? (
                  <LogIn className="h-3.5 w-3.5" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                {mode === 'signin' ? 'Sign in' : 'Create account'}
              </Button>
            </form>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
