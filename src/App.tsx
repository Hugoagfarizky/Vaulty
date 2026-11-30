import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useState } from "react";
import { AssetCanvas } from "./components/AssetCanvas";
import { InspectorPanel } from "./components/InspectorPanel";
import {
  CommandPaletteModal,
  CreateCollectionModal,
  CreateNativeAssetModal,
  CreateProjectPackModal,
  SaveSmartCollectionModal,
  SettingsModal,
} from "./components/Modals";
import { OnboardingView } from "./components/OnboardingView";
import { QuickLookModal } from "./components/QuickLookModal";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { api } from "./lib/api";
import { useVaultStore } from "./store/useVaultStore";

export default function App() {
  const {
    bootstrapped,
    activeVault,
    assets,
    selectedIds,
    quickLookAssetId,
    activeModal,
    toastMessage,
    bootstrap,
    refreshLibrary,
    setQuickLookAssetId,
    openModal,
    notify,
  } = useVaultStore();

  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Bootstrap active vault on startup
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Listen to backend live Watch Folder / library updates
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("vaulty://library-updated", () => {
      void refreshLibrary();
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [refreshLibrary]);

  // Native OS Drag & Drop files/folders into Vaulty window
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    try {
      getCurrentWebview()
        .onDragDropEvent(async (event) => {
          const payload = event.payload;
          if (payload.type === "enter" || payload.type === "over") {
            setIsDraggingOver(true);
          } else if (payload.type === "leave") {
            setIsDraggingOver(false);
          } else if (payload.type === "drop") {
            setIsDraggingOver(false);
            const state = useVaultStore.getState();
            if (!state.activeVault || payload.paths.length === 0) return;
            try {
              const res = await api.importFiles(
                payload.paths,
                true,
                state.activeCategoryId,
                state.activeCollectionId
              );
              await state.refreshLibrary();
              notify(
                `Drop berhasil: ${res.imported.length} aset diimport${
                  res.duplicates.length ? ` (${res.duplicates.length} duplikat)` : ""
                }`
              );
            } catch (err) {
              notify(`Drop gagal: ${String(err)}`);
            }
          }
        })
        .then((fn) => {
          unlisten = fn;
        })
        .catch(() => {});
    } catch {
      // Running in non-Tauri preview
    }
    return () => {
      unlisten?.();
    };
  }, [notify]);

  // Global keyboard shortcuts (Ctrl+K, Space Quick Look, F favorite, 1-5 rating)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openModal("command-palette");
        return;
      }

      if (typing || activeModal) return;

      if (e.code === "Space" && selectedIds.length > 0) {
        e.preventDefault();
        if (quickLookAssetId) {
          setQuickLookAssetId(null);
        } else {
          setQuickLookAssetId(selectedIds[0]);
        }
        return;
      }

      if (selectedIds.length === 1 && !quickLookAssetId) {
        const current = assets.find((a) => a.id === selectedIds[0]);
        if (!current) return;
        if (e.key.toLowerCase() === "f") {
          e.preventDefault();
          void api
            .updateAssetMetadata(current.id, { is_favorite: !current.is_favorite })
            .then(() => refreshLibrary());
        } else if (["1", "2", "3", "4", "5"].includes(e.key)) {
          e.preventDefault();
          void api
            .updateAssetMetadata(current.id, { rating: Number(e.key) })
            .then(() => refreshLibrary());
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeModal, assets, openModal, quickLookAssetId, refreshLibrary, selectedIds, setQuickLookAssetId]);

  if (!bootstrapped) {
    return (
      <div className="h-full w-full bg-white flex items-center justify-center text-sm text-[#6B6580]">
        Memuat Vaulty...
      </div>
    );
  }

  if (!activeVault) {
    return (
      <>
        <OnboardingView />
        <p role="status" className="sr-only">
          {toastMessage || ""}
        </p>
      </>
    );
  }

  return (
    <div className="h-full w-full flex overflow-hidden bg-white relative">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        <TopBar />
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <AssetCanvas />
          <InspectorPanel />
        </div>
      </div>

      {/* Drag-and-drop overlay indicator */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-[#7C3AED] bg-[#EDE9FE]/70 backdrop-blur-[2px] flex items-center justify-center">
          <div className="rounded-2xl bg-white px-6 py-4 shadow-xl border border-[#DDD6FE] text-center">
            <div className="text-sm font-bold text-[#6D28D9]">Lepaskan file ke Vaulty</div>
            <div className="text-xs text-[#6B6580] mt-0.5">
              Otomatis dideduplikasi dengan BLAKE3 & diekstrak metadata-nya
            </div>
          </div>
        </div>
      )}

      {/* Native <dialog> Modals */}
      <QuickLookModal />
      <CommandPaletteModal />
      <CreateCollectionModal />
      <CreateProjectPackModal />
      <SaveSmartCollectionModal />
      <CreateNativeAssetModal />
      <SettingsModal />

      {/* Accessible Status Live Region + Minimalist Purple/White Toast */}
      <p role="status" className="sr-only">
        {toastMessage || ""}
      </p>
      {toastMessage && (
        <div className="fixed bottom-11 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#1E1B4B] text-white px-4 py-2 text-xs font-medium shadow-lg border border-[#7C3AED]/40">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
