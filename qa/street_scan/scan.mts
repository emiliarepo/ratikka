// Look around from every few metres of the mapped ways: node qa/street_scan/scan.mjs CITY JOB.json LIBRARY [PAUSE FILE...]
// JOB holds {ways:[id, bridge, [x, z, ...]], step, stands:FILE}. FILE gets where one stands:
// x, z, height, number of the way, and the largest jump of the ground before the next place.
// Prints one JSON row for each place that looks broken, then the cost.
// With {eyes:[[x, y, z], ...], pictures:FOLDER} it draws those places instead, 512 pixels for each quarter.
// It waits while one of the PAUSE FILEs exists, so that speed tests have the graphics chip for themselves.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {list,numbers,record} from '../waychecks/paths.mjs'
import {World} from '../world/ground.mjs'
import {occupied} from '../../web/town/buildings/walls.js'
import {cellKey,localSurface,type Tile} from '../../web/town/ground/spatial.js'
import {FACES,FAULTS,Gpu,REACH,VIEWS,type Found,type Run,type View} from './gpu.mjs'
import {BLOCK,BLOCKS,OUT,Scene} from './scene.mjs'
import {encloses,follow,strays} from './shell.mjs'

const [,,city,file,library,...pause]=process.argv,ROOM=48,PICTURE=512,EYE=1.6,SIZE=192
const job=JSON.parse(readFileSync(file,'utf8')) as {ways:[id:string,bridge:0|1,line:number[]][];step:number;stands?:string;eyes?:number[][];pictures?:string}
const spent:Record<string,number>={}
function clock<R>(name:string,run:()=>R):R{
  const from=performance.now()
  try{return run()}finally{spent[name]=(spent[name]??0)+performance.now()-from}
}

/** Eyes along the ways, each with the next place: x, z, next x, next z, way. */
function eyes(){
  const out:number[]=[]
  for(const [n,[,,p]] of job.ways.entries())for(let i=2;i<p.length;i+=2){
    const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/job.step))
    for(let k=0;k<count;k++)out.push(p[i-2]+dx*k/count,p[i-1]+dz*k/count,p[i-2]+dx*(k+1)/count,p[i-1]+dz*(k+1)/count,n)
  }
  const all=Float64Array.from(out),count=all.length/5,order=new Uint32Array(count).map((_,i)=>i),key=new Float64Array(count)
  // Snake through bands of four tiles, and through each tile block by block.
  for(let n=0;n<count;n++){
    const x=all[5*n],z=all[5*n+1],i=Math.floor(x/SIZE),k=Math.floor(z/SIZE),band=Math.floor(k/4)
    const block=Math.floor((x-i*SIZE)/BLOCK)+BLOCKS*Math.floor((z-k*SIZE)/BLOCK)
    key[n]=((band+500)*2000+(band&1?-i:i)+1000)*256+(k-band*4)*64+block
  }
  order.sort((a,b)=>key[a]-key[b])
  return {all,order}
}

type Resident={slot:number;solid?:{buffer:GPUBuffer;starts:Uint32Array};used:number}
class Scanner{
  private readonly resident=new Map<string,Resident>()
  private readonly free=Array.from({length:ROOM},(_,i)=>i)
  private batch=1
  private views:View[]=[]
  private about:number[]=[]
  private queue:Promise<void>[]=[]
  private readonly checked=new Set<string>()
  tiles=0;seen=0;corners=0
  constructor(readonly world:World,readonly scene:Scene,readonly gpu:Gpu,readonly say:(way:number,view:View,found:(Found|undefined)[])=>void){}

  private load(i:number,k:number):Resident|undefined{
    const key=i+'_'+k,old=this.resident.get(key)
    if(old){
      old.used=this.batch
      this.resident.delete(key)
      this.resident.set(key,old)
      return old
    }
    const tile=clock('unpack',()=>this.world.tile((i+.5)*SIZE,(k+.5)*SIZE))
    if(!tile)return
    let slot=this.free.pop()
    if(slot===undefined){
      const [first,row]=this.resident.entries().next().value!
      if(row.used===this.batch)throw Error('Too many tiles in one batch')
      this.resident.delete(first)
      row.solid?.buffer.destroy()
      slot=row.slot
    }
    if(!this.checked.has(key)){
      this.checked.add(key)
      clock('walls',()=>robbed(tile))
    }
    const solid=clock('build',()=>this.scene.solids(tile))
    const row:Resident={slot,used:this.batch}
    clock('upload',()=>{
      this.gpu.setGround(row.slot,tile.x,tile.z,this.scene.ground(tile))
      if(solid)row.solid={buffer:this.gpu.triangles(solid.data),starts:solid.starts}
    })
    this.tiles++
    this.resident.set(key,row)
    return row
  }
  private around(x:number,z:number,each:(i:number,k:number)=>void){
    for(let k=Math.floor((z-REACH)/SIZE);k<=Math.floor((z+REACH)/SIZE);k++)
      for(let i=Math.floor((x-REACH)/SIZE);i<=Math.floor((x+REACH)/SIZE);i++)each(i,k)
  }
  async add(view:View,way:number){
    // The end of a band can lie far from the start of the next one.
    const first=this.views[0]
    if(first&&Math.max(Math.abs(first.x-view.x),Math.abs(first.z-view.z))>SIZE*8)await this.flush()
    this.around(view.x,view.z,(i,k)=>this.load(i,k))
    this.views.push(view)
    this.about.push(way)
    if(this.views.length===VIEWS)await this.flush()
  }
  private runs(){
    const land:Run[]=[],rest:Run[]=[]
    for(const [n,{x,z}] of this.views.entries())this.around(x,z,(i,k)=>{
      const row=this.resident.get(i+'_'+k)
      if(!row)return
      const px=x-i*SIZE,pz=z-k*SIZE,low=(v:number)=>Math.max(0,Math.floor((v-REACH-OUT)/BLOCK)),high=(v:number)=>Math.min(BLOCKS-1,Math.floor((v+REACH+OUT)/BLOCK))
      for(let f=0;f<FACES;f++){
        const slice=n*FACES+f,solid=row.solid
        const near=(a:number,b:number)=>{
          const l=a*BLOCK-OUT-px,r=l+BLOCK+2*OUT,t=b*BLOCK-OUT-pz,u=t+BLOCK+2*OUT
          if(Math.max(l,-r,0)**2+Math.max(t,-u,0)**2>REACH*REACH)return false
          // Each picture sees a quarter of the way round: in front, and not further aside than in front.
          return f===0?-t>=Math.max(l,-r):f===1?r>=Math.max(t,-u):f===2?u>=Math.max(l,-r):-l>=Math.max(t,-u)
        }
        for(let b=low(pz);b<=high(pz);b++)for(let a=low(px),end=high(px);a<=end;a++){
          if(!near(a,b))continue
          const from=a
          while(a<end&&near(a+1,b))a++
          land.push({slice,from:(from+BLOCKS*b)*BLOCK*BLOCK*6,count:(a-from+1)*BLOCK*BLOCK*6,slot:row.slot})
          if(!solid)continue
          const start=solid.starts[from+BLOCKS*b],count=solid.starts[a+BLOCKS*b+1]-start
          if(count)rest.push({slice,from:start,count,slot:row.slot,buffer:solid.buffer})
        }
        if(solid){
          const start=solid.starts[BLOCKS*BLOCKS],count=solid.starts[BLOCKS*BLOCKS+1]-start
          if(count)rest.push({slice,from:start,count,slot:row.slot,buffer:solid.buffer})
        }
      }
    })
    return [...land,...rest]
  }
  async flush(){
    const {views,about}=this
    if(!views.length)return
    this.views=[]
    this.about=[]
    const keep=this.views
    this.views=views
    const runs=clock('sort',()=>this.runs())
    this.views=keep
    for(const run of runs)this.corners+=run.count
    clock('submit',()=>{
      const cells=[...this.resident].filter(([,row])=>row.used===this.batch).map(([key,row])=>[...key.split('_').map(Number),row.slot])
      const west=Math.min(...cells.map(c=>c[0])),north=Math.min(...cells.map(c=>c[1])),wide=Math.max(...cells.map(c=>Math.max(c[0]-west,c[1]-north)))+1
      if(wide>64)throw Error('The places of a batch lie too far apart')
      const slots=new Int32Array(3+wide*wide).fill(-1)
      slots.set([west,north,wide])
      for(const [i,k,slot] of cells)slots[3+i-west+(k-north)*wide]=slot
      this.gpu.setSlots(slots)
      this.queue.push(this.gpu.scan(views,runs).then(rows=>rows.forEach((found,n)=>this.say(about[n],views[n],found))))
    })
    this.seen+=views.length
    this.batch++
    if(this.queue.length>3)await this.queue.shift()
    if(!(this.batch%16))await this.rest()
  }
  private async rest(){
    if(!pause.some(f=>existsSync(f)))return
    await this.done()
    const from=performance.now()
    while(pause.some(f=>existsSync(f)))await sleep(3000)
    spent.paused=(spent.paused??0)+performance.now()-from
  }
  async begin(){await this.rest()}
  async done(){
    await Promise.all(this.queue)
    this.queue=[]
  }
}

/** Houses that lose walls: the map cuts a triangle, and what it draws instead belongs to another one. */
function robbed(tile:Tile){
  const x=tile.x+SIZE/2,z=tile.z+SIZE/2
  for(const {id,tri,renderTri,renderSource} of tile.buildings){
    const lost=renderTri&&renderSource?strays(tri,renderTri,renderSource):[]
    if(!lost.length)continue
    const {middle:[a,b,c],normal:[u,,w]}=lost.reduce((p,q)=>q.area>p.area?q:p),flat=Math.hypot(u,w)||1
    const at=[x+a/100,b/100,z+c/100],ex=at[0]+12*u/flat,ez=at[2]+12*w/flat,below=world.ground.tiles.get(cellKey(ex,ez))
    process.stdout.write(JSON.stringify({t:'house',house:id,triangles:lost.length,area:r(lost.reduce((sum,s)=>sum+s.area,0)/1e4),at:at.map(r),
      eye:[r(ex),r((below?localSurface(below,ex,ez).y:b/100)+EYE),r(ez)]})+'\n')
  }
}

/** Heights of all decks over a place, from the lowest up. A question for one height finds only the deck near it. */
function decks(world:World,x:number,z:number,bare:number){
  const top=world.ground.bridge(x,z,NaN),out=top===undefined?[]:[top]
  if(top!==undefined)for(let y=bare-3;y<Math.max(top,bare+12)+3;y+=3){
    const deck=world.ground.bridge(x,z,y)
    if(deck!==undefined&&!out.some(o=>Math.abs(o-deck)<.5))out.push(deck)
  }
  return out.sort((a,b)=>a-b)
}
/** Height of the nearest place of the same way where there is no choice between levels. */
function beside(world:World,all:Float64Array,n:number,bridge:0|1){
  for(let far=1;far<=12;far++)for(const m of [n-far,n+far]){
    const [x,z,,,way]=all.subarray(5*m,5*m+5)
    if(m<0||way!==all[5*n+4])continue
    const tile=world.tile(x,z)
    if(!tile)continue
    const {y}=localSurface(tile,x,z),over=decks(world,x,z,y)
    if(!over.length)return y
    if(bridge&&over.length===1)return over[0]
  }
}
/** Largest jump of the ground from metre to metre on the way to the next place, and where. */
function jump(p:Float64Array,at:(x:number,z:number)=>number|undefined){
  const [x,z,u,v]=p,count=Math.max(1,Math.round(Math.hypot(u-x,v-z)))
  let size=0,where=[x,0,z],last=at(x,z)
  for(let k=1;k<=count;k++){
    const a=x+(u-x)*k/count,b=z+(v-z)*k/count,y=at(a,b)
    if(y!==undefined&&last!==undefined&&Math.abs(y-last)>size){size=Math.abs(y-last);where=[a,Math.max(y,last),b]}
    last=y
  }
  return {size,where}
}
/** Ground that stands above the rails within the width of a vehicle. The map source decides later whether a tunnel is there. */
function buried(world:World){
  const lines=world.paths.rata,tracks:[string,readonly (readonly number[])[]][]=Object.entries(world.routes).map(([name,route])=>[name,route.points])
  for(const line of record(lines)&&list(lines.lines)?lines.lines:[])if(record(line)&&list(line.points))tracks.push(['railway',line.points.filter(numbers)])
  const seen=new Set<string>(),out:{key:number;name:string;x:number;y:number;z:number;nx:number;nz:number}[]=[]
  for(const [name,p] of tracks)for(let i=1;i<p.length-1;i++){
    const [x,y,z]=p[i],key=Math.round(x)+' '+Math.round(z)
    if(seen.has(key))continue
    seen.add(key)
    const dx=p[i+1][0]-p[i-1][0],dz=p[i+1][2]-p[i-1][2],long=Math.hypot(dx,dz)||1
    out.push({key:Math.floor(x/SIZE)*4096+Math.floor(z/SIZE),name,x,y,z,nx:-dz/long,nz:dx/long})
  }
  out.sort((a,b)=>a.key-b.key)
  for(const {name,x,y,z,nx,nz} of out){
    let high=0
    for(const side of [-1.4,0,1.4]){
      const tile=world.tile(x+nx*side,z+nz*side)
      if(tile)high=Math.max(high,localSurface(tile,x+nx*side,z+nz*side).y-y)
    }
    if(high>.8)process.stdout.write(JSON.stringify({t:'track',track:name,size:r(high),at:[x,y,z].map(r),eye:[r(x+nz*8),r(y+EYE),r(z-nx*8)]})+'\n')
  }
}

/** Where somebody on a way stands, or nothing below the ground, in a house, on water and between levels. */
function foot(world:World,x:number,z:number,bridge:0|1,beside:()=>number|undefined){
  const tile=world.tile(x,z),y=level(world,x,z,bridge,beside)
  if(!tile||y===undefined||y!==localSurface(tile,x,z).y)return y
  const {id}=localSurface(tile,x,z)
  if(id===255||y<.25||tile.walls&&occupied(tile as Tile&{walls:NonNullable<Tile['walls']>},x,z))return
  return y
}
/** The deck or the ground, whichever the way follows. */
function level(world:World,x:number,z:number,bridge:0|1,beside:()=>number|undefined){
  const tile=world.tile(x,z)
  if(!tile)return
  const {y}=localSurface(tile,x,z),over=decks(world,x,z,y)
  return over.length?follow(y,over,!!bridge,bridge&&over.length===1?undefined:beside()):y
}

/** A wall of the city's own models can face the wrong way. The game draws both sides, so only the back of a wall seen from within is an opening. */
function indoors(world:World,x:number,y:number,z:number){
  for(let k=Math.floor(z/SIZE)-1;k<=Math.floor(z/SIZE)+1;k++)for(let i=Math.floor(x/SIZE)-1;i<=Math.floor(x/SIZE)+1;i++){
    const tile=world.ground.tiles.get(i+'_'+k)
    if(!tile)continue
    const at=[(x-tile.x-SIZE/2)*100,y*100,(z-tile.z-SIZE/2)*100]
    for(const {tri} of tile.buildings)if(encloses(tri,at))return true
  }
  return false
}
const r=(v:number)=>+v.toFixed(2)
const start=performance.now(),before=process.cpuUsage()
const world=clock('open',()=>new World(city,ROOM)),scene=clock('open',()=>new Scene(world))
const gpu=await Gpu.open(ROOM,pathToFileURL(library).href,job.eyes?PICTURE:undefined)
let most=0
const scanner=new Scanner(world,scene,gpu,(way,view,found)=>found.forEach((f,n)=>{
  if(!f||f.pixels<3||FAULTS[n]==='nothing below'&&view.covered)return
  const back=.3/Math.max(f.distance,.3)
  // Somebody who walks through an open hall sees its walls from within anyway.
  if(FAULTS[n]==='inside of a house'&&!clock('indoors',()=>indoors(world,f.x+(view.x-f.x)*back,f.y+(view.y-f.y)*back,f.z+(view.z-f.z)*back)&&!indoors(world,view.x,view.y,view.z)))return
  const tile=world.ground.tiles.get(Math.floor(f.x/SIZE)+'_'+Math.floor(f.z/SIZE)),ground=tile?localSurface(tile,f.x,f.z):undefined
  process.stdout.write(JSON.stringify({t:'hit',fault:FAULTS[n],pixels:f.pixels,distance:r(f.distance),size:r(f.size),at:[r(f.x),r(f.y),r(f.z)],
    eye:[r(view.x),r(view.y),r(view.z)],way:job.ways[way]?.[0],material:ground?.id,ground:ground&&r(ground.y)})+'\n')
}))
await scanner.begin()
for(const [n,[x,y,z]] of (job.eyes??[]).entries()){
  await scanner.add({x,y,z,ahead:0,tx:1,tz:0,rise:0,foot:EYE,covered:false},0)
  await scanner.flush()
  await scanner.done()
  writeFileSync(`${job.pictures}/${n}.bin`,await gpu.picture())
}
const {all,order}=clock('open',eyes),stands=new Float32Array(5*order.length)
for(const [m,n] of order.entries()){
  const [x,z,u,v,way]=all.subarray(5*n,5*n+5),bridge=job.ways[way][1]
  let known:{y:number|undefined}|undefined
  const around=()=>(known??={y:beside(world,all,n,bridge)}).y
  const place=clock('stand',()=>{
    const y=foot(world,x,z,bridge,around)
    return y===undefined?undefined:{y,next:foot(world,u,v,bridge,around),covered:world.ground.bridge(x,z,NaN)!==undefined}
  })
  const {size,where}=clock('steps',()=>jump(all.subarray(5*n,5*n+4),(a,b)=>level(world,a,b,bridge,around)))
  stands.set([x,z,place?.y??NaN,way,size],5*m)
  if(size>1)process.stdout.write(JSON.stringify({t:'hit',fault:'step in the way',pixels:0,distance:r(Math.hypot(where[0]-x,where[2]-z)),size:r(size),at:where.map(r),
    eye:[r(x-3*(u-x)/(Math.hypot(u-x,v-z)||1)),r((place?.y??where[1])+EYE),r(z-3*(v-z)/(Math.hypot(u-x,v-z)||1))],way:job.ways[way][0]})+'\n')
  if(!place)continue
  const length=Math.hypot(u-x,v-z)||1
  await scanner.add({x,y:place.y+EYE,z,ahead:place.next===undefined?.3:length,tx:(u-x)/length,tz:(v-z)/length,rise:(place.next??place.y)-place.y,foot:EYE,covered:place.covered},way)
  if(scanner.seen%4096===0)most=Math.max(most,process.memoryUsage().rss)
}
await scanner.flush()
await scanner.done()
if(job.stands){
  writeFileSync(job.stands,stands)
  clock('tracks',()=>buried(world))
}
const cpu=process.cpuUsage(before),s=(v:number)=>Math.round(v/100)/10
console.log(JSON.stringify({t:'done',places:order.length,views:scanner.seen,tiles:scanner.tiles,seconds:s(performance.now()-start),
  cpu:s((cpu.user+cpu.system)/1000),gpu:s(gpu.nanoseconds/1e6),peakMB:Math.round(process.resourceUsage().maxRSS/1024),passes:gpu.passes,draws:gpu.runs,
  triangles:Math.round(scanner.corners/3),spent:Object.fromEntries(Object.entries(spent).map(([k,v])=>[k,s(v)])),missing:world.missing,broken:[...world.broken]}))
gpu.close()
process.exit(0)
