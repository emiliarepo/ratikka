shader_type spatial;
uniform sampler2D land : filter_nearest;
uniform sampler2D palette : filter_nearest;
uniform sampler2D excluded : filter_nearest;
uniform vec3 origin;
uniform bool distant;
uniform bool wet;
uniform bool detailed;
#include "edges.gdshaderinc"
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
void vertex(){world=VERTEX;}
void fragment(){
	vec2 p=world.xz, local=p-origin.xy;
	if(distant && texture(excluded,local/(192.*vec2(textureSize(excluded,0)))).r>.5)discard;
	vec2 st=distant?local/8.+.5:local*origin.z+1.;
	float id=round(texture(land,st/vec2(textureSize(land,0))).r*255.);
	float ao=0.,bevel=1.;
	if(detailed)rcResolve(local*origin.z,id,ao,bevel);
	vec3 c=texture(palette,vec2((id+.5)/32.,.5)).rgb;
	float cloud=noise(p*.46)+noise(p*2.7)*.35;
	float grit=hash(floor(p*105.));
	if((id==6. || id==10. || id==11. || id==12. || id==13. || id==16. || id==17. || id==19. || id==20. || id==22.)){
		vec2 uv=mat2(vec2(.998,.055),vec2(-.055,.998))*p/(id==6.?vec2(.42):vec2(.2,.14));
		vec2 aa=fwidth(uv);
		uv.x+=.5*mod(floor(uv.y),2.);
		vec2 joint=smoothstep(vec2(0.),.04+aa,min(fract(uv),1.-fract(uv)));
		c*=mix(.45,.82+.34*hash(floor(uv)),min(joint.x,joint.y)*(1.-smoothstep(.2,.6,max(aa.x,aa.y)))+smoothstep(.2,.6,max(aa.x,aa.y)));
	}
	c*=.68+.31*cloud+.23*grit;
	float film=wet && id>3.5?smoothstep(.22,.85,cloud):0.;
	ALBEDO=c*(1.-film*.52)*(1.-ao)*bevel;
	ROUGHNESS=mix(.85,.105,film);
	SPECULAR=.48+.43*film;
}
