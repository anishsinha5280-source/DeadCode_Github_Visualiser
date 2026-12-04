import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ModuleNode, RepoAnalysis } from '../engine/types';
import { choreographyRef } from './choreography';

interface ArchitectureSceneProps {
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

const COLOR_HEALTHY = new THREE.Color('#E5E1D6');
const COLOR_ENTRY = new THREE.Color('#38E8FF');
const COLOR_AMBER = new THREE.Color('#F5A623');
const COLOR_CRIMSON = new THREE.Color('#FF5449');
const COLOR_DIM = new THREE.Color('#2E323A');
const COLOR_EDGE_BASE = new THREE.Color('#475161');
const COLOR_EDGE_CYAN = new THREE.Color('#38E8FF');
const COLOR_EDGE_CYCLE = new THREE.Color('#FF5449');
const COLOR_EDGE_AMBER = new THREE.Color('#F5A623');

export function ArchitectureScene({
  analysis,
  selectedNodeId,
  hoveredNodeId,
  filterMode,
  onHoverNode,
  onSelectNode,
  reducedMotion,
  isCompactViewport,
  focusedExplorerMode,
}: ArchitectureSceneProps) {
  const { camera, pointer } = useThree();

  const groupRef = useRef<THREE.Group>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const haloInstancedRef = useRef<THREE.InstancedMesh>(null);
  const edgeGeomRef = useRef<THREE.BufferGeometry>(null);
  const pulsePointsRef = useRef<THREE.Points>(null);
  const dustPointsRef = useRef<THREE.Points>(null);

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

  // Geometries & materials managed with explicit disposal
  const nodeGeometry = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const haloGeometry = useMemo(() => new THREE.IcosahedronGeometry(1.36, 0), []);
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
        opacity: 0.42,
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
      // Deterministic pseudo-random distribution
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

  // Cycle pulse particle buffer (particles riding along cycle edges)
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

  // Edge line segments buffer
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
        opacity: 0.72,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      nodeGeometry.dispose();
      haloGeometry.dispose();
      nodeMaterial.dispose();
      haloMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      pulseGeometry.dispose();
      pulseMaterial.dispose();
      edgeMaterial.dispose();
    };
  }, [
    nodeGeometry,
    haloGeometry,
    nodeMaterial,
    haloMaterial,
    dustGeometry,
    dustMaterial,
    pulseGeometry,
    pulseMaterial,
    edgeMaterial,
  ]);

  // Reusable math scratch objects (zero allocations in useFrame)
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);
  const tempVecA = useMemo(() => new THREE.Vector3(), []);
  const tempVecB = useMemo(() => new THREE.Vector3(), []);
  const currentLookAt = useRef(new THREE.Vector3(-1.4, 0.1, 0));
  const currentExplosion = useRef(0);
  const currentEdgeReveal = useRef(0.45);
  const currentPositions = useMemo(
    () => nodes.map((n) => new THREE.Vector3(...n.position3D)),
    [nodes],
  );

  // Selected node object for optional HUD label
  const hoveredNode: ModuleNode | null = useMemo(() => {
    const targetId = hoveredNodeId;
    if (!targetId) return null;
    return nodes.find((n) => n.id === targetId) || null;
  }, [hoveredNodeId, nodes]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const choreo = choreographyRef.current;

    // Smoothly interpolate choreography variables
    const targetExp = focusedExplorerMode ? 0.06 : choreo.explosion;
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

    // Camera interpolation + interactive pointer parallax
    const parallaxScale = reducedMotion || isCompactViewport ? 0 : 0.72;
    const px = pointer.x * parallaxScale;
    const py = pointer.y * (parallaxScale * 0.55);

    if (focusedExplorerMode && selectedNodeId) {
      const idx = nodeIndexMap.get(selectedNodeId);
      if (idx !== undefined) {
        const p = currentPositions[idx];
        tempVecA.set(p.x + 2.8 + px * 0.4, p.y + 1.4 + py * 0.4, p.z + 6.4);
        tempVecB.set(p.x, p.y, p.z);
      } else {
        tempVecA.set(0, 1.5, 11.5);
        tempVecB.set(0, 0, 0);
      }
    } else if (focusedExplorerMode) {
      tempVecA.set(px * 0.8, 1.4 + py * 0.6, 12.2);
      tempVecB.set(0, 0, 0);
    } else {
      tempVecA.set(
        choreo.camPos[0] + px,
        choreo.camPos[1] + py,
        choreo.camPos[2],
      );
      tempVecB.set(choreo.camTarget[0], choreo.camTarget[1], choreo.camTarget[2]);
    }

    const camLerp = reducedMotion ? 1 : dt * 3.2;
    camera.position.lerp(tempVecA, camLerp);
    currentLookAt.current.lerp(tempVecB, camLerp);
    camera.lookAt(currentLookAt.current);

    // Subtle architecture rotation
    if (groupRef.current && !reducedMotion && !focusedExplorerMode) {
      groupRef.current.rotation.y += dt * choreo.spinRate;
    }

    // Update InstancedMesh node transforms & colors
    const inst = instancedRef.current;
    const halo = haloInstancedRef.current;
    if (inst && halo) {
      const exp = currentExplosion.current;
      const stress = focusedExplorerMode ? 0.8 : choreo.stressFocus;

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

        const matchesFilter =
          filterMode === 'all' ||
          (filterMode === 'dead' && n.isDead) ||
          (filterMode === 'cycles' && n.inCycle) ||
          (filterMode === 'complex' && n.complexity >= 35);

        const scaleBoost = isHovered || isSelected ? 1.45 : matchesFilter ? 1.0 : 0.58;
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

        // Node semantic coloring
        if (isHovered || isSelected) {
          tempColor.copy(COLOR_ENTRY);
        } else if (!matchesFilter || (!inFocusNet && activeNeighborhood)) {
          tempColor.copy(COLOR_DIM);
        } else if (n.inCycle && stress > 0.25) {
          tempColor.copy(COLOR_CRIMSON);
        } else if ((n.isDead || n.complexity >= 40) && stress > 0.2) {
          tempColor.copy(COLOR_AMBER);
        } else if (n.isEntry) {
          tempColor.copy(COLOR_ENTRY);
        } else {
          tempColor.copy(COLOR_HEALTHY);
        }
        inst.setColorAt(i, tempColor);

        // Halo mesh for highlighted, cycle, or selected nodes
        const showHalo = isHovered || isSelected || (n.inCycle && stress > 0.35) || (n.isDead && filterMode === 'dead');
        dummy.scale.setScalar(showHalo ? s * 1.15 : 0.0001);
        dummy.updateMatrix();
        halo.setMatrixAt(i, dummy.matrix);
        halo.setColorAt(
          i,
          isHovered || isSelected ? COLOR_ENTRY : n.inCycle ? COLOR_CRIMSON : COLOR_AMBER,
        );
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      halo.instanceMatrix.needsUpdate = true;
      if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
    }

    // Update dependency edge line segments
    const edgeGeom = edgeGeomRef.current;
    if (edgeGeom && edges.length > 0) {
      const posArr = edgeBuffers.positions;
      const colArr = edgeBuffers.colors;
      const stress = focusedExplorerMode ? 0.8 : choreo.stressFocus;
      const focusId = hoveredNodeId || selectedNodeId;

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

        const touchesFocus = focusId && (edge.source === focusId || edge.target === focusId);
        if (touchesFocus) {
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
      }

      const posAttr = edgeGeom.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = edgeGeom.getAttribute('color') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      const visibleEdges = Math.floor(edges.length * THREE.MathUtils.clamp(currentEdgeReveal.current, 0, 1));
      edgeGeom.setDrawRange(0, visibleEdges * 2);
    }

    // Update cycle tracer pulses along cycle edges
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
        const phase = reducedMotion ? 0.5 : ((elapsed * 0.55 + i * 0.31) % 1);
        const o = i * 3;
        arr[o] = THREE.MathUtils.lerp(a.x, b.x, phase);
        arr[o + 1] = THREE.MathUtils.lerp(a.y, b.y, phase);
        arr[o + 2] = THREE.MathUtils.lerp(a.z, b.z, phase);
      }
      attr.needsUpdate = true;
    }

    // Gentle dust drift
    if (dustPointsRef.current && !reducedMotion) {
      dustPointsRef.current.rotation.y = elapsed * 0.015;
    }
  });

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number' && nodes[e.instanceId]) {
      const id = nodes[e.instanceId].id;
      if (id !== hoveredNodeId) {
        onHoverNode(id);
      }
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
      onSelectNode(nodes[e.instanceId].id);
    }
  };

  return (
    <>
      <color attach="background" args={['#0B0C0E']} />
      <fog attach="fog" args={['#0B0C0E', 14, 34]} />

      {/* Controlled architectural lighting */}
      <ambientLight intensity={0.45} />
      <directionalLight position={[10, 14, 10]} intensity={1.6} color="#F2EFE8" />
      <pointLight position={[-9, -6, 6]} intensity={1.1} color="#38E8FF" distance={26} />
      <pointLight position={[8, -5, -6]} intensity={0.95} color="#F5A623" distance={24} />

      {/* Subtle architectural floor grid */}
      <gridHelper
        args={[36, 36, '#1E232B', '#14171D']}
        position={[0, -4.6, 0]}
      />

      <group ref={groupRef}>
        {/* Instanced geometric software modules */}
        <instancedMesh
          key={`nodes-${nodes.length}`}
          ref={instancedRef}
          args={[nodeGeometry, nodeMaterial, Math.max(1, nodes.length)]}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        />

        {/* Wireframe telemetry halos */}
        <instancedMesh
          key={`halos-${nodes.length}`}
          ref={haloInstancedRef}
          args={[haloGeometry, haloMaterial, Math.max(1, nodes.length)]}
        />

        {/* Dependency connection line segments */}
        {edges.length > 0 && (
          <lineSegments key={`edges-${edges.length}`} material={edgeMaterial}>
            <bufferGeometry ref={edgeGeomRef}>
              <bufferAttribute
                attach="attributes-position"
                args={[edgeBuffers.positions, 3]}
              />
              <bufferAttribute
                attach="attributes-color"
                args={[edgeBuffers.colors, 3]}
              />
            </bufferGeometry>
          </lineSegments>
        )}

        {/* Animated cycle pulses */}
        {pulseCount > 0 && (
          <points
            ref={pulsePointsRef}
            geometry={pulseGeometry}
            material={pulseMaterial}
          />
        )}

        {/* Hover inspection reticle anchored to 3D node */}
        {hoveredNode && (
          <Html
            position={[
              hoveredNode.position3D[0] +
                hoveredNode.scatterVector[0] * currentExplosion.current,
              hoveredNode.position3D[1] +
                hoveredNode.scatterVector[1] * currentExplosion.current +
                0.55,
              hoveredNode.position3D[2] +
                hoveredNode.scatterVector[2] * currentExplosion.current,
            ]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                background: 'rgba(11, 12, 14, 0.94)',
                border: `1px solid ${
                  hoveredNode.inCycle
                    ? '#FF5449'
                    : hoveredNode.isDead
                      ? '#F5A623'
                      : '#38E8FF'
                }`,
                padding: '6px 10px',
                minWidth: '190px',
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
                color: '#F2EFE8',
                whiteSpace: 'nowrap',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: '2px' }}>{hoveredNode.id}</div>
              <div style={{ color: '#A8A49B', fontSize: '10px' }}>
                LOC {hoveredNode.loc} · CPLX {hoveredNode.complexity} · IN {hoveredNode.importedBy.length} / OUT{' '}
                {hoveredNode.imports.length}
              </div>
            </div>
          </Html>
        )}
      </group>

      {/* Spatial dust field */}
      <points ref={dustPointsRef} geometry={dustGeometry} material={dustMaterial} />
    </>
  );
}
