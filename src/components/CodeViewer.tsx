import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { SupportedLanguage } from '../analysis/types';

interface CodeViewerProps {
  code: string;
  language: SupportedLanguage;
  highlightLines?: Set<number>;
  jumpToLine?: number | null;
  maxHeight?: string;
}

const KEYWORDS = new Set([
  'import',
  'export',
  'from',
  'default',
  'as',
  'const',
  'let',
  'var',
  'function',
  'async',
  'await',
  'return',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'break',
  'continue',
  'try',
  'catch',
  'finally',
  'throw',
  'class',
  'extends',
  'implements',
  'interface',
  'type',
  'enum',
  'new',
  'typeof',
  'void',
  'def',
  'elif',
  'except',
  'raise',
  'with',
  'yield',
  'pass',
  'True',
  'False',
  'None',
  'true',
  'false',
  'null',
  'undefined',
]);

function tokenizeLine(line: string, isPython: boolean): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = isPython
    ? /(#.*$)|(['"][^'"]*['"])|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/gm
    : /(\/\/.*$)|(['"`][^'"`]*['"`])|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_$][\w$]*)\b/gm;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const [full, comment, str, num, ident] = match;
    if (comment) {
      tokens.push(
        <span key={keyIdx++} style={{ color: '#6E6B63', fontStyle: 'italic' }}>
          {full}
        </span>,
      );
    } else if (str) {
      tokens.push(
        <span key={keyIdx++} style={{ color: '#A6E3A1' }}>
          {full}
        </span>,
      );
    } else if (num) {
      tokens.push(
        <span key={keyIdx++} style={{ color: '#F5A623' }}>
          {full}
        </span>,
      );
    } else if (ident) {
      if (KEYWORDS.has(ident)) {
        tokens.push(
          <span key={keyIdx++} style={{ color: '#38E8FF' }}>
            {full}
          </span>,
        );
      } else if (/^[A-Z]/.test(ident)) {
        tokens.push(
          <span key={keyIdx++} style={{ color: '#F5D08A' }}>
            {full}
          </span>,
        );
      } else {
        tokens.push(full);
      }
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }
  return tokens.length > 0 ? tokens : [' '];
}

export function CodeViewer({
  code,
  language,
  highlightLines,
  jumpToLine,
  maxHeight = '100%',
}: CodeViewerProps) {
  const containerRef = useRef<HTMLPreElement>(null);
  const lines = useMemo(() => code.split(/\r?\n/), [code]);
  const isPython = language === 'Python';

  useEffect(() => {
    if (!jumpToLine || !containerRef.current) return;
    const row = containerRef.current.querySelector<HTMLElement>(
      `[data-line-number="${jumpToLine}"]`,
    );
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [jumpToLine]);

  return (
    <pre
      ref={containerRef}
      style={{
        margin: 0,
        padding: '0.85rem 1rem',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.75rem',
        lineHeight: 1.58,
        color: 'var(--ink-warm)',
        background: '#090A0C',
        minHeight: '100%',
        maxHeight,
        overflow: 'auto',
      }}
    >
      {lines.map((line, i) => {
        const lineNo = i + 1;
        const isTarget = jumpToLine === lineNo;
        const isHighlighted = highlightLines?.has(lineNo) || isTarget;
        return (
          <div
            key={lineNo}
            data-line-number={lineNo}
            style={{
              display: 'flex',
              gap: '0.9rem',
              paddingInline: '0.35rem',
              background: isTarget
                ? 'rgba(56, 232, 255, 0.16)'
                : isHighlighted
                  ? 'rgba(245, 166, 35, 0.12)'
                  : 'transparent',
              borderLeft: isTarget
                ? '2px solid var(--accent-cyan)'
                : isHighlighted
                  ? '2px solid var(--accent-amber)'
                  : '2px solid transparent',
            }}
          >
            <span
              className="tabular-nums"
              style={{
                color: isHighlighted ? 'var(--accent-cyan)' : 'var(--ink-faint)',
                minWidth: '2.25rem',
                textAlign: 'right',
                userSelect: 'none',
                flexShrink: 0,
              }}
            >
              {lineNo}
            </span>
            <span style={{ whiteSpace: 'pre' }}>{tokenizeLine(line, isPython)}</span>
          </div>
        );
      })}
    </pre>
  );
}
