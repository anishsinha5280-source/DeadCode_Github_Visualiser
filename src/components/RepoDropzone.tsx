import { useRef, useState, type InputHTMLAttributes } from 'react';
import { FolderUp, FileCode2, FileArchive, GitBranch, AlertTriangle, X } from 'lucide-react';
import type { AnalysisProgress, IngestionNotice, RawSourceFile, RepoAnalysis } from '../analysis/types';
import type { AnalysisStatus } from '../workers/useAnalysisWorker';
import { readDroppedDataTransferWithNotice, readFileListWithNotice } from '../engine/fileLoader';
import { readZipArchive } from '../features/upload/zipLoader';
import { SAMPLE_REPOSITORIES } from '../engine/sampleRepos';
import { MagneticButton } from './MagneticButton';

interface RepoDropzoneProps {
  analysis: RepoAnalysis;
  activeSampleId: string | null;
  status: AnalysisStatus;
  progress: AnalysisProgress;
  workerError: string | null;
  onAnalyzeFiles: (
    files: RawSourceFile[],
    options?: {
      repoName?: string;
      sourceKind?: RepoAnalysis['sourceKind'];
      ingestionNotice?: IngestionNotice;
    },
  ) => void;
  onAnalyzeGitHub: (repoUrl: string) => void;
  onCancel: () => void;
  onSelectSample: (sampleId: string) => void;
  onOpenExplorer: () => void;
  reducedMotion?: boolean;
  compact?: boolean;
}

export function RepoDropzone({
  analysis,
  activeSampleId,
  status,
  progress,
  workerError,
  onAnalyzeFiles,
  onAnalyzeGitHub,
  onCancel,
  onSelectSample,
  onOpenExplorer,
  reducedMotion = false,
  compact = false,
}: RepoDropzoneProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [githubInput, setGithubInput] = useState('');

  const busy = status === 'uploading' || status === 'analyzing';
  const displayError = localError || workerError;

  const submitFiles = (
    files: RawSourceFile[],
    repoName?: string,
    sourceKind: RepoAnalysis['sourceKind'] = 'folder',
    notice?: IngestionNotice,
  ) => {
    setLocalError(null);
    if (files.length === 0) {
      setLocalError('No supported source files (.ts, .tsx, .js, .jsx, .py, .css, .json) found.');
      return;
    }
    onAnalyzeFiles(files, { repoName, sourceKind, ingestionNotice: notice });
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    setLocalError(null);
    try {
      const droppedFiles = e.dataTransfer.files;
      if (droppedFiles && droppedFiles.length === 1 && droppedFiles[0].name.toLowerCase().endsWith('.zip')) {
        const res = await readZipArchive(droppedFiles[0]);
        submitFiles(res.files, res.repoName, 'zip', res.notice);
        return;
      }
      const res = await readDroppedDataTransferWithNotice(e.dataTransfer);
      submitFiles(res.files, undefined, 'folder', res.notice);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not read dropped folder or archive.');
    }
  };

  const handleFolderPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    try {
      const res = await readFileListWithNotice(e.target.files);
      submitFiles(res.files, undefined, 'folder', res.notice);
    } finally {
      e.target.value = '';
    }
  };

  const handleZipPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    try {
      const res = await readZipArchive(file);
      submitFiles(res.files, res.repoName, 'zip', res.notice);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to extract ZIP archive.');
    } finally {
      e.target.value = '';
    }
  };

  const handleGitHubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!githubInput.trim()) {
      setLocalError('Enter a public GitHub URL (https://github.com/owner/repo) or owner/repo.');
      return;
    }
    onAnalyzeGitHub(githubInput.trim());
  };

  const folderAttrs = {
    webkitdirectory: '',
    directory: '',
  } as InputHTMLAttributes<HTMLInputElement>;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      style={{
        position: 'relative',
        background: dragging ? 'rgba(56, 232, 255, 0.06)' : 'rgba(14, 16, 20, 0.88)',
        border: `1px solid ${dragging ? 'var(--accent-cyan)' : 'var(--rule-strong)'}`,
        padding: compact ? '1.25rem' : '1.55rem',
        transition: 'border-color 180ms ease, background 180ms ease',
        pointerEvents: 'auto',
      }}
    >
      {/* Architectural corner crosshairs */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-1px',
          left: '-1px',
          width: '10px',
          height: '10px',
          borderTop: '2px solid var(--accent-cyan)',
          borderLeft: '2px solid var(--accent-cyan)',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: '-1px',
          right: '-1px',
          width: '10px',
          height: '10px',
          borderBottom: '2px solid var(--accent-amber)',
          borderRight: '2px solid var(--accent-amber)',
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          borderBottom: '1px solid var(--rule-hairline)',
          paddingBottom: '0.8rem',
          marginBottom: '1rem',
        }}
      >
        <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
          {busy ? `${progress.stage.toUpperCase()} (${progress.percent}%)` : 'INGEST REPOSITORY'}
        </span>
        <span className="mono-meta" style={{ color: 'var(--ink-secondary)' }}>
          {analysis.stats.totalFiles} FILES · {analysis.stats.totalLoc.toLocaleString()} LOC
        </span>
      </div>

      {busy && (
        <div style={{ marginBottom: '1rem' }}>
          <div
            style={{
              height: '3px',
              width: '100%',
              background: 'var(--rule-hairline)',
              marginBottom: '0.45rem',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.max(4, progress.percent)}%`,
                background: 'var(--accent-cyan)',
                transition: 'width 150ms ease',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <span className="mono-meta" style={{ color: 'var(--ink-muted)', fontSize: '0.66rem' }}>
              {progress.detail || 'Running inside Web Worker...'}
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="mono-meta"
              style={{
                background: 'transparent',
                border: '1px solid var(--accent-crimson)',
                color: 'var(--accent-crimson)',
                padding: '0.2rem 0.55rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontSize: '0.66rem',
              }}
            >
              <X size={11} />
              Cancel
            </button>
          </div>
        </div>
      )}

      <p
        style={{
          margin: '0 0 1.05rem 0',
          fontSize: '0.92rem',
          color: 'var(--ink-secondary)',
          maxWidth: '44ch',
        }}
      >
        Drop a folder or `.zip` archive, or fetch any public GitHub repository to run AST, dead
        code, duplication, and static security checks locally in your browser.
      </p>

      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...folderAttrs}
        style={{ display: 'none' }}
        onChange={handleFolderPick}
        aria-label="Upload repository folder"
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept=".ts,.tsx,.js,.jsx,.mjs,.cjs,.py,.css,.scss,.json,.md,.html,.yml,.yaml,.toml,.vue,.svelte"
        style={{ display: 'none' }}
        onChange={handleFolderPick}
        aria-label="Select source files"
      />
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        style={{ display: 'none' }}
        onChange={handleZipPick}
        aria-label="Upload ZIP archive"
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginBottom: '0.95rem' }}>
        <MagneticButton
          variant="primary"
          reducedMotion={reducedMotion}
          disabled={busy}
          onClick={() => folderInputRef.current?.click()}
        >
          <FolderUp size={15} strokeWidth={1.75} />
          Folder
        </MagneticButton>

        <MagneticButton
          reducedMotion={reducedMotion}
          disabled={busy}
          onClick={() => zipInputRef.current?.click()}
        >
          <FileArchive size={15} strokeWidth={1.75} />
          ZIP Archive
        </MagneticButton>

        <MagneticButton
          reducedMotion={reducedMotion}
          disabled={busy}
          onClick={() => filesInputRef.current?.click()}
        >
          <FileCode2 size={15} strokeWidth={1.75} />
          Files
        </MagneticButton>

        <MagneticButton
          variant="amber"
          reducedMotion={reducedMotion}
          onClick={onOpenExplorer}
        >
          Open Explorer
        </MagneticButton>
      </div>

      {/* Public GitHub Repository Input */}
      <form
        onSubmit={handleGitHubSubmit}
        style={{
          display: 'flex',
          gap: '0.5rem',
          marginBottom: '0.95rem',
        }}
      >
        <input
          type="text"
          value={githubInput}
          onChange={(e) => setGithubInput(e.target.value)}
          placeholder="Public GitHub URL or owner/repo..."
          aria-label="Public GitHub repository URL"
          disabled={busy}
          style={{
            flex: 1,
            minWidth: 0,
            background: '#08090B',
            border: '1px solid var(--rule-hairline)',
            color: 'var(--ink-warm)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.74rem',
            padding: '0.55rem 0.75rem',
          }}
        />
        <button
          type="submit"
          disabled={busy}
          className="arch-btn"
          style={{ minHeight: '40px', padding: '0.45rem 0.85rem' }}
        >
          <GitBranch size={14} />
          Fetch
        </button>
      </form>

      {displayError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 0.75rem',
            marginBottom: '0.95rem',
            border: '1px solid var(--accent-crimson)',
            color: 'var(--accent-crimson)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
          }}
        >
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>{displayError}</span>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem',
          paddingTop: '0.8rem',
          borderTop: '1px solid var(--rule-hairline)',
        }}
      >
        <span className="mono-meta" style={{ color: 'var(--ink-muted)', marginRight: '0.35rem' }}>
          SAMPLES:
        </span>
        {SAMPLE_REPOSITORIES.map((repo) => {
          const isActive = activeSampleId === repo.id;
          return (
            <button
              key={repo.id}
              type="button"
              onClick={() => onSelectSample(repo.id)}
              className="mono-meta"
              style={{
                background: isActive ? 'var(--accent-cyan-dim)' : 'transparent',
                color: isActive ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                border: `1px solid ${isActive ? 'var(--accent-cyan)' : 'var(--rule-hairline)'}`,
                padding: '0.35rem 0.65rem',
                minHeight: '34px',
                cursor: 'pointer',
              }}
            >
              {repo.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
