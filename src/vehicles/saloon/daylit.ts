import {ClampToEdgeWrapping,Data3DTexture,DataUtils,HalfFloatType,LinearFilter,RGBAFormat,RedFormat,UnsignedByteType,Vector2,Vector3,Vector4,type Object3D} from 'three'
import {Fn,If,Loop,abs,dot,exp,faceDirection,float,fract,max,min,mix,modelWorldMatrix,normalWorldGeometry,normalize,pow,select,sign,smoothstep,step,texture3D,uniform,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Work} from '../../core/works.js'
import {initialLevel} from '../../render/levels.js'
import {openSky} from '../../render/gpu/lit.js'
import {skyIn,tones,windowSun} from '../../render/rainlight/shaders.js'
import {ACROSS,AWAY,FINE,TRAM,UP,distances,gather,slices,type Hall} from './gather.js'
import {place,sight} from './glass.js'
import {LAMPS,clearance,leaving,paneAt} from './sunlight.js'
import {pixel} from './wear.js'

type F=Node<'float'>
type V3=Node<'vec3'>
const one=float(1)

/** Room for the grids of so many slices of car bodies, one behind the other. A card takes 2048 slices of a texture, and the fine grid has three for each
 * of these, so it lies in two halves beside each other. */
const DEEP=1360,HALF=DEEP/2,WIDE=ACROSS*6
let map:Data3DTexture|undefined,near:Data3DTexture|undefined,used=0
/** What a body knows of its daylight: where its grid begins, the end of the room that it starts from, how many slices it has and the
 * other end; half the width of the room as a ray meets it, its ceiling and its floor, and 1 for the Artic; X and half the width of its
 * white and its warm lamps; where along the car the doors on its right and on its left are; and from where to where each white lamp is, if
 * they are not one line; and the size of a cell of its grid with the height where that begins. */
export class Daylight{constructor(readonly plan:Vector4,readonly shell:Vector4,readonly lamps:Vector4,readonly doors:Vector4,readonly tubes:Vector2,readonly grid=new Vector4(...TRAM.cell,TRAM.foot)){}}
/** The lamps of a room, as X and half the width. */
type Lamps=readonly [white:readonly [number,number],warm:readonly [number,number]]
export interface Look {half:number;ceiling:number;floor:number;artic:boolean;lamps:Lamps;/** Metres from one white lamp to the next, and where one begins. */tubes?:readonly [pitch:number,from:number]}
const FAR=99
const known=new Map<string,Daylight>(),none=new Daylight(new Vector4(-1,0,0,0),new Vector4(1.12,2.69,.36,1),new Vector4(1,.01,1,.01),new Vector4(FAR,FAR,FAR,FAR),new Vector2)
/** The middle of each door of a body, two on its right and two on its left. Their panes reach lower than any window. */
export function doorsOf(panes:Hall['panes'],low=1.15){
  const own=[1,-1].flatMap(side=>{
    const found:[number,number][]=[]
    for(const {left,right} of panes.filter(p=>p.side===side&&p.base<low).sort((a,b)=>a.left-b.left)){
      const last=found.at(-1)
      if(last&&left-last[1]<.5)last[1]=right
      else found.push([left,right])
    }
    return [0,1].map(i=>found[i]?(found[i][0]+found[i][1])/2:FAR)
  })
  return new Vector4(...own)
}
/** All the grids. Materials that stand still have to watch it. */
export const sheet=()=>{
  if(map)return map
  map=new Data3DTexture(new Uint16Array(initialLevel.passes===3?WIDE*UP*DEEP*4:4),...(initialLevel.passes===3?[WIDE,UP,DEEP] as const:[1,1,1] as const))
  Object.assign(map,{format:RGBAFormat,type:HalfFloatType,minFilter:LinearFilter,magFilter:LinearFilter,wrapS:ClampToEdgeWrapping,wrapT:ClampToEdgeWrapping,wrapR:ClampToEdgeWrapping,needsUpdate:true})
  return map
}
/** How far the nearest thing is from each point of those rooms. */
const things=()=>{
  if(near)return near
  const size=initialLevel.passes===3?[ACROSS*FINE*2,UP*FINE,HALF*FINE] as const:[1,1,1] as const
  near=new Data3DTexture(new Uint8Array(size[0]*size[1]*size[2]).fill(255),...size)
  Object.assign(near,{format:RedFormat,type:UnsignedByteType,minFilter:LinearFilter,magFilter:LinearFilter,unpackAlignment:1,needsUpdate:true})
  return near
}
/** Whether the daylight of a room is followed through it, or only guessed from the height. */
export const follows=()=>initialLevel.passes===3
/** Work out how the day lights this body, once for all bodies like it. */
export function* dayIn(body:Object3D,hall:Hall,look=ARTIC):Work{
  if(!follows())return
  // Cars that are turned round differ by a hair.
  const key=JSON.stringify([hall,look],(_,v:unknown)=>typeof v==='number'?Math.round(v*1e3)/1e3:v),own=known.get(key)
  if(own){body.userData.daylit=own;return}
  const deep=slices(hall),light=yield* gather(hall,look.lamps[0][0]),close=yield* distances(hall)
  // Another car may have worked it out meanwhile.
  const twin=known.get(key)
  if(twin){body.userData.daylit=twin;return}
  if(used<HALF&&used+deep>HALF)used=HALF
  if(used+deep>DEEP)throw Error('No room for the daylight of another car')
  const {image}=sheet(),cells=image.data as unknown as Uint16Array
  for(let k=0;k<deep;k++)for(let j=0;j<UP;j++)for(let i=0;i<ACROSS;i++)for(let d=0;d<6;d++){
    const from=((k*UP+j)*ACROSS+i)*6+d,to=(((used+k)*UP+j)*WIDE+d*ACROSS+i)*4
    for(let c=0;c<3;c++)cells[to+c]=DataUtils.toHalfFloat(light.day[from*3+c])
    cells[to+3]=DataUtils.toHalfFloat(light.lamps[from])
  }
  sheet().needsUpdate=true
  const fine=things()
  const points=fine.image.data as unknown as Uint8Array,row=ACROSS*FINE,rows=UP*FINE,aside=used<HALF?0:row
  for(let n=0;n<close.length/row;n++)points.set(close.subarray(n*row,(n+1)*row),(used%HALF*FINE*rows+n)*row*2+aside)
  fine.needsUpdate=true
  const {half,ceiling,floor,artic,lamps:[white,warm],tubes=[0,0]}=look
  const plan=new Daylight(new Vector4(used,hall.from,deep,hall.to),new Vector4(half,ceiling,floor,Number(artic)),new Vector4(...white,...warm),doorsOf(hall.panes,look.floor+.79),new Vector2(...tubes),new Vector4(...(hall.grid??TRAM).cell,(hall.grid??TRAM).foot))
  used+=deep
  known.set(key,plan)
  body.userData.daylit=plan
}
const planOf=(o:Object3D|null|undefined):Daylight=>{
  for(;o;o=o.parent)if(o.userData.daylit instanceof Daylight)return o.userData.daylit
  return none
}
const ownFour=(of:Exclude<keyof Daylight,'tubes'>)=>uniform(none[of],'vec4').onObjectUpdate(({object})=>planOf(object)[of])
const plan=ownFour('plan'),shell=ownFour('shell'),lamps=ownFour('lamps'),doors=ownFour('doors'),grid=ownFour('grid')
/** A point of the body in the cells of its grid. */
const cellAt=(p:V3)=>p.sub(vec3(grid.x.mul(-ACROSS/2),grid.w,plan.y.sub(grid.z))).div(grid.xyz)
const tubes=uniform(none.tubes,'vec2').onObjectUpdate(({object})=>planOf(object).tubes)
/** Half the width of a room, its ceiling and its floor; and where along the car it begins and ends. */
export const roomShell=shell.xyz,roomEnds=vec2(plan.y,plan.w),lampRow=lamps.xy
/** The height of the ceiling, and 1 in the saloon of the long Artic. */
export const ceilingAt=shell.y,artic=shell.w
/** Metres along the car to the middle of the nearest door on this side. */
export const toDoor=()=>Fn(()=>{
  const own=mix(doors.zw,doors.xy,step(0,place.x)).toVar()
  return min(abs(place.z.sub(own.x)),abs(place.z.sub(own.y)))
})()
/** Metres along the car to the nearest door on either side, and how far away one is with the way across to it, which grows by degrees over the
 * middle of the aisle. */
export const toEntry=()=>Fn(()=>{
  const away=abs(place.z.sub(doors)).toVar(),right=place.x.mul(-1).add(.85).max(0),left=place.x.add(.85).max(0)
  const a=min(away.x,away.y).toVar(),b=min(away.z,away.w).toVar()
  return vec2(min(a,b),min(a.mul(a).add(right.mul(right).mul(.45)),b.mul(b).add(left.mul(left).mul(.45))).sqrt())
})()
/** 1 where the daylight of the room is known. A cab that is built as one with the saloon keeps its own light. */
export const followed=step(0,plan.x).mul(max(artic,step(plan.y.sub(.02),place.z).mul(step(place.z,plan.w.add(.9)))))

/** The share of the open sky that reaches a face at `p` that looks along `n`, with the colours of all that it was thrown back by, and as W
 * what the lamps give it. */
export const reaching=(p:V3,n:V3)=>{
  const q=cellAt(p.add(n.mul(grid.xyz).mul(.55))).toVar()
  const at=vec3(q.x.clamp(.5,ACROSS-.5),q.y.div(UP),q.z.clamp(.5,plan.z.sub(.5)).add(plan.x).div(DEEP)).toVar(),share=n.mul(n).toVar()
  const face=(way:number,towards:F)=>(texture3D(sheet(),vec3(at.x.add(select(towards.greaterThan(0),way,way+1).mul(ACROSS)).div(WIDE),at.yz),float(0)) as unknown as Node<'vec4'>)
  return face(0,n.x).mul(share.x).add(face(2,n.y).mul(share.y)).add(face(4,n.z).mul(share.z))
}

const grey=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
/** The day outside of the windows. The eye of a rider is used to the room, so the room is brighter than a camera set for the street has it. */
const GAIN=3.7
const outdoors=vec3(skyIn).mul(.6).add(vec3(tones.skyMid).mul(.4)).toVar()
/** The sky without most of its blue, which streets and walls take out of it. */
const unroofed=mix(vec3(grey(outdoors)),outdoors,windowSun.mul(-.21).add(.35)).mul(mix(vec3(1),vec3(1.035,1,.93),windowSun)).mul(windowSun.mul(.12).add(1))
export const day=unroofed.mul(openSky).toVar()
/** The same where `open` is the share of the sky that this place has, for a room so long that its front is in a tunnel and its rear is not. */
export const dayUnder=(open:F)=>unroofed.mul(open).mul(GAIN)

/** Of the car body, and turned to the side that shows. */
export const facing=normalize(vec4(normalWorldGeometry,0).mul(modelWorldMatrix).xyz.mul(faceDirection)).toVar()
/** The light of the day on this face, for its colour to throw back. */
export const daylit=()=>reaching(place,facing).rgb.mul(day).mul(GAIN)
/** The colour of the lamps to an eye that is used to them. */
const LAMPLIGHT=vec3(1.13,.98,.75)
/** What reaches even the narrowest gap, thrown back by coats, bags and glass that the grid does not know. */
const AMID=.11,AMID_BY_DAY=.03
/** The same with the lamps. `dark` is how dark it is outside, from 0 to 1. */
export const roomLight=(dark:F)=>{
  const all=reaching(place,facing).toVar()
  return all.rgb.add(AMID_BY_DAY).mul(day).mul(GAIN).add(LAMPLIGHT.mul(all.w.add(AMID)).mul(dark))
}
/** 1 in the open, and less where something is near: under a seat, in a corner, behind a panel. */
export const nestled=()=>Fn(()=>{
  const half=step(HALF-.5,plan.x).toVar(),shade=float(0).toVar()
  for(const [far,weight] of [[.07,.3],[.13,.38],[.21,.42]] as const){
    const q=cellAt(place.add(facing.mul(far)))
    const free=(texture3D(things(),vec3(q.x.clamp(.2,ACROSS-.2).div(ACROSS).add(half).div(2),q.y.div(UP),q.z.clamp(.2,plan.z.sub(.2)).add(plan.x).sub(half.mul(HALF)).div(HALF)),float(0)) as unknown as Node<'vec4'>).r.mul(AWAY)
    shade.addAssign(one.sub(free.div(far*.86)).clamp(0,1).mul(weight))
  }
  return exp(shade.mul(-1.4))
})()

/** Two slim lamps and the warmer lines of light beside them, as X and half the width. */
export const WHITE=[.565,.029] as const,WARM=[.462,.009] as const
const ARTIC:Look={half:1.12,ceiling:2.69,floor:.36,artic:true,lamps:[WHITE,WARM]}
const PANEL=vec3(.6,.62,.62)
/** What the lamps give a print after dark. */
const EVENING=vec3(.62,.52,.37)
/** Even light on the walls that a mirror shows. `dark` is how dark it is outside, from 0 to 1. */
const around=(p:V3,n:V3,dark:F)=>{
  const all=reaching(p,n).toVar()
  return all.rgb.add(AMID_BY_DAY).mul(day).mul(GAIN).add(LAMPLIGHT.mul(all.w.add(AMID)).mul(dark))
}
/** The displays at both ends of a body, half as wide as they are, their lower and upper edge, and how far they hang before its end. */
const BOARD=[.465,2.344,2.535,.098] as const
/** What a display shows at a place across it and up it, from 0 to 1. */
export type Shown=(u:F,v:F)=>V3
/** What a ray from `p` meets in the room: panes with the day behind them, lamps, panels and the floor. `rough` is how far a point of it spreads for each metre.
 * The corner between a wall and the ceiling or the floor is as soft as all else, or it would cut a matt panel in two. */
export const roomSeen=(p:V3,towards:V3,rough:F|number,dark:F=float(0),shown?:Shown)=>Fn(()=>{
  const way=towards.add(step(vec3(0),towards).mul(2).sub(1).mul(1e-4)).toVar()
  const side=shell.x.sub(p.x.mul(sign(way.x))).div(abs(way.x)).max(0).toVar()
  const end=select(way.y.greaterThan(0),shell.y,shell.z).sub(p.y).div(way.y).max(0).toVar(),far=min(min(side,end),9).toVar()
  const at=p.add(way.mul(far)).toVar(),soft=far.mul(rough).add(pixel).add(.004).toVar(),out=vec3(0).toVar()
  // How far below the ceiling, or above the floor, the ray meets the plane of the wall.
  const high=p.y.add(way.y.mul(side)),wall=smoothstep(soft.negate(),soft,select(way.y.greaterThan(0),shell.y.sub(high),high.sub(shell.z))).toVar()
  If(wall.greaterThan(.001),()=>{
    const inner=vec3(sign(way.x).negate(),0,0),panel=PANEL.mul(around(at,inner,dark))
    const leaves=leaving(p,way,shell.x).toVar(),open=smoothstep(soft.negate(),soft,clearance(leaves,paneAt(leaves,way)))
    // The street below the edge of the sky is darker than the sky.
    const street=day.mul(mix(.55,1.15,smoothstep(-.12,.3,way.y)))
    out.assign(mix(panel,street,open).mul(wall))
  })
  If(wall.lessThan(.999).and(way.y.greaterThan(0)),()=>{
    const aside=abs(at.x),strip=(x:F,half:F)=>smoothstep(soft.negate(),soft,half.sub(abs(aside.sub(x)))).mul(min(1,half.div(soft)))
    const ceiling=vec3(.72).mul(around(at,vec3(0,-1,0),dark))
    out.addAssign(ceiling.add(vec3(2.4,2.05,1.6).mul(strip(lamps.x,lamps.y))).add(vec3(2.6,1.8,1).mul(strip(lamps.z,lamps.w))).mul(one.sub(wall)))
  }).ElseIf(wall.lessThan(.999),()=>{out.addAssign(vec3(.055).mul(around(at,vec3(0,1,0),dark)).mul(one.sub(wall)))})
  if(shown){
    const end=select(way.z.greaterThan(0),plan.w.sub(BOARD[3]),plan.y.add(BOARD[3])).sub(p.z).div(way.z).toVar(),q=p.add(way.mul(end)).toVar()
    If(artic.greaterThan(.5).and(end.greaterThan(0)).and(end.lessThan(far.add(.05))).and(abs(q.x).lessThan(BOARD[0])).and(q.y.greaterThan(BOARD[1])).and(q.y.lessThan(BOARD[2])),()=>{
      out.assign(shown(q.x.mul(sign(way.z)).div(-2*BOARD[0]).add(.5),q.y.sub(BOARD[1]).div(BOARD[2]-BOARD[1])))
    })
  }
  return out
})()
/** The room as this face mirrors it. */
export const mirrored=(rough:F|number,dark?:F,shown?:Shown)=>{
  const view=normalize(sight)
  return roomSeen(place.add(facing.mul(.004)),view.sub(facing.mul(dot(view,facing).mul(2))),rough,dark,shown)
}
/** The lamps in brushed steel: one long soft line for each row, however round the bar is. */
export const gleaming=(dark:F)=>Fn(()=>{
  const view=normalize(sight),way=view.sub(facing.mul(dot(view,facing).mul(2))).toVar(),up=way.y.max(.03),far=shell.y.sub(place.y).div(up).min(9).toVar()
  const off=abs(place.x.add(way.x.mul(far))).sub(lamps.x).div(far.mul(.1).add(.05)).toVar()
  return vec3(1,.86,.66).mul(exp(off.mul(off).negate())).mul(smoothstep(.02,.3,way.y)).mul(dark.mul(.3).add(.35))
})()
/** The room in a wet floor. The film has small waves, which draw each lamp and pane out towards the eye and a little to its sides, more where the film is
 * thin. A tube is far
 * brighter than what else is in the room, so it keeps most of its light on the way. Where one lamp ends and the next begins the streak has a
 * gap, and a wide lamp behind a cover is less bright than a slim one. */
export const streaking=(dark:F,film:F)=>Fn(()=>{
  const view=normalize(sight).toVar(),out=vec3(0).toVar(),turn=float(.7).toVar(),aside=float(-1).toVar(),spread=film.mul(-.07).add(.1).toVar(),apart=step(.01,tubes.x)
  const met=place.z.add(view.z.div(abs(view.y).max(.02)).mul(shell.y.sub(place.y))).sub(tubes.y).div(tubes.x.max(.01)),off=float(.5).sub(abs(fract(met).sub(.5))).mul(tubes.x)
  const shines=mix(1,smoothstep(.05,.3,off),apart).toVar(),gain=mix(6,2.3,apart)
  Loop(8,()=>{
    const one=roomSeen(place.add(vec3(0,.004,0)),normalize(vec3(view.x.add(aside.mul(spread)),abs(view.y).mul(turn),view.z)),.03,dark).toVar()
    const over=dot(one,vec3(.3,.5,.2)).sub(.8).max(0).toVar()
    out.addAssign(one.mul(mix(1,shines,smoothstep(0,.5,over))).add(vec3(1,.9,.76).mul(over).mul(gain).mul(shines)))
    turn.mulAssign(1.105)
    // The other side, and each time a little nearer.
    aside.mulAssign(-.86)
  })
  return out.div(8)
})()
/** The share that a smooth face mirrors, which grows as the eye looks along it. */
export const glancing=(straight:number,along=1)=>pow(one.sub(abs(dot(normalize(sight),facing))).clamp(0,1),4).mul(along-straight).add(straight)

/** What the lamps add by day, when they are weaker than the windows: a glow on the ceiling between them, and a little on all that looks up. */
export const lampsByDay=(dark:F=float(0))=>{
  const {x,y}=place,aside=abs(x),up=facing.y
  const above=smoothstep(ceilingAt.sub(.09),ceilingAt.sub(.03),y).mul(up.negate().max(0)),beside=exp(abs(aside.sub(lamps.z)).mul(dark.mul(-6).sub(10)))
  const from=vec2(aside.sub(lamps.x),y.sub(ceilingAt).add(.04)).toVar(),below=max(0,up).mul(.1).div(dot(from,from).add(.55))
  return vec3(1,.76,.45).mul(above).mul(beside).mul(step(.001,lamps.w)).mul(.5).add(LAMPS.mul(below).mul(one.sub(dark)))
}
/** How far the light of the day rules the room, from 0 to 1. */
export const ruling=(daylight:F)=>smoothstep(.2,.75,daylight).mul(followed).mul(openSky)
/** The light on a print in the room. */
export const chartLight=(daylight:F)=>{
  const dark=one.sub(smoothstep(.2,.75,daylight).mul(openSky))
  return mix(EVENING.mul(1.25),roomLight(dark).add(lampsByDay(dark)),followed).mul(.86)
}
