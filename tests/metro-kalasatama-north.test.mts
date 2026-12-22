import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Raycaster,Vector3} from 'three'
import {MetroJourney} from '../web/travel/metro/journey.js'
import type {MetroService} from '../web/travel/metro/service.js'
import {platformFor,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {createKalasatamaStreetA,kalaLocal,kalaWorld,kalaADoors,kalaPhysicalDeck,kalaNorthFlight as N,
  kalaSouthFlight as S,kalaGround as G,kalaMiddle as M,kalaSouthDeck as T} from '../web/stations/metro/kalasatama/street-a.js'

const south:Point[]=[[1670.08607,T,-1963.98425],[1791.96661,T,-1936.23299],[1793.06556,T,-1941.05946],[1671.18502,T,-1968.81072]]
const north:Point[]=[[1672.78571,T,-1975.84079],[1794.66626,T,-1948.08953],[1795.75855,T,-1952.88675],[1673.878,T,-1980.63801]]
const station:Station={id:'1000107',fi:'Kalasatama',sv:'Fiskehamnen',platform:south,platforms:[south,north],entrances:[]}
const P=(u:number,y:number,v:number)=>kalaWorld([u,y,v])
const Q=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:0,pitch:.08})
const low=(G+M)/2,high=(M+T)/2
const hall=P(-24.5,G,-17.21)
const nb=[P(-24.49,G,-19.76),P(-24.43,G,-21.51),N(0,0),N(0,.48),N(0,1),
  P(-29.85,low,-21.54),P(-29.85,low,-23.135),N(1,0),N(1,.47),N(1,1),
  P(-24.36,M,-23.135),P(-24.36,M,-21.535),N(2,0),N(2,.52),N(2,1),
  P(-29.85,high,-21.535),P(-29.85,high,-23.135),N(3,0),N(3,.48),N(3,1),
  P(-24.46,T,-23.135),P(-24.46,T,-22.25),P(-24.46,T,-20.31),P(-18.66,T,-20.31)]
const sb=[P(-24.38,G,-2.91),S(0,0),S(0,.44),S(0,1),P(-30.12,low,-2.88),P(-30.12,low,-4.67),
  S(1,0),S(1,.52),S(1,1),P(-24.26,M,-4.66),P(-24.26,M,-2.87),S(2,0),S(2,.5),S(2,1),
  P(-30.12,high,-2.87),P(-30.12,high,-4.67),S(3,0),S(3,.46),S(3,1),
  P(-24.26,T,-4.66),P(-24.26,T,-6.0),P(-24.48,T,-7.86),P(-18.49,T,-7.90)]
const door=(i:0|1,o:number)=>{const [u,y,v]=kalaLocal(kalaADoors[i].point);return P(u+o,y,v)}
const lobby=(i:0|1)=>{const [,,v]=kalaLocal(kalaADoors[i].point);return [door(i,-.7),P(-24.49,G,v),hall]}
function mock():MetroService{
  const routes=([0,1] as const).map(dir=>{
    const s=platformFor(station,dir),[x,y,z]=s.platform[0]
    return {stations:[s],stops:[{s:0,side:'right',station:s.id}],runs:[],
      pose:()=>({x,y,z,tx:1,tz:0}),next:()=>undefined,at:()=>[],limit:()=>22,speedCeiling:()=>22}
  })
  return {routes,corridors:[routes],forLine:()=>routes,junction:new Map(),stations:[station]} as unknown as MetroService
}

for(const quality of ['light','high'] as const)for(const hz of [15,60])for(const withLift of [false,true])
  test(`both physical banks and switch of the real service direction only at each deck (${quality} ${hz} Hz, lift ${withLift})`,()=>{
    const {doors:[a]}=createKalasatamaStreetA(quality,station,withLift),scene=createKalasatama(quality,true)
    const service=mock()
    const j=new MetroJourney(service,scene.obstacles,undefined,new Map([[station.id,{
      contact:a.contact,contains:a.contains,platformDeckAt:kalaPhysicalDeck,blocksNativePlatformAt:a.blocksNativePlatformAt,
    }]]))
    const reversed=(x:Point[])=>x.slice(0,-1).reverse()
    try{for(const [i,first,other] of [[0,nb,sb],[1,sb,nb]] as const){
      j.start({mode:'walk',direction:0,index:0,time:43200})
      const p=Q(door(i,.68));j.person=p
      const otheri=i===0?1:0
      const targets=[
        ...lobby(i),...first,...reversed(first),hall,...other,...reversed(other),...lobby(otheri).slice().reverse(),door(otheri,.67),
      ]
      const changes:Point[]=[],directions:number[]=[]
      const stride=2.25/hz
      for(const end of targets){
        let t=0
        for(;t<20*hz;t++){
          const d=Math.hypot(p.x-end[0],p.z-end[2])
          if(d<.094&&Math.abs(p.y-end[1])<.096)break
          const prior=j.direction,pitch=p.pitch,bearing=p.bearing,y=p.y
          const step=Math.min(stride,d),dx=(end[0]-p.x)*step/d,dz=(end[2]-p.z)*step/d
          if(!j.move(p,dx,dz))j.move(p,dx,0)||j.move(p,0,dz)
          assert.equal(p.pitch,pitch);assert.equal(p.bearing,bearing)
          assert(Math.abs(y-p.y)<.181,JSON.stringify({rise:p.y-y,at:kalaLocal([p.x,p.y,p.z])}))
          assert.equal(j.person,p,'the physical deck must not replace the avatar')
          if(prior!==j.direction){changes.push([p.x,p.y,p.z]);directions.push(j.direction)}
        }
        assert(t<20*hz,JSON.stringify({quality,hz,i,at:kalaLocal([p.x,p.y,p.z]),goal:kalaLocal(end),direction:j.direction}))
      }
      assert.deepEqual(directions,i===0?[1,0]:[1])
      assert.deepEqual(changes.map(kalaPhysicalDeck),directions)
      assert(!j.wait())
    }}finally{a.dispose();scene.dispose()}
  })

test('a measured south-stair approach clears the toe before turning across the ground hall',()=>{
  const start=[1718.0310090449216,3.8639960567295133,-1950.396403163423] as Point
  const toe=P(-24.38,G,-2.91),transfer=P(-24.42,G,-17.21),other=P(-24.47,G,-18.75)
  for(const quality of ['light','high'] as const){
    const {doors:[a]}=createKalasatamaStreetA(quality,station)
    try{
      for(const hz of [15,60]){
        const walk=(targets:Point[])=>{
          const p=Q(start),stride=2.25/hz
          for(const end of targets){
            for(let tick=0;;tick++){
              assert(tick<12*hz,'unsettled walking fixture')
              const d=Math.hypot(p.x-end[0],p.z-end[2])
              if(d<.021){assert(Math.abs(p.y-end[1])<.02);break}
              const step=Math.min(stride,d)
              const q=stationStep(a.contact,p,p.x+(end[0]-p.x)*step/d,p.z+(end[2]-p.z)*step/d)
              if(!q)return false
              ;[p.x,p.y,p.z]=q
            }
          }
          return true
        }
        assert.equal(walk([transfer]),false,'a diagonal across the real lowest stair guard is not a route')
        assert.equal(walk([toe,transfer,other]),true,'all that was missing in the browser path was the stair toe')
      }
    }finally{a.dispose()}
  }
})

test('both native stair mouths are physically unobstructed; their old upper crossover remains sealed',()=>{
  const r=createRedi(true,new Set(['kalasatama-street'])),c=createKalasatama('high',true),{doors:[a]}=createKalasatamaStreetA('high',station)
  const roots:Group[]=[r.group,c.group,a.group]
  for(const group of roots)group.updateMatrixWorld(true)
  function ray(x:Point,y:Point,above:number,transparency:boolean){
    const from=new Vector3(x[0],x[1]+above,x[2]),to=new Vector3(y[0],y[1]+above,y[2])
    return new Raycaster(from,to.clone().sub(from).normalize(),.011,from.distanceTo(to)-.011)
      .intersectObjects(roots,true).filter(hit=>hit.object instanceof Mesh&&
        (transparency||!Array.isArray(hit.object.material)&&!hit.object.material.transparent))
  }
  try{
    const pairs:[string,Point,Point][]=[
      ['ground corridor north',P(-24.38,G,-18.82),P(-24.38,G,-21.45)],
      ['top north threshold',P(-24.46,T,-23.135),P(-24.46,T,-20.31)],
      ['top north legacy aisle',P(-24.46,T,-20.31),P(-18.66,T,-20.31)],
    ]
    for(let i=0;i<4;i++)pairs.push(['north flight '+i,N(i,.09),N(i,.96)])
    for(const [label,x,y] of pairs)for(const height of [.27,1.56]){
      const walls=ray(x,y,height,true)
      assert.equal(walls.length,0,JSON.stringify({label,height,hits:walls.slice(0,6).map(h=>[h.object.parent?.name,h.object.name,kalaLocal(h.point.toArray())])}))
    }
    const p=Q(P(-24.26,M,-21.52)),old=P(-24.26,M,-19.0)
    assert.equal(stationStep(a.contact,p,old[0],old[2]),undefined)
    assert(ray(P(-24.26,M,-21.52),old,1.54,false).length>0)
    assert(!a.contains(P(-34.764,G,-19.591))) // outside B
    assert(!a.contains(P(-23.685,T,-23.389))) // no north lift
    assert(a.blocksNativePlatformAt?.(P(-27.5,T,-21.40))) // no walking over the new stairwell
    assert.equal(kalaPhysicalDeck(P(-24.45,T,-14.1)),undefined) // no track crossover
  }finally{r.dispose();c.dispose();a.dispose()}
})

test('a fresh north-walk save restores on its same stair, never without the mapped fixture',()=>{
  const {doors:[a]}=createKalasatamaStreetA('light',station)
  const service=mock(),contact=new Map([[station.id,{contact:a.contact,contains:a.contains,
    platformDeckAt:kalaPhysicalDeck,blocksNativePlatformAt:a.blocksNativePlatformAt}]])
  const j=new MetroJourney(service,[],undefined,contact)
  try{
    j.start({mode:'walk',direction:1,index:0,time:43200})
    j.person=Q(N(2,.53))
    j.person.bearing=2.67;j.person.pitch=.311
    const save=j.save()
    assert(save);assert.equal(save.mappedCentral,'kalasatama-hall-a-both-2')
    const restored=new MetroJourney(service,[],undefined,contact)
    assert(restored.restore(save));assert.deepEqual(restored.person,j.person);assert.equal(restored.direction,1)
    assert(!new MetroJourney(service,[]).restore(save))
  }finally{a.dispose()}
})

test('opening the north stair sleeve leaves both native railway meshes unchanged',()=>{
  const old=createRedi(true),current=createRedi(true,new Set(['kalasatama-street']))
  const railVertices=(g:Group)=>{
    const mesh=g.getObjectByName('Junatie ja Kalasataman metroasema')
    assert(mesh instanceof Mesh)
    const pos=mesh.geometry.getAttribute('position'),rail:string[]=[]
    for(let i=0;i<pos.count;i++){
      const [u,y,v]=[pos.getX(i),pos.getY(i),pos.getZ(i)]
      if(y>12.04&&y<12.36&&v> -17.52&&v< -10.53)rail.push([u,y,v].join(','))
    }
    assert(rail.length>500)
    return rail
  }
  try{assert.deepEqual(railVertices(current.group),railVertices(old.group))}
  finally{current.dispose();old.dispose()}
})
