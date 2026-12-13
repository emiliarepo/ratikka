struct Scene {
    vp: mat4x4f,
    light: mat4x4f,
    inverse: mat4x4f,
    eye: vec4f,
    sun: vec4f,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read> land: array<u32>;
@group(0) @binding(2) var shadows: texture_depth_2d;
@group(0) @binding(3) var pcf: sampler_comparison;
@group(0) @binding(4) var mirror: texture_2d<f32>;
@group(0) @binding(5) var linear_filter: sampler;

struct Vertex {
    @location(0) pos: vec3f,
    @location(1) material: u32,
    @location(2) uv: vec2f,
}
struct Pixel {
    @builtin(position) clip: vec4f,
    @location(0) p: vec3f,
    @location(1) @interpolate(flat) mat: u32,
    @location(2) uv: vec2f,
}
@vertex fn camera(v: Vertex) -> Pixel {
    return Pixel(scene.vp*vec4f(v.pos,1),v.pos,v.material,v.uv);
}
@vertex fn reflected(v: Vertex) -> Pixel {
    let q = vec3f(v.pos.x,0.4-v.pos.y,v.pos.z);
    return Pixel(scene.vp*vec4f(q,1),v.pos,v.material,v.uv);
}
@vertex fn sun_view(v: Vertex) -> Pixel {
    return Pixel(scene.light*vec4f(v.pos,1),v.pos,v.material,v.uv);
}
fn hash(p:vec2f) -> f32 {
    var a = fract(p.xyx*vec3f(.1031,.1030,.0973));
    a += dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
}
fn noise(p:vec2f) -> f32 {
    let i=floor(p);
    let r=fract(p);
    let f=r*r*(3.-2.*r);
    return mix(mix(hash(i),hash(i+vec2f(1,0)),f.x),
               mix(hash(i+vec2f(0,1)),hash(i+1.),f.x),f.y);
}
fn clouds(p:vec2f) -> f32 {
    return noise(p)*.5+noise(p*2.15)*.27+noise(p*4.8)*.15+noise(p*11.)*.08;
}
fn rgb(c:u32) -> vec3f {
    return vec3f(f32((c>>16u)&255u),f32((c>>8u)&255u),f32(c&255u))/255.;
}
fn haze() -> vec3f {
    return mix(vec3f(.84,.89,.92),vec3f(1.,.698,.503),scene.sun.w);
}
fn sky(ray:vec3f) -> vec3f {
    let evening=scene.sun.w;
    let sun=max(0.,dot(ray,scene.sun.xyz));
    let high=mix(vec3f(.24,.51,.73),vec3f(.21,.33,.52),evening);
    var c=mix(haze(),high,1.-exp(-max(0.,ray.y)*4.3));
    let q=ray.xz/(max(ray.y,0.)+.105);
    let f=clouds(q*vec2f(.85,1.85)+vec2f(1.7,2.1)+noise(q*3.1)*.27);
    let tint=mix(vec3f(1.,.975,.91),vec3f(1.,.71,.56),evening);
    c=mix(c,tint*(1.17-.38*f),smoothstep(.46,.79,f)*smoothstep(.01,.13,ray.y));
    return c+vec3f(1.,.72,.39)*(.32*pow(sun,18.)+.55*pow(sun,245.))
             +vec3f(1.,.94,.76)*smoothstep(.99991,.99996,sun);
}
// The first pair of cards is the distant silhouette. Secondary clusters
// rotate around the trunk in a golden-angle spiral and share the root seed.
fn plant(v:Vertex,i:u32) -> Vertex {
    let uv=array<vec2f,6>(vec2f(-1,0),vec2f(1,0),vec2f(1,1),vec2f(-1,0),vec2f(1,1),vec2f(-1,1))[i%6u];
    let card=i/6u;
    let seed=v.uv.y;
    let angle=seed+f32(card%2u)*1.570796+f32(card/2u)*2.39996;
    let axis=vec3f(cos(angle),0,sin(angle));
    let pine=(v.material>>24u)==3u;
    var pos=axis*uv.x*select(.305,.192,pine)+vec3f(0,uv.y,0);
    var mat=v.material;
    if card>=2u {
        let k=f32(card/2u);
        let spin=seed+k*2.39996;
        let y=.46+.37*fract(k*.39+seed);
        let radius=select(.163,.19*(1.-y),pine);
        let offset=vec3f(cos(spin)*radius,y,sin(spin)*radius);
        let side=select(.167,.37*(1.-y),pine);
        pos=offset+axis*uv.x*side+vec3f(0,(uv.y-.5)*.375,0);
        mat=0x04000000u|(v.material&0xffffffu);
    }
    return Vertex(v.pos+pos*v.uv.x,mat,uv);
}
@vertex fn tree_depth(v:Vertex,@builtin(vertex_index) i:u32) -> Pixel {
    let t=plant(v,i);
    return Pixel(scene.light*vec4f(t.pos,1),t.pos,t.material,t.uv);
}
@vertex fn tree_camera(v:Vertex,@builtin(vertex_index) i:u32) -> Pixel {
    let t=plant(v,i);
    return Pixel(scene.vp*vec4f(t.pos,1),t.pos,t.material,t.uv);
}
@vertex fn tree_reflected(v:Vertex,@builtin(vertex_index) i:u32) -> Pixel {
    let t=plant(v,i);
    let q=vec3f(t.pos.x,.4-t.pos.y,t.pos.z);
    return Pixel(scene.vp*vec4f(q,1),t.pos,t.material,t.uv);
}

fn canopy(v:Pixel) -> vec2f {
    let p=v.uv*vec2f(6.,11.)+v.p.xz*.11;
    let f=noise(p)*.37+noise(p*3.1)*.29+noise(p*8.6)*.23+noise(p*17.)*.11;
    let u=abs(v.uv.x);
    let y=v.uv.y;
    var d=length(vec2f(u,(y-.65)*2.93));
    if v.mat>>24u==3u {d=max(u+.97*y,1.2-y);}
    if v.mat>>24u==4u {d=length(vec2f(u,(y-.5)*2.));}
    return vec2f(d+(.5-f)*1.51,f);
}
@fragment fn shade_depth(v:Pixel){
    let kind=v.mat>>24u;
    if kind>=2u&&kind<=4u&&(kind==4u||abs(v.uv.x)>.038)&&canopy(v).x>.935 {discard;}
}

// March across the four RC edge links clockwise, testing which side
// of the resulting chord contains the fragment.
fn first(links:vec4f,f:vec2f) -> bool {
    var p=vec2f(links.z,1.);
    if links.y>0. {p=vec2f(1.,links.y);}
    if links.x>0. {p=vec2f(links.x,0.);}
    var q=vec2f(1.,links.y);
    if links.z>0. {q=vec2f(links.z,1.);}
    if links.w>0. {q=vec2f(0.,links.w);}
    let d=q-p;
    return dot(f-p,vec2f(-d.y,d.x))>=0.;
}
fn resolve(ids:vec4u,code:vec4f,f:vec2f,id:u32) -> u32 {
    let t=clamp((code-.5)/33.,vec4f(0.),vec4f(1.));
    let count=dot(step(vec4f(.001),t),vec4f(1.));
    if count==0. {return id;}
    if count<4.&&any(code>=vec4f(34.)) {
        let strip=select(12u,13u,any(code>=vec4f(134.)));
        let pair=(code-34.)%100.;
        let lo=select(t,(floor(pair/10.)+.5)/10.,code>=vec4f(34.));
        let hi=select(t,((pair%10.)+.5)/10.,code>=vec4f(34.));
        for(var j=0;j<4;j++){
            if ids[j]==strip {continue;}
            let same=select(vec4f(0.),vec4f(1.),ids==vec4u(ids[j]));
            let boundary=abs(same-same.yzwx);
            let links=boundary*mix(hi,lo,same.xywx);
            if dot(boundary,vec4f(1.))==2.&&first(links,f)==(same.x>0.) {return ids[j];}
        }
        return strip;
    }
    if count==2. {
        if first(t,f){return ids.x;}
        if t.x>0.{return ids.y;}
        if t.y>0.{return ids.z;}
        return ids.w;
    }
    return id;
}
fn ground(v:Pixel) -> vec3f {
    let palette=array<u32,23>(
      0x92986c,0x97a554,0x516639,0x778858,0xa29488,0xd7b988,0xb2aba1,
      0x636569,0xa45447,0xad9c86,0xc0b5a6,0x998e85,0xc4b9ae,0x8b8883,
      0x957641,0x8c7661,0xb7aba0,0x8e837c,0xdedbcf,0xa7a39a,0x756e60,0xa89176,0x807d79);
    let factor=select(1u,3u,(v.mat&0x40000000u)!=0u);
    let cell=vec2u(v.uv*f32(factor))+1u;
    let index=(v.mat&0x3fffffffu)+cell.x+cell.y*(192u*factor+2u);
    var id=land[index]&255u;
    var ao=1.;
    if factor==3u {
        let grid=v.uv*3.+.5;
        let f=fract(grid);
        let base=(v.mat&0x3fffffffu)+u32(grid.x)+578u*u32(grid.y);
        let a=land[base];let b=land[base+1u];let c=land[base+579u];let d=land[base+578u];
        let packed=vec4u(a,b,c,d);
        let weights=vec4f(1.-f.x,f.x,f.x,1.-f.x)*vec4f(1.-f.y,1.-f.y,f.y,f.y);
        ao-=dot(weights,vec4f(packed>>vec4u(24)))/64.;
        let code=vec4f(vec4u(a>>8u,b>>16u,d>>8u,a>>16u)&vec4u(255));
        id=resolve(packed&vec4u(255),code,f,id);
    }
    let p=v.p.xz;
    var col=rgb(palette[min(22u,id)]);
    let d=distance(scene.eye.xyz,v.p);
    let detail=1.-smoothstep(20.,100.,d);
    let grain=hash(floor(p*61.));
    let stain=noise(p*.25)*.55+noise(p*1.2)*.3+noise(p*6.)*.15;
    if id<=3u {
        col*=.65+.65*stain;
    } else if id==6u||id==10u||id==11u||id==13u||id==22u||id==16u {
        var grid=p/select(vec2f(.47,.37),vec2f(.197,.13),id==11u||id==13u||id==22u);
        grid.x+=.5*(floor(grid.y)%2.);
        let edges=abs(fract(grid)-.5);
        let joint=smoothstep(.454,.50,max(edges.x,edges.y));
        col*=1.+detail*(.19*(hash(floor(grid))-.5)-.20*joint);
    }
    return ao*col*(.87+.23*stain+.17*(grain-.5)*detail)*(.57+.43*smoothstep(.22,.91,v.p.y));
}
fn facade(uv:vec2f,base:vec3f,view:vec3f,n:vec3f) -> vec3f {
    let cell=floor(uv);
    let q=fract(uv);
    let r=abs(q-.5);
    let seed=hash(cell+floor(base.rg*31.));
    let shop=cell.y==0.;
    let opening=select(vec2f(.222,.291),vec2f(.39,.34),shop);
    let edge=max(r.x-opening.x,r.y-opening.y);
    let cornice=smoothstep(.444,.49,r.y);
    var col=base*(.995-.1*cornice-.07*hash(vec2f(11.,cell.y)));
    if edge<.046 {col=base*1.13;}
    if edge<.019 {col=base*.51;}
    if edge<0. {
        let reflected_ray=reflect(view,n);
        col=mix(vec3f(.112,.145,.16),vec3f(.51,.62,.68),smoothstep(-.04,.36,reflected_ray.y)*.71+seed*.29);
        if seed>.954 {col=vec3f(.93,.697,.407);}
        if r.x<.012||abs(q.y-.635)<.012||edge>-.019 {col=base*.82;}
        if q.y>.72 && seed<.5 {col*=.57;}
    }
    if shop&&q.y>.804&&q.y<.965 {
        let stripe=hash(vec2f(floor(uv.x/3.),base.r));
        col=mix(vec3f(.12,.22,.21),vec3f(.59,.22,.13),stripe);
        if q.y>.856&&q.y<.921&&hash(floor(uv*vec2f(21.,48.)))>.52 {col+=.39;}
    }
    if cell.y<0. {col=base*.56;}
    return col;
}
@fragment fn shade(v:Pixel) -> @location(0) vec4f {
    let kind=v.mat>>24u;
    let dist=distance(scene.eye.xyz,v.p);
    let ray=normalize(v.p-scene.eye.xyz);
    var n=normalize(cross(dpdy(v.p),dpdx(v.p)));
    n=select(n,-n,dot(n,ray)>0.);
    if v.p.y<.2 {discard;}
    let projected=(scene.light*vec4f(v.p,1)).xyz;
    let uv=projected.xy*vec2f(.5,-.5)+.5;
    let fade=1.-smoothstep(.8,.99,max(abs(projected.x),abs(projected.y)));
    var shade=1.;
    if fade>0. {
        var sum=0.;
        for(var i=0;i<4;i++){
            let o=vec2f(f32(i%2),f32(i/2))-.5;
            sum+=textureSampleCompareLevel(shadows,pcf,uv+o*.00064,projected.z-.00009);
        }
        shade=mix(1.,sum*.25,fade);
    }
    var col=rgb(v.mat);
    if kind>=128u {col=ground(v);n=select(n,-n,n.y<0.);}
    if kind==1u {
        col=facade(v.uv,col,ray,n);
        col*=.69+.31*smoothstep(0.,1.4,v.uv.y);
    }
    var direct=max(dot(n,scene.sun.xyz),0.);
    if kind>=2u&&kind<=4u {
        let f=canopy(v);
        if f.x>.935 {
            if kind==4u||abs(v.uv.x)>.038||v.uv.y>.63 {discard;}
            col=vec3f(.27,.204,.156);
        } else {
            col*=(.46+.72*f.y)*(.67+.41*v.uv.y);
            direct=clamp(.65+.9*(f.y-.5)-.51*f.x+.26*v.uv.y,0.,1.);
        }
    }
    if kind==0u&&n.y>.65 {
        let wear=noise(v.p.xz*.87)*.085+hash(floor(v.p.xz*53.))*.14;
        col*=.855+wear;
    }
    let warm=mix(vec3f(1.,.837,.618),vec3f(1.,.55,.29),scene.sun.w);
    let ambient=mix(vec3f(.52,.647,.786),vec3f(.45,.46,.58),scene.sun.w);
    col*=ambient*(.87+.13*n.y)+warm*direct*shade*.81;

    let air=1.-exp(-dist*mix(.00084,.00119,scene.sun.w));
    return vec4f(mix(col,haze(),air),1.);
}
@vertex fn screen(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,1.,1.);
}
struct Ocean {
    @location(0) color:vec4f,
    @builtin(frag_depth) depth:f32,
}
@fragment fn sea(@builtin(position) frag:vec4f) -> Ocean {
    let uv=frag.xy/vec2f(1440.,900.);
    let far=scene.inverse*vec4f(uv*vec2f(2,-2)+vec2f(-1,1),.5,1.);
    let ray=normalize(far.xyz/far.w-scene.eye.xyz);
    var c=sky(ray);
    var z=1.;
    if ray.y<-.00001 {
        let d=(.2-scene.eye.y)/ray.y;
        let pos=scene.eye.xyz+d*ray;
        let t=scene.eye.w;
        let p=pos.xz;
        let a=noise(p*vec2f(.27,1.1)+t*.38)-.5;
        let b=noise(p*vec2f(.9,3.8)-t*.64)-.5;
        let wave=vec2f(a*.032+b*.027,a*.13+b*.084)*(.25+.75*exp(-d*.005));
        let r=reflect(ray,normalize(vec3f(wave.x,1.,wave.y)));
        let image=textureSampleLevel(mirror,linear_filter,uv+wave*.39,0.);
        let reflection=mix(sky(r),image.xyz,image.a);
        let light=pow(max(0.,dot(r,scene.sun.xyz)),650.);
        let fresnel=.31+.65*pow(1.+ray.y,5.);
        c=mix(vec3f(.047,.212,.274),reflection,fresnel)+vec3f(1.,.69,.32)*light*1.3;
        c=mix(c,haze(),smoothstep(620.,3800.,d));
        let clip=scene.vp*vec4f(pos,1.);
        z=min(1.,clip.z/clip.w);
    }
    return Ocean(vec4f(c,1.),z);
}
