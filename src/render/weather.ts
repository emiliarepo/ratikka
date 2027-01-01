import {momentOf,sunDay} from './helsinki.js'
import {leastGold,streetImage,type streetSky} from './street-sky.js'
import * as T from 'three'
import {grit} from './grit.js'
import {clamp,mix,smooth,mod,TAU} from '../core/route.js'
import type {Display} from './gpu/display.js'
import {colour,number,pair,triple} from './gpu/nodes.js'
import {MIRRORS,copyEye} from './depth.js'
import type {Hollow} from './gpu/cut-map.js'
import {blurred,scenePicture} from './gpu/passes.js'
import {createLand} from './land.js'
import {createSea} from './sea.js'
import {dying} from './calm.js'
import {falling,rainfall,wetness} from './wetness.js'
import type {Squall} from './wind.js'
import {awake,waking,wakes} from './lit-windows.js'
import {iceIn,type Spell} from './frost.js'
import {LOOKS,type Turning} from './passing.js'
import {snowIn,type Year} from './year.js'
import type {Lighting} from './lighting.js'
import type {Node} from 'three/webgpu'
import {MOON,UNSEEN,createClouds,type Clouds} from './clouds.js'
import {daysAt,moonWay,overCity,turnOf} from '../core/heavens.js'
import {USUAL,type Aloft} from '../core/nights.js'
import {closing,type DaySky} from './days.js'
import type {Day} from '../core/calendar.js'
import {createAloft} from './night/aloft.js'
import {moonlight} from './night/moon.js'
import {createStormMap,createStormSky,createTowers,type StormSky} from './storm.js'
import type {StormNow} from '../core/storm.js'
import {blizzard} from './blizzard.js'
import {initialLevel} from './levels.js'
import {skyLight} from './sky-light.js'
import {mirroredSky,openSky,snowCaps,straight} from './gpu/lit.js'
import {SHADE} from './shadows.js'
import {createDome,hazeTowards} from './sky.js'
import {packAt} from './pack.js'
import {SWING,closeSky,foldsOf,grey as greyDay,hazeUnder,mistClosed,passThin,skyClosed} from './overcast.js'
import {airAt,beamAt,dayAir,dayLook,leastOfWalls,veilBeam,blankAir,blankBeam,metered,risen,sheer,streetDome} from './daylight.js'

export type Season='spring'|'summer'|'autumn'|'winter'
export type Weather='clear'|'clouds'|'overcast'|'mist'|'rain'|'snow'
/** The share of the light of a clear night in the city that comes from its own lamps, and how much wider an eye opens without them. */
const FROM_LAMPS=.66,WIDE_OPEN=2.1
/** A look over the whole city from high above. */
export interface Overlook {
  /** The middle of what it shows. */
  x:number
  z:number
  /** How many times as far as in the street one sees through the air, and how much more light of lamps the camera takes in at night. */
  sight:number
  shutter:number
  /** The share of the sunlight that it lets in. */
  iris:number
  /** How far the eye has left the street, from 0 to 1. */
  above:number
  /** So many times as much of the light of street lamps on the ground. */
  pools:number
  /** The share of all light that it lets in after dark, when only lamps are to be seen. */
  dim:number
  /** How far the stars draw arcs, as an angle. */
  arcs:number
  /** How far the lit windows of the near houses are thinned out and toned down, as they would burn out to white squares in so wide a lens. */
  calm?:number
  /** How far a flying eye has left the street. It keeps one opening then, although the light around it is not gathered up there. */
  lifted?:number
}
export interface SkyTime {
  time:number
  hour:number
  season:Season
  /** Today, or the day that this ride has drawn. */
  date?:Date
  /** What the calendar says of that day. */
  day?:Day
  weather:Weather
  /** How wet the ground is, from 0 to 1. Left out, it is wet while it rains. */
  wet?:number
  /** The sky while it moves from one weather to another. */
  turning?:Turning
  wind?:number
  /** The front of a storm that is on its way over the city. */
  squall?:Squall
  /** The way that the wind blows, where it is not the usual one. */
  towards?:readonly [east:number,south:number]
  /** While the mains are off around the eye. */
  hush?:{/** How far the glow of the city is gone. */gone:number;/** How far the eye is used to the dark. */eyes:number}
  /** What is left of the current of the mains at a place. A lamp may come back some seconds `late`, but all go out at once. */
  mains?:(x:number,z:number,late?:number)=>number
  /** How cold this winter is. Left out, it is a deep frost. */
  spell?:Spell
  /** What this night has above the clouds, and the year of its moon. */
  aloft?:Aloft
  /** What stands in the sky today. Left out, it is what the weather looks like by itself. */
  heaven?:DaySky
  /** Metres to a front that comes in from the south-west. */
  front?:number
  /** A thunderstorm, while there is one. */
  storm?:StormNow
  /** How far the clouds of a snowstorm darken the day, from 0 to 1. */
  gloom?:number
  /** How far the eye is into a tunnel or a station deep underground, from 0 to 1. */
  below?:number
  /** How much the eye is used to the bright lamps of a platform, from 0 to 1. Counts after dark. */
  platform?:number
  /** Physical cover closes reflections before the eye adapts to a lit hall or a tunnel. */
  roof?:number
  over?:Overlook
  /** The day of a film in which a whole year goes by. */
  year?:Year
}
const color=(h:number)=>new T.Color(h)
const v3=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const pi=Math.PI
/** The share of the daylight that still reaches a tram below a bridge, from both sides. */
const SIDES=.5
/** The share of the dust near the ground that is left at a clear noon. Ultra keeps a quarter, so that the end of a street is a tenth paler, as in crisp Helsinki air. */
const CRISP=initialLevel.passes===3?.23:.03
/** What falling snow adds to the air on each metre on Ultra. It grows with the square of the way, so the next house is clear and the end of the street is lost. */
const SNOWFALL=initialLevel.passes===3?.0022:0
const UP=v3(0,1,0)
/** The light of a station deep underground. */
const ROOM={fill:2.5,develop:1,/** What its lamps with batteries leave of it. */unlit:.09}
/** How much of the light of the evening the lamps give under the darkest cloud. */
const NIGHTFALL=.5
/** What is left of the light of a clear sky in a picture without an eye. Blue least held back, so it gains colour. */
const HELD=new T.Color().setRGB(.62,.79,.98)

// The light that a closed shop keeps, and the share of shops that are closed. They close between six and ten in
// the evening and open between seven and nine. One in five stays open.
export const closedLight=.2
export function closedShops(hour:number){
  const h=mod(hour,24)
  return .8*(h<12?1-T.MathUtils.clamp((h-7)/2,0,1):T.MathUtils.clamp((h-18)/4,0,1))
}

// The apparent sun is evaluated at 60.17°N, 24.94°E with the regional time
// zone and four representative solar declinations. Clock and season are free.
const LATITUDE=60.17,DEGREES=180/pi
/** Metres between the places from which the texels of the sun map are counted. */
const PIVOT=128
const pivot=v3(0,0,0),across=v3(0,0,0),along=v3(0,0,0)
/** Moves the middle of the sun map by less than a texel, so that a map that follows the eye keeps its points in place. `width` and `height` are the metres of
 * one texel. The light turns all the time. Counted from the middle of the city, that alone pushed the points through a street 4 km away by a third of a
 * metre a second, and every edge of a shadow swam. So they are counted from a place nearby. */
export function steadyAim(aim:T.Vector3,toSun:T.Vector3,upright:T.Vector3,width:number,height:number){
  across.crossVectors(upright,toSun).normalize()
  along.crossVectors(toSun,across)
  pivot.set(Math.round(aim.x/PIVOT)*PIVOT,0,Math.round(aim.z/PIVOT)*PIVOT)
  const x=aim.dot(across)-pivot.dot(across),y=aim.dot(along)-pivot.dot(along)
  return aim.addScaledVector(across,Math.round(x/width)*width-x).addScaledVector(along,Math.round(y/height)*height-y)
}
export function sunPosition(hour:number,season:Season,out=v3(0,0,0),date?:Date){
  const {declination:decl,noon}=sunDay(season,date),phi=LATITUDE/DEGREES
  const h=(hour-noon)*pi/12
  const east=-Math.cos(decl)*Math.sin(h)
  const south=Math.sin(phi)*Math.cos(decl)*Math.cos(h)-Math.cos(phi)*Math.sin(decl)
  const up=Math.sin(phi)*Math.sin(decl)+Math.cos(phi)*Math.cos(decl)*Math.cos(h)
  return out.set(east,up,south).normalize()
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
export interface SkyRenderer extends Partial<Pick<Display,'reversedDepthBuffer'|'toneMapping'|'patient'>>,Pick<Display,'toneMappingExposure'|'getRenderTarget'|'setRenderTarget'|'render'> {
  shadowMap:Pick<Display['shadowMap'],'enabled'|'autoUpdate'|'needsUpdate'>
}
/** Everything about the sky that a shader may read. */
export const skyUniforms=(local?:ReturnType<typeof streetSky>)=>({
  streetSky:{value:local},
  /** Every cloud, and the shadow it throws. A level without a `sky` and WebGL have none. */
  clouds:{value:undefined as Clouds|undefined},
  /** The thunderstorm along a view, close by and from its small picture, where there are such clouds. */
  /** Northern lights and silver clouds. */
  /** What stands in the sky today, for the clouds with a body. */
  day:{value:undefined as DaySky|undefined},
  /** Metres to the edge of a front, how thick the veil of high cloud is, its light, how much ice there is, and how long planes draw trails. */
  front:number(UNSEEN),milk:number(),milkLight:colour(),ice:number(1),trails:number(),
  aloft:{value:undefined as ReturnType<typeof createAloft>|undefined},
  storm:{value:undefined as {close:StormSky;kept:StormSky}|undefined},
  /** How far warm ground smokes. */
  steam:number(),
  /** The sky and its clouds along a mirrored ray, where there are such clouds. */
  mirrored:{value:undefined as ((ray:Node<'vec3'>)=>Node<'vec3'>)|undefined},
  sunDir:triple(0,1,0),
  sunlight:colour(),
  /** What a white sheet on open, level ground gives back. */
  open:colour(),skyTop:colour(),skyMid:colour(),horizon:colour(),cloudLight:colour(),cloudShade:colour(),
  /** The light on the ice clouds high above, and what the lamps of the town throw up at the bases. */
  iceLight:colour(),townLight:colour(),
  /** The edge of the sky below the sun, the rose band opposite it, and how strong that band, how narrow the warm side and how low its light is. */
  sunside:colour(),belt:colour(),rim:triple(0,3,5),
  /** The light that the haze throws forward around the sun, far and near. */
  wide:colour(),close:colour(),
  /** What is left of `open` in the shade. */
  shaded:colour(),
  /** The mean light of a closed sky, by the share that is closed, how much more of it comes from overhead than from the horizon, and how much from before the
   * sun. `overcast.ts` sets them. */
  vault:colour(),rise:number(),pale:number(),
  /** How far dark folds hang out of it. */
  folds:number(),
  /** Where the eye stands in its slow waves, and how many stops they make. */
  thin:triple(0,0,SWING),
  /** How much mist lies low on the ground and the water. */
  banks:number(),
  /** The ways to the places where right ascension is 0 and 6 hours on the equator of the sky, which turn with the stars, and how long the arcs of the
   * stars are, as an angle. They have none in the street. */
  aries:triple(1,0,0),quarter:triple(0,1,0),arcs:number(),
  /** From high above land and sky have to meet, so the air closes even on a clear day: 0 in the street, 1 up there. */
  lofty:number(),
  /** How far the windows are those for a wide lens above the roofs, from 0 to 1. */
  calm:number(),
  /** The same turn since midnight, for the plain stars of a phone. */
  heavens:number(),
  /** The way to the moon, and how much of its light reaches the street, from 0 to 1. */
  moon:triple(...MOON),moonlight:number(1),
  /** How far the light is that of a clear day, in the proportions of nature. */
  clearDay:number(),
  /** How low the pale air lies: 0 for a dusk, a grey day and the small steps, 1 for a clear day. */
  sheer:number(),
  /** The same for the eye. In a room or a tunnel that is lit by lamps it stays out of the day. */
  daylit:number(),/** How far the eye is in the open, and not below ground or a roof. */outdoors:number(1),
  /** One by day where the grid of bounced light knows the shade. Whatever a surface guesses of its own surroundings ends there. */
  bounced:number(),
  /** One where rays find the light on every surface, so that a wall has no need to guess what stands above and in front of it. */
  traced:number(),
  /** How far the eye is out in a street at noon: none in the evening, on a winter day and in the saloon of a tram. */
  noon:number(),
  /** The clear day of a level without that grid. */
  unaided:number(),
  /** What the filter before a lens without an eye leaves of the upper sky. Divide by it for a sky seen in a mirror. */
  held:colour(),
  t:number(),cloudPhase:number(),cloudField:number(),night:number(),dusk:number(),closed:number(),cloud:number(),mist:number(),wind:number(),rain:number(),falling:number(),deck:number(),lid:number(),snow:number(),/** How much of the sea in a sheltered bay carries drifting ice. */pack:number(),
  sunBright:number(),haze:number(),hazeTint:colour(),showMirror:number(),amber:number(),
  wallGrain:pair(.96,.086),
  /** The share of the lamps in homes and in offices that burn at this hour. */
  awake:pair(1,1),
  /** How much more light of lamps the picture gets than one of the street. */
  shutter:number(1),
  canopyLight:triple(1.34,1.36,1.38),
  high:number(),raking:number(),lowSun:number(),air:number(),airTint:colour(),/** The same air where no sun gets in. */airShade:colour(),cover:number(),/** How far a bridge hangs over the eye on Ultra. */decked:number(),adaptation:number(),film:number(),
})
export type SkyUniforms=ReturnType<typeof skyUniforms>

const webGPU=(renderer:SkyRenderer):renderer is Display=>'api' in renderer&&renderer.api==='WebGPU'

/** `seaMask` is the text of the openings in the sea, and `hollows` are those that a level sea looks up. */
export function createSky(scene:T.Scene,renderer:SkyRenderer,seaMask='',hollows?:readonly Hollow[]){
  const lightDir=v3(0,0,0)
  const mirror=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,renderer.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  const u={
    grains:{value:grit},
    ...skyUniforms(webGPU(renderer)?streetImage:undefined)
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
  sun.shadow.camera.layers.enable(SHADE)
  const fill=new T.HemisphereLight(0xd0e5ff,0xd3c0ae,1.86)
  const fog=scene.fog=new T.FogExp2(0xdfdfdb,.00051),air=blankAir(),light=blankBeam()
  // The distance takes the colour of the sky behind it, so it is warm towards the sun and blue away from it.
  scene.fogNode=hazeTowards(u)
  const clouds=u.clouds.value=webGPU(renderer)&&initialLevel.sky?createClouds(renderer,u,initialLevel.sky):undefined
  const towers=clouds&&webGPU(renderer)?createTowers():undefined,gale=clouds&&towers?createStormSky(u,clouds.shape,towers.look,initialLevel.deep?44:26):undefined,all=gale&&webGPU(renderer)?createStormMap(renderer,gale,towers):undefined
  if(gale&&all)u.storm.value={close:gale,kept:all.look}
  const aloft=clouds&&webGPU(renderer)?u.aloft.value=createAloft(renderer):undefined
  const sky=createDome(u,u.grains.value)
  if(all)sky.material.addEventListener('dispose',()=>{all.dispose();towers?.dispose()})
  if(aloft)sky.material.addEventListener('dispose',aloft.dispose)
  const panorama=webGPU(renderer)?skyLight(renderer,u,u.grains.value):undefined
  if(panorama){
    scene.environmentNode=panorama.environment
    if(clouds)u.mirrored.value=panorama.mirrored
    sky.material.addEventListener('dispose',panorama.dispose)
  }
  const land=createLand(SEA)
  const {water,swells,lift,clearSea,mirrorClip,follow,gridStep}=createSea(u,{grains:u.grains.value,waves:waveTexture(),keep:land.sea(seaMask,hollows),coast:land.coast,protection:land.shelter,drift:land.drift,mirror,sun,renderer})
  water.name='Itämeri'
  water.rotation.x=-pi/2
  water.position.y=SEA
  water.renderOrder=5000
  if(swells)sky.material.addEventListener('dispose',swells.dispose)
  scene.add(sky,water,sun,sun.target,fill)
  let last='',streetHaze=0,streetAir=0,exposure=1,film=0,wider=0
  /** How strong the sun or the moon and the open sky are by themselves, before a rocket or a strike stands in for them. */
  const own={sun:0,fill:0}
  const mirrorCamera=new T.PerspectiveCamera()
  /** What stands still while nobody sees it. The waves follow the clock, so they go on as if they had never stopped. */
  const rests={sea:false}
  MIRRORS.add(mirrorCamera)
  let sharp=false,small=false,moon=.085
  /** The mirror gets its size when it is first drawn. Without reflections it takes no memory. */
  function sharpen(on:boolean,reflections:boolean,moonlight:boolean){
    // It comes in low, so in a street without shadows it would shine through the houses.
    moon=moonlight?.085:0
    small=!reflections
    sharp=on
    if(!reflections)mirror.setSize(1,1)
  }
  const mTarget=v3(0,0,0),mUp=v3(0,1,0),mPlane=new T.Plane(),clip=new T.Matrix4()
  function reflect(camera:T.PerspectiveCamera,share:number,draw:boolean,hide?:readonly T.Object3D[]){
    u.showMirror.value=water.visible&&camera.position.y>=.3?share:0
    if(!u.showMirror.value||!draw)return
    mirror.setSize(sharp?1632:small?272:544,sharp?936:small?156:312)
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
    const rt=renderer.getRenderTarget(),{patient=false}=renderer
    const shadowUpdate=renderer.shadowMap.needsUpdate
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=false
    water.visible=false
    const hidden=hide?.map(o=>o.visible)
    if(hide)for(const o of hide)o.visible=false
    try{
      renderer.setRenderTarget(mirror)
      renderer.patient='all'
      renderer.render(scene,mirrorCamera)
    }finally{
      renderer.patient=patient
      renderer.setRenderTarget(rt)
      water.visible=true
      if(hide&&hidden)hide.forEach((o,i)=>o.visible=hidden[i])
      renderer.shadowMap.autoUpdate=auto
      renderer.shadowMap.needsUpdate=shadowUpdate
    }
  }

  const LOOK=['cloud','mist','fair','open'] as const
  function update({time,hour,season,date,weather,wet,turning,spell,mains:current,wind=.57,below=0,platform=0,roof=0,over,storm,hush,gloom:dark=0,aloft:tonight,year,heaven:today,front}:SkyTime,camera:Pick<T.Camera,'position'>,
                  forward:T.Vector3,lighting?:Lighting,cloudSeconds=0){
    // Keep the sea under every city extent without changing the world grid.
    water.position.x=Math.round(camera.position.x/gridStep)*gridStep
    water.position.z=Math.round(camera.position.z/gridStep)*gridStep
    u.t.value=mod(time,18000)
    // `rain` is water on the ground. Drops make rings in it only while they fall.
    u.rain.value=wetness({weather,wet})
    u.falling.value=rainfall({weather,turning})
    // `snow` is winter on the ground. This is rain or snow in the air, which closes the clouds.
    u.deck.value=falling({weather,turning})
    // Keep cloud travel on its own shared clock: neither scene time jumps
    // nor switching between the street and Metro reset the phase.
    u.cloudPhase.value=cloudTravel(u.cloudPhase.value,cloudSeconds,wind)
    // A repeatable patch of the high cloud field for each calendar day.
    u.cloudField.value=clouds&&today&&!year?today.field:date&&!year?Math.floor(date.getTime()/864e5)%256:0
    u.cover.value=lighting?.cover??0
    u.decked.value=lighting?.decked??0
    openSky.value=1-Math.max(below,roof,u.cover.value,u.decked.value*(1-SIDES))
    mirroredSky.value=Math.min(openSky.value,1-u.decked.value)
    u.adaptation.value=lighting?.adaptation??0
    const gloom=Math.max(storm?.gloom??0,dark)
    u.steam.value=storm?.steam??0
    all?.update()
    if(swells&&webGPU(renderer)&&water.visible&&!rests.sea)swells.update(renderer,u.t.value)
    const lamp=sunPosition(hour,season,undefined,date)
    if(initialLevel.detail===2){
      const days=daysAt(momentOf(hour,season,date,tonight?.year??USUAL)),turn=turnOf(days)
      u.aries.value.set(...overCity([1,0,0],turn))
      u.quarter.value.set(...overCity([0,1,0],turn))
      u.moon.value.set(...overCity(moonWay(days),turn))
      u.moonlight.value=moonlight(u.moon.value,lamp)
    }
    // The first northern lights can be seen some forty minutes after sunset. They stand still for whoever is under the ground.
    const seen=below<1?tonight:undefined,renewed=!!aloft?.update(seen,lamp,1-T.MathUtils.smoothstep(lamp.y,-.2,-.1),(turning??LOOKS[weather]).open),shone=Math.round((aloft?.glow.g??0)*60)/60
    if(aloft?.glow.g)aloft.glow.multiplyScalar(shone/aloft.glow.g)
    u.day.value=clouds&&!year?today:undefined
    u.front.value=clouds?front??UNSEEN:UNSEEN
    const gone=Math.round((hush?.gone??0)*64)/64,key=[gone,renewed?Math.random():0,shone,Math.floor(hour*3600),gloom.toFixed(3),season,weather,spell?.depth,spell?.degrees,turning?[...LOOK,'fall'as const].map(part=>turning[part].toFixed(3)).join():'',lighting?.balanced?3:lighting?(lighting.post?2:1):0,!!lighting?.eye,Math.round(below*100),Math.round(platform*100),Math.round(roof*100),sun.shadow.mapSize.x,sunDay(season,date).declination.toFixed(3),clouds?.now.youngAt.value,year?.day.toFixed(3),today&&clouds?[today.veil,today.open,today.ice,today.pale,today.rows].map(x=>x.toFixed(3)).join():''].join(' ')
    if(last!==key){
      last=key
      const now=turning??LOOKS[weather],own=u.day.value,closed=own?closing(own.from,now.cloud):1,look=own?dayLook(now,own,closed):now,{mist}=look
      // No warm air rises in deep frost, so the last heaps melt away.
      const cloud=look.cloud*(1-.9*iceIn({hour,season,weather,turning,spell}))
      u.cloud.value=cloud
      u.mist.value=mist
      const white=u.snow.value=snowIn({season,year})
      u.pack.value=year?packAt(date,spell)*white:season==='winter'?packAt(date,spell):0
      u.closed.value=closedShops(hour)
      u.awake.value.set(...awake(hour))
      waking.value=wakes(hour)
      const sunVec=sunPosition(hour,season,undefined,date)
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
      // Under a thunderstorm the lamps come on in the middle of the day.
      const night=u.night.value=Math.max(1-smooth((h+.16)/.27),NIGHTFALL*gloom)
      const grey=smooth((cloud-.44)/.56)
      const amber=u.amber.value=dusk*(1-grey)*(1-mist)
      const bright=u.sunBright.value=smooth((h+.047)/.097)*(1-.94*grey)
      const degrees=Math.asin(h)*DEGREES,skyState={midnight:LATITUDE-90+sunDay(season,date).declination*DEGREES,grey,gone}
      const clear=lighting?look.open*smooth((h-.14)/.26)*(1-white):0
      const clearDay=u.clearDay.value=risen(degrees)*(1-grey)
      u.sheer.value=initialLevel.passes>=2?sheer(degrees)*(1-grey)*(1-mist)*(1-.6*(own?.pale??0)*(1-closed)):0
      const daylit=u.daylit.value=clearDay*(u.outdoors.value=1-Math.max(below,roof))
      const milk=u.milk.value=own?own.veil*(1-closed):0
      u.ice.value=own?own.ice*1.15*(1-closed):1
      u.trails.value=own?own.trails*(1-closed)*(1-night):0
      airAt(degrees,skyState,air)
      if(own)dayAir(air,own,1-closed)
      u.milkLight.value.copy(air.milk)
      if(clouds)air.cloudLight.copy(air.heap)
      // A low unbroken stratus layer lights the city from the whole sky.
      // Keep the gaps in broken cloud and the darker underside of rain clouds.
      const hung=clouds?skyClosed(cloud,h):0,lid=u.lid.value=clouds?Math.max(hung,mistClosed(mist,h)):smooth((cloud-.65)/.28)*(1-u.deck.value)*smooth((h+.03)/.2)
      greyDay.value=clouds?lid:0
      // The camera of a clear noon would paint white mist blue.
      if(clouds)u.daylit.value*=1-lid
      u.folds.value=foldsOf(cloud,u.deck.value)
      u.vault.value.setScalar(0)
      // Rain leaves the air of a closed sky clearer than falling snow does.
      const washed=hung*(1-u.deck.value+u.falling.value)
      u.banks.value=mist*(1-.9*washed)
      if(lid>0&&!clouds){
        air.top.lerp(color(0xacb4ba),lid)
        air.mid.lerp(color(0xc3c8cb),lid)
        air.away.lerp(color(0xd0d2d3),lid)
        air.near.lerp(air.away,lid)
        air.cloudShade.lerp(air.top,lid)
        air.cloudLight.lerp(air.away,lid)
      }
      // Kilometres of cloud leave a tenth of the day, and of that mostly what is blue and green.
      if(gloom)for(const part of [air.top,air.mid,air.away,air.near,air.cloudLight,air.cloudShade,air.belt])part.multiply(color(0xffffff).setRGB(1-.83*gloom,1-.785*gloom,1-.76*gloom))
      // The western summer sun keeps the plain light, which holds more contrast against the glow. Ease out on both sides of the golden hour.
      const sunset=season==='summer'&&!year&&sunVec.x<0?
        look.fair*smooth((.48-h)/.14)*smooth((h+.12)/.12):0
      const strength=lighting?1-sunset:0
      u.bounced.value=lighting?.eye?smooth((h+.06)/.2):0
      u.unaided.value=lighting?.eye?0:clearDay*strength
      // An eye closes before a bright sky. Without one hold the sky back from the street, as a graduated filter does.
      u.held.value.setHex(0xffffff).lerp(HELD,u.unaided.value)
      for(const part of [air.top,air.mid])part.multiply(u.held.value)
      u.skyTop.value.copy(air.top)
      u.skyMid.value.copy(air.mid)
      u.horizon.value.copy(air.away)
      u.sunside.value.copy(air.near)
      u.belt.value.copy(air.belt)
      u.wide.value.copy(air.wide)
      u.close.value.copy(air.close)
      u.cloudLight.value.copy(air.cloudLight)
      u.cloudShade.value.copy(air.cloudShade)
      u.iceLight.value.copy(air.ice)
      u.townLight.value.copy(air.town)
      u.rim.value.set(air.band*(1-mist),air.reach,air.climb)
      u.sunlight.value.setHex(0xfff2d8).lerp(color(0xffa353),Math.max(low*.75,amber))
      sun.color.copy(u.sunlight.value).lerp(color(0x9abbee),night)
      // Behind a closed cloud the moon throws no shadow.
      sun.intensity=bright*mix(3.26,2.27,low)+moon*night*(1-grey)*(initialLevel.detail===2?smooth((h+.15)/.03)+u.moonlight.value*1.7*smooth((-.15-h)/.05):1)
      fill.color.setHex(0xd0e4ff).lerp(color(0xd6e0e9),grey).lerp(color(0xadbfdf),amber).lerp(color(0x779ada),night)
      fill.groundColor.setHex(0xe9cfb8).lerp(color(0xd2d8e6),white).lerp(color(0xb49883),amber).lerp(color(0x766584),night)
      // Diffuse, cool fill in open shade. Keep the warm sea at low sun angles.
      fill.intensity=mix(2.22+grey*.27,1.39+grey*.7,low)*(1-night)+.68*night
      const high=smooth((h-.215)/.27)
      sun.shadow.radius=mix(2.0,2.4,high)+grey*1.1
      // Balanced gets the light balance without the extra shader work on walls and in the last pass.
      u.high.value=lighting?.balanced?0:strength
      const daylight=look.fair*strength*smooth((h-.44)/.19)
      // Broad daylight only. Retain the low sun profile at either edge.
      const broad=look.open*strength*smooth((h-.34)/.22)*(1-white)
      sun.shadow.bias=-.00022+.000085*broad
      // The shadow edge of a moving tram on its own walls jumps by whole texels
      // of the map. A coarse map hides that with a softer edge and a wider gap.
      const coarse=Math.max(1,2048/sun.shadow.mapSize.x)
      sun.shadow.normalBias=(.042-.016*broad)*coarse
      clearSea.value=broad
      u.wallGrain.value.set(.96-.051*broad,.086+.102*broad)
      u.canopyLight.value.set(1.34-.06*broad,1.36-.04*broad,1.38-.46*broad)
      // The summer sunset uses a different exposure curve, but the
      // physical angle of sunlight on the street stays the same.
      u.raking.value=bright*(1-high)*(1-mist)*smooth((h+.02)/.10)
      const grazing=u.lowSun.value=strength*bright*(1-high)*(1-mist)
      fill.position.set(0,1,0)
      u.air.value=0
      if(strength>0){
        // Tilt the existing hemisphere towards the open, anti-solar sky.
        // Leave the storm sky diffuse and keep a little winter snow bounce.
        const tilt=.9*daylight+.53*grazing
        fill.position.set(-sunVec.x*tilt,1,-sunVec.z*tilt)
        const share=strength*(1-night)
        veilBeam(beamAt(degrees,skyState,light),milk,h)
        sun.color.lerp(light.sun,share)
        // Glare and beams keep a deeper gold at low sun. A paler one washes out the view, and blinks when a mast passes the sun.
        u.sunlight.value.lerp(light.sun,share*(1-grazing)).lerp(color(0xffb566),.74*grazing*(1-clearDay))
        // Glints and beams keep pace with the sun of a clear day.
        u.sunlight.value.multiplyScalar(1+.35*clearDay*strength)
        sun.intensity=mix(sun.intensity,bright*light.sunPower,share)
        fill.color.lerp(light.sky,strength)
        fill.groundColor.lerp(light.ground.clone().lerp(color(0xc6d0e2).lerp(light.ground,night),white),strength)
        // Snow throws much of the light back into the shade.
        fill.intensity=mix(fill.intensity,light.skyPower*(1+.25*white),strength)
        sun.shadow.radius+=.35*daylight+.27*grazing

        if(broad>0){
          // A tighter solar disc reduces screen-space PCF noise on
          // moving railings. Reduce separation from the caster accordingly.
          sun.shadow.radius-=(coarse>1?.3:1.52)*broad
        }

        // No pass darkens corners on a phone. Shade there is deeper instead.
        if(renderer.toneMapping===T.CustomToneMapping&&!lighting?.post&&renderer.shadowMap.enabled){
          const low=bright*(1-clearDay)
          fill.intensity*=1-.14*low
          sun.intensity*=1+.07*low
        }

        const dawn=grazing*(1-west)
        u.amber.value+=dawn*.37

      }
      // The sun behind a veil is no point any more.
      sun.shadow.radius+=5*milk
      blurred.value=1+9*milk
      if(lighting?.post&&strength>0){
        // A closed sky by day is one of its own.
        const squall=white*Math.min(.67,mist*day*u.deck.value)*(clouds?1-lid:1)
        streetDome(air,sun,fill,squall)
        u.skyTop.value.copy(air.top)
        u.skyMid.value.copy(air.mid)
        u.horizon.value.copy(air.away)
        u.cloudShade.value.copy(air.cloudShade)
        u.cloudLight.value.copy(air.cloudLight)
        const rake=u.raking.value
        const dust=strength*look.open*(1-night)*(.00114+.00087*rake)
        u.air.value=dust+strength*(.00018+.0025*mist+.00042*night)
        u.airTint.value.copy(u.airShade.value.copy(u.horizon.value).lerp(u.skyMid.value,.64)).lerp(u.sunlight.value,.61*rake)
      }
      if(webGPU(renderer)){
        const rake=u.raking.value*(1-clearDay)
        // When the sun passes below the rooftops the west sky still lights the street.
        fill.groundColor.lerp(color(0xffba79),.67*rake)
        fill.color.lerp(color(0x86b4ff),.78*rake)
        // The sky stands in for what the houses in the sun send back, unless the grid brings that. The street lies in their
        // shade and sends up little.
        fill.intensity*=1+(.48-.6*u.bounced.value)*rake
        fill.groundColor.multiplyScalar(1-.5*rake*(1-u.bounced.value))
        sun.intensity*=1+.52*rake
        sun.color.lerp(color(0xffb964),.62*rake)
        // The gold of a low sun belongs to the sun, so that walls, trams and people share it, and the grid carries it into the shade.
        sun.color.multiply(color(0xffffff).setRGB(1+1.01*rake,1+.57*rake,1+.18*rake))
        fill.color.lerp(color(0xb9d8ff),.46*rake)
      }
      sun.intensity*=1-.8*lid
      const lowClear=look.open*grazing*smooth((h+.01)/.1)
      if(webGPU(renderer)){
        // A break in the cloud has two sources of light: a warm shaft
        // through the gap and the much cooler underside around it.
        const gaps=look.fair*(1-look.open)*(1-mist)*smooth((h+.02)/.21)
        sun.color.lerp(color(0xffda98),.58*gaps)
        sun.intensity*=1+.31*gaps
        fill.intensity*=1-.16*gaps
        if(!clouds){
          u.cloudShade.value.lerp(color(0x637b99),.53*gaps)
          u.cloudLight.value.multiplyScalar(1+.57*gaps)
        }
        u.skyMid.value.lerp(color(0x87b6d6),.42*gaps)
        // Morning mist scatters low sunlight, leaving only a soft shadow
        // nearby. Keep the sky above the mist cooler than the horizon.
        const vapour=mist*(1-u.deck.value)*day
        const pearl=vapour*(1-west)*(1-high)
        sun.intensity*=1-.71*vapour
        sun.shadow.radius+=2.6*vapour
        fill.color.lerp(color(0xe6ecf0),.64*vapour)
        u.horizon.value.lerp(color(0xe7e5df),.5*vapour)
        u.sunside.value.lerp(color(0xffdaa1),.83*pearl)
        u.skyMid.value.lerp(color(0x93afc4),.52*vapour)
        // The last light over snow lingers after the direct beam is gone.
        const blue=u.snow.value*(1-grey)*smooth((-h+.025)/.1)*smooth((h+.22)/.1)
        u.skyMid.value.lerp(color(0x426b9e),.7*blue)
        u.horizon.value.lerp(color(0x9caecb),.73*blue)
        fill.groundColor.lerp(color(0xb4cae5),.72*blue)
        // Snow shows the true colour of that light, which is no deeper blue than about three parts to one of red.
        fill.color.lerp(color(0x86a6d4),.88*blue)
        fill.intensity*=1+.39*blue
      }
      // Keep gaps between pools of light. Snow gives more light back to
      // the sky, so keep its existing twilight and night fill.
      fill.intensity*=1-.32*night*strength*(1-white)
      // Wet air scatters the lamps of the city. The air of the light pass does that on High.
      if(u.falling.value>0&&renderer.toneMapping===T.CustomToneMapping&&!lighting?.post)
        for(const {value} of [u.horizon,u.skyMid,u.skyTop,u.cloudShade,u.cloudLight]){
          const l=value.r*.3+value.g*.55+value.b*.15
          value.lerp(color(0xffffff).setRGB(l*1.16,l*1.12,l*1.3),.7*night*u.falling.value)
        }
      // A low cloud ceiling is the light source. Keep a little warm
      // bounce underneath objects, with snow supplying its own fill.
      if(lid>0){
        const shade=lid*mix(1,.24,white)
        fill.groundColor.multiplyScalar(1-.51*shade)
        fill.intensity*=1-.09*shade
        if(clouds){
          closeSky(u,fill,h,1-.785*gloom)
        }else{
          u.horizon.value.multiplyScalar(1+.98*shade)
          u.sunside.value.multiplyScalar(1+.98*shade)
          u.skyMid.value.multiplyScalar(1+.69*shade)
          // White cloud light lifts the zenith without deepening its blue.
          const zenith=u.skyTop.value
          zenith.addScalar((zenith.r*.3+zenith.g*.55+zenith.b*.15)*.49*shade)
          u.cloudLight.value.multiplyScalar(1+.85*shade)
          u.cloudShade.value.multiplyScalar(1+.54*shade)
        }
      }
      // Nearby air takes its colour from the open sky. Only the far shore
      // reaches the much brighter horizon, even when looking into the sun.
      const openAir=smooth((h+.03)/.26)*(1-grey)*(1-mist)
      const visibility=look.open*high*(1-mist)
      u.hazeTint.value.copy(u.horizon.value).lerp(u.skyMid.value,.13+.58*openAir)
      u.hazeTint.value.multiplyScalar(1-.24*openAir)
      fog.color.copy(u.hazeTint.value)
      let density=.00052+.00063*high+.00046*grey+.00548*mist+.00017*night+.00039*amber
      density*=1-.15*daylight-.16*broad
      // In HDR a near-ground layer takes over some of the distance fog.
      // Keep the full single layer for direct output and unsupported GPUs.
      if(lighting?.post)density*=1-strength*(.11+.45*mist)
      // Each successive block loses a little contrast to the light of the sky.
      streetHaze=density+.00145*lowClear+(lighting?.post ? .00112 : .00142)*clear+.00042*openAir*(1-clear)
      // Retain distinct shores across a clear bay. Keep the existing
      // street layer through rain, mist, cloud and a low sun.
      streetHaze=mix(streetHaze,.00043,visibility)
      const wet=hazeUnder(cloud,u.falling.value)
      streetHaze=mix(streetHaze,wet.city,washed)
      // The ground mist pass ends at 2.6 km. On a clear day leave
      // distance scattering to the continuous fog shared by all surfaces.
      if(lighting?.post)u.air.value=mix(u.air.value*(1-(1-CRISP)*visibility),wet.street*(initialLevel.passes===3?1+.3*(1-u.falling.value)*(1-u.snow.value):1),washed)
      streetAir=u.air.value
      if(gloom){
        fill.intensity*=1-.74*gloom
        fill.color.lerp(color(0xb2bfcc),.55*(storm?.gloom??0))
        sun.intensity*=1-.9*gloom
      }
      // What the city threw up at the sky came down on every roof.
      if(gone)fill.intensity*=1-FROM_LAMPS*gone
      if(shone&&aloft){
        // Northern lights are a second sky. They stand in the north, and snow gives them back.
        const more=aloft.glow,snowy=season==='winter'?1:.6
        // The eye gets used to them, and the blue of the night beside them pales.
        fill.color.multiply(color(0xffffff).setRGB(1-.3*shone,1-.1*shone,1-.85*shone))
        fill.color.add(color(0xffffff).copy(more).multiplyScalar(1/Math.max(fill.intensity,.05)))
        fill.groundColor.add(color(0xffffff).copy(more).multiplyScalar(.5*snowy/Math.max(fill.intensity,.05)))
        fill.position.z-=.6*shone
      }
      const indoors=Math.max(below,platform*night)
      // An eye used to the lamps of a room does not close for the day outside. Dim what gets in of that instead.
      const dim=mix(1,metered(light),clearDay*strength*roof)
      sun.intensity*=dim
      fill.intensity*=dim
      // Lamps light a station the same at noon and at midnight. Its walls have
      // their own fixed brightness, so the trains and the exposure must match them.
      u.dusk.value=night*(1-indoors)
      if(below>0){
        sun.intensity*=1-below
        fill.intensity=mix(fill.intensity,ROOM.fill*mix(ROOM.unlit,1,current?.(camera.position.x,camera.position.z)??1),below)
        fill.color.lerp(color(0xfff8ee),below)
        fill.groundColor.lerp(color(0xcfcac2),below)
        fill.position.lerp(UP,below)
      }
      u.shaded.value.copy(fill.color).multiplyScalar(fill.intensity/pi)
      leastGold.value.set(...leastOfWalls(u.sunDir.value.y,u.raking.value))
      u.open.value.copy(u.shaded.value).add(sun.color.clone().multiplyScalar(sun.intensity*Math.max(0,u.sunDir.value.y)/pi))
      panorama?.update()
      // A zero leaves exposure to the direct draw. The eye closes before sunlit ground. Without one, meter the ground itself.
      const develop=mix(mix(mix(1.3-.3*amber,1.12,night),light.film*(lighting?.eye?1:mix(1,metered(light),daylit)),strength),ROOM.develop,indoors)
      film=lighting?.post?develop:0
      // How much further it opens when all the ground ahead is in the shade.
      wider=lighting&&!lighting.eye?(metered(light,0)/metered(light)-1)*u.unaided.value*(1-Math.max(indoors,roof)):0
      // Without the light pass, the shaders of a phone apply the curve themselves.
      exposure=mix(.98+.035*amber+.03*grey+.18*night,1,indoors)*(renderer.toneMapping===T.CustomToneMapping&&!lighting?.post?develop:1)
    }
    straight.value=1-(lighting?.tunnel??0)
    const open=1+wider*(1-(lighting?.sunlit??1))
    // From above there is no shade to look into, only sunlit roofs.
    const iris=mix(1,over?.iris??1,u.sunBright.value*(1-u.night.value))*(over?.dim??1)
    // A thinner place in the clouds passes, and the street brightens with the sky.
    let taken=open*iris*(clouds?mix(1,passThin(u,camera.position,u.cloudPhase.value,cloudSeconds),u.lid.value*(1-Math.max(below,roof))):1)
    // An eye that has only the snow and the sky opens slowly, as far as it can.
    taken*=1+(WIDE_OPEN-1)*(hush?.eyes??0)
    u.film.value=film*taken
    renderer.toneMappingExposure=exposure*(lighting?.post?1:taken)
    // Above the rooftops only part of the sightline crosses the dense
    // street layer. Mist fills the whole view. The camera can climb while
    // the clock and the cached colour of the sky stay still.
    const above=Math.max(0,camera.position.y-35)
    snowCaps.value=u.snow.value*(over?.above??0)
    const sight=over?.sight??1
    // A snowstorm brings its own white air.
    const snows=SNOWFALL*Math.max(0,u.deck.value-u.falling.value)*u.snow.value*(1-blizzard.hard.value)*(1-Math.max(below,roof))
    fog.density=u.haze.value=(streetHaze+snows)*mix(110/(110+above),1,u.mist.value)/sight
    u.air.value=streetAir/sight
    u.shutter.value=mix(1,over?.shutter??1,u.night.value)
    u.heavens.value=hour*Math.PI/12
    u.arcs.value=over?.arcs??0
    u.calm.value=over?.calm??0
    u.lofty.value=over?T.MathUtils.smoothstep(above,100,1000):0
    u.wind.value=wind
    // At night the moon takes the place of the sun.
    const d=initialLevel.detail===2&&u.sunDir.value.y<-.15&&u.moonlight.value?u.moon.value:u.sunDir.value
    const aim=sun.target.position
    aim.copy(camera.position).addScaledVector(forward,27)
    aim.y=clamp(camera.position.y-2,1.7,32)
    if(u.high.value>0){
      // Update the direction between whole-second palette samples.
      sunPosition(hour,season,u.sunDir.value,date)
    }
    dying(d.y,wind)
    if(renderer.shadowMap.enabled){
      // Match the orthographic light camera's lookAt basis. Quantising
      // world X/Z instead changes the depth-map sample phase while driving.
      const {camera:box,mapSize}=sun.shadow
      const dx=(box.right-box.left)/mapSize.x,dy=(box.top-box.bottom)/mapSize.y
      // The directional light stops at a shallow angle below the disc.
      // Use its real axis even when the visible sun is below the horizon.
      lightDir.set(d.x,Math.max(d.y,.09),d.z).normalize()
      steadyAim(aim,lightDir,box.up,dx,dy)
    }
    sun.position.copy(aim).addScaledVector(d,160)
    if(d.y<.09)sun.position.y=aim.y+14.4
    own.sun=sun.intensity
    own.fill=fill.intensity
    return u.night.value
  }
  return {u,update,rests,sky,clouds,water,swells,lift,clearSea,mirrorClip,land,sun,fill,own,reflect,sharpen,/** The sky as light, where WebGPU draws one. */around:panorama?.picture}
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
