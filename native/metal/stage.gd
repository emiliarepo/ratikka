extends Node3D
var camera := Camera3D.new()
var sun := DirectionalLight3D.new()
var env := Environment.new()
var mirror: Camera3D

var reflector := Plane()
var animation: ShaderMaterial
func planar(mat, plane, layers):
	reflector = plane
	var surface := SubViewport.new()
	surface.size = Vector2i(864,540)
	surface.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(surface)
	mirror = Camera3D.new()
	mirror.cull_mask = layers
	mirror.fov = camera.fov
	mirror.far = camera.far
	mirror.environment = env
	surface.add_child(mirror)
	mat.set_shader_parameter("reflection",surface.get_texture())

func light(view, reader, scene):
	var dusk = view == "sunset"
	var rain = view == "rain"
	var direction := Vector3(-.91,.094,-.44) if dusk else Vector3(-.5,.38,-.81)
	if view == "side": direction = Vector3(-.66,.145,-.74)
	if scene.has("sun"):
		direction = Vector3(scene.sun[0],scene.sun[1],scene.sun[2]).normalized()
	var sky := Sky.new()
	var mat := ShaderMaterial.new()
	mat.shader = preload("sky.gdshader")
	mat.set_shader_parameter("sun",direction.normalized())
	mat.set_shader_parameter("dusk",dusk)
	mat.set_shader_parameter("rain",rain)
	sky.sky_material = mat
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("a8bad7") if not dusk else Color("adabc5")
	env.ambient_light_energy = .67
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = .62 if dusk else (.62 if rain else .66)
	env.ssao_enabled = true
	env.ssao_radius = 1.45
	env.ssao_intensity = 3.2
	env.ssr_enabled = rain
	env.ssr_max_steps = 96
	env.glow_enabled = true
	env.glow_intensity = .5
	env.fog_enabled = true
	env.fog_density = .0012 if rain else .00043
	env.fog_light_color = Color("ffdcae") if dusk else Color("baccdf")
	env.fog_sky_affect = 0.
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = .00065 if rain else .00016
	if view == "zoo":
		env.volumetric_fog_density = .00135
		sun.light_volumetric_fog_energy = 1.65
	env.volumetric_fog_length = 125
	env.volumetric_fog_sky_affect = .06
	env.volumetric_fog_anisotropy = .48
	camera.environment = env
	sun.light_energy = 2.45 if dusk else (.55 if rain else 2.05)
	sun.light_color = Color("ffac60") if dusk else Color("ffefce")
	sun.light_angular_distance = 1.15
	if rain:
		sun.light_specular = .018
		sun.light_angular_distance = 4.
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 240 if dusk else 114
	add_child(sun)
	sun.look_at(-direction)
	if dusk or view == "zoo":
		var water := MeshInstance3D.new()
		water.mesh = PlaneMesh.new()
		water.mesh.size = Vector2(15000,15000)
		water.position = Vector3(3000,.2,-800)
		water.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		water.material_override = ShaderMaterial.new()
		water.material_override.shader = preload("sea.gdshader")
		animation = water.material_override
		water.layers = 2
		add_child(water)
		if dusk:
			planar(water.material_override,Plane(Vector3.UP,.2),1)
			water.material_override.set_shader_parameter("planar",true)
	if rain:
		var drops := ColorRect.new()
		drops.size = Vector2(1440,900)
		drops.material = ShaderMaterial.new()
		drops.material.shader = preload("shower.gdshader")
		animation = drops.material
		add_child(drops)
		# Warm spill from the two serving windows at the Tori grill.
		for point in [Vector3(-68.25,4.24,-124.9),Vector3(-65.85,4.27,-128.14)]:
			var lamp := OmniLight3D.new()
			lamp.position = point
			lamp.light_color = Color("ffac56")
			lamp.light_energy = 4.
			lamp.omni_range = 6.
			add_child(lamp)
	if view == "side":
		planar(reader.glass,reader.pane,5)

func _ready():
	var args := OS.get_cmdline_user_args()
	var folder := args[0]
	var view := folder.get_file()
	var frames := int(args[1])
	var reader = preload("fixture.gd").new()
	var scene = reader.build(self,folder,view=="rain")
	var eye := Vector3(scene.eye[0],scene.eye[1],scene.eye[2])
	var forward := Vector3(scene.forward[0],scene.forward[1],scene.forward[2])
	add_child(camera)
	camera.fov = scene.fov
	camera.far = 8000
	camera.position = eye
	camera.look_at(eye+forward)
	light(view,reader,scene)
	var rid := get_viewport().get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(rid,true)
	if mirror: RenderingServer.viewport_set_measure_render_time(mirror.get_viewport().get_viewport_rid(),true)
	var stats := {"device":RenderingServer.get_video_adapter_name(),"driver":RenderingServer.get_current_rendering_driver_name(),
		"renderer":RenderingServer.get_current_rendering_method(),"size":str(get_viewport().size),"view":view,"pass":args[2],"paths_sha256":scene.paths_sha256,
		"fixture_sha256":scene.get("fixture_sha256",null)}
	print(stats)
	var last := Time.get_ticks_usec()
	var samples := []
	for i in range(-60,frames+5):
		var phase := TAU*clampi(i,0,frames)/frames
		if animation: animation.set_shader_parameter("elapsed",float(clampi(i,0,frames)%frames)/60.)
		camera.position = eye+camera.basis.x*(.88*sin(phase))+forward*(1.-cos(phase))
		if mirror:
			mirror.position = camera.position - 2.*reflector.distance_to(camera.position)*reflector.normal
			mirror.look_at(mirror.position+forward.bounce(reflector.normal))
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		if i < frames:
			var gpu := RenderingServer.viewport_get_measured_render_time_gpu(rid)
			var reflected := RenderingServer.viewport_get_measured_render_time_gpu(mirror.get_viewport().get_viewport_rid()) if mirror else 0.
			samples.append([(now-last)*.001,gpu+reflected,gpu,reflected])
		last = now
	var img := get_viewport().get_texture().get_image()
	if img.get_size() != Vector2i(1440,900) or img.save_png(folder+"/metal.png") != OK:
		get_tree().quit(1)
		return
	stats.samples = samples
	var out := FileAccess.open(folder+"/"+args[2]+".json",FileAccess.WRITE)
	out.store_string(JSON.stringify(stats))
	print("CAPTURED ",img.get_size())
	get_tree().quit()
