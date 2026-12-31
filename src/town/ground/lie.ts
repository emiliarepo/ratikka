import {LINE_REACH,LINE_SCALE,LINE_SIDE,LOW,LOWERED,MOST,RAISED} from './edges/lines.js'
import {cellKey,localSurface,type Tile} from './spatial.js'

/** Points along one side of the lattice, and metres from one to the next. */
export const LIE_SIDE=128,LIE_STEP=.5
/** Metres that the eye may go before the lattice follows. */
const STRAY=4
/** Milliseconds of a picture that a new lattice may take, and pictures until a street that was not there is asked for again. */
const SLICE=.6,LATER=30
/** How much a carriageway falls from its crown to its edge, and a pavement to its kerb, to the metre. The map has whole centimetres and no camber.
 * Streets here are built with 2.5 and 2 %. */
export const CAMBER=.025,FALL=.02
/** Metres from an edge as far as that goes, and those from which on nothing is known of an edge. */
const HALF=4.5,END=8
/** The height above the gutter that everything far from an edge has. */
const PLAIN=.15
/** Metres before a kerb at which the water falls into the mouth of a drain. */
const INTO=.15
/** Metres beside a rail's axis that are looked at. */
const TRACK=1.6

const AROUND=[[1,0],[0,1],[-1,0],[0,-1]] as const
const ROADS=new Set([7,22,25]),GREEN=new Set([0,1,2,3,5,9,14,15])
type Ground=Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'|'shift'|'lines'|'props'>
export type Rails=(x:number,z:number,radius:number)=>Iterable<{a:{x:number;z:number};b:{x:number;z:number}}>
/** What a word of the lines says of a kerb: how far it lies behind the point, negative on the road, which way it is, and how high it stands. */
export function kerbOf(word:number){
  const turn=(word>>>10&1023)*Math.PI/512,own=word>>>22&3,what=word>>>20&3,high=word>>>24
  const tall=!own?high/255:word&1?(what+1)*(1-LOW)/5+LOW:what===RAISED?1:what===LOWERED?LOW:0
  return {away:((word&1023)/1023*2-1)*LINE_REACH,wx:Math.cos(turn),wz:Math.sin(turn),tall}
}
/** The lines of a tile without gaps. */
function spread(packed:Uint32Array){
  const words=new Uint32Array(LINE_SIDE*LINE_SIDE)
  for(let k=0,at=0;k<packed.length;){
    at+=packed[k]
    const count=packed[k+1]
    for(let i=at&1;i<count;i+=2)words[at+i>>1]=packed[k+2+i]
    at+=count
    k+=2+count
  }
  return words
}
const words=new WeakMap<Uint32Array,Uint32Array>()
/** Where the kerb nearest to a place stands, which way the pavement lies from there, how far behind it the place is, negative on the road, and how
 * high it stands. Nothing where the lines of the tile know none. */
export function kerbNear(tile:Pick<Tile,'x'|'z'|'lines'>,x:number,z:number){
  if(!tile.lines)return
  let own=words.get(tile.lines)
  if(!own)words.set(tile.lines,own=spread(tile.lines))
  // The points of the lines lie .25 m off the lattice of the water, so the nearest one is asked and its line moved.
  const u=Math.round((x-tile.x)*LINE_SCALE+.5),v=Math.round((z-tile.z)*LINE_SCALE+.5),word=own[v*LINE_SIDE+u]
  if(!word)return
  const {away,wx,wz,tall}=kerbOf(word),off=away+(x-tile.x-(u-.5)/LINE_SCALE)*wx+(z-tile.z-(v-.5)/LINE_SCALE)*wz
  return {x:x-wx*off,z:z-wz*off,wx,wz,off,tall}
}
/** Metres behind a kerb up to which a drain is one with a mouth in the kerbstone. Nearly all of the city are: their lids lie on the pavement, .2 to .6 m
 * behind the edge. */
const BEHIND=1.2
/** The mouth of a drain whose lid lies behind the kerb. A drain in the road has none, and its grate lies where the map has it. */
export function drainMouth(tile:Pick<Tile,'x'|'z'|'lines'>,x:number,z:number){
  const kerb=kerbNear(tile,x,z)
  return kerb&&kerb.off>-.12&&kerb.off<BEHIND?kerb:undefined
}

/** How the street around the eye lies, as water finds it: heights without the steps of whole centimetres, a camber by rule, kerbs, rails, drains and
 * what drinks. A point keeps its place while the eye moves, so only what is new is looked up. */
export function createLie(tiles:ReadonlyMap<string,Ground>,rails?:Rails){
  const n=LIE_SIDE,wrap=(v:number)=>(v%n+n)%n,all=n*n
  const seen=new Int32Array(all*2).fill(0x7fffffff),from:(Ground|undefined)[]=Array(all),raw=new Float32Array(all),kind=new Uint8Array(all),lines=new Float32Array(all*4)
  // The edge nearest to each point: where it is, how high its kerb stands, and on which side the point lies.
  const foot=new Float32Array(all*3),side=new Int8Array(all),smooth=new Float32Array(all),half=new Float32Array(all)
  /** Height without the kerb, metres behind the kerb, height of the kerb, and how much of the first the ground is drawn without. Then what the ground drinks, metres to the axis of a track, and how much of a drain is there. */
  const shape=new Float32Array(all*4),holds=new Float32Array(all*4)
  let west=NaN,north=NaN
  function look(i:number,k:number,at:number){
    const x=i*LIE_STEP,z=k*LIE_STEP,tile=tiles.get(cellKey(x,z))
    from[at]=tile
    kind[at]=255
    lines[at*4+3]=-1
    if(!tile)return
    const {y,id}=localSurface(tile,x,z)
    raw[at]=y
    kind[at]=id
    const kerb=kerbNear(tile,x,z)
    if(kerb)lines.set([kerb.x,kerb.z,kerb.off,kerb.tall],at*4)
  }
  function* edges(){
    const distance=(at:number,x:number,z:number)=>(foot[at*3]-x)**2+(foot[at*3+1]-z)**2
    const place=(at:number,x:number,z:number,tall:number)=>{foot[at*3]=x;foot[at*3+1]=z;foot[at*3+2]=tall}
    for(let k=0;k<n;k++)for(let i=0;i<n;i++){
      const at=k*n+i,x=(west+i)*LIE_STEP,z=(north+k)*LIE_STEP,from=wrap(north+k)*n+wrap(west+i)
      place(at,1e6,1e6,0)
      const id=kind[from],road=ROADS.has(id)
      side[at]=road?-1:1
      if(lines[from*4+3]>=0){
        place(at,lines[from*4],lines[from*4+1],lines[from*4+3])
        side[at]=lines[from*4+2]<0?-1:1
      }else if(id!==255)for(const [a,b] of AROUND){
        // Where nothing was traced, the edge lies half way between two points of a different kind.
        if(i+a<0||i+a>=n||k+b<0||k+b>=n)continue
        const other=kind[wrap(north+k+b)*n+wrap(west+i+a)]
        if(other!==255&&ROADS.has(other)!==road)place(at,x+a*LIE_STEP/2,z+b*LIE_STEP/2,0)
      }
      if(i===n-1&&k%8===7)yield
    }
    const pass=(i:number,k:number,near:readonly (readonly [number,number])[])=>{
      const at=k*n+i,x=(west+i)*LIE_STEP,z=(north+k)*LIE_STEP
      let best=distance(at,x,z)
      for(const [a,b] of near){
        if(i+a<0||i+a>=n||k+b<0||k+b>=n)continue
        const other=(k+b)*n+i+a,d=distance(other,x,z)
        if(d<best-1e-9){best=d;place(at,foot[other*3],foot[other*3+1],foot[other*3+2])}
      }
    }
    const down=[[-1,0],[0,-1],[-1,-1],[1,-1]] as const,up=[[1,0],[0,1],[1,1],[-1,1]] as const,east=[[1,0]] as const,back=[[-1,0]] as const
    for(let k=0;k<n;k++){for(let i=0;i<n;i++)pass(i,k,down);for(let i=n-1;i>=0;i--)pass(i,k,east);if(k%8===7)yield}
    for(let k=n-1;k>=0;k--){for(let i=n-1;i>=0;i--)pass(i,k,up);for(let i=0;i<n;i++)pass(i,k,back);if(k%8===0)yield}
  }
  /** Four times the mean of three neighbours, along both axes. That takes the steps of a centimetre out and leaves a slope as it is. */
  function* level(){
    for(let k=0;k<n;k++)for(let i=0;i<n;i++)smooth[k*n+i]=raw[wrap(north+k)*n+wrap(west+i)]
    for(let round=0;round<4;round++)for(const [a,b,to] of [[1,0,half],[0,1,smooth]] as const){
      const own=to===half?smooth:half
      for(let k=0;k<n;k++)for(let i=0;i<n;i++){
        const at=k*n+i,rim=a?i===0||i===n-1:k===0||k===n-1
        to[at]=rim?own[at]:(own[at-a-b*n]+2*own[at]+own[at+a+b*n])/4
      }
      yield
    }
  }
  function* profile(){
    for(let at=0;at<all;at++){
      const x=(west+at%n)*LIE_STEP,z=(north+Math.floor(at/n))*LIE_STEP,d=Math.hypot(foot[at*3]-x,foot[at*3+1]-z),tall=foot[at*3+2],id=kind[wrap(north+Math.floor(at/n))*n+wrap(west+at%n)]
      const near=Math.min(d,HALF),far=Math.min(1,Math.max(0,(d-HALF)/(END-HALF))),kerb=d<END?tall*MOST*(1-far):0
      // A verge without a kerb falls away from the road, so that nothing stands on its edge.
      const slope=side[at]<0?CAMBER*near:tall>.02?FALL*near:-.03*Math.min(near,1)
      const plain=PLAIN-(side[at]<0?0:kerb)
      shape[at*4]=smooth[at]+slope+(plain-slope)*far
      shape[at*4+1]=side[at]*Math.min(d,9)
      shape[at*4+2]=kerb
      shape[at*4+3]=shape[at*4]-smooth[at]
      holds[at*4]=id===255?0:GREEN.has(id)?1:0
      holds[at*4+1]=9
      holds[at*4+2]=0
      if(at%1024===1023)yield
    }
    const x=(west+n/2)*LIE_STEP,z=(north+n/2)*LIE_STEP,far=n/2*LIE_STEP
    for(const {a,b} of rails?.(x,z,far)??[]){
      const dx=b.x-a.x,dz=b.z-a.z,long=dx*dx+dz*dz
      if(long<1e-6)continue
      const span=(p:number,q:number,low:number)=>[Math.max(0,Math.ceil((Math.min(p,q)-TRACK)/LIE_STEP)-low),Math.min(n-1,Math.floor((Math.max(p,q)+TRACK)/LIE_STEP)-low)]
      const [i0,i1]=span(a.x,b.x,west),[k0,k1]=span(a.z,b.z,north)
      for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
        const px=(west+i)*LIE_STEP-a.x,pz=(north+k)*LIE_STEP-a.z,t=Math.min(1,Math.max(0,(px*dx+pz*dz)/long)),at=(k*n+i)*4+1
        holds[at]=Math.min(holds[at],Math.hypot(px-dx*t,pz-dz*t))
      }
    }
    for(const tile of new Set(from))for(const [name,x,,z] of tile?.props??[])if(name==='gully'){
      // Its water falls in at the foot of the kerb and not at the lid.
      const mouth=drainMouth(tile!,tile!.x+x,tile!.z+z),u=(mouth?mouth.x-mouth.wx*INTO:tile!.x+x)/LIE_STEP-west,v=(mouth?mouth.z-mouth.wz*INTO:tile!.z+z)/LIE_STEP-north,i=Math.floor(u),k=Math.floor(v)
      if(i<0||k<0||i>=n-1||k>=n-1)continue
      for(const [a,b] of [[0,0],[1,0],[0,1],[1,1]])holds[((k+b)*n+i+a)*4+2]=Math.max(holds[((k+b)*n+i+a)*4+2],(a?u-i:1-u+i)*(b?v-k:1-v+k))
    }
  }
  /** Look up what is new, and go over the whole. Nothing is changed for whoever reads before all of it is done. */
  function* redraw(){
    let gaps=false,changed=moved
    moved=false
    for(let b=0;b<n;b++){
      for(let a=0;a<n;a++){
        const at=wrap(north+b)*n+wrap(west+a),u=west+a,v=north+b
        if(seen[2*at]===u&&seen[2*at+1]===v&&from[at])continue
        seen[2*at]=u;seen[2*at+1]=v
        look(u,v,at)
        if(from[at])changed=true
        else gaps=true
      }
      if(b%8===7)yield false
    }
    again=gaps?LATER:Infinity
    if(!changed)return false
    for(const part of [level,edges,profile])for(const _ of part())yield false
    return true
  }
  let pending:Generator<boolean,boolean>|undefined,moved=false,again=Infinity
  return {shape,holds,
    /** The corner of the lattice, in its own steps. */
    get west(){return west},get north(){return north},
    /** Whether there is a new lattice for an eye here. It takes some pictures to make one, but the first is there at once. */
    follow(x:number,z:number){
      const i=Math.floor(x/LIE_STEP)-n/2,k=Math.floor(z/LIE_STEP)-n/2,off=Math.max(Math.abs(i-west),Math.abs(k-north))*LIE_STEP,whole=!(off<STRAY*2)
      if(whole||!pending&&off>=STRAY){west=i;north=k;moved=true;pending=redraw()}
      // A street that loads later is looked up when it is there.
      else if(!pending&&--again<=0)pending=redraw()
      if(!pending)return false
      const until=performance.now()+SLICE
      do{
        const {done,value}=pending.next()
        if(done){pending=undefined;return value}
      }while(whole||performance.now()<until)
      return false
    },
    /** The height of the ground at a place that a tile holds. */
    ground(x:number,z:number){const tile=tiles.get(cellKey(x,z));return tile&&localSurface(tile,x,z).y},
    forget(){west=north=NaN;pending=undefined;seen.fill(0x7fffffff)}
  }
}
export type Lie=ReturnType<typeof createLie>
