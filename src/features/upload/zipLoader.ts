import JSZip from 'jszip';
import type { IngestionNotice, RawSourceFile } from '../../analysis/types';

export const MAX_ARCHIVE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_UNCOMPRESSED_BYTES = 45 * 1024 * 1024; // 45 MB
export const MAX_FILE_BYTES = 450 * 1024; // 450 KB
export const MAX_FILES = 600;

const SUPPORTED_EXT = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'css',
  'scss',
  'json',
  'md',
  'html',
  'yml',
  'yaml',
  'toml',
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
  'venv',
  '__pycache__',
  '.mypy_cache',
  '.pytest_cache',
]);

export function isSafeArchivePath(rawPath: string): boolean {
  if (!rawPath || rawPath.includes('\0')) return false;
  if (rawPath.startsWith('/') || rawPath.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(rawPath)) return false;
  const normalized = rawPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  if (segments.some((s) => s === '..')) return false;
  return true;
}

export function isAnalyzablePath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  const segments = normalized.split('/');
  if (segments.some((s) => SKIP_DIRS.has(s))) return false;
  const fileName = segments[segments.length - 1] || '';
  if (fileName === 'Dockerfile' || fileName === 'Makefile' || fileName === '.env.example') {
    return true;
  }
  const dot = fileName.lastIndexOf('.');
  if (dot === -1) return false;
  const ext = fileName.slice(dot + 1).toLowerCase();
  return SUPPORTED_EXT.has(ext);
}

export async function readZipArchive(
  file: File,
  onProgress?: (pct: number, detail: string) => void,
): Promise<{ repoName: string; files: RawSourceFile[]; notice: IngestionNotice }> {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error(
      `Archive exceeds the 25 MB browser safety limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    );
  }

  onProgress?.(5, `Reading archive ${file.name}...`);
  const zip = await JSZip.loadAsync(file);
  const entryNames = Object.keys(zip.files);

  const files: RawSourceFile[] = [];
  const reasons: string[] = [];
  let skippedCount = 0;
  let totalUncompressedBytes = 0;
  let truncatedByFileLimit = false;

  for (let i = 0; i < entryNames.length; i++) {
    const rawName = entryNames[i];
    const entry = zip.files[rawName];
    if (entry.dir) continue;

    if (!isSafeArchivePath(rawName)) {
      skippedCount++;
      if (!reasons.includes('Blocked unsafe path traversal entries inside ZIP.')) {
        reasons.push('Blocked unsafe path traversal entries inside ZIP.');
      }
      continue;
    }

    const cleanPath = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!isAnalyzablePath(cleanPath)) {
      continue;
    }

    if (files.length >= MAX_FILES) {
      truncatedByFileLimit = true;
      skippedCount++;
      continue;
    }

    const bytes = await entry.async('uint8array');
    totalUncompressedBytes += bytes.byteLength;
    if (totalUncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
      throw new Error(
        'Archive aborted: uncompressed contents exceed 45 MB safety threshold (possible archive bomb).',
      );
    }

    if (bytes.byteLength > MAX_FILE_BYTES) {
      skippedCount++;
      if (!reasons.includes('Skipped oversized source files (> 450 KB).')) {
        reasons.push('Skipped oversized source files (> 450 KB).');
      }
      continue;
    }

    // Reject binary payloads containing NUL bytes
    if (bytes.slice(0, 512).includes(0)) {
      skippedCount++;
      continue;
    }

    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    files.push({
      path: cleanPath,
      content: text,
      sizeBytes: bytes.byteLength,
    });

    if (i % 15 === 0) {
      onProgress?.(Math.min(28, 6 + Math.round((i / Math.max(1, entryNames.length)) * 22)), cleanPath);
    }
  }

  if (truncatedByFileLimit) {
    reasons.push(`Repository capped at ${MAX_FILES} source files for responsive browser analysis.`);
  }

  const repoName = file.name.replace(/\.zip$/i, '') || 'uploaded-archive';
  return {
    repoName,
    files,
    notice: {
      partial: skippedCount > 0,
      skippedCount,
      reasons,
    },
  };
}
