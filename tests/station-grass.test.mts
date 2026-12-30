import {mockCanvas} from './station-canvas.mjs'
import {complete} from '../web/core/works.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Group,InstancedMesh,Mesh,Triangle,Vector3} from 'three'
import {aboveReach,CELL,sow,sowSteps,survey,trackMap,trackSteps} from '../web/town/flora/blades.js'
import {section} from '../web/town/bridges/profile.js'
import {Ground,hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'
import {createRata} from '../web/stations/rail/index.js'
import {Batch} from '../web/render/mesh.js'
import {coastSteps,coastIslands} from '../web/stations/rail/coast.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {ramps} from '../web/stations/rail/ramps.js'
import {plainSides} from '../web/stations/rail/platform-edge.js'
import {openPlatform,type Platform} from '../web/stations/rail/platform-ground.js'
import {itisBallastHidesTerrain,itisBallastTerrainFragment} from '../web/stations/metro/itakeskus/ballast-view.js'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {noLand} from './far-land.mjs'
import {layBanks,railMap} from '../web/life/winter/banks.js'
import {calm} from './calm-sky.mjs'
import {platformOver} from '../web/stations/parts/platforms/paving.js'
import {gradePrototype} from '../web/stations/metro/kulosaari/native-underpass.js'
import {geometryDir,releasedPack} from './fixtures/metro-geometry.mjs'
import {contains} from '../web/core/triangles.js'

// City checks unpack the city in web/city.
const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(`${city}/${name}.rc`)).toString())
const skip=!existsSync(city+'/paths.rc')&&'No local city'
type Island=Parameters<typeof coastIslands>[0][number]&{seams?:number[]}
type Paths={rata?:{islands:Island[],lines:{points:[number,number,number][]}[]},yard?:YardData,routes:Record<string,{vehicle?:string,points?:number[][]}>}
/** The tallest blade, and a floor this much higher hides it. */
const TALL=.55

function world(){
  mockCanvas()
  const paths=read('paths') as Paths,rata=createRata(paths,true)
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),paths,section)
  if(rata)ground.rata=rata
  if(paths.yard)ground.terminus={...createYard(paths.yard,!!paths.routes['I-0']),blocks:()=>false}
  /** Where the stations have taken the ground of a tile away. */
  const cuts=new Map<Tile,(x:number,z:number)=>boolean>()
  function tileAt(x:number,z:number):Tile|undefined{
    const key=Math.floor(x/192)+'_'+Math.floor(z/192),known=ground.tiles.get(key)
    if(known||!existsSync(`${city}/tiles/${key}.rc`))return known
    const tile=hydrate(read('tiles/'+key) as Parameters<typeof hydrate>[0])
    // Houses that the map draws over platforms give way, as in the game.
    if(rata){
      rata.inTheWay(tile)
      tile.walls=rata.openWalls(tile.walls)
      cuts.set(tile,rata.fitGround(tile).removed)
    }
    ground.tiles.set(key,tile)
    return tile
  }
  return {paths,rata,ground,tileAt,cuts}
}

test('nothing grows or lies on the roofed track bed of Itäkeskus, and the lawn beside it stays',()=>{
  // The station takes the ground away only near the eye. A lawn at the height of the rails covers the whole tile.
  const [x,z]=[37*192,-24*192],dim=196
  const tile={key:'37_-24',i:37,k:-24,x,z,dim,factor:1,h:new Int16Array(193*193).fill(520),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const kit=terrainKit({bounds:[x,z,x+192,z+192]},noLand([x,z,x+192,z+192]),calm(),undefined,'',itisBallastTerrainFragment)
  const removed=kit.removed(tile),walked=()=>null,inBed=(at:[number,number,number])=>itisBallastHidesTerrain(at)
  let bare=0,lawn=0
  for(let i=x/CELL;i<(x+192)/CELL;i+=3)for(let k=z/CELL;k<(z+192)/CELL;k+=2){
    const before=sow(tile,i,k,[],walked),after=sow(tile,i,k,[],walked,removed)
    const roots=({n,root}:typeof before)=>Array.from({length:n},(_,j):[number,number,number]=>[root[4*j],root[4*j+1],root[4*j+2]])
    const left=roots(before).filter(at=>!inBed(at))
    bare+=before.n-left.length
    lawn+=after.n
    assert(roots(after).filter(inBed).length<4)
    // The lawn may end up to half a metre before the bed, but no earlier.
    const kept=new Set(roots(after).map(String))
    const clear=left.filter(([u,y,v])=>[-.75,0,.75].every(a=>[-.75,0,.75].every(b=>!inBed([u+a,y,v+b]))))
    assert.deepEqual(clear.filter(at=>!kept.has(String(at))).length,0)
  }
  assert(bare>5000&&lawn>5000,`${bare} tufts in the bed, ${lawn} beside it`)
  // A track runs out of the station, and the snow beside it begins where the roof ends.
  const rails=railMap({a:{points:Array.from({length:120},(_,j)=>itisWorld([-150+j,0,12])).map(([u,,v])=>[u,5.2,v])}})
  const heaps=(gone?:typeof removed)=>layBanks(tile,rails,undefined,gone)
  const [plain,open]=[heaps(),heaps(removed)]
  assert(plain.some(h=>inBed([h.x,h.y,h.z])))
  assert(open.length>0&&open.every(h=>!inBed([h.x,h.y,h.z])))
})

test('a grass cell sees the same rail on both sides of a tile boundary and on a return visit',()=>{
  const near=trackMap({
    train:{vehicle:'sm5',points:[[-1,2,-1],[0,4,0],[24,6,0],[-2,8,-2],[-3,10,-3]]},
    tram:{points:[[0,1,1],[1,1,2]]}
  })
  const shared=[-1,-1,0,0,3,-2,-2,-3,-3,9,0,0,24,0,5,0,1,1,2,NaN]
  assert.deepEqual(near(-1,-1),shared)
  assert.deepEqual(near(0,0),shared)
  assert.deepEqual(near(3,0),[24,0,-2,-2,7])
})

test('the tracks of the region are sorted a tile at a time, and in the same order as at once',()=>{
  const line=(z:number)=>({points:Array.from({length:4000},(_,j):[number,number,number]=>[j*5,2,z+Math.sin(j/40)*300])})
  const routes={a:line(0),b:{...line(700),vehicle:'sm5'},c:line(-900)},steps=trackSteps(routes)
  let pauses=0,step=steps.next()
  for(;!step.done;step=steps.next())pauses++
  // A tile holds some forty of these points.
  assert(pauses>200,`only ${pauses} pauses`)
  const whole=trackMap(routes)
  for(let i=0;i<1600;i+=7)for(let k=-110;k<90;k+=3)assert.deepEqual(step.value(i,k),whole(i,k))
})

test('no grass grows in the gravel of a train track, and a tram lawn and the lawn over a tunnel stay',()=>{
  const dim=196,tile={key:'0_0',i:0,k:0,x:0,z:0,dim,factor:1,h:new Int16Array(193*193).fill(500),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const count=(vehicle:string,y:number)=>{
    const near=trackMap({a:{vehicle,points:[[30,y,-9],[30,y,3],[30,y,15],[30,y,27]]}})
    const {n,root}=sow(tile,2,1,near(2,1),()=>null)
    return Array.from({length:n},(_,j)=>Math.abs(root[4*j]-30)).filter(off=>off<2).length
  }
  assert.equal(count('sm5',5.2),0)
  assert(count('artic',5.2)>500)
  assert(count('sm5',-9)>500)
})

test('a diagonally crossing track keeps the same tufts after each planting pause',()=>{
  const dim=196,tile={key:'0_0',i:0,k:0,x:0,z:0,dim,factor:1,h:new Int16Array(193*193).fill(500),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const plain=sow(tile,2,1,[],()=>null),steps=sowSteps(tile,2,1,[20,10,30,20,5],()=>null)
  const first=steps.next()
  assert(!first.done)
  const planted=complete(steps)
  let kept=0
  for(let j=0;j<plain.n;j++){
    const [x,,z]=plain.root.subarray(j*4,j*4+4)
    const along=(x-20+z-10)/20,off=Math.abs(x-z-10)/Math.SQRT2
    if(along>=-.1&&along<=1.1&&off<2)continue
    assert.deepEqual(planted.root.subarray(kept*4,kept*4+4),plain.root.subarray(j*4,j*4+4))
    assert.deepEqual(planted.kind.subarray(kept*2,kept*2+2),plain.kind.subarray(j*2,j*2+2))
    kept++
  }
  assert(kept>0&&kept<plain.n)
  assert.equal(planted.n,kept)
})

/** Height of a platform over a place. */
function over({x0,x1,z0,z1,tops}:Platform,x:number,z:number){
  if(x<x0||x>x1||z<z0||z>z1)return
  for(const [a,b,c] of tops){
    const det=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2])
    if(Math.abs(det)<1e-8)continue
    const u=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/det,v=((z-a[2])*(b[0]-a[0])-(x-a[0])*(b[2]-a[2]))/det
    if(u>=0&&v>=0&&u+v<=1)return a[1]+u*(b[1]-a[1])+v*(c[1]-a[1])
  }
}

test('no grass or plants grow through a platform',{skip},t=>{
  const {paths,ground,tileAt,cuts}=world()
  // The platforms of Helsinki are spans in the frame of its yard.
  const c=Math.cos(.052),s=Math.sin(.052),turn=(u:number,v:number,y:number):[number,number,number]=>[-200+u*c+v*s,y,-100-u*s+v*c]
  const platforms=[...(paths.rata?.islands??[]).map(openPlatform),
    ...(paths.yard?.spans??[]).filter(([kind])=>kind==='deck').map(([,,a,b,l,m,r,q])=>{
      const rim=[turn(l,a,4.1),turn(r,a,4.1),turn(q,b,4.1),turn(m,b,4.1)]
      return openPlatform({points:[...rim,rim[0]]})
    })]
  /** Where lawn lies close under a platform. One place in each patch of 40 metres is looked at. */
  const eyes=new Map<string,[number,number]>(),wrong:string[]=[]
  for(const p of platforms)for(let x=p.x0;x<=p.x1;x+=2)for(let z=p.z0;z<=p.z1;z+=2){
    const top=over(p,x,z),key=Math.round(x/40)+' '+Math.round(z/40)
    if(top===undefined||eyes.has(key))continue
    const tile=tileAt(x,z),at=tile&&localSurface(tile,x,z)
    if(at&&at.id<=3&&at.y>top-TALL&&at.y<top)eyes.set(key,[x,z])
  }
  let tufts=0
  for(const [x,z] of eyes.values()){
    const i=Math.floor(x/CELL),k=Math.floor(z/CELL),tile=tileAt((i+.5)*CELL,(k+.5)*CELL)
    if(!tile)continue
    const {n,root}=sow(tile,i,k,[],(x,z,y)=>ground.surface(x,z,y))
    const reach=platforms.filter(p=>p.x0<(i+1)*CELL&&p.x1>i*CELL&&p.z0<(k+1)*CELL&&p.z1>k*CELL)
    tufts+=n
    for(let j=0;j<4*n;j+=4){
      const [px,y,pz]=[root[j],root[j+1],root[j+2]]
      // In a stairwell the grass is cut away with the ground.
      if(!cuts.get(tile)?.(px,pz)&&reach.some(p=>{const top=over(p,px,pz);return top!==undefined&&top>y-.02&&top<y+TALL}))wrong.push(`grass at ${px.toFixed(1)}, ${pz.toFixed(1)}`)
    }
  }
  let plants=0
  for(const tile of ground.tiles.values()){
    const near=platforms.filter(p=>p.x0<tile.x+192&&p.x1>tile.x&&p.z0<tile.z+192&&p.z1>tile.z)
    for(const [x,y,z,,kind] of tile.plants){
      plants++
      if(near.some(p=>{const top=over(p,x,z);return top!==undefined&&Math.abs(top-y)<1}))wrong.push(`${kind} at ${x}, ${z}`)
    }
  }
  t.diagnostic(`${platforms.length} platforms, ${eyes.size} places with lawn under the paving, ${tufts} tufts, ${plants} plants`)
  assert.deepEqual([wrong.length,wrong.slice(0,10)],[0,[]])
})

test('no ground stands between the stairs and the walls of a stairwell',{skip},t=>{
  const {paths,rata,tileAt,cuts}=world()
  if(!rata||!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  let looked=0
  const wrong=new Set<string>()
  const tread=(id:string,x:number,z:number)=>{
    for(let y=0;y<60;y+=.5){const hit=rata.surface(x,z,y);if(hit&&'id' in hit&&hit.id===id)return hit.y}
    assert.fail('No stairs '+id)
  }
  for(const {name,walks=[]} of coastPlan)for(const {id,line:[a,b],dug} of walks){
    if(typeof dug!=='number')continue
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l
    for(let along=.5;along<l-.5;along+=.25){
      const step=tread(id,a[0]+u*along,a[1]+v*along)
      for(let side=.1-dug/2;side<dug/2-.1;side+=.1){
        const x=a[0]+u*along-v*side,z=a[1]+v*along+u*side,tile=tileAt(x,z)
        assert(tile)
        looked++
        // Ground that lies under the steps can stay.
        if(!cuts.get(tile)?.(x,z)&&localSurface(tile,x,z).y>step)wrong.add(`${name} ${id} at ${along} m`)
      }
    }
  }
  assert(looked>1000)
  assert.deepEqual([...wrong],[])
})

test('no wall of a passage and no slab under a platform sticks up through its paving',{skip},t=>{
  const {paths}=world(),rata=createRata(paths)
  if(!rata||!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  const platforms=(paths.rata?.islands??[]).map(openPlatform),wrong=new Map<string,number>()
  let looked=0
  // Halls over the platforms begin higher than this.
  const look=(what:string,x:number,y:number,z:number,most=2)=>{
    for(const p of platforms){
      const top=over(p,x,z)
      if(top===undefined||y<top-3)continue
      looked++
      if(y>top&&y<top+most)wrong.set(what,Math.max(wrong.get(what)??0,Math.round((y-top)*100)))
    }
  }
  rata.group.updateMatrixWorld(true)
  rata.group.traverse(o=>{
    if(!(o instanceof Mesh)||o.name!=='Käytävän seinät')return
    const {index,attributes:{position}}=o.geometry
    for(let i=0;i<(index?.count??0);i+=3){
      const corners=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,index!.getX(i+j)).applyMatrix4(o.matrixWorld))
      corners.forEach((a,j)=>{
        const b=corners[(j+1)%3],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*4)||1
        for(let k=0;k<=n;k++){const q=a.clone().lerp(b,k/n);look(`wall near ${a.x.toFixed(0)}, ${a.z.toFixed(0)}`,q.x,q.y,q.z)}
      })
    }
  })
  // A slab that stands higher is a wall that people should see. Rails of fences are thinner.
  const batch=new StationBatch(),draw=batch.solid.beam.bind(batch.solid)
  batch.solid.beam=(a,b,width,height,colour)=>{
    draw(a,b,width,height,colour)
    if(width<=.1)return
    const l=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(!l){
      // An upright ends at its cap. Width and height both lie across the post.
      for(const dx of [-width/2,0,width/2])for(const dz of [-height/2,0,height/2])
        look(`post near ${a[0].toFixed(0)}, ${a[2].toFixed(0)}`,a[0]+dx,Math.max(a[1],b[1]),a[2]+dz,.35)
      return
    }
    const u=(b[0]-a[0])/l,v=(b[2]-a[2])/l
    for(let s=0;s<=l;s+=.25)for(const r of [-width/2,0,width/2])
      look(`slab near ${a[0].toFixed(0)}, ${a[2].toFixed(0)}`,a[0]+u*s-v*r,a[1]+(b[1]-a[1])*s/l+height/2,a[2]+v*s+u*r,.35)
  }
  complete(coastSteps(coastIslands<Island>(paths.rata?.islands??[]),batch,new Group(),new Batch()))
  t.diagnostic(looked+' places')
  assert(looked>3000)
  assert.deepEqual([...wrong],[])
})

/** What stands around the platforms of a station, by the square metre. */
function uprights(rata:NonNullable<ReturnType<typeof createRata>>){
  const cells=new Map<string,Triangle[]>()
  rata.group.updateMatrixWorld(true)
  rata.group.traverse(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh)return
    const {index,attributes:{position}}=o.geometry
    for(let i=0;i<(index?.count??position?.count??0);i+=3){
      const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(o.matrixWorld))
      const [x0,x1,z0,z1]=[Math.min(a.x,b.x,c.x),Math.max(a.x,b.x,c.x),Math.min(a.z,b.z,c.z),Math.max(a.z,b.z,c.z)].map(Math.floor)
      if((x1-x0)*(z1-z0)>4000)continue
      const t=new Triangle(a,b,c)
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const row=cells.get(x+','+z)
        if(row)row.push(t);else cells.set(x+','+z,[t])
      }
    }
  })
  const box=new Box3()
  return (x:number,y:number,z:number,low=.45,high=.95)=>{
    box.min.set(x-.11,y+low,z-.11);box.max.set(x+.11,y+high,z+.11)
    for(let p=Math.floor(x-.11);p<=Math.floor(x+.11);p++)for(let q=Math.floor(z-.11);q<=Math.floor(z+.11);q++)
      if(cells.get(p+','+q)?.some(t=>box.intersectsTriangle(t)))return true
    return false
  }
}
const inside=(ring:readonly (readonly number[])[],x:number,z:number)=>ring.reduce((hit,[a,b],i)=>{
  const [c,d]=ring[(i||ring.length)-1]
  return (b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a?!hit:hit
},false)

test('every roof at a station of the coast line is drawn once',{skip},t=>{
  const {rata,routes}=read('paths') as Paths
  if(!rata||!routes['A-0'])return t.skip('no city with trains on the coast line')
  const roofs=coastIslands<Island>(rata.islands).flatMap(({canopy,roofs=[]})=>[...canopy?[canopy]:[],...roofs]).map(r=>r.name+' '+r.id)
  assert(roofs.length>20)
  assert.deepEqual(roofs.filter((id,i)=>roofs.indexOf(id)!==i),[])
})

test('a fence stands where a platform ends above the ground, and none closes a path',{skip},t=>{
  const {paths,rata,ground,tileAt,cuts}=world()
  if(!rata||!paths.rata||!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  // Nobody can step down more than STEP. A fence must stand where the whole end is that high, and HIGH somewhere.
  const STEP=.41,HIGH=.7
  const islands=coastIslands<Island>(paths.rata.islands),rails=paths.rata.lines.map(line=>line.points)
  /** How far below a place on the platform the ground or the next floor lies. */
  const drop=(x:number,y:number,z:number)=>{
    const tile=tileAt(x,z),floor=rata.surface(x,z,y)
    if(floor)return y-floor.y
    return !tile||cuts.get(tile)?.(x,z)?9:y-localSurface(tile,x,z).y
  }
  /** Some platforms have paving behind their end. No fence stands there. */
  const path=(x:number,y:number,z:number,u:number,v:number)=>[1.5,2,3].some(out=>/pavement|asphalt|cycle|setts/.test(ground.surface(x+u*out,z+v*out,y-1).kind))
  // The floor sags in the middle of this end, so that a straight fence would hang in the air.
  const uneven=new Set(['Kera'])
  const wrong:string[]=[],ramps:string[]=[]
  let ends=0,fences=0
  for(const {name,decks,fences:lines=[]} of coastPlan){
    const own=decks.flatMap(id=>islands.filter(i=>i.ids.includes(id))),rim=own.flatMap(i=>i.points)
    const middle=(k:0|2)=>rim.reduce((sum,p)=>sum+p[k],0)/rim.length
    rata.update({},{x:middle(0),y:rim[0][1]+2,z:middle(2)})
    const stands=uprights(rata)
    for(const {points,seams} of own){
      const plain=new Set(plainSides(points,rails)),turn=Math.sign(points.slice(1).reduce((sum,b,i)=>sum+points[i][0]*b[2]-b[0]*points[i][2],0))
      // The platform runs between its two points that lie farthest apart.
      let long=0,ax=0,az=0
      for(const p of points)for(const q of points){
        const l=Math.hypot(q[0]-p[0],q[2]-p[2])
        if(l>long){long=l;ax=(q[0]-p[0])/l;az=(q[2]-p[2])/l}
      }
      for(const side of [-1,1]){
        const parts:{at:string,l:number,drop:number,closed:boolean,path:boolean}[]=[]
        for(const [i,b] of points.slice(1).entries()){
          const a=points[i],l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=turn*(b[2]-a[2])/l,v=-turn*(b[0]-a[0])/l,n=Math.max(1,Math.round(l*2))
          if(l<.01||!plain.has(i)||seams?.includes(i)||(u*ax+v*az)*side<.8)continue
          for(let k=0;k<n;k++){
            const [x,y,z]=[0,1,2].map(j=>a[j]+(b[j]-a[j])*(k+.5)/n)
            // Kerbs of the map reach a metre past some platform ends, and the fence stands behind them.
            const closed=Array.from({length:14},(_,j)=>j*.2-1.6).some(out=>{
              const px=x+u*out,pz=z+v*out
              return stands(px,y,pz)||tileAt(px,pz)?.buildings.some(h=>!rata.roofs.has(String(h.id))&&Number(h.base)<y+.5&&Number(h.top)>y+.9&&h.rings.some(r=>inside(r[0],px,pz)))
            })
            parts.push({at:`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`,l:l/n,closed,path:path(x,y,z,u,v),drop:Math.max(...[.3,.6,1].map(out=>drop(x+u*out,y,z+v*out)))})
          }
        }
        if(!parts.length||parts.some(p=>p.drop<STEP)||!parts.some(p=>p.drop>HIGH))continue
        const open=parts.filter(p=>!p.closed),paved=parts.filter(p=>p.path).reduce((sum,p)=>sum+p.l,0)
        if(paved>1){
          if(open.length)ramps.push(open[0].at)
          continue
        }
        ends++
        if(uneven.has(name))continue
        // Kinks of the map at the corners are shorter.
        if(open.reduce((sum,p)=>sum+p.l,0)>2)wrong.push('open: '+open[0].at)
      }
    }
    for(const [a,b] of lines){
      if(a[2]!==undefined||b[2]!==undefined)continue
      fences++
      const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l,n=Math.ceil(l*2),where=`${name} at ${a.join(', ')}`
      const floor=(x:number,z:number)=>{
        const near=rim.reduce((p,q)=>Math.hypot(q[0]-x,q[2]-z)<Math.hypot(p[0]-x,p[2]-z)?q:p)[1],hit=rata.surface(x,z,near)
        return hit?.kind==='platform'?hit.y:undefined
      }
      const ys=Array.from({length:n+1},(_,k)=>floor(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n))
      // Some fences stand beside a platform.
      if(ys[0]===undefined||ys[n]===undefined)continue
      const at=(k:number):[number,number]=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]
      if(ys.some((y,k)=>y===undefined||!stands(at(k)[0],y,at(k)[1],1.2,1.3)||!stands(at(k)[0],y,at(k)[1],.1,.2)))wrong.push('off the floor: '+where)
      // A long one at the back of a platform may stand on level ground.
      if(l>14)continue
      // Behind it nobody can walk on, on one side.
      const ways=[-1,1].map(side=>Array.from({length:n},(_,k)=>{
        const x=a[0]+(b[0]-a[0])*(k+.5)/n,z=a[1]+(b[1]-a[1])*(k+.5)/n
        return Math.max(...[.3,.6,1,1.4,1.8].map(out=>drop(x-v*side*out,ys[k]??0,z+u*side*out)))
      }).filter(d=>d<STEP).length/2)
      const paths=[-1,1].some(side=>Array.from({length:n},(_,k)=>path(a[0]+(b[0]-a[0])*(k+.5)/n,ys[k]??0,a[1]+(b[1]-a[1])*(k+.5)/n,-v*side,u*side)).filter(Boolean).length/2>1)
      if(paths)wrong.push('across a path: '+where)
      if(Math.min(...ways)>=1)wrong.push('across a way: '+where)
    }
  }
  t.diagnostic(`${ends} ends above the ground, ${fences} fences, ${ramps.length} ends with paving behind them: ${ramps.join('; ')}`)
  assert(ends>=4)
  assert.deepEqual(wrong,[])
})

test('people walk between the street and the platform on every ramp',{skip},t=>{
  const {paths,rata,ground,tileAt}=world()
  if(!rata||!paths.rata||!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  const STEP=.41,wrong:string[]=[],near=new Set<string>(),here=ramps.filter(r=>paths.rata?.islands.some(i=>i.ids.includes(r.deck)))
  const tracks=[...paths.rata.lines.map(l=>l.points),...Object.values(paths.routes).flatMap(r=>!r.vehicle&&r.points?[r.points]:[])]
  for(const {id,width,line,top,foot} of here){
    const [ax,az]=line[0],[bx,bz]=line[line.length-1]
    rata.update({},{x:ax,y:top+2,z:az})
    const stands=uprights(rata),length=line.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-line[i][0],p[1]-line[i][1]),0)
    // A crossing of a tram track must stay level and clear of ramp railings too.
    for(const points of tracks)for(const [i,q] of points.entries()){
      const p=points[i-1]
      if(!p||Math.hypot(q[0]-ax,q[2]-az)>60)continue
      for(const [k,b] of line.entries()){
        const a=line[k-1]
        if(!a)continue
        for(let f=0;f<=1;f+=.1){
          const x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f,l=Math.hypot(q[0]-p[0],q[2]-p[2]),u=((x-p[0])*(q[0]-p[0])+(z-p[2])*(q[2]-p[2]))/l/l
          if(u>=0&&u<=1&&Math.abs(q[1]-top)<4&&Math.abs((x-p[0])*(q[2]-p[2])-(z-p[2])*(q[0]-p[0]))/l<1.9+width/2)near.add(id)
        }
      }
    }
    if((top-foot)/length>.13)wrong.push(`${id} is steep: ${((top-foot)/length*100).toFixed(1)} %`)
    // From the platform to the street, in three lanes.
    const out=(p:readonly [number,number],q:readonly [number,number])=>{const l=Math.hypot(p[0]-q[0],p[1]-q[1]);return [p[0]+(p[0]-q[0])/l*.8,p[1]+(p[1]-q[1])/l*.8] as const}
    const way=[out(line[0],line[1]),...line,out(line[line.length-1],line[line.length-2])]
    for(const lane of [-.6,0,.6]){
      const path=way.slice(1).flatMap((b,i)=>{
        const a=way[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(l/.2)
        return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n-(b[1]-a[1])/l*lane,a[1]+(b[1]-a[1])*k/n+(b[0]-a[0])/l*lane] as const)
      })
      for(const [x,z] of path)tileAt(x,z)
      for(const [name,steps] of [['down',path],['up',[...path].reverse()]] as const){
        if(!lane&&name==='down'&&rata.surface(path[0][0],path[0][1],top)?.kind!=='platform')wrong.push(id+' does not begin on the platform')
        let y=name==='down'?top:ground.surface(steps[0][0],steps[0][1],foot).y
        for(const [x,z] of steps){
          const hit=ground.surface(x,z,y),house=tileAt(x,z)?.buildings.find(h=>!rata.roofs.has(String(h.id))&&Number(h.base)<hit.y+1.9&&Number(h.top)>hit.y+.5&&h.rings.some(r=>inside(r[0],x,z)))
          const fault=Math.abs(hit.y-y)>STEP?`a step from ${y.toFixed(2)} to ${hit.y.toFixed(2)}`:hit.blocked?'blocked':house?'house '+house.id:stands(x,hit.y,z,.5,1.8)?'something stands there':''
          if(fault){wrong.push(`${id} ${name}: ${fault} at ${x.toFixed(1)}, ${z.toFixed(1)}`);break}
          y=hit.y
        }
        if(Math.abs(y-(name==='down'?ground.surface(bx,bz,foot).y:top))>.35)wrong.push(`${id} ${name} ends at ${y.toFixed(2)}`)
      }
    }
  }
  t.diagnostic(`${here.length} ramps`)
  assert.deepEqual([...near],[],'too near a track')
  assert(here.length>=15)
  assert.deepEqual(wrong,[])
})

test('no grass grows through a Metro platform that is drawn lower than the map says',()=>{
  const [x,z]=[37*192,-24*192],dim=196
  // A lawn at a height of 5.2 metres under the whole tile.
  const tile={key:'37_-24',i:37,k:-24,x,z,dim,factor:1,h:new Int16Array(193*193).fill(520),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const i=Math.floor((x+90)/CELL),k=Math.floor((z+90)/CELL),mid=(i+.5)*CELL
  const station=(deck:number)=>[{id:'s',fi:'',sv:'',entrances:[],
    platform:[[mid,deck,z],[x+192,deck,z],[x+192,deck,z+192],[mid,deck,z+192]] as [number,number,number][]}]
  const roots=(deck:number)=>{
    const {n,root}=sow(tile,i,k,[],(x,z,y)=>platformOver(station(deck),x,z,y))
    return Array.from({length:n},(_,j)=>root[4*j])
  }
  for(const deck of [5.1,5.2,5.4,5.7]){
    assert.equal(roots(deck).filter(at=>at>mid).length,0,`${deck} m`)
    assert.ok(roots(deck).filter(at=>at<mid-1).length>100,'The lawn beside it stays')
  }
  // Grass far under a high platform, and above a tunnel, is out of its way.
  for(const deck of [-16,8])assert.ok(roots(deck).filter(at=>at>mid).length>100,`${deck} m`)
})

test('no grass grows through the Metro platforms of the city',{skip:!geometryDir&&'No Metro geometry'},t=>{
  const {ground,tileAt}=world(),{pack,parse}=releasedPack(),{stations}=gradePrototype(parse(pack))
  let places=0
  for(const {platform,platforms=[platform],fi} of stations)for(const rim of platforms){
    const [xs,zs]=[rim.map(p=>p[0]),rim.map(p=>p[2])],deck=rim[0][1],cells=new Set<string>()
    for(let x=Math.min(...xs);x<=Math.max(...xs);x+=2)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=2){
      const tile=contains(x,z,rim,2)&&tileAt(x,z),at=tile&&localSurface(tile,x,z)
      if(at&&at.id<=3&&at.y>deck-TALL&&at.y<deck+.3)cells.add(Math.floor(x/CELL)+' '+Math.floor(z/CELL))
    }
    for(const cell of cells){
      const [i,k]=cell.split(' ').map(Number),tile=tileAt((i+.5)*CELL,(k+.5)*CELL)
      if(!tile)continue
      places++
      const {n,root}=sow(tile,i,k,[],(x,z,y)=>platformOver(stations,x,z,y)??ground.surface(x,z,y))
      for(let j=0;j<4*n;j+=4)assert.ok(!contains(root[j],root[j+2],rim,2)||root[j+1]<deck-TALL,`${fi}: grass at ${root[j].toFixed(1)}, ${root[j+2].toFixed(1)}`)
    }
  }
  t.diagnostic(places+' cells with lawn under the paving')
  assert.ok(places>3)
})

test('a cell whose ground is looked up over several frames grows the same grass',()=>{
  const [x,z]=[37*192,-24*192],dim=196
  const tile={key:'37_-24',i:37,k:-24,x,z,dim,factor:1,h:new Int16Array(193*193).fill(520),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const i=Math.floor((x+90)/CELL),k=Math.floor((z+90)/CELL),gone=(px:number)=>px<(i+.5)*CELL,walked=()=>undefined
  const whole=sow(tile,i,k,[],walked as never,gone),taken=new Uint8Array((CELL/.5+3)**2)
  let done=0
  while(done<taken.length)done=survey(tile,i,k,gone,taken,done,performance.now()+.02)
  const parts=sow(tile,i,k,[],walked as never,()=>{throw Error('Asked again')},taken)
  assert.ok(whole.n>100)
  assert.equal(parts.n,whole.n)
  assert.deepEqual(parts.root,whole.root)
})

test('reed clumps straddle the low meadow bank but leave inland turf short',()=>{
  const dim=196,h=new Int16Array(193**2).fill(34)
  const tile={key:'0_0',i:0,k:0,x:0,z:0,dim,factor:1,h,ground:new Uint8Array(dim*dim).fill(1),
    blocked:new Uint8Array(Math.ceil(193**2/8)),props:[]} as unknown as Tile
  const inland=sow(tile,1,1,[],()=>null)
  for(let z=0;z<193;z++)h.fill(-160,z*193+24,(z+1)*193)
  const {root,kind,n}=sow(tile,1,1,[],()=>null)
  let water=0,bank=0,gap=0
  for(let j=0;j<n;j++){
    assert(inland.kind[2*j]<.31)
    if(kind[2*j]>.31){
      assert(root[4*j]>21)
      if(root[4*j+1]<0)water++
      else bank++
    }else if(root[4*j]>22&&root[4*j]<23)gap++
  }
  assert(water>0&&bank>0&&gap>0)
  assert(n<=inland.n)
})

test('grass above a tunnel waits only when all neighbouring ground is beyond the fade',()=>{
  const h=new Int16Array(193*193).fill(1000)
  const tile={x:192,z:-192,h} as Tile
  const i=192/CELL+1,k=-192/CELL+1
  assert.ok(aboveReach(tile,i,k,2,6))
  assert.equal(aboveReach(tile,i,k,3,6),false)
  h[(CELL-1)*193+2*CELL+1]=850
  assert.equal(aboveReach(tile,i,k,2,6),false)
})
