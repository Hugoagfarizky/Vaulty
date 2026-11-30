import {
  BookmarkPlus,
  FolderInput,
  Grid2x2,
  LayoutGrid,
  List,
  Palette,
  PanelRight,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";
import { api, pickFiles, pickFolder } from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";

const QUICK_COLORS = [
  "#7C3AED",
  "#6D28D9",
  "#EC4899",
  "#EF4444",
  "#F59E0B",
  "#10B981",
  "#06B6D4",
  "#3B82F6",
  "#1E1B4B",
  "#FFFFFF",
];

export function TopBar() {
  const {
    categoryTree,
    projectPacks,
    activeView,
    activeCategoryId,
    activeCollectionId,
    activePackId,
    search,
    colorHex,
    filterExt,
    filterTag,
    minRating,
    sortBy,
    viewMode,
    previewBg,
    inspectorOpen,
    setSearch,
    setColorHex,
    setSort,
    clearFilters,
    setViewMode,
    setPreviewBg,
    setInspectorOpen,
    openModal,
    refreshLibrary,
    notify,
  } = useVaultStore();

  const [colorOpen, setColorOpen] = useState(false);

  const activeCategory = categoryTree.find((n) => n.category.id === activeCategoryId);
  const activeCollection = activeCategory?.collections.find((c) => c.id === activeCollectionId);
  const activePack = projectPacks.find((p) => p.id === activePackId);

  const breadcrumb = (() => {
    if (activePack) return `Project Pack › ${activePack.name}`;
    if (activeCategory && activeCollection) {
      return `${activeCategory.category.name} › ${activeCollection.name}`;
    }
    if (activeCategory) return activeCategory.category.name;
    switch (activeView) {
      case "uncategorized":
        return "Uncategorized Assets";
      case "favorites":
        return "Favorites";
      case "recent":
        return "Recently Used";
      case "missing":
        return "Missing Watch Files";
      default:
        return "All Assets";
    }
  })();

  const hasActiveFilters = Boolean(search || colorHex || filterExt || filterTag || minRating > 0);

  const handleImportFiles = async () => {
    const files = await pickFiles(true);
    if (files.length === 0) return;
    try {
      const res = await api.importFiles(
        files,
        true,
        activeCategoryId,
        activeCollectionId
      );
      await refreshLibrary();
      notify(
        `Berhasil import ${res.imported.length} aset${
          res.duplicates.length ? ` (${res.duplicates.length} duplikat dilewati)` : ""
        }`
      );
    } catch (err) {
      notify(`Import gagal: ${String(err)}`);
    }
  };

  const handleImportFolderAsCollection = async () => {
    const folder = await pickFolder("Import Folder sebagai Koleksi (subfolder jadi sub-koleksi)");
    if (!folder) return;
    const targetCat = activeCategoryId || "design";
    try {
      const res = await api.importFolderAsCollection(
        folder,
        true,
        targetCat,
        activeCollectionId,
        true
      );
      await refreshLibrary();
      notify(
        `Folder diimport: ${res.imported.length} aset, ${res.created_collections.length} koleksi baru`
      );
    } catch (err) {
      notify(`Import folder gagal: ${String(err)}`);
    }
  };

  return (
    <header className="h-[58px] shrink-0 bg-white border-b border-[#E9E4F5] px-4 flex items-center justify-between gap-3">
      {/* Left: Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="text-[14px] font-bold text-[#1E1B4B] truncate">{breadcrumb}</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => openModal("save-smart-collection")}
            title="Simpan filter ini sebagai Smart Collection"
            className="inline-flex items-center gap-1 rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#DDD6FE] cursor-pointer shrink-0"
          >
            <BookmarkPlus className="w-3 h-3" />
            Save Smart
          </button>
        )}
      </div>

      {/* Center: Search + Color Filter */}
      <div className="flex items-center gap-2 flex-1 max-w-[480px]">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8A82A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari aset, tag, kode, ekstensi..."
            aria-label="Search assets"
            className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] pl-9 pr-16 py-1.5 text-[13px] text-[#1E1B4B] placeholder:text-[#958FA8] focus:bg-white focus:border-[#7C3AED] focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A82A3] hover:text-[#1E1B4B] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openModal("command-palette")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-[#E9E4F5] bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#6B6580] hover:border-[#A78BFA] cursor-pointer"
            >
              Ctrl+K
            </button>
          )}
        </div>

        {/* Color similarity filter */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setColorOpen((o) => !o)}
            title="Filter berdasarkan warna dominan (CIELAB)"
            aria-label="Color filter"
            aria-pressed={Boolean(colorHex)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              colorHex
                ? "border-[#7C3AED] bg-[#EDE9FE] text-[#6D28D9]"
                : "border-[#E9E4F5] bg-[#F8F7FC] text-[#4C4663] hover:bg-[#F1EEFA]"
            }`}
          >
            {colorHex ? (
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: colorHex }}
              />
            ) : (
              <Palette className="w-3.5 h-3.5 text-[#7C3AED]" />
            )}
            <span className="hidden xl:inline">{colorHex || "Warna"}</span>
          </button>

          {colorOpen && (
            <div className="absolute right-0 mt-2 z-30 w-[236px] rounded-xl border border-[#E9E4F5] bg-white p-3 shadow-xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#1E1B4B]">Filter Warna Dominan</span>
                {colorHex && (
                  <button
                    type="button"
                    onClick={() => {
                      setColorHex(null);
                      setColorOpen(false);
                    }}
                    className="text-[11px] text-[#7C3AED] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-2 mb-2.5">
                {QUICK_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      setColorHex(hex);
                      setColorOpen(false);
                    }}
                    title={hex}
                    aria-label={`Filter warna ${hex}`}
                    className="w-8 h-8 rounded-lg border border-black/10 hover:scale-105 transition-transform cursor-pointer"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <label className="flex items-center justify-between text-xs text-[#6B6580] pt-2 border-t border-[#E9E4F5]">
                <span>Custom HEX:</span>
                <input
                  type="color"
                  value={colorHex || "#7C3AED"}
                  onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                  className="w-7 h-7 rounded border-0 cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-medium text-[#7C3AED] hover:underline cursor-pointer shrink-0"
          >
            Reset
          </button>
        )}
      </div>

      {/* Right: Accessible Toolbar Controls + Add Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          role="toolbar"
          aria-label="Canvas display controls"
          className="flex items-center gap-1 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-0.5"
        >
          {/* Preview BG toggle for transparent icons/logos */}
          <div role="group" aria-label="Preview background" className="flex items-center gap-0.5">
            {(
              [
                { id: "white", label: "White preview background", swatch: "bg-white border border-[#D6CCF0]" },
                { id: "checker", label: "Checkerboard transparent background", swatch: "bg-preview-checker border border-[#D6CCF0]" },
                { id: "dark", label: "Dark preview background", swatch: "bg-[#1E1B4B]" },
              ] as const
            ).map((bg) => (
              <button
                key={bg.id}
                type="button"
                aria-label={bg.label}
                title={bg.label}
                aria-pressed={previewBg === bg.id}
                onClick={() => setPreviewBg(bg.id)}
                className="rounded-lg p-1.5 flex items-center justify-center cursor-pointer"
              >
                <span className={`w-3.5 h-3.5 rounded-sm ${bg.swatch}`} />
              </button>
            ))}
          </div>

          <span role="separator" aria-orientation="vertical" className="w-px h-4 bg-[#E9E4F5] mx-0.5" />

          {/* Grid View Mode */}
          <div role="group" aria-label="View layout" className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Uniform Square Grid"
              title="Uniform Square Grid (cocok untuk Logo & Ikon)"
              aria-pressed={viewMode === "uniform"}
              onClick={() => setViewMode("uniform")}
              className="rounded-lg p-1.5 text-[#4C4663] cursor-pointer"
            >
              <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Masonry Grid"
              title="Masonry Grid (cocok untuk Foto & Desain)"
              aria-pressed={viewMode === "masonry"}
              onClick={() => setViewMode("masonry")}
              className="rounded-lg p-1.5 text-[#4C4663] cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List View"
              title="List View (cocok untuk Audio, Font & Snippet)"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className="rounded-lg p-1.5 text-[#4C4663] cursor-pointer"
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <select
          aria-label="Sort assets"
          value={sortBy}
          onChange={(e) => setSort(e.target.value as typeof sortBy)}
          className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] focus:border-[#7C3AED] focus:outline-none cursor-pointer"
        >
          <option value="created_at">Terbaru</option>
          <option value="name">Nama (A–Z)</option>
          <option value="file_size">Ukuran</option>
          <option value="rating">Rating</option>
          <option value="last_used_at">Terakhir Dipakai</option>
        </select>

        {/* Action buttons */}
        <button
          type="button"
          onClick={() => void handleImportFiles()}
          title="Import file ke Vault (Copy Managed)"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer vaulty-transition"
        >
          <Upload className="w-3.5 h-3.5" />
          Import
        </button>

        <button
          type="button"
          onClick={() => void handleImportFolderAsCollection()}
          title="Import Folder sebagai Koleksi Otomatis"
          aria-label="Import folder as collection"
          className="p-1.5 rounded-xl border border-[#E9E4F5] bg-white text-[#6D28D9] hover:bg-[#F8F7FC] cursor-pointer"
        >
          <FolderInput className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => openModal("create-native", activeCategoryId, activeCollectionId)}
          title="Buat aset baru (Color Palette, Code Snippet, Reference, atau SVG)"
          aria-label="Create native asset"
          className="inline-flex items-center gap-1 rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E1B4B] hover:border-[#A78BFA] hover:bg-[#F8F7FC] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#7C3AED]" />
          <Sparkles className="w-3 h-3 text-[#7C3AED]" />
        </button>

        <button
          type="button"
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title="Toggle Inspector Panel"
          aria-label="Toggle Inspector"
          aria-pressed={inspectorOpen}
          className={`p-1.5 rounded-xl border cursor-pointer ${
            inspectorOpen
              ? "border-[#C4B5FD] bg-[#EDE9FE] text-[#6D28D9]"
              : "border-[#E9E4F5] bg-white text-[#6B6580] hover:bg-[#F8F7FC]"
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
