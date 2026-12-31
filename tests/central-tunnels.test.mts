import './fixtures/quick-rays.mjs'
import {mockCanvas} from './station-canvas.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {centralPassage,centralBelow,centralOpening} from '../web/stations/rail/central-passage.js'
import {BED,DECK,FLOOR,LOW,flights,inCity,inYard,rampSteps,ramps,rooms,shafts,tunnelFloor,tunnelSea,wallAway,wells,within,type Spot} from '../web/stations/rail/central-tunnel-plan.js'
import {finish,fitCuts,levelFaces} from '../web/stations/rail/ground-cuts.js'
import {stationLifts} from '../web/stations/rail/station-lifts.js'
import {squareAt} from '../web/stations/rail/central-tunnel-ramps.js'
import {centralHall} from '../web/stations/rail/central-hall.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {centralUnderpass} from '../web/life/passages/central-underpass.js'
import {ways} from '../web/life/passages/index.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'

function build(){
  mockCanvas()
  const root=new Group(),outside=new StationBatch()
  return {root,outside,...finish(centralPassage(root,outside))}
}
let made:ReturnType<typeof build>|undefined
const passage=()=>made??=build()

/** Walk in a straight line as the game does: over the floor that is there, and never into what is drawn. */
function walk(path:readonly (readonly [u:number,v:number])[],from:number){
  const {surface,solid,outside}=passage(),line=path.map(([u,v])=>inCity(u,v,0))
  let [x,,z]=line[0],y=from
  for(const [i,[a,,b]] of line.entries()){
    const n=Math.ceil(Math.hypot(a-x,b-z)/.05),dx=(a-x)/n,dz=(b-z)/n
    for(let k=0;k<n;k++){
      const hit=surface(x+dx,z+dz,y)
      if(!hit||hit.blocked)return 'no floor before '+path[i]+' at '+inYard(x,z).map(n=>n.toFixed(2))+' '+y.toFixed(2)
      if(solid.stops([x,y,z],x+dx,z+dz)||outside.solid.stops([x,y,z],x+dx,z+dz))return 'something stands before '+path[i]+' at '+inYard(x,z).map(n=>n.toFixed(2))+' '+y.toFixed(2)
      x+=dx;z+=dz;y=hit.y
    }
  }
  return y
}
const under:Record<string,readonly Spot[]>={
  east:[[EAST(),-248.1],[-11,-246.9]],
  west:[[-24,-246.8],[-36,-246.2],[-46,-244.7],[-56,-242],[-64.4,-238],[-70.3,-231.5],[-74.7,-225.4],[-82,-208.6],[-87.4,-196.5]]
}
function EAST(){return 15}

test('the underpass leads from the park to every platform it serves, to Elielinaukio and to the west wing',()=>{
  const trunk=[[46,-248.8],[17,-248.2],...under.east,...under.west] as const
  assert.equal(walk(trunk,1.8),FLOOR)
  for(const {foot:[u,v],head:[p,q],id,to} of flights){
    const l=Math.hypot(p-u,q-v),du=(p-u)/l,dv=(q-v)/l,near=trunk.reduce((a,b)=>Math.hypot(b[0]-u,b[1]-v)<Math.hypot(a[0]-u,a[1]-v)?b:a)
    const aside=to==='hall'?-.9:id==='w1148057158'?-1:0
    const lead:Spot[]=to==='hall'?[[-88.6,-189.5],[-91.2,-186.6],[-91.2,-182.6],[u+aside,-182.6]]:[]
    const at=(t:number):Spot=>[u+du*t-dv*(to==='street'?aside:0)+(to==='hall'?aside:0),v+dv*t+du*(to==='street'?aside:0)]
    const end=walk([near,...lead,at(-1),at(l)],FLOOR)
    assert.ok(typeof end==='number'&&Math.abs(end-DECK)<.01,id+': '+end)
    const down=walk([at(l),at(-1)],DECK)
    assert.ok(typeof down==='number'&&Math.abs(down-FLOOR)<.01,id+' down: '+down)
  }
})
test('the tunnel for bicycles leads from one street to the other, and both tunnels meet',()=>{
  const lane:Spot[]=[[-175,-250.5],[-149,-254],[-120,-257.5],[-88,-261.5],[-58,-267],[-40,-268.4],[-24,-265.6],[0,-258.8],[15,-255.6],[46,-252.6]]
  const end=walk(lane,3.2)
  assert.ok(typeof end==='number'&&Math.abs(end-1.78)<.05,'the east end: '+end)
  const back=walk([...lane].reverse(),1.8)
  assert.ok(typeof back==='number'&&back>3,'the west end: '+back)
  assert.equal(walk([[-88,-257.5],[-85,-252],[-84.6,-247.4],[-81.6,-244],[-71,-235.7],[-74.7,-225.4]],FLOOR),FLOOR)
})
test('nobody walks through a wall of the tunnels',()=>{
  for(const [a,b] of [[[-20,-246.8],[-20,-252]],[[-78,-218],[-70,-214]],[[-120,-254],[-120,-248]],[[-40,-246],[-40,-240]]] as const)
    assert.equal(typeof walk([a,b],FLOOR),'string','through at '+a)
})
test('people have clear height everywhere, and the ceilings stay below the beds of the tracks',()=>{
  for(const room of rooms){
    const us=room.outline.map(p=>p[0]),vs=room.outline.map(p=>p[1])
    for(let u=Math.min(...us);u<=Math.max(...us);u+=.5)for(let v=Math.min(...vs);v<=Math.max(...vs);v+=.5){
      if(!within(room.outline,u,v))continue
      const clear=room.ceiling(u)-room.floor(u)
      assert.ok(clear>=2.59,room.id+' is only '+clear+' m high at '+[u,v])
      // The westernmost track lies at u -138.
      if(u>-140.4)assert.ok(room.ceiling(u)<BED,room.id+' reaches the bed at '+[u,v])
    }
  }
  const {root}=passage()
  for(const mesh of root.children)if(mesh instanceof Mesh&&/lattia|katto|seinät$|kaakelit/.test(mesh.name)&&!/luisk/.test(mesh.name)){
    const p=mesh.geometry.getAttribute('position') as BufferAttribute
    for(let i=0;i<p.count;i++){
      const [u]=inYard(p.getX(i),p.getZ(i))
      if(u>-140.4)assert.ok(p.getY(i)<=3.021,mesh.name+' at '+p.getY(i))
    }
  }
})
test('rooms join without a gap or a wall between them',()=>{
  const all=[...rooms,...ramps]
  for(const room of all)for(const [i,a] of room.outline.entries()){
    if(a[2]!=='way'&&a[2]!=='mouth')continue
    const b=room.outline[(i+1)%room.outline.length],u=(a[0]+b[0])/2,v=(a[1]+b[1])/2
    if(Math.abs(u)>48&&ramps.includes(room as typeof ramps[number])&&a[2]==='way')continue
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),nu=-(b[1]-a[1])/l*.1,nv=(b[0]-a[0])/l*.1
    for(const way of [1,-1]){
      const next=all.find(r=>within(r.outline,u+nu*way,v+nv*way))
      assert.ok(next,room.id+' opens into nothing at '+[u,v])
      assert.ok(Math.abs(next.floor(u)-room.floor(u))<.01)
    }
  }
})
test('every shaft and stair has its own opening, and stands beside the others',()=>{
  assert.equal(wells.length,flights.length+shafts.length)
  for(const [i,a] of wells.entries())for(const b of wells.slice(i+1))assert.ok(a.r<=b.l||b.r<=a.l||a.b<=b.n||b.b<=a.n,JSON.stringify([a,b]))
  for(const {at:[u,v]} of shafts){
    assert.ok(tunnelFloor(u,v-1.6),'no floor before the lift at '+u)
    assert.ok(centralOpening(u,v))
  }
})
test('the light, the pictures and the shell stay within their budget',()=>{
  const {root,triangles}=passage()
  let draws=0,drawn=0
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    draws++
    drawn+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3
    const given:unknown=o.geometry.getAttribute('given')
    if(given instanceof BufferAttribute)for(const n of given.array)assert.ok(n>=0&&n<3,o.name)
    for(const n of o.geometry.getAttribute('position').array)assert.ok(Number.isFinite(n),o.name)
  })
  console.log(`tunnels: ${Math.round(triangles)} own triangles, ${Math.round(drawn)} with the moving stair, ${draws} draws`)
  assert.ok(draws<=26,draws+' draws')
  assert.ok(drawn<110_000,drawn+' triangles')
  assert.ok(tunnelSea().includes('discard'))
})

const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const skip=!existsSync(city+'/paths.rc')&&'No local city'
test('signs name the tracks of the platform above, and platforms have holes only over stairs and lifts',{skip},()=>{
  const {yard:terminus}=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString()) as {yard:YardData}
  const tracksAt=(u:number,v:number)=>{
    const near=terminus.tracks.map(({track,points})=>{
      const i=Math.max(1,points.findIndex(p=>p[1]<=v)),[a,b]=points[i-1],[p,q]=points[i]??points[points.length-1]
      return {track,off:a+(p-a)*(v-b)/(q-b||1)-u}
    })
    const west=near.filter(t=>t.off<0).sort((a,b)=>b.off-a.off)[0],east=near.filter(t=>t.off>0).sort((a,b)=>a.off-b.off)[0]
    return [west.track,east.track].sort((a,b)=>a-b).join('–')
  }
  for(const {head:[u,v],tracks} of flights)if(tracks)assert.equal(tracksAt(u,v),tracks)
  for(const {at:[u,v],tracks} of shafts)if(tracks)assert.equal(tracksAt(u,v),tracks)
  for(const {sign,at:[x,,z]} of passage().signs){
    if(!sign.tracks||sign.arrow!=='up')continue
    const [u,v]=inYard(x,z),flight=flights.find(f=>Math.hypot(f.foot[0]-u,f.foot[1]-v)<.4)
    if(flight)assert.equal(sign.tracks,flight.tracks)
  }
  const yard=createYard(terminus,true)
  for(const [kind,,a,b,l,m,r,t] of terminus.spans){
    if(kind!=='deck')continue
    for(let v=a-.25;v>b;v-=.5){
      if(v>-180||v<-275)continue
      const f=(a-v)/(a-b),left=l+(m-l)*f,right=r+(t-r)*f
      for(let u=left+.25;u<right;u+=.5){
        // On the very rim of an opening either answer is right.
        if([-.02,.02].some(d=>centralOpening(u+d,v)!==centralOpening(u,v)||centralOpening(u,v+d)!==centralOpening(u,v)))continue
        const [x,,z]=inCity(u,v,0),hit=yard.surface(x,z,DECK)
        assert.equal(!hit||hit.y!==DECK,centralOpening(u,v)&&u>=-147,'platform at '+[u,v])
        assert.ok(!centralBelow(x,z,DECK))
      }
    }
  }
  yard.dispose()
})
test('the walls keep people a hand from the tiles',()=>{
  for(const room of rooms)for(const [u,v] of room.outline){
    const here=tunnelFloor(u,v)
    if(here)assert.ok(wallAway(here.room,u,v)>=.24)
  }
  assert.ok(LOW-FLOOR>=2.59)
})
test('people who pass through keep to the floors and stairs',()=>{
  const route=ways(centralUnderpass),ends=Object.keys(centralUnderpass.ends),{surface}=passage()
  for(const a of ends)for(const b of ends){
    if(a===b)continue
    const names=route(a,b)
    assert.ok(names.length>2,a+' to '+b)
    for(let i=1;i<names.length;i++){
      const [x,y,z]=centralUnderpass.nodes[names[i-1]],[p,q,r]=centralUnderpass.nodes[names[i]]
      // Past the head of a stair they are on the platform.
      if(Math.min(y,q)>4)continue
      for(let t=0;t<=1;t+=.02){
        const u=x+(p-x)*t,v=z+(r-z)*t,h=y+(q-y)*t,hit=surface(u,v,h)
        assert.ok(hit&&Math.abs(hit.y-h)<.3,names[i-1]+' to '+names[i]+' at '+inYard(u,v).map(n=>n.toFixed(1))+' '+h.toFixed(2))
      }
    }
  }
})
test('steps and a lift lead from the west ramp up to the square beside platform 19',()=>{
  const {u,foot,head}=rampSteps,up=walk([[-165,-249],[u,foot-.4],[u,head+.6],[u,head+5]],ramps[1].floor(-165))
  assert.ok(typeof up==='number'&&Math.abs(up-(squareAt(u,head+5)??0))<.01,'up: '+up)
  const down=walk([[u,head+5],[u,head+.6],[u,foot-.4],[-165,-249]],squareAt(u,head+5)??0)
  assert.ok(typeof down==='number'&&Math.abs(down-ramps[1].floor(-165))<.05,'down: '+down)
  const {at:[a,b],levels}=shafts.find(s=>s.levels)!
  assert.ok(Math.abs(tunnelFloor(a,b-1.65)!.y-levels![1])<.05)
  assert.ok(Math.abs(squareAt(a,b+1.6)!-levels![0])<.05)
  assert.equal(squareAt(a,b),undefined)
})
test('nothing solid, neither ground nor building nor lift, stands over a step or a tread',()=>{
  const {root,cuts,lifts}=passage(),all=new Group(),hall=centralHall(all,new MeshBasicMaterial(),[],{})
  try{
    const [x,,z]=inCity(-92.7,-168,DECK)
    hall.surface(x,z,DECK)
    finish(stationLifts(all,lifts))
    const flat={x:-384,z:-384,h:new Float32Array(193*193).fill(400)},faces=[finish(levelFaces(root,cuts)),finish(levelFaces(all,cuts))]
    // The lamps, doors and leaves of the hall hang higher than people.
    all.add(root,createAsema(true).group)
    all.updateMatrixWorld(true)
    const fit=finish(fitCuts(cuts,faces,flat)),cast=new Raycaster(),kept=new Map<Mesh,unknown>()
    all.traverse(o=>{if(o instanceof Mesh){kept.set(o,o.material);o.material=new MeshBasicMaterial({side:DoubleSide})}})
    for(const {id,foot:[u,v],head:[p,q],width} of flights){
      const l=Math.hypot(p-u,q-v),du=(p-u)/l,dv=(q-v)/l
      for(let t=.25;t<l;t+=.4)for(let r=-width/2+.3;r<=width/2-.29;r+=.35){
        const [a,,b]=inCity(u+du*t-dv*r,v+dv*t+du*r,0),step=[...Array(45).keys()].map(k=>passage().surface(a,b,FLOOR+k*.1)).find(Boolean)
        if(!step||step.blocked)continue
        const here=id+' at '+inYard(a,b).map(n=>n.toFixed(2))+' '+step.y.toFixed(2)
        assert.ok(fit.removed(a,b),'ground stands over '+here)
        cast.set(new Vector3(a,step.y+.25,b),new Vector3(0,1,0))
        cast.far=1.85
        // Handrails run up beside the steps.
        const hit=cast.intersectObject(all,true).find(h=>h.distance>1)
        assert.ok(!hit,(hit?.object.name||hit?.object.parent?.name)+' hangs over '+here)
      }
    }
    for(const [mesh,material] of kept)mesh.material=material as typeof mesh.material
  }finally{hall.dispose()}
})
test('no foundation of the building and no back of a lift shows in the tunnels',()=>{
  const lifts=new Group(),building=createAsema(true).group,cast=new Raycaster()
  finish(stationLifts(lifts,passage().lifts))
  const all=new Group().add(lifts,building)
  all.updateMatrixWorld(true)
  all.traverse(o=>{if(o instanceof Mesh)o.material=new MeshBasicMaterial({side:DoubleSide})})
  for(const room of rooms)for(const [i,a] of room.outline.entries()){
    if(a[2])continue
    // Look along each wall, a hand's breadth in front of it.
    const n=room.outline.length,b=room.outline[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]),du=(b[0]-a[0])/l,dv=(b[1]-a[1])/l
    // The frame of a lift door may stand out from its niche.
    const start=room.outline[(i+n-1)%n][2]==='lift'?.3:.04,end=b[2]==='lift'?.3:.04
    if(l<start+end+.1)continue
    const side=within(room.outline,(a[0]+b[0])/2-dv*.03,(a[1]+b[1])/2+du*.03)?1:-1
    for(const h of [.6,1.5,2.4]){
      const from=new Vector3(...inCity(a[0]+du*start-dv*.03*side,a[1]+dv*start+du*.03*side,FLOOR+h)),to=new Vector3(...inCity(b[0]-du*end-dv*.03*side,b[1]-dv*end+du*.03*side,FLOOR+h))
      cast.set(from,to.clone().sub(from).normalize())
      cast.far=from.distanceTo(to)
      const hit=cast.intersectObject(all,true)[0]
      assert.ok(!hit,(hit?.object.name||hit?.object.parent?.name)+' stands before the wall at '+a.slice(0,2))
    }
  }
})
test('the hallway of the west wing leads down into the underpass and back, and nothing stands in the way or hides it',()=>{
  const {surface,solid,outside,root}=passage(),building=new Group(),hall=centralHall(building,new MeshBasicMaterial(),[],{})
  try{
    const way:Spot[]=[[-92.67,-140],[-92.67,-168],[-95.95,-168.6],[-95.95,-182.5],[-91.2,-182.8],[-91.2,-186.6],[-87.4,-196.5]]
    const go=(path:readonly Spot[],from:number)=>{
      let y=from,[x,,z]=inCity(...path[0],0)
      const seen:[number,number,number][]=[[x,y,z]]
      for(const spot of path.slice(1)){
        const [a,,b]=inCity(...spot,0),n=Math.ceil(Math.hypot(a-x,b-z)/.09),dx=(a-x)/n,dz=(b-z)/n
        for(let i=0;i<n;i++){
          const here=inYard(x,z).map(k=>k.toFixed(2))+' '+y.toFixed(2)
          const room=hall.contact([x,y,z],x+dx,z+dz)
          assert.notEqual(room,false,'the hall stops people at '+here)
          assert.ok(!solid.stops([x,y,z],x+dx,z+dz)&&!outside.solid.stops([x,y,z],x+dx,z+dz),'something stands at '+here)
          const next=typeof room==='number'?room:surface(x+dx,z+dz,y)?.y
          assert.ok(next!==undefined&&Math.abs(next-y)<.45,'no floor at '+here)
          x+=dx;z+=dz;y=next
          seen.push([x,y,z])
        }
      }
      return {y,seen}
    }
    const down=go(way,4.2)
    assert.equal(down.y,FLOOR)
    assert.ok(Math.abs(go([...way].reverse(),FLOOR).y-4.2)<.01)
    const all=new Group()
    all.add(building,root,createAsema(true).group)
    all.updateMatrixWorld(true)
    all.traverse(o=>{if(o instanceof Mesh)o.material=new MeshBasicMaterial({side:DoubleSide})})
    const cast=new Raycaster(),step=8
    for(const h of [.5,1.6,2])for(let i=0;i+step<down.seen.length;i+=step){
      const [a,b]=[down.seen[i],down.seen[i+step]].map(([x,y,z])=>new Vector3(x,y+h,z))
      cast.set(a,b.clone().sub(a).normalize())
      cast.far=a.distanceTo(b)
      const hit=cast.intersectObject(all,true)[0]
      assert.ok(!hit,(hit?.object.name||hit?.object.parent?.name)+' hides the way at '+inYard(a.x,a.z).map(k=>k.toFixed(2))+' '+a.y.toFixed(2))
    }
  }finally{hall.dispose()}
})
