const common = `
varying vec2 vUv;
uniform sampler2D image, depthMap, spill;
uniform vec2 pixel, clipRange;
uniform float night, exposure;
float distanceAt(vec2 uv) {
  float z = texture2D(depthMap,uv).r;
  return clipRange.x / mix(1.,clipRange.x/clipRange.y,z);
}
`

export const field = common + `
uniform vec4 frustum;
uniform vec3 sunEye;
uniform mat4 sunClip;
uniform highp sampler2DShadow visibility;
uniform float scattering;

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
float obscurance(vec2 uv, vec3 p, float seed) {
  if (-p.z>105.) return 0.;
  vec3 n = cross(tangentAt(p,uv,vec2(pixel.x,0.)),tangentAt(p,uv,vec2(0.,pixel.y)));
  n *= inversesqrt(max(dot(n,n),1.e-18));
  float metres = -2.*p.z*pixel.y*frustum.y;
  float radius = min(1.45,metres*78.);
  float angle = seed*6.2831853;
  vec2 dir = vec2(cos(angle),sin(angle));
  float sum = 0.;
  for(int i=0;i<TAPS;i++){
    float f = (float(i)+.55)/float(TAPS);
    vec2 d = round(dir*(1.+radius/metres*f*f))*pixel;
    vec3 delta = offsetAt(p,clamp(uv+d,.5*pixel,1.-.5*pixel));
    float r2 = dot(delta,delta);
    float facing = dot(n,delta)*inversesqrt(max(r2,1.e-10));
    float range = max(0.,1.-r2/(radius*radius));
    sum += max(0.,facing-.085)*range*range;
    dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  return min(.46,sum*(2.55/float(TAPS)))*(1.-smoothstep(42.,105.,-p.z));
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
  return scattering*air*veil*(1.65-.85*veil);
}
void main() {
  vec2 uv = (floor(vUv/pixel)+.5)*pixel;
  vec3 p = ray(uv)*distanceAt(uv);
  float seed = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor = vec4(obscurance(uv,p,seed),shafts(p,seed),-p.z,1.);
}
`

// Bilateral prefilter at field resolution, then a depth-guided quadratic
// B-spline at display resolution. Never accumulate history across camera cuts.
export const smooth = `
varying vec2 vUv;
uniform sampler2D raw;
void main(){
  vec2 texel = 1./vec2(textureSize(raw,0));
  vec3 center = texture2D(raw,vUv).xyz;
  vec3 sum = vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 d = vec2(x,y);
    vec3 sampleValue = texture2D(raw,vUv+d*texel).xyz;
    float dz = (sampleValue.z-center.z)/(.018+.044*center.z);
    float w = 1./(1.+.45*dot(d,d)+dz*dz);
    sum += vec3(sampleValue.xy,1.)*w;
  }
  gl_FragColor = vec4(sum.xy/sum.z,center.z,1.);
}
`

export const extract = common + `
vec3 high(vec2 uv){
  vec3 c = min(texture2D(image,uv).rgb+texture2D(spill,uv).rgb,vec3(8.));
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
uniform sampler2D lighting,bloom;
uniform vec3 sunlight;
void main(){
  float z = distanceAt(vUv);
  vec2 size = vec2(textureSize(lighting,0));
  vec2 p = vUv*size-.5;
  vec3 sum = vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 q = floor(p+.5)+vec2(x,y);
    vec3 s = texture2D(lighting,(q+.5)/size).xyz;
    float dz = (s.z-z)/(.012+.036*z);
    vec2 d = abs(q-p);
    vec2 k = mix(.75-d*d,.5*(1.5-d)*(1.5-d),step(.5,d));
    float w = k.x*k.y/(1.+dz*dz);
    sum += vec3(s.xy,1.)*w;
  }
  vec2 fx = sum.xy/max(sum.z,.09);
  vec3 c = texture2D(image,vUv).rgb+texture2D(spill,vUv).rgb;
  c *= 1.-fx.x*(1.-.35*night)*vec3(1.,.96,.89);
  c += sunlight*fx.y+texture2D(bloom,vUv).rgb*mix(.16,.32,night);
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
