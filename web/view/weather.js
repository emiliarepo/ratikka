import * as T from 'three'
import {clamp,mix,smooth,mod,TAU} from '../core/route.js'
const color=h=>new T.Color(h)
const v3=(x,y,z)=>new T.Vector3(x,y,z)
const pi=Math.PI
const declaration=`
  uniform float t, night, cloud, mist, rain, snow, wind, sunBright, haze, amber;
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
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// The apparent sun is evaluated at 60.17°N, 24.94°E with the regional time
// zone and four representative solar declinations. Clock and season are free.
export function sunPosition(hour,season){
  const decl={spring:.151,summer:.39,autumn:-.062,winter:-.395}[season]
  const phi=60.17*pi/180
  const h=(hour-(season==='winter'?12.34:13.34))*pi/12
  const east=-Math.cos(decl)*Math.sin(h)
  const south=Math.sin(phi)*Math.cos(decl)*Math.cos(h)-Math.cos(phi)*Math.sin(decl)
  const up=Math.sin(phi)*Math.sin(decl)+Math.cos(phi)*Math.cos(decl)*Math.cos(h)
  return v3(east,up,south).normalize()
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
        const [x,X,h]=ramp[j]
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
    gl_Position=clip.xyww;
  }
`
const skyFragment=declaration+`
  varying vec3 ray;
  uniform highp sampler3D banks;
  void main(){
    vec3 d=normalize(ray);
    float h=max(.0,d.y),distSun=max(0.,1.-dot(d,sunDir));
    vec3 col=gradient(d);
    if(night>.25){
      float dark=smoothstep(.25,.94,night);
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
      vec2 drift=vec2(.00091,.00036)*t*wind;
      vec2 base=slope*.266+drift+vec2(.33,.72);
      float erosion=.065*(noise(base*116.)-.5)+.034*(noise(base*284.)-.5);
      float cover=.565+.037*amber+erosion-.46*(cloud-.59)+.14*(noise(base*6.)-.5);
      vec3 light=vec3(sunDir.x,max(.23,sunDir.y),sunDir.z);
      vec3 rim=sunlight*sunBright*(.075+.27*exp(-distSun*7.));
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

const seaVertex=`
  varying vec3 vSurface;
  void main(){
    vSurface=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vSurface,1.);
  }
`
const seaFragment=declaration+`
  varying vec3 vSurface;
  uniform sampler2D reflection;
  uniform mat4 mirrorClip;
  uniform float showMirror;
  uniform sampler2D waves;
  vec2 slope(vec2 p){
    return texture2D(waves,p,-.32).rg-.5;
  }
  void main(){
    vec3 v=cameraPosition-vSurface;
    float d=length(v);
    v/=d;
    mat2 rot=mat2(.84,-.544,.544,.84);
    vec2 uv=rot*vSurface.xz;
    float phase=t*(.35+.73*wind);
    vec2 swell=slope(uv*.017+vec2(.006,-.027)*phase);
    vec2 chop=slope(uv*.082+swell*.065+vec2(-.013,-.064)*phase);
    mat2 crosswind=mat2(.8,.6,-.6,.8);
    vec2 fine=slope(crosswind*uv*.29+chop*.026+vec2(.03,-.125)*phase)*crosswind;
    float gust=noise(uv*vec2(.051,.139)+phase*.03);
    // Short transverse ripples catch the sky between the longer wave fronts.
    vec2 capillary=slope(uv*vec2(.31,.44)+swell*.041+vec2(-.02,-.16)*phase);
    vec2 r=(swell*.18+(chop*.24+fine*.18+capillary*.13)*(.53+1.23*gust))*(.51+wind)*rot;
    vec3 n=normalize(vec3(r.x,1.,r.y));
    vec3 ref=reflect(-v,n);
    float c=clamp(dot(v,n),0.,1.);
    float fresnel=.09+.82*pow(1.-c,3.8);
    float angle=max(0.,1.-dot(ref,sunDir));
    vec3 sky=gradient(ref)+glow(angle)*.58;
    float openSky=1.;
    if(showMirror>.5){
      vec4 proj=mirrorClip*vec4(vSurface,1.);
      vec2 m=proj.xy/max(.02,proj.w)*.5+.5;
      // The projected surface tangent accounts for camera heading and roll.
      vec4 delta=mirrorClip*vec4(ref-vec3(-v.x,v.y,-v.z),0.);
      m+=(delta.xy-(m*2.-1.)*delta.w)*.29;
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
    deep*=.78+.38*gust+.31*swell.y;
    vec3 col=mix(deep*mix(1.-.33*cloud,.054,night),sky,fresnel);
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

export function createSky(scene,renderer){
  const u={grains:{value:noiseTexture()},reflection:{value:null},mirrorClip:{value:new T.Matrix4()},sunDir:{value:v3(0,1,0)}}
  for(const name of ['sunlight','skyTop','skyMid','horizon','cloudLight','cloudShade'])u[name]={value:new T.Color()}
  for(const name of ['t','night','cloud','mist','wind','rain','snow','sunBright','haze','showMirror','amber'])u[name]={value:0}
  const skyUniforms={...u,banks:{value:cloudTexture()}}
  const seaUniforms={...u,waves:{value:waveTexture()}}
  const sun=new T.DirectionalLight(0xffefd7,2.22)
  sun.name='Aurinko'
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{near:.5,far:333,left:-76,right:76,bottom:-76,top:76})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.042
  sun.shadow.radius=2
  sun.shadow.camera.updateProjectionMatrix()
  const fill=new T.HemisphereLight(0xd0e5ff,0xd3c0ae,1.86)
  const fog=scene.fog=new T.FogExp2(0xdfdfdb,.00051)
  const sky=new T.Mesh(new T.SphereGeometry(1024,48,20),new T.ShaderMaterial({uniforms:skyUniforms,vertexShader:skyVertex,fragmentShader:skyFragment,side:T.BackSide,depthWrite:false,dithering:true}))
  sky.frustumCulled=false
  sky.renderOrder=9999
  sky.name='Taivas'
  // Bound triangle size at grazing angles. Clipping two 20 km triangles
  // through the eye loses enough depth precision to drown low skerries.
  const water=new T.Mesh(new T.PlaneGeometry(20000,20000,100,100),new T.ShaderMaterial({uniforms:seaUniforms,vertexShader:seaVertex,fragmentShader:seaFragment}))
  water.name='Itämeri'
  water.rotation.x=-pi/2
  water.position.set(3000,.2,-800)
  water.renderOrder=5000
  scene.add(sky,water,sun,sun.target,fill)
  let last=''
  const mirrorCamera=new T.PerspectiveCamera()
  const mirror=new T.WebGLRenderTarget(544,312,{depthBuffer:true})
  const mTarget=v3(0,0,0)
  u.reflection.value=mirror.texture
  function reflect(camera,enable,draw){
    u.showMirror.value=enable?1:0
    if(!enable||!draw||!water.visible||camera.position.y<.3)return
    mirrorCamera.copy(camera,false)
    const p=mirrorCamera.position
    p.y=.4-camera.position.y
    camera.getWorldDirection(mTarget)
    mTarget.y*=-1
    mirrorCamera.up.set(0,-1,0)
    mirrorCamera.lookAt(mTarget.add(p))
    mirrorCamera.updateMatrixWorld()
    u.mirrorClip.value.multiplyMatrices(camera.projectionMatrix,mirrorCamera.matrixWorldInverse)
    // Oblique clipping at the actual water surface keeps submerged ground
    // and pier footings out of the planar reflection.
    const plane=new T.Plane(v3(0,1,0),-.194).applyMatrix4(mirrorCamera.matrixWorldInverse)
    const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    const pr=mirrorCamera.projectionMatrix.elements
    const q=new T.Vector4((Math.sign(clip.x)+pr[8])/pr[0],(Math.sign(clip.y)+pr[9])/pr[5],-1,(1+pr[10])/pr[14])
    clip.multiplyScalar(2/clip.dot(q))
    pr[2]=clip.x;pr[6]=clip.y;pr[10]=clip.z+1;pr[14]=clip.w
    const rt=renderer.getRenderTarget()
    const shadowUpdate=renderer.shadowMap.needsUpdate
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=false
    water.visible=false
    renderer.setRenderTarget(mirror)
    renderer.render(scene,mirrorCamera)
    renderer.setRenderTarget(rt)
    water.visible=true
    renderer.shadowMap.autoUpdate=auto
    renderer.shadowMap.needsUpdate=shadowUpdate
  }

  function update({time,hour,season,weather,wind=.57},camera,forward){
    u.t.value=mod(time,18000)
    const key=[Math.floor(hour*3600),season,weather].join(' ')
    if(last!==key){
      last=key
      const cloud=u.cloud.value=({clear:.23,clouds:.59,overcast:.934,rain:1,mist:.58,snow:.94})[weather]??.36
      const mist=u.mist.value=weather==='mist'?.94:weather==='rain'?.49:weather==='snow'?.6:0
      u.rain.value=weather==='rain'?1:0
      u.snow.value=season==='winter'?1:0
      const sunVec=sunPosition(hour,season)
      u.sunDir.value.copy(sunVec)
      const h=sunVec.y
      const day=smooth((h+.145)/.33)
      const low=1-smooth((h+.018)/.37)
      // Sun elevation controls twilight. Western light starts warming earlier
      // than eastern light, and retreats to cool blue after sunset.
      const west=smooth(.5-.9*sunVec.x)
      const dusk=(1-smooth((h-.18)/.26))*smooth((h+.105)/.14)*mix(.22,1,west)
      const night=u.night.value=1-smooth((h+.16)/.27)
      const grey=smooth((cloud-.44)/.56)
      const amber=u.amber.value=dusk*(1-grey)*(1-mist)
      const bright=u.sunBright.value=smooth((h+.047)/.097)*(1-.94*grey)
      const blend=(key,daylight,evening,dark,storm=0x9caab1)=>{
        const c=u[key].value.setHex(daylight)
        c.lerp(color(evening),dusk)
        c.lerp(color(storm),grey*.92)
        c.lerp(color(dark),night*.91+(1-day)*.09)
      }
      blend('skyTop',0x236ba7,0x243f65,0x091426,0x647587)
      blend('skyMid',0x68a9d8,0x485e80,0x1d304a,0x9eabb2)
      blend('horizon',0xdde8ee,0xffa768,0x344c65,0xc3c9c8)
      blend('cloudLight',0xf6f7f6,0xffaf75,0x2d3953,0xc6ced1)
      blend('cloudShade',0x819bb9,0x58596b,0x131e37,0x627588)
      u.sunlight.value.setHex(0xfff2d8).lerp(color(0xffa353),Math.max(low*.75,amber))
      sun.color.copy(u.sunlight.value).lerp(color(0x9abbee),night)
      sun.intensity=bright*mix(3.26,2.27,low)+.085*night
      fill.color.setHex(0xd0e4ff).lerp(color(0xd6e0e9),grey).lerp(color(0xadbfdf),amber).lerp(color(0x779ada),night)
      fill.groundColor.setHex(season==='winter'?0xd2d8e6:0xe9cfb8).lerp(color(0xb49883),amber).lerp(color(0x766584),night)
      // Diffuse, cool fill in open shade. Keep the warm sea at low sun angles.
      fill.intensity=mix(2.22+grey*.27,1.39+grey*.7,low)*(1-night)+.68*night
      const high=smooth((h-.215)/.27)
      sun.shadow.radius=mix(2.0,2.4,high)+grey*1.1
      fog.color.copy(u.horizon.value).lerp(u.skyMid.value,.13)
      fog.density=u.haze.value=.00052+.00063*high+.00046*grey+.00548*mist+.00017*night+.00039*amber
      renderer.toneMappingExposure=.98+.035*amber+.03*grey+.18*night
    }
    u.wind.value=wind
    const d=u.sunDir.value
    const aim=sun.target.position
    aim.copy(camera.position).addScaledVector(forward,27)
    aim.y=clamp(camera.position.y-2,1.7,32)
    aim.x=Math.round(aim.x*2)*.5
    aim.z=Math.round(aim.z*2)*.5
    sun.position.copy(aim).addScaledVector(d,160)
    if(d.y<.09)sun.position.y=aim.y+14.4
    return u.night.value
  }
  return {u,update,sky,water,sun,fill,reflect}
}
