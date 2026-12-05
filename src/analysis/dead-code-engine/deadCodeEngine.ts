import type { DeadCodeFinding, ModuleNode } from '../types';
import type { ParsedModuleResult } from '../parsers/jsTsParser';

export interface DeadCodeAnalysisInput {
  node: ModuleNode;
  parsed?: ParsedModuleResult;
  usedExportsByOthers: Set<string>;
}

const RUNTIME_REF_LIMITATION =
  'Static analysis cannot see dynamic imports, reflection, string-based lookups, or framework auto-discovery.';

export function detectDeadCodeFindings(inputs: DeadCodeAnalysisInput[]): DeadCodeFinding[] {
  const findings: DeadCodeFinding[] = [];
  let seq = 1;

  for (const { node, parsed, usedExportsByOthers } of inputs) {
    // 1. Unreferenced module
    if (node.isDead && node.analysisCapability !== 'inventory-only') {
      findings.push({
        id: `dc-${seq++}`,
        kind: 'unreferenced-module',
        label: 'POSSIBLY UNUSED',
        filePath: node.id,
        line: 1,
        symbol: node.name,
        reason: 'No import path reaches this file from detected entrypoints.',
        limitation: `${RUNTIME_REF_LIMITATION} It may be a CLI script, test file, or dynamically loaded plugin.`,
        suggestedAction: 'Confirm whether this module is invoked externally or via build config before removing.',
        confidence: 'medium',
      });
    }

    if (!parsed) continue;

    // 2. Unused imports inside module
    const isJsx = node.ext === 'tsx' || node.ext === 'jsx';
    for (const imp of parsed.imports) {
      if (imp.isDynamic) continue;
      for (const binding of imp.importedNames) {
        if (binding.local === '*') continue;
        if (isJsx && binding.local === 'React') continue;
        if (!parsed.referencedIdentifiers.has(binding.local)) {
          findings.push({
            id: `dc-${seq++}`,
            kind: 'unused-import',
            label: 'REVIEW REQUIRED',
            filePath: node.id,
            line: binding.line,
            symbol: binding.local,
            reason: `Imported symbol "${binding.local}" from "${imp.specifier}" has no AST reference in this file.`,
            limitation:
              'TypeScript type-only usages stripped during parsing or side-effect/ambient registrations may appear unreferenced.',
            suggestedAction: `Verify "${binding.local}" is not required solely for types or side effects, then prune if redundant.`,
            confidence: 'medium',
          });
        }
      }
    }

    // 3. Unreachable statements
    for (const span of parsed.unreachableSpans) {
      findings.push({
        id: `dc-${seq++}`,
        kind: 'unreachable-code',
        label: 'REVIEW REQUIRED',
        filePath: node.id,
        line: span.line,
        symbol: 'control-flow',
        reason: span.summary,
        limitation: 'Static control-flow check only; hoisted declarations are excluded.',
        suggestedAction: 'Inspect the enclosing block and remove or relocate dead statements.',
        confidence: 'medium',
      });
    }

    // 4. Potentially unused local functions, classes, and variables (unexported)
    const dynamicPenalty = parsed.hasDynamicPatterns || parsed.hasDecorators;
    for (const decl of parsed.localDeclarations) {
      if (decl.exported || decl.hasDecorator || decl.name.startsWith('_')) continue;
      if (!parsed.referencedIdentifiers.has(decl.name)) {
        const kindMap = {
          function: 'unused-function',
          class: 'unused-class',
          variable: 'unused-variable',
        } as const;
        findings.push({
          id: `dc-${seq++}`,
          kind: kindMap[decl.kind],
          label: 'POSSIBLY UNUSED',
          filePath: node.id,
          line: decl.line,
          symbol: decl.name,
          reason: `Unexported ${decl.kind} "${decl.name}" has no direct references in "${node.name}".`,
          limitation: dynamicPenalty
            ? 'Module uses decorators or dynamic reflection/eval; symbol may be registered dynamically at runtime.'
            : RUNTIME_REF_LIMITATION,
          suggestedAction: `Search repository for string references to "${decl.name}" before deleting.`,
          confidence: dynamicPenalty ? 'low' : 'medium',
        });
      }
    }

    // 5. Unused exports (skip entrypoints)
    if (!node.isEntry && !usedExportsByOthers.has('*')) {
      for (const exp of node.exports) {
        if (!usedExportsByOthers.has(exp)) {
          const matchingFn = parsed.functions.find((f) => f.name === exp);
          const matchingCls = parsed.classes.find((c) => c.name === exp);
          const line = matchingFn?.line || matchingCls?.line || 1;
          findings.push({
            id: `dc-${seq++}`,
            kind: 'unused-export',
            label: 'POSSIBLY UNUSED',
            filePath: node.id,
            line,
            symbol: exp,
            reason: `Exported symbol "${exp}" is not imported by any analyzed module in this repository.`,
            limitation:
              'Public library exports, framework convention exports (pages/routes), or external package consumers cannot be seen inside a single-repo scan.',
            suggestedAction: `Confirm "${exp}" is not part of a public API surface or external entrypoint before unexporting.`,
            confidence: 'low',
          });
        }
      }
    }
  }

  return findings;
}
