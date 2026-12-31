import {classifyDistrict,described} from '../buildings/residential/districts.js'
import type {Building} from './spatial.js'

/** The ground of the yards between blocks of flats, tidied as a tile opens. The survey calls worn gravel bare soil, and splits one paving
 * into slabs, setts and asphalt wherever a photograph changed its shade. */
const SIZE=192,PAVEMENT=6,GRAVEL=9,SOIL=15
/** What people walk on in a yard. One of these is enough. */
const PAVING:ReadonlySet<number>=new Set([PAVEMENT,GRAVEL,10,11,19,23])
/** What a small piece may turn into. Setts, granite and concrete are laid for a reason, and seldom in a yard. Paving never turns into
 * gravel, as it may be the hard way to a door or a platform. */
const PLAIN:ReadonlySet<number>=new Set([PAVEMENT,GRAVEL,23])
/** Beside a street, a track or a cycle way the survey is right about the kinds. */
const STREET:ReadonlySet<number>=new Set([7,8,12,13,16,17,18,20,22,24,25,255])
/** The same as tables, as every square of a tile asks. */
const LOOSE=Uint8Array.from({length:256},(_,id)=>Number(id===SOIL||PAVING.has(id))),KERB=Uint8Array.from({length:256},(_,id)=>Number(STREET.has(id)))
/** Square metres of a piece of paving that is too small to be one of its own, and of the most setts or soil that a yard has. */
const PIECE=320,YARD=2500
/** Rock on the map, and the square metres of it that are too few to be a rock beside a quay. */
const ROCK=4,SCRAP=220
/** Metres from a block of flats that its yard reaches. */
const NEAR=26
/** Metres round the edge of a train platform where no piece changes. Fences, ramps and steps there follow the kinds of the survey. */
const PLATFORM=6

/** `street` counts the sides that face a street, and `cut` says that another tile has the rest or that it lies at a platform. */
interface Piece {id:number;cells:Int32Array;near:number;street:number;cut:boolean}
interface Court {factor:number;ground:Uint8Array;edges?:Uint8Array;buildings:readonly Building[]}

/** Changes `ground` in place. The packed picture of the edges has an entry wherever two kinds meet, so those of edges that went are left
 * out of what this returns. Pieces that reach another tile stay as they are, as that one cannot know, and so do
 * those at `platforms`, which has rows of x and z. */
export function tidyCourts(tile:Court,i:number,k:number,platforms:Float32Array=new Float32Array()):Uint8Array|undefined{
  const {ground,factor,edges}=tile,x=(i+.5)*SIZE,z=(k+.5)*SIZE
  if(!edges||described(x,z)||classifyDistrict({x,z})==='central')return edges
  const homes=tile.buildings.filter(b=>typeof b.top==='number'&&typeof b.base==='number'&&b.top-b.base>8&&b.kind!=='works'&&b.kind!=='office').map(({rings})=>{
    const xs=rings.flatMap(r=>r[0].map(p=>p[0])),zs=rings.flatMap(r=>r[0].map(p=>p[1]))
    return [Math.min(...xs)-i*SIZE-NEAR,Math.min(...zs)-k*SIZE-NEAR,Math.max(...xs)-i*SIZE+NEAR,Math.max(...zs)-k*SIZE+NEAR] as const
  })
  if(!homes.length)return edges
  const dim=SIZE*factor+2,n=ground.length,cell=(m:number)=>Math.max(1,Math.min(dim-1,Math.round(m*factor)+1))
  let any=false
  const close=new Uint8Array(n)
  for(const [l,t,r,d] of homes)for(let v=cell(t);v<cell(d);v++)close.fill(1,v*dim+cell(l),v*dim+cell(r))
  for(let c=0;c<n&&!any;c++)any=close[c]===1&&(ground[c]===SOIL||PAVING.has(ground[c]))
  if(!any)return edges
  // The cells of all pieces lie one piece after the other in `line`. Those that reach no home are not looked at.
  const owner=new Int32Array(n).fill(-1),line=new Int32Array(n),pieces:Piece[]=[]
  let to=0
  for(let start=0;start<n;start++){
    const id=ground[start]
    if(!close[start]||owner[start]>=0||!LOOSE[id])continue
    const from=to,own=pieces.length
    let near=0,street=0,cut=false
    owner[start]=own
    line[to++]=start
    for(let q=from;q<to;q++){
      const c=line[q],u=c%dim
      near+=close[c]
      if(!u||u===dim-1||c<dim||c>=n-dim)cut=true
      for(let side=0;side<4;side++){
        if(side===0&&!u||side===1&&u===dim-1)continue
        const e=side===0?c-1:side===1?c+1:side===2?c-dim:c+dim
        if(e<0||e>=n)continue
        if(ground[e]===id){
          if(owner[e]<0){owner[e]=own;line[to++]=e}
        }else street+=KERB[ground[e]]
      }
    }
    pieces.push({id,cells:line.subarray(from,to),near,street,cut})
  }
  for(let p=0;p<platforms.length;p+=2){
    const u=(platforms[p]-i*SIZE)*factor+1,v=(platforms[p+1]-k*SIZE)*factor+1,r=PLATFORM*factor
    for(let row=Math.max(0,Math.floor(v-r));row<=Math.min(dim-1,v+r);row++)for(let c=Math.max(0,Math.floor(u-r));c<=Math.min(dim-1,u+r);c++){
      const own=owner[row*dim+c]
      if(own>=0)pieces[own].cut=true
    }
  }
  const area=(p:Piece)=>p.cells.length/factor**2,yard=(p:Piece)=>!p.cut&&p.street*factor<p.cells.length*.06&&p.near>=p.cells.length*.6
  if(!pieces.some(yard))return edges
  const before=ground.slice()
  for(const p of pieces)if(p.id===SOIL&&yard(p)&&area(p)<YARD){p.id=GRAVEL;for(const c of p.cells)ground[c]=GRAVEL}
  // The smallest first, so that a yard grows together from its crumbs.
  for(const p of pieces.filter(p=>PAVING.has(p.id)&&yard(p)&&area(p)<(PLAIN.has(p.id)?PIECE:YARD)).sort((a,b)=>a.cells.length-b.cells.length||a.cells[0]-b.cells[0])){
    const beside=new Map<number,number>()
    // A yard never touches the rim of its tile, so every cell has four neighbours.
    for(const c of p.cells)for(let side=0;side<4;side++){
      const e=side===0?c-1:side===1?c+1:side===2?c-dim:c+dim,id=ground[e]
      if(owner[e]<0||owner[e]===owner[c])continue
      if(PLAIN.has(id)&&(id!==GRAVEL||p.id===GRAVEL)&&(area(pieces[owner[e]])>area(p)||!PLAIN.has(p.id)))beside.set(id,(beside.get(id)??0)+1)
    }
    const [id]=[...beside].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]??[]
    if(id===undefined||id===p.id)continue
    p.id=id
    for(const c of p.cells)ground[c]=id
  }
  return repack(edges,before,ground,dim)
}
/** Beside a quay the survey calls some metres of the path bare rock, and rock grows moss. Such a scrap becomes what lies around it. */
export function tidyQuays({ground,factor,edges}:Pick<Court,'ground'|'factor'|'edges'>,beside:Uint8Array):Uint8Array|undefined{
  const dim=SIZE*factor+2,n=ground.length,seen=new Uint8Array(n),before=ground.slice()
  let any=false
  for(let start=0;start<n;start++){
    if(seen[start]||before[start]!==ROCK)continue
    const line=[start],around=new Map<number,number>()
    let quay=false
    seen[start]=1
    for(let i=0;i<line.length;i++){
      const c=line[i],u=c%dim,v=(c-u)/dim,x=Math.min(SIZE,Math.max(0,Math.round((u-1)/factor))),z=Math.min(SIZE,Math.max(0,Math.round((v-1)/factor)))
      quay||=beside[z*(SIZE+1)+x]===1
      for(const e of [u?c-1:-1,u<dim-1?c+1:-1,c-dim,c+dim]){
        if(e<0||e>=n)continue
        const id=before[e]
        if(id===ROCK){if(!seen[e]){seen[e]=1;line.push(e)}}
        else if(id===1||id===GRAVEL||id===SOIL||PAVING.has(id))around.set(id===SOIL?GRAVEL:id,(around.get(id)??0)+1)
      }
    }
    if(!quay||line.length>SCRAP*factor**2)continue
    const [id]=[...around].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]??[]
    if(id===undefined)continue
    for(const c of line)ground[c]=id
    any=true
  }
  return any&&edges?repack(edges,before,ground,dim):edges
}
/** The entries of an edge picture that still lie between two kinds. The runs behind them hold on. */
function repack(edges:Uint8Array,before:Uint8Array,after:Uint8Array,dim:number){
  const out=new Uint8Array(edges.length),n=before.length
  let from=0,to=0
  for(const [step,end] of [[1,n],[dim,n-dim]])for(let c=0;c<end;c++){
    if(step===1&&(c+1)%dim===0||before[c]===before[c+step])continue
    if(after[c]!==after[c+step])out[to++]=edges[from]
    from++
  }
  out.set(edges.subarray(from),to)
  return out.slice(0,to+edges.length-from)
}
