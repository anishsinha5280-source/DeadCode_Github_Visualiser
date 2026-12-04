import { Component, type ReactNode, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { RepoAnalysis } from '../engine/types';
import { ArchitectureScene } from './ArchitectureScene';
import { BlueprintFallback } from './BlueprintFallback';

interface ArchitectureStageProps {
  analysis: RepoAnalysis;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  filterMode: 'all' | 'dead' | 'cycles' | 'complex';
  onHoverNode: (id: string | null) => void;
  onSelectNode: (id: string) => void;
  reducedMotion: boolean;
  isCompactViewport: boolean;
  focusedExplorerMode: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

export default function ArchitectureStage({
  analysis,
  selectedNodeId,
  hoveredNodeId,
  filterMode,
  onHoverNode,
  onSelectNode,
  reducedMotion,
  isCompactViewport,
  focusedExplorerMode,
}: ArchitectureStageProps) {
  const [webglReady, setWebglReady] = useState<boolean>(true);

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  if (!webglReady) {
    return <BlueprintFallback analysis={analysis} />;
  }

  return (
    <WebGLErrorBoundary fallback={<BlueprintFallback analysis={analysis} />}>
      <Canvas
        dpr={isCompactViewport ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [0.6, 0.8, 13.5], fov: 42, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <ArchitectureScene
          analysis={analysis}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          filterMode={filterMode}
          onHoverNode={onHoverNode}
          onSelectNode={onSelectNode}
          reducedMotion={reducedMotion}
          isCompactViewport={isCompactViewport}
          focusedExplorerMode={focusedExplorerMode}
        />
        {focusedExplorerMode && (
          <OrbitControls
            enableDamping
            dampingFactor={0.07}
            enablePan
            minDistance={4}
            maxDistance={24}
          />
        )}
      </Canvas>
    </WebGLErrorBoundary>
  );
}
