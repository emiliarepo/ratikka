// Measure ground, decks, buildings and station models against the outline of a train
// along the whole of I and P: node qa/rail-clearance.mjs [web folder or city folder] [--json]
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Box3,Mesh,Triangle,Vector3} from 'three'
import type {Object3D} from 'three'
import {asRecord,loadWeb} from './bridge-walks.mjs'
import type {hydrate as hydrateFn} from '../web/town/ground/spatial.js'
import type {createRata as createFn} from '../web/stations/rail/index.js'

export type Point=readonly [number,number,number]
export interface Obstacle {what:string;triangle:readonly number[]}
export interface Hit {what:string;from:number;to:number;at:[number,number,number];reach:number}

// A train is 3.2 m wide. Platforms may come up to its side, and ballast lies below it.
const half=1.5,low=.3,high=4.3,pace=2,cell=8

export class Obstacles{
  private cells=new Map<string,Obstacle[]>()
  add(what:string,corners:ArrayLike<number>){
    for(let k=0;k+8<corners.length;k+=9){
      const triangle=Array.from({length:9},(_,i)=>corners[k+i])
      const row={what,triangle},xs=[0,3,6].map(i=>triangle[i]/cell),zs=[2,5,8].map(i=>triangle[i]/cell)
      for(let i=Math.floor(Math.min(...xs));i<=Math.floor(Math.max(...xs));i++)
        for(let j=Math.floor(Math.min(...zs));j<=Math.floor(Math.max(...zs));j++){
          const key=i+'_'+j,list=this.cells.get(key)
          if(list)list.push(row)
          else this.cells.set(key,[row])
        }
    }
  }
  near(x:number,z:number){
    const found=new Set<Obstacle>(),[i,j]=[x,z].map(v=>Math.floor(v/cell))
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const row of this.cells.get(a+'_'+b)??[])found.add(row)
    return found
  }
}

/** How close to the middle of the track a triangle comes, at the height of a train. */
function nearest({a,b,c}:Triangle){
  let row=[a,b,c].map(v=>v.clone())
  // Keep the part between the floor and the roof of the outline, and beside it.
  for(const [axis,sign,limit] of [['y',1,low],['y',-1,-high],['z',1,-pace/2],['z',-1,-pace/2]] as const)
    row=row.flatMap((p,i)=>{
      const q=row[(i+1)%row.length],d=sign*p[axis]-limit,e=sign*q[axis]-limit
      return [...d>=0?[p]:[],...d*e<0?[p.clone().lerp(q,d/(d-e))]:[]]
    })
  const xs=row.map(p=>p.x)
  return Math.min(...xs)<=0&&Math.max(...xs)>=0?0:Math.min(half,...xs.map(Math.abs))
}

/** Everything that reaches into the outline of a train on this track. */
export function clearance(track:readonly Point[],obstacles:Obstacles,ground:(x:number,z:number)=>number):Hit[]{
  const hits:Hit[]=[],box=new Box3(new Vector3(-half,low,-pace/2),new Vector3(half,high,pace/2)),t=new Triangle()
  let along=0
  for(let i=1;i<track.length;i++){
    const [a,b]=[track[i-1],track[i]],length=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(!length)continue
    const tx=(b[0]-a[0])/length,tz=(b[2]-a[2])/length
    for(let d=pace-along%pace;d<=length;d+=pace){
      const s=along+d,[x,y,z]=a.map((v,k)=>v+(b[k]-v)*d/length),seen=new Map<string,number>()
      if([-half,0,half].some(r=>ground(x-tz*r,z+tx*r)>y+low))seen.set('ground',half)
      for(const {what,triangle:q} of obstacles.near(x,z)){
        for(const [k,v] of [t.a,t.b,t.c].entries()){
          const dx=q[3*k]-x,dz=q[3*k+2]-z
          v.set(dz*tx-dx*tz,q[3*k+1]-y,dx*tx+dz*tz)
        }
        if(box.intersectsTriangle(t))seen.set(what,Math.max(seen.get(what)??0,half-nearest(t)))
      }
      for(const [what,reach] of seen){
        const last=hits.findLast(h=>h.what===what)
        if(last&&s-last.to<15){last.to=s;last.reach=Math.max(last.reach,reach)}
        else hits.push({what,from:s,to:s,at:[x,y,z],reach})
      }
    }
    along+=length
  }
  return hits
}

/** A wall from its top line down to its foot. */
export const panel=(p:Point,q:Point,foot:number)=>[...p,...q,p[0],foot,p[2],...q,q[0],foot,q[2],p[0],foot,p[2]]

const isPoints=(value:unknown):value is Point[]=>Array.isArray(value)&&value.every(p=>Array.isArray(p)&&p.length>2&&p.every(Number.isFinite))
const list=(value:unknown):unknown[]=>Array.isArray(value)?value:[]

async function audit(web:string,city:string){
  // Station signs measure their text. Their drawing does not matter here.
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>pen})}})
  const {hydrate}=await loadWeb<{hydrate:typeof hydrateFn}>(web,'town/ground/spatial.js','hydrate')
  const {createRata}=await loadWeb<{createRata:typeof createFn}>(web,'stations/rail/index.js','createRata')
  const {cityReplacements}=await loadWeb<{cityReplacements:(jokeri:boolean)=>Iterable<string>}>(web,'town/landmarks/replacements.js','cityReplacements')
  const {replacedWays}=await loadWeb<{replacedWays:readonly string[]}>(web,'town/landmarks/redi/index.js','replacedWays')
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(join(city,name+'.rc'))).toString())
  const paths=asRecord(read('paths'),'paths.rc'),data=asRecord(paths.rata,'railway'),obstacles=new Obstacles()
  const rata=createRata(paths)
  if(!rata)throw new Error('The city has no railway')
  rata.group.updateMatrixWorld(true)
  // The game draws these itself, from models made for them.
  const own=new Set([...cityReplacements(!!asRecord(paths.routes,'routes')['15-0']),...rata.shells])
  const v=new Vector3()
  rata.group.traverse((o:Object3D)=>{
    if(!(o instanceof Mesh)||'isInstancedMesh' in o)return
    const {position}=o.geometry.attributes,index=o.geometry.index,out=new Float64Array((index?.count??position.count)*3)
    for(let i=0;i<out.length/3;i++)v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(o.matrixWorld).toArray(out,3*i)
    obstacles.add('station '+(o.name||o.parent?.name||'model'),out)
  })
  for(const value of list(paths.crossings)){
    const deck=asRecord(value,'deck'),name='deck '+String(deck.way),depth=Number(deck.depth)||0
    if(paths.pasila&&replacedWays.includes(String(deck.way)))continue
    for(const face of list(deck.faces)){
      const corners=list(face)[2]
      if(Array.isArray(corners)&&corners.every(Number.isFinite))for(const drop of [0,depth])
        obstacles.add(name,corners.map((n:number,i)=>i%3===1?n-drop:n))
    }
    for(const wall of list(deck.walls)){
      // The third entry is the height of the wall's foot.
      const [a,b,foot]=list(wall)
      if(isPoints([a,b])&&typeof foot==='number')obstacles.add(name,panel(...[a,b] as [Point,Point],foot))
    }
  }
  const tiles=new Map<string,ReturnType<typeof hydrate>|null>()
  const tile=(x:number,z:number)=>{
    const key=Math.floor(x/192)+'_'+Math.floor(z/192)
    let row=tiles.get(key)
    if(row===undefined){
      row=existsSync(join(city,'tiles',key+'.rc'))?hydrate(read('tiles/'+key)):null
      if(row)for(const b of row.buildings)if(!own.has(b.id)){
        const {tri}=b,{x:left,z:top}=row
        // Corners count in centimetres from the middle of the tile.
        obstacles.add('building '+b.id,Float64Array.from(tri,(n,i)=>n*.01+(i%3===0?left+96:i%3===2?top+96:0)))
      }
      tiles.set(key,row&&{...row,buildings:[],props:[],plants:[]})
    }
    return row
  }
  const airport=data.airportTunnel?asRecord(data.airportTunnel,'airport tunnel'):{}
  const rooms=['airport','aviapolis'].map(name=>airport[name])
  // The ground over tunnels and rock stations stays. Their own models are measured instead.
  const bores=[...list(airport.tubes),...rooms,...list(data.kivisto),data.rockStation,
    ...list(data.tunnels).map(t=>asRecord(t,'tunnel').points)].filter(isPoints)
  const under=(x:number,z:number)=>bores.some(line=>line.some((b,i)=>{
    if(!i)return false
    const a=line[i-1],u=b[0]-a[0],v=b[2]-a[2],t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[2])*v)/(u*u+v*v||1)))
    return Math.hypot(x-a[0]-t*u,z-a[2]-t*v)<12
  }))
  const ground=(x:number,z:number)=>{
    const t=tile(x,z)
    if(!t||under(x,z))return -Infinity
    const u=x-t.x,w=z-t.z,i=Math.min(191,Math.floor(u)),j=Math.min(191,Math.floor(w)),k=j*193+i,p=u-i,q=w-j,{h}=t
    return .01*(p+q<=1?h[k]+p*(h[k+1]-h[k])+q*(h[k+193]-h[k]):h[k+194]+(1-p)*(h[k+193]-h[k+194])+(1-q)*(h[k+1]-h[k+194]))
  }
  const routes=asRecord(paths.routes,'routes'),report:Record<string,Hit[]>={}
  for(const key of ['I-0','P-0']){
    const {points}=asRecord(routes[key],key)
    if(!isPoints(points))throw new Error('Bad route '+key)
    for(const [x,,z] of points)tile(x,z)
    report[key]=clearance(points,obstacles,ground)
  }
  return report
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const arg=process.argv.slice(2).find(a=>!a.startsWith('--')),web=resolve(import.meta.dirname,'../web')
  const city=resolve(arg??join(web,'city')),report=await audit(web,existsSync(join(city,'paths.rc'))?city:join(city,'city'))
  if(process.argv.includes('--json'))console.log(JSON.stringify(report))
  let bad=0
  for(const [key,hits] of Object.entries(report))for(const h of hits){
    bad++
    if(!process.argv.includes('--json'))console.log(key,h.what,'at',Math.round(h.from)+'..'+Math.round(h.to),'m, in by',h.reach.toFixed(2),'at',h.at.map(v=>v.toFixed(1)).join(','))
  }
  console.error(bad?`${bad} places reach into the outline of a train`:'I and P are clear')
  process.exitCode=bad?1:0
}
