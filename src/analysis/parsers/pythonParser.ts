import type { ClassSymbol, FunctionSymbol } from '../types';
import type {
  ParsedImportEntry,
  ParsedLocalDeclaration,
  ParsedModuleResult,
  UnreachableSpan,
} from './jsTsParser';

function stripPythonCommentsAndStrings(line: string): string {
  // Remove trailing comment outside quotes
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const prev = i > 0 ? line[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
    else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}

export function parsePythonModule(content: string): ParsedModuleResult {
  const rawLines = content.split(/\r?\n/);
  const loc = Math.max(
    1,
    rawLines.filter((l) => {
      const t = l.trim();
      return t.length > 0 && !t.startsWith('#');
    }).length,
  );

  const imports: ParsedImportEntry[] = [];
  const exports = new Set<string>();
  const functions: FunctionSymbol[] = [];
  const classes: ClassSymbol[] = [];
  const localDeclarations: ParsedLocalDeclaration[] = [];
  const referencedIdentifiers = new Set<string>();
  const unreachableSpans: UnreachableSpan[] = [];

  let hasDynamicPatterns = false;
  let hasDecorators = false;
  let pendingDecorators: string[] = [];

  interface ActiveBlock {
    kind: 'def' | 'class';
    name: string;
    indent: number;
    startLine: number;
    params: number;
    complexity: number;
    maxNesting: number;
    methodCount: number;
    complexityLines: number[];
    calls: Set<string>;
    decorators: string[];
    terminatedIndent: number | null;
  }

  const stack: ActiveBlock[] = [];
  let topLevelTerminated = false;

  const closeBlocksAbove = (indent: number, endLine: number) => {
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      const blk = stack.pop()!;
      const actualEnd = Math.max(blk.startLine, endLine);
      if (blk.kind === 'def') {
        functions.push({
          name: blk.name,
          line: blk.startLine,
          endLine: actualEnd,
          loc: actualEnd - blk.startLine + 1,
          params: blk.params,
          complexity: blk.complexity,
          maxNesting: blk.maxNesting,
          exported: !blk.name.startsWith('_'),
          calls: Array.from(blk.calls),
          complexityLines: blk.complexityLines,
        });
      } else {
        classes.push({
          name: blk.name,
          line: blk.startLine,
          endLine: actualEnd,
          loc: actualEnd - blk.startLine + 1,
          methodCount: blk.methodCount,
          exported: !blk.name.startsWith('_'),
          decorators: blk.decorators,
        });
      }
    }
  };

  // Detect __all__ = [...]
  const allMatch = content.match(/__all__\s*=\s*\[([\s\S]*?)\]/);
  if (allMatch) {
    const names = allMatch[1].match(/['"]([A-Za-z_]\w*)['"]/g);
    names?.forEach((n) => exports.add(n.slice(1, -1)));
  }

  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const raw = rawLines[i];
    const clean = stripPythonCommentsAndStrings(raw);
    const trimmed = clean.trim();
    if (!trimmed) continue;

    const indent = raw.search(/\S/);
    if (indent === -1) continue;

    // Close completed def/class blocks
    closeBlocksAbove(indent, lineNo - 1);

    // Check unreachable statements in active block
    const currentDef = [...stack].reverse().find((b) => b.kind === 'def');
    if (currentDef && currentDef.terminatedIndent !== null) {
      if (indent === currentDef.terminatedIndent) {
        unreachableSpans.push({
          line: lineNo,
          summary: 'Python statement follows unconditional return/raise/break/continue.',
        });
        currentDef.terminatedIndent = null;
      } else if (indent < currentDef.terminatedIndent) {
        currentDef.terminatedIndent = null;
      }
    } else if (indent === 0 && topLevelTerminated) {
      unreachableSpans.push({
        line: lineNo,
        summary: 'Top-level statement follows unconditional raise/return.',
      });
      topLevelTerminated = false;
    }

    // Track decorators
    if (trimmed.startsWith('@')) {
      hasDecorators = true;
      pendingDecorators.push(trimmed.slice(1).split('(')[0].trim());
      continue;
    }

    // Dynamic reflection checks
    if (/\b(importlib|__import__|getattr|setattr|exec|eval)\b/.test(trimmed)) {
      hasDynamicPatterns = true;
    }

    // Parse imports
    const fromMatch = trimmed.match(/^from\s+(\.{0,3}[\w.]*)\s+import\s+(.+)$/);
    if (fromMatch) {
      const modRaw = fromMatch[1];
      let specifier = '';
      if (modRaw.startsWith('..')) {
        specifier = '../' + modRaw.slice(2).replace(/\./g, '/');
      } else if (modRaw.startsWith('.')) {
        specifier = './' + modRaw.slice(1).replace(/\./g, '/');
      } else {
        specifier = './' + modRaw.replace(/\./g, '/');
      }

      const rhs = fromMatch[2].replace(/[()]/g, '');
      const importedNames = rhs
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [imp, locName] = part.split(/\s+as\s+/).map((s) => s.trim());
          return { imported: imp, local: locName || imp, line: lineNo };
        });

      imports.push({
        specifier: specifier.replace(/\/$/, '') || './__init__',
        importedNames,
        line: lineNo,
        isDynamic: false,
      });
      pendingDecorators = [];
      continue;
    }

    const importMatch = trimmed.match(/^import\s+(.+)$/);
    if (importMatch) {
      const parts = importMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
      for (const p of parts) {
        const [mod, alias] = p.split(/\s+as\s+/).map((s) => s.trim());
        imports.push({
          specifier: './' + mod.replace(/\./g, '/'),
          importedNames: [{ imported: '*', local: alias || mod.split('.')[0], line: lineNo }],
          line: lineNo,
          isDynamic: false,
        });
      }
      pendingDecorators = [];
      continue;
    }

    // Function definitions
    const defMatch = trimmed.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/);
    if (defMatch) {
      const fnName = defMatch[1];
      const paramStr = defMatch[2].trim();
      const params = paramStr
        ? paramStr
            .split(',')
            .map((p) => p.trim())
            .filter((p) => p && p !== 'self' && p !== 'cls').length
        : 0;

      const parentClass = [...stack].reverse().find((b) => b.kind === 'class');
      if (parentClass) parentClass.methodCount++;

      const isTopLevel = indent === 0;
      const exported = isTopLevel && !fnName.startsWith('_');
      if (exported) exports.add(fnName);

      if (isTopLevel) {
        localDeclarations.push({
          name: fnName,
          kind: 'function',
          line: lineNo,
          exported,
          hasDecorator: pendingDecorators.length > 0,
        });
      }

      stack.push({
        kind: 'def',
        name: fnName,
        indent,
        startLine: lineNo,
        params,
        complexity: 1,
        maxNesting: 0,
        methodCount: 0,
        complexityLines: [],
        calls: new Set(),
        decorators: pendingDecorators,
        terminatedIndent: null,
      });
      pendingDecorators = [];
      continue;
    }

    // Class definitions
    const classMatch = trimmed.match(/^class\s+([A-Za-z_]\w*)/);
    if (classMatch) {
      const clsName = classMatch[1];
      const isTopLevel = indent === 0;
      const exported = isTopLevel && !clsName.startsWith('_');
      if (exported) exports.add(clsName);

      if (isTopLevel) {
        localDeclarations.push({
          name: clsName,
          kind: 'class',
          line: lineNo,
          exported,
          hasDecorator: pendingDecorators.length > 0,
        });
      }

      stack.push({
        kind: 'class',
        name: clsName,
        indent,
        startLine: lineNo,
        params: 0,
        complexity: 1,
        maxNesting: 0,
        methodCount: 0,
        complexityLines: [],
        calls: new Set(),
        decorators: pendingDecorators,
        terminatedIndent: null,
      });
      pendingDecorators = [];
      continue;
    }

    pendingDecorators = [];

    // Collect top-level assignments as variable declarations
    if (indent === 0) {
      const assignMatch = trimmed.match(/^([A-Za-z_]\w*)\s*(?::[^=]+)?=/);
      if (assignMatch && assignMatch[1] !== '__all__') {
        const varName = assignMatch[1];
        if (!varName.startsWith('_')) exports.add(varName);
        localDeclarations.push({
          name: varName,
          kind: 'variable',
          line: lineNo,
          exported: !varName.startsWith('_'),
          hasDecorator: false,
        });
      }
    }

    // Collect identifiers referenced on this line
    const idMatches = trimmed.matchAll(/\b([A-Za-z_]\w*)\b/g);
    for (const im of idMatches) {
      referencedIdentifiers.add(im[1]);
    }

    // Complexity & call tracking inside active def
    if (currentDef) {
      const relDepth = Math.max(0, Math.floor((indent - currentDef.indent) / 4));
      if (relDepth > currentDef.maxNesting) currentDef.maxNesting = relDepth;

      const branchMatches = trimmed.match(/\b(if|elif|for|while|except|and|or)\b/g);
      if (branchMatches) {
        currentDef.complexity += branchMatches.length;
        currentDef.complexityLines.push(lineNo);
      }

      const callMatches = trimmed.matchAll(/\b([A-Za-z_]\w*)\s*\(/g);
      for (const cm of callMatches) {
        currentDef.calls.add(cm[1]);
      }

      if (/^(return|raise|break|continue)\b/.test(trimmed)) {
        currentDef.terminatedIndent = indent;
      }
    } else if (indent === 0 && /^raise\b/.test(trimmed)) {
      topLevelTerminated = true;
    }
  }

  closeBlocksAbove(0, rawLines.length);

  const fnComplexitySum = functions.reduce((acc, f) => acc + Math.max(0, f.complexity - 1), 0);
  const maxNesting = functions.reduce((acc, f) => Math.max(acc, f.maxNesting), 0);
  const fileComplexity = Math.max(
    2,
    Math.min(100, Math.round(2 + fnComplexitySum * 1.9 + Math.sqrt(loc) * 1.1)),
  );

  return {
    imports,
    exports: Array.from(exports),
    functions,
    classes,
    localDeclarations,
    referencedIdentifiers,
    unreachableSpans,
    hasDynamicPatterns,
    hasDecorators,
    parseFallback: false,
    loc,
    complexity: fileComplexity,
    maxNesting,
  };
}
