use crate::color::{extract_dominant_colors, hex_to_asset_color};
use crate::models::{classify_extension, AssetColor};
use anyhow::Result;
use image::{DynamicImage, GenericImageView, ImageFormat};
use serde_json::{json, Value};
use std::fs::File;
use std::io::Read;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

pub struct IndexedFileInfo {
    pub category_id: String,
    pub ext: String,
    pub mime_type: String,
    pub blake3_hash: String,
    pub file_size: i64,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub duration_ms: Option<i64>,
    pub metadata_json: String,
    pub thumb_path: Option<String>,
    pub waveform_path: Option<String>,
    pub colors: Vec<AssetColor>,
    pub content_text: String,
}

pub fn compute_blake3(path: &Path) -> Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher.finalize().to_hex().to_string())
}

pub fn index_file(
    path: &Path,
    vault_root: &Path,
    override_category: Option<&str>,
) -> Result<IndexedFileInfo> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let category_id = override_category
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| classify_extension(&ext).to_string());
    let mime_type = mime_guess::from_ext(&ext)
        .first_or_octet_stream()
        .essence_str()
        .to_string();
    let file_size = std::fs::metadata(path).map(|m| m.len() as i64).unwrap_or(0);
    let blake3_hash = compute_blake3(path)?;

    let mut width: Option<i64> = None;
    let mut height: Option<i64> = None;
    let mut duration_ms: Option<i64> = None;
    let mut metadata: Value = json!({});
    let mut thumb_path: Option<String> = None;
    let mut waveform_path: Option<String> = None;
    let mut colors: Vec<AssetColor> = Vec::new();
    let mut content_text = String::new();

    match ext.as_str() {
        "svg" => {
            if let Ok(svg_text) = std::fs::read_to_string(path) {
                content_text = svg_text.chars().take(16384).collect();
                if let Ok((w, h, rel_thumb, extracted_colors)) =
                    process_svg(&svg_text, vault_root, &blake3_hash)
                {
                    width = Some(w);
                    height = Some(h);
                    thumb_path = Some(rel_thumb);
                    colors = extracted_colors;
                    metadata["vector"] = json!(true);
                }
            }
        }
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "ico" | "tiff" | "tif" => {
            if let Ok((w, h, rel_thumb, extracted_colors)) =
                process_raster_image(path, vault_root, &blake3_hash)
            {
                width = Some(w);
                height = Some(h);
                thumb_path = Some(rel_thumb);
                colors = extracted_colors;
            }
        }
        "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" => {
            if let Ok(audio_meta) = process_audio(path, vault_root, &blake3_hash, &ext) {
                duration_ms = audio_meta.duration_ms;
                waveform_path = audio_meta.waveform_path;
                metadata["sample_rate"] = json!(audio_meta.sample_rate);
                metadata["channels"] = json!(audio_meta.channels);
            }
        }
        "ttf" | "otf" => {
            if let Ok(font_meta) = process_font(path) {
                metadata = font_meta;
            }
        }
        "gpl" | "vaulty-palette" => {
            if let Ok(txt) = std::fs::read_to_string(path) {
                let swatches = parse_palette_text(&txt, &ext);
                colors = swatches
                    .iter()
                    .enumerate()
                    .filter_map(|(i, hex)| hex_to_asset_color(hex, (i + 1) as i64, 1.0))
                    .collect();
                metadata["swatches"] = json!(swatches);
                content_text = swatches.join(" ");
            }
        }
        "css" | "scss" | "html" | "js" | "jsx" | "ts" | "tsx" | "rs" | "glsl" | "wgsl"
        | "hlsl" | "py" | "sql" | "toml" | "yaml" | "yml" | "json" | "md" | "txt" | "sh"
        | "ps1" | "bat" | "cmd" | "prompt" | "cursorrules" | "skill" | "repo" | "tool"
        | "csv" | "tsv" | "xml" | "ndjson" => {
            if let Ok(txt) = std::fs::read_to_string(path) {
                let preview: String = txt.chars().take(65536).collect();
                let line_count = txt.lines().count();
                metadata["language"] = json!(ext);
                metadata["lines"] = json!(line_count);
                metadata["snippet"] = json!(preview);
                content_text = preview.clone();

                // Detect {{variable}} placeholders for AI Prompts & Skills
                if category_id == "prompt" || ext == "prompt" || ext == "cursorrules" || ext == "skill" {
                    let vars = extract_prompt_variables(&txt);
                    metadata["variables"] = json!(vars);
                }

                // Parse .repo JSON metadata for GitHub Repos
                if category_id == "github" || ext == "repo" {
                    if let Ok(v) = serde_json::from_str::<Value>(&txt) {
                        if let Some(obj) = v.as_object() {
                            for (k, val) in obj {
                                metadata[k] = val.clone();
                            }
                        }
                    }
                }

                // Extract quick row/column info for CSV/TSV datasets
                if ext == "csv" || ext == "tsv" {
                    let delim = if ext == "tsv" { '\t' } else { ',' };
                    let first_line = txt.lines().next().unwrap_or("");
                    let cols: Vec<&str> = first_line.split(delim).map(str::trim).filter(|s| !s.is_empty()).collect();
                    metadata["rows"] = json!(line_count.saturating_sub(1));
                    metadata["columns"] = json!(cols);
                }

                // Detect Lottie JSON
                if ext == "json" && txt.contains("\"v\"") && txt.contains("\"layers\"") && txt.contains("\"fr\"") {
                    metadata["lottie"] = json!(true);
                }
            }
        }
        "glb" | "gltf" | "obj" | "fbx" | "stl" | "hdr" | "exr" => {
            metadata["format_3d"] = json!(ext.to_uppercase());
        }
        "abr" | "cube" | "xmp" | "lrtemplate" | "ffx" | "prfpset" => {
            metadata["preset_target"] = json!(match ext.as_str() {
                "abr" => "Photoshop Brush",
                "cube" | "3dl" | "look" => "Color LUT",
                "xmp" | "lrtemplate" => "Lightroom / ACR Preset",
                "ffx" => "After Effects Preset",
                "prfpset" => "Premiere Pro Preset",
                _ => "Creative Preset",
            });
        }
        _ => {}
    }

    Ok(IndexedFileInfo {
        category_id,
        ext,
        mime_type,
        blake3_hash,
        file_size,
        width,
        height,
        duration_ms,
        metadata_json: metadata.to_string(),
        thumb_path,
        waveform_path,
        colors,
        content_text,
    })
}

fn process_raster_image(
    path: &Path,
    vault_root: &Path,
    hash: &str,
) -> Result<(i64, i64, String, Vec<AssetColor>)> {
    let img = image::open(path)?;
    let (w, h) = img.dimensions();
    let colors = extract_dominant_colors(&img, 5);

    let thumb_dir = vault_root.join("thumbnails");
    std::fs::create_dir_all(&thumb_dir)?;
    let rel_thumb = format!("thumbnails/{hash}.webp");
    let thumb_abs = vault_root.join(&rel_thumb);
    if !thumb_abs.exists() {
        let resized = img.thumbnail(480, 480);
        resized.save_with_format(&thumb_abs, ImageFormat::WebP)?;
    }
    Ok((w as i64, h as i64, rel_thumb, colors))
}

fn process_svg(
    svg_text: &str,
    vault_root: &Path,
    hash: &str,
) -> Result<(i64, i64, String, Vec<AssetColor>)> {
    let opt = resvg::usvg::Options::default();
    let tree = resvg::usvg::Tree::from_str(svg_text, &opt)?;
    let size = tree.size();
    let orig_w = size.width().round().max(1.0) as i64;
    let orig_h = size.height().round().max(1.0) as i64;

    let max_dim = 480.0_f32;
    let scale = (max_dim / size.width().max(size.height()).max(1.0)).min(4.0);
    let pw = (size.width() * scale).round().max(1.0) as u32;
    let ph = (size.height() * scale).round().max(1.0) as u32;

    let mut pixmap = resvg::tiny_skia::Pixmap::new(pw, ph)
        .ok_or_else(|| anyhow::anyhow!("Invalid SVG target pixmap size"))?;
    let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    // Convert premultiplied RGBA to straight RGBA for DynamicImage
    let mut rgba = Vec::with_capacity((pw * ph * 4) as usize);
    for px in pixmap.pixels() {
        let c = px.demultiply();
        rgba.push(c.red());
        rgba.push(c.green());
        rgba.push(c.blue());
        rgba.push(c.alpha());
    }
    let img = DynamicImage::ImageRgba8(
        image::RgbaImage::from_raw(pw, ph, rgba)
            .ok_or_else(|| anyhow::anyhow!("Failed to build RGBA image from SVG"))?,
    );
    let colors = extract_dominant_colors(&img, 5);

    let thumb_dir = vault_root.join("thumbnails");
    std::fs::create_dir_all(&thumb_dir)?;
    let rel_thumb = format!("thumbnails/{hash}.webp");
    let thumb_abs = vault_root.join(&rel_thumb);
    if !thumb_abs.exists() {
        img.save_with_format(&thumb_abs, ImageFormat::WebP)?;
    }

    Ok((orig_w, orig_h, rel_thumb, colors))
}

struct AudioMeta {
    duration_ms: Option<i64>,
    sample_rate: Option<u32>,
    channels: Option<usize>,
    waveform_path: Option<String>,
}

fn process_audio(path: &Path, vault_root: &Path, hash: &str, ext: &str) -> Result<AudioMeta> {
    let file = File::open(path)?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    hint.with_extension(ext);

    let probed = symphonia::default::get_probe().format(
        &hint,
        mss,
        &FormatOptions::default(),
        &MetadataOptions::default(),
    )?;
    let mut format = probed.format;

    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| anyhow::anyhow!("No supported audio track found"))?;

    let track_id = track.id;
    let sample_rate = track.codec_params.sample_rate;
    let channels = track.codec_params.channels.map(|c| c.count());
    let mut duration_ms = match (track.codec_params.n_frames, sample_rate) {
        (Some(frames), Some(sr)) if sr > 0 => Some(((frames as f64 / sr as f64) * 1000.0) as i64),
        _ => None,
    };

    let mut decoder =
        symphonia::default::get_codecs().make(&track.codec_params, &DecoderOptions::default())?;

    let mut all_abs_peaks: Vec<f32> = Vec::new();
    let mut total_frames: u64 = 0;
    let max_samples_to_scan: usize = 2_000_000;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(_)) | Err(SymphoniaError::ResetRequired) => break,
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }
        if let Ok(decoded) = decoder.decode(&packet) {
            let spec = *decoded.spec();
            let ch = spec.channels.count().max(1);
            let mut sbuf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
            sbuf.copy_interleaved_ref(decoded);
            let samples = sbuf.samples();
            total_frames += (samples.len() / ch) as u64;

            if all_abs_peaks.len() < max_samples_to_scan {
                let step = (ch * 16).max(ch);
                for frame in samples.chunks(step) {
                    let mut peak = 0.0_f32;
                    for &s in frame {
                        let a = s.abs();
                        if a > peak {
                            peak = a;
                        }
                    }
                    all_abs_peaks.push(peak);
                }
            }
        }
    }

    if duration_ms.is_none() {
        if let Some(sr) = sample_rate {
            if sr > 0 && total_frames > 0 {
                duration_ms = Some(((total_frames as f64 / sr as f64) * 1000.0) as i64);
            }
        }
    }

    let bars = 96usize;
    let mut normalized = vec![0.12_f32; bars];
    if !all_abs_peaks.is_empty() {
        let chunk = (all_abs_peaks.len() as f64 / bars as f64).max(1.0);
        let mut max_val = 0.001_f32;
        for (i, slot) in normalized.iter_mut().enumerate() {
            let start = (i as f64 * chunk) as usize;
            let end = (((i + 1) as f64 * chunk) as usize).min(all_abs_peaks.len());
            if start < end {
                let p = all_abs_peaks[start..end]
                    .iter()
                    .copied()
                    .fold(0.0_f32, f32::max);
                *slot = p;
                if p > max_val {
                    max_val = p;
                }
            }
        }
        for v in &mut normalized {
            *v = ((*v / max_val) * 100.0).round() / 100.0;
        }
    }

    let wf_dir = vault_root.join("waveforms");
    std::fs::create_dir_all(&wf_dir)?;
    let rel_wf = format!("waveforms/{hash}.json");
    let wf_abs = vault_root.join(&rel_wf);
    if !wf_abs.exists() {
        std::fs::write(&wf_abs, serde_json::to_string(&normalized)?)?;
    }

    Ok(AudioMeta {
        duration_ms,
        sample_rate,
        channels,
        waveform_path: Some(rel_wf),
    })
}

fn process_font(path: &Path) -> Result<Value> {
    let data = std::fs::read(path)?;
    let face = ttf_parser::Face::parse(&data, 0)?;
    let mut family = String::new();
    let mut subfamily = String::new();
    for name in face.names() {
        if name.name_id == ttf_parser::name_id::FAMILY && family.is_empty() {
            if let Some(s) = name.to_string() {
                family = s;
            }
        }
        if name.name_id == ttf_parser::name_id::SUBFAMILY && subfamily.is_empty() {
            if let Some(s) = name.to_string() {
                subfamily = s;
            }
        }
    }
    Ok(json!({
        "font_family": family,
        "subfamily": subfamily,
        "glyph_count": face.number_of_glyphs(),
        "is_bold": face.is_bold(),
        "is_italic": face.is_italic(),
        "is_monospace": face.is_monospaced(),
        "weight": face.weight().to_number(),
    }))
}

fn parse_palette_text(text: &str, ext: &str) -> Vec<String> {
    if ext == "vaulty-palette" {
        if let Ok(v) = serde_json::from_str::<Value>(text) {
            if let Some(arr) = v.get("swatches").and_then(|s| s.as_array()) {
                return arr
                    .iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect();
            }
        }
    }
    // GIMP .gpl palette format
    let mut out = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with('#')
            || trimmed.starts_with("GIMP")
            || trimmed.starts_with("Name:")
            || trimmed.starts_with("Columns:")
        {
            continue;
        }
        let parts: Vec<&str> = trimmed.split_whitespace().collect();
        if parts.len() >= 3 {
            if let (Ok(r), Ok(g), Ok(b)) = (
                parts[0].parse::<u8>(),
                parts[1].parse::<u8>(),
                parts[2].parse::<u8>(),
            ) {
                out.push(format!("#{:02X}{:02X}{:02X}", r, g, b));
            }
        }
    }
    out
}

pub fn extract_prompt_variables(text: &str) -> Vec<String> {
    let mut vars = Vec::new();
    let mut rest = text;
    while let Some(start) = rest.find("{{") {
        let after = &rest[start + 2..];
        if let Some(end) = after.find("}}") {
            let name = after[..end].trim();
            if !name.is_empty() && name.len() <= 40 && !vars.iter().any(|v| v == name) {
                vars.push(name.to_string());
            }
            rest = &after[end + 2..];
        } else {
            break;
        }
    }
    vars
}

pub fn parse_github_repo_slug(url: &str) -> Option<(String, String)> {
    let trimmed = url.trim().trim_end_matches('/').trim_end_matches(".git");
    for prefix in [
        "https://github.com/",
        "http://github.com/",
        "https://gitlab.com/",
        "http://gitlab.com/",
    ] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            let parts: Vec<&str> = rest.split('/').filter(|s| !s.is_empty()).collect();
            if parts.len() >= 2 {
                let slug = format!("{}/{}", parts[0], parts[1]);
                let clone_url = format!("{prefix}{slug}.git");
                return Some((slug, format!("git clone {clone_url}")));
            }
        }
    }
    None
}
