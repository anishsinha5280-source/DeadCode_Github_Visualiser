import type { IngestionNotice, RawSourceFile } from '../analysis/types';
import { isAnalyzablePath, isSafeArchivePath, MAX_FILE_BYTES, MAX_FILES } from '../features/upload/zipLoader';

export interface LoadedFilesBundle {
  files: RawSourceFile[];
  notice: IngestionNotice;
}

export async function readFileListWithNotice(fileList: FileList): Promise<LoadedFilesBundle> {
  const all = Array.from(fileList);
  const files: RawSourceFile[] = [];
  const reasons: string[] = [];
  let skippedCount = 0;

  for (const f of all) {
    const rel = f.webkitRelativePath || f.name;
    if (!isSafeArchivePath(rel)) {
      skippedCount++;
      continue;
    }
    if (!isAnalyzablePath(rel)) continue;
    if (f.size > MAX_FILE_BYTES) {
      skippedCount++;
      if (!reasons.includes('Skipped oversized source files (> 450 KB).')) {
        reasons.push('Skipped oversized source files (> 450 KB).');
      }
      continue;
    }
    if (files.length >= MAX_FILES) {
      skippedCount++;
      if (!reasons.includes(`Capped analysis at ${MAX_FILES} files.`)) {
        reasons.push(`Capped analysis at ${MAX_FILES} files.`);
      }
      continue;
    }
    files.push({
      path: rel,
      content: await f.text(),
      sizeBytes: f.size,
    });
  }

  return {
    files,
    notice: {
      partial: skippedCount > 0,
      skippedCount,
      reasons,
    },
  };
}

export async function readFileList(fileList: FileList): Promise<RawSourceFile[]> {
  const res = await readFileListWithNotice(fileList);
  return res.files;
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

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.venv',
  'venv',
  '__pycache__',
]);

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

async function walkEntry(
  entry: EntryLike,
  out: RawSourceFile[],
  meta: { skipped: number; reasons: string[] },
): Promise<void> {
  if (entry.isDirectory) {
    if (SKIP_DIRS.has(entry.name)) return;
    const children = await readAllDirectoryEntries(entry);
    for (const child of children) {
      await walkEntry(child, out, meta);
    }
    return;
  }

  if (entry.isFile && entry.file) {
    const relPath = entry.fullPath.replace(/^\/+/, '');
    if (!isSafeArchivePath(relPath) || !isAnalyzablePath(relPath)) return;
    if (out.length >= MAX_FILES) {
      meta.skipped++;
      if (!meta.reasons.includes(`Capped analysis at ${MAX_FILES} files.`)) {
        meta.reasons.push(`Capped analysis at ${MAX_FILES} files.`);
      }
      return;
    }
    const file = await new Promise<File | null>((resolve) => {
      entry.file!(resolve, () => resolve(null));
    });
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      meta.skipped++;
      if (!meta.reasons.includes('Skipped oversized source files (> 450 KB).')) {
        meta.reasons.push('Skipped oversized source files (> 450 KB).');
      }
      return;
    }
    out.push({ path: relPath, content: await file.text(), sizeBytes: file.size });
  }
}

export async function readDroppedDataTransferWithNotice(
  dataTransfer: DataTransfer,
): Promise<LoadedFilesBundle> {
  const items = Array.from(dataTransfer.items || []);
  const out: RawSourceFile[] = [];
  const meta = { skipped: 0, reasons: [] as string[] };

  const entries = items
    .map((item) =>
      (item as unknown as { webkitGetAsEntry?: () => EntryLike | null }).webkitGetAsEntry?.(),
    )
    .filter((e): e is EntryLike => Boolean(e));

  if (entries.length > 0) {
    for (const entry of entries) {
      await walkEntry(entry, out, meta);
    }
    if (out.length > 0 || meta.skipped > 0) {
      return {
        files: out,
        notice: {
          partial: meta.skipped > 0,
          skippedCount: meta.skipped,
          reasons: meta.reasons,
        },
      };
    }
  }

  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return readFileListWithNotice(dataTransfer.files);
  }

  return { files: out, notice: { partial: false, skippedCount: 0, reasons: [] } };
}

export async function readDroppedDataTransfer(dataTransfer: DataTransfer): Promise<RawSourceFile[]> {
  const res = await readDroppedDataTransferWithNotice(dataTransfer);
  return res.files;
}
