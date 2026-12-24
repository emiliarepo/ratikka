import {asset,cityResponse} from '../../town/ground/files.js'
import {patiently} from '../../core/patient.js'
import {finite,list,record} from '../../core/rc.js'
import {assertLabels,assertPlatforms,seaPath,type Bucket,type Labels,type Prepared,type Street} from './atlas.js'
import {CompactWays,trace,type Batch} from './compact.js'
import {bounds,type Bounds,type MapMeta,type Viewport,type XY} from './data.js'
import {prepareLight} from './light.js'

/** Pixels to a metre from which the small file is too coarse, and the squares with every house and path are drawn. */
export const DETAIL=.3
export const INDEX='map-index.rc'
/** Metres around the picture that houses of the next square can reach into. */
const REACH=60
/** Files on their way, and milliseconds between two drawings while more of them arrive. */
const ABREAST=4,EVERY=400
const FILE=/^map-(-?\d+)-(-?\d+)\.rc$/

interface Square {groups:Record<string,Bucket>;streets:Street[]}
interface Index {square:number;bounds:Bounds;sea:XY[][];names:Labels;platforms:Prepared['platforms'];relief:{bounds:Bounds;webp:string}}

/** Every point after the first of a shape is stored as a step from the one before. */
function* along(path:unknown):Generator<XY>{
  if(!list(path)||path.length<2)throw Error('Invalid way on the map')
  let x=0,z=0
  for(const step of path){
    if(!list(step)||!finite(step[0])||!finite(step[1]))throw Error('Invalid way on the map')
    yield [x+=step[0],z+=step[1]]
  }
}

export function readIndex(raw:unknown):Index{
  if(!record(raw)||raw.version!==1||!finite(raw.square)||raw.square<=0||!bounds(raw.bounds)||!list(raw.sea)||
    !record(raw.relief)||!bounds(raw.relief.bounds)||typeof raw.relief.webp!=='string')throw Error('Invalid map index')
  const {names,platforms}=raw
  assertLabels(names)
  assertPlatforms(platforms)
  return {square:raw.square,bounds:raw.bounds,sea:raw.sea.map(ring=>[...along(ring)]),names,platforms,
    relief:{bounds:raw.relief.bounds,webp:raw.relief.webp}}
}

export function readSquare(raw:unknown,scale:()=>number):Square{
  if(!record(raw)||raw.version!==1||!record(raw.layers)||!list(raw.names))throw Error('Invalid map square')
  const ways=new CompactWays(),streets:Street[]=[]
  for(const row of raw.names){
    if(!list(row)||typeof row[0]!=='string'||![1,2,3,4].every(i=>finite(row[i])))throw Error('Invalid street name')
    streets.push(row as Street)
  }
  for(const [kind,shapes] of Object.entries(raw.layers)){
    if(!list(shapes))throw Error('Invalid layer '+kind)
    for(const shape of shapes){
      for(const [x,z] of along(shape))ways.point(x,z)
      ways.end(kind,0)
    }
  }
  ways.pack()
  const own=new Map<string,Batch[]>()
  for(const batch of ways.batches){
    const same=own.get(batch.kind)
    if(same)same.push(batch)
    else own.set(batch.kind,[batch])
  }
  const groups:Square['groups']={}
  for(const [kind,batches] of own){
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
    for(const {boxes} of batches)for(let i=0;i<boxes.length;i+=4){
      l=Math.min(l,boxes[i]);t=Math.min(t,boxes[i+1]);r=Math.max(r,boxes[i+2]);b=Math.max(b,boxes[i+3])
    }
    groups[kind]={l,t,r,b,path:c=>{
      const gap=.7/scale()
      for(const {points,ends} of batches)for(let i=0;i<ends.length;i++)trace(c,points,i?ends[i-1]:0,ends[i],gap)
    }}
  }
  return {groups,streets}
}

/** The squares that a picture needs, those in the middle first. */
export function needed({x,z,k,w,h}:Viewport,size:number,exists:(key:string)=>boolean){
  if(k<DETAIL)return []
  const a=w/2/k+REACH,b=h/2/k+REACH,found:{key:string;far:number}[]=[]
  for(let i=Math.floor((x-a)/size);i<=(x+a)/size;i++)for(let j=Math.floor((z-b)/size);j<=(z+b)/size;j++){
    const key=i+'_'+j
    if(exists(key))found.push({key,far:Math.hypot((i+.5)*size-x,(j+.5)*size-z)})
  }
  return found.sort((p,q)=>p.far-q.far).map(({key})=>key)
}

/** The full map, of which only what the picture shows is in memory. Far out it is the small file of the minimap,
 * and closer in the squares around the view. What the view has left is let go. */
export class Squares {
  private readonly files:ReadonlySet<string>
  private readonly here=new Map<string,Square>()
  private readonly coming=new Map<string,AbortController>()
  private readonly failed=new Set<string>()
  private queue:string[]=[]
  private index?:Omit<Index,'relief'|'sea'>&Pick<Prepared,'relief'|'water'>
  private base?:Prepared
  private scale=1
  private timer:ReturnType<typeof setTimeout>|undefined
  private closing=new AbortController()
  private named?:Street[]
  /** `refresh` is told when there is more to draw, and `reached` how far a map on a phone has come. */
  constructor(meta:MapMeta,private readonly refresh:()=>void,private readonly reached:(step:string)=>void=()=>{}){
    this.files=new Set((meta.extras??[]).flatMap(name=>{const at=FILE.exec(name);return at?[at[1]+'_'+at[2]]:[]}))
  }
  static has(meta:MapMeta){return !!meta.extras?.includes(INDEX)&&meta.extras.includes('minimap.rc')}

  async open(){
    const {signal}=this.closing
    const [base,index]=await Promise.all([prepareLight(()=>this.scale,signal,this.reached),
      patiently(async()=>(await cityResponse(asset(INDEX),signal)).json()).then(readIndex)])
    const image=new Image()
    image.src='data:image/webp;base64,'+index.relief.webp
    await image.decode()
    if(signal.aborted)return
    this.reached('relief')
    this.base=base
    this.index={...index,water:seaPath(index.sea),relief:{image,bounds:index.relief.bounds}}
  }
  get ready(){return !!this.index}
  get names(){return this.index?.names??[]}
  get streets(){
    return this.named??=[...this.here.values()].flatMap(({streets})=>streets).sort((a,b)=>b[4]-a[4])
  }
  /** What to draw for this picture now. The missing squares follow. */
  look(view:Viewport):Prepared|undefined{
    const {base,index,here,files}=this
    if(!base||!index)return
    this.scale=view.k
    const wanted=needed(view,index.square,key=>files.has(key)),keep=new Set(wanted)
    for(const key of [...here.keys()])if(!keep.has(key)){here.delete(key);this.named=undefined}
    for(const [key,stop] of this.coming)if(!keep.has(key)){stop.abort();this.coming.delete(key)}
    this.queue=wanted.filter(key=>!here.has(key)&&!this.coming.has(key)&&!this.failed.has(key))
    this.pump()
    const {bounds,platforms,relief,water}=index
    if(view.k<DETAIL)return {...base,bounds,relief,platforms}
    // Where a square is not here yet, the small file stands in for it.
    const {square}=index,groups:Prepared['groups']={}
    for(const [kind,buckets] of Object.entries(base.groups))
      groups[kind]=buckets.filter(b=>!here.has(Math.floor((b.l+b.r)/2/square)+'_'+Math.floor((b.t+b.b)/2/square)))
    for(const {groups:own} of here.values())for(const [kind,bucket] of Object.entries(own))(groups[kind]??=[]).push(bucket)
    return {bounds,platforms,relief,water,groups}
  }
  private pump(){
    while(this.coming.size<ABREAST&&this.queue.length){
      const key=this.queue.shift()!,stop=new AbortController()
      this.coming.set(key,stop)
      void this.load(key,stop.signal).catch(()=>{if(!stop.signal.aborted)this.failed.add(key)}).finally(()=>{
        if(this.coming.get(key)===stop)this.coming.delete(key)
        if(!this.closing.signal.aborted)this.pump()
      })
    }
  }
  private async load(key:string,signal:AbortSignal){
    const raw:unknown=await patiently(async()=>(await cityResponse(asset('map-'+key.replace('_','-')+'.rc'),signal)).json())
    if(signal.aborted)return
    this.here.set(key,readSquare(raw,()=>this.scale))
    this.named=undefined
    // Each drawing shows all that came. Do not draw the whole map again for every file.
    const last=!this.queue.length&&this.coming.size<2
    if(last)clearTimeout(this.timer)
    if(last||this.timer===undefined)this.timer=setTimeout(()=>{this.timer=undefined;this.refresh()},last?0:EVERY)
  }
  close(){
    this.closing.abort()
    clearTimeout(this.timer)
    for(const stop of this.coming.values())stop.abort()
    this.here.clear()
    this.queue=[]
    this.base=this.index=this.named=undefined
  }
}
