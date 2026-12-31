import {thawed} from '../../render/winter-day.js'
import type {Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cos,diffuseColor,distance,dot,float,fract,length,luminance,max,min,mix,normalLocal,normalize,positionGeometry,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Work} from '../../core/works.js'
import {blow,wind} from '../../render/wind.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import type {Light} from '../../render/gpu/lit.js'
import {within as inside} from '../../render/gpu/nodes.js'
import {localSurface,surfaceId,SIZE,type Tile} from '../ground/spatial.js'
import {wallNormal} from '../ground/slope.js'
import {rockAt} from '../ground/rock/field.js'
import {trodden} from '../../render/wear.js'
import {slabsOf} from '../yards/approach.js'
import {mown} from './mown.js'
import {initialLevel} from '../../render/levels.js'

// The grass of Ultra. A lawn in a suburb is no carpet: it is mown and grows again in clumps, sends up seed heads, stands long where
// the mower cannot reach, and hangs over the edge of the path.

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const CELL=12
/** Tufts to a square metre before the ground thins them, and blades of a tuft: the first ones simple, the last ones with a bend. */
export const TUFTS=150,SIMPLE=6,FINE=4
/** Metres between the points at which a cell measures how far it is to an edge, a wall or a post, and points outside the cell. */
const STEP=.25,RIM=4,WIDE=CELL/STEP+1+2*RIM
/** What a tuft is. */
export const LEAF=0,LONG=1,SEED=2
/** Metres from a wall or a post within which no mower comes, and from an edge within which grass leans over it. */
const TRIM=.34,HANG=.34
/** The rise of a metre above which nobody mows. */
const STEEP=.42
/** The snow of a winter lies as high as this. A leaf bends down into it, and only stalks and long blades taller than that stand out. */
const BURIED=.22
export const outOfSnow=(sort:number,tall:number)=>sort!==LEAF&&tall>BURIED

// Height in metres and share of all tufts for each kind of ground.
const growth:Record<number,readonly [height:number,share:number]>={0:[.15,.85],1:[.062,1],2:[.24,.42],3:[.10,.95]}

/** Soft patches from 0 to 1, `pace` radians to the metre. Plain numbers and shaders give the same answer, so that soil is bare where no blade stands. */
export function patch(x:number,z:number,pace:number){
  const one=Math.sin((.8*x+.6*z)*pace+1.6*Math.sin((.83*z-.55*x)*pace*.71)),two=Math.sin((.92*z-.38*x)*pace*1.37+2.1+1.6*Math.sin((.97*x+.22*z)*pace*.93+.7))
  return .5+.25*(one+two)
}
export function patchAt(p:V2,pace:number){
  const wave=(x:number,z:number,k:number)=>dot(p,vec2(x*k*pace,z*k*pace))
  return sin(wave(.8,.6,1).add(sin(wave(-.55,.83,.71)).mul(1.6))).add(sin(wave(-.38,.92,1.37).add(2.1).add(sin(wave(.97,.22,.93).add(.7)).mul(1.6)))).mul(.25).add(.5) as F
}
/** Patches in which the edge of a lawn is worn down to earth, and for how many metres. */
export const BALD=4.2
const WORN=.8,SOUND=.52
export const baldness=(patch:F)=>patch.sub(SOUND).mul(WORN)
/** People tread a way up a bank here and there. `wayUp` gives the metres to the middle of the nearest one: a line along which a slow field is
 * even, so that it winds a little and never ends in the middle of a slope. The lines lie some sixty metres apart, and one that does not
 * lead up the slope, which falls by `east` and `south`, is none. */
const TROD=.045,ASIDE=22,GAP=.4
/** The rise from which a bank has such paths, and half their width. */
export const CLIMB=.36,TREAD=.2
const field=(x:number,z:number)=>patch(x+ASIDE+.5*Math.sin(z*.8),z+.5*Math.sin(x*.7),TROD)
export function wayUp(x:number,z:number,east:number,south:number){
  const at=field(x,z),a=(field(x+GAP,z)-at)/GAP,b=(field(x,z+GAP)-at)/GAP,steep=Math.hypot(a,b)+1e-5,up=Math.abs(a*south-b*east)/(steep*Math.hypot(east,south)+1e-5)
  // Where the field is nearly level a line would turn back on itself.
  return Math.abs(at-.5)/steep+9*Math.max(0,Math.min(1,(.8-up)/.15))+9*Math.max(0,Math.min(1,(.016-steep)/.004))
}
export function wayUpAt(p:V2,slope:V2){
  const field=(x:number,z:number)=>{const q=p.add(vec2(x,z)).toVar();return patchAt(vec2(q.x.add(ASIDE).add(sin(q.y.mul(.8)).mul(.5)),q.y.add(sin(q.x.mul(.7)).mul(.5))),TROD)}
  const at=field(0,0).toVar(),way=vec2(field(GAP,0).sub(at),field(0,GAP).sub(at)).div(GAP).toVar(),steep=length(way).add(1e-5).toVar()
  const up=way.x.mul(slope.y).sub(way.y.mul(slope.x)).abs().div(steep.mul(length(slope)).add(1e-5))
  return at.sub(.5).abs().div(steep).add(float(.8).sub(up).div(.15).clamp(0,1).mul(9)).add(float(.016).sub(steep).div(.004).clamp(0,1).mul(9)) as F
}
/** Water runs off a bank, and its grass is thinner and yellower for it. */
export const dryness=(tone:V3,rise:F)=>tone.mul(mix(vec3(1),vec3(1.6,1.2,1.1),smoothstep(.35,1.1,rise).mul(.65)))
/** Paths and pavements. The map draws some of them up a bank, and where the ground stands less upright than `LEVEL` grass grows there too. */
export const WALKS=[6,9,10,11,23,24] as const,LEVEL=.92
/** Beside a wall the ground is lit as if it were level, and may still fall away. There the face that is drawn decides. Steeper than `SHEER` it is the wall. */
export const SHEER=2.8
export const hidden=(drawn:number,lit:number)=>drawn>lit*1.5+.4&&drawn<SHEER
const BESIDE=[[.38,0],[-.38,0],[0,.38],[0,-.38]] as const
const walks=Uint8Array.from({length:256},(_,id)=>Number((WALKS as readonly number[]).includes(id)))

/** How much more light of the sky a lawn in the shade gives back than its colour says, and what its blades mirror of that sky. */
const OPEN=1.8,WAX=.015
/** The light of the sky on grass that no sun reaches. The colour of a blade is dark towards its foot, and what the picture measures between
 * the blades takes the same light once more. In the sun that hardly shows, but in the shade there is no other light, and a lawn went
 * nearly black. Blades also have a coat of wax, and that gives back the sky as it is. Below a closed sky only Ultra needs it: there the light
 * between the blades is measured, and a lawn on a grey day was half as bright as in a photograph. With all of it, it was brighter than there. `share` is how much of the ground is grass. */
export function skyOnGrass({directDiffuse,indirectDiffuse}:Light,share:F,{cloud,night,snow}:{cloud:F;night:F;snow:F}){
  const own=max(diffuseColor.rgb,.004),shade=float(1).sub(smoothstep(.04,.3,luminance(directDiffuse.div(own)))).mul(share).mul(smoothstep(.5,.93,cloud).mul(initialLevel.passes===3?.75:1).oneMinus()).mul(night.oneMinus()).mul(snow.oneMinus())
  indirectDiffuse.assign(mix(indirectDiffuse,indirectDiffuse.div(own).mul(diffuseColor.rgb.mul(OPEN).add(WAX)),shade))
}

/** `late` runs from 0 in June, when a lawn is green all over, to 1 in the drought of August. The colour of a place in the grass, seen from so far that its blades are one. `grain` reads the noise of the ground at so many texels a metre. */
export function turfTone(p:V2,id:F,late:F,grain:(p:V2,pace:number)=>F){
  const patina=grain(p,.293).toVar(),m=grain(p,.71).toVar(),broad=grain(p,.049).toVar()
  const lush=smoothstep(.36,.66,grain(p,1.43).mul(.5).add(patina.mul(.3)).add(m.mul(.2))).toVar()
  const parched=smoothstep(.45,.70,broad.mul(.55).add(patina.mul(.3)).add(m.mul(.15))).toVar()
  const green=mix(mix(vec3(.079,.134,.030),vec3(.105,.148,.040),late),mix(vec3(.047,.098,.024),vec3(.060,.104,.030),late),lush)
  const lawn=mix(green,vec3(.20,.18,.078),parched.mul(lush.mul(-.35).add(.48)).mul(late.mul(.82).add(.18)))
  const floor=mix(vec3(.082,.108,.036),vec3(.135,.10,.056),smoothstep(.4,.62,patina.mul(.6).add(m.mul(.4))))
  return {tone:select(id.greaterThan(1.5).and(id.lessThan(2.5)),floor,lawn),lush,parched,patina}
}

/** Whether a place lies inside a house of several rings. */
export function within(poly:readonly (readonly [number,number][])[],x:number,z:number){
  let odd=false
  for(const ring of poly){
    let [a,b]=ring[ring.length-1]
    for(const [c,d] of ring){
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)odd=!odd
      a=c;b=d
    }
  }
  return odd
}

const BALLAST=15,HEDGE=3,LAWN=.078
/** From 0, a mown lawn, to 1, where nobody has mown since June: banks, the sides of a railway, rough ground and some verges. */
export function wildness(tile:Pick<Tile,'h'|'ground'|'dim'|'factor'|'x'|'z'>&{buildings?:unknown},id:number,x:number,z:number,rise:number){
  const steep=Math.max(0,Math.min(1,(rise-STEEP*.6)/(STEEP*.6)))
  if(steep===1)return 1
  for(const [a,b] of [[2.4,0],[-2.4,0],[0,2.4],[0,-2.4]])if(surfaceId(tile,x+a,z+b)===BALLAST)return 1
  if(id<2&&mown(tile,x,z))return steep
  return Math.max(steep,id===1?Math.max(0,Math.min(1,(patch(x,z,.105)-.59)*6)):.8)
}
/** Metres that the ground rises to the metre. */
export function riseAt({h,x:x0,z:z0}:Pick<Tile,'h'|'x'|'z'>,x:number,z:number){
  const a=Math.max(1,Math.min(SIZE-1,Math.round(x-x0))),b=Math.max(1,Math.min(SIZE-1,Math.round(z-z0))),p=b*(SIZE+1)+a
  return Math.hypot(h[p+1]-h[p-1],h[p+SIZE+1]-h[p-SIZE-1])*.005
}

interface Cover {paved(x:number,z:number):boolean;gone(x:number,z:number):boolean}
type Rails=(x:number,z:number)=>readonly number[]
/** `kind` holds the height, the ground, what the tuft is and how sheltered it stands. `way` holds the slope, east and south, and where it leans. */
export interface Sward {n:number;root:Float32Array<ArrayBuffer>;kind:Float32Array<ArrayBuffer>;way:Float32Array<ArrayBuffer>}

/** Metres from the points of a cell to where no grass grows, and to the nearest wall, trunk or post. Below zero is inside. */
function* bounds(tile:Tile,x0:number,z0:number,ground:(x:number,z:number)=>number):Work<{edge:Float32Array;foot:Float32Array;/** Whether a hedge stands in or right beside the cell. */hedges:boolean}>{
  const edge=new Float32Array(WIDE*WIDE),foot=new Float32Array(WIDE*WIDE).fill(1),far=(RIM-1)*STEP
  let hedges=false
  for(let n=0;n<edge.length;n++){
    const id=ground(x0+(n%WIDE-RIM)*STEP,z0+(Math.floor(n/WIDE)-RIM)*STEP)
    edge[n]=growth[id]?far:0
    if(id===HEDGE)hedges=true
  }
  yield
  const near=(n:number,m:number,by:number)=>{if(edge[m]+by<edge[n])edge[n]=edge[m]+by}
  for(let n=WIDE+1;n<edge.length;n++){near(n,n-1,STEP);near(n,n-WIDE,STEP);near(n,n-WIDE-1,STEP*1.414);near(n,n-WIDE+1,STEP*1.414)}
  for(let n=edge.length-WIDE-2;n>=0;n--){near(n,n+1,STEP);near(n,n+WIDE,STEP);near(n,n+WIDE+1,STEP*1.414);near(n,n+WIDE-1,STEP*1.414)}
  yield
  const span=(a:number,b:number,from:number)=>[Math.max(0,Math.ceil((a-from)/STEP)+RIM),Math.min(WIDE-1,Math.floor((b-from)/STEP)+RIM)] as const
  /** Lowers the points of a box to a distance. */
  function around(ax:number,az:number,bx:number,bz:number,away:(x:number,z:number)=>number){
    const [u0,u1]=span(ax,bx,x0),[v0,v1]=span(az,bz,z0)
    for(let v=v0;v<=v1;v++)for(let u=u0;u<=u1;u++){
      const n=v*WIDE+u
      foot[n]=Math.min(foot[n],away(x0+(u-RIM)*STEP,z0+(v-RIM)*STEP))
    }
  }
  for(const [,poly] of tile.walls??[]){
    for(const ring of poly){
      let [a,b]=ring[ring.length-1]
      for(const [c,d] of ring){
        const ax=a,az=b,dx=c-a,dz=d-b,l2=dx*dx+dz*dz||1
        a=c;b=d
        around(Math.min(ax,c)-1,Math.min(az,d)-1,Math.max(ax,c)+1,Math.max(az,d)+1,(x,z)=>{
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2))
          return Math.hypot(x-ax-t*dx,z-az-t*dz)
        })
      }
    }
    const xs=poly.flatMap(ring=>ring.map(([x])=>x)),zs=poly.flatMap(ring=>ring.map(([,z])=>z))
    around(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),(x,z)=>within(poly,x,z)?-1:1)
  }
  yield
  const post=(x:number,z:number,r:number)=>around(x-r-1,z-r-1,x+r+1,z+r+1,(u,v)=>Math.hypot(u-x,v-z)-r)
  for(const [x,,z,h,kind] of tile.plants)if(h>3&&kind!=='bush')post(x,z,.1+h*.02)
  for(const [kind,x,,z,,size] of tile.props)post(x,z,kind==='trod'?size*.8:.08)
  for(const [x,z,r] of slabsOf(tile))post(x,z,r*.9)
  return {edge,foot,hedges}
}

/** Places the tufts of one cell. `gravel` is how far from the middle of a track no grass grows. In `winter` only those that stand out of the snow. */
export function* swardSteps(tile:Tile,i:number,k:number,{paved,gone}:Cover,near:readonly number[],rails:Rails|undefined,gravel:number,winter=false):Work<Sward>{
  const x0=i*CELL,z0=k*CELL,total=CELL*CELL*TUFTS,room=2*total,root=new Float32Array(room*4),kind=new Float32Array(room*4),way=new Float32Array(room*4)
  // The slope at every metre, as the ground is drawn, and as far around the cell as feet and edges are asked for.
  const rim=4,wide=CELL+2*rim+2,east=new Float32Array(wide*wide),south=new Float32Array(wide*wide)
  for(let b=0;b<wide;b++)for(let a=0;a<wide;a++){
    const x=Math.min(SIZE,Math.max(0,x0-tile.x+a-rim)),z=Math.min(SIZE,Math.max(0,z0-tile.z+b-rim)),p=z*(SIZE+1)+x,n=b*wide+a
    if(tile.shift?.points.has(p)){
      const [e,up,s]=wallNormal(tile.h,x,z)
      east[n]=-e/up;south[n]=-s/up
      continue
    }
    east[n]=(tile.h[x<SIZE?p+1:p]-tile.h[x?p-1:p])*.005
    south[n]=(tile.h[z<SIZE?p+SIZE+1:p]-tile.h[z?p-SIZE-1:p])*.005
  }
  const blend=(of:Float32Array,wide:number,u:number,v:number)=>{
    const a=Math.floor(u),b=Math.floor(v),f=u-a,g=v-b,n=b*wide+a
    return (of[n]*(1-f)+of[n+1]*f)*(1-g)+(of[n+wide]*(1-f)+of[n+wide+1]*f)*g
  }
  const reach=.1,high=(x:number,z:number)=>localSurface(tile,x,z).y
  const slopes=(x:number,z:number):readonly [number,number]=>{
    const e=blend(east,wide,x-x0+rim,z-z0+rim),s=blend(south,wide,x-x0+rim,z-z0+rim),a=Math.max(0,Math.min(SIZE-1,Math.floor(x-tile.x))),b=Math.max(0,Math.min(SIZE-1,Math.floor(z-tile.z))),p=b*(SIZE+1)+a,{h}=tile
    if(Math.max(h[p],h[p+1],h[p+SIZE+1],h[p+SIZE+2])-Math.min(h[p],h[p+1],h[p+SIZE+1],h[p+SIZE+2])<35)return [e,s]
    const de=(high(x+reach,z)-high(x-reach,z))/(2*reach),ds=(high(x,z+reach)-high(x,z-reach))/(2*reach)
    return hidden(Math.hypot(de,ds),Math.hypot(e,s))?[de,ds]:[e,s]
  }
  /** What the ground is painted as. */
  const ground=(x:number,z:number)=>{
    const id=surfaceId(tile,x,z)
    if(!walks[id])return id
    const [e,s]=slopes(x,z)
    return 1/Math.hypot(1,e,s)<LEVEL?0:id
  }
  const {edge,foot,hedges}=yield* bounds(tile,x0,z0,ground)
  const side=CELL/.5+3,worn=Float32Array.from({length:side*side},(_,n)=>trodden(ground,x0+(n%side-1)*.5,z0+(Math.floor(n/side)-1)*.5))
  yield
  const add=(at:readonly number[],like:readonly number[],lies:readonly number[])=>{
    if(winter&&!outOfSnow(like[2],like[0]))return
    root.set(at,n*4);kind.set(like,n*4);way.set(lies,n*4)
    n++
  }
  /** What a tuft is and how high it stands, beside a track that keeps it `low` and where feet have worn a `share` of it. */
  const grow=(id:number,px:number,pz:number,rise:number,wild:number,wall:number,pick:number,lot:number,low:boolean,share:number)=>{
    const clump=patch(px+31,pz-17,5.3)*.6+patch(px,pz,1.9)*.4
    const hedge=hedges&&id!==HEDGE&&!low&&BESIDE.some(([a,b])=>surfaceId(tile,px+a,pz+b)===HEDGE),trim=low?0:Math.max(hedge?.75:0,1-wall/TRIM)
    let sort=LEAF,tall=(id===0&&mown(tile,px,pz)?LAWN:growth[id][0])*(.8+.5*clump)*(1+2.2*wild*(.4+.8*clump))
    if(trim>lot*.8){sort=pick<.13?SEED:LONG;tall=.14+.26*pick+.1*trim+.12*wild}
    else if(!low&&share<=0&&id!==2&&lot<.03+.12*wild&&clump>.4){sort=SEED;tall=(.16+.16*pick)*(1+1.9*wild)}
    else if(!low&&share<=0&&clump>.7-.24*wild&&lot<.5+.3*wild){sort=LONG;tall=(.10+.10*pick)*(1+2*wild*(.3+clump))}
    // Nobody has cut a bank since June.
    if(!low)tall*=1+.55*Math.max(0,Math.min(1,(rise-.3)/.35))
    return {sort,tall,trim}
  }
  let seed=Math.imul(i,73856093)^Math.imul(k,19349663)|1,n=0
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  for(let j=0;j<total;j++){
    if(j&&j%512===0)yield
    const px=x0+random()*CELL,pz=z0+random()*CELL,chance=random(),pick=random(),lot=random()
    const id=ground(px,pz),type=growth[id]
    if(id===9&&lot<.5&&patch(px,pz,3.3)>.4&&BESIDE.some(([a,b])=>surfaceId(tile,px+a,pz+b)<2)){
      if(winter)continue
      // Grass creeps in from the sides of a gravel path.
      const at=localSurface(tile,px,pz)
      if(at.blocked||gone(px,pz)||paved(px,pz)||rails?.(px,pz).length)continue
      add([px,at.y,pz,pick],[.035+.06*pick,1,pick<.2?LONG:LEAF,0],[0,0,0,0])
      continue
    }
    if(!type||chance>type[1])continue
    const u=(px-x0)/STEP+RIM,v=(pz-z0)/STEP+RIM,off=blend(edge,WIDE,u,v),wall=blend(foot,WIDE,u,v)
    if(off<.07||wall<.02)continue
    // Where the edge is worn, earth lies bare for up to a hand and a half.
    if(off<WORN*(1-SOUND)&&lot<.9&&off<WORN*(patch(px,pz,BALD)-SOUND))continue
    const [e,s]=slopes(px,pz),se=Math.max(-2,Math.min(2,e)),ss=Math.max(-2,Math.min(2,s)),rise=Math.sqrt(se*se+ss*ss)
    let wild=NaN
    // On level ground nothing below makes a tuft taller or more of a stalk. Most of a winter's lawn ends here, before the slow questions.
    if(winter&&rise<=.35){
      // Away from walls and hedges the lot alone says that most stay a leaf, and on a mown lawn long blades are never tall enough.
      const plain=wall>=TRIM&&!(hedges&&lot<.75/.8)
      if(plain&&lot>=.8)continue
      wild=wildness(tile,id,px,pz,rise)
      if(plain&&lot>=(wild?.5+.3*wild:.03))continue
      const {sort,tall}=grow(id,px,pz,rise,wild,wall,pick,lot,false,0)
      if(!outOfSnow(sort,tall))continue
    }
    const at=localSurface(tile,px,pz)
    if(!tile.walls&&at.blocked)continue
    // On rock a little earth lies in the cracks.
    const rocky=rockAt(tile,px,pz)>.35+.25*(lot-.5)
    if(rocky&&(patch(px,pz,3.7)<.7||lot<.5))continue
    let low=false,rail=false
    if(rails)for(const s of rails(px,pz)){
      const ax=near[s],az=near[s+1],dx=near[s+2]-ax,dz=near[s+3]-az,l2=dx*dx+dz*dz||1,along=((px-ax)*dx+(pz-az)*dz)/l2
      if(along<-.1||along>1.1)continue
      const apart=Math.abs((px-ax)*dz-(pz-az)*dx)/Math.sqrt(l2)
      if(apart<gravel&&Math.abs(at.y-near[s+4])<1||Math.abs(apart-.53)<.2){rail=true;break}
      if(apart<1.7)low=true
    }
    if(rail||gone(px,pz)||paved(px,pz))continue
    // Nobody cuts a corner over a bank.
    const share=id===3||rise>STEEP?0:(worn[(Math.round((pz-z0)*2)+1)*side+Math.round((px-x0)*2)+1]-.47)/.2
    // Grass creeps back over trodden earth from the sides, low and in small tufts.
    const creeps=share>pick*1.1
    if(creeps&&(share>2.5||lot>.5||patch(px+9,pz+4,3.1)<.5+.09*share))continue
    const path=rise>CLIMB&&!low?wayUp(px,pz,se,ss):9
    // Blades grow into a path from both sides, ever fewer of them.
    if(path<TREAD*(.3+1.7*lot))continue
    // Where a bank ends above, the ground dries out. There the grass stands thin, and more of it is in seed.
    let top=0
    if(rise>CLIMB){
      const [a,b]=slopes(Math.max(x0-2,Math.min(x0+CELL+2,px+se/rise*1.7)),Math.max(z0-2,Math.min(z0+CELL+2,pz+ss/rise*1.7)))
      top=Math.max(0,Math.min(1,1.25-1.5*Math.max(0,(a*se+b*ss)/rise)/rise))
    }
    if(lot<top*.28)continue
    // Some verges were mown last week and some a month ago. On a bank nobody mows.
    if(low)wild=0
    else if(isNaN(wild))wild=wildness(tile,id,px,pz,rise)
    const grown=grow(id,px,pz,rise,wild,wall,pick,lot,low,share),{trim}=grown
    let {sort,tall}=grown
    if(top>.2&&pick<top*.3){sort=SEED;tall=.3+.25*lot}
    tall*=1-.3*top
    if(creeps){sort=LEAF;tall=.02+.045*pick}
    else if(share>0)tall*=1-.55*share
    if(path<.75)tall*=.3+.7*Math.max(0,(path-TREAD)/(.75-TREAD))
    if(low)tall=Math.min(tall,.075)
    // Lean over the edge, and away from a wall.
    const slope=(of:Float32Array)=>[blend(of,WIDE,u+.5,v)-blend(of,WIDE,u-.5,v),blend(of,WIDE,u,v+.5)-blend(of,WIDE,u,v-.5)] as const
    let le=0,ls=0
    if(off<HANG&&!low){
      const [a,b]=slope(edge),long=Math.hypot(a,b)||1,by=(1-off/HANG)*.75
      le-=a/long*by;ls-=b/long*by
      if(sort===LEAF)tall*=1+.7*lot*(1-off/HANG)
    }
    if(trim){
      const [a,b]=slope(foot),long=Math.hypot(a,b)||1
      le+=a/long*trim*.5;ls+=b/long*trim*.5
    }
    add([px,at.y,pz,pick],[tall,id,sort,Math.max(trim,off<.5?(.5-off)*1.2:0)],[se,ss,le,ls])
    // The map measures a slope from above, where a steep one is short. It has as many tufts to the metre as a lawn.
    if(rise>.35)for(let more=(Math.hypot(1,rise)-1)*1.25;more>0&&n+total-j<room;more--){
      if(random()>more)break
      const x=px+.16*(random()-.5),z=pz+.16*(random()-.5)
      add([x,at.y+(x-px)*se+(z-pz)*ss,z,random()],[tall*(.7+.5*lot),id,sort===SEED?LONG:sort,0],[se,ss,le,ls])
    }
  }
  return {n,root,kind,way}
}

/** The blades of one tuft: side, height and number for each point. The simple ones come first, as only they are drawn far away. */
export function tuftShape(){
  const simple=[-1,0,1,0,-.8,.45,.8,.45,0,1],fine=[-1,0,1,0,-.9,.36,.9,.36,-.58,.72,.58,.72,0,1],shape:number[]=[],index:number[]=[]
  for(let i=0;i<SIMPLE+FINE;i++){
    const from=shape.length/3,rows=i<SIMPLE?simple:fine
    for(let j=0;j<rows.length;j+=2)shape.push(rows[j],rows[j+1],i)
    index.push(...(i<SIMPLE?[0,1,2,2,1,3,2,3,4]:[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6]).map(v=>v+from))
  }
  return {shape:new Float32Array(shape),index}
}
/** How many numbers of the index to draw for a cell so many metres away. */
export const drawn=(away:number)=>away<13?SIMPLE*9+FINE*15:away<26?27:9

export interface Around {t:F;autumn:F;rain:F;snow:F;late:F;night:F}
/** What a lamp leaves of its light on grass. By day the sky fills a tuft from all sides. A lamp shines from one place, so a blade has a dark
 * side, and little gets down to its foot: `up` is 0 there and 1 at the tip. The turf below, seen from above, gets the mean of that. */
const TIPS=.62,FEET=.05
export const lampOnGrass=(light:Pick<Light,'directDiffuse'>,share:F,night:F,up?:F)=>{
  light.directDiffuse.mulAssign(mix(1,up?mix(FEET,TIPS,up.mul(up)):float(.42),share.mul(night)))
}
/** How much further a blade leans out of the level by night, for the light of a lamp. By day that would make a lawn harsh. */
const SIDED=1.3
/** Written for each point of a blade and read for each pixel. The tip is -1 on a fallen leaf, which lies on top and has nothing before it. */
export const bladeColour=inside('vec3','bladeColour'),bladeTip=inside('float','bladeTip')

export function swardPosition({t,autumn,rain,snow,late,night}:Around,read:(p:V2)=>F,pixel:F,reach:F){
  const one=float(1),grain=(p:V2,pace=1)=>read(p.mul(pace))
  return Fn(()=>{
    const root=attribute<'vec4'>('root','vec4'),kind=attribute<'vec4'>('kind','vec4'),way=attribute<'vec4'>('way','vec4'),shape=positionGeometry,strand=shape.z
    const long=step(.5,kind.z).mul(step(kind.z,1.5)).toVar(),seed=step(1.5,kind.z).toVar(),leaf=one.sub(long).sub(seed)
    // The head of a stalk takes the last third.
    const up=mix(shape.y,select(shape.y.lessThan(.5),shape.y.mul(1.9),shape.y.mul(.57).add(.43)),seed).toVar()
    const own=fract(root.w.mul(13.7).add(strand.mul(.618))).toVar(),pick=fract(own.mul(7.31)).toVar(),turn=own.mul(39.7).toVar(),lot=(k:number)=>fract(own.mul(k))
    const across=vec2(cos(turn),sin(turn)).toVar(),ahead=vec2(across.y.negate(),across.x).toVar(),away=distance(root.xyz,cameraPosition).toVar(),calm=smoothstep(5,24,away).toVar()
    const swirl=strand.mul(2.4).add(root.w.mul(50)).toVar(),apart=vec2(cos(swirl),sin(swirl)).mul(strand).mul(mix(.0115,.0045,max(long,seed))).toVar(),p=root.xz.add(apart).toVar()
    // Lose the outer blades of a tuft first. A stalk close by needs its bend, and only its simple blades are drawn far away.
    const last=select(strand.lessThan(.5),1e4,select(strand.lessThan(2.5),26,13)),spare=one.sub(smoothstep(last.mul(.62),last,away.add(pick.mul(2))))
    const stalks=mix(1,select(strand.lessThan(SIMPLE-.5),smoothstep(8,11,away),step(.35,lot(5.3))),seed)
    // The snow lies higher than a mown lawn and its clumps. Only what grew tall stands out of it.
    const winter=mix(1,seed.add(long.mul(step(.6,lot(8.7)))).mul(smoothstep(BURIED,.38,kind.x)),snow)
    const kept=one.sub(smoothstep(reach.mul(.42),reach.mul(.93),away.add(pick.mul(reach).mul(.19)))).mul(spare).mul(stalks).mul(winter).toVar()
    const {tone,lush,patina}=turfTone(p,kind.y,late,grain)
    // Leaves gather in drifts, most of them at edges, walls and trunks. In summer some of last year's are left there. Close by
    // only the true ones of `litter.ts` lie, as these are bent blades and look like shards.
    const drift=smoothstep(.36,.64,grain(p,.049).mul(.45).add(patina.mul(.55))),share=mix(kind.w.mul(.03).add(.004),drift.mul(.26).add(kind.w.mul(.4)).add(.02),autumn).mul(smoothstep(8,16,away))
    const fallen=step(one.sub(share),lot(29.3)).mul(leaf).mul(one.sub(snow)).toVar()
    const grown=mix(mix(lot(3.17).mul(.8).add(.42).mul(lush.mul(.75).add(.68)),lot(3.17).mul(.55).add(.55),long),lot(3.17).mul(.4).add(.7),seed)
    // The snow of a whole winter has pressed it flat.
    const tall=mix(kind.x.mul(grown),pick.mul(.03).add(.045),fallen).mul(kept).mul(thawed.mul(pick.mul(.3).add(.45)).oneMinus()).toVar()
    const head=smoothstep(.66,.8,up).mul(seed).toVar()
    const narrow=mix(mix(pick.mul(.0013).add(.0015),pick.mul(.0018).add(.0021),long),mix(.0009,pick.mul(.0022).add(.0024),head),seed)
    // A blade never gets thinner than its pixel, or far rows would sparkle.
    const breadth=max(mix(narrow,.022,fallen),away.mul(pixel).mul(mix(.7,.26,seed))).mul(step(.001,kept))
    const blows=blow(p).toVar(),sway=blows.mul(sin(t.mul(own.mul(3).add(4)).add(own.mul(90))).mul(.24).add(1)).div(blows.mul(.6).add(1))
    const loose=lot(11.3).toVar(),lay=mix(mix(loose.mul(loose).mul(1.05).add(.16),loose.mul(.95).add(.3),long),loose.mul(.3).add(.05),seed)
    const lean=ahead.mul(lay).add(way.zw).sub(way.xy.mul(.4)).add(wind.way.mul(sway.mul(1.15).sub(.12))).toVar(),flutter=float(0).toVar()
    // The wake of a tram lays it down for a moment, its tips whip, and a leaf that lies on it flaps.
    if(stirs()){
      const gale=rush(p).toVar()
      lean.addAssign(lays(gale).add(across.mul(sin(t.mul(own.mul(6).add(13)).add(own.mul(90))).mul(gale.z).mul(.2))))
      flutter.assign(sin(t.mul(own.mul(9).add(16)).add(own.mul(70))).mul(.5).add(.5).mul(gale.z.mul(.035).min(.09)))
    }
    // On a steep side the long grass hangs downhill and its tips point at the foot.
    const rise=length(way.xy).toVar(),hang=smoothstep(.38,1.15,rise).mul(mix(1,.35,seed)).mul(smoothstep(.08,.2,kind.x)).toVar()
    lean.subAssign(way.xy.div(rise.max(.01)).mul(hang).mul(lot(19.1).mul(.5).add(.35)))
    const bend=up.mul(up).toVar(),bow=dot(lean,lean).mul(.3).min(.62).add(hang.mul(lot(27.7).mul(.35).add(.35)))
    const out=across.mul(shape.x).mul(breadth).add(lean.mul(bend).mul(tall)).add(ahead.mul(head).mul(up.sub(.66)).mul(tall).mul(.5)).toVar()

    const level=one.sub(calm.mul(.8)).mul(.62).mul(night.mul(SIDED).add(1))
    normalLocal.assign(normalize(vec3(ahead.x.mul(level).sub(way.x),1,ahead.y.mul(level).sub(way.y))))
    const near=one.sub(smoothstep(8,24,away)).toVar(),ink=dryness(tone as V3,length(way.xy)).toVar()
    // Every blade has its own green. Between them stand dead ones.
    ink.mulAssign(mix(vec3(1),mix(vec3(.78,.92,.86),vec3(1.26,1.1,.78),lot(17.7)),near))
    ink.assign(mix(ink,vec3(.33,.275,.145),step(late.mul(-.06).add(.96),lot(23.9)).mul(leaf).mul(near).mul(.75)))
    ink.mulAssign(mix(vec3(1),vec3(.74,.88,.84),long))
    ink.assign(mix(ink,ink.mul(vec3(1.24,.96,.74)),autumn))
    ink.assign(mix(ink,mix(vec3(.19,.19,.088),mix(vec3(.31,.27,.155),vec3(.25,.18,.135),fract(root.w.mul(91.7))),head),seed))
    ink.assign(mix(ink,vec3(.36,.285,.16),snow))
    ink.assign(mix(ink,mix(vec3(.062,.056,.028),vec3(.19,.155,.085),lot(31.7)),thawed.mul(.8)))
    const yellow=mix(vec3(.52,.36,.05),vec3(.38,.15,.032),step(.7,turn.fract()))
    ink.assign(mix(ink,mix(vec3(.15,.095,.055),yellow,autumn.mul(step(pick,.8))),fallen))
    const top=smoothstep(0,1,up).toVar(),shade=mix(mix(.4,1.24,top).mul(lot(41.3).mul(.34).add(.86)),1,calm.mul(.85))
    bladeColour.assign(ink.mul(mix(shade,lot(41.3).mul(.5).add(.7),fallen)).mul(one.sub(rain.mul(.2))))
    bladeTip.assign(mix(top,-1,fallen))
    // A leaf rests on the mown tips and hardly rises.
    const height=mix(up.mul(tall).mul(one.sub(bend.mul(bow))),min(kind.x,.09).mul(lot(5.9)).mul(.7).mul(kept).add(up.mul(.012)).add(flutter.mul(kept)),fallen)
    out.addAssign(ahead.mul(fallen).mul(up).mul(.05))
    return vec3(p.x.add(out.x),root.y.add(dot(apart,way.xy)).add(height).sub(.008),p.y.add(out.y))
  })()
}
