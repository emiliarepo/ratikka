shader_type spatial;
uniform float elapsed;
uniform sampler2D reflection : filter_linear;
uniform bool planar;
varying vec3 world;

float hash(vec2 p){
	vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
	q+=dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
	vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void vertex(){world=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;}
void fragment(){
	vec2 p=world.xz;
	vec2 wind=vec2(.13,.25)*elapsed;
	float n=noise(p*vec2(.38,1.3)+wind)+.47*noise(p*vec2(1.3,4.)-wind);
	vec2 slope=vec2(noise(p*.68-wind)-.5,n-.73)*.092;
	vec3 normal=normalize(vec3(slope.x,1.,slope.y));
	NORMAL=mat3(VIEW_MATRIX)*normal;
	ALBEDO=vec3(.012,.065,.09);
	ROUGHNESS=.12;
	SPECULAR=.65;
	if(planar){
		vec2 uv=vec2(SCREEN_UV.x,1.-SCREEN_UV.y);
		float facing=clamp(dot(NORMAL,VIEW),0.,1.);
		float fresnel=.14+.85*pow(1.-facing,4.);
		vec3 sky=texture(reflection,clamp(uv+slope*vec2(.34,1.3),vec2(.001),vec2(.999))).rgb;
		EMISSION=pow(sky,vec3(2.2))*fresnel;
		SPECULAR=.2;
	}
}
