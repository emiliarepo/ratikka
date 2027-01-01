import {hall,seenIn,tones,windowSun} from '../../render/rainlight/shaders.js'
import {hallWorld,rooms,well} from '../../town/landmarks/asema/hall-plan.js'
import {DoubleSide,MeshBasicMaterial,type Color,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {If,abs,clamp,dFdx,dFdy,diffuseColor,dot,exp,float,floor,fract,fwidth,length,min,normalWorldGeometry,max,mix,normalize,positionWorld,select,smoothstep,step,texture,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Shape} from '../../render/gpu/lit.js'
import {colour,steady} from '../../render/gpu/nodes.js'
import {dress} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {lampsOnFloor,tracedRooms} from '../../render/optics/rooms.js'
import {fromEye,turned} from '../parts/platforms/gleam.js'

/** An arched window in the end wall of a hall and the rings of lamps along its middle, in the hall's own metres. */
export interface HallGloss {
  /** The way of the hall's u axis on the map, east and south. */
  axis:readonly [number,number]
  /** The picture of the floor, and metres for one repeat of it. */
  stone:Texture
  tile:number
  passage:number
  floor:number;middle:number;half:number;from:number;to:number
  clerestory:readonly (readonly [number,number])[]
  window:{half:number;low:number;arch:number;light:Color}
  rings:{first:number;step:number;height:number}
}

// Signed distance to the nearest window high in the north wall of the long hall.
// They see the sky and never the sun.
function highWindow(x:Node<'float'>,y:Node<'float'>,bays:HallGloss['clerestory'],blur:Node<'float'>){
  let edge:Node<'float'>=float(100)
  for(const [a,b] of bays)edge=min(edge,abs(x.sub((a+b)/2)).sub((b-a)/2))
  const border=max(edge,abs(y.sub(12.12)).sub(1.18))
  // The vertical divisions run from jamb to jamb in each opening.
  const bar=abs(fract(y.sub(10.94).div(.787).add(.5)).sub(.5))
  const upright=abs(fract(edge.div(.91).add(.5)).sub(.5))
  const bars=smoothstep(.032,.096,min(bar,upright)).mul(.88).add(.12)
  return smoothstep(blur.negate(),blur,border).oneMinus().mul(mix(bars,1,smoothstep(.04,.23,blur)))
}

/** By day the eye has closed for the street, and what is bright in a hall comes to the same pale plaster: the brighter a surface, the more of its light goes. A lamp
 * beside a wall then leaves no white patch on it, and dark wood stays as it is. By night nothing changes. */
function easeDay({indirectDiffuse}:Parameters<Shape>[0],by=1.4){
  const bright=dot(indirectDiffuse,vec3(.2126,.7152,.0722)),day=smoothstep(-.08,.2,tones.sunDir.y)
  indirectDiffuse.divAssign(bright.mul(day).mul(by).add(1))
}

/** Lamps hang over a room, so the seat of a chair is brighter than its side, and that is brighter than what looks down. Without it every side of a
 * table was alike, as in a drawing. */
const fromAbove=(least:number)=>mix(float(least),1.12,normalWorldGeometry.y.mul(.5).add(.5))

/** How far a surface turns to the arched window in the west end. */
const facingWest=(axis:readonly [number,number])=>turned(axis,normalWorldGeometry).x.mul(-.4).add(.6)

/** Light entering the arched window is clipped by the actual head, sill and
 * glazing bars. Use the same projection on plaster, furnishings and stone. */
export function vaultedLight({axis,middle,floor:level,half,from,to,window,rings,clerestory,passage}:HallGloss,origin:readonly [number,number]):Shape{
  const sky=colour(window.light)
  const long=rooms.long
  return light=>{
    const {indirectDiffuse,directDiffuse}=light
    const point=turned(axis,positionWorld.sub(vec3(origin[0],0,origin[1]))).toVar()
    const x=point.x.sub(middle),y=point.y,z=point.z
    const inside=smoothstep(from-1,from+.5,z).mul(smoothstep(half,half+1,abs(x)).oneMinus())
    const sunward=turned(axis,tones.sunDir)
    const travel=float(to).sub(z).max(0).div(max(.06,sunward.z))
    const hit=vec2(x,y).add(sunward.xy.mul(travel)).toVar()
    const top=length(vec2(hit.x,max(0,hit.y.sub(window.arch)))).sub(window.half)
    const edge=max(top,float(window.low).sub(hit.y))
    const blur=travel.mul(.005).add(.018)
    const bars=(at:Node<'float'>)=>{
      const width=fwidth(at).add(blur).min(.34)
      return smoothstep(.034,width.add(.068),abs(fract(at.add(.5)).sub(.5))).mul(.93).add(.07)
    }
    const opening=smoothstep(blur.negate(),blur,edge).oneMinus().mul(bars(hit.x.mul(8/window.half))).mul(bars(hit.y.sub(9).div(.95)))
    // At Helsinki's winter noon the ray can travel right through the
    // passage. Clip it at both ends, including the low soffit.
    const slope=sunward.xy.div(max(.06,sunward.z))
    const jamb=(v:number)=>vec2(x,y).add(slope.mul(max(0,float(v).sub(z))))
    const first=jamb(rooms.arch.v0),last=jamb(rooms.arch.v1)
    const gap=max(abs(first.x),abs(last.x)).sub((rooms.arch.u1-rooms.arch.u0)/2)
    const through=smoothstep(-.13,.13,max(gap,last.y.sub(passage))).oneMinus().mul(step(z,from))
    const sun=opening.mul(windowSun).mul(max(inside,through)).mul(smoothstep(.04,.21,sunward.z))
      .mul(max(0,dot(normalWorldGeometry,tones.sunDir)))
    const bay=(at:Node<'float'>,first:number,pitch:number,count:number)=>
      at.sub(clamp(floor(at.sub(first).div(pitch).add(.5)),0,count-1).mul(pitch).add(first))
    const row=bay(z,rings.first,rings.step,3)
    const ring=length(vec2(x,row)).sub(1.75).abs()
    const aisle=length(vec2(bay(point.x,long.u0+2.3,4.6,15),z.sub((long.v0+long.v1)/2)))
    const lamp=mix(aisle,ring,inside).toVar()
    const height=y.sub(mix(10.75,rings.height,inside)).abs()
    const falloff=float(22).div(lamp.pow2().mul(2.4).add(height.pow2().mul(.48)).add(7)).min(1.9)
    const wall=min(float(half).sub(abs(x)),min(z.sub(from),float(to).sub(z)))
    const skirting=smoothstep(.04,1.22,abs(wall).add(y.sub(level).abs())).mul(.7).add(.3)
    const rim=length(max(vec2(0),abs(vec2(x,z.sub((well.v0+well.v1)/2))).sub(vec2((well.u1-well.u0)/2,(well.v1-well.v0)/2))))
    const contact=skirting.mul(smoothstep(.03,.81,rim.add(y.sub(level).abs())).mul(.69).add(.31))
    const daylight=inside.mul(float(1).div(float(to).sub(z).mul(.09).add(1).max(1)).add(float(1).div(z.sub(from).mul(.18).add(1).max(1))))
    // The soffit above the arch sees progressively less of the window.
    const vault=smoothstep(window.arch-2,window.arch+6,y)
    const away=smoothstep(1,23,float(to).sub(z))
    const view=inside.mul(vault).mul(away.mul(.62).add(.18)).oneMinus()
    const diffuse=vec3(.18,.16,.17).add(sky.mul(vec3(.17,.21,.26)).mul(daylight).mul(view))
      .add(vec3(1,.72,.44).mul(falloff)).mul(contact)
    const across=smoothstep(long.v0-.1,long.v0+.3,z).mul(smoothstep(long.v1,long.v1+.3,z).oneMinus())
    const inset=abs(z.sub(long.v1)).min(abs(z.sub(long.v0)))
    const floorSky=smoothstep(.1,3.8,inset).mul(.68).add(.32)
    const port=highWindow(point.x,float(12),clerestory,float(1.8))
    const pool=port.mul(exp(z.sub(long.v0).abs().mul(-.16))).mul(across)
    const grazing=smoothstep(6,10,y).mul(smoothstep(11,14,y).oneMinus())
    const spill=sky.mul(vec3(.16,.23,.33)).mul(across).mul(smoothstep(4,11,y).mul(.91).add(.25)).mul(floorSky)
    const foot=smoothstep(.06,.81,inset.add(y.sub(level).abs())).mul(.72).add(.28)
    const reveal=smoothstep(.2,1.25,inset).mul(.69).add(.31)
    const upward=smoothstep(.75,.99,normalWorldGeometry.y)
    // The lower brick facing sits behind the projecting piers. Fade
    // mortar joints below a pixel instead of sampling a distant grille.
    const facing=across.mul(smoothstep(.12,.2,abs(z.sub(long.v1))).oneMinus()).mul(smoothstep(7.88,7.92,y).oneMinus()).mul(upward.oneMinus())
    const course=y.sub(level).div(.095),joint=point.x.div(.29).add(floor(course).mul(.5))
    const brick=vec2(joint,course)
    const width=fwidth(vec2(point.x.div(.29),course)).clamp(.015,.48)
    const line=abs(fract(brick.add(.5)).sub(.5))
    const grout=smoothstep(width.negate(),width,line.sub(vec2(.019,.053)))
    const bond=grout.x.mul(grout.y).oneMinus().mul(.36)
    const cap=smoothstep(7.51,7.91,y)
    const glazed=vec3(1,.74,.5).mul(bond).add(vec3(.32,.23,.14).mul(cap))
    directDiffuse.addAssign(diffuseColor.rgb.mul(glazed).mul(facing))
    const bounced=sky.mul(pool).mul(grazing.add(.36)).mul(mix(reveal,1,upward))
    // Light reflected from the stone warms the underside of the beams.
    // The wall facing an opening receives more sky than its deep reveals.
    const facingWindow=turned(axis,normalWorldGeometry).z.mul(mix(.5,-.5,across)).add(.5)
    const lift=smoothstep(level,level+6,y)
    const lateral=exp(abs(abs(x).sub(6)).mul(-.36))
    const reach=exp(abs(y.sub(window.arch-1)).mul(-.22))
    const returnLight=mix(vec3(.22,.2,.17),vec3(.65,.53,.39),lift)
      .mul(mix(1,lateral.mul(.94).add(.18).mul(reach),across))
      .mul(mix(.37,1,facingWindow)).mul(upward.oneMinus()).mul(sky)
      .mul(across.add(daylight.mul(view)).min(1)).mul(contact)
    indirectDiffuse.mulAssign(diffuse.add(spill).add(bounced).add(returnLight).mul(mix(1,foot,across)))
    // The two ends of the long hall have a window or a row of lamps of their own.
    const west=smoothstep(long.u0-.35,long.u0+.05,point.x).oneMinus(),east=smoothstep(long.u1-.05,long.u1+.35,point.x)
    const glow=sky.mul(vec3(.115,.127,.143)).mul(exp(point.x.sub(rooms.west.u0).max(0).mul(-.03))).mul(facingWest(axis)).add(vec3(.36,.29,.2))
    indirectDiffuse.addAssign(diffuseColor.rgb.mul(glow.mul(west).add(vec3(.5,.4,.28).mul(east))).mul(skirting))
    easeDay(light)
    const low=smoothstep(.12,.6,sunward.y).oneMinus()
    directDiffuse.addAssign(diffuseColor.rgb.mul(mix(vec3(6.8,4.7,2.52),vec3(19,11,4.7),low)).mul(sun))
  }
}

/** A honed stone floor. It shows the window and the lamps softly, and picks up the passing crowd when the room mirror is active. */
export function stoneGloss({axis,stone,tile,passage,floor:level,middle,half,from,to,window,rings,clerestory}:HallGloss):Shape{
  // Where the light of the lamps is traced, `lampShine` has them.
  const plainly=initialLevel.passes===3?tracedRooms.oneMinus():float(1)
  const pane=colour(window.light)
  return ({directSpecular})=>{
    // Three clears the light where it is first used, so use it outside the branch.
    const shine=vec3(0).toVar()
    const spot=uv().mul(tile).sub(vec2(middle,0)).toVar(),way=varying(turned(axis,fromEye()))
    const {arch,long}=rooms
    const limit=clerestory.length?long.v0:from
    If(spot.y.greaterThan(limit).and(spot.y.lessThan(to+.4)).and(abs(spot.x).lessThan(half)),()=>{
      const ray=normalize(way).toVar(),down=ray.y.negate().clamp(.02,1).toVar()
      const mirror=down.oneMinus().pow(3).mul(.89).add(.11).mul(texture(stone,uv()).g.mul(.9).add(.55))
      const far=max(float(to).sub(spot.y),.1).toVar(),go=far.div(max(ray.z,.02)).toVar()
      const hit=vec2(spot.x.add(ray.x.mul(go)),down.mul(go).sub(window.arch-level)).toVar()
      const side:Node<'float'>=select(hit.y.greaterThan(0),length(hit),abs(hit.x))
      const edge=max(float(window.low-window.arch).sub(hit.y),side.sub(window.half)),blur=far.mul(.063).add(.28)
      const glass=smoothstep(blur.negate(),blur,edge).oneMinus().mul(step(.02,ray.z))
      const up=spot.add(ray.xz.mul(float(rings.height-level).div(down))).toVar()
      const row=clamp(floor(up.y.sub(rings.first).div(rings.step).add(.5)),0,2).mul(rings.step).add(rings.first)
      const ring=length(vec2(up.x,up.y.sub(row).mul(.6))).sub(1.75)
      const lamp=exp(ring.mul(ring).mul(-.9))
      const bars=abs(fract(hit.mul(vec2(8/window.half,1/.95)).add(.5)).sub(.5))
      const panes=smoothstep(.02,.18,bars.x.min(bars.y)).mul(.46).add(.54)
      const through=float(1).toVar()
      if(clerestory.length)If(spot.y.lessThan(from),()=>{
        // Only a ray that clears both jambs and the soffit can carry
        // Kaivokatu's arched window into the passage and the long hall.
        const first=max(0,float(arch.v0).sub(spot.y)).div(max(.02,ray.z))
        const last=max(0,float(arch.v1).sub(spot.y)).div(max(.02,ray.z))
        const side=max(abs(spot.x.add(ray.x.mul(first))),abs(spot.x.add(ray.x.mul(last))))
        const gap=max(side.sub((arch.u1-arch.u0)/2),last.mul(down).sub(passage-level))
        through.assign(smoothstep(-.46,.46,gap).oneMinus().mul(step(.02,ray.z)))
      })
      // Rough stone spreads the smaller chandelier images well before
      // the broad window disappears at the far end of the hall.
      const distance=smoothstep(11,38,far)
      const glint=lamp.mul(plainly).mul(mix(1.54,.18,distance)).mul(smoothstep(1.7,2.1,abs(ring)).oneMinus())
      const reflected=pane.mul(glass).mul(.34).mul(mix(panes,1,distance.mul(.76))).add(vec3(1,.86,.62).mul(glint))
      shine.assign(mirror.mul(reflected).mul(through))
    })
    If(spot.y.greaterThan(long.v0).and(spot.y.lessThan(long.v1)),()=>{
      const down=max(.03,normalize(way).y.negate())
      const reflected=spot.add(way.xz.mul(float(10.75-level).div(max(.04,way.y.negate()))))
      const bay=fract(reflected.x.add(middle-long.u0-2.3).div(4.6).add(.5)).sub(.5).mul(4.6)
      const span=reflected.y.sub((long.v0+long.v1)/2)
      const streak=exp(bay.pow2().mul(-.28).sub(span.pow2().mul(.55)))
      shine.addAssign(vec3(.72,.49,.25).mul(plainly).mul(streak).mul(down.oneMinus()))
      if(clerestory.length){
        const north=way.z.negate(),deep=spot.y.sub(long.v0)
        const travel=deep.div(max(.01,north))
        const x=spot.x.add(middle).add(way.x.mul(travel)),y=float(level).sub(way.y.mul(travel))
        const image=highWindow(x,y,clerestory,deep.mul(.056).add(.12))
        const polish=texture(stone,uv()).g.pow2().mul(3.25).add(.04)
        // The rough stone spreads the bright lintels below the clear image.
        // Viewed down the hall, polishing stretches the window image
        // towards the eye along the floor, across many individual slabs.
        const glow=highWindow(x,y.add(1.7),clerestory,float(4.5))
        shine.addAssign(pane.mul(glow).mul(step(.01,north)).mul(polish).mul(.94))
        shine.addAssign(pane.mul(image).mul(step(.01,north)).mul(down.oneMinus()).mul(polish).mul(1.42))
      }
    })
    if(clerestory.length){
      shine.mulAssign(hall.live.mul(-.87).add(1))
      shine.addAssign(polishedStone(stone,level))
    }
    directSpecular.addAssign(shine.add(lampShine(stone)))
  }
}

/** Tells whoever follows the light by itself how smooth this floor is. The joints are dull. */
export const polished=<M extends object>(material:M,stone:Texture,smooth=STONE)=>Object.assign(material,{polish:roughness(stone,smooth)})
/** How rough the smoothest slabs of a stone floor are, and the oiled boards of a restaurant. */
const STONE=.17
export const BOARDS=.36
const roughness=(stone:Texture,smooth:number)=>mix(.42,smooth,smoothstep(.07,.31,texture(stone,uv()).g))
/** What a floor of this `stone` shows of the lamps over it, where their light is traced. Tables and chairs hide all but a `share`, and dull grains break up the streaks. A floor under a dark ceiling has little that is `pale` to show. */
export const lampShine=(stone:Texture,share=1,smooth=STONE,pale?:number)=>initialLevel.passes===3?lampsOnFloor(roughness(stone,smooth),pale).mul(smoothstep(.07,.31,texture(stone,uv()).g).mul(.6).add(.4)).mul(share):vec3(0)
/** The picture that polished stone has of its hall holds the lamps and pale walls as well. Both together turned a dark floor white, so where the light is traced only this much of it is left. */
export const imageShare=initialLevel.passes===3?mix(1,.25,tracedRooms):float(1)
/** Roughness spreads distant images. Individual slabs differ in polish,
 * while the dull joints lose nearly all the reflected light. Water lies `smooth` whatever its picture shows. */
export function polishedStone(stone:Texture,level:number,smooth=false){
  const down=normalize(varying(fromEye())).y.negate().saturate()
  const tone=texture(stone,uv()).g.toVar()
  const polish=smooth?float(1):smoothstep(.07,.31,tone).mul(.76).add(.24)
  const blur=down.oneMinus().mul(1.7).add(1.85).sub(polish)
  const reflected=seenIn(hall,vec3(0),positionWorld,undefined,blur)
  const fresnel=down.oneMinus().pow(3).mul(.32).add(.13)
  return reflected.mul(fresnel).mul(polish).mul(smoothstep(.1,.3,positionWorld.y.sub(level).abs()).oneMinus())
}

/** Light on coats and faces under the station roof, in the same frame as the windows. */
export const travellerLight:Shape=({indirectDiffuse})=>{
  const origin=hallWorld(0,0),east=hallWorld(1,0)
  const axis=[east.x-origin.x,east.z-origin.z]
  const p=turned(axis,positionWorld.sub(vec3(origin.x,0,origin.z)))
  const n=turned(axis,normalWorldGeometry)
  const indoors=smoothstep(rooms.long.v0-1,rooms.long.v0,p.z).mul(smoothstep(-1,0,p.z).oneMinus())
  const window=dot(n,vec3(0,.6,.8)).mul(.5).add(.5)
  const day=smoothstep(-.1,.12,tones.sunDir.y)
  const skylight=vec3(.75,.83,1).mul(window.pow2()).mul(day)
  const bounce=vec3(.48,.35,.23).mul(day.mul(.56).add(.44))
  // The west wing has lamps everywhere and windows only in its rooms.
  const wing=smoothstep(rooms.end.v0-1,rooms.end.v0,p.z).mul(smoothstep(rooms.long.v0-1,rooms.long.v0,p.z).oneMinus()).mul(step(p.x,rooms.travel.u1))
  const lamps=vec3(.86,.74,.58).mul(normalWorldGeometry.y.mul(.25).add(.75))
  indirectDiffuse.addAssign(diffuseColor.rgb.mul(skylight.add(bounce).mul(indoors).add(lamps.mul(wing))))
}

/** Clear glass before a shop. Seen straight on it hides nothing, and from the side it mirrors the hall across: the dark band
 * at the foot of the walls, pilasters between pale plaster, and the lamps over them. */
export function shopGlass(level:number){
  const material=new MeshBasicMaterial({transparent:true,depthWrite:false,side:DoubleSide,fog:false})
  if(initialLevel.stations!=='high'){material.color.set(0xb4c4c8);material.opacity=.07;return material}
  const origin=hallWorld(0,0),east=hallWorld(1,0),axis=[east.x-origin.x,east.z-origin.z] as const
  const p=turned(axis,positionWorld.sub(vec3(origin.x,0,origin.z))),view=normalize(turned(axis,fromEye())).toVar()
  // The panes stand along the walls or across the hall, so the side that hardly changes tells which.
  const slope=abs(dFdx(p.x)).add(abs(dFdy(p.x))).lessThan(abs(dFdx(p.z)).add(abs(dFdy(p.z))))
  const ray=select(slope,vec3(view.x.negate(),view.y,view.z),vec3(view.x,view.y,view.z.negate())).toVar(),facing=select(slope,abs(view.x),abs(view.z))
  const far=float(8).div(max(length(ray.xz),.05)),high=p.y.add(ray.y.mul(far)).sub(level),along=select(slope,p.z.add(ray.z.mul(far)),p.x.add(ray.x.mul(far)))
  const day=smoothstep(-.08,.2,tones.sunDir.y),bay=abs(fract(along.div(4.6)).sub(.5))
  const wall=mix(vec3(.05,.055,.05),mix(vec3(.62,.57,.47),vec3(.2,.13,.09),smoothstep(.4,.41,bay)),smoothstep(1.5,1.53,high)).mul(day.mul(.45).add(.55))
  const lamp=smoothstep(.05,.1,bay).oneMinus().mul(smoothstep(6.2,6.25,high)).mul(smoothstep(6.75,6.8,high).oneMinus())
  return steady(dress(material,{colorNode:vec4(wall.add(vec3(1.6,1.3,.9).mul(lamp)),facing.oneMinus().clamp(0,1).pow(4).mul(.62).add(.045).add(lamp.mul(.12)))}))
}

/** Daylight in the west wing. The eye is open for the day then, so its lamps hardly count. It comes in through the outer walls, and far into the gateway from both of its ends. */
export const wingDaylight:Shape=light=>{
  const {indirectDiffuse}=light
  const origin=hallWorld(0,0),east=hallWorld(1,0),{gate,hall:west,travel,south,end}=rooms
  const p=turned([east.x-origin.x,east.z-origin.z],positionWorld.sub(vec3(origin.x,0,origin.z)))
  const near=min(p.x.sub(west.u0),float(travel.u1).sub(p.x)).max(0)
  const open=smoothstep(gate.v0-.2,gate.v0-.05,p.z).mul(smoothstep(gate.v1+.05,gate.v1+.2,p.z).oneMinus())
  const share=mix(exp(near.mul(-.34)).mul(.34),exp(near.mul(-.16)).mul(3.4),open),day=smoothstep(-.08,.2,tones.sunDir.y)
  // The lamps of the high west hall and of the north hall do the work of windows. The low hallway lives by its own lamps, and the film closes for the street by day.
  const between=(x:Node<'float'>,a:number,b:number,edge:number)=>smoothstep(a-edge,a,x).mul(smoothstep(b,b+edge,x).oneMinus())
  const low=mix(1.25,1.75,between(p.x,south.u0-.12,south.u1+.12,.08)),high=between(p.z,west.v0-.1,west.v1+.1,.1)
  const lamps=mix(mix(mix(low,.66,high),.8,smoothstep(end.v1-.1,end.v1,p.z).oneMinus()),1.6,open)
  indirectDiffuse.mulAssign(mix(1,lamps,day).mul(fromAbove(.72)))
  indirectDiffuse.addAssign(diffuseColor.rgb.mul(vec3(.84,.93,1.06)).mul(share).mul(day))
  easeDay(light)
}

/** Daylight in the two restaurants: from the tall windows to the street, and from the bright hall through the glazed arch. */
export const diningDaylight:Shape=light=>{
  const {indirectDiffuse}=light
  const origin=hallWorld(0,0),east=hallWorld(1,0),{westDining,entrance}=rooms
  const p=turned([east.x-origin.x,east.z-origin.z],positionWorld.sub(vec3(origin.x,0,origin.z)))
  const windows=exp(float(westDining.v1).sub(p.z).max(0).mul(-.2)),arch=exp(max(float(entrance.u0).sub(p.x),p.x.sub(entrance.u1)).max(0).mul(-.24))
  const day=smoothstep(-.08,.2,tones.sunDir.y)
  // The tall windows stand in the south.
  const n=turned([east.x-origin.x,east.z-origin.z],normalWorldGeometry),side=mix(1,n.z.mul(.2).add(.97),day)
  indirectDiffuse.mulAssign(mix(1,1.95,day).mul(fromAbove(.6)).mul(side))
  indirectDiffuse.addAssign(diffuseColor.rgb.mul(vec3(.9,.95,1.02)).mul(windows.mul(.34).add(arch.mul(.16)).add(.05)).mul(day))
  easeDay(light,.9)
}

/** Sun and sky through a rectangular roof light, in the hall's own axes.
 * The lip of the well cuts the sun off earlier than the glazing. */
export function roofLight(axis:readonly [number,number],centre:readonly [number,number],top:number,
    well:readonly [number,number,number,number],glass:Color):Shape{
  const sky=colour(glass)
  const half=vec2((well[1]-well[0])/2,(well[3]-well[2])/2)
  return ({indirectDiffuse,directDiffuse})=>{
    const point=turned(axis,positionWorld.sub(vec3(centre[0],0,centre[1])))
    const light=turned(axis,tones.sunDir)
    const rise=max(0,float(top).sub(point.y))
    const slope=light.xz.div(max(light.y,.06))
    const lip=point.xz.add(slope.mul(rise))
    const hit=lip.add(slope.mul(2.45))
    const edge=max(abs(lip),abs(hit)).sub(half)
    const open=smoothstep(-.19,.19,max(edge.x,edge.y)).oneMinus()
    const shade=length(max(vec2(0),abs(point.xz).sub(half)))
    const spill=exp(shade.mul(-.17)).mul(normalWorldGeometry.y.mul(.42).add(.58))
    indirectDiffuse.mulAssign(sky.mul(spill).mul(.78).add(.94))
    const shaft=open.mul(windowSun).mul(smoothstep(.08,.26,light.y)).mul(max(0,dot(normalWorldGeometry,tones.sunDir)))
    directDiffuse.addAssign(diffuseColor.rgb.mul(vec3(3.6,2.86,1.93)).mul(shaft))
  }
}
