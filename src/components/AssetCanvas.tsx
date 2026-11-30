import { useVirtualizer } from "@tanstack/react-virtual";
import { FolderPlus, Plus, Sparkles, Type, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, pickFiles, pickFolder, toAssetUrl } from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import { AssetCard } from "./AssetCard";

export function AssetCanvas() {
  const {
    categoryTree,
    activeCategoryId,
    activeCollectionId,
    assets,
    totalAssets,
    selectedIds,
    viewMode,
    cardSize,
    fontSampleText,
    selectAsset,
    clearSelection,
    selectCollection,
    setQuickLookAssetId,
    setCardSize,
    setFontSampleText,
    openModal,
    refreshLibrary,
    notify,
  } = useVaultStore();

  const scrollParentRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(960);

  useEffect(() => {
    const el = scrollParentRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(Math.max(320, entry.contentRect.width));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Category-Scoped Collections to showcase as Cover Cards at the top of a Category view
  const categoryCollections = useMemo(() => {
    if (!activeCategoryId || activeCollectionId) return [];
    const node = categoryTree.find((n) => n.category.id === activeCategoryId);
    return node ? node.collections.filter((c) => c.parent_id === null) : [];
  }, [categoryTree, activeCategoryId, activeCollectionId]);

  const subCollections = useMemo(() => {
    if (!activeCategoryId || !activeCollectionId) return [];
    const node = categoryTree.find((n) => n.category.id === activeCategoryId);
    return node ? node.collections.filter((c) => c.parent_id === activeCollectionId) : [];
  }, [categoryTree, activeCategoryId, activeCollectionId]);

  const displayedCollections = activeCollectionId ? subCollections : categoryCollections;

  const gap = 14;
  const cols = viewMode === "list" ? 1 : Math.max(2, Math.floor((containerWidth - 32 + gap) / (cardSize + gap)));
  const rowCount = viewMode === "list" ? assets.length : Math.ceil(assets.length / cols);
  const estimatedRowHeight = viewMode === "list" ? 68 : Math.round(cardSize * 0.78 + 68);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => estimatedRowHeight,
    overscan: 4,
  });

  const handleQuickImportFiles = async () => {
    const files = await pickFiles(true);
    if (!files.length) return;
    const res = await api.importFiles(files, true, activeCategoryId, activeCollectionId);
    await refreshLibrary();
    notify(`Berhasil import ${res.imported.length} aset`);
  };

  const handleQuickImportFolder = async () => {
    const folder = await pickFolder("Import Folder sebagai Koleksi");
    if (!folder) return;
    const res = await api.importFolderAsCollection(
      folder,
      true,
      activeCategoryId || "design",
      activeCollectionId,
      true
    );
    await refreshLibrary();
    notify(`Import selesai: ${res.imported.length} aset, ${res.created_collections.length} koleksi`);
  };

  return (
    <main className="flex-1 h-full bg-white flex flex-col min-w-0">
      {/* Live Font Sample Text bar when viewing Font & Tipografi */}
      {activeCategoryId === "font" && (
        <div className="px-5 py-2.5 bg-[#FAF9FE] border-b border-[#E9E4F5] flex items-center gap-3">
          <Type className="w-4 h-4 text-[#7C3AED] shrink-0" />
          <input
            type="text"
            value={fontSampleText}
            onChange={(e) => setFontSampleText(e.target.value)}
            placeholder="Ketik kalimat kustom untuk tes semua font secara live..."
            aria-label="Custom font preview sample text"
            className="flex-1 bg-white rounded-lg border border-[#E9E4F5] px-3 py-1.5 text-sm text-[#1E1B4B] focus:border-[#7C3AED] focus:outline-none"
          />
        </div>
      )}

      {/* Main Scrollable Canvas */}
      <div
        ref={scrollParentRef}
        onClick={(e) => {
          if (e.target === e.currentTarget) clearSelection();
        }}
        className="flex-1 overflow-y-auto px-5 py-4 vaulty-scroll"
      >
        {/* Category-Scoped Collection Cover Cards */}
        {activeCategoryId && (
          <section className="mb-5">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A82A3]">
                {activeCollectionId ? "Sub-Koleksi" : "Koleksi di Kategori Ini"}
              </h3>
              <button
                type="button"
                onClick={() => openModal("create-collection", activeCategoryId, activeCollectionId)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C3AED] hover:text-[#6D28D9] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {activeCollectionId ? "Sub-Koleksi Baru" : "Koleksi Baru"}
              </button>
            </div>

            {displayedCollections.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {displayedCollections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => selectCollection(col.category_id, col.id)}
                    className="group text-left rounded-2xl border border-[#E9E4F5] bg-[#FDFCFE] p-2.5 hover:border-[#A78BFA] hover:shadow-[0_10px_28px_-14px_rgba(124,58,237,0.22)] cursor-pointer vaulty-transition"
                  >
                    <div className="grid grid-cols-2 gap-1 h-24 rounded-xl overflow-hidden bg-[#F1EEFA] p-1">
                      {[0, 1, 2, 3].map((slot) => {
                        const thumb = col.cover_thumbs[slot];
                        return (
                          <div
                            key={slot}
                            className="rounded-lg bg-white/90 flex items-center justify-center overflow-hidden"
                          >
                            {thumb ? (
                              <img
                                src={toAssetUrl(thumb) || ""}
                                alt=""
                                className="w-full h-full object-contain p-1"
                              />
                            ) : (
                              <span
                                className="w-2 h-2 rounded-full opacity-30"
                                style={{ backgroundColor: col.accent_color || "#7C3AED" }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 px-0.5 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#1E1B4B] truncate group-hover:text-[#6D28D9]">
                        {col.name}
                      </span>
                      <span className="text-[11px] font-medium text-[#8A82A3] shrink-0">
                        {col.asset_count}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Assets Grid / Masonry / List */}
        {assets.length === 0 ? (
          <div className="h-[62%] min-h-[280px] flex flex-col items-center justify-center text-center rounded-2xl border-2 border-dashed border-[#E9E4F5] bg-[#FDFCFE] p-8">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center mb-3.5">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#1E1B4B]">Belum ada aset di sini</h3>
            <p className="text-xs text-[#6B6580] mt-1 max-w-sm leading-relaxed">
              Tarik & jatuhkan (drag & drop) file atau folder dari Explorer ke jendela Vaulty,
              import koleksi logo/ikon, atau buat palet warna & code snippet baru.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => void handleQuickImportFiles()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import File
              </button>
              <button
                type="button"
                onClick={() => void handleQuickImportFolder()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-4 py-2 text-xs font-semibold text-[#1E1B4B] hover:border-[#A78BFA] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#7C3AED]" />
                Import Folder → Koleksi
              </button>
              <button
                type="button"
                onClick={() => openModal("create-native", activeCategoryId, activeCollectionId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-4 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F8F7FC] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat Palette / Snippet / SVG
              </button>
            </div>
          </div>
        ) : viewMode === "masonry" ? (
          <div
            style={{
              columnCount: cols,
              columnGap: `${gap}px`,
            }}
          >
            {assets.map((asset) => (
              <div key={asset.id} className="break-inside-avoid mb-3.5">
                <AssetCard
                  asset={asset}
                  selected={selectedIds.includes(asset.id)}
                  onSelect={(e) => selectAsset(asset.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                  onOpenQuickLook={() => setQuickLookAssetId(asset.id)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {rowVirtualizer.getVirtualItems().map((vRow) => {
              if (viewMode === "list") {
                const asset = assets[vRow.index];
                return (
                  <div
                    key={asset.id}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${vRow.start}px)`,
                      paddingBottom: "8px",
                    }}
                  >
                    <AssetCard
                      asset={asset}
                      selected={selectedIds.includes(asset.id)}
                      listMode
                      onSelect={(e) => selectAsset(asset.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                      onOpenQuickLook={() => setQuickLookAssetId(asset.id)}
                    />
                  </div>
                );
              }

              const startIdx = vRow.index * cols;
              const rowItems = assets.slice(startIdx, startIdx + cols);
              return (
                <div
                  key={vRow.key}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${vRow.start}px)`,
                    display: "grid",
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gap: `${gap}px`,
                    paddingBottom: `${gap}px`,
                  }}
                >
                  {rowItems.map((asset) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      selected={selectedIds.includes(asset.id)}
                      onSelect={(e) => selectAsset(asset.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                      onOpenQuickLook={() => setQuickLookAssetId(asset.id)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Status & Card Size Slider */}
      <footer className="h-[34px] shrink-0 bg-[#FAF9FE] border-t border-[#E9E4F5] px-4 flex items-center justify-between text-[11px] text-[#6B6580]">
        <div className="flex items-center gap-3">
          <span className="font-medium text-[#1E1B4B]">{totalAssets} aset</span>
          {selectedIds.length > 0 && (
            <span className="text-[#7C3AED] font-semibold">{selectedIds.length} terpilih</span>
          )}
          <span className="hidden md:inline text-[#958FA8]">
            Tekan Space untuk Quick Look · Ctrl+K untuk Command Palette
          </span>
        </div>

        {viewMode !== "list" && (
          <label className="flex items-center gap-2">
            <span className="text-[10.5px]">Ukuran Grid</span>
            <input
              type="range"
              min={150}
              max={320}
              step={10}
              value={cardSize}
              onChange={(e) => setCardSize(Number(e.target.value))}
              className="w-24 accent-[#7C3AED] cursor-pointer"
            />
          </label>
        )}
      </footer>
    </main>
  );
}
