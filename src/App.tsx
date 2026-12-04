import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { analyzeRepository } from './engine/analyzer';
import { SAMPLE_REPOSITORIES } from './engine/sampleRepos';
import type { RawSourceFile, RepoAnalysis } from './engine/types';
import { choreographyRef } from './scene/choreography';
import { BlueprintFallback } from './scene/BlueprintFallback';
import { TopRail } from './components/TopRail';
import { SectionIntro } from './components/SectionIntro';
import { SectionUnderstand } from './components/SectionUnderstand';
import { SectionComplexity } from './components/SectionComplexity';
import { AnalysisWorkspace } from './components/AnalysisWorkspace';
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
  const [activeSampleId, setActiveSampleId] = useState<string | null>(defaultSample.id);
  const [analysis, setAnalysis] = useState<RepoAnalysis>(() =>
    analyzeRepository(defaultSample.files, defaultSample.name),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => analysis.nodes[0]?.id || null,
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'dead' | 'cycles' | 'complex'>('all');
  const [focusedExplorerMode, setFocusedExplorerMode] = useState(false);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  const lenisRef = useRef<Lenis | null>(null);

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

  // Escape exits 3D Orbit inspect mode
  useEffect(() => {
    if (!focusedExplorerMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusedExplorerMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedExplorerMode]);

  // Smooth scrolling via Lenis + GSAP ScrollTrigger orchestration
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

  // GSAP ScrollTrigger 3D choreography + editorial parallax timelines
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

  const handleAnalyzeFiles = useCallback(
    (files: RawSourceFile[], repoName?: string) => {
      const result = analyzeRepository(files, repoName);
      setActiveSampleId(null);
      setAnalysis(result);
      setFilterMode('all');
      setSelectedNodeId(result.nodes[0]?.id || null);
      setHoveredNodeId(null);
      jumpToSection('section-workspace');
    },
    [jumpToSection],
  );

  const handleSelectSample = useCallback((sampleId: string) => {
    const found = SAMPLE_REPOSITORIES.find((s) => s.id === sampleId);
    if (!found) return;
    const result = analyzeRepository(found.files, found.name);
    setActiveSampleId(found.id);
    setAnalysis(result);
    setFilterMode('all');
    setSelectedNodeId(result.nodes[0]?.id || null);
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
      setFilterMode(filter);
      if (focusId) setSelectedNodeId(focusId);
      jumpToSection('section-workspace');
    },
    [jumpToSection],
  );

  const selectedModule = useMemo(
    () => analysis.nodes.find((n) => n.id === selectedNodeId) || null,
    [analysis.nodes, selectedNodeId],
  );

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
            hoveredNodeId={hoveredNodeId}
            filterMode={filterMode}
            onHoverNode={setHoveredNodeId}
            onSelectNode={(id) => {
              setSelectedNodeId(id);
              if (!focusedExplorerMode) {
                jumpToSection('section-workspace');
              }
            }}
            reducedMotion={reducedMotion}
            isCompactViewport={isCompactViewport}
            focusedExplorerMode={focusedExplorerMode}
          />
        </Suspense>
      </div>

      {/* 3D Orbit Floating Inspector HUD */}
      {focusedExplorerMode && (
        <div
          style={{
            position: 'fixed',
            bottom: '1.5rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: 'min(920px, calc(100vw - 2rem))',
            background: 'rgba(11, 12, 14, 0.92)',
            border: '1px solid var(--rule-strong)',
            padding: '0.85rem 1.15rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
          }}
        >
          <div>
            <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
              3D ARCHITECTURE ORBIT · DRAG TO ROTATE · SCROLL TO ZOOM · CLICK NODE TO FOCUS
            </div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.82rem',
                color: 'var(--ink-warm)',
                marginTop: '0.2rem',
              }}
            >
              {selectedModule
                ? `${selectedModule.id} — LOC ${selectedModule.loc} · CPLX ${selectedModule.complexity} · ${selectedModule.imports.length} IMPORTS`
                : `${analysis.repoName} (${analysis.stats.totalFiles} modules)`}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {(['all', 'dead', 'cycles', 'complex'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className="mono-meta"
                style={{
                  background: filterMode === mode ? 'var(--ink-warm)' : 'transparent',
                  color: filterMode === mode ? 'var(--bg-obsidian)' : 'var(--ink-secondary)',
                  border: '1px solid var(--rule-hairline)',
                  padding: '0.35rem 0.65rem',
                  cursor: 'pointer',
                  minHeight: '34px',
                }}
              >
                {mode}
              </button>
            ))}
            <button
              type="button"
              className="arch-btn arch-btn--amber"
              onClick={() => setFocusedExplorerMode(false)}
              style={{ minHeight: '34px', padding: '0.35rem 0.85rem' }}
            >
              Return to Page
            </button>
          </div>
        </div>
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
          onAnalyzeFiles={handleAnalyzeFiles}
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
          filterMode={filterMode}
          onSelectNode={setSelectedNodeId}
          onChangeFilter={setFilterMode}
          onAnalyzeFiles={handleAnalyzeFiles}
          onSelectSample={handleSelectSample}
          onFocus3DOrbit={() => setFocusedExplorerMode(true)}
        />

        <SectionFinale
          analysis={analysis}
          activeSampleId={activeSampleId}
          onAnalyzeFiles={handleAnalyzeFiles}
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
            DEADCODE · ARCHITECTURAL CARTOGRAPHY ENGINE
          </span>
          <span className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
            ALL PARSING EXECUTES CLIENT-SIDE · ZERO DATA LEAVES YOUR BROWSER
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
