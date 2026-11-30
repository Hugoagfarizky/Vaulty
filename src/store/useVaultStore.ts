import { create } from "zustand";
import { api } from "../lib/api";
import type {
  Asset,
  AssetQuery,
  CategoryTreeNode,
  ProjectPack,
  PreviewBg,
  SmartCollection,
  SmartView,
  VaultInfo,
  VaultStats,
  ViewMode,
  WatchFolder,
} from "../types/vault";

export type ActiveModal =
  | null
  | "command-palette"
  | "create-native"
  | "settings"
  | "create-collection"
  | "create-pack"
  | "save-smart-collection";

interface VaultStore {
  bootstrapped: boolean;
  loading: boolean;
  activeVault: VaultInfo | null;
  recentVaults: VaultInfo[];
  defaultVaultDir: string;
  stats: VaultStats | null;

  categoryTree: CategoryTreeNode[];
  projectPacks: ProjectPack[];
  smartCollections: SmartCollection[];
  watchFolders: WatchFolder[];
  tags: [string, number][];

  // Navigation
  activeView: SmartView | null;
  activeCategoryId: string | null;
  activeCollectionId: string | null;
  activePackId: string | null;
  activeSmartCollectionId: string | null;

  // Query filters
  search: string;
  colorHex: string | null;
  filterExt: string | null;
  filterTag: string | null;
  minRating: number;
  sortBy: NonNullable<AssetQuery["sort_by"]>;
  sortDir: NonNullable<AssetQuery["sort_dir"]>;

  // Assets & Selection
  assets: Asset[];
  totalAssets: number;
  selectedIds: string[];
  quickLookAssetId: string | null;

  // View preferences
  viewMode: ViewMode;
  previewBg: PreviewBg;
  cardSize: number;
  fontSampleText: string;
  inspectorOpen: boolean;
  expandedCategories: Record<string, boolean>;

  // Modals & Toast/Status
  activeModal: ActiveModal;
  modalCategoryId: string | null;
  modalParentCollectionId: string | null;
  toastMessage: string | null;

  // Actions
  bootstrap: () => Promise<void>;
  createVault: (path: string, name: string) => Promise<void>;
  openVault: (path: string) => Promise<void>;
  refreshLibrary: () => Promise<void>;
  refreshAssets: () => Promise<void>;

  selectView: (view: SmartView) => void;
  selectCategory: (categoryId: string) => void;
  selectCollection: (categoryId: string, collectionId: string) => void;
  selectProjectPack: (packId: string) => void;
  applySmartCollection: (sc: SmartCollection) => void;
  toggleCategoryExpanded: (categoryId: string) => void;

  setSearch: (q: string) => void;
  setColorHex: (hex: string | null) => void;
  setFilterExt: (ext: string | null) => void;
  setFilterTag: (tag: string | null) => void;
  setMinRating: (rating: number) => void;
  setSort: (sortBy: NonNullable<AssetQuery["sort_by"]>, sortDir?: NonNullable<AssetQuery["sort_dir"]>) => void;
  clearFilters: () => void;

  setViewMode: (mode: ViewMode) => void;
  setPreviewBg: (bg: PreviewBg) => void;
  setCardSize: (size: number) => void;
  setFontSampleText: (text: string) => void;
  setInspectorOpen: (open: boolean) => void;

  selectAsset: (id: string, multi?: boolean, range?: boolean) => void;
  clearSelection: () => void;
  setQuickLookAssetId: (id: string | null) => void;

  openModal: (modal: ActiveModal, categoryId?: string | null, parentColId?: string | null) => void;
  closeModal: () => void;
  notify: (message: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useVaultStore = create<VaultStore>((set, get) => ({
  bootstrapped: false,
  loading: false,
  activeVault: null,
  recentVaults: [],
  defaultVaultDir: "D:\\Vaulty",
  stats: null,

  categoryTree: [],
  projectPacks: [],
  smartCollections: [],
  watchFolders: [],
  tags: [],

  activeView: "all",
  activeCategoryId: null,
  activeCollectionId: null,
  activePackId: null,
  activeSmartCollectionId: null,

  search: "",
  colorHex: null,
  filterExt: null,
  filterTag: null,
  minRating: 0,
  sortBy: "created_at",
  sortDir: "desc",

  assets: [],
  totalAssets: 0,
  selectedIds: [],
  quickLookAssetId: null,

  viewMode: "uniform",
  previewBg: "white",
  cardSize: 210,
  fontSampleText: "The quick purple vault jumps over 123 assets",
  inspectorOpen: true,
  expandedCategories: { design: true, photo: true, audio: true },

  activeModal: null,
  modalCategoryId: null,
  modalParentCollectionId: null,
  toastMessage: null,

  bootstrap: async () => {
    set({ loading: true });
    try {
      const info = await api.getBootstrap();
      set({
        activeVault: info.active_vault,
        recentVaults: info.config.recent_vaults,
        defaultVaultDir: info.default_vault_dir,
        bootstrapped: true,
        loading: false,
      });
      if (info.active_vault) {
        await get().refreshLibrary();
      }
    } catch (err) {
      set({ bootstrapped: true, loading: false });
      get().notify(`Bootstrap error: ${String(err)}`);
    }
  },

  createVault: async (path, name) => {
    set({ loading: true });
    try {
      const info = await api.createVault(path, name);
      const boot = await api.getBootstrap();
      set({
        activeVault: info,
        recentVaults: boot.config.recent_vaults,
        activeView: "all",
        activeCategoryId: null,
        activeCollectionId: null,
        activePackId: null,
        selectedIds: [],
        loading: false,
      });
      await get().refreshLibrary();
      get().notify(`Vault "${info.name}" siap digunakan`);
    } catch (err) {
      set({ loading: false });
      get().notify(`Gagal membuat vault: ${String(err)}`);
    }
  },

  openVault: async (path) => {
    set({ loading: true });
    try {
      const info = await api.openVault(path);
      const boot = await api.getBootstrap();
      set({
        activeVault: info,
        recentVaults: boot.config.recent_vaults,
        activeView: "all",
        activeCategoryId: null,
        activeCollectionId: null,
        activePackId: null,
        selectedIds: [],
        loading: false,
      });
      await get().refreshLibrary();
      get().notify(`Membuka vault "${info.name}"`);
    } catch (err) {
      set({ loading: false });
      get().notify(`Gagal membuka vault: ${String(err)}`);
    }
  },

  refreshLibrary: async () => {
    if (!get().activeVault) return;
    try {
      const [tree, packs, smart, watches, stats, tags] = await Promise.all([
        api.listCategoryTree(),
        api.listProjectPacks(),
        api.listSmartCollections(),
        api.listWatchFolders(),
        api.getVaultStats(),
        api.listTags(),
      ]);
      set({
        categoryTree: tree,
        projectPacks: packs,
        smartCollections: smart,
        watchFolders: watches,
        stats,
        tags,
      });
      await get().refreshAssets();
    } catch (err) {
      get().notify(`Gagal memuat library: ${String(err)}`);
    }
  },

  refreshAssets: async () => {
    const s = get();
    if (!s.activeVault) return;
    const query: AssetQuery = {
      view: s.activeView ?? undefined,
      category_id: s.activeCategoryId ?? undefined,
      collection_id: s.activeCollectionId ?? undefined,
      project_pack_id: s.activePackId ?? undefined,
      search: s.search || undefined,
      color_hex: s.colorHex || undefined,
      ext: s.filterExt || undefined,
      tag: s.filterTag || undefined,
      min_rating: s.minRating > 0 ? s.minRating : undefined,
      sort_by: s.sortBy,
      sort_dir: s.sortDir,
      limit: 1500,
    };
    try {
      const res = await api.queryAssets(query);
      const validIds = new Set(res.assets.map((a) => a.id));
      set({
        assets: res.assets,
        totalAssets: res.total,
        selectedIds: s.selectedIds.filter((id) => validIds.has(id)),
      });
    } catch (err) {
      get().notify(`Query error: ${String(err)}`);
    }
  },

  selectView: (view) => {
    set({
      activeView: view,
      activeCategoryId: null,
      activeCollectionId: null,
      activePackId: null,
      activeSmartCollectionId: null,
      selectedIds: [],
    });
    void get().refreshAssets();
  },

  selectCategory: (categoryId) => {
    set((st) => ({
      activeView: null,
      activeCategoryId: categoryId,
      activeCollectionId: null,
      activePackId: null,
      activeSmartCollectionId: null,
      selectedIds: [],
      expandedCategories: { ...st.expandedCategories, [categoryId]: true },
    }));
    void get().refreshAssets();
  },

  selectCollection: (categoryId, collectionId) => {
    const node = get().categoryTree.find((n) => n.category.id === categoryId);
    const col = node?.collections.find((c) => c.id === collectionId);
    const nextViewMode =
      col?.default_view_mode === "masonry" || col?.default_view_mode === "list"
        ? col.default_view_mode
        : "uniform";
    set((st) => ({
      activeView: null,
      activeCategoryId: categoryId,
      activeCollectionId: collectionId,
      activePackId: null,
      activeSmartCollectionId: null,
      selectedIds: [],
      viewMode: nextViewMode,
      expandedCategories: { ...st.expandedCategories, [categoryId]: true },
    }));
    void get().refreshAssets();
  },

  selectProjectPack: (packId) => {
    set({
      activeView: null,
      activeCategoryId: null,
      activeCollectionId: null,
      activePackId: packId,
      activeSmartCollectionId: null,
      selectedIds: [],
    });
    void get().refreshAssets();
  },

  applySmartCollection: (sc) => {
    try {
      const rules = JSON.parse(sc.rules_json) as AssetQuery;
      set({
        activeView: (rules.view as SmartView) ?? null,
        activeCategoryId: rules.category_id ?? null,
        activeCollectionId: rules.collection_id ?? null,
        activePackId: null,
        activeSmartCollectionId: sc.id,
        search: rules.search ?? "",
        colorHex: rules.color_hex ?? null,
        filterExt: rules.ext ?? null,
        filterTag: rules.tag ?? null,
        minRating: rules.min_rating ?? 0,
        selectedIds: [],
      });
      void get().refreshAssets();
    } catch {
      get().notify("Aturan Smart Collection tidak valid");
    }
  },

  toggleCategoryExpanded: (categoryId) =>
    set((st) => ({
      expandedCategories: {
        ...st.expandedCategories,
        [categoryId]: !st.expandedCategories[categoryId],
      },
    })),

  setSearch: (q) => {
    set({ search: q });
    void get().refreshAssets();
  },
  setColorHex: (hex) => {
    set({ colorHex: hex });
    void get().refreshAssets();
  },
  setFilterExt: (ext) => {
    set({ filterExt: ext });
    void get().refreshAssets();
  },
  setFilterTag: (tag) => {
    set({ filterTag: tag });
    void get().refreshAssets();
  },
  setMinRating: (rating) => {
    set({ minRating: rating });
    void get().refreshAssets();
  },
  setSort: (sortBy, sortDir) => {
    set((st) => ({
      sortBy,
      sortDir: sortDir ?? (st.sortBy === sortBy && st.sortDir === "desc" ? "asc" : "desc"),
    }));
    void get().refreshAssets();
  },
  clearFilters: () => {
    set({
      search: "",
      colorHex: null,
      filterExt: null,
      filterTag: null,
      minRating: 0,
      activeSmartCollectionId: null,
    });
    void get().refreshAssets();
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setPreviewBg: (previewBg) => set({ previewBg }),
  setCardSize: (cardSize) => set({ cardSize }),
  setFontSampleText: (fontSampleText) => set({ fontSampleText }),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),

  selectAsset: (id, multi = false, range = false) => {
    const s = get();
    if (range && s.selectedIds.length > 0) {
      const last = s.selectedIds[s.selectedIds.length - 1];
      const idxA = s.assets.findIndex((a) => a.id === last);
      const idxB = s.assets.findIndex((a) => a.id === id);
      if (idxA >= 0 && idxB >= 0) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        const slice = s.assets.slice(start, end + 1).map((a) => a.id);
        set({ selectedIds: Array.from(new Set([...s.selectedIds, ...slice])) });
        return;
      }
    }
    if (multi) {
      const exists = s.selectedIds.includes(id);
      set({
        selectedIds: exists ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
      });
    } else {
      set({ selectedIds: [id] });
    }
  },

  clearSelection: () => set({ selectedIds: [] }),
  setQuickLookAssetId: (quickLookAssetId) => set({ quickLookAssetId }),

  openModal: (activeModal, categoryId = null, parentColId = null) =>
    set({ activeModal, modalCategoryId: categoryId, modalParentCollectionId: parentColId }),
  closeModal: () =>
    set({ activeModal: null, modalCategoryId: null, modalParentCollectionId: null }),

  notify: (message) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage: message });
    toastTimer = setTimeout(() => set({ toastMessage: null }), 3200);
  },
}));
