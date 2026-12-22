import assert from 'node:assert/strict'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {MetroJourney} from '../web/travel/metro/journey.js'
import type {MetroService} from '../web/travel/metro/service.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {platformFor,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {createKalasatamaStreetA,kalaADoors,kalaPhysicalDeck,kalaLocal,kalaWorld,
  kalaGround as G,kalaMiddle as M,kalaSouthDeck as T} from '../web/stations/metro/kalasatama/street-a.js'
import {kalaNorthLift as liftSite,kalaSouthLift} from '../web/stations/metro/kalasatama/north-lift.js'

const south:Point[]=[[1670.08607,T,-1963.98425],[1791.96661,T,-1936.23299],[1793.06556,T,-1941.05946],[1671.18502,T,-1968.81072]]
const north:Point[]=[[1672.78571,T,-1975.84079],[1794.66626,T,-1948.08953],[1795.75855,T,-1952.88675],[1673.878,T,-1980.63801]]
const station:Station={id:'1000107',fi:'Kalasatama',sv:'Fiskehamnen',platform:south,platforms:[south,north],entrances:[]}
const P=(u:number,y:number,v:number):Point=>kalaWorld([u,y,v])
const point=({x,y,z}:WalkPose):Point=>[x,y,z]
const pose=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:.63,pitch:.071})
const {v,door,u}=liftSite
const call=(y:number)=>P(-24.86,y,v)
const inside=(y:number)=>P(u,y,v)

function service(){
  const routes=([0,1] as const).map(dir=>{
    const s=platformFor(station,dir),[x,y,z]=s.platform[0]
    return {stations:[s],stops:[{s:0,side:'right',station:s.id}],runs:[],
      pose:()=>({x,y,z,tx:1,tz:0}),next:()=>undefined,at:()=>[],limit:()=>22,speedCeiling:()=>22}
  })
  return {routes,corridors:[routes],forLine:()=>routes,junction:new Map(),stations:[station]} as unknown as MetroService
}

test('north lift carries the same walker each way, keeps the legacy stair and never stops at the sealed mezzanine',()=>{
  const {doors:[a,b],lift}=createKalasatamaStreetA('high',station,true)
  assert(lift)
  const contact=a.contact,s=service(),h=[1/60,.059,.027,1/87,.028,.013]
  const mapped=new Map([[station.id,{contact,contains:a.contains,platformDeckAt:kalaPhysicalDeck,blocksNativePlatformAt:a.blocksNativePlatformAt}]])
  const j=new MetroJourney(s,[],undefined,mapped)
  j.start({mode:'walk',direction:0,index:0,time:43200})
  const [x,y,z]=kalaLocal(kalaADoors[0].point)
  const p=pose(P(x-.65,G,z));j.person=p
  try{
    function walk(points:Point[]){
      for(const q of points){
        let n=0
        for(;n<820;n++){
          const dx=q[0]-p.x,dz=q[2]-p.z,r=Math.hypot(dx,dz)
          if(r<.075&&Math.abs(p.y-q[1])<.06)break
          const d=Math.min(r,.033)
          j.move(p,dx*d/r,dz*d/r)
        }
        assert(n<820,JSON.stringify({pos:kalaLocal(point(p)),q:kalaLocal(q),state:lift!.snapshot()}))
      }
    }
    const branch=[P(-24.46,G,z),P(-24.45,G,-20.43),P(-24.60,G,-22.19),P(-24.79,G,v),call(G)]
    walk(branch)
    assert.equal(a.group,b.group)
    const start={...p}
    assert.equal(contact.interaction?.(point(p))?.label,'Call lift')
    assert(contact.interaction?.(point(p),true)?.handled)
    const cabin=inside(G)
    // Before the car arrives the closed gap does not get usable footing.
    assert(!stationStep(contact,p,cabin[0],cabin[2]))
    assert(!contact.interaction?.(P(door-.52,M,v),true))
    for(let i=0;i<375;i++)j.advance(.03,{})
    assert.deepEqual(p,start)
    assert.equal(lift.snapshot().level,1)
    walk([P(door-.075,G,v),P(door+.42,G,v),cabin])
    assert.equal(contact.canSave?.(point(p)),false)
    assert.equal(j.save(),null)
    assert.equal(contact.interaction?.(point(p))?.label,'Ride lift')
    assert(contact.interaction?.(point(p),true)?.handled)
    function ride(to:0|1){
      const before={...p},fixed=j.direction
      let total=0
      for(let i=0;i<850;i++){
        const dt=h[i%h.length],old=p.y
        j.advance(dt,{})
        total+=dt
        const state=lift!.snapshot()
        assert.equal(p.y,state.y)
        assert(Math.abs(p.y-old)<1.70*dt+1e-8)
        assert.deepEqual([p.x,p.z,p.bearing,p.pitch],[before.x,before.z,before.bearing,before.pitch])
        assert.equal(j.person,p)
        assert.equal(j.direction,fixed)
        assert(state.doors[0]===0||state.doors[1]===0)
        assert(!j.save())
        if(state.phase==='travelling'){
          assert(state.doors.every(x=>x===0))
          assert(!contact.interaction?.(point(p),true)?.handled)
          const step=P(door-.052,p.y,v);assert(!stationStep(contact,p,step[0],step[2]))
        }
        if(state.phase==='ready'&&state.level===to)break
      }
      assert(total>=10.41&&total<10.50,Math.round(total*1000).toString())
      assert.equal(p.y,to===0?T:G)
    }
    ride(0)
    const rear=P(liftSite.back+.044,T,v)
    assert(!stationStep(contact,p,rear[0],rear[2]),'a ready car cannot open its back')
    const lobby=[P(door-.15,T,v),call(T),P(-24.55,T,-23.12),P(-24.55,T,-20.34),P(-18.66,T,-20.34)]
    walk(lobby)
    assert.equal(j.direction,1)
    walk(lobby.slice(0,-1).reverse())
    assert(contact.canSave?.(point(p)))
    const save=j.save();assert(save?.mappedCentral)
    const resume=new MetroJourney(s,[],undefined,mapped)
    assert(resume.restore(save));assert.deepEqual(resume.person,p)
    walk([inside(T)])
    assert(contact.interaction?.(point(p),true)?.handled)
    ride(1)
    walk([P(door-.09,G,v),...branch.slice().reverse(), P(x-.65,G,z)])
    assert(!contact.interaction?.(P(-23.2,G,-2.7),true),'cannot claim the south lift')
    assert(!a.contains(P(-34.764,G,-19.591)),'unverified B stays closed')
    assert(!a.contains(P(-24.18,M,-20.0)),'the permanently closed elevated bridge stays closed')
  }finally{a.dispose()}
})

test('each north landing physically meets its car, native north deck and stair remain clear; closed landings block',()=>{
  const r=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift'])),c=createKalasatama('high',true),{doors:[a],lift}=createKalasatamaStreetA('high',station,true)
  assert(lift)
  const roots=[r.group,c.group,a.group]
  for(const g of roots)g.updateMatrixWorld(true)
  function ray(x:Point,y:Point,h:number){
    const from=new Vector3(x[0],x[1]+h,x[2]),to=new Vector3(y[0],y[1]+h,y[2])
    return new Raycaster(from,to.clone().sub(from).normalize(),.006,from.distanceTo(to)-.006).intersectObjects(roots,true)
      .filter(v=>v.object.visible&&v.object.parent?.visible!==false)
  }
  try{
    for(const h of [.32,1.62]){
      assert(ray(call(G),inside(G),h).length>0)
      const paths:readonly [string,Point,Point][]=[
        ['north high door',call(T),inside(T)],
        ['north high exit turn',call(T),P(-24.47,T,-21.03)],
        ['north high to native deck',P(-24.53,T,-22.1),P(-24.53,T,-20.23)],
        ['ground approach',P(-24.5,G,-20.95),call(G)],
      ]
      for(const [name,a,b] of paths){
        const hits=ray(a,b,h)
        assert.equal(hits.length,0,JSON.stringify({name,h,hits:hits.slice(0,7).map(x=>[x.object.parent?.name,x.object.name,kalaLocal(x.point.toArray())])}))
      }
    }
    assert(a.contact.interaction?.(call(G),true)?.handled)
    for(let i=0;i<700;i++)a.contact.advanceSupport?.(call(G),.016)
    a.update()
    for(const h of [.32,1.62]){
      const hits=ray(call(G),inside(G),h)
      assert.equal(hits.length,0,JSON.stringify({name:'ground door open',h,hits:hits.map(x=>[x.object.parent?.name,x.object.name,kalaLocal(x.point.toArray())])}))
      assert(ray(call(T),inside(T),h).length>0)
    }
  }finally{a.dispose();r.dispose();c.dispose()}
})

test('legacy REDI brick stays outside the glazed cabin at all heights while preserving the exterior and native rails',()=>{
  const baseline=createRedi(true,new Set(['kalasatama-street'])),liftFit=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift']))
  const stock=createRedi(true,new Set(['kalasatama-north-lift'])),off=createRedi(true)
  function hits(r:ReturnType<typeof createRedi>,a:Point,b:Point){
    r.group.updateMatrixWorld(true)
    const p=new Vector3(...a),q=new Vector3(...b)
    return new Raycaster(p,q.clone().sub(p).normalize(),.004,p.distanceTo(q)-.004)
      .intersectObject(r.group,true)
  }
  const east=(h:number)=>[P(door+.10,h,v),P(liftSite.back+.002,h,v)] as const
  const north=(h:number)=>[P(u,h,v+.18),P(u,h,v-liftSite.side-.002)] as const
  try{
    // These two faces are the exact rust wall seen from the old glass car,
    // not its intended rear wall or a renderer depth/teleport symptom.
    assert(hits(baseline,...east(G+1.67)).some(h=>h.object.name==='Metroasema – laiturit'))
    assert(hits(baseline,...north(G+1.67)).some(h=>h.object.name==='Metroasema – laiturit'))
    for(let h=G+.255;h<T+2.20;h+=.263){
      for(const paths of [east(h),north(h)]){
        const visible=hits(liftFit,...paths)
        assert.equal(visible.length,0,JSON.stringify({height:h,crossed:visible.map(x=>[x.object.name,kalaLocal(x.point.toArray())])}))
      }
    }
    for(const du of [-.46,0,.46])for(const dv of [-.4,0,.4]){
      const across=hits(liftFit,P(u+du,G+.15,v+dv),P(u+du,T+2.1,v+dv))
      assert.equal(across.length,0,JSON.stringify({shaft:[du,dv],crossed:across.map(x=>[x.object.name,kalaLocal(x.point.toArray())])}))
    }
    const outside=[P(-19.8,G+1.65,v),P(-22.3,G+1.65,v)] as const
    const surfaces=(r:ReturnType<typeof createRedi>)=>hits(r,...outside)
      .map(h=>[h.object.name,...h.point.toArray().map(v=>Number(v.toFixed(5)))])
    assert.deepEqual(surfaces(baseline),surfaces(liftFit))
    assert.deepEqual(surfaces(stock),surfaces(off))
    const rail=(r:ReturnType<typeof createRedi>)=>r.group.getObjectByName('Junatie ja Kalasataman metroasema') as import('three').Mesh
    assert.deepEqual(rail(baseline).geometry.getAttribute('position').array,rail(liftFit).geometry.getAttribute('position').array)
    assert.deepEqual(rail(baseline).geometry.index?.array,rail(liftFit).geometry.index?.array)
  }finally{baseline.dispose();liftFit.dispose();stock.dispose();off.dispose()}
})

test('south lift makes the actual H0027 ground-level round trip; north and stairs stay distinct',()=>{
  const {doors:[a,b],lift,southLift}=createKalasatamaStreetA('high',station,true,true)
  assert(lift&&southLift)
  const contact=b.contact,s=service()
  const mapped=new Map([[station.id,{contact,contains:b.contains,platformDeckAt:kalaPhysicalDeck,blocksNativePlatformAt:b.blocksNativePlatformAt}]])
  const j=new MetroJourney(s,[],undefined,mapped)
  j.start({mode:'walk',direction:1,index:0,time:43200})
  const [x,,z]=kalaLocal(kalaADoors[1].point),site=kalaSouthLift
  const p=pose(P(x-.68,G,z));j.person=p
  const call=(y:number)=>P(site.door-.69,y,site.v),inside=(y:number)=>P(site.u,y,site.v)
  const dt=[1/61,.054,.021,1/87,.031,.013]
  function walk(points:Point[]){
    for(const q of points){
      let n=0
      for(;n<820;n++){
        const dx=q[0]-p.x,dz=q[2]-p.z,r=Math.hypot(dx,dz)
        if(r<.055&&Math.abs(p.y-q[1])<.055)break
        const d=Math.min(r,.031)
        j.move(p,dx*d/r,dz*d/r)
      }
      assert(n<820,JSON.stringify({pos:kalaLocal(point(p)),q:kalaLocal(q),car:southLift!.snapshot()}))
    }
  }
  function waitAt(level:0|1,carried:boolean){
    const from={...p},direction=j.direction
    let time=0
    for(let i=0;i<850;i++){
      const sample=dt[i%dt.length],y=p.y
      j.advance(sample,{})
      time+=sample
      const state=southLift!.snapshot()
      assert(p===j.person)
      assert.deepEqual([p.x,p.z,p.bearing,p.pitch],[from.x,from.z,from.bearing,from.pitch])
      assert.equal(j.direction,direction)
      assert(Math.abs(p.y-y)<1.70*sample+1e-8)
      assert.equal(p.y,carried?state.y:from.y)
      assert(state.doors[0]===0||state.doors[1]===0)
      if(carried)assert.equal(j.save(),null)
      if(state.phase==='travelling'){
        assert(state.doors.every(x=>x===0))
        const next=P(site.door-.041,p.y,site.v)
        if(carried)assert(!stationStep(contact,p,next[0],next[2]))
      }
      if(state.phase==='ready'&&state.level===level){
        assert(time>10.38&&time<10.55,time.toString());return
      }
    }
    assert.fail('south car did not settle on expected landing')
  }
  const route=[P(-24.4,G,z),P(-24.4,G,-4.06),P(-24.35,G,site.v),call(G)]
  try{
    assert(a.group===b.group)
    walk(route)
    assert.equal(contact.interaction?.(point(p))?.label,'Call lift')
    assert(contact.interaction?.(point(p),true)?.handled)
    const doorClosed=inside(G)
    assert(!stationStep(contact,p,doorClosed[0],doorClosed[2]))
    assert(!contact.interaction?.(P(site.door-.5,M,site.v),true))
    waitAt(1,false)
    assert.equal(lift.snapshot().level,0,'calling south does not move north')
    walk([P(site.door-.081,G,site.v),inside(G)])
    assert.equal(contact.interaction?.(point(p))?.label,'Ride lift')
    assert(contact.interaction?.(point(p),true)?.handled)
    waitAt(0,true)
    const lobby=[P(site.door-.081,T,site.v),call(T),P(-24.54,T,site.v),P(-24.45,T,-3.48),P(-24.45,T,-5.91),P(-24.45,T,-7.12)]
    walk(lobby)
    assert.equal(kalaPhysicalDeck(point(p)),0)
    assert.equal(j.direction,0)
    assert.equal(j.person,p)
    assert.deepEqual(j.save()?.person,p)
    assert.equal(j.save()?.direction,0)
    walk(lobby.slice(0,-1).reverse())
    const saved=j.save();assert(saved?.mappedCentral)
    const resume=new MetroJourney(s,[],undefined,mapped)
    assert(resume.restore(saved));assert.deepEqual(resume.person,p)
    const noSouth=createKalasatamaStreetA('high',station,true)
    try{
      const [d]=noSouth.doors
      const old=new MetroJourney(s,[],undefined,new Map([[station.id,d]]))
      assert(!old.restore(saved),'unmounted upper lobby cannot resume into empty space')
    }finally{noSouth.doors[0].dispose()}
    walk([inside(T)])
    assert(contact.interaction?.(point(p),true)?.handled)
    waitAt(1,true)
    walk([P(site.door-.09,G,site.v),...route.slice().reverse(),P(x-.68,G,z)])
    assert.equal(lift.snapshot().level,0)
    assert(!b.contains(P(-24.18,M,-20.0)))
    assert(!b.contains(P(-34.764,G,-19.591)))
  }finally{b.dispose()}
})

test('ordinary south boarding ray checks the actual retained REDI and raised platform, not the invisible floor alone',()=>{
  const r=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift','kalasatama-south-lift'])),c=createKalasatama('high',true)
  const {doors:[a],southLift}=createKalasatamaStreetA('high',station,true,true)
  assert(southLift)
  for(const g of [r.group,c.group,a.group])g.updateMatrixWorld(true)
  function ray(from:Point,to:Point,h:number){
    const p=new Vector3(from[0],from[1]+h,from[2]),q=new Vector3(to[0],to[1]+h,to[2])
    return new Raycaster(p,q.clone().sub(p).normalize(),.006,p.distanceTo(q)-.006)
      .intersectObjects([r.group,c.group,a.group],true).filter(hit=>hit.object.visible&&hit.object.parent?.visible!==false)
  }
  const site=kalaSouthLift
  const call=(y:number)=>P(site.door-.69,y,site.v),inside=(y:number)=>P(site.u,y,site.v)
  try{
    const failures:unknown[]=[]
    for(const h of [.31,1.66]){
      assert(ray(call(G),inside(G),h).some(x=>x.object.parent?.name.includes('sliding glass leaf')))
      for(const [name,from,to] of [
        ['upper door',call(T),inside(T)],
        ['upper inner wing',call(T),P(-24.54,T,site.v)],
        ['upper turn',P(-24.45,T,site.v),P(-24.45,T,-5.91)],
        ['upper native deck seam',P(-24.45,T,-5.91),P(-24.45,T,-7.12)],
        ['ground approach',P(-24.35,G,-4.04),P(-24.35,G,site.v)],
      ] as const){
        const hits=ray(from,to,h)
        if(hits.length)failures.push({name,h,hits:hits.slice(0,7).map(x=>[x.object.parent?.name,x.object.name,kalaLocal(x.point.toArray())])})
      }
    }
    // Check the real rendered cabin envelope along its full travel, including
    // the authored street hall and stair landings (not only native REDI).
    for(const du of [-.54,-.27,0,.27,.54])for(const dv of [-.54,-.27,0,.27,.54]){
      const [x,,z]=P(site.u+du,G,site.v+dv)
      const hits=new Raycaster(new Vector3(x,G+.13,z),new Vector3(0,1,0),.005,T+2.10-G-.13)
        .intersectObjects([r.group,c.group,a.group],true).filter(h=>{
          for(let g=h.object.parent;g;g=g.parent)if(g===southLift.group)return false
          return true
        })
      if(hits.length)failures.push({name:'shaft clearance',du,dv,hits:hits.map(x=>[x.object.parent?.name,x.object.name,kalaLocal(x.point.toArray())])})
    }
    assert.equal(failures.length,0,JSON.stringify(failures))
  }finally{a.dispose();r.dispose();c.dispose()}
})

test('south lift fits one new opening without changing either actual rail mesh or the existing north lift',()=>{
  const plain=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift'])),newFit=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift','kalasatama-south-lift']))
  const stockFlag=createRedi(true,new Set(['kalasatama-north-lift','kalasatama-south-lift'])),stock=createRedi(true)
  const raised=(d:ReturnType<typeof createRedi>)=>{
    const m=d.group.getObjectByName('Junatie ja Kalasataman metroasema') as import('three').Mesh
    const g=m.geometry,p=g.getAttribute('position'),c=g.getAttribute('color')
    const rail=g.groups[1]
    assert.equal(rail.materialIndex,1)
    const index=g.index
    assert(index)
    const firstRail=Array.from({length:rail.count},(_,i)=>rail.start+i).find(i=>p.getY(index.getX(i))>12.05)
    assert(firstRail!==undefined&&firstRail<rail.start+rail.count-1800)
    return JSON.stringify(Array.from({length:rail.start+rail.count-firstRail},(_,i)=>{
      const k=index.getX(firstRail+i)
      return [p.getX(k),p.getY(k),p.getZ(k),c.getX(k),c.getY(k),c.getZ(k)]
    }))
  }
  const trace=(d:ReturnType<typeof createRedi>,a:Point,b:Point)=>{
    d.group.updateMatrixWorld(true)
    const p=new Vector3(...a),q=new Vector3(...b)
    return new Raycaster(p,q.clone().sub(p).normalize(),.004,p.distanceTo(q)-.004).intersectObject(d.group,true)
      .map(h=>[h.object.name,...h.point.toArray().map(v=>v.toFixed(5))])
  }
  try{
    assert(raised(newFit)===raised(plain),'the native rail geometry and finish must be byte-identical')
    assert(raised(stockFlag)===raised(stock),'an unmounted flag changes no native mesh')
    const through=(u:number,y:number)=>[P(u,y,-3.06),P(u,y,-5.07)] as const
    const opening=through(-24.45,T+1.67)
    assert(trace(plain,...opening).some(h=>h[0]==='Lasiseinät'))
    assert.deepEqual(trace(newFit,...opening),[])
    for(const sample of [through(-26.12,T+1.67),through(-22.75,T+1.67),through(-24.45,T+3.15),
      [P(-19.8,G+1.65,kalaSouthLift.v),P(-21.75,G+1.65,kalaSouthLift.v)],
      [P(-24.47,T+1.67,-23.12),P(-24.47,T+1.67,-20.94)]] as readonly (readonly [Point,Point])[]){
      assert.deepEqual(trace(newFit,...sample),trace(plain,...sample))
    }
    assert.deepEqual(trace(stockFlag,...opening),trace(stock,...opening))
  }finally{plain.dispose();newFit.dispose();stockFlag.dispose();stock.dispose()}
})
