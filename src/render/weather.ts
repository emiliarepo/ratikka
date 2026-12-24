import * as T from 'three'
import {clamp,mix,smooth,mod,TAU} from '../core/route.js'
import type {Display} from './gpu/display.js'
import {colour,number,pair,triple} from './gpu/nodes.js'
import {copyEye} from './depth.js'
import {scenePicture} from './gpu/passes.js'
import {createLand} from './land.js'
import {createSea} from './sea.js'
import {falling,rainfall,wetness} from './wetness.js'
import {LOOKS,type Turning} from './passing.js'
import type {Lighting} from './lighting.js'
import {createClouds} from './clouds.js'
import {createDome} from './sky.js'

export type Season='spring'|'summer'|'autumn'|'winter'
export type Weather='clear'|'clouds'|'overcast'|'mist'|'rain'|'snow'
export interface SkyTime {
  time:number
  hour:number
  season:Season
  weather:Weather
  /** How wet the ground is, from 0 to 1. Left out, it is wet while it rains. */
  wet?:number
  /** The sky while it moves from one weather to another. */
  turning?:Turning
  wind?:number
  /** How far the eye is into a tunnel or a station deep underground, from 0 to 1. */
  below?:number
  /** How much the eye is used to the bright lamps of a platform, from 0 to 1. Counts after dark. */
  platform?:number
}
type Colour='skyTop'|'skyMid'|'horizon'|'cloudLight'|'cloudShade'
const color=(h:number)=>new T.Color(h)
const v3=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const pi=Math.PI
const UP=v3(0,1,0)
/** The light of a station deep underground. */
const ROOM={fill:2.5,develop:1}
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

// The light that a closed shop keeps, and the share of shops that are closed. They close between six and ten in
// the evening and open between seven and nine. One in five stays open.
export const closedLight=.2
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

// One periodic density field. Sampling along the ray gives the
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
  // Three has no mipmaps for a texture with depth on WebGPU. See sky.ts.
  map.minFilter=T.LinearFilter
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

// Wind controls speed, not the position reached over the whole scene.
export function cloudTravel(previous:number,seconds:number,wind:number){
  return previous+(seconds>0&&Number.isFinite(seconds)&&wind>0&&Number.isFinite(wind)?seconds*wind:0)
}
/** Still water in metres (N2000). */
export const SEA=.2
export interface SkyRenderer extends Partial<Pick<Display,'reversedDepthBuffer'|'toneMapping'>>,Pick<Display,'toneMappingExposure'|'getRenderTarget'|'setRenderTarget'|'render'> {
  shadowMap:Pick<Display['shadowMap'],'enabled'|'autoUpdate'|'needsUpdate'>
}
/** Everything about the sky that a shader may read. */
export const skyUniforms=()=>({
  sunDir:triple(0,1,0),
  sunlight:colour(),skyTop:colour(),skyMid:colour(),horizon:colour(),cloudLight:colour(),cloudShade:colour(),
  t:number(),cloudPhase:number(),night:number(),dusk:number(),closed:number(),cloud:number(),mist:number(),wind:number(),rain:number(),falling:number(),deck:number(),snow:number(),
  sunBright:number(),haze:number(),showMirror:number(),amber:number(),
  wallGrain:pair(.96,.086),
  canopyLight:triple(1.34,1.36,1.38),
  high:number(),lowSun:number(),air:number(),airTint:colour(),cover:number(),adaptation:number(),film:number(),
})
export type SkyUniforms=ReturnType<typeof skyUniforms>

/** Only WebGPU on a computer walks through the clouds. */
const bodied=(renderer:SkyRenderer):renderer is Display=>!!(renderer as Partial<Display>).lamps

export function createSky(scene:T.Scene,renderer:SkyRenderer,seaMask=''){
  const right=v3(0,0,0),up=v3(0,0,0),lightDir=v3(0,0,0)
  const mirror=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,renderer.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  const u={
    grains:{value:noiseTexture()},
    ...skyUniforms()
  }

  const sun=new T.DirectionalLight(0xffefd7,2.22)
  sun.name='Aurinko'
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{near:.5,far:333,left:-76,right:76,bottom:-76,top:76})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.042
  sun.shadow.radius=2.6
  sun.shadow.camera.updateProjectionMatrix()
  const fill=new T.HemisphereLight(0xd0e5ff,0xd3c0ae,1.86)
  const fog=scene.fog=new T.FogExp2(0xdfdfdb,.00051)
  const banks=cloudTexture(),clouds=bodied(renderer)?createClouds(renderer,u,banks):undefined,sky=createDome(u,u.grains.value,banks,clouds)
  const land=createLand(SEA)
  const {water,clearSea,mirrorClip,follow}=createSea(u,{grains:u.grains.value,waves:waveTexture(),keep:land.sea(seaMask),mirror,sun,renderer})
  water.name='Itämeri'
  water.rotation.x=-pi/2
  water.position.y=SEA
  water.renderOrder=5000
  scene.add(sky,water,sun,sun.target,fill)
  let last=''
  const mirrorCamera=new T.PerspectiveCamera()
  let sharp=false
  /** The mirror gets its size when it is first drawn. Without reflections it takes no memory. */
  function sharpen(on:boolean,reflections:boolean){
    sharp=on
    if(!reflections)mirror.setSize(1,1)
  }
  const mTarget=v3(0,0,0),mUp=v3(0,1,0),mPlane=new T.Plane(),clip=new T.Matrix4()
  function reflect(camera:T.PerspectiveCamera,enable:boolean,draw:boolean,hide?:readonly T.Object3D[]){
    u.showMirror.value=enable&&water.visible&&camera.position.y>=.3?1:0
    if(!u.showMirror.value||!draw)return
    mirror.setSize(sharp?1632:544,sharp?936:312)
    copyEye(mirrorCamera,camera)
    const p=mirrorCamera.position
    p.y=.4-camera.position.y
    camera.getWorldDirection(mTarget)
    mTarget.y*=-1
    mirrorCamera.up.set(0,1,0).applyQuaternion(camera.quaternion)
    mirrorCamera.up.y*=-1
    mirrorCamera.lookAt(mTarget.add(p))
    mirrorCamera.updateMatrixWorld()
    clip.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse)
    // Oblique clipping at the actual water surface keeps submerged ground
    // and pier footings out of the planar reflection.
    tiltNear(mirrorCamera,mPlane.set(mUp,-.194).applyMatrix4(mirrorCamera.matrixWorldInverse))
    follow(clip,mirrorCamera)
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

  const LOOK=['cloud','mist','fair','open'] as const
  function update({time,hour,season,weather,wet,turning,wind=.57,below=0,platform=0}:SkyTime,camera:Pick<T.Camera,'position'>,
                  forward:T.Vector3,lighting?:Lighting,cloudSeconds=0){
    // Keep the sea under every city extent without changing the world grid.
    water.position.x=Math.round(camera.position.x/200)*200
    water.position.z=Math.round(camera.position.z/200)*200
    u.t.value=mod(time,18000)
    // `rain` is water on the ground. Drops make rings in it only while they fall.
    u.rain.value=wetness({weather,wet})
    u.falling.value=rainfall({weather,turning})
    // `snow` is winter on the ground. This is rain or snow in the air, which closes the clouds.
    u.deck.value=falling({weather,turning})
    // Keep cloud travel on its own shared clock: neither scene time jumps
    // nor switching between the street and Metro reset the phase.
    u.cloudPhase.value=cloudTravel(u.cloudPhase.value,cloudSeconds,wind)
    u.cover.value=lighting?.cover??0
    u.adaptation.value=lighting?.adaptation??0
    const key=[Math.floor(hour*3600),season,weather,turning?[...LOOK,'fall'as const].map(part=>turning[part].toFixed(3)).join():'',lighting?(lighting.post?2:1):0,Math.round(below*100),Math.round(platform*100),sun.shadow.mapSize.x].join(' ')
    if(last!==key){
      last=key
      const look=turning??LOOKS[weather],{cloud,mist}=look
      u.cloud.value=cloud
      u.mist.value=mist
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
      const sunset=season==='summer'&&sunVec.x<0?
        look.fair*smooth((.48-h)/.14)*smooth((h+.12)/.12):0
      const strength=u.high.value=lighting?1-sunset:0
      const daylight=look.fair*strength*smooth((h-.44)/.19)
      // Broad daylight only. Retain the low sun profile at either edge.
      const clearDay=season==='winter'?0:look.open*strength*smooth((h-.34)/.22)
      sun.shadow.bias=-.00022+.000085*clearDay
      // The shadow edge of a moving tram on its own walls jumps by whole texels
      // of the map. A coarse map hides that with a softer edge and a wider gap.
      const coarse=Math.max(1,2048/sun.shadow.mapSize.x)
      sun.shadow.normalBias=(.042-.016*clearDay)*coarse
      clearSea.value=clearDay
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
          sun.shadow.radius-=(coarse>1?.3:1.52)*clearDay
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
          // Nor does light bounce there. Sunny ground lights the shaded side of trams and houses from below.
          fill.groundColor.multiply(color(0xffffff).lerp(color(0xffffff).setRGB(2.7,2.8,3.05),bright*(1-grey)))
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
      // Wet air scatters the lamps of the city. The air of the light pass does that on High.
      if(u.falling.value>0&&renderer.toneMapping===T.CustomToneMapping&&!lighting?.post)
        for(const {value} of [u.horizon,u.skyMid,u.skyTop,u.cloudShade,u.cloudLight]){
          const l=value.r*.3+value.g*.55+value.b*.15
          value.lerp(color(0xffffff).setRGB(l*1.16,l*1.12,l*1.3),.7*night*u.falling.value)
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
  return {u,update,sky,banks,clouds,water,clearSea,mirrorClip,land,sun,fill,reflect,sharpen}
}

/** Move the near end of a view onto a plane in front of the eye. The far end
 * tilts with it, and still holds the corner that lies furthest behind the plane. */
export function tiltNear(eye:T.PerspectiveCamera,{normal:n,constant}:T.Plane){
  const p=eye.projectionMatrix.elements,half=eye.coordinateSystem===T.WebGLCoordinateSystem&&!eye.reversedDepth
  const corner=n.x*(Math.sign(n.x)+p[8])/p[0]+n.y*(Math.sign(n.y)+p[9])/p[5]-n.z+constant/eye.far
  // Depth is 1 at the near end when reversed, else 0, or -1 without control over clip space.
  const scale=(half?2:eye.reversedDepth?-1:1)/corner,w=half?-1:eye.reversedDepth?1:0
  p[2]=n.x*scale;p[6]=n.y*scale;p[10]=n.z*scale-w;p[14]=constant*scale
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
}

export type Sky=ReturnType<typeof createSky>
