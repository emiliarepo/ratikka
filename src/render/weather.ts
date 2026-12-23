import {rainfall,wetness} from './wetness.js'
import type {Passing} from './passing.js'
import {lampUniforms} from './lamplight.js'
import * as T from 'three'
import {clamp,mix,smooth,mod,TAU} from '../core/route.js'
import {createLand,landFragment} from './land.js'
import {cityDepth,copyEye,reversed} from './depth.js'
import type {Lighting} from './lighting.js'

export type Season='spring'|'summer'|'autumn'|'winter'
export type Weather='clear'|'clouds'|'overcast'|'mist'|'rain'|'snow'
export interface SkyTime {
  time:number
  hour:number
  season:Season
  weather:Weather
  /** How wet the ground is, from 0 to 1. Left out, it is wet while it rains. */
  wet?:number
  /** A shower on its way over. Its clouds and rain move between those of the weathers. */
  shower?:Passing
  wind?:number
  /** How far the eye is into a tunnel or a station deep underground, from 0 to 1. */
  below?:number
  /** How much the eye is used to the bright lamps of a platform, from 0 to 1. Counts after dark. */
  platform?:number
}
type Colour='skyTop'|'skyMid'|'horizon'|'cloudLight'|'cloudShade'
const color=(h:number)=>new T.Color(h)
const v3=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const scalar=()=>({value:0})
const tint=()=>({value:new T.Color()})
const pi=Math.PI
const UP=v3(0,1,0)
/** The light of a station deep underground. */
const ROOM={fill:2.5,develop:1}
const declaration=`
  uniform float t, night, cloud, mist, rain, snow, wind, sunBright, haze, amber, high;
  uniform vec3 sunlight, sunDir, skyTop, skyMid, horizon, cloudLight, cloudShade;
  uniform sampler2D grains;
  const vec3 moonPos=normalize(vec3(-.64,.53,-.44));
  float noise(vec2 p){return texture2D(grains,p/256.).x;}
  vec3 gradient(vec3 d){
    float y=clamp(d.y,0.,1.);
    // Interpolate radiance more gently through the blue / amber transition.
    float air=1.-exp(-y*(5.7+amber*1.6));
    vec3 a=mix(sqrt(horizon),sqrt(skyMid),air);
    return mix(a*a,skyTop,smoothstep(.04,.77,y));
  }
  vec3 glow(float v){
    vec3 gold=mix(sunlight,vec3(1.,.67,.24),amber);
    return gold*sunBright*((.07+.14*amber)*exp(-14.*v)+(.18+1.6*amber)*exp(-109.*v));
  }
`

function noiseTexture(){
  let seed=672036
  const pixels=new Uint8Array(256*256*4)
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    pixels[i]=seed>>>24
  }
  const map=new T.DataTexture(pixels,256,256,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Share of shops with their lights down. They close between six and ten in
// the evening and open between seven and nine. One in five stays open.
export function closedShops(hour:number){
  const h=mod(hour,24)
  return .8*(h<12?1-T.MathUtils.clamp((h-7)/2,0,1):T.MathUtils.clamp((h-18)/4,0,1))
}

// The apparent sun is evaluated at 60.17°N, 24.94°E with the regional time
// zone and four representative solar declinations. Clock and season are free.
export function sunPosition(hour:number,season:Season,out=v3(0,0,0)){
  const decl={spring:.151,summer:.39,autumn:-.062,winter:-.395}[season]
  const phi=60.17*pi/180
  const h=(hour-(season==='winter'?12.34:13.34))*pi/12
  const east=-Math.cos(decl)*Math.sin(h)
  const south=Math.sin(phi)*Math.cos(decl)*Math.cos(h)-Math.cos(phi)*Math.sin(decl)
  const up=Math.sin(phi)*Math.sin(decl)+Math.cos(phi)*Math.cos(decl)*Math.cos(h)
  return out.set(east,up,south).normalize()
}

// One periodic, mipmapped density field. Sampling along the ray gives the
// cloud banks height without a full-resolution stack of weather textures.
function cloudTexture(){
  const size=64, field=new Float32Array(size**3)
  let seed=3814
  for(let n=4;n<=32;n*=2){
    const grid=new Float32Array(n**3)
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)|0
      grid[i]=(seed>>>0)/4294967296-.5
    }
    const ramp=Array.from({length:size},(_,i)=>{
      const u=i*n/size,a=Math.floor(u)
      return [a,(a+1)%n,smooth(u-a)]
    })
    let index=0
    const weight=.69*(4/n)**.83
    for(const [z,Z,f] of ramp)for(const [y,Y,g] of ramp){
      const a=n*(y+n*z),b=n*(Y+n*z),c=n*(y+n*Z),d=n*(Y+n*Z)
      for(let j=0;j<size;j++){
        const x=ramp[j][0],X=ramp[j][1],h=ramp[j][2]
        const lo=mix(mix(grid[a+x],grid[a+X],h),mix(grid[b+x],grid[b+X],h),g)
        const hi=mix(mix(grid[c+x],grid[c+X],h),mix(grid[d+x],grid[d+X],h),g)
        field[index++]+=weight*mix(lo,hi,f)
      }
    }
  }
  const map=new T.Data3DTexture(Uint8Array.from(field,x=>clamp(128+x*255,0,255)),size,size,size)
  map.format=T.RedFormat
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Sum slopes of crossing wave trains with integer periods, so the tile
// wraps and mip filtering integrates unresolved capillary waves.
function waveTexture(){
  const size=256, data=new Uint8Array(size*size*2)
  const sine=Float32Array.from({length:size},(_,i)=>Math.sin(TAU*i/size))
  const waves=[[2,6],[-3,9],[1,13],[7,11],[-8,16],[3,19],[-5,24],[13,22],
    [-17,27],[8,37],[-2,42],[19,45],[-23,51],[6,59],[-10,64],[29,68]]
  const slopes=new Float32Array(data.length)
  waves.forEach(([a,b],i)=>{
    const scale=22/Math.hypot(a,b)
    let k=0
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const s=sine[(x*a+y*b+i*i*71)&255]*scale
      slopes[k++]+=s*a
      slopes[k++]+=s*b
    }
  })
  for(let i=0;i<data.length;i++)data[i]=clamp(128+slopes[i],0,255)
  const map=new T.DataTexture(data,size,size,T.RGFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const skyVertex=`
  varying vec3 ray;
  void main(){
    ray=position;
    vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position=vec4(clip.xy,0.,clip.w);
    #else
      gl_Position=clip.xyww;
    #endif
  }
`
// Wind controls speed, not the position reached over the whole scene.
export function cloudTravel(previous:number,seconds:number,wind:number){
  return previous+(seconds>0&&Number.isFinite(seconds)&&wind>0&&Number.isFinite(wind)?seconds*wind:0)
}
const skyFragment=declaration+`
  uniform float cloudPhase;
  varying vec3 ray;
  uniform highp sampler3D banks;
  void main(){
    vec3 d=normalize(ray);
    float h=max(.0,d.y),distSun=max(0.,1.-dot(d,sunDir));
    vec3 col=gradient(d);
    if(night>.25){
      float dark=smoothstep(.25,.94,night)*(1.-high*smoothstep(.55,.95,cloud));
      vec2 uv=d.xz/(1.+h)*690.;
      vec2 point=fract(uv)-.5;
      float star=texture2D(grains,(floor(uv)+.5)/256.,-6.).b;
      col+=vec3(.69,.85,1.)*smoothstep(.997,1.,star)*.57*exp(-dot(point,point)*18.)*dark*smoothstep(.04,.4,h);
      float l=max(.0,1.-dot(d,moonPos));
      col+=dark*vec3(.86,.95,1.)*(.06*exp(-136.*l)+1.2*(1.-smoothstep(.00009,.000134,l)));
    }
    float veil=1.;
    if(cloud>.25 && h>.006){
      // Six samples through a bank, bottom to top. Perspective is softened
      // near the sea line to integrate distant banks into the air colour.
      vec2 slope=d.xz/(h+.125);
      vec2 drift=vec2(.00091,.00036)*cloudPhase;
      vec2 base=slope*.266+drift+vec2(.33,.72);
      float erosion=.065*(noise(base*116.)-.5)+.034*(noise(base*284.)-.5);
      float cover=.565+.037*amber+erosion-.46*(cloud-.59)+.14*(noise(base*6.)-.5);
      vec3 light=vec3(sunDir.x,max(.23,sunDir.y),sunDir.z);
      vec3 rim=sunlight*sunBright*(.09+.34*exp(-distSun*6.5));
      // Backlit banks scatter into the view, especially at their thin edges.
      vec3 scatter=vec3(.39,.135,.038)*amber*exp(-distSun*5.);
      vec3 bank=vec3(0.);
      for(int i=0;i<6;i++){
        float f=(float(i)+.5)/6.;
        vec3 p=vec3(base.x,f*.123+.34,base.y);
        p.xz+=slope*(.056*f);
        float shape=texture(banks,p).r;
        float detail=texture(banks,p.zxy*4.68+vec3(drift,0.)).r-.5;
        float density=shape+.375*detail-cover-.44*(f-.39)*(f-.39);
        float a=smoothstep(-.017,.09,density)*.79;
        float shade=texture(banks,p+light*.058).r;
        float lit=smoothstep(-.106,.198,shape-shade+.16*f-.65*density);
        vec3 tint=mix(cloudShade,cloudLight,lit);
        tint+=rim*lit+scatter*(.42+.58*lit);
        bank+=veil*a*tint;
        veil*=1.-a;
      }
      float aerial=smoothstep(.006,.16,h)*(.81+.19*smoothstep(.03,.46,h));
      col=mix(col,bank+veil*col,aerial);
      veil=mix(1.,veil,aerial);
    }
    float through=mix(veil,1.,amber*.76);
    col+=vec3(1.,.89,.36)*amber*through*sunBright*2.55*exp(-distSun*244.);
    col+=glow(distSun)*mix(.53,1.,through);
    float disc=1.-smoothstep(.000046,.000081,distSun);
    col+=sunBright*through*(sunlight*.44*exp(-distSun*340.)+vec3(1.,.98,.96)*disc*6.);
    col=mix(col,horizon,min(.91,mist*.93)*exp(-h*2.));
    col=mix(horizon,col,smoothstep(-.034,.022,d.y));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }
`.replace('varying vec3 ray;', '#include <common>\n#include <dithering_pars_fragment>\nvarying vec3 ray;')

/** Still water in metres (N2000). */
const SEA=.2
const seaProjection=`
  uniform mat4 mirrorClip;
  varying vec3 vSurface, vSun;
  varying vec4 vMirror, vRay;
`
const seaVertex=seaProjection+`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform mat4 sunClip;
  void main(){
    vSurface=(modelMatrix*vec4(position,1.)).xyz;
    // These projections are linear. Interpolate them over the plane,
    // leaving perspective division until after rasterisation.
    vSun=(sunClip*vec4(vSurface,1.)).xyz;
    vMirror=mirrorClip*vec4(vSurface,1.);
    vRay=mirrorClip*vec4((vSurface-cameraPosition)*vec3(1.,-1.,1.),0.);
    gl_Position=projectionMatrix*viewMatrix*vec4(vSurface,1.);
    #include <logdepthbuf_vertex>
  }
`
const seaFragment=declaration+seaProjection+`
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D reflection;
  uniform highp sampler2D mirrorDepth;
  uniform highp vec4 mirrorView;
  uniform highp sampler2DShadow seaShadow;
  uniform sampler2D land;
  uniform vec2 landFrom;
  uniform bool underground;
  uniform float sunVisibility, clearSea;
  uniform float showMirror;
  uniform sampler2D waves;
  vec2 slope(vec2 p){
    return texture2D(waves,p,.08).rg-.5;
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 v=cameraPosition-vSurface;
    float d=length(v);
    v/=d;
    mat2 rot=mat2(.84,-.544,.544,.84);
    vec2 uv=rot*vSurface.xz;
    float phase=t*(.35+.73*wind);
    vec2 swell=slope(uv*.017+vec2(.006,-.027)*phase);
    // A second wave direction breaks up parallel, repeating crests.
    mat2 fetch=mat2(.938,-.347,.347,.938);
    vec2 chop=slope(fetch*uv*.059+swell*.038+vec2(-.013,-.044)*phase)*fetch;
    mat2 crosswind=mat2(.8,.6,-.6,.8);
    vec2 fine=slope(crosswind*uv*.29+chop*.026+vec2(.03,-.125)*phase)*crosswind;
    float gust=noise(uv*vec2(.051,.139)+phase*.03);
    // Short transverse ripples catch the sky between the longer wave fronts.
    vec2 capillary=slope(uv*vec2(.19,.32)+swell*.025+vec2(-.02,-.11)*phase);
    vec2 r=(swell*.125+(chop*.285+fine*.145+capillary*.16)*(.46+1.29*gust))*(.51+wind)*rot;
    vec3 n=normalize(vec3(r.x,1.,r.y));
    vec3 ref=reflect(-v,n);
    float c=clamp(dot(v,n),0.,1.);
    float fresnel=.09+.82*pow(1.-c,3.8);
    float angle=max(0.,1.-dot(ref,sunDir));
    vec3 sky=gradient(ref)+glow(angle)*.58;
    float openSky=1.;
    if(showMirror>.5){
      vec4 proj=vMirror;
      vec2 m=proj.xy/max(.02,proj.w)*.5+.5;
      // The projected surface tangent accounts for camera heading and roll.
      vec4 delta=mirrorClip*vec4(ref-vec3(-v.x,v.y,-v.z),0.);
      float reach=1.;
      #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)||defined(USE_REVERSED_DEPTH_BUFFER)
        // At the waterline the reflected object touches the surface, so
        // normal perturbations have no lever arm. Recover axial distance
        // from the existing mirror depth, also on skipped mirror frames.
        float z=texture2D(mirrorDepth,m).r;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          // The near end follows the water, so depth also varies over the picture.
          z=z>0.?mirrorView.w/max(1e-9,z+dot(mirrorView.xyz,vec3(m*2.-1.,1.))):8e3;
        #else
          z=exp2(z*2./logDepthBufFC)-1.;
        #endif
        reach=clamp(1.-proj.w/max(z,.02),0.,1.);
        // Reproject along the current ray toward distant scenery. Close
        // footings stay registered to their world-space water intersection.
        m=mix(m,vRay.xy/max(.02,vRay.w)*.5+.5,reach);
      #endif
      m+=(delta.xy-(m*2.-1.)*delta.w)*(.025+.245*reach);
      float valid=smoothstep(.0,.065,min(min(m.x,1.-m.x),min(m.y,1.-m.y)))*step(.0,proj.w);
      vec4 mirrored=texture2D(reflection,clamp(m,.0,1.));
      float weight=valid;
      // The linear RGBA8 mirror clips hot red channels first. Keep its
      // silhouettes, then reconstruct the solar streak below in scene light.
      vec3 image=mirrored.rgb;
      image.gb*=1.-vec2(.21,.17)*amber*smoothstep(.79,1.,image.r);
      sky=mix(sky,image,weight*.95);
      openSky=mix(1.,smoothstep(.04,.44,image.r),weight);
    }
    vec3 deep=mix(vec3(.026,.102,.127),vec3(.009,.058,.081),smoothstep(.04,.51,c));
    // Clear Baltic water has a cooler, green-blue body below the
    // reflected horizon. Keep the low sun and storm palette independent.
    deep=mix(deep,vec3(.008,.137,.155),clearSea*(.56+.36*gust));
    fresnel*=1.-clearSea*(.12+.17*smoothstep(.04,.44,c));
    float shade=0.;
    if(sunVisibility>0.){
      vec3 q=vSun;
      vec3 edge=min(q,1.-q);
      float fade=smoothstep(.0,.13,min(min(edge.x,edge.y),edge.z));
      if(fade>0.)shade=sunVisibility*fade*(1.-texture(seaShadow,q-vec3(0.,0.,.0004)));
    }
    openSky*=1.-shade;
    deep*=1.-.56*shade;
    deep*=.78+.38*gust+.31*swell.y;
    vec3 col=mix(deep*mix(1.-.33*cloud,.054,night),sky,fresnel);
    // Translucent Baltic turquoise subsurface scatter through sunlit wave crests
    // and subtle wind-driven whitecap flecks on choppy water.
    float crest=max(0.,swell.y*.7+chop.y*.65);
    float sss=pow(max(0.,dot(sunDir,-v)),3.)*.55+.25;
    col+=vec3(.02,.19,.18)*sunBright*openSky*crest*sss*(1.-fresnel*.65)*(1.-night);
    float foam=smoothstep(.42,.82,wind)*smoothstep(.34,.68,chop.y*1.2+gust*.55)*smoothstep(650.,40.,d);
    col=mix(col,mix(skyMid,vec3(.92,.95,.97),.65)*(1.-.55*night),foam*.28);
    // A wide path of unresolved glints under the sun, crossed by crisp
    // individual facets. Foreshortening narrows the path toward the horizon.
    vec2 crossSun=ref.xz-sunDir.xz+vec2(-v.z,v.x)*(.097*swell.y+.064*chop.y);
    float path=exp(-dot(crossSun,crossSun)*214.-angle*5.);
    float glitter=.24*exp(-angle*270.)+1.64*exp(-angle*2300.);
    vec3 gold=mix(sunlight,vec3(1.,.61,.22),amber);
    col+=gold*sunBright*openSky*(glitter+path*(.06+1.72*amber)*max(0.,.5+1.84*chop.y+1.12*swell.y));
    if(night>.25){
      float moon=max(0.,1.-dot(ref,moonPos));
      float silver=.044*exp(-moon*66.)+.64*exp(-moon*770.);
      col+=vec3(.64,.83,1.)*silver*smoothstep(.25,.94,night)*(1.-cloud)*(1.-mist);
    }
    col=mix(col,horizon,1.-exp(-d*d*haze*haze*.9));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export interface SkyRenderer extends Partial<Pick<T.WebGLRenderer,'toneMapping'>>,Pick<T.WebGLRenderer,'toneMappingExposure'|'getRenderTarget'|'setRenderTarget'|'render'> {
  capabilities?:{reversedDepthBuffer:boolean}
  shadowMap:Pick<T.WebGLRenderer['shadowMap'],'enabled'|'autoUpdate'|'needsUpdate'>
}
export function seaFragmentWithCut(cut:string){
  return seaFragment.replace('vec3 v=cameraPosition-vSurface;',landFragment+cut+'\nvec3 v=cameraPosition-vSurface;')
}

export function createSky(scene:T.Scene,renderer:SkyRenderer,seaMask=''){
  const right=v3(0,0,0),up=v3(0,0,0),lightDir=v3(0,0,0)
  const mirror=new T.WebGLRenderTarget(544,312,{depthTexture:cityDepth(renderer,544,312)})
  const u={
    grains:{value:noiseTexture()},reflection:{value:mirror.texture},
    mirrorClip:{value:new T.Matrix4()},sunDir:{value:v3(0,1,0)},
    sunlight:tint(),skyTop:tint(),skyMid:tint(),horizon:tint(),cloudLight:tint(),cloudShade:tint(),
    t:scalar(),cloudPhase:scalar(),night:scalar(),dusk:scalar(),closed:scalar(),cloud:scalar(),mist:scalar(),wind:scalar(),rain:scalar(),falling:scalar(),snow:scalar(),
    sunBright:scalar(),haze:scalar(),showMirror:scalar(),amber:scalar(),
    wallGrain:{value:new T.Vector2(.96,.086)},
    canopyLight:{value:v3(1.34,1.36,1.38)},
    high:scalar(),lowSun:scalar(),air:scalar(),airTint:tint(),cover:scalar(),adaptation:scalar(),film:scalar(),
    around:{value:null as T.Texture|null},aroundDepth:{value:null as T.Texture|null},
    aroundEye:{value:new T.Vector3()},...renderer.toneMapping===T.CustomToneMapping?lampUniforms():{}
  }
  const skyUniforms={...u,banks:{value:cloudTexture()}}

  const sun=new T.DirectionalLight(0xffefd7,2.22)
  sun.name='Aurinko'
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{near:.5,far:333,left:-76,right:76,bottom:-76,top:76})
  sun.shadow.mapSize.set(2048,2048)
  // Three expects the map itself to be reversed as well. Ours never is.
  const towards=reversed(renderer)?-1:1
  sun.shadow.bias=-.00022*towards
  sun.shadow.normalBias=.042
  sun.shadow.radius=2.6
  sun.shadow.camera.updateProjectionMatrix()
  const fill=new T.HemisphereLight(0xd0e5ff,0xd3c0ae,1.86)
  const fog=scene.fog=new T.FogExp2(0xdfdfdb,.00051)
  const sky=new T.Mesh(new T.SphereGeometry(1024,48,20),new T.ShaderMaterial({uniforms:skyUniforms,vertexShader:skyVertex,fragmentShader:skyFragment,side:T.BackSide,depthWrite:false,dithering:true}))
  sky.frustumCulled=false
  sky.renderOrder=9999
  sky.name='Taivas'
  const seaShadow:T.IUniform<T.DepthTexture|null>={value:null}
  const land=createLand(SEA)
  const seaUniforms={...u,...land.uniforms,waves:{value:waveTexture()},mirrorDepth:{value:mirror.depthTexture},mirrorView:{value:new T.Vector4()},
    sunClip:{value:sun.shadow.matrix},seaShadow,sunVisibility:scalar(),clearSea:scalar()}
  // Bound triangle size at grazing angles. Clipping two 20 km triangles
  // through the eye loses enough depth precision to drown low skerries.
  const water=new T.Mesh(new T.PlaneGeometry(20000,20000,56,56),new T.ShaderMaterial({uniforms:seaUniforms,vertexShader:seaVertex,fragmentShader:seaFragmentWithCut(seaMask)}))
  // Three creates the comparison texture during the first shadow pass.
  water.onBeforeRender=()=>{
    const depth=sun.shadow.map?.depthTexture
    seaShadow.value=renderer.shadowMap.enabled&&sun.shadow.intensity>0&&depth?.compareFunction!=null?depth:null
    seaUniforms.sunVisibility.value=seaShadow.value?u.sunBright.value*u.high.value:0
  }
  water.name='Itämeri'
  water.rotation.x=-pi/2
  water.position.y=SEA
  water.renderOrder=5000
  scene.add(sky,water,sun,sun.target,fill)
  let last=''
  const mirrorCamera=new T.PerspectiveCamera()
  function sharpen(on:boolean){
    const width=on?1632:544,height=on?936:312
    if(mirror.width===width)return
    mirror.setSize(width,height)
    // The sea may already have bound this texture at its old size, even
    // before the first mirror pass, so release it here.
    if(mirror.depthTexture){
      mirror.depthTexture.dispose()
      Object.assign(mirror.depthTexture.image,{width,height})
    }
  }
  const mTarget=v3(0,0,0),mUp=v3(0,1,0),mPlane=new T.Plane()
  function reflect(camera:T.PerspectiveCamera,enable:boolean,draw:boolean,hide?:readonly T.Object3D[]){
    u.showMirror.value=enable&&water.visible&&camera.position.y>=.3?1:0
    if(!u.showMirror.value||!draw)return
    copyEye(mirrorCamera,camera)
    const at=mirrorCamera.position
    at.y=.4-camera.position.y
    camera.getWorldDirection(mTarget)
    mTarget.y*=-1
    mirrorCamera.up.set(0,1,0).applyQuaternion(camera.quaternion)
    mirrorCamera.up.y*=-1
    mirrorCamera.lookAt(mTarget.add(at))
    mirrorCamera.updateMatrixWorld()
    u.mirrorClip.value.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse)
    // Oblique clipping at the actual water surface keeps submerged ground
    // and pier footings out of the planar reflection.
    tiltNear(mirrorCamera,mPlane.set(mUp,-.194).applyMatrix4(mirrorCamera.matrixWorldInverse))
    const p=mirrorCamera.projectionMatrix.elements
    seaUniforms.mirrorView.value.set(-p[2]/p[0],-p[6]/p[5],p[10]-p[2]*p[8]/p[0]-p[6]*p[9]/p[5],p[14])
    const rt=renderer.getRenderTarget()
    const shadowUpdate=renderer.shadowMap.needsUpdate
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=false
    water.visible=false
    const hidden=hide?.map(o=>o.visible)
    if(hide)for(const o of hide)o.visible=false
    try{
      renderer.setRenderTarget(mirror)
      renderer.render(scene,mirrorCamera)
    }finally{
      renderer.setRenderTarget(rt)
      water.visible=true
      if(hide&&hidden)hide.forEach((o,i)=>o.visible=hidden[i])
      renderer.shadowMap.autoUpdate=auto
      renderer.shadowMap.needsUpdate=shadowUpdate
    }
  }

  function update({time,hour,season,weather,wet,shower,wind=.57,below=0,platform=0}:SkyTime,camera:Pick<T.Camera,'position'>,
                  forward:T.Vector3,lighting?:Lighting,cloudSeconds=0){
    // Keep the sea under every city extent without changing the world grid.
    water.position.x=Math.round(camera.position.x/200)*200
    water.position.z=Math.round(camera.position.z/200)*200
    u.t.value=mod(time,18000)
    // `rain` is water on the ground. Drops make rings in it only while they fall.
    u.rain.value=wetness({weather,wet})
    u.falling.value=rainfall({weather,shower})
    // Keep cloud travel on its own shared clock: neither scene time jumps
    // nor switching between the street and Metro reset the phase.
    u.cloudPhase.value=cloudTravel(u.cloudPhase.value,cloudSeconds,wind)
    u.cover.value=lighting?.cover??0
    u.adaptation.value=lighting?.adaptation??0
    const key=[Math.floor(hour*3600),season,weather,shower?.cloud.toFixed(3),shower?.mist.toFixed(3),lighting?(lighting.post?2:1):0,Math.round(below*100),Math.round(platform*100),sun.shadow.mapSize.x].join(' ')
    if(last!==key){
      last=key
      const cloud=u.cloud.value=shower?.cloud??({clear:.23,clouds:.59,overcast:.934,rain:1,mist:.58,snow:.94})[weather]??.36
      const mist=u.mist.value=shower?.mist??(weather==='mist'?.94:weather==='rain'?.49:weather==='snow'?.6:0)
      u.snow.value=season==='winter'?1:0
      u.closed.value=closedShops(hour)
      const sunVec=sunPosition(hour,season)
      u.sunDir.value.copy(sunVec)
      const h=sunVec.y
      const day=smooth((h+.145)/.33)
      const low=1-smooth((h+.018)/.37)
      // Sun elevation controls twilight. Western light starts warming earlier
      // than eastern light, and retreats to cool blue after sunset.
      const west=smooth(.5-.9*sunVec.x)
      // The long glow belongs to the evening. Dawn and the short summer night
      // keep the lamp curve, so they get no brighter.
      const sundown=smooth((-sunVec.x-.35)/.3)
      const dusk=(1-smooth((h-.18)/.26))*mix(smooth((h+.105)/.14),smooth((h+.15)/.125),sundown)*mix(.22,1,west)
      const night=u.night.value=1-smooth((h+.16)/.27)
      // After sunset the sky darkens later than the lamps come on, overhead
      // first and last at the horizon. Lamps and windows follow night alone.
      const dark=mix(night,smooth((-h-.03)/.11),sundown),lastLight=dark*(1-.75*dusk)
      const grey=smooth((cloud-.44)/.56)
      const amber=u.amber.value=dusk*(1-grey)*(1-mist)
      const bright=u.sunBright.value=smooth((h+.047)/.097)*(1-.94*grey)
      const blend=(key:Colour,daylight:number,evening:number,nightfall:number,shade=dark,storm=0x9caab1)=>{
        const c=u[key].value.setHex(daylight)
        c.lerp(color(evening),dusk)
        c.lerp(color(storm),grey*.92)
        c.lerp(color(nightfall),shade*.91+(1-day)*.09)
      }
      blend('skyTop',0x236ba7,0x243f65,0x091426,dark,0x647587)
      blend('skyMid',0x68a9d8,0x485e80,0x1d304a,dark,0x9eabb2)
      blend('horizon',0xdde8ee,0xffa768,0x344c65,lastLight,0xc3c9c8)
      blend('cloudLight',0xf6f7f6,0xffaf75,0x2d3953,lastLight,0xc6ced1)
      blend('cloudShade',0x819bb9,0x58596b,0x131e37,lastLight,0x627588)
      u.sunlight.value.setHex(0xfff2d8).lerp(color(0xffa353),Math.max(low*.75,amber))
      sun.color.copy(u.sunlight.value).lerp(color(0x9abbee),night)
      sun.intensity=bright*mix(3.26,2.27,low)+.085*night
      fill.color.setHex(0xd0e4ff).lerp(color(0xd6e0e9),grey).lerp(color(0xadbfdf),amber).lerp(color(0x779ada),night)
      fill.groundColor.setHex(season==='winter'?0xd2d8e6:0xe9cfb8).lerp(color(0xb49883),amber).lerp(color(0x766584),night)
      // Diffuse, cool fill in open shade. Keep the warm sea at low sun angles.
      fill.intensity=mix(2.22+grey*.27,1.39+grey*.7,low)*(1-night)+.68*night
      const high=smooth((h-.215)/.27)
      sun.shadow.radius=mix(2.0,2.4,high)+grey*1.1
      // Preserve the approved western summer sky, including its sea and
      // building reflections. Ease out on both sides of the golden hour.
      const clear=shower?1-smooth((cloud-.6)/.3):weather==='clear'||weather==='clouds'?1:0
      const sunset=season==='summer'&&sunVec.x<0?
        clear*smooth((.48-h)/.14)*smooth((h+.12)/.12):0
      const strength=u.high.value=lighting?1-sunset:0
      const daylight=clear*strength*smooth((h-.44)/.19)
      // Broad daylight only. Retain the low sun profile at either edge.
      const clearDay=weather==='clear'&&season!=='winter'?strength*smooth((h-.34)/.22):0
      sun.shadow.bias=(-.00022+.000085*clearDay)*towards
      sun.shadow.normalBias=.042-.016*clearDay
      seaUniforms.clearSea.value=clearDay
      const noon=smooth((h-.48)/.31)
      u.wallGrain.value.set(.96-.051*clearDay,.086+.102*clearDay)
      u.canopyLight.value.set(1.34-.06*clearDay,1.36-.04*clearDay,1.38-.46*clearDay)
      const grazing=u.lowSun.value=strength*bright*(1-high)*(1-mist)
      fill.position.set(0,1,0)
      u.air.value=0
      if(strength>0){
        // Tilt the existing hemisphere towards the open, anti-solar sky.
        // Leave the storm sky diffuse and keep a little winter snow bounce.
        const tilt=.9*daylight+.53*grazing
        fill.position.set(-sunVec.x*tilt,1,-sunVec.z*tilt)
        fill.color.lerp(color(0xb5d8ff),daylight).lerp(color(0xa6c8ef),grazing*.74)
        fill.groundColor.lerp(color(0xd0c3ba),daylight)
        sun.color.lerp(color(0xffebcd),daylight).lerp(color(0xffb363),grazing*.61)
        sun.intensity*=1+.065*daylight+.24*grazing
        sun.shadow.radius+=.35*daylight+.27*grazing

        if(clearDay>0){
          // Separate skylight from pavement bounce. Stronger direct light
          // replaces part of the lost fill on sun-facing surfaces only.
          fill.intensity*=1-.19*clearDay
          fill.color.lerp(color(0xbcdcff),clearDay)
          fill.groundColor.lerp(color(0xcbb39c),clearDay)
          sun.intensity*=1+.105*clearDay
          // A tighter solar disc reduces screen-space PCF noise on
          // moving railings. Reduce separation from the caster accordingly.
          // On the coarse map of a phone, only a soft edge keeps a moving
          // tram's shadow on its own walls from jumping by whole texels.
          sun.shadow.radius-=(sun.shadow.mapSize.x<2048?.3:1.52)*clearDay
          const beam=color(0xffd69f).lerp(color(0xfff4e3),noon)
          sun.color.lerp(beam,clearDay)
          u.sunlight.value.lerp(beam,clearDay)
          // Both the planar mirror and analytic sea read this gradient.
          u.skyTop.value.lerp(color(0x19588f),clearDay)
          u.skyMid.value.lerp(color(0x529dd3),clearDay)
          u.horizon.value.lerp(color(0xffdfc4).lerp(color(0xd0e3ed),noon),clearDay)
        }

        // No pass darkens corners on a phone. Shade there is deeper instead.
        if(renderer.toneMapping===T.CustomToneMapping&&!lighting?.post&&renderer.shadowMap.enabled){
          fill.intensity*=1-.24*bright
          sun.intensity*=1+.12*bright
        }

        // Rose light in the east, blue ambient in the shadows. Reflections
        // read these same colours from the sky instead of a separate grade.
        const dawn=grazing*(1-west)
        u.horizon.value.lerp(color(0xffb892),.76*dawn)
        u.skyMid.value.lerp(color(0x8586af),.62*dawn)
        u.cloudLight.value.lerp(color(0xffbe94),.81*dawn)
        u.cloudShade.value.lerp(color(0x736e8d),.63*dawn)
        u.sunlight.value.lerp(color(0xffb566),.74*grazing)
        u.amber.value+=dawn*.37
        const storm=strength*grey*(1-night)
        fill.color.lerp(color(0xb8cedd),storm*.81)
        fill.groundColor.lerp(color(0xacafb5),storm*.63)
        u.horizon.value.lerp(color(0xa4b9cc),storm*.84)
        u.cloudShade.value.lerp(color(0x41536d),storm*.67)

        // City light on low cloud. Preserve the time signal driving the
        // trams, shopfronts and lamps and lift only their surroundings.
        const blue=strength*night
        fill.color.lerp(color(0x89a6df),blue)
        fill.groundColor.lerp(color(0xb29087),blue*.78)
        fill.intensity+=blue*(.25+.095*grey)
        u.horizon.value.lerp(color(0x566689),strength*lastLight*.77)
        u.cloudShade.value.lerp(color(0x433c4d),blue*grey*.78)
        u.cloudLight.value.lerp(color(0x8c7161),blue*grey*.36)
        if(lighting?.post){
          u.air.value=strength*(.00032+.00058*grazing+.0058*mist+.00052*night)
          u.airTint.value.copy(u.horizon.value).lerp(u.skyMid.value,.38)
        }
      }
      fog.color.copy(u.horizon.value).lerp(u.skyMid.value,.13)
      let density=.00052+.00063*high+.00046*grey+.00548*mist+.00017*night+.00039*amber
      density*=1-.15*daylight-.16*clearDay
      // In HDR a near-ground layer takes over some of the distance fog.
      // Keep the full single layer for direct output and unsupported GPUs.
      if(lighting?.post)density*=1-strength*(.11+.54*mist)
      fog.density=u.haze.value=density
      const indoors=Math.max(below,platform*night)
      // Lamps light a station the same at noon and at midnight. Its walls have
      // their own fixed brightness, so the trains and the exposure must match them.
      u.dusk.value=night*(1-indoors)
      if(below>0){
        sun.intensity*=1-below
        fill.intensity=mix(fill.intensity,ROOM.fill,below)
        fill.color.lerp(color(0xfff8ee),below)
        fill.groundColor.lerp(color(0xcfcac2),below)
        fill.position.lerp(UP,below)
      }
      // Exposure of the High film curve. Zero keeps the neutral transform.
      const develop=mix(mix(1.3-.3*amber,1.12,night),ROOM.develop,indoors)
      u.film.value=lighting?.post?develop:0
      // Without the light pass, the shaders of a phone apply the curve themselves.
      renderer.toneMappingExposure=mix(.98+.035*amber+.03*grey+.18*night,1,indoors)*(renderer.toneMapping===T.CustomToneMapping&&!lighting?.post?develop:1)
    }
    u.wind.value=wind
    const d=u.sunDir.value
    const aim=sun.target.position
    aim.copy(camera.position).addScaledVector(forward,27)
    aim.y=clamp(camera.position.y-2,1.7,32)
    if(u.high.value>0){
      // Update the direction between whole-second palette samples.
      sunPosition(hour,season,d)
    }
    if(renderer.shadowMap.enabled){
      // Match the orthographic light camera's lookAt basis. Quantising
      // world X/Z instead changes the depth-map sample phase while driving.
      const {camera:box,mapSize}=sun.shadow
      const dx=(box.right-box.left)/mapSize.x,dy=(box.top-box.bottom)/mapSize.y
      // The directional light stops at a shallow angle below the disc.
      // Use its real axis even when the visible sun is below the horizon.
      lightDir.set(d.x,Math.max(d.y,.09),d.z).normalize()
      right.crossVectors(box.up,lightDir).normalize()
      up.crossVectors(lightDir,right)
      const x=aim.dot(right),y=aim.dot(up)
      aim.addScaledVector(right,Math.round(x/dx)*dx-x)
      aim.addScaledVector(up,Math.round(y/dy)*dy-y)
    }
    sun.position.copy(aim).addScaledVector(d,160)
    if(d.y<.09)sun.position.y=aim.y+14.4
    return u.night.value
  }
  return {u,update,sky,water,land,sun,fill,reflect,sharpen}
}

/** Move the near end of a view onto a plane in front of the eye. The far end
 * tilts with it, and still holds the corner that lies furthest behind the plane. */
export function tiltNear(eye:T.PerspectiveCamera,{normal:n,constant}:T.Plane){
  const p=eye.projectionMatrix.elements,back=eye.reversedDepth
  const corner=n.x*(Math.sign(n.x)+p[8])/p[0]+n.y*(Math.sign(n.y)+p[9])/p[5]-n.z+constant/eye.far
  // Depth is 1 at the near end when reversed, else -1.
  const scale=(back?-1:2)/corner,w=back?1:-1
  p[2]=n.x*scale;p[6]=n.y*scale;p[10]=n.z*scale-w;p[14]=constant*scale
}

export type Sky=ReturnType<typeof createSky>
