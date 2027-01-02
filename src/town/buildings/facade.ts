import {initialLevel} from '../../render/levels.js'
import {ages,fallen,site} from '../../render/standing.js'
import {modelled} from '../../render/models.js'
import {deck} from './roof.js'
import {FIRST_LAMP,LAMP_EVERY,ONE_END} from './solid/gateways.js'
import {houseView} from '../../render/rainlight/fronts.js'
import {skySeen,tones} from '../../render/rainlight/shaders.js'
import {batteryAt,mains,mainsAt} from '../../render/mains.js'
import {byHand,comesBack} from './after-dark.js'
import {streetFill} from '../../render/street-sky.js'
import {DataTexture,DoubleSide,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,bool,cameraPosition,cameraViewMatrix,dFdx,dFdy,clamp,cos,dot,exp,float,floor,fract,fwidth,int,inverseSqrt,ivec2,length,luminance,max,min,mix,mod,normalLocal,
  normalize,normalWorldGeometry,positionLocal,positionWorld,pow,property,reflect,select,sign,sin,smoothstep,sqrt,step,texture,uint,varying,vec2,vec3,vec4,ceil} from 'three/tsl'
import {blizzard,drivenColour,plastered} from '../../render/blizzard.js'
import {addLamplight} from '../../render/lamplight.js'
import {ASPHALT,BRICK,MEAN,METRES,PLASTER,SLAB,SNOW,ZINC,askew,scan,scanEdition,scanned,scanSlope} from '../../render/materials.js'
import {SheenMaterial,type Light} from '../../render/gpu/lit.js'
import {among,ownNumber,ownTexture,steady} from '../../render/gpu/nodes.js'
import {finelySeen} from '../../render/rainlight/around.js'
import {trueMirror} from '../../render/rainlight/trace.js'
import {askedWays,withPane} from '../../render/gpu/marks.js'
import {createAir} from '../../render/sky.js'
import {COMMON,shopRoom,streetRoom} from './shopfronts/room.js'
import {SOAKS,deepened,housed,rainedOn,streetWet,wetSheen} from '../../render/soak.js'
import {GREY,RED,SAWN} from '../ground/stones.js'
import {COPING,ashlar,concrete,cut,evening,granite,groove,jointing,plaster as render,skywards,weathering,type Face} from './masonry.js'
import {cornerCrack,lived} from './soot.js'
import {brickWall,castWall,graniteWall,livelyBrick,livelyPlaster,metalWall,plasterWall,upkeep,weatheredWall} from './aged/coat.js'
import {agedEdition,matterAt,weather} from './aged/maps.js'
import {CAST,SAND,TIN} from './aged/grains.js'
import {skinAt,skinEdition} from './skin/map.js'
import {BOUNCED,CLOTHS,HOME,SHOP,SKYLIT,SUNLIT,drapes,dyeOf,facing,grime,lampShare,lean,opposite,roomLamp,roomShare,throughGlass,thrown,twoPanes} from './glass.js'
import {BAND} from './residential/districts.js'
import {homeLight,homeRoom,throughCloth} from './residential/rooms.js'
import {BLINDS,clothOver,depthOf,diceOf,freeOf,leafOf,mouldingOf,nicheOver,postOf,sideLit,sillOf,woodOf} from './residential/sashes.js'
import {closedLight,type SkyUniforms} from '../../render/weather.js'
import {burning,occupied} from '../../render/lit-windows.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
type Yes=Node<'bool'>
type Number=F|number

const one=float(1)
/** What a ledge or the edge of a stone takes of the sun. The street still lights a narrow joint, so its shade is a dark tone of the wall and never black. */
const SHADED=.78
/** How much smoother water makes a wall. Plaster keeps its grain under it and only turns dark, while a film on granite is as smooth as glass. With the shine of
 * granite, water on a red house was pale violet. */
const shineOf=(stone:F)=>mix(.14,.42,stone)
/** The same as in `residential/units.ts`: lime in the colour of a wall, and at most a tenth lighter than it. */
const limed=(wall:V3)=>{const out=mix(vec3(.72,.67,.58),wall,.72);return out.mul(min(.9,luminance(wall).mul(1.1).div(luminance(out).max(.001))))}
const blank=new DataTexture(new Uint8Array(4),1,1)
blank.needsUpdate=true

const glassShare=property('float','facadeGlassShare')
// How much of the sun gets past sills, cornices and the edges of windows. Only the sun is shut out, so a wall that a
// house across the street already shades has no second shadow.
const sunShare=property('float','facadeSunShare')
const lamps=(light:Light)=>addLamplight(light,positionWorld,normalWorldGeometry)
const deepLamps=(light:Light)=>{
  // The pane already reflects its own street. Keep the sky panorama
  // on the rest of the wall and off the glass below the roofline.
  light.indirectSpecular.mulAssign(one.sub(glassShare))
  light.directDiffuse.mulAssign(sunShare)
  light.directSpecular.mulAssign(sunShare)
  lamps(light)
}
// A wall behind the opposite roof can still face the sun. Shape the
// skylight separately so the shadow map defines the lit edge. Projecting
// stone surrounds and the wall between them see the same clear sky. Traced light knows all that, and with this too such walls had half their light.
export function masonryLight(light:Light,u:SkyUniforms,n:V3,coverage:F=one){
  const clear=u.sunBright.mul(smoothstep(.26,.64,u.sunDir.y)).mul(one.sub(u.snow)).mul(one.sub(u.traced))
  const masonry=clear.mul(coverage).mul(one.sub(abs(n.y)))
  light.indirectDiffuse.mulAssign(mix(vec3(1),vec3(.69,.72,.77),masonry))
  light.directDiffuse.mulAssign(mix(vec3(1),vec3(1.19,1.09,.98),masonry))
}
/** Every material that a wall is made of has to call this, or its stone stays grey in the rain beside that of its neighbour. `coverage` leaves out glass and metal. */
export function wetWall(light:Light,n:V3,coverage:F=one){
  if(initialLevel.passes===3)light.indirectSpecular.mulAssign(housed(n,streetWet.mul(coverage)))
}
/** A tile of houses, with the table of the windows in its walls. */
export class FacadeMaterial extends SheenMaterial {
  readonly dry=true
  openings:Texture=blank
  readonly shadowWeight={value:1}
  readonly glazed=glassShare
  constructor(shaded=false,shape=deepLamps){super(shaded?shape:lamps)}
}

/** Look up one row of a table 256 wide, such as the size of a window. */
export const openingAt=(map:ReturnType<typeof ownTexture>,index:Node<'int'>)=>
  map.load(ivec2(index.mod(int(256)),index.div(int(256)))) as unknown as V4
/** One inside a stripe of half-width `w` around zero, softened over `aa`. */
export function line(d:F,w:Number,aa:F){
  const half=typeof w==='number'?float(w):w
  return one.sub(smoothstep(half.sub(aa),half.add(aa),d))
}
/** How much of a pixel, `w` to each side of `t`, lies in an opening that every cell repeats from `low` up over `tall`.
 * It is the exact mean at any distance, so a far row of windows turns into a calm tone and not into a flicker. */
export function repeated(t:F,w:F,low:F,tall:F){
  const before=(s:F)=>floor(s).mul(tall).add(clamp(fract(s).sub(low),0,tall))
  return before(t.add(w)).sub(before(t.sub(w))).div(w.mul(2))
}
const turn=(p:V2)=>vec2(p.x.mul(.8).sub(p.y.mul(.6)),p.x.mul(.6).add(p.y.mul(.8)))

/** A shop is a ground floor of several bays in a style that has shops. */
export const shopFloor=(ground:Yes,bays:F,styled:Yes)=>ground.and(bays.greaterThan(1.5)).and(styled)
/** The sun in a pane, by how directly it is mirrored. It grows wide and weak where
 * a pixel covers much of the window, or far houses would twinkle. */
export function glint(toSun:F,pixel:F){
  const close=one.sub(smoothstep(.05,.36,pixel)).toVar()
  return pow(toSun,mix(18,56,close)).mul(mix(.38,.92,close)).add(pow(toSun,150).mul(.95).mul(close))
}
interface Room {shop:Yes;office:Yes;room:F;glassID:F;night:F;trading:F;awake:V2}
/** Which rooms burn a lamp, and how brightly. `night` is what a lamp counts for beside the street, and `awake` the share of
 * homes and of offices where somebody is up. */
export function dressing({shop,office,room,glassID,night,trading,awake}:Room){
  const on=select(shop,1,select(office,occupied(glassID,awake.y),burning(glassID,night,awake.x))).toVar()
  const lamp=select(shop,1,step(select(office,.84,.69),glassID)).mul(on).toVar()
  const lit=lamp.mul(night).mul(select(shop,trading,1)).mul(room.mul(.37).add(.42)).toVar()
  return {lamp,lit,on}
}

/** The walls and roofs of ordinary houses. One shader draws them all.
 * With `rooms`, shops get goods and walls behind the glass on High. Phones keep the plain print. */
export function createFacade(u:SkyUniforms,grains:Texture,rooms=true,deep=false){
  // The same house mesh and shader survive both resident tile changes.
  const extended=deep&&initialLevel.deep,aged=deep&&modelled(),skins=aged&&initialLevel.passes===3
  if(aged)weather()
  const {skyMid,skyTop,sunlight,sunDir,sunBright,night,rain,falling,snow,high,lowSun}=u
  /** What burns on the wall itself all night. */
  const burns=night.mul(mainsAt(positionWorld.xz))
  // Metres to a bay and to a storey, from just before the windows of the wall.
  const baySize=(first:Node<'int'>)=>{
    const l=openingAt(table,first.sub(1)).toVar()
    return vec2(l.x.mul(256).add(l.y),l.z.mul(256).add(l.w)).mul(16/257)
  }
  const {noise,cloudSun}=createAir(u,grains),seen=texture(grains),table=ownTexture<FacadeMaterial>(blank,m=>m.openings)
  const grit=(p:V2)=>seen.sample(p.div(256)) as unknown as V4
  // Until the photographs are here a simple pattern stands for brick and boards. Aged walls read none, and would keep it.
  const ready=aged?one:scanned
  const hash=(p:V2)=>(seen.load(ivec2(fract(floor(p).div(256)).mul(256))) as unknown as V4).r
  // Each shop closes at its own time and leaves a dim light on.
  const trading=(shop:V2)=>mix(1,closedLight,step(hash(shop).add(.004),u.closed))

  const surface=positionLocal,field=varying(ages()?attribute<'vec4'>('fieldInfo','vec4').sub(vec4(0,fallen,0,0)):attribute<'vec4'>('fieldInfo','vec4'))
  const house=varying(attribute<'vec4'>('houseInfo','vec4')).setInterpolation('flat','first')
  // The last part of a house holds the row of its first window and two flags.
  const offset=int(floor(abs(house.w).div(4))),flag=sign(house.w).mul(mod(abs(house.w),4))
  const glow=property('vec3','facadeGlow')
  /** A variable for deep walls. Elsewhere nothing uses it, and a variable would be worked out all the same. */
  const held=<N extends Node>(node:N):N=>deep?(node as unknown as {toVar():N}).toVar():node

  // Render, stone and brick as weather leaves them. P is metres along and up
  // the wall. Octaves are turned against each other to hide the noise grid,
  // and each one fades into its own average before it reaches a pixel.
  function weathered(wall:V3,p:V2,n:V3,seed:F,dist:F,fromTop:F,rise:F,smooth:Yes){
    const q=turn(p).add(seed.mul(3.7)).toVar(),amount=select(smooth,.55,1).toVar()
    const broad=noise(q.mul(.31)).mul(.55).add(noise(turn(q).mul(.83).add(9)).mul(.45)).sub(.5)
    const patchy=noise(turn(p).mul(2.3).add(seed.mul(41))).mul(.6).add(noise(q.mul(5.1)).mul(.4)).sub(.5).toVar()
    wall.mulAssign(amount.mul(broad.mul(.30).add(patchy.mul(.13))).add(1))
    // Old repairs dried a slightly different colour.
    const repair=smoothstep(.70,.76,noise(q.mul(.21).add(31)).mul(.8).add(noise(q.mul(1.9)).mul(.2)))
    wall.assign(mix(wall,wall.mul(vec3(1.07,1.055,1.02)),repair.mul(amount)))
    // Rain draws soot down from the eaves in long narrow runs.
    const runs=smoothstep(.50,.86,noise(vec2(p.x.mul(3.3).add(seed.mul(11)),p.y.mul(.11))).mul(.62)
      .add(noise(vec2(p.x.mul(9.1),p.y.mul(.23).add(seed))).mul(.38)))
    const reach=exp(max(0,fromTop).mul(-.42)).mul(.8).add(.2)
    wall.mulAssign(vec3(1).sub(vec3(.92,1,1.12).mul(amount.mul(.34).mul(runs).mul(reach))))
    // Splash and road dust at the foot of the wall.
    const splash=one.sub(smoothstep(0,patchy.mul(.5).add(.62),rise)).mul(noise(q.mul(3.7)).mul(.45).add(.55))
    wall.assign(mix(wall,wall.mul(vec3(.70,.66,.60)),splash.mul(.62)))
    const close=one.sub(smoothstep(14,52,dist)).toVar()
    If(close.greaterThan(0),()=>{
      // Trowelled relief, lit from the side the sun is on.
      const way=vec2(dot(sunDir.xz,vec2(n.z.negate(),n.x)),sunDir.y).toVar(),side=way.mul(float(.42).div(max(.3,length(way)))).toVar()
      const relief=noise(p.mul(31).sub(side)).sub(noise(p.mul(31).add(side)))
        .add(noise(q.mul(13).sub(side)).sub(noise(q.mul(13).add(side))).mul(.7))
      const grit=noise(q.mul(67)).sub(.5)
      wall.mulAssign(close.mul(amount).mul(relief.mul(.16).mul(sunBright.mul(.65).add(.35)).add(grit.mul(.10))).add(1))
    })
  }
  // Coated sheet in metres along and up the wall: upright profile, wide flat
  // panels, or shallow horizontal profile. Detail fades before it can shimmer.
  function clad(wall:V3,p:V2,pattern:F,dist:F){
    const size=select(pattern.lessThan(.5),vec2(1.15,99),select(pattern.lessThan(1.5),vec2(6,1.2),vec2(6,99))).toVar()
    const q=p.div(size).toVar(),aa=max(fwidth(p),vec2(.002)).toVar(),f=fract(q).toVar()
    const tone=hash(floor(q).add(7)).mul(.1).add(.95),gap=min(f,vec2(1).sub(f)).mul(size)
    const joint=vec2(1).sub(smoothstep(vec2(.012),aa.add(.012),gap)).mul(min(vec2(1),vec2(.03).div(aa))).toVar()
    const along=select(pattern.lessThan(.5),p.x.mul(4),p.y.mul(5)).toVar()
    const kept=select(pattern.greaterThan(.5).and(pattern.lessThan(1.5)),0,one.sub(smoothstep(.18,.5,fwidth(along)))).toVar(),fold=cos(along.mul(6.2831853)).mul(kept)
    if(deep){
      const lean=sin(along.mul(6.2831853)).mul(kept).mul(.42)
      relief.assign(select(pattern.lessThan(.5),vec2(lean,0),vec2(0,lean)))
      rough.assign(.58)
    }
    const dust=noise(vec2(p.x.mul(.9),p.y.mul(.12)).add(3)).sub(.5)
    return wall.mul(mix(1,tone,one.sub(smoothstep(60,180,dist)))).mul(fold.mul(deep?.04:.09).add(dust.mul(.10)).add(1))
      .mul(one.sub(max(joint.x,joint.y).mul(.38)))
  }
  function halls(wall:V3,p:V2,rise:F,headRoom:F,n:V3,v:V3,refl:V3,dist:F,seed:F){
    const base=wall.toVar()
    // Long walls change shade from one building phase to the next.
    If(mod(seed,5).lessThan(3),()=>{wall.mulAssign(mix(1,.72,step(.6,hash(vec2(floor(p.x.div(12)),seed)))))})
    wall.assign(clad(wall,p,mod(seed,3),dist))
    const wp=field.xy.toVar(),cell=floor(wp).toVar(),uv=wp.sub(cell).toVar(),dd=max(fwidth(wp).mul(.68),vec2(.0002)).toVar()
    // A darker or lighter band under the roof edge.
    If(mod(seed,4).lessThan(2),()=>{
      wall.assign(mix(wall,select(mod(seed,8).lessThan(4),base.mul(.45),mix(base,vec3(.8),.6)),line(headRoom,.13,dd.y)))
    })
    const kerb=max(.04,wp.y.sub(rise).add(.10)).toVar(),concrete=one.sub(smoothstep(kerb.sub(dd.y),kerb.add(dd.y),wp.y))
    wall.assign(mix(wall,vec3(.36,.355,.34).mul(noise(p.mul(1.9)).mul(.24).add(.88)),concrete))
    If(offset.greaterThan(int(0)).and(cell.x.greaterThanEqual(0)).and(cell.x.lessThan(field.w)).and(wp.y.greaterThanEqual(0)).and(wp.y.lessThan(field.z)),()=>{
      const bay=openingAt(table,offset.add(int(cell.x).mul(int(field.z.add(.5)))).add(int(cell.y))).toVar()
      If(bay.x.greaterThan(0),()=>{
        const x=abs(uv.x.sub(.5)).toVar(),reach=select(bay.x.greaterThan(.49),.6,bay.x).toVar()
        const inner=smoothstep(dd.x.negate(),dd.x,reach.sub(x)).mul(smoothstep(dd.y.negate(),dd.y,min(uv.y.sub(bay.y),bay.z.sub(uv.y)))).toVar()
        if(deep)relief.mulAssign(one.sub(inner))
        If(bay.w.greaterThan(.9),()=>{
          // Sectional door with a row of small lights.
          const slat=line(abs(fract(uv.y.sub(bay.y).mul(8)).sub(.5)),.44,dd.y.mul(8))
          const panel=mix(vec3(.50,.52,.53),base,mod(seed,2).mul(.4)).mul(slat.mul(.3).add(.7))
          const lights=line(abs(uv.y.sub(bay.y).sub(bay.z.sub(bay.y).mul(.62))),.028,dd.y)
            .mul(line(abs(fract(uv.x.mul(7)).sub(.5)),.36,dd.x.mul(7))).mul(line(x,bay.x.mul(.86),dd.x))
          const rim=smoothstep(dd.x.negate(),dd.x,reach.add(.02).sub(x)).mul(smoothstep(dd.y.negate(),dd.y,bay.z.add(.02).sub(uv.y))).mul(step(bay.y,uv.y))
          wall.assign(mix(mix(wall,vec3(.12),rim),mix(panel,vec3(.07,.09,.10),lights),inner))
        }).Else(()=>{
          const shop=bay.w.greaterThan(.5).toVar()
          const gloss=twoPanes(facing(v,n)).toVar()
          const reflected=trueMirror(inner.greaterThan(.01).and(dist.lessThan(120)),surface.add(n.mul(.2)),refl,()=>houseView(surface,refl,skySeen(u,refl),sunDir))
          const mullion=line(abs(fract(uv.x.mul(4).add(.5)).sub(.5)),.022,dd.x.mul(4)).toVar()
          If(shop,()=>{mullion.assign(max(mullion,line(abs(uv.y.sub(bay.z).add(.13)),.007,dd.y)))})
          mullion.mulAssign(one.sub(smoothstep(.02,.12,dd.x)))
          const shelf=noise(vec2(floor(uv.x.mul(8)).add(cell.x.mul(8)),floor(uv.y.mul(9))).add(seed))
          const glass=select(shop,vec3(.05,.047,.04),vec3(.028,.03,.032)).mul(shelf.mul(.8).add(.6))
          const pane=inner.mul(one.sub(mullion)).toVar()
          const lit=select(shop,trading(vec2(seed,91)).mul(.75),step(.69,hash(cell.add(seed))).mul(.25))
          glow.assign(reflected.mul(gloss).add(vec3(1,.82,.55).mul(lampShare(u,SHOP).mul(u.shutter)).mul(lit)).mul(pane))
          wall.assign(mix(mix(wall,vec3(.10,.105,.11),inner),glass,pane))
        })
      })
    })
  }

  type Pane={office:Yes;tint:F;room:F;glassID:F;fade:F;drape:F;lamp:F;inset:V2;ang:V2;sill:F;lintel:F;halfW:F}
  // The drapes, bay and parallax are those of the window, so the same room is visible from the street and in reflections.
  function windowLight(warmth:V3,lit:F,w:Pane){
    If(high.greaterThan(0).and(w.lamp.greaterThan(0)),()=>{
      // Temperature and intensity are fixed to the room. A few cooler
      // offices and shop interiors break up the warm residential rows.
      const cool=smoothstep(select(w.office,.43,.70),1,w.tint)
      const bulb=mix(mix(vec3(1,.27,.055),vec3(1,.62,.27),w.room),vec3(.69,.86,1),cool)
      warmth.assign(mix(warmth,bulb,high))
      const st=w.inset.sub(vec2(.5,w.sill)).div(vec2(w.halfW.mul(2),max(.14,w.lintel.sub(w.sill))))
      const back=st.sub(clamp(w.ang.mul(vec2(.081,.073)),vec2(-.26),vec2(.26))).toVar()
      const source=back.sub(vec2(w.tint.sub(.5).mul(.49),mix(.59,.83,w.glassID))).mul(vec2(1,.79)).toVar()
      const pool=one.div(dot(source,source).mul(23).add(1)).toVar()
      // Diffuse falloff onto the back wall, softer behind a blind. Keep
      // the silhouette of the furniture below the illuminated ceiling.
      const ledge=w.room.mul(.115).add(.13).toVar()
      const foot=one.sub(smoothstep(ledge.sub(.018),ledge.add(.026),back.y))
      const shaded=one.sub(foot.mul(.44).mul(one.sub(smoothstep(.26,.46,abs(back.x)))))
      const shade=mix(pool.mul(1.79).add(.42).mul(shaded),pool.mul(.26).add(.55),w.drape)
      const radiance=mix(w.room.mul(.44).add(.57),shade,one.sub(w.fade))
      lit.mulAssign(mix(1,radiance.mul(w.glassID.mul(.64).add(.77)),high))
    })
  }

  const relief=property('vec2','wallRelief'),rough=property('float','wallRoughness')
  function walls(wall:V3){
    const style=(aged?floor(house.x):house.x).toVar(),age=aged?floor(fract(house.x).mul(8)).toVar():float(0),belted=aged?fract(house.x.mul(8)).greaterThan(.44):bool(false),banded=aged?fract(house.x.mul(16)).greaterThan(.375):bool(false),metal=aged?fract(house.x.mul(64)).greaterThan(.25).toVar():bool(false),seed=mod(house.y,256).toVar(),grounded=mod(house.y,512).greaterThan(255.5).toVar()
    const joints=aged?jointing():undefined
    const known=held(mod(house.y,1024).greaterThan(255.5)),old=mod(house.y,2048).greaterThan(1023.5)
    const rectangular=mod(house.y,16384).greaterThan(8191.5)
    /** The floor at which the course above the street floor runs. All walls of a front have the same. */
    const course=aged?max(1,floor(house.y.div(COPING))).toVar():one
    const era=floor(mod(house.y,8192).div(2048)).toVar(),prefab=era.equal(2).toVar()
    const wp=field.xy.toVar(),cell=floor(wp).toVar(),uv=wp.sub(cell).toVar(),dd=max(fwidth(wp).mul(.68),vec2(.0002)).toVar()
    const ground=wp.y.lessThan(1).toVar(),is=(...styles:number[])=>among(style,...styles).toVar()
    const civic=is(3),wood=is(4),historic=is(5,6),jugend=is(6),classic=is(3,5),funz=is(7),mall=is(14),office=is(11,14),works=is(1)
    const newbuild=style.greaterThanEqual(9).toVar(),tower=office.or(newbuild)
    // Where a house has no shop its models are windows, and so is the paint.
    const shops=shopFloor(ground,field.w,historic.or(funz).or(office).or(style.equal(9))),shop=(aged?shops.and(age.lessThan(.5)):shops).toVar()
    const flags=int(house.z).toVar(),brick=flags.bitAnd(int(1)).notEqual(int(0)).toVar()
    const homes=among(style,8,9,10).toVar(),upperBay=homes.or(style.equal(11)).and(ground.not()).toVar()
    const balcony=homes.and(ground.not()).and(mod(cell.x.add(seed),3).lessThan(.1)).toVar()
    const address=deep?cell.add(seed).add(fract(house.z).mul(256)).toVar():cell.add(seed)
    const glassID=hash(address).toVar(),fullRow=hash(vec2(seed,cell.y)).toVar()
    const n=normalize(normalLocal).toVar(),eye=cameraPosition.sub(surface).toVar(),apart=length(eye).toVar(),v=eye.div(apart).toVar(),dist=finelySeen(apart).toVar()
    const refl=reflect(v.negate(),n).toVar()
    const fade=smoothstep(.04,extended?.61:.44,dd.x.add(dd.y)).toVar(),close=one.sub(smoothstep(40,extended?218:149,dist)).toVar()
    const x=abs(uv.x.sub(.5)).toVar(),y=uv.y,floorNo=max(.1,field.z).toVar(),headRoom=floorNo.sub(wp.y).toVar()
    // Grounding and the separate, often rusticated granite plinth.
    // Dressed buildings carry the ground line outside each wall.
    const soil=float(0).toVar(),finer=high.greaterThan(0),carved=u.film.greaterThan(0)
    If(known.and(field.w.greaterThan(.9)),()=>{
      const at=clamp(wp.x,0,field.w.sub(.001)).toVar()
      const l=openingAt(table,offset.add(int(field.w.add(.5)).mul(int(floorNo.add(.5)))).add(int(at))).toVar(),part=fract(at).mul(3).toVar()
      // In braces, so that the branch hands nothing back. Three would report a missing value for the other one.
      const dressed=()=>{soil.assign(select(part.lessThan(1),mix(l.x,l.y,part),select(part.lessThan(2),mix(l.y,l.z,part.sub(1)),mix(l.z,l.w,part.sub(2)))).mul(2.5).sub(1.25))}
      If(grounded.not(),()=>{soil.assign(mix(l.x.mul(256).add(l.y),l.z.mul(256).add(l.w),fract(at)).div(257).sub(.5).mul(16))}).Else(dressed)
    })
    // Keep the original lighting datum for facades without deep trim.
    // Reapplying all the basement shading to them blacks out the plinth.
    const rise=wp.y.sub(select(deep?grounded.or(carved):grounded,soil,0)).toVar()
    // The pavement and the wall shut each other off from the sky.
    wall.mulAssign(deep?mix(.6,1,smoothstep(-.03,.22,rise)):mix(select(finer,.42,.46),1,smoothstep(-.05,select(finer,.42,.36),rise)))
    if(!deep)wall.mulAssign(one.sub(one.sub(smoothstep(0,.24,headRoom)).mul(.11)))
    wall.mulAssign(noise(surface.xz.mul(.19).add(surface.y.mul(.11))).mul(u.wallGrain.y).add(u.wallGrain.x))
    const metres=vec2(dot(surface.xz,vec2(n.z.negate(),n.x)),surface.y).toVar(),metre=fwidth(metres).toVar()
    const footed=select(grounded,max(.05,soil.add(.16)),.168).toVar()
    const masonry=ready.greaterThan(0).and(house.z.greaterThanEqual(0)).and(brick.or(wood.or(newbuild).not())).toVar()
    const dx=dFdx(metres).toVar(),dy=dFdy(metres).toVar(),steps={x:dx,y:dy}
    /** What stands on the wall's own skin, if it has one: every stain and mended place of it, worked out from the rain. Then nothing is painted by rule. */
    const skin=skins?skinAt(surface,n,seed):undefined,unskinned=(when:Yes)=>skin?when.and(skin.on.not()):when
    /** The light at the foot of the wall, before any age. */
    const shaded=skin?mix(.6,1,smoothstep(-.03,.22,rise)).toVar():one
    // A frontage ages as a whole. A fresh coat has a flatter value and
    // sheds rain. Older limewash bleaches high on the street and holds
    // broad soot streaks at the return walls and on the lower storeys.
    const renewal=hash(vec2(seed,73)).toVar()
    const worn=(aged?upkeep(renewal).mul(select(newbuild,.5,1)):select(newbuild,.29,.49).add(renewal.mul(.48))).toVar()
    const clearWall=one.sub(smoothstep(56,167,dist))
    // Past the modelled trim keep the broad shadows, not the subpixel joints.
    const middle=deep?min(dist.sub(28).div(38),float(extended?420:300).sub(dist).div(extended?180:95)).clamp(0,1).toVar():float(0)
    const wash=noise(metres.mul(vec2(.21,.105)).add(seed)).sub(.5).toVar()
    const side=min(wp.x,field.w.sub(wp.x)).max(0)
    const end=one.sub(smoothstep(.02,.46,side)).mul(select(field.w.greaterThan(1.5),1,0))
    const crown=one.sub(smoothstep(.015,.42,headRoom))
    const street=one.sub(smoothstep(.08,1.64,rise.add(wash.mul(.84))))
    const deposit=(deep?end.mul(.14).add(crown.mul(.16)).add(street.mul(.12)):end.mul(.26).add(crown.mul(.36)).add(street.mul(.61))).mul(worn).mul(clearWall)
    const pigment=luminance(wall).toVar()
    // Carry the house paint across distance. Only the relief fades.
    const lime=mix(vec3(pigment),wall,deep?select(brick,1.18,1.07):select(brick,.81,rooms?.66:select(old,1.08,.66)))
    wall.assign(lime.mul(wash.mul(aged?.1:.41).mul(worn).mul(clearWall).add(1)).mul(one.sub(deposit)))
    const occupied=ground.and(flags.greaterThan(int(1))).and(cell.x.lessThan(23)).and(cell.x.greaterThanEqual(0))
      .and(flags.bitAnd(int(uint(2).shiftLeft(uint(max(cell.x,0))))).notEqual(int(0)))
    /** Whether a pane hides the wall here, also for a look past the edge of the opening. Its coat need not be worked out then. */
    function behindGlass(){
      const hidden=bool(false).toVar()
      If(offset.greaterThan(0).and(wp.y.greaterThanEqual(0)).and(headRoom.greaterThanEqual(.05)).and(cell.x.greaterThanEqual(0)).and(cell.x.lessThan(field.w)).and(balcony.not()).and(occupied.not()),()=>{
        const bay=openingAt(table,offset.add(int(cell.x).mul(int(floorNo.add(.5)))).add(int(cell.y))).toVar(),margin=dd.add(.03)
        const back=vec2(dot(v,vec3(n.z,0,n.x.negate())),v.y).div(max(.21,dot(v,n))).mul(select(ground,.32,.13)).div(baySize(offset)),seen=uv.sub(back).toVar()
        const arch=x.div(bay.x.max(.01)).min(1),top=bay.z.sub(one.sub(sqrt(one.sub(arch.mul(arch)))).mul(.175)).sub(margin.y)
        hidden.assign(max(x,abs(seen.x.sub(.5))).lessThan(bay.x.sub(margin.x)).and(min(y,seen.y).greaterThan(bay.y.add(margin.y))).and(max(y,seen.y).lessThan(top)).and(bay.w.lessThan(.8)))
      })
      return hidden
    }
    /** What the wall is made of, at the scales of its grains, of its stones and boards, and of the weather. */
    function coat(){
      const reach=extended?190:151,strength=one.sub(smoothstep(reach*.44,reach,dist)).toVar(),pixel=max(metre.x,metre.y).toVar()
      const wear=(face:Face,amount:Number)=>{
        wall.mulAssign(mix(vec3(1),face.paint,strength.mul(amount)))
        relief.assign(face.lean.mul(strength).mul(amount))
        rough.assign(mix(.84,face.rough,strength))
      }
      If(house.z.greaterThanEqual(0).and(style.lessThan(13)).and(dist.lessThan(reach)).and(behindGlass().not()),()=>{
        If(brick,()=>{
          if(aged){
            const lit=max(dot(n,sunDir),0).toVar(),ray=vec2(dot(sunDir,vec3(n.z,0,n.x.negate())),sunDir.y).div(lit.max(.12)).clamp(vec2(-4),vec2(4)).toVar()
            const face=brickWall(hash,metres,steps,metre,worn,seed,ray,luminance(wall).toVar())
            wear(face,1)
            sunShare.mulAssign(one.sub(face.dark.mul(strength).mul(smoothstep(.02,.12,lit)).mul(SHADED)))
            wall.assign(mix(wall,face.mortar,face.bed.mul(strength).mul(.8)))
            return
          }
          const at=metres.div(METRES[BRICK]).add(vec2(seed.mul(.37),seed.mul(.73))).toVar(),a=dx.div(METRES[BRICK]),b=dy.div(METRES[BRICK])
          const clay=scan(float(BRICK),at,a,b).toVar(),slope=scanSlope(float(BRICK),at,a,b).toVar()
          // Pale lime lies in the beds, a little deeper than the fired face.
          const mortar=one.sub(smoothstep(.22,.45,clay.w))
          wear({paint:mix(vec3(luminance(clay.rgb)),clay.rgb,.62).div(MEAN).mul(one.sub(mortar.mul(.16))),lean:slope.mul(1.25),rough:clay.w.mul(.14).add(.73)},scanned)
          wall.assign(mix(wall,vec3(.42,.39,.34),mortar.mul(strength).mul(scanned).mul(.46)))
        }).ElseIf(wood,()=>{
          // Painted boards overlap. Each has its own shade, and its lower edge stands out over the next.
          const row=metres.y.div(.145).toVar(),face=fract(row).toVar(),board=hash(vec2(seed,floor(row))),aa=metre.y.div(.145).toVar()
          const seen=one.sub(smoothstep(.3,.9,aa)).toVar(),grain=grit(vec2(metres.x.mul(1.3),metres.y.mul(74)).add(board.mul(11))).sub(.5).toVar()
          const under=one.sub(smoothstep(.02,aa.add(.12),one.sub(face))),lip=one.sub(smoothstep(.03,aa.add(.1),face))
          const peeled=smoothstep(.66,.8,grit(metres.mul(vec2(2.1,9))).x).mul(worn).mul(seen).mul(.4)
          wear({paint:mix(vec3(board.sub(.5).mul(.14).mul(seen).add(grain.x.mul(.2).mul(seen)).add(1).mul(one.sub(under.mul(.38).mul(seen)))),vec3(.72,.68,.62),peeled),
            lean:vec2(grain.y.mul(.1),lip.mul(-.55).add(.09).add(grain.z.mul(.3))).mul(seen),rough:float(.62)},1)
        }).ElseIf(metal,()=>{wear({paint:vec3(1),lean:vec2(0),rough:float(.46)},1)}).ElseIf(office,()=>{
          // Sawn slabs hang in front of the wall with open joints.
          const bond=ashlar(metres,vec2(1.2,.75),.004,metre),own=hash(bond.stone.add(seed)).toVar(),at=metres.add(own.mul(7)),stone=aged?graniteWall(grit,at,steps,pixel,float(.05)):granite(grit,at,pixel,float(.05))
          wear({paint:stone.paint.mul(own.mul(.12).add(.94)).mul(one.sub(bond.shade.mul(.7))),lean:stone.lean.add(own.sub(.5).mul(.02)).add(bond.lean.mul(.5)),rough:stone.rough},1)
        }).ElseIf(homes.and(era.greaterThanEqual(2)),()=>{wear(aged?castWall(grit,hash,metres,steps,pixel,worn,select(prefab,1,0)):concrete(grit,metres,pixel),1)}).Else(()=>{
          if(aged){
            wear(plasterWall(grit,metres.add(seed),steps,pixel,worn),1)
            return
          }
          const at=metres.div(METRES[PLASTER]).add(vec2(seed.mul(.37),seed.mul(.73))).toVar(),a=dx.div(METRES[PLASTER]),b=dy.div(METRES[PLASTER])
          const lime=scan(float(PLASTER),at,a,b).toVar(),face=render(grit,metres.add(seed),pixel,worn)
          // A repair follows one lift of the scaffold and ends at a bay.
          const lift=vec2(wp.x.mul(.5),wp.y.add(.07)).add(wash.mul(.05)),patch=smoothstep(.76,.8,hash(floor(lift).add(seed))).mul(worn)
          const tone=mix(vec3(1),vec3(luminance(lime.rgb)).div(MEAN),scanned.mul(.7)).mul(patch.mul(.1).add(1))
          wear({paint:face.paint.mul(tone),lean:face.lean.add(scanSlope(float(PLASTER),at,a,b).mul(scanned).mul(.75)),rough:face.rough},1)
        })
        const foot=rise.mul(3.2).toVar()
        If(foot.lessThan(2.6).and(office.or(wood).not()).and(dist.lessThan(70)),()=>{
          // Somebody has rolled fresh paint over a scrawl, and the shade never quite matches.
          const span=metres.x.div(8.3).add(seed.mul(.37)).toVar(),own=hash(vec2(floor(span),seed.add(91))).toVar(),half=vec2(own.mul(1.7).add(.3),fract(own.mul(17)).mul(.35).add(.28))
          const at=abs(vec2(fract(span).sub(.5).mul(8.3),foot.sub(1.2))).sub(half),edge=max(at.x,at.y).add(grit(metres.mul(vec2(7,11))).x.sub(.5).mul(.09))
          const rolled=one.sub(smoothstep(pixel.negate(),pixel.add(.008),edge)).mul(step(own,.36)).mul(one.sub(smoothstep(45,70,dist)))
          wall.mulAssign(mix(1,fract(own.mul(31)).mul(.24).add(.86),rolled))
        })
        const marks={p:metres.add(seed.mul(3.7)),grains:grit,foot,head:headRoom.mul(3.2),n,worn},share=strength.mul(select(newbuild,.6,1))
        if(aged){
          const past=lived({...marks,pixel,rendered:select(brick.or(wood).or(office),.25,select(homes.and(era.greaterThanEqual(2)),.5,1))}),told=share.mul(select(brick,.75,1)).toVar()
          // Many old houses have a darker coat on the street floor, which hides what the street throws at it.
          const dado=select(wp.y.lessThan(course).and(brick.or(wood).or(newbuild).not()).and(hash(vec2(seed,37)).lessThan(.5)),1,0)
          wall.mulAssign(mix(vec3(1),vec3(.7,.66,.62),dado.mul(share)))
          wall.assign(mix(wall,vec3(luminance(wall)).mul(1.1),past.faded.mul(told)).mul(mix(vec3(1),past.paint,told)))
          rough.addAssign(past.rough.mul(told))
        }else wall.mulAssign(mix(vec3(1),weathering(marks),share))
        if(!aged){
          const damp=rain.mul(one.sub(snow)).mul(strength).mul(one.sub(smoothstep(.3,3.2,foot))).toVar()
          wall.mulAssign(one.sub(damp.mul(.34)))
          rough.subAssign(damp.mul(.36))
        }
      })
    }
    // Each house took its stone from one quarry: red, grey or nearly black.
    const quarry=aged?select(hash(vec2(seed,19)).lessThan(.42),vec3(...RED).mul(SAWN*1.1),select(hash(vec2(seed,19)).lessThan(.8),vec3(...GREY).mul(SAWN*1.25),vec3(...GREY).mul(SAWN*.7))).toVar()
      :deep?select(hash(vec2(seed,19)).lessThan(.42),vec3(.35,.25,.2),select(hash(vec2(seed,19)).lessThan(.8),vec3(.33,.3,.263),vec3(.2,.184,.165))).toVar():vec3(0)
    /** Lays cut granite over `share` of the wall. */
    function lay(size:V2,half:number,dressed:Number,share:F,tint:V3=quarry,whole=false){
      // The joints of a `whole` face are cut afterwards.
      const bond=whole?{shade:float(0),lean:vec2(0)}:ashlar(metres,size,half,metre),own='stone' in bond?hash(bond.stone.add(seed)).toVar():float(.5)
      const at=metres.add(own.mul(7)),cutter=typeof dressed==='number'?float(dressed):dressed,stone=aged?graniteWall(grit,at,steps,max(metre.x,metre.y),cutter):granite(grit,at,max(metre.x,metre.y),cutter)
      wall.assign(mix(wall,tint.mul(own.mul(.3).add(.85)).mul(stone.paint).mul(one.sub(bond.shade.mul(.55))),share))
      relief.assign(mix(relief,stone.lean.mul(one.sub(bond.shade)).add(bond.lean.mul(.62)).add(vec2(own.sub(.5),fract(own.mul(9)).sub(.5)).mul(.03)),share))
      rough.assign(mix(rough,stone.rough,share))
    }
    /** The same walls with one scan and painted light, where there is less to spend. */
    function print(){
      const wallReach=select(finer,151,80).toVar()
      If(masonry.and(dist.lessThan(wallReach)),()=>{
        // Granite blocks along the pavement carry the same stone as the slabs outside.
        const stone=wp.y.lessThan(footed).and(grounded.or(office.not()))
        const layer=select(stone,SLAB,select(brick,BRICK,PLASTER)),size=select(stone,METRES[SLAB],select(brick,METRES[BRICK],METRES[PLASTER]))
        const at=metres.div(size).add(vec2(seed.mul(.37),seed.mul(.73))).toVar()
        const a=dx.div(size),b=dy.div(size),sample=scan(layer,at,a,b).toVar()
        const strength=one.sub(smoothstep(wallReach.mul(.44),wallReach,dist)),light=luminance(sample.rgb)
        const tone=mix(vec3(light),sample.rgb,select(brick,.39,.08)).div(MEAN)
        const broad=noise(turn(metres).mul(.11).add(seed)).sub(.5)
        const grain=sample.w.sub(.5).mul(select(brick,.6,.28))
        const streak=noise(metres.mul(vec2(2.1,.16)).add(seed)).sub(.5)
        const runoff=smoothstep(-.04,.25,streak).mul(exp(max(0,headRoom).mul(-1.1)))
        // Repairs follow a scaffold lift and end at a bay. Feather their
        // margins with the original plaster instead of painting round spots.
        const lift=vec2(wp.x.mul(.5),wp.y.add(.07)).add(broad.mul(.061)).toVar()
        const patch=smoothstep(.76,.86,hash(floor(lift).add(seed))).mul(one.sub(smoothstep(27,65,dist)))
        const newCoat=patch.mul(select(brick.or(stone),0,.18)).mul(worn)
        const mottling=streak.mul(.27).add(broad.mul(.4))
        const age=grain.add(mottling).sub(runoff.mul(.69)).mul(worn).add(newCoat)
        const damp=rain.mul(one.sub(snow)).mul(strength).mul(one.sub(smoothstep(.15,1.1,rise))).mul(one.sub(sample.w.mul(.46)))
        wall.mulAssign(mix(vec3(1),tone,select(brick,.94,.76).mul(strength)).mul(age.mul(strength).add(1)).mul(one.sub(damp.mul(.31))))
        const slope=scanSlope(layer,at,a,b).mul(select(stone,1.36,select(brick,1.16,.52))).mul(strength).toVar()
        relief.assign(slope)
        // Only masonry joints trap light. Darkening pits in render makes the scan look perforated.
        If(brick.or(stone),()=>{
          const occluded=clamp(slope.y.negate().mul(.56).add(float(.43).sub(sample.w).mul(.67)),-.12,.44)
          wall.mulAssign(one.sub(occluded.mul(strength).mul(.85)))
          // Read joints from the scanned bond. A pale lime bed sits under
          // the lit lower edge of the fired clay, even on a shaded street.
          If(brick.and(stone.not()).and(homes.or(wood)),()=>{
            const mortar=one.sub(smoothstep(.22,.45,sample.w)).mul(strength)
            wall.assign(mix(wall,vec3(.39,.36,.31),mortar.mul(.57)))
            wall.mulAssign(one.add(clamp(slope.y.mul(.71),-.46,.36)))
          })
        })
        rough.assign(mix(.82,sample.w.mul(.14).add(.73),strength).sub(damp.mul(.32)))
      }).ElseIf(masonry.not().and(finer).and(style.notEqual(11)),()=>{weathered(wall,metres,n,seed,dist,headRoom.mul(3.2),rise.mul(3.2),brick.or(wood).or(newbuild))})
      If(homes.or(wood).and(scanned.greaterThan(0)).and(dist.lessThan(48)).and(house.z.greaterThanEqual(0)).and(brick.not()).and(wp.y.greaterThan(footed)),()=>{
        const resolved=one.sub(smoothstep(19,48,dist))
        If(wood,()=>{
          // Painted weatherboards overlap. Light catches the bevel above
          // the shadow of each lap. Run the grain along the board.
          const row=metres.y.div(.145),face=fract(row),board=hash(vec2(seed,floor(row)))
          const aa=metre.y.div(.145),clear=one.sub(smoothstep(.18,.67,aa)).mul(resolved)
          const gap=one.sub(smoothstep(.03,aa.add(.115),face)),lip=smoothstep(.80,.98,face)
          const grain=noise(vec2(metres.x.mul(.95),metres.y.mul(42)).add(board.mul(11))).sub(.5)
          wall.mulAssign(one.add(board.sub(.5).mul(.31).add(grain.mul(.19)).add(lip.mul(.34)).sub(gap.mul(.67)).mul(clear)))
          relief.y.addAssign(lip.mul(.62).sub(gap.mul(.44)).mul(clear))
          rough.assign(mix(.8,.56,clear))
        }).ElseIf(homes,()=>{
          // Aggregate is exposed on precast faces. Render keeps the scan
          // under broad washes of lime and vertical runoff below the roof.
          const rainwash=noise(metres.mul(vec2(.54,.083)).add(seed)).sub(.5)
          const foot=one.sub(smoothstep(.13,1.35,rise))
          const washout=noise(metres.mul(vec2(1.8,.18)).add(seed)).sub(.5)
          const splash=smoothstep(.04,.31,washout).mul(foot)
          const washed=rainwash.mul(.43).sub(splash.mul(.26)).sub(foot.mul(.1)).mul(resolved)
          wall.mulAssign(one.add(washed))
          If(era.greaterThanEqual(2),()=>{
            // Use just the stone relief from the road scan. Paving would
            // stamp its square joints across the full-height panels.
            const scale=METRES[ASPHALT]*1.8
            const at=metres.div(scale),a=dx.div(scale),b=dy.div(scale)
            const grit=scan(float(ASPHALT),at,a,b).toVar()
            const pores=grit.w.sub(.5).mul(.53).add(luminance(grit.rgb).div(MEAN).sub(1).mul(.41))
            const aggregate=select(prefab,1,.52).mul(resolved)
            const drain=one.sub(smoothstep(.012,.097,min(uv.x,one.sub(uv.x)))).mul(one.sub(smoothstep(.08,.57,y)))
            wall.mulAssign(one.add(pores.sub(drain.mul(.41)).mul(aggregate)))
            relief.addAssign(scanSlope(float(ASPHALT),at,a,b).mul(.76).mul(aggregate))
          })
        })
      })
    }
    if(skin)If(skin.on,()=>{
      // The skin ends at a centimetre. The sand in the coat is smaller, and one picture of it serves every wall.
      const near=one.sub(smoothstep(66,151,dist)).toVar(),sand=matterAt(SAND,metres.add(seed),steps)
      wall.assign(skin.paint.mul(shaded).mul(sand.shade.mul(.7).mul(near).add(1)))
      relief.assign(skin.lean.add(sand.lean.mul(.8).mul(near).mul(one.sub(skin.dirt.mul(.4)))))
      rough.assign(skin.rough)
    }).Else(()=>{coat()})
    else if(deep)coat();else print()
    if(aged)If(unskinned(house.z.greaterThanEqual(0).and(style.lessThan(13)).and(wood.or(metal).not())),()=>{
      // This lives on after the grain has gone, or a front is one flat colour from across the street. A new coat keeps a calm face.
      const p=metres.add(seed.mul(3.7)),pixel=max(metre.x,metre.y),much=smoothstep(.04,.3,worn).mul(.6).add(.4).mul(hash(vec2(seed,41)).mul(.6).add(.8)).toVar()
      If(brick,()=>{wall.mulAssign(livelyBrick(grit,hash,p,{seed,row:floor(metres.y.div(.087)),pixel,much}))}).Else(()=>{
        const front=livelyPlaster(grit,hash,p,{head:headRoom.mul(3.2),n,seed,pixel,much:much.mul(select(homes.and(era.greaterThanEqual(2)).or(office),.5,1))})
        wall.mulAssign(front.paint)
        relief.addAssign(front.lean)
      })
    })
    If(house.z.lessThan(-2.5),()=>{
      wall.assign(clad(wall,metres,one,dist).mul(mix(vec3(.62,.64,.66),vec3(1),smoothstep(.10,.18,wp.y))))
    }).ElseIf(house.z.lessThan(-.5),()=>{
      // Continuous folded sheet on parking garages. Window bays
      // otherwise restart on each small facet of the surveyed cylinder.
      const rib=surface.xz.mul(4).toVar()
      const wave=cos(rib.mul(6.2831853)).mul(vec2(1).sub(smoothstep(vec2(.20),vec2(.52),fwidth(rib))))
      const fold=dot(wave,n.zx.mul(n.zx)),seam=line(abs(y.sub(.08)),.018,dd.y),vent=line(abs(y.sub(.76)),.105,dd.y)
      wall.mulAssign(fold.mul(.11).add(.89).sub(seam.mul(.24)).sub(vent.mul(.36)))
      wall.mulAssign(mix(vec3(.58,.61,.64),vec3(.86,.95,1),smoothstep(.10,.18,wp.y)))
    }).ElseIf(style.equal(13),()=>{
      // Station cladding uses large sheets in metres, whatever the storey height.
      const size=vec2(1.45,2.6),along=vec2(surface.x.mul(n.z).sub(surface.z.mul(n.x)),surface.y).div(size).toVar(),f=fract(along)
      const joint=min(f,vec2(1).sub(f)).mul(size),aa=max(fwidth(along).mul(size),vec2(.003)).toVar()
      const gap=vec2(1).sub(smoothstep(vec2(.008),aa.add(.008),joint)).mul(min(vec2(1),vec2(.02).div(aa))).toVar()
      const sheet=mix(.93,1.08,hash(floor(along).add(seed))),edge=one.sub(clamp(dot(n,v),0,1))
      // Seen along its length the anodised sheet turns silver.
      glow.assign(mix(skyMid,skyTop,.4).mul(pow(edge,3).mul(.62).add(.03)).mul(one.sub(night.mul(.8))))
      wall.mulAssign(mix(1,sheet,close).mul(one.sub(max(gap.x,gap.y).mul(.45))))
    }).ElseIf(mall.and(cell.y.greaterThanEqual(2)),()=>{
      const strip=hash(vec2(floor(wp.x.mul(2)),seed)),f=fract(wp.x.mul(2)).toVar()
      const seam=line(min(f,one.sub(f)),.02,dd.x.mul(2))
      const weave=sin(surface.y.mul(42)).mul(.5).mul(one.sub(smoothstep(.02,.09,metre.y))).add(.5)
      const panel=mix(vec3(.27,.255,.235).mul(weave.mul(.3).add(.82)),vec3(.70,.70,.68),step(.5,strip))
      wall.assign(panel.mul(one.sub(seam.mul(.35))).mul(mix(.45,1,smoothstep(0,.05,wp.y.sub(2)))).mul(one.sub(line(headRoom,.05,dd.y).mul(.3))))
    }).ElseIf(style.equal(15),()=>{halls(wall,metres,rise,headRoom,n,v,refl,dist,seed)}).Else(()=>{
      // Set two courses of stone into the foot of the wall. The upper
      // course stays level on sloping streets, even where the soil rises.
      if(deep)If(unskinned(wp.y.lessThan(footed.add(.085)).and(grounded)),()=>{
        const top=footed.add(.085),up=top.sub(wp.y).toVar()
        lay(vec2(1.16,.4),.004,.8,smoothstep(dd.y.negate(),dd.y,up).mul(close))
        // The upper edge is cut to a slope that sheds the rain.
        const slope=line(abs(up.sub(.008)),.008,dd.y).mul(close)
        relief.y.addAssign(slope.mul(.6))
      })
      if(!deep){
        If(wp.y.lessThan(footed.add(.085)).and(grounded.or(office.not())),()=>{
          const top=footed.add(select(wood.or(newbuild),0,.085))
          const row=wp.y.sub(top).mul(8).toVar()
          const block=vec2(metres.x.div(1.16).add(mod(floor(row),2).mul(.5)),row).toVar()
          const inside=fract(block),edge=min(inside,one.sub(inside))
          const gap=min(edge.x.mul(1.16),edge.y.mul(.4))
          const width=max(metre.x,metre.y).mul(.53).add(.002)
          const join=one.sub(smoothstep(.004,width.add(.019),gap)).mul(min(1,float(.035).div(width)))
          const grain=noise(metres.mul(vec2(8,15)).add(seed))
          const granite=mix(vec3(.114,.112,.12),vec3(.39,.357,.31),hash(block.add(seed)))
          const stone=mix(granite,wall,select(masonry,.26,.12)).mul(grain.mul(.58).add(.71))
          const reveal=line(abs(top.sub(wp.y).sub(.009)),.008,dd.y)
          const face=stone.mul(one.sub(join.mul(.79)).add(reveal.mul(.81)))
          wall.assign(mix(wall,face,one.sub(smoothstep(top.sub(dd.y),top.add(dd.y),wp.y)).mul(close)))
        })
        // Road spray rises unevenly above the stone base. Keep it below
        // the windows, with a damp band near the foot of the wall.
        If(rise.lessThan(.48).and(office.not()),()=>{
          const grime=noise(metres.mul(vec2(1.7,.64)).add(seed))
          const damp=one.sub(smoothstep(.05,grime.mul(.31).add(.17),rise))
          wall.mulAssign(mix(vec3(1),vec3(.38,.34,.30),damp.mul(close)))
        })
        // A thin dark seam follows the pavement even on a sloping street. The lip above it catches the sky.
        If(rise.lessThan(.25).and(office.not()),()=>{
          const lip=footed.add(select(wood.or(newbuild),0,.085)).sub(wp.y),width=dd.y.add(.001)
          const edge=line(abs(lip.sub(.009)),.008,width).mul(.32).sub(line(abs(lip.sub(.026)),.008,width).mul(.38))
          const shade=one.sub(smoothstep(0,.11,rise)).mul(.68)
          wall.mulAssign(one.add(edge.mul(close)).mul(one.sub(shade)))
        })
      }
      const broad=max(dd.x,dd.y).toVar()
      // Metres to a bay and to a storey.
      const size=held(vec2(3,3.2)),fine=held(dd.mul(size))
      if(deep){
        // Taken from the pixels the size jumps between them, and so do the edges of windows. Only walls without windows may use that.
        const rough=fwidth(metres).div(max(fwidth(wp),vec2(1e-6))).toVar()
        If(offset.greaterThan(0),()=>{size.assign(baySize(offset))}).Else(()=>{size.assign(rough)})
        size.assign(size.clamp(vec2(.8,2),vec2(12,6)))
        fine.assign(max(dd.mul(size),vec2(.0004)))
      }
      const sunny=max(dot(n,sunDir),0).toVar(),ray=(vec2(dot(sunDir,vec3(n.z,0,n.x.negate())),sunDir.y).div(max(sunny,.12)).clamp(vec2(-4),vec2(4))).toVar()
      const inSun=smoothstep(.02,.12,sunny).mul(sunBright).toVar()
      const detailed=held(carved.and(tower.not()).and(dist.lessThan(extended?260:185)))
      // The depth fades in over a stretch of street, so nothing pops as a tram comes near.
      const nearby=held(one.sub(smoothstep(126,extended?260:182,dist)))
      const streetView=one.sub(smoothstep(67,112,dist)).mul(one.sub(night))
      if(!rooms)If(streetView.greaterThan(0).and(works.or(office)),()=>{
        // A course of granite runs level above the sloping foot of the wall.
        const up=rise.mul(size.y).toVar()
        const base=one.sub(smoothstep(.72,.86,up))
        const damp=one.sub(smoothstep(.02,.53,up.add(wash.mul(.29))))
        wall.assign(mix(wall,wall.mul(.31).add(vec3(.061,.062,.063)),base.mul(streetView)))
        wall.mulAssign(one.sub(damp.mul(.76).mul(streetView)))
        // Broad service walls have a darker lower storey and panel returns.
        If(works,()=>{
          const seam=line(min(uv.x,one.sub(uv.x)),.012,dd.x)
          const joint=line(min(y,one.sub(y)),.015,dd.y)
          const foot=one.sub(smoothstep(.92,1,rise))
          wall.mulAssign(one.sub(seam.mul(.44).add(joint.mul(.28)).add(foot.mul(.23)).mul(streetView)))
        })
      })
      const bare=held(wall),base=held(float(0)),stoneTop=held(float(-9))
      /** Metres below the nearest edge that sheds its rain on this place, how much of it, and what no opening has taken of the wall. */
      const drain=aged?headRoom.mul(size.y).max(0).toVar():float(0),gush=aged?float(.45).toVar():float(0),bared=aged?float(1).toVar():float(0)
      /** Metres past the end of the sill that sheds it, or 9 below an edge that runs on, and a number of that edge. */
      const past=aged?float(9).toVar():float(9),lot=aged?fract(renewal.mul(17)).toVar():float(0)
      const shed=(when:Yes,down:F,much:F,aside:F=float(9),own:F=fract(renewal.mul(17).add(floor(wp.y.add(.5)).mul(.377))))=>If(when.and(down.greaterThan(0)).and(down.lessThan(drain)),()=>{
        drain.assign(down)
        gush.assign(much)
        past.assign(aside)
        lot.assign(own)
      })
      if(deep){
        If(unskinned(detailed.and(grounded.not()).and(known).and(occupied.not())),()=>{
          // A base of granite or darker render, with a sloping top that throws a line of shade.
          // Its top lies level over three bays and steps down with the street, like the courses and the bands above.
          const from=floor(clamp(cell.x,0,field.w.sub(1)).div(3)).mul(3).toVar(),grounds=offset.add(int(field.w.add(.5)).mul(int(floorNo.add(.5))))
          const first=openingAt(table,grounds.add(int(from))).toVar(),last=openingAt(table,grounds.add(int(min(from.add(2),field.w.sub(1))))).toVar()
          const crest=max(first.x.mul(256).add(first.y),last.z.mul(256).add(last.w)).div(257).sub(.5).mul(16)
          const tall=select(historic.or(civic).or(funz),.95,.62).toVar()
          const up=wp.y.sub(crest).mul(size.y).toVar(),foot=rise.mul(size.y).toVar()
          stoneTop.assign(crest.add(tall.div(size.y)))
          base.assign(one.sub(smoothstep(tall.sub(fine.y),tall.add(fine.y),up)).mul(nearby))
          // The courses lie level and the pavement cuts them where the street slopes.
          const rich=historic.or(civic).or(funz)
          lay(vec2(1.15,.475),.005,select(rich,.95,.35),base,select(rich,quarry,mix(quarry,wall.mul(.62),.6)))
          relief.y.addAssign(line(abs(up.sub(tall).add(.025)),.025,fine.y).mul(.7).mul(base))
        })
      }
      If((deep?brick.and(base.lessThan(.5)):brick).and(masonry.not()).and(wp.y.greaterThan(select(grounded,footed,.17))),()=>{
        const row=surface.y.mul(11).toVar(),tile=vec2(wp.x.mul(10).add(mod(floor(row),2).mul(.5)),row).toVar(),f=fract(tile).toVar()
        const d=min(vec2(1).sub(f),f).toVar()
        const grout=mix(one.sub(smoothstep(.01,.079,min(d.x.mul(2.4),d.y))),.12,smoothstep(.003,.019,broad))
        wall.mulAssign(mix(1,hash(tile).mul(.37).add(.82).add(grout.mul(.33)),close.mul(one.sub(smoothstep(.005,.04,broad)))))
      }).ElseIf(wood.and(ready.equal(0)).and(wp.y.greaterThan(select(grounded,footed,-99))),()=>{
        wall.mulAssign(one.sub(close.mul(.21).mul(line(abs(fract(wp.x.mul(12)).sub(.5)),.05,dd.x.mul(5)))))
      }).ElseIf(newbuild.not().and(historic.or(civic).or(funz)),()=>{
        if(aged)If(brick.not().and(occupied.not()).and(nearby.greaterThan(0)).and(offset.greaterThan(0)),()=>{blocks(wp.y.lessThan(course).and(historic.or(civic)),one)})
        else if(deep)If(ground.and(historic.or(civic)).and(brick.not()).and(occupied.not()).and(nearby.greaterThan(0)),()=>{
          // The render of the street floor is drawn into blocks while it is soft.
          const bond=ashlar(metres,vec2(1.05,.42),.011,metre),share=nearby.mul(one.sub(base)).toVar(),own=hash(bond.stone.add(seed)).sub(.5)
          wall.mulAssign(one.add(own.mul(.07).sub(bond.shade.mul(.34)).mul(share)))
          relief.addAssign(bond.lean.mul(.75).mul(share))
        })
        if(!deep){
          If(ground.or(classic),()=>{
            const band=fract(wp.y.mul(select(ground,7,5)))
            // Return the horizontal courses around corners. A short
            // vertical joint and a worn lower lip pick out the blocks.
            If(funz.and(ground).and(dist.lessThan(35)).and(occupied.not()),()=>{
              const row=floor(wp.y.mul(7).sub(.08)),unit=metres.x.div(1.13).add(fract(row.mul(.5)))
              const joint=abs(fract(unit.add(.5)).sub(.5)).mul(1.13)
              const reveal=line(joint,.006,metre.x.add(.003))
              const block=hash(vec2(floor(unit),row).add(seed)).sub(.5)
              const lip=line(abs(band.sub(.155)),.031,dd.y.mul(5))
              const stain=one.sub(smoothstep(.008,.11,joint)).mul(one.sub(smoothstep(.08,.65,band)))
              const stone=block.mul(.16).add(lip.mul(.14)).sub(reveal.mul(.46)).sub(stain.mul(.18))
              wall.mulAssign(one.add(stone.mul(one.sub(smoothstep(16,35,dist)))))
            })
            const joints=select(ground,.26,.09).mul(one.sub(fade)).mul(line(abs(band.sub(.08)),.043,dd.y.mul(5)))
            wall.mulAssign(one.sub(joints))
          })
          // The band above the street floor ends where the stone of the base reaches it.
          wall.mulAssign(one.sub(line(abs(wp.y.sub(1.024)),.033,dd.y).mul(.31)))
          wall.assign(mix(wall,vec3(.86,.77,.60),line(abs(wp.y.sub(1.068)),.021,dd.y).mul(.71)))
          wall.mulAssign(one.sub(line(abs(headRoom.sub(.145)),.032,dd.y).mul(.22)))
          If(historic.or(civic),()=>{
            const crown=line(abs(headRoom.sub(.079)),.044,dd.y)
            const dental=mix(step(.51,fract(uv.x.mul(6))),.49,smoothstep(.02,.09,dd.x))
            wall.mulAssign(crown.mul(dental.mul(.22).add(.15)).add(1))
          })
        }
      })
      /** The street floor of an old house is drawn into blocks with deep joints, which stand in a fan over every window. Above it only the corners
       * have such stones, long and short by turns. The courses divide a storey evenly, so that they meet the ledge above. */
      function blocks(street:Yes,much:F,uneven=.07){
        const courses=max(5,floor(size.y.div(.44).add(.5))).toVar(),tall=size.y.div(courses).toVar(),row=floor(y.mul(courses)).toVar(),upFrom=fract(y.mul(courses)).mul(tall).toVar()
        const share=float(0).toVar(),beds=float(0).toVar(),lot=float(0).toVar(),off=vec2(9).toVar()
        const bed=upFrom.sub(select(upFrom.greaterThan(tall.mul(.5)),tall,0)).toVar()
        If(street,()=>{
          const pieces=max(2,floor(size.x.div(1.02).add(.5))).toVar(),along=uv.x.mul(pieces).add(fract(row.mul(.5))).toVar(),long=size.x.div(pieces)
          off.assign(vec2(fract(along.add(.5)).sub(.5).mul(long),bed))
          lot.assign(hash(vec2(floor(along).add(cell.x.mul(pieces)),row.add(seed))))
          share.assign(nearby.mul(one.sub(base)).mul(much))
          // Stones that lean towards each other carry the wall over an opening.
          const bay=openingAt(table,offset.add(int(cell.x.clamp(0,field.w.sub(1))).mul(int(floorNo.add(.5)))).add(int(cell.y))).toVar()
          // They end at a bed, so that the courses beside and above them run on.
          const lintel=bay.z.mul(size.y).toVar(),above=y.mul(size.y).sub(lintel).toVar(),wide=bay.x.mul(size.x).toVar()
          const high=min(ceil(lintel.add(.62).div(tall)),courses).mul(tall).sub(lintel).toVar(),spread=above.mul(.34).add(wide).toVar(),aside=uv.x.sub(.5).mul(size.x).toVar()
          If(bay.x.greaterThan(0).and(above.greaterThan(-.01)).and(high.greaterThan(.3)).and(above.lessThan(high)).and(abs(aside).lessThan(spread)).and(wide.lessThan(1.4)),()=>{
            const stones=max(1,floor(wide.div(.29).add(.4))).mul(2).add(1).toVar(),turn=aside.div(spread).mul(stones).mul(.5).add(stones.mul(.5)).toVar(),inside=fract(turn.add(.5)).sub(.5).mul(spread.mul(2).div(stones))
            off.assign(vec2(inside,above.sub(high)))
            lot.assign(hash(vec2(floor(turn).add(cell.x.mul(31)),seed.add(5))))
            // The keystone stands 4 cm in front of the others and shades the next one.
            const half=spread.div(stones),past=aside.mul(sign(ray.x)).negate().sub(half).toVar(),thrown=abs(ray.x).mul(.04).toVar()
            joints?.shade(smoothstep(fine.x.negate(),fine.x,past).mul(one.sub(smoothstep(thrown.sub(fine.x),thrown.add(fine.x),past))).mul(inSun).mul(share).mul(.7))
            joints?.tint(smoothstep(half.sub(fine.x),half.add(fine.x),abs(aside)).oneMinus().mul(.09).mul(share).add(1))
          })
        }).ElseIf((aged?wp.y.greaterThan(course):ground.not()).and(classic.or(jugend).or(civic)).and(headRoom.mul(size.y).greaterThan(.62)).and(field.w.greaterThan(1.5)),()=>{
          const edge=side.mul(size.x).toVar(),reach=select(fract(row.mul(.5)).lessThan(.25),.66,.44).toVar(),stands=smoothstep(fine.x.negate(),fine.x,reach.sub(edge)).toVar()
          If(edge.lessThan(1),()=>{
            // They stand 3 cm out of the plaster and shade it on the side away from the sun.
            const to=select(wp.x.lessThan(field.w.mul(.5)),1,-1).toVar(),thrown=ray.x.mul(to).negate().max(0).mul(.03).toVar(),past=edge.sub(reach).toVar()
            joints?.shade(smoothstep(fine.x.negate(),fine.x,past).mul(one.sub(smoothstep(thrown.sub(fine.x),thrown.add(fine.x),past))).mul(step(.004,thrown)).mul(inSun).mul(nearby).mul(.9))
            joints?.tint(one.sub(smoothstep(0,.004,past).mul(exp(past.max(0).mul(-34))).mul(.22).mul(nearby)))
            joints?.tilt(vec2(line(abs(past),.01,fine.x).mul(to).mul(.8).mul(nearby),0))
            off.assign(vec2(9,bed))
            lot.assign(hash(vec2(row.add(cell.y.mul(17)),seed.add(select(wp.x.lessThan(1),3,9)))))
            share.assign(stands.mul(nearby))
          })
        })
        If(share.greaterThan(0),()=>{
          // In the shade a joint is dark because the blocks beside it hide most of the sky from it. Its flanks alone would shine in the rain.
          const lie=groove(off.y,.017,.03,ray.y,metre.y),post=groove(off.x,.015,.03,ray.x,metre.x)
          beds.assign(max(lie.open,post.open))
          joints?.tint(mix(1,lot.sub(.5).mul(uneven).add(1).mul(one.sub(beds.mul(mix(.5,.2,inSun)))),share))
          joints?.shade(max(lie.dark,post.dark).mul(inSun).mul(share).mul(SHADED))
          joints?.tilt(vec2(post.lean,lie.lean).mul(mix(.3,.95,inSun)).mul(share))
        })
      }
      // A storey-high precast panel ends at a bay. Brick and older
      // rendered walls keep their continuous piers between the windows.
      If(upperBay.and(nearby.greaterThan(0)),()=>{
        if(aged){}else if(deep){
          // Sealant lies between storey-high panels, and rain has washed the edges of each one.
          const at=vec2(uv.x.sub(step(.5,uv.x)),y.sub(step(.5,y))).mul(size),bed=cut(at.y,.011,metre.y),post=cut(at.x,.011,metre.x)
          const jointed=select(brick.not().and(era.greaterThanEqual(2)),nearby,0).toVar(),upright=select(rectangular,jointed,0).toVar()
          const washed=exp(abs(at.y).mul(-5)).mul(step(at.y,0)).mul(grit(metres.mul(vec2(4.1,.5))).x)
          wall.mulAssign(one.add(glassID.sub(.5).mul(select(prefab,.15,.07)).mul(upright)).sub(max(bed.shade.mul(jointed),post.shade.mul(upright)).mul(.5)).sub(washed.mul(jointed).mul(.24)))
          relief.addAssign(vec2(post.lean.mul(upright),bed.lean.mul(jointed)).mul(.7))
        }else{
          const joint=select(prefab,.017,.009)
          const cross=min(y,one.sub(y)),end=min(uv.x,one.sub(uv.x))
          const bed=line(cross,joint,dd.y),vertical=line(end,joint,dd.x)
          const run=one.sub(smoothstep(.03,.24,one.sub(y))).mul(nearby)
          const weather=select(prefab,1,select(era.equal(3),.38,.73))
          wall.mulAssign(one.sub(run.mul(weather).mul(.32)))
          If(brick.not().and(era.greaterThanEqual(2)),()=>{
            const seam=max(bed,select(rectangular,vertical,0)).mul(one.sub(fade))
            const lip=line(abs(y.sub(.032)),.012,dd.y)
            const tone=glassID.sub(.5).mul(select(prefab,.43,.21))
            // Recessed sealant and a chamfer on the sunward edge. Use
            // the same bay boundaries as the lower wall and the windows.
            const bevel=vec2(select(rectangular,line(abs(uv.x.sub(.029)),.012,dd.x),0),lip)
            relief.addAssign(bevel.mul(.54).mul(one.sub(fade)).mul(nearby))
            wall.mulAssign(one.add(select(rectangular,tone,0).add(lip.mul(.22)).sub(seam.mul(.72)).mul(nearby)))
          })
        }
      })
      // The slabs of a suburb: one to a bay and a storey, with a straight open joint around it, and no two of quite the same grey.
      if(aged)If(homes.and(brick.not()).and(era.greaterThanEqual(2)).and(nearby.greaterThan(0)),()=>{
        // A blind gable is clad in upright tiles, each fired a little differently.
        const clad=bool(false).toVar()
        If(offset.greaterThan(0).and(field.w.greaterThanEqual(.91)).and(wp.y.greaterThanEqual(0)).and(wp.y.lessThan(floorNo)),()=>{
          const code=openingAt(table,offset.add(int(cell.x.clamp(0,field.w.sub(1))).mul(int(floorNo.add(.5)))).add(int(cell.y))).w
          clad.assign(code.greaterThan(.002).and(code.lessThan(.006)))
        })
        If(clad,()=>{
          const module=vec2(.3,.6),spot=metres.div(module).toVar(),at=fract(spot.add(.5)).sub(.5).mul(module).toVar()
          const bed=groove(at.y,.005,.008,ray.y,metre.y),post=groove(at.x,.005,.008,ray.x,metre.x),open=max(bed.open,post.open).toVar()
          const seen=one.sub(smoothstep(.1,.35,max(metre.x,metre.y))),own=hash(floor(spot.add(.5)).add(seed)).sub(.5).mul(.3).mul(seen)
          wall.mulAssign(own.mul(nearby).add(1))
          joints?.tint(mix(vec3(1),vec3(.55),open.mul(nearby)))
          joints?.shade(max(bed.dark,post.dark).mul(inSun).mul(nearby).mul(SHADED))
          joints?.tilt(vec2(post.lean,bed.lean).mul(.6).mul(nearby))
        }).Else(()=>{
          const glazed=offset.greaterThan(0).and(field.w.greaterThanEqual(.91)),long=select(glazed,size.x,3.3).toVar(),tall=select(offset.greaterThan(0),size.y,2.9).toVar()
          const at=vec2(select(glazed,uv.x.mul(size.x),fract(metres.x.div(3.3)).mul(3.3)),select(offset.greaterThan(0),y.mul(size.y),fract(metres.y.div(2.9)).mul(2.9))).toVar()
          const near=vec2(select(at.x.greaterThan(long.mul(.5)),at.x.sub(long),at.x),select(at.y.greaterThan(tall.mul(.5)),at.y.sub(tall),at.y)).toVar()
          const bed=groove(near.y,.014,.03,ray.y,metre.y),post=groove(near.x,.012,.03,ray.x,metre.x)
          const own=hash(vec2(floor(select(glazed,wp.x,metres.x.div(3.3))),floor(select(offset.greaterThan(0),wp.y,metres.y.div(2.9)))).add(seed)).sub(.5).toVar()
          const open=max(bed.open,post.open).toVar()
          wall.mulAssign(own.mul(select(prefab,.13,.06)).mul(nearby).add(1))
          // Some joints have a new strip of sealant, some an old one that has shrunk and lets the dark show, and all of them shed water.
          const strip=hash(vec2(floor(wp.y.add(.5)).mul(3),floor(wp.x.add(.5)).add(seed).add(select(bed.open.greaterThan(post.open),40,9)))),sealed=mix(vec3(.2,.195,.19),mix(vec3(.4,.39,.37),vec3(.62,.6,.56),step(.72,strip)),smoothstep(.3,.6,strip))
          joints?.tint(mix(vec3(1),sealed,open.mul(nearby)))
          shed(nearby.greaterThan(.5),tall.sub(at.y),mix(.22,.6,strip))
          joints?.shade(max(bed.dark,post.dark).mul(inSun).mul(nearby).mul(SHADED))
          joints?.tilt(vec2(post.lean,bed.lean).mul(.9).mul(nearby))
        })
      })
      // A ledge that stands out by `out` metres: its face, the dark line under it, and the shadow that it throws down the wall.
      const ledge=(down:F,tall:F,out:F,colour:V3,span:F,built=false)=>{
        const along=span.mul(nearby).toVar()
        const face=smoothstep(fine.y.negate(),fine.y,down).mul(one.sub(smoothstep(tall.sub(fine.y),tall.add(fine.y),down))).mul(along).toVar()
        joints?.cover(face)
        const below=down.sub(tall).toVar(),reach=out.mul(clamp(ray.y,.25,deep?4:3)).toVar()
        const under=smoothstep(fine.y.negate(),fine.y,below).mul(along).toVar()
        sunShare.mulAssign(one.sub(under.mul(one.sub(smoothstep(reach.mul(.82),reach.mul(1.06).add(fine.y),below))).mul(inSun).mul(aged?SHADED:.9)))
        wall.mulAssign(one.sub(under.mul(exp(max(below,0).div(out.mul(deep?-1.1:-1.48)))).mul(aged?.24:deep?.5:.86)))
        if(deep)relief.y.addAssign(line(abs(down.sub(.012)),.012,fine.y).sub(line(abs(below.add(.012)),.012,fine.y)).mul(.6).mul(along))
        // A surveyed house has the ledge itself in stone, so only its shade is painted.
        if(aged){
          // Sheet metal covers the top of it, and folds a finger's width down over the edge.
          if(!built)wall.assign(mix(wall,mix(colour.mul(smoothstep(0,tall,down).mul(-.3).add(1)),vec3(.105,.11,.115),line(down,.026,fine.y)),face))
          shed(along.greaterThan(.5),below,out.mul(3.6).clamp(.35,1))
        }else if(!built)wall.assign(mix(wall,colour.mul(smoothstep(0,tall,down).mul(-.22).add(1.12)),face))
      }
      // An office hangs its stone in slabs with open joints. The piers between the windows stand in front of the panels above and below them,
      // the foot is of granite, and sheet metal covers the top.
      if(aged)If(metal.and(nearby.greaterThan(0)),()=>{
        // Cassettes of folded sheet divide a bay and a storey evenly, so that they meet the windows.
        const glazed=offset.greaterThan(0).and(field.w.greaterThanEqual(.91)),big=select(glazed,size,vec2(3,3.2)).toVar(),parts=max(vec2(1),floor(big.div(vec2(1.3,.85)).add(.5))).toVar()
        const place=select(glazed,wp,metres.div(big)).mul(parts).toVar(),own=floor(place).toVar(),each=big.div(parts).toVar(),a=hash(own.add(seed)).toVar(),b=hash(own.mul(3).add(seed).add(77)).toVar()
        const sheet=metalWall(grit,metres,fract(place).sub(.5).mul(each),each,metre,a,b)
        wall.mulAssign(mix(1,sheet.tone,nearby))
        joints?.tint(mix(vec3(1),vec3(.3),sheet.open.mul(nearby)))
        relief.addAssign(sheet.lean.mul(nearby))
        // Painted sheet shows a soft, bent picture of the sky, and that is what gives its dents away.
        const bent=normalize(n.add(vec3(n.z.negate().mul(relief.x),relief.y,n.x.mul(relief.x)))),seen=reflect(v.negate(),bent),edge=one.sub(clamp(dot(bent,v),0,1))
        glow.addAssign(mix(skyMid.mul(.35),skyTop,smoothstep(-.1,.55,seen.y)).mul(pow(edge,4).mul(.7).add(.045)).mul(one.sub(night.mul(.85))).mul(one.sub(sheet.open)).mul(nearby))
        shed(nearby.greaterThan(.5),one.sub(fract(place.y)).mul(each.y),float(.16))
        ledge(headRoom.mul(size.y).sub(.01),float(.2),float(.12),vec3(.16,.165,.17),one)
      }).ElseIf(style.equal(11).and(brick.not()).and(offset.greaterThan(0)).and(nearby.greaterThan(0)),()=>{
        const rows=max(3,floor(size.y.div(.78).add(.5))).toVar(),tall=size.y.div(rows).toVar(),row=floor(y.mul(rows)).toVar(),up=fract(y.mul(rows)).mul(tall).toVar()
        const bay=openingAt(table,offset.add(int(cell.x.clamp(0,field.w.sub(1))).mul(int(floorNo.add(.5)))).add(int(cell.y))).toVar()
        const aside=uv.x.sub(.5).mul(size.x).toVar(),half=bay.x.mul(size.x).add(.05).toVar(),off=abs(aside).sub(half).toVar(),panel=smoothstep(fine.x.negate(),fine.x,off).oneMinus().toVar()
        const deepSet=select(bay.x.greaterThan(0).and(size.x.mul(.5).sub(half).greaterThan(.16)),nearby,0).toVar()
        // One slab to a pier, and two to a panel that is wider than 1.8 m.
        const post=min(select(off.greaterThan(0),size.x.mul(.5).sub(abs(aside)),abs(off)),select(half.greaterThan(.9).and(off.lessThan(0)),abs(aside),9)).toVar()
        const bed=groove(up.sub(select(up.greaterThan(tall.mul(.5)),tall,0)),.007,.035,ray.y,metre.y),joint=groove(post,.007,.035,ray.x,metre.x)
        const own=hash(vec2(row.add(cell.y.mul(rows)),cell.x.mul(4).add(select(off.greaterThan(0),1,2)).add(step(0,aside).mul(2)).add(seed))).sub(.5).toVar()
        const open=max(bed.open,joint.open).toVar()
        wall.mulAssign(own.mul(.17).add(1).mul(one.sub(panel.mul(deepSet).mul(.1))).sub(1).mul(nearby).add(1))
        joints?.tint(one.sub(open.mul(.5).mul(nearby)))
        joints?.shade(max(bed.dark,joint.dark).mul(inSun).mul(nearby).mul(SHADED))
        joints?.tilt(vec2(joint.lean,bed.lean).mul(.7).mul(nearby))
        // A pier stands out by 12 cm and throws its shade over the panel beside it.
        const from=select(ray.x.greaterThan(0),half.sub(aside),half.add(aside)).toVar(),reach=abs(ray.x).mul(.12).toVar()
        sunShare.mulAssign(one.sub(smoothstep(reach.sub(fine.x),reach.add(fine.x),from).oneMinus().mul(step(.004,reach)).mul(panel).mul(deepSet).mul(inSun).mul(SHADED)))
        wall.mulAssign(one.sub(exp(min(off,0).mul(16)).mul(panel).mul(deepSet).mul(.2)))
        relief.x.addAssign(line(abs(off),.014,fine.x).mul(sign(aside)).mul(.7).mul(deepSet))
        const foot=rise.mul(size.y).toVar(),stone=smoothstep(float(.62).sub(fine.y),float(.62).add(fine.y),foot).oneMinus().mul(nearby).mul(select(occupied,0,1)).toVar()
        joints?.cover(stone)
        lay(vec2(1.3,.62),.005,.25,stone)
        relief.y.addAssign(line(abs(foot.sub(.605)),.016,fine.y).mul(.7).mul(stone))
        ledge(headRoom.mul(size.y).sub(.01),float(.2),float(.12),vec3(.16,.165,.17),one)
      })
      const stucco=held(aged?mix(vec3(.72,.67,.58),wall,.8).mul(.9):mix(vec3(.94,.895,.807),wall,deep?.61:.38))
      const surveyed=held(detailed.and(abs(flag).greaterThan(1.5)))
      if(deep){
        If(detailed.and(known).and(grounded.not()).and(wood.not()),()=>{
          // The height of the eaves follows the ground line. Few walls end at a whole number of storeys.
          const at=clamp(wp.x,0,field.w.sub(.001)).toVar(),bays=int(field.w.add(.5))
          const l=openingAt(table,offset.add(bays.mul(int(floorNo.add(.5)).add(1))).add(int(at))).toVar()
          const top=mix(l.x.mul(256).add(l.y),l.z.mul(256).add(l.w),fract(at)).mul(64/257).sub(wp.y).mul(size.y).toVar(),rich=select(old,1.2,select(historic.or(civic),.8,.45)).toVar()
          If(l.x.add(l.y).greaterThan(0).and(top.greaterThan(-.2)).and(top.lessThan(4)),()=>{
            If(surveyed,()=>{ledge(top,float(.37),select(old,.84,.52),stucco,one,true)}).Else(()=>{
              // The old streets have a deep cornice on a smaller moulding.
              If(old,()=>{ledge(top.sub(.53),float(.11),float(.16),stucco,step(.53,top))})
              ledge(top,rich.mul(.34),rich.mul(.5),stucco,one)
            })
          })
          // A dressed stone shop storey below a rendered upper wall. Surveyed
          // windows and shop interiors are cut into this surface afterwards.
          // A basement can put the first visible floor a full storey
          // above the building datum. Align the coping with the next sill.
          // Take the lower end of the wall, so that the stone never steps up in the middle of a front.
          const end=aged?undefined:(bay:Node<'int'>)=>{const g=openingAt(table,offset.add(bays.mul(int(floorNo.add(.5)))).add(bay)).toVar();return min(g.x.mul(256).add(g.y),g.z.mul(256).add(g.w)).div(257).sub(.5).mul(16)}
          const coping=course.toVar()
          if(end)If(funz.or(old),()=>{coping.assign(max(1,floor(min(end(int(0)),end(bays.sub(int(1)))).add(.64)).add(1)))})
          If(funz.and(brick.not()).and(occupied.not()).and(wp.y.lessThan(coping.add(.04))),()=>{
            const clad=smoothstep(0,.04,coping.sub(wp.y)).toVar()
            lay(vec2(1.18,.54),.005,aged?.6:.3,clad.mul(nearby).mul(one.sub(base)),skin?select(skin.on,skin.paint.mul(shaded),mix(quarry,wall.mul(.7),.22)):mix(quarry,wall.mul(.7),aged?.22:.5),aged)
            if(skin)If(skin.on,()=>{
              skin.stone.assign(clad)
              relief.addAssign(skin.lean)
              rough.assign(mix(rough,skin.rough,skin.dirt))
            })
            if(aged)If(nearby.greaterThan(0),()=>{blocks(held(float(1)).greaterThan(0),clad,.24)})
            if(aged)ledge(coping.sub(wp.y).mul(size.y),float(.165),float(.12),stucco,one,true)
            else ledge(coping.sub(wp.y).mul(size.y),float(.17),float(.22),stucco,one)
          })
          // Rendered functionalist fronts have a plain upper wall.
          // Recess the shallow expansion joints where storeys meet,
          // keeping the broad plaster panels above the stonework.
          If(funz.and(brick.not()).and(wp.y.greaterThan(coping)),()=>{
            const rise=wp.y.sub(coping).mul(size.y)
            const bed=cut(fract(wp.y).mul(size.y).sub(.19),.012,metre.y)
            wall.mulAssign(one.sub(bed.shade.mul(.4).add(exp(rise.mul(-3)).mul(.14)).mul(nearby)))
            relief.y.addAssign(bed.lean.mul(.6).mul(nearby))
          })
          // Recesses between projecting piers catch skylight at the
          // sunward arris. Stop them at the string course and the eaves.
          If(old.and(brick.not()).and(wp.y.greaterThan(1)).and(field.w.greaterThan(1)),()=>{
            const edge=min(uv.x,one.sub(uv.x)).mul(size.x)
            const pier=select(funz,.24,.17)
            const face=line(edge,pier,fine.x)
            const off=edge.sub(pier).toVar(),side=select(uv.x.lessThan(.5),1,-1).toVar()
            const extent=smoothstep(0,.08,wp.y.sub(coping)).mul(smoothstep(.07,.17,headRoom)).mul(nearby).toVar()
            // It stands out by 5 cm: one return faces the sun and the other throws a narrow shadow.
            const reach=ray.x.mul(side).negate().max(0).mul(.05).toVar(),beside=one.sub(face)
            sunShare.mulAssign(one.sub(beside.mul(one.sub(smoothstep(reach.mul(.85),reach.mul(1.05).add(fine.x),off))).mul(step(.001,reach)).mul(inSun).mul(extent).mul(.9)))
            wall.mulAssign(one.sub(exp(max(0,off).mul(-14)).mul(beside).mul(.2).mul(extent)))
            wall.assign(mix(wall,stucco,extent.mul(face).mul(.3)))
            relief.x.addAssign(line(abs(off),.012,fine.x).mul(side).mul(.7).mul(extent))
          })
          If(surveyed.not().and(classic).and(ground.not()).and(headRoom.greaterThan(.5)),()=>{
            ledge(float(.225).sub(y).mul(size.y),float(.13),float(.14),stucco,one)
          })
          // The street floor ends in a string course.
          // Where it is a model, the wall has its shade and what comes off it.
          if(aged)If(belted.and(funz.not()),()=>{ledge(coping.sub(wp.y).mul(size.y).add(.085),float(.165),float(.1),stucco,one,true)})
          If(surveyed.not().and(belted.not()).and(historic.or(civic).or(funz)).and(floorNo.greaterThan(2.5)),()=>{ledge(one.sub(wp.y).mul(size.y).add(.02),float(.18),float(.16),stucco,step(stoneTop,.93))})
        })
      }
      If(tower.not().and(wood.not()).and(dist.lessThan(138)).and(deep?grounded.and(surveyed.not()):bool(true)),()=>{
        // Without surveyed eaves use the top of the drawn wall and the band above the shops.
        const top=headRoom.mul(size.y),extent=initialLevel.compact?one:one.sub(smoothstep(82,138,dist))
        ledge(top,float(.26),select(historic.or(civic),.46,.24),stucco,extent)
        If(historic.or(civic).or(funz),()=>{ledge(one.sub(wp.y).mul(size.y).add(.02),float(.15),float(.19),stucco,extent)})
      })
      // The bands over the edges of the floors are thin models that cast no shadow into the map, where it would break into teeth. What comes off
      // them runs down where two slabs meet and by the corners, from some of the joints more than from others.
      if(aged)If(banded.and(nearby.greaterThan(0)),()=>{
        const edge=ceil(wp.y.sub(float(BAND).div(size.y))).toVar(),joint=floor(wp.x.add(.5)).toVar()
        If(edge.greaterThan(select(fract(house.x.mul(32)).greaterThan(.25),1.5,.5)).and(edge.lessThan(floorNo.sub(.5))),()=>{
          const from=abs(wp.x.sub(joint)).mul(size.x),lot=hash(vec2(joint.add(seed),edge)),down=edge.sub(wp.y).mul(size.y).add(BAND).toVar(),above=drain.toVar()
          ledge(down,float(BAND*2),float(.09),stucco,one,true)
          gush.addAssign(one.sub(smoothstep(.04,.34,from)).mul(lot.mul(.9).add(.1)).mul(select(drain.lessThan(above),1,0)))
        })
      })
      if(!rooms)If(works.or(office).and(streetView.greaterThan(0)),()=>{
        const top=headRoom.mul(size.y)
        const belt=one.sub(wp.y).mul(size.y)
        const down=min(top,select(belt.greaterThan(0),belt,99))
        const shade=one.sub(smoothstep(.04,.48,down)).mul(smoothstep(.015,.07,down))
        wall.mulAssign(one.sub(shade.mul(.66).mul(streetView)))
      })
      if(!rooms)If(old.and(clearWall.greaterThan(0)),()=>{
        // The shop storey has six courses of stone below the plaster.
        const upper=smoothstep(.94,1.03,wp.y)
        const lift=fract(wp.y.mul(6))
        const bed=line(min(lift,one.sub(lift)),.038,dd.y.mul(6))
        const stone=vec3(.48,.43,.38).mul(one.sub(bed.mul(.65)))
        wall.mulAssign(mix(vec3(1),stone,one.sub(upper).mul(clearWall)))
        // The outer lip catches sky, the recess underneath remains in shade.
        const top=headRoom.mul(size.y)
        const belt=one.sub(wp.y).mul(size.y).add(.2)
        const down=min(top,select(belt.greaterThan(0),belt,top))
        const shade=one.sub(smoothstep(.23,.94,down)).mul(smoothstep(.12,.2,down))
        const lip=line(abs(down.sub(.08)),.075,fine.y)
        wall.mulAssign(one.add(lip.mul(1.42).sub(shade.mul(.85)).mul(clearWall)))
        // One raised pier between bays with a lit and a shaded return.
        const pier=min(uv.x,one.sub(uv.x))
        const side=sign(uv.x.sub(.5))
        const shoulder=line(abs(pier.sub(.085)),.031,dd.x)
        const raised=line(pier,.078,dd.x)
        wall.mulAssign(one.add(raised.mul(.19).sub(shoulder.mul(side.mul(.57).add(.24))).mul(upper).mul(clearWall)))
      })
      const inBay=style.notEqual(0).and(wp.y.greaterThanEqual(0)).and(wp.y.lessThan(floorNo)).and(field.w.greaterThanEqual(.91)).and(headRoom.greaterThanEqual(.05))
        .and(cell.x.greaterThanEqual(0)).and(cell.x.lessThan(field.w)).and(occupied.not())
      const blindWall=bool(false).toVar()
      If(inBay,()=>{
        const pick=(...rows:readonly (readonly [Yes,Number])[])=>(last:number)=>
          rows.reduceRight<F>((rest,[when,value])=>select(when,value as F,rest),float(last)).toVar()
        const halfW=pick([shop,.417],[office,.441],[works,.348],[historic,.244],[funz,.301],[tower,.319],[wood,.242],[civic,.258])(.284)
        const sill=pick([shop,.103],[balcony,.13],[works,.40],[office,.205])(.225)
        const lintel=pick([shop,.85],[civic,.812],[jugend,.824],[historic,.777],[office,.871])(.766)
        If(flag.lessThan(-.5),()=>{
          halfW.mulAssign(.80)
          sill.addAssign(.057)
        })
        const entry=ground.and(grounded.not()).and(abs(cell.x.sub(floor(field.w.mul(.51)))).lessThan(.1)).toVar()
        If(entry,()=>{
          sill.assign(.012)
          halfW.assign(select(shop,.32,.284))
        })
        const rhythm=float(0).toVar(),plain=bool(false).toVar(),there=bool(true).toVar()
        If(offset.greaterThan(int(0)),()=>{
          const bay=openingAt(table,offset.add(int(cell.x).mul(int(floorNo.add(.5)))).add(int(cell.y))).toVar()
          there.assign(bay.x.greaterThan(0))
          // A raised sill or a wall cut can leave room only for the glass.
          plain.assign(bay.w.greaterThan(.25).and(bay.w.lessThan(.4)))
          shop.assign(shop.and(plain.not()))
          balcony.assign(balcony.and(bay.y.greaterThan(sill.add(.005)).or(plain).not()))
          halfW.assign(bay.x)
          sill.assign(bay.y)
          lintel.assign(bay.z)
          rhythm.assign(bay.w)
          entry.assign(entry.and(rhythm.lessThan(.01)))
          // A door starts within a few centimetres of the soil. Windows do not.
          If(grounded.and(ground),()=>{entry.assign(sill.lessThan(soil.add(.1)).and(sill.lessThan(.2)))})
          // A door on another floor, or away from the middle of the wall, has its own mark.
          If(rhythm.greaterThan(.04).and(rhythm.lessThan(.055)),()=>{
            entry.assign(true)
            shop.assign(false)
            balcony.assign(false)
          })
        })
        If(there,()=>{window()}).Else(()=>{blindWall.assign(true)})
        function window(){
          // The granite ends at doors and shop windows.
          if(deep)If(shop.or(entry),()=>{wall.assign(mix(wall,bare,base.mul(line(x,halfW.add(.02),dd.x))))})
          if(!deep){
            // Water leaves the ends of each sill and streaks the render below.
            If(ground.not().and(balcony.not()).and(uv.y.lessThan(sill)).and(dist.lessThan(65)),()=>{
              const ends=line(abs(x.sub(halfW).sub(.012)),noise(metres.mul(vec2(7,.9))).mul(.02).add(.022),dd.x.add(.012))
              const below=sill.sub(uv.y).mul(3.2),dirt=noise(vec2(metres.x.mul(13),metres.y.mul(.35)).add(seed))
              const stain=one.sub(fade).mul(ends.mul(.26).add(step(x,halfW).mul(.13).mul(dirt))).mul(exp(below.mul(-2.1))).mul(select(tower,.5,1))
              wall.mulAssign(one.sub(initialLevel.compact?stain:stain.mul(one.sub(smoothstep(33,65,dist)))))
            })
          }
          const arched=civic.or(historic).and(ground.or(jugend.and(headRoom.lessThan(1.01)))).toVar()
          // The top of a door leaf stays level under an arch.
          const level=lintel.toVar()
          If(arched,()=>{
            const a=clamp(x.div(halfW),0,1).toVar()
            lintel.subAssign(one.sub(sqrt(max(0,one.sub(a.mul(a))))).mul(.175))
          })
          const edge=vec2(halfW.sub(x),min(y.sub(sill),lintel.sub(y))).toVar()
          const far=deep?smoothstep(.09,.34,dd.x.add(dd.y)).toVar():float(0)
          const inner=(deep?repeated(uv.x,dd.x.mul(.9),float(.5).sub(halfW),halfW.mul(2)).mul(repeated(y,dd.y.mul(.9),sill,max(lintel.sub(sill),.01)))
            :smoothstep(dd.x.negate(),dd.x,edge.x).mul(smoothstep(dd.y.negate(),dd.y,edge.y))).toVar()
          const plaster=historic.or(civic).and(brick.not()).and(plain.not()).toVar()
          /** A window that has a model close by. All that is painted for it agrees with that. */
          const joined=aged?age.greaterThan(.5).and(shop.or(entry).or(balcony).or(rhythm.greaterThan(.07).and(rhythm.lessThan(.09))).not()).toVar():undefined
          const rim=select(plaster.or(funz.and(plain.not())),vec2(.16).div(size),select(wood,vec2(.021,.016),vec2(0))).toVar()
          if(joined)If(joined,()=>{rim.assign(vec2(mouldingOf(age)).div(size))})
          const outer=smoothstep(dd.x.negate(),dd.x,edge.x.add(rim.x)).mul(smoothstep(dd.y.negate(),dd.y,edge.y.add(rim.y)))
          joints?.cover(max(inner,outer))
          const crown=max(0,outer.sub(inner)).mul(far.mul(-.6).add(1)).toVar()
          // Keep stair bays aligned from floor to floor. All finishes stay on
          // the admitted wall, including the return beside a recessed balcony.
          const facade=mod(seed,7).toVar()
          const byHouse=(a:V3,b:V3,c:V3)=>select(facade.lessThan(3),a,select(facade.lessThan(5),b,c))
          If(rhythm.greaterThan(.5).and(rhythm.lessThan(.8)),()=>{
            // A stair window with a model has a frame of its own and needs no coloured field.
            if(aged)return
            const tile=byHouse(vec3(.105,.181,.177),vec3(.257,.14,.091),vec3(.258,.279,.268))
            // The strip runs from the sill of the lowest stair window to the head of the highest one.
            const stair=(by:number)=>{const w=openingAt(table,offset.add(int(cell.x).mul(int(floorNo.add(.5)))).add(int(cell.y).add(int(by)))).w;return w.greaterThan(.5).and(w.lessThan(.8))}
            const low=select(cell.y.greaterThan(.5).and(stair(-1)),-1,sill.sub(.055)).toVar(),high=select(headRoom.add(y).greaterThan(1.5).and(stair(1)),2,lintel.add(.055)).toVar()
            const strip=line(x,halfW.add(.039),dd.x).mul(smoothstep(low.sub(dd.y),low.add(dd.y),y)).mul(one.sub(smoothstep(high.sub(dd.y),high.add(dd.y),y))).toVar()
            wall.assign(mix(wall,tile.mul(y.mul(.4).add(.74)),strip.mul(one.sub(fade)).mul(.79)))
            if(!deep)wall.mulAssign(one.sub(strip.mul(.26).mul(line(abs(y.sub(lintel).sub(.028)),.02,dd.y))))
          }).ElseIf(ground.not().and(office).and(plain.not()),()=>{
            const backing=line(x,halfW.add(.018),dd.x).toVar()
            wall.assign(mix(wall,select(facade.lessThan(3),vec3(.095,.145,.16),vec3(.226,.217,.207)),backing.mul(one.sub(fade)).mul(.79)))
            wall.mulAssign(line(abs(y.sub(sill).add(.021)),.012,dd.y).mul(.26).mul(backing).add(1))
          }).ElseIf(balcony,()=>{
            const recess=line(x,.425,dd.x).mul(line(abs(y.sub(.494)),.448,dd.y)),side=smoothstep(.29,.419,x)
            wall.mulAssign(one.sub(recess.mul(side.mul(.25).add(y.mul(.18)).add(.31)).mul(one.sub(fade))))
          })
          // Moulded lintels and sill caps. Relief is dark on the underside.
          const trim=select(brick,vec3(.555,.465,.37),initialLevel.compact?mix(vec3(.94,.895,.807),wall,.43):aged?limed(wall):mix(vec3(.72,.67,.58),wall,.5)).toVar()
          const moulded=plaster.or(wood).or(funz.and(plain.not()))
          If(joined?select(joined,rim.x.mul(size.x).greaterThan(.1),moulded):moulded,()=>{
            const cap=line(abs(y.sub(sill).add(.038)),.015,dd.y).mul(line(x,halfW.add(.071),dd.x))
            const shadow=line(abs(y.sub(sill).add(.065)),.016,dd.y).mul(line(x,halfW.add(.058),dd.x))
            // The four-centimetre lip casts a narrow shadow outside
            // the jamb and leaves the original arch visible above the glass.
            const shadowEdge=edge.add(rim).mul(size).toVar()
            const foot=min(shadowEdge.x,shadowEdge.y)
            const shade=smoothstep(-.044,0,foot).mul(one.sub(outer)).mul(one.sub(fade))
            wall.mulAssign(one.sub(shade.mul(deep?.12:.29)))
            wall.assign(mix(wall,trim,deep?crown.mul(.9):max(cap,crown.mul(.94))))
            if(!deep)wall.mulAssign(one.sub(shadow.mul(.29)))
            If(classic.and(ground.not()),()=>{
              const over=select(facade.lessThan(3),lintel.add(.054),lintel.add(.071).sub(x.mul(.132))
                .sub(select(facade.greaterThanEqual(5),x.mul(x).mul(.41),0))).toVar()
              const wide=line(x,halfW.add(.054),dd.x).toVar()
              if(deep)If(surveyed.not(),()=>{ledge(over.add(.024).sub(y).mul(size.y),float(.15),float(.13),trim,wide.mul(one.sub(fade)))})
              else{
                wall.assign(mix(wall,trim,line(abs(y.sub(over)),.024,dd.y).mul(wide)))
                wall.mulAssign(one.sub(wide.mul(.19).mul(line(abs(y.sub(over).add(.028)),.012,dd.y))))
              }
            })
            If(arched.and(headRoom.greaterThan(.4)),()=>{
              const key=line(x,max(y.sub(lintel),0).mul(.048).add(.039),dd.x).mul(line(abs(y.sub(lintel).sub(.042)),.044,dd.y))
              joints?.cover(key.mul(one.sub(fade)))
              wall.assign(mix(wall,trim.mul(1.17),key.mul(one.sub(fade)).mul(.75)))
            })
          }).Else(()=>{
            // Soldier bricks span the opening. The mortar follows the arch
            // and stays within the course instead of edging the whole bay.
            If(brick.and(entry.or(shop).or(balcony).or(plain).not()),()=>{
              const above=y.sub(lintel).mul(size.y).toVar()
              const span=halfW.add(float(.09).div(size.x))
              const course=line(abs(above.sub(.12)),.119,dd.y.mul(size.y)).mul(line(x,span,dd.x)).mul(one.sub(fade))
              const joint=line(abs(fract(x.mul(size.x).div(.089)).sub(.5)),.052,dd.x.mul(size.x).div(.089))
              wall.assign(mix(wall,mix(wall.mul(.83),vec3(.31,.28,.24),joint.mul(.72)),course))
            })
            if(!deep){
              // A strip of zinc on the sill, with its shade on the render below.
              const flash=line(x,halfW.add(.026),dd.x).mul(select(shop.or(entry).or(balcony).or(office),0,1)).mul(one.sub(fade)).toVar()
              wall.assign(mix(wall,vec3(.47,.49,.49),line(abs(y.sub(sill).add(.013)),.009,dd.y).mul(flash).mul(.85)))
              wall.mulAssign(one.sub(line(abs(y.sub(sill).add(.036)),.013,dd.y).mul(flash).mul(.34)))
            }
          })
          if(joined)If(joined.and(y.lessThan(sill.add(.02))),()=>{
            const lip=line(abs(sill.sub(y).mul(size.y).sub(.02)),.026,fine.y).mul(line(x,halfW.add(sillOf(age).div(size.x)),dd.x)).mul(one.sub(fade))
            joints?.cover(lip)
            wall.assign(mix(wall,vec3(.24,.255,.265),lip))
          })
          if(aged)If(dist.lessThan(75).and(shop.or(entry).or(balcony).or(office).not()),()=>{
            // The surround and the bench of the sill stand on the wall here. Their weight shows in the corner between them and in the
            // dark below, where the rain drips past.
            const heavy=select(plaster,1,.4),close=one.sub(smoothstep(45,75,dist)).toVar(),rimmed=select(plaster,.15,.02)
            const gap=length(max(edge.negate().mul(size).sub(rimmed),0)),down=sill.sub(y).mul(size.y).sub(select(plaster,.14,.03)).toVar()
            const span=line(x,halfW.add(float(.17).div(size.x)),fine.x.add(.03).div(size.x))
            const under=exp(max(0,down).mul(-7)).mul(step(0,down)).mul(span)
            wall.mulAssign(one.sub(max(exp(gap.mul(-13)).mul(.34).mul(one.sub(inner)),under.mul(.62)).mul(heavy).mul(close)))
          })
          if(deep){
            If(detailed.and(surveyed.not()).and(shop.not()).and(entry.not()).and(balcony.not()).and(y.lessThan(sill)),()=>{
              ledge(sill.sub(y).mul(size.y),float(.085),float(.165),stucco,line(x,halfW.add(float(.07).div(size.x)),dd.x).mul(one.sub(fade)))
            })
            If(surveyed.and(shop.not()).and(entry.not()).and(balcony.not()).and(y.lessThan(sill)),()=>{
              ledge(sill.sub(y).mul(size.y),float(.14),float(.16),stucco,line(x,halfW.add(float(.155).div(size.x)),dd.x).mul(one.sub(fade)),true)
            })
          }
          if(aged)If(dist.lessThan(150).and(shop.or(entry).or(balcony).not()),()=>{
            // Rain leaves a sill at its two ends, and runs on down to the head of the window below.
            const lower=y.greaterThan(lintel).toVar(),down=select(lower,sill.add(one.sub(y)),sill.sub(y)).mul(size.y).toVar()
            shed(x.sub(halfW).mul(size.x).lessThan(.45).and(y.lessThan(sill).or(lower.and(headRoom.add(y).greaterThan(1.3)))),down,float(1),x.sub(halfW).mul(size.x).sub(.1),
              // The run below the window above goes on in this bay, so it goes by the number of that window.
              fract(hash(address.add(vec2(0,select(lower,1,0)))).mul(select(uv.x.greaterThan(.5),13.7,29.3))))
            If(dist.lessThan(40).and(brick.or(wood).not()),()=>{
              // A house settles, and its plaster breaks from the corners of the windows.
              const top=y.greaterThan(lintel.sub(.02)),lot=fract(glassID.mul(select(uv.x.greaterThan(.5),13.7,29.3)).add(select(top,0,.31))).toVar()
              const crack=cornerCrack(grit,vec2(x.sub(halfW).mul(size.x),select(top,y.sub(lintel),sill.sub(y)).mul(size.y)),lot,max(metre.x,metre.y)).mul(step(lot,.24)).mul(select(metal,0,1)).mul(smoothstep(28,40,dist).oneMinus())
              wall.mulAssign(one.sub(crack.mul(.72)))
            })
          })
          else if(deep)If(dist.lessThan(91).and(y.lessThan(sill)).and(shop.or(entry).or(balcony).or(office).not()),()=>{
            // Rain runs off the two ends of the sill and takes the soot along.
            const down=sill.sub(y).mul(size.y).toVar(),off=abs(x.sub(halfW).mul(size.x).sub(.05).add(wash.mul(.12)))
            const run=one.sub(smoothstep(.01,fine.x.add(.13),off)).add(line(x,halfW,dd.x).mul(.3)),reach=glassID.mul(1.1).add(.5)
            const soot=grit(metres.mul(vec2(14,.9)).add(seed)).x.mul(1.3).sub(.15).max(0)
            wall.mulAssign(one.sub(vec3(.42,.45,.49).mul(run.mul(soot).mul(exp(down.div(reach).negate())).mul(smoothstep(.04,.2,down)).mul(worn).mul(one.sub(smoothstep(50,91,dist))))))
          })
          if(!deep){
            // A folded front edge catches the sky. The projecting sill leaves a drip line
            // below it, even when the sun is behind the house.
            If(dist.lessThan(91).and(shop.or(entry).or(balcony).or(office).not()),()=>{
              const down=sill.sub(y).mul(size.y).toVar()
              const span=line(x,halfW.add(float(.105).div(size.x)),dd.x).mul(one.sub(smoothstep(38,91,dist)))
              // Water runs from the two ends of the projecting sill.
              const offset=x.sub(halfW).mul(size.x)
              const stain=one.sub(smoothstep(.018,fine.x.add(.38),abs(offset.sub(.052).add(wash.mul(.18)))))
              // End the run before the next floor resets the window coordinates.
              const reach=sill.mul(size.y).mul(glassID.mul(.33).add(.65))
              const tail=one.sub(smoothstep(reach.mul(.12),reach,down)).mul(smoothstep(.04,.12,down))
              const dirt=noise(metres.mul(vec2(12,1.4)).add(seed)).mul(.46).add(.54)
              wall.mulAssign(one.sub(stain.mul(tail).mul(dirt).mul(worn).mul(.83).mul(one.sub(smoothstep(38,91,dist)))))
              const cast=span.mul(smoothstep(.025,.075,down)).mul(one.sub(smoothstep(.1,.24,down)))
              wall.mulAssign(one.sub(cast.mul(.53)))
              const lip=line(abs(down.sub(.032)),.023,fine.y).mul(span)
              const drip=line(abs(down.sub(.082)),.021,fine.y).mul(span)
              wall.assign(mix(wall,mix(stucco,vec3(.68,.72,.74),.38),lip).mul(one.sub(drip.mul(.49))))
            })
          }
          if(deep)If(dist.lessThan(48).and(shop.or(entry).or(balcony).or(office).or(wood).not()).and(glassID.greaterThan(.3)).and(glassID.lessThan(.58)).and(float(.5).sub(halfW).mul(size.x).greaterThan(.42)),()=>{
            // A fresh air valve beside the window: a small sheet grille with a streak of dust below it.
            const at=vec2(uv.x.sub(.5).mul(size.x).sub(halfW.mul(size.x).add(.3)),lintel.sub(y).mul(size.y).sub(.3)).toVar()
            const plate=line(abs(at.x),.085,fine.x).mul(line(abs(at.y),.085,fine.y)),hole=line(abs(at.x),.066,fine.x).mul(line(abs(at.y),.066,fine.y)).toVar()
            const slats=cos(at.y.mul(6.2831853/.022)).mul(one.sub(smoothstep(.004,.012,fine.y))),shown=one.sub(smoothstep(30,48,dist)).toVar()
            const dust=line(abs(at.x),.07,fine.x.add(.03)).mul(smoothstep(.07,.1,at.y)).mul(exp(at.y.max(0).mul(-2.6))).mul(.2)
            wall.mulAssign(one.sub(dust.mul(shown)))
            joints?.cover(plate.mul(shown))
            wall.assign(mix(wall,mix(mix(wall,vec3(.62,.61,.58),.5),vec3(slats.mul(.09).add(.17)),hole),plate.mul(shown)))
            relief.y.addAssign(slats.mul(hole).mul(shown).mul(.35))
          })
          const postwar=rhythm.greaterThan(.1).and(rhythm.lessThan(.25)).toVar()
          const gallery=rhythm.greaterThan(.07).and(rhythm.lessThan(.09)).toVar()
          const opening=streetView.mul(select(shop.or(entry).or(balcony),0,1)),tint=hash(address.add(53)).toVar()
          /** The glass, its frame and the sides of the opening, over the wall. */
          const glazing=()=>{
            const ang=vec2(dot(v,vec3(n.z,0,n.x.negate())),v.y).div(max(.21,dot(v,n))).toVar()
            // A frame stands 13 cm behind the face of the wall, and only a loggia is a room of its own.
            const setback=select(balcony,.84,select(entry,.32,select(shop,.2,.13)))
            const shallow=shop.or(entry).or(balcony).or(surveyed).not()
            const closeFrame=one.sub(smoothstep(34,63,dist)).mul(select(shallow,1,0)).toVar()
            const depth=mix(.09,setback,nearby).toVar(),slant=ang.toVar()
            if(joined)If(joined,()=>{
              // Whoever looks along the wall sees no glass, only the side of the opening in the light of the lamp.
              slant.mulAssign(max(.21,dot(v,n)).div(max(.07,dot(v,n))))
              depth.assign(depthOf(age))
            })
            const inset=vec2(uv.x,y).sub(slant.mul(depth).div(size)).toVar()
            const reveal=vec2(halfW.sub(abs(inset.x.sub(.5))),min(inset.y.sub(sill),lintel.sub(inset.y))).toVar()
            const pane=smoothstep(dd.x.negate(),dd.x,reveal.x.sub(.028)).mul(smoothstep(dd.y.negate(),dd.y,reveal.y.sub(.028))).toVar()
            const frames=joined&&panesOf(),free=frames&&freeOf({...frames,at:frames.on},age,slant)
            const seen=float(.82).toVar()
            if(joined&&frames&&free)If(joined,()=>{
              reveal.x.assign(frames.half.sub(abs(frames.at.x)).div(size.x))
              const clear=smoothstep(fine.negate(),fine,free.gap)
              pane.assign(clear.x.mul(clear.y))
              seen.mulAssign(free.share)
            })
            if(deep)pane.assign(mix(pane,seen,far))
            const room=hash(address.add(27)).toVar()
            // Each casement hangs in its own frame, so the picture in the glass breaks at the bar between two.
            const across=inset.x.sub(.5).toVar()
            const bar=select(postwar,halfW.mul(.49),select(shop.or(office).or(historic).not().and(glassID.greaterThan(.33)),-.128,0)).toVar()
            const right=across.greaterThan(bar).toVar(),leaf=max(.02,select(right,halfW.sub(bar),halfW.add(bar)).mul(.5)).toVar()
            const at=vec2(across.sub(select(right,bar.add(leaf),bar.sub(leaf))).div(leaf),inset.y.sub(sill).div(max(.1,level.sub(sill))).mul(2).sub(1)).clamp(-1,1).toVar()
            const leaning=held(select(right,vec3(tint,glassID,room),vec3(room,tint,glassID))),drawn=held(select(historic.or(civic).or(wood),1,select(old,.7,.1)))
            if(joined&&frames)If(joined,()=>{
              const leaf=leafOf(frames)
              at.assign(leaf.at)
              leaning.assign(diceOf(leaf.right,vec3(tint,room,glassID)))
              drawn.assign(select(frames.post.greaterThan(0),.1,1))
            })
            const by=lean({at,own:leaning,old:drawn,metres}).mul(one.sub(fade)).toVar()
            /** The window in metres, where the eye meets the wall and where it meets the glass. A pair of them has a pier of the wall between, and each
             * a post of its own. */
            function panesOf(){
              const paired=rhythm.greaterThan(.8),pier=.041,middle=select(paired,halfW.add(pier).mul(.5).mul(sign(uv.x.sub(.5))),0)
              const on=vec2(uv.x.sub(.5).sub(middle),y.sub(sill)).mul(size).toVar()
              return {on,at:on.sub(slant.mul(depth)).toVar(),
                half:select(paired,halfW.sub(pier).mul(.5),halfW).mul(size.x).toVar(),high:level.sub(sill).mul(size.y).toVar(),post:postOf(age).toVar()}
            }
            // A ventilation light that stands ajar sees more of the sky. Its lower edge is hinged to the frame.
            const tilt=deep?select(joined?shop.or(entry).or(office).or(joined):shop.or(entry).or(office),0,step(.76,glassID).mul(step(.54,room)).mul(smoothstep(.585,.62,inset.y)).mul(close)):float(0)
            if(deep)by.y.addAssign(tilt.mul(.3))
            const away=thrown(v,n,by).toVar(),height=max(0,wp.y).mul(size.y)
            const reflected=opposite(u,away,n,height).toVar()
            If(inner.mul(pane).mul(one.sub(fade)).greaterThan(.01),()=>{
              reflected.assign(trueMirror(dist.lessThan(115),surface.add(n.mul(.2)),away,()=>{
                If(dist.lessThan(rooms?106:68),()=>{
                  const near=one.sub(smoothstep(rooms?64:40,rooms?106:68,dist))
                  reflected.assign(mix(reflected,houseView(surface,away,skySeen(u,away),sunDir),near))
                })
                return reflected
              }))
            })
            if(aged)reflected.assign(throughGlass(reflected))
            reflected.addAssign(sunlight.mul(sunBright).mul(glint(max(0,dot(away,sunDir)).toVar(),dd.x.add(dd.y))).mul(2))
            const result=wall.toVar(),aperture=float(0).toVar(),gloss=float(0).toVar(),lamplit=float(0).toVar(),painted=vec3(0).toVar()
            const finish=()=>{
            // In a snowstorm glass mirrors the grey that drives past it, and farther off that is all it shows.
            if(!initialLevel.compact)If(blizzard.on.greaterThan(0),()=>{reflected.assign(mix(reflected,drivenColour(u.hazeTint).mul(.8),blizzard.on.mul(smoothstep(4,60,dist).mul(.45).add(.5))))})
            gloss.assign(twoPanes(facing(v,n)))
            const clear=one.sub(gloss).mul(.88).toVar()
            // Three neighbouring bays belong to the same shop. Far off its shelves show, and close by the street room fills the pane.
            const roomFade=smoothstep(42,65,dist).toVar()
            lamplit.assign(lampShare(u,select(aged?shop:shop.or(office),SHOP,HOME)).mul(u.shutter))
            const inShop=vec2(floor(cell.x.div(3)).add(seed),91)
            const shopBack=float(1).toVar()
            if(deep)If(shop.and(mains.on.greaterThan(0)),()=>{shopBack.assign(comesBack(hash(inShop.add(vec2(0,13))),positionWorld.xz))})
            const {lamp,lit,on}=dressing({shop,office,room,glassID,night:lamplit,trading:trading(inShop).mul(shopBack),awake:u.awake})
            if(aged)If(shop.not(),()=>{
              const seen=roomLamp(u).mul(u.shutter).toVar()
              lit.mulAssign(seen.div(lamplit.max(.0001)))
              lamplit.assign(seen)
            })
            const hung=drapes({at:vec2(across,inset.y.sub(sill)).mul(size).sub(ang.mul(.07)),half:halfW.mul(size.x),high:level.sub(sill).mul(size.y),
              own:vec3(room,tint,glassID),shop:shop.or(entry),office,pixel:deep?fine:dd.mul(size)})
            const drape=(deep?mix(hung.share,.24,far):hung.share).toVar(),cloth=hung.paint.toVar()
            const warmth=mix(vec3(1,.43,.13),vec3(1,.78,.41),tint).toVar()
            windowLight(warmth,lit,{office,tint,room,glassID,fade,drape,lamp,inset,ang,sill,lintel,halfW})
            // Close by the homes have rooms with lamps of many kinds, and each keeps its own from afar.
            if(joined&&frames)If(joined,()=>{
              const {colour,power}=homeLight(vec3(tint,room,glassID),office)
              warmth.assign(colour)
              lit.assign(power.mul(lamplit).mul(on).mul(.62))
              drape.assign(mix(clothOver({...frames,at:frames.at.sub(ang.mul(.245)),own:vec3(tint,room,glassID),office,pixel:fine}),.24,far))
              const blind=room.greaterThan(BLINDS).or(office).toVar(),white=select(blind,glassID.lessThan(.8),room.lessThan(.14))
              cloth.assign(mix(mix(dyeOf(glassID),vec3(.4,.41,.42),select(blind,1,0)),vec3(...CLOTHS[0]),select(white,1,0)))
            })
            If(u.calm.greaterThan(0).and(shop.or(entry).not()),()=>{
              // Blinds hang half down and lamps stand in a corner. Some floors are dark, and the stairs are one thin column.
              const floors=hash(vec2(cell.y.mul(7).add(seed),173)).toVar(),stairs=office.not().and(field.w.greaterThan(4.5)).and(abs(cell.x.sub(floor(field.w.mul(.5)))).lessThan(.1)).toVar()
              const part=select(stairs,.24,glassID.mul(37.7).fract().mul(.5).add(.36)).toVar(),off=select(stairs,0,room.sub(.5).mul(one.sub(part)).mul(1.7)),soft=dd.x.div(halfW).max(.02).toVar()
              const slim=one.sub(smoothstep(part.sub(soft),part.add(soft),abs(across.div(halfW).sub(off)))).toVar()
              // Beyond the size of a window only its mean light counts.
              slim.assign(mix(slim,part,smoothstep(.35,1.1,soft)))
              const up=select(stairs,1,step(select(office,.46,.17),floors)),cool=step(select(office,.62,.86),tint.mul(.6).add(floors.mul(.4)))
              const bulb=select(stairs,vec3(1,.76,.44),mix(mix(vec3(1,.46,.16),vec3(1,.7,.38),room),vec3(.72,.86,1),cool))
              warmth.assign(mix(warmth,bulb,u.calm.mul(.85)))
              const own=select(stairs,lamplit.mul(.3),lit.mul(up).mul(glassID.mul(91.3).fract().mul(.5).add(.3)))
              lit.assign(mix(lit,own.mul(slim),u.calm))
            })
            // The room has a few hundredths of the light outside. What its own lamps add shows only as the street gets dark.
            const inside=vec3(.024,.022,.02).toVar(),lamps=warmth.mul(lit).toVar()
            if(rooms)If(shop.and(carved).and(roomFade.greaterThan(0)).and(entry.not()).and(fade.lessThan(1)),()=>{
              const bay=deep?size:baySize(offset).toVar()
              const sells=min(floor(hash(inShop.add(vec2(0,46))).mul(COMMON)),COMMON-1).toVar()
              const goods=shopRoom({at:vec2(mod(cell.x,3).add(inset.x),inset.y).mul(bay),width:bay.x.mul(3),height:bay.y.mul(lintel.add(.03)),
                slope:ang.negate(),trade:sells,seed:hash(inShop.add(vec2(0,29))).toVar(),pixel:max(dd.x.mul(bay.x),dd.y.mul(bay.y)).mul(1.5).toVar(),
                open:hash(inShop).add(.004).greaterThan(u.closed),time:u.t})
              const share=one.sub(fade)
              inside.assign(mix(inside,goods.day,share))
              lamps.assign(mix(lamps,goods.lamps.mul(mix(vec3(1,.84,.60),vec3(.92,.97,1),step(.8,tint))).mul(lit).mul(2.6),share))
            })
            // The daylight that comes back out of the room.
            const deepDay=joined&&vec3(0).toVar(),sunIn=joined&&float(SUNLIT).toVar()
            if(joined&&frames&&deepDay&&sunIn)If(joined,()=>{
              inside.assign(vec3(0))
              deepDay.assign(vec3(.027))
              const near=smoothstep(66,92,dist).oneMinus().toVar()
              If(near.greaterThan(0).and(inner.mul(pane).greaterThan(.01)),()=>{
                const own=vec3(tint,room,glassID),spot=frames.at.sub(ang.mul(.47)).toVar(),pixel=max(metre.x,metre.y)
                const view=homeRoom({at:spot,size:vec2(frames.half.mul(2),frames.high),slope:ang,own,office,time:u.t,pixel,
                  sun:vec3(dot(sunDir,vec3(n.z,0,n.x.negate())),sunDir.y,dot(sunDir,n))}),beside=nicheOver(spot,frames.half,frames.high,pixel).toVar()
                deepDay.assign(mix(deepDay,mix(view.day,vec3(.05),beside),near))
                sunIn.assign(mix(SUNLIT,view.sunny.add(BOUNCED),near))
                lamps.assign(mix(lamps,mix(view.lamps.mul(lamplit).mul(on),warmth.mul(lit).mul(vec3(.62,.6,.55)).mul(1.37),beside),near))
              })
              deepDay.mulAssign(roomShare(u))
              inside.assign(deepDay)
              lamps.assign(mix(lamps,cloth.mul(warmth).mul(lit).mul(throughCloth(frames.at.x.div(frames.half.max(.1)),frames.at.y.div(frames.high.max(.1)),vec3(tint,room,glassID),u.t,office)).mul(1.37),drape))
            })
            If((joined?entry.not().and(joined.not()):entry.not()).and(dist.lessThan(65)).and(inner.mul(pane).greaterThan(.01)),()=>{
              // The arch masks the room. Keep its blinds and shelves level.
              const span=max(vec2(halfW.mul(2),level.sub(sill)),vec2(.1)).toVar()
              const pixel=dd.div(span).toVar()
              const view=streetRoom(vec2(across.div(span.x).add(.5),inset.y.sub(sill).div(span.y)),ang.mul(select(ground,1,.54)),fullRow,cell.x,
                office.or(ground.and(historic.or(funz))),max(pixel.x,pixel.y),ground.not(),glassID)
              inside.assign(mix(view.day,inside,roomFade))
              lamps.assign(mix(view.lamps.mul(lamplit).mul(on),lamps,roomFade))
            })
            lamps.mulAssign(mix(vec3(1),cloth.mul(hung.through),joined?select(joined,0,drape):drape))
            if(deep)If(mains.on.greaterThan(0).and(shop.or(entry).or(office).not()),()=>{
              const span=max(vec2(halfW.mul(2),level.sub(sill)),vec2(.1)).toVar(),wide=dd.div(span)
              lamps.addAssign(byHand({at:vec2(across.div(span.x).add(.5),inset.y.sub(sill).div(span.y)),own:vec3(tint,room,glassID),up:burning(glassID,one,u.awake.x),
                pixel:max(wide.x,wide.y),time:u.t,place:positionWorld.xz}).mul(drape.mul(.75).oneMinus()))
            })
            const dust=grime(at,noise(metres.mul(vec2(6.1,9.7)).add(seed)),noise(vec2(metres.x.mul(17),metres.y.mul(.8)).add(glassID.mul(31)))).mul(one.sub(fade)).toVar()
            const glass=mix(inside,cloth.mul(joined?select(joined,.16,.3):.3),drape).mul(clear).add(vec3(.52,.49,.43).mul(dust)).toVar()
            const polish=float(1).toVar()
            If(entry,()=>{
              // Two leaves with a light above them. Old houses have panels of dark wood with small panes, new ones tall glass.
              const q=abs(inset.x.sub(.5)).div(halfW).toVar(),t=inset.y.sub(sill).div(max(.1,level.sub(sill))).toVar(),aq=dd.x.div(halfW).toVar(),at=dd.y.mul(1.4).toVar()
              const between=(d:F,lo:F,hi:F,aa:F)=>smoothstep(lo.sub(aa),lo.add(aa),d).mul(one.sub(smoothstep(hi.sub(aa),hi.add(aa),d)))
              const within=(lo:number,hi:number,low:number,high:number)=>between(q,float(lo),float(hi),aq).mul(between(t,float(low),float(high),at))
              const airy=shop.or(newbuild).or(funz.and(facade.greaterThan(3))).toVar()
              const above=within(-.1,.95,.835,.975),panes=select(airy,within(.1,.86,.13,.78),within(.2,.78,.42,.76)).toVar()
              const field=select(airy,0,within(.2,.78,.07,.35)).toVar(),core=select(airy,0,within(.27,.71,.1,.32))
              const ink=mod(seed,5).toVar()
              const timber=select(airy,select(ink.lessThan(2),vec3(.075,.08,.08),select(ink.lessThan(4),vec3(.20,.105,.045),vec3(.30,.31,.30))),
                select(ink.lessThan(1),vec3(.045,.085,.065),select(ink.lessThan(3),vec3(.165,.075,.032),select(ink.lessThan(4),vec3(.13,.035,.028),vec3(.075,.10,.125))))).toVar()
              // The grain runs up the leaf, and the raised field catches light on its rim.
              timber.mulAssign(noise(vec2(metres.x.mul(41),metres.y.mul(2.3))).mul(.32).add(.84))
              timber.mulAssign(one.sub(field.sub(core).mul(.42)).add(core.mul(.10)))
              timber.mulAssign(one.sub(line(q,.012,aq).mul(.7)).mul(one.sub(line(abs(t.sub(.805)),.014,at).mul(.45))))
              const pull=select(airy,within(.075,.125,.36,.62),within(.075,.125,.40,.47)),plate=within(.17,.86,-.1,.05).mul(select(airy,0,1))
              timber.assign(mix(timber,vec3(.52,.40,.20),max(pull,plate.mul(.7))))
              const glazed=max(above,panes).mul(one.sub(fade)).toVar()
              glass.assign(mix(timber,glass,glazed))
              // By day the stairwell is dark behind the glass. At night its light falls from above, brighter in some houses.
              const stairs=vec3(1,.72,.38).mul(lamplit).mul(glassID.mul(.26).add(.17)).mul(mix(.45,1.1,t.clamp(0,1)))
                // In one house of three the stairs have a lamp with a battery.
                .add(deep?vec3(.86,1,.9).mul(batteryAt(positionWorld.xz)).mul(step(glassID,.34)).mul(mix(.02,.1,t.clamp(0,1))):vec3(0))
              // From afar the panes blur into the leaf, and the door keeps the mean of its light.
              lamps.assign(select(shop,lamps,stairs).mul(glazed).add(vec3(1,.72,.38).mul(burns).mul(glassID.mul(.16).add(.16)).mul(fade)))
              polish.assign(glazed.mul(.94).add(.06))
            })
            // On surveyed houses the sash lies in the masonry plane.
            const fitted=step(1.5,abs(flag)).mul(one.sub(smoothstep(65,125,dist))).toVar()
            const sash=mix(inset,uv,fitted).toVar()
            const vertical=line(abs(sash.x.sub(.5).sub(bar)),select(historic.or(wood),.013,select(office,.009,.011)),dd.x).toVar()
            const transom=line(abs(sash.y.sub(select(shop,.727,.61))),.011,dd.y).toVar()
            If(newbuild.and(shop.not()).or(works),()=>{transom.mulAssign(.24)})
            If(office.or(works),()=>{vertical.assign(max(vertical,line(abs(abs(sash.x.sub(.5)).sub(.238)),.009,dd.x)))})
            If(postwar,()=>{
              // A narrow opening light beside the fixed picture window.
              vertical.assign(line(abs(sash.x.sub(.5).sub(halfW.mul(.49))),.017,dd.x))
              transom.mulAssign(smoothstep(.15,.19,inset.x.sub(.5)))
            }).ElseIf(rhythm.greaterThan(.8),()=>{
              // A paired casement with a masonry pier and a common recessed head.
              // The pier stops at the frame instead of running up the whole storey.
              const pier=line(x,.041,dd.x).toVar()
              wall.assign(mix(wall,trim,pier.mul(outer).mul(.26)))
              inner.mulAssign(one.sub(pier))
              vertical.assign(line(abs(abs(inset.x.sub(.5)).sub(.194)),.011,dd.x))
            }).ElseIf(rhythm.greaterThan(.5),()=>{
              vertical.assign(line(abs(sash.x.sub(.5)),.016,dd.x))
              transom.assign(line(abs(inset.y.sub(.52)),.019,dd.y))
            })
            if(deep)If(surveyed.and(shop.not()).and(office.not()).and(arched.not()),()=>{
              vertical.assign(mix(vertical,line(abs(uv.x.sub(.5)),.011,dd.x),fitted))
              transom.assign(mix(transom,line(abs(uv.y.sub(.61)),.011,dd.y),fitted))
            })
            const wooden=joined&&frames&&select(joined,woodOf(frames,age,fine),0).toVar()
            // A door has its own bars.
            If(entry,()=>{vertical.assign(0);transom.assign(0)})
            // The door of a balcony has a wooden panel below its glass.
            If(gallery,()=>{
              // Two leaves with stiles, below a pane that opens on its own.
              const over=line(abs(inset.y.sub(lintel.sub(.17))),.016,dd.y).toVar(),leaves=step(inset.y,lintel.sub(.17))
              vertical.assign(max(over,line(abs(inset.x.sub(.5)),.024,dd.x).mul(leaves)))
              transom.assign(max(line(inset.y,.24,dd.y),line(abs(halfW.sub(abs(inset.x.sub(.5)))),.036,dd.x).mul(leaves)))
            })
            // A ray to the glass crosses the side of a glazing bar before
            // reaching its face at an oblique angle. Sweep its profile over
            // the 32 mm between the two planes.
            const travel=ang.mul(.032).div(size).mul(closeFrame).toVar()
            const bars=max(vertical,transom).toVar()
            const simple=historic.or(civic).and(rhythm.lessThan(.07)).and(shallow)
            const sideBar=line(abs(sash.x.sub(.5).add(travel.x.mul(.5))),abs(travel.x).mul(.5).add(.013),dd.x)
            const crossBar=line(abs(sash.y.sub(.61).add(travel.y.mul(.5))),abs(travel.y).mul(.5).add(.011),dd.y)
            const barEdge=select(simple,max(sideBar,crossBar),0).toVar()
            if(joined&&wooden)If(joined,()=>{bars.assign(wooden);barEdge.assign(0)})
            const muntins=deep?mix(clamp(max(bars,barEdge),0,1),.13,far):clamp(max(bars,barEdge),0,1).mul(one.sub(fade))
            aperture.assign(inner.mul(pane).mul(one.sub(muntins)))
            // Each house has one colour for all its frames: pale paint, green or brown, and dark metal in newer ones.
            const coat=mod(seed,11).toVar()
            const cream=vec3(.62,.54,.42)
            painted.assign(select(coat.lessThan(5),select(wood.or(historic).or(civic),cream,vec3(.60,.585,.54)),select(coat.lessThan(7),vec3(.205,.105,.052),select(coat.lessThan(9),vec3(.085,.135,.105),vec3(.40,.385,.35)))))
            const frame=select(joined?joined.not().and(entry.or(shop).or(tower).or(works)):entry.or(shop).or(tower).or(works),vec3(.064,.062,.06),painted).mul(one.sub(max(0,barEdge.sub(bars)).mul(.56)))
            const lining=wall.mul(.36).toVar(),shaded=float(1).toVar(),shine=float(1).toVar()
            If(dist.lessThan(extended?260:182),()=>{
              // The four sides of the opening: the head lies in shade, the sill is a pale ledge, and one jamb takes the sun.
              const over=lintel.sub(inset.y),under=inset.y.sub(sill),ends=vec2(halfW).add(vec2(1,-1).mul(inset.x.sub(.5))).toVar()
              if(joined&&frames)If(joined,()=>{ends.assign(vec2(frames.half).add(vec2(1,-1).mul(frames.at.x)).div(size.x))})
              const left=ends.x,right=ends.y,least=min(min(over,under),min(left,right)).toVar()
              const bed=mix(mix(trim,wall,.4).mul(1.13),vec3(.74,.78,.84),snow)
              const jamb=wall.mul(select(left.lessThan(right),max(ray.x,0),max(ray.x.negate(),0)).mul(inSun).mul(.83).add(.23))
              lining.assign(mix(lining,select(least.equal(over),wall.mul(deep?.3:.17),select(least.equal(under),bed,jamb)),nearby))
              // The joint against the frame is deepest in the corners. Fade it before
              // the jamb and its contact shadow fall into the same pixel.
              const gap=min(reveal.x.mul(size.x),reveal.y.mul(size.y))
              const contact=one.sub(smoothstep(.012,.085,abs(gap.sub(.045)))).mul(close)
              lining.mulAssign(one.sub(contact.mul(deep?.34:.6)))
              // The wall in front throws its edge onto the frame and the curtain.
              const from=inset.add(ray.mul(depth).div(size)).toVar()
              const open=smoothstep(dd.x.negate(),dd.x,halfW.sub(abs(from.x.sub(.5)))).mul(smoothstep(dd.y.negate(),dd.y,min(from.y.sub(sill),lintel.sub(from.y))))
              sunShare.mulAssign(mix(1,mix(.1,1,open),inSun.mul(inner).mul(nearby)))
              // Even without sun the head and the sides of the opening keep the sky out.
              const head=lintel.sub(y).mul(size.y),aside=halfW.sub(x).mul(size.x)
              const deepest=setback.mul(size.y).mul(-.45)
              shaded.assign(one.sub(exp(max(head,0).div(deepest)).mul(.6)).mul(one.sub(exp(max(aside,0).div(deepest)).mul(.35))))
              shaded.assign(mix(1,shaded.mul(mix(1,mix(.72,1,open),inSun)),nearby))
            })
            // Cloth hangs so deep that the sun reaches it only where the opening lets it in, and both panes keep a fifth of it.
            if(joined&&sunIn)If(joined,()=>{
              const from=inset.sub(ang.mul(.115).div(size)).add(ray.mul(.245).div(size)).toVar()
              const open=smoothstep(dd.x.negate(),dd.x,halfW.sub(abs(from.x.sub(.5)))).mul(smoothstep(dd.y.negate(),dd.y,min(from.y.sub(sill),level.sub(from.y))))
              sunShare.mulAssign(mix(1,mix(sunIn,open.mul(4.2),drape),aperture))
            })
            if(!rooms){
              const under=sill.sub(y).mul(size.y)
              const width=line(x,halfW.add(.049),dd.x)
              const lip=line(abs(under.sub(.05)),.06,fine.y)
              const cast=smoothstep(.08,.14,under).mul(one.sub(smoothstep(.16,.42,under)))
              const span=width.mul(opening)
              wall.mulAssign(one.add(lip.mul(.89).sub(cast.mul(.77)).mul(span)))
              const head=one.sub(smoothstep(.015,.11,edge.y)).mul(step(.5,y))
              const cheek=smoothstep(.005,.095,edge.x)
              const light=select(uv.x.lessThan(.5),ray.x,ray.x.negate()).clamp(0,1).mul(inSun)
              const face=wall.mul(cheek.mul(.25).add(.11).add(light.mul(.64))).mul(one.sub(head.mul(.75)))
              lining.assign(mix(lining,face,opening))
            }
            result.assign(mix(mix(wall,mix(lining,frame.mul(shaded),pane),inner),glass.mul(shaded),aperture))
            if(!deep){
              If(upperBay,()=>{
                // A recessed opening sees little sky at the head and jambs.
                // Keep the outside sill and the projecting balcony rail lit.
                const across=halfW.sub(x),below=lintel.sub(y)
                const returnShade=one.sub(smoothstep(.01,.105,min(across,below)))
                const recess=select(balcony,.44,.67)
                const occluded=returnShade.mul(recess).mul(inner).mul(nearby)
                result.mulAssign(one.sub(occluded))
                shine.mulAssign(one.sub(occluded))
                const down=sill.sub(y)
                const span=line(x,halfW.add(.036),dd.x)
                const ledge=line(abs(down.sub(.021)),.019,dd.y)
                const drip=line(abs(down.sub(.064)),.027,dd.y)
                const tail=one.sub(smoothstep(.04,.23,down)).mul(smoothstep(.03,.08,down))
                const ends=line(abs(across.add(.006)),.052,dd.x)
                const dirt=tail.mul(ends).mul(glassID.mul(.32).add(select(prefab,.43,.22)))
                const edge=span.mul(ledge.mul(.59).sub(drip.mul(.61))).sub(dirt)
                result.mulAssign(one.add(edge.mul(nearby)))
              })
            }
            if(deep){
              const open=line(abs(inset.y.sub(.605)),.014,dd.y).mul(tilt).mul(inner)
              result.assign(mix(result,vec3(.044,.04,.031),open))
            }
            const image=reflected.mul(gloss).mul(shine)
            glow.assign((deepDay?image.add(lamps.add(deepDay.mul(throughGlass(skyMid)).mul(SKYLIT).mul(one.sub(drape))).mul(clear)):image.add(lamps.mul(clear))).mul(polish).mul(aperture))
            if(deep){
              // At night the opening lights the return and the sill.
              const rim=one.sub(smoothstep(.02,.21,abs(min(halfW.sub(x).mul(size.x),min(lintel.sub(y),y.sub(sill)).mul(size.y)))))
              const spilled=lamps.mul(nearby).mul(one.sub(aperture)).mul(rim).toVar(),beside=spilled.mul(mix(.09,.42,inner)).toVar()
              if(joined&&free)If(joined,()=>{
                const side=wall.mul(warmth).mul(lit).mul(1.6).mul(mix(sideLit(free.out),.3,far))
                beside.assign(mix(spilled.mul(.09),side.mul(one.sub(pane)),inner))
              })
              glow.addAssign(beside)
            }
            }
            if(deep)If(askedWays.not(),finish)
            else finish()
            return {result,aperture,reflected,gloss,lamplit,painted}
          }
          /** Most of a bay is plain wall, where all of that comes to nothing. Only its lamps shine out a hand's width. */
          function whereGlazed(){
            const out={result:wall.toVar(),aperture:float(0).toVar(),reflected:vec3(0).toVar(),gloss:float(0).toVar(),lamplit:float(0).toVar(),painted:vec3(0).toVar()}
            const cellar=rhythm.greaterThan(.025).and(rhythm.lessThan(.036)).and(y.lessThan(.17)),beside=min(edge.x.mul(size.x),edge.y.mul(size.y)).greaterThan(-.21)
            glow.assign(vec3(0))
            If(inner.greaterThan(0).or(balcony).or(cellar).or(rhythm.greaterThan(.8)).or(beside.and(night.greaterThan(0))),()=>{
              const seen=glazing()
              out.result.assign(seen.result)
              out.aperture.assign(seen.aperture)
              out.reflected.assign(seen.reflected)
              out.gloss.assign(seen.gloss)
              out.lamplit.assign(seen.lamplit)
              out.painted.assign(seen.painted)
            })
            return out
          }
          const {result,aperture,reflected,gloss,lamplit,painted}=deep?whereGlazed():glazing()
          if(aged)bared.assign(one.sub(max(inner,select(balcony.or(shop.and(y.greaterThan(sill))),1,0))))
          const bounce=one.sub(smoothstep(0,2.2,wp.y))
          glow.addAssign(sunlight.mul(sunBright.mul(.032)).add(vec3(1,.68,.36).mul(burns.mul(.028))).mul(bounce).mul(one.sub(aperture)).mul(wall))
          If(entry,()=>{
            // The lamp above the door lights the wall around it.
            const to=vec2(uv.x.sub(.5).mul(3),y.sub(lintel).sub(.05).mul(3.2)).toVar()
            glow.addAssign(wall.mul(vec3(1,.70,.38)).mul(burns.mul(.85).mul(exp(dot(to,to).mul(-1.5)))).mul(one.sub(aperture)))
            // The lamp itself. It never gets smaller than a pixel, only weaker, so a row of doors stays a row of lights.
            const at=vec2(uv.x.sub(.5).sub(halfW).sub(.09),y.sub(level).add(.11)),reach=max(dd,vec2(.022,.034)).toVar(),off=at.div(reach).toVar()
            glow.addAssign(vec3(1.5,1.08,.62).mul(burns).mul(exp(dot(off,off).mul(-1.2))).mul(max(.3,float(.022*.034).div(reach.x.mul(reach.y)))))
          })
          // On Ultra the film on the wall mirrors what stands before it. This glow of the sky on top counted the rain twice.
          if(initialLevel.passes!==3)If(rain.greaterThan(.01),()=>{
            const damp=pow(one.sub(clamp(dot(n,v),0,1)),4).mul(.18).add(.03)
            glow.addAssign(mix(skyMid,skyTop,.3).mul(damp.mul(rain).mul(one.sub(aperture)).mul(one.sub(snow)).mul(.42)))
          })
          // A low window of the cellar under the one of the street floor.
          If(rhythm.greaterThan(.025).and(rhythm.lessThan(.036)),()=>{
            const to=vec2(x,abs(y.sub(.098))).toVar(),hole=line(to.x,.125,dd.x).mul(line(to.y,.052,dd.y)).toVar(),round=line(to.x,.147,dd.x).mul(line(to.y,.066,dd.y))
            const bars=max(line(x,.008,dd.x),line(abs(x.sub(.125)),.012,dd.x)).mul(one.sub(fade)),panel=hole.mul(one.sub(bars)).toVar()
            const someone=step(.8,hash(cell.add(seed).add(39)))
            joints?.cover(round)
            result.assign(mix(mix(result,result.mul(.62),round),mix(painted.mul(.8),vec3(.018,.024,.028),panel),hole))
            glow.assign(mix(glow,reflected.mul(gloss).add(vec3(1,.66,.34).mul(lamplit).mul(someone).mul(.42)),panel))
          })
          // A passing tram sees fascia, painted metal mullions and recessed shop glass.
          If(shop,()=>{
            const board=line(abs(y.sub(.919)),.044,dd.y).mul(line(x,.487,dd.x)),third=mod(seed,3)
            joints?.cover(board)
            result.assign(mix(result,select(third.lessThan(1),vec3(.045,.148,.135),select(third.lessThan(2),vec3(.24,.062,.031),vec3(.034,.062,.088))),board))
          })
          If(balcony,()=>{
            const width=line(x,.434,dd.x),rail=line(abs(y.sub(.412)),.015,dd.y).mul(width).toVar(),ledge=line(abs(y.sub(.086)),.023,dd.y).mul(width).toVar()
            const lower=line(x,.423,dd.x).mul(line(abs(y.sub(.25)),.15,dd.y))
            const posts=line(abs(fract(uv.x.mul(13)).sub(.5)),.11,dd.x.mul(10))
            joints?.cover(width.mul(line(abs(y.sub(.5)),.46,dd.y)))
            const grille=posts.mul(one.sub(smoothstep(.012,.066,dd.x))).toVar(),screen=vec3(.168,.187,.178).toVar()
            If(postwar,()=>{
              screen.assign(byHouse(vec3(.052,.185,.185),vec3(.32,.107,.061),vec3(.19,.254,.318)).mul(y.mul(.61).add(grille.mul(.15)).add(.79)))
              grille.assign(1)
            }).ElseIf(newbuild.and(facade.lessThan(5)),()=>{
              grille.assign(line(abs(x.sub(.205)),.009,dd.x).mul(.39).add(.58))
              screen.assign(mix(vec3(.103,.166,.154),reflected,.42))
            }).ElseIf(facade.greaterThanEqual(5),()=>{
              grille.assign(.97)
              screen.assign(mix(trim,wall,.4).mul(y.mul(.62).add(.72)))
            })
            const ceiling=one.sub(smoothstep(.71,.97,y).mul(.64))
            const back=line(x,.425,dd.x).mul(line(abs(y.sub(.5)),.46,dd.y)).mul(deep?max(nearby,middle):nearby)
            const shade=mix(1,ceiling.mul(.64),back)
            result.mulAssign(shade)
            glow.mulAssign(shade)
            grille.assign(max(max(ledge,rail),grille.mul(lower)))
            result.assign(mix(result,mix(screen,trim,max(rail,ledge)),grille))
            glow.mulAssign(one.sub(grille))
          })
          // Far off, a balcony is only paint. Close by its model stands in front.
          If(gallery,()=>{
            const parapet=line(x,.37,dd.x).mul(line(abs(y.sub(.15)),.185,dd.y)).mul(rooms?smoothstep(100,165,dist):smoothstep(17,28,dist)).toVar()
            const under=line(abs(y.add(.03)),.03,dd.y).mul(.5)
            const irons=classic.or(jugend.and(mod(seed,2).lessThan(.5)))
            joints?.cover(parapet)
            result.assign(mix(result,mix(select(irons,vec3(.06,.062,.06),mix(trim,wall,.4).mul(.62)),vec3(.05),under),parapet.mul(select(irons,.5,.95))))
            glow.mulAssign(one.sub(parapet.mul(select(irons,.5,.95))))
          })
          // A slim bevel turns the plaster towards the opening, including in diffuse light.
          const bevel=one.sub(fade).mul(crown)
          const axis=select(edge.x.lessThan(edge.y),vec2(sign(uv.x.sub(.5)),0),vec2(0,sign(y.sub(.5))))
          relief.assign(mix(relief,axis.mul(.68),bevel).mul(one.sub(inner)))
          // Only the pane has a polished finish. Paint on the sash stays matte.
          if(!rooms){
            // As the sash and jamb merge into a pixel, keep the shadow
            // of the whole opening instead of averaging it into pale paint.
            const narrow=smoothstep(.08,.38,dd.x.div(max(halfW,.035))).mul(opening)
            const hollow=mix(vec3(.026,.034,.045),wall.mul(.34),tint)
            result.assign(mix(result,hollow,inner.mul(narrow).mul(.87)))
          }
          glassShare.assign(aperture)
          rough.assign(mix(rough,.24,aperture))
          wall.assign(deep?result:mix(result,wall.mul(.79),fade.mul(.75)))
        }
      })
      // Only solid bays take fittings. The opening table excludes the
      // doors and cellar windows, and occupied bays belong to shops.
      If(blindWall.and(offset.greaterThan(0)).and(occupied.not()).and(wood.not()).and(dist.lessThan(52)).and(field.w.greaterThan(.9)),()=>{
        const bay=baySize(offset).toVar()
        const up=wp.y.sub(soil).mul(bay.y).toVar(),aa=metre.max(vec2(.003)),visible=one.sub(smoothstep(27,52,dist))
        const before=vec3(wall).toVar()
        if(!deep){
          If(up.lessThan(.77),()=>{
            const row=up.div(.31),block=vec2(metres.x.div(.93).add(fract(floor(row).mul(.5))),row)
            const joint=abs(fract(block.add(.5)).sub(.5)).mul(vec2(.93,.31))
            const gap=max(line(joint.x,.009,aa.x),line(joint.y,.009,aa.y))
            const granite=vec3(.27,.247,.225).mul(hash(floor(block)).mul(.27).add(.83))
            const face=mix(granite,wall,.28).mul(one.sub(gap.mul(.58)).add(line(abs(up.sub(.595)),.02,aa.y).mul(.55)))
            wall.assign(mix(wall,face,one.sub(smoothstep(.62,aa.y.add(.62),up))))
            wall.mulAssign(one.sub(line(abs(up.sub(.66)),.024,aa.y.add(.012)).mul(.45)))
          })
        }
        // A missing opening can be the end of a wall or a solid pier.
        // Leave the masonry continuous between the windows we do have.
        If(up.greaterThan(.24).and(up.lessThan(.57)).and(glassID.greaterThan(.53)),()=>{
          const d=abs(vec2(uv.x.sub(.49).mul(bay.x),up.sub(.41)))
          const trim=line(d.x,.244,aa.x).mul(line(d.y,.127,aa.y))
          const grille=line(d.x,.212,aa.x).mul(line(d.y,.101,aa.y))
          const slat=cos(up.mul(143)).mul(one.sub(smoothstep(.01,.036,aa.y)))
          joints?.cover(trim.mul(visible))
          wall.assign(mix(wall,vec3(.22,.205,.18),trim))
          wall.assign(mix(wall,vec3(.073,.071,.06).mul(slat.mul(.84).add(1)),grille))
        })
        If((aged?mod(floor(house.y.div(16384)),COPING/16384):floor(house.y.div(16384))).equal(cell.x.add(1)).and(up.greaterThan(.11)),()=>{
          const d=uv.x.mul(bay.x).sub(.36),ring=abs(fract(up.div(2.4).add(.5)).sub(.5)).mul(2.4)
          const collar=line(ring,.037,aa.y),shoe=one.sub(smoothstep(.86,.95,up))
          const radius=collar.mul(.018).add(shoe.mul(.012)).add(.064)
          const drip=one.sub(smoothstep(.045,.26,abs(d.add(wash.mul(.14)))))
          const shadow=line(abs(d.sub(.072)),.082,aa.x.add(.04))
          wall.mulAssign(one.sub(shadow.mul(.42)).sub(drip.mul(.28)))
          const round=clamp(d.div(radius),-1,1)
          const sheen=one.sub(smoothstep(.04,.65,abs(round.add(.35))))
          const zinc=vec3(.20,.205,.195).mul(sheen.mul(1.38).add(.67).sub(round.mul(.39))).mul(one.sub(shoe.mul(.53)).sub(collar.mul(.24)))
          joints?.cover(line(abs(d),radius,aa.x).mul(visible))
          wall.assign(mix(wall,zinc,line(abs(d),radius,aa.x)))
        })
        wall.assign(mix(before,wall,visible))
      })
      if(skin)If(skin.on,()=>{
        // The rain darkens a wall where it has always run, and there it stands as a film.
        const wet=rain.mul(one.sub(snow)).mul(bared).mul(rainedOn(n)).toVar(),runs=smoothstep(.1,.75,skin.path).toVar(),film=wet.mul(runs).mul(falling.mul(.6).add(.4)).toVar()
        wall.assign(deepened(wall,wet.mul(runs.mul(.75).add(.25)).mul(mix(SOAKS.plaster,SOAKS.granite,skin.stone))))
        rough.subAssign(film.mul(shineOf(skin.stone)).add(wet.mul(.1)))
        relief.mulAssign(film.mul(.6).oneMinus())
      })
      if(aged)If(unskinned(house.z.greaterThanEqual(0).and(style.lessThan(13)).and(dist.lessThan(190))),()=>{
        const wet=rain.mul(one.sub(snow)),seen=weatheredWall(wall,{p:metres.add(vec2(seed.mul(3.7),0)),steps,pixel:max(metre.x,metre.y),grains:grit,n,sun:sunDir,worn,foot:rise.mul(size.y),down:drain,aside:past,sill:step(past,8),gush,
          pipe:min(wp.x,field.w.sub(wp.x)).mul(size.x).sub(.3),lot,stone:max(base,step(wp.y,stoneTop)),wet,falls:falling,
          share:bared.mul(smoothstep(120,190,dist).oneMinus()).mul(select(newbuild,.6,1)).mul(select(wood.or(office),.6,1))})
        // Each wall drinks as its material does. What still runs down it is water on top, and that a granite foot shows as well as brick.
        wall.assign(deepened(seen.wall,seen.dark.mul(select(max(base,step(wp.y,stoneTop)).greaterThan(.5),SOAKS.granite,select(metal,SOAKS.enamel,select(brick,SOAKS.brick,select(wood,SOAKS.wood,select(office.or(newbuild),SOAKS.concrete,SOAKS.plaster))))))))
        rough.subAssign(seen.dark.mul(.12).add(seen.film.mul(shineOf(max(base,step(wp.y,stoneTop))))))
        // Hands, coats and bags have rubbed the granite smooth for a hundred years, from the knee to the shoulder.
        const up=rise.mul(size.y),rubbed=max(base,step(wp.y,stoneTop)).mul(smoothstep(.35,.7,up)).mul(smoothstep(1.2,1.6,up).oneMinus()).mul(worn.mul(.5).add(.5)).toVar()
        rough.subAssign(rubbed.mul(.2))
        // A grain that is full of water is smooth.
        relief.mulAssign(max(seen.film.mul(.6),rubbed.mul(.45)).oneMinus())
      })
      else if(!initialLevel.compact)If(house.z.greaterThanEqual(0),()=>{
        wall.assign(deepened(wall,rain.mul(one.sub(snow)).mul(rainedOn(n)).mul(.7).mul(select(brick,SOAKS.brick,select(office.or(newbuild),SOAKS.concrete,SOAKS.plaster))).mul(one.sub(glassShare))))
      })
    })
    // A wall near the pavement sees little open sky. The side facing
    // away from the sun receives warm light from the opposite frontage.
    // Apply this after the trim and plinth, leaving emitted light alone.
    // Where the grid of bounced light knows all this, a wall must not guess, or it outshines its own trim.
    const guessed=one.sub(u.bounced)
    const diffuseSky=smoothstep(.65,.94,u.cloud).mul(smoothstep(-.05,.16,sunDir.y)).toVar()
    const daylight=sunBright.mul(smoothstep(-.02,.18,sunDir.y)).toVar()
    const shade=one.sub(smoothstep(-.18,.34,dot(n,sunDir))).mul(daylight).toVar()
    const height=max(0,rise).toVar(),skyView=smoothstep(.1,4.7,height).toVar()
    // Where rays find the light, the wall guesses nothing of it.
    const untraced=initialLevel.passes===3?one.sub(u.traced):one,foot=one.sub(smoothstep(0,.68,height)).mul(daylight).mul(untraced)
    const clear=deep?mix(vec3(.63,.65,.7),vec3(.96,1.05,1.2),skyView):mix(vec3(.53,.67,.91),vec3(.99,1.35,1.73),skyView)
    const fill=mix(mix(vec3(.66),vec3(1.05),skyView),clear,u.unaided)
    const bounce=smoothstep(.05,1.25,height).mul(one.sub(smoothstep(1.25,4.6,height)))
    wall.mulAssign(mix(.6,1,skyView).sub(1).mul(diffuseSky).mul(guessed).add(1))
    // The street cuts off diffuse sky at its base even on the sun side.
    const exposure=smoothstep(.16,max(2.4,floorNo.mul(.91)),height)
    wall.mulAssign(mix(.69,1.13,exposure).sub(1).mul(daylight).mul(one.sub(glassShare)).mul(untraced).add(1))
    wall.mulAssign(mix(vec3(1),fill.add(vec3(.26,.26,.25).mul(bounce)),shade.mul(guessed)).mul(one.sub(foot.mul(deep?.14:.39))))
    if(joints){
      sunShare.mulAssign(joints.sun)
      relief.addAssign(joints.lean)
      wall.mulAssign(joints.tone)
    }
    if(deep)wall.mulAssign(mix(skywards(relief),1,glassShare))
    if(deep){
      // Carry the eave and the downpipe shadow past the modelled trim.
      // Measure across the wall in bays and filter the pipe over a pixel.
      const mid=middle.mul(daylight).mul(one.sub(glassShare)).toVar()
      const pipe=line(abs(wp.x.sub(.085)),.031,dd.x).mul(step(2,field.w))
      wall.mulAssign(one.sub(crown.mul(.3).add(pipe.mul(.34)).mul(mid)))
      // Secondary light climbs the wall across from a sunlit block. Recessed
      // panes have their own reflected scene, so only masonry receives it.
      const returned=vec3(.085,.084,.103).mul(shade).mul(smoothstep(.14,1.8,height)).mul(one.sub(glassShare))
      const warm=vec3(.85,.435,.16).mul(one.sub(exposure.mul(.8))).mul(one.sub(smoothstep(.05,.81,dot(n,sunDir))))
      const sky=vec3(.09,.17,.24).mul(exposure)
      glow.addAssign(wall.mul(returned.add(warm.add(sky).mul(mid))).mul(guessed))
      // Paving and the opposite sunlit wall return light from below.
      // Rise is in storeys. The plinth sees the pavement and the first
      // two floors see the opposite house before the blue sky takes over.
      const pavement=smoothstep(.04,.48,height).mul(one.sub(smoothstep(.65,3.55,height)))
      const reflectedSun=pavement.mul(mix(shade,daylight,.28)).mul(smoothstep(.25,.60,sunDir.y))
        .mul(one.sub(glassShare)).mul(one.sub(snow)).mul(clearWall)
      glow.addAssign(wall.mul(vec3(.57,.295,.092)).mul(reflectedSun).mul(guessed))
      // At night a window above the street sees a cooler sky than the
      // lower storeys, which catch the light of nearby lamps and shops.
      const upperSky=smoothstep(.86,4.7,height).mul(night).mul(clearWall)
      glow.addAssign(wall.mul(skyMid).mul(upperSky).mul(aged?.1:.38))
      if(aged)wall.mulAssign(mix(evening(night,height.mul(3.2)),vec3(1),glassShare))
    }
    // Compact streets lack the full bounce from the sunlit frontage.
    // Count storeys from the pavement, not the buried survey datum.
    if(!rooms){
      const above=max(0,wp.y.sub(soil)),street=one.sub(smoothstep(1.7,4.2,above))
      const warm=shade.mul(smoothstep(.35,.68,sunDir.y)).mul(street).mul(one.sub(glassShare))
      // Diffuse sky falls away towards the pavement. Light from the
      // opposite frontage still reaches the first residential storey.
      const plaster=select(old,1,0).mul(clearWall).mul(one.sub(glassShare))
      const spill=smoothstep(.15,.83,above).mul(one.sub(smoothstep(1.18,3.8,above)))
      wall.mulAssign(mix(vec3(1),mix(vec3(.56,.58,.61),vec3(1.42,1.48,1.55),exposure),plaster.mul(shade)))
      glow.addAssign(wall.mul(vec3(.135,.119,.101)).mul(spill).mul(plaster).mul(shade))
      wall.mulAssign(vec3(.28,.20,.12).mul(warm).add(1))
    }
  }

  // Continue the staggered pavement across a buried structure. The
  // ordinary ground mesh is below this lid, including its stone normals.
  function paving(paint:V3){
    const row=askew(surface.xz).div(.42).toVar(),dx=dFdx(row),dy=dFdy(row)
    const cell=vec2(row.x.add(fract(floor(row.y).mul(.5))),row.y),own=floor(cell).toVar()
    const face=fract(cell).sub(.5),edge=vec2(.5).sub(abs(face)),pixel=max(fwidth(row),vec2(.002))
    const joint=vec2(1).sub(smoothstep(vec2(.003),pixel.add(.022),edge))
    const lip=vec2(1).sub(smoothstep(vec2(.019),pixel.add(.053),edge))
    const resolved=one.sub(smoothstep(.19,.62,max(pixel.x,pixel.y)))
    const recess=max(joint.x,joint.y).mul(resolved).toVar()
    const pick=floor(vec2(hash(own.add(3)),hash(own.add(51))).mul(5.999))
    const uv=pick.add(fract(cell).mul(.86).add(.07)).div(6)
    const a=dx.mul(.86/6),b=dy.mul(.86/6),layer=float(SLAB)
    const cast=aged?matterAt(CAST,row.mul(.42),{x:dx.mul(.42),y:dy.mul(.42)}):undefined
    const slope=cast?.lean??scanSlope(layer,uv,a,b)
    const grain=cast?vec3(cast.shade.add(1)):mix(vec3(1),scan(layer,uv,a,b).rgb.div(MEAN),select(scanned.greaterThan(0),.78,0))
    const tone=hash(own).sub(.5).mul(.38).add(1)
    const rim=max(lip.x,lip.y).mul(.22).mul(resolved)
    const stone=vec3(.31,.278,.244).mul(tone).mul(grain).mul(one.add(rim).sub(recess.mul(.94)))
    paint.assign(mix(stone.mul(one.sub(rain.mul(.32))),vec3(.74,.8,.86),snow.mul(.91)))
    relief.assign(slope.mul(select(ready.greaterThan(0),.84,0)).add(sign(face).mul(lip).mul(.6)).mul(resolved).mul(one.sub(snow)))
    rough.assign(mix(.81,.39,rain).add(recess.mul(.14)))
  }

  /** How much of its light the palest roof of the city sends back. */
  const PALEST=.42
  function roofs(paint:V3){
    const n=normalize(normalLocal).toVar(),eye=cameraPosition.sub(surface).toVar(),fade=one.sub(smoothstep(75,255,length(eye))).toVar()
    // Seen from an aeroplane sheet metal shines in the sun. That light is not its colour: weathered zinc and pale paint send back less than half.
    if(!initialLevel.compact)paint.mulAssign(min(1,float(PALEST).div(max(luminance(paint),.01))))
    // The survey supplies pitch and colour but no material. Keep red
    // sloping roofs tiled, flat decks felted and casings folded metal.
    const flat=n.y.greaterThan(.993),tile=n.y.greaterThan(.42).and(flat.not()).and(paint.r.greaterThan(paint.g.mul(1.48)))
    const along=select(flat,surface.x,field.x.div(1.83)).toVar()
    const slope=surface.y.div(max(.13,length(n.xz)))
    const run=select(flat,surface.z,slope).toVar()
    const width=select(flat,.97,select(tile,.263,.546)),period=select(flat,8,select(tile,.34,4.2))
    const row=run.div(period).toVar(),strip=along.div(width).toVar()
    const aa=max(fwidth(vec2(strip,row)),vec2(.0001)).toVar()
    const cell=vec2(strip,row.add(select(tile,0,mod(floor(strip),2).mul(.5)))).toVar()
    const local=fract(cell),edge=min(local,one.sub(local))
    const seam=(x:F,w:number,pixel:F)=>line(x,w,pixel.mul(.56)).mul(one.sub(smoothstep(.15,.64,pixel)))
    const rib=seam(edge.x,.029,aa.x).toVar(),lap=seam(edge.y,.024,aa.y).toVar()
    const lip=seam(abs(local.x.sub(.067)),.031,aa.x)
    const wear=noise(surface.xz.mul(.62).add(surface.y.mul(.11))).sub(.5).toVar()
    const oxide=noise(vec2(along.mul(3.1),run.mul(.48))).sub(.5).add(wear.mul(.55)).toVar()
    const tone=hash(floor(cell).add(house.y)).sub(.5).mul(select(tile,.36,.19))
    const wave=cos(local.x.mul(6.283)).mul(one.sub(smoothstep(.18,.62,aa.x)))
    const face=select(tile,wave.mul(.24).sub(lap.mul(.49)),select(flat,lap.mul(-.17),lip.mul(.54).sub(lap.mul(.14))))
    const weather=oxide.mul(select(flat,.38,.27)).add(tone).add(face).sub(rib.mul(.48))
    const finish=max(field.w,select(flat,1,0)).mul(fade)
    paint.mulAssign(one.add(wear.mul(.18)).add(weather.mul(finish)).max(.24))
    const patina=smoothstep(.12,.52,oxide).mul(finish).mul(select(flat.or(tile),0,.41))
    paint.assign(mix(paint,paint.mul(vec3(.69,1.08,1.02)),patina))
    // Rain stands on painted sheet in drops and runs, never as a closed film. As smooth as wet stone, a roof seen along its slope was as bright as the sky.
    rough.assign(select(flat,.94,select(tile,.78,.49)).add(oxide.mul(.1)).sub(rain.mul(initialLevel.compact?.19:select(flat.or(tile),.19,0))))
    const own=vec2(along,run),steps={x:dFdx(own).toVar(),y:dFdy(own).toVar()},zinc=own.div(METRES[ZINC]),zx=dFdx(zinc).toVar(),zy=dFdy(zinc).toVar()
    If(ready.greaterThan(0).and(flat.or(tile).not()).and(fade.greaterThan(0)),()=>{
      const tin=aged?matterAt(TIN,own,steps):undefined,sheet=tin?vec4(vec3(tin.shade.add(1).mul(MEAN)),tin.more.mul(.5)).toVar():scan(float(ZINC),zinc,zx,zy).toVar()
      const curl=(tin?.lean??scanSlope(float(ZINC),zinc,zx,zy)).mul(.56).mul(fade)
      const glint=one.add(tone.mul(.88)).add(lip.mul(.56)).sub(rib.mul(.45))
      paint.mulAssign(mix(vec3(1),sheet.rgb.div(MEAN).mul(glint),fade.mul(.84)))
      rough.assign(mix(rough,clamp(sheet.w.add(.11).add(patina.mul(.36)).sub(rain.mul(initialLevel.compact?.12:0)),initialLevel.compact?.17:mix(.17,.48,rain),.73),fade))
      relief.assign(curl.add(vec2(lip.sub(rib).mul(.22),lap.mul(.13))))
    })
    If(house.x.lessThan(-1.5),()=>{
      // Small elevated casings have a folded cap and a shadow at the foot.
      const base=smoothstep(0,.32,field.y),cap=one.sub(smoothstep(.08,.16,field.z))
      paint.assign(mix(paint,vec3(.183,.19,.19),.38).mul(base.mul(.33).add(cap.mul(.18)).add(.67)))
    })
    const wet=initialLevel.compact?float(0):rain.mul(one.sub(snow)).toVar(),facing=initialLevel.compact?float(0):clamp(dot(n,normalize(eye)),0,1).toVar(),soaks=select(flat,SOAKS.felt,select(tile,SOAKS.tile,SOAKS.sheet))
    if(!initialLevel.compact)paint.assign(deepened(paint,wet.mul(soaks)))
    // A thaw clears strips down the slope. Snow catches at standing
    // seams and remains continuous on level decks.
    const slip=noise(vec2(along.mul(.79),run.mul(.14))).add(wear.mul(.22))
    const bank=one.sub(smoothstep(.04,.31,edge.x)).mul(.13)
    // It stays on a gentle slope. One small hole there, striped by the seams, looked like the marks of a claw.
    const retained=smoothstep(.32,.54,slip.add(bank).add(n.y.sub(.79).mul(1.75)).add(smoothstep(.85,.93,n.y).mul(.5)))
    const cover=smoothstep(.47,.78,n.y).mul(snow).mul(select(flat,1,retained)).toVar()
    rough.assign(mix(rough,.91,cover))
    paint.assign(mix(paint,vec3(.744,.81,.865),cover.mul(.91)))
    If(cover.lessThan(.85),()=>{
      const v=normalize(eye).toVar(),h=normalize(v.add(sunDir))
      const fresnel=pow(one.sub(clamp(dot(n,v),0,1)),4.5).mul(.94).add(.06)
      const spec=pow(max(dot(n,h),0),42).mul(sunBright).mul(max(dot(n,sunDir),0))
      const metal=one.sub(cover.mul(.92)).mul(one.sub(rib.mul(.35).mul(fade))).mul(select(flat,.09,select(tile,.22,1)))
      const sky=initialLevel.compact?fresnel:mix(fresnel,wetSheen(facing,rough,reflect(v.negate(),n)),wet).toVar()
      // The sheet has the sky of `sky-light.ts` in it already. With this one too, a wet roof was whiter than the sky, like snow in October. Dry zinc keeps a
      // part of it, because metal mirrors more than the stone that the lamp model takes it for.
      const own=initialLevel.compact?1:wet.oneMinus().mul(.5)
      glow.addAssign(sunlight.mul(spec.mul(.89)).add(mix(skyMid,skyTop,.35).mul(sky).mul(one.sub(night).mul(.49).add(.20)).mul(own)).mul(metal))
      // What the water mirrors never comes to the sheet below it. Added on top of a dry roof, it made a wet one the palest thing in the street.
      if(!initialLevel.compact)paint.mulAssign(one.sub(sky.mul(metal).mul(wet)))
    })
  }

  /** Where a house ends while it is a building site: raw brick along the edge of the walls, and on top the rooms of the storey that comes next. */
  function open(colour:V3){
    const below=site.x.sub(surface.y).toVar(),p=surface.xz,aa=max(fwidth(p),vec2(.01)).toVar()
    If(house.x.lessThan(0).and(below.lessThan(.08)),()=>{
      const own=mod(house.y,251).toVar(),q=turn(p).add(own).div(vec2(4.4,5.6)).toVar(),cell=floor(q),f=abs(fract(q).sub(.5)),edge=vec2(.5).sub(f).mul(vec2(4.4,5.6)).toVar()
      const wall=one.sub(smoothstep(.16,aa.x.add(.17),min(edge.x,edge.y))).toVar()
      const boards=line(abs(fract(p.x.add(p.y).mul(2.6)).sub(.5)),.44,fwidth(p.x.add(p.y)).mul(2.6)).mul(.25).add(.75)
      const room=mix(vec3(.16,.125,.09),vec3(.235,.20,.16),hash(cell.add(own))).mul(boards).mul(smoothstep(.1,1.5,min(edge.x,edge.y)).mul(.55).add(.45))
      colour.assign(mix(room,vec3(.37,.21,.145),wall))
      rough.assign(.95)
      glow.assign(vec3(0))
      relief.assign(vec2(0))
    }).ElseIf(house.x.greaterThanEqual(0).and(below.lessThan(.5)),()=>{
      const course=line(abs(fract(surface.y.mul(11)).sub(.5)),.40,fwidth(surface.y).mul(11)).mul(.3).add(.7),ragged=noise(vec2(p.x.add(p.y).mul(1.7),surface.y.mul(5))).mul(.35).add(.12)
      const raw=one.sub(smoothstep(ragged,ragged.add(.05),below)).toVar()
      colour.assign(mix(colour,vec3(.36,.185,.12).mul(course),raw))
      glow.mulAssign(one.sub(raw))
    })
  }
  const paint=Fn(()=>{
    const colour=attribute<'vec3'>('color','vec3').toVar()
    glow.assign(vec3(0))
    rough.assign(.82)
    relief.assign(vec2(0))
    sunShare.assign(cloudSun(surface))
    glassShare.assign(0)
    If(house.x.greaterThanEqual(0),()=>{walls(colour)}).ElseIf(house.x.equal(deck),()=>{paving(colour)}).ElseIf(house.x.lessThan(-2.5),()=>{
      // Matt plaster. A ceiling sees the ground and never mirrors the sky.
      colour.mulAssign(mix(.93,1.04,noise(surface.xz.mul(.8))))
      If(house.x.lessThan(-3.5),()=>{
        // In a passage daylight comes in only from the ends. At night a lamp or two under the ceiling light a patch around them,
        // and what the floor sends back keeps the rest from being black.
        const end=max(min(field.x,field.z.sub(field.x)),0),down=field.y
        const pitch=field.z.div(max(floor(field.z.div(LAMP_EVERY).add(.5)),1))
        const away=select(field.z.greaterThan(ONE_END),field.x.sub(FIRST_LAMP),fract(field.x.div(pitch)).sub(.5).mul(pitch))
        const roof=smoothstep(.5,.7,abs(normalWorldGeometry.y)),aside=abs(field.w)
        const under=down.sub(.35),far=away.mul(away).add(aside.mul(aside)).add(under.mul(under)).add(.2)
        const lamp=mix(aside,.4,roof).mul(inverseSqrt(far)).div(far).mul(.6)
          .add(mix(exp(down.mul(-.7)).mul(.035),exp(aside.mul(-.5)).mul(.05),roof).mul(exp(abs(away).mul(-.25))))
        // The lower part has a coat of darker oil paint with a line above it.
        const dado=step(1.75,down),tone=mod(house.y,4).toVar()
        const oil=select(tone.lessThan(1),vec3(.60,.66,.56),select(tone.lessThan(2),vec3(.72,.60,.45),select(tone.lessThan(3),vec3(.57,.62,.68),vec3(.68,.46,.37))))
        colour.assign(mix(colour,colour.mul(oil),dado).mul(one.sub(line(abs(down.sub(1.75)),.025,fwidth(down).add(.004)).mul(.45))))
        colour.mulAssign(mix(.66,1,exp(end.mul(-.25))))
        glow.assign(colour.mul(vec3(1,.74,.42)).mul(lamp.mul(burns)))
      })
    }).Else(()=>{roofs(colour)})
    if(ages())If(site.y.greaterThan(.5),()=>{open(colour)})
    if(deep)If(blizzard.deep.greaterThan(0).and(house.x.greaterThanEqual(0)),()=>{
      const white=plastered(surface,normalWorldGeometry,glassShare).toVar()
      colour.assign(mix(colour,vec3(...SNOW).mul(.94),white))
      glow.mulAssign(white.oneMinus())
      // Far off a dark pane is lost in the grey, and only a warm lamp behind one comes through.
      const warm=smoothstep(.08,.35,glow.r.sub(glow.b).div(glow.r.max(.0001))),gone=smoothstep(35,110,length(surface.sub(cameraPosition))).mul(glassShare).mul(blizzard.on)
      glow.mulAssign(warm.oneMinus().mul(gone).mul(-.75).add(1))
      rough.assign(mix(rough,.93,white))
      relief.mulAssign(white.mul(.7).oneMinus())
    })
    return colour
  })()
  // Every tile takes these very nodes. With a node of its own, Three would write the whole shader once more for each tile.
  const n=normalWorldGeometry
  const tilt=select(house.x.equal(deck),vec3(relief.x,0,relief.y),vec3(n.z.negate().mul(relief.x),relief.y,n.x.mul(relief.x)))
  const raisedWall=normalize(cameraViewMatrix.transformDirection(n.add(tilt))) as Node<'vec3'>
  const lit=(light:Light)=>{
    light.indirectDiffuse.mulAssign(streetFill(u,surface,n))
    if(deep)masonryLight(light,u,n,one.sub(glassShare))
    wetWall(light,n)
    const across=dot(vec3(n.z.negate(),0,n.x),u.sunDir)
    const facing=relief.x.mul(across).add(relief.y.mul(u.sunDir.y))
    light.directDiffuse.mulAssign(facing.mul(5).clamp(-.75,.42).mul(u.raking).add(1))
    // The walls of a passage have the light of their own lamp already. The lamps of the street and the shop next door do not know that
    // a house stands between, so at night these walls take none of theirs.
    If(house.x.greaterThan(-3.5),()=>{deepLamps(light)}).Else(()=>{
      light.directDiffuse.mulAssign(one.sub(night))
      light.directSpecular.mulAssign(one.sub(night))
    })
  }
  // Let near and distant tiles share the facade program. Only the near
  // tiles take the sun map, and the same wall can move between levels.
  const weight=ownNumber<FacadeMaterial>(m=>m.shadowWeight.value)
  const receive=Fn(([shadow]:[V3])=>select(weight.greaterThan(0),shadow,vec3(1)))
  const shown=deep&&withPane(glassShare.greaterThan(.5))
  return (openings:Texture=blank)=>{
    const m=new FacadeMaterial(true,lit)
    m.openings=openings
    m.side=DoubleSide
    m.colorNode=paint
    m.normalNode=raisedWall
    m.roughnessNode=rough
    m.emissiveNode=glow
    if(shown)m.outputNode=shown
    m.userData.panes=true
    Object.assign(m,{receivedShadowNode:receive,ends:true})
    return skins?steady(m,scanEdition,agedEdition,skinEdition,m.shadowWeight):steady(m,scanEdition,agedEdition,m.shadowWeight)
  }
}
