use crate::models::AssetColor;
use image::DynamicImage;
use std::collections::HashMap;

pub fn parse_hex(hex: &str) -> Option<(u8, u8, u8)> {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() == 6 {
        let r = u8::from_str_radix(&clean[0..2], 16).ok()?;
        let g = u8::from_str_radix(&clean[2..4], 16).ok()?;
        let b = u8::from_str_radix(&clean[4..6], 16).ok()?;
        Some((r, g, b))
    } else if clean.len() == 3 {
        let r = u8::from_str_radix(&clean[0..1], 16).ok()? * 17;
        let g = u8::from_str_radix(&clean[1..2], 16).ok()? * 17;
        let b = u8::from_str_radix(&clean[2..3], 16).ok()? * 17;
        Some((r, g, b))
    } else {
        None
    }
}

pub fn rgb_to_hex(r: u8, g: u8, b: u8) -> String {
    format!("#{:02X}{:02X}{:02X}", r, g, b)
}

/// Convert sRGB (0..255) to CIELAB (D65)
pub fn rgb_to_lab(r: u8, g: u8, b: u8) -> (f64, f64, f64) {
    let to_linear = |c: u8| {
        let v = (c as f64) / 255.0;
        if v <= 0.04045 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    };

    let rl = to_linear(r);
    let gl = to_linear(g);
    let bl = to_linear(b);

    let x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
    let y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
    let z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

    let f = |t: f64| {
        if t > 0.008856 {
            t.cbrt()
        } else {
            7.787 * t + 16.0 / 116.0
        }
    };

    let fx = f(x);
    let fy = f(y);
    let fz = f(z);

    let l = 116.0 * fy - 16.0;
    let a = 500.0 * (fx - fy);
    let b_val = 200.0 * (fy - fz);
    (l, a, b_val)
}

/// CIE76 Delta-E color distance
pub fn lab_distance(l1: f64, a1: f64, b1: f64, l2: f64, a2: f64, b2: f64) -> f64 {
    let dl = l1 - l2;
    let da = a1 - a2;
    let db = b1 - b2;
    (dl * dl + da * da + db * db).sqrt()
}

pub fn hex_to_asset_color(hex: &str, rank: i64, weight: f64) -> Option<AssetColor> {
    let (r, g, b) = parse_hex(hex)?;
    let (l, a, bv) = rgb_to_lab(r, g, b);
    Some(AssetColor {
        hex: rgb_to_hex(r, g, b),
        l,
        a,
        b: bv,
        weight,
        rank,
    })
}

/// Fast quantized dominant color extraction (up to `max_colors`, merging perceptually similar buckets).
pub fn extract_dominant_colors(img: &DynamicImage, max_colors: usize) -> Vec<AssetColor> {
    let thumb = img.thumbnail(64, 64).to_rgba8();
    let mut buckets: HashMap<(u8, u8, u8), (u64, u64, u64, u64)> = HashMap::new();
    let mut total_pixels: u64 = 0;

    for px in thumb.pixels() {
        let [r, g, b, a] = px.0;
        if a < 128 {
            continue;
        }
        // Quantize to 5-bit buckets (32 levels per channel)
        let key = (r >> 3, g >> 3, b >> 3);
        let entry = buckets.entry(key).or_insert((0, 0, 0, 0));
        entry.0 += r as u64;
        entry.1 += g as u64;
        entry.2 += b as u64;
        entry.3 += 1;
        total_pixels += 1;
    }

    if total_pixels == 0 {
        return Vec::new();
    }

    let mut ranked: Vec<(u8, u8, u8, u64, f64, f64, f64)> = buckets
        .into_values()
        .map(|(sr, sg, sb, count)| {
            let r = (sr / count) as u8;
            let g = (sg / count) as u8;
            let b = (sb / count) as u8;
            let (l, a, bv) = rgb_to_lab(r, g, b);
            (r, g, b, count, l, a, bv)
        })
        .collect();

    ranked.sort_by(|x, y| y.3.cmp(&x.3));

    let mut selected: Vec<AssetColor> = Vec::new();
    for (r, g, b, count, l, a, bv) in ranked {
        let too_close = selected
            .iter()
            .any(|c| lab_distance(c.l, c.a, c.b, l, a, bv) < 16.0);
        if !too_close {
            let rank = (selected.len() + 1) as i64;
            selected.push(AssetColor {
                hex: rgb_to_hex(r, g, b),
                l,
                a,
                b: bv,
                weight: (count as f64) / (total_pixels as f64),
                rank,
            });
            if selected.len() >= max_colors {
                break;
            }
        }
    }

    selected
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hex_and_lab_distance() {
        let purple = hex_to_asset_color("#7C3AED", 1, 1.0).unwrap();
        let royal = hex_to_asset_color("#6D28D9", 2, 1.0).unwrap();
        let green = hex_to_asset_color("#10B981", 3, 1.0).unwrap();

        let d_similar = lab_distance(purple.l, purple.a, purple.b, royal.l, royal.a, royal.b);
        let d_different = lab_distance(purple.l, purple.a, purple.b, green.l, green.a, green.b);

        assert!(d_similar < 15.0, "similar purples should be close: {d_similar}");
        assert!(d_different > 60.0, "purple and green should be far: {d_different}");
    }
}
