use super::*;
use glam::Vec4;
use std::io::{BufReader, Cursor, Read};
pub struct Scene {
    pub batches: Vec<Batch>,
    pub bytes: u64,
    pub mask: Option<Texture>,
    pub atlas: Option<TextureView>,
}
pub struct Batch {
    pub cell: Option<Cell>,
    pub part: Option<usize>,
    pub group: BindGroup,
    pub vertex: Buffer,
    pub index: Buffer,
    pub instance: Buffer,
    pub count: u32,
    pub copies: u32,
    pub center: V,
    pub radius: V,
    pub casts: bool,
    pub mirror: bool,
    pub alpha: bool,
    pub cut: bool,
}
impl Batch {
    pub fn visible(&self, planes: &[Vec4; 6]) -> bool {
        planes
            .iter()
            .all(|p| p.dot(self.center.extend(1.)) + p.truncate().abs().dot(self.radius) >= 0.)
    }
}
pub fn planes(m: Mat4) -> [Vec4; 6] {
    let [x, y, z, w] = m.transpose().to_cols_array_2d().map(Vec4::from);
    [w + x, w - x, w + y, w - y, z, w - z]
}
struct Reader<'a> {
    file: BufReader<File>,
    images: Vec<TextureView>,
    device: &'a Device,
    queue: &'a Queue,
    bytes: u64,
}
fn number(v: &Value) -> usize {
    v.as_u64().unwrap() as usize
}
fn scalar(v: &Value) -> f32 {
    v.as_f64().unwrap() as f32
}
fn array<const N: usize>(v: &Value) -> [f32; N] {
    std::array::from_fn(|i| scalar(&v[i]))
}
pub fn vec3(v: &Value) -> V {
    array::<3>(v).into()
}
impl Reader<'_> {
    fn read<T: bytemuck::Pod>(&mut self, n: &Value) -> Vec<T> {
        if n.is_null() {
            return vec![];
        }
        let mut data = vec![T::zeroed(); number(n) / size_of::<T>()];
        assert_eq!(size_of_val(data.as_slice()), number(n));
        self.file
            .read_exact(bytemuck::cast_slice_mut(&mut data))
            .unwrap();
        data
    }
    fn image(&mut self, v: &Value) -> usize {
        if v.is_null() {
            return 0;
        }
        let id = number(&v["id"]) + 1;
        if id < self.images.len() {
            return id;
        }
        assert_eq!(id, self.images.len());
        let (w, h, pixels, format, levels) = if !v["png"].is_null() {
            let bytes = self.read::<u8>(&v["png"]);
            let mut reader = png::Decoder::new(Cursor::new(bytes)).read_info().unwrap();
            let mut pixels = vec![0; reader.output_buffer_size().unwrap()];
            let info = reader.next_frame(&mut pixels).unwrap();
            assert_eq!(info.color_type, png::ColorType::Rgba);
            (
                info.width,
                info.height,
                pixels,
                TextureFormat::Rgba8UnormSrgb,
                info.width.max(info.height).ilog2() + 1,
            )
        } else {
            let w = number(&v["width"]) as u32;
            let h = number(&v["height"]) as u32;
            let bytes = self.read::<u8>(&v["size"]);
            let format = if bytes.len() == (w * h) as usize {
                TextureFormat::R8Unorm
            } else {
                TextureFormat::Rgba8Unorm
            };
            (w, h, bytes, format, 1)
        };
        self.upload(w, h, pixels, format, levels);
        id
    }
    fn upload(
        &mut self,
        mut w: u32,
        mut h: u32,
        mut pixels: Vec<u8>,
        format: TextureFormat,
        levels: u32,
    ) {
        let texture = self.device.create_texture(&TextureDescriptor {
            label: None,
            size: extent(w, h),
            mip_level_count: levels,
            sample_count: 1,
            dimension: TextureDimension::D2,
            format,
            usage: TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST,
            view_formats: &[],
        });
        for mip_level in 0..levels {
            self.bytes += pixels.len() as u64;
            self.queue.write_texture(
                TexelCopyTextureInfo {
                    mip_level,
                    ..texture.as_image_copy()
                },
                &pixels,
                TexelCopyBufferLayout {
                    bytes_per_row: Some(pixels.len() as u32 / h),
                    ..Default::default()
                },
                extent(w, h),
            );
            if mip_level + 1 == levels {
                break;
            }
            let (nw, nh) = ((w / 2).max(1), (h / 2).max(1));
            // Average premultiplied linear colour. Keep transparent sign borders clean.
            for y in 0..nh {
                for x in 0..nw {
                    let mut sum = Vec4::ZERO;
                    for j in 0..2 {
                        for i in 0..2 {
                            let k =
                                4 * ((2 * y + j).min(h - 1) * w + (2 * x + i).min(w - 1)) as usize;
                            let c = Vec4::from_array(std::array::from_fn(|i| {
                                pixels[k + i] as f32 / 255.
                            }));
                            sum += (c.truncate() * c.truncate()).extend(1.) * c.w;
                        }
                    }
                    let k = 4 * (y * nw + x) as usize;
                    for i in 0..3 {
                        pixels[k + i] = ((sum[i] / sum.w.max(0.00001)).sqrt() * 255.).round() as u8
                    }
                    pixels[k + 3] = (sum.w * 63.75).round() as u8;
                }
            }
            w = nw;
            h = nh;
            pixels.truncate((4 * w * h) as usize);
        }
        self.images.push(texture.create_view(&Default::default()));
    }
}
pub fn load(
    folder: &Path,
    scene: &Value,
    device: &Device,
    queue: &Queue,
    layout: &BindGroupLayout,
    shared: Option<&TextureView>,
) -> Scene {
    let mut r = Reader {
        file: BufReader::new(File::open(folder.join("scene.bin")).unwrap()),
        device,
        queue,
        images: vec![],
        bytes: 0,
    };
    r.upload(1, 1, vec![255; 4], TextureFormat::Rgba8Unorm, 1);
    let mut mask_texture = None;
    let mut atlas = None;
    let mut batches = vec![];
    for d in scene["meshes"].as_array().unwrap() {
        let [mut tex, badge, land, palette, edges, mask] =
            ["texture", "badge", "land", "palette", "edges", "mask"].map(|k| r.image(&d[k]));
        let pos = r.read::<[f32; 3]>(&d["pos"]);
        let normals = r.read::<[f32; 3]>(&d["normal"]);
        let colors = r.read::<[f32; 4]>(&d["colors"]);
        let uv = r.read::<[f32; 2]>(&d["uv"]);
        let field = r.read::<[f32; 4]>(&d["field"]);
        let indices = r.read::<u32>(&d["index"]);
        let mut instances = r.read::<[f32; 16]>(&d["instances"]);
        if instances.is_empty() {
            instances.push([
                1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 1., 1., 1., 1.,
            ])
        }
        let model = Mat4::from_cols_array(&array(&d["matrix"]));
        let mut low = V::splat(f32::INFINITY);
        let mut high = -low;
        let mut vertices = Vec::with_capacity(pos.len() * 16);
        for (i, p) in pos.iter().enumerate() {
            low = low.min(V::from(*p));
            high = high.max(V::from(*p));
            vertices.extend(*p);
            vertices.extend(normals[i]);
            vertices.extend(colors.get(i).copied().unwrap_or([1.; 4]));
            vertices.extend(uv.get(i).copied().unwrap_or_default());
            vertices.extend(field.get(i).copied().unwrap_or_default());
        }
        let part = d["part"].as_u64().map(|n| n as usize);
        if mask != 0 {
            mask_texture = Some(r.images[mask].texture().clone())
        }
        let flora = !d["flora"].is_null();
        if flora && shared.is_none() {
            atlas = Some(r.images[tex].clone())
        }
        let mut min = V::splat(f32::INFINITY);
        let mut max = -min;
        for data in &instances {
            let mut t = Mat4::from_cols_array(data);
            t.w_axis = Vec4::W;
            let m = model * t.transpose();
            let c = m.transform_point3((low + high) * 0.5);
            let e = (high - low) * 0.5;
            let half =
                (m.x_axis.abs() * e.x + m.y_axis.abs() * e.y + m.z_axis.abs() * e.z).truncate();
            min = min.min(c - half);
            max = max.max(c + half);
        }
        let name = d["name"].as_str().unwrap();
        let display = d["light"] == true && pos.len() == 4 && d["instances"].is_number();
        let balcony = display && name.starts_with("Parvekkeet ");
        let alpha = if balcony { 0.56 } else { scalar(&d["alpha"]) };
        let cut = scalar(&d["cut"]);
        let kind = if balcony {
            12.
        } else if display && name.starts_with("Kivitalot ") {
            11.
        } else if land != 0 {
            if mask != 0 {
                2.
            } else if edges != 0 {
                3.
            } else {
                1.
            }
        } else if badge != 0 {
            tex = badge;
            4.
        } else if !field.is_empty() {
            5.
        } else if !d["flora"].is_null() {
            6. + scalar(&d["flora"])
        } else {
            0.
        };
        let extra = if land != 0 {
            vec3(&d["origin"])
        } else if badge != 0 {
            vec3(&d["ink"])
        } else {
            V::ZERO
        };
        let repeat = if d["repeat"].is_null() {
            [1.; 2]
        } else {
            array(&d["repeat"])
        };
        let mut params = model.to_cols_array().to_vec();
        params.extend(vec3(&d["color"]).extend(alpha).to_array());
        params.extend(extra.extend(kind).to_array());
        params.extend([
            repeat[0],
            repeat[1],
            if d["flip"] == true { 1. } else { 0. },
            cut,
        ]);
        params.extend([
            if d["light"] == true { 1. } else { 0. },
            if d["gloss"] == true { 1. } else { 0. },
            part.map_or(-1., |i| i as f32),
            if d["bellows"] == true { 1. } else { 0. },
        ]);
        params.extend(
            if d["door"].is_array() {
                vec3(&d["door"])
            } else {
                V::ZERO
            }
            .extend(0.)
            .to_array(),
        );
        let uniform = buffer(device, &params, BufferUsages::UNIFORM);
        let mut entries = vec![entry(0, uniform.as_entire_binding())];
        for (i, t) in [tex, land, palette, edges, mask].iter().enumerate() {
            entries.push(entry(
                i as u32 + 1,
                BindingResource::TextureView(if i == 0 && flora {
                    shared.unwrap_or(&r.images[*t])
                } else {
                    &r.images[*t]
                }),
            ))
        }
        let group = device.create_bind_group(&BindGroupDescriptor {
            label: None,
            layout,
            entries: &entries,
        });
        r.bytes +=
            (vertices.len() * 4 + indices.len() * 4 + instances.len() * 64 + params.len() * 4)
                as u64;
        batches.push(Batch {
            part,
            cell: d["key"].as_str().map(cell),
            group,
            vertex: buffer(device, &vertices, BufferUsages::VERTEX),
            index: buffer(device, &indices, BufferUsages::INDEX),
            instance: buffer(device, &instances, BufferUsages::VERTEX),
            count: indices.len() as u32,
            copies: instances.len() as u32,
            center: (min + max) * 0.5,
            radius: (max - min) * 0.5,
            casts: d["shadow"] == true,
            mirror: land == 0,
            alpha: alpha < 1.,
            cut: cut > 0.,
        });
    }
    assert_eq!(r.file.read(&mut [0]).unwrap(), 0);
    Scene {
        batches,
        bytes: r.bytes,
        mask: mask_texture,
        atlas,
    }
}
