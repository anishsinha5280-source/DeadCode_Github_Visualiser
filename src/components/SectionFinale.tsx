import type { AnalysisProgress, IngestionNotice, RawSourceFile, RepoAnalysis } from '../analysis/types';
import type { AnalysisStatus } from '../workers/useAnalysisWorker';
import { RepoDropzone } from './RepoDropzone';

interface SectionFinaleProps {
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
  reducedMotion: boolean;
}

export function SectionFinale({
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
  reducedMotion,
}: SectionFinaleProps) {
  return (
    <section
      id="section-finale"
      className="story-section"
      style={{
        minHeight: '100svh',
        display: 'flex',
        alignItems: 'center',
        paddingBlock: 'clamp(4rem, 9vw, 7rem)',
        pointerEvents: 'none',
      }}
    >
      <div className="shell-container" style={{ width: '100%' }}>
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            textAlign: 'left',
            borderLeft: '1px solid var(--rule-strong)',
            paddingLeft: 'clamp(1.25rem, 4vw, 3rem)',
            pointerEvents: 'auto',
            background: 'rgba(11, 12, 14, 0.72)',
            paddingBlock: '2rem',
            paddingRight: 'clamp(1rem, 3vw, 2rem)',
          }}
        >
          <span
            className="mono-meta"
            style={{
              display: 'block',
              color: 'var(--accent-cyan)',
              marginBottom: '1rem',
            }}
          >
            SYSTEM CONVERGENCE · ZERO SERVER UPLOAD
          </span>

          <h2 className="display-section" style={{ marginBottom: '1.15rem' }}>
            Audit your own architecture before complexity compounds.
          </h2>

          <p
            style={{
              color: 'var(--ink-secondary)',
              fontSize: '1.02rem',
              maxWidth: '50ch',
              margin: '0 0 2rem 0',
            }}
          >
            Everything runs deterministically inside your browser tab. Your source code never
            leaves your machine.
          </p>

          <RepoDropzone
            analysis={analysis}
            activeSampleId={activeSampleId}
            status={status}
            progress={progress}
            workerError={workerError}
            onAnalyzeFiles={onAnalyzeFiles}
            onAnalyzeGitHub={onAnalyzeGitHub}
            onCancel={onCancel}
            onSelectSample={onSelectSample}
            onOpenExplorer={onOpenExplorer}
            reducedMotion={reducedMotion}
            compact
          />
        </div>
      </div>
    </section>
  );
}
