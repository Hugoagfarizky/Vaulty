# Vaulty — Local-First Creative Asset Library (Rust + Tauri v2 + MCP)

**Vaulty** adalah aplikasi desktop *local-first* berbasis **Rust** dan **Tauri v2** dengan identitas visual **Putih & Ungu** untuk menyimpan, mengorganisasi, mem-preview, dan langsung menggunakan semua aset proyekmu—lengkap dengan **Koleksi per Kategori**, **Project Packs lintas kategori**, penyimpanan **Hybrid (Managed Vault + Watch Folder)**, serta **Built-in MCP Server (`vaulty-mcp`)** untuk AI Agent.

## Fitur Utama
- **16 Kategori Aset Bawaan Terkurasi + Koleksi per Kategori**: Design & Vector, Foto & Raster, Audio & SFX, Video & Motion, Font & Tipografi, 3D/Texture/HDRI, Color & Brand Kit, Code & Shaders, Brush/Preset/LUT, Reference & Moodboard, AI Prompts & Skills, GitHub Repos, UI & Templates, API/Tools/CLI, Docs & Proposals, serta Mock Data & Datasets. Setiap kategori mendukung koleksi & sub-koleksi bertingkat (contoh: `Design & Vector › Software & Brand Logos › Dev Tools`) dengan relasi *many-to-many* tanpa duplikasi file.
- **Hybrid Storage**: Gabungkan mode *Managed Vault* (salin aman dengan deduplikasi **BLAKE3**) dan *Watch Folder* (indeks live tanpa duplikasi menggunakan Rust `notify`).
- **Preview Khusus Tiap Tipe Aset**:
  - Toggle latar preview **White / Checkerboard / Dark** (ideal untuk logo software & ikon transparan) + **1-klik Copy SVG**.
  - **Audio Waveform** berbasis pure Rust (`symphonia`) + inline player.
  - **Video hover-to-scrub**, **Font live custom text**, **Three.js 3D turntable viewer** (`GLB`/`GLTF`/`OBJ`), **Color Palette swatch copy**, dan **Code Snippet** viewer.
  - **Quick Look (`Space`)**, **Command Palette (`Ctrl+K`)**, pencarian **SQLite FTS5**, dan **Filter Warna Dominan (CIELAB)**.
- **Built-in MCP Server (`vaulty-mcp`)**: AI Agent (Antigravity, Claude Desktop, Cursor, VS Code) dapat mencari aset, membaca SVG/snippet/palet, menyalin aset ke proyek aktif, dan menyimpan aset baru secara langsung.

## Konfigurasi Drive D
Seluruh cache build & penyimpanan default diarahkan ke **Drive D**:
- `.cargo/config.toml` → `target-dir = "D:\\Github\\Vaulty\\target"`
- `.npmrc` → `cache=D:\Github\Vaulty\.cache\npm`
- Lokasi default Vault baru → `D:\Vaulty`

## Menjalankan & Build
```powershell
# 1. Jalankan aplikasi desktop dalam mode development
npm run tauri dev

# 2. Build aplikasi desktop production (.exe / .msi)
npm run tauri build

# 3. Build binary MCP Server ringan (~3-5 MB)
cargo build --release -p vaulty-mcp

# 4. Jalankan seluruh unit & integrasi tes Rust
cargo test --workspace
```

## Integrasi AI Agent (MCP)
Buka **Settings → AI Agent & MCP** di dalam Vaulty lalu klik **Copy MCP JSON**, atau gunakan konfigurasi berikut:
```json
{
  "mcpServers": {
    "vaulty": {
      "command": "D:\\Github\\Vaulty\\target\\release\\vaulty-mcp.exe",
      "args": ["--vault", "D:\\Vaulty\\My_Creative_Vault.vaulty"]
    }
  }
}
```

## Membersihkan Cache Build Rust
Setelah selesai build installer/binary yang dibutuhkan, kamu bisa menghemat ruang disk kapan saja tanpa memengaruhi Vault datamu:
```powershell
cargo clean
```
