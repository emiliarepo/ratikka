extends Node3D

const START := Vector3(-61,8,-106)
const TARGET := Vector3(-105,7,-210)
const City := preload("res://city.gd")
var city := City.new()
var camera: Camera3D
var folder: String
var cells := {}
var center := Vector2i.MAX
var options := {}
var batch := false
var failed := false

func fail(message: String):
	push_error(message)
	failed = true
	get_tree().quit(1)

func has_metal() -> bool:
	# The dummy backend can report the configured driver even without a device.
	return (DisplayServer.get_name() != "headless"
			and RenderingServer.get_rendering_device() != null
			and RenderingServer.get_current_rendering_driver_name() == "metal"
			and RenderingServer.get_current_rendering_method() == "forward_plus")

func _ready():
	var args := OS.get_cmdline_user_args()
	while args.size():
		var key := args[0]
		args.remove_at(0)
		if key == "--check":
			options[key] = true
		elif key in ["--city","--capture","--frames","--route","--station"] and args.size():
			options[key] = args[0]
			args.remove_at(0)
		else:
			fail("Invalid or incomplete argument: " + key)
			return
	if options.has("--station") and not options.has("--route"):
		fail("--station requires --route")
		return
	if options.has("--check") and (options.has("--capture") or options.has("--frames")):
		fail("--check cannot render frames")
		return
	folder = options.get("--city",ProjectSettings.globalize_path("res://../../web/city").simplify_path())
	batch = options.has("--capture") or options.has("--frames") or options.has("--check")
	if batch and not options.has("--check") and not has_metal():
		fail("Capture and timing require Forward+ on Metal")
		return
	var paths := city.read(folder.path_join("paths.rc"))
	if paths.is_empty() or not paths.has("routes") or paths.routes.is_empty():
		fail("Expected --city <absolute RC v1 directory>")
		return
	camera = Camera3D.new()
	camera.fov = 52
	camera.near = 0.12
	camera.far = 1150
	add_child(camera)
	camera.look_at_from_position(START,TARGET)
	if options.has("--route"):
		var route = paths.routes.get(options["--route"])
		if not route:
			fail("Unknown route")
			return
		if options.has("--station") and not options["--station"].is_valid_float():
			fail("Expected station in metres")
			return
		var station := float(options.get("--station",route.first))
		if station < 0 or station >= route.length:
			fail("Station must be inside the compiled route")
			return
		var eye := Vector3.UP*2.7
		camera.look_at_from_position(sample(route,station)+eye,sample(route,minf(station+16,route.length))+eye)
	lighting()
	city.paths(self,paths)
	refresh()
	if failed:
		return
	print("RC v1 ",folder," tiles=",cells.size()," eye=",camera.position," direction=",-camera.basis.z)
	if options.has("--check"):
		get_tree().quit()
	elif batch:
		measure()

func sample(route: Dictionary, station: float) -> Vector3:
	var t: float = station*(route.points.size()-1)/route.length
	var i := mini(floori(t),route.points.size()-2)
	var a = route.points[i]
	var b = route.points[i+1]
	return Vector3(a[0],a[1],a[2]).lerp(Vector3(b[0],b[1],b[2]),t-i)

func lighting():
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	var sky := ProceduralSkyMaterial.new()
	sky.sky_top_color = Color("5689bf")
	sky.sky_horizon_color = Color("e4edf1")
	sky.ground_horizon_color = sky.sky_horizon_color
	sky.ground_bottom_color = Color("8a939d")
	env.sky.sky_material = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("d3e2f6")
	env.ambient_light_energy = 0.71
	env.fog_enabled = true
	env.fog_light_color = Color("c7d8e6")
	env.fog_density = 0.0038
	env.ssao_enabled = true
	env.ssao_radius = 1.7
	camera.environment = env
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-33,-56,0)
	sun.light_color = Color("ffe7c6")
	sun.light_energy = 1.65
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 195
	add_child(sun)
	var sea := PlaneMesh.new()
	sea.size = Vector2(22000,22000)
	var water := city.material(Color("528196"))
	water.roughness = 0.28
	var node := MeshInstance3D.new()
	node.mesh = sea
	node.material_override = water
	node.position.y = 0.2
	add_child(node)

func refresh():
	var here := Vector2i(floori(camera.position.x/City.SIZE),floori(camera.position.z/City.SIZE))
	if here == center:
		return
	center = here
	for key in cells.keys():
		var offset: Vector2i = (key-center).abs()
		if maxi(offset.x,offset.y) > 2:
			cells[key].queue_free()
			cells.erase(key)
	for i in range(center.x-2,center.x+3):
		for k in range(center.y-2,center.y+3):
			var key := Vector2i(i,k)
			var path := folder.path_join("tiles/%d_%d.rc" % [i,k])
			if cells.has(key) or not FileAccess.file_exists(path):
				continue
			var tile := city.tile(path,key)
			if not tile:
				fail("Invalid tile: " + path)
				return
			add_child(tile)
			cells[key] = tile
	if batch and not cells.has(center) and (not options.has("--route") or cells.is_empty()):
		fail("Missing camera tile " + str(center))

func _unhandled_input(event):
	if batch:
		return
	if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_RIGHT:
		camera.rotation.y -= event.relative.x*0.003
		camera.rotation.x = clampf(camera.rotation.x-event.relative.y*0.003,-1.54,1.54)
	if event.is_action_pressed("ui_cancel"):
		get_tree().quit()

func _process(delta):
	if batch or failed:
		return
	var move := Vector3(int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A)),0,
			int(Input.is_key_pressed(KEY_S))-int(Input.is_key_pressed(KEY_W)))
	move = camera.basis*move
	move.y += int(Input.is_key_pressed(KEY_E))-int(Input.is_key_pressed(KEY_Q))
	camera.position += move.normalized()*minf(delta,0.1)*(48 if Input.is_key_pressed(KEY_SHIFT) else 9)
	refresh()

func measure():
	var frames := int(options.get("--frames","120"))
	if frames < 1:
		fail("--frames must be positive")
		return
	var times := PackedFloat64Array()
	for i in 30:
		await RenderingServer.frame_post_draw
	var last := Time.get_ticks_usec()
	for i in frames:
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		times.append((now-last)*0.001)
		last = now
	times.sort()
	var result := {"device":RenderingServer.get_video_adapter_name(),"driver":RenderingServer.get_current_rendering_driver_name(),
		"renderer":RenderingServer.get_current_rendering_method(),"resolution":str(get_viewport().size),"frames":frames,
		"draw_calls":Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)}
	for p in [50,95,99,100]:
		result["p%d_ms"%p] = times[ceili(frames*p/100.0)-1]
	print(JSON.stringify(result))
	if options.has("--capture"):
		var image := get_viewport().get_texture().get_image()
		if not image or image.save_png(options["--capture"]) != OK:
			fail("PNG write failed")
			return
	get_tree().quit()
