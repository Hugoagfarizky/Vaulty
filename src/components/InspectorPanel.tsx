import {
  Check,
  Copy,
  ExternalLink,
  FolderInput,
  FolderOpen,
  Heart,
  ImagePlus,
  Package,
  Plus,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  api,
  formatBytes,
  formatDuration,
  openExternalPath,
  openExternalUrl,
  pickFiles,
  pickFolder,
  toAssetUrl,
} from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";

export function InspectorPanel() {
  const {
    assets,
    selectedIds,
    categoryTree,
    projectPacks,
    previewBg,
    inspectorOpen,
    refreshLibrary,
    setQuickLookAssetId,
    notify,
  } = useVaultStore();

  const selectedAssets = assets.filter((a) => selectedIds.includes(a.id));
  const asset = selectedAssets.length === 1 ? selectedAssets[0] : null;

  const [nameDraft, setNameDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [urlDraft, setUrlDraft] = useState("");
  const [newTag, setNewTag] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (asset) {
      setNameDraft(asset.name);
      setNotesDraft(asset.notes);
      setUrlDraft(asset.source_url);
    }
  }, [asset?.id, asset?.name, asset?.notes, asset?.source_url]);

  if (!inspectorOpen) return null;

  const allCollections = categoryTree.flatMap((n) =>
    n.collections.map((c) => ({ ...c, categoryName: n.category.name }))
  );

  // Empty selection state
  if (selectedAssets.length === 0) {
    return (
      <aside className="w-[300px] shrink-0 h-full bg-[#F8F7FC] border-l border-[#E9E4F5] p-5 flex flex-col items-center justify-center text-center">
        <div className="w-11 h-11 rounded-2xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center mb-3">
          <Tag className="w-5 h-5" />
        </div>
        <div className="text-sm font-semibold text-[#1E1B4B]">Inspector Aset</div>
        <p className="text-xs text-[#6B6580] mt-1 leading-relaxed">
          Pilih satu atau beberapa aset untuk melihat metadata, palet warna, mengatur koleksi, atau
          menyalinnya langsung ke proyekmu.
        </p>
      </aside>
    );
  }

  // Bulk Edit Mode (multi-select)
  if (selectedAssets.length > 1) {
    const handleBulkAssignCol = async (colId: string) => {
      if (!colId) return;
      await api.assignAssetsToCollection(selectedIds, colId);
      await refreshLibrary();
      notify(`${selectedIds.length} aset ditambahkan ke koleksi`);
    };

    const handleBulkTag = async (e: React.FormEvent) => {
      e.preventDefault();
      const t = newTag.trim();
      if (!t) return;
      await api.bulkUpdateAssets({ assetIds: selectedIds, addTags: [t] });
      setNewTag("");
      await refreshLibrary();
      notify(`Tag #${t} ditambahkan ke ${selectedIds.length} aset`);
    };

    const handleBulkDelete = async () => {
      await api.deleteAssets(selectedIds, true);
      await refreshLibrary();
      notify(`${selectedIds.length} aset dihapus`);
    };

    return (
      <aside className="w-[300px] shrink-0 h-full bg-[#F8F7FC] border-l border-[#E9E4F5] p-4 flex flex-col gap-4 overflow-y-auto vaulty-scroll">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C3AED]">
            Bulk Edit
          </span>
          <h3 className="text-base font-bold text-[#1E1B4B] mt-0.5">
            {selectedAssets.length} aset terpilih
          </h3>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#6B6580]">Tambahkan ke Koleksi</label>
          <select
            defaultValue=""
            onChange={(e) => void handleBulkAssignCol(e.target.value)}
            className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3 py-2 text-xs text-[#1E1B4B]"
          >
            <option value="">Pilih koleksi...</option>
            {allCollections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.categoryName} › {c.name}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleBulkTag} className="space-y-1.5">
          <label className="text-xs font-semibold text-[#6B6580]">Tambahkan Tag</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="misal: logo, ui..."
              className="flex-1 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#6B6580]">Rating Massal</div>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                type="button"
                onClick={async () => {
                  await api.bulkUpdateAssets({ assetIds: selectedIds, rating: r });
                  await refreshLibrary();
                  notify(`Rating ${r}★ diterapkan ke ${selectedIds.length} aset`);
                }}
                className="p-1.5 rounded-lg border border-[#E9E4F5] bg-white hover:bg-[#EDE9FE] text-[#7C3AED] cursor-pointer"
              >
                <Star className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleBulkDelete()}
          className="mt-auto w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Hapus {selectedAssets.length} Aset
        </button>
      </aside>
    );
  }

  if (!asset) return null;

  const thumbUrl = toAssetUrl(asset.resolved_custom_cover_path || asset.resolved_thumb_path);
  const bgClass =
    previewBg === "dark"
      ? "bg-preview-dark"
      : previewBg === "checker"
        ? "bg-preview-checker"
        : "bg-preview-white";

  const flashCopy = (key: string, msg: string) => {
    setCopiedKey(key);
    notify(msg);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSaveTextFields = async () => {
    if (nameDraft === asset.name && notesDraft === asset.notes && urlDraft === asset.source_url) {
      return;
    }
    await api.updateAssetMetadata(asset.id, {
      name: nameDraft,
      notes: notesDraft,
      source_url: urlDraft,
    });
    await refreshLibrary();
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = newTag.trim().replace(/^#/, "").toLowerCase();
    if (!t || asset.tags.includes(t)) {
      setNewTag("");
      return;
    }
    await api.updateAssetMetadata(asset.id, { tags: [...asset.tags, t] });
    setNewTag("");
    await refreshLibrary();
  };

  const handleRemoveTag = async (tag: string) => {
    await api.updateAssetMetadata(asset.id, { tags: asset.tags.filter((x) => x !== tag) });
    await refreshLibrary();
  };

  const handleCopyToProject = async () => {
    const dest = await pickFolder("Salin aset ini ke folder proyek...");
    if (!dest) return;
    try {
      const outPath = await api.copyAssetToProject(asset.id, dest);
      notify(`Disalin ke proyek: ${outPath}`);
    } catch (err) {
      notify(`Gagal menyalin: ${String(err)}`);
    }
  };

  const handleSetCustomCover = async () => {
    const picked = await pickFiles(false);
    if (!picked.length) return;
    try {
      await api.setAssetCustomCover(asset.id, picked[0]);
      await refreshLibrary();
      notify("Cover preview kustom berhasil dipasang");
    } catch (err) {
      notify(`Gagal memasang cover: ${String(err)}`);
    }
  };

  return (
    <aside className="w-[308px] shrink-0 h-full bg-[#F8F7FC] border-l border-[#E9E4F5] flex flex-col">
      <div className="flex-1 overflow-y-auto p-4 space-y-4 vaulty-scroll">
        {/* Preview Card */}
        <div
          onClick={() => setQuickLookAssetId(asset.id)}
          className={`w-full aspect-[4/3] rounded-2xl border border-[#E9E4F5] overflow-hidden flex items-center justify-center cursor-pointer relative group ${bgClass}`}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={asset.name}
              className="max-w-full max-h-full object-contain p-3"
            />
          ) : (
            <div className="text-center p-4">
              <div className="text-lg font-bold font-mono uppercase text-[#7C3AED]">
                .{asset.ext}
              </div>
              <div className="text-xs text-[#6B6580] mt-1">Klik untuk Quick Look</div>
            </div>
          )}
          <span className="opacity-0 group-hover:opacity-100 absolute bottom-2 right-2 rounded-lg bg-[#1E1B4B]/80 px-2 py-0.5 text-[10px] font-medium text-white vaulty-transition">
            Quick Look (Space)
          </span>
        </div>

        {/* Name & Quick Stats */}
        <div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => void handleSaveTextFields()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveTextFields();
              }}
              aria-label="Asset name"
              className="flex-1 bg-transparent font-bold text-sm text-[#1E1B4B] border-b border-transparent focus:border-[#7C3AED] focus:outline-none py-0.5"
            />
            <button
              type="button"
              onClick={async () => {
                await api.updateAssetMetadata(asset.id, { is_favorite: !asset.is_favorite });
                await refreshLibrary();
              }}
              aria-label="Toggle favorite"
              className="p-1.5 rounded-lg hover:bg-[#EDE9FE] cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${
                  asset.is_favorite ? "fill-[#7C3AED] text-[#7C3AED]" : "text-[#8A82A3]"
                }`}
              />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#6B6580]">
            <span className="font-mono uppercase px-1.5 py-0.5 rounded bg-[#EDE9FE] text-[#6D28D9] font-semibold">
              {asset.ext}
            </span>
            <span>{formatBytes(asset.file_size)}</span>
            {asset.width && asset.height && (
              <span>
                {asset.width} × {asset.height}
              </span>
            )}
            {asset.duration_ms && <span>{formatDuration(asset.duration_ms)}</span>}
          </div>
        </div>

        {/* Direct Project Usage Actions */}
        <div className="grid grid-cols-2 gap-2">
          {(asset.ext === "svg" ||
            asset.category_id === "snippet" ||
            asset.category_id === "prompt" ||
            asset.category_id === "github" ||
            asset.category_id === "tools" ||
            asset.category_id === "docs" ||
            asset.category_id === "dataset" ||
            asset.category_id === "template") && (
            <button
              type="button"
              onClick={async () => {
                if (asset.category_id === "github") {
                  let cloneCmd = asset.source_url ? `git clone ${asset.source_url}` : "";
                  try {
                    const m = JSON.parse(asset.metadata_json || "{}") as Record<string, unknown>;
                    if (typeof m.clone_cmd === "string" && m.clone_cmd) cloneCmd = m.clone_cmd;
                  } catch {
                    // ignore
                  }
                  await navigator.clipboard.writeText(cloneCmd || asset.resolved_path);
                  flashCopy("code", `Disalin: ${cloneCmd || asset.name}`);
                } else {
                  const txt = await api.readAssetText(asset.id);
                  await navigator.clipboard.writeText(txt);
                  flashCopy("code", `Konten "${asset.name}" disalin ke clipboard`);
                }
              }}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              {copiedKey === "code" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {asset.ext === "svg"
                ? "Copy SVG Code"
                : asset.category_id === "prompt"
                  ? "Copy AI Prompt"
                  : asset.category_id === "github"
                    ? "Copy git clone Command"
                    : asset.category_id === "tools"
                      ? "Copy CLI Command"
                      : asset.category_id === "dataset"
                        ? "Copy Mock Data"
                        : asset.category_id === "docs"
                          ? "Copy Template Dokumen"
                          : "Copy Snippet / Konten"}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyToProject()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] cursor-pointer"
          >
            <FolderInput className="w-3.5 h-3.5" />
            Copy ke Proyek
          </button>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(asset.resolved_path);
              await api.recordAssetUsage(asset.id);
              flashCopy("path", "Path file disalin");
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] hover:bg-[#F1EEFA] cursor-pointer"
          >
            {copiedKey === "path" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            Copy Path
          </button>
        </div>

        {/* Dominant Color Palette */}
        {asset.colors.length > 0 && (
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-2">
              Palet Warna Dominan
            </div>
            <div className="flex items-center gap-1.5">
              {asset.colors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(c.hex);
                    flashCopy(c.hex, `Warna ${c.hex} disalin`);
                  }}
                  title={`Klik copy ${c.hex}`}
                  className="group flex-1 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span
                    className="w-full h-7 rounded-lg border border-black/10 group-hover:scale-105 transition-transform"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span className="text-[9.5px] font-mono text-[#6B6580]">{c.hex}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Rating */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-1.5">
            Rating
          </div>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                type="button"
                aria-label={`Set rating ${r}`}
                onClick={async () => {
                  await api.updateAssetMetadata(asset.id, {
                    rating: asset.rating === r ? 0 : r,
                  });
                  await refreshLibrary();
                }}
                className="p-0.5 cursor-pointer"
              >
                <Star
                  className={`w-4 h-4 ${
                    r <= asset.rating ? "fill-[#7C3AED] text-[#7C3AED]" : "text-[#D6CCF0]"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Collections (Many-to-Many) */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-1.5">
            Koleksi
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {asset.collection_ids.map((cid) => {
              const col = allCollections.find((c) => c.id === cid);
              if (!col) return null;
              return (
                <span
                  key={cid}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-semibold text-[#6D28D9]"
                >
                  {col.name}
                  <button
                    type="button"
                    aria-label={`Remove from ${col.name}`}
                    onClick={async () => {
                      await api.removeAssetsFromCollection([asset.id], cid);
                      await refreshLibrary();
                    }}
                    className="hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
          <select
            defaultValue=""
            onChange={async (e) => {
              const cid = e.target.value;
              if (!cid) return;
              await api.assignAssetsToCollection([asset.id], cid);
              e.target.value = "";
              await refreshLibrary();
            }}
            className="w-full rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs text-[#1E1B4B]"
          >
            <option value="">+ Masukkan ke koleksi...</option>
            {allCollections
              .filter((c) => !asset.collection_ids.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.categoryName} › {c.name}
                </option>
              ))}
          </select>
        </div>

        {/* Project Packs */}
        {projectPacks.length > 0 && (
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-1.5">
              Project Packs
            </div>
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {asset.project_pack_ids.map((pid) => {
                const pack = projectPacks.find((p) => p.id === pid);
                if (!pack) return null;
                return (
                  <span
                    key={pid}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#D6CCF0] px-2 py-0.5 text-[11px] font-medium text-[#1E1B4B]"
                  >
                    <Package className="w-3 h-3 text-[#7C3AED]" />
                    {pack.name}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.removeAssetsFromPack([asset.id], pid);
                        await refreshLibrary();
                      }}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
            <select
              defaultValue=""
              onChange={async (e) => {
                const pid = e.target.value;
                if (!pid) return;
                await api.assignAssetsToPack([asset.id], pid);
                e.target.value = "";
                await refreshLibrary();
              }}
              className="w-full rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs text-[#1E1B4B]"
            >
              <option value="">+ Tambahkan ke Project Pack...</option>
              {projectPacks
                .filter((p) => !asset.project_pack_ids.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Tags */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-1.5">
            Tags
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {asset.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E9E4F5] px-2 py-0.5 text-[11px] text-[#4C4663]"
              >
                #{t}
                <button
                  type="button"
                  onClick={() => void handleRemoveTag(t)}
                  className="hover:text-red-500 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Tambah tag..."
              className="flex-1 rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs focus:border-[#7C3AED] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Add tag"
              className="px-2.5 py-1.5 rounded-xl bg-[#EDE9FE] text-[#6D28D9] hover:bg-[#DDD6FE] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Source URL & Notes */}
        <div className="space-y-2.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3]">
                Source URL
              </label>
              {urlDraft && (
                <button
                  type="button"
                  onClick={() => void openExternalUrl(urlDraft)}
                  className="text-[11px] text-[#7C3AED] inline-flex items-center gap-0.5 hover:underline cursor-pointer"
                >
                  Buka <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onBlur={() => void handleSaveTextFields()}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs font-mono text-[#1E1B4B] focus:border-[#7C3AED] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A82A3] mb-1">
              Catatan Proyek
            </label>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => void handleSaveTextFields()}
              placeholder="Catatan penggunaan, lisensi, atau proyek..."
              className="w-full rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs text-[#1E1B4B] focus:border-[#7C3AED] focus:outline-none resize-none"
            />
          </div>
        </div>

        {/* Custom cover (super useful for Brush/LUT/Preset/3D) */}
        <button
          type="button"
          onClick={() => void handleSetCustomCover()}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D6CCF0] bg-white px-3 py-1.5 text-xs font-medium text-[#6B6580] hover:border-[#7C3AED] hover:text-[#6D28D9] cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          Pasang Custom Preview Cover
        </button>
      </div>

      {/* Bottom File System Actions */}
      <div className="p-3 border-t border-[#E9E4F5] bg-white/80 space-y-2">
        <div className="flex items-center justify-between text-[10.5px] text-[#8A82A3]">
          <span>
            Mode:{" "}
            <strong className="text-[#4C4663] uppercase">{asset.storage_mode}</strong>
          </span>
          <span>Dipakai {asset.use_count}×</span>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => void api.revealInExplorer(asset.resolved_path)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#7C3AED]" />
            Explorer
          </button>
          <button
            type="button"
            onClick={() => void openExternalPath(asset.resolved_path)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
            Buka App
          </button>
          <button
            type="button"
            title="Hapus aset"
            aria-label="Delete asset"
            onClick={async () => {
              await api.deleteAssets([asset.id], true);
              await refreshLibrary();
              notify(`"${asset.name}" dihapus`);
            }}
            className="p-1.5 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
