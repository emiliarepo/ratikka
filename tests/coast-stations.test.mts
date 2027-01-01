import {complete} from '../web/core/works.js'
import {sweep,type WallTile} from '../web/town/buildings/walls.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group} from 'three'
import {list,numbers,record} from '../web/core/rc.js'
import {Batch,xyz,type Point} from '../web/render/mesh.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {accessDeck} from '../web/stations/rail/access.js'
import {coastSteps,coastHouses,coastIslands,wallScreen} from '../web/stations/rail/coast.js'
import {clearance,walked} from '../web/stations/rail/coast-clearance.js'
import {coastCrossings,openRailing,openWalls} from '../web/stations/rail/coast-crossings.js'
import {coastPlan,stationPlans} from '../web/stations/rail/coast-plan.js'
import type {Canopy} from '../web/stations/rail/canopy.js'
import {edgeBands} from '../web/stations/rail/platform-edge.js'
import {plainSides} from '../web/town/track/platform.js'
import {railing} from '../web/stations/rail/passages.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {doorways,stairwell,wellData,wellHole,wellPose} from '../web/stations/rail/stairwell.js'
import {carries,openSides} from '../web/stations/rail/walk-rails.js'
import {woodRoofs} from '../web/stations/rail/wood-roof.js'

// Both ends and the width of every platform in use, from a trial bake of the coast line.
const decks:[id:string,x:number,y:number,z:number,u:number,v:number,w:number,width:number][]=[
  ['w125828512',-3740.8,21.88,-5826.2,-4019.6,21.7,-5808.3,9.7],
  ['w125828479',-4558.4,20.85,-5904,-4894.5,21.3,-5996.8,7.7],
  ['w461400195',-5806.5,15.25,-5640.1,-5596.8,18.28,-5813.1,9.3],
  ['r21301390',-7126.5,8.87,-5520,-7415.6,9.57,-5559.6,6.5],
  ['r21301391',-7124.3,8.86,-5502.7,-7499.9,9.62,-5547.5,10.2],
  ['w225975280',-7526.8,9.63,-5531.1,-7124.9,8.83,-5480.7,7.8],
  ['w479462514',-8964.8,20.35,-5400.6,-9192.2,20.67,-5351.2,5.8],
  ['w5380921',-8965.7,20.37,-5385.4,-9192.9,20.68,-5335.7,4.8],
  ['w36842337',-10434.3,27.63,-5254.6,-10652.9,27.98,-5169.1,10.7],
  ['w27443519',-11902.6,27.41,-4723.9,-12169.6,26.79,-4673.6,5.1],
  ['w1310745967',-12128.1,26.95,-4668.1,-11900.2,27.5,-4711,3.8],
  ['w132925890',-13637,26.45,-4195.6,-13411.1,25.09,-4140.4,11.1],
  ['w34248970',-14800.6,17.19,-4111.7,-14572,18.61,-4060.9,10.9],
  ['w34007202',-15820.4,9.95,-4077,-16160.5,10.35,-3945.6,6.4],
  ['w34007203',-16140.4,10.4,-3933.4,-15866.6,10.06,-4038.7,9.3],
  ['w82662880',-19072.8,8.42,-2323,-19296.5,6.24,-2166.3,5.2],
  ['w461441829',-18951.2,8.54,-2389.2,-19172.8,7.89,-2234.3,7.5]
]
const mapped=decks.map(([id,x,y,z,u,v,w,width])=>{
  const {pose,length}=wellPose({points:[[x,y,z],[u,v,w]]}),r=width/2
  const points=([[-r,y,0],[r,y,0],[r,v,length],[-r,v,length],[-r,y,0]] as const).map(([a,h,s])=>xyz(pose,a,h,s))
  return {ids:[id],points}
})
const pen:unknown=new Proxy({},{get:()=>()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
const islands=coastIslands(mapped),batch=new StationBatch(),built=complete(coastSteps(islands,batch,new Group(),new Batch()))
const wells=islands.flatMap(i=>('wells' in i&&Array.isArray(i.wells)?i.wells:[]).filter(wellData))
const flat=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]-b[0],a[a.length-1]-b[b.length-1])

test('every list of trains hangs flat on a wall of its room, clear of signs, stairs and lifts',()=>{
  // The footbridge at Kera and its towers have no walls for one.
  assert.deepEqual(coastPlan.filter(s=>!s.screens?.length).map(s=>s.name),['Kera'])
  assert.equal(built.screens.length,coastPlan.flatMap(s=>s.screens??[]).length)
  for(const {name,rooms=[],screens=[],signs=[],ways=[],shafts=[]} of coastPlan)for(const {room:id,side,at} of screens){
    const room=rooms.find(r=>r.id===id),label=`${name} ${id} ${side}`
    assert.ok(room&&typeof room.height==='number'&&!room.open?.[side],label)
    const {rim}=room,a=rim[side],b=rim[(side+1)%rim.length],length=Math.hypot(b[0]-a[0],b[2]-a[2])
    const {centre:[x,y,z],out:[u,v],size}=wallScreen(room,side,at)
    assert.ok(at>size/2+.1&&at<length-size/2-.1,`${label} is ${at} m along ${length}`)
    assert.ok(Math.abs(u*(b[0]-a[0])+v*(b[2]-a[2]))<1e-9*length,label)
    // Somebody can stand before it, at the height of its middle.
    const floor=built.surface(x+u*.6,z+v*.6,y-1.9)
    assert.ok(floor&&!floor.blocked&&y-floor.y>1.6&&y-floor.y<2.2,label)
    assert.ok(y+.4<floor.y+room.height,label)
    for(const {at:[p,q,h],width} of signs)assert.ok(Math.hypot(p-x,q-z)>(width+size)/2||Math.abs(h-y)>width/8+.4,`${label} is behind a sign`)
    for(const {foot} of ways)assert.ok(Math.hypot(foot[0]-x,foot[1]-z)>1.4,`${label} is in the stairs`)
    for(const {at:[p,q]} of shafts)assert.ok(Math.hypot(p-x,q-z)>2,`${label} is in the lift`)
    for(const {at:[p,q]} of room.pillars??[])assert.ok(Math.hypot(p-x,q-z)>1,`${label} is behind a pillar`)
  }
})

const station=(name:string)=>coastPlan.find(s=>s.name===name)!
/** Every place that someone can reach on foot in the rooms of a station, on a grid. */
function reached(name:string,[x0,z0]:readonly [number,number],height=station(name).rooms![0].rim[0][1]){
  const step=.25,seen=new Map<string,Point>()
  const near=(x:number,z:number,y:number)=>{const hit=built.surface(x,z,y);return hit&&!hit.blocked?hit.y:undefined}
  const start=near(x0,z0,height)
  assert(start!==undefined,name)
  const queue:[number,number,number][]=[[0,0,start]]
  seen.set('0,0',[x0,start,z0])
  for(const [i,j,y] of queue)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const key=`${i+a},${j+b}`,x=x0+(i+a)*step,z=z0+(j+b)*step
    if(seen.has(key))continue
    const next=near(x,z,y)
    if(next===undefined||Math.abs(next-y)>.1)continue
    seen.set(key,[x,next,z])
    queue.push([i+a,j+b,next])
  }
  return [...seen.values()]
}
/** The sides of rooms that lead outside: to the street, or to stairs, a lift or a bridge. */
function mouths(name:string){
  const rooms=station(name).rooms??[]
  return rooms.flatMap(room=>Object.entries(room.open??{}).flatMap(([k,side])=>{
    if(side==='rail'||side==='window')return []
    const i=Number(k),a=room.rim[i],b=room.rim[(i+1)%room.rim.length]
    const shared=rooms.some(o=>o!==room&&[a,b].every(p=>beside(o.rim,p)))
    const at:Point=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]
    const {ways=[],walks=[],shafts=[]}=station(name)
    const ends=[...ways.map(w=>w.foot),...walks.flatMap(w=>[w.line[0],w.line[w.line.length-1]]),
      ...shafts.flatMap(({at:[x,z],door:[u,v],upper,lower,sameSide})=>{
        const d=Math.hypot(u-x,v-z),door=(e:number,y?:number)=>y===undefined?[]:[[x+e*1.4*(u-x)/d,z+e*1.4*(v-z)/d,y] as const]
        return [...door(1,upper),...door(sameSide?1:-1,lower)]})]
    const stairs=ends.some(([x,z,y])=>y!==undefined&&Math.hypot(x-at[0],z-at[2])<.6&&Math.abs(y-at[1])<.05)
    return shared?[]:[{room,a,b,at,stairs}]
  }))
}
const beside=(rim:readonly Point[],[x,y,z]:Point)=>rim.some((a,i)=>{
  const b=rim[(i+1)%rim.length],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz)))
  return Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)<.12&&Math.abs(a[1]+t*(b[1]-a[1])-y)<.05
})

test('platforms of a city without coast trains stay as they are',()=>{
  assert.deepEqual(coastHouses(mapped),[])
  const none=complete(coastSteps(mapped,new StationBatch(),new Group(),new Batch()))
  assert.equal(none.links.length+none.lifts.length+none.cuts.length,0)
  // Half a station is no station.
  const [one]=mapped.filter(i=>i.ids[0]==='w34007202')
  assert.equal(coastIslands([one])[0],one)
})

test('all eleven stations have a way in, and nothing is listed twice',()=>{
  assert.equal(coastPlan.length,11)
  assert.deepEqual(coastPlan.flatMap(s=>s.decks).sort(),decks.map(d=>d[0]).sort())
  const parts=coastPlan.flatMap(s=>[...s.ways??[],...s.shafts??[]].map(p=>p.id))
  assert.equal(new Set(parts).size,parts.length)
  for(const s of coastPlan){
    assert.equal(s.tracks.length,s.decks.length)
    assert((s.ways?.length??0)+(s.walks?.length??0)>0,s.name)
  }
})

test('steps and ramps are as steep as real ones',()=>{
  assert.equal(wells.length,coastPlan.flatMap(s=>s.ways??[]).length)
  for(const {id,points,steps} of [...wells,...built.links]){
    const a=points[0],b=points[points.length-1],rise=Math.abs(b[1]-a[1])
    if(steps)assert(rise/steps>.125&&rise/steps<.18,`${id} ${rise/steps}`)
    else assert(rise<=.09*flat(a,b),`${id} ${rise}`)
  }
})

test('a player can walk down every way to the underpass',()=>{
  for(const well of wells){
    const {surface}=stairwell(well,new StationBatch(),new Batch(),false),{pose,length}=wellPose(well)
    let y=well.points[0][1]
    for(let s=.1;s<length;s+=.2){
      const [x,,z]=xyz(pose,0,0,s),hit=surface(x,z,y)
      assert(hit&&!hit.blocked,`${well.id} at ${s}`)
      y=hit.y
    }
    assert(Math.abs(y-well.points[1][1])<.3,well.id)
  }
})

test('lifts stand clear of the stairs beside them, with room for both doors',()=>{
  const holes=wells.map(w=>({id:w.id,...wellHole(w)}))
  for(const {id,levels:[upper,lower],center,direction} of built.lifts){
    assert(upper-lower>2.8,id)
    assert(Math.abs(Math.hypot(...direction)-1)<1e-9,id)
    for(const h of holes){
      const dx=center[0]-h.pose.x,dz=center[1]-h.pose.z
      const s=dx*h.pose.tx+dz*h.pose.tz,r=dz*h.pose.tx-dx*h.pose.tz
      assert(Math.abs(s-h.s)>h.l/2+.9||Math.abs(r)>h.w/2+.9,`${id} in ${h.id}`)
    }
  }
})

test('no gap stays open between a wall and the frame of a lift behind it',()=>{
  let seen=0
  for(const {name,shafts=[],rooms=[],walls=[]} of coastPlan)for(const {id,at:[x,z],door} of shafts){
    const l=Math.hypot(door[0]-x,door[1]-z),u=(door[0]-x)/l,v=(door[1]-z)/l
    // Metres from the middle of the lift: out through its doors, and to the side.
    const local=(a:number,b:number)=>[(a-x)*u+(b-z)*v,(b-z)*u-(a-x)*v]
    for(const {rim,open={}} of rooms)for(const i of Object.keys(open).map(Number)){
      const a=rim[i],b=rim[(i+1)%rim.length],[p,q]=[local(a[0],a[2]),local(b[0],b[2])]
      // An opening of the wall right before the frame, which is 1.94 m wide and 2.27 m high.
      if(Math.abs(p[0]-q[0])>.3||Math.abs(p[0])>1.6||p[1]*q[1]>0||Math.min(Math.abs(p[1]),Math.abs(q[1]))<1.03)continue
      seen++
      const closed=(side:number,y:number)=>walls.some(({line:[c,d],low,high,width})=>{
        const [r,s]=[local(c[0],c[1]),local(d[0],d[1])]
        return low<=y&&high>=y&&Math.abs(r[1]-side)<=width/2+.001&&[r,s].every(([out])=>out*p[0]>0&&Math.abs(out)>1.2&&Math.abs(out)<Math.abs(p[0]))
      })
      const top=typeof open[i]==='number'?open[i]:a[1]+2.8
      for(const side of [p[1],q[1]])for(const y of [a[1],a[1]+1.2,top])assert(closed(side,y)&&closed(Math.sign(side)*.98,y),`${name} ${id}: beside the door at ${y}`)
      for(const y of [a[1]+2.28,top])assert(closed(0,y),`${name} ${id}: over the door`)
      assert([-.95,.95].every(side=>!closed(side,a[1]+1.2)),`${name} ${id}: the door is free`)
    }
  }
  assert.equal(seen,2)
})
test('a room opens before a lift no wider than the lift, so that no ground shows beside it',()=>{
  let seen=0
  for(const {name,shafts=[],rooms=[]} of stationPlans)for(const {id,at:[x,z],door} of shafts){
    const l=Math.hypot(door[0]-x,door[1]-z),u=(door[0]-x)/l,v=(door[1]-z)/l
    const local=([a,,b]:readonly number[])=>[(a-x)*u+(b-z)*v,(b-z)*u-(a-x)*v]
    for(const {rim,open={}} of rooms)for(const [i,a] of rim.entries()){
      const [p,q]=[local(a),local(rim[(i+1)%rim.length])]
      // The side of the room along the front or the back of the frame, with the lift in it.
      if(open[i]!==true||Math.abs(p[0]-q[0])>.3||Math.abs(p[0])>1.6||p[1]*q[1]>0)continue
      seen++
      for(const [,side] of [p,q])assert(Math.abs(side)<1.25,`${name} ${id}: open ${Math.abs(side).toFixed(2)} m to one side`)
    }
  }
  assert(seen>1)
})
test('every opening of a room leads to another room, to stairs or to the street',()=>{
  // Streets lie at the end of a room without a ceiling.
  for(const {name} of coastPlan)for(const {room,stairs,a,b} of mouths(name))
    assert(stairs||typeof room.height!=='number',`${name} ${room.id}: ${a} ${b}`)
})

test('Leppävaara: one can walk from the north mouth to every stair, lift, shop and street',()=>{
  const plan=station('Leppävaara'),places=reached(plan.name,[-7341.5,-5553])
  const reach=(name:string,x:number,z:number,within:number)=>
    assert(places.some(p=>Math.hypot(p[0]-x,p[2]-z)<within),name)
  for(const {id,foot} of plan.ways!)reach(id,foot[0],foot[1],.6)
  for(const {id,door,lower} of plan.shafts!)if(lower!==undefined)reach(id,door[0],door[1],.6)
  for(const {line:[a,b]} of plan.fronts!)reach('Sello',(a[0]+b[0])/2,(a[1]+b[1])/2,1)
  for(const {room,at} of mouths(plan.name))reach(room.id,at[0],at[2],.5)
})

test('Kilo: one can walk from Lansanpurontie to the stairs, the lift and Kilontori',()=>{
  const plan=station('Kilo'),[{foot}]=plan.ways!,[shaft]=plan.shafts!,places=reached(plan.name,[-9211.7,-5336])
  const reach=(name:string,x:number,z:number,within:number)=>
    assert(places.some(p=>Math.hypot(p[0]-x,p[2]-z)<within),name)
  reach('stairs',foot[0],foot[1],.6)
  // The lower door is on the far side of the lift.
  reach('lift',2*shaft.at[0]-shaft.door[0],2*shaft.at[1]-shaft.door[1],.6)
  for(const {room,at} of mouths(plan.name))reach(room.id,at[0],at[2],.5)
})

for(const [name,streets,stairs] of [
  ['Kauniainen',['street-3','street-3-west','street-4','w1545216853'],4],['Koivuhovi',['street'],1],['Tuomarila',['south','north'],1]] as const)
  test(`${name}: one can walk from the street to all stairs and lifts`,()=>{
    const plan=station(name),up=[...plan.ways!.map(w=>({id:w.id,at:w.foot})),
      ...(plan.walks??[]).flatMap(w=>w.steps&&w.dug?[{id:w.id,at:w.line[0]}]:[])]
    const places=streets.flatMap(id=>{
      const {rim:[a,b,,d]}=plan.rooms!.find(r=>r.id===id)!
      return reached(name,[(a[0]+b[0])/2+(d[0]-a[0])*.1,(a[2]+b[2])/2+(d[2]-a[2])*.1],a[1])
    })
    assert.equal(up.length,stairs)
    for(const {id,at} of up)assert(places.some(p=>Math.hypot(p[0]-at[0],p[2]-at[1])<.6),id)
    for(const {id,at,door,sameSide} of plan.shafts!){
      const k=sameSide?1:-1,x=at[0]+k*(door[0]-at[0]),z=at[1]+k*(door[1]-at[1])
      assert(places.some(p=>Math.hypot(p[0]-x,p[2]-z)<.6),id)
    }
  })

/** Every place that someone can reach over the walks of a station, on a grid. */
function strolled(name:string,[x0,y0,z0]:Point){
  const ids=new Set(station(name).walks!.map(w=>w.id)),step=.15
  const decks=built.links.filter(l=>ids.has(l.id)).map(l=>accessDeck(l,new Batch()))
  const start:Point=[x0,y0,z0],seen=new Map<string,Point>([[`0,0,${Math.round(y0)}`,start]]),queue:[number,number,number][]=[[0,0,y0]]
  for(const [i,j,y] of queue)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const x=x0+(i+a)*step,z=z0+(j+b)*step
    for(const deck of decks){
      const hit=deck(x,z,y)
      if(!hit||Math.abs(hit.y-y)>.4)continue
      const key=`${i+a},${j+b},${Math.round(hit.y)}`
      if(seen.has(key))continue
      seen.set(key,[x,hit.y,z])
      queue.push([i+a,j+b,hit.y])
    }
  }
  const places=[...seen.values()]
  return (what:string,x:number,z:number,y:number)=>
    assert(places.some(p=>Math.hypot(p[0]-x,p[2]-z)<.5&&Math.abs(p[1]-y)<.4),what)
}

test('both sides of the first and last steps are guarded at Kera and Kauniainen',()=>{
  const stairs=['w1419898051','w1419898049','w1545216862','w1545216872','w1545216867']
  const flights=built.links.filter(l=>l.steps&&stairs.includes(l.id))
  assert.equal(flights.length,17)
  for(const flight of flights){
    const m=new StationBatch(),[a,b]=flight.points,length=flat(a,b)
    accessDeck(flight,m)
    const u=(b[0]-a[0])/length,v=(b[2]-a[2])/length
    for(const s of [.05,length-.05]){
      const x=a[0]+u*s,z=a[2]+v*s,y=a[1]+(b[1]-a[1])*s/length
      assert(!m.solid.meets(x,z,y))
      for(const r of [-flight.width/2,flight.width/2])assert(m.solid.meets(x-v*r,z+u*r,y),flight.id+' at '+s)
    }
  }
})

for(const [name,id] of [['Mäkkylä','n3264278025'],['Kauniainen','n301316612']])
test(`the walkway out of the ${name} lift stays at least as clear as the door`,()=>{
  const {center:[x,z],direction:[u,v],levels:[y]}=built.lifts.find(l=>l.id===id)!
  for(const distance of [1.6,2,2.4])for(const side of [-1,1]){
    const blocked=(r:number)=>batch.solid.meets(x+u*distance-v*r*side,z+v*distance+u*r*side,y)
    assert(!blocked(.7))
    assert(blocked(.9))
  }
})

test('Kera: one can walk from both streets over the bridge to the platform and to every lift',()=>{
  const plan=station('Kera')
  const [x0,z0,y0]=plan.walks!.find(w=>w.id==='w1304130329'&&w.width===2)!.line[0],reach=strolled(plan.name,[x0,y0!,z0])
  for(const {id,line} of plan.walks!)for(const [x,z,y] of [line[0],line[line.length-1]])
    if(y!==undefined)reach(id,x,z,y)
  const [x,z]=plan.walks!.find(w=>w.id==='w1296442818')!.line[0]
  reach('platform',x,z,27.7)
  for(const {id,at:[u,v],door:[s,t],upper,lower} of plan.shafts!){
    const d=Math.hypot(s-u,t-v),out=(k:number)=>[u+k*1.45*(s-u)/d,v+k*1.45*(t-v)/d] as const
    reach(id+' up',...out(1),upper!)
    if(lower!==undefined)reach(id+' down',...out(-1),lower)
  }
})

test('Kauklahti: both underpasses join their streets, the ramp, the stairs and the lifts',()=>{
  const plan=station('Kauklahti'),room=(id:string)=>plan.rooms!.find(r=>r.id===id)!
  const middle=(id:string):[number,number]=>[0,2].map(k=>room(id).rim.reduce((a,p)=>a+p[k],0)/room(id).rim.length) as [number,number]
  const west=reached(plan.name,middle('w814859418'),2.9),east=reached(plan.name,middle('w815627726'),2.4)
  const reach=(places:readonly Point[],what:string,x:number,z:number)=>assert(places.some(p=>Math.hypot(p[0]-x,p[2]-z)<.6),what)
  const [{foot}]=plan.ways!
  reach(west,'stairs',foot[0],foot[1])
  for(const {room:{id},at} of mouths(plan.name))
    if(['west-river','west-yard','w95237023','ramp-2'].includes(id))reach(west,id,at[0],at[2])
    else if(!id.startsWith('w464696064'))reach(east,id,at[0],at[2])
  for(const {id,line} of plan.walks!.filter(w=>w.steps&&w.dug))reach(east,id,line[1][0],line[1][1])
})

test('Kauklahti: the stairs and lifts at Vantinportti join the street, both platforms and the cycle path',()=>{
  const plan=station('Kauklahti'),line=(id:string)=>plan.walks!.find(w=>w.id===id)!.line
  for(const [street,stairs] of [['w122563214',['w122563216','w679289402']],['w679289411',['w122563215']]] as const){
    const [x,z,y]=line(street)[0],reach=strolled(plan.name,[x,y!,z])
    for(const id of stairs)for(const [u,v,h] of line(id))reach(id,u,v,h!)
    const {at:[a,b],door:[c,d],upper,middle}=plan.shafts![street==='w122563214'?0:1],l=Math.hypot(c-a,d-b)
    for(const h of [upper!,...middle?[middle.y]:[]])reach('lift',a+1.5*(c-a)/l,b+1.5*(d-b)/l,h)
  }
  // The path to platform 1 begins below the street.
  const [x,z,y]=line('w679289405')[1],hit=built.surface(x-.2,z+.14,y!)
  assert(hit&&!hit.blocked&&Math.abs(hit.y-y!)<.05)
  assert.deepEqual(built.lifts.filter(l=>l.intermediate).map(l=>[l.id,l.intermediate!.y]),[['lift-1',y]])
})

test('Kilo: a clock on both sides of the arch, clear of the roofs and the vault',()=>{
  assert.equal(built.clocks.length,2)
  const [a,b]=built.clocks
  assert(a.out[0]*b.out[0]+a.out[1]*b.out[1]<-.99)
  for(const {centre,size} of built.clocks)assert(centre[1]-size/2>20.67+3.9)
})

test('roofs with a wooden ceiling leave room for people, and the paving bands stay on the platform',()=>{
  const roofs=islands.flatMap(i=>('roofs' in i&&Array.isArray(i.roofs)?i.roofs as Canopy[]:[]).flatMap(roof=>roof.wood?[{roof:{...roof,wood:roof.wood}}]:[]))
  assert.equal(roofs.length,coastPlan.flatMap(s=>s.roofs??[]).filter(r=>r.wood).length)
  const m=new StationBatch()
  woodRoofs(roofs,m,new Batch(),new Group())
  for(const {roof:{axis:[a,b],width,wood}} of roofs){
    const {pose,length}=wellPose({points:[a,b]})
    // People walk in front of the posts, and nobody walks through them.
    let posts=0
    for(let s=.5;s<length;s+=.25)for(let r=-width/2;r<=width/2;r+=.2){
      const [x,,z]=xyz(pose,r,0,s)
      if(m.solid.meets(x,z,a[1]+(b[1]-a[1])*s/length)){posts++;assert(wood.lean?Math.abs(r)>width/2-1.4:Math.abs(r)<.9,`${r}`)}
    }
    assert(posts>20)
  }
  for(const deck of mapped.filter(d=>['w479462514','w5380921'].includes(d.ids[0]))){
    const m=new Batch(),north=deck.ids[0]==='w5380921'
    edgeBands(deck.points,north?'north':'south',()=>undefined,m)
    const middle=(deck.points[0][2]+deck.points[2][2])/2,mean=m.p.filter((_,i)=>i%3===2).reduce((s,z)=>s+z,0)/(m.p.length/3)
    assert(m.p.length>0&&(mean<middle)===north,deck.ids[0])
  }
})

test('the yellow line runs only along the sides of a platform where a train passes',()=>{
  // A platform with a notch for stairs in its west side. Tracks run along x = -1.8 and, further away, x = 12.
  const rim:Point[]=[[0,0,0],[0,0,40],[1.5,0,40],[1.5,0,50],[0,0,50],[0,0,100],[8,0,100],[8,0,0],[0,0,0]]
  const track=(x:number):Point[]=>[[x,0,-50],[x,0,30],[x,0,150]]
  assert.deepEqual(plainSides(rim,[track(-1.8),track(12)]),[1,2,3,5,6,7])
  assert.deepEqual(plainSides(rim,[track(-1.8),track(9.8)]),[1,2,3,5,7])
})

test('railings stand where a walk ends over a drop, and leave the way to other floors open',()=>{
  const bridge={points:[[0,5,0],[10,5,0]] as Point[],width:2},stairs={points:[[4,5,1],[4,1,9]] as Point[],width:2}
  const beside=carries(stairs),long=(rails:[Point,Point][])=>rails.reduce((sum,[a,b])=>sum+flat(a,b),0)
  assert(Math.abs(long(openSides(bridge,()=>false))-20)<.01)
  assert(Math.abs(long(openSides(bridge,()=>false,true))-24)<.01)
  const rails=openSides(bridge,beside)
  assert(Math.abs(long(rails)-18)<.3)
  assert(rails.every(([a,b])=>a[2]<0||Math.max(a[0],b[0])<=3.1||Math.min(a[0],b[0])>=4.9))
  const m=new StationBatch(),glass=new Batch()
  for(const [a,b] of rails)railing(a,b,m,glass)
  assert(m.solid.meets(2,.95,5)&&m.solid.meets(6,.95,5))
  for(const x of [3.3,4,4.7])assert(!m.solid.meets(x,.95,5))
  assert(!m.solid.meets(2,.95,1))
  // A path far below is no way on.
  assert.equal(carries({...bridge,points:[[0,1,0],[10,1,0]]})(5,0,5),false)
})

test('the railing of a bridge opens where a walk of a station joins it',()=>{
  const rim=[[0,16,0,1],[10,16,0,1],[10,16,20,0],[0,16,0,0]]
  const railed=(points:readonly number[][])=>points.reduce((sum,a,i)=>a[3]&&points[i+1]?sum+Math.hypot(points[i+1][0]-a[0],points[i+1][2]-a[2]):sum,0)
  const join=(z:number,y=16)=>openRailing(rim,[[7,-5,7,z,1.3,y]])
  assert(Math.abs(railed(rim)-30)<1e-6)
  assert(Math.abs(railed(join(.2))-27.4)<1e-6)
  // A walk far below it, or one that ends before it, changes nothing.
  assert.deepEqual(join(.2,9),rim)
  assert.deepEqual(join(-2),rim)
  // A station has its own walks, so the city's copy goes.
  const [id]=station('Leppävaara').walks!.map(w=>w.id)
  assert.deepEqual(coastCrossings([{way:id+'/0',rim},{way:'w1',rim}]).map(d=>d.way),['w1'])
})

test('Leppävaara: the landing before the eastern lifts is clear of the stairs beside them',()=>{
  const {walks=[],shafts=[]}=station('Leppävaara')
  for(const id of ['n6909017826','n3820791599','n3820791600']){
    const {at:[x,z],door:[a,b]}=shafts.find(s=>s.id===id)!,l=Math.hypot(a-x,b-z),u=(a-x)/l,v=(b-z)/l
    // Glass stands .12 m outside the steps.
    for(const {line,width} of walks.filter(w=>w.glass)){
      const [foot,top]=line,d=Math.hypot(top[0]-foot[0],top[1]-foot[1])
      for(let s=0;s<=d;s+=.25)for(const r of [-1,1]){
        const p=[foot[0]+(top[0]-foot[0])*s/d-r*(width/2+.12)*(top[1]-foot[1])/d,foot[1]+(top[1]-foot[1])*s/d+r*(width/2+.12)*(top[0]-foot[0])/d]
        const out=(p[0]-x)*u+(p[1]-z)*v,side=(p[1]-z)*u-(p[0]-x)*v
        assert(out<0||out>3.7||Math.abs(side)>1.1,`${id}: glass ${out.toFixed(1)} m before the door`)
      }
    }
  }
})

test('no post of a roof stands right before stairs or the door of a lift',()=>{
  const well=wells[0],{pose}=wellPose(well),blocked=doorways([well],[])
  const at=(s:number)=>{const [x,,z]=xyz(pose,0,0,s);return blocked(x,z)}
  assert(at(-3)&&at(0)&&!at(-3.5))
})

test('Espoo: the hall joins the stairs and lifts of both platforms, and railings close the openings in its floor',()=>{
  const plan=station('Espoo'),[x,,z]=plan.rooms![2].rim[0],places=reached(plan.name,[x+(plan.rooms![2].rim[2][0]-x)/2,z+(plan.rooms![2].rim[2][2]-z)/2])
  for(const {id,at:[u,v],door} of plan.shafts!)assert(places.some(p=>Math.hypot(p[0]-door[0],p[2]-door[1])<.4),`${id} ${u} ${v}`)
  for(const {id,line:[from,to]} of plan.walks!){
    assert(places.some(p=>Math.hypot(p[0]-to[0],p[2]-to[1])<.8),id)
    // Halfway up, the stairs lie under an opening. Nobody walks on air there.
    const middle=[from[0]+(to[0]-from[0])*.7,from[1]+(to[1]-from[1])*.7]
    assert(!places.some(p=>Math.hypot(p[0]-middle[0],p[2]-middle[1])<1),id)
  }
})

/** Everything at the foot of the ways, and the streets, from the middle of a room. */
function walkAll(name:string,[x,z,y]:readonly [number,number,number],ids:readonly string[]){
  const places=reached(name,[x,z],y)
  const reach=(what:string,[u,v]:readonly [number,number,number?],within:number)=>
    assert(places.some(p=>Math.hypot(p[0]-u,p[2]-v)<within),`${name} ${what}`)
  for(const {room,at} of mouths(name))if(ids.includes(room.id))reach(room.id,[at[0],at[2]],.6)
  return reach
}
test('Valimo: the underpass joins both streets, the stairs and the lift',()=>{
  const plan=station('Valimo'),reach=walkAll(plan.name,[-3876.7,-5817.3,16.85],['w5230769','north','south'])
  reach('stairs',[plan.ways![0].foot[0],plan.ways![0].foot[1]],.6)
  reach('lift',plan.shafts![0].door,.5)
})
test('Pitäjänmäki: both pavements lead to their stairs, and the hall joins the bridge, the stairs and the lift',()=>{
  const plan=station('Pitäjänmäki')
  walkAll(plan.name,[-4612.5,-5919.5,16.1],['w47037476','west-north','west-south'])
  walkAll(plan.name,[-4586.5,-5913.2,15.95],['w125828489','east-north','east-south'])
  walkAll(plan.name,[-4882.7,-5991.4,29.6],['w36812847'])('lift',plan.shafts![0].door,.5)
})
test('Mäkkylä: both underpasses lead from street to street, and to the stairs, the lift and the ramp',()=>{
  const plan=station('Mäkkylä')
  walkAll(plan.name,[-5821.9,-5626.1,9.45],['w5369194','west-north','west-south'])
  walkAll(plan.name,[-5545.1,-5854.7,13.1],['w30728486','east-north','east-south'])
})

test('rooms are high enough for people, and their ramps are gentle',()=>{
  for(const {name,rooms=[],signs=[]} of stationPlans){
    for(const {id,height,rim} of rooms){
      if(typeof height==='number')assert(height>=2.4,id)
      const low=Math.min(...rim.map(p=>p[1])),rise=Math.max(...rim.map(p=>p[1]))-low
      const long=Math.max(...rim.flatMap(a=>rim.map(b=>flat(a,b))))
      assert(rise<=.085*long,`${name} ${id}`)
    }
    // Nobody hits a hanging sign with their head.
    for(const {at:[x,z,y],width,square,text} of signs){
      const floor=built.surface(x,z,y-2.2)
      if(floor)assert(y-width/(square?2:8)-floor.y>2,`${name} ${text}`)
    }
  }
})

test('every closed room has lamps',()=>{
  for(const {name,rooms=[]} of stationPlans)for(const {id,height,lamps} of rooms)
    if(typeof height==='number')assert(lamps?.length,`${name} ${id}`)
})

// Set RATIKKA_CITY to a city with coast trains to compare the streets with its ground.
test('houses and plants give way where people walk, and their neighbours stay',()=>{
  const deck=[[0,10,0],[60,10,0],[60,10,8],[0,10,8]] as Point[]
  const {houses,below,plant,retaining}=clearance(walked({name:'Test',sv:'Test',decks:['w1'],tracks:['1'],
    ways:[{id:'w2',top:[70,4],foot:[90,4,4],width:3,steps:30,to:['Tie','Väg']}]},[{points:deck}],()=>10))
  const house=(id:string,x0:number,x1:number,z0:number,z1:number,base:number,top:number)=>
    ({id,base,top,rings:[[[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]]]})
  assert.deepEqual(houses('0_0',[
    house('shelter',10,20,2,6,10,13),house('over the stairs',72,88,1,7,6,10),
    house('touches the edge',10,20,7.8,20,10,20),house('beside the stairs',72,88,7,14,6,10),house('large, reaches over the stairs',72,88,3,30,6,30),
    house('hall above',10,20,2,6,15,20),house('cellar',10,20,2,6,4,10.1)]),['shelter','over the stairs'])
  // A shed under the platform stays for people on the street, and nobody on the platform meets its walls.
  const sheds=below('0_0',[house('shed',10,20,2,6,4,8),house('low cellar',30,40,2,6,9,10),house('shelter',10,20,2,6,10,13),house('hall above',10,20,2,6,15,20)])
  assert.deepEqual(sheds.map(([id])=>id),['shed','low cellar'])
  for(const [id,foot] of sheds){
    const tile:WallTile={walls:[[id,[[[10,2],[20,2],[20,6],[10,6]]],foot]]},base=id==='shed'?4:9
    assert.equal(sweep(tile,15,1.5,0,1,false,base),null,id)
    assert.deepEqual(sweep(tile,15,1.5,0,1,false,10),{x:15,z:2.5},id)
    // A new list of walls counts at once.
    tile.walls=[]
    assert.deepEqual(sweep(tile,15,1.5,0,1,false,base),{x:15,z:2.5})
  }
  assert.deepEqual(houses('5_5',[house('far',970,980,970,980,10,13)]),[])
  assert.equal(plant([30,10,4]),false)
  assert.equal(plant([80,7,4]),false)
  assert.equal(plant([30,10,9]),true)
  assert.equal(plant([30,18,4]),true,'on a hill over the platform')
  // A wall across the stairs opens where they are, and does not end inside their sides. One under them stays whole.
  const wall=(foot:number,top:number,from=-4)=>[0,[80,from,foot,top,80,12,foot,top],1]
  for(const from of [-4,-3.9,-3.8]){
    const [a,b,...more]=retaining('0_0',[wall(6,9,from)]) as [number,number[],number][],end=a[1].at(-3)!,start=b[1][1]
    assert.equal(more.length,0)
    assert(end>2&&end<=2.4&&start>=5.6&&start<6,`${end} and ${start}`)
    assert.equal(b[2],1)
  }
  assert.deepEqual(retaining('0_0',[wall(2,5)]),[wall(2,5)])
})

const city=process.env.RATIKKA_CITY
test('the streets of a city meet the ends of the rooms and walks',{skip:!city&&'set RATIKKA_CITY'},()=>{
  const tiles=new Map<string,{x:number,z:number,h:ArrayLike<number>}|null>()
  const ground=(x:number,z:number)=>{
    const key=Math.floor(x/192)+'_'+Math.floor(z/192),file=`${city}/tiles/${key}.rc`
    if(!tiles.has(key))tiles.set(key,existsSync(file)?hydrate(JSON.parse(gunzipSync(readFileSync(file)).toString())):null)
    const tile=tiles.get(key)
    return tile?tile.h[Math.floor(z-tile.z)*193+Math.floor(x-tile.x)]/100:undefined
  }
  const wrong:string[]=[]
  for(const {name} of coastPlan)for(const {room,a,b,at,stairs} of mouths(name)){
    if(stairs)continue
    // Half a metre outside the opening.
    const xs=room.rim.map(p=>p[0]),zs=room.rim.map(p=>p[2]),d=Math.hypot(b[0]-a[0],b[2]-a[2])
    let u=(b[2]-a[2])/d,v=-(b[0]-a[0])/d
    const cx=xs.reduce((s,q)=>s+q)/xs.length,cz=zs.reduce((s,q)=>s+q)/zs.length
    if((at[0]-cx)*u+(at[2]-cz)*v<0){u=-u;v=-v}
    const y=ground(at[0]+.8*u,at[2]+.8*v)
    if(y!==undefined&&Math.abs(y-at[1])>.25)wrong.push(`${name} ${room.id}: ${at[1]} m, ground ${y} m`)
  }
  // The lower ends of stairs and ramps meet the ground unless another station part continues the walk.
  for(const {name,walks=[],ways=[],rooms=[],shafts=[]} of coastPlan)for(const w of walks){
    const a=w.line[0],b=w.line[w.line.length-1],[top,foot]=(a[2]??1e3)>(b[2]??1e3)?[a,b]:[b,a]
    if(foot[2]===undefined)continue
    const near=(x:number,z:number)=>Math.hypot(x-foot[0],z-foot[1])<2.5
    if(ways.some(p=>near(p.foot[0],p.foot[1]))||shafts.some(p=>near(...p.at))||walks.some(o=>o!==w&&o.line.some(p=>near(p[0],p[1])))||
      rooms.some(r=>r.rim.some((p,i)=>{const q=r.rim[(i+1)%r.rim.length];return [0,.25,.5,.75].some(t=>near(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t))})))continue
    const d=Math.hypot(foot[0]-top[0],foot[1]-top[1]),y=ground(foot[0]+(foot[0]-top[0])*.8/d,foot[1]+(foot[1]-top[1])*.8/d)
    if(y!==undefined&&Math.abs(y-foot[2])>.35)wrong.push(`${name} ${w.id}: ${foot[2]} m, ground ${y} m`)
  }
  assert.deepEqual(wrong,[])
})

test('every walk at Leppävaara goes on to the bridge of a city',{skip:!city&&'set RATIKKA_CITY'},()=>{
  const paths:unknown=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString())
  assert(record(paths)&&list(paths.crossings))
  const decks=coastCrossings(paths.crossings.map(d=>{
    assert(record(d)&&typeof d.way==='string'&&list(d.rim)&&d.rim.every(numbers))
    return {way:d.way,rim:d.rim.map(p=>[...p])}
  }))
  const railings=decks.flatMap(({rim})=>rim.slice(1).flatMap((b,i)=>rim[i][3]?[[rim[i],b] as const]:[]))
  const blocked=station('Leppävaara').walks!.filter(w=>!w.steps).flatMap(({id,line})=>line.slice(1).flatMap((b,i)=>{
    const a=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l
    return railings.some(([p,q])=>{
      const s=(r:readonly number[])=>(r[0]-a[0])*u+(r[2]-a[1])*v,r=(n:readonly number[])=>(n[2]-a[1])*u-(n[0]-a[0])*v
      if(a[2]===undefined||Math.abs(p[1]-a[2])>1||r(p)*r(q)>0)return false
      const at=s(p)+(s(q)-s(p))*r(p)/(r(p)-r(q)||1)
      return at>0&&at<l+2
    })?[id]:[]
  }))
  assert.deepEqual(blocked,[])
  assert(railings.length>1000)
})

test('fences and railings leave room for the trains of a city',{skip:!city&&'set RATIKKA_CITY'},()=>{
  const paths:unknown=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString())
  assert(record(paths)&&record(paths.rata)&&list(paths.rata.lines))
  const tracks=paths.rata.lines.flatMap(line=>{
    assert(record(line)&&list(line.points)&&line.points.every(numbers))
    const {points}=line
    return points.slice(1).map((b,i)=>[points[i],b] as const)
  })
  const wrong:string[]=[]
  for(const {name,fences=[],rails=[]} of stationPlans)for(const [a,b] of [...fences,...rails])for(let k=0;k<=1;k+=.05){
    const x=a[0]+(b[0]-a[0])*k,z=a[1]+(b[1]-a[1])*k,y=a[2]===undefined||b[2]===undefined?undefined:a[2]+(b[2]-a[2])*k
    for(const [c,d] of tracks){
      const u=d[0]-c[0],v=d[2]-c[2],t=Math.max(0,Math.min(1,((x-c[0])*u+(z-c[2])*v)/(u*u+v*v||1)))
      const gap=Math.hypot(c[0]+t*u-x,c[2]+t*v-z),rail=c[1]+t*(d[1]-c[1])
      // Railings of a bridge high above the rails do not count.
      if(gap<1.9&&(y===undefined||y-rail<5.5&&y-rail>-2))wrong.push(`${name}: ${gap.toFixed(2)} m from a track at ${x.toFixed(0)}, ${z.toFixed(0)}`)
    }
  }
  assert.deepEqual(wrong,[])
})

test('passages under the platforms begin at a stair, a lift or another passage',()=>{
  const dug=coastPlan.flatMap(s=>(s.walks??[]).filter(w=>w.dug&&!w.steps).map(w=>({s,w})))
  for(const {s,w} of dug){
    const others=[...(s.ways??[]).map(p=>p.foot),...(s.shafts??[]).map(p=>p.at),
      ...(s.walks??[]).filter(o=>o!==w).flatMap(o=>o.line)]
    assert(w.line.some(p=>others.some(o=>Math.hypot(o[0]-p[0],o[1]-p[1])<2)),`${s.name} ${w.id}`)
  }
})

test('the wall of a tunnel opens where a passage of a station joins it, and nowhere else',()=>{
  const near:Parameters<typeof openWalls>[0][number]=[[0,4,0],[6,7,0],1],far:typeof near=[[0,4,4],[6,7,4],1]
  const [left,right,...rest]=openWalls([near,far],3,.1,1)
  assert.deepEqual(left,[[0,4,0],[2,5,0],1])
  assert.deepEqual(right,[[4,6,0],[6,7,0],1])
  assert.deepEqual(rest,[far])
  // An opening over the end of a panel leaves one piece, and one over all of it none.
  assert.deepEqual(openWalls([near],0,0,2),[[[2,5,0],[6,7,0],1]])
  assert.deepEqual(openWalls([near],3,0,9),[])
})

test('the feet of a lift tower follow the height of its platform',()=>{
  const kera=station('Kera'),deck=mapped.find(d=>d.ids.includes(kera.decks[0]))!,m=new StationBatch()
  const points=deck.points.map(([x,,z]):Point=>[x,24,z])
  complete(coastSteps(coastIslands([{...deck,points}]),m,new Group(),new Batch()))
  assert(m.solid.meets(-10462.5,-5241.83,24))
})

test('the walls of a station hold people, and leave every way through open',()=>{
  const stuck:string[]=[],ways=[...built.links.map(l=>({id:l.id,points:l.points})),...wells.map(w=>({id:w.id,points:w.points}))]
  for(const {id,points} of ways)for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.ceil(flat(a,b)/.25)
    // A way may start right at a wall.
    for(let k=i===1?2:0;k<=(i===points.length-1?n-2:n);k++){
      const [x,y,z]=a.map((v,j)=>v+(b[j]-v)*k/n)
      if(batch.solid.meets(x,z,y))stuck.push(`${id} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`)
    }
  }
  for(const {name,rooms,walls=[]} of coastPlan){
    for(const {room,at:[x,y,z]} of rooms?mouths(name):[])if(batch.solid.meets(x,z,y))stuck.push(`${name} ${room.id}`)
    for(const {line:[a,b],low,high} of walls)if(high-low>.6)assert(batch.solid.meets((a[0]+b[0])/2,(a[1]+b[1])/2,low),name)
  }
  assert.deepEqual(stuck,[])
  // Someone on a bridge stands above its slab, and someone in the street walks below it.
  const slab=station('Kauniainen').walls![0],[x,z]=slab.line[0]
  assert(!batch.solid.meets(x,z,slab.high)&&!batch.solid.meets(x,z,21.5))
})

test('a bridge of the city keeps clear of a passage beside it',()=>{
  const {trims=[]}=station('Kauniainen'),[{way,line:[[ax,az],[bx,bz]]}]=trims,l=Math.hypot(bx-ax,bz-az)
  const place=(s:number,r:number):Point=>[ax+(bx-ax)*s/l-(bz-az)*r/l,24,az+(bz-az)*s/l+(bx-ax)*r/l]
  const right=([x,,z]:readonly number[])=>((z-az)*(bx-ax)-(x-ax)*(bz-az))/l
  const [a,b,c,d]=[place(5,-1.4),place(18,-1.4),place(18,5.7),place(5,5.7)]
  const deck={way:way+'/1',rim:[a,b,c,d,a].map(p=>[...p,0]),outline:[a,b,c,d].map(([x,,z])=>[x,z]),
    faces:[[8,'w',[...a,...b,...c,...a,...c,...d]]] as [number,unknown,number[]][]}
  const [kept,other]=coastCrossings([deck,{...deck,way:'w1/1'}])
  assert.deepEqual(other.rim,deck.rim)
  for(const p of [...kept.rim,...kept.outline.map(([x,z])=>[x,0,z])])assert(right(p)>-1e-6&&right(p)<5.71)
  assert.equal(kept.rim.filter(p=>p[3]).length,1)
  assert.deepEqual(kept.rim[0].slice(0,3),kept.rim[kept.rim.length-1].slice(0,3))
  // The paving still covers the whole rest, the right way up.
  let area=0
  for(const [,,p] of kept.faces)for(let i=0;i<p.length;i+=9)area+=((p[i+3]-p[i])*(p[i+8]-p[i+2])-(p[i+6]-p[i])*(p[i+5]-p[i+2]))/2
  assert(Math.abs(Math.abs(area)-13*5.7)<.01,`${area}`)
})

test('the paving at Kauniainen goes on over the lower half of the stairs',()=>{
  const {ways=[],walks=[]}=station('Kauniainen')
  const laid=walks.filter(w=>!w.steps).map(({line,width})=>carries({points:line.map(p=>[p[0],0,p[1]]),width}))
  for(const way of ways){
    const well=wells.find(w=>w.id===way.id)
    assert(well)
    const {pose,length}=wellPose(well)
    for(let s=well.open+.4;s<length-1.2;s+=.5)for(let r=-1.5;r<=1.5;r+=.5){
      const [x,,z]=xyz(pose,r,0,s)
      assert(laid.some(on=>on(x,z,0)),`${way.id} ${s} m down, ${r} m from the middle`)
    }
  }
})
