import { FolderOpen, FolderPlus, HardDrive, Sparkles } from "lucide-react";
import { useState } from "react";
import { pickFolder } from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import { BrandLogo } from "./BrandLogo";

export function OnboardingView() {
  const { defaultVaultDir, recentVaults, createVault, openVault, loading } = useVaultStore();
  const [vaultName, setVaultName] = useState("My Creative Vault");
  const [parentDir, setParentDir] = useState(defaultVaultDir || "D:\\Vaulty");

  const handleBrowseParent = async () => {
    const picked = await pickFolder("Pilih lokasi penyimpanan Vault (disarankan Drive D)");
    if (picked) setParentDir(picked);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = vaultName
      .trim()
      .replace(/[<>:"/\\|?*]+/g, "_")
      .replace(/\s+/g, "_");
    if (!slug) return;
    const sep = parentDir.endsWith("\\") || parentDir.endsWith("/") ? "" : "\\";
    const fullPath = `${parentDir}${sep}${slug}.vaulty`;
    await createVault(fullPath, vaultName.trim());
  };

  const handleOpenExisting = async () => {
    const picked = await pickFolder("Pilih folder .vaulty yang sudah ada");
    if (picked) await openVault(picked);
  };

  return (
    <div className="h-full w-full bg-white flex flex-col items-center justify-center p-8 overflow-y-auto vaulty-scroll">
      <div className="w-full max-w-[540px] rounded-2xl border border-[#E9E4F5] bg-[#FDFCFE] p-8 shadow-[0_20px_60px_-20px_rgba(124,58,237,0.14)]">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-16 h-16 rounded-2xl bg-[#F8F7FC] border border-[#E9E4F5] flex items-center justify-center mb-4 shadow-xs">
            <BrandLogo size={42} showWordmark={false} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E1B4B]">
            Selamat datang di Vaulty
          </h1>
          <p className="text-sm text-[#6B6580] mt-1.5 max-w-md leading-relaxed">
            Perpustakaan aset kreatif local-first bertenaga Rust untuk desain, logo, audio, foto,
            video, font, 3D, palet warna, hingga code snippet.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6580] mb-1.5">
              Nama Vault Baru
            </label>
            <input
              type="text"
              value={vaultName}
              onChange={(e) => setVaultName(e.target.value)}
              placeholder="Contoh: Creative Library"
              className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2.5 text-sm text-[#1E1B4B] placeholder:text-[#958FA8] focus:border-[#7C3AED] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6580] mb-1.5">
              Lokasi Penyimpanan (Default Drive D)
            </label>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2.5 text-sm text-[#1E1B4B]">
                <HardDrive className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <input
                  type="text"
                  value={parentDir}
                  onChange={(e) => setParentDir(e.target.value)}
                  className="w-full bg-transparent text-sm font-mono text-[#1E1B4B] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleBrowseParent}
                className="px-3.5 py-2.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-xs font-semibold text-[#1E1B4B] hover:bg-[#F1EEFA] cursor-pointer"
              >
                Pilih Folder
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer vaulty-transition"
            >
              <FolderPlus className="w-4 h-4" />
              {loading ? "Menyiapkan..." : "Buat Vault Baru"}
            </button>
            <button
              type="button"
              onClick={handleOpenExisting}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E9E4F5] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E1B4B] hover:bg-[#F8F7FC] cursor-pointer vaulty-transition"
            >
              <FolderOpen className="w-4 h-4 text-[#7C3AED]" />
              Buka Vault
            </button>
          </div>
        </form>

        {recentVaults.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[#E9E4F5]">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#6B6580] mb-2.5">
              Vault Terakhir Dibuka
            </div>
            <div className="space-y-1.5">
              {recentVaults.map((v) => (
                <button
                  key={v.path}
                  type="button"
                  onClick={() => void openVault(v.path)}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-left hover:border-[#A78BFA] hover:bg-[#F8F7FC] cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[#1E1B4B]">{v.name}</span>
                  <span className="text-xs font-mono text-[#6B6580] truncate max-w-[240px]">
                    {v.path}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#6B6580]">
          <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
          <span>100% Local-First · Hybrid Watch Folder · Siap MCP AI Agent</span>
        </div>
      </div>
    </div>
  );
}
