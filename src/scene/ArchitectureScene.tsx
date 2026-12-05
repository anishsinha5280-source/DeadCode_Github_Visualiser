import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type {
  ColorByMode,
  DependencyEdge,
  ModuleNode,
  RepoAnalysis,
  SupportedLanguage,
  VisualizationMode,
} from '../analysis/types';
import { choreographyRef } from './choreography';

export interface SceneFilterCriteria {
  legacyFilter: 'all' | 'dead' | 'cycles' | 'complex';
  language: SupportedLanguage | 'ALL';
  minComplexity: number;
  minDependencies: number;
  onlySecurity: boolean;
  searchQuery: string;
}

interface ArchitectureSceneProps {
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

const COLOR_HEALTHY = new THREE.Color('#E5E1D6');
const COLOR_ENTRY = new THREE.Color('#38E8FF');
const COLOR_AMBER = new THREE.Color('#F5A623');
const COLOR_CRIMSON = new THREE.Color('#FF5449');
const COLOR_DIM = new THREE.Color('#272B33');
const COLOR_COOL = new THREE.Color('#5A7B90');
const COLOR_EDGE_BASE = new THREE.Color('#475161');
const COLOR_EDGE_CYAN = new THREE.Color('#38E8FF');
const COLOR_EDGE_CYCLE = new THREE.Color('#FF5449');
const COLOR_EDGE_AMBER = new THREE.Color('#F5A623');

const LANG_COLORS: Record<SupportedLanguage, THREE.Color> = {
  TypeScript: new THREE.Color('#38E8FF'),
  JavaScript: new THREE.Color('#F5A623'),
  Python: new THREE.Color('#6CE5A8'),
  CSS: new THREE.Color('#B5A8FF'),
  JSON: new THREE.Color('#9A9890'),
  Markdown: new THREE.Color('#D7D2C5'),
  HTML: new THREE.Color('#FF7C5C'),
  YAML: new THREE.Color('#E3B341'),
  Config: new THREE.Color('#8B94A3'),
  Other: new THREE.Color('#6B7280'),
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ArchitectureScene({
  analysis,
  selectedNodeId,
  selectedEdgeId,
  hoveredNodeId,
  visualizationMode,
  colorBy,
  filterCriteria,
  isolateNeighborhood,
  impactAffectedSet,
  impactDirectSet,
  showLabels3D,
  showClusters3D,
  cameraResetNonce,
  onHoverNode,
  onSelectNode,
  onDoubleClickNode,
  onSelectEdge,
  reducedMotion,
  isCompactViewport,
  focusedExplorerMode,
}: ArchitectureSceneProps) {
  const { camera, pointer, raycaster } = useThree();

  const groupRef = useRef<THREE.Group>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const haloInstancedRef = useRef<THREE.InstancedMesh>(null);
  const arrowInstancedRef = useRef<THREE.InstancedMesh>(null);
  const edgeGeomRef = useRef<THREE.BufferGeometry>(null);
  const pulsePointsRef = useRef<THREE.Points>(null);
  const dustPointsRef = useRef<THREE.Points>(null);
  const orbitRef = useRef<OrbitControlsImpl>(null);

  const nodes = analysis.nodes;
  const edges = analysis.edges;

  const nodeIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    nodes.forEach((n, idx) => map.set(n.id, idx));
    return map;
  }, [nodes]);

  const activeNeighborhood = useMemo(() => {
    const focusId = hoveredNodeId || selectedNodeId;
    if (!focusId) return null;
    const mod = nodes.find((n) => n.id === focusId);
    if (!mod) return null;
    return new Set<string>([focusId, ...mod.imports, ...mod.importedBy]);
  }, [hoveredNodeId, selectedNodeId, nodes]);

  // Directory cluster rings (for directories with >= 2 modules)
  const directoryClusters = useMemo(() => {
    const map = new Map<string, { dir: string; sumX: number; sumY: number; sumZ: number; nodes: ModuleNode[] }>();
    for (const n of nodes) {
      const dir = n.dir || '.';
      const cur = map.get(dir) || { dir, sumX: 0, sumY: 0, sumZ: 0, nodes: [] };
      cur.sumX += n.position3D[0];
      cur.sumY += n.position3D[1];
      cur.sumZ += n.position3D[2];
      cur.nodes.push(n);
      map.set(dir, cur);
    }
    return Array.from(map.values())
      .filter((c) => c.nodes.length >= 2)
      .slice(0, 12)
      .map((c) => {
        const cx = c.sumX / c.nodes.length;
        const cy = c.sumY / c.nodes.length;
        const cz = c.sumZ / c.nodes.length;
        let maxR = 1.2;
        for (const m of c.nodes) {
          maxR = Math.max(maxR, Math.hypot(m.position3D[0] - cx, m.position3D[2] - cz) + 0.7);
        }
        return { dir: c.dir, center: [cx, cy, cz] as [number, number, number], radius: maxR };
      });
  }, [nodes]);

  // Set reasonable line raycast threshold for clicking edges in Orbit mode
  useEffect(() => {
    if (raycaster.params.Line) {
      raycaster.params.Line.threshold = 0.24;
    }
  }, [raycaster]);

  // Reset OrbitControls when user requests camera reset
  useEffect(() => {
    if (cameraResetNonce === 0) return;
    camera.position.set(0.6, 1.4, 12.8);
    if (orbitRef.current) {
      orbitRef.current.target.set(0, 0, 0);
      orbitRef.current.update();
    }
  }, [cameraResetNonce, camera]);

  // Geometries & materials managed with explicit disposal
  const nodeGeometry = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const haloGeometry = useMemo(() => new THREE.IcosahedronGeometry(1.36, 0), []);
  const arrowGeometry = useMemo(() => new THREE.ConeGeometry(0.085, 0.24, 6), []);
  const nodeMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        roughness: 0.34,
        metalness: 0.62,
        flatShading: true,
      }),
    [],
  );
  const haloMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      }),
    [],
  );
  const arrowMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );

  // Dust particle system (bounded count)
  const dustCount = isCompactViewport ? 70 : 210;
  const dustGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const i3 = i * 3;
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 24634.6345;
      const s3 = Math.sin(i * 39.425) * 19283.4211;
      positions[i3] = ((s1 - Math.floor(s1)) - 0.5) * 26;
      positions[i3 + 1] = ((s2 - Math.floor(s2)) - 0.5) * 16;
      positions[i3 + 2] = ((s3 - Math.floor(s3)) - 0.5) * 18;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geom;
  }, [dustCount]);

  const dustMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.045,
        color: '#8B94A3',
        transparent: true,
        opacity: 0.45,
        sizeAttenuation: true,
        depthWrite: false,
      }),
    [],
  );

  const cycleEdges = useMemo(() => edges.filter((e) => e.isCycle), [edges]);
  const pulseCount = Math.min(90, Math.max(cycleEdges.length * 3, 0));
  const pulseGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(Math.max(1, pulseCount) * 3);
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geom;
  }, [pulseCount]);

  const pulseMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.14,
        color: '#F5A623',
        transparent: true,
        opacity: 0.95,
        sizeAttenuation: true,
        depthWrite: false,
      }),
    [],
  );

  const edgeBuffers = useMemo(() => {
    const count = edges.length;
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    return { positions, colors, count };
  }, [edges.length]);

  const edgeMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.74,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      nodeGeometry.dispose();
      haloGeometry.dispose();
      arrowGeometry.dispose();
      nodeMaterial.dispose();
      haloMaterial.dispose();
      arrowMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      pulseGeometry.dispose();
      pulseMaterial.dispose();
      edgeMaterial.dispose();
    };
  }, [
    nodeGeometry,
    haloGeometry,
    arrowGeometry,
    nodeMaterial,
    haloMaterial,
    arrowMaterial,
    dustGeometry,
    dustMaterial,
    pulseGeometry,
    pulseMaterial,
    edgeMaterial,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);
  const tempVecA = useMemo(() => new THREE.Vector3(), []);
  const tempVecB = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const currentLookAt = useRef(new THREE.Vector3(-1.4, 0.1, 0));
  const currentExplosion = useRef(0);
  const currentEdgeReveal = useRef(0.45);
  const currentPositions = useMemo(
    () => nodes.map((n) => new THREE.Vector3(...n.position3D)),
    [nodes],
  );

  const hoveredNode: ModuleNode | null = useMemo(() => {
    if (!hoveredNodeId) return null;
    return nodes.find((n) => n.id === hoveredNodeId) || null;
  }, [hoveredNodeId, nodes]);

  // Zoom-adaptive key labels inside Orbit mode
  const keyLabeledNodes = useMemo(() => {
    if (!focusedExplorerMode || !showLabels3D) return [];
    const ranked = [...nodes].sort((a, b) => {
      const scoreA =
        (a.id === selectedNodeId ? 1000 : 0) +
        (a.isHub ? 120 : 0) +
        (a.inCycle ? 80 : 0) +
        a.complexity;
      const scoreB =
        (b.id === selectedNodeId ? 1000 : 0) +
        (b.isHub ? 120 : 0) +
        (b.inCycle ? 80 : 0) +
        b.complexity;
      return scoreB - scoreA;
    });
    return ranked.slice(0, 14);
  }, [focusedExplorerMode, showLabels3D, nodes, selectedNodeId]);

  const nodeMatchesCriteria = (n: ModuleNode): boolean => {
    const f = filterCriteria.legacyFilter;
    if (f === 'dead' && !n.isDead) return false;
    if (f === 'cycles' && !n.inCycle) return false;
    if (f === 'complex' && n.complexity < 35) return false;
    if (filterCriteria.language !== 'ALL' && n.language !== filterCriteria.language) return false;
    if (n.complexity < filterCriteria.minComplexity) return false;
    if (n.imports.length + n.importedBy.length < filterCriteria.minDependencies) return false;
    if (filterCriteria.onlySecurity && n.securityFindingCount === 0) return false;
    if (
      filterCriteria.searchQuery &&
      !n.id.toLowerCase().includes(filterCriteria.searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const choreo = choreographyRef.current;

    const targetExp = focusedExplorerMode ? 0.04 : choreo.explosion;
    const targetEdge = focusedExplorerMode ? 1 : choreo.edgeReveal;
    currentExplosion.current = THREE.MathUtils.lerp(
      currentExplosion.current,
      targetExp,
      reducedMotion ? 1 : dt * 4.5,
    );
    currentEdgeReveal.current = THREE.MathUtils.lerp(
      currentEdgeReveal.current,
      targetEdge,
      reducedMotion ? 1 : dt * 4.5,
    );

    const parallaxScale = reducedMotion || isCompactViewport ? 0 : 0.72;
    const px = pointer.x * parallaxScale;
    const py = pointer.y * (parallaxScale * 0.55);

    if (!focusedExplorerMode) {
      tempVecA.set(choreo.camPos[0] + px, choreo.camPos[1] + py, choreo.camPos[2]);
      tempVecB.set(choreo.camTarget[0], choreo.camTarget[1], choreo.camTarget[2]);
      const camLerp = reducedMotion ? 1 : dt * 3.2;
      camera.position.lerp(tempVecA, camLerp);
      currentLookAt.current.lerp(tempVecB, camLerp);
      camera.lookAt(currentLookAt.current);
    }

    if (groupRef.current && !reducedMotion && !focusedExplorerMode) {
      groupRef.current.rotation.y += dt * choreo.spinRate;
    } else if (groupRef.current && focusedExplorerMode) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        0,
        dt * 4,
      );
    }

    const inst = instancedRef.current;
    const halo = haloInstancedRef.current;
    if (inst && halo) {
      const exp = currentExplosion.current;
      const stress = focusedExplorerMode ? 0.85 : choreo.stressFocus;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.9 + i * 0.7) * 0.08;
        const nx = n.position3D[0] + n.scatterVector[0] * exp;
        const ny = n.position3D[1] + n.scatterVector[1] * exp + floatY;
        const nz = n.position3D[2] + n.scatterVector[2] * exp;

        currentPositions[i].set(nx, ny, nz);

        const isHovered = n.id === hoveredNodeId;
        const isSelected = n.id === selectedNodeId;
        const inFocusNet = activeNeighborhood ? activeNeighborhood.has(n.id) : true;
        const matchesFilter = nodeMatchesCriteria(n);

        const isolatedOut =
          isolateNeighborhood &&
          selectedNodeId &&
          activeNeighborhood &&
          !activeNeighborhood.has(n.id);

        const scaleBoost =
          isolatedOut || !matchesFilter
            ? 0.35
            : isHovered || isSelected
              ? 1.48
              : n.isHub && visualizationMode === 'dependency'
                ? 1.28
                : 1.0;
        const s = n.visualSize * scaleBoost;

        dummy.position.set(nx, ny, nz);
        dummy.rotation.set(
          reducedMotion ? 0.3 : elapsed * 0.25 + i * 0.4,
          reducedMotion ? 0.5 : elapsed * 0.35 + i * 0.2,
          0,
        );
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        // Node coloring by active mode or language
        if (isHovered || isSelected) {
          tempColor.copy(COLOR_ENTRY);
        } else if (isolatedOut || !matchesFilter || (!inFocusNet && activeNeighborhood && focusedExplorerMode)) {
          tempColor.copy(COLOR_DIM);
        } else if (colorBy === 'language') {
          tempColor.copy(LANG_COLORS[n.language] || COLOR_HEALTHY);
        } else {
          switch (visualizationMode) {
            case 'complexity': {
              const t = THREE.MathUtils.clamp((n.complexity - 8) / 55, 0, 1);
              if (t < 0.5) {
                tempColor.copy(COLOR_COOL).lerp(COLOR_HEALTHY, t * 2);
              } else {
                tempColor.copy(COLOR_AMBER).lerp(COLOR_CRIMSON, (t - 0.5) * 2);
              }
              break;
            }
            case 'security': {
              if (n.maxSecuritySeverity === 'critical' || n.maxSecuritySeverity === 'high') {
                tempColor.copy(COLOR_CRIMSON);
              } else if (n.maxSecuritySeverity === 'medium' || n.maxSecuritySeverity === 'low') {
                tempColor.copy(COLOR_AMBER);
              } else {
                tempColor.copy(COLOR_DIM);
              }
              break;
            }
            case 'dead-code': {
              if (n.isDead) tempColor.copy(COLOR_AMBER);
              else if (n.deadFindingCount > 0) tempColor.copy(COLOR_CRIMSON);
              else tempColor.copy(COLOR_COOL);
              break;
            }
            case 'dependency': {
              if (n.inCycle) tempColor.copy(COLOR_CRIMSON);
              else if (n.isHub) tempColor.copy(COLOR_ENTRY);
              else if (n.efferentCoupling >= 4) tempColor.copy(COLOR_AMBER);
              else tempColor.copy(COLOR_HEALTHY);
              break;
            }
            case 'change-impact': {
              if (impactDirectSet?.has(n.id)) tempColor.copy(COLOR_ENTRY);
              else if (impactAffectedSet?.has(n.id)) tempColor.copy(COLOR_AMBER);
              else tempColor.copy(COLOR_DIM);
              break;
            }
            case 'architecture':
            default: {
              if (n.inCycle && stress > 0.25) tempColor.copy(COLOR_CRIMSON);
              else if ((n.isDead || n.complexity >= 40) && stress > 0.2) tempColor.copy(COLOR_AMBER);
              else if (n.isEntry) tempColor.copy(COLOR_ENTRY);
              else tempColor.copy(COLOR_HEALTHY);
              break;
            }
          }
        }
        inst.setColorAt(i, tempColor);

        const showHalo =
          !isolatedOut &&
          (isHovered ||
            isSelected ||
            (n.inCycle && stress > 0.35) ||
            (visualizationMode === 'security' && n.securityFindingCount > 0) ||
            (visualizationMode === 'dependency' && n.isHub) ||
            (visualizationMode === 'change-impact' && Boolean(impactAffectedSet?.has(n.id))) ||
            (n.isDead && filterCriteria.legacyFilter === 'dead'));

        dummy.scale.setScalar(showHalo ? s * 1.16 : 0.0001);
        dummy.updateMatrix();
        halo.setMatrixAt(i, dummy.matrix);
        halo.setColorAt(
          i,
          isHovered || isSelected
            ? COLOR_ENTRY
            : n.inCycle || n.maxSecuritySeverity === 'critical'
              ? COLOR_CRIMSON
              : COLOR_AMBER,
        );
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      halo.instanceMatrix.needsUpdate = true;
      if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
    }

    // Update dependency edge line segments & directional arrow cones
    const edgeGeom = edgeGeomRef.current;
    const arrowInst = arrowInstancedRef.current;
    if (edgeGeom && edges.length > 0) {
      const posArr = edgeBuffers.positions;
      const colArr = edgeBuffers.colors;
      const stress = focusedExplorerMode ? 0.85 : choreo.stressFocus;
      const focusId = hoveredNodeId || selectedNodeId;
      const revealLimit = Math.floor(
        edges.length * THREE.MathUtils.clamp(currentEdgeReveal.current, 0, 1),
      );

      for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        const sIdx = nodeIndexMap.get(edge.source);
        const tIdx = nodeIndexMap.get(edge.target);
        if (sIdx === undefined || tIdx === undefined) continue;

        const a = currentPositions[sIdx];
        const b = currentPositions[tIdx];
        const o = i * 6;
        posArr[o] = a.x;
        posArr[o + 1] = a.y;
        posArr[o + 2] = a.z;
        posArr[o + 3] = b.x;
        posArr[o + 4] = b.y;
        posArr[o + 5] = b.z;

        const isEdgeSelected = edge.id === selectedEdgeId;
        const touchesFocus = focusId && (edge.source === focusId || edge.target === focusId);
        const touchesImpact =
          visualizationMode === 'change-impact' &&
          impactAffectedSet &&
          (edge.source === selectedNodeId || impactAffectedSet.has(edge.source)) &&
          impactAffectedSet.has(edge.target);

        if (isEdgeSelected) {
          tempColor.copy(COLOR_EDGE_CYAN);
        } else if (touchesFocus || touchesImpact) {
          tempColor.copy(edge.isCycle ? COLOR_EDGE_CYCLE : COLOR_EDGE_CYAN);
        } else if (edge.isCycle && stress > 0.25) {
          tempColor.copy(COLOR_EDGE_CYCLE);
        } else if (edge.isCycle) {
          tempColor.copy(COLOR_EDGE_AMBER);
        } else {
          tempColor.copy(COLOR_EDGE_BASE);
        }

        colArr[o] = tempColor.r;
        colArr[o + 1] = tempColor.g;
        colArr[o + 2] = tempColor.b;
        colArr[o + 3] = tempColor.r;
        colArr[o + 4] = tempColor.g;
        colArr[o + 5] = tempColor.b;

        if (arrowInst) {
          const showArrow =
            i < revealLimit &&
            (isEdgeSelected || touchesFocus || edge.isCycle || focusedExplorerMode);
          if (showArrow) {
            tempDir.subVectors(b, a);
            const len = tempDir.length();
            if (len > 0.3) {
              tempDir.normalize();
              dummy.position.copy(a).lerp(b, 0.72);
              dummy.quaternion.setFromUnitVectors(upVec, tempDir);
              dummy.scale.setScalar(isEdgeSelected || touchesFocus ? 1.25 : 0.78);
            } else {
              dummy.scale.setScalar(0.0001);
            }
          } else {
            dummy.scale.setScalar(0.0001);
          }
          dummy.updateMatrix();
          arrowInst.setMatrixAt(i, dummy.matrix);
          arrowInst.setColorAt(i, tempColor);
        }
      }

      const posAttr = edgeGeom.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = edgeGeom.getAttribute('color') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      edgeGeom.setDrawRange(0, revealLimit * 2);

      if (arrowInst) {
        arrowInst.instanceMatrix.needsUpdate = true;
        if (arrowInst.instanceColor) arrowInst.instanceColor.needsUpdate = true;
      }
    }

    if (pulsePointsRef.current && pulseCount > 0 && cycleEdges.length > 0) {
      const attr = pulseGeometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < pulseCount; i++) {
        const edge = cycleEdges[i % cycleEdges.length];
        const sIdx = nodeIndexMap.get(edge.source);
        const tIdx = nodeIndexMap.get(edge.target);
        if (sIdx === undefined || tIdx === undefined) continue;
        const a = currentPositions[sIdx];
        const b = currentPositions[tIdx];
        const phase = reducedMotion ? 0.5 : (elapsed * 0.55 + i * 0.31) % 1;
        const o = i * 3;
        arr[o] = THREE.MathUtils.lerp(a.x, b.x, phase);
        arr[o + 1] = THREE.MathUtils.lerp(a.y, b.y, phase);
        arr[o + 2] = THREE.MathUtils.lerp(a.z, b.z, phase);
      }
      attr.needsUpdate = true;
    }

    if (dustPointsRef.current && !reducedMotion) {
      dustPointsRef.current.rotation.y = elapsed * 0.015;
    }
  });

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && nodes[e.instanceId]) {
      const id = nodes[e.instanceId].id;
      if (id !== hoveredNodeId) onHoverNode(id);
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    if (hoveredNodeId !== null) onHoverNode(null);
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && nodes[e.instanceId]) {
      onSelectEdge(null);
      onSelectNode(nodes[e.instanceId].id);
    }
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && nodes[e.instanceId]) {
      const mod = nodes[e.instanceId];
      onDoubleClickNode(mod.id);
      if (orbitRef.current) {
        orbitRef.current.target.set(mod.position3D[0], mod.position3D[1], mod.position3D[2]);
        camera.position.set(
          mod.position3D[0] + 3.6,
          mod.position3D[1] + 1.8,
          mod.position3D[2] + 5.6,
        );
        orbitRef.current.update();
      }
    }
  };

  const handleEdgeClick = (e: ThreeEvent<MouseEvent>) => {
    if (!focusedExplorerMode || typeof e.index !== 'number') return;
    e.stopPropagation();
    const edgeIndex = Math.floor(e.index / 2);
    const edge = edges[edgeIndex];
    if (edge) onSelectEdge(edge);
  };

  return (
    <>
      <color attach="background" args={['#0B0C0E']} />
      <fog attach="fog" args={['#0B0C0E', 15, 38]} />

      <ambientLight intensity={0.45} />
      <directionalLight position={[10, 14, 10]} intensity={1.6} color="#F2EFE8" />
      <pointLight position={[-9, -6, 6]} intensity={1.1} color="#38E8FF" distance={26} />
      <pointLight position={[8, -5, -6]} intensity={0.95} color="#F5A623" distance={24} />

      <gridHelper args={[36, 36, '#1E232B', '#14171D']} position={[0, -4.6, 0]} />

      {focusedExplorerMode && (
        <OrbitControls
          ref={orbitRef}
          enableDamping
          dampingFactor={0.07}
          enablePan
          minDistance={3}
          maxDistance={26}
        />
      )}

      <group ref={groupRef}>
        <instancedMesh
          key={`nodes-${nodes.length}`}
          ref={instancedRef}
          args={[nodeGeometry, nodeMaterial, Math.max(1, nodes.length)]}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
        />

        <instancedMesh
          key={`halos-${nodes.length}`}
          ref={haloInstancedRef}
          args={[haloGeometry, haloMaterial, Math.max(1, nodes.length)]}
        />

        {edges.length > 0 && (
          <>
            <lineSegments
              key={`edges-${edges.length}`}
              material={edgeMaterial}
              onClick={handleEdgeClick}
            >
              <bufferGeometry ref={edgeGeomRef}>
                <bufferAttribute attach="attributes-position" args={[edgeBuffers.positions, 3]} />
                <bufferAttribute attach="attributes-color" args={[edgeBuffers.colors, 3]} />
              </bufferGeometry>
            </lineSegments>

            <instancedMesh
              key={`arrows-${edges.length}`}
              ref={arrowInstancedRef}
              args={[arrowGeometry, arrowMaterial, edges.length]}
            />
          </>
        )}

        {/* Directory cluster rings */}
        {showClusters3D &&
          focusedExplorerMode &&
          directoryClusters.map((c) => (
            <group key={c.dir} position={c.center}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[c.radius - 0.04, c.radius, 40]} />
                <meshBasicMaterial
                  color="#38E8FF"
                  transparent
                  opacity={0.14}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}

        {pulseCount > 0 && (
          <points ref={pulsePointsRef} geometry={pulseGeometry} material={pulseMaterial} />
        )}

        {/* Zoom-adaptive key module labels in 3D Orbit mode */}
        {keyLabeledNodes.map((n) => (
          <Html
            key={`lbl-${n.id}`}
            position={[n.position3D[0], n.position3D[1] + n.visualSize + 0.25, n.position3D[2]]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                color: n.id === selectedNodeId ? '#38E8FF' : 'rgba(242,239,232,0.72)',
                background: 'rgba(11,12,14,0.75)',
                padding: '1px 5px',
                border:
                  n.id === selectedNodeId
                    ? '1px solid rgba(56,232,255,0.6)'
                    : '1px solid rgba(242,239,232,0.1)',
                whiteSpace: 'nowrap',
              }}
            >
              {n.name}
            </div>
          </Html>
        ))}

        {/* Rich hover inspection tooltip */}
        {hoveredNode && (
          <Html
            position={[
              hoveredNode.position3D[0] + hoveredNode.scatterVector[0] * currentExplosion.current,
              hoveredNode.position3D[1] +
                hoveredNode.scatterVector[1] * currentExplosion.current +
                0.7,
              hoveredNode.position3D[2] + hoveredNode.scatterVector[2] * currentExplosion.current,
            ]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                background: 'rgba(11, 12, 14, 0.95)',
                border: `1px solid ${
                  hoveredNode.inCycle
                    ? '#FF5449'
                    : hoveredNode.isDead || hoveredNode.securityFindingCount > 0
                      ? '#F5A623'
                      : '#38E8FF'
                }`,
                padding: '8px 11px',
                minWidth: '235px',
                fontFamily: 'var(--font-mono)',
                fontSize: '10.5px',
                color: '#F2EFE8',
                whiteSpace: 'nowrap',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: '2px' }}>{hoveredNode.name}</div>
              <div style={{ color: '#8D8A82', fontSize: '9.5px', marginBottom: '5px' }}>
                {hoveredNode.id}
              </div>
              <div style={{ color: '#A8A49B', fontSize: '9.5px' }}>
                {hoveredNode.language} · {formatBytes(hoveredNode.sizeBytes)} · LOC {hoveredNode.loc}
              </div>
              <div style={{ color: '#A8A49B', fontSize: '9.5px' }}>
                FN {hoveredNode.functions.length} · CLS {hoveredNode.classes.length} · CPLX{' '}
                {hoveredNode.complexity}
              </div>
              <div style={{ color: '#38E8FF', fontSize: '9.5px', marginTop: '2px' }}>
                IN {hoveredNode.importedBy.length} · OUT {hoveredNode.imports.length} · DEAD{' '}
                {hoveredNode.deadFindingCount} · SEC {hoveredNode.securityFindingCount}
              </div>
            </div>
          </Html>
        )}
      </group>

      <points ref={dustPointsRef} geometry={dustGeometry} material={dustMaterial} />
    </>
  );
}
