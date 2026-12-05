import type {
  AnalysisCapability,
  FolderWeight,
  FrameworkSignal,
  LanguageStat,
  ModuleNode,
  RawSourceFile,
  SupportedLanguage,
} from '../types';

export function detectLanguage(path: string): {
  language: SupportedLanguage;
  capability: AnalysisCapability;
  ext: string;
} {
  const fileName = path.split('/').pop() || path;
  const dot = fileName.lastIndexOf('.');
  const ext = dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase();

  if (ext === 'ts' || ext === 'tsx') {
    return { language: 'TypeScript', capability: 'full-ast', ext };
  }
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs' || ext === 'cjs') {
    return { language: 'JavaScript', capability: 'full-ast', ext };
  }
  if (ext === 'py') {
    return { language: 'Python', capability: 'structural-python', ext };
  }
  if (ext === 'css' || ext === 'scss') {
    return { language: 'CSS', capability: 'inventory-only', ext };
  }
  if (ext === 'json') {
    return { language: 'JSON', capability: 'inventory-only', ext };
  }
  if (ext === 'md' || ext === 'mdx') {
    return { language: 'Markdown', capability: 'inventory-only', ext };
  }
  if (ext === 'html') {
    return { language: 'HTML', capability: 'inventory-only', ext };
  }
  if (ext === 'yml' || ext === 'yaml') {
    return { language: 'YAML', capability: 'inventory-only', ext };
  }
  if (
    ext === 'toml' ||
    fileName === 'Dockerfile' ||
    fileName === 'Makefile' ||
    fileName.startsWith('.env')
  ) {
    return { language: 'Config', capability: 'inventory-only', ext: ext || 'cfg' };
  }
  return { language: 'Other', capability: 'inventory-only', ext: ext || 'txt' };
}

export function detectFrameworks(files: RawSourceFile[]): FrameworkSignal[] {
  const signals: FrameworkSignal[] = [];
  const seen = new Set<string>();

  const add = (
    name: string,
    evidenceFile: string,
    category: FrameworkSignal['category'],
  ) => {
    if (seen.has(name)) return;
    seen.add(name);
    signals.push({ name, evidenceFile, category });
  };

  for (const f of files) {
    const base = f.path.split('/').pop() || f.path;
    if (base === 'package.json') {
      try {
        const pkg = JSON.parse(f.content) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
        if (allDeps.react) add('React', f.path, 'framework');
        if (allDeps.next) add('Next.js', f.path, 'framework');
        if (allDeps.vue) add('Vue', f.path, 'framework');
        if (allDeps.svelte) add('Svelte', f.path, 'framework');
        if (allDeps.express) add('Express', f.path, 'framework');
        if (allDeps.fastify) add('Fastify', f.path, 'framework');
        if (allDeps.three) add('Three.js', f.path, 'framework');
        if (allDeps.vite) add('Vite', f.path, 'bundler');
        if (allDeps.webpack) add('Webpack', f.path, 'bundler');
        if (allDeps.typescript) add('TypeScript', f.path, 'runtime');
        if (allDeps.vitest) add('Vitest', f.path, 'testing');
        if (allDeps.jest) add('Jest', f.path, 'testing');
        if (allDeps.tailwindcss) add('Tailwind CSS', f.path, 'framework');
      } catch {
        // Ignore malformed package.json
      }
    } else if (base === 'tsconfig.json') {
      add('TypeScript', f.path, 'config');
    } else if (/^vite\.config\./.test(base)) {
      add('Vite', f.path, 'bundler');
    } else if (/^next\.config\./.test(base)) {
      add('Next.js', f.path, 'framework');
    } else if (base === 'pyproject.toml' || base === 'requirements.txt') {
      const lower = f.content.toLowerCase();
      add('Python Package', f.path, 'config');
      if (lower.includes('fastapi')) add('FastAPI', f.path, 'framework');
      if (lower.includes('django')) add('Django', f.path, 'framework');
      if (lower.includes('flask')) add('Flask', f.path, 'framework');
      if (lower.includes('pytest')) add('Pytest', f.path, 'testing');
      if (lower.includes('pydantic')) add('Pydantic', f.path, 'framework');
    } else if (base === 'Dockerfile') {
      add('Docker', f.path, 'config');
    }
  }

  return signals;
}

export function computeLanguageDistribution(nodes: ModuleNode[]): LanguageStat[] {
  const map = new Map<
    SupportedLanguage,
    { fileCount: number; loc: number; capability: AnalysisCapability }
  >();

  let totalLoc = 0;
  for (const n of nodes) {
    totalLoc += n.loc;
    const prev = map.get(n.language);
    if (prev) {
      prev.fileCount++;
      prev.loc += n.loc;
    } else {
      map.set(n.language, {
        fileCount: 1,
        loc: n.loc,
        capability: n.analysisCapability,
      });
    }
  }

  return Array.from(map.entries())
    .map(([language, data]) => ({
      language,
      fileCount: data.fileCount,
      loc: data.loc,
      percentage: totalLoc > 0 ? Math.round((data.loc / totalLoc) * 1000) / 10 : 0,
      capability: data.capability,
    }))
    .sort((a, b) => b.loc - a.loc);
}

export function computeFolderWeights(nodes: ModuleNode[]): FolderWeight[] {
  const map = new Map<string, FolderWeight>();
  for (const n of nodes) {
    const dir = n.dir || '.';
    const existing = map.get(dir);
    if (existing) {
      existing.fileCount++;
      existing.totalLoc += n.loc;
      existing.totalBytes += n.sizeBytes;
    } else {
      map.set(dir, {
        dir,
        fileCount: 1,
        totalLoc: n.loc,
        totalBytes: n.sizeBytes,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalLoc - a.totalLoc)
    .slice(0, 12);
}
