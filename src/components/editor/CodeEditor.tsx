import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const KEYWORDS = new Set([
  'module', 'function', 'if', 'else', 'for', 'let', 'each', 'true', 'false', 'undef', 'include', 'use', 'import',
  'return', 'assert', 'echo',
]);

const BUILTINS = new Set([
  'circle', 'square', 'cube', 'sphere', 'cylinder', 'polyhedron', 'polygon', 'text', 'linear_extrude',
  'rotate_extrude', 'translate', 'rotate', 'scale', 'resize', 'mirror', 'multmatrix', 'color', 'offset', 'hull',
  'minkowski', 'union', 'difference', 'intersection', 'projection', 'render', 'children', 'surface',
]);

const TOKEN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*")|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|(\$[A-Za-z_]\w*)|([A-Za-z_]\w*)/g;

function highlight(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  TOKEN.lastIndex = 0;

  for (const match of source.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) nodes.push(source.slice(lastIndex, index));

    const [text, comment, string, number, variable, identifier] = match;
    let className = '';

    if (comment) className = 'code-token-comment';
    else if (string) className = 'code-token-string';
    else if (number) className = 'code-token-number';
    else if (variable) className = 'code-token-variable';
    else if (identifier) {
      if (KEYWORDS.has(identifier)) className = 'code-token-keyword';
      else if (BUILTINS.has(identifier)) className = 'code-token-builtin';
      else if (source[index + identifier.length] === '(') className = 'code-token-call';
    }

    nodes.push(
      className ? (
        <span key={key++} className={className}>
          {text}
        </span>
      ) : (
        text
      ),
    );
    lastIndex = index + text.length;
  }

  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  readOnly?: boolean;
  className?: string;
}

export function CodeEditor({ value, onChange, onRun, readOnly = false, className }: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const tokens = useMemo(() => highlight(value), [value]);
  const lineCount = useMemo(() => value.split('\n').length, [value]);

  const syncScroll = (): void => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (preRef.current) {
      preRef.current.scrollTop = textarea.scrollTop;
      preRef.current.scrollLeft = textarea.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = textarea.scrollTop;
  };

  useEffect(() => {
    syncScroll();
  }, [value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      onRun?.();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className={cn('flex h-full min-h-0 overflow-hidden rounded-lg border border-border/70 bg-[#0a0c0f]', className)}>
      <div
        ref={gutterRef}
        aria-hidden
        className="code-surface w-9 shrink-0 select-none overflow-hidden border-r border-border/50 bg-black/30 py-3 pr-2 text-right text-muted-foreground/35"
      >
        {Array.from({ length: lineCount }, (_, index) => (
          <div key={index}>{index + 1}</div>
        ))}
      </div>

      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden
          className="code-surface code-layer pointer-events-none absolute inset-0 overflow-hidden text-foreground/90"
        >
          {tokens}
          {'\n'}
        </pre>
        <textarea
          ref={textareaRef}
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          wrap="off"
          onChange={(event) => onChange(event.target.value)}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          aria-label="OpenSCAD source code"
          className={cn(
            'code-surface code-layer absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent text-transparent caret-primary outline-none',
            'selection:bg-primary/25',
          )}
        />
      </div>
    </div>
  );
}
