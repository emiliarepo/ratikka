import './fixtures/quick-rays.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,DoubleSide,Group,Mesh,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {platformModels} from './fixtures/metro-geometry.mjs'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {PassageWalk,type Layout} from './fixtures/passage-walk.mjs'
import {hall,lifts,niittykumpuDoors,niittykumpuRoute,roof,world} from '../web/stations/metro/niittykumpu/access.js'
import {buildingKit} from '../web/town/buildings/index.js'
import {occupied} from '../web/town/buildings/walls.js'
import {fitNiittykumpuTile,niittykumpuTerrainCut,niittykumpuTerrainRects} from '../web/stations/metro/niittykumpu/openings.js'
import {westHall} from '../web/stations/metro/niittykumpu/room.js'
import {createNiittykumpuAccess} from '../web/stations/metro/niittykumpu/access-view.js'
import {createUnderpassCovers,underpassShells} from '../web/stations/metro/niittykumpu/underpass.js'

const city=process.env.MATINKYLA_CITY
function groundForMall(){
  const paths=process.env.NIITTY_TILES_ONLY==='1'?{bridges:[],platforms:[]}:
    JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString())
  return new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),paths)
}
function readTile(key:string){
  return hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+key+'.rc')).toString()))
}
const station={id:'2000105',fi:'Niittykumpu',sv:'Ängskulla',platform:[],entrances:niittykumpuDoors.map(d=>d.entrance)}
for(const {point,entrance} of niittykumpuDoors){
  const {label}=point
  test(label+' through all three banks in both directions',()=>{
    const route:Layout={...niittykumpuRoute(label),station,label,entrance:entrance.id,
      hall:undefined,keila:undefined,aalto:undefined,harbour:undefined,lift:undefined}
    assert.equal(route.flights.length,3)
    for(const hz of [15,60])for(const inbound of [true,false]){
      const p={...route.sample(inbound?0:route.length),pitch:0}
      const walker=new PassageWalk(route,entrance.id,inbound,p)
      for(let i=0;i<200*hz&&!walker.reached;i++){
        const {x,y,z}=p
        walker.step(p,{forward:1},1/hz)
        assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.4)
      }
      assert.equal(walker.reached,inbound?'platform':'street')
      const target=inbound?entrance.landing:[point.x,point.y,point.z]
      assert.ok(Math.hypot(p.x-target[0],p.y-target[1],p.z-target[2])<.09)
    }
  })
  test(label+' vertical travel holds both car centres at 15 and 60 Hz',()=>{
    for(const pair of [[0,0],[1,0],[0,1],[1,1]] as const){
      const path=niittykumpuRoute(label,pair)
      assert.equal(path.flights.length,0)
      for(const leg of path.legs.filter(l=>l.mode==='lift')){
        for(const hz of [15,60])for(const direction of [-1,1]){
          for(let t=0;t<leg.run;t+=1/hz){
            const d=direction>0?t:leg.run-t
            const p=path.sample(leg.s+d)
            assert.ok(Math.hypot(p.x-leg.a[0],p.z-leg.a[2],p.y-leg.a[1]+d)<1e-8)
          }
        }
      }
    }
  })
  test(label+' lift and escalator headroom and wall clearance',()=>{
    const view=createNiittykumpuAccess('light')
    view.update(0)
    const ray=new Raycaster()
    for(const pair of [undefined,[0,0],[1,0],[0,1],[1,1]] as const){
      const path=niittykumpuRoute(label,pair)
      assert.equal(path.legs.filter(l=>l.mode==='lift').length,pair?2:0)
      for(const sign of [-1,1]){
        for(let i=0;i<path.length;i+=.3){
          const d=sign>0?i:path.length-i
          const p=path.sample(d,pair?0:sign*.9)
          view.group.updateMatrixWorld()
          const leg=path.legs.find(l=>d<l.s+l.run)
          // The lift itself carries people inside its shaft.
          const inCar=lifts.flat().some(([u,v])=>{const [x,,z]=world([u,v],0);return Math.hypot(p.x-x,p.z-z)<1.2})
          if(leg?.mode==='walk'&&!inCar&&leg.s>0&&p.y>-25&&d-leg.s>.03&&leg.s+leg.run-d>.03){
            ray.set(new Vector3(p.x,p.y+.14,p.z),new Vector3(0,-1,0))
            ray.far=.24
            assert.ok(ray.intersectObject(view.group,true).length,JSON.stringify({pair,d,p,leg}))
          }
          for(const [x,y,z] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
            ray.set(new Vector3(p.x,p.y+(y ? .16 : 1.32),p.z),new Vector3(x,y,z))
            ray.far=y?1.95:.32
            assert.equal(ray.intersectObject(view.group,true).length,0,JSON.stringify({pair,d,p,x,y,z}))
          }
        }
      }
    }
    view.dispose()
  })
  test(label+' packed outdoor walking threshold',{skip:!city},()=>{
    const ground=groundForMall()
    const tile=readTile('-53_-1')
    ground.tiles.set(tile.key,tile)
    const p=ground.surface(point.x,point.z)
    assert.equal(p.blocked,false)
    assert.ok(Math.abs(p.y-point.y)<.001)
    const door=ground.surface(entrance.x,entrance.z)
    assert.ok(Math.abs(door.y-entrance.y)<.001)
    const dx=Math.sin(point.bearing),dz=-Math.cos(point.bearing)
    assert.ok(ground.move(p,dx,dz))
    assert.ok(ground.move(p,-dx,-dz))
  })
}

test('Niitty mall openings preserve the lintels, neighbouring walls and packed grades',{skip:!city},async()=>{
  const ground=groundForMall()
  const kit=buildingKit({})
  const tiles=['-53_-1','-54_-1','-53_0','-54_0'].map(readTile)
  const fitted=await Promise.all(tiles.map(fitNiittykumpuTile))
  for(const [i,tile] of fitted.entries()){
    ground.tiles.set(tile.key,tile)
    assert.equal(tile.h,tiles[i].h)
    // The B passage runs below the border into the western neighbour.
    const cut=niittykumpuTerrainCut(tile.x,tile.z,192)
    assert.equal(Boolean(cut),['-53_-1','-54_-1'].includes(tile.key))
    if(cut)assert.match(cut,/worldPos\.y<1\.4&&/)
    for(const {entrance:{x,z}} of niittykumpuDoors){
      assert.ok(occupied(tiles[i],x,z))
      assert.equal(occupied(tile,x,z),false)
    }
  }
  assert.equal(fitted[0].buildings.find(b=>b.id==='bw408574589')?.kind,'garage')
  for(const [i,b] of tiles[0].buildings.entries())if(b.id!=='bw408574589')assert.equal(fitted[0].buildings[i],b)
  const [before,after]=[tiles[0],fitted[0]].map(tile=>{
    const mesh=kit.build(tile,new Set())
    assert.ok(mesh)
    mesh.material.side=DoubleSide
    return mesh
  })
  for(const {point:{label},entrance} of niittykumpuDoors){
    const path=niittykumpuRoute(label)
    const limit=path.flights[0].s-.5
    for(const offset of [-1.25,0,1.25]){
      const p=path.sample(0,offset)
      for(const inbound of [true,false])for(let i=1;i<=400;i++){
        const d=limit*(inbound?i:400-i)/400,next=path.sample(d,offset)
        assert.ok(ground.move(p,next.x-p.x,next.z-p.z),JSON.stringify({label,offset,d}))
        assert.ok(Math.abs(next.y-p.y)<.13)
      }
    }
    const v=label==='A'?-11.56:43.38
    for(const u of [18.5,19,19.2,21,22.8,23,23.5]){
      const start=world([u,v-1],entrance.y),end=world([u,v+1],entrance.y)
      const outside=label==='A'?start:end,inside=label==='A'?end:start
      const p=ground.surface(outside[0],outside[2])
      assert.equal(ground.move(p,inside[0]-p.x,inside[2]-p.z),u>=19.2&&u<=22.8)
      for(const h of [.12,1.6,2.4,2.8])for(const sign of [-1,1]){
        const a=new Vector3(...world([u,v-sign],entrance.y+h))
        const b=new Vector3(...world([u,v+sign],entrance.y+h))
        const ray=new Raycaster(a,b.sub(a).normalize(),0,2)
        const old=ray.intersectObject(before),hits=ray.intersectObject(after)
        assert.ok(old.length)
        if(u>=19&&u<=23&&h<2.55)assert.equal(hits.length,0)
        else assert.ok(hits.length&&Math.abs(hits[0].distance-old[0].distance)<.002)
      }
    }
    for(const pair of [undefined,[0,0],[1,1]] as const){
      const route=niittykumpuRoute(label,pair)
      const [x0,,z0]=world([0,0],0),[x1,,z1]=world([1,0],0)
      for(let d=route.breaks[1];d<route.length;d+=.1){
        const {x,y,z}=route.sample(d)
        if(y<0)break
        const u=(x-x0)*(x1-x0)+(z-z0)*(z1-z0),v=(z-z0)*(x1-x0)-(x-x0)*(z1-z0)
        const grade=ground.surface(x,z).y
        assert.ok(grade>3.5&&grade<5)
        assert.ok(niittykumpuTerrainRects.some(([a,b,c,e])=>u>=a&&u<=b&&v>=c&&v<=e))
      }
    }
  }
})

test('Niittykumpu connects only A and C and interlocks the mall lifts',{skip:!city},async()=>{
  const ground=groundForMall()
  const tile=await fitNiittykumpuTile(readTile('-53_-1'))
  ground.tiles.set(tile.key,tile)
  const trim=tile.buildings.find(b=>b.id==='bw408574589')?.decorationCut
  assert.ok(trim)
  for(const v of [-11.56,43.38]){
    const piece=(u:number,y:number)=>[-.12,.12].flatMap(dx=>[-.05,.05].flatMap(dz=>
      [-.1,.1].map(dy=>world([u+dx,v+dz],y+dy))))
    assert.ok(trim(piece(21,5)))
    assert.ok(!trim(piece(18,5)))
    assert.ok(!trim(piece(21,7)))
  }
  const shell={...station,entrances:[]}
  const room=westHall([shell],'light',ground)
  const {contact}=room.walk
  try{
    assert.deepEqual(shell.entrances,niittykumpuDoors.map(d=>d.entrance))
    for(const {point:p,entrance} of niittykumpuDoors){
      const dx=Math.sin(p.bearing)*.1,dz=-Math.cos(p.bearing)*.1
      const outside={x:p.x+dx,y:p.y,z:p.z+dz}
      const inside={x:p.x-dx,y:p.y,z:p.z-dz}
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,false),entrance)
      assert.equal(room.crossing([outside.x,p.y,outside.z],inside,true),entrance)
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,true),undefined)
      const route=niittykumpuRoute(p.label)
      for(let d=.1;d<route.legs[0].run;d+=.1){
        const a=route.sample(d-.1),b=route.sample(d)
        assert.ok(contact.floor([a.x,a.y,a.z],b.x,b.z)!>3.5)
      }
    }
    for(const [x,z] of [[18.5,-5],[23.5,1],[18.5,7]]){
      const pillar=world([x,z],4.25),clear=world([x+.6,z],4.25)
      assert.equal(contact.floor(clear,pillar[0],pillar[2]),undefined)
      assert.equal(contact.floor(clear,clear[0],clear[2]),4.25)
    }
    const landing=world([10.5,5],4.25),cab=world([8.44,5],4.25)
    assert.equal(contact.floor(landing,cab[0],cab[2]),undefined)
    assert.equal(contact.interaction!(landing,true)?.handled,true)
    contact.advanceSupport!(landing,10)
    assert.equal(contact.floor(landing,cab[0],cab[2]),4.25)
    assert.equal(contact.interaction!(cab,true)?.handled,true)
    contact.advanceSupport!(cab,.6)
    assert.ok(contact.obstructed(world([9.5,5],4.25),world([9.65,5],4.25)))
    const clipped=(p:Vector3)=>room.openings.some(section=>section.every(plane=>plane.distanceToPoint(p)<0))
    assert.ok(clipped(new Vector3(...world([19.09,7.64],-18.05))))
    assert.ok(!clipped(new Vector3(...world([19.09,7.64],-25))))
    assert.ok(!clipped(new Vector3(...world([14,11.8],-18.05))))
  }finally{room.dispose()}
})

for(const hz of [15,60])test('A/C live room round trips at '+hz+' Hz',{skip:!city},async()=>{
  const ground=groundForMall()
  const tile=await fitNiittykumpuTile(readTile('-53_-1'))
  ground.tiles.set(tile.key,tile)
  const room=westHall([{...station,entrances:[]}],'light',ground)
  const {contact,contains}=room.walk
  try{
    assert.deepEqual(room.points.map(p=>p.label),['A','C'])
    for(const label of ['A','C'] as const)for(const pair of [undefined,[0,0],[1,1],[0,1],[1,0]] as const){
      const path=niittykumpuRoute(label,pair)
      for(const inbound of [true,false]){
        const direction=inbound?1:-1,offset=pair?0:direction*.9
        const start=path.sample(inbound?0:path.length,offset)
        let at:Point=[start.x,start.y,start.z]
        const legs=inbound?path.legs:path.legs.toReversed()
        for(const [i,leg] of legs.entries()){
          const sample=(t:number)=>path.sample(leg.s+(inbound?t:leg.run-t),offset)
          if(leg.mode==='lift'){
            assert.equal(contact.interaction!(at,true)?.handled,true)
            const target=inbound?leg.b:leg.a
            for(let tick=0;tick<16*hz;tick++){
              const y=contact.advanceSupport!(at,1/hz)
              assert.ok(y!==undefined&&Math.abs(y-at[1])<2.5/hz)
              at=[at[0],y,at[2]]
              if(tick===hz){
                const approach=legs[i-1],outside=inbound?approach.a:approach.b
                const q=at.map((n,j)=>n+(outside[j]-n)*1.25/approach.run)
                assert.ok(contact.obstructed(at,[q[0],y,q[2]]))
              }
            }
            assert.equal(at[1],target[1])
            continue
          }
          const steps=Math.ceil(leg.run*hz/1.5)
          let called=false
          for(let j=1;j<=steps;j++){
            const t=leg.run*j/steps,p=sample(t),to:Point=[p.x,p.y,p.z]
            if(!called&&legs[i+1]?.mode==='lift'&&leg.run-t<1.95){
              const cue=contact.interaction!(at,true)
              if(cue?.handled){
                assert.ok(contact.obstructed(at,inbound?leg.b:leg.a))
                for(let tick=0;tick<16*hz;tick++)contact.advanceSupport!(at,1/hz)
              }
              called=true
            }
            if(to[1]===-25&&!contains(to)){at=to;continue}
            const next=stationStep(contact,{x:at[0],y:at[1],z:at[2],bearing:p.bearing,pitch:0},p.x,p.z)
            assert.ok(next,JSON.stringify({label,pair,inbound,leg,t,at,to}))
            assert.ok(Math.abs(next[1]-p.y)<.13)
            if(leg.mode==='escalator'&&t>.5&&t<leg.run-.5){
              const drift=contact.carry!(next)
              assert.ok(drift&&direction*(drift.x*(leg.b[0]-leg.a[0])+drift.z*(leg.b[2]-leg.a[2]))>0)
            }
            at=next
          }
        }
      }
    }
  }finally{room.dispose()}
})

test('A/C side glazing leaves the walking aperture clear on both faces',()=>{
  const view=createNiittykumpuAccess('light')
  try{
    view.group.updateMatrixWorld()
    for(const v of [-11.56,43.38])for(const side of [-1,1])for(const u of [18.4,21,23.6]){
      const origin=new Vector3(...world([u,v+side*.6],5.8))
      const axis=new Vector3(...world([u,v],5.8)).sub(origin).normalize()
      const hits=new Raycaster(origin,axis,0,.59).intersectObject(view.group,true)
      if(u===21)assert.equal(hits.length,0)
      else{
        const pane=hits[0]?.object
        assert.ok(pane instanceof Mesh&&pane.material.transparent&&pane.material.opacity<1)
      }
    }
  }finally{view.dispose()}
})

test('B reaches both underpass approaches below the intact road without a street handoff',{skip:!city},()=>{
  const ground=groundForMall()
  const tile=readTile('-54_-1')
  ground.tiles.set(tile.key,tile)
  const room=westHall([{...station,entrances:[]}],'light',ground)
  const {contact}=room.walk
  try{
    const road=ground.surface(-10217.33,-133.84)
    assert.equal(road.kind,'asphalt')
    assert.ok(road.y>4&&!road.blocked)
    room.group.updateMatrixWorld()
    const ray=new Raycaster()
    for(const [u,v] of [[-14,13],[-23.7,14.05],[-60.56,17.62],[-65.64,15.64],
      [-69.17,6.45],[-74.37,-7.65],[-80.41,-26.61],[-72.7,23.25]]){
      const eye=new Vector3(...world([u,v],-2.45+1.6))
      for(const y of [-1,1]){
        ray.set(eye,new Vector3(0,y,0))
        const hit=ray.intersectObject(room.group,true)[0]
        assert.ok(hit&&Math.abs(hit.distance-(y<0?1.6:u===-60.56?1.05:2.2))<.2,JSON.stringify({u,v,y}))
      }
    }
    const hallPath=[[-4,9],[-14,13],[-23.7,14.05],[-60.56,17.62],[-65.64,15.64]]
    for(const hz of [15,60])for(const branch of [[[-69.17,6.45],[-74.37,-7.65],[-80.41,-26.61]],
      [[-67.84,20.18],[-72.7,23.25]]]){
      const path=[...hallPath,...branch]
      let p=world([-4,9],-2.45)
      for(const [u,v] of [...path.slice(1),...path.toReversed().slice(1)]){
        const [x,,z]=world([u,v],-2.45),[a,,b]=p,n=Math.ceil(Math.hypot(x-a,z-b)*hz/2)
        for(let i=1;i<=n;i++){
          const next=stationStep(contact,{x:p[0],y:p[1],z:p[2],bearing:0,pitch:0},a+(x-a)*i/n,b+(z-b)*i/n)
          assert.ok(next,JSON.stringify({p,u,v}))
          assert.equal(next[1],-2.45)
          assert.equal(room.crossing(p,{x:next[0],y:next[1],z:next[2]},false),undefined)
          p=next
        }
      }
    }
    for(const [u,v] of [[-83,-35],[-78,27],[-60.56,15.9],[-60.56,19.5],[-71.5,6]]){
      const p=world([u,v],-2.45)
      assert.equal(contact.floor(p,p[0],p[2]),undefined)
    }
  }finally{room.dispose()}
})

const inner=process.env.METRO_WEST_FILE,outer=process.env.METRO_KIVENLAHTI_FILE
test('both scheduled M1 sides allow alighting and physical reboarding at Niittykumpu',{skip:!inner},async t=>{
  const trunk=await archivedTrunk()
  const bytes=(path:string)=>Uint8Array.from(readFileSync(path)).buffer
  const data={...trunk,...await westernTracks(trunk,bytes(inner!),outer?bytes(outer):undefined)}
  const room=westHall(data.stations,'light',new Ground({cells:[]},{bridges:[],platforms:[]}))
  t.after(()=>room.dispose())
  const stop=data.stations.find(s=>s.id===room.station)!
  const island=platformModels([stop],'light',false,data.stations,new Map([[room.station,room.openings]]))
  t.after(()=>island.dispose())
  const service=metroService(data)
  for(const route of service.routes)for(const hz of [15,60]){
    const j=new MetroJourney(service,island.obstacles,undefined,new Map([[room.station,room.walk]]))
    const index=route.stations.findIndex(s=>s.id===room.station)
    j.start({mode:'ride',direction:route.id,index,time:21*3600+45*60,line:'M1'})
    assert.ok(j.alight())
    for(let i=0;i<5*hz&&!j.walking;i++)j.advance(1/hz,{})
    assert.ok(j.walking)
    assert.equal(j.station.id,'2000105')
    assert.equal(j.person.y,-25)
    assert.ok(j.canBoard()&&j.board())
    for(let i=0;i<5*hz&&j.crossing;i++)j.advance(1/hz,{})
    assert.ok(j.rider&&!j.crossing)
  }
})

test('B covers retain the three packed obstacles and leave the road clear',{skip:!city},async()=>{
  const ground=groundForMall()
  for(const key of ['-54_-1','-54_-2']){
    const tile=await fitNiittykumpuTile(readTile(key))
    ground.tiles.set(key,tile)
  }
  const owner=ground.tiles.get('-54_-1')!
  for(const id of underpassShells)assert.ok(owner.buildings.some(b=>b.id===id))
  for(const quality of ['light','high'] as const){
    const group=new Group(),dispose=createUnderpassCovers(group,quality)
    try{
      group.updateMatrixWorld()
      // A low skirt used to project through the passage ceiling at both shutters.
      assert.ok(new Box3().setFromObject(group).min.y>hall+roof)
      for(const [x,z,blocked] of [[-10221.5,-202,true],[-10220.5,-185,true],[-10210.65,-159,true],
        [-10227.8,-101,true],[-10217.33,-133.84,false]] as const){
        const surface=ground.surface(x,z)!
        assert.equal(surface.blocked,blocked)
        const ray=new Raycaster(new Vector3(x,12,z),new Vector3(0,-1,0),0,12-surface.y)
        assert.equal(ray.intersectObject(group,true).length>0,blocked)
      }
    }finally{dispose()}
  }
})
