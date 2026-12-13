shader_type spatial;
render_mode cull_disabled;
varying vec4 span;
void vertex(){span=CUSTOM0;}
void fragment(){
	vec2 tile=abs(fract(span.xy)-.5);
	vec2 edge=smoothstep(vec2(.205,.277),vec2(.225,.297),tile);
	bool opening=span.w>.9 && span.y>=0. && span.y<span.z && max(edge.x,edge.y)<.5;
	ALBEDO=opening?vec3(.035,.058,.081):COLOR.rgb;
	ROUGHNESS=opening?.19:.84;
}
