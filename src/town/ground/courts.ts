import {classifyDistrict,described} from '../buildings/residential/districts.js'
import type {Building} from './spatial.js'

/** The ground of the yards between blocks of flats, tidied as a tile opens. The survey calls worn gravel bare soil, and splits one paving
 * into slabs, setts and asphalt wherever a photograph changed its shade. */
const SIZE=192,PAVEMENT=6,GRAVEL=9,SOIL=15
/** What people walk on in a yard. One of these is enough. */
const PAVING:ReadonlySet<number>=new Set([PAVEMENT,GRAVEL,10,11,19,23])
/** What a small piece may turn into. Setts, granite and concrete are laid for a reason, and seldom in a yard. */
const PLAIN:ReadonlySet<number>=new Set([PAVEMENT,GRAVEL,23])
/** Beside a street, a track or a cycle way the survey is right about the kinds. */
const STREET:ReadonlySet<number>=new Set([7,8,12,13,16,17,18,20,22,24,25,255])
/** Square metres of a piece of paving that is too small to be one of its own, and of the most setts or soil that a yard has. */
const PIECE=320,YARD=2500
/** Metres from a block of flats that its yard reaches. */
const NEAR=26

/** `street` counts the sides that face a street, and `cut` says that another tile has the rest. */
interface Piece {id:number;cells:number[];near:number;street:number;cut:boolean}
interface Court {factor:number;ground:Uint8Array;edges?:Uint8Array;buildings:readonly Building[]}

/** Changes `ground` in place. The packed picture of the edges has an entry wherever two kinds meet, so those of edges that went are left
 * out of what this returns. Pieces that reach another tile stay as they are, as that one cannot know. */
export function tidyCourts(tile:Court,i:number,k:number):Uint8Array|undefined{
  const {ground,factor,edges}=tile,x=(i+.5)*SIZE,z=(k+.5)*SIZE
  if(!edges||described(x,z)||classifyDistrict({x,z})==='central')return edges
  const homes=tile.buildings.filter(b=>typeof b.top==='number'&&typeof b.base==='number'&&b.top-b.base>8&&b.kind!=='works'&&b.kind!=='office').map(({rings})=>{
    const xs=rings.flatMap(r=>r[0].map(p=>p[0])),zs=rings.flatMap(r=>r[0].map(p=>p[1]))
    return [Math.min(...xs)-i*SIZE-NEAR,Math.min(...zs)-k*SIZE-NEAR,Math.max(...xs)-i*SIZE+NEAR,Math.max(...zs)-k*SIZE+NEAR] as const
  })
  if(!homes.length)return edges
  const dim=SIZE*factor+2,close=new Uint8Array(ground.length),cell=(m:number)=>Math.max(0,Math.min(dim,Math.round(m*factor)+1))
  for(const [l,t,r,d] of homes)for(let v=cell(t);v<cell(d);v++)close.fill(1,v*dim+cell(l),v*dim+cell(r))
  const owner=new Int32Array(ground.length).fill(-1),pieces:Piece[]=[]
  for(let start=0;start<ground.length;start++){
    const id=ground[start]
    if(owner[start]>=0||id!==SOIL&&!PAVING.has(id))continue
    const piece:Piece={id,cells:[start],near:0,street:0,cut:false},n=pieces.push(piece)-1
    owner[start]=n
    for(const c of piece.cells){
      const u=c%dim,v=(c-u)/dim
      if(!u||!v||u===dim-1||v===dim-1)piece.cut=true
      piece.near+=close[c]
      for(const [e,there] of [[c-1,u>0],[c+1,u<dim-1],[c-dim,v>0],[c+dim,v<dim-1]] as const)if(!there)continue
      else if(ground[e]===id){
        if(owner[e]<0){owner[e]=n;piece.cells.push(e)}
      }else if(STREET.has(ground[e]))piece.street++
    }
  }
  const area=(p:Piece)=>p.cells.length/factor**2,yard=(p:Piece)=>!p.cut&&p.street*factor<p.cells.length*.06&&p.near>=p.cells.length*.6
  const before=ground.slice()
  for(const p of pieces)if(p.id===SOIL&&yard(p)&&area(p)<YARD){p.id=GRAVEL;for(const c of p.cells)ground[c]=GRAVEL}
  // The smallest first, so that a yard grows together from its crumbs.
  for(const p of pieces.filter(p=>PAVING.has(p.id)&&yard(p)&&area(p)<(PLAIN.has(p.id)?PIECE:YARD)).sort((a,b)=>a.cells.length-b.cells.length||a.cells[0]-b.cells[0])){
    const beside=new Map<number,number>()
    for(const c of p.cells)for(const e of [c-1,c+1,c-dim,c+dim])if(owner[e]>=0&&owner[e]!==owner[c]){
      const id=ground[e]
      if(PLAIN.has(id)&&(area(pieces[owner[e]])>area(p)||!PLAIN.has(p.id)))beside.set(id,(beside.get(id)??0)+1)
    }
    const [id]=[...beside].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]??[]
    if(id===undefined||id===p.id)continue
    p.id=id
    for(const c of p.cells)ground[c]=id
  }
  return repack(edges,before,ground,dim)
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
