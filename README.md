# DEADCODE

> **See what your codebase is actually made of.**  
> A browser-based static code analyzer and interactive 3D architecture visualizer that exposes **dead modules**, **unused exports**, **circular dependencies**, and **complexity hotspots**—100% locally in your browser.

---

## Why DEADCODE Exists

As codebases grow, structural problems hide behind working builds:
- **Dead files** left behind after refactors that nothing imports anymore.
- **Unused exports** cluttering modules and inflating maintenance cost.
- **Circular dependencies** (`File A ⇄ File B`) that create tight coupling and subtle runtime bugs.
- **High-complexity hubs** where too much branching logic and fan-out accumulate in one place.

**DEADCODE** parses your source files directly inside your browser tab (nothing is ever sent to a server), builds the real dependency graph, and lets you explore it both as a **scroll-driven 3D architectural model** and a **fast engineering workspace**.

---

## Key Features

### 1. Client-Side Static Code Analysis
- **Folder & File Upload**: Drag and drop a local project folder, pick a directory (`Upload Folder`), or select individual source files (`Select Files`).
- **Multi-Language Import & Export Parsing**: Analyzes `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.py`, `.css`, `.scss`, `.vue`, and `.svelte` files while automatically ignoring `node_modules`, `.git`, `dist`, `build`, `.next`, `.nuxt`, `coverage`, `.venv`, and `__pycache__`.
- **Dead Code Detection**: Traces reachability from entrypoints (`main.*`, `index.*`, `app.*`, `cli.*`, `server.*`, or root files with zero inbound imports) to identify unreachable modules and exports that are never imported elsewhere.
- **Cycle Detection**: Uses **Tarjan's Strongly Connected Components (SCC)** algorithm to find every true circular dependency loop.
- **Complexity & Health Scoring**: Calculates lines of code (LOC), structural complexity per file, architectural layers (`entry`, `orchestration`, `domain`, `utility`, `orphan`), and an overall repository health score (`0–100`).
- **Built-In Sample Codebases**: Test the entire tool immediately using the included `nexus-runtime` and `ledger-core` sample repositories.

### 2. Interactive 3D Architecture Scene
- **Real Data, Not Decorative Art**: Every 3D node represents an actual file in the loaded repository, scaled by LOC and complexity, and connected by real dependency edges.
- **Semantic Visual States**:
  - **Cyan** (`#38E8FF`): Entrypoints and active selected/hovered dependencies.
  - **Amber** (`#F5A623`): Unreachable dead modules and high-complexity hotspots.
  - **Crimson** (`#FF5449`): Modules and animated pulse tracers trapped in circular dependencies.
- **Interactive Inspection**: Hover any 3D node for an instant telemetry readout (`path`, `LOC`, `complexity`, `in/out degree`), or click to jump straight into that file in the Explorer.
- **3D Orbit Mode**: Switch to full-screen `3D Orbit` from the top bar or workspace to freely rotate, pan, zoom, filter (`all`, `dead`, `cycles`, `complex`), and inspect the 3D dependency lattice.
- **Performance & Accessibility**: Lazy-loaded 3D chunk, `InstancedMesh` rendering, explicit Three.js resource disposal, `prefers-reduced-motion` support, and a crisp 2D SVG blueprint fallback if WebGL is unavailable.

### 3. Scroll-Driven Story + Engineering Workspace
- **Section A — Introduction**: Full-screen hero with staggered typography and repository dropzone.
- **Section B — Stratified Topology**: Camera orbits inside the lattice while dependency connections draw progressively.
- **Section C — Fragmentation & Entanglement**: Architecture expands radially to highlight cycle rings, dead modules, and heavy files.
- **Section D — Interactive Repository Explorer**:
  - **Telemetry Strip**: Health Index, Module count, Total LOC, Dead Modules, Cycles, and Average Complexity.
  - **File Tree & Filters**: Search by file path or export name and filter by `All`, `Dead`, `Cycles`, or `Complex`.
  - **Topology Map & Source Viewer**: Switch between a layered directed SVG dependency map and a line-numbered source code viewer.
  - **Module Inspector**: View layer classification, LOC, complexity, unused exports, outbound imports, and inbound dependents (click any link to trace through the codebase).
- **Section E — Convergence**: Minimal final upload section where the 3D structure settles back into alignment.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 19 + TypeScript + Vite 6 |
| 3D Graphics | Three.js + React Three Fiber + Drei |
| Motion & Scroll | GSAP + ScrollTrigger + Lenis + Framer Motion |
| Icons | Lucide React |
| Typography | Space Grotesk, IBM Plex Sans, JetBrains Mono |

---

## Project Structure

```text
DEADCODE/
├── .github/workflows/deploy.yml   # Automated GitHub Pages build & deploy
├── index.html                     # App entry & font loading
├── package.json                   # Dependencies and npm scripts
├── vite.config.ts                 # Vite config (relative base './' + manual chunks)
├── DESIGN_DIRECTION.md            # Visual system & scroll/3D motion storyboard
└── src/
    ├── App.tsx                    # Root orchestration, Lenis + ScrollTrigger, Orbit HUD
    ├── main.tsx                   # React mount & global CSS imports
    ├── engine/
    │   ├── analyzer.ts            # Import/export parser, Tarjan cycle finder, 3D layout
    │   ├── fileLoader.ts          # Folder picker & drag-and-drop directory reader
    │   ├── sampleRepos.ts         # Built-in nexus-runtime & ledger-core sample repos
    │   └── types.ts               # Core TypeScript models for modules, edges & stats
    ├── scene/
    │   ├── ArchitectureStage.tsx  # Lazy-loaded Canvas, WebGL check & OrbitControls
    │   ├── ArchitectureScene.tsx  # Instanced nodes, edge buffers, pulses, raycasting
    │   ├── BlueprintFallback.tsx  # 2D SVG architectural fallback
    │   └── choreography.ts        # Shared scroll-to-3D mutable animation state
    ├── components/
    │   ├── TopRail.tsx            # Fixed top navigation & 3D Orbit toggle
    │   ├── SectionIntro.tsx       # Section A: Hero & upload entry
    │   ├── SectionUnderstand.tsx  # Section B: Layered topology narrative
    │   ├── SectionComplexity.tsx  # Section C: Cycle & dead-code diagnostic breakdown
    │   ├── AnalysisWorkspace.tsx  # Section D: File tree, inspector & code viewer
    │   ├── TopologyMap.tsx        # Section D: Interactive layered SVG dependency graph
    │   ├── SectionFinale.tsx      # Section E: Final convergence CTA
    │   ├── RepoDropzone.tsx       # Drag-and-drop / folder upload / sample selector
    │   └── MagneticButton.tsx     # Subtle pointer-reactive button control
    └── styles/
        ├── tokens.css             # Color, typography & spacing design tokens
        └── global.css             # Grid utilities, responsive layout & reduced motion
```

---

## Running Locally

### Prerequisites
- **Node.js 20+** (tested on Node v24) and **npm**

### Setup & Commands

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Start the development server**
   ```bash
   npm run dev
   ```
   Open the local URL printed in your terminal (usually `http://localhost:5173`).

3. **Run TypeScript type-checking**
   ```bash
   npm run typecheck
   ```

4. **Build for production**
   ```bash
   npm run build
   ```
   Outputs the static bundle to `dist/`.

5. **Preview the production build locally**
   ```bash
   npm run preview
   ```

---

## Deploying to GitHub Pages

This project is preconfigured for **GitHub Pages**:
- `vite.config.ts` uses `base: './'` so assets resolve cleanly on repository subpaths (`https://<username>.github.io/<repo>/`).
- `.github/workflows/deploy.yml` automatically builds and deploys `dist/` whenever you push to `main` or `master`.

To publish:
1. Push this repository to GitHub (via terminal or **GitHub Desktop**).
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and run **Deploy DEADCODE to GitHub Pages** (or push a new commit) to publish your live URL.

---

## Privacy Note

All code parsing, dependency resolution, cycle detection, and 3D rendering happen **100% locally in your browser**. No source files or repository metadata leave your machine.
