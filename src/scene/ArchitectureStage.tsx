import { Component, type ReactNode, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type {
  ColorByMode,
  DependencyEdge,
  RepoAnalysis,
  VisualizationMode,
} from '../analysis/types';
import { ArchitectureScene, type SceneFilterCriteria } from './ArchitectureScene';
import { BlueprintFallback } from './BlueprintFallback';

interface ArchitectureStageProps {
  analysis: RepoAnalysis;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  visualizationMode: VisualizationMode;
  colorBy: ColorByMode;
  filterCriteria: SceneFilterCriteria;
  isolateNeighborhood: boolean;
  impactAffectedSet: Set<string> | null;
  impactDirectSet: Set<string> | null;
  showLabels3D: boolean;
  showClusters3D: boolean;
  cameraResetNonce: number;
  onHoverNode: (id: string | null) => void;
  onSelectNode: (id: string) => void;
  onDoubleClickNode: (id: string) => void;
  onSelectEdge: (edge: DependencyEdge | null) => void;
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

export default function ArchitectureStage(props: ArchitectureStageProps) {
  const [webglReady, setWebglReady] = useState<boolean>(true);

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  if (!webglReady) {
    return <BlueprintFallback analysis={props.analysis} />;
  }

  return (
    <WebGLErrorBoundary fallback={<BlueprintFallback analysis={props.analysis} />}>
      <Canvas
        dpr={props.isCompactViewport ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [0.6, 0.8, 13.5], fov: 42, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <ArchitectureScene {...props} />
      </Canvas>
    </WebGLErrorBoundary>
  );
}
