import {
  Check,
  Code2,
  Copy,
  Cpu,
  Database,
  FileText,
  FolderPlus,
  GitBranch,
  HardDrive,
  LayoutTemplate,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, formatBytes, openExternalPath, pickFolder, useModalDialog } from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import type { McpConfigInfo } from "../types/vault";

const ACCENT_CHOICES = ["#7C3AED", "#6D28D9", "#EC4899", "#3B82F6", "#10B981", "#F59E0B", "#1E1B4B"];

// -----------------------------------------------------------------------------
// 1. Command Palette (Ctrl+K)
// -----------------------------------------------------------------------------
export function CommandPaletteModal() {
  const {
    activeModal,
    closeModal,
    categoryTree,
    projectPacks,
    selectCategory,
    selectCollection,
    selectProjectPack,
    setSearch,
    openModal,
  } = useVaultStore();
  const open = activeModal === "command-palette";
  const dialogRef = useModalDialog(open, closeModal);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (open) setQ("");
  }, [open]);

  const ql = q.trim().toLowerCase();
  const collections = categoryTree.flatMap((n) =>
    n.collections.map((c) => ({ ...c, catName: n.category.name }))
  );
  const filteredCols = collections.filter(
    (c) => !ql || c.name.toLowerCase().includes(ql) || c.catName.toLowerCase().includes(ql)
  );
  const filteredCats = categoryTree.filter(
    (n) => !ql || n.category.name.toLowerCase().includes(ql)
  );

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="cmd-title"
      className="vaulty-dialog w-[560px]"
    >
      <div className="p-3 border-b border-[#E9E4F5] flex items-center gap-2.5 bg-[#FAF9FE]">
        <Search className="w-4 h-4 text-[#7C3AED] shrink-0" />
        <h1 id="cmd-title" className="sr-only">
          Command Palette
        </h1>
        <input
          type="text"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim()) {
              setSearch(q.trim());
              closeModal();
            }
          }}
          placeholder="Loncat ke kategori, koleksi, Project Pack, atau ketik untuk cari aset..."
          className="flex-1 bg-transparent text-sm text-[#1E1B4B] placeholder:text-[#958FA8] focus:outline-none"
        />
        <button
          type="button"
          onClick={closeModal}
          aria-label="Close"
          className="p-1 rounded-lg hover:bg-[#EDE9FE] text-[#6B6580] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-[380px] overflow-y-auto p-2 space-y-3 vaulty-scroll">
        {q.trim() && (
          <button
            type="button"
            onClick={() => {
              setSearch(q.trim());
              closeModal();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#EDE9FE] text-[#6D28D9] text-xs font-semibold cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            Cari semua aset untuk "{q.trim()}"
          </button>
        )}

        <div>
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A82A3]">
            Quick Actions
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => openModal("create-native")}
              className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#1E1B4B] hover:bg-[#F8F7FC] flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
              Buat Aset Baru (Palette / Code Snippet / SVG / Reference)
            </button>
            <button
              type="button"
              onClick={() => openModal("settings")}
              className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#1E1B4B] hover:bg-[#F8F7FC] flex items-center gap-2 cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5 text-[#7C3AED]" />
              Buka Settings, Watch Folders & AI Agent MCP Config
            </button>
          </div>
        </div>

        {filteredCols.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Koleksi
            </div>
            {filteredCols.slice(0, 8).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  selectCollection(c.category_id, c.id);
                  closeModal();
                }}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
              >
                <span>
                  <span className="text-[#8A82A3]">{c.catName} › </span>
                  <strong>{c.name}</strong>
                </span>
                <span className="text-[10px] text-[#8A82A3]">{c.asset_count}</span>
              </button>
            ))}
          </div>
        )}

        {filteredCats.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Kategori
            </div>
            <div className="grid grid-cols-2 gap-1">
              {filteredCats.map(({ category }) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    selectCategory(category.id);
                    closeModal();
                  }}
                  className="text-left px-3 py-1.5 rounded-lg text-xs text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {projectPacks.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Project Packs
            </div>
            {projectPacks.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  selectProjectPack(p.id);
                  closeModal();
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}

// -----------------------------------------------------------------------------
// 2. Create Category-Scoped Collection / Sub-Collection Modal
// -----------------------------------------------------------------------------
export function CreateCollectionModal() {
  const {
    activeModal,
    modalCategoryId,
    modalParentCollectionId,
    categoryTree,
    closeModal,
    refreshLibrary,
    notify,
  } = useVaultStore();
  const open = activeModal === "create-collection";
  const dialogRef = useModalDialog(open, closeModal);

  const [categoryId, setCategoryId] = useState("design");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [accentColor, setAccentColor] = useState("#7C3AED");
  const [viewMode, setViewMode] = useState<"uniform" | "masonry" | "list">("uniform");

  useEffect(() => {
    if (open) {
      setCategoryId(modalCategoryId || "design");
      setName("");
      setDescription("");
      setAccentColor("#7C3AED");
      setViewMode("uniform");
    }
  }, [open, modalCategoryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.createCollection({
        category_id: categoryId,
        parent_id: modalParentCollectionId,
        name: name.trim(),
        description,
        accent_color: accentColor,
        default_view_mode: viewMode,
      });
      await refreshLibrary();
      closeModal();
      notify(`Koleksi "${name.trim()}" dibuat`);
    } catch (err) {
      notify(`Gagal membuat koleksi: ${String(err)}`);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="create-col-title"
      className="vaulty-dialog w-[440px]"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h1 id="create-col-title" className="text-base font-bold text-[#1E1B4B]">
            {modalParentCollectionId ? "Buat Sub-Koleksi Baru" : "Buat Koleksi Baru"}
          </h1>
          <button type="button" onClick={closeModal} className="p-1 text-[#6B6580] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#6B6580] mb-1">Kategori Induk</label>
          <select
            value={categoryId}
            disabled={Boolean(modalParentCollectionId)}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3 py-2 text-sm text-[#1E1B4B]"
          >
            {categoryTree.map(({ category }) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#6B6580] mb-1">Nama Koleksi</label>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Software & Brand Logos, UI SFX, Mockup..."
            className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3 py-2 text-sm text-[#1E1B4B] focus:border-[#7C3AED] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#6B6580] mb-1">
            Deskripsi Singkat (Opsional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Catatan isi koleksi..."
            className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3 py-2 text-sm text-[#1E1B4B]"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#6B6580] mb-1.5">Warna Badge</div>
            <div className="flex items-center gap-1.5">
              {ACCENT_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccentColor(c)}
                  className={`w-6 h-6 rounded-full cursor-pointer ${
                    accentColor === c ? "ring-2 ring-offset-2 ring-[#7C3AED]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">Tampilan Default</label>
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as typeof viewMode)}
              className="rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="uniform">Uniform Grid (Ikon/Logo)</option>
              <option value="masonry">Masonry (Foto/Desain)</option>
              <option value="list">List (Audio/Font/Code)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 rounded-xl border border-[#E9E4F5] text-xs font-semibold text-[#6B6580] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
          >
            Simpan Koleksi
          </button>
        </div>
      </form>
    </dialog>
  );
}

// -----------------------------------------------------------------------------
// 3. Create Cross-Category Project Pack Modal & Save Smart Collection Modal
// -----------------------------------------------------------------------------
export function CreateProjectPackModal() {
  const { activeModal, closeModal, refreshLibrary, notify } = useVaultStore();
  const open = activeModal === "create-pack";
  const dialogRef = useModalDialog(open, closeModal);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.createProjectPack(name.trim(), description);
    await refreshLibrary();
    closeModal();
    notify(`Project Pack "${name.trim()}" dibuat`);
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="create-pack-title"
      className="vaulty-dialog w-[420px]"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h1 id="create-pack-title" className="text-base font-bold text-[#1E1B4B]">
            Buat Project Pack (Lintas Kategori)
          </h1>
          <button type="button" onClick={closeModal} className="p-1 text-[#6B6580] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#6B6580]">
          Gabungkan logo, foto, SFX, font, dan palet warna untuk satu proyek aktif tanpa duplikasi
          file, lalu export sekaligus kapan saja.
        </p>
        <input
          type="text"
          autoFocus
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: Website Redesign 2026"
          className="w-full rounded-xl border border-[#E9E4F5] px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi singkat proyek (opsional)"
          className="w-full rounded-xl border border-[#E9E4F5] px-3 py-2 text-sm"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 rounded-xl border border-[#E9E4F5] text-xs font-semibold text-[#6B6580] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white cursor-pointer"
          >
            Buat Pack
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function SaveSmartCollectionModal() {
  const {
    activeModal,
    closeModal,
    activeCategoryId,
    activeCollectionId,
    search,
    colorHex,
    filterExt,
    filterTag,
    minRating,
    refreshLibrary,
    notify,
  } = useVaultStore();
  const open = activeModal === "save-smart-collection";
  const dialogRef = useModalDialog(open, closeModal);
  const [name, setName] = useState("");

  useEffect(() => {
    if (open) setName("");
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const rules = {
      category_id: activeCategoryId ?? undefined,
      collection_id: activeCollectionId ?? undefined,
      search: search || undefined,
      color_hex: colorHex || undefined,
      ext: filterExt || undefined,
      tag: filterTag || undefined,
      min_rating: minRating > 0 ? minRating : undefined,
    };
    await api.saveSmartCollection(name.trim(), JSON.stringify(rules));
    await refreshLibrary();
    closeModal();
    notify(`Smart Collection "${name.trim()}" tersimpan`);
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="smart-col-title"
      className="vaulty-dialog w-[400px]"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <h1 id="smart-col-title" className="text-base font-bold text-[#1E1B4B]">
          Simpan Smart Collection
        </h1>
        <input
          type="text"
          autoFocus
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: Semua SVG Ungu"
          className="w-full rounded-xl border border-[#E9E4F5] px-3 py-2 text-sm"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 rounded-xl border border-[#E9E4F5] text-xs font-semibold text-[#6B6580] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white cursor-pointer"
          >
            Simpan
          </button>
        </div>
      </form>
    </dialog>
  );
}

// -----------------------------------------------------------------------------
// 4. Create Native Asset Modal (Prompt, GitHub Repo, Palette, Snippet, SVG, Template, Tool, Doc, Mock Data, Reference)
// -----------------------------------------------------------------------------
type NativeKind =
  | "prompt"
  | "github"
  | "palette"
  | "snippet"
  | "svg"
  | "template"
  | "tools"
  | "docs"
  | "dataset"
  | "reference";

export function CreateNativeAssetModal() {
  const {
    activeModal,
    modalCategoryId,
    modalParentCollectionId,
    closeModal,
    refreshLibrary,
    notify,
  } = useVaultStore();
  const open = activeModal === "create-native";
  const dialogRef = useModalDialog(open, closeModal);

  const [kind, setKind] = useState<NativeKind>("prompt");
  const [name, setName] = useState("");
  const [ext, setExt] = useState("css");
  const [extraTag, setExtraTag] = useState(""); // e.g., target_model for prompt, stack for github, framework for template
  const [content, setContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [swatches, setSwatches] = useState<string[]>([
    "#FFFFFF",
    "#F8F7FC",
    "#7C3AED",
    "#6D28D9",
    "#1E1B4B",
  ]);

  useEffect(() => {
    if (open) {
      const catToKind: Record<string, NativeKind> = {
        prompt: "prompt",
        github: "github",
        palette: "palette",
        snippet: "snippet",
        design: "svg",
        template: "template",
        tools: "tools",
        docs: "docs",
        dataset: "dataset",
        reference: "reference",
      };
      setKind((modalCategoryId && catToKind[modalCategoryId]) || "prompt");
      setName("");
      setExtraTag("");
      setContent("");
      setSourceUrl("");
      setNotes("");
      setTagsRaw("");
    }
  }, [open, modalCategoryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const tags = tagsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (kind === "palette") {
        await api.createNativeAsset({
          category_id: "palette",
          name: name.trim(),
          ext: "vaulty-palette",
          content: JSON.stringify({ name: name.trim(), swatches }, null, 2),
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
          colors_hex: swatches,
        });
      } else if (kind === "prompt") {
        const metaObj = {
          target_model: extraTag.trim() || "Universal AI",
          snippet: content,
        };
        await api.createNativeAsset({
          category_id: "prompt",
          name: name.trim(),
          ext: "prompt",
          content,
          metadata_json: JSON.stringify(metaObj),
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "github") {
        const cleanUrl = sourceUrl.trim();
        const m = cleanUrl.match(/github\.com\/([^/\s]+\/[^/\s#?]+)/i);
        const ownerRepo = m ? m[1].replace(/\.git$/i, "") : name.trim();
        const cloneCmd = cleanUrl
          ? `git clone ${cleanUrl.endsWith(".git") ? cleanUrl : `${cleanUrl.replace(/\/$/, "")}.git`}`
          : "";
        const repoDoc = {
          owner_repo: ownerRepo,
          clone_cmd: cloneCmd,
          stack: extraTag.trim() || "Open Source",
          url: cleanUrl,
          notes,
        };
        await api.createNativeAsset({
          category_id: "github",
          name: name.trim(),
          ext: "repo",
          content: JSON.stringify(repoDoc, null, 2),
          metadata_json: JSON.stringify(repoDoc),
          source_url: cleanUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "snippet") {
        await api.createNativeAsset({
          category_id: "snippet",
          name: name.trim(),
          ext: ext || "css",
          content,
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "svg") {
        await api.createNativeAsset({
          category_id: "design",
          name: name.trim(),
          ext: "svg",
          content,
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "template") {
        await api.createNativeAsset({
          category_id: "template",
          name: name.trim(),
          ext: ext || "tsx",
          content: content || `# ${name.trim()}\n\n${sourceUrl}`,
          metadata_json: JSON.stringify({
            framework: extraTag.trim() || "UI Template",
            snippet: content,
          }),
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "tools") {
        await api.createNativeAsset({
          category_id: "tools",
          name: name.trim(),
          ext: "sh",
          content: content || sourceUrl || notes,
          metadata_json: JSON.stringify({
            tool_type: extraTag.trim() || "CLI / API",
            snippet: content || sourceUrl,
          }),
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "docs") {
        await api.createNativeAsset({
          category_id: "docs",
          name: name.trim(),
          ext: "md",
          content: content || `# ${name.trim()}\n\n${notes}`,
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else if (kind === "dataset") {
        const dsExt = ext === "csv" || ext === "sql" ? ext : "json";
        await api.createNativeAsset({
          category_id: "dataset",
          name: name.trim(),
          ext: dsExt,
          content,
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      } else {
        await api.createNativeAsset({
          category_id: "reference",
          name: name.trim(),
          ext: "md",
          content: `# ${name.trim()}\n\n${sourceUrl ? `URL: ${sourceUrl}\n\n` : ""}${notes}`,
          source_url: sourceUrl,
          notes,
          tags,
          collection_id: modalParentCollectionId ?? undefined,
        });
      }
      await refreshLibrary();
      closeModal();
      notify(`Aset "${name.trim()}" berhasil disimpan ke Vaulty`);
    } catch (err) {
      notify(`Gagal membuat aset: ${String(err)}`);
    }
  };

  const needsTextArea =
    kind === "prompt" ||
    kind === "snippet" ||
    kind === "svg" ||
    kind === "template" ||
    kind === "tools" ||
    kind === "docs" ||
    kind === "dataset";

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="create-native-title"
      className="vaulty-dialog w-[640px]"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto vaulty-scroll">
        <div className="flex items-center justify-between">
          <h1 id="create-native-title" className="text-base font-bold text-[#1E1B4B]">
            Buat Aset Baru di Vaulty
          </h1>
          <button type="button" onClick={closeModal} className="p-1 text-[#6B6580] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kind selector tabs (2 clean rows of 5) */}
        <div className="grid grid-cols-5 gap-1.5 p-1.5 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]">
          {(
            [
              { id: "prompt", label: "AI Prompt", icon: Sparkles },
              { id: "github", label: "GitHub Repo", icon: GitBranch },
              { id: "palette", label: "Palette", icon: Palette },
              { id: "snippet", label: "Snippet", icon: Code2 },
              { id: "svg", label: "Paste SVG", icon: Plus },
              { id: "template", label: "UI Template", icon: LayoutTemplate },
              { id: "tools", label: "CLI / Tool", icon: Terminal },
              { id: "docs", label: "Docs / Legal", icon: FileText },
              { id: "dataset", label: "Mock Data", icon: Database },
              { id: "reference", label: "Ref URL", icon: Search },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setKind(t.id);
                  if (t.id === "dataset") setExt("json");
                  else if (t.id === "template") setExt("tsx");
                  else if (t.id === "snippet") setExt("css");
                }}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  kind === t.id ? "bg-[#7C3AED] text-white" : "text-[#4C4663] hover:bg-[#EDE9FE]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className={kind === "snippet" || kind === "dataset" || kind === "prompt" || kind === "github" || kind === "template" || kind === "tools" ? "col-span-2" : "col-span-3"}>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">Nama Aset</label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                kind === "prompt"
                  ? "Contoh: System Prompt UI Designer Minimalis"
                  : kind === "github"
                    ? "Contoh: Tauri v2 + React Starter"
                    : kind === "palette"
                      ? "Contoh: Vaulty Brand Palette"
                      : kind === "tools"
                        ? "Contoh: FFmpeg Compress MP4 1080p"
                        : "Nama aset..."
              }
              className="w-full rounded-xl border border-[#E9E4F5] px-3 py-2 text-sm"
            />
          </div>

          {kind === "snippet" && (
            <div>
              <label className="block text-xs font-semibold text-[#6B6580] mb-1">Bahasa</label>
              <select
                value={ext}
                onChange={(e) => setExt(e.target.value)}
                className="w-full rounded-xl border border-[#E9E4F5] px-2.5 py-2 text-sm font-mono"
              >
                <option value="css">CSS</option>
                <option value="ts">TypeScript</option>
                <option value="tsx">TSX</option>
                <option value="rs">Rust</option>
                <option value="glsl">GLSL Shader</option>
                <option value="wgsl">WGSL Shader</option>
                <option value="html">HTML</option>
                <option value="json">JSON</option>
                <option value="sql">SQL</option>
              </select>
            </div>
          )}

          {kind === "dataset" && (
            <div>
              <label className="block text-xs font-semibold text-[#6B6580] mb-1">Format</label>
              <select
                value={ext}
                onChange={(e) => setExt(e.target.value)}
                className="w-full rounded-xl border border-[#E9E4F5] px-2.5 py-2 text-sm font-mono"
              >
                <option value="json">JSON</option>
                <option value="csv">CSV</option>
                <option value="sql">SQL Seed</option>
              </select>
            </div>
          )}

          {(kind === "prompt" || kind === "github" || kind === "template" || kind === "tools") && (
            <div>
              <label className="block text-xs font-semibold text-[#6B6580] mb-1">
                {kind === "prompt"
                  ? "Target Model"
                  : kind === "github"
                    ? "Tech Stack"
                    : kind === "template"
                      ? "Framework"
                      : "Jenis Tool"}
              </label>
              <input
                type="text"
                value={extraTag}
                onChange={(e) => setExtraTag(e.target.value)}
                placeholder={
                  kind === "prompt"
                    ? "Gemini / Claude / Midjourney"
                    : kind === "github"
                      ? "Rust / React / Next.js"
                      : kind === "template"
                        ? "Tailwind / Figma"
                        : "CLI / REST API"
                }
                className="w-full rounded-xl border border-[#E9E4F5] px-2.5 py-2 text-sm"
              />
            </div>
          )}
        </div>

        {(kind === "github" || kind === "reference" || kind === "tools" || kind === "template") && (
          <div>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">
              {kind === "github" ? "URL Repository GitHub / GitLab" : "URL Sumber / Dokumentasi (Opsional)"}
            </label>
            <input
              type="url"
              required={kind === "github" || kind === "reference"}
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder={
                kind === "github"
                  ? "https://github.com/owner/repository"
                  : "https://..."
              }
              className="w-full rounded-xl border border-[#E9E4F5] px-3 py-2 text-sm font-mono"
            />
          </div>
        )}

        {kind === "palette" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#6B6580]">Swatches</span>
              <button
                type="button"
                onClick={() => setSwatches([...swatches, "#A78BFA"])}
                className="text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
              >
                + Tambah Warna
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {swatches.map((hex, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-1.5"
                >
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => {
                      const next = [...swatches];
                      next[i] = e.target.value.toUpperCase();
                      setSwatches(next);
                    }}
                    className="w-6 h-6 rounded border-0 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-[#1E1B4B]">{hex}</span>
                  {swatches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSwatches(swatches.filter((_, idx) => idx !== i))}
                      className="text-[#8A82A3] hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {needsTextArea && (
          <div>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">
              {kind === "prompt"
                ? "Isi Prompt (bisa pakai placeholder {{variabel}})"
                : kind === "svg"
                  ? "Paste Kode <svg>...</svg>"
                  : kind === "tools"
                    ? "Command CLI / Cheat Sheet"
                    : kind === "docs"
                      ? "Isi Template Dokumen / Proposal / README"
                      : kind === "dataset"
                        ? "Isi Sample JSON / CSV / SQL"
                        : "Isi Kode / Template"}
            </label>
            <textarea
              rows={6}
              required={kind !== "template" && kind !== "tools"}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                kind === "prompt"
                  ? "Kamu adalah senior designer. Buatkan konsep {{project}} bergaya {{style}}..."
                  : kind === "svg"
                    ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">...</svg>'
                    : kind === "tools"
                      ? "ffmpeg -i input.mp4 -vcodec libx264 -crf 24 output.mp4"
                      : "Paste konten di sini..."
              }
              className={`w-full rounded-xl border border-[#E9E4F5] p-3 text-xs focus:outline-none ${
                kind === "prompt" || kind === "docs"
                  ? "bg-[#FAF9FE] text-[#1E1B4B]"
                  : "bg-[#1E1B4B] text-[#EDE9FE] font-mono"
              }`}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">
              Tags (pisahkan koma)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="brand, purple, ui"
              className="w-full rounded-xl border border-[#E9E4F5] px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B6580] mb-1">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dipakai untuk proyek..."
              className="w-full rounded-xl border border-[#E9E4F5] px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={closeModal}
            className="px-4 py-2 rounded-xl border border-[#E9E4F5] text-xs font-semibold text-[#6B6580] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
          >
            Simpan ke Vaulty
          </button>
        </div>
      </form>
    </dialog>
  );
}

// -----------------------------------------------------------------------------
// 5. Settings Modal: Hybrid Watch Folders, AI Agent MCP Config & Storage Cache
// -----------------------------------------------------------------------------
export function SettingsModal() {
  const {
    activeModal,
    activeVault,
    closeModal,
    watchFolders,
    categoryTree,
    stats,
    refreshLibrary,
    notify,
  } = useVaultStore();
  const open = activeModal === "settings";
  const dialogRef = useModalDialog(open, closeModal);

  const [tab, setTab] = useState<"watch" | "mcp" | "storage">("mcp");
  const [mcpInfo, setMcpInfo] = useState<McpConfigInfo | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [watchCategory, setWatchCategory] = useState<string>("");
  const [autoSubcols, setAutoSubcols] = useState(true);

  useEffect(() => {
    if (open) {
      api
        .getMcpConfig()
        .then(setMcpInfo)
        .catch(() => {});
    }
  }, [open]);

  const handleAddWatchFolder = async () => {
    const folder = await pickFolder("Pilih Watch Folder eksternal (tidak menduplikasi file)");
    if (!folder) return;
    try {
      await api.addWatchFolder(folder, watchCategory || null, null, autoSubcols);
      await refreshLibrary();
      notify(`Watch Folder aktif: ${folder}`);
    } catch (err) {
      notify(`Gagal menambah Watch Folder: ${String(err)}`);
    }
  };

  const handleClearCache = async () => {
    try {
      const freed = await api.clearVaultCache();
      await refreshLibrary();
      notify(`Cache dibersihkan: ${formatBytes(freed)} ruang dikembalikan`);
    } catch (err) {
      notify(`Gagal membersihkan cache: ${String(err)}`);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="settings-title"
      className="vaulty-dialog w-[680px]"
    >
      <div className="px-5 py-3.5 border-b border-[#E9E4F5] bg-[#F8F7FC] flex items-center justify-between">
        <h1 id="settings-title" className="text-base font-bold text-[#1E1B4B]">
          Vaulty Settings
        </h1>
        <button type="button" onClick={closeModal} className="p-1 text-[#6B6580] cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-5 pt-3 flex gap-2 border-b border-[#E9E4F5] bg-white">
        {(
          [
            { id: "mcp", label: "AI Agent & MCP", icon: Cpu },
            { id: "watch", label: "Hybrid Watch Folders", icon: FolderPlus },
            { id: "storage", label: "Storage & Cache (Drive D)", icon: HardDrive },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                tab === t.id
                  ? "border-[#7C3AED] text-[#6D28D9]"
                  : "border-transparent text-[#6B6580] hover:text-[#1E1B4B]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="p-5 overflow-y-auto max-h-[65vh] vaulty-scroll space-y-4">
        {/* TAB: AI Agent & MCP */}
        {tab === "mcp" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8F7FC] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#1E1B4B]">
                    Built-in Vaulty MCP Server (`vaulty-mcp`)
                  </h2>
                  <p className="text-xs text-[#6B6580] mt-0.5">
                    Hubungkan Antigravity, Claude Desktop, Cursor, atau VS Code langsung ke
                    perpustakaan asetmu. SQLite WAL mendukung akses bersamaan secara aman.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!mcpInfo) return;
                    void navigator.clipboard.writeText(mcpInfo.config_json);
                    setCopiedMcp(true);
                    notify("Konfigurasi MCP JSON disalin!");
                    setTimeout(() => setCopiedMcp(false), 1600);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] shrink-0 cursor-pointer"
                >
                  {copiedMcp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy MCP JSON
                </button>
              </div>
              <pre className="mt-3 rounded-xl bg-[#1E1B4B] text-[#EDE9FE] p-3.5 text-[11px] font-mono overflow-x-auto">
                {mcpInfo?.config_json || "Loading MCP configuration..."}
              </pre>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A82A3] mb-2">
                9 MCP Tools Tersedia untuk AI Agent
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  ["search_assets", "Cari aset via FTS5, tag, koleksi, ekstensi, & warna HEX"],
                  ["list_categories_and_collections", "Lihat 10 kategori, koleksi & Project Packs"],
                  ["get_asset_detail", "Baca metadata & isi mentah SVG / snippet / palette"],
                  ["copy_asset_to_project", "Salin aset atau 1 Project Pack ke folder proyek"],
                  ["save_native_asset", "Simpan SVG/palette/snippet baru hasil AI ke Vaulty"],
                  ["create_collection & assign", "Buat koleksi baru & kelompokkan aset otomatis"],
                ].map(([tool, desc]) => (
                  <div key={tool} className="rounded-xl border border-[#E9E4F5] p-2.5 bg-white">
                    <div className="font-mono font-semibold text-[#6D28D9] text-[11px]">{tool}</div>
                    <div className="text-[11px] text-[#6B6580] mt-0.5">{desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: Hybrid Watch Folders */}
        {tab === "watch" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E9E4F5] bg-[#F8F7FC] p-4 space-y-3">
              <div className="text-xs text-[#4C4663]">
                <strong>Watch Folder</strong> mengindeks folder eksternal di tempat aslinya tanpa
                menyalin/menggandakan file. Setiap file baru otomatis masuk secara live.
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={watchCategory}
                  onChange={(e) => setWatchCategory(e.target.value)}
                  className="rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">Auto-deteksi kategori dari file</option>
                  {categoryTree.map(({ category }) => (
                    <option key={category.id} value={category.id}>
                      Kategori: {category.name}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#4C4663]">
                  <input
                    type="checkbox"
                    checked={autoSubcols}
                    onChange={(e) => setAutoSubcols(e.target.checked)}
                    className="accent-[#7C3AED]"
                  />
                  Subfolder → Sub-Koleksi otomatis
                </label>
                <button
                  type="button"
                  onClick={() => void handleAddWatchFolder()}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Tambah Watch Folder
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {watchFolders.length === 0 ? (
                <div className="text-center py-6 text-xs text-[#8A82A3]">
                  Belum ada Watch Folder terdaftar.
                </div>
              ) : (
                watchFolders.map((wf) => (
                  <div
                    key={wf.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E9E4F5] bg-white p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-semibold text-[#1E1B4B] truncate">
                        {wf.folder_path}
                      </div>
                      <div className="text-[11px] text-[#8A82A3] mt-0.5">
                        Kategori: {wf.default_category_id || "Auto"} · Auto sub-koleksi:{" "}
                        {wf.auto_subcollections ? "Ya" : "Tidak"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await api.rescanWatchFolder(wf.id);
                          await refreshLibrary();
                          notify(`Rescan selesai: ${res.imported.length} file baru`);
                        }}
                        title="Rescan sekarang"
                        className="p-1.5 rounded-lg border border-[#E9E4F5] hover:bg-[#EDE9FE] text-[#6D28D9] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.removeWatchFolder(wf.id, false);
                          await refreshLibrary();
                          notify("Watch Folder dilepas");
                        }}
                        title="Hapus Watch Folder"
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB: Storage & Cache */}
        {tab === "storage" && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-3.5">
                <div className="text-[11px] text-[#6B6580]">Managed Assets</div>
                <div className="text-lg font-bold text-[#1E1B4B] mt-0.5">
                  {formatBytes(stats?.managed_bytes ?? 0)}
                </div>
              </div>
              <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-3.5">
                <div className="text-[11px] text-[#6B6580]">Thumbnail & Waveform Cache</div>
                <div className="text-lg font-bold text-[#7C3AED] mt-0.5">
                  {formatBytes(stats?.cache_bytes ?? 0)}
                </div>
              </div>
              <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-3.5">
                <div className="text-[11px] text-[#6B6580]">Database SQLite</div>
                <div className="text-lg font-bold text-[#1E1B4B] mt-0.5">
                  {formatBytes(stats?.db_bytes ?? 0)}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E9E4F5] bg-[#FAF9FE] p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1E1B4B]">
                  Folder Aset Per Kategori (`assets/`)
                </div>
                <div className="text-[11px] text-[#6B6580] mt-0.5 truncate font-mono">
                  {activeVault ? `${activeVault.path}\\assets` : "assets/"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (activeVault) {
                    void openExternalPath(`${activeVault.path}\\assets`);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9] shrink-0 cursor-pointer"
              >
                Buka Folder
              </button>
            </div>

            <div className="rounded-xl border border-[#E9E4F5] bg-white p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#1E1B4B]">
                  Bersihkan Cache Thumbnail & Waveform
                </div>
                <div className="text-[11px] text-[#6B6580] mt-0.5">
                  Aman 100% — tidak pernah menghapus database (`vault.db`) maupun file aset asli.
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleClearCache()}
                className="px-3.5 py-2 rounded-xl border border-[#C4B5FD] bg-[#F8F7FC] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] shrink-0 cursor-pointer"
              >
                Clear Cache
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
