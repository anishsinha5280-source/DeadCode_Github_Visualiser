import { Parser } from 'acorn';
import tsPlugin from 'acorn-typescript';
import type { ClassSymbol, FunctionSymbol } from '../types';

const TsJsParser = Parser.extend(tsPlugin() as unknown as Parameters<typeof Parser.extend>[0]);

export interface ParsedImportEntry {
  specifier: string;
  importedNames: Array<{ imported: string; local: string; line: number }>;
  line: number;
  isDynamic: boolean;
}

export interface ParsedLocalDeclaration {
  name: string;
  kind: 'function' | 'class' | 'variable';
  line: number;
  exported: boolean;
  hasDecorator: boolean;
}

export interface UnreachableSpan {
  line: number;
  summary: string;
}

export interface ParsedModuleResult {
  imports: ParsedImportEntry[];
  exports: string[];
  functions: FunctionSymbol[];
  classes: ClassSymbol[];
  localDeclarations: ParsedLocalDeclaration[];
  referencedIdentifiers: Set<string>;
  unreachableSpans: UnreachableSpan[];
  hasDynamicPatterns: boolean;
  hasDecorators: boolean;
  parseFallback: boolean;
  loc: number;
  complexity: number;
  maxNesting: number;
}

interface AstNode {
  type: string;
  start?: number;
  end?: number;
  loc?: { start: { line: number; column: number }; end: { line: number; column: number } };
  [key: string]: unknown;
}

function isAstNode(val: unknown): val is AstNode {
  return Boolean(val && typeof val === 'object' && typeof (val as AstNode).type === 'string');
}

function getLine(node: AstNode): number {
  return node.loc?.start.line ?? 1;
}

function getEndLine(node: AstNode): number {
  return node.loc?.end.line ?? getLine(node);
}

function extractBindingNames(pattern: unknown, out: string[]): void {
  if (!isAstNode(pattern)) return;
  switch (pattern.type) {
    case 'Identifier':
      if (typeof pattern.name === 'string') out.push(pattern.name);
      break;
    case 'ObjectPattern':
      if (Array.isArray(pattern.properties)) {
        for (const prop of pattern.properties) {
          if (isAstNode(prop)) {
            if (prop.type === 'RestElement') extractBindingNames(prop.argument, out);
            else extractBindingNames(prop.value, out);
          }
        }
      }
      break;
    case 'ArrayPattern':
      if (Array.isArray(pattern.elements)) {
        for (const el of pattern.elements) extractBindingNames(el, out);
      }
      break;
    case 'AssignmentPattern':
      extractBindingNames(pattern.left, out);
      break;
    case 'RestElement':
      extractBindingNames(pattern.argument, out);
      break;
  }
}

function measureFunctionMetrics(
  fnNode: AstNode,
  name: string,
  exported: boolean,
): FunctionSymbol {
  const startLine = getLine(fnNode);
  const endLine = getEndLine(fnNode);
  const params = Array.isArray(fnNode.params) ? fnNode.params.length : 0;

  let complexity = 1;
  let maxNesting = 0;
  const complexityLines = new Set<number>();
  const calls = new Set<string>();

  const NESTING_TYPES = new Set([
    'IfStatement',
    'ForStatement',
    'ForInStatement',
    'ForOfStatement',
    'WhileStatement',
    'DoWhileStatement',
    'SwitchStatement',
    'TryStatement',
  ]);

  const BRANCH_TYPES = new Set([
    'IfStatement',
    'ForStatement',
    'ForInStatement',
    'ForOfStatement',
    'WhileStatement',
    'DoWhileStatement',
    'CatchClause',
    'ConditionalExpression',
  ]);

  function walkFn(node: unknown, depth: number) {
    if (!isAstNode(node)) return;

    // Do not double-count nested inner function bodies inside outer complexity
    if (
      node !== fnNode &&
      (node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression')
    ) {
      return;
    }

    let nextDepth = depth;
    if (NESTING_TYPES.has(node.type)) {
      nextDepth = depth + 1;
      if (nextDepth > maxNesting) maxNesting = nextDepth;
    }

    if (BRANCH_TYPES.has(node.type)) {
      complexity++;
      complexityLines.add(getLine(node));
    } else if (node.type === 'SwitchCase' && node.test) {
      complexity++;
      complexityLines.add(getLine(node));
    } else if (
      node.type === 'LogicalExpression' &&
      (node.operator === '&&' || node.operator === '||' || node.operator === '??')
    ) {
      complexity++;
      complexityLines.add(getLine(node));
    } else if (node.type === 'CallExpression' && isAstNode(node.callee)) {
      if (node.callee.type === 'Identifier' && typeof node.callee.name === 'string') {
        calls.add(node.callee.name);
      } else if (
        node.callee.type === 'MemberExpression' &&
        isAstNode(node.callee.property) &&
        typeof node.callee.property.name === 'string'
      ) {
        calls.add(node.callee.property.name);
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) walkFn(item, nextDepth);
      } else if (isAstNode(val)) {
        walkFn(val, nextDepth);
      }
    }
  }

  walkFn(fnNode.body ?? fnNode, 0);

  return {
    name,
    line: startLine,
    endLine,
    loc: Math.max(1, endLine - startLine + 1),
    params,
    complexity,
    maxNesting,
    exported,
    calls: Array.from(calls),
    complexityLines: Array.from(complexityLines).sort((a, b) => a - b),
  };
}

function regexFallbackParse(content: string): ParsedModuleResult {
  const lines = content.split(/\r?\n/);
  const loc = lines.filter((l) => l.trim().length > 0 && !l.trim().startsWith('//')).length;
  const imports: ParsedImportEntry[] = [];
  const exports = new Set<string>();

  const importRe = /(?:import|export)\s+(?:type\s+)?(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(content)) !== null) {
    const line = content.slice(0, m.index).split(/\r?\n/).length;
    const clause = m[1] || '';
    const specifier = m[2];
    const importedNames: Array<{ imported: string; local: string; line: number }> = [];
    const braceMatch = clause.match(/\{([^}]+)\}/);
    if (braceMatch) {
      braceMatch[1].split(',').forEach((p) => {
        const clean = p.replace(/\btype\b/, '').trim();
        const [imp, locName] = clean.split(/\s+as\s+/).map((s) => s.trim());
        if (imp) importedNames.push({ imported: imp, local: locName || imp, line });
      });
    }
    const beforeBrace = clause.replace(/\{[^}]*\}/, '').replace(/\*\s+as\s+\w+/, '').trim();
    if (beforeBrace && beforeBrace !== '*') {
      importedNames.push({ imported: 'default', local: beforeBrace, line });
    }
    if (clause.includes('*')) {
      importedNames.push({ imported: '*', local: '*', line });
    }
    imports.push({ specifier, importedNames, line, isDynamic: false });
  }

  const dynRe = /(?:require|import)\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = dynRe.exec(content)) !== null) {
    const line = content.slice(0, m.index).split(/\r?\n/).length;
    imports.push({
      specifier: m[1],
      importedNames: [{ imported: '*', local: '*', line }],
      line,
      isDynamic: true,
    });
  }

  const exportDeclRe =
    /export\s+(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g;
  while ((m = exportDeclRe.exec(content)) !== null) exports.add(m[1]);
  if (/export\s+default\b/.test(content)) exports.add('default');

  const branchMatches = content.match(
    /\b(if|else\s+if|for|while|case|catch|switch)\b|\?\s*[^:]+\s*:|&&|\|\|/g,
  );
  const complexity = Math.max(4, Math.min(100, 4 + (branchMatches ? branchMatches.length * 2 : 0)));

  return {
    imports,
    exports: Array.from(exports),
    functions: [],
    classes: [],
    localDeclarations: [],
    referencedIdentifiers: new Set(),
    unreachableSpans: [],
    hasDynamicPatterns: /\b(eval|Reflect|Proxy)\b/.test(content),
    hasDecorators: /^\s*@[A-Za-z_]/m.test(content),
    parseFallback: true,
    loc: Math.max(1, loc),
    complexity,
    maxNesting: 1,
  };
}

export function parseJsTsModule(content: string, ext: string): ParsedModuleResult {
  const lines = content.split(/\r?\n/);
  const loc = Math.max(
    1,
    lines.filter((l) => l.trim().length > 0 && !l.trim().startsWith('//')).length,
  );

  let ast: AstNode | null = null;
  const isTs = ext === 'ts' || ext === 'tsx';
  const isJsx = ext === 'tsx' || ext === 'jsx';

  try {
    ast = TsJsParser.parse(content, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
      allowReturnOutsideFunction: true,
      allowHashBang: true,
      ...(isTs ? { dts: false, jsx: isJsx } : { jsx: isJsx }),
    } as Parameters<typeof TsJsParser.parse>[1]) as unknown as AstNode;
  } catch {
    try {
      ast = TsJsParser.parse(content, {
        ecmaVersion: 'latest',
        sourceType: 'script',
        locations: true,
        allowReturnOutsideFunction: true,
        allowHashBang: true,
      } as Parameters<typeof TsJsParser.parse>[1]) as unknown as AstNode;
    } catch {
      return regexFallbackParse(content);
    }
  }

  const imports: ParsedImportEntry[] = [];
  const exports = new Set<string>();
  const functions: FunctionSymbol[] = [];
  const classes: ClassSymbol[] = [];
  const localDeclarations: ParsedLocalDeclaration[] = [];
  const referencedIdentifiers = new Set<string>();
  const unreachableSpans: UnreachableSpan[] = [];
  let hasDynamicPatterns = false;
  let hasDecorators = false;

  const TERMINAL_STMT = new Set([
    'ReturnStatement',
    'ThrowStatement',
    'BreakStatement',
    'ContinueStatement',
  ]);

  function visitStatementList(stmts: unknown[]) {
    let terminated = false;
    for (const stmt of stmts) {
      if (!isAstNode(stmt)) continue;
      if (terminated && stmt.type !== 'FunctionDeclaration' && stmt.type !== 'EmptyStatement') {
        unreachableSpans.push({
          line: getLine(stmt),
          summary: `Statement (${stmt.type}) follows unconditional control-flow exit.`,
        });
        terminated = false; // Report first unreachable statement per block
      }
      if (TERMINAL_STMT.has(stmt.type)) {
        terminated = true;
      }
    }
  }

  function recordIdentifierRefs(node: AstNode, parentKey: string, parent: AstNode | null) {
    if (node.type === 'Identifier' && typeof node.name === 'string') {
      // Skip declaration identifiers & property keys when non-computed
      if (parent) {
        if (parent.type === 'ImportSpecifier' || parent.type === 'ImportDefaultSpecifier' || parent.type === 'ImportNamespaceSpecifier') {
          return;
        }
        if (
          (parent.type === 'FunctionDeclaration' || parent.type === 'ClassDeclaration') &&
          parentKey === 'id'
        ) {
          return;
        }
        if (parent.type === 'VariableDeclarator' && parentKey === 'id') return;
        if (parent.type === 'MemberExpression' && parentKey === 'property' && !parent.computed) return;
        if (parent.type === 'Property' && parentKey === 'key' && !parent.computed) return;
        if (parent.type === 'MethodDefinition' && parentKey === 'key' && !parent.computed) return;
        if (parent.type === 'PropertyDefinition' && parentKey === 'key' && !parent.computed) return;
      }
      referencedIdentifiers.add(node.name);
      if (node.name === 'eval' || node.name === 'Reflect' || node.name === 'Proxy') {
        hasDynamicPatterns = true;
      }
    } else if (node.type === 'JSXIdentifier' && typeof node.name === 'string') {
      // Only count capitalized JSX component tags as symbol references
      if (/^[A-Z]/.test(node.name)) {
        referencedIdentifiers.add(node.name);
      }
    }
  }

  function walk(node: unknown, parent: AstNode | null, parentKey: string, isExportedCtx: boolean) {
    if (!isAstNode(node)) return;

    if (Array.isArray(node.decorators) && node.decorators.length > 0) {
      hasDecorators = true;
    }
    if (node.type === 'Decorator') {
      hasDecorators = true;
    }

    if (node.type === 'BlockStatement' && Array.isArray(node.body)) {
      visitStatementList(node.body);
    }

    if (node.type === 'ImportDeclaration' && isAstNode(node.source) && typeof node.source.value === 'string') {
      const line = getLine(node);
      const specifiers = Array.isArray(node.specifiers) ? node.specifiers : [];
      const importedNames: Array<{ imported: string; local: string; line: number }> = [];
      for (const s of specifiers) {
        if (!isAstNode(s) || !isAstNode(s.local) || typeof s.local.name !== 'string') continue;
        if (s.type === 'ImportDefaultSpecifier') {
          importedNames.push({ imported: 'default', local: s.local.name, line });
        } else if (s.type === 'ImportNamespaceSpecifier') {
          importedNames.push({ imported: '*', local: s.local.name, line });
        } else if (s.type === 'ImportSpecifier' && isAstNode(s.imported)) {
          const impName =
            typeof s.imported.name === 'string'
              ? s.imported.name
              : typeof s.imported.value === 'string'
                ? s.imported.value
                : s.local.name;
          importedNames.push({ imported: impName, local: s.local.name, line });
        }
      }
      imports.push({
        specifier: node.source.value,
        importedNames,
        line,
        isDynamic: false,
      });
    } else if (
      node.type === 'ExportNamedDeclaration' &&
      isAstNode(node.source) &&
      typeof node.source.value === 'string'
    ) {
      const line = getLine(node);
      const specifiers = Array.isArray(node.specifiers) ? node.specifiers : [];
      const importedNames = specifiers
        .filter(isAstNode)
        .map((s) => {
          const imp = isAstNode(s.local) && typeof s.local.name === 'string' ? s.local.name : '*';
          const exp = isAstNode(s.exported) && typeof s.exported.name === 'string' ? s.exported.name : imp;
          exports.add(exp);
          return { imported: imp, local: exp, line };
        });
      imports.push({
        specifier: node.source.value,
        importedNames,
        line,
        isDynamic: false,
      });
    } else if (
      node.type === 'ExportAllDeclaration' &&
      isAstNode(node.source) &&
      typeof node.source.value === 'string'
    ) {
      const line = getLine(node);
      imports.push({
        specifier: node.source.value,
        importedNames: [{ imported: '*', local: '*', line }],
        line,
        isDynamic: false,
      });
    } else if (node.type === 'ImportExpression') {
      hasDynamicPatterns = true;
      if (isAstNode(node.source) && typeof node.source.value === 'string') {
        imports.push({
          specifier: node.source.value,
          importedNames: [{ imported: '*', local: '*', line: getLine(node) }],
          line: getLine(node),
          isDynamic: true,
        });
      }
    } else if (
      node.type === 'CallExpression' &&
      isAstNode(node.callee) &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'require' &&
      Array.isArray(node.arguments) &&
      node.arguments.length > 0
    ) {
      const firstArg = node.arguments[0];
      if (isAstNode(firstArg) && firstArg.type === 'Literal' && typeof firstArg.value === 'string') {
        imports.push({
          specifier: firstArg.value,
          importedNames: [{ imported: '*', local: '*', line: getLine(node) }],
          line: getLine(node),
          isDynamic: true,
        });
      } else {
        hasDynamicPatterns = true;
      }
    }

    // Track exports
    if (node.type === 'ExportDefaultDeclaration') {
      exports.add('default');
      if (isAstNode(node.declaration)) {
        walk(node.declaration, node, 'declaration', true);
      }
      return;
    }
    if (node.type === 'ExportNamedDeclaration') {
      if (isAstNode(node.declaration)) {
        walk(node.declaration, node, 'declaration', true);
      }
      if (Array.isArray(node.specifiers)) {
        for (const s of node.specifiers) {
          if (isAstNode(s) && isAstNode(s.exported) && typeof s.exported.name === 'string') {
            exports.add(s.exported.name);
            if (isAstNode(s.local) && typeof s.local.name === 'string') {
              referencedIdentifiers.add(s.local.name);
            }
          }
        }
      }
      return;
    }

    // Track functions & classes
    if (node.type === 'FunctionDeclaration') {
      const name = isAstNode(node.id) && typeof node.id.name === 'string' ? node.id.name : 'anonymous';
      if (isExportedCtx && name !== 'anonymous') exports.add(name);
      const isTopLevel = parent?.type === 'Program' || parent?.type === 'ExportNamedDeclaration' || parent?.type === 'ExportDefaultDeclaration';
      if (isTopLevel && name !== 'anonymous') {
        localDeclarations.push({
          name,
          kind: 'function',
          line: getLine(node),
          exported: isExportedCtx,
          hasDecorator: hasDecorators,
        });
      }
      functions.push(measureFunctionMetrics(node, name, isExportedCtx));
    } else if (node.type === 'ClassDeclaration') {
      const name = isAstNode(node.id) && typeof node.id.name === 'string' ? node.id.name : 'AnonymousClass';
      if (isExportedCtx) exports.add(name);
      const classStart = getLine(node);
      const classEnd = getEndLine(node);
      const bodyNodes = isAstNode(node.body) && Array.isArray(node.body.body) ? node.body.body : [];
      const methodCount = bodyNodes.filter(
        (m) => isAstNode(m) && m.type === 'MethodDefinition',
      ).length;
      const decorators = Array.isArray(node.decorators)
        ? node.decorators.map((d) => (isAstNode(d) ? 'decorator' : '')).filter(Boolean)
        : [];
      if (decorators.length > 0) hasDecorators = true;
      classes.push({
        name,
        line: classStart,
        endLine: classEnd,
        loc: Math.max(1, classEnd - classStart + 1),
        methodCount,
        exported: isExportedCtx,
        decorators,
      });
      localDeclarations.push({
        name,
        kind: 'class',
        line: classStart,
        exported: isExportedCtx,
        hasDecorator: decorators.length > 0,
      });
    } else if (node.type === 'MethodDefinition' && isAstNode(node.value)) {
      const methodName =
        isAstNode(node.key) && typeof node.key.name === 'string' ? node.key.name : 'method';
      functions.push(measureFunctionMetrics(node.value, methodName, isExportedCtx));
    } else if (node.type === 'VariableDeclaration') {
      const decls = Array.isArray(node.declarations) ? node.declarations : [];
      const isTopLevel =
        parent?.type === 'Program' ||
        parent?.type === 'ExportNamedDeclaration';
      for (const d of decls) {
        if (!isAstNode(d)) continue;
        const names: string[] = [];
        extractBindingNames(d.id, names);
        for (const nm of names) {
          if (isExportedCtx) exports.add(nm);
          if (
            isAstNode(d.init) &&
            (d.init.type === 'ArrowFunctionExpression' || d.init.type === 'FunctionExpression')
          ) {
            functions.push(measureFunctionMetrics(d.init, nm, isExportedCtx));
            if (isTopLevel) {
              localDeclarations.push({
                name: nm,
                kind: 'function',
                line: getLine(d),
                exported: isExportedCtx,
                hasDecorator: false,
              });
            }
          } else if (isTopLevel) {
            localDeclarations.push({
              name: nm,
              kind: 'variable',
              line: getLine(d),
              exported: isExportedCtx,
              hasDecorator: false,
            });
          }
        }
      }
    } else if (
      (node.type === 'TSTypeAliasDeclaration' ||
        node.type === 'TSInterfaceDeclaration' ||
        node.type === 'TSEnumDeclaration') &&
      isExportedCtx &&
      isAstNode(node.id) &&
      typeof node.id.name === 'string'
    ) {
      exports.add(node.id.name);
    }

    recordIdentifierRefs(node, parentKey, parent);

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) walk(item, node, key, false);
      } else if (isAstNode(val)) {
        walk(val, node, key, false);
      }
    }
  }

  walk(ast, null, '', false);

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
