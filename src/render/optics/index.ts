import * as T from 'three'
import {initialLevel,ultraShare} from '../levels.js'
import {filmOf,loadFilm} from '../film.js'
import type {Display} from '../gpu/display.js'
import {depthOf,lightMap,look,metresOf,numberPicture,Pass,passPicture,pick,pictureNode,place,scenePicture} from '../gpu/passes.js'
import type {Node} from 'three/webgpu'
import {pair} from '../gpu/nodes.js'
import {Fn,abs,clamp,dot,fwidth,screenUV,step,vec2,vec3,vec4} from 'three/tsl'
import {housed,localLights,type LightCity,type LightTime} from './lamps.js'
import {SEA,type Season,type Sky} from '../weather.js'
import {createCasters,createDistantSun,type CasterCity} from './distance.js'
import {cinemaUniforms,createCinema,type CinemaFrame,type CinemaUniforms} from './cinema.js'
import {createBodies,type Street} from './bodies.js'
import {createBounce} from './bounce.js'
import {createCells} from './cells.js'
import {createLampShade} from './lamp-shade.js'
import {createThrown,type Hung} from './thrown.js'
import {createCover} from './cover.js'
import {createMist} from './mist.js'
import {createHistory} from './history.js'
import {createLater} from './later.js'
import {createLimbs} from './limbs.js'
import {createExposure} from './exposure.js'
import {NOON,exposure as metered,photo} from './photographer.js'
import {createLast} from '../rainlight/trace.js'
import {createWalk} from '../rainlight/walk.js'
import type {Over} from '../showers.js'
import {createLaying} from '../rain/spray.js'
import {createPanes} from '../rain/panes.js'
import {rainfall} from '../wetness.js'
import {createSpace,farthestOf} from './space.js'
import {createSmoke} from './smoke.js'
import {frost,rime} from '../frost.js'
import {createSteps,opticsUniforms,stepSizes} from './steps.js'

/** Taps and sizes for each of the three grades of light. `drawn` is the share of the points of the screen, along each side,
 * at which the city is drawn. The rest comes from the pictures before. */
const GRADES=[
  {drawn:1,scale:3,taps:5,steps:8,windows:false,far:0,gather:14,reach:5.2,near:Infinity,smear:6},
  {drawn:1,scale:2.5,taps:6,steps:9,windows:true,far:0,gather:14,reach:5.2,near:4,smear:6},
  {drawn:ultraShare,scale:1.6,taps:12,steps:24,windows:true,far:16,gather:20,reach:9,near:2,smear:16}] as const

/** How much further the film of Ultra opens below a closed sky, and the eye in the street below it once more. The sky is the brightest thing in the
 * picture and close to white, and so are white walls, as in a photograph of a bright grey day. */
const GREY_DAY=.4,SOFT=.2
/** The same for a dry grey day over bare ground, times that. A camera then exposes for the street, so asphalt is a middle grey and not black. */
const DRY=1.25
/** How far a clear day opens the shade. On open ground the sun gives as much more light than the sky as outside, but a camera also develops the shade of a
 * street brighter than its film alone would. In photographs asphalt in the sun is three times as bright as beside it in the shade, and here it was six. */
const SHADE=2

/** Can this browser draw in light brighter than white? */
function drawsLight(display:Display){
  if(display.api==='WebGPU')return true
  const {gl}=display.backend as unknown as {gl:WebGL2RenderingContext}
  const samples:unknown=gl.getExtension('EXT_color_buffer_float')&&gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)
  return samples instanceof Int32Array&&samples.includes(4)
}

// The stage owns the lights, reflection camera, exposure and drawing buffer.
// Only the main camera goes through this chain.
export function createOptics(display:Display,scene:T.Scene,camera:T.PerspectiveCamera,sky:Sky,city?:LightCity&CasterCity&Street,
  roofs?:{shelters:T.Object3D;rooms:(eye:T.Vector3)=>readonly T.Object3D[];/** The windows of the houses around. */panes?:()=>Iterable<Hung>;/** Called once the lamps around the eye are known. */lit?:()=>void}){
  const size=new T.Vector2(),supported=drawsLight(display)
  const hdr=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,display.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  hdr.texture.userData.marks=1
  hdr.texture.name='City'
  // Metres to the surface. Depth has four samples and no filter, and dozens of taps read it.
  const range=numberPicture({type:T.FloatType,format:T.RedFormat})
  const disc=passPicture(),raw=passPicture(),lighting=passPicture(),bright=passPicture(),wide=passPicture(),glow=passPicture()
  const near=passPicture(),indirect=passPicture(),spread=passPicture(),halo=passPicture(),lit=passPicture(),hanging=passPicture()
  lit.texture.name='Light on the city'
  // At half precision metres draw rings on the walls, and light at full precision takes twice the time to read.
  const small=numberPicture({}),smallRange=numberPicture({type:T.FloatType,format:T.RedFormat})
  // Rain and snow, on their own at the size of the screen.
  const drops=passPicture(),clouds=passPicture()
  const targets=[drops,clouds,hanging,hdr,disc,range,raw,lighting,bright,wide,glow,near,indirect,spread,halo,lit,small,smallRange]
  // The sun map appears with the first lit shader. Until then nothing is read of this one.
  const noSun=lightMap(display).depthTexture
  const space=createSpace(hdr.texture,range.texture),metres=pair()
  const rivers=initialLevel.passes===3&&display.api==='WebGPU'?createPanes():undefined
  const glass:CinemaUniforms={...cinemaUniforms(),rivers},u=opticsUniforms(),sizes=stepSizes()
  const blurred={wide:pair(1,1),glow:pair(1,1),spread:pair(1,1),halo:pair(1,1)}
  const cinema=createCinema(sky,glass)
  const limbs=initialLevel.passes===3&&display.api==='WebGPU'?createLimbs():undefined
  const history=display.api==='WebGPU'?createHistory(hdr.texture,space,glass,{depth:depthOf(hdr),metres,reversed:!!display.reversedDepthBuffer,movers:limbs}):undefined
  let exposure:ReturnType<typeof createExposure>|undefined
  const kept=history&&!initialLevel.compact?createLast(space,camera):undefined
  const casters=createCasters(display,city),distance=createDistantSun(display,sky,city,casters),sun=pictureNode(noSun)
  sun.mergeable=false
  const far=pictureNode(distance.depth)
  // The grids only load texels. A node that some pass compares with asks for another sampler, also in shaders built before.
  const loaded={sun:pictureNode(noSun),distantSun:pictureNode(distance.depth)}
  loaded.sun.mergeable=loaded.distantSun.mergeable=false
  const cover=roofs&&createCover(display,casters,roofs.shelters,roofs.rooms)
  // Only WebGPU can fill a grid of air. The fallback keeps the beams of the shade pass.
  const mist=sky.clouds?createMist(display,space,sky.u,u,sky.clouds,loaded,cover):undefined
  const bounce=display.api==='WebGPU'?createBounce(display,sky,city,casters,{...loaded,distant:distance.matrix,picture:pictureNode(hdr.texture),lit:pictureNode(lit.texture),range:pictureNode(range.texture),
    seat:(at,z)=>u.world.mul(vec4(space.ray(at).mul(z),1)).xyz}):undefined
  // The lamp pass needs the raw foliage mask. History stores depth in the same channel.
  const lampSpace={...space,image:pictureNode(hdr.texture)}
  const rest=(ahead:Node<'float'>)=>space.rangeAt(vec2(screenUV.x,screenUV.y.oneMinus())).sub(ahead),clear=(ahead:Node<'float'>)=>clamp(rest(ahead).mul(4),0,1)
  // A display leans, so the points beside this one lie a little nearer or farther.
  const around=(ahead:Node<'float'>,all:boolean)=>{
    const give=fwidth(ahead).mul(3).add(.003).toVar(),found=[[0,0],[-1,0],[1,0],[0,-1],[0,1]].map(([x,y])=>{
      const beyond=space.rangeAt(vec2(screenUV.x,screenUV.y.oneMinus()).add(vec2(x,y).div(space.size))).sub(ahead)
      return step(give.negate(),all?abs(beyond).negate():beyond)
    })
    return all?found.reduce((a,b)=>a.mul(b)):found.reduce((a,b)=>a.add(b)).div(found.length)
  }
  const above=initialLevel.passes===3&&!!history
  const lights=localLights(display,camera,city,{space:lampSpace,spill:u.spill,high:sky.u.high,film:sky.u.film,skyFill:u.skyFill,haze:sky.u.haze,water:{level:SEA,open:sky.land.open,u:sky.u,space,swells:sky.swells},car:glass,over:above?clear:undefined})
  const bodies=createBodies(city,display.lamps),cells=bounce&&city&&initialLevel.passes===3?createCells(display,space,u,bounce,city,glass):undefined
  const walk=cells?createWalk(display,scene):undefined
  const thrown=cells&&roofs?.panes?createThrown(display,space,sky.u,u,glass,roofs.panes):undefined
  const lampShade=cells&&bounce&&display.lamps?createLampShade(display,space,sky.u,u,glass,bounce,casters,display.lamps,pictureNode(hdr.texture),
    ()=>city?[city.layers.objects,city.layers.trees]:[],housed(city)):undefined
  const smoke=sky.clouds&&!initialLevel.compact&&initialLevel.detail===2?createSmoke(space,sky.u,u,sky.clouds,sky.land.water,display.lamps?.far):undefined
  const steps=createSteps(space,sky.u,u,glass,sizes,mist?.through,{disc:disc.texture,raw:raw.texture,lighting:lighting.texture,near:near.texture,indirect:indirect.texture,
    bright:bright.texture,wide:wide.texture,glow:glow.texture,spread:spread.texture,halo:halo.texture,spill:lights.map.texture,small:small.texture,smallRange:smallRange.texture,over:drops.texture,smoke:hanging.texture,marks:hdr.texture,
    farthest:above?farthestOf(depthOf(hdr),metres,space.size):undefined,sun,distantSun:far,sunDepth:loaded.sun},sky.u.grains.value,bounce,sky.clouds,display.api==='WebGPU',bodies,cells)
  const over:Over|undefined=history&&!initialLevel.compact?{scene:new T.Scene(),clear,rest,eyeAt:space.eyeAt,normalAt:space.normalUnder,picture:uv=>look(space.image,uv).rgb,veil:new T.Scene()}:undefined,laying=over&&createLaying(clouds.texture,space.rangeAt)
  if(over&&laying)over.scene.add(laying.mesh)
  // By day the eye opens for the cab, and the light pass knows by how much. Several places together even out its grain, which turns from picture to picture.
  const gain=Fn(()=>{
    const plain=pictureNode(hdr.texture),shone=pictureNode(lit.texture),sum=vec2(1e-4).toVar(),at=vec2(screenUV.x,screenUV.y.oneMinus()).toVar()
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const q=at.add(vec2(x,y).mul(5).div(space.size)).toVar()
      sum.addAssign(vec2(dot(pick(shone,q,space.size).rgb,vec3(1)),dot(pick(plain,q,space.size).rgb,vec3(1))))
    }
    return sum.x.div(sum.y).clamp(.3,3)
  })()
  const later=above&&over?createLater(over.scene,around,gain):undefined
  if(lights.dust)(above&&over?over.scene:scene).add(lights.dust)
  /** Draws them, if any fall. */
  function rain(){
    const hangs=!!over?.veil.children.some(cloud=>cloud.visible)
    if(laying)laying.mesh.visible=hangs
    const falls=over?.scene.children.some(drop=>drop.visible)
    u.over.value=falls?1:0
    if(!over||!falls)return
    const alpha=display.getClearAlpha()
    display.getClearColor(plain)
    display.setClearColor(0,0)
    try{
      if(hangs){
        display.setRenderTarget(clouds)
        display.render(over.veil,camera)
      }
      display.setRenderTarget(drops)
      display.render(over.scene,camera)
    }
    finally{display.setClearColor(plain,alpha)}
  }
  const plain=new T.Color()
  const visibility=new Pass('Visible sun',steps.visibility,T.NormalBlending)
  visibility.material.transparent=true
  const measure=new Pass('Metres',vec4(metres.x.div(pick(depthOf(hdr),place,space.size).r.add(metres.y)),0,0,1))
  const shrink=new Pass('Picture, small',steps.shrink),shrinkRange=new Pass('Metres, small',steps.shrinkRange),denoise=new Pass('Shade, settled',steps.smooth)
  const blur={wide:new Pass('Glow 1',steps.blur('bright',1,blurred.wide)),glow:new Pass('Glow 2',steps.blur('wide',1.35,blurred.glow)),
    spread:new Pass('Halo 1',steps.blur('glow',1.5,blurred.spread)),halo:new Pass('Halo 2',steps.blur('spread',1.5,blurred.halo))}
  // Most people stay at one grade, so the others are made when first asked for.
  const graded=new Map<number,{/** Does `surround` have the contact shade? */surrounded:boolean;field:Pass;gather:Pass;settle:Pass;light?:Pass;highlight:Pass;finish:Pass;/** `light`, or else `finish`, with smoke over the sea and a halo in air full of ice. */icy?:Pass}>()
  function grade(tier:number){
    let own=graded.get(tier)
    if(!own){
      const g=GRADES[tier-1],fieldBeams=!(mist&&tier>=2),apart=tier===3&&!!history,near=apart&&!!bounce
      graded.set(tier,own={surrounded:near,field:new Pass('Shade and beams',steps.field(near?0:g.taps,fieldBeams?g.steps:0,g.windows,g.far,apart)),
        gather:new Pass('Bounce',near?steps.surround(g.reach):steps.gather(g.gather,g.reach)),settle:new Pass('Bounce, settled',steps.settle(near)),highlight:new Pass('Bright spots',steps.extract(apart)),
        light:apart?new Pass('Light',steps.composite(g.smear,fieldBeams,true,'light',near)):undefined,
        finish:new Pass('Film',steps.composite(g.smear,fieldBeams,tier===3,apart?'lens':'whole')),
        icy:smoke&&tier>=2?new Pass(apart?'Light in frost':'Film in frost',steps.composite(g.smear,fieldBeams,tier===3,apart?'light':'whole',near,true)):undefined})
    }
    return own
  }
  let tier=0,sunSeen=false,shadeSeen=false,smokeSeen=false
  /** The size of the screen for which the pictures were made. */
  const made=new T.Vector2()

  function resize(){
    if(!tier)return
    display.getDrawingBufferSize(size)
    made.copy(size)
    // The city and the light on it are drawn at `w` by `h`, the lens and its glow at the size of the screen.
    const {scale,near:q,drawn}=GRADES[tier-1],share=history?drawn:1,far=tier>=2?24:Infinity
    const w=Math.max(1,Math.round(size.x*share)),h=Math.max(1,Math.round(size.y*share))
    const fit=(target:T.RenderTarget,by:number)=>target.setSize(Math.max(1,Math.ceil(w/by)),Math.max(1,Math.ceil(h/by)))
    space.size.value.set(w,h)
    hdr.setSize(w,h)
    range.setSize(w,h)
    if(tier===3&&history)limbs?.resize(w,h)
    else limbs?.dispose()
    if(tier===3&&over){
      drops.setSize(size.x,size.y)
      clouds.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      laying?.size.value.set(clouds.width,clouds.height)
    }else{
      drops.dispose()
      clouds.dispose()
    }
    if(tier>=2)history?.resize(size.x,size.y,tier===3?{x:w,y:h}:undefined)
    else history?.release()
    for(const [target,by] of [[lighting,scale],[raw,scale],[bright,4*share],[wide,8*share],[glow,8*share],[near,q],[indirect,q],[hanging,smoke&&tier>=2?2:Infinity],[small,tier>=2?4:Infinity],[smallRange,tier>=2?4:Infinity],[spread,far*share],[halo,far*share],
      [lit,tier===3&&history?1:Infinity]] as const)fit(target,by)
    const note=(out:{value:T.Vector2},from:T.RenderTarget)=>out.value.set(from.width,from.height)
    note(sizes.lighting,lighting)
    note(sizes.near,near)
    note(sizes.small,small)
    note(sizes.smoke,hanging)
    note(blurred.wide,bright)
    note(blurred.glow,wide)
    note(blurred.spread,glow)
    note(blurred.halo,spread)
  }

  /** Draw every kept map anew in the next frame. */
  function again(){
    glass.sunLens.value.z=0
    history?.reset()
    kept?.reset()
    distance.again()
    cover?.again()
    bounce?.again()
  }
  /** Some take several pictures. */
  const whole=()=>!bounce?.waiting()&&!(tier===3&&cells?.gathering.waits)
  // The targets come back at the next use. Three keeps them until told otherwise.
  function release(){
    if(!tier)return
    tier=0
    glass.sunLens.value.z=0
    for(const target of targets)target.dispose()
    history?.release()
    limbs?.dispose()
    walk?.release()
    distance.release()
    lights.release()
    lampShade?.release()
  }

  // Use the same target as the next frame. A different format or sample
  // count can trigger a second round of pipeline compilation on Metal.
  const scissor=new T.Vector4()
  function warmStreet(quality:number){
    const target=display.getRenderTarget(),{shadowMap}=display,{autoUpdate,needsUpdate}=shadowMap
    const to=supported&&quality>=1&&tier&&!target?hdr:target,test=display.getScissorTest()
    display.getScissor(scissor)
    try{
      shadowMap.autoUpdate=shadowMap.needsUpdate=false
      display.setRenderTarget(to)
      if(to){
        to.scissor.set(0,0,1,1)
        to.scissorTest=true
      }else{
        display.setScissor(0,0,1,1)
        display.setScissorTest(true)
      }
      display.render(scene,camera)
    }finally{
      if(to){
        to.scissor.set(0,0,to.width,to.height)
        to.scissorTest=false
      }else{
        display.setScissor(scissor)
        display.setScissorTest(test)
      }
      display.setRenderTarget(target)
      Object.assign(shadowMap,{autoUpdate,needsUpdate})
    }
  }

  /** How far the eye is out of the saloon. It takes a moment to go through the door. */
  let street=1,then=0,clock=0
  function render(ctx:LightTime&CinemaFrame&{season?:Season},quality=2,smear=false){
    sky.clouds?.update(camera.position,1-(ctx.below??0),supported&&quality>=1)
    if(!supported||quality<1||display.getRenderTarget()){
      if(quality<1)release()
      display.render(scene,camera)
      return
    }
    const next=quality>=3?3:quality>=2?2:1
    display.getDrawingBufferSize(size)
    if(tier!==next||!size.equals(made)){
      tier=next
      hdr.texture.userData.marks=tier===3&&history?2:1
      resize()
    }
    // A clear noon gets the film of a camera: the shade falls, and sunlit paving, a fair face, white cloth and a cloud lie as far apart as in a photograph.
    // The evening keeps the plain film, which holds its colours, and so does the saloon, whose pale walls are near and would burn out.
    // A dry grey day gets a softer one, for open asphalt, walls and lawns.
    // Rain and snow have a harder one, as wet stone and white ground bring contrast of their own.
    // The traced light takes a second to settle after a jump. What the eye makes of the light does not wait for it, or the shade would brighten before one's eyes.
    const full=cells&&tier===3?1:0,known=full&&cells?cells.share.value:0,{bounced,daylit,lid,noon,sunDir}=sky.u,now=performance.now()
    street+=((ctx.cabin&&!ctx.cabin.front&&!ctx.cabin.outside?0:1)-street)*(1-Math.exp((then-now)/200))
    then=now
    noon.value=street*T.MathUtils.smoothstep(sunDir.value.y,.215,.485)
    const closed=sky.clouds?street*lid.value:0,dull=known*bounced.value*noon.value*(1-lid.value),clear=known*daylit.value*noon.value
    const dry=known*closed*T.MathUtils.smoothstep(sunDir.value.y,.1,.3)*(1-sky.u.rain.value)*(1-sky.u.falling.value)*(1-sky.u.snow.value),wet=known*closed-dry
    sky.u.traced.value=known
    const shot=photo.value=clear*(1-sky.u.rain.value)*(1-sky.u.falling.value)*(1-sky.u.snow.value)
    loadFilm(filmOf(1.55-.05*dull+.15*clear+.12*wet-.1*dry+NOON.contrast*shot,.27+.15*dull-.18*clear-.08*wet-.1*dry+NOON.meet*shot,.3*(clear+dry)+NOON.bend*shot,.015*dry+NOON.toe*shot,full*(1-sky.u.night.value)))
    if(!ctx.exposed)exposure?.release()
    try{
      kept?.check()
      const reach=distance.update(camera,quality>=2&&sky.u.film.value>0&&sky.sun.shadow.intensity>0,quality>=3?4096:2048,ctx.hours)
      lights.light(ctx)
      roofs?.lit?.()
      const {shadow}=sky.sun,depth=shadow.map?.depthTexture
      const active=display.shadowMap.enabled&&shadow.intensity>0&&depth?.compareFunction!=null
      sun.value=loaded.sun.value=active?depth:noSun
      // Balanced takes the far grid only.
      bounce?.update(camera,1-(ctx.below??0),quality>=2&&sky.u.film.value>0,!!cells&&tier===3,ctx.over?.lifted)
      display.setRenderTarget(hdr)
      space.pixel.value.set(1/hdr.width,1/hdr.height)
      const p=camera.projectionMatrix.elements,world=camera.matrixWorld.elements,film=sky.u.film.value>0,rebuilt=tier===3?history:undefined
      rebuilt?.shake(camera,hdr.width,hdr.height)
      if(rebuilt)later?.before(scene,camera)
      u.turn.value=(u.turn.value+.618034)%1
      try{
        if(rebuilt&&walk){
          walk.draw(camera,hdr.width,hdr.height)
          display.setRenderTarget(hdr)
        }
        display.render(scene,camera)
        walk?.done()
        if(rebuilt)limbs?.draw(display,scene,camera)
      }finally{
        space.frustum.value.set(1/p[0],1/p[5],p[8],p[9])
        rebuilt?.straight(camera)
        if(rebuilt)later?.after()
      }
      space.outside.value=camera.far*.99
      metresOf(camera,metres.value)
      u.world.value.copy(camera.matrixWorld)
      u.vertical.value.set(world[1],world[5],world[9])
      u.height.value=world[13]
      const sunEye=u.sunEye.value.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
      const fade=T.MathUtils.smoothstep(-sunEye.z,.12,.58)
      u.sunny.value=active&&sky.u.sunBright.value>.02?1:0
      // Snow and air full of ice are as bright as the sky, so an eye that looks towards the low sun closes further. Such air is dry and holds hardly any haze.
      const ice=frost.value*sky.u.sunBright.value*fade
      u.exposure.value=display.toneMappingExposure*(1-.4*ice)*(1+GREY_DAY*closed)*(1+(DRY-1)*dry)
      u.soft.value=1+SOFT*closed
      u.lift.value=1+(SHADE-1)*full*street*Math.min(1,3.2*daylit.value)*(1-sky.u.snow.value)*(1-sky.u.falling.value)
      // Sunlit walls and paving get some of it too. The eye closes by as much, so that they stay as they were.
      u.exposure.value*=1-(.08+.06*noon.value)*(u.lift.value-1)
      metered.value=u.exposure.value*(sky.u.film.value||1)
      u.alike.value=closed*sky.u.snow.value
      // No map of the sun knows the walls inside a station. The windows of the street threw their patches on its plaster, and beams went through its roof.
      const hall=ctx.inHall??0
      u.scattering.value=active?(1-hall)*fade*sky.u.sunBright.value*(1-sky.u.mist.value*.75)*(1+.56*sky.u.lowSun.value)*(1-.6*frost.value):0
      u.sunClip.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
      u.sunRing.value=shadow.radius
      u.distant.value=active?reach:0
      if(u.distant.value){
        u.distantTexel.value=1/(quality>=3?4096:2048)
        u.towardsSun.value=(display.reversedDepthBuffer?1:-1)*(ctx.hours?.0003:.0004)
        u.distantEnd.value=ctx.hours?3200:900
        u.distantClip.value.multiplyMatrices(distance.matrix,camera.matrixWorld)
      }
      u.beam.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity)
      u.skyFill.value.copy(sky.fill.color).multiplyScalar(sky.fill.intensity)
      u.groundFill.value.copy(sky.fill.groundColor).multiplyScalar(sky.fill.intensity)
      u.fillEye.value.copy(sky.fill.position).transformDirection(camera.matrixWorldInverse)
      // The lamp pass reads the car's frame.
      const continuous=cinema.update(ctx,camera,film,smear)
      rivers?.update(display,ctx.time,tier===3&&film&&ctx.cabin&&!ctx.cabin.front&&!ctx.cabin.outside?rainfall(ctx):0,glass.pace.value)
      if(tier===3)bodies.update(camera,ctx.cars,ctx.road,ctx.tram)
      for(const [{value:{elements:e}},{value}] of [[u.sunClip,u.sunMetre],[u.distantClip,u.distantMetre]] as const)
        value.set(Math.hypot(e[0],e[4],e[8]),Math.hypot(e[1],e[5],e[9]),Math.hypot(e[2],e[6],e[10])*(display.reversedDepthBuffer?1:-1))
      u.misty.value=mist&&quality>=2&&(ctx.below??0)<.5&&mist.update(camera)?1:0
      thrown?.update(camera.position,Math.min(1,Math.abs(ctx.time-clock)),tier===3&&film&&!!u.sunny.value&&(ctx.below??0)<.5&&hall<.5)
      lampShade?.update(camera.position,lights.posts,Math.min(1,Math.abs(ctx.time-clock)),ctx,tier===3&&film&&(ctx.below??0)<.5)
      clock=ctx.time
      measure.draw(display,range)
      // Once in the first picture too, or its shader would be built in the middle of a ride, as the sun comes into view.
      if(glass.sunLens.value.z>0||!sunSeen){
        sunSeen=true
        const {autoClear}=display
        display.autoClear=false
        try{visibility.draw(display,disc)}
        finally{display.autoClear=autoClear}
      }
      const own=grade(tier)
      // Once in the first picture of a winter too, like the sun.
      const icy=own.icy&&rime.value>.004?own.icy:undefined,first=own.icy&&!icy&&!smokeSeen&&ctx.season==='winter'?own.icy:undefined
      const shade=()=>{
        if(icy||first){
          smokeSeen=true
          smoke?.draw(display,hanging)
        }
        lights.draw(ctx,hdr.width,hdr.height)
        if(film||own.light){
          shrink.draw(display,small)
          shrinkRange.draw(display,smallRange)
        }
        // On Ultra it only has shade from the sun. Once in the first picture too, like the sun above.
        if(!own.surrounded||u.sunny.value||!shadeSeen){
          shadeSeen=true
          own.field.draw(display,raw)
          denoise.draw(display,lighting)
        }
        if(film){
          if(own.surrounded)cells?.update(camera.position,(1-(ctx.below??0))*sky.u.bounced.value)
          own.gather.draw(display,near)
          own.settle.draw(display,indirect)
        }
      }
      if(own.light&&history){
        space.image.value=hdr.texture
        // Mirrors take the city as the views around the eye have it, before lamps light the air. With that light a puddle was paler than the wet
        // stones beside it, and each wire in it a black bar.
        kept?.draw(display)
        // First all the light on the picture as it was drawn, so that its patterns settle over time with everything else.
        shade()
        first?.draw(display,lit)
        ;(icy??own.light).draw(display,lit)
        thrown?.draw(lit)
        lampShade?.draw(lit)
        // Here the picture is whole: `history.picture` has the lit city at the size of the screen, before glow and lens, with
        // the metres in its fourth channel, below zero but for signs. Its matrix is that of `camera`.
        history.gather(display,continuous,lit.texture,made)
        if(ctx.exposed)(exposure??=createExposure()).draw(display,space.image,ctx.exposed,u.exposure.value*(sky.u.film.value||1))
        // From here on the points are those of the screen, and the lens looks straight ahead.
        space.frustum.value.set(1/p[0],1/p[5],p[8],p[9])
        space.pixel.value.set(1/made.x,1/made.y)
        rain()
      }else{
        // Keep rails, wires and window edges stable through the windscreen.
        // The history pass rejects the desk in the nearest 1.2 metres.
        if(initialLevel.compact&&tier===2&&ctx.cabin?.front)history?.reset()
        else if(tier>=2&&history){
          if(exposure)space.image.value=hdr.texture
          history.draw(display,continuous)
          if(ctx.exposed)(exposure??=createExposure()).draw(display,space.image,ctx.exposed,u.exposure.value*(sky.u.film.value||1))
        }
        shade()
      }
      own.highlight.draw(display,bright)
      blur.wide.draw(display,wide)
      blur.glow.draw(display,glow)
      if(film){
        blur.spread.draw(display,spread)
        blur.halo.draw(display,halo)
      }
      if(!own.light)first?.finish(display)
      ;(own.light?own.finish:icy??own.finish).finish(display)
    }finally{
      display.setRenderTarget(null)
    }
  }

  const shown=new Map<number,{highlight:Pass;finish:Pass}>()
  /** Puts a lit picture that was made elsewhere through the lens and the film of the last one, with the metres in its fourth part. */
  function develop(picture:T.Texture){
    if(!tier)return
    const film=sky.u.film.value>0,p=camera.projectionMatrix.elements,g=GRADES[tier-1],own=grade(tier)
    let lens=shown.get(tier)
    if(!lens)shown.set(tier,lens=own.light?own:{highlight:new Pass('Bright spots of a photograph',steps.extract(true)),finish:new Pass('Film of a photograph',steps.composite(g.smear,false,false,'lens'))})
    space.image.value=picture
    space.frustum.value.set(1/p[0],1/p[5],p[8],p[9])
    space.pixel.value.set(1/made.x,1/made.y)
    u.over.value=0
    try{
      lens.highlight.draw(display,bright)
      blur.wide.draw(display,wide)
      blur.glow.draw(display,glow)
      if(film){
        blur.spread.draw(display,spread)
        blur.halo.draw(display,halo)
      }
      lens.finish.finish(display)
    }finally{display.setRenderTarget(null)}
  }

  function dispose(){
    for(const {highlight,finish} of shown.values()){highlight.dispose();finish.dispose()}
    lights.dispose()
    history?.dispose()
    limbs?.dispose()
    exposure?.dispose()
    kept?.dispose()
    walk?.dispose()
    distance.dispose()
    casters.dispose()
    mist?.dispose()
    bounce?.dispose()
    cells?.dispose()
    thrown?.dispose()
    lampShade?.dispose()
    cover?.dispose()
    const passes=[laying,smoke,visibility,measure,shrink,shrinkRange,denoise,...Object.values(blur),...[...graded.values()].flatMap(({surrounded:_,...own})=>Object.values(own))]
    rivers?.dispose()
    for(const resource of [...targets,...passes])resource?.dispose()
  }
  return {supported,/** What the city is drawn into. */city:hdr,get wiper(){return cinema.wiper},dots:lights.dots,casters,cover,over,thrown,render,develop,warmStreet,resize,again,whole,release,dispose}
}
