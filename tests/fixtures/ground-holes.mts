import {parseOpenings,type Expr,type Statement} from '../../web/render/gpu/openings.js'
import type {Sheet} from '../../web/town/ground/carve.js'
import type {Solid} from '../../web/town/ground/holes.js'

// Reads the openings of the ground point by point, as the shader does for a pixel, and compares
// a cut sheet of ground with that. It shares nothing with `holes.ts` except the parser.

type Value=number|boolean|number[]
export type Gone=(x:number,y:number,z:number)=>boolean

const numbers=(v:Value)=>Array.isArray(v)?v:[Number(v)]
const each=(work:(...v:number[])=>number,...values:Value[]):Value=>{
  const lists=values.map(numbers),n=Math.max(...lists.map(l=>l.length))
  const out=Array.from({length:n},(_,i)=>work(...lists.map(l=>l[l.length>1?i:0])))
  return n>1?out:out[0]
}
const clamp=(v:number,low:number,high:number)=>Math.min(high,Math.max(low,v))
const smooth=(low:number,high:number,v:number)=>{const t=clamp((v-low)/(high-low),0,1);return t*t*(3-2*t)}
const vector=(n:number,values:Value[])=>{const all=values.flatMap(numbers);return all.length===1?Array<number>(n).fill(all[0]):all.slice(0,n)}
const calls:Record<string,(...v:Value[])=>Value>={
  float:v=>Number(v),bool:v=>Boolean(v),int:v=>Math.trunc(Number(v)),uint:v=>Math.trunc(Number(v)),
  vec2:(...v)=>vector(2,v),vec3:(...v)=>vector(3,v),vec4:(...v)=>vector(4,v),ivec2:(...v)=>vector(2,v).map(Math.trunc),
  dot:(a,b)=>numbers(a).reduce((sum,v,i)=>sum+v*numbers(b)[i],0),
  length:v=>Math.hypot(...numbers(v)),distance:(a,b)=>Math.hypot(...numbers(each((p,q)=>p-q,a,b))),
  normalize:v=>numbers(v).map(q=>q/(Math.hypot(...numbers(v))||1)),
  cross:(p,q)=>{const a=numbers(p),b=numbers(q);return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]},
  mix:(a,b,t)=>each((p,q,s)=>p*(1-s)+q*s,a,b,t),clamp:(v,a,b)=>each(clamp,v,a,b),smoothstep:(a,b,v)=>each(smooth,a,b,v),
  step:(a,v)=>each((p,q)=>q<p?0:1,a,v),mod:(a,b)=>each((p,q)=>p-q*Math.floor(p/q),a,b),fract:v=>each(p=>p-Math.floor(p),v),
  // What depends on the eye or on a picture counts the same with and without the cut.
  dFdx:()=>[1,0,0],dFdy:()=>[0,0,1],fwidth:()=>0,texelFetch:()=>[0,0,0,0]
}
const pairs:Record<string,(a:number,b:number)=>number|boolean>={
  '<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b,'>>':(a,b)=>a>>>b,'&':(a,b)=>a&b
}
const sums:Record<string,(a:number,b:number)=>number>={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b}
type Slots=Value[]
/** The place in `Slots` of every name that can be seen from here. */
type Seen=ReadonlyMap<string,number>
type Read=(slots:Slots)=>Value
const fixed=(e:Expr):boolean=>e.kind==='number'||e.kind==='unary'&&fixed(e.of)||e.kind==='call'&&e.args.every(fixed)
function reader(e:Expr,seen:Seen,known=false):Read{
  // Most of the numbers of an opening never change, so they are worked out once.
  if(!known&&e.kind!=='number'&&fixed(e)){const v=reader(e,seen,true)([]);return ()=>v}
  const of=(x:Expr)=>reader(x,seen)
  switch(e.kind){
    case 'number':{const v=parseFloat(e.text);return ()=>v}
    case 'name':{
      if(e.name==='true'||e.name==='false'){const v=e.name==='true';return ()=>v}
      const n=seen.get(e.name)
      if(n===undefined)throw Error('An opening reads '+e.name)
      return s=>s[n]
    }
    case 'unary':{const v=of(e.of);return e.op==='!'?s=>!v(s):e.op==='-'?s=>each(q=>-q,v(s)):v}
    case 'part':{
      const v=of(e.of),at=[...e.name].map(c=>c==='x'||c==='r'?0:c==='y'||c==='g'?1:2)
      return at.length>1?s=>{const all=numbers(v(s));return at.map(k=>all[k])}:s=>numbers(v(s))[at[0]]
    }
    case 'item':{const list=of(e.of),at=of(e.at);return s=>numbers(list(s))[Number(at(s))]??0}
    case 'choice':{const test=of(e.test),a=of(e.a),b=of(e.b);return s=>test(s)?a(s):b(s)}
    case 'binary':{
      const {op}=e,a=of(e.a),b=of(e.b)
      if(op==='&&')return s=>Boolean(a(s))&&Boolean(b(s))
      if(op==='||')return s=>Boolean(a(s))||Boolean(b(s))
      if(op==='=='||op==='!=')return s=>(a(s)===b(s))===(op==='==')
      const sum=sums[op] as typeof sums[string]|undefined,pair=pairs[op]
      return sum?s=>{const p=a(s),q=b(s);return typeof p==='number'&&typeof q==='number'?sum(p,q):each(sum,p,q)}:s=>pair(Number(a(s)),Number(b(s)))
    }
    case 'call':{
      const args=e.args.map(of),known=calls[e.name] as typeof calls[string]|undefined
      if(known)return s=>known(...args.map(a=>a(s)))
      const work=(Math as unknown as Record<string,(...n:number[])=>number>)[e.name]
      return s=>each(work,...args.map(a=>a(s)))
    }
  }
}
type Run=(slots:Slots)=>boolean
/** Runs statements until one throws the place away. */
function runner(list:readonly Statement[],outer:Seen,free:{next:number}):Run{
  const seen=new Map(outer),steps=list.map((s):Run=>{
    switch(s.kind){
      case 'block':return runner(s.body,seen,free)
      case 'declare':case 'list':{
        const n=free.next++,values=s.kind==='list'?s.values:[],value=s.kind==='list'?()=>values:reader({kind:'call',name:s.type,args:[s.value]},seen)
        seen.set(s.name,n)
        return slots=>{slots[n]=value(slots);return false}
      }
      case 'assign':{const n=seen.get(s.name)!,value=reader(s.value,seen);return slots=>{slots[n]=value(slots);return false}}
      case 'discard':return ()=>true
      case 'if':{
        const test=reader(s.test,seen),then=runner([s.then],seen,free),other=s.other&&runner([s.other],seen,free)
        return slots=>test(slots)?then(slots):other?.(slots)??false
      }
    }
  })
  return slots=>steps.some(step=>step(slots))
}
/** Whether today's shader would throw a pixel at this place away, on level ground or on an upright face along x or z. */
export function goneBy(text:string,face:'level'|'x'|'z'='level'):Gone{
  // The two steps across the screen lie in the face, so their cross product is the way it looks.
  const [right,down]=face==='x'?[[0,1,0],[0,0,1]]:face==='z'?[[1,0,0],[0,1,0]]:[[1,0,0],[0,0,1]]
  text=text.replace(/dFdx\(\w+\)/g,`vec3(${right.join()})`).replace(/dFdy\(\w+\)/g,`vec3(${down.join()})`)
  const names=['worldPos','vSurface','cameraPosition','rcGround','rcLand','rcOrigin']
  const run=runner(parseOpenings(text),new Map(names.map((name,n)=>[name,n])),{next:names.length})
  return (x,y,z)=>run([[x,y,z],[x,y,z],[x,y+2,z],0,0,[0,0,0]])
}

/** Metres that a cut side may lie beside the one of the shader. */
const NEAR=.004
const around=[-NEAR,NEAR].flatMap(x=>[-NEAR,NEAR].flatMap(y=>[-NEAR,NEAR].map(z=>[x,y,z])))

// Some openings are a slit of two millimetres.
const steps=[-NEAR,-.002,-.001,-5e-4,-2e-4,0,2e-4,5e-4,.001,.002,NEAR]
const finely=[0,-NEAR,NEAR].flatMap(y=>steps.flatMap(x=>steps.map(z=>[x,y,z])))

/** What is wrong with a cut sheet of ground, in words. */
export function compareGround(before:Sheet,after:Sheet,gone:Gone,rest:Gone,tries:number,spots:(turn:number)=>readonly [x:number,z:number],
  /** The same for upright faces. A cut there leaves open edges too. */
  upright:readonly Gone[]=[]){
  const faults:string[]=[],say=(what:string,...at:number[])=>{faults.push(what+' at '+at.map(v=>v.toFixed(3)).join(' '))}
  // Numbers as keys, for speed.
  const CELL=8,MANY=2**24,cellAt=(i:number,k:number)=>i*MANY+k
  const file=({position:p,index}:Sheet)=>{
    const cells=new Map<number,number[]>()
    for(let f=0;f<index.length;f+=3){
      const v=[0,1,2].map(k=>3*index[f+k]),xs=v.map(i=>p[i]),zs=v.map(i=>p[i+2])
      for(let i=Math.floor(Math.min(...xs)/CELL);i<=Math.max(...xs)/CELL;i++)for(let k=Math.floor(Math.min(...zs)/CELL);k<=Math.max(...zs)/CELL;k++){
        const key=cellAt(i,k),list=cells.get(key)
        if(list)list.push(f);else cells.set(key,[f])
      }
    }
    /** Heights of all triangles above a point, and whether it lies nearly on an edge. */
    return (x:number,z:number)=>{
      const heights:number[]=[];let edge=false
      for(const f of cells.get(cellAt(Math.floor(x/CELL),Math.floor(z/CELL)))??[]){
        const [a,b,c]=[0,1,2].map(k=>3*index[f+k])
        const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2],wide=ux*vz-uz*vx
        if(Math.abs(wide)<1e-9)continue
        const dx=x-p[a],dz=z-p[a+2],s=(dx*vz-dz*vx)/wide,t=(ux*dz-uz*dx)/wide,least=Math.min(s,t,1-s-t)
        if(Math.abs(least)*Math.sqrt(Math.abs(wide))<.002)edge=true
        if(least>=0)heights.push(p[a+1]+s*(p[b+1]-p[a+1])+t*(p[c+1]-p[a+1]))
      }
      return {heights,edge}
    }
  }
  const old=file(before),now=file(after)
  // Places are kept to two millimetres so far from the middle of the city, which shows in height on a slope.
  const slope=(x:number,y:number,z:number)=>.003*(1+Math.max(...[[.05,0],[-.05,0],[0,.05],[0,-.05]].map(([dx,dz])=>Math.abs((old(x+dx,z+dz).heights[0]??y)-y)/.05)))
  let compared=0,inHole=0
  for(let n=0;n<tries;n++){
    const [x,z]=spots(n),was=old(x,z)
    if(was.edge||was.heights.length!==1)continue
    const [y]=was.heights,hole=gone(x,y,z)
    // The shader still opens this place.
    if(rest(x,y,z))continue
    if(around.some(([dx,dy,dz])=>gone(x+dx,y+dy,z+dz)!==hole))continue
    const is=now(x,z)
    if(is.edge)continue
    compared++
    if(hole)inHole++
    if(is.heights.length!==(hole?0:1))say(hole?'ground in a hole':is.heights.length?'doubled ground':'missing ground',x,y,z)
    else if(!hole&&Math.abs(is.heights[0]-y)>slope(x,y,z))say('ground moved by '+(is.heights[0]-y).toFixed(3),x,y,z)
  }
  // Every edge belongs to two triangles, or lies on the border of the ground or of a hole.
  const edges=(s:Sheet)=>{
    const found=new Map<number,number>()
    for(let f=0;f<s.index.length;f+=3)for(let k=0;k<3;k++){
      const key=s.index[f+k]*MANY+s.index[f+(k+1)%3]
      found.set(key,(found.get(key)??0)+1)
    }
    return found
  }
  const ends=(key:number)=>[Math.floor(key/MANY),key%MANY] as const
  const alone=(all:Map<number,number>)=>[...all.keys()].map(ends).filter(([a,b])=>!all.has(b*MANY+a))
  const border=alone(edges(before)).map(([a,b])=>[3*a,3*b]),q=before.position,p=after.position
  const mine=edges(after)
  for(const [key,n] of mine)if(n>1)say('the same side of an edge twice',...p.slice(3*ends(key)[0],3*ends(key)[0]+3))
  const onBorder=(x:number,y:number,z:number)=>border.some(([a,b])=>{
    if(Math.min(q[a],q[b])>x+NEAR||Math.max(q[a],q[b])<x-NEAR||Math.min(q[a+2],q[b+2])>z+NEAR||Math.max(q[a+2],q[b+2])<z-NEAR)return false
    const d=[0,1,2].map(k=>q[b+k]-q[a+k]),e=[x-q[a],y-q[a+1],z-q[a+2]],n=d.reduce((s,v)=>s+v*v,0)||1,t=clamp(d.reduce((s,v,k)=>s+v*e[k],0)/n,0,1)
    return Math.hypot(...e.map((v,k)=>v-t*d[k]))<NEAR
  })
  for(const [a,b] of alone(mine)){
    const [x,y,z]=[0,1,2].map(k=>(p[3*a+k]+p[3*b+k])/2)
    if(!onBorder(x,y,z)&&![...around,...finely].some(([dx,dy,dz])=>gone(x+dx,y+dy,z+dz)||upright.some(g=>g(x+dx,y+dy,z+dz))))say('an open edge',x,y,z)
  }
  return {faults,compared,inHole}
}

let seed=7
const random=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff
/** Points all over the ground, but most of them near the holes. */
export const spots=([x0,z0,x1,z1]:readonly number[],solids:readonly Solid[])=>(turn:number):[number,number]=>{
  const [a,b,c,d]=turn%4?solids[turn%solids.length]?.box??[x0,z0,x1,z1]:[x0,z0,x1,z1]
  return [a-.5+random()*(c-a+1),b-.5+random()*(d-b+1)]
}
