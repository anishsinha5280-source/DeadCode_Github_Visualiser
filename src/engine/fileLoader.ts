import type { RawSourceFile } from './types';

const ALLOWED_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'css',
  'scss',
  'vue',
  'svelte',
]);

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.venv',
  '__pycache__',
]);

function isSupportedFile(path: string): boolean {
  const parts = path.split('/');
  if (parts.some((p) => SKIP_DIRS.has(p))) return false;
  const dot = path.lastIndexOf('.');
  if (dot === -1) return false;
  return ALLOWED_EXTENSIONS.has(path.slice(dot + 1).toLowerCase());
}

export async function readFileList(fileList: FileList): Promise<RawSourceFile[]> {
  const files = Array.from(fileList).filter((f) => {
    const rel = f.webkitRelativePath || f.name;
    return isSupportedFile(rel) && f.size < 450_000;
  });

  const limited = files.slice(0, 260);
  const results = await Promise.all(
    limited.map(async (file) => ({
      path: file.webkitRelativePath || file.name,
      content: await file.text(),
    })),
  );
  return results;
}

interface EntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (cb: (file: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: EntryLike[]) => void, err?: (e: unknown) => void) => void;
  };
}

async function readAllDirectoryEntries(entry: EntryLike): Promise<EntryLike[]> {
  if (!entry.createReader) return [];
  const reader = entry.createReader();
  const entries: EntryLike[] = [];
  while (true) {
    const batch = await new Promise<EntryLike[]>((resolve) => {
      reader.readEntries(resolve, () => resolve([]));
    });
    if (batch.length === 0) break;
    entries.push(...batch);
  }
  return entries;
}

async function walkEntry(entry: EntryLike, out: RawSourceFile[]): Promise<void> {
  if (out.length >= 260) return;
  if (entry.isDirectory) {
    if (SKIP_DIRS.has(entry.name)) return;
    const children = await readAllDirectoryEntries(entry);
    for (const child of children) {
      await walkEntry(child, out);
    }
    return;
  }

  if (entry.isFile && entry.file) {
    const relPath = entry.fullPath.replace(/^\/+/, '');
    if (!isSupportedFile(relPath)) return;
    const file = await new Promise<File | null>((resolve) => {
      entry.file!(resolve, () => resolve(null));
    });
    if (!file || file.size > 450_000) return;
    out.push({ path: relPath, content: await file.text() });
  }
}

export async function readDroppedDataTransfer(dataTransfer: DataTransfer): Promise<RawSourceFile[]> {
  const items = Array.from(dataTransfer.items || []);
  const out: RawSourceFile[] = [];

  const entries = items
    .map((item) =>
      (item as unknown as { webkitGetAsEntry?: () => EntryLike | null }).webkitGetAsEntry?.(),
    )
    .filter((e): e is EntryLike => Boolean(e));

  if (entries.length > 0) {
    for (const entry of entries) {
      await walkEntry(entry, out);
    }
    if (out.length > 0) return out;
  }

  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return readFileList(dataTransfer.files);
  }

  return out;
}
