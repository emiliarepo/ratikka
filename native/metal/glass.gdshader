shader_type spatial;
render_mode cull_disabled;
uniform sampler2D reflection : filter_linear;
varying vec3 local;
void vertex(){local=VERTEX;}
void fragment(){
	float rim=pow(1.-abs(dot(NORMAL,VIEW)),3.);
	vec2 uv=vec2(1.-SCREEN_UV.x,SCREEN_UV.y);
	uv.y+=sin(local.z*4.2)*.0015+sin(local.y*3.)*.001;
	vec3 scene=texture(reflection,clamp(uv,vec2(.001),vec2(.999))).rgb;
	ALBEDO=COLOR.rgb*.64;
	EMISSION=pow(scene,vec3(2.2))*vec3(.69,.85,.98)*(.49+.5*rim);
	ALPHA=.74+.16*rim;
	ROUGHNESS=.09;
	SPECULAR=.48;
}
