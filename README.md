<div align="center">
  <img src="public/vaulty-logo.svg" alt="Vaulty Logo" width="88" height="88" />
  <h1>Vaulty</h1>
  <p><strong>Local-First Universal Creative & Developer Asset Library built with Rust, Tauri v2, and Built-in MCP</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Rust-Core-7C3AED?style=flat-square&logo=rust&logoColor=white" alt="Rust" />
    <img src="https://img.shields.io/badge/Tauri-v2-6D28D9?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-19%20%2B%20TypeScript-5B21B6?style=flat-square&logo=react&logoColor=white" alt="React + TypeScript" />
    <img src="https://img.shields.io/badge/MCP-AI%20Agent%20Ready-A78BFA?style=flat-square" alt="MCP Ready" />
    <img src="https://img.shields.io/badge/Local--First-SQLite%20WAL%20%2B%20FTS5-1E1B4B?style=flat-square" alt="Local-First" />
  </p>
</div>

---

## Overview

**Vaulty** is an ultra-lightweight, local-first desktop asset library powered by **Rust** and **Tauri v2** with a calm **Pure White & Modern Violet** interface. Designed for designers, developers, editors, and creators, Vaulty keeps all reusable project assets organized in one fast vault—without cloud lock-in or bloated file duplication.

With **Category-Scoped Collections** (e.g., *Design & Vector › Software & Brand Logos*), cross-category **Project Packs**, **Hybrid Storage** (*Managed Vault* + live *Watch Folders*), and a **Built-in MCP Server (`vaulty-mcp`)**, both you and your AI coding agents can search, preview, and pull assets straight into active projects.

---

## Key Features

### 16 Curated Built-in Asset Categories
Every category supports nested **Collections & Sub-Collections** with many-to-many asset assignment (zero file duplication):

| Visual & Media | Creative & Reference | Developer & AI |
| :--- | :--- | :--- |
| **1. Design & Vector** (`SVG`, `PSD`, `AI`, `EPS`) | **6. 3D, Texture & HDRI** (`GLB`, `GLTF`, `OBJ`, `HDR`) | **11. AI Prompts & Skills** (`.prompt`, `SKILL.md`, `{{var}}`) |
| **2. Foto & Raster** (`PNG`, `JPG`, `WebP`, `AVIF`) | **7. Color & Brand Kit** (Native Palette, `.gpl`, `.ase`) | **12. GitHub Repos** (`owner/repo`, 1-click `git clone`) |
| **3. Audio & SFX** (`MP3`, `WAV`, `FLAC`, `OGG`) | **8. Code & Shaders** (`CSS`, `TS`, `RS`, `GLSL`, `WGSL`) | **13. UI & Templates** (React/Tailwind blocks, decks) |
| **4. Video & Motion** (`MP4`, `MOV`, `WebM`, `GIF`) | **9. Brush, Preset & LUT** (`.abr`, `.cube`, `.xmp`) | **14. API, Tools & CLI** (Cheat sheets, 1-click copy) |
| **5. Font & Tipografi** (`TTF`, `OTF`, `WOFF2`) | **10. Reference & Moodboard** (Bookmarks, notes) | **15. Docs & Proposals** (`README`, `LICENSE`, `.md`) |
| | | **16. Mock Data & Datasets** (`JSON`, `CSV`, `SQL`) |

### Fast Rust Core & Rich Native Previews
- **Pure-Rust Indexing Engine (`crates/vaulty-core`)**:
  - **BLAKE3** content hashing for instant deduplication
  - **SQLite WAL + FTS5** sub-50ms full-text search
  - **CIELAB Color Extraction & Similarity Filter** (5 dominant colors per visual asset)
  - **SVG (`resvg`) & WebP (`image`)** cached thumbnails
  - **Audio Waveform Generator (`symphonia`)** — 96-bar interactive waveforms + inline playback
  - **Font Metadata (`ttf-parser`)** + live custom sample text bar
- **Adaptive Workspace UI**:
  - **White / Checkerboard / Dark** preview canvas toggle (ideal for transparent logos & icons)
  - **Uniform Grid**, **Masonry**, and **List** virtualized views
  - **Quick Look (`Space`)** with zoomable visuals, audio/video players, font specimen tester, and **Three.js 3D turntable viewer** (`GLB`/`GLTF`/`OBJ`)
  - **Command Palette (`Ctrl+K`)**, **Bulk Edit**, **Project Packs** with 1-click export, and **Smart Collections**
- **Hybrid Storage**:
  - **Managed Vault**: copies files safely with BLAKE3 deduplication
  - **Watch Folders**: indexes external folders live via Rust `notify` without duplicating files

---

## Built-in MCP Server for AI Agents (`vaulty-mcp`)

Vaulty ships a lightweight standalone Rust MCP binary (`vaulty-mcp`, ~5 MB) communicating via **JSON-RPC 2.0 over stdio** and sharing the SQLite WAL database concurrently with the desktop app.

Connect **Antigravity**, **Claude Desktop**, **Cursor**, or **VS Code** directly to your Vaulty library (or click **Copy MCP JSON** inside *Settings → AI Agent & MCP*):

```json
{
  "mcpServers": {
    "vaulty": {
      "command": "/path/to/vaulty-mcp",
      "args": ["--vault", "/path/to/My_Vault.vaulty"]
    }
  }
}
```

**Exposed MCP Tools:**
- `list_vaults` & `get_vault_stats`
- `list_categories_and_collections`
- `search_assets` (FTS5 + category, collection, tags, extension, CIELAB HEX color)
- `get_asset_detail` (metadata, paths, and raw SVG / Prompt / Snippet / Palette / CSV text)
- `copy_asset_to_project` (copy assets or an entire Project Pack directly into your repo)
- `create_collection` & `assign_to_collection`
- `save_native_asset` (save AI-generated SVGs, prompts, palettes, snippets, or repos into Vaulty)

---

## Architecture

```text
Vaulty/
├── crates/
│   ├── vaulty-core/     # Shared Rust engine (SQLite WAL+FTS5, BLAKE3, CIELAB, Symphonia, resvg, ttf-parser)
│   └── vaulty-mcp/      # Standalone MCP stdio server binary for AI agents
├── src-tauri/           # Tauri v2 desktop host, IPC commands, live Watch Folder engine (notify)
├── src/                 # React 19 + TypeScript + Tailwind CSS v4 + Zustand + TanStack Virtual + Three.js
└── public/              # Official Vaulty vector logo (Concept A — Layered Folder V)
```

---

## Development & Build

### Prerequisites
- **Rust** (`rustc` / `cargo`)
- **Node.js** (v20+)
- Platform WebView (WebView2 on Windows, WebKit on macOS/Linux)

### Commands
```bash
# Install frontend dependencies
npm install

# Run desktop app in development mode
npm run tauri dev

# Run all Rust workspace unit & integration tests
cargo test --workspace

# Build standalone desktop binary (optimized release)
npx tauri build --no-bundle

# Build standalone MCP server binary
cargo build --release -p vaulty-mcp

# Free Rust build cache anytime after building
cargo clean
```

---

## License

MIT
