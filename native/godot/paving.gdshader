shader_type spatial;

uniform sampler2D surface : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
varying vec2 world;

float grain(vec2 cell) {
	vec3 v = fract(cell.xyx * vec3(0.1031,0.1030,0.0973));
	v += dot(v,v.yzx + 33.33);
	return fract((v.x+v.y)*v.z);
}

void vertex() {
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}

void fragment() {
	vec3 color = texture(surface, UV).rgb;
	vec2 tile = world * vec2(1.25, 2.5);
	vec2 aa = fwidth(tile);
	tile.x += mod(floor(tile.y), 2.0) * 0.5;
	vec2 edge = abs(fract(tile) - 0.5);
	vec2 line = smoothstep(vec2(0.49) - aa, vec2(0.49) + aa, edge);
	float joint = max(line.x,line.y);
	float stone = 1.0 - smoothstep(0.04,0.6,max(aa.x,aa.y));
	float paving = smoothstep(0.23,0.38,color.b);
	float speck = grain(floor(world * 30.0)) - 0.5;
	color *= 1.0 + stone*paving*((grain(floor(tile))-0.5)*0.12 - 0.18*joint);
	ALBEDO = color * (1.0 + 0.12*speck*stone);
	ROUGHNESS = 0.92;
}
