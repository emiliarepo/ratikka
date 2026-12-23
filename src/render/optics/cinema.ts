import * as T from 'three'
import type {Sky,SkyTime} from '../weather.js'
import {rainfall} from '../wetness.js'

// Where the glass of the player's vehicle is. The tangent and centre describe
// the car around the eye. Anything beside or ahead of that box is outside.
export interface Cabin {x:number;y:number;z:number;tx:number;tz:number;along:number;front:boolean;car:T.Object3D}
export interface CinemaFrame extends Pick<SkyTime,'weather'|'turning'> {time:number;night:number;cabin?:Cabin|null;tracking?:boolean;still?:boolean}

const SHUTTER=1/80
export const cinemaShader=`
uniform sampler2D grains, halo;
uniform vec4 sunLens, carSide, carAhead, blade, pane, bladeArm;
uniform vec3 carUp;
uniform mat4 lastClip, carLocal;
uniform float smear, wetGlass, seconds, aspect;
varying float sunSeen;

vec4 chance(vec2 cell){return texture2D(grains,(floor(cell)+.5)/256.);}

// Where a view ray meets the glass, in metres across and up the pane.
// Z is 1 when the surface behind it lies outside the car.
vec3 paneAt(vec3 p){
  if(blade.w>.5){
    vec3 at = (carLocal*vec4(p,1.)).xyz, eye = carLocal[3].xyz, ray = at-eye;
    // The windscreen leans back from its foot.
    float t = (pane.x+pane.y*(eye.y-.97)-eye.z)/(ray.z-pane.y*ray.y);
    if(t>0.&&abs(eye.x+ray.x*t)<1.16)return vec3((eye+ray*t).xy,step(t,.985));
  }
  float across = dot(p,carSide.xyz);
  float t = (1.33*sign(across)-carSide.w)/across;
  return vec3(-sign(across)*(dot(p,carAhead.xyz)*t+carAhead.w),dot(p,carUp)*t+pane.w,step(t,.985));
}
// Seconds since a blade last crossed this part of the windscreen.
float unwiped(vec2 p){
  if(blade.w<.5)return 9.;
  float turn, gone = 9.;
  if(blade.w<1.5){
    // Two upright blades on parallel arms.
    float c = (abs(p.x)-.547)/.483;
    if(c<-.94||c>.97)return gone;
    float angle = acos(c), foot = 1.225+.483*sin(angle);
    if(p.y<foot||p.y>foot+.846)return gone;
    turn = acos(clamp(1.-(angle-.245)/1.275,-1.,1.));
  }else if(blade.w<2.5){
    // One upright blade on a parallel arm.
    float s = p.x/.96;
    if(abs(s)>.688)return gone;
    float foot = .755+.96*sqrt(1.-s*s);
    if(p.y<foot||p.y>foot+.91)return gone;
    turn = acos(clamp(asin(s)/.76,-1.,1.));
  }else{
    vec2 d = p-bladeArm.xy;
    float reach = length(d), angle = atan(-d.x,d.y);
    float c = (blade.z-angle)/bladeArm.z;
    if(abs(c)>1.||reach<bladeArm.w-.72||reach>bladeArm.w)return gone;
    turn = acos(c);
  }
  gone = min(mod(blade.x-turn,6.2831853),mod(blade.x+turn,6.2831853));
  return gone/6.2831853*blade.y;
}

// Beads that settle, swell and dry. XY is the position inside the bead and Z
// its coverage. Each one turns the street behind it upside down.
vec3 bead(vec2 p,float cells,float clear,float few){
  vec2 grid = p*cells, id = floor(grid), at = fract(grid)-.5;
  vec4 h = chance(id+cells*3.);
  float life = fract(seconds*(.04+.07*h.w)+h.z);
  float size = (.09+.29*h.x*h.x*h.x)*smoothstep(0.,.1,life)*(1.-smoothstep(.8,1.,life))*clear*step(few,h.w);
  vec2 d = at-(h.xy-.5)*.5;
  float bend = 1.+.22*sin(atan(d.y,d.x)*2.+h.z*6.283);
  d.y *= .82;
  float r = length(d)*bend/max(size,.001);
  return vec3(d/max(size,.001),1.-smoothstep(.8,1.,r));
}
vec3 runner(vec2 p,float clear){
  vec2 grid = p*vec2(21.,3.4);
  float column = floor(grid.x);
  vec4 h = chance(vec2(column,17.));
  float fall = seconds*(.16+.3*h.y)+h.z*9.;
  // Drops stick, then let go.
  fall += .15*sin(fall*6.2831853);
  grid.y += fall;
  vec4 k = chance(vec2(column,floor(grid.y))+61.);
  vec2 at = vec2(fract(grid.x)-.5,fract(grid.y)-.5);
  at.x -= (k.x-.5)*.5+.05*sin(grid.y*5.+k.y*6.);
  vec2 d = vec2(at.x,(at.y+.32)*5.6);
  float size = (.07+.05*k.y)*clear*step(.62,k.z);
  float r = length(d)/max(size,.001);
  float head = 1.-smoothstep(.8,1.,r);
  float trail = (1.-smoothstep(.0,.045,abs(at.x)))*smoothstep(-.3,-.2,at.y)*(1.-smoothstep(-.1,.45,at.y))*step(.01,size);
  return head>.0?vec3(d/max(size,.001),head):vec3(at.x*9.,0.,trail*.4);
}
vec3 raindrops(vec2 p){
  vec2 width = fwidth(p);
  float texel = max(width.x,width.y);
  float clear = smoothstep(.04,1.3,unwiped(p));
  // Drop out layers whose beads would be smaller than a pixel.
  vec3 c = runner(p,clear*(1.-smoothstep(.005,.012,texel)));
  vec3 a = bead(p,34.,clear*(1.-smoothstep(.003,.008,texel)),.55);
  vec3 b = bead(p+.37,95.,clear*(1.-smoothstep(.0012,.0030,texel)),.38);
  return c.z>.3?c:a.z>.02?a:b;
}
// A bead is a tiny wide lens: dark rim, the sky at its foot and a glint.
vec3 beaded(vec3 c,vec3 drop){
  float r = min(1.,length(drop.xy));
  vec3 body = c*mix(1.12,.42,smoothstep(.45,1.,r));
  body += (airTint*.10+c*.5)*smoothstep(.42,.0,length(drop.xy-vec2(-.32,.38)))*.8;
  return mix(c,body,drop.z);
}

// Scatter in the eye and the glass, a few coated-lens ghosts and a thin star.
// The vertex stage measures how much of the disc is really in view.
vec3 glare(vec2 uv,float glass){
  if(sunSeen<.004)return vec3(0.);
  vec2 d = (uv-sunLens.xy)*vec2(aspect,1.);
  float r = length(d), angle = atan(d.y,d.x);
  float needles = texture2D(grains,vec2(angle*.37,.31)).x*texture2D(grains,vec2(angle*1.7,.73)).y;
  float star = pow(abs(cos(angle*3.+.5)),90.)*exp(-r*7.)*.5;
  float veil = .13*exp(-r*2.6)+.009/(r*r+.012)+needles*exp(-r*5.5)*.55+star;
  vec3 c = sunlight*veil;
  c += vec3(1.,.72,.45)*.085*exp(-abs(d.y)*150.)*exp(-abs(d.x)*2.4);
  vec2 axis = (vec2(.5)-sunLens.xy)*vec2(aspect,1.);
  for(int i=0;i<5;i++){
    float k = .55+float(i)*.41, size = .022+.030*fract(float(i)*.618+.2);
    float at = length(d-axis*k)/size;
    float disc = (1.-smoothstep(.86,1.,at))*(.35+.65*at*at);
    vec3 tint = .5+.5*cos(6.2831853*(float(i)*.23+vec3(0.,.33,.62)));
    c += tint*disc*.030;
  }
  float ring = length(d)-.43;
  c += (.5+.5*cos(ring*70.+vec3(0.,2.1,4.2)))*exp(-ring*ring*900.)*.020;
  // Dust and smears on a windscreen light up around the sun.
  float dust = texture2D(grains,uv*vec2(.013*aspect,.004)).z*texture2D(grains,uv*vec2(.05,.019)).x;
  float specks = smoothstep(.93,1.,texture2D(grains,uv*vec2(aspect,1.)*.9).y);
  c += glass*sunlight*(dust*.75+specks*.22)*exp(-r*2.1);
  return c*sunSeen;
}

// Camera motion only. Moving vehicles keep their edges.
vec3 exposed(vec2 uv,vec3 p,float z,bool fixedToCar){
  vec3 c = texture2D(image,uv).rgb;
  if(smear<=0.||z<1.2||fixedToCar)return c;
  vec4 q = lastClip*vec4(p,1.);
  vec2 path = (vUv-(q.xy/q.w*.5+.5))*smear;
  float extent = length(path*vec2(aspect,1.));
  if(q.w<=0.||extent<pixel.y*.7)return c;
  path *= min(1.,.022/extent);
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  float n = 1.;
  for(int i=1;i<=SMEAR;i++){
    vec2 s = uv+path*((float(i)+jitter)/float(SMEAR)-.58);
    // Do not drag window frames and the dashboard into the street.
    float w = step(z*.4,distanceAt(s))*step(0.,min(s.x,s.y))*step(max(s.x,s.y),1.);
    c += texture2D(image,s).rgb*w;
    n += w;
  }
  return c/n;
}
`

export const cinemaVertex=`
varying vec2 vUv;
varying float sunSeen;
uniform highp sampler2D depthMap;
uniform sampler2D image;
uniform vec4 sunLens;
uniform float aspect;
void main(){
  vUv = position.xy*.5+.5;
  gl_Position = vec4(position,1.);
  sunSeen = 0.;
  if(sunLens.z>.0){
    for(int i=0;i<24;i++){
      float a = float(i)*2.39996, r = .011*sqrt((float(i)+.5)/24.);
      vec2 q = sunLens.xy+vec2(cos(a)/aspect,sin(a))*r;
      vec2 edge = min(q,1.-q);
      if(min(edge.x,edge.y)<0.)continue;
      // The sky leaves the depth buffer clear.
      float seen=textureLod(depthMap,q,0.).r;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        seen=1.-seen;
      #endif
      if(seen>.99999)
        sunSeen += min(1.,dot(textureLod(image,q,0.).rgb,vec3(.3,.6,.1))*.42);
    }
    vec2 edge = min(sunLens.xy,1.-sunLens.xy);
    sunSeen *= sunLens.z/24.*smoothstep(-.005,.05,min(edge.x,edge.y));
  }
}
`

export function createCinema(sky:Sky){
  const sunLens=new T.Vector4(),carSide=new T.Vector4(),carAhead=new T.Vector4(),lastClip=new T.Matrix4()
  const carUp=new T.Vector3(),carLocal=new T.Matrix4()
  // Blade: phase, period, middle angle, kind. Pane: foot, slope, unused, eye height.
  const blade=new T.Vector4(),pane=new T.Vector4(),bladeArm=new T.Vector4()
  const u={grains:sky.u.grains,sunLens:{value:sunLens},carSide:{value:carSide},carAhead:{value:carAhead},
    carUp:{value:carUp},carLocal:{value:carLocal},blade:{value:blade},pane:{value:pane},bladeArm:{value:bladeArm},
    lastClip:{value:lastClip},smear:{value:0},wetGlass:{value:0},seconds:{value:0},aspect:{value:1}}
  const eye=new T.Vector3(),before=new T.Vector3(),v=new T.Vector3(),clip=new T.Matrix4(),old=new T.Matrix4()
  const cameraWorld=new T.Matrix4()
  let clock=NaN,car:T.Object3D|undefined,arm:T.Object3D|undefined,angle=0,rising=1,moved=-9

  // Follow the wiper the vehicle already draws.
  function follow(c:Cabin,time:number){
    if(c.car!==car){
      car=c.car
      arm=['Wipers','Wiper','Valmet wiper arm','wiper'].map(name=>c.car.getObjectByName(name)).find(Boolean)
      moved=-9
    }
    blade.w=0
    if(!arm?.parent)return
    carLocal.copy(arm.parent.matrixWorld).invert().multiply(cameraWorld)
    if(arm.name==='Wipers'){
      blade.set(Math.min(1,(time%1.65)/1.52)*2*Math.PI,1.52,0,1)
      pane.set(arm.userData.tip,.345,0,0)
      return
    }
    if(arm.name==='Wiper'){
      blade.set(Math.min(1,(time%1.68)/1.6)*2*Math.PI,1.6,0,2)
      pane.set(arm.userData.tip,.107,0,0)
      return
    }
    const valmet=arm.name==='Valmet wiper arm',now=arm.rotation.z
    if(now!==angle){
      rising=Math.sign(now-angle)
      angle=now
      moved=time
    }
    const middle=valmet?-.1:0,swing=valmet?.77:1.07
    pane.set(arm.position.z-.02,valmet?-.075:0,0,0)
    bladeArm.set(arm.position.x,arm.position.y,swing,valmet?1.064:.94)
    const phase=Math.acos(T.MathUtils.clamp((middle-now)/swing,-1,1))
    // A stopped blade clears nothing.
    blade.set(rising>0?phase:2*Math.PI-phase,Math.abs(time-moved)<.4?valmet?Math.PI/2:1.65:1e6,middle,3)
  }
  function update(ctx:CinemaFrame,camera:T.PerspectiveCamera,on:boolean,blur:boolean){
    u.aspect.value=camera.aspect
    const dt=ctx.time-clock
    clock=ctx.time
    u.seconds.value=ctx.time%3600
    eye.setFromMatrixPosition(camera.matrixWorld)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Hold the shutter open for a fixed time so 15 and 60 Hz streak alike.
    const cut=!(dt>0&&dt<.25)||eye.distanceToSquared(before)>9
    u.smear.value=on&&blur&&!cut&&!ctx.tracking?Math.min(1,SHUTTER/dt):0
    if(u.smear.value)lastClip.multiplyMatrices(old,camera.matrixWorld)
    old.copy(clip)
    before.copy(eye)

    v.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
    const facing=-v.z,p=camera.projectionMatrix.elements
    sunLens.set(0,0,0,0)
    if(on&&facing>.1&&sky.u.sunBright.value>.02)
      sunLens.set((p[0]*v.x/facing-p[8])*.5+.5,(p[5]*v.y/facing-p[9])*.5+.5,sky.u.sunBright.value*(1-sky.u.mist.value),0)

    const c=ctx.cabin
    u.wetGlass.value=on&&c?rainfall(ctx):0
    carSide.set(0,0,0,99)
    blade.w=0
    if(c){
      v.set(-c.tz,0,c.tx).transformDirection(camera.matrixWorldInverse)
      carSide.set(v.x,v.y,v.z,(eye.x-c.x)*-c.tz+(eye.z-c.z)*c.tx)
      v.set(c.tx,0,c.tz).transformDirection(camera.matrixWorldInverse)
      carAhead.set(v.x,v.y,v.z,c.along)
      carUp.set(0,1,0).transformDirection(camera.matrixWorldInverse)
      cameraWorld.copy(camera.matrixWorld)
      if(c.front)follow(c,ctx.time)
      pane.w=eye.y-c.y
    }
  }
  return {u,update}
}
