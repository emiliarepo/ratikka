shader_type canvas_item;
uniform float elapsed;
float streaks(vec2 p,float scale,float seed){
	p*=vec2(350.,18.)*scale;
	p.x+=p.y*3.;
	p.y-=elapsed*14.*scale;
	vec2 id=floor(p);
	float n=fract(52.982*fract(dot(id,vec2(.06711,.005837))+seed));
	vec2 f=abs(fract(p)-.5);
	return smoothstep(.91,1.,n)*(1.-smoothstep(.0,.135,f.x))*(1.-smoothstep(.03,.38,f.y));
}
void fragment(){
	float drops=streaks(UV,1.,.51)+streaks(UV,1.9,.75);
	COLOR=vec4(.8,.92,1.,drops*.24);
}
