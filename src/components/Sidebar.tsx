import {
  AlertTriangle,
  Bookmark,
  Box,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Cpu,
  Database,
  Download,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Image as ImageIcon,
  Inbox,
  Layers,
  LayoutTemplate,
  Music,
  Package,
  Palette,
  Plus,
  Settings,
  Shapes,
  Sliders,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Type,
} from "lucide-react";
import { useState } from "react";
import { api, pickFolder } from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import type { Collection } from "../types/vault";
import { BrandLogo } from "./BrandLogo";

export function CategoryIcon({ id, className = "w-4 h-4" }: { id: string; className?: string }) {
  switch (id) {
    case "design":
      return <Shapes className={className} />;
    case "photo":
      return <ImageIcon className={className} />;
    case "audio":
      return <Music className={className} />;
    case "video":
      return <Film className={className} />;
    case "font":
      return <Type className={className} />;
    case "3d":
      return <Box className={className} />;
    case "palette":
      return <Palette className={className} />;
    case "snippet":
      return <Code2 className={className} />;
    case "preset":
      return <Sliders className={className} />;
    case "reference":
      return <Bookmark className={className} />;
    case "prompt":
      return <Sparkles className={className} />;
    case "github":
      return <GitBranch className={className} />;
    case "template":
      return <LayoutTemplate className={className} />;
    case "tools":
      return <Terminal className={className} />;
    case "docs":
      return <FileText className={className} />;
    case "dataset":
      return <Database className={className} />;
    default:
      return <Folder className={className} />;
  }
}

export function Sidebar() {
  const {
    activeVault,
    recentVaults,
    stats,
    categoryTree,
    projectPacks,
    smartCollections,
    activeView,
    activeCategoryId,
    activeCollectionId,
    activePackId,
    activeSmartCollectionId,
    expandedCategories,
    selectView,
    selectCategory,
    selectCollection,
    selectProjectPack,
    applySmartCollection,
    toggleCategoryExpanded,
    openVault,
    openModal,
    refreshLibrary,
    notify,
  } = useVaultStore();

  const [vaultMenuOpen, setVaultMenuOpen] = useState(false);

  const handleOpenOtherVault = async () => {
    setVaultMenuOpen(false);
    const picked = await pickFolder("Buka folder .vaulty");
    if (picked) await openVault(picked);
  };

  const handleExportPack = async (e: React.MouseEvent, packId: string, packName: string) => {
    e.stopPropagation();
    const dest = await pickFolder(`Export Project Pack "${packName}" ke folder...`);
    if (!dest) return;
    try {
      const files = await api.exportProjectPack(packId, dest);
      notify(`Export selesai: ${files.length} aset disalin ke ${dest}`);
    } catch (err) {
      notify(`Gagal export pack: ${String(err)}`);
    }
  };

  const handleDeleteCollection = async (e: React.MouseEvent, col: Collection) => {
    e.stopPropagation();
    try {
      await api.deleteCollection(col.id, false);
      await refreshLibrary();
      notify(`Koleksi "${col.name}" dihapus (file aset tetap aman)`);
    } catch (err) {
      notify(`Gagal hapus koleksi: ${String(err)}`);
    }
  };

  const renderCollectionNodes = (
    categoryId: string,
    allCols: Collection[],
    parentId: string | null,
    depth = 0
  ) => {
    const items = allCols.filter((c) => c.parent_id === parentId);
    if (items.length === 0) return null;

    return items.map((col) => {
      const isSelected = activeCollectionId === col.id;
      const children = allCols.filter((c) => c.parent_id === col.id);
      return (
        <div key={col.id}>
          <div
            onClick={() => selectCollection(categoryId, col.id)}
            style={{ paddingLeft: `${26 + depth * 14}px` }}
            className={`group flex items-center justify-between pr-2 py-1.5 rounded-lg text-[13px] cursor-pointer vaulty-transition ${
              isSelected
                ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                : "text-[#4C4663] hover:bg-[#F1EEFA] hover:text-[#1E1B4B]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: col.accent_color || "#7C3AED" }}
              />
              <span className="truncate">{col.name}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openModal("create-collection", categoryId, col.id);
                }}
                title="Tambah sub-koleksi"
                aria-label={`Tambah sub-koleksi di ${col.name}`}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[#DDD6FE] text-[#6D28D9]"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => void handleDeleteCollection(e, col)}
                title="Hapus koleksi"
                aria-label={`Hapus koleksi ${col.name}`}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-100 text-red-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              <span className="text-[11px] tabular-nums text-[#8A82A3] min-w-[16px] text-right">
                {col.asset_count}
              </span>
            </div>
          </div>
          {children.length > 0 && renderCollectionNodes(categoryId, allCols, col.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className="w-[264px] shrink-0 h-full bg-[#F8F7FC] border-r border-[#E9E4F5] flex flex-col">
      {/* Header & Multi-Vault Switcher */}
      <div className="px-3.5 pt-3.5 pb-2.5 border-b border-[#E9E4F5] relative">
        <div className="flex items-center justify-between">
          <BrandLogo size={26} />
          <button
            type="button"
            onClick={() => openModal("settings")}
            title="Settings, Watch Folders & AI MCP"
            aria-label="Settings"
            className="p-1.5 rounded-lg text-[#6B6580] hover:bg-[#ECE7FA] hover:text-[#1E1B4B] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setVaultMenuOpen((o) => !o)}
          className="mt-2.5 w-full flex items-center justify-between rounded-xl border border-[#E9E4F5] bg-white px-2.5 py-1.5 text-left hover:border-[#C4B5FD] cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1E1B4B] truncate">
              {activeVault?.name || "Vault"}
            </div>
            <div className="text-[10px] font-mono text-[#8A82A3] truncate">
              {activeVault?.path}
            </div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-[#6B6580] shrink-0 ml-1" />
        </button>

        {vaultMenuOpen && (
          <div className="absolute left-3.5 right-3.5 top-[92px] z-30 rounded-xl border border-[#E9E4F5] bg-white p-1.5 shadow-xl">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8A82A3]">
              Switch Vault
            </div>
            {recentVaults.map((v) => (
              <button
                key={v.path}
                type="button"
                onClick={() => {
                  setVaultMenuOpen(false);
                  void openVault(v.path);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                  v.path === activeVault?.path
                    ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                    : "text-[#1E1B4B] hover:bg-[#F8F7FC]"
                }`}
              >
                <div className="truncate">{v.name}</div>
                <div className="text-[10px] font-mono text-[#8A82A3] truncate">{v.path}</div>
              </button>
            ))}
            <div className="my-1 border-t border-[#E9E4F5]" />
            <button
              type="button"
              onClick={handleOpenOtherVault}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#7C3AED]" />
              Buka Folder Vault Lain...
            </button>
            <button
              type="button"
              onClick={() => {
                setVaultMenuOpen(false);
                useVaultStore.setState({ activeVault: null });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#7C3AED] hover:bg-[#F8F7FC] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Buat Vault Baru...
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Navigation Tree */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5 vaulty-scroll" aria-label="Vault navigation">
        {/* Library Smart Views */}
        <div className="space-y-0.5">
          {[
            { id: "all" as const, label: "All Assets", icon: Layers, count: stats?.total_assets ?? 0 },
            { id: "uncategorized" as const, label: "Uncategorized", icon: Inbox, count: stats?.uncategorized_count ?? 0 },
            { id: "favorites" as const, label: "Favorites", icon: Star, count: stats?.favorites_count ?? 0 },
            { id: "recent" as const, label: "Recently Used", icon: Clock, count: stats?.recent_count ?? 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id && !activeCategoryId && !activePackId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectView(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] cursor-pointer vaulty-transition ${
                  active
                    ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                    : "text-[#3F3A56] hover:bg-[#F1EEFA] hover:text-[#1E1B4B]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                <span className="text-[11px] tabular-nums text-[#8A82A3]">{item.count}</span>
              </button>
            );
          })}

          {(stats?.missing_count ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => selectView("missing")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] cursor-pointer ${
                activeView === "missing"
                  ? "bg-amber-100 text-amber-900 font-semibold"
                  : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4" />
                Missing Watch Files
              </span>
              <span className="text-[11px] tabular-nums">{stats?.missing_count}</span>
            </button>
          )}
        </div>

        {/* 10 Categories + Category-Scoped Collections */}
        <div>
          <div className="px-2.5 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Categories & Collections
            </span>
          </div>
          <div className="space-y-0.5">
            {categoryTree.map(({ category, collections }) => {
              const isCatSelected = activeCategoryId === category.id && !activeCollectionId;
              const expanded = !!expandedCategories[category.id];
              return (
                <div key={category.id}>
                  <div
                    className={`group flex items-center justify-between px-1.5 py-1.5 rounded-lg text-[13px] cursor-pointer vaulty-transition ${
                      isCatSelected
                        ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                        : "text-[#2E294E] hover:bg-[#F1EEFA]"
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleCategoryExpanded(category.id)}
                        aria-label={`Toggle ${category.name}`}
                        className="p-0.5 rounded hover:bg-[#E2DAF8] text-[#8A82A3]"
                      >
                        {expanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => selectCategory(category.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <CategoryIcon
                          id={category.id}
                          className={`w-4 h-4 shrink-0 ${
                            isCatSelected ? "text-[#7C3AED]" : "text-[#7C3AED]/80"
                          }`}
                        />
                        <span className="truncate">{category.name}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openModal("create-collection", category.id, null);
                        }}
                        title={`Buat koleksi baru di ${category.name}`}
                        aria-label={`Buat koleksi baru di ${category.name}`}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[#DDD6FE] text-[#6D28D9] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] tabular-nums text-[#8A82A3] min-w-[16px] text-right pr-1">
                        {category.asset_count}
                      </span>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-0.5 space-y-0.5">
                      {renderCollectionNodes(category.id, collections, null, 0)}
                      {collections.length === 0 && (
                        <button
                          type="button"
                          onClick={() => openModal("create-collection", category.id, null)}
                          className="w-full text-left pl-8 pr-2 py-1 text-[11px] text-[#958FA8] hover:text-[#7C3AED] cursor-pointer"
                        >
                          + Buat koleksi pertama...
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Cross-Category Project Packs */}
        <div>
          <div className="px-2.5 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Project Packs
            </span>
            <button
              type="button"
              onClick={() => openModal("create-pack")}
              title="Buat Project Pack lintas kategori"
              aria-label="Buat Project Pack"
              className="p-0.5 rounded hover:bg-[#EDE9FE] text-[#7C3AED] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-0.5">
            {projectPacks.map((pack) => {
              const active = activePackId === pack.id;
              return (
                <div
                  key={pack.id}
                  onClick={() => selectProjectPack(pack.id)}
                  className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] cursor-pointer vaulty-transition ${
                    active
                      ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                      : "text-[#3F3A56] hover:bg-[#F1EEFA]"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Package className="w-4 h-4 text-[#7C3AED] shrink-0" />
                    <span className="truncate">{pack.name}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => void handleExportPack(e, pack.id, pack.name)}
                      title="Export pack ke folder proyek"
                      aria-label={`Export ${pack.name}`}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[#DDD6FE] text-[#6D28D9]"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] tabular-nums text-[#8A82A3]">
                      {pack.asset_count}
                    </span>
                  </div>
                </div>
              );
            })}
            {projectPacks.length === 0 && (
              <button
                type="button"
                onClick={() => openModal("create-pack")}
                className="w-full text-left px-2.5 py-1.5 text-xs text-[#958FA8] hover:text-[#7C3AED] cursor-pointer"
              >
                + Gabungkan aset untuk 1 proyek...
              </button>
            )}
          </div>
        </div>

        {/* Smart Collections */}
        {smartCollections.length > 0 && (
          <div>
            <div className="px-2.5 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A82A3]">
              Smart Collections
            </div>
            <div className="space-y-0.5">
              {smartCollections.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => applySmartCollection(sc)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] cursor-pointer ${
                    activeSmartCollectionId === sc.id
                      ? "bg-[#EDE9FE] text-[#6D28D9] font-semibold"
                      : "text-[#3F3A56] hover:bg-[#F1EEFA]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span className="truncate">{sc.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Footer AI MCP & Watch Status */}
      <div className="px-3 py-2.5 border-t border-[#E9E4F5] bg-[#F4F1FB]/70 flex items-center justify-between text-[11px] text-[#6B6580]">
        <button
          type="button"
          onClick={() => openModal("settings")}
          className="inline-flex items-center gap-1.5 font-medium text-[#6D28D9] hover:underline cursor-pointer"
        >
          <Cpu className="w-3.5 h-3.5" />
          MCP AI Ready
        </button>
        <span className="tabular-nums">
          {stats?.active_watch_folders ?? 0} Watch Folder
        </span>
      </div>
    </aside>
  );
}
