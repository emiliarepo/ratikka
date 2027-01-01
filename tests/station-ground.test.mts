import {mockCanvas,stationCanvas} from './station-canvas.mjs'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3,type BufferGeometry} from 'three'
import {hydrate} from '../web/town/ground/spatial.js'
import {footprint} from '../web/stations/parts/access/footprint.js'
import {walked} from '../web/stations/rail/coast-clearance.js'
import {end,entrances} from '../web/stations/rail/airport-plan.js'
import {stationPlans} from '../web/stations/rail/coast-plan.js'
import {FLOOR,inCity,flights} from '../web/stations/rail/central-tunnel-plan.js'
import {kivistoEntries} from '../web/stations/rail/kivisto-plan.js'
import {createRata} from '../web/stations/rail/index.js'
import {cutAround,finish,fitCuts,levelFaces,reaches,type Cut,type HeightTile} from '../web/stations/rail/ground-cuts.js'
import {openPlatform,platformTops,sinkGround} from '../web/stations/rail/platform-ground.js'
import {Batch,paint,xyz,type Point} from '../web/render/mesh.js'

const heightAt=({x,z,h}:HeightTile,u:number,v:number)=>{
  const i=Math.min(191,Math.floor(u-x)),k=Math.min(191,Math.floor(v-z)),a=k*193+i,s=u-x-i,t=v-z-k
  return .01*(s+t<=1?h[a]+s*(h[a+1]-h[a])+t*(h[a+193]-h[a]):h[a+194]+(1-s)*(h[a+193]-h[a+194])+(1-t)*(h[a+1]-h[a+194]))
}

/** How far inside an outline a point lies, or 0 outside it. */
function depth(rim:readonly (readonly [number,number,number])[],x:number,z:number){
  let inside=false,near=Infinity
  rim.forEach(([ax,,az],i)=>{
    const [bx,,bz]=rim[(i+1)%rim.length],dx=bx-ax,dz=bz-az
    if((az>z)!==(bz>z)&&x<dx*(z-az)/dz+ax)inside=!inside
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)))
    near=Math.min(near,Math.hypot(ax+t*dx-x,az+t*dz-z))
  })
  return inside?near:0
}

/** Points of every cut where a look straight down meets neither ground, station nor floor. */
function holes(tile:HeightTile,cuts:readonly Cut[],faces:readonly Float32Array[],
  removed:(x:number,z:number)=>boolean,floor?:BufferGeometry){
  const cell=2,buckets=new Map<string,number[][]>()
  function put(t:number[]){
    if(Math.abs((t[3]-t[0])*(t[8]-t[2])-(t[5]-t[2])*(t[6]-t[0]))<1e-6)return
    for(let i=Math.floor(Math.min(t[0],t[3],t[6])/cell);i<=Math.floor(Math.max(t[0],t[3],t[6])/cell);i++)
      for(let k=Math.floor(Math.min(t[2],t[5],t[8])/cell);k<=Math.floor(Math.max(t[2],t[5],t[8])/cell);k++){
        const key=i+' '+k,row=buckets.get(key)
        if(row)row.push(t)
        else buckets.set(key,[t])
      }
  }
  for(const list of faces)for(let i=0;i<list.length;i+=9){
    const t=[...list.subarray(i,i+9)]
    if(Math.max(t[0],t[3],t[6])>tile.x&&Math.min(t[0],t[3],t[6])<tile.x+192&&
      Math.max(t[2],t[5],t[8])>tile.z&&Math.min(t[2],t[5],t[8])<tile.z+192)put(t)
  }
  const {position,index}={position:floor?.attributes.position,index:floor?.index}
  if(position&&index)for(let i=0;i<index.count;i+=3)
    put([0,1,2].flatMap(j=>{const k=index.getX(i+j);return [position.getX(k),position.getY(k),position.getZ(k)]}))
  const found:[number,number][]=[]
  for(const {p,s,r,below} of cuts)for(let a=s[0]+.07;a<s[1];a+=.23)for(let b=r[0]+.05;b<r[1];b+=.21){
    const [x,,z]=xyz(p,b,0,a)
    // A cell across the border has its floor in the tile that holds its middle.
    if(x<tile.x+.8||x>tile.x+191.2||z<tile.z+.8||z>tile.z+191.2||!removed(x,z))continue
    // A floor may stand a hand's breadth above ground that dips beside it. It still hides what is below.
    const top=heightAt(tile,x,z)+.1
    if(below!==undefined&&top>below)continue
    const covered=buckets.get(Math.floor(x/cell)+' '+Math.floor(z/cell))?.some(t=>{
      const det=(t[3]-t[0])*(t[8]-t[2])-(t[5]-t[2])*(t[6]-t[0])
      const m=((x-t[0])*(t[8]-t[2])-(z-t[2])*(t[6]-t[0]))/det,w=((t[3]-t[0])*(z-t[2])-(t[5]-t[2])*(x-t[0]))/det
      return m>=-.002&&w>=-.002&&m+w<=1.002&&t[1]+m*(t[4]-t[1])+w*(t[7]-t[1])<=top
    })
    if(!covered)found.push([x,z])
  }
  return found
}

function model(cuts:readonly Cut[],draw:(m:Batch)=>void){
  const root=new Group(),m=new Batch()
  draw(m)
  m.add(root,paint(),'station')
  return [finish(levelFaces(root,cuts))]
}
const flat:HeightTile={x:0,z:0,h:new Int16Array(193*193).fill(1000)}

test('a cut wider than its passage keeps a floor, sides and the ground beside it',()=>{
  const p={x:96,y:0,z:96,tx:.8,tz:.6}
  const cuts=[cutAround(p,0,0,12,40)]
  const faces=model(cuts,m=>{
    // A narrow passage under the left half, a stair above it and a post in the grass.
    m.axis(p,-3,7,0,2.3,.2,40,0xffffff)
    m.axis(p,-3,12,5,2.3,.2,10,0xffffff)
    m.axis(p,4,10,0,.3,3,.3,0xffffff)
  })
  assert.ok(holes(flat,cuts,faces,()=>true).length>100)
  const fit=finish(fitCuts(cuts,faces,flat))
  assert.deepEqual(holes(flat,cuts,faces,fit.removed,fit.floor.geometry()),[])
  const at=(r:number,s:number)=>{const [x,,z]=xyz(p,r,0,s);return fit.removed(x,z)}
  assert.ok(at(-3,0))
  assert.ok(!at(0,0)&&!at(4,0)&&!at(5.8,19))
  const heights=[...fit.floor.geometry().attributes.position.array].filter((_,i)=>i%3===1)
  assert.ok(Math.abs(Math.max(...heights)-9.98)<.001&&Math.min(...heights)>6.7)
  assert.match(fit.shader,/uint gone\[/)
})

test('no look from inside a stepped cut slips past its floor or sides',()=>{
  const p={x:96,y:0,z:96,tx:.8,tz:.6}
  // Steps climb towards an open landing at one side.
  const cuts=[cutAround(p,0,0,9,15)],[faces]=model(cuts,m=>{
    for(let i=0;i<12;i++)m.axis(p,0,5+i*.35,i-6,2.3,.1,1,0xffffff)
    m.axis(p,2.4,5,-5,2.5,.1,2,0xffffff)
    // Its roof reaches a hand's breadth past the end of the cut.
    m.axis(p,2.4,8,-6.85,2.5,.1,1.5,0xffffff)
    m.axis(p,2.4,5,-6.85,2.5,.1,1.5,0xffffff)
  })
  const root=new Group(),{removed,floor}=finish(fitCuts(cuts,[faces],flat))
  const sides=new Mesh(floor.geometry(),new MeshBasicMaterial({side:DoubleSide}))
  root.add(sides)
  root.updateMatrixWorld(true)
  const missed:string[]=[]
  for(let i=0;i<12;i++)for(const r of [-.9,0,.9])for(let k=0;k<72;k++)for(const slope of [-.8,-.3,0]){
    const [x,,z]=xyz(p,r,0,i-6),y=5.4+i*.35,turn=k*Math.PI/36+.013
    const way=new Vector3(Math.cos(turn),slope,Math.sin(turn)).normalize()
    if(!removed(x,z)||y>9.7)continue
    if(!new Raycaster(new Vector3(x,y,z),way).intersectObject(root).length)missed.push([i,r,k,slope].join())
  }
  assert.deepEqual(missed,[])
})

test('the side of one cut does not reach into the room of the next',()=>{
  const p={x:96,y:0,z:96,tx:1,tz:0}
  // Stairs end at a wide room, and overlap it by a hand's breadth.
  const cuts=[cutAround(p,0,0,2.8,20),cutAround(p,0,14.9,12,10)]
  const faces=model(cuts,m=>{
    m.axis(p,0,7,0,2.8,.2,20,0xffffff)
    m.axis(p,0,7,14.9,12,.2,10,0xffffff)
  })
  const {floor,removed}=finish(fitCuts(cuts,faces,flat)),{array}=floor.geometry().attributes.position
  let above=0
  for(let i=0;i<array.length;i+=3){
    const [x,y,z]=[array[i],array[i+1],array[i+2]]
    if(y<8)continue
    above++
    assert.ok(!(x>105.96&&x<115.8&&Math.abs(z-96)<5.9),[x,y,z].map(v=>v.toFixed(2)).join())
  }
  assert.ok(above>100&&removed(100,96)&&!removed(100,98))
})

test('a buried lining opens only its own part of a retaining wall',()=>{
  const p={x:96,y:0,z:96,tx:1,tz:0}
  const hall=cutAround(p,0,0,4,20),tunnel={...cutAround(p,0,10,2,4),above:6,below:8,lined:true}
  const faces=model([hall],m=>m.axis(p,0,5,0,4,.2,20,0xffffff))
  const {floor,removed}=finish(fitCuts([hall,tunnel],faces,flat))
  const mesh=new Mesh(floor.geometry(),new MeshBasicMaterial({side:DoubleSide}))
  const hits=(y:number,z:number)=>new Raycaster(new Vector3(105,y,z),new Vector3(1,0,0),0,2).intersectObject(mesh).length>0
  assert.ok(!removed(107,96))
  assert.ok(!hits(7,96))
  assert.ok(hits(5.5,96)&&hits(9,96)&&hits(7,97.5))
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('a passage may run on beneath ground outside its cut',()=>{
  const p={x:96,y:0,z:96,tx:1,tz:0}
  const cuts=[cutAround(p,0,0,4,20)],faces=model(cuts,m=>{
    // Its walls stand part of the way across the outer cells.
    m.axis(p,0,5.9,0,3.5,.2,60,0xffffff)
    m.axis(p,0,9,0,3.5,.2,60,0xffffff)
  })
  const {floor}=finish(fitCuts(cuts,faces,flat))
  const {array}=floor.geometry().attributes.position
  for(let i=0;i<array.length;i+=3)
    if(Math.abs(array[i]-96)>10.2&&Math.abs(array[i+2]-96)<1.9)assert.ok(array[i+1]>8.3)
})

test('ground that dips under a deck stays',()=>{
  const sloping:HeightTile={x:0,z:0,h:Int16Array.from({length:193*193},(_,i)=>800+i%193*2)}
  const cuts:Cut[]=[{p:{x:96,y:0,z:96,tx:1,tz:0},s:[-30,30],r:[-3,3],above:9.92}]
  const faces=model(cuts,m=>m.axis(cuts[0].p,0,7,0,6,.2,60,0xffffff)),fit=finish(fitCuts(cuts,faces,sloping))
  assert.ok(!fit.removed(85,96)&&fit.removed(110,96))
  assert.match(fit.shader,/worldPos\.y>9\.9200/)
})

test('an opening leaves no margin in the ground, only for a body and the water',()=>{
  const {terrain,water,contains}=footprint([[[0,0],[4,0],[4,4],[0,4]]],0,3)
  assert.match(terrain(),/>-0\.00100/)
  assert.match(water(),/>-0\.01400/)
  assert.ok(contains([-.01,1,2]))
})

test('ground with nothing of the station beneath it is left whole',()=>{
  const fit=finish(fitCuts([cutAround({x:96,y:0,z:96,tx:1,tz:0},0,0,6,20)],[],flat))
  assert.equal(fit.shader,'')
  assert.equal(fit.floor.count,0)
})

test('ground stays under a platform and neighbouring tiles agree about it',()=>{
  // A slanting platform across the border between two tiles, on a slope that rises to a hill.
  const platform=openPlatform({points:[[150,10,40],[240,10,70],[237,10,79],[147,10,49],[150,10,40]]})
  const slope=(x:number,z:number)=>9.5+Math.max(0,x-180)*.1+(z-60)*.02
  const make=(x:number)=>{
    const dim=194,tile={x,z:0,dim,factor:1,ground:new Uint8Array(dim*dim).map((_,i)=>(i%dim-1+x)%7<4?0:9),
      h:new Int16Array(193*193).map((_,i)=>Math.round(100*slope(x+i%193,Math.floor(i/193))))}
    finish(sinkGround(tile,[platform]))
    return tile
  }
  const west=make(0),east=make(192)
  for(let k=0;k<193;k++)assert.equal(west.h[k*193+192],east.h[k*193])
  const [first]=platformTops({points:[[150,10,40],[240,10,70],[237,10,79],[150,10,40]]})
  for(let u=0;u<=1;u+=.01)for(let v=0;u+v<=1;v+=.02){
    const [a,b,c]=first,x=a[0]+u*(b[0]-a[0])+v*(c[0]-a[0]),z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
    assert.ok(heightAt(x<192?west:east,x,z)<9.99,`ground through the platform at ${x} ${z}`)
  }
  assert.equal(east.h[60*193+100],Math.round(100*slope(292,60)))
})

const city=process.env.RATIKKA_CITY??'web/city'
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null

test('retaining walls leave the lift approaches at Kivistö and the bends at Malminkartano open',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  if(!record(paths)||!record(paths.rata)||!paths.rata.kivisto||!paths.rata.rockStation)return t.skip('No ring line')
  mockCanvas()
  const rata=createRata(paths,true)
  assert.ok(rata)
  const floors=new Map<string,Mesh|null>(),blocked:string[]=[]
  const clear=(name:string,a:Point,b:Point)=>{
    const eye=new Vector3(...a),end=new Vector3(...b),dir=end.clone().sub(eye)
    const ray=new Raycaster(eye,dir.normalize(),0,eye.distanceTo(end))
    for(const key of new Set([eye,end].map(p=>Math.floor(p.x/192)+'_'+Math.floor(p.z/192)))){
      if(!floors.has(key)){
        const tile=hydrate(read('tiles/'+key) as Parameters<typeof hydrate>[0])
        floors.set(key,rata.pitFloor(tile))
      }
      const mesh=floors.get(key)
      if(mesh&&ray.intersectObject(mesh).length)blocked.push(name)
    }
  }
  // From each lift lobby out to the two platform edges.
  for(const p of kivistoEntries)for(const side of [-1,1]){
    const at=(r:number)=>xyz(p,r*side,1.66,p.lift+2.25)
    clear(p.exit+' '+side,at(1.28),at(4.5))
  }
  // Both paths fan out towards the underpass at the north end.
  const p={x:-4689.79,z:-8878.56,y:23.91,tx:-.432,tz:-Math.sqrt(1-.432**2)}
  for(const side of [-1,1])for(const offset of [-.8,0,.8]){
    const at=(d:number)=>xyz(p,side*7.25+offset+((side<0?-12.2:15.1)-side*7.25)*d/41,1.1-.65-.41*d/41,210+d)
    clear('Malminkartano '+side+' '+offset,at(0),at(15))
  }
  for(const mesh of floors.values())mesh?.geometry.dispose()
  rata.dispose()
  assert.deepEqual(blocked,[])
})

test('no cut at any ring station leaves a hole in the ground',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  if(!record(paths)||!record(paths.rata))return t.skip('No ring line')
  mockCanvas()
  const rata=createRata(paths,true)
  assert.ok(rata)
  const lines=record(paths.routes)&&paths.routes['A-0']?['I-0','P-0','A-0','E-0','L-0']:['I-0','P-0']
  const berths=lines.flatMap(key=>{
    const route=record(paths.routes)?paths.routes[key]:undefined
    assert.ok(record(route)&&Array.isArray(route.stops))
    return route.stops.map((stop:unknown)=>{
      assert.ok(record(stop)&&typeof stop.name==='string'&&typeof stop.x==='number'&&typeof stop.z==='number')
      return {name:stop.name,x:stop.x,z:stop.z}
    })
  })
  const names=new Set(berths.map(b=>b.name)),tiles=new Set<string>()
  assert.ok(names.size>=24)
  for(const berth of berths){
    const {x,z}=berth
    for(let i=Math.floor((x-420)/192);i<=Math.floor((x+420)/192);i++)
      for(let k=Math.floor((z-420)/192);k<=Math.floor((z+420)/192);k++)tiles.add(i+'_'+k)
  }
  // The level floors of the coast stations. A bank that is not cut away would stand on them.
  const islands=record(paths.routes)&&paths.routes['A-0']?paths.rata.islands as {ids:string[],points:[number,number,number][]}[]:[]
  const floors=islands.length?stationPlans.flatMap(s=>{
    const decks=s.decks.flatMap(id=>islands.filter(i=>i.ids.includes(id))),corners=decks.flatMap(d=>d.points)
    return walked(s,decks,([x,z,y])=>y??corners.reduce((a,b)=>Math.hypot(b[0]-x,b[2]-z)<Math.hypot(a[0]-x,a[2]-z)?b:a)[1])
      .filter(f=>f.high-f.low<.05).map(f=>({...f,name:s.name}))
  }):[]
  // Escalators that go down through a platform. Their moving treads do not hold the ground back.
  const slopes=islands.length?stationPlans.flatMap(({name,escalators=[]})=>escalators.filter(e=>e.open).map(({foot,head})=>{
    const top=islands.flatMap(i=>i.points).reduce((a,b)=>Math.hypot(b[0]-head[0],b[2]-head[1])<Math.hypot(a[0]-head[0],a[2]-head[1])?b:a)[1]
    return {name:name+', escalator',foot,head,low:foot[2]??top,high:head[2]??top}
  })):[]
  // The long escalators at the airport and at Aviapolis come up through the floor of a hall in the street.
  for(const {name,flights} of entrances){
    const p=flights.at(-1)!,open=6,[x,high,z]=end(p),[u,low,v]=xyz(p,0,p.rise*(1-open/p.length),p.length-open)
    slopes.push({name:name+', escalators',foot:[u,v],head:[x,z],low,high})
  }
  // Trains of other lines stop at some of these stations.
  for(const [x,z] of [...floors.flatMap(f=>f.outline),...slopes.flatMap(({foot,head})=>[foot,head])])tiles.add(Math.floor(x/192)+'_'+Math.floor(z/192))
  const buried=new Map<string,number>()
  // The walls of a cut stay behind the walls of the rooms. In a room they would stand as columns.
  const rooms=stationPlans.flatMap(({name,rooms=[]})=>rooms.map(({id,rim})=>({id:name+' '+id,rim})))
  const columns:string[]=[]
  let cut=0,sunk=0,quads=0,slowest=0
  const bad:string[]=[]
  for(const key of tiles){
    if(!existsSync(city+'/tiles/'+key+'.rc'))continue
    const source=read('tiles/'+key)
    const tile=hydrate(source as Parameters<typeof hydrate>[0])
    const natural=tile.h.slice()
    const start=performance.now()
    const {removed,floor,cuts,faces}=rata.fitGround(tile)
    slowest=Math.max(slowest,performance.now()-start)
    if(tile.h.some((v,i)=>v!==natural[i]))sunk++
    for(const {name,outline,low} of floors){
      const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1])
      for(let x=Math.max(tile.x,Math.ceil(Math.min(...xs)));x<Math.min(tile.x+192,Math.max(...xs));x+=.5)
        for(let z=Math.max(tile.z,Math.ceil(Math.min(...zs)));z<Math.min(tile.z+192,Math.max(...zs));z+=.5){
          const h=heightAt(tile,x,z)
          const inside=outline.filter((a,i)=>{
            const b=outline[(i+1)%outline.length]
            return (a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]
          }).length%2===1
          if(inside&&h>low+.3&&h<low+2.2&&!removed(x,z))buried.set(name,(buried.get(name)??0)+1)
        }
    }
    for(const {name,foot,head,low,high} of slopes)for(let k=.03;k<1;k+=.01){
      const x=foot[0]+(head[0]-foot[0])*k,z=foot[1]+(head[1]-foot[1])*k
      if(x<tile.x||x>=tile.x+192||z<tile.z||z>=tile.z+192||removed(x,z))continue
      if(heightAt(tile,x,z)>low+(high-low)*k)buried.set(name,(buried.get(name)??0)+1)
    }
    if(!cuts.length)continue
    cut++
    quads+=floor.count
    const corners=floor.geometry().attributes.position.array
    for(let i=0;i<corners.length;i+=12){
      const [ax,ay,az,bx,,bz,,cy]=corners.slice(i,i+8),low=Math.min(ay,cy),high=Math.max(ay,cy)
      if(high-low<1)continue
      for(const {id,rim} of rooms){
        const y=rim[0][1]
        if(high<y+1||low>y+1)continue
        for(let t=0;t<=1;t+=.1)if(depth(rim,ax+(bx-ax)*t,az+(bz-az)*t)>.1){columns.push(`${id} at ${ax.toFixed(1)},${az.toFixed(1)}`);break}
      }
    }
    const found=holes(tile,cuts,faces,removed,floor.geometry())
    const [first]=found
    if(first)bad.push(key+': '+found.length+' from '+first.map(v=>v.toFixed(1)).join()+' near '+
      berths.toSorted((a,b)=>Math.hypot(a.x-first[0],a.z-first[1])-Math.hypot(b.x-first[0],b.z-first[1]))[0].name)
  }
  t.diagnostic(`${names.size} stations, ${cut} tiles with cuts, ${sunk} with platforms above ground, ${quads} floor quads, slowest tile ${slowest.toFixed(0)} ms`)
  assert.ok(cut>=24&&sunk>10)
  assert.deepEqual(bad,[])
  assert.deepEqual(columns,[])
  // A bank covers more than a point or two, half a metre apart. Today's city has one such point at Tuomarila.
  assert.deepEqual([...buried].filter(([,n])=>n>2),[])
})

test('distant ground has the openings at Central before the tunnels are built',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  if(!record(paths)||!paths.yard||!record(paths.routes)||!paths.routes['I-0']||!paths.routes['P-0'])return t.skip('No Central')
  mockCanvas()
  const railway=createRata(paths,true)
  assert.ok(railway?.terrainCut)
  t.after(()=>railway.dispose())
  const [x,y,z]=inCity(...flights[0].foot,FLOOR)
  const patch=[x-288,z-288,576] as const
  railway.surveyGround(...patch)
  assert.ok(railway.finishSurvey(...patch).next().done,'the plan already has every opening')
  const distant=railway.terrainCut(...patch)
  assert.match(distant,/discard/)
  assert.ok(railway.surface(x,z,y),'the stairs reach the passage')
  assert.equal(railway.terrainCut(...patch),distant)
})

test('distant ground learns of the airport in steps and is cut the same',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  if(!record(paths)||!record(paths.rata))return t.skip('No ring line')
  const stop=record(paths.routes)&&record(paths.routes['I-0'])&&Array.isArray(paths.routes['I-0'].stops)?
    paths.routes['I-0'].stops.find((stop:unknown)=>record(stop)&&stop.name==='Lentoasema'):undefined
  assert.ok(record(stop)&&typeof stop.x==='number'&&typeof stop.z==='number')
  let made=0
  const context=stationCanvas()
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>{made++;return {getContext:()=>context}}}})
  const whole=createRata(paths,true),stepped=createRata(paths,true)
  assert.ok(whole?.terrainCut&&stepped?.terrainCut)
  const x=stop.x-288,z=stop.z-288,eye={x:x+60000,z}
  made=0
  const expected=whole.terrainCut(x,z,576)
  assert.ok(made>0,'asking at once builds the station')
  assert.match(expected,/discard/)
  const catching=createRata(paths,true)
  assert.ok(catching?.terrainCut)
  const work=catching.finishSurvey(x,z,576)
  assert.equal(work.next().done,false)
  for(const _ of work);
  made=0
  assert.equal(catching.terrainCut(x,z,576),expected)
  assert.equal(made,0,'a patch caught up with the survey without forcing its station')
  catching.dispose()
  const drawn=stepped.group.children.length
  stepped.surveyGround(x,z,576)
  // The clock runs out at once, so every frame takes one step.
  let now=0
  t.mock.method(performance,'now',()=>now+=10)
  for(let i=0;i<2000;i++)stepped.update({},eye)
  t.mock.restoreAll()
  assert.equal(stepped.group.children.length,drawn,'a surveyed station is not drawn')
  made=0
  assert.equal(stepped.terrainCut(x,z,576),expected)
  assert.equal(made,0,'no station is built again')
  whole.dispose();stepped.dispose()
})

test('a commuter train can finish Pasila before the immediate build distance',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  const route=record(paths)&&record(paths.routes)&&paths.routes['A-0']
  if(!record(route)||!Array.isArray(route.stops))return t.skip('No A train')
  const stop:unknown=route.stops.find((s:unknown)=>record(s)&&s.name==='Pasila')
  assert.ok(record(stop)&&typeof stop.x==='number'&&typeof stop.z==='number'&&typeof stop.s==='number')
  mockCanvas()
  const rata=createRata(paths,true)
  assert.ok(rata)
  const {x,z,s}=stop
  let now=0
  t.mock.method(performance,'now',()=>now+=.25)
  for(let d=1350;d>=650;d-=3)rata.update({own:{key:'A-0',s:s-d}},{x,z:z+d})
  const [approach]=rata.near({x,z},50)
  assert.ok(approach)
  rata.update({own:{key:'A-0',s}},{x,z})
  assert.equal(rata.near({x,z},50)[0],approach)
  rata.dispose()
})

test('a station stays whole while a tile is fitted to it',async t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths=read('paths'),stops=record(paths)&&record(paths.routes)&&record(paths.routes['I-0'])&&paths.routes['I-0'].stops
  if(!Array.isArray(stops))return t.skip('No ring line')
  mockCanvas()
  const rata=createRata(paths,true)
  assert.ok(rata)
  const at=(name:string)=>{
    const stop:unknown=stops.find((s:unknown)=>record(s)&&s.name===name)
    assert.ok(record(stop)&&typeof stop.x==='number'&&typeof stop.z==='number')
    return {x:stop.x,z:stop.z}
  }
  const {x,z}=at('Pasila'),others=['Leinelä','Malmi','Kivistö'].map(at),corners=(v:number)=>[-2,-1,0,1].map(i=>192*(Math.floor(v/192)+i))
  const tiles=()=>corners(z).flatMap(z=>corners(x).map((x):HeightTile=>({x,z,h:new Int16Array(193*193).fill(2300)})))
  const floorOf=(tile:HeightTile)=>rata.pitFloor(tile)?.geometry.index?.count??0
  const known=tiles()
  for(const tile of known)await rata.prepareGround(tile,()=>1000,()=>Promise.resolve())
  const at0=known.findIndex(tile=>floorOf(tile)>0)
  assert.ok(at0>=0)
  const expected=floorOf(known[at0]),stepped=tiles()[at0]
  for(const other of others)rata.surface(other.x,other.z,20)
  // People ask about other stations, and somebody looks from far away, between any two steps.
  let steps=0
  await rata.prepareGround(stepped,()=>0,()=>{
    assert.ok(++steps<5000,'the station is built over and over')
    if(steps%50===0){const {x,z}=others[steps/50%3];rata.surface(x,z,20)}
    rata.update({},{x:90000,z:0})
    return Promise.resolve()
  })
  t.diagnostic(steps+' steps')
  assert.equal(floorOf(stepped),expected)
  rata.dispose()
})
