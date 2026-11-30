import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef } from "react";
import type {
  Asset,
  AssetQuery,
  AssetQueryResult,
  BootstrapInfo,
  CategoryTreeNode,
  Collection,
  ImportSummary,
  McpConfigInfo,
  NativeAssetInput,
  ProjectPack,
  SmartCollection,
  UpdateAssetInput,
  VaultInfo,
  VaultStats,
  WatchFolder,
} from "../types/vault";

export const api = {
  getBootstrap: () => invoke<BootstrapInfo>("get_bootstrap"),
  createVault: (path: string, name: string) => invoke<VaultInfo>("create_vault", { path, name }),
  openVault: (path: string) => invoke<VaultInfo>("open_vault", { path }),
  getVaultStats: () => invoke<VaultStats>("get_vault_stats"),
  clearVaultCache: () => invoke<number>("clear_vault_cache"),

  listCategoryTree: () => invoke<CategoryTreeNode[]>("list_category_tree"),
  createCollection: (args: {
    category_id: string;
    parent_id?: string | null;
    name: string;
    description?: string;
    accent_color?: string;
    icon?: string;
    default_view_mode?: string;
  }) => invoke<Collection>("create_collection", { args }),
  updateCollection: (args: {
    id: string;
    name?: string;
    description?: string;
    accent_color?: string;
    icon?: string;
    default_view_mode?: string;
  }) => invoke<Collection>("update_collection", { args }),
  deleteCollection: (id: string, deleteAssets = false) =>
    invoke<void>("delete_collection", { id, deleteAssets }),

  listProjectPacks: () => invoke<ProjectPack[]>("list_project_packs"),
  createProjectPack: (name: string, description?: string, accentColor?: string) =>
    invoke<ProjectPack>("create_project_pack", { name, description, accentColor }),
  deleteProjectPack: (id: string) => invoke<void>("delete_project_pack", { id }),

  assignAssetsToCollection: (assetIds: string[], collectionId: string) =>
    invoke<void>("assign_assets_to_collection", { assetIds, collectionId }),
  removeAssetsFromCollection: (assetIds: string[], collectionId: string) =>
    invoke<void>("remove_assets_from_collection", { assetIds, collectionId }),
  assignAssetsToPack: (assetIds: string[], packId: string) =>
    invoke<void>("assign_assets_to_pack", { assetIds, packId }),
  removeAssetsFromPack: (assetIds: string[], packId: string) =>
    invoke<void>("remove_assets_from_pack", { assetIds, packId }),
  exportProjectPack: (packId: string, destinationDir: string) =>
    invoke<string[]>("export_project_pack", { packId, destinationDir }),

  queryAssets: (query: AssetQuery) => invoke<AssetQueryResult>("query_assets", { query }),
  importFiles: (
    paths: string[],
    copyToManaged: boolean,
    overrideCategory?: string | null,
    targetCollectionId?: string | null
  ) =>
    invoke<ImportSummary>("import_files", {
      paths,
      copyToManaged,
      overrideCategory: overrideCategory ?? null,
      targetCollectionId: targetCollectionId ?? null,
    }),
  importFolderAsCollection: (
    folderPath: string,
    copyToManaged: boolean,
    categoryId: string,
    parentCollectionId?: string | null,
    autoSubcollections = true
  ) =>
    invoke<ImportSummary>("import_folder_as_collection", {
      folderPath,
      copyToManaged,
      categoryId,
      parentCollectionId: parentCollectionId ?? null,
      autoSubcollections,
    }),
  createNativeAsset: (input: NativeAssetInput) => invoke<Asset>("create_native_asset", { input }),
  updateAssetMetadata: (id: string, input: UpdateAssetInput) =>
    invoke<Asset>("update_asset_metadata", { id, input }),
  bulkUpdateAssets: (args: {
    assetIds: string[];
    addTags?: string[];
    rating?: number;
    isFavorite?: boolean;
    collectionId?: string;
  }) => invoke<number>("bulk_update_assets", args),
  setAssetCustomCover: (assetId: string, coverPath: string) =>
    invoke<Asset>("set_asset_custom_cover", { assetId, coverPath }),
  deleteAssets: (assetIds: string[], deleteManagedFiles = true) =>
    invoke<number>("delete_assets", { assetIds, deleteManagedFiles }),
  readAssetText: (assetId: string) => invoke<string>("read_asset_text", { assetId }),
  readAssetWaveform: (assetId: string) => invoke<number[]>("read_asset_waveform", { assetId }),
  recordAssetUsage: (assetId: string) => invoke<void>("record_asset_usage", { assetId }),
  copyAssetToProject: (assetId: string, targetDir: string) =>
    invoke<string>("copy_asset_to_project", { assetId, targetDir }),
  listTags: () => invoke<[string, number][]>("list_tags"),
  revealInExplorer: (path: string) => invoke<void>("reveal_in_explorer", { path }),

  listWatchFolders: () => invoke<WatchFolder[]>("list_watch_folders"),
  addWatchFolder: (
    folderPath: string,
    defaultCategoryId?: string | null,
    defaultCollectionId?: string | null,
    autoSubcollections = true
  ) =>
    invoke<WatchFolder>("add_watch_folder", {
      folderPath,
      defaultCategoryId: defaultCategoryId ?? null,
      defaultCollectionId: defaultCollectionId ?? null,
      autoSubcollections,
    }),
  removeWatchFolder: (id: string, removeIndexedAssets = false) =>
    invoke<void>("remove_watch_folder", { id, removeIndexedAssets }),
  rescanWatchFolder: (id: string) => invoke<ImportSummary>("rescan_watch_folder", { id }),

  listSmartCollections: () => invoke<SmartCollection[]>("list_smart_collections"),
  saveSmartCollection: (name: string, rulesJson: string, icon?: string) =>
    invoke<SmartCollection>("save_smart_collection", { name, rulesJson, icon }),
  deleteSmartCollection: (id: string) => invoke<void>("delete_smart_collection", { id }),

  getMcpConfig: () => invoke<McpConfigInfo>("get_mcp_config"),
};

export function toAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  try {
    return convertFileSrc(path);
  } catch {
    return path;
  }
}

export async function startNativeDragOut(paths: string[], iconPath?: string | null) {
  try {
    await invoke("start_native_drag", {
      paths,
      iconPath: iconPath ?? null,
    });
  } catch {
    // Graceful fallback if OS drag is unavailable
  }
}

export async function pickFiles(multiple = true): Promise<string[]> {
  const selected = await openDialog({ multiple, directory: false });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function pickFolder(title = "Select Folder"): Promise<string | null> {
  const selected = await openDialog({ multiple: false, directory: true, title });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function openExternalPath(path: string) {
  await openPath(path);
}

export async function openExternalUrl(url: string) {
  await openUrl(url);
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (!ms || ms <= 0) return "0:00";
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function parseMetadata(jsonStr: string): Record<string, unknown> {
  try {
    return JSON.parse(jsonStr || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Native <dialog> modal hook implementing modern-web-guidance/dialog:
 * - Calls showModal() via ref
 * - Resets returnValue on close to avoid stale values
 * - Installs pointer-rect light-dismiss fallback only when `closedBy` is unsupported
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    // Light-dismiss fallback only where native `closedBy` is missing
    let cleanupFallback: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e) && dialog.open) {
          dialog.close();
        }
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  return dialogRef;
}
