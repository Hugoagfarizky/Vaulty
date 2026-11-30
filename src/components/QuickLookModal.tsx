import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FolderOpen,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import {
  api,
  formatBytes,
  formatDuration,
  openExternalPath,
  openExternalUrl,
  parseMetadata,
  toAssetUrl,
  useModalDialog,
} from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import type { Asset } from "../types/vault";

function ThreeViewer({ fileUrl, ext }: { fileUrl: string; ext: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setError(null);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F8F7FC");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 1.2, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 1.8);
    dir.position.set(4, 6, 5);
    scene.add(dir);

    const grid = new THREE.GridHelper(6, 12, 0x7c3aed, 0xe9e4f5);
    grid.position.y = -0.8;
    scene.add(grid);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const fitObject = (obj: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxAxis = Math.max(size.x, size.y, size.z) || 1;
      const scale = 1.8 / maxAxis;
      obj.scale.setScalar(scale);
      obj.position.sub(center.multiplyScalar(scale));
      pivot.add(obj);
    };

    if (ext === "glb" || ext === "gltf") {
      new GLTFLoader().load(
        fileUrl,
        (gltf) => fitObject(gltf.scene),
        undefined,
        () => setError("Tidak dapat merender model GLB/GLTF ini di WebGL.")
      );
    } else if (ext === "obj") {
      new OBJLoader().load(
        fileUrl,
        (obj) => {
          obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({
                color: 0x7c3aed,
                roughness: 0.4,
                metalness: 0.15,
              });
            }
          });
          fitObject(obj);
        },
        undefined,
        () => setError("Tidak dapat merender model OBJ ini di WebGL.")
      );
    } else {
      setError(`Format .${ext.toUpperCase()} menggunakan viewer eksternal (klik Buka App).`);
    }

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      pivot.rotation.y += 0.008;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.dispose();
    };
  }, [fileUrl, ext]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[360px] text-center p-6">
        <p className="text-sm font-medium text-[#6B6580]">{error}</p>
      </div>
    );
  }
  return <div ref={mountRef} className="w-full h-[420px] rounded-xl overflow-hidden" />;
}

export function QuickLookModal() {
  const {
    assets,
    quickLookAssetId,
    setQuickLookAssetId,
    previewBg,
    setPreviewBg,
    fontSampleText,
    setFontSampleText,
    notify,
  } = useVaultStore();

  const open = Boolean(quickLookAssetId);
  const dialogRef = useModalDialog(open, () => setQuickLookAssetId(null));

  const currentIndex = assets.findIndex((a) => a.id === quickLookAssetId);
  const asset: Asset | null = currentIndex >= 0 ? assets[currentIndex] : null;

  const [textContent, setTextContent] = useState<string | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);

  useEffect(() => {
    if (!asset) return;
    setTextContent(null);
    if (
      asset.ext === "svg" ||
      asset.category_id === "snippet" ||
      asset.category_id === "prompt" ||
      asset.category_id === "github" ||
      asset.category_id === "tools" ||
      asset.category_id === "docs" ||
      asset.category_id === "dataset" ||
      asset.category_id === "template" ||
      asset.ext === "md" ||
      asset.ext === "txt"
    ) {
      api
        .readAssetText(asset.id)
        .then(setTextContent)
        .catch(() => setTextContent(null));
    }
    if (asset.category_id === "audio") {
      api
        .readAssetWaveform(asset.id)
        .then(setWaveform)
        .catch(() => setWaveform([]));
    }
  }, [asset?.id]);

  // Arrow navigation while Quick Look is open
  useEffect(() => {
    if (!open || currentIndex < 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && currentIndex < assets.length - 1) {
        e.preventDefault();
        setQuickLookAssetId(assets[currentIndex + 1].id);
      } else if (e.key === "ArrowLeft" && currentIndex > 0) {
        e.preventDefault();
        setQuickLookAssetId(assets[currentIndex - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, currentIndex, assets, setQuickLookAssetId]);

  const fileUrl = asset ? toAssetUrl(asset.resolved_path) : null;
  const thumbUrl = asset ? toAssetUrl(asset.resolved_custom_cover_path || asset.resolved_thumb_path) : null;
  const meta = asset ? parseMetadata(asset.metadata_json) : {};
  const bgClass =
    previewBg === "dark"
      ? "bg-preview-dark"
      : previewBg === "checker"
        ? "bg-preview-checker"
        : "bg-preview-white";

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="quicklook-title"
      className="vaulty-dialog w-[860px]"
    >
      {asset && (
        <>
          <div className="px-5 py-3.5 border-b border-[#E9E4F5] bg-[#F8F7FC] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 id="quicklook-title" className="text-sm font-bold text-[#1E1B4B] truncate">
                {asset.name}.{asset.ext}
              </h1>
              <div className="text-[11px] text-[#6B6580] flex items-center gap-2 mt-0.5">
                <span>{formatBytes(asset.file_size)}</span>
                {asset.width && asset.height && (
                  <span>
                    · {asset.width} × {asset.height}
                  </span>
                )}
                {asset.duration_ms && <span>· {formatDuration(asset.duration_ms)}</span>}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(asset.category_id === "design" || asset.category_id === "photo") && (
                <div className="flex items-center gap-1 rounded-lg border border-[#E9E4F5] bg-white p-0.5 mr-1">
                  {(["white", "checker", "dark"] as const).map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setPreviewBg(bg)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize cursor-pointer ${
                        previewBg === bg ? "bg-[#7C3AED] text-white" : "text-[#6B6580]"
                      }`}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              )}

              {currentIndex > 0 && (
                <button
                  type="button"
                  aria-label="Previous asset"
                  onClick={() => setQuickLookAssetId(assets[currentIndex - 1].id)}
                  className="p-1.5 rounded-lg border border-[#E9E4F5] bg-white text-[#4C4663] hover:bg-[#EDE9FE] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              {currentIndex < assets.length - 1 && (
                <button
                  type="button"
                  aria-label="Next asset"
                  onClick={() => setQuickLookAssetId(assets[currentIndex + 1].id)}
                  className="p-1.5 rounded-lg border border-[#E9E4F5] bg-white text-[#4C4663] hover:bg-[#EDE9FE] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                aria-label="Close Quick Look"
                onClick={() => setQuickLookAssetId(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDE9FE] text-[#6B6580] hover:text-[#1E1B4B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Preview Body */}
          <div className="p-5 overflow-y-auto vaulty-scroll flex-1">
            {(asset.category_id === "design" || asset.category_id === "photo") && (
              <div className={`rounded-2xl border border-[#E9E4F5] min-h-[380px] flex items-center justify-center p-6 ${bgClass}`}>
                <img
                  src={fileUrl || thumbUrl || ""}
                  alt={asset.name}
                  className="max-h-[55vh] max-w-full object-contain"
                />
              </div>
            )}

            {asset.category_id === "audio" && (
              <div className="rounded-2xl border border-[#E9E4F5] bg-[#F8F7FC] p-6 space-y-5">
                <div className="flex items-end gap-1 h-32">
                  {(waveform.length ? waveform : new Array(64).fill(0.3)).map((v, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-full bg-gradient-to-t from-[#6D28D9] to-[#A78BFA]"
                      style={{ height: `${Math.max(10, Math.round(v * 100))}%` }}
                    />
                  ))}
                </div>
                {fileUrl && <audio src={fileUrl} controls autoPlay className="w-full" />}
              </div>
            )}

            {asset.category_id === "video" && fileUrl && (
              <div className="rounded-2xl overflow-hidden bg-[#1E1B4B] flex items-center justify-center">
                {asset.ext === "gif" ? (
                  <img src={fileUrl} alt={asset.name} className="max-h-[58vh]" />
                ) : (
                  <video src={fileUrl} controls autoPlay className="max-h-[58vh] w-full" />
                )}
              </div>
            )}

            {asset.category_id === "font" && (
              <div className="space-y-4">
                <input
                  type="text"
                  value={fontSampleText}
                  onChange={(e) => setFontSampleText(e.target.value)}
                  className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2 text-sm text-[#1E1B4B]"
                />
                <div
                  className="rounded-2xl border border-[#E9E4F5] bg-white p-6 space-y-4"
                  style={{
                    fontFamily: `"VaultyFont_${asset.id.replace(/[^a-zA-Z0-9]/g, "")}", sans-serif`,
                  }}
                >
                  <div className="text-4xl text-[#1E1B4B]">{fontSampleText}</div>
                  <div className="text-xl text-[#4C4663]">{fontSampleText}</div>
                  <div className="text-sm text-[#6B6580]">
                    ABCDEFGHIJKLMNOPQRSTUVWXYZ · abcdefghijklmnopqrstuvwxyz · 0123456789 !@#$%&amp;*
                  </div>
                </div>
              </div>
            )}

            {asset.category_id === "3d" && fileUrl && (
              <ThreeViewer fileUrl={fileUrl} ext={asset.ext} />
            )}

            {asset.category_id === "palette" && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(asset.colors.length
                  ? asset.colors.map((c) => c.hex)
                  : ((meta.swatches as string[]) || [])
                ).map((hex, i) => (
                  <button
                    key={`${hex}-${i}`}
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(hex);
                      notify(`HEX disalin: ${hex}`);
                    }}
                    className="rounded-2xl border border-[#E9E4F5] overflow-hidden text-left hover:scale-[1.02] transition-transform cursor-pointer"
                  >
                    <div className="h-28 w-full" style={{ backgroundColor: hex }} />
                    <div className="p-2.5 bg-white font-mono text-xs font-semibold text-[#1E1B4B]">
                      {hex}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {(asset.category_id === "snippet" ||
              asset.category_id === "reference" ||
              asset.category_id === "preset" ||
              asset.category_id === "prompt" ||
              asset.category_id === "github" ||
              asset.category_id === "template" ||
              asset.category_id === "tools" ||
              asset.category_id === "docs" ||
              asset.category_id === "dataset") && (
              <div className="space-y-3">
                {asset.category_id === "github" && Boolean(meta.clone_cmd) && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F8F7FC] px-3.5 py-2.5">
                    <code className="text-xs font-mono text-[#6D28D9] truncate">
                      {String(meta.clone_cmd)}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(String(meta.clone_cmd));
                        notify("Perintah git clone disalin");
                      }}
                      className="rounded-lg bg-[#7C3AED] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6D28D9] cursor-pointer shrink-0"
                    >
                      Copy git clone
                    </button>
                  </div>
                )}
                {thumbUrl && (
                  <img
                    src={thumbUrl}
                    alt={asset.name}
                    className="max-h-[260px] mx-auto rounded-xl border border-[#E9E4F5]"
                  />
                )}
                {textContent ? (
                  <pre className="rounded-2xl bg-[#1E1B4B] text-[#EDE9FE] p-4 text-xs font-mono overflow-x-auto whitespace-pre-wrap max-h-[50vh] vaulty-scroll">
                    {textContent}
                  </pre>
                ) : (
                  <div className="rounded-2xl border border-[#E9E4F5] bg-[#F8F7FC] p-5 text-sm text-[#4C4663]">
                    {asset.notes || asset.source_url || "Gunakan tombol Buka App atau Explorer di bawah."}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer quick actions */}
          <div className="px-5 py-3 border-t border-[#E9E4F5] bg-[#FAF9FE] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-[#8A82A3] truncate max-w-[420px]">
              {asset.resolved_path}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {textContent && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(textContent);
                    notify("Konten disalin ke clipboard");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </button>
              )}
              {asset.source_url && (
                <button
                  type="button"
                  onClick={() => void openExternalUrl(asset.source_url)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-xs font-medium text-[#1E1B4B] cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
                  Buka URL
                </button>
              )}
              <button
                type="button"
                onClick={() => void api.revealInExplorer(asset.resolved_path)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-xs font-medium text-[#1E1B4B] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#7C3AED]" />
                Explorer
              </button>
              <button
                type="button"
                onClick={() => void openExternalPath(asset.resolved_path)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-xs font-medium text-[#1E1B4B] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#7C3AED]" />
                Buka App
              </button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
