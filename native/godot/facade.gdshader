shader_type spatial;
render_mode cull_disabled;

varying vec3 world;
varying vec3 face;

void vertex() {
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	face = NORMAL;
}

void fragment() {
	vec3 paint = COLOR.rgb;
	float glass = 0.0;
	if (abs(face.y) > 0.55) {
		paint = mix(vec3(0.083, 0.116, 0.128), paint, 0.13);
	} else {
		// Project bays onto the wall tangent and keep storeys level across corners.
		// Use a common axis on adjacent survey triangles even when their normals differ.
		float horizontal = abs(face.x) > abs(face.z) ? world.z : world.x;
		vec2 uv = vec2(horizontal, world.y - UV.x);
		vec2 bay = uv / vec2(3.1, 3.45);
		vec2 d = abs(fract(bay) - vec2(0.5, 0.53));
		vec2 aa = clamp(fwidth(bay), vec2(0.002), vec2(0.22));
		vec2 pane = 1.0 - smoothstep(vec2(0.195, 0.26) - aa, vec2(0.195, 0.26) + aa, d);
		glass = pane.x * pane.y * step(0.0, uv.y) * step(uv.y, UV.y - 0.45);
		float light = fract(sin(dot(floor(bay), vec2(81.3, 5.7))) * 3721.0);
		vec3 tint = mix(vec3(0.035,0.065,0.09), vec3(0.18,0.26,0.32), light);
		float bar = smoothstep(0.012-aa.x, 0.012+aa.x, d.x);
		paint = mix(paint, tint, glass * mix(0.35, 1.0, bar));
		paint *= mix(0.57, 1.0, smoothstep(0.55, 0.65, uv.y));
	}
	ALBEDO = paint;
	ROUGHNESS = 0.86 - glass * 0.49;
}
