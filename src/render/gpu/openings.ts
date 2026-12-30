import type {Material,Plane} from 'three'
import type {Node,NodeMaterial} from 'three/webgpu'
import {Fn,If,abs,bool,cameraPosition,clamp,cos,cross,dFdx,dFdy,dot,float,floor,int,ivec2,max,min,mix,normalize,positionWorld,select,sin,smoothstep,sqrt,
  buffer,renderGroup,uint,vec2,vec3} from 'three/tsl'

// Stations, tunnels and lifts tell where the ground, the sea and their walls give
// way in a few lines of text: `{vec2 p=worldPos.xz-vec2(1.,2.);if(p.x>0.&&p.y<3.)discard;}`.
// This file reads that language, a small part of GLSL, and makes one mask of it.

export type Keep=Node<'bool'>
type V3=Node<'vec3'>
/** What the text may read besides its own variables. `worldPos` and `vSurface` are
 * the place in the world. Only near ground knows its `rcLand` and `rcOrigin`. */
export type Known=Readonly<Record<string,unknown>>

export type Expr=
  |{kind:'number';text:string}
  |{kind:'name';name:string}
  |{kind:'unary';op:string;of:Expr}
  |{kind:'binary';op:string;a:Expr;b:Expr}
  |{kind:'choice';test:Expr;a:Expr;b:Expr}
  |{kind:'call';name:string;args:Expr[]}
  |{kind:'part';of:Expr;name:string}
  |{kind:'item';of:Expr;at:Expr}
export type Statement=
  |{kind:'block';body:Statement[]}
  |{kind:'declare';type:string;name:string;value:Expr}
  |{kind:'list';name:string;values:number[]}
  |{kind:'assign';name:string;value:Expr}
  |{kind:'if';test:Expr;then:Statement;other?:Statement}
  |{kind:'discard'}

const types=new Set(['float','int','uint','bool','vec2','vec3','ivec2'])
// Weakest first.
const levels=[['||'],['&&'],['|'],['^'],['&'],['==','!='],['<','>','<=','>='],['<<','>>'],['+','-'],['*','/','%']]

export function parseOpenings(text:string):Statement[]{
  const words=text.replace(/\/\/[^\n]*|\/\*[^]*?\*\//g,' ')
    .match(/(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[uf]?|\w+|\|\||&&|[<>=!]=|<<|>>|[-+*/]=|\S/g)??[]
  let i=0
  const fail=():never=>{throw Error(`Cannot read an opening at “${words.slice(Math.max(0,i-6),i+6).join(' ')}”`)}
  const is=(word:string)=>words[i]===word&&!!++i
  const need=(word:string)=>{if(!is(word))fail()}
  const name=()=>/^[a-z_]\w*$/i.test(words[i]??'')?words[i++]:fail()
  function list(end:string){
    const items:Expr[]=[]
    if(is(end))return items
    do items.push(expression());while(is(','))
    need(end)
    return items
  }
  function primary():Expr{
    if(is('(')){
      const inner=expression()
      need(')')
      return inner
    }
    if(/^[.\d]/.test(words[i]??''))return {kind:'number',text:words[i++]}
    const word=name()
    if(!is('('))return {kind:'name',name:word}
    return functions.has(word)?{kind:'call',name:word,args:list(')')}:fail()
  }
  function unary():Expr{
    for(const op of ['-','+','!'])if(is(op))return {kind:'unary',op,of:unary()}
    let value=primary()
    for(;;){
      if(is('.'))value={kind:'part',of:value,name:name()}
      else if(is('[')){
        value={kind:'item',of:value,at:expression()}
        need(']')
      }else return value
    }
  }
  function binary(level:number):Expr{
    if(level===levels.length)return unary()
    let a=binary(level+1)
    while(levels[level].includes(words[i])){
      const op=words[i++]
      a={kind:'binary',op,a,b:binary(level+1)}
    }
    return a
  }
  function expression():Expr{
    const test=binary(0)
    if(!is('?'))return test
    const a=expression()
    need(':')
    return {kind:'choice',test,a,b:expression()}
  }
  /** `uint gone[2]=uint[2](1u,2u);`, a table of bits. */
  function table(id:string):Statement{
    while(!is('('))if(!words[i++])fail()
    const values=list(')').map(v=>v.kind==='number'?parseInt(v.text):fail())
    need(';')
    return {kind:'list',name:id,values}
  }
  function statements():Statement[]{
    if(is(';'))return []
    if(is('{')){
      const body:Statement[]=[]
      while(!is('}')){
        if(i>=words.length)fail()
        body.push(...statements())
      }
      return [{kind:'block',body}]
    }
    if(is('if')){
      need('(')
      const test=expression()
      need(')')
      const then=one(),other=is('else')?one():undefined
      return [{kind:'if',test,then,other}]
    }
    if(is('discard')){
      need(';')
      return [{kind:'discard'}]
    }
    is('const')
    const word=name()
    if(!types.has(word)){
      const op=words[i++]??''
      if(!/^[-+*/]?=$/.test(op))fail()
      const value=expression()
      need(';')
      return [{kind:'assign',name:word,value:op==='='?value:{kind:'binary',op:op[0],a:{kind:'name',name:word},b:value}}]
    }
    const found:Statement[]=[]
    do{
      const id=name()
      if(is('['))return [...found,table(id)]
      need('=')
      found.push({kind:'declare',type:word,name:id,value:expression()})
    }while(is(','))
    need(';')
    return found
  }
  const one=():Statement=>({kind:'block',body:statements()})
  const all:Statement[]=[]
  while(i<words.length)all.push(...statements())
  return all
}

// The text has been checked by its own types, so the nodes need no more of them.
type Any=Readonly<Record<string,unknown>>
type Build=(...of:Any[])=>unknown
const functions=new Map<string,Build>(Object.entries({
  float,int,uint,bool,vec2,vec3,ivec2,abs,clamp,cos,cross,dot,floor,max,min,mix,normalize,sin,smoothstep,sqrt,
  dFdx,dFdy,
  texelFetch:(map:Any,at:Any)=>(map as unknown as {load(at:Any):Any}).load(at),
} as unknown as Record<string,Build>))
const operators:Readonly<Record<string,string>>={'||':'or','&&':'and','|':'bitOr','^':'bitXor','&':'bitAnd','==':'equal','!=':'notEqual',
  '<':'lessThan','>':'greaterThan','<=':'lessThanEqual','>=':'greaterThanEqual','<<':'shiftLeft','>>':'shiftRight',
  '+':'add','-':'sub','*':'mul','/':'div','%':'mod'}
const call=(node:Any,method:string,...args:Any[])=>(node[method] as Build).apply(node,args) as Any

/** Do all of these hold, or with `any`, does one? In a shader `&&` and `||` are branches, one inside
 * the other. Metal took half a minute to build the ground of a station whose outline has 20 edges,
 * and one second without the branches. So only the first two of `all`, often a range of heights,
 * spare the pixel the rest. */
function together(tests:readonly Any[],any=false):Any{
  const lead=tests.length<4?tests.length:any?0:2,flat=tests.slice(lead).map(t=>uint(t as unknown as Node<'float'>) as unknown as Any)
  const all=flat.length?[...tests.slice(0,lead),call(flat.reduce((a,b)=>call(a,any?'bitOr':'bitAnd',b)),'equal',uint(1) as unknown as Any)]:tests
  return all.reduce((a,b)=>call(a,any?'or':'and',b))
}
/** The parts of `a&&b&&c`. */
const chain=(e:Expr,op:string):Expr[]=>e.kind==='binary'&&e.op===op?[...chain(e.a,op),...chain(e.b,op)]:[e]

/** The station cut shares a fragment stage with detailed ground. Keep its
 * bits in a uniform buffer, four 32-bit words to each aligned row, so a
 * station does not need an extra sampled texture. In the group of the whole
 * picture, or Three would send all of them again with every draw. */
function bitTables(tables:readonly (readonly number[])[]){
  const values=tables.flat(),words=new Uint32Array(4*Math.ceil(values.length/4))
  words.set(values)
  const rows=buffer(words,'uvec4',words.length/4).setGroup(renderGroup) as unknown as {element(i:Node<'int'>):{element(j:Node<'int'>):Node<'uint'>}}
  let next=0
  return tables.map(table=>{
    const start=next
    next+=table.length
    return (at:Any)=>{
      const i=int(at as unknown as Node<'float'>).add(int(start)).toVar()
      return rows.element(i.div(int(4))).element(i.mod(int(4))) as unknown as Any
    }
  })
}

type Scope=Map<string,Any|((at:Any)=>Any)>
function write(program:readonly Statement[],known:Known,keep:Any){
  const found=[...lists(program)],read=found.length?bitTables(found.map(l=>l.values)):[],tables=new Map(found.map((l,i)=>[l,read[i]]))
  const find=(scopes:readonly Scope[],name:string)=>{
    for(let k=scopes.length-1;k>=0;k--){
      const found=scopes[k].get(name)
      if(found)return found
    }
    throw Error(`An opening reads “${name}”, which this surface does not know`)
  }
  function value(e:Expr,scopes:readonly Scope[]):Any{
    const of=(x:Expr)=>value(x,scopes)
    switch(e.kind){
      case 'number':return (/u$/.test(e.text)?uint(parseInt(e.text)):/^\d+$/.test(e.text)?int(Number(e.text)):float(parseFloat(e.text))) as unknown as Any
      case 'name':return (e.name==='true'||e.name==='false'?bool(e.name==='true'):find(scopes,e.name)) as unknown as Any
      case 'unary':{
        const inner=of(e.of)
        return e.op==='-'?call(inner,'negate'):e.op==='!'?call(inner,'not'):inner
      }
      case 'binary':if(e.op==='&&'||e.op==='||')return together(chain(e,e.op).map(of),e.op==='||')
        return call(of(e.a),operators[e.op],of(e.b))
      case 'choice':return (select as unknown as Build)(of(e.test),of(e.a),of(e.b)) as Any
      case 'part':return of(e.of)[e.name] as Any
      case 'item':{
        if(e.of.kind!=='name')throw Error('Only a table has entries')
        return (find(scopes,e.of.name) as (at:Any)=>Any)(of(e.at))
      }
      case 'call':return functions.get(e.name)!(...e.args.map(of)) as Any
    }
  }
  function run(statements:readonly Statement[],outer:readonly Scope[]){
    const own:Scope=new Map(),scopes=[...outer,own]
    for(const s of statements)switch(s.kind){
      case 'block':run(s.body,scopes);break
      case 'declare':own.set(s.name,call(value({kind:'call',name:s.type,args:[s.value]},scopes),'toVar'));break
      case 'list':own.set(s.name,tables.get(s)!);break
      case 'assign':call(find(scopes,s.name) as Any,'assign',value(s.value,scopes));break
      case 'discard':call(keep,'assign',bool(false) as unknown as Any);break
      case 'if':{
        const {then,other}=s,branch=If(value(s.test,scopes) as unknown as Keep,()=>{run([then],scopes)})
        if(other)branch.Else(()=>{run([other],scopes)})
      }
    }
  }
  run(program,[new Map(Object.entries(known) as [string,Any][])])
}
function* lists(statements:readonly Statement[]):Generator<Extract<Statement,{kind:'list'}>>{
  for(const s of statements){
    if(s.kind==='list')yield s
    else if(s.kind==='block')yield* lists(s.body)
    else if(s.kind==='if')yield* lists(s.other?[s.then,s.other]:[s.then])
  }
}

type Value=number|readonly number[]
type Frame=(Value|((at:number)=>number)|undefined)[]
type Step=(frame:Frame)=>boolean
type Read={whole:boolean;of:(frame:Frame)=>Value}
/** What the text may read on the processor. `texelFetch` finds the red of a picture here. */
export type Place=Readonly<Record<string,Value|((x:number,y:number)=>number)>>
// Thousands of places are asked about for one tile, so none of this makes a list that it does not give back.
const item=(v:Value,i:number)=>typeof v==='number'?v:v[i]
const each=(f:(...of:number[])=>number)=>(...of:Value[]):Value=>{
  let size=0
  for(const v of of)if(typeof v!=='number')size=v.length
  const [a,b,c]=of,at=(i:number)=>of.length===1?f(item(a,i)):of.length===2?f(item(a,i),item(b,i)):f(item(a,i),item(b,i),item(c,i))
  if(!size)return at(0)
  const out=new Array<number>(size)
  for(let i=0;i<size;i++)out[i]=at(i)
  return out
}
const list=(v:Value)=>typeof v==='number'?[v]:v
function sum(a:Value,b:Value){
  if(typeof a==='number')return a*item(b,0)
  let n=0
  for(let i=0;i<a.length;i++)n+=a[i]*item(b,i)
  return n
}
const clampTo=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x))
const maths:Readonly<Record<string,(...of:Value[])=>Value>>={
  int:each(Math.trunc),uint:each(v=>v>>>0),bool:each(v=>+!!v),float:v=>v,
  abs:each(Math.abs),clamp:each(clampTo),cos:each(Math.cos),floor:each(Math.floor),max:each(Math.max),min:each(Math.min),sin:each(Math.sin),sqrt:each(Math.sqrt),
  mix:each((a,b,t)=>a+(b-a)*t),smoothstep:each((a,b,x)=>{const t=clampTo((x-a)/(b-a),0,1);return t*t*(3-2*t)}),
  dot:sum,normalize:v=>{const l=Math.sqrt(sum(v,v));return each(x=>x/l)(v)},
  cross:(a,b)=>{const [x,y,z]=list(a),[u,v,w]=list(b);return [y*w-z*v,z*u-x*w,x*v-y*u]},
  // Edges are softened by the size of a pixel. A place has none.
  dFdx:each(()=>0),dFdy:each(()=>0),
}
const sums:Readonly<Record<string,(a:number,b:number)=>number>>={
  '|':(a,b)=>(a|b)>>>0,'^':(a,b)=>(a^b)>>>0,'&':(a,b)=>(a&b)>>>0,'==':(a,b)=>+(a===b),'!=':(a,b)=>+(a!==b),'<':(a,b)=>+(a<b),'>':(a,b)=>+(a>b),
  '<=':(a,b)=>+(a<=b),'>=':(a,b)=>+(a>=b),'<<':(a,b)=>(a<<b)>>>0,'>>':(a,b)=>a>>>b,'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a%b,
}

/** Reads the same text without a graphics card: is this place in an opening? What stands on the ground
 * asks this, so that grass, snow and bushes go where the ground goes. Openings that only show from
 * below are shut here, because the eye is high above. */
export function openingAt(text:string,known:Place={}):(x:number,y:number,z:number)=>boolean{
  if(!text.trim())return ()=>false
  // Every name has a place in the frame, found once, while the text is read. An inner block may use a name again.
  type Name={at:number;whole:boolean}
  let names=new Map<string,Name>(),size=0
  const name=(n:string,whole:boolean)=>{const at=size++;names.set(n,{at,whole});return at}
  const seen=['worldPos','vSurface'].map(n=>name(n,false)),frame:Frame=[]
  for(const [n,v] of Object.entries<Place[string]>({cameraPosition:[0,1e6,0],...known}))if(typeof v!=='function')frame[name(n,false)]=v
  function value(e:Expr):Read{
    switch(e.kind){
      case 'number':{const n=parseFloat(e.text);return {whole:/^\d+u?$/.test(e.text),of:()=>n}}
      case 'name':{
        if(e.name==='true'||e.name==='false')return {whole:false,of:()=>+(e.name==='true')}
        const {at,whole}=names.get(e.name)??{at:-1,whole:false}
        return {whole,of:frame=>{
          const v=frame[at]
          if(v===undefined||typeof v==='function')throw Error(`An opening reads “${e.name}”, which this place does not know`)
          return v
        }}
      }
      case 'unary':{
        const {of,whole}=value(e.of),turn=each(e.op==='-'?v=>-v:e.op==='!'?v=>+!v:v=>v)
        return {whole,of:frame=>turn(of(frame))}
      }
      case 'binary':{
        const a=value(e.a),b=value(e.b),both=a.whole&&b.whole
        if(e.op==='&&')return {whole:false,of:frame=>a.of(frame)&&b.of(frame)}
        if(e.op==='||')return {whole:false,of:frame=>a.of(frame)||b.of(frame)}
        const one=both&&e.op==='/'?(a:number,b:number)=>Math.trunc(a/b):sums[e.op],many=each(one)
        return {whole:both,of:frame=>{
          const x=a.of(frame),y=b.of(frame)
          return typeof x==='number'&&typeof y==='number'?one(x,y):many(x,y)
        }}
      }
      case 'choice':{
        const test=value(e.test),a=value(e.a),b=value(e.b)
        return {whole:a.whole&&b.whole,of:frame=>test.of(frame)?a.of(frame):b.of(frame)}
      }
      case 'part':{
        const {of,whole}=value(e.of),at=[...e.name].map(c=>Math.max('xyzw'.indexOf(c),'rgba'.indexOf(c)))
        return {whole,of:at.length>1?frame=>{const v=of(frame);return at.map(i=>item(v,i))}:frame=>item(of(frame),at[0])}
      }
      case 'item':{
        if(e.of.kind!=='name')throw Error('Only a table has entries')
        const row=names.get(e.of.name)?.at??-1,at=value(e.at)
        return {whole:true,of:frame=>(frame[row] as (at:number)=>number)(at.of(frame) as number)}
      }
      case 'call':{
        const {name}=e,args=e.args.map(value)
        if(name==='texelFetch'){
          const map=e.args[0]
          if(map.kind!=='name')throw Error('Only a picture can be read')
          return {whole:false,of:frame=>{
            const read=known[map.name],[x,y]=list(args[1].of(frame))
            if(typeof read!=='function')throw Error(`An opening reads “${map.name}”, which this place does not know`)
            return [read(x,y)]
          }}
        }
        const size=/^i?vec(\d)$/.exec(name)?.[1]
        if(size)return {whole:name[0]==='i',of:frame=>{
          const all:number[]=[]
          for(const a of args){
            const v=a.of(frame)
            if(typeof v==='number')all.push(v)
            else for(const n of v)all.push(n)
          }
          while(all.length<Number(size)&&args.length===1)all.push(all[0])
          if(name[0]==='i')for(let i=0;i<all.length;i++)all[i]=Math.trunc(all[i])
          return all
        }}
        const f=maths[name],[one,two]=args
        return {whole:name==='int'||name==='uint'||name!=='float'&&args.every(a=>a.whole),
          of:args.length===1?frame=>f(one.of(frame)):args.length===2?frame=>f(one.of(frame),two.of(frame)):frame=>f(...args.map(a=>a.of(frame)))}
      }
    }
  }
  /** Each step tells whether it ended in the opening. */
  function steps(statements:readonly Statement[]):Step{
    const all=statements.map(step)
    return frame=>{
      for(const run of all)if(run(frame))return true
      return false
    }
  }
  function step(s:Statement):Step{
    switch(s.kind){
      case 'block':{
        const outer=names
        names=new Map(outer)
        const run=steps(s.body)
        names=outer
        return run
      }
      case 'declare':{
        const {of}=value({kind:'call',name:s.type,args:[s.value]}),at=name(s.name,/^(int|uint|ivec2)$/.test(s.type))
        return frame=>{frame[at]=of(frame);return false}
      }
      case 'list':{
        const at=name(s.name,true),{values}=s
        frame[at]=i=>values[i]
        return ()=>false
      }
      case 'assign':{
        const {of}=value(s.value),at=names.get(s.name)?.at??name(s.name,false)
        return frame=>{frame[at]=of(frame);return false}
      }
      case 'discard':return ()=>true
      case 'if':{
        const test=value(s.test).of,then=step(s.then),other=s.other&&step(s.other)
        return frame=>test(frame)?then(frame):!!other?.(frame)
      }
    }
  }
  const run=steps(parseOpenings(text))
  return (x,y,z)=>{
    const at=[x,y,z]
    for(const n of seen)frame[n]=at
    return run(frame)
  }
}

/** Reads openings for surfaces of one kind. The same text gives the same mask, so
 * materials that share it share a shader. No text gives no mask. */
export function openings(known:Known={}){
  const masks=new Map<string,Keep>()
  const place={worldPos:positionWorld,vSurface:positionWorld,cameraPosition,...known}
  /** True where the surface stays. */
  return (text:string):Keep|null=>{
    if(!text.trim())return null
    let mask=masks.get(text)
    if(!mask){
      const program=parseOpenings(text)
      masks.set(text,mask=Fn(()=>{
        const keep=bool(true).toVar()
        write(program,place,keep as unknown as Any)
        return keep
      })())
    }
    return mask
  }
}

/** True outside all of these rooms. A room is what lies behind each of its planes. */
export const outside=(rooms:readonly (readonly Plane[])[],place:V3=positionWorld):Keep=>
  (together(rooms.map(room=>together(room.map(({normal:n,constant})=>dot(place,vec3(n.x,n.y,n.z)).add(constant).lessThan(0) as unknown as Any))),true) as unknown as Keep).not()

/** Cut a hole in one material, besides those it already has. */
export function cutOpening(material:Material,keep:Keep){
  const target=material as Material&Partial<Pick<NodeMaterial,'maskNode'|'isNodeMaterial'>>
  target.maskNode=target.maskNode?(target.maskNode as Keep).and(keep):keep
  // Three takes over the mask of a plain material, but would give one shader to all masks.
  if(!target.isNodeMaterial){
    const key=material.customProgramCacheKey()+' opening '+target.maskNode.id
    material.customProgramCacheKey=()=>key
  }
  material.needsUpdate=true
}
