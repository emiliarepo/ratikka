diagnostic(off, derivative_uniformity);

struct Scene {
    vp: mat4x4f,
    light: mat4x4f,
    rays: mat4x4f,
    eye: vec4f, // seconds
    sun: vec4f, // fixture number
    settings: vec4f, // exposure, pass, shadow radius, vertical fov
    plane: vec4f,
}
struct Material {
    model: mat4x4f,
    base: vec4f,
    extra: vec4f, // land origin or badge ink, shader kind
    uv: vec4f, // repeat, flip, cutoff
    flags: vec4f,
}
@group(0) @binding(0) var<uniform> s: Scene;
@group(0) @binding(4) var post_shadow: texture_depth_2d;
@group(0) @binding(5) var post_pcf:sampler_comparison;
@group(0) @binding(1) var shadow_map: texture_depth_2d;
@group(0) @binding(2) var pcf: sampler_comparison;
@group(0) @binding(3) var mirror: texture_2d<f32>;
@group(0) @binding(4) var filtered: sampler;
@group(0) @binding(5) var linear: sampler;
@group(1) @binding(0) var<uniform> m: Material;
@group(1) @binding(1) var atlas: texture_2d<f32>;
@group(1) @binding(2) var land: texture_2d<f32>;
@group(1) @binding(3) var palette: texture_2d<f32>;
@group(1) @binding(4) var edges: texture_2d<f32>;
@group(1) @binding(5) var excluded: texture_2d<f32>;

fn dusk()->bool {return s.sun.w==1.;}
fn rain()->bool {return s.sun.w==2.;}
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
fn atmosphere(ray:vec3f)->vec3f {
    let h=max(ray.y,0.);
    let cosine=saturate(dot(ray,s.sun.xyz));
    let high=select(vec3f(.058,.24,.53),vec3f(.095,.16,.36),dusk());
    let low=select(vec3f(1.,1.16,1.29),vec3f(1.47,.52,.15),dusk());
    var c=mix(high,low,exp(-h*5.));
    var uv=ray.xz/(h+.055)*1.6;
    var f=0.;
    var amp=.55;
    for(var i=0;i<6;i++){
        f+=noise(uv)*amp;
        uv=mat2x2f(vec2f(1.7,1.17),vec2f(-1.17,1.7))*uv;
        amp*=.51;
    }
    if rain(){return mix(vec3f(.82,.93,1.),vec3f(.18,.24,.32),saturate(f+h*.35))*.84;}
    let clouds=mix(vec3f(1.7,1.64,1.49),vec3f(.47,.52,.62),smoothstep(.42,.82,f));
    let tint=select(vec3f(1),vec3f(1.02,.52,.47),dusk());
    c=mix(c,clouds*tint,smoothstep(.45,.64,f)*smoothstep(0.,.11,h));
    let glow=select(vec3f(1.,.92,.8),vec3f(1.,.51,.19),dusk());
    c+=glow*(.42*pow(cosine,6.)+.66*pow(cosine,110.)+2.*pow(cosine,1450.)+24.*smoothstep(.99995,.99998,cosine));
    return c*select(.84,.75,dusk());
}
@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
    return vec4f(array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3))[i],0,1);
}
fn ray(uv:vec2f)->vec3f {
    return (s.rays*vec4f(uv*vec2f(2,-2)+vec2f(-1,1),1.,1.)).xyz;
}
@fragment fn sky(@builtin(position) p:vec4f)->@location(0) vec4f {
    let size=select(vec2f(1440,900),vec2f(864,540),s.settings.y==1.);
    return vec4f(atmosphere(normalize(ray(p.xy/size))),0.);
}
struct Vertex {
    @location(0) pos:vec3f,
    @location(1) normal:vec3f,
    @location(2) color:vec4f,
    @location(3) uv:vec2f,
    @location(4) span:vec4f,
    @location(5) x:vec4f,
    @location(6) y:vec4f,
    @location(7) z:vec4f,
    @location(8) tint:vec4f,
}
struct Pixel {
    @builtin(position) clip:vec4f,
    @location(0) pos:vec3f,
    @location(1) normal:vec3f,
    @location(2) color:vec4f,
    @location(3) uv:vec2f,
    @location(4) span:vec4f,
    @location(5) local:vec3f,
}
@vertex fn vertex(v:Vertex)->Pixel {
    let transform=m.model*transpose(mat4x4f(v.x,v.y,v.z,vec4f(0,0,0,1)));
    let world=transform*vec4f(v.pos,1);
    let a=transform[0].xyz;
    let b=transform[1].xyz;
    let c=transform[2].xyz;
    let n=mat3x3f(cross(b,c),cross(c,a),cross(a,b))*v.normal;
    var uv=v.uv*m.uv.xy;
    var color=v.color*v.tint;
    if m.extra.w>6. && m.extra.w<10. {
        let cell=floor(color.r*.5);
        color.r-=2.*cell;
        uv=(uv+vec2f(cell%4.,1.-floor(cell*.25)))*.25;
    }
    if m.uv.z>0.{uv.y=1.-uv.y;}
    return Pixel(s.vp*world,world.xyz,n*inverseSqrt(max(1e-18,dot(n,n))),color,uv,v.span,v.pos);
}
@fragment fn cutout(v:Pixel){
    if textureSample(atlas,filtered,v.uv).a<m.uv.w{discard;}
}

// The compiler encodes single crossings in 1..33 and pairs in 34..233.
// Decode the same strip, saddle and curb cases as the city edge shader.
fn first(t:vec4f,f:vec2f)->bool{
    let p=select(select(vec2f(t.z,1),vec2f(1,t.y),t.y>0.),vec2f(t.x,0),t.x>0.);
    let q=select(select(vec2f(1,t.y),vec2f(t.z,1),t.z>0.),vec2f(0,t.w),t.w>0.);
    let v=q-p;
    return dot(f-p,vec2f(-v.y,v.x))>=0.;
}
fn strip(ids:vec4f,code:vec4f,t:vec4f,f:vec2f)->f32{
    let core=select(13.,12.,!any(code>=vec4f(134))&&(any(code>=vec4f(34))||any(ids==vec4f(12))));
    let dual=code>=vec4f(34);
    let pair=(code-34.)%vec4f(100);
    let lo=select(t,(floor(pair/10.)+.5)/10.,dual);
    let hi=select(t,(pair%vec4f(10)+.5)/10.,dual);
    for(var j=0;j<4;j++){
        if ids[j]==core{continue;}
        let same=select(vec4f(0),vec4f(1),ids==vec4f(ids[j]));
        let boundary=abs(same-same.yzwx);
        let links=boundary*mix(hi,lo,same.xywx);
        if dot(boundary,vec4f(1))==2. && first(links,f)==(same.x>0.){return ids[j];}
    }
    return core;
}
fn link_id(u:f32,code:f32,left:f32,right:f32)->f32{
    if code<=33.{return select(right,left,u<(code-.5)/33.);}
    let pair=(code-34.)%100.;
    if u<(floor(pair/10.)+.5)/10.{return left;}
    if u>(pair%10.+.5)/10.{return right;}
    return select(12.,13.,code>=134.);
}
fn tile(p:vec2i)->f32{return round(textureLoad(land,p,0).r*255.);}
fn resolve(grid:vec2f,base:f32)->vec2f {
    let ij=vec2i(floor(grid));
    let f=fract(grid);
    let a=textureLoad(edges,ij,0);
    let b=textureLoad(edges,ij+vec2i(1,0),0);
    let c=textureLoad(edges,ij+vec2i(1),0);
    let d=textureLoad(edges,ij+vec2i(0,1),0);
    let weights=vec4f(1.-f.x,f.x,f.x,1.-f.x)*vec4f(1.-f.y,1.-f.y,f.y,f.y);
    let brightness=1.-dot(weights,vec4f(a.b,b.b,c.b,d.b))*(255./64.);
    let code=round(vec4f(a.r,b.g,d.r,a.g)*255.);
    let t=saturate((code-.5)/33.);
    let count=dot(step(vec4f(.001),t),vec4f(1));
    let proximity=vec4f(a.a,b.a,c.a,d.a);
    if count==0. && dot(proximity,vec4f(1))==0.{return vec2f(base,brightness);}
    let ids=vec4f(tile(ij),tile(ij+vec2i(1,0)),tile(ij+vec2i(1)),tile(ij+vec2i(0,1)));
    let curb=any((code>=vec4f(34))&(code<vec4f(134)));
    let bed=any(code>=vec4f(134));
    let corner=any(ids==vec4f(12))||any(ids==vec4f(13));
    var id=base;
    if count<4. && !(curb&&bed) && (curb||bed||(count==3.&&corner)){
        id=strip(ids,code,t,f);
    }else if count==2. && !curb && !bed{
        id=select(select(select(ids.w,ids.z,t.y>0.),ids.y,t.x>0.),ids.x,first(t,f));
    }else if count>0.{
        let r=f-.5;
        let u=.5+.5*r/max(.00001,max(abs(r.x),abs(r.y)));
        if abs(r.x)>abs(r.y){
            id=select(link_id(u.y,code.w,ids.x,ids.w),link_id(u.y,code.y,ids.y,ids.z),r.x>0.);
        }else{
            id=select(link_id(u.x,code.x,ids.x,ids.y),link_id(u.x,code.z,ids.w,ids.z),r.y>0.);
        }
    }
    if curb||bed||(id!=7.&&id!=22.&&id!=6.&&id!=10.&&id!=11.&&id!=12.){return vec2f(id,brightness);}
    let signs=select(vec4f(1),vec4f(-1),(ids==vec4f(7))|(ids==vec4f(22)));
    let sd=dot(weights,signs*(1.-proximity*(255./128.)))*.48;
    let gutter=1.-smoothstep(.012,.065,abs(sd+.014));
    let lip=smoothstep(.0,.024,sd)*(1.-smoothstep(.084,.106,sd));
    let joint=1.-smoothstep(.002,.016,abs(sd-.107));
    let active_weight=dot(weights,step(vec4f(.001),proximity));
    return vec2f(id,brightness*(1.+smoothstep(.42,.93,active_weight)*(.19*lip-.32*gutter-.22*joint)));
}
fn ground(p:vec2f)->vec4f{
    let local=p-m.extra.xy;
    let far=m.extra.w==2.;
    if far && textureLoad(excluded,vec2i(local/192.),0).r>.5{discard;}
    let st=select(local*m.extra.z+1.,local/8.+.5,far);
    var material=vec2f(tile(vec2i(st)),1.);
    if m.extra.w==3.{material=resolve(st-.5,material.x);}
    let id=material.x;
    var color=textureLoad(palette,vec2i(i32(id),0),0).rgb;
    let cloud=noise(p*.46)+noise(p*2.7)*.35;
    let footprint=max(length(dpdx(p)),length(dpdy(p)));
    let grit=mix(hash(floor(p*105.)),.5,smoothstep(.006,.026,footprint));
    if (id==6. || id==10. || id==11. || id==12. || id==13. || id==16. || id==17. || id==19. || id==20. || id==22.){
        var uv=mat2x2f(vec2f(.998,.055),vec2f(-.055,.998))*p/select(vec2f(.2,.14),vec2f(.42),id==6.);
        let aa=fwidth(uv);
        uv.x+=.5*(floor(uv.y)-2.*floor(.5*uv.y));
        let joint=smoothstep(vec2f(0),.04+aa,min(fract(uv),1.-fract(uv)));
        let fade=smoothstep(.2,.65,max(aa.x,aa.y));
        color*=mix(mix(.45,.82+.34*hash(floor(uv)),min(joint.x,joint.y)),.92,fade);
    }
    let film=select(0.,smoothstep(.22,.85,cloud),rain()&&id>3.5);
    return vec4f(color*(.68+.31*cloud+.23*grit)*(1.-film*.52)*material.y,film);
}
fn visibility(p:vec3f,n:vec3f)->f32{
    let q=(s.light*vec4f(p+n*s.settings.z*.00058,1)).xyz;
    let uv=q.xy*vec2f(.5,-.5)+.5;
    let fade=smoothstep(.87,1.,max(abs(q.x),abs(q.y)));
    if fade>=1.{return 1.;}
    var sum=0.;
    let dx=vec2f(.72,.31)/3072.;
    let dy=vec2f(-dx.y,dx.x);
    sum+=textureSampleCompareLevel(shadow_map,pcf,uv+dx,q.z-.000015);
    sum+=textureSampleCompareLevel(shadow_map,pcf,uv-dx,q.z-.000015);
    sum+=textureSampleCompareLevel(shadow_map,pcf,uv+dy,q.z-.000015);
    sum+=textureSampleCompareLevel(shadow_map,pcf,uv-dy,q.z-.000015);
    return mix(sum*.25,1.,fade);
}
fn fog(c:vec3f,p:vec3f)->vec3f{
    let delta=p-s.eye.xyz;
    let dist=length(delta);
    let density=select(.00043,.0012,rain());
    let scatter=select(select(.00016,.00135,s.sun.w==4.),.00065,rain());
    let amount=1.-exp(-dist*density-min(dist,125.)*scatter);
    let haze=select(vec3f(.49,.6,.74),vec3f(1.,.67,.42),dusk());
    let glare=pow(saturate(dot(normalize(delta),s.sun.xyz)),12.)*select(1.,.6,dusk());
    return mix(c,haze*(1.+select(glare*.95,0.,rain())),amount);
}
fn lamp(p:vec3f,n:vec3f,v:vec3f,source:vec3f,base:vec3f,film:f32)->vec3f{
    let diff=source-p;
    let l=normalize(diff);
    let falloff=6.*(1.-smoothstep(2.,6.,length(diff)))/(1.+dot(diff,diff)*.37);
    let spec=film*2.7*pow(saturate(dot(normalize(l+v),n)),86.);
    return vec3f(1.,.42,.10)*falloff*(base*saturate(dot(n,l))+spec);
}
@fragment fn surface(v:Pixel)->@location(0) vec4f{
    let k=m.extra.w;
    let tex=textureSample(atlas,filtered,v.uv);
    if tex.a<m.uv.w{discard;}
    let view=normalize(s.eye.xyz-v.pos);
    var n=normalize(v.normal+vec3f(0,.000001,0));
    if dot(n,view)<0.{n=-n;}
    var base=m.base.rgb*v.color.rgb*tex.rgb;
    var alpha=m.base.a;
    var film=0.;
    var gloss=m.flags.y;
    let tree=k>=6.&&k<10.;
    if k>=1.&&k<=3.{
        let g=ground(v.local.xz);
        base=g.rgb;
        film=g.a;
    }else if k==4.{
        let graphic=vec2f((.641-v.local.z)*sign(v.local.x),v.local.y-.8305);
        let uv=graphic*vec2f(.5/.728,.375/.273)+vec2f(712./1024.,233./512.);
        let coverage=textureSample(atlas,filtered,vec2f(uv.x,1.-uv.y)).a;
        let marked=v.color.a>.5 && all(abs(graphic)<vec2f(.364,.1365));
        base=mix(v.color.rgb,m.extra.xyz,select(0.,coverage,marked));
    }else if k==5.{
        let tile_pos=abs(fract(v.span.xy)-.5);
        let edge=vec2f(.215,.287)-tile_pos;
        let width=max(fwidth(v.span.xy),vec2f(.001));
        let mask=smoothstep(-width*.5,width*.5,edge);
        gloss=select(0.,mask.x*mask.y,v.span.w>.9 && v.span.y>=0. && v.span.y<v.span.z);
        base=mix(v.color.rgb,vec3f(.035,.058,.081),gloss);
    }else if tree{
        base=v.color.rgb*tex.rgb/max(.62,tex.a);
    }else if k==10.{
        base=v.color.rgb*.64;
    }
    let shadow=visibility(v.pos,n);
    let ndl=dot(n,s.sun.xyz);
    let ambient=select(vec3f(.39,.49,.68),vec3f(.42,.41,.56),dusk())*.67;
    let sun=select(vec3f(1.,.86,.62),vec3f(1.,.41,.117),dusk())*select(select(2.05,.55,rain()),2.45,dusk());
    // Broad sky and ground bounce keep details readable in deep shade.
    let fill=select(.13,.04,rain());
    var c=base*(ambient*(1.+.08*n.y)+sun*max(0.,ndl)*mix(fill,.83,shadow));
    if tree{c+=base*sun*.21*max(0.,-ndl)*shadow;}
    let rim=pow(1.-saturate(dot(n,view)),3.);
    let spec=pow(saturate(dot(normalize(view+s.sun.xyz),n)),mix(18.,118.,gloss));
    c+=shadow*sun*spec*mix(.02,.31,gloss)*select(1.,.018,rain())*saturate(ndl*8.);
    c+=ambient*(.024+rim*.17)*gloss;
    // A broad reflected highlight on coated metal even in building shade.
    let reflection=reflect(-view,n);
    let highlight=pow(saturate(dot(reflection,s.sun.xyz)),62.);
    c+=sun*highlight*gloss*.081*(1.-shadow)*select(1.,.03,rain());
    if rain(){
        c+=lamp(v.pos,n,view,vec3f(-68.25,4.24,-124.9),base,film);
        c+=lamp(v.pos,n,view,vec3f(-65.85,4.27,-128.14),base,film);
    }
    if m.flags.x>0.{c=base;}
    if k==10.{
        let uv=vec2f(1.-v.clip.x/1440.,v.clip.y/900.+sin(v.local.z*4.2)*.0015+sin(v.local.y*3.)*.001);
        let reflected=textureSampleLevel(mirror,linear,uv,0.).rgb;
        c+=reflected*vec3f(.69,.85,.98)*(.67+.38*rim);
        alpha=.74+.16*rim;
    }else if alpha<1.{
        c+=ambient*(.1+.44*rim);
    }
    return vec4f(fog(c,v.pos),select(film,alpha,alpha<1.));
}
struct Ocean {
    @builtin(position) clip:vec4f,
    @location(0) world:vec3f,
}
@vertex fn ocean(@builtin(vertex_index) i:u32)->Ocean{
    let corner=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1))[i];
    let xz=corner*7500.+vec2f(3000,-800);
    let world=vec3f(xz.x,.2,xz.y);
    return Ocean(s.vp*vec4f(world,1),world);
}
@fragment fn water(v:Ocean)->@location(0) vec4f{
    let p=v.world.xz;
    let wind=vec2f(.13,.25)*s.eye.w;
    let n=noise(p*vec2f(.38,1.3)+wind)+.47*noise(p*vec2f(1.3,4.)-wind);
    let slope=vec2f(noise(p*.68-wind)-.5,n-.73)*.092;
    let normal=normalize(vec3f(slope.x,1.,slope.y));
    let view=normalize(s.eye.xyz-v.world);
    let fresnel=.14+.85*pow(1.-saturate(dot(normal,view)),4.);
    var reflection=vec3f(.42,.56,.73);
    if dusk(){
        let uv=vec2f(v.clip.x/1440.,1.-v.clip.y/900.);
        reflection=textureSampleLevel(mirror,linear,uv+slope*vec2f(.34,1.3),0.).rgb;
    }
    let sun=pow(saturate(dot(normal,normalize(view+s.sun.xyz))),850.);
    let c=vec3f(.012,.065,.09)+reflection*fresnel+vec3f(1.,.64,.26)*sun*2.7;
    return vec4f(fog(c,v.world),0.);
}

// Separate entry point. The resolved HDR alpha channel carries wetness.
@group(0) @binding(1) var hdr: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_depth_multisampled_2d;
@group(0) @binding(3) var clamp_filter: sampler;
const size=vec2f(1440,900);
fn distance_at(p:vec2f)->f32{
    let z=textureLoad(depth,clamp(vec2i(p),vec2i(0),vec2i(1439,899)),0);
    return 1./mix(1./8000.,20.,z);
}
fn wet_reflection(pos:vec3f,dir:vec3f)->vec3f{
    let r=reflect(normalize(dir),vec3f(0,1,0));
    let fallback=atmosphere(r);
    let start=s.vp*vec4f(pos,1);
    let delta=s.vp*vec4f(r,0);
    var previous=0.;
    for(var i=1;i<=96;i++){
        let step=f32(i)*.5;
        let t=.085*step+.021*step*step;
        let clip=start+delta*t;
        let uv=clip.xy/clip.w*vec2f(.5,-.5)+.5;
        if any(uv<vec2f(0))||any(uv>vec2f(1)){break;}
        let gap=clip.w-distance_at(uv*size);
        if gap>0. && gap<.3+.06*step && previous<=0.{
            let fade=smoothstep(0.,.07,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
            // Refine coarse hits before sampling, especially across a thin trunk.
            var low=.085*(step-.5)+.021*(step-.5)*(step-.5);
            var high=t;
            var hit_uv=uv;
            for(var j=0;j<4;j++){
                let mid=(low+high)*.5;
                let q=start+delta*mid;
                let trial=q.xy/q.w*vec2f(.5,-.5)+.5;
                if q.w>distance_at(trial*size){high=mid;hit_uv=trial;}
                else{low=mid;}
            }
            // Reject isolated depth spikes (e.g. overhead wires). A small
            // footprint softens transitions between wet paving and puddles.
            let expected=start.w+delta.w*high;
            var reflected=vec3f(0);
            var weight=0.;
            for(var k=0;k<5;k++){
                let offset=array<vec2f,5>(vec2f(0),vec2f(-2,-1),vec2f(2,1),vec2f(-1,2),vec2f(1,-2))[k];
                let tap=hit_uv+offset/size;
                let valid=1.-smoothstep(.18,1.,abs(distance_at(tap*size)-expected));
                reflected+=textureSampleLevel(hdr,clamp_filter,tap,0.).rgb*valid;
                weight+=valid;
            }
            return mix(fallback,reflected/max(.001,weight),fade*.76*smoothstep(1.,4.,weight));
        }
        previous=gap;
    }
    return fallback;
}
fn streaks(uv:vec2f,scale:f32,seed:f32)->f32{
    var p=uv*vec2f(350.,18.)*scale;
    p.x+=p.y*3.;
    p.y-=s.eye.w*14.*scale;
    let n=fract(52.982*fract(dot(floor(p),vec2f(.06711,.005837))+seed));
    let f=abs(fract(p)-.5);
    return smoothstep(.91,1.,n)*(1.-smoothstep(.0,.19*scale,f.x))*(1.-smoothstep(.03,.38,f.y));
}
fn aces(x:vec3f)->vec3f{
    let a=x*(2.51*x+.03);
    let b=x*(2.43*x+.59)+.14;
    return saturate(a/b);
}
@fragment fn post(@builtin(position) p:vec4f)->@location(0) vec4f{
    let uv=p.xy/size;
    let original=textureLoad(hdr,vec2i(p.xy),0);
    let z=distance_at(p.xy);
    let dir=ray(uv);
    var color=original.rgb;
    var occlusion=0.;
    var glow=vec3f(0);
    let radius=clamp(420./z,2.,48.);
    for(var i=0;i<12;i++){
        let a=f32(i)*2.399963;
        let axis=vec2f(cos(a),sin(a));
        let offset=axis*(.12+.074*f32(i));
        if z<160.{
            let a=z-distance_at(p.xy+offset*radius);
            let b=z-distance_at(p.xy-offset*radius);
            let bend=a+b;
            occlusion+=smoothstep(.055,.36,bend)*(1.-smoothstep(.45,1.45,max(abs(a),abs(b))));
        }
        let sample_color=textureSampleLevel(hdr,clamp_filter,uv+offset*19./size,0.).rgb;
        glow+=max(vec3f(0),sample_color-1.6);
    }
    color*=1.-.045*occlusion;
    if rain() && original.a>.015 && z<200.{
        let world=s.eye.xyz+dir*z;
        let ripple=vec2f(noise(world.xz*4.3),noise(world.zx*8.6))-.5;
        let reflected=wet_reflection(world,dir+vec3f(ripple.x,0,ripple.y)*.017);
        let fresnel=.075+.59*pow(1.-abs(normalize(dir).y),4.);
        color=mix(color,reflected,fresnel*original.a);
    }
    if dusk() || s.sun.w==4.{
        let cosine=saturate(dot(normalize(dir),s.sun.xyz));
        let phase=.77/pow(1.23-.96*cosine,1.5);
        let distance=min(z,125.);
        var scatter=0.;
        let start=(s.light*vec4f(s.eye.xyz,1.)).xyz;
        let step=(s.light*vec4f(dir*distance/16.,0.)).xyz;
        for(var i=0;i<16;i++){
            let q=start+step*(f32(i)+.5);
            let uv_light=q.xy*vec2f(.5,-.5)+.5;
            let sunlit=textureSampleCompareLevel(post_shadow,post_pcf,uv_light,q.z);
            scatter+=select(1.,sunlit,all(abs(q.xy)<vec2f(1.)));
        }
        let energy=select(vec3f(1.,.88,.67)*.00132,vec3f(1.,.5,.13)*.00015,dusk());
        let sky_attenuation=select(1.,.33,z>7999.);
        color+=energy*distance*phase*scatter/16.*(1.-original.a)*sky_attenuation;
    }
    color=aces((color+glow*.017)*s.settings.x*1.2);
    if rain(){
        let drops=streaks(uv,1.,.51)+streaks(uv,1.9,.75);
        color=mix(color,vec3f(.60,.83,1.),drops*.14);
    }
    return vec4f(color,1);
}
