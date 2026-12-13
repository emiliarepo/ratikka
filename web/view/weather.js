import * as T from 'three'
import {clamp,mix,smooth,mod,TAU} from '../core/route.js'
const color=h=>new T.Color(h)
const v3=(x,y,z)=>new T.Vector3(x,y,z)
const pi=Math.PI
const declaration=`
  uniform float t, night, cloud, mist, rain, snow, wind, sunBright, haze;
  uniform vec3 sunlight, sunDir, skyTop, skyMid, horizon, cloudLight, cloudShade;
  uniform sampler2D grains;
  float noise(vec2 p){return texture2D(grains,p/256.).x;}
  vec3 gradient(vec3 d){
    float y=clamp(d.y,0.,1.);
    vec3 a=mix(horizon,skyMid,1.-exp(-y*5.7));
    return mix(a,skyTop,smoothstep(.04,.77,y));
  }
  vec3 glow(vec3 d,float k){
    float u=clamp(dot(d,sunDir),0.,1.);
    float v=max(.00001,1.-u);
    return sunlight * sunBright * k * (exp(-4.3*v)*.22 + exp(-43.*v)*.34 + .00067/(.001+v));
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
  float mass(vec2 p){
    mat2 rot=mat2(.82,-.57,.57,.82);
    vec2 drift=vec2(t*.0016, -t*.003)*wind;
    float f=.51*noise(p);
    p=rot*p*2.08;
    f+=.255*noise(p-drift);
    p=rot*p*1.98;
    f+=.135*noise(p+drift);
    p=rot*p*2.06;
    f+=.072*noise(p);
    return f+.028*noise(rot*p*2.65);
  }
  void main(){
    vec3 d=normalize(ray);
    float h=max(.0,d.y), alignSun=dot(d,sunDir),distSun=1.-alignSun;
    vec3 col=gradient(d)+glow(d,1.);
    float stars=step(.993,texture2D(grains,(floor(d.xy*511.+d.z*347.)+.5)/256.,-5.).b)
                * pow(max(0.,1.-length(fract((d.xy*511.+d.z*347.))-.5)*2.),5.);
    col+=vec3(.69,.85,1.)*stars*night*smoothstep(.11,.5,h);
    vec3 moonPos=normalize(vec3(-.64,.53,-.44));
    float l=max(.0,1.-dot(d,moonPos));
    col+=night*vec3(.86,.95,1.)*(.05*exp(-136.*l)+1.4*(1.-smoothstep(.000114,.000151,l)));
    vec2 drift=vec2(t*.016*wind,t*.006*wind);
    vec2 uv=5.1*d.xz/(h+.057)+drift+vec2(96.4,78.1);
    // Two cloud decks, broad shadowed undersides and fine wind-sheared wisps.
    float density=mass(uv*vec2(.71,1.08));
    float heightShade=mass(uv*vec2(.71,1.08)+sunDir.xz*.19+.16);
    float edge=.714-.30*cloud+.15*(noise(uv*.26+5.)-.46);
    float clouds=smoothstep(edge-.048,edge+.09,density);
    float high=mass(uv*vec2(.8,2.7)*.64+13.57)-.41;
    col=mix(col,cloudLight,smoothstep(.05,.4,high)*.26*smoothstep(.012,.29,h));
    float rim=max(.0,(density-heightShade)*3.);
    vec3 lit=mix(cloudLight,cloudShade,smoothstep(edge-.01,edge+.22,heightShade)*.94);
    lit+=sunlight*sunBright*(.23*rim+exp(-distSun*5.2)*(.14+.62*rim));
    col=mix(col,lit,clouds*(.68+.26*cloud)*smoothstep(.018,.138,h));
    float clear=max(.02,1.-clouds*.93)*sunBright;
    col+=sunlight*clear*(.67*exp(-distSun*388.)+6.*(1.-smoothstep(.000061,.000102,distSun)));
    col=mix(col,horizon,min(.91,mist*.93)*exp(-h*2.));
    col=mix(horizon,col,smoothstep(-.044,.045,d.y));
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
  vec2 ripples(vec2 p,float d){
    vec2 shift=vec2(.042,-.067)*t*(.33+wind);
    vec2 a=texture2D(grains,(p*vec2(.91,2.6)+shift*1.32)/256.).yz-.5;
    vec2 b=texture2D(grains,(p*vec2(2.4,6.8)+shift*-1.94)/256.).xy-.5;
    vec2 c=texture2D(grains,(p*vec2(7.7,19.5)+shift*6.32)/256.).zx-.5;
    float far=1.-smoothstep(70.,650.,d);
    return a*.82+b*.54+c*.54*far;
  }
  void main(){
    vec3 v=cameraPosition-vSurface;
    float d=length(v);
    v/=d;
    vec2 p=vSurface.xz;
    vec2 uv=mat2(.84,-.544,.544,.84)*p;
    vec2 wave=ripples(uv,d);
    float irregular=5.2*noise(uv*.15);
    float swell=sin(.63*uv.x+.55*uv.y+t*.81+irregular)+.44*sin(1.08*uv.x-.43*uv.y+t*.65-irregular);
    swell*=1.-smoothstep(17.,139.,d);
    vec2 r=wave*(.052+.072*wind)+vec2(.012,.015)*swell;
    vec3 n=normalize(vec3(r.x,1.,r.y));
    vec3 ref=reflect(-v,n);
    float c=clamp(dot(v,n),0.,1.);
    float fresnel=.105+.812*pow(1.-c,4.35);
    vec3 sky=gradient(ref)+glow(ref,.65);
    vec4 proj=mirrorClip*vec4(vSurface,1.);
    vec2 m=proj.xy/max(.02,proj.w)*.5+.5;
    m+=clamp(ref.xz-v.xz*-1.,-.1,.1)*.025+vec2(r.x*.052,r.y*.29);
    float valid=smoothstep(.0,.08,min(min(m.x,1.-m.x),min(m.y,1.-m.y)))*step(.0,proj.w);
    vec4 mirrored=texture2D(reflection,clamp(m,.0,1.));
    sky=mix(sky,mirrored.rgb,valid*showMirror*.95);
    vec3 deep=mix(vec3(.026,.143,.177),vec3(.009,.058,.099),smoothstep(.012,.3,c));
    deep+=vec3(.004,.024,.021)*sin(uv.y*.046+noise(uv*.028)*4.);
    vec3 col=mix(deep*mix(1.-.33*cloud,.054,night),sky,fresnel);
    float sd=clamp(dot(ref,sunDir),.0,1.);
    float specular=pow(sd,39.)*.08+pow(sd,826.)*.74+pow(sd,5400.)*5.7;
    col+=sunlight*sunBright*specular;
    col+=vec3(.1,.14,.15)*smoothstep(.41,.78,wave.y)*(1.-night);
    col=mix(col,horizon,1.-exp(-d*d*haze*haze*.9));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createSky(scene,renderer){
  const u={grains:{value:noiseTexture()},reflection:{value:null},mirrorClip:{value:new T.Matrix4()},sunDir:{value:v3(0,1,0)}}
  for(const name of ['sunlight','skyTop','skyMid','horizon','cloudLight','cloudShade'])u[name]={value:new T.Color()}
  for(const name of ['t','night','cloud','mist','wind','rain','snow','sunBright','haze','showMirror'])u[name]={value:0}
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
  const sky=new T.Mesh(new T.SphereGeometry(1024,48,20),new T.ShaderMaterial({uniforms:u,vertexShader:skyVertex,fragmentShader:skyFragment,side:T.BackSide,depthWrite:false,dithering:true}))
  sky.frustumCulled=false
  sky.renderOrder=9999
  sky.name='Taivas'
  const water=new T.Mesh(new T.PlaneGeometry(20000,20000),new T.ShaderMaterial({uniforms:u,vertexShader:seaVertex,fragmentShader:seaFragment}))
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
    const key=[Math.floor(hour*180),season,weather].join(' ')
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
      const horizonLight=smooth((h+.105)/.128)
      const dusk=(1-smooth((h+.01)/.255))*smooth((h+.17)/.14)
      const night=u.night.value=1-smooth((h+.16)/.27)
      const grey=smooth((cloud-.44)/.56)
      const bright=u.sunBright.value=smooth((h+.047)/.097)*(1-.94*grey)
      const blend=(key,daylight,evening,dark,storm=0x9caab1)=>{
        const c=u[key].value.setHex(daylight)
        c.lerp(color(evening),dusk)
        c.lerp(color(storm),grey*.92)
        c.lerp(color(dark),night*.91+(1-day)*.09)
      }
      blend('skyTop',0x3980b4,0x596f9f,0x091426,0x647587)
      blend('skyMid',0x86bdd8,0xe29d8d,0x1d304a,0x9eabb2)
      blend('horizon',0xf3ecd9,0xffcb93,0x414565,0xc3c9c8)
      blend('cloudLight',0xfffdf0,0xffdfac,0x2d3953,0xc6ced1)
      blend('cloudShade',0xa2b4c6,0xb87a7e,0x131e37,0x627588)
      u.sunlight.value.setHex(0xfff2d8).lerp(color(0xffab5e),low)
      sun.color.copy(u.sunlight.value).lerp(color(0x9abbee),night)
      sun.intensity=bright*mix(3.26,2.27,low)+.085*night
      fill.color.setHex(0xd0e4ff).lerp(color(0xd6e0e9),grey).lerp(color(0x779ada),night)
      fill.groundColor.setHex(season==='winter'?0xd2d8e6:0xe9cfb8).lerp(color(0xeeae87),dusk).lerp(color(0x766584),night)
      fill.intensity=mix(1.72+grey*.26,1.39+grey*.7,low)*(1-night)+.49*night
      fog.color.copy(u.horizon.value).lerp(u.skyMid.value,.13)
      fog.density=u.haze.value=.00052+.00021*grey+.00265*mist+.00017*night
      renderer.toneMappingExposure=.98+.11*dusk+.03*grey+.18*night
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

