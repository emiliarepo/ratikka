import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,type Material,type MeshLambertMaterial,type MeshStandardMaterial,type Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,cameraViewMatrix,clamp,dFdx,dFdy,distance,dot,exp,float,floor,fract,fwidth,length,max,min,mix,mod,normalView,normalize,positionLocal,pow,property,
  normalWorldGeometry,select,smoothstep,step,texture,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress,painted} from '../../render/dress.js'
import type {Light} from '../../render/gpu/lit.js'
import {among,steady} from '../../render/gpu/nodes.js'
import {SNOW,scanEdition,scanned} from '../../render/materials.js'
import {SUNKEN,hollowAt} from '../../render/hollows.js'
import {ruts} from '../../render/ruts.js'
import {groundTint} from '../ground/colours.js'
import {carriageway} from '../ground/road.js'
import {snowFill,streetSnow} from '../../render/street-snow.js'
import {initialLevel} from '../../render/levels.js'
import {SOAKS,deepened,rainedOn} from '../../render/soak.js'
import {addLamplight} from '../../render/lamplight.js'
import {streetFill} from '../../render/street-sky.js'
import {begins,damped,shines} from '../../render/water/onset.js'
import {grainLight,mirrored,slopeOf,soaked,wetPaving} from '../../render/rainlight/shaders.js'
import {skyUniforms,type SkyUniforms} from '../../render/weather.js'

/** Light from open water reaches the outer soffit first. The girders
 * screen the centre of the deck. Use the sky of this hour even in shade. */
export function underDeck(material:MeshStandardMaterial,u:DeckUniforms){
  const returnLight=mix(u.horizon,u.skyMid,.34).mul(uv().y)
  return dress(material,{emissiveNode:painted.mul(returnLight)})
}

type F=Node<'float'>
type V2=Node<'vec2'>
export type Finish='SECONDARY'|'PITKA'|'PAVERS'|'GRAIN'
export type DeckUniforms=SkyUniforms&{grains:{value:Texture}}

// Standalone bridge studies have no sky kit. CityView can supply weather.u
// to use the exact same noise field and lighting as the banks.
export function studyWeather(){
  const data=new Uint8Array(256*256*4)
  let seed=672036
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    data[i]=seed>>>24
  }
  const map=new DataTexture(data,256,256)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  const u=skyUniforms()
  u.skyMid.value.setHex(0x9eabb2)
  u.skyTop.value.setHex(0x527ca6)
  u.sunDir.value.set(.45,.75,.48)
  u.sunlight.value.setHex(0xfff4de)
  u.sunBright.value=.8
  return {...u,grains:{value:map}}
}

const one=float(1),hold=(name:string)=>property('float',name)
// What the paint tells the light, as in the ground shader.
const look={moisture:hold('deckMoisture'),patina:hold('deckPatina'),near:hold('deckNear'),soaked:hold('deckSoaked'),/** What the first drops leave of the light of the paving, and how far the film on it has closed. */damp:hold('deckDamp'),closes:hold('deckCloses'),tone:hold('deckTone'),
  recess:hold('deckRecess'),speck:hold('deckSpeck'),scatter:hold('deckScatter'),grain:hold('deckGrain'),
  snow:hold('deckSnow'),ice:hold('deckIce'),drift:hold('deckDrift'),
  /** Whether this is a carriageway that one function paints here and on the ground, and how smooth tar makes it. */
  driven:hold('deckDriven'),tar:hold('deckTar'),/** How far rain closes over its stones. */closed:hold('deckClosed'),lean:property('vec2','deckLean')}

function stoneJoint(p:V2,pixel:V2,size:V2,width:F){
  const q=p.div(size).toVar(),footprint=pixel.div(size).toVar()
  q.x.addAssign(mod(floor(q.y),2).mul(.5))
  const edge=min(fract(q),fract(q).oneMinus()).mul(size)
  const joint=vec2(1).sub(smoothstep(vec2(width.mul(.42)),max(vec2(width),size.mul(footprint)),edge)).toVar()
  return max(joint.x,joint.y).mul(one.sub(smoothstep(.055,.4,max(footprint.x,footprint.y))))
}
// Integrate a stripe over the pixel, including subpixel paint at distance.
function stripeCoverage(d:F,width:number,pixel:F){
  const w=max(.004,pixel).toVar()
  return clamp(w.add(width).mul(.5).sub(abs(d)).div(w),0,min(float(width).div(w),1))
}
function brokenLine(s:F,pixel:F){
  const d=abs(mod(s,6).sub(1.5)).toVar()
  return mix(stripeCoverage(min(d,float(6).sub(d)),3,pixel),.5,smoothstep(1,4,pixel))
}

/** Eight upright bars in 1.04 m of railing, and how much of the railing they fill. */
const BARS=8,FILLED=19/64
/** How much of the space between two bars a point of the picture takes, from which on a veil draws them. */
const FINE=.2,cells=uv().x.mul(BARS),spread=()=>fwidth(cells).max(1e-5).toVar()
/** The bars of a railing on High and Ultra. Close by they are cut out of their picture. Farther off a hard cut leaves dots that crawl, and a half
 * covered point is taken for a crack by the shade between things close to each other, so there `veiled` draws them. */
export function barred(material:MeshStandardMaterial,bars:Texture){
  const seen=texture(bars,uv()),point=spread()
  const cut=smoothstep(.32,seen.a.fwidth().max(1e-4).add(.32),seen.a)
  return dress(material,{colorNode:vec4(painted.mul(mix(seen.rgb,vec3(.62),smoothstep(FINE*.4,FINE,point))),cut.mul(step(point,FINE)))})
}
/** The same bars from there on, over what lies behind them. Each point shows the mean of the bars and gaps that it covers, so they fade evenly into
 * a veil, and what is seen through them keeps its own depth and motion. */
export function veiled(material:MeshStandardMaterial){
  const point=spread(),wide=point.mul(1.4).toVar(),filled=(x:F)=>floor(x).mul(FILLED).add(min(fract(x),FILLED))
  const share=filled(cells.add(wide.mul(.5))).sub(filled(cells.sub(wide.mul(.5)))).div(wide)
  return dress(material,{colorNode:vec4(painted.mul(.62),share.mul(step(point,FINE).oneMinus()))})
}

/** Kinds of ground that wheels roll on, with the tags of raised/index.ts. */
const WHEELS=[7,8,13,22,24,25,31] as const

const paintOf=(kind:Finish,u:DeckUniforms)=>Fn(()=>{
  const {rain,snow,skyMid}=u,grains=texture(u.grains.value)
  const grain=(p:V2)=>grains.sample(p.div(256)).x
  const lane=kind==='SECONDARY'?varying(attribute<'vec3'>('lane','vec3')):kind==='PITKA'?vec3(uv().yx.mul(3),7):vec3(0,0,kind==='PAVERS'?6:7)
  const {moisture,patina,near,speck,scatter,grain:g,tone,recess}=look
  const world=positionLocal,p=world.xz.toVar(),reach=distance(cameraPosition,world).toVar(),id=floor(lane.z.add(.5)).toVar()
  near.assign(one.sub(smoothstep(27,155,reach)))
  speck.assign(grain(p.mul(6.2)))
  patina.assign(grain(hollowAt(p).mul(SUNKEN)))
  scatter.assign(grain(p.mul(.049)))
  g.assign(grain(p.mul(83)))
  tone.assign(.5)
  recess.assign(0)
  moisture.assign(0)
  look.snow.assign(0)
  look.ice.assign(0)
  look.drift.assign(1)
  look.lean.assign(vec2(0))
  const across=dFdx(p).toVar(),down=dFdy(p).toVar()
  const deck=kind==='GRAIN'||kind==='PAVERS'
  const strip=deck?floor(uv(1).y.add(.5)):float(0)
  const metres=deck?uv().mul(kind==='PAVERS'?3.2:3):p
  const footprint=fwidth(metres).toVar()
  const pixel=max(fwidth(p.x),fwidth(p.y)).toVar(),albedo=painted.toVar()
  const q=vec2(p.x.mul(.998).sub(p.y.mul(.055)),p.x.mul(.055).add(p.y.mul(.998))).toVar(),spread=fwidth(q).toVar(),beside=kind==='PITKA'?fwidth(lane).toVar():vec2(0)
  const buried=float(0).toVar()
  const road=initialLevel.passes===3&&kind!=='PAVERS'?carriageway():null
  if(initialLevel.passes===3)for(const share of [look.driven,look.tar,look.closed])share.assign(0)
  const side=abs(lane.x),driven=kind==='SECONDARY'?among(id,7,31):kind==='PITKA'?side.lessThan(6.95):strip.equal(0)
  If(id.greaterThan(0),()=>{
    // Match the grain and broad changes of binder age on the banks.
    const stain=scatter.add(patina).mul(.5).toVar()
    const paved=()=>{
      const small=among(id,11,13).toVar()
      const size=select(small,select(id.equal(13),vec2(.206,.115),vec2(.163,.129)),
        select(id.equal(10),vec2(.72,.36),select(id.equal(6),vec2(.42),vec2(.45,.3)))).toVar()
      const cell=q.div(size).toVar()
      cell.x.addAssign(mod(floor(cell.y),2).mul(.5))
      recess.assign(stoneJoint(q,spread,size,select(small,.008,.012)))
      const stone=(grains.sample(mod(floor(cell),256).add(.5).div(256)) as unknown as TextureNode).level(float(0)) as unknown as Node<'vec4'>
      tone.assign(stone.y)
      const detail=tone.sub(.5).mul(select(small,.49,.26)).add(1)
      albedo.mulAssign(mix(detail.mul(one.sub(recess.mul(.57))),1,smoothstep(.04,.48,pixel.div(size.y))))
      moisture.assign(select(small,.27,.22))
    }
    const rolled=()=>{
      const grit=g.sub(.5).mul(.7).mul(one.sub(smoothstep(.008,.04,pixel)))
      albedo.mulAssign(grit.mul(near).add(1))
      moisture.assign(.67)
      if(road)If(driven,()=>{
        const tyre=(middle:number)=>smoothstep(.1,.42,abs(abs(side.sub(middle)).sub(.76))).oneMinus(),drip=(middle:number)=>smoothstep(.04,.42,abs(side.sub(middle))).oneMinus().mul(.3)
        road.lay({base:groundTint(float(7)),p,x:across,y:down,reach,speck,patina,scatter,drift:grains.sample(hollowAt(p).mul(SUNKEN/256)).gb,fines:grains.sample(p.mul(83/256)).rgb,gutter:float(0),
          water:smoothstep(0,.35,rain),snow,night:u.night,deck:kind==='PITKA'?vec2(max(tyre(1.68),tyre(5)),max(drip(1.68),drip(5))):vec2(0)})
        albedo.assign(road.albedo)
        look.lean.assign(road.lean.mul(1.25))
        look.tar.assign(road.tar)
        look.closed.assign(road.closed)
        look.driven.assign(1)
      })
    }
    albedo.mulAssign(mix(.90,1.10,stain))
    if(kind==='PAVERS')moisture.assign(.22)
    else if(kind==='SECONDARY')If(among(id,6,10,11,12,13,19),paved).Else(rolled)
    else rolled()
    if(deck){
      // Long concrete pours follow the rails through bends. Filter both
      // the transverse seals and the finer brushed finish in the distance.
      const track=strip.equal(1),cycle=strip.equal(2)
      const brush=grain(metres.mul(vec2(32,3))).sub(.5)
      const seams=stripeCoverage(mod(metres.x.add(2.5),5).sub(2.5),.026,footprint.x)
      const middle=stripeCoverage(metres.y,.036,footprint.y)
      If(track,()=>{
        const pour=(grains.sample(vec2(floor(metres.x.div(5)),step(0,metres.y)).add(.5).div(256)) as unknown as TextureNode).level(float(0)).r
        const age=pour.sub(.5).mul(.17).add(brush.mul(.29)).add(patina.sub(.5).mul(.13))
        recess.assign(max(seams,middle).mul(near))
        albedo.mulAssign(vec3(.58,.62,.65).mul(age.mul(near).add(1)).mul(one.sub(recess.mul(.76))))
        moisture.assign(.41)
      }).ElseIf(cycle,()=>{
        albedo.mulAssign(vec3(.77,.83,.86).mul(g.sub(.5).mul(.57).add(speck.sub(.5).mul(.25)).mul(near).add(1)))
      })
      if(kind==='PAVERS'){
        const joints=stoneJoint(metres,footprint,vec2(.6,.4),float(.017))
        albedo.mulAssign(one.sub(joints.mul(.71)).mul(patina.sub(.5).mul(.23).add(.86)))
        recess.assign(joints)
      }
    }
    const walk=kind==='PAVERS'?float(1):kind==='GRAIN'?step(2.5,strip):kind==='PITKA'?step(9.01,abs(lane.x)):select(among(id,...WHEELS),0,1)
    If(scanned.greaterThan(0).and(snow.greaterThan(0)),()=>{
      const lain=streetSnow(albedo,{p,across,down,reach,detail:near,high:float(initialLevel.compact?0:1).greaterThan(0),snow,falling:u.falling,pavement:walk,
        own:kind==='GRAIN'?strip.equal(1):kind==='SECONDARY'?id.equal(25):float(0).greaterThan(0),joint:kind==='SECONDARY'?select(among(id,11,13),recess,0):undefined,speck,grain:g,grit:g})
      look.ice.assign(lain.ice)
      look.drift.assign(lain.shade)
      look.lean.assign(lain.slope)
      look.snow.assign(lain.packed)
      recess.mulAssign(lain.cover.oneMinus())
      buried.assign(lain.cover)
    }).Else(()=>{albedo.assign(mix(albedo,vec3(...SNOW),snow.mul(smoothstep(.16,.71,stain)).mul(mix(.12,.66,walk))))})
    const line=float(0).toVar()
    if(kind==='PITKA'){
      const x=abs(lane.x).toVar(),s=lane.y
      const dx=beside.x,ds=beside.y
      // The centre divider and lane lines share the rail bed's depth.
      line.assign(stripeCoverage(x.sub(.105),.10,dx))
      line.addAssign(stripeCoverage(x.sub(3.25),.10,dx).mul(brokenLine(s,ds)))
      line.addAssign(stripeCoverage(x.sub(6.73),.10,dx).add(stripeCoverage(x.sub(8.97),.08,dx)))
      const track=abs(x.sub(5)).sub(.79).toVar()
      albedo.mulAssign(one.add(exp(track.mul(track).mul(-10)).mul(patina.mul(.7).add(.65)).mul(.105)))
      albedo.mulAssign(one.sub(exp(abs(x.sub(6.95)).mul(-4)).mul(.24)))
    }
    if(kind==='SECONDARY')If(id.equal(31),()=>{
      // Fit to YLRE 646536/537/585/588 in oblique ten metre slices.
      // The metadata axis is straight and misses the southern bend.
      const s=lane.y.sub(lane.x.mul(.4)).toVar(),bend=max(vec2(s).sub(vec2(49,141)),vec2(0)).toVar()
      const curve=vec2(.00212327,.00198905).mul(bend).toVar()
      const centre=s.mul(.03501).sub(.07983).add(dot(curve,bend)),slope=curve.x.add(curve.y).mul(2).add(.03501).toVar()
      const x=abs(lane.x.add(centre)).div(length(vec2(one.sub(slope.mul(.4)),slope))).toVar()
      const dx=fwidth(x).toVar(),ds=fwidth(s)
      line.assign(stripeCoverage(x.sub(4.32),.11,dx).mul(brokenLine(s,ds)))
      line.addAssign(stripeCoverage(x.sub(.57),.10,dx))
      line.mulAssign(smoothstep(2,9,s).mul(one.sub(smoothstep(184,193,s))))
      const wheel=abs(abs(x.sub(4.32)).sub(1.9)).sub(.79).toVar()
      albedo.mulAssign(one.add(exp(wheel.mul(wheel).mul(-9)).mul(.09)))
    })
    // Paint shows where the wheels wore through, as in streets/paint.ts.
    albedo.assign(mix(albedo,vec3(.76,.74,.66).mul(speck.mul(.26).add(.76)),clamp(line,0,1).mul(smoothstep(.4,.6,buried).oneMinus())))
  })
  // Dries as the ground beside it does, in ground/shader.ts.
  const water=smoothstep(0,.35,rain),dried=one.sub(rain).mul(.45)
  const reflectivity=water.mul(moisture.add(.16)).mul(smoothstep(.28,.65,patina.add(speck.mul(.24)).sub(dried)))
  // Close by, a film with the street in it takes over, as on the ground.
  look.soaked.assign(select(moisture.greaterThan(0),soaked(u,reach),0))
  const hold=initialLevel.compact?look.soaked:select(moisture.greaterThan(0),mirrored(snow,reach),0).toVar()
  // The first rain darkens the deck before it shines, as the street.
  if(initialLevel.passes===3){
    look.closes.assign(mix(1,shines(rain),begins))
    look.damp.assign(damped(smoothstep(0,.36,rain.add(patina.sub(.5).mul(.12)).mul(step(.001,rain))).mul(step(.01,moisture)).mul(one.sub(snow)),look.closes,hold))
    look.soaked.mulAssign(look.closes)
  }
  albedo.assign(mix(albedo,albedo.mul(.4).add(skyMid.mul(.35)),reflectivity.mul(one.sub(hold))))
  albedo.mulAssign(one.sub(rain.mul(.18).mul(step(.01,moisture))))
  if(initialLevel.passes===3)albedo.mulAssign(look.damp)
  if(!initialLevel.compact)albedo.assign(deepened(albedo,rain.mul(one.sub(snow)).mul(step(.01,moisture).oneMinus()).mul(rainedOn(normalWorldGeometry)).mul(SOAKS.concrete)))
  if(kind==='SECONDARY'){
    const span=max(fwidth(lane.xy),vec2(.001)).toVar()
    If(id.lessThan(0),()=>{
      // Shuttering follows the span. Water collects at the sheet joints,
      // and the narrower board impressions fade first with distance.
      const sheet=vec2(1.2,2.4),cell=floor(lane.xy.div(sheet))
      const local=mod(lane.xy,sheet).toVar(),edge=min(local,sheet.sub(local)).toVar()
      const seam=max(stripeCoverage(edge.x,.03,span.x),stripeCoverage(edge.y,.024,span.y))
      const board=stripeCoverage(mod(lane.x.add(.075),.15).sub(.075),.009,span.x)
      const pour=(grains.sample(mod(cell,256).add(.5).div(256)) as unknown as TextureNode).level(float(0)).r
      const damp=one.sub(smoothstep(.02,.23,min(edge.x,edge.y))).mul(speck.mul(.43).add(.15))
      const mottling=patina.sub(.5).mul(.4).add(speck.sub(.5).mul(.34)).add(g.sub(.5).mul(.57))
      const face=pour.sub(.5).mul(.34).add(mottling).add(1).max(.38)
      const form=one.sub(seam.mul(.66)).mul(one.sub(board.mul(.42))).mul(one.sub(damp))
      albedo.assign(painted.mul(mix(1,face.mul(form),near)))
    })
  }
  return albedo
})()

const sheenOf=(u:DeckUniforms)=>(light:Light)=>{
  const {rain,snow,night,skyMid,skyTop,sunDir,sunlight,sunBright}=u,{moisture,patina,near}=look
  const {directDiffuse,directSpecular,indirectDiffuse,indirectSpecular}=light
  const world=positionLocal
  // The deck sees as much of the sky as the street before it.
  indirectDiffuse.mulAssign(streetFill(u,world))
  If(look.snow.greaterThan(.01),()=>{snowFill(light,look.snow,u)})
  addLamplight(light,world,vec3(0,1,0),undefined,.95)
  If(look.snow.greaterThan(.3),()=>{
    light.indirectDiffuse.mulAssign(look.drift)
    light.directDiffuse.mulAssign(look.drift)
  })
  const view=normalize(cameraPosition.sub(world)).toVar(),metre=fwidth(world.xz).toVar(),up=slopeOf(u)
  // Dry asphalt is rough, and mirrors no more of the sky here than on the bank.
  const driven=initialLevel.passes===3?look.driven.greaterThan(0):null
  if(driven)If(driven,()=>{
    const strength=look.tar.mul(.2).add(.34).mul(one.sub(snow.mul(.85))).mul(near.mul(.65).add(.35))
    directSpecular.mulAssign(strength)
    indirectSpecular.mulAssign(strength.mul(one.sub(look.soaked)))
  })
  If(moisture.greaterThan(.15),()=>{
    const damp=smoothstep(0,.35,rain).mul(smoothstep(.28,.64,patina.sub(one.sub(rain).mul(.45)))).mul(one.sub(snow)).toVar()
    // What is only damp mirrors no sky. Where the street is known, the film below brings it.
    if(!initialLevel.compact)damp.mulAssign(smoothstep(0,.09,rain).mul(mirrored(snow,distance(world,cameraPosition))).oneMinus())
    const sheen=mix(moisture.mul(driven?select(driven,0,.32):.32),.82,damp).mul(one.sub(snow.mul(.85))).mul(near.mul(.65).add(.35)).toVar()
    const fresnel=pow(one.sub(clamp(view.y,0,1)),4).mul(.96).add(.04).toVar()
    const spec=pow(max(normalize(view.add(sunDir)).y,0),mix(18,72,damp))
    const lit=smoothstep(0,.045,dot(directDiffuse,vec3(.333)))
    const above=mix(skyMid,skyTop,clamp(view.y.mul(.5).add(.25),0,1))
    directSpecular.addAssign(sunlight.mul(sunBright).mul(lit).mul(spec).mul(sheen).mul(fresnel.mul(.26).add(.14)))
    directSpecular.addAssign(above.mul(fresnel).mul(sheen).mul(one.sub(night).mul(.16).add(.12)))
  })
  If(look.soaked.greaterThan(0),()=>{
    const {speck,scatter,grain,tone,recess}=look,p:V2=world.xz
    const dry=directDiffuse.add(grainLight(directSpecular)).add(indirectDiffuse).add(indirectSpecular).toVar()
    const film=wetPaving(u,u.grains.value,initialLevel.passes===3?dry.div(look.damp):dry,{p,metre,world,view,up,moisture,patina,speck,scatter,grain,tone,recess,near,...initialLevel.passes===3?{held:mix(rain,max(rain,.9),begins),setts:one.sub(look.driven),closed:look.closed}:{}})
    directDiffuse.assign(mix(dry,film,look.soaked))
    for(const part of [directSpecular,indirectDiffuse,indirectSpecular])part.assign(vec3(0))
  })
}

export function deckFinish<M extends MeshLambertMaterial|MeshStandardMaterial>(material:M,kind:Finish,uniforms:DeckUniforms){
  // Beads of slush and the sides of the tracks lean, as on the ground.
  const normalNode=initialLevel.compact?undefined:normalize(normalView.add(cameraViewMatrix.mul(vec4(look.lean.x,0,look.lean.y,0)).xyz)) as Node<'vec3'>
  dress(material,{colorNode:paintOf(kind,uniforms),...normalNode&&{normalNode}},sheenOf(uniforms))
  material.userData.deckFinish=uniforms
  // Only the glow of the handrails changes, after dark.
  steady<Material>(material,{get value(){return material.lightMapIntensity}},scanEdition,ruts)
  return material
}
