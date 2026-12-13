shader_type spatial;
render_mode cull_disabled;
uniform sampler2D atlas : source_color, filter_linear_mipmap;
uniform int level;
uniform float cut;

void vertex(){
	if(level>0){
		float cell=floor(COLOR.r*0.5);
		COLOR.r-=2.*cell;
		UV=(UV+vec2(mod(cell,4.),1.-floor(cell*.25)))*.25;
	}
	UV.y=1.-UV.y;
}
void fragment(){
	vec4 leaf=texture(atlas,UV);
	ALBEDO=leaf.rgb*COLOR.rgb/max(.4,leaf.a);
	ALPHA=leaf.a;
	ALPHA_SCISSOR_THRESHOLD=cut;
	ROUGHNESS=.9;
	BACKLIGHT=ALBEDO*.32;
}
