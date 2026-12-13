mod city;
use glam::{Mat4 as M, Vec3 as V, vec3};
use std::{fs::File, io::Write, time::Instant};
use wgpu::{
    util::{BufferInitDescriptor, DeviceExt},
    *,
};

const W: u32 = 1440;
const H: u32 = 900;
const FORMAT: TextureFormat = TextureFormat::Rgba8Unorm;
const DEPTH: TextureFormat = TextureFormat::Depth32Float;
const SAMPLES: u32 = 4;
const OUT: &str = ".local/rust";
fn millis(t: Instant) -> f64 {
    t.elapsed().as_secs_f64() * 1000.
}
fn buffer(device: &Device, data: &[u8], usage: BufferUsages) -> Buffer {
    device.create_buffer_init(&BufferInitDescriptor {
        label: None,
        usage,
        contents: data,
    })
}

struct Batch {
    center: V,
    verts: Buffer,
    terrain: u32,
    solid: u32,
    count: u32,
}
struct Stage {
    pipe: RenderPipeline,
    group: BindGroup,
}
struct Render {
    device: Device,
    queue: Queue,
    batches: Vec<Batch>,
    indices: Vec<(Buffer, u32)>,
    uniform: Buffer,
    shadow: Stage,
    reflection: Stage,
    water: Stage,
    city: Stage,
    tree_stages: [Stage; 3],
    output: Texture,
    shadow_map: TextureView,
    mirror: TextureView,
    reflect_depth: TextureView,
    depth: TextureView,
    msaa: TextureView,
}
impl Render {
    fn new(mut cells: Vec<city::Cell>) -> Self {
        let t = Instant::now();
        let instance = Instance::new(&InstanceDescriptor {
            backends: Backends::PRIMARY,
            ..Default::default()
        });
        let adapter =
            pollster::block_on(instance.request_adapter(&RequestAdapterOptions::default()))
                .unwrap();
        let info = adapter.get_info();
        println!(
            "{:?} {} {:?} 1440x900 x{}",
            info.backend, info.name, info.device_type, SAMPLES
        );
        #[cfg(target_os = "macos")]
        assert_eq!(info.backend, Backend::Metal);
        let (device, queue) = pollster::block_on(adapter.request_device(&DeviceDescriptor {
            required_limits: Limits {
                max_buffer_size: 512 << 20,
                max_storage_buffer_binding_size: 512 << 20,
                ..Default::default()
            },
            ..Default::default()
        }))
        .unwrap();
        let shader = device.create_shader_module(include_wgsl!("city.wgsl"));
        let texture = |width, height, sample_count, format, usage| {
            device.create_texture(&TextureDescriptor {
                label: None,
                size: Extent3d {
                    width,
                    height,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count,
                dimension: TextureDimension::D2,
                format,
                usage: TextureUsages::RENDER_ATTACHMENT | usage,
                view_formats: &[],
            })
        };
        let view = |t: Texture| t.create_view(&Default::default());
        let shadow_map = view(texture(
            2048,
            2048,
            1,
            DEPTH,
            TextureUsages::TEXTURE_BINDING,
        ));
        let mirror = view(texture(
            W / 2,
            H / 2,
            1,
            FORMAT,
            TextureUsages::TEXTURE_BINDING,
        ));
        let reflect_depth = view(texture(W / 2, H / 2, 1, DEPTH, TextureUsages::empty()));
        let output = texture(W, H, 1, FORMAT, TextureUsages::COPY_SRC);
        let msaa = view(texture(W, H, SAMPLES, FORMAT, TextureUsages::empty()));
        let depth = view(texture(W, H, SAMPLES, DEPTH, TextureUsages::empty()));
        let uniform = buffer(
            &device,
            &[0; 224],
            BufferUsages::UNIFORM | BufferUsages::COPY_DST,
        );
        let sampler = device.create_sampler(&SamplerDescriptor {
            mag_filter: FilterMode::Linear,
            min_filter: FilterMode::Linear,
            compare: Some(CompareFunction::LessEqual),
            ..Default::default()
        });
        let linear = device.create_sampler(&SamplerDescriptor {
            mag_filter: FilterMode::Linear,
            min_filter: FilterMode::Linear,
            ..Default::default()
        });
        let build = |vs: &str, fs: &str, count, entries: &[BindGroupEntry]| {
            let shadow = fs == "shade_depth";
            let bufs = [VertexBufferLayout {
                array_stride: 24,
                step_mode: if vs.starts_with("tree") {
                    VertexStepMode::Instance
                } else {
                    VertexStepMode::Vertex
                },
                attributes: &vertex_attr_array![0=>Float32x3,1=>Uint32,2=>Float32x2],
            }];
            let targets = [Some(FORMAT.into())];
            let pipe = device.create_render_pipeline(&RenderPipelineDescriptor {
                label: Some(fs),
                layout: None,
                vertex: VertexState {
                    module: &shader,
                    entry_point: Some(vs),
                    buffers: if vs == "screen" { &[] } else { &bufs },
                    compilation_options: Default::default(),
                },
                fragment: Some(FragmentState {
                    module: &shader,
                    entry_point: Some(fs),
                    targets: if shadow { &[] } else { &targets },
                    compilation_options: Default::default(),
                }),
                primitive: Default::default(),
                depth_stencil: Some(DepthStencilState {
                    format: DEPTH,
                    depth_write_enabled: true,
                    depth_compare: CompareFunction::LessEqual,
                    stencil: Default::default(),
                    bias: if shadow {
                        DepthBiasState {
                            constant: 2,
                            slope_scale: 1.75,
                            clamp: 0.,
                        }
                    } else {
                        Default::default()
                    },
                }),
                multisample: MultisampleState {
                    count,
                    ..Default::default()
                },
                multiview: None,
                cache: None,
            });
            let group = device.create_bind_group(&BindGroupDescriptor {
                label: None,
                layout: &pipe.get_bind_group_layout(0),
                entries,
            });
            Stage { pipe, group }
        };
        let u = BindGroupEntry {
            binding: 0,
            resource: uniform.as_entire_binding(),
        };
        let shadow = build("sun_view", "shade_depth", 1, std::slice::from_ref(&u));
        let water = build(
            "screen",
            "sea",
            SAMPLES,
            &[
                u.clone(),
                BindGroupEntry {
                    binding: 4,
                    resource: BindingResource::TextureView(&mirror),
                },
                BindGroupEntry {
                    binding: 5,
                    resource: BindingResource::Sampler(&linear),
                },
            ],
        );
        println!("device + first pipelines {:.1} ms", millis(t));
        let t = Instant::now();
        let indices = [1, 4, 12]
            .map(|step| {
                let mut data = Vec::new();
                for z in (0..192u32).step_by(step) {
                    for x in (0..192u32).step_by(step) {
                        let a = x + z * 193;
                        let b = a + step as u32;
                        let c = a + 193 * step as u32;
                        let d = c + step as u32;
                        data.extend([a, c, b, b, c, d].map(|x| x as u16));
                    }
                }
                (
                    buffer(&device, bytemuck::cast_slice(&data), BufferUsages::INDEX),
                    data.len() as u32,
                )
            })
            .into();
        let mut atlas = vec![];
        let mut batches = vec![];
        let mut size = 0;
        for mut cell in cells.drain(..) {
            let mut v = cell.terrain;
            for a in &mut v {
                a[3] |= (atlas.len() / 4) as u32;
            }
            atlas.append(&mut cell.ground);
            let terrain = v.len() as u32;
            v.append(&mut cell.mesh);
            let solid = v.len() as u32;
            v.append(&mut cell.trees);
            let count = v.len() as u32;
            size += v.len() * 24;
            let verts = buffer(&device, bytemuck::cast_slice(&v), BufferUsages::VERTEX);
            batches.push(Batch {
                center: cell.center,
                verts,
                terrain,
                solid,
                count,
            });
        }
        println!(
            "buffers {:.1} MB + {:.1} MB land {:.1} ms",
            size as f64 / 1e6,
            atlas.len() as f64 / 1e6,
            millis(t)
        );
        let atlas = buffer(&device, &atlas, BufferUsages::STORAGE);
        let entries = [
            u.clone(),
            BindGroupEntry {
                binding: 1,
                resource: atlas.as_entire_binding(),
            },
            BindGroupEntry {
                binding: 2,
                resource: BindingResource::TextureView(&shadow_map),
            },
            BindGroupEntry {
                binding: 3,
                resource: BindingResource::Sampler(&sampler),
            },
        ];
        let reflection = build("reflected", "shade", 1, &entries);
        let city = build("camera", "shade", SAMPLES, &entries);
        let tree_stages = [
            build("tree_depth", "shade_depth", 1, &[u]),
            build("tree_reflected", "shade", 1, &entries),
            build("tree_camera", "shade", SAMPLES, &entries),
        ];
        Self {
            tree_stages,
            device,
            queue,
            batches,
            indices,
            uniform,
            shadow,
            reflection,
            water,
            city,
            output,
            shadow_map,
            mirror,
            reflect_depth,
            depth,
            msaa,
        }
    }

    fn render(&self, eye: V, look: V, fov: f32, time: f32, sunset: bool) -> u32 {
        let mut calls = 0;
        let vp = M::perspective_rh(fov.to_radians(), W as f32 / H as f32, 0.12, 5000.)
            * M::look_at_rh(eye, look, V::Y);
        let sun = if sunset {
            vec3(-0.88, 0.115, -0.47)
        } else {
            vec3(0.64, 0.60, 0.47)
        }
        .normalize();
        let dir = (look - eye).normalize();
        let focus = eye + dir * 80.;
        let light = M::orthographic_rh(-175., 175., -175., 175., 0.1, 900.)
            * M::look_at_rh(focus + sun * 450., focus, V::Y);
        let data = [
            vp.to_cols_array().as_slice(),
            light.to_cols_array().as_slice(),
            vp.inverse().to_cols_array().as_slice(),
            &eye.extend(time).to_array(),
            &sun.extend(if sunset { 1. } else { 0. }).to_array(),
        ]
        .concat();
        self.queue
            .write_buffer(&self.uniform, 0, bytemuck::cast_slice(&data));
        let mut enc = self.device.create_command_encoder(&Default::default());
        let out = self.output.create_view(&Default::default());
        let mut visible: Vec<_> = self
            .batches
            .iter()
            .map(|b| {
                let v = b.center - eye;
                (v.length(), v.dot(dir), b)
            })
            .collect();
        visible.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for (i, (stage, color, depth)) in [
            (&self.shadow, None, &self.shadow_map),
            (&self.reflection, Some(&self.mirror), &self.reflect_depth),
            (&self.city, Some(&self.msaa), &self.depth),
        ]
        .into_iter()
        .enumerate()
        {
            let attachments = [color.map(|view| RenderPassColorAttachment {
                view,
                depth_slice: None,
                resolve_target: (i == 2).then_some(&out),
                ops: Operations {
                    load: LoadOp::Clear(Color::TRANSPARENT),
                    store: StoreOp::Store,
                },
            })];
            let mut pass = enc.begin_render_pass(&RenderPassDescriptor {
                label: None,
                color_attachments: if i == 0 { &[] } else { &attachments },
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: depth,
                    depth_ops: Some(Operations {
                        load: LoadOp::Clear(1.),
                        store: if i == 0 {
                            StoreOp::Store
                        } else {
                            StoreOp::Discard
                        },
                    }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            if i == 2 {
                pass.set_pipeline(&self.water.pipe);
                pass.set_bind_group(0, &self.water.group, &[]);
                pass.draw(0..3, 0..1);
                calls += 1;
            }
            pass.set_pipeline(&stage.pipe);
            pass.set_bind_group(0, &stage.group, &[]);
            for &(dist, along, b) in &visible {
                if dist > [450., 1750., 2700.][i] {
                    break;
                }
                if i != 0 && along < dist * 0.57 - 225. {
                    continue;
                }
                pass.set_vertex_buffer(0, b.verts.slice(..));
                if b.terrain > 0 {
                    let lod = if dist < 335. {
                        0
                    } else if dist < 750. {
                        1
                    } else {
                        2
                    };
                    let (buf, n) = &self.indices[lod];
                    pass.set_index_buffer(buf.slice(..), IndexFormat::Uint16);
                    pass.draw_indexed(0..*n, 0, 0..1);
                    calls += 1;
                }
                let end = b.solid;
                if end > b.terrain {
                    pass.draw(b.terrain..end, 0..1);
                    calls += 1;
                }
            }
            let trees = &self.tree_stages[i];
            pass.set_pipeline(&trees.pipe);
            pass.set_bind_group(0, &trees.group, &[]);
            for &(dist, along, b) in &visible {
                if dist > if i == 0 { 420. } else { 1050. } {
                    break;
                }
                if (i != 0 && along < dist * 0.57 - 225.) || b.count == b.solid {
                    continue;
                }
                pass.set_vertex_buffer(0, b.verts.slice(..));
                let vertices = if dist < 240. {
                    144
                } else if dist < 480. {
                    48
                } else {
                    12
                };
                pass.draw(0..vertices, b.solid..b.count);
                calls += 1;
            }
        }
        self.queue.submit([enc.finish()]);
        self.device.poll(PollType::Wait).unwrap();
        calls
    }
    fn capture(&self, name: &str) {
        let pitch = (W * 4).next_multiple_of(256);
        let dst = self.device.create_buffer(&BufferDescriptor {
            label: None,
            size: (pitch * H) as u64,
            usage: BufferUsages::MAP_READ | BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let mut encoder = self.device.create_command_encoder(&Default::default());
        encoder.copy_texture_to_buffer(
            self.output.as_image_copy(),
            TexelCopyBufferInfo {
                buffer: &dst,
                layout: TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(pitch),
                    rows_per_image: None,
                },
            },
            self.output.size(),
        );
        self.queue.submit([encoder.finish()]);
        dst.slice(..).map_async(MapMode::Read, |r| r.unwrap());
        self.device.poll(PollType::Wait).unwrap();
        let bytes = dst.slice(..).get_mapped_range();
        let rgba: Vec<_> = bytes
            .chunks_exact(pitch as usize)
            .flat_map(|r| &r[..(W * 4) as usize])
            .copied()
            .collect();
        let mut encoder =
            png::Encoder::new(File::create(format!("{OUT}/{name}.png")).unwrap(), W, H);
        encoder.set_color(png::ColorType::Rgba);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&rgba)
            .unwrap();
    }
}

fn main() {
    let start = Instant::now();
    let render = Render::new(city::load());
    println!("startup {:.1} ms", millis(start));
    let n = std::env::args()
        .nth(1)
        .map(|s| s.parse::<usize>().unwrap())
        .unwrap_or(0);
    for (name, eye, look, fov, sunset) in [
        (
            "square",
            vec3(-61., 8., -106.),
            vec3(-105., 7., -210.),
            52.,
            false,
        ),
        (
            "sunset",
            vec3(3357., 12., -274.),
            vec3(3104., 54., -486.),
            40.,
            true,
        ),
        (
            "deck",
            vec3(3048., 26.8, -537.),
            vec3(3133., 32., -485.),
            57.,
            false,
        ),
    ] {
        let t = Instant::now();
        let calls = render.render(eye, look, fov, 80., sunset);
        println!("{name} {:.2} ms {calls} draws", millis(t));
        render.capture(name);
        if n > 1 {
            for _ in 0..30 {
                render.render(eye, look, fov, 80., sunset);
            }
            let mut samples = vec![];
            for i in 0..180 {
                let t = Instant::now();
                render.render(eye, look, fov, 80. + i as f32 / 60., sunset);
                samples.push((i, 0., millis(t), calls));
            }
            report(name, samples);
        }
    }
    for key in ["12-0", "12-1"] {
        let route = city::Route::load(key);
        let draw = |s, t| {
            let offset = V::Y * 2.7;
            render.render(
                route.at(s) + offset,
                route.at(s + 16.) + offset,
                52.,
                t,
                false,
            )
        };
        for s in [100., 7490., 1850., 3900.] {
            draw(s, 0.);
            render.capture(&format!("{key}-{s}"));
        }
        if n < 2 {
            continue;
        }
        for _ in 0..30 {
            draw(route.first, 0.);
        }
        let mut frames = Vec::new();
        let mut csv = File::create(format!("{OUT}/{key}.csv")).unwrap();
        writeln!(csv, "frame,metres,ms,draws").unwrap();
        for i in 0..n {
            let s = route.first + (route.last - route.first) * i as f32 / (n - 1) as f32;
            let t = Instant::now();
            let calls = draw(s, (s - route.first) / 15.);
            frames.push((i, s, millis(t), calls));
        }
        for (i, s, ms, calls) in &frames {
            writeln!(csv, "{i},{s},{ms},{calls}").unwrap();
        }
        report(key, frames);
    }
}
fn report(key: &str, mut frames: Vec<(usize, f32, f64, u32)>) {
    let n = frames.len();
    frames.sort_by(|a, b| a.2.total_cmp(&b.2));
    let pct = |p: usize| frames[(n * p).div_ceil(100) - 1].2;
    let over = |ms| frames.iter().filter(|x| x.2 > ms).count();
    println!(
        "{key} n={n} {:.2} fps p50 {:.2} p95 {:.2} p99 {:.2} worst {:?} >33 {} >50 {}",
        1000. * n as f64 / frames.iter().map(|v| v.2).sum::<f64>(),
        pct(50),
        pct(95),
        pct(99),
        frames.last().unwrap(),
        over(33.),
        over(50.)
    );
}
