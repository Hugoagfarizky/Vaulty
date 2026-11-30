import {
  Bookmark,
  Box,
  Check,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Film,
  GitBranch,
  LayoutTemplate,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Star,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  api,
  formatBytes,
  formatDuration,
  openExternalUrl,
  parseMetadata,
  toAssetUrl,
} from "../lib/api";
import { useVaultStore } from "../store/useVaultStore";
import type { Asset } from "../types/vault";

// Track loaded dynamic @font-face rules so we never register duplicates
const loadedFonts = new Set<string>();

function useDynamicFont(asset: Asset): string | null {
  const [family, setFamily] = useState<string | null>(null);

  useEffect(() => {
    if (asset.category_id !== "font") return;
    const url = toAssetUrl(asset.resolved_path);
    if (!url) return;
    const fontName = `VaultyFont_${asset.id.replace(/[^a-zA-Z0-9]/g, "")}`;
    if (loadedFonts.has(fontName)) {
      setFamily(fontName);
      return;
    }
    try {
      const face = new FontFace(fontName, `url("${url}")`);
      face
        .load()
        .then((loaded) => {
          document.fonts.add(loaded);
          loadedFonts.add(fontName);
          setFamily(fontName);
        })
        .catch(() => {});
    } catch {
      // Ignore malformed fonts
    }
  }, [asset.id, asset.category_id, asset.resolved_path]);

  return family;
}

interface AssetCardProps {
  asset: Asset;
  selected: boolean;
  listMode?: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onOpenQuickLook: () => void;
}

export function AssetCard({
  asset,
  selected,
  listMode = false,
  onSelect,
  onOpenQuickLook,
}: AssetCardProps) {
  const { previewBg, fontSampleText, notify } = useVaultStore();
  const [waveform, setWaveform] = useState<number[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const loadedFontFamily = useDynamicFont(asset);

  const meta = parseMetadata(asset.metadata_json);
  const thumbUrl = toAssetUrl(asset.resolved_custom_cover_path || asset.resolved_thumb_path);
  const fileUrl = toAssetUrl(asset.resolved_path);

  useEffect(() => {
    if (asset.category_id !== "audio") return;
    let active = true;
    api
      .readAssetWaveform(asset.id)
      .then((peaks) => {
        if (active) setWaveform(peaks);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [asset.id, asset.category_id]);

  const bgClass =
    previewBg === "dark"
      ? "bg-preview-dark"
      : previewBg === "checker"
        ? "bg-preview-checker"
        : "bg-preview-white";

  const handleToggleAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio.play();
      setPlaying(true);
      void api.recordAssetUsage(asset.id);
    }
  };

  const handleQuickCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (asset.category_id === "github") {
        const cloneCmd =
          (meta.clone_cmd as string) ||
          (asset.source_url ? `git clone ${asset.source_url}` : asset.resolved_path);
        await navigator.clipboard.writeText(cloneCmd);
        notify(`Disalin: ${cloneCmd}`);
      } else if (
        asset.ext === "svg" ||
        asset.category_id === "snippet" ||
        asset.category_id === "prompt" ||
        asset.category_id === "tools" ||
        asset.category_id === "docs" ||
        asset.category_id === "dataset" ||
        asset.category_id === "template"
      ) {
        const text = await api.readAssetText(asset.id);
        await navigator.clipboard.writeText(text);
        notify(`Konten disalin ke clipboard: ${asset.name}`);
      } else if (asset.category_id === "palette" && asset.colors.length > 0) {
        const hexes = asset.colors.map((c) => c.hex).join(", ");
        await navigator.clipboard.writeText(hexes);
        notify(`Palet warna disalin: ${hexes}`);
      } else {
        await navigator.clipboard.writeText(asset.resolved_path);
        notify("Path file disalin ke clipboard");
      }
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1400);
    } catch {
      notify("Gagal menyalin ke clipboard");
    }
  };

  const handleVideoHoverMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const vid = videoRef.current;
    if (!vid || !vid.duration || Number.isNaN(vid.duration)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    vid.currentTime = pct * vid.duration;
  };

  const renderPreview = () => {
    // 1. Custom cover or Raster/SVG Visual
    if (thumbUrl && (asset.category_id === "design" || asset.category_id === "photo" || asset.resolved_custom_cover_path)) {
      return (
        <div className={`w-full h-full flex items-center justify-center p-3 ${bgClass}`}>
          <img
            src={thumbUrl}
            alt={asset.name}
            loading="lazy"
            draggable={false}
            className="max-w-full max-h-full object-contain rounded-md"
          />
        </div>
      );
    }

    // 2. Audio & SFX with interactive waveform
    if (asset.category_id === "audio") {
      const bars = (waveform || new Array(40).fill(0.25)).slice(0, 48);
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#F8F7FC] to-[#EFEAFC] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={playing ? "Pause audio" : "Play audio"}
              className="w-8 h-8 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow-sm hover:bg-[#6D28D9] cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
            <span className="text-[11px] font-mono font-semibold text-[#6D28D9] bg-white/80 px-2 py-0.5 rounded-full">
              {formatDuration(asset.duration_ms)}
            </span>
          </div>
          <div className="flex items-end gap-[2px] h-14 pt-2">
            {bars.map((v, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-full transition-all"
                style={{
                  height: `${Math.max(12, Math.round(v * 100))}%`,
                  backgroundColor: playing ? "#6D28D9" : "#A78BFA",
                }}
              />
            ))}
          </div>
          {fileUrl && (
            <audio
              ref={audioRef}
              src={fileUrl}
              preload="none"
              onEnded={() => setPlaying(false)}
            />
          )}
        </div>
      );
    }

    // 3. Video & Motion with hover-to-scrub
    if (asset.category_id === "video") {
      return (
        <div
          onMouseMove={handleVideoHoverMove}
          className="w-full h-full bg-[#1E1B4B] relative flex items-center justify-center overflow-hidden"
        >
          {fileUrl && asset.ext !== "gif" ? (
            <video
              ref={videoRef}
              src={fileUrl}
              muted
              playsInline
              preload="metadata"
              className="w-full h-full object-cover"
            />
          ) : thumbUrl ? (
            <img src={thumbUrl} alt={asset.name} className="w-full h-full object-cover" />
          ) : (
            <Film className="w-8 h-8 text-[#A78BFA]" />
          )}
          <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-mono text-white">
            {asset.ext.toUpperCase()}
          </span>
        </div>
      );
    }

    // 4. Font & Tipografi live sample text
    if (asset.category_id === "font") {
      const famLabel = (meta.font_family as string) || asset.name;
      return (
        <div className="w-full h-full bg-white p-3.5 flex flex-col justify-between">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#7C3AED] truncate">
            {famLabel}
          </div>
          <div
            className="text-xl leading-snug text-[#1E1B4B] line-clamp-3 overflow-hidden"
            style={{ fontFamily: loadedFontFamily ? `"${loadedFontFamily}", sans-serif` : undefined }}
          >
            {fontSampleText}
          </div>
          <div className="text-[10px] text-[#8A82A3]">
            {(meta.subfamily as string) || asset.ext.toUpperCase()}
          </div>
        </div>
      );
    }

    // 5. Color Palette & Brand Kit
    if (asset.category_id === "palette") {
      const swatches =
        asset.colors.length > 0
          ? asset.colors.map((c) => c.hex)
          : ((meta.swatches as string[]) || ["#7C3AED", "#A78BFA", "#EDE9FE", "#1E1B4B"]);
      return (
        <div className="w-full h-full flex flex-col p-2.5 bg-white">
          <div className="flex-1 flex rounded-lg overflow-hidden border border-[#E9E4F5]">
            {swatches.map((hex, i) => (
              <button
                key={`${hex}-${i}`}
                type="button"
                title={`Copy ${hex}`}
                onClick={(e) => {
                  e.stopPropagation();
                  void navigator.clipboard.writeText(hex);
                  notify(`HEX disalin: ${hex}`);
                }}
                className="flex-1 h-full hover:flex-[1.5] transition-all cursor-pointer"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 text-[10px] font-mono text-[#6B6580]">
            <span>{swatches.length} colors</span>
            <span className="truncate max-w-[110px]">{swatches[0]}</span>
          </div>
        </div>
      );
    }

    // 6. Code Snippets & Shaders
    if (asset.category_id === "snippet") {
      const codePreview = (meta.snippet as string) || "";
      return (
        <div className="w-full h-full bg-[#1E1B4B] text-[#EDE9FE] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between text-[10px] text-[#A78BFA]">
            <span className="inline-flex items-center gap-1 font-mono uppercase">
              <Code2 className="w-3 h-3" />
              {asset.ext}
            </span>
            <span>{(meta.lines as number) || 1} lines</span>
          </div>
          <pre className="text-[10px] leading-relaxed font-mono text-[#DDD6FE] overflow-hidden whitespace-pre-wrap line-clamp-5 m-0 mt-1.5">
            {codePreview || `// ${asset.name}.${asset.ext}`}
          </pre>
        </div>
      );
    }

    // 7. 3D, Texture & HDRI
    if (asset.category_id === "3d") {
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#F8F7FC] to-[#EDE9FE] flex flex-col items-center justify-center gap-2">
          <Box className="w-9 h-9 text-[#7C3AED]" />
          <span className="text-[11px] font-mono font-semibold text-[#6D28D9]">
            {asset.ext.toUpperCase()} 3D
          </span>
        </div>
      );
    }

    // 8. Brush, Preset & LUT
    if (asset.category_id === "preset") {
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#FAF8FF] to-[#EFEAFC] flex flex-col items-center justify-center gap-1.5 p-3 text-center">
          <Sliders className="w-8 h-8 text-[#7C3AED]" />
          <span className="text-[11px] font-semibold text-[#1E1B4B]">
            {(meta.preset_target as string) || "Creative Preset"}
          </span>
          <span className="text-[10px] font-mono text-[#8A82A3]">.{asset.ext}</span>
        </div>
      );
    }

    // 9. AI Prompts & Skills
    if (asset.category_id === "prompt") {
      const snippet = (meta.snippet as string) || asset.notes || "";
      const targetModel = (meta.target_model as string) || "AI Prompt";
      const vars = Array.isArray(meta.variables) ? (meta.variables as string[]) : [];
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#FAF8FF] to-[#EDE9FE] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6D28D9] bg-white px-2 py-0.5 rounded-full border border-[#DDD6FE]">
              <Sparkles className="w-3 h-3" />
              {targetModel}
            </span>
            {vars.length > 0 && (
              <span className="text-[9.5px] font-mono text-[#7C3AED] truncate">
                {`{{${vars[0]}}}`}
              </span>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-[#2E294E] line-clamp-4 m-0 my-1">
            {snippet || asset.name}
          </p>
          <span className="text-[9.5px] font-semibold text-[#7C3AED]">Klik Copy untuk pakai prompt</span>
        </div>
      );
    }

    // 10. GitHub Repos & Boilerplates
    if (asset.category_id === "github") {
      const slug = (meta.owner_repo as string) || asset.name;
      const stack = (meta.stack as string) || "Repo";
      return (
        <div className="w-full h-full bg-white p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E1B4B] bg-[#F1EEFA] px-2 py-0.5 rounded-full">
              <GitBranch className="w-3 h-3 text-[#7C3AED]" />
              {stack}
            </span>
            {asset.source_url && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void openExternalUrl(asset.source_url);
                }}
                title="Buka GitHub Repo"
                className="p-1 rounded hover:bg-[#EDE9FE] text-[#6D28D9] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="my-1">
            <div className="text-xs font-mono font-bold text-[#6D28D9] truncate">{slug}</div>
            <div className="text-[11px] text-[#6B6580] line-clamp-2 mt-0.5">
              {asset.notes || asset.source_url || "GitHub boilerplate & library"}
            </div>
          </div>
          <div className="text-[9.5px] font-mono text-[#8A82A3] truncate bg-[#F8F7FC] px-2 py-1 rounded-md border border-[#E9E4F5]">
            {(meta.clone_cmd as string) || "git clone ..."}
          </div>
        </div>
      );
    }

    // 11. UI Components & Templates
    if (asset.category_id === "template") {
      const framework = (meta.framework as string) || asset.ext.toUpperCase();
      return (
        <div className="w-full h-full bg-gradient-to-br from-white to-[#F5F2FF] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <LayoutTemplate className="w-5 h-5 text-[#7C3AED]" />
            <span className="text-[10px] font-mono font-semibold text-[#6D28D9] bg-[#EDE9FE] px-2 py-0.5 rounded-full">
              {framework}
            </span>
          </div>
          <div className="text-[11px] text-[#4C4663] line-clamp-3">
            {asset.notes || (meta.snippet as string) || asset.source_url || asset.name}
          </div>
          <span className="text-[10px] text-[#8A82A3]">Template Siap Pakai</span>
        </div>
      );
    }

    // 12. API, Tools & Cheat Sheets
    if (asset.category_id === "tools") {
      const cmdPreview = (meta.snippet as string) || asset.notes || asset.source_url;
      return (
        <div className="w-full h-full bg-[#1E1B4B] text-[#EDE9FE] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between text-[10px] text-[#A78BFA]">
            <span className="inline-flex items-center gap-1 font-mono font-semibold">
              <Terminal className="w-3 h-3" />
              {(meta.tool_type as string) || "CLI / Tool"}
            </span>
            {asset.source_url && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void openExternalUrl(asset.source_url);
                }}
                className="hover:text-white cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
          <pre className="text-[10.5px] font-mono text-[#DDD6FE] whitespace-pre-wrap line-clamp-4 m-0 my-1">
            {cmdPreview || `$ ${asset.name}`}
          </pre>
          <span className="text-[9.5px] text-[#A78BFA]">1-klik Copy Command</span>
        </div>
      );
    }

    // 13. Docs, Legal & Proposal
    if (asset.category_id === "docs") {
      const docPreview = (meta.snippet as string) || asset.notes || "";
      return (
        <div className="w-full h-full bg-white p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <FileText className="w-5 h-5 text-[#7C3AED]" />
            <span className="text-[10px] font-mono uppercase text-[#6D28D9] bg-[#F1EEFA] px-1.5 py-0.5 rounded">
              {asset.ext}
            </span>
          </div>
          <p className="text-[11px] text-[#4C4663] line-clamp-4 m-0 leading-relaxed">
            {docPreview || asset.name}
          </p>
          <span className="text-[10px] text-[#8A82A3]">Template Dokumen</span>
        </div>
      );
    }

    // 14. Mock Data & Datasets
    if (asset.category_id === "dataset") {
      const rows = meta.rows as number | undefined;
      const cols = Array.isArray(meta.columns) ? (meta.columns as string[]) : [];
      return (
        <div className="w-full h-full bg-[#F8F7FC] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Database className="w-5 h-5 text-[#7C3AED]" />
            <span className="text-[10px] font-mono font-semibold uppercase text-[#6D28D9] bg-white border border-[#E9E4F5] px-1.5 py-0.5 rounded">
              {asset.ext}
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#4C4663] line-clamp-3">
            {cols.length > 0
              ? cols.slice(0, 4).join(" · ")
              : ((meta.snippet as string) || asset.notes || `${asset.name}.${asset.ext}`)}
          </div>
          <span className="text-[10px] text-[#8A82A3]">
            {rows !== undefined ? `${rows} rows` : formatBytes(asset.file_size)}
          </span>
        </div>
      );
    }

    // 15. Reference & Moodboard
    return (
      <div className="w-full h-full bg-[#F8F7FC] p-3.5 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <Bookmark className="w-5 h-5 text-[#7C3AED]" />
          {asset.source_url && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void openExternalUrl(asset.source_url);
              }}
              title="Buka link referensi"
              className="p-1 rounded hover:bg-[#EDE9FE] text-[#6D28D9] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="text-xs text-[#4C4663] line-clamp-3">
          {asset.notes || asset.source_url || `${asset.name}.${asset.ext}`}
        </div>
        <span className="text-[10px] font-mono uppercase text-[#8A82A3]">{asset.ext}</span>
      </div>
    );
  };

  if (listMode) {
    return (
      <div
        onClick={onSelect}
        onDoubleClick={onOpenQuickLook}
        className={`group flex items-center gap-3 px-3 py-2 rounded-xl border cursor-pointer vaulty-transition ${
          selected
            ? "border-[#7C3AED] bg-[#F5F2FF] shadow-xs"
            : "border-[#E9E4F5] bg-white hover:border-[#C4B5FD] hover:bg-[#FDFCFE]"
        }`}
      >
        <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E9E4F5] shrink-0">
          {renderPreview()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-[#1E1B4B] truncate">{asset.name}</span>
            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#F1EEFA] text-[#6D28D9]">
              {asset.ext}
            </span>
            {asset.is_favorite && <Star className="w-3.5 h-3.5 fill-[#7C3AED] text-[#7C3AED]" />}
          </div>
          <div className="text-[11px] text-[#8A82A3] flex items-center gap-3 mt-0.5">
            <span>{formatBytes(asset.file_size)}</span>
            {asset.width && asset.height && (
              <span>
                {asset.width}×{asset.height}
              </span>
            )}
            {asset.duration_ms && <span>{formatDuration(asset.duration_ms)}</span>}
            {asset.tags.length > 0 && (
              <span className="truncate">#{asset.tags.slice(0, 3).join(" #")}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {asset.colors.slice(0, 4).map((c) => (
            <span
              key={c.hex}
              className="w-3.5 h-3.5 rounded-full border border-black/10"
              style={{ backgroundColor: c.hex }}
            />
          ))}
          <button
            type="button"
            onClick={handleQuickCopy}
            title="Copy cepat"
            className="p-1.5 rounded-lg text-[#6B6580] hover:bg-[#EDE9FE] hover:text-[#6D28D9] cursor-pointer"
          >
            {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onSelect}
      onDoubleClick={onOpenQuickLook}
      className={`group rounded-2xl border overflow-hidden flex flex-col cursor-pointer vaulty-transition ${
        selected
          ? "border-[#7C3AED] ring-2 ring-[#7C3AED]/25 bg-white"
          : "border-[#E9E4F5] bg-white hover:border-[#C4B5FD] hover:shadow-[0_10px_28px_-12px_rgba(124,58,237,0.2)]"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#F1EEFA]">
        {renderPreview()}

        {/* Top-right hover quick copy & favorite badge */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {asset.is_favorite && (
            <span className="w-6 h-6 rounded-full bg-white/90 border border-[#E9E4F5] flex items-center justify-center shadow-xs">
              <Star className="w-3 h-3 fill-[#7C3AED] text-[#7C3AED]" />
            </span>
          )}
          <button
            type="button"
            onClick={handleQuickCopy}
            title={
              asset.ext === "svg"
                ? "Copy SVG code"
                : asset.category_id === "snippet"
                  ? "Copy snippet"
                  : "Copy path"
            }
            aria-label={`Quick copy ${asset.name}`}
            className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg bg-white/95 border border-[#E9E4F5] text-[#6D28D9] flex items-center justify-center shadow-sm hover:bg-[#7C3AED] hover:text-white cursor-pointer vaulty-transition"
          >
            {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Storage mode pill for Watched files */}
        {asset.storage_mode === "watched" && (
          <span
            title="Watch Folder (file tidak diduplikasi)"
            className="absolute top-2 left-2 rounded-md bg-white/90 border border-[#E9E4F5] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#6B6580]"
          >
            Linked
          </span>
        )}
      </div>

      {/* Card Footer */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-[#1E1B4B] truncate">{asset.name}</div>
          <div className="text-[10.5px] text-[#8A82A3] flex items-center gap-1.5 mt-0.5">
            <span className="uppercase font-mono">{asset.ext}</span>
            <span>·</span>
            <span>
              {asset.width && asset.height
                ? `${asset.width}×${asset.height}`
                : asset.duration_ms
                  ? formatDuration(asset.duration_ms)
                  : formatBytes(asset.file_size)}
            </span>
          </div>
        </div>
        {asset.colors.length > 0 && (
          <div className="flex -space-x-1 shrink-0">
            {asset.colors.slice(0, 3).map((c) => (
              <span
                key={c.hex}
                className="w-3 h-3 rounded-full border border-white shadow-xs"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
