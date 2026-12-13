#![recursion_limit = "256"]
mod fixture;
mod journey;
mod stream;
mod window;
use fixture::planes;
use glam::{Mat4, Vec3 as V};
use journey::Journey;
use serde_json::{Value, json};
use std::collections::BTreeSet;
use std::{
    fs::{self, File},
    path::Path,
    time::Instant,
};
use stream::{Cell, Stream, cell, metadata};
use wgpu::{util::DeviceExt, *};
const W: u32 = 1440;
const H: u32 = 900;
const HDR: TextureFormat = TextureFormat::Rgba16Float;
const DEPTH: TextureFormat = TextureFormat::Depth32Float;
const OUT: TextureFormat = TextureFormat::Rgba8UnormSrgb;
fn extent(width: u32, height: u32) -> Extent3d {
    Extent3d {
        width,
        height,
        depth_or_array_layers: 1,
    }
}
fn buffer<T: bytemuck::Pod>(d: &Device, data: &[T], usage: BufferUsages) -> Buffer {
    d.create_buffer_init(&util::BufferInitDescriptor {
        label: None,
        contents: bytemuck::cast_slice(data),
        usage,
    })
}
fn entry(binding: u32, resource: BindingResource) -> BindGroupEntry {
    BindGroupEntry { binding, resource }
}
fn layout(d: &Device, types: &[BindingType]) -> BindGroupLayout {
    d.create_bind_group_layout(&BindGroupLayoutDescriptor {
        label: None,
        entries: &types
            .iter()
            .enumerate()
            .map(|(i, ty)| BindGroupLayoutEntry {
                binding: i as u32,
                visibility: ShaderStages::VERTEX_FRAGMENT,
                ty: *ty,
                count: None,
            })
            .collect::<Vec<_>>(),
    })
}
fn group(d: &Device, l: &BindGroupLayout, items: &[BindingResource]) -> BindGroup {
    d.create_bind_group(&BindGroupDescriptor {
        label: None,
        layout: l,
        entries: &items
            .iter()
            .enumerate()
            .map(|(i, r)| entry(i as u32, r.clone()))
            .collect::<Vec<_>>(),
    })
}
fn read(d: &Device, b: &Buffer) -> Vec<u8> {
    b.slice(..).map_async(MapMode::Read, |r| r.unwrap());
    d.poll(PollType::Wait).unwrap();
    b.slice(..).get_mapped_range().to_vec()
}
fn summary(mut a: Vec<f64>) -> Value {
    if a.is_empty() {
        return Value::Null;
    }
    a.sort_by(f64::total_cmp);
    let q = |p: usize| a[(a.len() * p).div_ceil(100) - 1];
    json!({"p50":q(50),"p95":q(95),"p99":q(99),"worst":q(100),"over33":a.iter().filter(|&&t|t>33.).count(),"over50":a.iter().filter(|&&t|t>50.).count(),"n":a.len()})
}
#[cfg(unix)]
fn peak_rss_bytes() -> Option<u64> {
    let mut stat = std::mem::MaybeUninit::zeroed();
    // SAFETY: getrusage initialises the entire rusage on success.
    let status = unsafe { libc::getrusage(libc::RUSAGE_SELF, stat.as_mut_ptr()) };
    if status != 0 {
        return None;
    }
    let rss = unsafe { stat.assume_init() }.ru_maxrss;
    Some(rss as u64 * if cfg!(target_os = "macos") { 1 } else { 1024 })
}
#[cfg(not(unix))]
fn peak_rss_bytes() -> Option<u64> {
    None
}

fn ms(t: Instant) -> f64 {
    t.elapsed().as_secs_f64() * 1000.
}
fn main() {
    let start = Instant::now();
    let args: Vec<_> = std::env::args().collect();
    let opt = |k: &str, default: &str| {
        args.windows(2)
            .find(|a| a[0] == k)
            .map(|a| a[1].clone())
            .unwrap_or_else(|| default.into())
    };
    let flag = |k: &str| args.iter().any(|a| a == k);
    let route = opt("--route", "12-0");
    assert!(matches!(route.as_str(), "12-0" | "12-1"));
    let name = opt("--out", "sample");
    assert!(
        name.chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
            && !name.is_empty()
    );
    let dest = Path::new(".local/matka").join(name);
    let folder = Path::new(".local/matka/data");
    let manifest: Value = serde_json::from_slice(
        &fs::read(folder.join("manifest.json")).expect("Run export.py first"),
    )
    .unwrap();
    let mode_name = opt("--sky", "day");
    let (mode, sun, exposure) = match mode_name.as_str() {
        "sunset" => (1., [-0.91, 0.12, -0.44], 0.66),
        "rain" => (2., [-0.5, 0.38, -0.81], 0.65),
        "day" => (4., [-0.5, 0.47, -0.81], 0.71),
        _ => panic!("Use day, rain or sunset"),
    };
    let sun = V::from(sun).normalize();
    let planar = mode == 1.;
    let view_name = opt("--view", "front");
    let mut view = view_name.as_str();
    let policy = opt("--cache", "stream");
    assert!(matches!(policy.as_str(), "warm" | "stream" | "sync"));
    let interactive = flag("--play");
    let windowed = flag("--window") || flag("--passive") || interactive;
    let n: usize = opt("--frames", if interactive { "36000" } else { "360" })
        .parse()
        .unwrap();
    assert!(n > 0 && (n <= 4096 || interactive));
    let mut dt: f64 = opt("--step", "0.016666666666666666").parse().unwrap();
    assert!(dt.is_finite() && dt >= 0. && dt <= 4.);
    let instance = Instance::new(&InstanceDescriptor {
        backends: Backends::PRIMARY,
        ..Default::default()
    });
    let mut display = windowed.then(|| window::Display::new(&instance, flag("--passive")));
    let adapter = pollster::block_on(instance.request_adapter(&RequestAdapterOptions {
        compatible_surface: display.as_ref().map(|w| &w.surface),
        power_preference: PowerPreference::HighPerformance,
        ..Default::default()
    }))
    .unwrap();
    let info = adapter.get_info();
    println!("{} {:?} {view}", info.name, info.backend);
    let features = adapter.features() & Features::TIMESTAMP_QUERY;
    let (d, queue) = pollster::block_on(adapter.request_device(&DeviceDescriptor {
        required_features: features,
        ..Default::default()
    }))
    .unwrap();
    let shader = d.create_shader_module(include_wgsl!("scene.wgsl"));
    let uniform = BindingType::Buffer {
        ty: BufferBindingType::Uniform,
        has_dynamic_offset: false,
        min_binding_size: None,
    };
    let texture = |sample_type| BindingType::Texture {
        sample_type,
        view_dimension: TextureViewDimension::D2,
        multisampled: false,
    };
    let color = texture(TextureSampleType::Float { filterable: true });
    let globals = layout(
        &d,
        &[
            uniform,
            texture(TextureSampleType::Depth),
            BindingType::Sampler(SamplerBindingType::Comparison),
            color,
            BindingType::Sampler(SamplerBindingType::Filtering),
            BindingType::Sampler(SamplerBindingType::Filtering),
        ],
    );
    let material = layout(&d, &[uniform, color, color, color, color, color]);
    let scene_layout = d.create_pipeline_layout(&PipelineLayoutDescriptor {
        label: None,
        bind_group_layouts: &[&globals, &material],
        push_constant_ranges: &[],
    });
    let simple_layout = d.create_pipeline_layout(&PipelineLayoutDescriptor {
        label: None,
        bind_group_layouts: &[&globals],
        push_constant_ranges: &[],
    });
    let make = |vs: &str,
                fs: &str,
                count,
                format: Option<TextureFormat>,
                blend: bool,
                mesh: bool| {
        let shadow = format.is_none();
        let post = fs == "post";
        let buffers = [
            VertexBufferLayout {
                array_stride: 64,
                step_mode: VertexStepMode::Vertex,
                attributes: &vertex_attr_array![0=>Float32x3,1=>Float32x3,2=>Float32x4,3=>Float32x2,4=>Float32x4],
            },
            VertexBufferLayout {
                array_stride: 64,
                step_mode: VertexStepMode::Instance,
                attributes: &vertex_attr_array![5=>Float32x4,6=>Float32x4,7=>Float32x4,8=>Float32x4],
            },
        ];
        let targets: Vec<_> = format
            .map(|format| {
                Some(ColorTargetState {
                    format,
                    blend: blend.then_some(BlendState::ALPHA_BLENDING),
                    write_mask: if blend && mode == 2. {
                        ColorWrites::COLOR
                    } else {
                        ColorWrites::ALL
                    },
                })
            })
            .into_iter()
            .collect();
        d.create_render_pipeline(&RenderPipelineDescriptor {
            label: Some(fs),
            layout: if post {
                None
            } else if mesh {
                Some(&scene_layout)
            } else {
                Some(&simple_layout)
            },
            vertex: VertexState {
                module: &shader,
                entry_point: Some(vs),
                buffers: if mesh { &buffers } else { &[] },
                compilation_options: Default::default(),
            },
            fragment: (!fs.is_empty()).then_some(FragmentState {
                module: &shader,
                entry_point: Some(fs),
                targets: &targets,
                compilation_options: Default::default(),
            }),
            primitive: Default::default(),
            depth_stencil: (!post).then_some(DepthStencilState {
                format: DEPTH,
                depth_write_enabled: !blend && fs != "sky",
                depth_compare: if shadow {
                    CompareFunction::LessEqual
                } else {
                    CompareFunction::GreaterEqual
                },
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
        })
    };
    let solid_depth = make("vertex", "", 1, None, false, true);
    let cut_depth = make("vertex", "cutout", 1, None, false, true);
    let pipelines = [1, 4].map(|n| {
        [
            make("vertex", "surface", n, Some(HDR), false, true),
            make("vertex", "surface", n, Some(HDR), true, true),
            make("screen", "sky", n, Some(HDR), false, false),
        ]
    });
    let sea = make("ocean", "water", 4, Some(HDR), false, false);
    let post = make("screen", "post", 1, Some(OUT), false, false);
    let present = display.as_mut().map(|w| {
        make(
            "screen",
            "post",
            1,
            Some(w.configure(&d, &adapter)),
            false,
            false,
        )
    });
    let target = |w, h, format, sample_count| {
        d.create_texture(&TextureDescriptor {
            label: None,
            size: extent(w, h),
            mip_level_count: 1,
            sample_count,
            dimension: TextureDimension::D2,
            format,
            usage: TextureUsages::RENDER_ATTACHMENT
                | if format == OUT {
                    TextureUsages::COPY_SRC
                } else {
                    TextureUsages::TEXTURE_BINDING
                },
            view_formats: &[],
        })
    };
    let attachment = |w, h, f, n| target(w, h, f, n).create_view(&Default::default());
    let shadow = attachment(3072, 3072, DEPTH, 1);
    let dummy_depth = attachment(1, 1, DEPTH, 1);
    let mirror = attachment(864, 540, HDR, 1);
    let mirror_depth = attachment(864, 540, DEPTH, 1);
    let dummy_color = attachment(1, 1, HDR, 1);
    let depth = attachment(W, H, DEPTH, 4);
    let msaa = attachment(W, H, HDR, 4);
    let resolved = attachment(W, H, HDR, 1);
    let output = target(W, H, OUT, 1);
    let output_view = output.create_view(&Default::default());
    let pcf = d.create_sampler(&SamplerDescriptor {
        compare: Some(CompareFunction::LessEqual),
        mag_filter: FilterMode::Linear,
        min_filter: FilterMode::Linear,
        ..Default::default()
    });
    let linear = SamplerDescriptor {
        mag_filter: FilterMode::Linear,
        min_filter: FilterMode::Linear,
        mipmap_filter: FilterMode::Linear,
        ..Default::default()
    };
    let clamp = d.create_sampler(&linear);
    let repeat = d.create_sampler(&SamplerDescriptor {
        address_mode_u: AddressMode::Repeat,
        address_mode_v: AddressMode::Repeat,
        anisotropy_clamp: 4,
        ..linear
    });
    use BindingResource::{Sampler as Samp, TextureView as Tex};
    let ub = [0, 1, 2].map(|_| {
        buffer(
            &d,
            &[0f32; 148],
            BufferUsages::UNIFORM | BufferUsages::COPY_DST,
        )
    });
    let groups = [0, 1, 2].map(|i| {
        group(
            &d,
            &globals,
            &[
                ub[i].as_entire_binding(),
                Tex(if i == 0 { &dummy_depth } else { &shadow }),
                Samp(&pcf),
                Tex(if i == 2 { &mirror } else { &dummy_color }),
                Samp(&repeat),
                Samp(&clamp),
            ],
        )
    });
    let base_path = folder.join("base");
    let base = fixture::load(
        &base_path,
        &metadata(&base_path),
        &d,
        &queue,
        &material,
        None,
    );
    let horizon_path = folder.join("horizon");
    let horizon = fixture::load(
        &horizon_path,
        &metadata(&horizon_path),
        &d,
        &queue,
        &material,
        None,
    );
    let tram_path = folder.join(&route);
    let mut scene = metadata(&tram_path);
    let journey = Journey::new(&mut scene);
    let tram = fixture::load(&tram_path, &scene, &d, &queue, &material, None);
    let from = journey.start(opt("--metres", "0").parse().unwrap());
    if flag("--tour") {
        assert!(n >= 2 && !interactive);
        dt = (journey.end() - from) / (n - 1) as f64;
        assert!(dt <= 4.)
    }
    assert!(
        from <= journey.end()
            && (interactive || from + dt * (n - 1) as f64 <= journey.end() + 1e-6),
        "Requested time exceeds recording"
    );
    let mut stream = Stream::new(folder, &manifest, &d, &queue, &material, &base, &horizon);
    let mut pinned = BTreeSet::new();
    if policy == "warm" {
        assert!(!interactive);
        for i in 0..n {
            pinned.extend(
                stream.wanted(
                    journey.pose(from + i as f64 * dt).parts[2]
                        .w_axis
                        .truncate(),
                ),
            );
            assert!(pinned.len() <= 24, "Warm comparison must fit in 24 cells");
        }
    }
    let static_ms = ms(start);
    stream.update(
        &queue,
        journey.pose(from).parts[2].w_axis.truncate(),
        -1,
        true,
        &pinned,
    );
    let plane = glam::Vec4::new(0., 1., 0., -0.2);
    let normal = V::Y;
    let bind_post = |pipe: &RenderPipeline| {
        group(
            &d,
            &pipe.get_bind_group_layout(0),
            &[
                ub[2].as_entire_binding(),
                Tex(&resolved),
                Tex(&depth),
                Samp(&clamp),
                Tex(&shadow),
                Samp(&pcf),
            ],
        )
    };
    let post_group = bind_post(&post);
    let window_group = present.as_ref().map(bind_post);
    let timer = (!features.is_empty() && !interactive).then(|| {
        d.create_query_set(&QuerySetDescriptor {
            label: None,
            ty: QueryType::Timestamp,
            count: (2 * n) as u32,
        })
    });
    let alloc = |size, usage| {
        d.create_buffer(&BufferDescriptor {
            label: None,
            size,
            usage,
            mapped_at_creation: false,
        })
    };
    let queries = alloc(
        (16 * n).max(16) as u64,
        BufferUsages::QUERY_RESOLVE | BufferUsages::COPY_SRC,
    );
    let staging = |size| alloc(size, BufferUsages::MAP_READ | BufferUsages::COPY_DST);
    let times = staging(queries.size());
    let pitch = (4 * W).next_multiple_of(256);
    let pixels = staging((pitch * H) as u64);
    let setup = start.elapsed().as_secs_f64() * 1000.;
    let mut intervals = Vec::with_capacity(n);
    let mut draws = [0; 3]; // shadow, optional reflection, main

    let mut samples = vec![];
    let mut startup = 0.;
    let mut time = from;
    let mut last = Instant::now();
    let mut loaded = vec![];
    let mut quiet = vec![];
    let mut busy = vec![];
    let mut requested = false;
    let mut clock = Instant::now();
    // The first pass compiles and presents the initial pose. One extra
    // offscreen frame after measurement handles screenshot and timer readback.
    for pass in 0..=n + 1 {
        let i = pass.wrapping_sub(1);
        let capture = pass == n + 1;
        if let Some(w) = &mut display {
            let Some(rate) = w.pump(&d, &mut view) else {
                return;
            };
            if interactive && pass > 1 && !capture {
                time = (time + clock.elapsed().as_secs_f64() * rate).min(journey.end())
            }
        }
        clock = Instant::now();
        if !interactive {
            time = from + i.min(n - 1) as f64 * dt;
            if pass == 0 {
                time = from
            }
        }
        let pose = journey.pose(time);
        let (camera, forward, fov) = pose.camera(view);
        let projection = Mat4::perspective_rh(fov, 1.6, 8000., 0.05);
        let (arrivals, pending, wait) = if capture {
            (0, 0, 0.)
        } else {
            stream.update(
                &queue,
                pose.parts[2].w_axis.truncate(),
                i as i64,
                policy == "sync",
                &pinned,
            )
        };
        let frame = display.as_ref().filter(|_| !capture).map(|w| w.acquire(&d));
        let surface_view = frame
            .as_ref()
            .map(|f| f.texture.create_view(&Default::default()));
        let visible = &stream.visible;
        let mut batches: Vec<_> = base
            .batches
            .iter()
            .chain(&tram.batches)
            .chain(
                horizon
                    .batches
                    .iter()
                    .filter(|b| !visible.contains(&b.cell.unwrap())),
            )
            .chain(visible.iter().flat_map(|k| &stream.active[k].batches))
            .filter(|b| {
                b.part.is_some()
                    || ((b.center - camera).abs() - b.radius)
                        .max(V::ZERO)
                        .length_squared()
                        < if b.cell.is_some() {
                            2250. * 2250.
                        } else {
                            3000. * 3000.
                        }
            })
            .collect();
        let center = |b: &fixture::Batch| {
            b.part
                .map_or(b.center, |i| pose.parts[i].transform_point3(b.center))
        };
        batches.sort_by_key(|b| (b.alpha, center(b).distance_squared(camera).to_bits()));
        let transparent = batches.partition_point(|b| !b.alpha);
        let reflected = forward - 2. * normal.dot(forward) * normal;
        let reach = 125.;
        let focus = camera + forward * reach * 0.42;
        let light = Mat4::orthographic_rh(-reach, reach, -reach, reach, 1., 800.)
            * Mat4::look_to_rh(focus + sun * 400., -sun, V::Y);
        let mirror_camera = camera - 2. * plane.dot(camera.extend(1.)) * normal;
        let vp = projection * Mat4::look_to_rh(camera, forward, V::Y);
        let reflected_vp = projection * Mat4::look_to_rh(mirror_camera, reflected, V::Y);
        let mut encoder = d.create_command_encoder(&Default::default());
        for (j, m) in [light, reflected_vp, vp].into_iter().enumerate() {
            if j == 1 && !planar {
                continue;
            }
            let origin = if j == 1 { mirror_camera } else { camera };
            if j != 0 {
                batches[transparent..].sort_by_key(|b| {
                    std::cmp::Reverse(center(b).distance_squared(origin).to_bits())
                });
            }
            let mut data = m.to_cols_array().to_vec();
            data.extend(light.to_cols_array());
            data.extend(
                (projection
                    * Mat4::look_to_rh(V::ZERO, if j == 1 { reflected } else { forward }, V::Y))
                .inverse()
                .to_cols_array(),
            );
            data.extend(origin.extend(time as f32).to_array());
            data.extend(sun.extend(mode).to_array());
            data.extend([exposure, j as f32, reach, fov]);
            data.extend(plane.to_array());
            for part in pose.parts {
                data.extend(part.to_cols_array());
            }
            data.extend(pose.doors);
            queue.write_buffer(&ub[j], 0, bytemuck::cast_slice(&data));
            let colors = [Some(RenderPassColorAttachment {
                view: if j == 1 { &mirror } else { &msaa },
                resolve_target: (j == 2).then_some(&resolved),
                depth_slice: None,
                ops: Operations {
                    load: LoadOp::Clear(Color::BLACK),
                    store: if j == 2 {
                        StoreOp::Discard
                    } else {
                        StoreOp::Store
                    },
                },
            })];
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                label: None,
                color_attachments: if j == 0 { &[] } else { &colors },
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: [&shadow, &mirror_depth, &depth][j],
                    depth_ops: Some(Operations {
                        load: LoadOp::Clear(if j == 0 { 1. } else { 0. }),
                        store: StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                timestamp_writes: timer.as_ref().filter(|_| j == 0 && i < n).map(|query_set| {
                    RenderPassTimestampWrites {
                        query_set,
                        beginning_of_pass_write_index: Some((2 * i) as u32),
                        end_of_pass_write_index: None,
                    }
                }),
                occlusion_query_set: None,
            });
            pass.set_bind_group(0, &groups[j], &[]);
            let frustum = planes(m);
            draws[j] = 0;
            let [solid, alpha, sky] = &pipelines[j.saturating_sub(1)];
            if j != 0 {
                pass.set_pipeline(sky);
                pass.draw(0..3, 0..1);
                if j == 2 {
                    pass.set_pipeline(&sea);
                    pass.draw(0..6, 0..1)
                }
            }
            let mut previous = None;
            for b in &batches {
                if j == 0 && !b.casts
                    || j == 1 && !b.mirror
                    || b.part.is_none() && !b.visible(&frustum)
                {
                    continue;
                }
                let variant = if j == 0 { b.cut } else { b.alpha };
                if previous != Some(variant) {
                    pass.set_pipeline(match (j, variant) {
                        (0, false) => &solid_depth,
                        (0, true) => &cut_depth,
                        (_, true) => alpha,
                        _ => solid,
                    });
                    previous = Some(variant)
                }
                pass.set_bind_group(1, &b.group, &[]);
                pass.set_vertex_buffer(0, b.vertex.slice(..));
                pass.set_vertex_buffer(1, b.instance.slice(..));
                pass.set_index_buffer(b.index.slice(..), IndexFormat::Uint32);
                pass.draw_indexed(0..b.count, 0, 0..b.copies);
                draws[j] += 1;
            }
        }
        {
            let mut p = encoder.begin_render_pass(&RenderPassDescriptor {
                label: None,
                color_attachments: &[Some(RenderPassColorAttachment {
                    view: surface_view.as_ref().unwrap_or(&output_view),
                    resolve_target: None,
                    depth_slice: None,
                    ops: Operations {
                        load: LoadOp::Clear(Color::BLACK),
                        store: StoreOp::Store,
                    },
                })],
                timestamp_writes: timer.as_ref().filter(|_| i < n).map(|query_set| {
                    RenderPassTimestampWrites {
                        query_set,
                        beginning_of_pass_write_index: None,
                        end_of_pass_write_index: Some((2 * i + 1) as u32),
                    }
                }),
                ..Default::default()
            });
            p.set_pipeline(if frame.is_some() {
                present.as_ref().unwrap()
            } else {
                &post
            });
            p.set_bind_group(
                0,
                if frame.is_some() {
                    window_group.as_ref().unwrap()
                } else {
                    &post_group
                },
                &[],
            );
            p.draw(0..3, 0..1);
        }
        if capture {
            if let Some(t) = &timer {
                encoder.resolve_query_set(t, 0..2 * n as u32, &queries, 0);
                encoder.copy_buffer_to_buffer(&queries, 0, &times, 0, queries.size())
            }
            encoder.copy_texture_to_buffer(
                output.as_image_copy(),
                TexelCopyBufferInfo {
                    buffer: &pixels,
                    layout: TexelCopyBufferLayout {
                        bytes_per_row: Some(pitch),
                        ..Default::default()
                    },
                },
                extent(W, H),
            );
        }
        queue.submit([encoder.finish()]);
        if let Some(f) = frame {
            display.as_ref().unwrap().present(f)
        }
        d.poll(PollType::Wait).unwrap();
        let now = Instant::now();
        if pass == 0 {
            startup = ms(start)
        }
        if i < n {
            let elapsed = (now - last).as_secs_f64() * 1000.;
            intervals.push(elapsed);
            if arrivals > 0 {
                loaded.push(elapsed)
            }
            if arrivals + pending > 0 || requested {
                busy.push(elapsed)
            } else {
                quiet.push(elapsed)
            }
            requested = pending > 0;
            samples.push(json!([
                time, pose.s, pose.speed, arrivals, pending, wait, elapsed
            ]));
        }
        last = now;
    }
    let rgba: Vec<_> = read(&d, &pixels)
        .chunks_exact(pitch as usize)
        .flat_map(|r| r[..4 * W as usize].iter().copied())
        .collect();
    let mut png = png::Encoder::new(File::create(dest.with_extension("png")).unwrap(), W, H);
    png.set_color(png::ColorType::Rgba);
    png.write_header().unwrap().write_image_data(&rgba).unwrap();
    let gpu: Vec<Option<f64>> = if timer.is_some() {
        read(&d, &times)
            .chunks_exact(16)
            .map(|s| {
                let a = u64::from_ne_bytes(s[..8].try_into().unwrap());
                let b = u64::from_ne_bytes(s[8..].try_into().unwrap());
                (b > a).then(|| (b - a) as f64 * queue.get_timestamp_period() as f64 / 1e6)
            })
            .collect()
    } else {
        vec![None; n]
    };
    let target_bytes = 3072u64 * 3072 * 4 + 864 * 540 * 12 + (W * H) as u64 * (4 * 12 + 8 + 4) + 12;
    let mut stats = json!({
        "measurement":if windowed{"fifo_surface_gpu_wait"}else{"offscreen_gpu_wait"},
        "focused":display.as_ref().map(|w|w.focused()),
        "args":args,"device":info.name,"driver":format!("{:?}",info.backend),"size":[W,H],
        "route":route,"run":scene["run"],"cache":policy,"paths_sha256":manifest["inputs"]["city/paths.rc"],
        "static_ms":static_ms,"setup_ms":setup,"startup_ms":startup,
        "static_gpu_bytes":base.bytes+horizon.bytes+tram.bytes,"target_bytes":target_bytes,
        "peak_rss_bytes":peak_rss_bytes(),"peak_tile_bytes":stream.peak,"max_cells":stream.max_cells,
        "loads":stream.loads.len(),"unique":stream.unique.len(),"evictions":stream.evictions,
        "load_ms":summary(stream.loads),"draws":draws,
        "fps":1000.*n as f64/intervals.iter().sum::<f64>(),
        "frame_ms":summary(intervals),"arrival_ms":summary(loaded),"busy_ms":summary(busy),"quiet_ms":summary(quiet),
        "gpu_ms":summary(gpu.iter().flatten().copied().collect())
    });
    println!("{stats}");
    stats["events"] = json!(stream.events);
    stats["columns"] = json!([
        "seconds",
        "metres",
        "speed_mps",
        "arrivals",
        "pending",
        "wait_ms",
        "frame_ms"
    ]);
    stats["samples"] = json!(samples);
    stats["gpu_samples"] = json!(gpu);
    fs::write(dest.with_extension("json"), stats.to_string()).unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nearest_rank() {
        let q = summary((1..=100).rev().map(f64::from).collect());
        assert_eq!(
            q,
            json!({"p50":50.,"p95":95.,"p99":99.,"worst":100.,"over33":67,"over50":50,"n":100})
        );
        assert_eq!(summary(vec![]), Value::Null);
    }
    #[test]
    fn reversed_depth() {
        let m = Mat4::perspective_rh(1., 1.6, 8000., 0.05);
        assert!((m.project_point3(-0.05 * V::Z).z - 1.).abs() < 1e-5);
        assert!(m.project_point3(-8000. * V::Z).z.abs() < 1e-6);
    }
}
