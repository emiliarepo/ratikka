import type {Object3D,Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,cameraPosition,cross,diffuseColor,dot,float,instancedArray,int,length,max,mix,mod,normalize,positionWorld,select,sin,cos,sqrt,step,varying,vec3,vec4} from 'three/tsl'
import {number} from '../gpu/nodes.js'
import {ROOMY,outputMode} from '../gpu/marks.js'
import {tunnelledLike,type Shape} from '../gpu/lit.js'
import {initialLevel} from '../levels.js'
import {stationPower} from '../current.js'

type F=Node<'float'>
type I=Node<'int'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
export type Triple=readonly [number,number,number]

/** What lights a room. A lamp gives `ink` to each side, so that a place `d` metres away that faces it gets `ink/d²`. A sheet of light is as bright as
 * `ink` from wherever one sees it. It reaches from `at` to both sides along `a` and `b` and shines towards a×b. A sheet of `sky` is a window, and shows
 * `ink` times as much light as the sky before it. */
export interface RoomSource {at:Triple;ink:Triple;size?:number;a?:Triple;b?:Triple;sky?:boolean}
/** A room that lamps light: its middle on the map, the way of its sides as cosine and sine, half its length along both, and the heights of floor and ceiling. */
export interface LitRoom {x:number;z:number;cos:number;sin:number;u:number;v:number;low:number;high:number;sources:readonly RoomSource[];
  /** The share of the light that its walls give back, if that is not `KEEPS`. */
  keeps?:number;
  /** A station so far down that no street shows there. Its light is traced only from down there, and that of the other rooms only from above. */
  deep?:boolean}
/** Rooms, lamps for each of them, and rows of numbers for both. */
export const ROOMS=48,MOST=64,ROOM=4,LAMP=4,ROWS=ROOMS*ROOM+ROOMS*MOST*LAMP
/** Metres that a room reaches into its walls, metres between two rooms that open into each other, and metres to the last room that counts. */
const SKIN=.3,JOINT=.9,REACH=130
/** Metres from which a room is seen from the street without its traced light. */
const FADES=60
/** The share of its light that a room keeps from one wall to the next, for a corner that nobody has looked at yet. */
const KEEPS=.6
/** A lamp in the next room is mostly behind the wall. It is asked less often, and counts for more then. */
export const NEXT=.25
/** The share of its lamps that reaches a place in a room past all that stands and hangs there. */
const REACHES=.55

/** Counts the changes. */
let version=0
const known=new Map<Object3D,readonly LitRoom[]>(),roots=new Set<Object3D>()
/** Tells of rooms whose light is to be traced, and of the drawing in which they stand. Returns how to take them back. */
export function lightRooms(rooms:readonly LitRoom[],drawn:Object3D){
  known.set(drawn,rooms)
  roots.add(drawn)
  version++
  return ()=>{known.delete(drawn);roots.delete(drawn);version++}
}
/** Drawings that come and go by themselves inside a larger one. Each has its own tree for the rays. */
export const litRoots=():ReadonlySet<Object3D>=>roots

/** How much of the light in rooms is traced. The guesses of their paint fade by it. */
export const roomShare=number()
/** The same while the eye itself is in such a room. It opens by what it sees there, by night too. */
export const eyeInRoom=number()
/** The same for this very picture. Whatever is mirrored keeps the guesses, as nobody measures its light. */
export const tracedRooms=roomShare.mul(select(outputMode.lessThan(-1.5).and(outputMode.greaterThan(-2.5)),1,0))
/** With traced light the paint of a room is drawn as if it had this much from everywhere. The light pass knows how much it really is. */
export const PLAIN=.6

const flat=(room:LitRoom,x:number,z:number)=>{
  const dx=x-room.x,dz=z-room.z
  return [dx*room.cos-dz*room.sin,dx*room.sin+dz*room.cos] as const
}
/** Is the eye deep below the street? */
let below=false
const deepDown=number()
export const farBelow=()=>below
/** Is this drawing there, and on the same side of the street as the eye? A station hangs in a frame of its own, which comes and goes. */
const there=(drawn:Object3D,rooms:readonly LitRoom[],deep:boolean)=>drawn.visible&&!!drawn.parent&&!!rooms[0]?.deep===deep&&(!deep||drawn.parent.visible)
/** Metres to the nearest room whose lamps are known, and 0 inside. */
export const metresToRoom=(eye:Triple,deep=below)=>{
  let far=Infinity
  for(const [drawn,rooms] of known)if(there(drawn,rooms,deep))for(const r of rooms){
    const [u,v]=flat(r,eye[0],eye[2])
    far=Math.min(far,Math.hypot(Math.max(0,Math.abs(u)-r.u),Math.max(0,Math.abs(v)-r.v),Math.max(0,r.low-eye[1],eye[1]-r.high)))
  }
  return far
}
const bright=([r,g,b]:Triple)=>r*.2126+g*.7152+b*.0722
const area=({a,b}:RoomSource)=>a&&b?4*Math.hypot(...a)*Math.hypot(...b):0
/** Metres from a source to the box of a room. */
function gap(room:LitRoom,{at:[x,y,z]}:RoomSource){
  const [u,v]=flat(room,x,z)
  return Math.hypot(Math.max(0,Math.abs(u)-room.u),Math.max(0,Math.abs(v)-room.v),Math.max(0,room.low-y,y-room.high))
}
const corners=(r:LitRoom)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>[r.x+s*r.u*r.cos+t*r.v*r.sin,r.z-s*r.u*r.sin+t*r.v*r.cos] as const)
/** Do two rooms touch, seen along the sides of the first? */
function touches(a:LitRoom,b:LitRoom){
  if(a.low>b.high+JOINT||b.low>a.high+JOINT)return false
  const inside=(room:LitRoom,other:LitRoom)=>{
    const at=corners(other).map(([x,z])=>flat(room,x,z))
    return [room.u,room.v].every((half,k)=>Math.min(...at.map(p=>p[k]))<half+JOINT&&Math.max(...at.map(p=>p[k]))>-half-JOINT)
  }
  return inside(a,b)&&inside(b,a)
}

/** All rooms around the eye as rows of four numbers. First four rows for each room: middle and way, size, the lamps it has, and the light that
 * comes back from its walls on average. Then the lamps. */
export function roomRows(eye:{x:number;z:number},out=new Float32Array(ROWS*4),deep=below){
  const all=[...known].flatMap(([drawn,rooms])=>there(drawn,rooms,deep)?[...rooms]:[])
  const far=(r:LitRoom)=>{const [u,v]=flat(r,eye.x,eye.z);return Math.hypot(Math.max(0,Math.abs(u)-r.u),Math.max(0,Math.abs(v)-r.v))}
  const near=all.filter(r=>far(r)<REACH).sort((a,b)=>far(a)-far(b)).slice(0,ROOMS)
  let row=ROOMS*ROOM
  near.forEach((room,i)=>{
    const wide=4*(room.u*2+room.v*2)*(room.high-room.low)/2+2*4*room.u*room.v,own=room.sources
    const worth=(s:RoomSource)=>bright(s.ink)*(area(s)||4)/Math.max(1,gap(room,s)**2)
    const beside=near.filter(r=>r!==room&&touches(room,r)).flatMap(r=>[...r.sources]).filter(s=>gap(room,s)<14)
    const lamps=[...own.map(s=>({s,next:false})),...beside.sort((a,b)=>worth(b)-worth(a)).map(s=>({s,next:true}))].slice(0,MOST)
    const mean=[0,0,0];let sky=0
    for(const s of own){
      const sent=area(s)||4*Math.PI
      if(s.sky)sky+=bright(s.ink)*sent
      else s.ink.forEach((c,k)=>{mean[k]+=c*sent})
    }
    const keeps=room.keeps??KEEPS,back=keeps/(1-keeps)/wide
    out.set([room.x,room.z,room.cos,room.sin,room.u+SKIN,room.v+SKIN,room.low-SKIN,room.high+SKIN,row,lamps.length,0,0,...mean.map(c=>c*back),sky*back],i*ROOM*4)
    for(const {s,next} of lamps){
      out.set([...s.at,s.size??.12,...s.ink,(s.sky?2:s.a?1:0)+(next?4:0),...s.a??[0,0,0],0,...s.b??[0,0,0],0],row*4)
      row+=LAMP
    }
  })
  return {rows:out,rooms:near.length,used:row}
}

/** The rooms on the graphics card. */
function plantRooms(){
  const store=instancedArray(ROWS,'vec4'),rows=store.toReadOnly(),count=number()
  /** Which room a place lies in, or -1. */
  const of=(p:V3)=>{
    const found=int(-1).toVar()
    Loop(ROOMS,({i}:{i:I})=>{
      If(float(i).greaterThanEqual(count),()=>{Break()})
      const a=rows.element(i.mul(ROOM)).toVar(),b=rows.element(i.mul(ROOM).add(1)).toVar(),x=p.x.sub(a.x).toVar(),z=p.z.sub(a.y).toVar()
      If(abs(x.mul(a.z).sub(z.mul(a.w))).lessThan(b.x).and(abs(x.mul(a.w).add(z.mul(a.z))).lessThan(b.y)).and(p.y.greaterThan(b.z)).and(p.y.lessThan(b.w)),()=>{found.assign(i);Break()})
    })
    return found
  }
  /** One lamp of the `room`, chosen by what it would send to a place `p` that faces `n`: the way to it, metres, and its light there as if it were
   * the only one. `sky` tells how bright the sky is that way. */
  const lampOn=(p:V3,n:V3,room:I,chance:()=>F,sky:(d:V3)=>V3)=>{
    const about=rows.element(room.mul(ROOM).add(2)).toVar(),u=chance(),v=chance(),pick=chance(),sum=float(0).toVar()
    const way=vec3(0,1,0).toVar(),far=float(0).toVar(),light=vec3(0).toVar(),open=float(0).toVar()
    const round=u.mul(Math.PI*2).toVar(),high=v.mul(2).sub(1).toVar(),ball=vec3(cos(round),0,sin(round)).mul(sqrt(high.mul(high).oneMinus().max(0))).add(vec3(0,1,0).mul(high)).toVar()
    Loop(MOST,({i}:{i:I})=>{
      If(float(i).greaterThanEqual(about.y),()=>{Break()})
      const row=int(about.x).add(i.mul(LAMP)).toVar(),place=rows.element(row).toVar(),ink=rows.element(row.add(1)).toVar(),kind=mod(ink.w,4).toVar(),e=ink.rgb.toVar(),at=place.xyz.toVar()
      If(kind.greaterThan(.5),()=>{
        const a=rows.element(row.add(2)).xyz.toVar(),b=rows.element(row.add(3)).xyz.toVar()
        at.addAssign(a.mul(u.mul(2).sub(1)).add(b.mul(v.mul(2).sub(1))))
        // The length of a×b is a quarter of the sheet.
        const q=at.sub(p).toVar(),d=max(dot(q,q),.05).toVar()
        e.mulAssign(max(dot(cross(a,b),q).negate(),0).div(sqrt(d)).mul(4/Math.PI).div(d))
      }).Else(()=>{
        at.addAssign(ball.mul(place.w))
        const q=at.sub(p).toVar()
        e.divAssign(max(dot(q,q),.09))
      })
      const q=at.sub(p).toVar(),metres=sqrt(max(dot(q,q),1e-4)).toVar(),l=q.div(metres).toVar(),own=dot(e,vec3(.2126,.7152,.0722)).mul(max(dot(l,n),0)).mul(select(ink.w.greaterThan(3.5),NEXT,1)).toVar()
      If(own.greaterThan(0),()=>{
        sum.addAssign(own)
        const share=own.div(sum).toVar()
        If(pick.lessThan(share),()=>{
          way.assign(l);far.assign(metres);light.assign(e.mul(max(dot(l,n),0)).div(own));open.assign(step(1.5,kind))
          pick.divAssign(share)
        }).Else(()=>{pick.assign(pick.sub(share).div(share.oneMinus().max(1e-5)))})
      })
    })
    If(open.greaterThan(.5),()=>{light.mulAssign(sky(way))})
    return {way,far,light:light.mul(sum).toVar()}
  }
  /** What comes back from the walls of a room on average. */
  const mean=(room:I,sky:V3)=>{const m=rows.element(room.mul(ROOM).add(3)).toVar();return m.rgb.add(sky.mul(m.w))}
  /** What a place would get from all lamps of a `room` at once if hardly anything stood between. It stands in until rays have come, so that nobody sees them come. */
  const guess=(p:V3,n:V3,room:I,sky:(d:V3)=>V3)=>{
    const sum=vec3(PLAIN*Math.PI).toVar()
    If(room.greaterThanEqual(int(0)),()=>{
      const about=rows.element(room.mul(ROOM).add(2)).toVar()
      sum.assign(mean(room,sky(vec3(0,1,0))))
      Loop(MOST,({i}:{i:I})=>{
        If(float(i).greaterThanEqual(about.y),()=>{Break()})
        const row=int(about.x).add(i.mul(LAMP)).toVar(),ink=rows.element(row.add(1)).toVar(),kind=mod(ink.w,4).toVar(),q=rows.element(row).xyz.sub(p).toVar(),d=dot(q,q).toVar(),l=q.div(sqrt(max(d,1e-4))).toVar()
        const e=ink.rgb.mul(max(dot(l,n),0)).mul(select(ink.w.greaterThan(3.5),NEXT,1)).mul(REACHES).toVar()
        If(kind.greaterThan(.5),()=>{
          // As a disc of the same size, which stays right close by.
          const front=cross(rows.element(row.add(2)).xyz,rows.element(row.add(3)).xyz).mul(4).toVar()
          e.mulAssign(max(dot(front,l).negate(),0).div(d.mul(Math.PI).add(length(front))))
          If(kind.greaterThan(1.5),()=>{e.mulAssign(sky(l))})
        }).Else(()=>{e.divAssign(max(d,.09))})
        sum.addAssign(e)
      })
    })
    return sum
  }
  let sent=''
  const last={x:Infinity,z:Infinity}
  /** Sends the rooms around the eye when they have changed or it has gone on. */
  function update(eye:Vector3,deep:boolean){
    below=deep
    deepDown.value=Number(deep)
    const now=version+'/'+deep+'/'+[...known].filter(([drawn,rooms])=>there(drawn,rooms,deep)).length
    if(sent===now&&Math.hypot(eye.x-last.x,eye.z-last.z)<12)return
    sent=now
    last.x=eye.x;last.z=eye.z
    const {value}=store,{rooms,used}=roomRows(eye,value.array as Float32Array<ArrayBuffer>)
    count.value=rooms
    value.clearUpdateRanges()
    value.addUpdateRange(0,used*4)
    value.needsUpdate=true
  }
  /** How much of the light in rooms is to be traced from here: all in and beside a room, and none from where it is not worth it, and how far the eye is in one of them. */
  const nearness=(eye:Vector3)=>{
    const far=metresToRoom([eye.x,eye.y,eye.z])
    return {near:Math.min(1,Math.max(0,(FADES-far)/20)),inside:Math.max(0,1-far/3)}
  }
  return {of,rows,lampOn,mean,guess,count,update,nearness,store}
}
let shared:ReturnType<typeof plantRooms>|undefined
/** Only Ultra asks for them. */
export const roomLights=()=>shared??=plantRooms()
export type RoomLights=ReturnType<typeof roomLights>

/** The colour of a surface with the mark of a lit room, where the light pass will ask for it. */
export const withRoom=(rest:V4,inside:F=float(1))=>vec4(rest.rgb,select(outputMode.lessThan(-1.5).and(outputMode.greaterThan(-2.5)).and(roomShare.greaterThan(0)).and(inside.greaterThan(.5)),ROOMY,rest.a))
/** What polished stone sends back of light from straight ahead. */
const STONE=.04
/** How much of the light on the walls a floor shows past chairs, benches and people. */
const WALLS=.7
/** A streak of a lamp stays below so many times what white paint would be there. One without an end is a solid white bar, and real stone breaks it up. */
const STREAK=.35
/** The lamps of the room on a polished floor, as soft streaks as wide as the stone is `rough`, and the pale walls behind them. The paint of the floor tells
 * only what falls on it, so without them it was a third darker than it is. Nothing stands between here: that takes rays. Under a dark ceiling `pale` is next to nothing. */
export const lampsOnFloor=(rough:F,pale=WALLS)=>Fn(()=>{
  const out=vec3(0).toVar()
  If(tracedRooms.greaterThan(0),()=>{
    const {rows,of,mean}=roomLights(),p=positionWorld,room=of(p.add(vec3(0,.1,0))).toVar()
    If(room.greaterThanEqual(int(0)),()=>{
      const about=rows.element(room.mul(ROOM).add(2)).toVar(),v=normalize(cameraPosition.sub(p)).toVar(),nv=max(v.y,.02).toVar(),alpha=rough.mul(rough).toVar(),all=mean(room,vec3(0)).toVar(),glare=vec3(0).toVar()
      Loop(MOST,({i}:{i:I})=>{
        If(float(i).greaterThanEqual(about.y),()=>{Break()})
        const row=int(about.x).add(i.mul(LAMP)).toVar(),place=rows.element(row).toVar(),ink=rows.element(row.add(1)).toVar(),kind=mod(ink.w,4).toVar(),q=place.xyz.sub(p).toVar()
        // The sky in a window and the lamps next door are for the rays.
        If(kind.lessThan(1.5).and(ink.w.lessThan(3.5)).and(q.y.greaterThan(0)),()=>{
          const d=max(dot(q,q),.09).toVar(),far=sqrt(d).toVar(),l=q.div(far).toVar(),e=ink.rgb.div(d).toVar(),size=place.w.toVar()
          If(kind.greaterThan(.5),()=>{
            const front=cross(rows.element(row.add(2)).xyz,rows.element(row.add(3)).xyz).mul(4).toVar()
            e.mulAssign(max(dot(front,l).negate(),0).div(Math.PI))
            size.assign(sqrt(length(front).div(Math.PI)))
          })
          // A wide lamp is a wider streak and no brighter one.
          const a=alpha.add(size.div(far).mul(.5)).clamp(.002,1).toVar(),a2=a.mul(a).toVar(),h=normalize(v.add(l)).toVar(),b=h.y.mul(h.y).mul(a2.sub(1)).add(1).toVar(),nl=l.y
          const g=float(.5).div(nl.mul(sqrt(nv.mul(nv).mul(a2.oneMinus()).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(a2.oneMinus()).add(a2)))).add(1e-5))
          const f=max(dot(v,h),0).oneMinus().pow(5).mul(1-STONE).add(STONE)
          glare.addAssign(e.mul(nl).mul(f.mul(g).mul(a2).div(b.mul(b).mul(Math.PI))))
          all.addAssign(e.mul(nl).mul(REACHES))
        })
      })
      // A rough mirror fades towards the horizon.
      const walls=mean(room,vec3(0)).mul(pale/Math.PI).mul(nv.oneMinus().pow(5).mul(max(rough.oneMinus().sub(STONE),0)).add(STONE))
      // The light pass multiplies all it finds here by the light on the floor.
      const most=max(all,.02).mul(STREAK/Math.PI)
      out.assign(glare.mul(most.div(most.add(max(glare.r,max(glare.g,glare.b))))).add(walls).mul(tracedRooms).div(max(all,.02).div(PLAIN*Math.PI)))
    })
  })
  return out
})()
/** What the threads of a black coat still send back of the light around them. */
const SHEEN=.032
let here:F|undefined
/** How much of the light on this point of somebody who walks about is traced. Each corner of the shape asks where it stands. */
export const tracedHere=()=>{
  here??=varying(Fn(()=>select(roomLights().of(positionWorld).greaterThanEqual(int(0)),1,0))() as unknown as F)
  return step(.5,here).mul(tracedRooms) as unknown as F
}
/** The plain paint of a room in place of all light so far. Without current a station is dark, and so is whoever stands there. No sky is mirrored there: it drew a pale line around everybody. */
export const plainHere:Shape=({directDiffuse,indirectDiffuse,directSpecular,indirectSpecular})=>{
  const traced=tracedHere()
  for(const part of [directDiffuse,directSpecular,indirectSpecular])part.mulAssign(traced.oneMinus())
  indirectDiffuse.assign(mix(indirectDiffuse,diffuseColor.rgb.add(SHEEN).mul(PLAIN).mul(mix(1,stationPower(),deepDown)),traced))
}
const roamers=new Map<Shape|undefined,Shape>()
/** The light of people and of what they carry. In a room whose light is traced it gives way, and the cells of the air around them answer. */
export function roaming(guess:Shape|undefined):Shape|undefined{
  if(initialLevel.passes!==3)return guess
  const known=roamers.get(guess)
  if(known)return known
  const shape=tunnelledLike(guess,light=>{guess?.(light);plainHere(light)})
  roamers.set(guess,shape)
  return shape
}
/** What a lamp around people adds to their colours, which a traced room knows by itself. */
export const unlessTraced=<K extends 'float'|'vec3'>(glow:Node<K>)=>(initialLevel.passes===3?(glow as unknown as F).mul(tracedHere().oneMinus()):glow) as unknown as Node<K>
/** The colour of somebody with the mark of a room. `cover` is how much of the point they fill. A mark leaves no room for halves, so there it is all or nothing. */
export const markHere=(rest:V4,cover:F)=>vec4(rest.rgb,select(tracedHere().greaterThan(0),select(cover.greaterThan(.5),ROOMY,0),cover))
