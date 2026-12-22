import {cinemaShader} from './cinema.js'
// Invert Three's perspective depth for both the live stage and ordinary
// depth targets used by standalone scenes. Shadow maps stay orthographic.
export const viewDepth = `
uniform highp sampler2D depthMap;
uniform vec2 clipRange;
float distanceAt(vec2 uv) {
  float z = texture2D(depthMap,uv).r;
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    return exp2(z * log2(clipRange.y + 1.)) - 1.;
  #elif defined(USE_REVERSED_DEPTH_BUFFER)
    return clipRange.x / mix(clipRange.x/clipRange.y,1.,z);
  #else
    return clipRange.x / mix(1.,clipRange.x/clipRange.y,z);
  #endif
}
`

const common = viewDepth + `
varying vec2 vUv;
uniform sampler2D image, spill;
uniform vec2 pixel;
uniform float night, exposure, hasSpill;
`

export const field = common + `
uniform vec4 frustum;
uniform vec3 sunEye;
uniform mat4 sunClip;
uniform highp sampler2DShadow visibility;
#ifdef FAR_STEPS
uniform highp sampler2DShadow distantSun;
uniform mat4 distantClip;
uniform float distant;
#endif
uniform float scattering, high;
uniform vec4 vertical;

vec3 ray(vec2 uv) {
  return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.);
}
vec3 offsetAt(vec3 p, vec2 uv) {
  return ray(uv)*distanceAt(uv)-p;
}
// One-sided differences avoid normals stretched across the skyline.
vec3 tangentAt(vec3 p, vec2 uv, vec2 stepUV) {
  vec3 a = offsetAt(p,uv+stepUV);
  vec3 b = -offsetAt(p,uv-stepUV);
  return abs(a.z)<abs(b.z) ? a : b;
}
vec2 contact(vec2 uv, vec3 p, float seed) {
  if (-p.z>105.) return vec2(0.);
  vec3 n = cross(tangentAt(p,uv,vec2(pixel.x,0.)),tangentAt(p,uv,vec2(0.,pixel.y)));
  n *= inversesqrt(max(dot(n,n),1.e-18));
  float metres = -2.*p.z*pixel.y*frustum.y;
  float radius = min(1.45,metres*78.);
  float angle = seed*6.2831853;
  vec2 dir = vec2(cos(angle),sin(angle));
  float sum = 0., bounce = 0.;
  for(int i=0;i<TAPS;i++){
    float f = (float(i)+.55)/float(TAPS);
    vec2 d = round(dir*(1.+radius/metres*f*f))*pixel;
    vec2 sampleUV = clamp(uv+d,.5*pixel,1.-.5*pixel);
    vec3 delta = offsetAt(p,sampleUV);
    float r2 = dot(delta,delta);
    float facing = dot(n,delta)*inversesqrt(max(r2,1.e-10));
    float range = max(0.,1.-r2/(radius*radius));
    sum += max(0.,facing-.085)*range*range;
    dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  float occlusion = min(.46,sum*(2.55/float(TAPS)));
  #ifdef WINDOW_LIGHT
    // Short-range screen-space contact shadows toward the sun ground tram
    // bogies, tires, kerbs, bollards and pedestrians where the 152 m shadow
    // map texels are too coarse.
    if(high>.0&&night<.85&&-p.z<50.&&dot(n,sunEye)>.05){
      float cs=0.;
      for(int i=0;i<4;i++){
        float d=.11+(float(i)+seed)*.25;
        vec3 q=p+sunEye*d;
        if(q.z>-.1)break;
        vec2 quv=(q.xy/(-q.z*frustum.xy)-frustum.zw)*.5+.5;
        vec2 edge=min(quv,1.-quv);
        if(min(edge.x,edge.y)<.005)break;
        float dz=(-q.z)-distanceAt(quv);
        if(dz>.022&&dz<.48){
          cs=max(cs,(1.-smoothstep(.24,.48,dz))*(1.-float(i)*.17));
        }
      }
      occlusion=min(.64,occlusion+cs*.34*(1.-night)*(1.-smoothstep(32.,50.,-p.z)));
    }
    // On upward-facing surfaces, look just above the receiver for visible
    // shopfronts. Use depth to bound the light to the first few metres of
    // pavement. A distant window above a roof cannot light the parapet.
    float upward=smoothstep(.22,.85,dot(n,vertical.xyz));
    if(high*night>.005&&upward>.0&&-p.z>2.){
      // A stratified arc on the image plane, rotated with the camera.
      vec2 axis=vertical.xy+vertical.z*p.xy/-p.z;
      axis*=inversesqrt(max(dot(axis,axis),.0001));
      vec2 side=vec2(axis.y,-axis.x);
      for(int i=0;i<6;i++){
        float f=(float(i)+seed)/6.;
        float height=.42+1.93*fract(f*3.+seed*.62);
        vec2 shift=side*(f-.5)*3.1+axis*height;
        vec2 q=uv+shift/(2.*frustum.xy*max(-p.z,6.));
        vec2 edge=min(q,1.-q);
        float valid=smoothstep(.0,.018,min(edge.x,edge.y));
        vec3 delta=offsetAt(p,q);
        float r2=dot(delta,delta);
        float facing=max(0.,dot(n,delta)*inversesqrt(max(.01,r2)));
        float falloff=max(0.,1.-r2/21.);
        vec3 c=texture2D(image,q).rgb;
        float flux=clamp(dot(c,vec3(.55,.41,.04))-.11,0.,.86);
        bounce+=valid*flux*facing*falloff*falloff;
      }
      bounce*=upward/6.;
    }
  #endif
  return vec2(occlusion,bounce)*(1.-smoothstep(42.,105.,-p.z));
}

// Integrate the illuminated part of the viewing ray in the existing
// directional shadow volume. This also sees casters outside the viewport.
float shafts(vec3 view, float seed) {
  if(scattering<.001) return 0.;
  float lengthM = min(length(view),76.);
  vec3 dir = normalize(view);
  float phase = max(dot(dir,sunEye),0.);
  float air = .009*pow(phase,4.)+.115*pow(phase,24.);
  // Concentrate the optical depth near the viewer, where gaps in the
  // canopy and street wall cast the most legible shadows.
  float density = 1.-exp(-lengthM/31.);
  if(air<.001 || lengthM<.5) return 0.;
  vec3 start = sunClip[3].xyz;
  vec3 travel = mat3(sunClip)*dir;
  float light = 0.;
  for(int i=0;i<STEPS;i++){
    float t = (float(i)+seed)/float(STEPS);
    vec3 q = start+travel*(-31.*log(1.-density*t));
    vec3 edge = min(q,1.-q);
    float valid = smoothstep(0.,.065,min(min(edge.x,edge.y),edge.z));
    light += valid*texture(visibility,q);
  }
  float sunlit = light/float(STEPS);
  float veil = density*sunlit;
  // Raise local contrast where only part of the ray is lit.
  float beam = scattering*air*veil*(1.65-.85*veil);
  #ifdef FAR_STEPS
    // Sunbeams between buildings, down the whole street.
    float end = min(length(view),520.);
    if(distant>.0&&end>70.){
      start = distantClip[3].xyz;
      travel = mat3(distantClip)*dir;
      light = 0.;
      for(int i=0;i<FAR_STEPS;i++){
        float t = (float(i)+seed)/float(FAR_STEPS);
        vec3 q = start+travel*mix(66.,end,t*t);
        vec3 edge = min(q,1.-q);
        light += min(edge.x,edge.y)<0.?1.:texture(distantSun,q);
      }
      beam += scattering*(.012*pow(phase,3.)+.10*pow(phase,16.))*light/float(FAR_STEPS)*(1.-exp(-(end-66.)/240.));
    }
  #endif
  return beam;
}
void main() {
  vec2 uv = (floor(vUv/pixel)+.5)*pixel;
  vec3 p = ray(uv)*distanceAt(uv);
  float seed = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 surface = contact(uv,p,seed);
  gl_FragColor = vec4(surface.x,shafts(p,seed),-p.z,surface.y);
}
`

// Light carried between surfaces a few metres apart, at quarter resolution.
// RGB is sunlit colour seen from the receiver and alpha is the blocked sky.
// A 4 x 4 rotation pattern matches the resolve below, so the pattern cancels
// without a history buffer.
export const gather = common + `
uniform vec4 frustum;
vec3 ray(vec2 uv) {
  return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.);
}
vec3 offsetAt(vec3 p, vec2 uv) {
  return ray(uv)*distanceAt(uv)-p;
}
vec3 tangentAt(vec3 p, vec2 uv, vec2 stepUV) {
  vec3 a = offsetAt(p,uv+stepUV);
  vec3 b = -offsetAt(p,uv-stepUV);
  return abs(a.z)<abs(b.z) ? a : b;
}
void main(){
  vec2 uv = (floor(vUv/pixel)+.5)*pixel;
  float z = distanceAt(uv);
  gl_FragColor = vec4(0.);
  if(z>170.||z<.6)return;
  vec3 p = ray(uv)*z;
  vec3 n = cross(tangentAt(p,uv,vec2(pixel.x,0.)),tangentAt(p,uv,vec2(0.,pixel.y)));
  n *= inversesqrt(max(dot(n,n),1.e-18));
  float metres = 2.*z*pixel.y*frustum.y;
  float radius = min(REACH,metres*.31/pixel.y);
  ivec2 cell = ivec2(gl_FragCoord.xy)&3;
  int k = cell.x*4+((cell.y+cell.x*2)&3);
  float seed = (float(k)+.5)/16.;
  float angle = seed*6.2831853;
  vec2 dir = vec2(cos(angle),sin(angle));
  vec4 sum = vec4(0.);
  for(int i=0;i<TAPS;i++){
    float f = (float(i)+fract(seed*7.+.3))/float(TAPS);
    vec2 q = uv+dir*(2.+radius/metres*f*sqrt(f))*pixel;
    vec2 edge = min(q,1.-q);
    if(min(edge.x,edge.y)>.002){
      vec3 delta = offsetAt(p,q);
      float r2 = dot(delta,delta);
      float facing = max(0.,dot(n,delta)*inversesqrt(max(r2,1.e-8))-.06);
      float reach = max(0.,1.-r2/(radius*radius));
      sum += vec4(min(texture2D(image,q).rgb,vec3(1.4)),1.)*facing*reach;
    }
    dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  gl_FragColor = sum/float(TAPS)*(1.-smoothstep(90.,170.,z));
}
`

export const settle = common + `
uniform sampler2D source;
void main(){
  vec2 texel = 1./vec2(textureSize(source,0));
  float z = distanceAt(vUv);
  vec4 sum = vec4(0.);
  float total = 0.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 q = vUv+vec2(x,y)*texel;
    float dz = (distanceAt(q)-z)/(.05+.05*z);
    float w = (abs(x)==2?1.:2.)*(abs(y)==2?1.:2.)/(1.+dz*dz*4.);
    sum += texture2D(source,q)*w;
    total += w;
  }
  gl_FragColor = sum/total;
}
`

// Bilateral prefilter at field resolution, then a depth-guided quadratic
// B-spline at display resolution. Never accumulate history across camera cuts.
export const smooth = `
varying vec2 vUv;
uniform sampler2D raw;
void main(){
  vec2 texel = 1./vec2(textureSize(raw,0));
  vec4 center = texture2D(raw,vUv);
  if(center.z>106. && center.y<.0005){
    gl_FragColor = vec4(0.,0.,center.z,0.);
    return;
  }
  vec4 sum = vec4(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 d = vec2(x,y);
    vec4 sampleValue = texture2D(raw,vUv+d*texel);
    float dz = (sampleValue.z-center.z)/(.018+.044*center.z);
    float w = 1./(1.+.45*dot(d,d)+dz*dz);
    sum += vec4(sampleValue.xyw,1.)*w;
  }
  gl_FragColor = vec4(sum.xy/sum.w,center.z,sum.z/sum.w);
}
`

export const extract = common + `
vec3 high(vec2 uv){
  vec3 c = min(texture2D(image,uv).rgb+(hasSpill>.5?texture2D(spill,uv).rgb:vec3(0.)),vec3(8.));
  float l = dot(c,vec3(.2126,.7152,.0722))*exposure;
  float threshold = mix(1.05,.42,night);
  float knee = clamp(l-threshold+.22,0.,.44);
  return c*(max(knee*knee/.88,l-threshold)/max(l,.001));
}
void main(){
  vec2 d = pixel*vec2(1.,-1.);
  gl_FragColor = vec4(.25*(high(vUv+pixel)+high(vUv-pixel)+high(vUv+d)+high(vUv-d)),1.);
}
`

export const blur = `
varying vec2 vUv;
uniform sampler2D source;
uniform float stride;
void main(){
  vec2 d = vec2(stride)/vec2(textureSize(source,0));
  vec3 c = 4.*texture2D(source,vUv).rgb;
  c += 2.*(texture2D(source,vUv+vec2(d.x,0.)).rgb+texture2D(source,vUv-vec2(d.x,0.)).rgb);
  c += 2.*(texture2D(source,vUv+vec2(0.,d.y)).rgb+texture2D(source,vUv-vec2(0.,d.y)).rgb);
  c += texture2D(source,vUv+d).rgb+texture2D(source,vUv-d).rgb;
  d.y *= -1.;
  c += texture2D(source,vUv+d).rgb+texture2D(source,vUv-d).rgb;
  gl_FragColor = vec4(c*.0625,1.);
}
`

export const composite = common + `
uniform sampler2D lighting,bloom,indirect;
uniform highp sampler2DShadow distantSun;
uniform mat4 sunClip,distantClip;
uniform vec3 sunEye,beam,skyFill,groundFill,fillEye;
uniform float distant,haze;
uniform vec3 sunlight,airTint;
uniform vec4 frustum,vertical;
uniform float high,lowSun,air,adaptation,scattering,film,amber;

// Neutral subtracts the smallest channel near black. That deepens blue shade
// into navy and drops night streets to black. Roll each channel through a
// gentle toe and a long shoulder instead, so bright light bleeds to white.
vec3 develop(vec3 c){
  c *= exposure*film;
  c = mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.07-.07*smoothstep(.0,.6,amber));
  vec3 toe = c*pow(clamp(c*3.2,0.,1.),vec3(.27));
  vec3 over = max(vec3(0.),c-.46);
  // Half exponential, half hyperbolic: whites arrive early but the sun's
  // disc still reads against its own glow.
  vec3 shoulder = .46+.27*(1.-exp(-over/.54))+.29*over/(over+.54);
  return mix(toe,shoulder,step(.46,c));
}
// Integrate an exponentially thinning layer between eye and surface. The two
// quadrature points keep a clear view over the fog from high bridge decks.
vec3 atmosphere(vec3 c,float z){
  vec3 v = vec3((2.*vUv-1.+frustum.zw)*frustum.xy,-1.)*z;
  float reach = length(v);
  float nearEye = smoothstep(2.,6.,reach);
  float shadow = 1.-smoothstep(.055,.32,dot(c,vec3(.21,.72,.07)));
  c *= 1.+.18*adaptation*nearEye*shadow*(1.-smoothstep(16.,40.,reach));
  if(z>2600. || reach<5.)return c;
  float rise = dot(v,vertical.xyz);
  vec2 height = max(vec2(0.),vertical.w+rise*vec2(.211325,.788675));
  float layer = dot(exp2(-height/27.),vec2(.5));
  float opticalDepth = (reach-5.)*air*layer;
  float amount = (1.-exp(-opticalDepth))*(1.-smoothstep(1200.,2600.,z));
  float forward = max(0.,dot(v/reach,sunEye));
  vec3 haze = mix(airTint,sunlight,lowSun*(.58*pow(forward,6.)+.28*pow(forward,20.)));
  // Subtle Baltic aerial perspective lifts distant shadow troughs slightly more than sunlit peaks.
  float aerial = amount*(1.+.22*shadow*(1.-night));
  return mix(c,haze,clamp(aerial,0.,.92));
}
vec3 eyeAt(vec2 uv){
  return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.)*distanceAt(uv);
}
// Share of the light left where a building outside the detailed sun map
// blocks the sun. Same diffuse terms as the materials, without the albedo.
float farShade(vec3 p,float z){
  vec3 q = (sunClip*vec4(p,1.)).xyz;
  vec3 rim = min(q,1.-q);
  float gap = min(min(rim.x,rim.y),rim.z);
  // Still water shades itself inside the detailed map, fading out over this rim.
  bool sea = abs(vertical.w+dot(p,vertical.xyz)-.2)<.03+.0002*z;
  float share = sea?1.-smoothstep(.0,.13,gap):step(gap,0.);
  if(share<=0.)return 1.;
  vec3 a = eyeAt(vUv+vec2(pixel.x,0.))-p, b = p-eyeAt(vUv-vec2(pixel.x,0.));
  vec3 c = eyeAt(vUv+vec2(0.,pixel.y))-p, d = p-eyeAt(vUv-vec2(0.,pixel.y));
  vec3 n = cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d);
  n *= inversesqrt(max(dot(n,n),1.e-18));
  float facing = max(0.,dot(n,sunEye));
  if(facing<.01)return 1.;
  vec3 s = (distantClip*vec4(p+n*(.35+.0012*z),1.)).xyz;
  vec3 edge = min(s,1.-s);
  float valid = smoothstep(0.,.05,min(edge.x,edge.y))*step(0.,edge.z);
  if(valid<=0.)return 1.;
  s.z -= .0004;
  float t = 1./float(textureSize(distantSun,0).x), lit = 0.;
  for(int i=0;i<4;i++)lit += texture(distantSun,s+vec3((float(i&1)-.5)*t,(float(i>>1)-.5)*t,0.));
  vec3 fill = mix(groundFill,skyFill,.5+.5*dot(n,fillEye));
  vec3 kept = fill/(fill+beam*facing);
  float fog = exp(-z*z*haze*haze);
  // Water mostly mirrors the sky, so a shadow takes less from it than from land.
  float left = sea?.8:dot(kept,vec3(.2126,.7152,.0722));
  return mix(1.,left,share*valid*(1.-lit*.25)*fog*distant);
}
`+cinemaShader+`
void main(){
  float z = distanceAt(vUv);
  vec2 uv = vUv;
  vec3 drop = vec3(0.);
  float glass = 0.;
  if(film>.0&&carSide.w<50.){
    vec3 on = paneAt(eyeAt(vUv));
    glass = on.z;
    if(wetGlass>.5){
      drop = raindrops(on.xy);
      drop.z *= glass;
      uv = clamp(uv-drop.xy*step(.001,drop.z)*vec2(.055,.085),pixel,1.-pixel);
      // A bead beside the frame still looks out at the street.
      if(paneAt(eyeAt(uv)).z<.5)uv = vUv;
    }
  }
  vec3 fx = vec3(0.);
  if(z<=112. || scattering>.001){
    vec2 size = vec2(textureSize(lighting,0));
    vec2 p = vUv*size-.5;
    vec4 sum = vec4(0.);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 q = floor(p+.5)+vec2(x,y);
      vec4 s = texture2D(lighting,(q+.5)/size);
      float dz = (s.z-z)/(.012+.036*z);
      vec2 d = abs(q-p);
      vec2 k = mix(.75-d*d,.5*(1.5-d)*(1.5-d),step(.5,d));
      float w = k.x*k.y/(1.+dz*dz);
      sum += vec4(s.xyw,1.)*w;
    }
    fx = sum.xyz/max(sum.w,.09);
  }
  vec3 c = exposed(uv,eyeAt(vUv),z,carSide.w<50.&&glass<.5)+(hasSpill>.5?texture2D(spill,uv).rgb:vec3(0.));
  c *= 1.-fx.x*(1.-.35*night)*vec3(1.,.96,.89);
  if(distant>.0&&z>40.&&z<900.)c *= farShade(eyeAt(vUv),z);
  if(film>.0&&z<170.){
    vec2 size = vec2(textureSize(indirect,0));
    vec2 p = vUv*size-.5, base = floor(p), f = p-base;
    vec4 near = vec4(0.);
    float total = 1.e-4;
    for(int i=0;i<4;i++){
      vec2 o = vec2(i&1,i>>1), q = (base+o+.5)/size;
      vec2 k = mix(1.-f,f,o);
      float dz = (distanceAt(q)-z)/(.05+.05*z);
      float w = (k.x*k.y+.002)/(1.+dz*dz*4.);
      near += texture2D(indirect,q)*w;
      total += w;
    }
    near /= total;
    // Sky light is what the surroundings block. Direct sun stays bright.
    float direct = smoothstep(.22,.75,dot(c,vec3(.2126,.7152,.0722)));
    c *= 1.-min(.62,near.a*2.3)*(1.-.62*direct);
    c += near.rgb*1.7*c/(c+.24);
  }
  if(high>0.){
    vec3 albedo = min(vec3(1.),.37+12.*c);
    c += high*night*min(.20,1.44*fx.z)*albedo*vec3(1.,.61,.29)*smoothstep(2.,5.,z);
    c = atmosphere(c,z);
  }
  c += sunlight*fx.y+texture2D(bloom,vUv).rgb*mix(.16,.32+.075*high,night);
  if(film>.0){
    // Wide scatter through damp air. Lamps and windows glow into the night.
    c += texture2D(halo,uv).rgb*(.05+.24*night+.10*wetGlass);
    c = beaded(c,drop);
    c += glare(vUv,glass);
  }
  if(high>0.){
    vec2 vig = vUv*2.-1.;
    c *= 1.-.065*dot(vig,vig);
  }
  gl_FragColor = vec4(c,1.);
  if(film>.0)gl_FragColor.rgb = develop(c);
  else {
    #include <tonemapping_fragment>
  }
  #include <colorspace_fragment>
}
`
