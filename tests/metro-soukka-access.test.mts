import './fixtures/quick-rays.mjs'
import {complete} from '../web/core/works.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/stations/parts/access/walk-surface.js'
import {soukkaPlan,soukkaTileKeys} from '../web/stations/metro/soukka/plan.js'
import {prepareSoukka,soukkaAccess,soukkaRoom,open} from '../web/stations/metro/soukka/access.js'
import {exitBanks} from '../web/stations/parts/platforms/wayfinding.js'
import {alaHall} from '../web/stations/parts/platforms/ala.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'
import {Batch,stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'2000109',fi:'Soukka',sv:'Sökö',entrances:[],platform:[
  [-15391.1585,-13.7,3104.5951],[-15305.7039,-13.7,3132.8354],
  [-15300.2808,-13.7,3118.4169],[-15385.6244,-13.7,3089.8429]]}

function streetTiles():Tile[]{
  return [[-80,16],[-81,15]].map(([i,k])=>{
    const x=i*192,z=k*192
    const h=Int16Array.from({length:193**2},(_,n)=>{
      const u=x+n%193
      if(i===-81)return 2556
      return u<-15295?3174:2816
    })
    return {i,k,x,z,h,key:i+'_'+k,version:1,dim:194,factor:1,buildings:[],plants:[],props:[],
      edgePixels:null,ground:new Uint8Array(194**2),blocked:new Uint8Array(Math.ceil(193**2/8)),walls:[]}
  })
}

for(const hz of [15,60])test('Soukka M to A, B and C and back at '+hz+' Hz',()=>{
  const high=hz===60,room=soukkaAccess(station,high?'high':'light',streetTiles())
  const {plan:{west,east,long,run,M,V,A,B,C},walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  complete(alaHall('soukka',{frame,solid,tiles,dots,high,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,room.openings))
  const releases=[solid,tiles,dots].map(b=>b.finish(scene))
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const p={x:0,y:M,z:0,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.22:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.82:.24
      const hit=ray.intersectObject(scene,true)[0]
      assert.ok(!hit,JSON.stringify({p,a,b,c,hit:hit?.point}))
    }
  }
  function move(x:number,z:number){
    const q=stationStep(contact,p,x,z)
    assert.ok(q,JSON.stringify({p,x,z,west:west.local(x,z),east:east.local(x,z),long:long.local(x,z)}))
    ;[p.x,p.y,p.z]=q
    if(Math.abs(p.y-M)>.12||west.local(x,z)[0]>-.6||east.local(x,z)[0]>-.6)
      assert.ok(room.walk.contains(at()),JSON.stringify(p))
    if(++ticks%(hz*2)===0)clear()
  }
  function walk(axis:typeof east,u:number,v:number){
    const [x,,z]=axis.world(u,0,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.6)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  const portals=new StreetPortals(room.portals('test'),new Set([station.id]),new Set(['test']))
  function street(label:string,threshold:Point,start:Point,lane=0){
    const door=portals.doors.find(d=>d.label===label)!
    assert.deepEqual(door.threshold.point,threshold)
    assert.deepEqual(door.streetStart,start)
    const s=Math.sin(door.threshold.outward),c=Math.cos(door.threshold.outward)
    const [x,y,z]=[threshold[0]+c*lane,threshold[1],threshold[2]+s*lane]
    start=[start[0]+c*lane,start[1],start[2]+s*lane]
    const inside:Point=[x-s*.7,y,z+c*.7]
    const axis=label==='C'?long:east
    const approach=()=>walk(axis,...axis.local(x-s*2.15,z+c*2.15))
    if(lane)approach()
    walk(axis,...axis.local(inside[0],inside[2]))
    for(const inbound of [false,true]){
      const target=inbound?inside:start
      const n=Math.ceil(Math.hypot(target[0]-p.x,target[2]-p.z)*hz/1.6)
      let crossed=false
      for(let i=n;i>0;i--){
        const from=at(),u=p.x+(target[0]-p.x)/i,v=p.z+(target[2]-p.z)/i
        const streetHeight=portals.pavement(from,u,v)
        move(u,v)
        if(inbound!==crossed)assert.equal(streetHeight,p.y)
        const hit=portals.crossing(from,p,inbound,station.id)
        if(hit){
          assert.equal(hit.entrance,door.entrance)
          assert.equal(crossed,false)
          crossed=true
        }
      }
      assert.ok(crossed)
      assert.ok(Math.abs(target[1]-p.y)<.001)
      clear()
    }
    if(lane)approach()
    assert.equal(portals.pavement([x+c*1.6,y,z+s*1.6],x+c*1.6,z+s*1.6),false)
    assert.equal(portals.surface(start[0],start[2],start[1])?.y,start[1])
    assert.equal(portals.surface(start[0],start[2],y+1),undefined)
    assert.equal(portals.surface(start[0]+s,start[2]-c,start[1]),undefined)
  }
  function lift(axis:typeof east,u:number,v:number,to:number){
    function wait(){
      for(let i=0;i<(axis===long?85:25)*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%(hz*4)===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(axis,u,v)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.ok(Math.abs(p.y-to)<.001)
  }
  function ride(axis:typeof west,v:number,up:boolean){
    const [start,end,low,high]=axis===west?[1,12.5,M,V]:[0,run,V,C]
    walk(axis,up?start-.6:end+.6,v)
    walk(axis,up?start+.01:end-.01,v)
    for(let i=0;i<150*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.equal(drift.x*axis.dx+drift.z*axis.dz>0,up)
      move(p.x+drift.x/hz,p.z+drift.z/hz)
    }
    assert.ok(Math.abs(p.y-(up?high:low))<.001)
    walk(axis,up?end+.8:start-.8,v)
  }
  function island(axis:typeof east){
    walk(axis,-5,-5.5)
    walk(axis,-5,5.5)
  }
  for(const u of [9.3,11.5,13.7,15.9]){
    const [x,,z]=east.world(u,A,-1.05)
    assert.equal(contact.floor(east.world(u,A,-1.15),x,z),undefined,'empty shaft at A')
    assert.equal(contact.floor(east.world(u,B,-1.15),x,z),undefined,'no stop at B')
  }
  for(const axis of [west,east]){
    assert.ok(room.walk.contains(axis.world(-.6,M,-2)))
    assert.ok(!room.walk.contains(axis.world(-.6,M,6)))
    for(const side of [-1,1])for(const offset of [7.95,9.3,10.8]){
      ray.set(new Vector3(...axis.world(-.5,M+1.6,side*offset)),new Vector3(axis.dx,0,axis.dz))
      ray.far=15
      assert.equal(ray.intersectObject(scene,true).length,0,'clear train portal')
    }
  }
  ;[p.x,p.y,p.z]=east.world(-5,M,-5.5)
  for(const u of [9.3,11.5,13.7,15.9]){
    walk(east,-5,3)
    walk(east,u,3)
    walk(east,u,1.7)
    lift(east,u,0,A)
    walk(east,u,2.4)
    walk(east,7,2.4)
    walk(east,7,-3)
    walk(east,4,-3)
    walk(east,0,-6)
    street('A',[-15301.837,31.72,3119.51],[-15311.45,31.74,3116.442])
    if(u===9.3||u===11.5||u===13.7){
      const local=u===11.5?5.3:3.1
      walk(east,local,-9)
      lift(east,local,-10.7,B)
      walk(east,local,-3)
      walk(east,18.2,-3)
      street('B',[-15283.337,28.19,3130.019],[-15278.557,28.15,3131.486])
      walk(east,18.2,-3)
      if(u===9.3){
        walk(east,18.2,-7.4)
        walk(east,8,-7.4)
        assert.equal(p.y,A)
        walk(east,18.2,-7.4)
        walk(east,18.2,-3)
        assert.equal(p.y,B)
      }
      walk(east,local,-3)
      walk(east,local,-9)
      lift(east,local,-10.7,A)
      walk(east,4,-3)
    }
    if(u===15.9){
      walk(east,7,-3)
      walk(east,7,2.4)
      walk(east,u,2.4)
      walk(east,u,1.7)
    }else{
      walk(east,u,-3)
      walk(east,u,-1.7)
    }
    lift(east,u,0,M)
    walk(east,u,3)
    walk(east,-5,3)
    island(east)
  }
  ;[p.x,p.y,p.z]=west.world(-5,M,5.5)
  for(const lane of [0,1.8]){
    walk(west,-5,lane-2)
    ride(west,lane-2,true)
    walk(west,15,3)
    ride(long,lane,true)
    walk(long,run+8,1)
    walk(long,run+6,13)
    street('C',[-15419.609,25.59,3002.635],[-15414.27,25.53,3000.456])
    walk(long,run+8,-1.8)
    ride(long,-1.8,false)
    walk(west,15,3)
    ride(west,-3.8,false)
    walk(west,-5,-3.8)
    island(west)
  }
  for(const [v,d] of [[1.8,3.9],[4,6.05]]){
    walk(west,-5,v)
    walk(west,9.7,v)
    lift(west,11.4,v,V)
    walk(west,13.4,v)
    walk(west,14,6)
    walk(long,-.7,d)
    lift(long,.97,d,C)
    walk(long,run+1,d)
    walk(long,run+8,4)
    walk(long,run+6,13)
    street('C',[-15419.609,25.59,3002.635],[-15414.27,25.53,3000.456])
    walk(long,run+6,10)
    street('C',[-15419.609,25.59,3002.635],[-15414.27,25.53,3000.456],-4)
    walk(long,run+6,10)
    walk(long,run+8,d)
    walk(long,run+.7,d)
    lift(long,run-.97,d,V)
    walk(long,-.7,d)
    walk(west,14,6)
    walk(west,13.1,v)
    lift(west,11.4,v,M)
    walk(west,-5,v)
    island(west)
  }
  room.dispose()
  for(const release of releases)release()
})

test('Soukka loopback stops at all three closed doors',()=>{
  const room=soukkaRoom([station],'light')
  const {contact,contains}=room.walk
  room.group.updateMatrixWorld(true)
  for(const {at,approach,label} of soukkaPlan(station).doors){
    const inside=at(-.7)
    assert.ok(contains(inside),label)
    assert.equal(contact.interaction!(inside),undefined)
    for(const d of [-.15,0,.7]){
      const [x,,z]=at(d)
      assert.equal(contact.floor(inside,x,z),undefined,label)
      assert.ok(!contains(at(d)),label)
    }
    const ray=new Raycaster(new Vector3(...at(-.7,0,1.5)),new Vector3(approach.dx,0,approach.dz),0,.72)
    assert.ok(ray.intersectObject(room.group,true).length,label)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  room.dispose()
})

test('Soukka checks all door faces, levels, aprons and glazing against street and room contact',()=>{
  const room=soukkaAccess(station,'light',streetTiles())
  const portals=new StreetPortals(room.portals('test'),new Set([station.id]),new Set(['test']))
  assert.equal(portals.components.length,1)
  room.group.updateMatrixWorld(true)
  const pose=([x,y,z]:Point)=>({x,y,z,bearing:0,pitch:0})
  const step=(p:Point,[x,,z]:Point)=>stationStep(room.walk.contact,pose(p),x,z)
  for(const {at,label,length,approach} of room.plan.doors){
    for(const lane of label==='C'?[0,-4]:[0]){
      const inside=at(-.08,lane),outside=at(.08,lane)
      assert.ok(step(inside,outside))
      assert.ok(portals.crossing(outside,pose(inside),true))
      assert.equal(portals.crossing(at(.08,lane,1),pose(at(-.08,lane,1)),true),undefined)
      assert.equal(portals.crossing(at(2.5,lane),pose(inside),true),undefined)
      assert.equal(step(at(-.1,lane,1),outside),undefined)
      const ray=new Raycaster(new Vector3(...at(-2,lane,1.4)),new Vector3(approach.dx,0,approach.dz),0,length+2)
      assert.equal(ray.intersectObject(room.group,true).length,0,label)
      for(const side of [-1,1]){
        const v=lane+side*1.27
        assert.equal(step(at(-.4,lane+side*.9),at(-.4,lane+side*1.9)),undefined)
        assert.equal(step(at(-.4,lane+side),at(-.4,v)),undefined)
        const [x,,z]=at(.04,v)
        assert.equal(portals.pavement(at(.12,v),x,z),false)
        ray.set(new Vector3(...at(-.35,lane,1.4)),new Vector3(-side*approach.dz,0,side*approach.dx))
        ray.far=1.4
        assert.ok(ray.intersectObject(room.group,true).length,label)
      }
    }
    const p=at(length*.75,label==='B'?2.9:2)
    assert.ok(room.fit?.cutsTerrain(p))
    assert.ok(portals.surface(p[0],p[2],p[1]))
    assert.ok(!room.fit?.cutsTerrain(at(length+1)))
    assert.ok(!room.fit?.cutsTerrain(at(1,0,9)))
    assert.equal(portals.components[0].streetSight!(p),true)
  }
  const {east,M,A,B}=room.plan
  for(const u of [9.3,11.5,13.7,15.9]){
    for(const side of [-1,1]){
      assert.equal(step(east.world(u,A,side*1.45),east.world(u,A,side*1.05)),undefined)
      assert.equal(room.walk.contact.interaction!(east.world(u,B,side*1.7))?.label,undefined)
    }
    assert.equal(step(east.world(u,M,-.72),east.world(u,M,-.9)),undefined)
    assert.equal(step(east.world(u,M,1.4),east.world(u+.66,M,1.05)),undefined)
  }
  assert.equal(portals.components[0].streetSight!(east.world(5,M,2)),false)
  assert.equal(portals.components[0].terrainCut(0,0,192),'')
  assert.match(portals.components[0].terrainCut(-15360,3072,192),/discard/)
  room.dispose()
})

test('Soukka rejects missing, stale, obstructed and mismatched streets before exposing any portal',async()=>{
  const [ab,c]=streetTiles()
  const wrong={...c,h:c.h.slice()}
  wrong.h.fill(2780)
  const pit={...ab,h:ab.h.slice()}
  pit.h[-15293-ab.x+193*(3126-ab.z)]=0
  const blocked={...ab,blocked:ab.blocked.slice()}
  blocked.blocked.fill(255)
  const wall:Tile={...ab,walls:[['plaza',[[[-15281,3128],[-15280,3128],[-15280,3133],[-15281,3133]]]]]}
  for(const tiles of [[],[ab],[c],[ab,c,c],[ab,wrong],[blocked,c],[pit,c],[wall,c],[ab,{...c,x:0}]]){
    const room=soukkaAccess(station,'light',tiles)
    assert.deepEqual(room.portals('test'),[])
    for(const {at} of room.plan.doors){
      assert.ok(!room.walk.contains(at(.2)))
      assert.equal(room.walk.contact.interaction!(at(-.7)),undefined)
    }
    room.dispose()
  }
  const room=soukkaAccess(station,'light',[ab,c])
  const fit=room.portals('test')[0].fitTile!
  await assert.rejects(fit(wrong),/Soukka/)
  await assert.rejects(fit(wall),/Soukka/)
  assert.equal(await fit(ab),ab)
  room.dispose()
})

test('Soukka only fits an identified facade and retains its upper floor and source',async()=>{
  const [ab,c]=streetTiles(),{at}=soukkaPlan(station).doors[0]
  const vertex=(v:number,h:number)=>{
    const [x,y,z]=at(0,v,h)
    return [x-ab.x-96,y,z-ab.z-96].map(n=>Math.round(n*100))
  }
  const tri=Int16Array.from([...vertex(-5,0),...vertex(5,0),...vertex(5,6),
    ...vertex(-5,0),...vertex(5,6),...vertex(-5,6)])
  const source={id:'fixture',rings:[],tri}
  ab.buildings.push(source)
  const shell={label:'A' as const,owner:'fixture',sourceFaces:2,
    sourceSha256:createHash('sha256').update(new Uint8Array(tri.buffer)).digest('hex')}
  for(const shells of [[],[{...shell,sourceSha256:'changed'}]]){
    const room=await prepareSoukka(station,'light',[ab,c],shells)
    assert.deepEqual(room.portals('test'),[])
    room.dispose()
  }
  const room=await prepareSoukka(station,'light',[ab,c],[shell])
  const fit=room.portals('test')[0].fitTile!
  const fitted=await fit(ab)
  assert.ok(fitted.buildings[0].renderTri?.includes(3772))
  assert.equal(ab.buildings[0].renderTri,undefined)
  assert.equal(await fit(c),c)
  assert.equal(await fit(fitted),fitted)
  room.dispose()
})

for(const hz of [15,60])test('Soukka landing calls keep passengers out of empty and moving cars at '+hz+' Hz',()=>{
  const room=soukkaAccess(station,'light',streetTiles())
  const {plan:{east,west,long,run,A,B,C,V,M},walk:{contact}}=room
  const calls:{landing:Point;inside:Point;other:Point}[]=[]
  for(const u of [9.3,11.5,13.7,15.9]){
    const side=u<12?1:-1
    calls.push({landing:east.world(u,A,side*1.67),inside:east.world(u,A,side*1.04),other:east.world(u,M,1.04)})
  }
  for(const u of [3.1,5.3])calls.push({landing:east.world(u,A,-9),inside:east.world(u,A,-9.66),other:east.world(u,B,-9.66)})
  for(const v of [1.8,4])calls.push({landing:west.world(13.1,V,v),inside:west.world(12.44,V,v),other:west.world(10.36,M,v)})
  for(const v of [3.9,6.05])calls.push({landing:long.world(run+.7,C,v),inside:long.world(run-.06,C,v),other:long.world(.06,V,v)})
  const entry=({landing:[x,y,z],inside}:typeof calls[number])=>{
    const p={x,y,z,bearing:0,pitch:0},dx=(inside[0]-x)/8,dz=(inside[2]-z)/8
    for(let i=0;i<8;i++){
      const q=stationStep(contact,p,p.x+dx,p.z+dz)
      if(!q)return false
      ;[p.x,p.y,p.z]=q
    }
    return true
  }
  for(const call of calls){
    assert.ok(!entry(call))
    assert.ok(contact.interaction!(call.landing,true)?.handled)
  }
  const [x,y,z]=calls[0].landing,p={x,y,z,bearing:0,pitch:0}
  for(let i=0;i<85*hz;i++){
    advanceWalkSupport(contact,p,1/hz)
    if(i===2*hz)for(const call of calls)assert.ok(!entry(call))
  }
  assert.deepEqual([p.x,p.y,p.z],[x,y,z])
  for(const call of calls){
    assert.ok(entry(call),JSON.stringify(call))
    const [u,,v]=call.other
    assert.equal(contact.floor(call.other,u,v),undefined)
  }
  room.dispose()
})

const city=process.env.KIVENLAHTI_CITY
test('Soukka packed streets support both directions, including the covered B plaza',{skip:!city},async()=>{
  const ground=new Ground({cells:[...soukkaTileKeys],sea:0,materials:['ground']},{bridges:[],platforms:[]})
  const reader={async read(key:string){
    return hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+key+'.rc')).toString()))
  }}
  const stop=structuredClone(station)
  assert.deepEqual(exitBanks(stop).map(bank=>bank?.[0]),['C','A, B'])
  const original=stop.entrances
  const room=await open({stations:[stop],quality:'light',ground,reader,suppressed:new Set()})
  assert.ok(room.street.fitTile)
  assert.deepEqual(room.points.map(p=>p.label),['A','B','C'])
  const {doors}=soukkaPlan(stop)
  const pose=([x,y,z]:Point)=>({x,y,z,bearing:0,pitch:0})
  assert.ok(room.walk.contact.obstructed(doors[0].at(-.08),doors[0].at(.08)))
  for(const key of soukkaTileKeys){
    const raw=await reader.read(key)
    const before=raw.blocked.slice()
    const tile=await room.street.fitTile(raw)
    assert.deepEqual(raw.blocked,before)
    assert.ok(!raw.buildings.some(b=>b.renderTri))
    assert.ok(tile.buildings.some(b=>b.renderTri))
    const roof=tile.buildings.find(b=>b.id==='bw1109614273')?.renderTri?.filter((_,i)=>i%3===1)
    if(roof)assert.equal(Math.max(...roof),3681)
    ground.tiles.set(key,tile)
  }
  // The two basins beyond A sit at square level, above the sea.
  const square=ground.surface(-15319,3122)
  assert.notEqual(square.kind,'water')
  for(const [x,z] of [[-15342,3129],[-15318,3118]]){
    const basin=ground.surface(x,z)
    assert.equal(basin.kind,'water')
    assert.ok(basin.blocked&&Math.abs(basin.y-square.y)<.5)
  }
  // The portal at A stands on a solid cheek north of the doors.
  const beside=doors[0].at(2,2),into=doors[0].at(2,4.6)
  assert.ok(room.walk.contact.obstructed(beside,into))
  assert.ok(!room.walk.contact.obstructed(beside,doors[0].at(2,1.6)))
  for(const {at,label,lanes,length,approach} of doors)for(const lane of lanes){
    const inside=at(-.08,lane),outside=at(.08,lane),p=pose(outside)
    assert.equal(room.crossing(inside,p,false)?.label,label)
    assert.ok(!room.walk.contact.obstructed(inside,outside))
    assert.equal(ground.passageSurface?.canSave?.(p),false)
    const distance=label==='B'?12:length+1
    const n=Math.ceil(distance*10)
    for(const sign of [1,-1]){
      const step=sign*(distance-.08)/n
      for(let i=0;i<n;i++)assert.ok(ground.move(p,approach.dx*step,approach.dz*step),label+' '+i)
      if(sign===1)assert.equal(ground.passageSurface?.canSave?.(p),true)
    }
    const from:Point=[p.x,p.y,p.z]
    assert.ok(ground.move(p,-approach.dx*.16,-approach.dz*.16))
    assert.equal(room.crossing(from,p,true)?.label,label)
  }
  const changed=await reader.read(soukkaTileKeys[0])
  changed.buildings.find(b=>b.id==='bw1109614273')!.tri[0]++
  await assert.rejects(room.street.fitTile(changed),/shell revision/)
  room.dispose()
  assert.equal(stop.entrances,original)
  assert.equal(ground.passageContact,undefined)
  assert.equal(ground.passageSurface,undefined)
})

test('Soukka stair endpoints stay on the landing at exact tenth-metre steps',()=>{
  const room=soukkaAccess(station,'light')
  const {east,B}=room.plan
  let [x,y,z]=east.world(8,room.plan.A,-7.4)
  for(const [u,v,level] of [[18.2,-7.4,B+.9],[18.2,-3,B]]){
    const [a,,b]=east.world(u,level,v)
    for(let i=Math.ceil(Math.hypot(a-x,b-z)*10);i>0;i--){
      const p={x,y,z,bearing:0,pitch:0}
      x+=(a-x)/i
      z+=(b-z)/i
      assert.ok(room.walk.contains([x,y,z]),JSON.stringify([x,y,z]))
      const step=stationStep(room.walk.contact,p,x,z)
      assert.ok(step)
      y=step[1]
    }
    assert.ok(Math.abs(y-level)<1e-8)
  }
  room.dispose()
})
