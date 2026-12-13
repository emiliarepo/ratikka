shader_type sky;
uniform vec3 sun;
uniform bool dusk;
uniform bool rain;

float hash(vec2 p){
	vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
	q+=dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
	vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void sky(){
	vec3 d=EYEDIR;
	float h=max(0.,d.y);
	float s=max(0.,dot(d,sun));
	vec3 high=dusk?vec3(.095,.16,.36):vec3(.058,.24,.53);
	vec3 low=dusk?vec3(1.47,.52,.15):vec3(1.,1.16,1.29);
	vec3 sky=mix(high,low,exp(-h*5.));
	vec2 uv=d.xz/(h+.055)*1.6;
	float f=0.,amp=.55;
	for(int i=0;i<6;i++){
		f+=noise(uv)*amp;
		uv=mat2(vec2(1.7,1.17),vec2(-1.17,1.7))*uv;
		amp*=.51;
	}
	vec3 clouds=mix(vec3(1.7,1.64,1.49),vec3(.47,.52,.62),smoothstep(.42,.82,f));
	if(dusk)clouds*=vec3(1.02,.52,.47);
	sky=mix(sky,clouds,smoothstep(.45,.64,f)*smoothstep(0.,.11,h));
	vec3 glow=dusk?vec3(1.,.51,.19):vec3(1.,.92,.8);
	sky+=glow*(.42*pow(s,6.)+.66*pow(s,110.)+2.*pow(s,1450.)+24.*smoothstep(.99995,.99998,s));
	if(rain)sky=mix(vec3(.82,.93,1.),vec3(.18,.24,.32),f+h*.35);
	COLOR=sky*(dusk?.75:.84);
}
