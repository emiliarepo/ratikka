extends RefCounted

const SIZE := 192
const ROW := SIZE + 1
# compiler/layout.py MATERIALS in wire order.
const SURFACES := [
	"a7aa85", "91aa69", "657e53", "778e59", "a9a59e", "dfc996", "adaeab", "656970",
	"ac6056", "bdb098", "c4bcb6", "989390", "d7d2c8", "85847f", "8ba661", "907962",
	"ccc1b4", "b1aaa0", "dddace", "bcbcb7", "817c79", "ac8b6a", "777777"
]
const PLASTER := ["dfbd88","e2d5bf","d89d77","b77559","b5c3bb","ded1aa","cbb7aa"]
var indices := PackedInt32Array()
var walls := ShaderMaterial.new()

func _init():
	walls.shader = preload("res://facade.gdshader")
	for z in SIZE:
		for x in SIZE:
			var a := z * ROW + x
			indices.append_array(PackedInt32Array([a,a+1,a+ROW, a+1,a+ROW+1,a+ROW]))

func read(path: String) -> Dictionary:
	var raw := FileAccess.get_file_as_bytes(path)
	if not raw.is_empty():
		var bytes := raw.decompress_dynamic(67108864, FileAccess.COMPRESSION_GZIP)
		var data = JSON.parse_string(bytes.get_string_from_utf8())
		if data is Dictionary and data.get("version") == 1:
			return data
	push_error("Missing or invalid RC v1 file: " + path)
	return {}

func material(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.88
	return m

func place(root: Node3D, mesh: Mesh, surface: Material):
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = surface
	root.add_child(node)

func terrain(root: Node3D, data: Dictionary, origin: Vector3) -> bool:
	var heights := Marshalls.base64_to_raw(data.h)
	var codes := Marshalls.base64_to_raw(data.ground)
	var side := SIZE * int(data.factor) + 2
	if heights.size() != ROW*ROW*2 or codes.size() != side*side:
		return false
	var palette := PackedByteArray()
	for hex in SURFACES:
		var color := Color(hex)
		palette.append_array([color.r8,color.g8,color.b8])
	var pixels := PackedByteArray()
	pixels.resize(codes.size()*3)
	for j in codes.size():
		var p := codes[j]*3
		if p >= palette.size():
			return false
		pixels[j*3] = palette[p]
		pixels[j*3+1] = palette[p+1]
		pixels[j*3+2] = palette[p+2]
	var image := Image.create_from_data(side,side,false,Image.FORMAT_RGB8,pixels)
	image.generate_mipmaps()
	var m := ShaderMaterial.new()
	m.shader = preload("res://paving.gdshader")
	m.set_shader_parameter("surface",ImageTexture.create_from_image(image))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for z in ROW:
		for x in ROW:
			st.set_uv((Vector2(x,z)*data.factor+Vector2.ONE)/side)
			st.add_vertex(origin + Vector3(x, heights.decode_s16(2*(z*ROW+x))*0.01,z))
	for i in indices:
		st.add_index(i)
	st.generate_normals()
	place(root,st.commit(),m)
	return true

func point(bytes: PackedByteArray, n: int) -> Vector3:
	return Vector3(bytes.decode_s16(n),bytes.decode_s16(n+2),bytes.decode_s16(n+4))*0.01

func buildings(root: Node3D, records: Array, center: Vector3) -> bool:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var count := 0
	for b in records:
		var raw := Marshalls.base64_to_raw(b.tri)
		if raw.size()%18 != 0:
			return false
		var tint := Color(PLASTER[str(b.id).hash()%PLASTER.size()])
		match b.get("facade"):
			"brick": tint = tint.lerp(Color("ad624b"),0.78)
			"stone": tint = tint.lerp(Color("b7afa0"),0.7)
			"concrete": tint = tint.lerp(Color("ddd9d2"),0.8)
			"wood": tint = tint.lerp(Color("ca934a"),0.52)
		st.set_color(tint.srgb_to_linear())
		st.set_uv(Vector2(b.base,b.top-b.base))
		for n in range(0,raw.size(),18):
			var a := point(raw,n)
			var c := point(raw,n+6)
			var d := point(raw,n+12)
			st.set_normal((c-a).cross(d-a).normalized())
			st.add_vertex(center+a)
			st.add_vertex(center+d)
			st.add_vertex(center+c)
			count += 1
	if count:
		place(root,st.commit(),walls)
	return true

func instances(root: Node3D, shape: Mesh, poses: Array, colors: Array):
	if poses.is_empty():
		return
	var mesh := MultiMesh.new()
	mesh.transform_format = MultiMesh.TRANSFORM_3D
	mesh.use_colors = true
	mesh.mesh = shape
	mesh.instance_count = poses.size()
	for j in poses.size():
		mesh.set_instance_transform(j, poses[j])
		mesh.set_instance_color(j, colors[j])
	var node := MultiMeshInstance3D.new()
	node.multimesh = mesh
	var m := material(Color.WHITE)
	m.vertex_color_use_as_albedo = true
	node.material_override = m
	root.add_child(node)

func plants(root: Node3D, records: Array):
	var stems := []
	var bark := []
	var crowns := []
	var foliage := []
	for p in records:
		var pos := Vector3(p[0],p[1],p[2])
		var h: float = p[3]
		var evergreen: bool = p[4] in ["pine","spruce"]
		var low: bool = p[4] in ["grass","flower","bush"]
		var variation := (int(p[5])%101)*0.01
		var radius := h*(0.17 if evergreen else 0.25) * (0.85+variation*0.3)
		var depth := h*0.57
		if low:
			radius = h*0.69
			depth = h
		else:
			stems.append(Transform3D(Basis.from_scale(Vector3(h*0.023,h*0.68,h*0.023)),pos+Vector3.UP*h*0.34))
			bark.append(Color("cac6af" if p[4]=="birch" else "695442").srgb_to_linear())
		var green := Color("365e50" if evergreen else "628348").lerp(Color("acbc55"),variation*0.6)
		var tip := pos+Vector3.UP*h
		var layers := 1 if low else (3 if evergreen else 6)
		for j in layers:
			var r := radius
			var y := depth*0.5
			var offset := Vector3.ZERO
			if evergreen:
				r *= 0.58+0.21*j
				y *= 0.57
				offset.y = -depth*0.215*j
			elif not low:
				r *= 0.69 if j == 0 else 0.57
				y *= 0.76 if j == 0 else 0.62
				if j:
					var angle := variation*TAU+j*TAU/5.0
					offset = Vector3(cos(angle)*radius*0.54, -depth*(0.24+0.12*sin(3*angle)), sin(angle)*radius*0.54)
			crowns.append(Transform3D(Basis.from_scale(Vector3(r,y,r)),tip-Vector3.UP*y+offset))
			foliage.append(green.darkened(0.12*(j%3)).srgb_to_linear())
	var trunk := CylinderMesh.new()
	trunk.radial_segments = 6
	trunk.height = 1
	trunk.rings = 0
	instances(root,trunk,stems,bark)
	var crown := SphereMesh.new()
	crown.radius = 1
	crown.height = 2
	crown.radial_segments = 8
	crown.rings = 4
	instances(root,crown,crowns,foliage)

func road_height(heights: PackedByteArray, local: Vector3) -> float:
	var x := clampf(local.x,0,SIZE)
	var z := clampf(local.z,0,SIZE)
	var i := mini(floori(x),SIZE-1)
	var k := mini(floori(z),SIZE-1)
	var index := (i+k*ROW)*2
	var a := heights.decode_s16(index)
	var b := heights.decode_s16(index+2)
	var c := heights.decode_s16(index+2*ROW)
	var d := heights.decode_s16(index+2*ROW+2)
	# Use the same cell diagonal as the indexed terrain.
	if x-i+z-k <= 1:
		return (a+(b-a)*(x-i)+(c-a)*(z-k))*0.01
	return (d+(c-d)*(1-x+i)+(b-d)*(1-z+k))*0.01

func furniture(root: Node3D, records: Array, heights: PackedByteArray, origin: Vector3):
	var paint := SurfaceTool.new()
	paint.begin(Mesh.PRIMITIVE_TRIANGLES)
	paint.set_normal(Vector3.UP)
	var painted := false
	var poses := []
	var colors := []
	for p in records:
		var pos := Vector3(p[1],p[2],p[3])
		var basis := Basis(Vector3.UP,-p[4])
		var pieces := []
		match p[0]:
			"light":
				pieces = [[Vector3(0.13,7.2,0.13),Vector3(0,3.6,0),"565f60"],
						[Vector3(0.44,0.2,1.4),Vector3(0,7.2,-0.6),"697172"]]
			"seat":
				pieces = [[Vector3(1.8,0.12,0.5),Vector3(0,0.48,0),"a06539"],
						[Vector3(1.8,0.43,0.1),Vector3(0,0.71,0.23),"a06539"]]
				for x in [-0.69,0.69]:
					pieces.append([Vector3(0.09,0.45,0.42),Vector3(x,0.22,0),"414747"])
			"bin":
				pieces = [[Vector3(0.52,0.96,0.52),Vector3(0,0.48,0),"38534e"]]
			"zebra":
				var stripes := floori(p[5]/0.8)
				for j in stripes:
					var z := (j-(stripes-1)*0.5)*0.8
					for step in 8:
						var x := -1.6+step*0.4
						for corner in [0,1,2,1,3,2]:
							var v := pos+basis*Vector3(x+0.4*(corner%2),0,z-0.2+0.4*(corner>>1))
							v.y = road_height(heights,v-origin)+0.018
							paint.add_vertex(v)
						painted = true
		for piece in pieces:
			poses.append(Transform3D(basis*Basis.from_scale(piece[0]),pos+basis*piece[1]))
			colors.append(Color(piece[2]).srgb_to_linear())
	instances(root,BoxMesh.new(),poses,colors)
	if painted:
		place(root,paint.commit(),material(Color("e5e3d9")))

func tile(path: String, key: Vector2i) -> Node3D:
	var data := read(path)
	if data.is_empty() or data.i != key.x or data.k != key.y:
		return null
	var root := Node3D.new()
	var origin := Vector3(key.x,0,key.y)*SIZE
	if not terrain(root,data,origin) or not buildings(root,data.buildings,origin+Vector3(96,0,96)):
		root.free()
		return null
	plants(root,data.plants)
	furniture(root,data.get("props",[]),Marshalls.base64_to_raw(data.h),origin)
	return root

func strip(st: SurfaceTool, points: Array, left: float, right: float, lift: float):
	var prev_a: Vector3
	var prev_b: Vector3
	for j in points.size():
		var p = points[j]
		var normal: Vector3
		if p.size() >= 5:
			normal = Vector3(-p[4],0,p[3])
		else:
			var before = points[maxi(0,j-1)]
			var after = points[mini(points.size()-1,j+1)]
			normal = Vector3(before[2]-after[2],0,after[0]-before[0]).normalized()
		var pos := Vector3(p[0],p[1]+lift,p[2])
		var a := pos - normal*left
		var b := pos + normal*right
		if j:
			for vertex in [prev_a, a, prev_b, prev_b, a, b]:
				st.add_vertex(vertex)
		prev_a = a
		prev_b = b

func paths(root: Node3D, data: Dictionary):
	var deck := SurfaceTool.new()
	deck.begin(Mesh.PRIMITIVE_TRIANGLES)
	deck.set_normal(Vector3.UP)
	for bridge in data.bridges:
		strip(deck,bridge.points,bridge.left,bridge.right,0.0)
	if data.bridges:
		place(root,deck.commit(),material(Color("88898a")))
	var rails := SurfaceTool.new()
	rails.begin(Mesh.PRIMITIVE_TRIANGLES)
	rails.set_normal(Vector3.UP)
	for route in data.routes.values():
		for offset in [-0.5,0.5]:
			strip(rails,route.points,0.06-offset,0.06+offset,0.035)
	var steel := material(Color("444850"))
	steel.metallic = 0.6
	steel.roughness = 0.36
	place(root,rails.commit(),steel)
