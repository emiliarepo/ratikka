use base64::{Engine, engine::general_purpose::STANDARD};
use flate2::read::GzDecoder;
use glam::{Vec3 as V, vec3};
use rayon::prelude::*;
use serde_json::Value as J;
use std::{collections::BTreeMap, fs, io::Read, time::Instant};

fn num(j: &J) -> f32 {
    j.as_f64().unwrap() as f32
}
fn xyz(j: &J) -> V {
    vec3(num(&j[0]), num(&j[1]), num(&j[2]))
}
fn bytes(j: &J) -> Vec<u8> {
    STANDARD.decode(j.as_str().unwrap()).unwrap()
}
fn rc(path: &str) -> J {
    let mut data = Vec::new();
    GzDecoder::new(fs::File::open(format!(".local/rust/city/{path}.rc")).unwrap())
        .read_to_end(&mut data)
        .unwrap();
    let j: J = serde_json::from_slice(&data).unwrap();
    assert_eq!(j["version"], 1);
    j
}

pub struct Route {
    points: Vec<V>,
    length: f32,
    pub first: f32,
    pub last: f32,
}
impl Route {
    pub fn load(key: &str) -> Self {
        let data = rc("paths");
        let r = &data["routes"][key];
        Self {
            points: r["points"].as_array().unwrap().iter().map(xyz).collect(),
            length: num(&r["length"]),
            first: num(&r["first"]),
            last: num(&r["last"]),
        }
    }
    pub fn at(&self, s: f32) -> V {
        let u = (self.points.len() - 1) as f32 * (s / self.length).clamp(0., 1.);
        let i = (u as usize).min(self.points.len() - 2);
        self.points[i].lerp(self.points[i + 1], u - i as f32)
    }
}

// High byte selects a material. Terrain uses low bits for its word offset.
pub type Vertex = [u32; 6];
fn vertex(p: V, col: u32, u: f32, v: f32) -> Vertex {
    [
        p.x.to_bits(),
        p.y.to_bits(),
        p.z.to_bits(),
        col,
        u.to_bits(),
        v.to_bits(),
    ]
}
pub struct Cell {
    pub center: V,
    pub mesh: Vec<Vertex>,
    pub ground: Vec<u8>,
    pub terrain: Vec<Vertex>,
    pub trees: Vec<Vertex>,
}
// RC encodes crossings only for adjacent samples with different IDs.
// Upload a word per sample: material, east link, south link, occlusion.
fn decode_edges(j: &J, ground: &[u8], pitch: usize) -> Vec<u8> {
    let mut data = vec![0; ground.len() * 4];
    for (i, &id) in ground.iter().enumerate() {
        data[4 * i] = id;
    }
    if j["edges"].is_null() {
        return data;
    }
    let mut src = bytes(&j["edges"]).into_iter();
    for (channel, stride) in [(1, 1), (2, pitch)] {
        for i in 0..ground.len() - stride {
            if (stride != 1 || (i + 1) % pitch != 0) && ground[i] != ground[i + stride] {
                data[i * 4 + channel] = src.next().unwrap();
            }
        }
    }
    for channel in 0..2 {
        let mut i = 0;
        while i < ground.len() {
            let value = src.next().unwrap();
            let end = i + src.next().unwrap() as usize + 1;
            assert!(end <= ground.len());
            if channel == 0 && value != 0 {
                for k in i..end {
                    data[4 * k + 3] = value;
                }
            }
            i = end;
        }
    }
    assert_eq!(src.next(), None);
    data
}
fn tile(key: &str, skip: &[String]) -> Cell {
    let j = rc(&format!("tiles/{key}"));
    let origin = vec3(num(&j["i"]), 0., num(&j["k"])) * 192.;
    let center = origin + vec3(96., 0., 96.);
    let heights = bytes(&j["h"]);
    let ground = bytes(&j["ground"]);
    let factor = j["factor"].as_u64().unwrap() as u32;
    assert!(matches!(factor, 1 | 3));
    assert_eq!(ground.len(), (192 * factor as usize + 2).pow(2));
    let mut terrain = Vec::with_capacity(193 * 193);
    for (i, b) in heights.chunks_exact(2).enumerate() {
        let h = i16::from_le_bytes([b[0], b[1]]) as f32 * 0.01;
        let x = (i % 193) as f32;
        let z = (i / 193) as f32;
        terrain.push(vertex(
            origin + vec3(x, h, z),
            if factor == 3 { 0xc0000000 } else { 0x80000000 },
            x,
            z,
        ));
    }
    assert_eq!(terrain.len(), 193 * 193);
    let mut mesh = Vec::new();
    for b in j["buildings"].as_array().unwrap() {
        if skip.iter().any(|id| b["id"] == *id) {
            continue;
        }
        let seed = b["seed"].as_u64().unwrap() as usize;
        let base = num(&b["base"]);
        let height = num(&b["top"]) - base;
        let floors = b["floors"]
            .as_f64()
            .unwrap_or((height / 3.6).round() as f64) as f32;
        let storey = (height / floors.max(1.)).clamp(2.9, 4.6);
        let palette = [
            0xd5b289, 0xe5ccab, 0xcac1ab, 0xb7bdaf, 0xe8dbc4, 0xc89372, 0x985e49,
        ];
        let color = |k: usize, fallback| {
            b["colour"][k]
                .as_u64()
                .filter(|v| *v != 0)
                .map_or(fallback, |v| v as u32)
        };
        let facade = color(0, palette[seed % palette.len()]);
        let roof = color(2, 0x595c5d);
        let raw = bytes(&b["tri"]);
        let points: Vec<_> = raw
            .chunks_exact(6)
            .map(|p| {
                let q = |i: usize| i16::from_le_bytes([p[i], p[i + 1]]) as f32 * 0.01;
                center + vec3(q(0), q(2), q(4))
            })
            .collect();
        // Use a shared horizontal coordinate and an integer bay count across
        // triangles on the same facade so windows stop short of the corners.
        let mut spans = BTreeMap::new();
        let mut faces = Vec::new();
        for tri in points.chunks_exact(3) {
            let n = (tri[1] - tri[0]).cross(tri[2] - tri[0]).normalize_or_zero();
            if n.y.abs() >= 0.29 || height <= 4. {
                let tint = if n.y.abs() >= 0.29 { roof } else { facade };
                for &p in tri {
                    mesh.push(vertex(p, tint, 0., 0.));
                }
                continue;
            }
            let theta = (n.x.atan2(n.z) * 32.).round() as i32;
            let (s, c) = (theta as f32 / 32.).sin_cos();
            let axis = vec3(c, 0., -s);
            let plane = (
                theta,
                ((tri[0] - center).dot(vec3(s, 0., c)) * 1.6).round() as i32,
            );
            let bounds = spans.entry(plane).or_insert((f32::MAX, f32::MIN));
            for &p in tri {
                let x = (p - center).dot(axis);
                bounds.0 = bounds.0.min(x);
                bounds.1 = bounds.1.max(x);
            }
            faces.push((tri, axis, plane));
        }
        for (tri, axis, plane) in faces {
            let (lo, hi) = spans[&plane];
            let width = hi - lo;
            let bays = (width / (2.7 + (seed % 7) as f32 * 0.12)).round().max(1.);
            for &p in tri {
                let u = ((p - center).dot(axis) - lo) * bays / width.max(0.01);
                mesh.push(vertex(
                    p,
                    if width > 1.45 {
                        0x01000000 | facade
                    } else {
                        facade
                    },
                    u,
                    (p.y - base) / storey,
                ));
            }
        }
    }
    for rail in j["rails"].as_array().unwrap() {
        let pts = rail[1].as_array().unwrap();
        for pair in pts.windows(2) {
            for s in [-1., 1.] {
                for (l, r, y, c) in [
                    (0.43, 0.612, -0.012, 0x392f2a),
                    (0.494, 0.566, 0.001, 0xbac0c1),
                ] {
                    for (i, x) in [(0, l), (0, r), (1, r), (0, l), (1, r), (1, l)] {
                        let p = &pair[i];
                        let lateral = vec3(-num(&p[4]), 0., num(&p[3]));
                        mesh.push(vertex(xyz(p) + lateral * x * s + V::Y * y, c, 0., 0.));
                    }
                }
            }
        }
    }
    let mut trees = Vec::new();
    for t in j["plants"].as_array().unwrap() {
        let h = num(&t[3]);
        let seed = t[5].as_u64().unwrap() as usize;
        let pine = t[4] == "spruce" || t[4] == "pine";
        let color = if pine {
            0x0344573c
        } else {
            [0x026d803d, 0x028a963e, 0x024f7138, 0x026c8635][seed % 4]
        };
        trees.push(vertex(xyz(t), color, h, (seed % 10000) as f32 * 0.001));
    }
    let ground = decode_edges(&j, &ground, (192 * factor + 2) as usize);
    Cell {
        center,
        mesh,
        ground,
        terrain,
        trees,
    }
}

pub fn load() -> Vec<Cell> {
    let start = Instant::now();
    let meta: J = serde_json::from_slice(&fs::read(".local/rust/city/city.json").unwrap()).unwrap();
    let skip: Vec<String> =
        serde_json::from_slice(&fs::read(".local/rust/replaced.json").unwrap()).unwrap();
    let mut cells: Vec<_> = meta["cells"]
        .as_array()
        .unwrap()
        .par_iter()
        .map(|k| tile(k.as_str().unwrap(), &skip))
        .collect();
    println!(
        "{} RC cells + meshes {:.1} ms",
        cells.len(),
        start.elapsed().as_secs_f64() * 1000.
    );
    let start = Instant::now();
    let mut sections: BTreeMap<(i32, i32), Vec<Vertex>> = BTreeMap::new();
    let data = fs::read(".local/rust/geometry.bin").unwrap();
    assert_eq!(data.len() % 48, 0);
    for t in bytemuck::cast_slice::<u8, [u32; 4]>(&data).chunks_exact(3) {
        let key = |i: usize| (f32::from_bits(t[0][i]) / 192.).floor() as i32;
        let part = sections.entry((key(0), key(2))).or_default();
        for &[x, y, z, c] in t {
            part.push([x, y, z, c, 0, 0]);
        }
    }
    for ((x, z), mesh) in sections {
        cells.push(Cell {
            center: vec3(x as f32 + 0.5, 0., z as f32 + 0.5) * 192.,
            mesh,
            terrain: vec![],
            trees: vec![],
            ground: vec![],
        });
    }
    println!(
        "exported triangles partition {:.1} ms",
        start.elapsed().as_secs_f64() * 1000.
    );
    cells
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn sample_by_horizontal_chainage_with_end_clamp() {
        let r = Route {
            points: vec![V::ZERO, vec3(3., 1., 4.), vec3(6., 4., 8.)],
            length: 10.,
            first: 1.,
            last: 9.,
        };
        assert_eq!(r.at(-1.), V::ZERO);
        assert_eq!(r.at(7.5), vec3(4.5, 2.5, 6.));
        assert_eq!(r.at(16.), vec3(6., 4., 8.));
    }

    #[test]
    fn links_skip_row_wrap_and_runs_preserve_ambient_occlusion() {
        // NW and SE are pavement, NE is asphalt, SW is pavement.
        // One east and one south link, followed by two RLE channels.
        let src = STANDARD.encode([21, 134, 8, 1, 2, 1, 0, 3]);
        let packed = decode_edges(&json!({"edges":src}), &[6, 7, 6, 6], 2);
        assert_eq!(packed, [6, 21, 0, 8, 7, 0, 134, 8, 6, 0, 0, 2, 6, 0, 0, 2]);
    }
}
