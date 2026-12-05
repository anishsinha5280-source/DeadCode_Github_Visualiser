import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import type { AnalysisProgress, IngestionNotice, RawSourceFile, RepoAnalysis } from '../analysis/types';
import type { AnalysisStatus } from '../workers/useAnalysisWorker';
import { RepoDropzone } from './RepoDropzone';

interface SectionIntroProps {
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
  onScrollToTopology: () => void;
  reducedMotion: boolean;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function SectionIntro({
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
  onScrollToTopology,
  reducedMotion,
}: SectionIntroProps) {
  const headlineLines = ['EXPOSE THE', 'ARCHITECTURE', 'BENEATH SYNTAX.'];

  return (
    <section
      id="section-intro"
      className="story-section"
      style={{
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: '88px',
        paddingBottom: 'clamp(1.75rem, 4vw, 3rem)',
        pointerEvents: 'none',
      }}
    >
      <div className="shell-container" style={{ width: '100%' }}>
        {/* Top architectural rule & live telemetry */}
        <motion.div
          initial={reducedMotion ? false : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
          style={{
            transformOrigin: 'left center',
            borderBottom: '1px solid var(--rule-hairline)',
            paddingBottom: '0.75rem',
            marginBottom: 'clamp(1.75rem, 4vw, 3.25rem)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <span className="mono-meta" style={{ color: 'var(--ink-secondary)' }}>
            STATIC DEPENDENCY CARTOGRAPHY · LOCAL CLIENT-SIDE ENGINE
          </span>
          <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
            HOVER 3D NODES TO INSPECT MODULES
          </span>
        </motion.div>

        {/* Massive Editorial Headline */}
        <h1 className="display-hero" style={{ maxWidth: '14ch' }}>
          {headlineLines.map((line, i) => (
            <span
              key={line}
              style={{
                display: 'block',
                overflow: 'hidden',
              }}
            >
              <motion.span
                initial={reducedMotion ? false : { y: '105%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{
                  duration: 0.85,
                  delay: reducedMotion ? 0 : 0.08 + i * 0.09,
                  ease: EASE_OUT_EXPO,
                }}
                style={{
                  display: 'block',
                  color: i === 2 ? 'var(--ink-secondary)' : 'var(--ink-warm)',
                }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>
      </div>

      {/* Bottom Asymmetric Grid: Editorial thesis left, Upload Control right */}
      <div className="shell-container" style={{ width: '100%', marginTop: '2.5rem' }}>
        <div className="hero-bottom-grid">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: reducedMotion ? 0 : 0.36, ease: EASE_OUT_EXPO }}
            style={{ pointerEvents: 'auto' }}
          >
            <p
              style={{
                margin: '0 0 1.4rem 0',
                fontSize: 'clamp(1rem, 1.35vw, 1.18rem)',
                lineHeight: 1.55,
                color: 'var(--ink-secondary)',
                maxWidth: '46ch',
              }}
            >
              DeadCode parses real import graphs directly in your browser to reveal unreachable
              files, circular dependencies, and structural complexity hotspots—rendered as a live
              spatial blueprint.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="arch-btn"
                onClick={onScrollToTopology}
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                <span>Begin Structural Walkthrough</span>
                <ArrowDown size={14} />
              </button>

              <span className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                ACTIVE HEALTH: <strong style={{ color: 'var(--ink-warm)' }}>{analysis.stats.healthScore}/100</strong>
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: reducedMotion ? 0 : 0.44, ease: EASE_OUT_EXPO }}
          >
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
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
