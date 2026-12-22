import {Group} from 'three'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {dot,inPassage,normal,passage,passageCarry,passageFloor,section,sub,unit,type Plan} from '../../parts/access/passage.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {Point} from '../../parts/platforms/frame.js'
import {bankWidth,islandLobby} from './layout.js'
import {galleryGuards} from './gallery.js'
import {galleryCells} from './cells.js'
import {baySevenStairs,eastPassage,fareLines,hallObstacle,islandWall,publicLifts,publicPlan,publicDoors,publicProfile} from './public-plan.js'

function car(spec:typeof publicLifts[number]){
  const {cx,cz,yaw}=spec,cos=Math.cos(yaw),sin=Math.sin(yaw)
  const lift=createLiftCar({...spec,cx:0,cz:0,customHeader:true,glazed:spec.levels[1]===publicProfile.platform}),c=lift.contact
  lift.group.position.set(cx,0,cz)
  lift.group.rotation.y=yaw
  function local([x,y,z]:Point):Point{
    return [(x-cx)*cos-(z-cz)*sin,y,(x-cx)*sin+(z-cz)*cos]
  }
  function blocked(a:Point,b:Point){
    if(a[1]<spec.levels[1]-.14||a[1]>spec.levels[0]+2.4)return false
    const to=local(b),[x,y,z]=to
    if(Math.abs(x)<spec.width+.28&&Math.abs(z)<spec.depth+.26){
      if(Math.abs(x)>spec.width-.15)return true
      const stop=spec.stops.find(s=>Math.abs(y-s.y)<.15)
      if(stop&&z*stop.side<-spec.depth+.15)return true
    }
    return c.obstructed(local(a),to)
  }
  const contact:StationContact={
    floor:(from,x,z)=>{
      const [u,,v]=local([x,from[1],z])
      return c.floor(local(from),u,v)
    },
    obstructed:blocked,
    advanceSupport:(a,dt)=>c.advanceSupport!(local(a),dt),
    interaction:(a,apply)=>c.interaction!(local(a),apply),
    ownsFloor:a=>c.ownsFloor!(local(a)),
    canSave:a=>c.canSave!(local(a)),
  }
  return {...lift,contact,inside:(p:Point)=>{
    const [x,y,z]=local(p)
    return y>=spec.levels[1]-.14&&y<=spec.levels[0]+2.4&&Math.abs(x)<spec.width&&Math.abs(z)<spec.depth
  }}
}
function apron(x:number,z:number,y:number){
  for(const {threshold,label} of publicDoors){
    const {point:[a,h,b],outward,halfWidth}=threshold
    if(Number.isFinite(y)&&Math.abs(y-h)>.35)continue
    const s=Math.sin(outward),c=Math.cos(outward),u=(x-a)*s-(z-b)*c,v=Math.abs((x-a)*c+(z-b)*s)
    if(u>=-.12&&u<=(label==='H'?.45:.38)&&v<=(u<.22?halfWidth-.22:1.75))return h
  }
}
export function publicWalk(){
  const group=new Group(),cars=publicLifts.map(car)
  for(const c of cars)group.add(c.group)
  const plan=publicPlan(),{walkable,boundary}=galleryCells(plan.rooms,plan.openings)
  const guard=galleryGuards(boundary)
  const levels=[...new Set(plan.rooms.map(r=>r.waypoints[0][1]))]
  const banks=plan.banks.map(b=>{
    const a:Plan=[b.high[0],b.high[2]],d:Plan=[b.low[0],b.low[2]],axis=unit(a,d)
    const w=bankWidth(b.lanes)/2
    return passage(section(a,axis,w),section(d,axis,w),b.high[1],b.low[1],
      {lanes:b.lanes===3?[-1,-1,1]:[-1,1]})
  })
  banks.push(baySevenStairs)
  const gates=fareLines(plan.rooms),fire=eastPassage(plan.rooms)
  function blocked([x,y,z]:Point){
    const p:Plan=[x,z]
    if(Math.abs(y-publicProfile.platform)<.19&&islandWall(p)||Math.abs(y-publicProfile.hall)<.19&&hallObstacle(p))return true
    if(Math.abs(y-publicProfile.hall)<.19&&gates.some(g=>{
      const delta=sub(p,g.middle),across=Math.abs(dot(delta,g.side))
      return across>2.06&&across<3.31&&Math.abs(dot(delta,g.axis))<.28
    }))return true
    if(Math.abs(y-publicProfile.hall)<.19){
      const delta=sub(p,fire.middle),across=Math.abs(dot(delta,fire.side)),along=Math.abs(dot(delta,fire.axis))
      if(along<.27&&across>fire.width-.23&&across<fire.half+.2||
         along<1.17&&(across<.328||Math.abs(across-fire.width+.13)<.27))return true
    }
    return banks.some(b=>{
      if(y<b.y+b.rise-.19||y>b.y+.19)return false
      const delta=sub(p,b.start),along=dot(delta,b.axis)
      const across=Math.abs(dot(delta,normal(b.axis))),half=b.laneWidth*b.lanes.length/2
      const end=b.len+(b.lanes.length===3?islandLobby.depth:0)
      if(along<-.215||along>end+.215)return false
      if(b.lanes.length===3&&across<islandLobby.half+.215){
        if(across>half-.25)return true
        if(along>b.len+.22&&along<end-1.13)return false
      }
      if(Math.hypot(Math.max(-along,along-end,0),Math.max(0,across-half-.065))>.213)return false
      if(across>half-.29)return true
      const toRail=(across+half)%b.laneWidth
      return toRail<.29||toRail>b.laneWidth-.29
    })
  }
  function bankAt(x:number,y:number,z:number){
    const p:Plan=[x,z]
    return banks.find(b=>inPassage(b,p)&&y>=b.y+b.rise-.24&&y<=b.y+.24&&
      Math.abs((passageFloor(b,p)??Infinity)-y)<.24)
  }
  function floor(from:Point,x:number,z:number){
    const y=from[1],bank=bankAt(x,y,z)
    if(bank)return passageFloor(bank,[x,z])
    const level=levels.find(h=>Math.abs(h-y)<.2)
    if(level!==undefined&&walkable([x,level,z]))return level
    return apron(x,z,y)
  }
  const base:StationContact={
    floor,obstructed:(_,to)=>guard(to)||blocked(to),
    carry:([x,y,z])=>{
      const b=bankAt(x,y,z)
      if(b)return passageCarry(b,[x,z])
    },
  }
  const contact=cars.reduce((contact,c)=>joinStationContact(c.contact,contact),base)
  function contains(p:Point){
    return cars.some(c=>c.inside(p))||!!bankAt(...p)||floor(p,p[0],p[2])!==undefined
  }
  function blocksNativePlatformAt(p:Point){
    return blocked(p)||cars.some(c=>c.inside(p)||c.contact.obstructed(p,p))||
      banks.some(b=>Math.abs(b.y+b.rise-p[1])<.18&&inPassage(b,[p[0],p[2]]))
  }
  return {group,contact,contains,blocksNativePlatformAt,dispose(){cars.forEach(c=>c.dispose());group.removeFromParent()}}
}
