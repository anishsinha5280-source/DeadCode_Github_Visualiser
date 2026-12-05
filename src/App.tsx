import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { analyzeRepository } from './engine/analyzer';
import { SAMPLE_REPOSITORIES } from './engine/sampleRepos';
import type {
  ColorByMode,
  DependencyEdge,
  IngestionNotice,
  RawSourceFile,
  RepoAnalysis,
  StoredSnapshotSummary,
  VisualizationMode,
} from './analysis/types';
import { simulateChangeImpact } from './analysis/change-impact/impactEngine';
import { fetchGitHubRepository } from './features/upload/githubLoader';
import {
  clearAllStoredSnapshots,
  listSnapshotSummaries,
  loadSnapshotById,
  saveAnalysisSnapshot,
} from './storage/indexedDb';
import { loadPreferences, savePreferences } from './storage/preferences';
import { useAnalysisWorker } from './workers/useAnalysisWorker';
import { choreographyRef } from './scene/choreography';
import { BlueprintFallback } from './scene/BlueprintFallback';
import type { SceneFilterCriteria } from './scene/ArchitectureScene';
import { OrbitExplorerHud } from './features/architecture-explorer/OrbitExplorerHud';
import { TopRail } from './components/TopRail';
import { SectionIntro } from './components/SectionIntro';
import { SectionUnderstand } from './components/SectionUnderstand';
import { SectionComplexity } from './components/SectionComplexity';
import { AnalysisWorkspace, type WorkspaceTab } from './components/AnalysisWorkspace';
import { SectionFinale } from './components/SectionFinale';

gsap.registerPlugin(ScrollTrigger);

const LazyArchitectureStage = lazy(() => import('./scene/ArchitectureStage'));

function lerpTuple(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function App() {
  const defaultSample = SAMPLE_REPOSITORIES[0];
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [activeSampleId, setActiveSampleId] = useState<string | null>(defaultSample.id);
  const [analysis, setAnalysis] = useState<RepoAnalysis>(() =>
    analyzeRepository(defaultSample.files, defaultSample.name),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => analysis.nodes[0]?.id || null,
  );
  const [selectedEdge, setSelectedEdge] = useState<DependencyEdge | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('topology');
  const [focusedExplorerMode, setFocusedExplorerMode] = useState(false);

  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>(
    initialPrefs.visualizationMode,
  );
  const [colorBy, setColorBy] = useState<ColorByMode>(initialPrefs.colorBy);
  const [showLabels3D, setShowLabels3D] = useState<boolean>(initialPrefs.showLabels3D);
  const [showClusters3D, setShowClusters3D] = useState<boolean>(initialPrefs.showClusters3D);
  const [isolateNeighborhood, setIsolateNeighborhood] = useState(false);
  const [cameraResetNonce, setCameraResetNonce] = useState(0);

  const [filterCriteria, setFilterCriteria] = useState<SceneFilterCriteria>({
    legacyFilter: 'all',
    language: 'ALL',
    minComplexity: 0,
    minDependencies: 0,
    onlySecurity: false,
    searchQuery: '',
  });

  const [snapshots, setSnapshots] = useState<StoredSnapshotSummary[]>([]);
  const [selectedBaselineId, setSelectedBaselineId] = useState<string>('');
  const [baselineSnapshot, setBaselineSnapshot] = useState<RepoAnalysis | null>(null);

  const worker = useAnalysisWorker();

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  const lenisRef = useRef<Lenis | null>(null);

  // Persist lightweight UI preferences
  useEffect(() => {
    savePreferences({
      visualizationMode,
      colorBy,
      showLabels3D,
      showClusters3D,
    });
  }, [visualizationMode, colorBy, showLabels3D, showClusters3D]);

  // Load IndexedDB snapshot list on startup
  useEffect(() => {
    void listSnapshotSummaries().then(setSnapshots);
  }, []);

  // Load selected baseline snapshot from IndexedDB when changed
  useEffect(() => {
    if (!selectedBaselineId) {
      setBaselineSnapshot(null);
      return;
    }
    void loadSnapshotById(selectedBaselineId).then((snap) => {
      if (snap) setBaselineSnapshot(snap);
    });
  }, [selectedBaselineId]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    const onResize = () => setIsCompactViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    if (!focusedExplorerMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusedExplorerMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedExplorerMode]);

  useEffect(() => {
    if (reducedMotion || focusedExplorerMode) {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion, focusedExplorerMode]);

  // Preserve GSAP ScrollTrigger 3D choreography + editorial parallax timelines verbatim
  useEffect(() => {
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: '#section-intro',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          choreographyRef.current.stage = 'intro';
          choreographyRef.current.camPos = lerpTuple([0.6, 0.8, 13.5], [3.2, 1.4, 11.8], p);
          choreographyRef.current.camTarget = lerpTuple([-1.4, 0.1, 0], [-1.0, 0.2, 0], p);
          choreographyRef.current.edgeReveal = 0.35 + p * 0.25;
          choreographyRef.current.explosion = 0;
          choreographyRef.current.stressFocus = 0.15 + p * 0.15;
          choreographyRef.current.spinRate = 0.08;
        },
      });

      ScrollTrigger.create({
        trigger: '#section-understand',
        start: 'top center',
        end: 'bottom center',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          choreographyRef.current.stage = 'understand';
          choreographyRef.current.camPos = lerpTuple([3.2, 1.4, 11.8], [6.2, 2.2, 9.6], p);
          choreographyRef.current.camTarget = lerpTuple([-1.0, 0.2, 0], [-0.4, 0.0, 0], p);
          choreographyRef.current.edgeReveal = 0.4 + p * 0.6;
          choreographyRef.current.explosion = 0;
          choreographyRef.current.stressFocus = 0.3 + p * 0.2;
          choreographyRef.current.spinRate = 0.12;
        },
      });

      ScrollTrigger.create({
        trigger: '#section-complexity',
        start: 'top center',
        end: 'bottom center',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          choreographyRef.current.stage = 'complexity';
          choreographyRef.current.camPos = lerpTuple([6.2, 2.2, 9.6], [-4.8, 4.2, 11.4], p);
          choreographyRef.current.camTarget = lerpTuple([-0.4, 0.0, 0], [1.1, -0.3, 0], p);
          choreographyRef.current.edgeReveal = 1;
          choreographyRef.current.explosion = p;
          choreographyRef.current.stressFocus = 0.5 + p * 0.5;
          choreographyRef.current.spinRate = 0.06;
        },
      });

      ScrollTrigger.create({
        trigger: '#section-finale',
        start: 'top bottom',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          choreographyRef.current.stage = 'converge';
          choreographyRef.current.camPos = lerpTuple([-4.8, 4.2, 11.4], [0.0, 0.3, 13.0], p);
          choreographyRef.current.camTarget = lerpTuple([1.1, -0.3, 0], [0, 0, 0], p);
          choreographyRef.current.edgeReveal = 1;
          choreographyRef.current.explosion = 0.85 * (1 - p);
          choreographyRef.current.stressFocus = 0.8 - p * 0.55;
          choreographyRef.current.spinRate = 0.09;
        },
      });

      if (!reducedMotion) {
        gsap.utils.toArray<HTMLElement>('.parallax-copy').forEach((el) => {
          gsap.fromTo(
            el,
            { y: 18 },
            {
              y: -18,
              ease: 'none',
              scrollTrigger: {
                trigger: el,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
              },
            },
          );
        });
      }
    });

    return () => ctx.revert();
  }, [reducedMotion, analysis.repoName]);

  const jumpToSection = useCallback((sectionId: string) => {
    setFocusedExplorerMode(false);
    const target = document.getElementById(sectionId);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: -56 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const commitAnalysisResult = useCallback(
    async (result: RepoAnalysis, sampleId: string | null, shouldJump = true) => {
      setActiveSampleId(sampleId);
      setAnalysis(result);
      setFilterCriteria((prev) => ({ ...prev, legacyFilter: 'all', language: 'ALL', searchQuery: '' }));
      setSelectedNodeId(result.nodes[0]?.id || null);
      setSelectedEdge(null);
      setHoveredNodeId(null);
      if (shouldJump) jumpToSection('section-workspace');
      await saveAnalysisSnapshot(result);
      const updated = await listSnapshotSummaries();
      setSnapshots(updated);
    },
    [jumpToSection],
  );

  const handleAnalyzeFiles = useCallback(
    async (
      files: RawSourceFile[],
      options?: {
        repoName?: string;
        sourceKind?: RepoAnalysis['sourceKind'];
        ingestionNotice?: IngestionNotice;
      },
    ) => {
      try {
        const result = await worker.runAnalysis({
          files,
          repoName: options?.repoName,
          sourceKind: options?.sourceKind || 'folder',
          ingestionNotice: options?.ingestionNotice,
        });
        await commitAnalysisResult(result, null, true);
      } catch {
        // Error state is handled by worker hook
      }
    },
    [worker, commitAnalysisResult],
  );

  const handleAnalyzeGitHub = useCallback(
    async (repoUrl: string) => {
      const signal = worker.beginUpload(`Fetching ${repoUrl} via GitHub API`);
      try {
        const fetched = await fetchGitHubRepository(repoUrl, {
          signal,
          onProgress: (pct, detail) => worker.updateProgress('Fetching GitHub repo', pct, detail),
        });
        const result = await worker.runAnalysis({
          files: fetched.files,
          repoName: fetched.repoName,
          sourceKind: 'github',
          sourceRef: fetched.sourceRef,
          gitEvolution: fetched.gitEvolution,
          ingestionNotice: fetched.notice,
        });
        await commitAnalysisResult(result, null, true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          worker.fail(err instanceof Error ? err.message : 'GitHub fetch failed.');
        }
      }
    },
    [worker, commitAnalysisResult],
  );

  const handleCompareGitHubRef = useCallback(
    async (sha: string) => {
      if (!analysis.sourceRef) return;
      const signal = worker.beginUpload(`Fetching baseline commit ${sha.slice(0, 7)}`);
      try {
        const fetched = await fetchGitHubRepository(analysis.sourceRef, {
          refOverride: sha,
          signal,
          onProgress: (pct, detail) => worker.updateProgress('Fetching commit snapshot', pct, detail),
        });
        const snap = await worker.runAnalysis({
          files: fetched.files,
          repoName: `${fetched.repoName}@${sha.slice(0, 7)}`,
          sourceKind: 'github',
          sourceRef: fetched.sourceRef,
          gitEvolution: fetched.gitEvolution,
          ingestionNotice: fetched.notice,
        });
        setBaselineSnapshot(snap);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          worker.fail(err instanceof Error ? err.message : 'Could not fetch commit snapshot.');
        }
      }
    },
    [analysis.sourceRef, worker],
  );

  const handleSelectSample = useCallback((sampleId: string) => {
    const found = SAMPLE_REPOSITORIES.find((s) => s.id === sampleId);
    if (!found) return;
    const result = analyzeRepository(found.files, found.name);
    setActiveSampleId(found.id);
    setAnalysis(result);
    setFilterCriteria((prev) => ({ ...prev, legacyFilter: 'all', language: 'ALL', searchQuery: '' }));
    setSelectedNodeId(result.nodes[0]?.id || null);
    setSelectedEdge(null);
    setHoveredNodeId(null);
  }, []);

  const handleSelectNodeAndExplore = useCallback(
    (id: string) => {
      setSelectedNodeId(id);
      jumpToSection('section-workspace');
    },
    [jumpToSection],
  );

  const handleInspectFilter = useCallback(
    (filter: 'dead' | 'cycles' | 'complex', focusId?: string) => {
      setFilterCriteria((prev) => ({ ...prev, legacyFilter: filter }));
      if (focusId) setSelectedNodeId(focusId);
      jumpToSection('section-workspace');
    },
    [jumpToSection],
  );

  const handleClearHistory = useCallback(async () => {
    await clearAllStoredSnapshots();
    setSnapshots([]);
    setSelectedBaselineId('');
    setBaselineSnapshot(null);
  }, []);

  const selectedModule = useMemo(
    () => analysis.nodes.find((n) => n.id === selectedNodeId) || null,
    [analysis.nodes, selectedNodeId],
  );

  // Change-impact highlighting sets for 3D scene
  const { impactAffectedSet, impactDirectSet } = useMemo(() => {
    if (visualizationMode !== 'change-impact' || !selectedNodeId) {
      return { impactAffectedSet: null, impactDirectSet: null };
    }
    const sim = simulateChangeImpact(selectedNodeId, analysis.nodes);
    if (!sim) return { impactAffectedSet: null, impactDirectSet: null };
    return {
      impactAffectedSet: new Set([sim.sourceFile, ...sim.allAffected]),
      impactDirectSet: new Set([sim.sourceFile, ...sim.directDependents]),
    };
  }, [visualizationMode, selectedNodeId, analysis.nodes]);

  return (
    <div className="blueprint-grid" style={{ position: 'relative', minHeight: '100vh' }}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <TopRail
        analysis={analysis}
        onJumpTo={jumpToSection}
        focusedExplorerMode={focusedExplorerMode}
        onToggle3DInspect={() => setFocusedExplorerMode((v) => !v)}
      />

      {/* Persistent Fixed 3D Architecture Stage */}
      <div
        aria-label="Interactive 3D software architecture visualization"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: focusedExplorerMode ? 30 : 1,
          transition: 'opacity 250ms ease',
        }}
      >
        <Suspense fallback={<BlueprintFallback analysis={analysis} />}>
          <LazyArchitectureStage
            analysis={analysis}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdge?.id || null}
            hoveredNodeId={hoveredNodeId}
            visualizationMode={visualizationMode}
            colorBy={colorBy}
            filterCriteria={filterCriteria}
            isolateNeighborhood={isolateNeighborhood}
            impactAffectedSet={impactAffectedSet}
            impactDirectSet={impactDirectSet}
            showLabels3D={showLabels3D}
            showClusters3D={showClusters3D}
            cameraResetNonce={cameraResetNonce}
            onHoverNode={setHoveredNodeId}
            onSelectNode={(id) => {
              setSelectedNodeId(id);
              if (!focusedExplorerMode) {
                jumpToSection('section-workspace');
              }
            }}
            onDoubleClickNode={(id) => {
              setSelectedNodeId(id);
              setIsolateNeighborhood((prev) => (selectedNodeId === id ? !prev : true));
            }}
            onSelectEdge={setSelectedEdge}
            reducedMotion={reducedMotion}
            isCompactViewport={isCompactViewport}
            focusedExplorerMode={focusedExplorerMode}
          />
        </Suspense>
      </div>

      {/* 3D Orbit Explorer HUD */}
      {focusedExplorerMode && (
        <OrbitExplorerHud
          analysis={analysis}
          selectedModule={selectedModule}
          selectedEdge={selectedEdge}
          visualizationMode={visualizationMode}
          colorBy={colorBy}
          filterCriteria={filterCriteria}
          isolateNeighborhood={isolateNeighborhood}
          showLabels3D={showLabels3D}
          showClusters3D={showClusters3D}
          onChangeMode={setVisualizationMode}
          onChangeColorBy={setColorBy}
          onChangeFilters={setFilterCriteria}
          onToggleIsolate={() => setIsolateNeighborhood((v) => !v)}
          onToggleLabels={() => setShowLabels3D((v) => !v)}
          onToggleClusters={() => setShowClusters3D((v) => !v)}
          onResetCamera={() => {
            setIsolateNeighborhood(false);
            setCameraResetNonce((n) => n + 1);
          }}
          onSelectNode={setSelectedNodeId}
          onOpenModuleInWorkspace={(id) => {
            setSelectedNodeId(id);
            setFocusedExplorerMode(false);
            jumpToSection('section-workspace');
          }}
          onExitOrbit={() => setFocusedExplorerMode(false)}
        />
      )}

      {/* Narrative Scroll Journey & Workspace */}
      <main
        id="main-content"
        className="narrative-layer"
        style={{
          opacity: focusedExplorerMode ? 0 : 1,
          pointerEvents: focusedExplorerMode ? 'none' : undefined,
          transition: 'opacity 220ms ease',
        }}
      >
        <SectionIntro
          analysis={analysis}
          activeSampleId={activeSampleId}
          status={worker.status}
          progress={worker.progress}
          workerError={worker.error}
          onAnalyzeFiles={handleAnalyzeFiles}
          onAnalyzeGitHub={handleAnalyzeGitHub}
          onCancel={worker.cancel}
          onSelectSample={handleSelectSample}
          onOpenExplorer={() => jumpToSection('section-workspace')}
          onScrollToTopology={() => jumpToSection('section-understand')}
          reducedMotion={reducedMotion}
        />

        <SectionUnderstand
          analysis={analysis}
          onSelectNodeAndExplore={handleSelectNodeAndExplore}
        />

        <SectionComplexity
          analysis={analysis}
          onInspectFilter={handleInspectFilter}
        />

        <AnalysisWorkspace
          analysis={analysis}
          activeSampleId={activeSampleId}
          selectedNodeId={selectedNodeId}
          filterMode={filterCriteria.legacyFilter}
          activeTab={workspaceTab}
          snapshots={snapshots}
          selectedBaselineId={selectedBaselineId}
          baselineSnapshot={baselineSnapshot}
          onChangeTab={setWorkspaceTab}
          onSelectNode={setSelectedNodeId}
          onChangeFilter={(legacyFilter) =>
            setFilterCriteria((prev) => ({ ...prev, legacyFilter }))
          }
          onAnalyzeFiles={handleAnalyzeFiles}
          onSelectSample={handleSelectSample}
          onFocus3DOrbit={() => setFocusedExplorerMode(true)}
          onVisualizeImpact3D={() => {
            setVisualizationMode('change-impact');
            setFocusedExplorerMode(true);
          }}
          onSelectBaselineId={setSelectedBaselineId}
          onCompareGitHubRef={handleCompareGitHubRef}
          onClearHistory={handleClearHistory}
        />

        <SectionFinale
          analysis={analysis}
          activeSampleId={activeSampleId}
          status={worker.status}
          progress={worker.progress}
          workerError={worker.error}
          onAnalyzeFiles={handleAnalyzeFiles}
          onAnalyzeGitHub={handleAnalyzeGitHub}
          onCancel={worker.cancel}
          onSelectSample={handleSelectSample}
          onOpenExplorer={() => jumpToSection('section-workspace')}
          reducedMotion={reducedMotion}
        />
      </main>

      <footer
        style={{
          position: 'relative',
          zIndex: 5,
          background: 'var(--bg-obsidian)',
          borderTop: '1px solid var(--rule-hairline)',
          paddingBlock: '1.5rem',
        }}
      >
        <div
          className="shell-container"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <span className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
            DEADCODE · CODEBASE ARCHAEOLOGIST
          </span>
          <span className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
            ALL PARSING EXECUTES CLIENT-SIDE · ZERO SOURCE CODE TRANSMITTED
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
