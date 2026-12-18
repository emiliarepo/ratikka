import {Batch,type Point} from '../stations/frame.js'
import {verticalLift,type LiftFloor} from '../access/vertical-lift.js'
import type {StationContact} from '../access/walk-surface.js'
import {CanvasTexture,Group,ShapeUtils,Vector2,Plane,SRGBColorSpace,Vector3} from 'three'

type Along=[s:number,d:number]
// OSM n1461895833 gives the pair's center (5.349,4.731); map/photo
// show two adjacent vertical cars, with opposite hall/deck approaches.
// Widths are passenger-clear game fits, not surveyed car specifications.
export const harbourLiftDoors=[4.26,6.44] as const
export const harbourLiftCentre=4.731
export const harbourLiftCarHalfWidth=.81
const halfDepth=1.025,carSide=harbourLiftCarHalfWidth,leafHalf=.64,body=.196
export const harbourLiftFront=harbourLiftCentre-halfDepth
export const harbourLiftBack=harbourLiftCentre+halfDepth
export const harbourLiftLowerPath:Along[]=[[2.96,harbourLiftBack],[7.72,harbourLiftBack],[7.72,8.82],
  [8.46,10.04],[9.49,11.43],[12.23,11.43],[12.23,13.20],[7.62,13.20],[5.63,11.90],[2.96,11.90]]
const inside=(s:number,d:number,p:Along[])=>p.reduce((yes,[x,z],i)=>{
  const [a,b]=p[(i+1)%p.length];return yes!==((z>d)!==(b>d)&&s<(a-x)*(d-z)/(b-z)+x)
},false)
const steel=0x797f7c,dark=0x353c3e,panel=0x9c9e98,trim=0x9fa8a4,blue=0x135d85
const direction=(floor:LiftFloor)=>floor===0?-1:1
const other=(floor:LiftFloor):LiftFloor=>floor===0?1:0
export const harbourLiftTravelSeconds=26.18 // 28s observed call/ride route reference, game timer includes both leaf phases.

type Origin={world:(p:Point)=>Point;local:(p:Point)=>Point;levels:readonly [number,number]}
export function createHarbourLifts({world,local,levels}:Origin){
  const group=new Group(),closers: (()=>void)[]=[]
  group.name='Ruoholahti: two real through-car lift shafts and the western platform lobby'
  const station=new Batch(world)
  const rt=harbourLiftLowerPath,low=levels[1]
  // The lift exits to the outer edge on the eastbound side, not into the
  // escalator core or across either rail. Continue past the rightmost edge
  // on the exact packed platform level.
  const polygon=(batch:Batch,p:Along[],height:number,tint:number)=>{
    for(const [a,b,c] of ShapeUtils.triangulateShape(p.map(([s,d])=>new Vector2(s,d)),[])){
      const f=(j:number):Point=>[p[j][0],height,p[j][1]]
      batch.quad(f(a),f(b),f(c),f(c),tint)
    }
  }
  polygon(station,rt,low-.005,0xbabbb0);polygon(station,rt,low+3.26,0x414d55)
  for(let i=1;i<rt.length;i++){
    if(i===5)continue // existing platform, not a newly playable door
    const [a,b]=rt[i],[c,d]=rt[(i+1)%rt.length]
    const f=(x:number,z:number,y:number):Point=>[x,low+y,z]
    for(const [lo,hi,tint] of [[0,.23,0x596368],[.23,2.43,0x9faeac],[2.43,2.59,0xc52d26],[2.59,3.26,0xb9c3c0]] as const)
      station.quad(f(a,b,lo),f(c,d,lo),f(c,d,hi),f(a,b,hi),tint,[.76,.86,1,.9])
  }
  for(const [a,b] of [[2.96,3.62],[4.90,5.80],[7.08,7.72]])station.box((a+b)/2,low,harbourLiftBack,b-a,3.24,.096,0x9faeac)
  for(const s of [3.61,5.38,7.0])station.box(s,low+3.19,7.82,1.30,.03,.11,0xf4f3e5)
  const shafts=harbourLiftDoors.map((s,ix)=>{
    const lift=verticalLift(levels,ix===0?0:1,harbourLiftTravelSeconds)
    const cab=new Group();cab.name=`Ruoholahti actual shaft ${ix+1} cabin`;group.add(cab)
    const localCab=(p:Point)=>world([s+p[0],p[1],harbourLiftCentre+p[2]])
    const walls=new Batch(localCab)
    walls.box(0,-.068,0,1.69,.068,2.11,0x777973)
    walls.box(0,2.31,0,1.74,.08,2.12,0x838e8e)
    for(const side of [-1,1]){
      walls.box(side*.834,0,0,.053,2.34,2.11,steel)
      walls.box(side*.799,.82,0,.06,.064,1.31,trim)
      for(const face of [-1,1])walls.box(side*.743,0,face*1.002,.18,2.34,.058,dark)
    }
    for(const at of [-.47,.47])walls.box(0,2.291,at,.97,.017,.106,0xf3f8e8)
    walls.box(-.794,.825,-.49,.067,.46,.15,dark)
    for(const h of [1.13,.99,.892])walls.box(-.75,h,-.49,.022,.049,.046,0x1d6f9e)
    closers.push(walls.finish(cab))
    function leaves(floor:LiftFloor,moveWithCab:boolean){
      const sign=direction(floor),d=harbourLiftCentre+sign*(halfDepth+(moveWithCab?-.044:.04))
      const y=moveWithCab?0:levels[floor]
      const groups=([-1,1] as const).map(side=>{
        const g=new Group();g.name=`Ruoholahti lift ${ix+1} ${moveWithCab?'cabin':'landing'} ${floor} leaf`; (moveWithCab?cab:group).add(g)
        const w=new Batch(world)
        w.box(s+side*(leafHalf*.5+.009),y+.018,d,leafHalf-.012,2.14,.046,moveWithCab?steel:panel)
        w.box(s+side*.038,y+.05,d+.027*sign,.021,2.06,.018,trim)
        closers.push(w.finish(g))
        const p=world([s,y,d]);return {g,side,p}
      })
      return (amount:number)=>{for(const {g,side,p} of groups){
        const q=world([s+side*amount*leafHalf,0,d]);g.position.set(q[0]-p[0],0,q[2]-p[2]);g.visible=amount<.996
      }}
    }
    const land=[leaves(0,false),leaves(1,false)] as const
    const insideCar=[leaves(0,true),leaves(1,true)] as const
    const cut=.25
    for(const side of [-1,1])station.box(s+side*(carSide+.023),low-.22,harbourLiftCentre,.084,
      levels[0]-low+2.44,2.21,dark)
    for(const f of [0,1] as const){
      const at=harbourLiftCentre+direction(f)*halfDepth,h=levels[f]
      for(const ds of [-1,1])station.box(s+ds*(leafHalf+.082),h,at,.155,2.31,.128,dark)
      station.box(s,h+2.225,at,1.60,.065,.13,steel)
      station.box(s,h+2.292,at,1.59,1.0,.114,f===0?0xb8bab2:0x9faeac)
      station.box(s+leafHalf+.25,h+.94,at+direction(f)*.07,.118,.266,.058,blue)
      station.box(s+leafHalf+.25,h+1.06,at+direction(f)*.11,.042,.042,.027,0xc8dfeb)
      // Fixed opposite side closed on its non-service plane. The cabin has
      // two usable faces, but only one aligns to a public floor at a time.
      station.box(s,h-.22,harbourLiftCentre-direction(f)*halfDepth,1.67,2.62,.054,dark)
      const y0=f===0?low+2.46:low+3.13,y1=levels[0]-.05
      if(y1>y0)station.box(s,y0,at,1.68,y1-y0,.066,dark)
      if(typeof document!=='undefined'){
        const c=document.createElement('canvas');c.width=256;c.height=60
        const ctx=c.getContext('2d')!;ctx.fillStyle='#176083';ctx.fillRect(0,0,256,60);ctx.fillStyle='#fff'
        ctx.font='bold 24px sans-serif';ctx.fillText(`Hissi / Hiss ${ix+1}`,19,38)
        const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace
        const b=new Batch(world,t),v=at+direction(f)*.084,y=h+2.495
        const lo=f===0?s+.52:s-.52,hi=f===0?s-.52:s+.52
        b.quad([lo,y,v],[hi,y,v],[hi,y+.24,v],[lo,y+.24,v],0xffffff)
        const dispose=b.finish(group);closers.push(()=>{dispose();t.dispose()})
      }
      // A grained steel comb lives only beside its actual floor.
      station.box(s,h-.022,at+direction(f)*cut*.14,1.272,.022,.15,0xa8aaa5)
    }
    return {s,lift,ix,cab,land,insideCar}
  })
  closers.push(station.finish(group))
  function update(){
    for(const {lift,cab,land,insideCar} of shafts){
      const r=lift.state();cab.position.y=r.y
      for(const f of [0,1] as const){land[f](r.doors[f]);insideCar[f](r.doors[f])}
    }
    group.updateMatrixWorld(true)
  }
  update()
  const inVolume=(s:number,d:number,c:number,pad=0)=>Math.abs(s-c)<=carSide+pad&&Math.abs(d-harbourLiftCentre)<=halfDepth+pad
  const levelAt=(y:number)=>Math.abs(y-levels[0])<=.13?0:Math.abs(y-levels[1])<=.13?1:undefined
  const lobby=(s:number,d:number)=>inside(s,d,rt)
  function cabin(s:number,y:number,d:number){
    return shafts.find(({s:c,lift})=>inVolume(s,d,c)&&Math.abs(y-lift.state().y)<.13)
  }
  function meshFloor(from:Point,x:number,z:number){
    const [s,y,d]=local([x,from[1],z]),room=cabin(s,y,d)
    if(room)return room.lift.state().y
    const f=levelAt(y)
    if(f!==undefined){
      const gate=harbourLiftCentre+direction(f)*halfDepth,q=(d-gate)*direction(f)
      // The flush landing comb overlaps the floor's body-radius erosion;
      // it supports a passenger right up to a closed door without opening it.
      if(q>=-.003&&q<.254&&shafts.some(v=>Math.abs(s-v.s)<leafHalf-body+.026))return levels[f]
    }
    if(f===1&&lobby(s,d))return low
  }
  function obstructed(from:Point,to:Point){
    const [a,y,b]=local(from),[s,,d]=local(to)
    for(const {s:c,lift} of shafts){
      const old=inVolume(a,b,c),next=inVolume(s,d,c)
      if(!old&&!next)continue
      const r=lift.state(),f=levelAt(y),same=Math.abs(r.y-y)<.14
      if(old&&next){
        if(!same)return true
        if(Math.abs(s-c)>carSide-body)return true
        const blocked=Math.abs(d-harbourLiftCentre)>halfDepth-body
        if(!blocked)continue
        const end=d<harbourLiftCentre?0:1
        if(r.doors[end]<.955||Math.abs(s-c)>leafHalf-body)return true
      }else{
        const end=(next?b:d)<harbourLiftCentre?0:1
        if(!same||f===undefined||f!==end||r.doors[f]<.955||Math.abs(s-c)>leafHalf-body||
           Math.abs(a-c)>leafHalf-body+.15||
           Math.abs((next?b:d)-(harbourLiftCentre+direction(f)*halfDepth))>.23)return true
      }
    }
    if(levelAt(y)===1&&lobby(a,b)&&!lobby(s,d)&&s<rt[5][0]-.05&&
      !shafts.some(({s:c})=>inVolume(s,d,c)))return true
    return false
  }
  const contact:StationContact={
    floor:meshFloor,obstructed,
    advanceSupport(at,dt){
      const [s,y,d]=local(at),rider=cabin(s,y,d)
      let next:number|undefined
      for(const q of shafts){const state=q.lift.step(dt);if(q===rider)next=state.y}
      return next
    },
    interaction(at,apply){
      const [s,y,d]=local(at),r=cabin(s,y,d),level=levelAt(y)
      if(r){
        const state=r.lift.state(),number=r.ix+1
        if(state.phase!=='ready')return {hint:state.phase==='travelling'?`Lift ${number} moving`:`Lift ${number} doors`}
        if(Math.abs(d-harbourLiftCentre)>halfDepth-.26||Math.abs(s-r.s)>carSide-body)return {hint:`Lift ${number} · step inside`}
        const label=state.level===0?`Lift ${number} to platform`:`Lift ${number} to ticket hall`
        return {label,hint:`Lift ${number}`,handled:apply?r.lift.request(other(state.level)):undefined}
      }
      if(level===undefined)return
      const gate=harbourLiftCentre+direction(level)*halfDepth,side=(d-gate)*direction(level)
      if(side<0||side>1.21)return
      const near=shafts.find(v=>Math.abs(v.s-s)<.82)
      if(!near)return
      const state=near.lift.state(),number=near.ix+1
      if(state.phase!=='ready')return {hint:`Lift ${number} · wait for doors`}
      if(state.level===level)return {hint:`Lift ${number} · enter the cabin`}
      return {label:`Call lift ${number}`,hint:`Lift ${number}`,handled:apply?near.lift.request(level):undefined}
    },
    canSave(at){const [s,y,d]=local(at);return !shafts.some(v=>inVolume(s,d,v.s,.12))||levelAt(y)!==undefined&&!cabin(s,y,d)},
    ownsFloor(at){const [s,y,d]=local(at);return levelAt(y)===1&&lobby(s,d)},
  }
  function contains(at:Point){const [s,y,d]=local(at);return !!cabin(s,y,d)||levelAt(y)===1&&lobby(s,d)||
    levelAt(y)!==undefined&&shafts.some(v=>inVolume(s,d,v.s,.055))}
  function roomCut(){
    const at=new Vector3(...world([0,0,0])),u=new Vector3(...world([1,0,0])).sub(at),v=new Vector3(...world([0,0,1])).sub(at)
    return [new Plane(u.clone().negate(),u.dot(at)+8.63),new Plane(u,-u.dot(at)-11.94),
      new Plane(v.clone().negate(),v.dot(at)+10.25),new Plane(v,-v.dot(at)-13.30),
      new Plane(new Vector3(0,-1,0),low+.018),new Plane(new Vector3(0,1,0),-low-3.28)]
  }
  return {group,contact,contains,roomCut,update,snapshot:()=>shafts.map(s=>s.lift.state()),
    dispose(){for(const release of closers)release();group.removeFromParent();group.clear()}}
}
