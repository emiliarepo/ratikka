// Single prints of shoes and tyres around the eye. They lie below the map of wheels and feet, in the same
// texture: a list for every square metre, which repeats every 64 m, as nobody sees a print from half that far.
import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,cameraPosition,cos,float,floor,int,ivec2,length,max,min,mix,select,sin,smoothstep,sqrt,texture,vec2,vec3} from 'three/tsl'
import {grit} from './grit.js'
import {number} from './gpu/nodes.js'
import {sendRows} from './gpu/uploads.js'
import {initialLevel} from './levels.js'
import {TRACE_SIDE as SIDE,TRACE_SLOTS as SLOTS,TRACE_TEXELS as TEXELS,rutSide,ruts,traceRow,wheelMarks} from './ruts.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Whether there are any. High and Ultra draw them. */
export const traced=!initialLevel.compact&&initialLevel.detail===2
export const LEFT=1,RIGHT=2,TYRE=3
export interface Trace {
  x:number;y:number;z:number
  /** The way of the toes, as a turn to the left. */
  yaw:number
  kind:1|2|3
  /** Length of a shoe in metres. */
  size:number
  /** How deep it went in, and how wet the sole was, from 0 to 1. */
  press:number;wet:number
  /** The player's own. */
  own:boolean
}
interface Kept extends Trace {/** How much snow had fallen, how long it had thawed and when it was, as this was made. */fallen:number;thawed:number;born:number}

/** Seconds of thick snowfall that fill a print, seconds of thaw that open it to its widest, and those in which a wet one is down to a third. */
export const FILL=420,THAW=2400,DRY=26
/** Prints that are kept: the player's and those of everybody else. */
export const OWN=1200,OTHERS=2600
/** Metres from the eye where they end, and metres above or below it that count as another street. */
const EDGE=27,STOREY=9
/** Metres from the middle of a print to the end of its rim. */
const REACH={shoe:.21,tyre:.56}
const CELL=SLOTS*TEXELS*4,ROWS=SIDE*CELL/(rutSide*4)
const on=number()

const own:Kept[]=[],others:Kept[]=[]
let fallen=0,thawed=0,now=0,next=0,revision=0
let laid={x:Infinity,z:Infinity,when:-Infinity,fallen:0,thawed:0},anyWet=false
const dirty=new Set<number>()
const wrap=(v:number)=>(v%SIDE+SIDE)%SIDE
const share=(v:number)=>Math.max(0,Math.min(1,v))
/** What is left of a print. */
export const left=(t:Kept)=>({press:t.press*share(1-(fallen-t.fallen)/FILL)*(1-.55*share((thawed-t.thawed)/THAW)),
  wet:t.wet*Math.exp(-Math.max(0,now-t.born)/DRY),wide:share((thawed-t.thawed)/THAW)})

function put(t:Kept){
  const {press,wet,wide}=left(t),r=t.kind===TYRE?REACH.tyre:REACH.shoe,data=ruts.image.data!
  if(press<.03&&wet<.03)return false
  if(wet>=.03)anyWet=true
  for(let k=Math.floor(t.z-r);k<=Math.floor(t.z+r);k++)for(let i=Math.floor(t.x-r);i<=Math.floor(t.x+r);i++){
    const row=wrap(k),first=traceRow*rutSide*4+(row*SIDE+wrap(i))*CELL
    let slot=0
    while(slot<SLOTS&&data[first+slot*TEXELS*4+3])slot++
    // A full square forgets one after the other.
    if(slot===SLOTS)slot=next++%SLOTS
    const at=first+slot*TEXELS*4,turn=t.yaw/(2*Math.PI)
    data[at]=Math.round((t.x-i+.5)/2*255)
    data[at+1]=Math.round((t.z-k+.5)/2*255)
    data[at+2]=Math.round((turn-Math.floor(turn))*256)&255
    data[at+3]=t.kind
    data[at+4]=Math.round(press*255)
    data[at+5]=Math.round(Math.min(1,t.size/.6)*255)
    data[at+6]=Math.round(wet*255)
    data[at+7]=Math.round(wide*255)
    dirty.add(row)
  }
  return true
}
export function leave(t:Trace){
  const kept:Kept={...t,fallen,thawed,born:now},list=t.own?own:others
  if(list.length>=(t.own?OWN:OTHERS))list.shift()
  list.push(kept)
  if(t.own)revision++
  put(kept)
}
/** Everything around an eye anew, for one that has gone on, and as snow and time fill the prints. */
function lay({x,y,z}:Eye){
  const data=ruts.image.data!
  data.fill(0,traceRow*rutSide*4)
  for(let row=0;row<SIDE;row++)dirty.add(row)
  anyWet=false
  for(const list of [others,own])for(let i=list.length-1;i>=0;i--){
    const t=list[i],{press,wet}=left(t)
    if(press<.03&&wet<.03){list.splice(i,1);if(t.own)revision++}
  }
  for(const list of [others,own])for(const t of list)
    if(Math.max(Math.abs(t.x-x),Math.abs(t.z-z))<SIDE/2-1&&Math.abs(t.y-y)<STOREY)put(t)
  laid={x,z,when:now,fallen,thawed}
}
interface Eye {x:number;y:number;z:number}
/** Once a picture. `fall` is how hard it snows and `thaw` how mild it is, from 0 to 1. */
export function ageTraces(display:object,seconds:number,eye:Eye,{fall,thaw}:{fall:number;thaw:number}){
  const step=seconds>0&&seconds<600?seconds:0
  now+=step
  fallen+=step*fall
  thawed+=step*thaw
  on.value=own.length+others.length?1:0
  if(!on.value&&!dirty.size)return
  if(Math.max(Math.abs(eye.x-laid.x),Math.abs(eye.z-laid.z))>3||anyWet&&now-laid.when>1||Math.abs(fallen-laid.fallen)>6||thawed-laid.thawed>30)lay(eye)
  if(!dirty.size)return
  const data=ruts.image.data as Uint8Array<ArrayBuffer>,rows=[...dirty].sort((a,b)=>a-b),long=rutSide*4*ROWS
  for(let i=0;i<rows.length;){
    let n=1
    while(rows[i+n]===rows[i]+n)n++
    const at=traceRow*rutSide*4+rows[i]*long
    // The whole map has not been sent yet, and takes them along.
    if(!sendRows(display,ruts,data.subarray(at,at+n*long),traceRow+rows[i]*ROWS,rutSide))return
    i+=n
  }
  dirty.clear()
}
/** Snow is gone, or somebody plays another day. */
export function clearTraces(){
  if(!own.length&&!others.length)return
  own.length=others.length=0
  revision++
  laid.x=Infinity
}
/** Squares of half a metre where so many have stepped that it is a path, inside a square of the city. */
export function* trampled(west:number,north:number,span:number){
  const count=new Map<number,number>(),n=span*2
  for(const list of [own,others])for(const t of list){
    const i=Math.floor((t.x-west)*2),j=Math.floor((t.z-north)*2)
    if(t.kind===TYRE||i<0||j<0||i>=n||j>=n)continue
    count.set(j*n+i,(count.get(j*n+i)??0)+left(t).press)
  }
  for(const [k,steps] of count)if(steps>2.5)yield {x:west+(k%n+.5)/2,z:north+(Math.floor(k/n)+.5)/2,share:Math.min(.95,steps*.13)}
}

/** The player's prints in a few kB: runs of steps with a place in centimetres, four bytes for each step after it. */
export interface Run {x:number;y:number;z:number;steps:string}
export const tracesRevision=()=>revision
export function packTraces():Run[]{
  const runs:Run[]=[]
  let bytes:number[]=[],x=0,z=0,y=0
  const close=()=>{if(bytes.length)runs[runs.length-1].steps=btoa(String.fromCharCode(...bytes));bytes=[]}
  for(const t of own){
    const {press}=left(t),strong=Math.round(press*63)
    if(!strong)continue
    let dx=Math.round(t.x*100)-x,dz=Math.round(t.z*100)-z
    if(!runs.length||Math.max(Math.abs(dx),Math.abs(dz))>127||Math.abs(t.y-y)>1||bytes.length>=4000){
      close()
      x=Math.round(t.x*100);z=Math.round(t.z*100);y=Math.round(t.y*10)/10
      runs.push({x,y,z,steps:''})
      dx=dz=0
    }
    const turn=t.yaw/(2*Math.PI)
    bytes.push(dx+128,dz+128,Math.round((turn-Math.floor(turn))*256)&255,strong<<2|t.kind)
    x+=dx;z+=dz
  }
  close()
  return runs
}
export function unpackTraces(saved:unknown){
  if(!Array.isArray(saved))return
  for(const run of saved as (Partial<Run>|null)[]){
    if(!run||![run.x,run.y,run.z].every(Number.isFinite)||typeof run.steps!=='string')continue
    let {x,z}=run as Run,raw:string
    try{raw=atob(run.steps)}catch{continue}
    for(let i=0;i+3<raw.length&&own.length<OWN;i+=4){
      const [a,b,yaw,rest]=[0,1,2,3].map(k=>raw.charCodeAt(i+k)),kind=rest&3
      x+=a-128;z+=b-128
      if(kind===LEFT||kind===RIGHT)own.push({x:x/100,y:run.y!,z:z/100,yaw:yaw/256*2*Math.PI,kind,size:.3,press:1,wet:0,own:true,
        fallen:fallen-(1-(rest>>2)/63)*FILL,thawed,born:now})
    }
  }
  laid.x=Infinity
}

const load=(n:F)=>floor((wheelMarks.load(ivec2(int(n.sub(floor(n.div(rutSide)).mul(rutSide))),int(floor(n.div(rutSide)).add(traceRow)))) as unknown as V4).mul(255).add(.5))
/** The prints at a place. `cut` is where a sole or a tyre pressed and `lip` the rim beside it, both from 0 to 1. `lean` is the slope of that for
 * snow one metre deep, `wet` what a sole left on dry stone. `across` and `down` say how far `p` moves in a pixel. Take them before any branch. */
export function tracesAt(p:V2,across:V2,down:V2){
  const cut=(float(0) as F).toVar(),lip=(float(0) as F).toVar(),wet=(float(0) as F).toVar(),lean=(vec2(0) as V2).toVar()
  if(!traced)return {cut,lip,wet,lean}
  const pixel=max(length(across),length(down)).toVar(),far=length(p.sub(cameraPosition.xz)).toVar()
  If(on.greaterThan(0).and(far.lessThan(EDGE)).and(pixel.lessThan(.14)),()=>{
    const cell=floor(p).toVar(),home=cell.sub(floor(cell.div(SIDE)).mul(SIDE)),first=home.y.mul(SIDE).add(home.x).mul(SLOTS*TEXELS).toVar()
    // Most square metres hold no print. One look tells that, before anything is worked out.
    If(load(first).w.greaterThan(.5),()=>{
      // Three places at once, a little apart: the slope comes from them.
      const step=max(pixel.mul(.6),.005).toVar(),cuts=(vec3(0) as V3).toVar(),lips=(vec3(0) as V3).toVar(),fine=smoothstep(.0012,.0035,pixel).oneMinus().toVar()
      // Snow breaks in crumbs, so no edge is a line and no rim goes all the way round.
      const crumbs=(scale:number)=>texture(grit).sample(p.mul(scale/256)).level(float(0)) as unknown as V4,coarse=crumbs(13).toVar(),small=crumbs(61)
      const torn=coarse.r.sub(.5).mul(.022).add(small.g.sub(.5).mul(.013)).toVar(),heaped=smoothstep(.3,.72,coarse.b.mul(.75).add(small.r.mul(.25))).toVar()
      Loop(SLOTS,({i}:{i:Node<'int'>})=>{
        const at=first.add(float(i).mul(TEXELS)).toVar(),a=load(at).toVar()
        If(a.w.lessThan(.5),()=>{Break()})
        const d=p.sub(cell.add(a.xy.div(127.5).sub(.5))).toVar()
        If(length(d).lessThan(.64),()=>{
          const b=load(at.add(1)).div(255).toVar(),turn=a.z.mul(Math.PI/128),c=cos(turn).toVar(),s=sin(turn).toVar(),tyre=a.w.greaterThan(2.5)
          const u=vec3(0,step.mul(c),step.mul(s).negate()).add(d.x.mul(c).sub(d.y.mul(s))).toVar(),v=vec3(0,step.mul(s).negate(),step.mul(c).negate()).sub(d.x.mul(s).add(d.y.mul(c))).toVar()
          const long=select(tyre,1,b.y.mul(2).max(.5)).toVar(),out=select(a.w.greaterThan(1.5),1,-1),U=u.div(long).sub(v.mul(out).mul(.07)).toVar(),V=v.div(long).toVar()
          const round=(x:V3,y:V3)=>sqrt(x.mul(x).add(y.mul(y)))
          const sole=min(round(U.sub(out.mul(.008)),V.mul(.42)).sub(.038),min(round(U,V.sub(.05).mul(.55)).sub(.055),round(U,V.add(.1).mul(.82)).sub(.041))).mul(long)
          const edge=(mix(sole,abs(u).sub(.095),select(tyre,1,0)) as unknown as V3).sub(b.w.mul(.02)).add(torn.mul(b.x)).toVar(),ends=(select(tyre,smoothstep(.57,.5,abs(v)),vec3(1)) as unknown as V3).toVar()
          const soft=pixel.mul(.42).add(.004).add(b.w.mul(.012)).toVar(),shape=(smoothstep(soft,soft.negate(),edge) as unknown as V3).mul(ends).toVar()
          const ribs=sin(select(tyre,v.add(abs(u).mul(.7)).mul(170),v.mul(420)) as unknown as V3).mul(.13).mul(fine).mul(b.w.oneMinus()).add(.87)
          cuts.assign(max(cuts,shape.mul(ribs).mul(b.x)) as unknown as V3)
          lips.assign(max(lips,(smoothstep(soft.add(.024),0,abs(edge.sub(.016))) as unknown as V3).mul(ends).mul(b.x).mul(heaped)) as unknown as V3)
          wet.assign(max(wet,shape.x.mul(b.z)))
        })
      })
      const high=lips.mul(cuts.oneMinus()).mul(.28).sub(cuts).toVar(),near=smoothstep(EDGE-9,EDGE,far).oneMinus().mul(smoothstep(.06,.14,pixel).oneMinus()).toVar()
      cut.assign(cuts.x.mul(near))
      lip.assign(lips.x.mul(cuts.x.oneMinus()).mul(near))
      wet.mulAssign(near)
      lean.assign(vec2(high.x.sub(high.y),high.x.sub(high.z)).div(step).mul(near))
    })
  })
  return {cut,lip,wet,lean}
}
export type Prints=ReturnType<typeof tracesAt>
/** The slope of prints in snow that is so many metres deep. No side of one is steeper than loose snow stands. */
export const sides=({lean}:Prints,depth:F)=>{
  const steep=lean.mul(depth).toVar()
  return steep.div(max(length(steep).div(.95),1))
}
