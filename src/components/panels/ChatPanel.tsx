import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Send, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ChatMessage {
  role: 'you' | 'forge' | 'error';
  text: string;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  busy: boolean;
  stage: string | null;
  onSend: (text: string) => void;
  onImage: () => void;
  onImageGenerator: () => void;
}

/** Conversation beside the model: each message refines the current part. */
export function ChatPanel({ messages, busy, stage, onSend, onImage, onImageGenerator }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, stage]);

  const send = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    onSend(text);
  };

  return (
    <aside className="order-2 flex h-64 shrink-0 flex-col border-t border-border bg-card lg:order-1 lg:h-auto lg:w-[320px] lg:border-r lg:border-t-0">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-muted-foreground">Ask for a change, such as “make the walls thicker”.</p>
        )}
        {messages.map((message, index) => (
          <p
            key={index}
            className={cn(
              'whitespace-pre-wrap break-words rounded-xl px-3 py-2',
              message.role === 'you' && 'ml-6 bg-secondary text-foreground',
              message.role === 'forge' && 'text-foreground/85',
              message.role === 'error' && 'border border-destructive/40 text-destructive-foreground',
            )}
          >
            {message.text}
          </p>
        ))}
        {busy && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {stage ?? 'Writing the code'}
          </p>
        )}
        <div ref={end} />
      </div>
      <div className="flex gap-2 border-t border-border p-3">
        <button type="button" onClick={onImage} aria-label="Start from a photo" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border">
          <ImagePlus className="h-4 w-4" />
        </button>
        <button type="button" onClick={onImageGenerator} aria-label="Generate an image" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border">
          <Sparkles className="h-4 w-4" />
        </button>
        <input
          aria-label="Describe the model to generate"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) send();
          }}
          placeholder="Ask for a change…"
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
        />
        <button type="button" onClick={send} disabled={busy || !draft.trim()} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-50">
          <Send className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
