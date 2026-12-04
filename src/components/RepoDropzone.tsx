import { useRef, useState, type InputHTMLAttributes } from 'react';
import { FolderUp, FileCode2, AlertTriangle } from 'lucide-react';
import type { RawSourceFile, RepoAnalysis } from '../engine/types';
import { readDroppedDataTransfer, readFileList } from '../engine/fileLoader';
import { SAMPLE_REPOSITORIES } from '../engine/sampleRepos';
import { MagneticButton } from './MagneticButton';

interface RepoDropzoneProps {
  analysis: RepoAnalysis;
  activeSampleId: string | null;
  onAnalyzeFiles: (files: RawSourceFile[], repoName?: string) => void;
  onSelectSample: (sampleId: string) => void;
  onOpenExplorer: () => void;
  reducedMotion?: boolean;
  compact?: boolean;
}

export function RepoDropzone({
  analysis,
  activeSampleId,
  onAnalyzeFiles,
  onSelectSample,
  onOpenExplorer,
  reducedMotion = false,
  compact = false,
}: RepoDropzoneProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const handleFiles = async (files: RawSourceFile[], label?: string) => {
    setStatusError(null);
    if (files.length === 0) {
      setStatusError('No supported source files (.ts, .tsx, .js, .jsx, .py, .css) found.');
      return;
    }
    onAnalyzeFiles(files, label);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    setIsParsing(true);
    try {
      const files = await readDroppedDataTransfer(e.dataTransfer);
      await handleFiles(files);
    } catch {
      setStatusError('Could not read dropped folder or files.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFolderPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setIsParsing(true);
    try {
      const files = await readFileList(e.target.files);
      await handleFiles(files);
    } finally {
      setIsParsing(false);
      e.target.value = '';
    }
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
        padding: compact ? '1.25rem' : '1.65rem',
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
          paddingBottom: '0.85rem',
          marginBottom: '1.1rem',
        }}
      >
        <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
          {isParsing ? 'PARSING AST GRAPH...' : 'INGEST REPOSITORY'}
        </span>
        <span className="mono-meta" style={{ color: 'var(--ink-secondary)' }}>
          {analysis.stats.totalFiles} FILES · {analysis.stats.totalLoc.toLocaleString()} LOC
        </span>
      </div>

      <p
        style={{
          margin: '0 0 1.25rem 0',
          fontSize: '0.94rem',
          color: 'var(--ink-secondary)',
          maxWidth: '42ch',
        }}
      >
        Drop a local source folder or select files to compute live dependency topology, unreachable
        dead modules, and circular reference chains locally in your browser.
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
        accept=".ts,.tsx,.js,.jsx,.mjs,.cjs,.py,.css,.scss,.vue,.svelte"
        style={{ display: 'none' }}
        onChange={handleFolderPick}
        aria-label="Select source files"
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '1.1rem' }}>
        <MagneticButton
          variant="primary"
          reducedMotion={reducedMotion}
          onClick={() => folderInputRef.current?.click()}
        >
          <FolderUp size={15} strokeWidth={1.75} />
          Upload Folder
        </MagneticButton>

        <MagneticButton
          reducedMotion={reducedMotion}
          onClick={() => filesInputRef.current?.click()}
        >
          <FileCode2 size={15} strokeWidth={1.75} />
          Select Files
        </MagneticButton>

        <MagneticButton
          variant="amber"
          reducedMotion={reducedMotion}
          onClick={onOpenExplorer}
        >
          Open Explorer
        </MagneticButton>
      </div>

      {statusError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 0.75rem',
            marginBottom: '1rem',
            border: '1px solid var(--accent-crimson)',
            color: 'var(--accent-crimson)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.74rem',
          }}
        >
          <AlertTriangle size={14} />
          {statusError}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem',
          paddingTop: '0.85rem',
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
