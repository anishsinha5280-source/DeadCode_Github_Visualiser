import type { DuplicateBlock, ModuleNode } from '../types';

const WINDOW_SIZE = 6;
const MIN_TOKENS_IN_WINDOW = 22;

function normalizeCodeLine(line: string): string {
  const withoutComments = line.replace(/\/\/.*$/, '').replace(/#.*$/, '').trim();
  if (!withoutComments) return '';
  // Skip pure import lines & single braces so boilerplate doesn't produce false positives
  if (/^(import|from|export\s+\{)\b/.test(withoutComments)) return '';
  if (/^[{}()[\];,]+$/.test(withoutComments)) return '';

  return withoutComments
    .replace(/(['"`])(?:(?=(\\?))\2.)*?\1/g, '$STR')
    .replace(/\b\d+(\.\d+)?\b/g, '$NUM')
    .replace(/\s+/g, ' ');
}

function tokenizeLine(normalized: string): string[] {
  return normalized.match(/[A-Za-z_$][\w$]*|\$[A-Z]+|[{}()[\].,:;+-/*=<>!&|]+/g) || [];
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersect = 0;
  for (const t of setA) {
    if (setB.has(t)) intersect++;
  }
  return intersect / (setA.size + setB.size - intersect);
}

export function detectDuplicates(nodes: ModuleNode[]): {
  blocks: DuplicateBlock[];
  estimatedDuplicationPct: number;
} {
  const codeNodes = nodes.filter(
    (n) => n.analysisCapability !== 'inventory-only' && n.content.length > 0,
  );

  // 1. Rolling normalized line-window exact block detector
  interface LineEntry {
    origLine: number;
    norm: string;
    tokens: number;
  }
  const fileEntries = new Map<string, LineEntry[]>();
  const windowMap = new Map<
    string,
    Array<{ file: string; startIdx: number; startLine: number; endLine: number }>
  >();

  for (const node of codeNodes) {
    const rawLines = node.content.split(/\r?\n/);
    const entries: LineEntry[] = [];
    for (let i = 0; i < rawLines.length; i++) {
      const norm = normalizeCodeLine(rawLines[i]);
      if (!norm) continue;
      entries.push({
        origLine: i + 1,
        norm,
        tokens: tokenizeLine(norm).length,
      });
    }
    fileEntries.set(node.id, entries);

    if (entries.length < WINDOW_SIZE) continue;
    for (let i = 0; i <= entries.length - WINDOW_SIZE; i++) {
      const slice = entries.slice(i, i + WINDOW_SIZE);
      const tokenSum = slice.reduce((acc, s) => acc + s.tokens, 0);
      if (tokenSum < MIN_TOKENS_IN_WINDOW) continue;
      const key = slice.map((s) => s.norm).join('\n');
      const list = windowMap.get(key) || [];
      list.push({
        file: node.id,
        startIdx: i,
        startLine: slice[0].origLine,
        endLine: slice[slice.length - 1].origLine,
      });
      windowMap.set(key, list);
    }
  }

  const blocks: DuplicateBlock[] = [];
  const seenPairs = new Set<string>();
  const rawContentByFile = new Map(codeNodes.map((n) => [n.id, n.content.split(/\r?\n/)]));
  let duplicatedLineCount = 0;

  for (const occurrences of windowMap.values()) {
    if (occurrences.length < 2) continue;
    for (let a = 0; a < occurrences.length; a++) {
      for (let b = a + 1; b < occurrences.length; b++) {
        const occA = occurrences[a];
        const occB = occurrences[b];
        if (occA.file === occB.file && Math.abs(occA.startLine - occB.startLine) < WINDOW_SIZE) {
          continue;
        }
        const pairKey = [
          `${occA.file}:${Math.floor(occA.startLine / WINDOW_SIZE)}`,
          `${occB.file}:${Math.floor(occB.startLine / WINDOW_SIZE)}`,
        ]
          .sort()
          .join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const linesA = rawContentByFile.get(occA.file) || [];
        const linesB = rawContentByFile.get(occB.file) || [];
        const snippetA = linesA.slice(occA.startLine - 1, occA.endLine).join('\n');
        const snippetB = linesB.slice(occB.startLine - 1, occB.endLine).join('\n');
        const spanLines = Math.max(occA.endLine - occA.startLine + 1, WINDOW_SIZE);
        duplicatedLineCount += spanLines;

        blocks.push({
          id: `dup-${blocks.length + 1}`,
          kind: 'exact-block',
          fileA: occA.file,
          lineA: occA.startLine,
          endLineA: occA.endLine,
          fileB: occB.file,
          lineB: occB.startLine,
          endLineB: occB.endLine,
          similarity: 100,
          lineCount: spanLines,
          snippetA,
          snippetB,
          methodology:
            'Normalized 6-line rolling token window (literals replaced with $STR/$NUM, comments & trivial imports excluded).',
        });
      }
    }
  }

  // 2. Similar function detection (>= 7 lines, >= 80% token similarity across different locations)
  interface FnTokens {
    file: string;
    name: string;
    line: number;
    endLine: number;
    loc: number;
    tokens: string[];
    snippet: string;
  }

  const fnItems: FnTokens[] = [];
  for (const node of codeNodes) {
    const fileLines = rawContentByFile.get(node.id) || [];
    for (const fn of node.functions) {
      if (fn.loc < 7) continue;
      const snippet = fileLines.slice(fn.line - 1, fn.endLine).join('\n');
      const norm = snippet
        .split(/\r?\n/)
        .map(normalizeCodeLine)
        .filter(Boolean)
        .join(' ');
      const tokens = tokenizeLine(norm);
      if (tokens.length < 20) continue;
      fnItems.push({
        file: node.id,
        name: fn.name,
        line: fn.line,
        endLine: fn.endLine,
        loc: fn.loc,
        tokens,
        snippet,
      });
    }
  }

  for (let i = 0; i < fnItems.length && blocks.length < 40; i++) {
    for (let j = i + 1; j < fnItems.length && blocks.length < 40; j++) {
      const a = fnItems[i];
      const b = fnItems[j];
      if (a.file === b.file && a.line === b.line) continue;
      if (Math.abs(a.tokens.length - b.tokens.length) > Math.max(a.tokens.length, b.tokens.length) * 0.35) {
        continue;
      }
      const sim = jaccardSimilarity(a.tokens, b.tokens);
      if (sim >= 0.8) {
        blocks.push({
          id: `dup-${blocks.length + 1}`,
          kind: 'similar-function',
          fileA: a.file,
          lineA: a.line,
          endLineA: a.endLine,
          fileB: b.file,
          lineB: b.line,
          endLineB: b.endLine,
          symbolA: a.name,
          symbolB: b.name,
          similarity: Math.round(sim * 100),
          lineCount: Math.round((a.loc + b.loc) / 2),
          snippetA: a.snippet,
          snippetB: b.snippet,
          methodology:
            'Normalized function-body Jaccard token similarity (>= 80% overlap on functions >= 7 lines).',
        });
      }
    }
  }

  const totalLoc = codeNodes.reduce((s, n) => s + n.loc, 0);
  const estimatedDuplicationPct =
    totalLoc > 0 ? Math.min(100, Math.round((duplicatedLineCount / totalLoc) * 1000) / 10) : 0;

  return {
    blocks: blocks.slice(0, 40),
    estimatedDuplicationPct,
  };
}
