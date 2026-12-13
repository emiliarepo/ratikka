mod fixture;
use fixture::{planes, vec3};
use glam::{Mat4, Vec3 as V};
use serde_json::{Value, json};
use std::{
    fs::{self, File},
    path::Path,
    time::Instant,
};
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

fn camera_at(eye: V, forward: V, frame: usize, frames: usize) -> V {
    let phase = std::f32::consts::TAU * (frame % frames.max(1)) as f32 / frames.max(1) as f32;
    let right = forward.cross(V::Y).normalize();
    eye + right * (0.88 * phase.sin()) + forward * (1. - phase.cos())
}

fn main() {
    let args: Vec<_> = std::env::args().collect();
    assert!(
        (3..=4).contains(&args.len()),
        "ratikka-faithful INPUT_VIEW_DIR OUTPUT_PREFIX [FRAMES=360, 0=capture]"
    );
    let folder = Path::new(&args[1]);
    let dest = Path::new(&args[2]);
    if let Some(dir) = dest.parent() {
        fs::create_dir_all(dir).unwrap()
    }
    let frames: usize = args.get(3).map_or(360, |n| n.parse().unwrap());
    assert!(
        frames <= 4036,
        "wgpu supports up to 8192 timestamp queries per set"
    );
    let start = Instant::now();
    let view = folder.file_name().unwrap().to_str().unwrap();
    let scene: Value =
        serde_json::from_slice(&fs::read(folder.join("scene.json")).unwrap()).unwrap();
    let eye = vec3(&scene["eye"]);
    let forward = vec3(&scene["forward"]).normalize();
    let fov = (scene["fov"].as_f64().unwrap() as f32).to_radians();
    // Reversed Z keeps distant bridge detail stable in the 5 cm .. 8 km frustum.
    let projection = Mat4::perspective_rh(fov, 1.6, 8000., 0.05);
    let (mode, default_sun, exposure) = match view {
        "sunset" => (1., [-0.91, 0.094, -0.44], 0.62),
        "rain" => (2., [-0.5, 0.38, -0.81], 0.62),
        "side" => (3., [-0.66, 0.145, -0.74], 0.66),
        "zoo" => (4., [-0.5, 0.38, -0.81], 0.66),
        _ => panic!("unknown fixture {view}"),
    };
    let sun = if scene["sun"].is_null() {
        V::from(default_sun)
    } else {
        vec3(&scene["sun"])
    }
    .normalize();
    let planar = matches!(view, "sunset" | "side");
    let adapter = pollster::block_on(
        Instance::new(&InstanceDescriptor {
            backends: Backends::PRIMARY,
            ..Default::default()
        })
        .request_adapter(&RequestAdapterOptions {
            power_preference: PowerPreference::HighPerformance,
            ..Default::default()
        }),
    )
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
                    write_mask: if blend && view == "rain" {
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
    let ms = attachment(W, H, HDR, 4);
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
            &[0f32; 64],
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
    let (mut batches, plane, bytes) = fixture::load(folder, &scene, &d, &queue, &material, view);
    let normal = plane.truncate();
    let reflected = forward - 2. * normal.dot(forward) * normal;
    let reach = if view == "sunset" { 240. } else { 114. };
    let focus = eye + forward * reach * 0.42;
    let light = Mat4::orthographic_rh(-reach, reach, -reach, reach, 1., 800.)
        * Mat4::look_to_rh(focus + sun * 400., -sun, V::Y);
    let post_group = group(
        &d,
        &post.get_bind_group_layout(0),
        &[
            ub[2].as_entire_binding(),
            Tex(&resolved),
            Tex(&depth),
            Samp(&clamp),
            Tex(&shadow),
            Samp(&pcf),
        ],
    );
    let warm = if frames == 0 { 0 } else { 60 };
    let n = frames + warm;
    let timer = (!features.is_empty() && n > 0).then(|| {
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
    // Keep coplanar opaque faces in stable order. Only sort transparent draws
    // per camera, including the reflected camera, as it moves.
    batches.sort_by_key(|b| (b.alpha, b.center.distance_squared(eye).to_bits()));
    let transparent = batches.partition_point(|b| !b.alpha);
    let mut last = Instant::now();
    for i in 0..=n {
        let frame = i.saturating_sub(warm) % frames.max(1);
        let camera = camera_at(eye, forward, frame, frames);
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
                    std::cmp::Reverse(b.center.distance_squared(origin).to_bits())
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
            data.extend(origin.extend(frame as f32 / 60.).to_array());
            data.extend(sun.extend(mode).to_array());
            data.extend([exposure, j as f32, reach, fov]);
            data.extend(plane.to_array());
            queue.write_buffer(&ub[j], 0, bytemuck::cast_slice(&data));
            let colors = [Some(RenderPassColorAttachment {
                view: if j == 1 { &mirror } else { &ms },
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
                if j == 2 && matches!(view, "sunset" | "zoo") {
                    pass.set_pipeline(&sea);
                    pass.draw(0..6, 0..1)
                }
            }
            let mut previous = None;
            for b in &batches {
                if j == 0 && !b.casts || j == 1 && !b.mirror || !b.visible(&frustum) {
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
                    view: &output_view,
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
            p.set_pipeline(&post);
            p.set_bind_group(0, &post_group, &[]);
            p.draw(0..3, 0..1);
        }
        if i == n {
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
        d.poll(PollType::Wait).unwrap();
        let now = Instant::now();
        if i < n {
            intervals.push((now - last).as_secs_f64() * 1000.)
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
        "measurement": "offscreen_gpu_wait",
        "exposure": exposure,
        "view": view,
        "device": info.name,
        "driver": format!("{:?}",info.backend),
        "renderer": "wgpu 26",
        "size": [W,H],
        "msaa": 4,
        "paths_sha256": scene["paths_sha256"],
        "fixture_sha256": scene["fixture_sha256"],
        "sun": sun.to_array(),
        "setup_ms": setup,
        "fixture_gpu_bytes": bytes,
        "target_bytes": target_bytes,
        "peak_rss_bytes": peak_rss_bytes(),
        "eye": scene["eye"],
        "forward": scene["forward"],
        "fov": scene["fov"],
        "timer": timer.is_some(),
        "meshes": batches.len(),
        "triangles": batches.iter().map(|b|b.count/3*b.copies).sum::<u32>(),
        "pose_draws": draws,
        "warmup": warm,
        "frame_ms": summary(intervals[warm..].to_vec()),
        "gpu_ms": summary(gpu[warm..].iter().flatten().copied().collect())
    });
    println!("{stats}");
    stats["samples"] = json!(intervals.into_iter().zip(gpu).collect::<Vec<_>>());
    fs::write(dest.with_extension("json"), stats.to_string()).unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn path_matches_motion_js() {
        let eye = V::new(1., 2., 3.);
        assert_eq!(camera_at(eye, V::NEG_Z, 0, 0), eye);
        for (i, p) in [
            (0, eye),
            (90, eye + V::new(0.88, 0., -1.)),
            (180, eye - 2. * V::Z),
            (270, eye + V::new(-0.88, 0., -1.)),
            (360, eye),
        ] {
            assert!(camera_at(eye, V::NEG_Z, i, 360).distance(p) < 1e-5);
        }
    }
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
