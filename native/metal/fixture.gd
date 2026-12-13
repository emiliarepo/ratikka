extends RefCounted

var file: FileAccess
var images := {}
var wet: bool
var glass := ShaderMaterial.new()
var pane := Plane()
var side := false

func vec(a, i := 0) -> Vector3:
	return Vector3(a[i], a[i+1], a[i+2])

func image(info):
	if not info: return null
	if images.has(info.id): return images[info.id]
	var img := Image.new()
	if info.has("png"):
		var status := img.load_png_from_buffer(file.get_buffer(info.png))
		assert(status == OK)
		img.generate_mipmaps()
	else:
		var format := Image.FORMAT_R8 if info.size == info.width*info.height else Image.FORMAT_RGBA8
		img = Image.create_from_data(info.width,info.height,false,format,file.get_buffer(info.size))
	images[info.id] = ImageTexture.create_from_image(img)
	return images[info.id]

func material(d):
	var tex = image(d.texture)
	if d.has("badge"):
		var mat := ShaderMaterial.new()
		mat.shader = preload("paint.gdshader")
		mat.set_shader_parameter("atlas",image(d.badge))
		mat.set_shader_parameter("ink",vec(d.ink))
		return mat
	if d.has("land"):
		var mat := ShaderMaterial.new()
		mat.shader = preload("ground.gdshader")
		mat.set_shader_parameter("land",image(d.land))
		mat.set_shader_parameter("origin",vec(d.origin))
		mat.set_shader_parameter("palette",image(d.palette))
		mat.set_shader_parameter("distant",d.has("mask"))
		mat.set_shader_parameter("wet",wet)
		if d.has("edges"):
			mat.set_shader_parameter("rcEdges",image(d.edges))
			mat.set_shader_parameter("detailed",true)
		if d.has("mask"): mat.set_shader_parameter("excluded",image(d.mask))
		return mat
	if d.has("flora"):
		var mat := ShaderMaterial.new()
		mat.shader = preload("tree.gdshader")
		mat.set_shader_parameter("atlas",tex)
		mat.set_shader_parameter("level",int(d.flora))
		mat.set_shader_parameter("cut",d.cut)
		return mat
	if d.has("field"):
		var mat := ShaderMaterial.new()
		mat.shader = preload("wall.gdshader")
		return mat
	if side and d.name.ends_with("/glass") and d.alpha == .7:
		return glass
	var m := StandardMaterial3D.new()
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(d.color[0],d.color[1],d.color[2],d.alpha).linear_to_srgb()
	m.roughness = 0.35 if d.gloss else 0.83
	m.metallic_specular = .29 if d.gloss else .36
	if tex:
		m.albedo_texture = tex
		m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		m.uv1_scale = Vector3(d.repeat[0], -d.repeat[1] if d.flip else d.repeat[1], 1)
		if d.flip: m.uv1_offset.y = 1
	if d.light: m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	if d.alpha < 1:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.roughness = 0.08
		m.metallic_specular = 1.0
		if d.name == "/glass":
			m.clearcoat_enabled = true
			m.clearcoat = 1.0
			m.clearcoat_roughness = .03
	elif d.cut > 0:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
		m.alpha_scissor_threshold = d.cut
	return m

func build(root, folder, rain):
	wet = rain
	side = folder.get_file() == "side"
	glass.shader = preload("glass.gdshader")
	var data = JSON.parse_string(FileAccess.get_file_as_string(folder+"/scene.json"))
	file = FileAccess.open(folder+"/scene.bin", FileAccess.READ)
	for d in data.meshes:
		var m = material(d)
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = file.get_buffer(d.pos).to_vector3_array()
		a[Mesh.ARRAY_NORMAL] = file.get_buffer(d.normal).to_vector3_array()
		if d.has("colors"): a[Mesh.ARRAY_COLOR] = file.get_buffer(d.colors).to_color_array()
		if d.has("uv"): a[Mesh.ARRAY_TEX_UV] = file.get_buffer(d.uv).to_vector2_array()
		var flags := 0
		if d.has("field"):
			a[Mesh.ARRAY_CUSTOM0] = file.get_buffer(d.field).to_float32_array()
			flags = Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
		a[Mesh.ARRAY_INDEX] = file.get_buffer(d.index).to_int32_array()
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a,[],{},flags)
		mesh.surface_set_material(0,m)
		var node
		if d.has("instances"):
			node = MultiMeshInstance3D.new()
			var multi := MultiMesh.new()
			multi.transform_format = MultiMesh.TRANSFORM_3D
			multi.use_colors = true
			multi.mesh = mesh
			multi.instance_count = int(d.instances)/64
			multi.buffer = file.get_buffer(d.instances).to_float32_array()
			node.multimesh = multi
		else:
			node = MeshInstance3D.new()
			node.mesh = mesh
		if d.has("land"): node.layers = 4
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED if d.shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.transform = Transform3D(vec(d.matrix),vec(d.matrix,4),vec(d.matrix,8),vec(d.matrix,12))
		if side and d.tram:
			node.layers = 8
		if side and d.name == "/glass" and pane.normal == Vector3.ZERO:
			# Straight platform. The first saloon supplies the common reflector.
			var axis: Vector3 = node.transform.basis.x.normalized()
			pane = Plane(axis,node.position+axis*mesh.get_aabb().end.x)
		root.add_child(node)
	assert(file.get_position() == file.get_length())
	file.close()
	return data
