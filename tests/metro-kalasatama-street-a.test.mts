import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {cellKey,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {Group,Mesh,Raycaster,Vector3} from 'three'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {StreetPortals,crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {createKalasatamaStreetA,kalaADoors,kalaGround,kalaMiddle,kalaSouthDeck,kalaSouthFlight,kalaLocal,kalaWorld} from '../web/stations/metro/kalasatama/street-a.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
const south:Point[]=[[1670.08607,13.3,-1963.98425],[1791.96661,13.3,-1936.23299],[1793.06556,13.3,-1941.05946],[1671.18502,13.3,-1968.81072]]
const north:Point[]=[[1672.78571,13.3,-1975.84079],[1794.66626,13.3,-1948.08953],[1795.75855,13.3,-1952.88675],[1673.878,13.3,-1980.63801]]
const station:Station={id:'1000107',fi:'Kalasatama',sv:'Fiskehamnen',platform:south,platforms:[south,north],entrances:[]}
const p=(q:Point):WalkPose=>({x:q[0],y:q[1],z:q[2],bearing:0,pitch:.14})
const metric=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const toPoint=(q:WalkPose):Point=>[q.x,q.y,q.z]
const ground=(u:number,z:number)=>kalaWorld([u,kalaGround,z])
const stair=[kalaSouthFlight(0,0),kalaSouthFlight(0,.44),kalaSouthFlight(0,1),
  kalaWorld([-30.12,kalaGround+(13.3-kalaGround)/4,-2.88]),kalaWorld([-30.12,kalaGround+(13.3-kalaGround)/4,-4.67]),
  kalaSouthFlight(1,0),kalaSouthFlight(1,.52),kalaSouthFlight(1,1),kalaWorld([-24.26,kalaMiddle,-4.66]),
  kalaWorld([-24.26,kalaMiddle,-2.87]),kalaSouthFlight(2,0),kalaSouthFlight(2,.5),kalaSouthFlight(2,1),
  kalaWorld([-30.12,13.3-(13.3-kalaGround)/4,-2.87]),kalaWorld([-30.12,13.3-(13.3-kalaGround)/4,-4.67]),
  kalaSouthFlight(3,0),kalaSouthFlight(3,.46),kalaSouthFlight(3,1),kalaWorld([-24.26,13.3,-4.66]),
  kalaWorld([-24.26,13.3,-6.0]),kalaWorld([-24.48,13.3,-7.86])]
for(const quality of ['light','high'] as const)for(const hz of [15,60])for(const lifts of [false,true])
  test(`Kalasatama two A thresholds to the exact southern packed deck and back (${quality} ${hz} Hz, lifts ${lifts})`,()=>{
    const {doors:[a,b]}=createKalasatamaStreetA(quality,station,lifts,lifts),registry=new StreetPortals([a,b],new Set([station.id]),new Set(['13-0']))
    assert.equal(registry.components.length,1)
    const portal=(i:0|1,outside:number)=>{const [u,y,v]=kalaLocal(kalaADoors[i].point);return kalaWorld([u+outside,y,v])}
    const vestibule=(i:0|1)=>{const [,,v]=kalaLocal(kalaADoors[i].point);return [portal(i,-.59),ground(-24.29,v),ground(-24.38,-2.91)]}
    try{for(const first of [0,1] as const){
      const second=first===0?1:0,person=p(portal(first,.71)),walk=new StationWalkSurface(a.contact,{x:0,z:0})
      const route=[...vestibule(first),...stair,...stair.slice(0,-1).reverse(),...vestibule(second).reverse(),portal(second,.70)]
      let frames=0,up=false
      for(const end of route){
        let i=0
        for(;i<hz*16;i++){
          const d=metric(toPoint(person),end)
          if(d<.122&&Math.abs(person.y-end[1])<.105)break
          person.bearing=Math.atan2(end[0]-person.x,person.z-end[2]);const y=person.y
          walk.step(person,{forward:Math.min(1,Math.max(.31,d*1.18))},1/hz)
          assert.equal(person.pitch,.14);assert(Math.abs(person.y-y)<.146);frames++
          if(Math.abs(person.y-kalaSouthDeck)<.011)up=true
        }
        assert(i<hz*16-1,JSON.stringify({quality,hz,first,p:kalaLocal(toPoint(person)),end:kalaLocal(end)}))
      }
      assert(up&&frames>300)
      assert(crossedStreetPortal(kalaADoors[first],portal(first,.25),portal(first,-.22),true))
      assert(crossedStreetPortal(kalaADoors[second],portal(second,-.22),portal(second,.25),false))
    }}finally{a.dispose()}
  })

test('The Nov 26 closed midlevel and unmapped exits never accept passage',()=>{
  const {doors:[a,b]}=createKalasatamaStreetA('light',station)
  try{
    assert.equal(a.entrance,'n1110673069');assert.equal(b.entrance,'n1721173720')
    const names=kalaADoors.map(x=>x.point)
    assert(metric(names[0],[1724.824,3.701,-1963.222])<.035)
    assert(metric(names[1],[1723.506,3.742,-1957.061])<.035)
    const mezz=p(kalaWorld([-24.30,kalaMiddle,-4.67])),towardsOldGallery=kalaWorld([-24.30,kalaMiddle,-6.22])
    assert.equal(stationStep(a.contact,mezz,towardsOldGallery[0],towardsOldGallery[2]),undefined)
    assert(!a.contains(kalaWorld([-24.30,kalaMiddle,-13.41])))
    assert(!a.contains(kalaWorld([-34.76,kalaGround,-19.59]))) // not exterior B
    for(const v of [-23.387,-2.821])assert(!a.contains(kalaWorld([-22.58,13.3,v]))) // planned lift locations not admitted as platform doors
    assert(!a.contains(kalaWorld([49.987,13.3,-22.209]))) // REDI C not a false exterior A
  }finally{a.dispose()}
})

test('the actual REDI and platform meshes leave a body-height field of view along the new route',()=>{
  function intersect(roots:Group[],from:Point,to:Point,above:number){
    const a=new Vector3(from[0],from[1]+above,from[2]),b=new Vector3(to[0],to[1]+above,to[2])
    return new Raycaster(a,b.clone().sub(a).normalize(),.011,a.distanceTo(b)-.011)
      .intersectObjects(roots,true).filter(hit=>hit.object instanceof Mesh&&
        !Array.isArray(hit.object.material)&&!hit.object.material.transparent)
  }
  for(const on of [false,true]){
    const redi=createRedi(true,new Set(on?['kalasatama-street']:[])),deck=createKalasatama('high',on),{doors:[a]}=createKalasatamaStreetA('high',station)
    const world=[redi.group,deck.group,...on?[a.group]:[]]
    for(const group of world)group.updateMatrixWorld(true)
    const pairs:[name:string,from:Point,to:Point][]=[]
    for(const [i,d] of kalaADoors.entries()){
      const [u,y,v]=kalaLocal(d.point)
      pairs.push(['door '+i,kalaWorld([u+1.8,y,v]),ground(-24.27,v)])
    }
    pairs.push(['hall',ground(-24.38,-17.30),ground(-24.38,-2.91)])
    for(let i=0;i<4;i++)pairs.push(['stair '+i,kalaSouthFlight(i,.09),kalaSouthFlight(i,.96)])
    pairs.push(['cut south rear partition',kalaWorld([-24.26,13.3,-4.66]),kalaWorld([-24.48,13.3,-7.86])],
      ['existing platform aisle',kalaWorld([-24.48,13.3,-7.86]),kalaWorld([-18.49,13.3,-7.90])])
    try{
      for(const [name,x,y] of pairs)for(const h of [.27,1.56]){
        const hits=intersect(world,x,y,h)
        if(on)assert.equal(hits.length,0,JSON.stringify({name,h,hits:hits.map(m=>[m.object.parent?.name,m.object.name])}))
        else if(name.startsWith('door')||name==='cut south rear partition')assert(hits.length,name)
      }
      if(on)assert(intersect(world,kalaWorld([-24.30,kalaMiddle,-4.67]),kalaWorld([-24.30,kalaMiddle,-6.22]),1.5).length,
        'the old mezzanine route must still have a physical barrier')
    }finally{redi.dispose();deck.dispose();a.dispose()}
  }
})

const archive=process.env.RATIKKA_KALA_ARCHIVE
test('both Kalasatama thresholds join the exact archived city sidewalk', {skip:!archive},()=>{
  assert(archive)
  const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const manifest=readFileSync(resolve(archive,'release.json'))
  assert.equal(sha(manifest),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const inventory=JSON.parse(manifest.toString()) as Record<string,string>
  for(const [door,t] of kalaADoors.entries()){
    const [u,expected,v]=kalaLocal(t.point)
    for(const out of [0,.4,.75,1,1.93,3]){
      const [x,,z]=kalaWorld([u+out,expected,v])
      const key:string='tiles/'+cellKey(x,z)+'.rc'
      const bytes:Buffer=readFileSync(resolve(archive,'city',key))
      assert.equal(sha(bytes),inventory[key])
      const s=localSurface(hydrate(JSON.parse(gunzipSync(bytes).toString())),x,z)
      assert(!s.blocked&&s.id===6&&Math.abs(s.y-expected)<.06,JSON.stringify({door,out,s,expected}))
    }
  }
})
