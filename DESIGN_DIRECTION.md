# DEADCODE — Visual Direction, Design System & Motion Storyboard

## 1. Visual Direction & Art Direction Concept

**Theme:** *Architectural Cartography of Software*  
**Aesthetic References:** Swiss International Typographic Style (Josef Müller-Brockmann grid discipline), architectural CAD/blueprint draftsmanship, interactive structural telemetry, high-contrast studio editorial layouts.  
**Tone:** Clinical, exact, tactile, engineered. Not a "developer SaaS dashboard"—an architectural instrument for exposing structural weight, dead pathways, and circular entanglements inside real codebases.

### Visual Principles
- **Zero SaaS clichés:** No rounded bento grids, no purple/indigo gradients, no decorative glowing blobs, no glassmorphic blur cards, no filler testimonial strips.
- **Architectural Grid Discipline:** Visible 1px hairline structural rules (`rgba(242, 239, 232, 0.08)`), asymmetric column splits (5/7, 4/8, 9/3), generous negative space, and crisp rectangular/micro-chamfered geometry (`border-radius: 2px` max).
- **Real Data Drives the 3D:** Every node, edge, cluster, and cycle in the 3D WebGL stage maps directly to the currently loaded repository's dependency graph (defaulting to a real analyzed modular graph of a realistic TypeScript runtime, and immediately re-computing in real time when the user drops a folder, files, or selects a repository).

---

## 2. Design System Tokens

### Color Palette
| Token | Hex | Role |
|---|---|---|
| `--bg-obsidian` | `#0B0C0E` | Primary canvas / deep graphite base |
| `--bg-graphite` | `#121418` | Elevated surface / explorer panels |
| `--bg-slate` | `#181B20` | Interactive row hover / code preview frame |
| `--ink-warm` | `#F2EFE8` | Primary editorial headline & body ink |
| `--ink-muted` | `#9A9890` | Secondary prose, axis ticks, technical notes |
| `--ink-dim` | `#5E5D58` | Hairline labels, inactive metadata |
| `--accent-cyan` | `#38E8FF` | Active dependency path, selected node, live link |
| `--accent-amber` | `#F5A623` | Complexity warning, cycle entanglement, dead module |
| `--accent-crimson` | `#FF4D4D` | Critical circular dependency / high fan-out bottleneck |
| `--rule-hairline` | `rgba(242, 239, 232, 0.09)` | Blueprint grid lines & structural dividers |

### Typography
- **Display / Editorial:** `'Space Grotesk'` (weights 400, 500, 700), tight tracking (`-0.04em` on hero display), oversized Swiss scale (`clamp(3.2rem, 8.5vw, 8.75rem)`).
- **Body:** `'IBM Plex Sans'` (weights 400, 500), 65ch max measure, `1.55` line-height.
- **Technical Metadata / Code:** `'JetBrains Mono'` (weights 400, 500), tabular numerals (`font-variant-numeric: tabular-nums`), strictly reserved for file paths, metrics, line counts, AST exports/imports, and coordinate telemetry.

---

## 3. Motion & 3D Camera Storyboard (Sections A–E)

Scroll orchestration combines **Lenis** (damped inertial scroll, `lerp: 0.085`), **GSAP + ScrollTrigger** (scrubbed timeline tied to scroll progress `[0..1]` across the landing narrative), and **React Three Fiber** (`useFrame` interpolating target camera rigs, node scatter vectors, and edge draw progress without React state re-renders).

### SECTION A — INTRODUCTION (Viewport 0% – 18%)
- **Composition:** Full-viewport asymmetric editorial canvas. Oversized staggered headline on left (`DEADCODE` / *"Expose the architecture beneath the syntax."*), technical coordinate readout on top-right, and a precision architectural **Repository Dropzone** anchored in the lower-right column (`Select Folder`, `Drop Files`, or `Load Sample Codebase`).
- **3D Stage:** Full assembled polyhedral lattice of software modules suspended in deep graphite space (`camera: [0, 0.8, 14]`, `fov: 42`). Nodes are sharp octahedra/hexagonal prisms scaled by `log(loc)` and complexity. Subtle dust particles (`count <= 260`) drift slowly along Z.
- **Interaction:** Pointer parallax gently shifts camera target (`±0.65` X, `±0.4` Y) with critically damped lerp. Hovering any 3D module highlights its direct imports/dependents and reveals a minimal monospaced HUD reticle (`path`, `LOC`, `in/out degree`).
- **Entrance:** On load, headline lines clip-reveal upward (`clip-path: inset(0 0 0 0)`), hairline blueprint rules draw left-to-right (`scaleX: 0 -> 1`).

### SECTION B — UNDERSTANDING A CODEBASE (Viewport 18% – 45%)
- **Composition:** Sticky/pinned split architectural spread. Left column advances concise editorial statements as modules resolve; right column leaves clean negative space for the 3D structure to breathe.
- **3D Choreography (ScrollTrigger Scrub):**
  - Camera orbits laterally (`[0, 0.8, 14] -> [6.5, 2.2, 10.5]`) and pushes *inside* the dependency lattice.
  - Modules stratify vertically along Y by architectural layer (Entrypoints -> Orchestration -> Domain -> Leaf Utilities -> Dead/Orphaned).
  - Thin dependency edges progressively draw from `0% -> 100%` length via shader/buffer drawRange as scroll progresses.
  - Editorial typography translates at `0.85x` scroll speed while foreground structural nodes parallax past camera.

### SECTION C — CODEBASE COMPLEXITY (Viewport 45% – 72%)
- **Composition:** High-tension diagnostic spread. Concise editorial thesis on coupling, fan-in/fan-out bottlenecks, dead exports, and cyclic entanglement, paired with live telemetry counters extracted from the loaded repo (e.g., Cycles Detected, Dead Modules, Max Fan-Out).
- **3D Choreography (ScrollTrigger Scrub):**
  - Architecture fragments radially (`explosionFactor: 0 -> 1`): healthy leaf nodes drift outward and dim, while high-complexity hubs flare warm **Amber** (`#F5A623`) and circular dependency loops pulse along closed directed rings in **Crimson/Amber**.
  - Camera tilts slightly downward into an isometric stress-map (`[-4.5, 5.0, 11.0]`).

### SECTION D — THE ANALYSIS EXPERIENCE (Viewport 72% – 88% / Interactive Workspace)
- **Transition:** Smooth handoff from cinematic scroll narrative into the functional **DeadCode Repository Explorer**. An inline interactive workspace—clean, high-contrast, zero fluff—allowing users to:
  1. Upload any local folder (`webkitdirectory`), drop source files, or switch between curated real-world sample architectures.
  2. Filter modules (`All`, `Dead / Unreachable`, `Circular Loops`, `High Complexity`).
  3. Inspect a **3D/2D interactive dependency graph** synchronized with a **File Tree**, **Module Inspector** (imports, imported-by, exports, dead exports, complexity breakdown, source code preview), and **Cycle Trace Viewer**.
  4. Clicking any module in the explorer smoothly focuses the 3D scene camera on that module (and expands its dependency neighborhood).

### SECTION E — FINAL CONVERGENCE & CALL TO ACTION (Viewport 88% – 100%)
- **Composition:** Minimal architectural finale. Centered hairline crosshairs, singular bold imperative statement, and primary repository upload trigger.
- **3D Choreography:** All fragmented modules slowly converge back into a unified crystalline silhouette (`explosionFactor: 1 -> 0`, `camera: [0, 0, 13.5]`), rotating with quiet, restrained precision.

---

## 4. Performance & Accessibility Guardrails
- **Lazy 3D Chunking:** `ArchitectureCanvas` loaded via `React.lazy` + `Suspense`, paired with an immediate SVG/CSS architectural blueprint fallback while loading or when WebGL is unavailable.
- **Zero-React-Re-render Frame Loop:** All per-frame camera interpolation, node instancing matrices, edge pulse offsets, and hover raycasting write directly to Three.js refs / `InstancedMesh` buffers inside `useFrame`.
- **Instanced Rendering & Resource Disposal:** Modules rendered via `InstancedMesh` (3 geometry archetypes: Core Octahedron, Standard Box, Leaf Tetrahedron) + unified `LineSegments` buffer geometry. Explicit `.dispose()` on geometries, materials, and textures on unmount/graph swap.
- **Reduced Motion & Mobile Fallback:** Respects `window.matchMedia('(prefers-reduced-motion: reduce)')` (disables ScrollTrigger camera scrubbing, parallax, and particle drift; renders crisp static architectural view) and adapts pixel ratio (`dpr={[1, 1.75]}`) + simplified 2D/low-particle mode on narrow viewports (`< 768px`).
