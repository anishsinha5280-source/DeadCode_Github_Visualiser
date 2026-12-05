import { describe, expect, it } from 'vitest';
import { analyzeRepositoryFull } from '../analyzePipeline';
import { simulateChangeImpact } from '../change-impact/impactEngine';
import { compareRepoSnapshots } from '../comparison-engine/comparisonEngine';
import { SAMPLE_REPOSITORIES } from '../../engine/sampleRepos';
import { isSafeArchivePath } from '../../features/upload/zipLoader';
import { parseGitHubRepoInput } from '../../features/upload/githubLoader';
import {
  generateJsonReport,
  generateMarkdownReport,
} from '../../features/intelligence-report/reportGenerator';

describe('DEADCODE static analysis pipeline', () => {
  it('detects TypeScript AST functions, classes, unused imports, unreachable code, and cycles', () => {
    const analysis = analyzeRepositoryFull(
      [
        {
          path: 'src/index.ts',
          content: `import { runA } from './a';
export function main() { return runA(); }`,
        },
        {
          path: 'src/a.ts',
          content: `import { runB } from './b';
import { unusedThing } from './helper';
export function runA() {
  if (Date.now() > 0) {
    return runB();
    const deadAfterReturn = 42;
    void deadAfterReturn;
  }
  return 0;
}`,
        },
        {
          path: 'src/b.ts',
          content: `import { runA } from './a';
export class CycleWorker {
  work(flag: boolean) {
    if (flag) return runA();
    return 1;
  }
}
export function runB() { return new CycleWorker().work(false); }`,
        },
        {
          path: 'src/helper.ts',
          content: `export const unusedThing = 1;
export function orphanHelper() { return 'unused'; }`,
        },
      ],
      { repoName: 'ts-test-repo', sourceKind: 'folder' },
    );

    expect(analysis.cycles.length).toBe(1);
    expect(analysis.cycles[0].nodes).toContain('src/a.ts');
    expect(analysis.cycles[0].nodes).toContain('src/b.ts');

    const aNode = analysis.nodes.find((n) => n.id === 'src/a.ts')!;
    expect(aNode.functions.some((f) => f.name === 'runA')).toBe(true);
    expect(aNode.complexity).toBeGreaterThan(2);

    const bNode = analysis.nodes.find((n) => n.id === 'src/b.ts')!;
    expect(bNode.classes.some((c) => c.name === 'CycleWorker')).toBe(true);

    const unusedImp = analysis.deadCodeFindings.find(
      (f) => f.filePath === 'src/a.ts' && f.kind === 'unused-import' && f.symbol === 'unusedThing',
    );
    expect(unusedImp).toBeDefined();
    expect(unusedImp?.label).toBe('REVIEW REQUIRED');

    const unreachable = analysis.deadCodeFindings.find(
      (f) => f.filePath === 'src/a.ts' && f.kind === 'unreachable-code',
    );
    expect(unreachable).toBeDefined();
  });

  it('analyzes Python sample repository including cycles, dead code, and security findings', () => {
    const pySample = SAMPLE_REPOSITORIES.find((s) => s.id === 'pulse-py-api')!;
    const analysis = analyzeRepositoryFull(pySample.files, {
      repoName: pySample.name,
      sourceKind: 'sample',
    });

    expect(analysis.languages.some((l) => l.language === 'Python')).toBe(true);
    expect(analysis.frameworks.some((f) => f.name === 'FastAPI')).toBe(true);
    expect(analysis.cycles.length).toBe(1);
    expect(analysis.securityFindings.some((s) => s.ruleId === 'SEC-DESER-PICKLE-YAML')).toBe(true);
    expect(analysis.securityFindings.some((s) => s.ruleId === 'SEC-CRYPTO-WEAK')).toBe(true);
    expect(analysis.securityFindings.some((s) => s.ruleId === 'SEC-DEP-OUTDATED')).toBe(true);
    expect(
      analysis.deadCodeFindings.some((d) => d.filePath === 'src/legacy/deprecated_job.py'),
    ).toBe(true);
  });

  it('detects exact duplicate code blocks without flagging trivial braces', () => {
    const sharedBlock = `  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized.length < 3) {
    return { valid: false, reason: 'too-short' };
  }
  const digest = normalized.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return { valid: true, digest, label: normalized };`;

    const analysis = analyzeRepositoryFull([
      {
        path: 'src/index.ts',
        content: `import { alpha } from './alpha';\nimport { beta } from './beta';\nexport const out = [alpha('abc'), beta('xyz')];`,
      },
      {
        path: 'src/alpha.ts',
        content: `export function alpha(input: string) {\n${sharedBlock}\n}`,
      },
      {
        path: 'src/beta.ts',
        content: `export function beta(input: string) {\n${sharedBlock}\n}`,
      },
    ]);

    expect(analysis.duplicateBlocks.length).toBeGreaterThan(0);
    expect(analysis.duplicateBlocks[0].similarity).toBeGreaterThanOrEqual(80);
  });

  it('simulates transitive change impact and generates testing checklist', () => {
    const nexus = SAMPLE_REPOSITORIES[0];
    const analysis = analyzeRepositoryFull(nexus.files, { repoName: nexus.name });
    const sim = simulateChangeImpact('src/utils/crypto.ts', analysis.nodes)!;

    expect(sim.directDependents.length).toBeGreaterThan(0);
    expect(sim.indirectDependents.length).toBeGreaterThan(0);
    expect(sim.maxDepth).toBeGreaterThanOrEqual(2);
    expect(sim.disclaimer).toContain('Static dependency-based impact estimation');
    expect(sim.testingChecklist.length).toBeGreaterThan(0);
  });

  it('compares two repository snapshots accurately', () => {
    const base = analyzeRepositoryFull(
      [
        { path: 'src/index.ts', content: `import { a } from './a'; export const x = a();` },
        { path: 'src/a.ts', content: `export function a() { return 1; }` },
      ],
      { repoName: 'v1' },
    );

    const next = analyzeRepositoryFull(
      [
        { path: 'src/index.ts', content: `import { a } from './a'; export const x = a();` },
        { path: 'src/a.ts', content: `import { b } from './b'; export function a() { return b(); }` },
        { path: 'src/b.ts', content: `import { a } from './a'; export function b() { return a(); }` },
      ],
      { repoName: 'v2' },
    );

    const diff = compareRepoSnapshots(base, next);
    expect(diff.addedFiles).toEqual(['src/b.ts']);
    expect(diff.newCycles.length).toBe(1);
    expect(diff.addedDependencies.length).toBe(2);
  });

  it('generates Markdown and JSON intelligence reports without raw source bloat', () => {
    const nexus = SAMPLE_REPOSITORIES[0];
    const analysis = analyzeRepositoryFull(nexus.files, { repoName: nexus.name });
    const md = generateMarkdownReport(analysis);
    const json = JSON.parse(generateJsonReport(analysis)) as {
      scoreBreakdown: { overall: number };
      nodes: Array<{ content?: string }>;
    };

    expect(md).toContain('DEADCODE Intelligence Report');
    expect(md).toContain('Score Methodology');
    expect(json.scoreBreakdown.overall).toBe(analysis.scoreBreakdown.overall);
    expect(json.nodes[0].content).toBeUndefined();
  });

  it('validates ZIP paths and GitHub repository URLs safely', () => {
    expect(isSafeArchivePath('src/index.ts')).toBe(true);
    expect(isSafeArchivePath('../etc/passwd')).toBe(false);
    expect(isSafeArchivePath('/abs/path.ts')).toBe(false);
    expect(isSafeArchivePath('C:\\Windows\\system32\\cmd.exe')).toBe(false);

    expect(parseGitHubRepoInput('facebook/react')).toEqual({ owner: 'facebook', repo: 'react' });
    expect(parseGitHubRepoInput('https://github.com/vitejs/vite/tree/main')).toEqual({
      owner: 'vitejs',
      repo: 'vite',
      branch: 'main',
    });
    expect(parseGitHubRepoInput('http://localhost:8080/internal')).toBeNull();
    expect(parseGitHubRepoInput('https://evil.example.com/a/b')).toBeNull();
  });
});
