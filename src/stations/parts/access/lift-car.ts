import {bandRed} from '../platforms/symbols.js'
import {Batch,type Point} from '../platforms/frame.js'
import {servedLift,type LiftFloor,type LiftStop,type MiddleStop} from './vertical-lift.js'
import type {StationContact} from './walk-surface.js'
import {Group} from 'three'

export function glazedLeaf(group:Group,world:(p:Point)=>Point,side:number,width:number){
  const frame=new Batch(world),pane=new Batch(world)
  const half=width*.25-.033
  for(const v of [.05,.5,.95])frame.box(side*v*width,.02,0,.087,2.17,.052,0xb0b5b4)
  for(const h of [.021,2.046])frame.box(side*width/2,h,0,width+.009,.144,.049,0x989d9b)
  for(const v of [.25,.75]){
    const x=side*v*width
    pane.quad([x-half,.158,0],[x+half,.158,0],[x+half,2.057,0],[x-half,2.057,0],0x769db4,
      [.55,.72,1.22,1.45])
    for(const j of [-1,1])frame.box(x+j*(half-.01),.148,.019,.016,1.93,.014,0x44484c)
  }
  frame.box(side*(width-.031),.028,.024,.024,2.151,.019,0xb0b5b4)
  const solid=frame.finish(group),glass=pane.finish(group,.24)
  return ()=>{solid();glass()}
}

type CarSpec={cx:number;cz:number;depth:number;width:number;door:number;levels:readonly[number,number];
  upperSide:-1|1;travel:number;name:string;cab:string;destinations:readonly[string,string];
  atBottom?:boolean;streetFront?:boolean;customHeader?:boolean;glazed?:boolean;sameSide?:boolean;
  intermediate?:MiddleStop&{upperSide?:boolean}
  /** Metres that somebody outside stays away from the walls of the shaft, so that nobody looks into them. */
  room?:number}

/** Convert station positions to car coordinates for every part of a lift ride. */
export function liftContact(c:ReturnType<typeof createLiftCar>['contact'],local:(p:Point)=>Point){
  return {
    floor(p,x,z){const [u,,v]=local([x,p[1],z]);return c.floor(local(p),u,v)},
    obstructed:(p,q)=>c.obstructed(local(p),local(q)),
    advanceSupport:(p,dt)=>c.advanceSupport(local(p),dt),
    interaction:(p,a=false)=>c.interaction(local(p),a),
    ownsFloor:p=>c.ownsFloor(local(p)),canSave:p=>c.canSave(local(p)),
  } satisfies StationContact
}

export function orientedLift(spec:CarSpec,[x,z]:readonly[number,number],[dx,dz]:readonly[number,number]){
  const car=createLiftCar(spec),c=car.contact
  car.group.position.set(x,0,z)
  car.group.rotation.y=Math.atan2(dx,dz)
  const local=([u,y,v]:Point):Point=>[(u-x)*dz-(v-z)*dx,y,(u-x)*dx+(v-z)*dz]
  const contact=liftContact(c,local)
  return {...car,contact,contains:(p:Point)=>car.contains(local(p)),shaft:(p:Point)=>car.shaft(local(p))}
}

export function createLiftCar(spec:CarSpec){
  const {cx,cz,depth,width,door,levels}=spec,body=.215
  const group=new Group(),cab=new Group(),release:(()=>void)[]=[]
  group.name=spec.name;cab.name=spec.cab
  group.add(cab)
  const world=([x,y,z]:Point):Point=>[cx+x,y,cz+z]
  const steel=0x989d9b,trim=0xb0b5b4,bodywork=0x51585b,paper=0xf2e8ce
  const middle=spec.intermediate
  if(middle&&!(middle.y>levels[1]+2.7&&middle.y<levels[0]-2.7))throw Error('Insufficient clearance for intermediate landing')
  const face=[0,spec.sameSide?0:1,middle?.upperSide?0:1] as const
  const stop=(y:number):LiftStop=>y===levels[0]?0:y===levels[1]?1:2
  const sideAt=(y:number)=>face[stop(y)]
  const through=!spec.sameSide||middle&&!middle.upperSide
  const motion=servedLift(levels,spec.atBottom?1:0,spec.travel,middle)
  function request(y:number){return motion.request(stop(y))}
  function state(){
    const r=motion.state()
    const doors:[number,number]=[0,0]
    doors[face[r.level]]=r.doors[r.level]
    return {...r,doors}
  }
  // Glass doors show the bottom of the shaft while the car is upstairs. The pit
  // lies far below the landing, so that no floor check takes it for a place to stand.
  const bottom=levels[1]-(spec.glazed?1.2:.18)
  const mesh=new Batch(world),fixed=new Batch(world)
  mesh.box(0,-.045,0,2*width-.01,.045,2*depth+.01,0xa9aaa3)
  mesh.box(0,2.24,0,2*width+.03,.062,2*depth+.03,steel)
  for(const s of [-1,1]){
    mesh.box(s*(width-.019),0,0,.04,2.27,2*depth+.04,steel)
    mesh.box(s*(width-.048),.875,0,.063,.048,2*depth-.47,trim)
    mesh.box(s*(width-.05),1.905,0,.05,.038,2*depth,0xb3b8b3)
    fixed.box(s*(width+.049),bottom,0,.08,levels[0]-bottom+2.43,2*depth+.18,bodywork)
  }
  for(const z of [-.54,.54])
    mesh.box(0,2.208,z,1.35,.022,.116,0xffefd3)
  mesh.box(-width+.049,.85,.48,.058,.39,.12,bodywork)
  for(const h of [.97,1.07])mesh.box(-width+.086,h,.48,.014,.044,.052,0x86acb5)
  if(!through){
    mesh.box(0,0,-spec.upperSide*(depth-.036),width*2,2.25,.04,steel)
    mesh.box(0,.875,-spec.upperSide*(depth-.106),width*2-.21,.048,.064,trim)
  }
  release.push(mesh.finish(cab))
  function side(i:LiftFloor){return i===0?spec.upperSide:-spec.upperSide}
  function plane(i:LiftFloor){return depth*side(i)}
  const landings=middle?[...levels,middle.y]:levels
  for(const y of landings){
    const f=sideAt(y),z=plane(f)
    const b=new Batch(world)
    for(const s of [-1,1]){
      b.box(s*(door+.155),y,z,.31,2.253,.108,steel)
      b.box(s*(door+.015),y,z+side(f)*.036,.028,2.2,.078,trim)
      b.box(s*(width-.033),y,z+side(f)*.045,.019,2.253,.07,0x41474a)
    }
    b.box(0,y+2.197,z,2*width+.003,.257,.10,steel)
    // The sill overlaps the moving floor and landing. Keep its top 8 mm above both.
    b.box(0,y-.032,z+side(f)*.061,2*width-.016,.040,.286,trim)
    if(!spec.customHeader){
      b.box(0,y+2.322,z+side(f)*.077,1.207,.408,.044,bodywork)
      b.box(0,y+2.516,z+side(f)*.105,1.17,.18,.018,bandRed,true)
      b.box(-.27*side(f),y+2.364,z+side(f)*.106,.55,.135,.018,0x237496)
    }
    b.box(-.760*side(f),y+.889,z+side(f)*.077,.12,.27,.044,trim)
    b.box(-.760*side(f),y+1.010,z+side(f)*.105,.038,.049,.025,0x5190a6)
    if(f===1||!spec.streetFront)b.box(0,y+2.197,z+.068*side(f),door*1.88,.022,.041,paper)
    release.push(b.finish(group))
  }
  for(const f of [0,1] as const){
    const backing=(lo:number,hi:number)=>{
      if(hi>lo)fixed.box(0,lo,plane(f),2*width+.005,hi-lo,.059,bodywork)
    }
    let from=bottom
    for(const y of [...landings].sort((a,b)=>a-b)){
      if(sideAt(y)!==f)continue
      backing(from,y-.032)
      from=y+2.44
    }
    backing(from,levels[0]+2.46)
  }
  if(spec.glazed)fixed.box(0,bottom,0,2*width+.03,.06,2*depth,0x26292b)
  release.push(fixed.finish(group))
  function leaves(f:LiftFloor,moving:boolean,y=moving?0:levels[f]){
    const z=plane(f)-side(f)*(moving?.058:-.011)
    const slices=([-1,1] as const).map(s=>{
      const g=new Group()
      g.name=moving?'Car door leaf':'Landing door leaf'
      ;(moving?cab:group).add(g)
      if(spec.glazed){
        release.push(glazedLeaf(g,([x,h,t])=>world([x,y+h,z+side(f)*t]),s,door))
        return {g,s}
      }
      const m=new Batch(world)
      m.box(s*door/2,y+.021,z+s*.0025,door+.012,2.169,.046,moving?steel:0x7b8284)
      const face=side(f)*(moving?-1:1)
      const pane=(u:number,h:number):Point=>[s*u*door,y+h,z+s*.0025+face*.026]
      const reflection=[.55,.92,1.34,.88,.67,.95,.69]
      for(let i=0;i<reflection.length-1;i++){
        const a=i/6,r=(i+1)/6,l=reflection[i],t=reflection[i+1]
        for(const [low,high,u,v] of [[.024,.81,.47,.77],[.81,.94,.61,.52],[.94,1.86,.75,1.08],[1.86,2.184,1.08,.81]])
          m.quad(pane(a,low),pane(r,low),pane(r,high),pane(a,high),0x9ca5a9,[u*l,u*t,v*t,v*l])
      }
      m.box(s*.012,y+.024,z+face*.029,.022,2.16,.009,0x30363c)
      m.box(s*(door-.031),y+.028,z+.024*face,.024,2.151,.019,trim)
      release.push(m.finish(g))
      return {g,s}
    })
    return (clear:number)=>{
      for(const {g,s} of slices){g.position.x=s*clear*door;g.visible=clear<.995}
    }
  }
  const outer=landings.map(y=>leaves(sideAt(y),false,y)),inner=[leaves(0,true),through?leaves(1,true):undefined]
  let shown=''
  function update(){
    const r=state()
    cab.position.y=r.y
    outer.forEach((move,i)=>move(landings[i]===r.y?r.doors[sideAt(r.y)]:0))
    for(const f of [0,1] as const)inner[f]?.(r.doors[f])
    group.updateMatrixWorld(true)
  }
  /** Most lifts stand still. The first call follows whoever placed the group. */
  function follow(){
    const {y,doors}=state(),now=y+' '+doors
    if(now===shown)return
    shown=now
    update()
  }
  update()
  const inPlan=([x,,z]:Point,pad=0)=>Math.abs(x-cx)<width+pad&&Math.abs(z-cz)<depth+pad
  const landingAt=(y:number)=>landings.find(h=>Math.abs(h-y)<.14)
  const levelAt=(y:number)=>{
    const floor=landingAt(y)
    return floor===undefined?undefined:sideAt(floor)
  }
  const onCar=(at:Point)=>inPlan(at,.006)&&Math.abs(at[1]-motion.state().y)<.14
  const cmp=(p:Point,g:LiftFloor)=>(p[2]-cz-plane(g))*side(g)
  const beside=(y:number)=>y>=levels[1]-.3&&y<=levels[0]+2.4
  /** Metres from the plan of the car, less than nothing inside it. */
  const gap=([x,,z]:Point)=>Math.max(Math.abs(x-cx)-width,Math.abs(z-cz)-depth)
  /** Somebody outside walks into the shaft. They may walk up to the doors, and in when these are open. Whoever stands too near may still walk away. */
  function intoWall(from:Point,to:Point,f:LiftFloor|undefined){
    const next=gap(to),{room}=spec
    if(!room||next>=room||next>=gap(from)||!beside(to[1]))return false
    const atDoors=f!==undefined&&cmp(to,f)>=0&&Math.abs(to[0]-cx)<=door-body+.08
    return !atDoors||state().doors[f]<.96&&next<.15
  }
  const contact={
    floor(from,x,z){
      const p:Point=[x,from[1],z],r=motion.state(),f=levelAt(from[1])
      if(onCar(p))return r.y
      if(f!==undefined&&cmp(p,f)>-.009&&cmp(p,f)<.255&&Math.abs(x-cx)<door-.04)return landingAt(from[1])
    },
    obstructed(from,to){
      const a=inPlan(from),b=inPlan(to),f=levelAt(from[1]),r=state()
      if(!a&&!b)return intoWall(from,to,f)
      if(Math.abs(r.y-from[1])>.145)return true
      if(a&&b){
        if(Math.abs(to[0]-cx)>width-body)return true
        for(const i of [0,1] as const)
          if(cmp(to,i)>-body&&(r.doors[i]<.96||Math.abs(to[0]-cx)>door-body))return true
        return false
      }
      const outside=a?to:from
      return f===undefined||cmp(outside,f)<-.015||cmp(outside,f)>.26||r.doors[f]<.96||
        Math.abs(from[0]-cx)>door-body+.08||Math.abs(to[0]-cx)>door-body
    },
    advanceSupport(at,dt){
      const riding=onCar(at)
      const before=motion.state()
      if(before.phase==='ready')return riding?before.y:undefined
      const state=motion.step(dt)
      update()
      return riding?state.y:undefined
    },
    interaction(at,apply=false){
      const r=state(),f=levelAt(at[1])
      if(inPlan(at)&&onCar(at)){
        return motion.cabin(apply)
      }
      if(f===undefined||Math.abs(at[0]-cx)>.77||cmp(at,f)<0||cmp(at,f)>1.18)return
      const target=landingAt(at[1])!
      if(r.phase!=='ready'||r.y===target)return
      return {label:'Call lift',handled:apply?request(target):undefined}
    },
    canSave(at){return !inPlan(at,.11)},
    ownsFloor:at=>onCar(at),
  } satisfies StationContact
  return {group,contact,contains:(at:Point)=>onCar(at),state,update:follow,
    /** Whether a place lies within the walls of the shaft. */
    shaft:(at:Point)=>inPlan(at)&&beside(at[1]),
    dispose(){group.removeFromParent();release.forEach(f=>f());group.clear()}}
}
