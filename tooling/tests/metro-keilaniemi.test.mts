import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {dirname,join} from 'node:path'
import {hydrate,localSurface} from '../web/core/spatial.js'
import {fitKeilaAWallTile,keilaACrossed,keilaAFits,keilaAThreshold,localKeilaAApproach} from '../web/metro/keilaniemi/a-approach.js'
import {fitKeilaGWallTile,keilaGCrossed,keilaGFits,keilaGSlabSections,keilaGThreshold,localKeilaGApproach} from '../web/metro/keilaniemi/g-approach.js'
import {keilaATestedCity} from '../web/metro/keilaniemi/a-approach.js'
import {crossedStreetPortal} from '../web/metro/access/street-portal.js'
import {MetroClient} from '../web/metro/client.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import {PassageWalk,type Layout} from '../web/metro/passage/walk.js'
import {getStationProfile} from '../web/metro/stations/profiles.js'
import {occupied,sweep,type Polygon} from '../web/core/walls.js'
import {KEILANIEMI,KEILA_A,KEILA_B,KEILA_F,KEILA_G,keilaShells,slide,type XZ} from '../web/metro/keilaniemi/geometry.js'
import {stationFrame,type Station} from '../web/metro/stations/frame.js'
import {Raycaster,Vector3} from 'three'
import {platformModels} from './fixtures/metro-geometry.mjs'

const south:[number,number,number]=[-6488.611,-20,-591.374]
const north:[number,number,number]=[-6455.575,-20,-666.421]
// Archived public fixture. It only records the bounding corners and
// street thresholds of this station, not an installed transit service.
const station:Station={
  id:KEILANIEMI,fi:'Keilaniemi',sv:'Kägeludden',
  platform:[
    [-6464.6631,-20,-674.7356],[-6499.8508,-20,-591.8995],
    [-6486.575,-20,-586.1263],[-6449.8517,-20,-668.2932]],
  entrances:[
    {label:'A',id:KEILA_A,x:-6501,y:6.72,z:-580,landing:south},
    {label:'B',id:KEILA_B,x:-6458,y:6.04,z:-686,landing:north},
    {label:'F',id:KEILA_F,x:-6492,y:6.33,z:-492,landing:south},
    {label:'G',id:KEILA_G,x:-6389,y:5.37,z:-742,landing:north},
  ],
}
const labels=['A','B','F','G'] as const
const points=accessPoints([station])
const layouts=Object.fromEntries(points.map(p=>[p.label,passage(station,p,0)]))
const difference=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
type Pose={x:number;y:number;z:number;bearing:number;pitch:number}
const gap=(a:Pose,b:Pose)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

function body(route:Layout,inbound:boolean){
  assert(route.keila)
  const l=route.keila.link,p=inbound&&route.entrance===l.b?l.side(0):route.sample(inbound?0:route.length)
  return {...p,pitch:0}
}

function trial(route:Layout,inbound:boolean,hz:number,seed?:{s:number;lane:number}){
  const p=body(route,inbound),k=new PassageWalk(route,route.entrance,inbound,p)
  if(seed){
    k.s=seed.s;k.offset=seed.lane
    Object.assign(p,route.sample(seed.s,seed.lane))
  }
  const l=route.keila!.link,dt=1/hz
  const orient=()=>k.inSideCorridor?l.side(k.s).bearing:route.sample(k.s).bearing
  let count=0,worst=0
  function move(until:()=>boolean,direction:number,strafe=0){
    for(let i=0;i<180*hz&&!until();i++){
      const before={...p}
      const yaw=orient()+(strafe?strafe*l.sign*Math.PI/2:direction>0?0:Math.PI)
      k.step(p,{forward:1,turn:difference(yaw,p.bearing)/dt},dt)
      const step=gap(p,before)
      assert(Number.isFinite(step))
      worst=Math.max(worst,step)
      assert(step<.24,hz+' movement jumped '+step+' at '+route.label+' '+k.s)
      count++
    }
    assert(until(),[hz,route.label,k.s,k.offset,k.reached,k.inSideCorridor].join(' '))
  }
  return {k,p,l,move,summary:()=>({count,worst})}
}

test('4 Keilaniemi letters retain 2 shared halls, 2 station ends and fixed street points',()=>{
  assert.equal(getStationProfile(KEILANIEMI)?.concourse.zone,'AB')
  for(const [a,b] of [['A','F'],['B','G']]){
    const first=layouts[a],second=layouts[b],fit=first.keila!,branch=second.keila!
    assert(first.hall&&second.hall)
    assert.equal(first.hall.activeExit,a);assert.equal(second.hall.activeExit,b)
    assert.deepEqual(first.hall.exits,[a,b]);assert.deepEqual(second.hall.exits,[a,b])
    for(const qt of [0,.16,.51,.85,1]){
      const p=first.sample(first.length*qt),q=second.sample(second.length*qt)
      assert.deepEqual(p,q)
      assert.deepEqual(fit.link.side(fit.link.sideLength*qt),branch.link.side(branch.link.sideLength*qt))
    }
    const l=fit.link,d=l.side(l.sideLength),m=fit.sample(l.gateS,l.sign*l.gateD)
    assert.equal(Math.hypot(d.x-m.x,d.y-m.y,d.z-m.z)<.001,true)
    assert(Math.abs(Math.cos(d.bearing-m.bearing))<1e-8)
    for(const [letter,offset] of [[a,0],[b,1]] as const){
      const p=points.find(p=>p.label===letter)!
      const s=offset?l.side(0):fit.sample(0)
      assert.equal(Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z),0)
      assert(Math.abs(Math.cos(s.bearing-p.bearing)+1)<1e-8)
    }
    for(const [sample,L,R] of [[fit.sample,fit.length,4.6],[l.side,l.sideLength,3.4]] as const){
      let p=sample(0)
      for(let s=.035;s<L;s+=.035){
        const q=sample(s)
        const segment=Math.hypot(q.x-p.x,q.z-p.z)
        assert(Math.abs(segment-.035)<.00001,[a,b,s,segment].join(' '))
        assert(Math.abs(difference(q.bearing,p.bearing))<.035/R+2e-6,
          letterError(a,b,s,R,p.bearing,q.bearing))
        p=q
      }
    }
  }
  assert.notDeepEqual(layouts.A.sample(layouts.A.length),layouts.B.sample(layouts.B.length))
  assert.deepEqual(layouts.A.sample(layouts.A.length).y,-20)
})

function letterError(a:string,b:string,s:number,r:number,p:number,q:number){
  return [a,b,s,r,Math.abs(difference(q,p))].join(' ')
}
for(const hz of [15,60])for(const label of labels){
  test(hz+' Hz '+label+': start on the real street, walk to island, return via actual selected street',()=>{
    const r=layouts[label],walk=trial(r,true,hz)
    if(walk.k.inSideCorridor){
      walk.move(()=>!walk.k.inSideCorridor,1)
      walk.move(()=>Math.abs(walk.k.offset)<1.8,1,-1)
    }
    walk.move(()=>walk.k.reached==='platform',1)
    assert.equal(walk.p.y,-20)
    assert(Math.abs(walk.k.offset)<=.080001)
    const reverse=trial(r,false,hz)
    if(reverse.l.b===r.entrance){
      reverse.move(()=>reverse.k.s<reverse.l.gateS, -1)
      reverse.move(()=>reverse.k.inSideCorridor,1,1)
    }
    reverse.move(()=>reverse.k.reached==='street',-1)
    assert.equal(reverse.k.exitEntrance,r.entrance)
    assert.equal(reverse.k.exitLabel,label)
    const s=reverse.l.street(r.entrance)
    assert(Math.hypot(reverse.p.x-s.x,reverse.p.y-s.y,reverse.p.z-s.z)<=.080001)
  })
  test(hz+' Hz '+label+': physically cross shared hall without late shortcut or platform trip',()=>{
    const r=layouts[label],w=trial(r,true,hz)
    if(w.l.a===r.entrance){
      w.move(()=>w.k.s>=w.l.gateS,1)
      assert(!w.k.atExitChoice)
      assert.equal(w.k.branch(layouts[label==='A'?'B':'A'],label==='A'?KEILA_B:KEILA_A),undefined)
      w.move(()=>w.k.inSideCorridor,1,1)
    }else{
      w.move(()=>!w.k.inSideCorridor,1)
      w.move(()=>Math.abs(w.k.offset)<1.8,1,-1)
    }
    w.move(()=>w.k.reached==='street',-1)
    assert.equal(w.k.exitEntrance,w.l.a===r.entrance?w.l.b:w.l.a)
    assert(w.summary().count>120)
    assert.equal(w.k.reached,'street')
    assert(Math.abs(w.k.offset)<=.080001)
  })
}

for(const hz of [15,60])for(const label of ['A','B'] as const)for(const lane of [-2.7,-.9,.9]){
  test(hz+' Hz '+label+': bank lane '+lane+' converges to the exact deck throat',()=>{
    const r=layouts[label],f=r.flights[1]
    const w=trial(r,true,hz,{s:f.s+f.run-6.3,lane})
    w.move(()=>w.k.reached==='platform',1)
    assert(Math.abs(w.k.offset)<=.080001)
    assert.equal(w.p.y,-20)
  })
}

test('private exact Keilaniemi A approach does not widen or move a non-A entrance',()=>{
  const old=points.find(p=>p.entrance===KEILA_A)!
  const fitted=accessPoints([station],true),a=fitted.find(p=>p.entrance===KEILA_A)!
  assert.deepEqual([a.x,a.y,a.z],keilaAThreshold.point)
  assert.deepEqual(fitted.slice(1),points.slice(1))
  assert.deepEqual(points[0],old)
  assert(localKeilaAApproach({hostname:'127.0.0.1',search:'?qa&keilaniemi-a-street'}))
  assert(!localKeilaAApproach({hostname:'ratikka.emiliarepo.dev',search:'?qa&keilaniemi-a-street'}))
  assert(!localKeilaAApproach({hostname:'localhost',search:'?keilaniemi-a-street'}))
  assert(!keilaAFits([station]))
  const s=[station,...Array.from({length:15},(_,i)=>({...station,id:'other'+i}))]
  assert(keilaAFits(s))
  assert(!keilaAFits([{...station,entrances:station.entrances.slice(0,3)},...s.slice(1)]))
  const report=passage(station,a,0,true)
  assert.deepEqual(report.hall!.exits,['A','F'])
  assert.deepEqual([report.sample(report.length).x,report.sample(report.length).y,report.sample(report.length).z],south)
  const sibling=passage(station,fitted.find(p=>p.entrance===KEILA_F)!,0,true)
  assert.deepEqual(sibling.sample(sibling.length),report.sample(report.length))
})

test('real A footprint crosses only the corrected doorway, not sidewall or wrong level',()=>{
  const at=(d:number,h=0):[number,number,number]=>[-6501.327+d,6.736+h,-581.251-d*.039835]
  assert(keilaACrossed(at(.10),at(-.04)))
  assert(!keilaACrossed(at(.10,-2.5),at(-.04,-2.5)))
  assert(!keilaACrossed(at(-.04),at(.10)))
  assert(!keilaACrossed(at(3.),at(-.1)))
  const old=points[0]
  assert(!crossedStreetPortal({point:[old.x,old.y,old.z],outward:old.bearing,halfWidth:1.17},at(1.11),at(.90),true))
})

test('Keilaniemi A pilot keeps view through vestibule turn and first moving flight',()=>{
  const a=accessPoints([station],true)[0],r=passage(station,a,0,true)
  for(const hz of [15,30,60]){
    const p={x:a.x+.03,y:a.y+.016,z:a.z,bearing:4.71,pitch:.16}
    const w=new PassageWalk(r,KEILA_A,true,p,undefined,true)
    assert.equal(p.bearing,4.71); assert.equal(p.pitch,.16)
    let metre=0
    for(let i=0;i<80*hz&&w.s<r.flights[0].s+r.flights[0].run;i++){
      const bearing=r.sample(w.s).bearing,turn=difference(bearing,p.bearing)*hz
      w.step(p,{forward:1,turn},1/hz)
      assert(Math.abs(difference(p.bearing,bearing))<1e-8)
      assert.equal(p.pitch,.16)
      metre=w.s
    }
    assert(metre>=r.flights[0].s+r.flights[0].run)
  }
})

test('A test navigator holds the real main-bank path across offsets and delayed key observations',()=>{
  const a=accessPoints([station],true)[0],r=passage(station,a,0,true), lanes=[-2.7,-.9,.9]
  // Rehearsal of the keyboard QA’s controller, not an NPC or app feature.
  // This isolates physical walking from WebGL and the browser automation delay.
  for(const hz of [15,30,60])for(const latency of [1,2,4])for(const o of [-.65,-.425,0,.38,.65])for(const sign of [1,-1]){
    const seed=sign>0 ? {...r.sample(.033,o),bearing:4.672575083849104} :
      {...r.sample(r.length,0),bearing:r.sample(r.length).bearing+Math.PI}
    const p={...seed,pitch:-.048},w=new PassageWalk(r,KEILA_A,sign>0,p,undefined,true)
    let steer=false,turn=0,forward=0,run=false,n=0
    while(!w.reached&&!w.inSideCorridor&&n<90*hz){
      const at=r.sample(w.s),s=Math.max(0,Math.min(r.length,w.s+sign*1.65))
      const bank=r.flights.some(f=>s>f.s-.48&&s<f.s+f.run+.64)
      const current=lanes.reduce((m,l)=>Math.abs(l-w.offset)<Math.abs(m-w.offset)?l:m)
      const lane=at.carry?current:bank?(Math.abs(w.offset)<.35?sign*.9:current):0
      const q=r.sample(s,lane),d=Math.hypot(q.x-p.x,q.z-p.z)
      const error=difference(d>.26?Math.atan2(q.x-p.x,p.z-q.z):at.bearing+(sign<0?Math.PI:0),p.bearing)
      if(n%latency===0){
        const bias=Math.abs(error)
        steer=steer?bias>.10&&Math.sign(error)===Math.sign(turn):bias>(forward?.32:.13)
        turn=steer?Math.sign(error)*2:0;forward=steer?0:1
        run=w.s<r.hall!.start-4||w.s>r.hall!.end+4
      }
      w.step(p,{turn,forward,run},1/hz)
      n++
    }
    assert(!w.inSideCorridor,[hz,latency,o,sign,w.s].join(' '))
    assert.equal(w.reached,sign>0?'platform':'street',[hz,latency,o,sign,w.s].join(' '))
  }
})


test('Private A notch keeps real doorway contact and swept building collision elsewhere',()=>{
  const shell=keilaShells[KEILA_A]!,[x,,z]=keilaAThreshold.point
  const neighbour:[string,Polygon]=['another building',[[[-6499,-591],[-6498,-591],[-6498,-592],[-6499,-592]]]]
  const ring=[...shell.ring],walls:[string,Polygon][]=[[shell.building,[ring]],neighbour]
  const tile={key:'-34_-4',walls,ground:{}}
  const fitted=fitKeilaAWallTile(tile),at=(out:number,lateral=0)=>slide([x,z],shell.outward,out,lateral)
  const failed:XZ[]=[[-6501.305987858365,-581.28890690695],[-6501.317367828001,-581.2683768982745]]
  for(const p of failed){assert(occupied(tile,...p));assert.equal(occupied(fitted,...p),false)}
  for(const d of [-.95,-.5,-.08,0,.08,.5,.95])for(let o=-.85;o<.8;o+=.1){
    const p=at(o,d),q=at(o+.1,d)
    assert.equal(occupied(fitted,...p),false,`${o}/${d}`)
    assert(sweep(fitted,...p,q[0]-p[0],q[1]-p[1]),`${o}/${d}`)
  }
  const controls:XZ[]=[at(-2.2),at(-1.6,-2.05),at(-1.6,2.05),[-6498.5,-591.5]]
  for(const p of controls)assert(occupied(tile,...p)&&occupied(fitted,...p))
  const p=at(-.65),jamb=at(-.65,2.29)
  assert.equal(sweep(fitted,...p,jamb[0]-p[0],jamb[1]-p[1]),null)
  assert.equal(fitted.walls[1],neighbour)
  assert.equal(fitted.ground,tile.ground)
  assert.equal(tile.walls[0][1][0],ring)
  assert.throws(()=>fitKeilaAWallTile({key:'-34_-4',walls:[]}),/Missing reviewed/)
  assert.throws(()=>fitKeilaAWallTile({key:'-34_-4',walls:[[shell.building,[ring.slice(1)]]]}),/wall changed/)
  const other={key:'-34_-5',walls:[neighbour]}
  assert.equal(fitKeilaAWallTile(other),other)
})


const keilaTile=process.env.METRO_KEILA_TILE
test('The actual frozen A tile keeps its paving and real capsule while opening both observed failures',{skip:!keilaTile},()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(keilaTile!)).toString('utf8')))
  assert.equal(tile.key,'-34_-4')
  const patched=fitKeilaAWallTile(tile)
  const approaches:XZ[]=[[-6501.305987858365,-581.28890690695],[-6501.317367828001,-581.2683768982745]]
  for(const p of approaches){
    const base=localSurface(tile,...p),matched=localSurface(patched,...p)
    assert.equal(base.y,matched.y)
    assert.equal(base.id,6)
    assert.equal(base.id,matched.id)
    assert.equal(base.blocked,false) // Vertex bit alone would miss this.
    assert(occupied(tile,...p))
    assert.equal(occupied(patched,...p),false)
  }
  assert.equal(patched.buildings,tile.buildings)
  assert.equal(patched.props,tile.props)
  assert.equal(patched.edgePixels,tile.edgePixels)
  assert.equal(patched.ground,tile.ground)
  assert.equal(patched.h,tile.h)
})


test('Keilaniemi A changes only the reviewed wall in its four exact streamed halo copies',{skip:!keilaTile},()=>{
  const keys=['-35_-4','-35_-3','-34_-4','-34_-3']
  const cross=(key:string)=>hydrate(JSON.parse(gunzipSync(readFileSync(join(dirname(keilaTile!),key+'.rc'))).toString()))
  const patched=keys.map(key=>{
    const tile=cross(key),id=keilaShells[KEILA_A]!.building
    assert.equal(tile.key,key)
    const i=tile.walls?.findIndex(([owner])=>owner===id)??-1
    assert(i>=0,key)
    const after=fitKeilaAWallTile(tile)
    assert.equal(after.ground,tile.ground)
    assert.equal(after.h,tile.h)
    assert.equal(after.buildings,tile.buildings)
    assert.notEqual(after.walls![i],tile.walls![i])
    assert.equal(after.walls!.length,tile.walls!.length)
    for(const [k,w] of tile.walls!.entries())if(k!==i)assert.equal(after.walls![k],w)
    return after.walls![i]
  })
  for(const w of patched)assert.deepEqual(w,patched[0])
  const neighbor=cross('-35_-5')
  assert.equal(fitKeilaAWallTile(neighbor),neighbor)
})


test('G’s real pavement-to-sill bearing and finite entrance do not authorize a market pin or foreign archive',()=>{
  const flags='?qa&keilaniemi-g-street'
  const gate={hostname:'127.0.0.1',search:flags}
  assert(localKeilaGApproach(gate))
  assert(!localKeilaGApproach({...gate,hostname:'ratikka.emiliarepo.dev'}))
  assert(!localKeilaGApproach({...gate,search:'?keilaniemi-g-street'}))
  const all=[station,...Array.from({length:15},(_,i)=>({...station,id:'other'+i}))]
  assert(keilaGFits(all,keilaATestedCity))
  assert(!keilaGFits(all,'stale'))
  const [x,y,z]=keilaGThreshold.point,b=keilaGThreshold.outward
  const p=(s:number,d=0,h=0):[number,number,number]=>{
    const [u,v]=slide([x,z],b,s,d)
    return [u,y+h,v]
  }
  assert(keilaGCrossed(p(.03,.44),p(-.006,.44)))
  assert(!keilaGCrossed(p(.03,1.12),p(-.006,1.12)))
  assert(!keilaGCrossed(p(.03,.30,-1),p(-.006,.30,-1)))
  assert(!keilaGCrossed(p(-.03),p(.006)))
  assert(!keilaGCrossed(p(3),p(-.1)))
})

test('The surveyed Keilaniemi G edge leaves neighboring faces and original pavement untouched',{skip:!keilaTile},()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(keilaTile!)).toString()))
  const shape=keilaShells[KEILA_G]!
  const [x,y,z]=keilaGThreshold.point,b=keilaGThreshold.outward
  const p=(s:number,d=0)=>slide([x,z],b,s,d)
  const patched=fitKeilaGWallTile(tile)
  const index=tile.walls!.findIndex(([id])=>id===shape.building)
  assert(index>=0)
  assert.equal(patched.buildings,tile.buildings)
  assert.equal(patched.props,tile.props)
  assert.equal(patched.h,tile.h)
  assert.equal(patched.ground,tile.ground)
  assert(patched.walls!.every((w,i)=>i===index||w===tile.walls![i]))
  for(const d of [-.7,-.45,0,.45,.7]){
    const a=p(.38,d),c=p(-.35,d),raw=localSurface(tile,...a)
    assert(Math.abs(raw.y-y)<.12,[d,a,raw.y].join(' '))
    assert.equal(localSurface(patched,...a).y,raw.y)
    assert.equal(localSurface(patched,...a).id,raw.id)
    assert(occupied(tile,...c))
    assert(!occupied(patched,...c))
    assert(sweep(patched,...a,c[0]-a[0],c[1]-a[1]))
  }
  for(const d of [-1.6,1.6]){
    assert(occupied(patched,...p(-.55,d)))
    const a=p(-.6),c=p(-.6,d)
    assert.equal(sweep(patched,...a,c[0]-a[0],c[1]-a[1]),null)
  }
  assert.throws(()=>fitKeilaGWallTile({key:'-34_-4',walls:[]}),/Missing reviewed/)
})

for(const hz of [15,60])test('G uses its original city threshold, separate side stair and shared B island at '+hz+' Hz',()=>{
  const g=accessPoints([station],false,false,true).find(p=>p.entrance===KEILA_G)!
  const r=passage(station,g,0,false,true),l=r.keila!.link
  assert.deepEqual([g.x,g.y,g.z],keilaGThreshold.point)
  assert.deepEqual(l.street(KEILA_B),layouts.B.keila!.link.street(KEILA_B))
  assert.deepEqual(r.sample(r.length),layouts.B.sample(layouts.B.length))
  const side=l.side(.04,.48)
  const p={...side,bearing:side.bearing,pitch:.13}
  const w=new PassageWalk(r,KEILA_G,true,p,undefined,true)
  assert.ok(Math.abs(w.s-.04)<.00001)
  assert.ok(Math.abs(w.offset-.48)<.00001)
  const bearing=p.bearing
  w.step(p,{forward:1,turn:0},1/hz)
  assert.equal(p.bearing,bearing)
  assert.equal(p.pitch,.13)
  assert.ok(gap(p,{...side,pitch:.13})<.14)
  const read=trial(r,true,hz)
  read.move(()=>!read.k.inSideCorridor,1)
  read.move(()=>Math.abs(read.k.offset)<1.8,1,-1)
  read.move(()=>read.k.reached==='platform',1)
  assert.equal(read.p.y,-20)
  const back=trial(r,false,hz)
  back.move(()=>back.k.s<back.l.gateS,-1)
  back.move(()=>back.k.inSideCorridor,1,1)
  back.move(()=>back.k.reached==='street',-1)
  assert.equal(back.k.exitEntrance,KEILA_G)
})


// Exercise the actual client admission, not just an independently correct
// threshold oracle. G-only in High allowed movement through the packed
// face but could never transfer ownership when A/Aalto flags were absent.
test('G-only street motion reaches client admission from both original ground ticks',()=>{
  const entry=accessPoints([station],false,false,true).find(x=>x.entrance===KEILA_G)!
  const scene={},traveler={x:0,y:5.35,z:0,bearing:1.9,pitch:-.11}
  const at=(d:number,u=.42,dy=0)=>Object.assign(traveler,{
    x:entry.x+d*Math.sin(entry.bearing)+u*Math.cos(entry.bearing),y:entry.y-.02+dy,
    z:entry.z-d*Math.cos(entry.bearing)+u*Math.sin(entry.bearing)})
  let blocked=false
  const game={clock:3600,walking:true,walker:traveler,pace:2.2,view:'walk'}
  const lens={bird:false,free:false},calls:unknown[][]=[]
  const c=Object.assign(Object.create(MetroClient.prototype),{
    app:{stage:{scene,lens,westRooms:[],camera:{position:{}},ctx:{night:0},city:{ground:{surface:()=>({blocked,kind:'pavement',y:traveler.y})}}},
      game,playing:true,hidden:false,settings:{}},
    sign:{hidden:false,disabled:false,textContent:''},points:[entry],data:{stations:[station,{id:'control'}]},
    entrances:{update(){}},keilaGArt:{group:{parent:scene},update(){}},
    fitKeilaA:false,fitAaltoA:false,fitKeilaG:true,
    eastRoutes:()=>[],mapLink:()=>undefined,hall:{clear(){},draw(){throw new Error('G never draws a separate hall')}},
    begin:(...args:unknown[])=>calls.push([args[0],{...traveler}])
  }) as MetroClient
  const frame=(d:number,u=.42,dy=0)=>{at(d,u,dy);c.surface()}
  frame(.05);frame(-.012)
  assert.deepEqual(calls,[[{mode:'walk',time:3600,direction:0,index:0,entrance:KEILA_G},{...traveler}]])
  const count=calls.length
  frame(-.05);frame(.012) // outbound
  frame(.05,1.04);frame(-.012,1.04) // adjacent frame
  frame(.05,.42,.34);frame(-.012,.42,.34) // wrong floor
  frame(2.4);frame(-.02) // over-long discontinuity
  frame(.05);lens.free=true;frame(-.012);lens.free=false;frame(-.02) // stale free camera
  blocked=true;frame(.05);frame(-.012)
  assert.equal(calls.length,count)
})


test('the G pavilion slab leaves its real stair void, but keeps both shoulders and the level vestibule',()=>{
  const [x,,z]=keilaGThreshold.point, yaw=keilaGThreshold.outward
  const ring=keilaShells[KEILA_G]!.ring.map(([a,b]):XZ=>[(a-x)*Math.cos(yaw)+(b-z)*Math.sin(yaw),
    (a-x)*Math.sin(yaw)-(b-z)*Math.cos(yaw)])
  const into=(p:XZ,r:readonly XZ[])=>r.reduce((inside,point,i)=>{
    const a=r[(i+1)%r.length]
    return (point[1]>p[1])!==(a[1]>p[1])&&p[0]<(a[0]-point[0])*(p[1]-point[1])/(a[1]-point[1])+point[0]?!inside:inside
  },false)
  const sections=keilaGSlabSections(ring)
  assert.equal(sections.length,3)
  let checked=0,kept=0,removed=0
  for(let u=-5.027;u<5;u+=.08)for(let v=-17.037;v<1;v+=.08){
    const point:XZ=[u,v],whole=into(point,ring),covered=sections.filter(r=>into(point,r)).length
    const hole=whole&&v< -1.55&&Math.abs(u)<1.7
    assert.equal(covered,whole&&!hole?1:0,[u,v].join())
    checked++;if(hole)removed++;else if(covered)kept++
  }
  assert(checked>28000&&kept>1500&&removed>2000)
})

test('Keilaniemi keeps the illuminated fascia above the near edge and the lift and escalator openings clear at both ends',()=>{
  const model=platformModels([station],'high'),{world,half}=stationFrame(station)
  try{
    for(const x of [13,41,73])for(const side of [-1,1]){
      const aim=(h:number)=>{
        const start=new Vector3(...world([x,h,side*(half(x)-1.5)]))
        const dir=new Vector3(...world([x,h,side*half(x)])).sub(start).normalize()
        return new Raycaster(start,dir).intersectObject(model.group)[0].distance
      }
      assert(aim(1.75)>5)
      assert(aim(3.65)<1.5)
    }
    for(const [[x,y,z],yaw,side] of [[south,202.5,1],[north,22.5,-1]] as const){
      const angle=yaw*Math.PI/180
      for(const d of [-.65,.3,1.25,3.3,5.25,6.1,6.95]){
        const [u,v]=slide([x,z],angle,0,d*side)
        const ray=new Raycaster(new Vector3(u,y+1.85,v),new Vector3(Math.sin(angle),0,-Math.cos(angle)),0,5)
        assert.equal(ray.intersectObject(model.group).length,0)
      }
    }
  }finally{model.dispose()}
})
