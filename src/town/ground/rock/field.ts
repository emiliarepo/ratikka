import type {Tile} from '../spatial.js'
import {surveyed} from './surveyed.js'

const side=193,count=side*side,ROCK=4
const natural=(id:number)=>id<=5||id===9||id===14||id===15
const canopy=(id:number)=>id===2||id===3

export type RockTile=Pick<Tile,'h'|'ground'|'dim'|'factor'|'x'|'z'|'blocked'|'walls'>
export type Boulder=readonly [x:number,y:number,z:number,radius:number,seed:number]
export interface Bedrock {
  // Two bytes per metre vertex: how likely bedrock shows, then how close to
  // roads, rails or paving it was blasted.
  map:Uint8Array<ArrayBuffer>
  boulders:readonly Boulder[]
}

function hash(x:number,z:number,k:number){
  let n=Math.imul(x,374761393)^Math.imul(z,668265263)^Math.imul(k,1274126177)
  n=Math.imul(n^n>>>13,1274126177)
  return ((n^n>>>16)>>>0)/4294967296
}

// City-block distance up to a limit, in two sweeps.
function distances(seed:(p:number)=>boolean,limit:number){
  const d=new Uint8Array(count).fill(limit)
  for(let p=0;p<count;p++){
    if(seed(p)){d[p]=0;continue}
    if(p%side)d[p]=Math.min(d[p],d[p-1]+1)
    if(p>=side)d[p]=Math.min(d[p],d[p-side]+1)
  }
  for(let p=count-1;p>=0;p--){
    if(p%side<side-1)d[p]=Math.min(d[p],d[p+1]+1)
    if(p<count-side)d[p]=Math.min(d[p],d[p+side]+1)
  }
  return d
}

/** Smooth values from 0 to 1 in patches of `size` metres, the same on both sides of a tile edge. */
function patches(x:number,z:number,size:number,k:number){
  const u=x/size,v=z/size,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,s=f*f*(3-2*f),t=g*g*(3-2*g)
  return (hash(i,j,k)*(1-s)+hash(i+1,j,k)*s)*(1-t)+(hash(i,j+1,k)*(1-s)+hash(i+1,j+1,k)*s)*t
}
/** Waves wash the soil off a natural shore, and the granite below it comes to light: in tongues of up to eight metres, with lawn or reeds down to the water
 * between them. The map calls all of it lawn. Where a path runs close by, the narrow bank is laid with stone instead. Sand and paving stay as they are. */
function bareShore(tile:RockTile,ids:Uint8Array,map:Uint8Array){
  const {h}=tile,soil=(p:number)=>(natural(ids[p])||ids[p]===255)&&ids[p]!==5,works=distances(p=>!natural(ids[p])&&ids[p]!==255,5)
  // From the water inland over open soil only. A lawn across the promenade never sees a wave.
  const sea=new Uint8Array(count).fill(10),front:number[]=[]
  for(let p=0;p<count;p++)if(h[p]<0){sea[p]=0;front.push(p)}
  for(let i=0;i<front.length;i++){
    const p=front[i],x=p%side,n=sea[p]+1
    if(n>9)break
    for(const q of [x?p-1:-1,x<192?p+1:-1,p-side,p+side])if(q>=0&&q<count&&sea[q]>n&&soil(q)){sea[q]=n;front.push(q)}
  }
  let any=false
  for(let p=0;p<count;p++){
    const wide=sea[p]
    if(wide>9||h[p]>320||!soil(p))continue
    const x=tile.x+p%side,z=tile.z+(p-p%side)/side
    const reach=(patches(x,z,37,6)*.75+patches(x,z,9,7)*.25-.24)*16+(hash(x,z,8)-.5)*1.4
    if(h[p]<0?reach<1:wide>(works[p]>2?reach:Math.max(reach,3)))continue
    map[2*p]=255
    any=true
  }
  return any
}

// Mapped rock decides the material. Slope only carries it up a face the map
// stops short of, and lets ledges through under trees, where about one
// steep metre in five lies beside surveyed open rock. A steep verge with no rock nearby stays earth and grass.
export function bedrock(tile:RockTile,shores=false):Bedrock|null {
  const {h,ground,dim,factor}=tile
  let mapped=false,wooded=false
  for(const id of ground){
    if(id===ROCK){mapped=true;break}
    wooded||=canopy(id)
  }
  if(!mapped&&!wooded&&!shores)return null
  const ids=new Uint8Array(count),steep=new Float32Array(count)
  let ledges=false
  for(let z=0,p=0;z<side;z++){
    const row=(1+(Math.min(z,191)*factor+(factor>>1)))*dim+1+(factor>>1)
    for(let x=0;x<side;x++,p++){
      let id=ground[row+Math.min(x,191)*factor]
      if(natural(id)&&surveyed(tile.x+x,tile.z+z)){id=ROCK;mapped=true}
      ids[p]=id
      const a=x?p-1:p,b=x<192?p+1:p,c=z?p-side:p,d=z<192?p+side:p
      const s=steep[p]=Math.hypot((h[b]-h[a])/(b-a),(h[d]-h[c])*side/(d-c))*.01
      if(canopy(id)&&s>.8)ledges=true
    }
  }
  const map=new Uint8Array(count*2),shore=shores&&bareShore(tile,ids,map)
  if(!mapped&&!ledges&&!shore)return null
  if(mapped){
    const queue:number[]=[],reach=new Uint8Array(count)
    for(let p=0;p<count;p++)if(ids[p]===ROCK){queue.push(p);map[2*p]=255}
    for(let i=0;i<queue.length;i++){
      const p=queue[i],n=reach[p]+1,x=p%side
      if(n>8)continue
      for(const q of [x?p-1:-1,x<192?p+1:-1,p-side,p+side]){
        if(q<0||q>=count||map[2*q]||steep[q]<.65)continue
        reach[q]=n
        map[2*q]=255-n*9
        queue.push(q)
      }
    }
    // Hold full strength under a hard edge, where the shader draws paving.
    for(let p=0;p<count;p++)if(!map[2*p]&&!natural(ids[p])){
      const x=p%side
      if(x&&ids[p-1]===ROCK||x<192&&ids[p+1]===ROCK||ids[p-side]===ROCK||ids[p+side]===ROCK)map[2*p]=255
    }
  }
  if(ledges)for(let p=0;p<count;p++)if(canopy(ids[p])&&steep[p]<2.4){
    map[2*p]=Math.max(map[2*p],Math.min(1,Math.max(0,(steep[p]-.8)/.5))*100)
  }
  const works=distances(p=>!natural(ids[p])&&ids[p]!==255,24)
  for(let p=0;p<count;p++)if(map[2*p]){
    const near=Math.min(1,Math.max(0,(22-works[p])/8)),face=Math.min(1,Math.max(0,(steep[p]-.75)/.6))
    map[2*p+1]=255*near*face
  }
  soften(map)
  return {map,boulders:mapped?scatter(tile,ids,steep,works):[]}
}

// Round off the metre steps where the outline runs diagonally down a bank.
function soften(map:Uint8Array){
  for(const step of [2,2*side]){
    const src=map.slice()
    for(let i=step;i<map.length-step;i++){
      const x=(i>>1)%side
      if(step===2&&(!x||x===side-1))continue
      map[i]=(src[i-step]+2*src[i]+src[i+step]+2)>>2
    }
  }
}

// Loose blocks lie at the foot of a face and among trees beside rock. Each
// one is an obstacle, so none sits within two metres of paving or a building.
function scatter(tile:RockTile,ids:Uint8Array,steep:Float32Array,works:Uint8Array){
  const beside=distances(p=>ids[p]===ROCK&&steep[p]>.35,24),out:Boulder[]=[]
  const {h,blocked}=tile
  for(let z=4;z<189;z+=5)for(let x=4;x<189;x+=5){
    const i=tile.x+x,k=tile.z+z
    if(hash(i,k,1)>.3)continue
    const u=x+Math.floor(hash(i,k,2)*4)-2,v=z+Math.floor(hash(i,k,3)*4)-2,p=v*side+u
    if(beside[p]>5||works[p]<4||steep[p]>.6||h[p]<60||!natural(ids[p])||ids[p]===5||ids[p]===9)continue
    if([p,p-1,p+1,p-side,p+side].some(q=>blocked[q>>3]&1<<(q&7)))continue
    const radius=.3+.75*hash(i,k,4)**2.2
    out.push([tile.x+u,h[p]*.01,tile.z+v,radius,hash(i,k,5)])
  }
  return out
}

// Every boulder blocks walking, so this runs once, while a tile is decoded.
/** `shores` bares the rock of natural shores that the map calls lawn. */
export function fitBedrock(tile:RockTile,shores=false){
  const rock=bedrock(tile,shores)
  for(const [x,y,z,r] of rock?.boulders??[]){
    if(tile.walls){
      const ring=Array.from({length:6},(_,i):[number,number]=>
        [x+r*.8*Math.cos(i*Math.PI/3),z+r*.8*Math.sin(i*Math.PI/3)])
      tile.walls.push(['boulder',[ring],y])
    }else{
      const p=(z-tile.z)*side+x-tile.x
      tile.blocked[p>>3]|=1<<(p&7)
    }
  }
  return rock
}

// The share of bare rock drawn at a point, for whatever grows on the ground.
export function rockAt(tile:Pick<Tile,'x'|'z'|'bedrock'>,x:number,z:number){
  const map=tile.bedrock?.map
  return map?map[2*(Math.round(z-tile.z)*side+Math.round(x-tile.x))]/255:0
}
