import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,InstancedMesh,Mesh,Triangle,Vector3} from 'three'
import {CELL,sow} from '../web/town/flora/blades.js'
import {section} from '../web/town/bridges/profile.js'
import {Ground,hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'
import {createRata} from '../web/stations/rail/index.js'
import {coastIslands} from '../web/stations/rail/coast.js'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {alongRim,brinks} from '../web/stations/rail/platform-brinks.js'
import {plainSides} from '../web/stations/rail/platform-edge.js'
import {openPlatform,type Platform} from '../web/stations/rail/platform-ground.js'

// City checks unpack the city in web/city.
const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(`${city}/${name}.rc`)).toString())
const skip=!existsSync(city+'/paths.rc')&&'No local city'
type Island=Parameters<typeof coastIslands>[0][number]&{seams?:number[]}
type Paths={rata?:{islands:Island[],lines:{points:[number,number,number][]}[]},yard?:YardData,routes:Record<string,unknown>}
/** The tallest blade, and a floor this much higher hides it. */
const TALL=.55

function world(){
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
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
    if(rata)cuts.set(tile,rata.fitGround(tile).removed)
    ground.tiles.set(key,tile)
    return tile
  }
  return {paths,rata,ground,tileAt,cuts}
}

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
  const {paths,tileAt,cuts}=world()
  if(!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  let looked=0
  const wrong=new Set<string>()
  for(const {name,walks=[]} of coastPlan)for(const {id,line:[a,b],dug} of walks){
    if(typeof dug!=='number')continue
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l
    for(let along=.5;along<l-.5;along+=.25)for(let side=.1-dug/2;side<dug/2-.1;side+=.1){
      const x=a[0]+u*along-v*side,z=a[1]+v*along+u*side,tile=tileAt(x,z)
      assert(tile)
      looked++
      if(!cuts.get(tile)?.(x,z))wrong.add(`${name} ${id} at ${along} m`)
    }
  }
  assert(looked>1000)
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
  return (x:number,y:number,z:number)=>{
    box.min.set(x-.11,y+.45,z-.11);box.max.set(x+.11,y+.95,z+.11)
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

test('a fence stands where a platform ends high above the ground, and nowhere else',{skip},t=>{
  const {paths,rata,ground,tileAt,cuts}=world()
  if(!rata||!paths.rata||!paths.routes['A-0'])return t.skip('no city with trains on the coast line')
  // Nobody can step down more than .41 m, so a fence from HIGH closes no way. Under FREE people walk across.
  const HIGH=.7,FREE=.3
  const islands=coastIslands<Island>(paths.rata.islands),rails=paths.rata.lines.map(line=>line.points)
  /** How far below a place on the platform it goes on, a little way out from the edge. */
  const drop=(x:number,y:number,z:number,u:number,v:number)=>Math.max(...[.3,.6,1].map(out=>{
    const px=x+u*out,pz=z+v*out,tile=tileAt(px,pz),floor=rata.surface(px,pz,y)
    if(floor)return y-floor.y
    return !tile||cuts.get(tile)?.(px,pz)?9:y-localSurface(tile,px,pz).y
  }))
  const open:string[]=[],shut:string[]=[]
  let looked=0,fenced=0
  for(const {name,decks} of coastPlan){
    const own=decks.flatMap(id=>islands.filter(i=>i.ids.includes(id))),rim=own.flatMap(i=>i.points)
    const middle=(k:0|2)=>rim.reduce((sum,p)=>sum+p[k],0)/rim.length
    rata.update({},{x:middle(0),y:rim[0][1]+2,z:middle(2)})
    const stands=uprights(rata)
    for(const [n,{points,seams}] of own.entries()){
      const plain=new Set(plainSides(points,rails))
      const turn=Math.sign(points.slice(1).reduce((sum,b,i)=>sum+points[i][0]*b[2]-b[0]*points[i][2],0))
      let run=0
      for(const [i,b] of points.slice(1).entries()){
        const a=points[i],l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=turn*(b[2]-a[2])/l,v=-turn*(b[0]-a[0])/l,parts=Math.max(1,Math.round(l*2))
        if(l<.01)continue
        for(let k=0;k<parts;k++){
          const [x,y,z]=[0,1,2].map(j=>a[j]+(b[j]-a[j])*(k+.5)/parts)
          looked+=l/parts
          const closed=()=>Array.from({length:9},(_,j)=>j*.2-.6).some(out=>{
            const px=x+u*out,pz=z+v*out
            return stands(px,y,pz)||tileAt(px,pz)?.buildings.some(h=>Number(h.base)<y+.5&&Number(h.top)>y+.9&&h.rings.some(r=>inside(r[0],px,pz)))
          })
          run=plain.has(i)&&!seams?.includes(i)&&drop(x,y,z,u,v)>HIGH&&!closed()?run+l/parts:0
          if(run>=1)open.push(`${name} ${decks[n]} at ${x.toFixed(1)}, ${z.toFixed(1)}`)
        }
      }
      let way=0
      for(const brink of brinks[decks[n]]??[])for(const [a,b] of alongRim(points,brink)){
        const l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=turn*(b[2]-a[2])/l,v=-turn*(b[0]-a[0])/l,parts=Math.max(1,Math.round(l*2))
        fenced+=l
        for(let k=0;k<parts;k++){
          const [x,y,z]=[0,1,2].map(j=>a[j]+(b[j]-a[j])*(k+.5)/parts)
          // The fence stands a little inside the edge.
          way=drop(x+u*.12,y,z+v*.12,u,v)<FREE?way+l/parts:0
          if(way>=1)shut.push(`${name} ${decks[n]} at ${x.toFixed(1)}, ${z.toFixed(1)}`)
        }
      }
    }
  }
  t.diagnostic(`${looked.toFixed()} m of edges, ${fenced.toFixed()} m of fences`)
  assert(looked>5000)
  assert.deepEqual({open:open.slice(0,20),shut:shut.slice(0,20)},{open:[],shut:[]})
})
