shader_type spatial;
render_mode cull_disabled;
uniform sampler2D atlas : filter_linear_mipmap_anisotropic;
uniform vec3 ink;
varying vec3 local;
void vertex(){local=VERTEX;}
void fragment(){
	vec2 graphic=vec2((.641-local.z)*sign(local.x),local.y-.8305);
	vec2 uv=graphic*vec2(.5/.728,.375/.273)+vec2(712./1024.,233./512.);
	float coverage=texture(atlas,vec2(uv.x,1.-uv.y)).a;
	bool marked=COLOR.a>.5 && all(lessThan(abs(graphic),vec2(.364,.1365)));
	ALBEDO=mix(COLOR.rgb,ink,marked?coverage:0.);
	ROUGHNESS=.35;
	SPECULAR=.19;
}
