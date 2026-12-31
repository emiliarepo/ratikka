import * as real from 'three/tsl'
import {picture,scratch,type Picture} from './pictures.mjs'

/* The shading language of Three for a computer without a free graphics card. `hooks.mts` hands this module to the game's own files in place of
 * `three/tsl`. Each function of a shader then becomes one plain JavaScript function, with every vector taken apart into numbers. So a flat picture
 * comes from the very code that the card runs, and not from a copy that drifts away from it.
 * What stands outside a function waits until one asks for it. Whatever is not written here complains only when it is asked for. */

type Kind='float'|'int'|'uint'|'bool'
interface Value {kind:Kind;parts:readonly string[]}
type Lines=(string|Lines)[]
type Arg=Flat|number|boolean
interface Scope {seen:Map<Flat,Value>;lines:Lines}
interface Work {scopes:Scope[];head:string[];load:string[];bound:unknown[];known:Map<unknown,number>;loaded:Map<unknown,Value>;count:number}
let work:Work|undefined

const now=()=>{if(!work)throw new Error('No function is being written');return work}
const scope=()=>now().scopes[now().scopes.length-1]
const emit=(line:string)=>{scope().lines.push(line)}
const fresh=()=>`t${now().count++}`
const keep=(kind:Kind,codes:readonly string[],how='const'):Value=>({kind,parts:codes.map(code=>{const name=fresh();emit(`${how} ${name}=${code};`);return name})})
function bound(thing:unknown){
  const {known,bound}=now()
  let i=known.get(thing)
  if(i===undefined){i=bound.push(thing)-1;known.set(thing,i)}
  return i
}
function inside(lines:Lines,run:()=>void){
  const {scopes}=now()
  scopes.push({seen:new Map,lines})
  try{run()}finally{scopes.pop()}
}

export class Flat {
  value:unknown
  constructor(private readonly make:()=>Value){if(work)this.get()}
  get():Value{
    const {scopes}=now()
    for(let i=scopes.length-1;i>=0;i--){const seen=scopes[i].seen.get(this);if(seen)return seen}
    const made=this.make()
    scope().seen.set(this,made)
    return made
  }
}
const literal=(x:number):Value=>({kind:'float',parts:[Object.is(x,-0)?'0':x<0?`(${x})`:String(x)]})
const of=(x:Arg|undefined):Value=>x instanceof Flat?x.get():typeof x==='number'?literal(x):typeof x==='boolean'?{kind:'bool',parts:[String(x)]}:(()=>{throw new Error(`Not a node: ${String(x)}`)})()
const wide=(...all:Value[])=>Math.max(...all.map(v=>v.parts.length))
const at=(v:Value,i:number)=>v.parts[v.parts.length===1?0:i]
/** Plain numbers take the kind of what they meet. */
const joined=(args:readonly Arg[],all:readonly Value[]):Kind=>{const kinds=all.filter((_,i)=>args[i] instanceof Flat).map(v=>v.kind);return !kinds.length||kinds.includes('float')?'float':kinds.includes('uint')?'uint':kinds[0]}
const each=(code:(...parts:string[])=>string,kind?:Kind)=>(...args:Arg[])=>new Flat(()=>{
  const all=args.map(of)
  return keep(kind??joined(args,all),Array.from({length:wide(...all)},(_,i)=>code(...all.map(v=>at(v,i)))))
})
/** One of the four sums, over as many terms as there are. Whole numbers wrap around as on a card. */
const sum=(sign:'+'|'-'|'*'|'/')=>(...args:Arg[])=>new Flat(()=>args.slice(1).reduce<{args:Arg[];value:Value}>(({args:[a],value},b)=>{
  const right=of(b),kind=joined([a,b],[value,right])
  const code=(x:string,y:string)=>kind==='uint'?(sign==='*'?`Math.imul(${x},${y})>>>0`:sign==='/'?`(${x}/${y})>>>0`:`(${x}${sign}${y})>>>0`):kind==='int'&&sign==='/'?`Math.trunc(${x}/${y})`:`${x}${sign}${y}`
  const made=keep(kind,Array.from({length:wide(value,right)},(_,i)=>code(at(value,i),at(right,i))))
  return {args:[new Flat(()=>made)],value:made}
},{args:[args[0]],value:of(args[0])}).value)

const [add,sub,mul,div]=(['+','-','*','/'] as const).map(sum)
const one=(name:string)=>each(x=>`Math.${name}(${x})`)
const many=(name:string)=>each((...xs)=>`Math.${name}(${xs.join()})`)
const clamp=(x:Arg,low:Arg=0,high:Arg=1)=>each((x,a,b)=>`Math.min(Math.max(${x},${a}),${b})`)(x,low,high)
const mix=each((a,b,t)=>`${a}+(${b}-${a})*${t}`),step=each((e,x)=>`${x}<${e}?0:1`)
const smoothstep=each((a,b,x)=>`H.smooth(${a},${b},${x})`)
const dot=(a:Arg,b:Arg)=>new Flat(()=>{const x=of(a),y=of(b);return keep('float',[Array.from({length:wide(x,y)},(_,i)=>`${at(x,i)}*${at(y,i)}`).join('+')])})
const length=(a:Arg)=>one('sqrt')(dot(a,a))
const normalize=(a:Arg)=>div(a,length(a))
const cross=(a:Arg,b:Arg)=>new Flat(()=>{const [x,y,z]=of(a).parts,[u,v,w]=of(b).parts;return keep('float',[`${y}*${w}-${z}*${v}`,`${z}*${u}-${x}*${w}`,`${x}*${v}-${y}*${u}`])})
const select=(when:Arg,yes:Arg,no:Arg)=>new Flat(()=>{const c=of(when),a=of(yes),b=of(no);return keep(joined([yes,no],[a,b]),Array.from({length:wide(c,a,b)},(_,i)=>`${at(c,i)}?${at(a,i)}:${at(b,i)}`))})
const whole:Record<Kind,(x:string,from:Kind)=>string>={float:(x,k)=>k==='bool'?`(${x}?1:0)`:x,int:x=>`Math.trunc(${x})`,uint:x=>`Math.max(0,Math.trunc(${x}))>>>0`,bool:x=>`!!${x}`}
/** A vector out of whatever parts there are. A single number fills it. */
const vector=(kind:Kind,size:number)=>(...args:Arg[])=>new Flat(()=>{
  const parts=args.flatMap(arg=>{const v=of(arg);return v.kind===kind||v.kind==='float'&&!(arg instanceof Flat)&&kind==='float'?v.parts:keep(kind,v.parts.map(p=>whole[kind](p,v.kind))).parts})
  return {kind,parts:Array.from({length:size},(_,i)=>parts.length===1?parts[0]:parts[i]??'0')}
})
const compare=(sign:string)=>each((a,b)=>`${a}${sign}${b}`,'bool')

const functions={
  add,sub,mul,div,mod:each((a,b)=>`${a}-${b}*Math.floor(${a}/${b})`),
  abs:one('abs'),acos:one('acos'),asin:one('asin'),cos:one('cos'),atan:each((y,x)=>`Math.atan2(${y},${x??1})`),sin:one('sin'),exp:one('exp'),exp2:each(x=>`2**${x}`),floor:one('floor'),sqrt:one('sqrt'),log:one('log'),log2:one('log2'),tan:one('tan'),ceil:one('ceil'),round:one('round'),trunc:one('trunc'),sign:one('sign'),
  fract:each(x=>`${x}-Math.floor(${x})`),inverseSqrt:each(x=>`1/Math.sqrt(${x})`),negate:each(x=>`-${x}`),oneMinus:each(x=>`1-${x}`),pow2:each(x=>`${x}*${x}`),
  pow:each((a,b)=>`Math.pow(${a},${b})`),max:many('max'),min:many('min'),clamp,mix,step,smoothstep,dot,length,normalize,cross,select,luminance:(c:Arg)=>dot(c,vector('float',3)(.2126,.7152,.0722)),
  float:vector('float',1),int:vector('int',1),uint:vector('uint',1),vec2:vector('float',2),vec3:vector('float',3),vec4:vector('float',4),ivec2:vector('int',2),uvec3:vector('uint',3),
  hash:(x:Arg)=>new Flat(()=>keep('float',[`H.hash(${vector('uint',1)(x).get().parts[0]})`])),
  varying:(x:Arg)=>x,lessThan:compare('<'),greaterThan:compare('>'),lessThanEqual:compare('<='),greaterThanEqual:compare('>='),equal:compare('==='),notEqual:compare('!=='),
  and:each((...xs)=>xs.join('&&'),'bool'),or:each((...xs)=>xs.join('||'),'bool'),not:each(x=>`!${x}`,'bool'),
}
export type Functions=typeof functions

/** `If` with whatever follows it. JavaScript works out the next condition before it asks for `ElseIf`, so that code moves in front of the whole. */
function If(when:Arg,then:()=>void){
  const into=scope().lines
  let start=into.length,end=start
  const part=(open:string,run:()=>void)=>{
    const lines:Lines=[],between=into.splice(end)
    into.splice(start,0,...between)
    start+=between.length
    into.push(open,lines,'}')
    end=into.length
    inside(lines,run)
  }
  part(`if(${of(when).parts[0]}){`,then)
  const chain={Else(run:()=>void){part('else{',run)},ElseIf(next:Arg,run:()=>void){part(`else if(${of(next).parts[0]}){`,run);return chain}}
  return chain
}
function Loop(count:Arg,run:(at:{i:Flat})=>void){
  const lines:Lines=[],i=fresh()
  scope().lines.push(`for(let ${i}=0;${i}<${of(count).parts[0]};${i}++){`,lines,'}')
  inside(lines,()=>run({i:new Flat(()=>({kind:'int',parts:[i]}))}))
}
const Fn=(run:(args:readonly Arg[])=>Flat|undefined)=>{
  const call=(...args:Arg[])=>new Flat(()=>run(args.map(a=>a instanceof Flat?a:new Flat(()=>of(a))))?.get()??{kind:'float',parts:[]})
  return Object.assign(call,{setLayout:()=>call})
}

class Uniform extends Flat {
  constructor(public override value:unknown,private readonly kind:string){super(()=>uniformly(this))}
  get type(){return this.kind}
  setGroup(){return this}
  onRenderUpdate(){return this}
  onObjectUpdate(){return this}
}
const NAMES=['x','y','z','w'],TINTS=['r','g','b']
function uniformly(one:Uniform):Value{
  const {loaded,head,load}=now(),had=loaded.get(one)
  if(had)return had
  const from=`B[${bound(one)}].value`,keys=typeof one.value==='number'||typeof one.value==='boolean'?['']:(one.type==='color'?TINTS:NAMES.slice(0,Number(one.type.slice(-1)))).map(k=>`.${k}`)
  const value:Value={kind:one.type==='bool'?'bool':one.type==='int'||one.type==='uint'?one.type:'float',parts:keys.map(key=>{const name=fresh();head.push(`let ${name}=0;`);load.push(`${name}=${from}${key};`);return name})}
  loaded.set(one,value)
  return value
}
const input=(name:string,size:number,kind:Kind='float')=>new Flat(()=>({kind,parts:Array.from({length:size},(_,i)=>`${name}${i}`)}))

const texel=(map:object,how:string,places:readonly Value[])=>{emit(`P(${bound(map)}).${how}(${places.flatMap(p=>p.parts).join()});`);return keep('float',[0,1,2,3].map(i=>`S[${i}]`))}
class Look extends Flat {
  constructor(private readonly map:object,private readonly deep:boolean,private readonly place?:Arg,private readonly lod:Arg=0){
    super(()=>texel(map,deep?'deep':'flat',[of(place),of(lod)]))
  }
  sample(place:Arg){return new Look(this.map,this.deep,place,this.lod)}
  level(lod:Arg){return new Look(this.map,this.deep,this.place,lod)}
  load(place:Arg){return new Flat(()=>texel(this.map,'load',[of(place)]))}
}
/** A picture that is not looked at anywhere yet must not be asked for a place. */
const looker=(deep:boolean)=>(map:object,place?:Arg,lod?:Arg)=>{
  const held=work
  work=undefined
  try{if(place===undefined)return new Look(map,deep,undefined,lod)}finally{work=held}
  return new Look(map,deep,place,lod)
}
const textureStore=(map:object,place:Arg,value:Arg)=>new Flat(()=>{emit(`P(${bound(map)}).store(${[...of(place).parts,...of(value).parts].join()});`);return {kind:'float',parts:[]}})

const missing=(name:string)=>new Flat(()=>{throw new Error(`${name} is not written for flat pictures`)})
const written:Record<string,unknown>={...functions,Fn,If,Loop,Break:()=>emit('break;'),textureStore,texture:looker(false),texture3D:looker(true),
  uniform:(value:unknown,kind:string)=>new Uniform(value,kind),uniformArray:()=>Object.assign(missing('uniformArray'),{setGroup(){return this},element:()=>missing('uniformArray')}),
  reference:()=>Object.assign(missing('reference'),{setGroup(){return this}}),renderGroup:undefined,
  globalId:input('I',3,'uint'),uv:()=>input('I',2),positionGeometry:input('I',3),cameraPosition:vector('float',3)(0,0,0),toneMappingExposure:missing('toneMappingExposure')}
/** Every name that Three exports, so that the files of the game can load. */
export const all:Record<string,unknown>={}
for(const [name,own] of Object.entries(real))all[name]=name in written?written[name]:typeof own==='function'?()=>missing(name):missing(name)

const methods=Flat.prototype as unknown as Record<string,unknown>
for(const [name,make] of Object.entries(functions))if(!/^(float|int|uint|u?i?vec\d|hash|varying|step|smoothstep|mix)$/.test(name))
  methods[name]=function(this:Flat,...rest:Arg[]){return (make as (...args:Arg[])=>Flat)(this,...rest)}
Object.assign(methods,{
  step(this:Flat,edge:Arg){return step(edge,this)},smoothstep(this:Flat,a:Arg,b:Arg){return smoothstep(a,b,this)},
  toVar(this:Flat){return new Flat(()=>{const {kind,parts}=this.get();return keep(kind,parts,'let')})},
  toStack(){return this},toFloat(this:Flat){return functions.float(this)},setName(){return this},
  assign(this:Flat,to:Arg){
    const into=this.get(),from=of(to),codes=into.parts.map((_,i)=>whole[into.kind](at(from,i),from.kind))
    const names=codes.length>1?keep(into.kind,codes).parts:codes
    into.parts.forEach((part,i)=>emit(`${part}=${names[i]};`))
  },
  compute(this:Flat,count:readonly number[],size:readonly number[]){return kernel(this,size,count)},
  computeKernel(this:Flat,size:readonly number[]){return kernel(this,size)},
})
for(const [name,make] of Object.entries({add,sub,mul,div}))methods[`${name}Assign`]=function(this:Flat,...rest:Arg[]){(this as unknown as {assign(to:Flat):void}).assign(make(this,...rest))}
for(const letters of ['xyzw','rgba']){
  const words=(n:number):string[]=>n?words(n-1).flatMap(w=>[...letters].map(c=>w+c)):['']
  for(const word of [1,2,3,4].flatMap(words))Object.defineProperty(methods,word,{configurable:true,get(this:Flat){
    return new Flat(()=>{const {kind,parts}=this.get();return {kind,parts:[...word].map(c=>parts[letters.indexOf(c)])}})
  }})
}
for(const name of Object.keys(all))if(!(name in methods)&&/^[a-z]/.test(name))methods[name]=()=>missing(name)

/** A shader for a grid of places, as `compute` makes it. */
export interface Kernel {name:string;body:Flat;size:readonly number[];count?:readonly number[];setName(name:string):Kernel;dispose():void}
const kernel=(body:Flat,size:readonly number[],count?:readonly number[]):Kernel=>({name:'',body,size,count,setName(name){this.name=name;return this},dispose(){}})

const pad=new DataView(new ArrayBuffer(4))
const helpers={
  smooth(a:number,b:number,x:number){const t=Math.min(Math.max((x-a)/(b-a),0),1);return t*t*(3-2*t)},
  hash(seed:number){
    const state=(Math.imul(seed,747796405)+2891336453)>>>0,word=Math.imul((state>>>((state>>>28)+4))^state,277803737)>>>0
    return ((word>>>22^word)>>>0)/2**32
  },
  pad,
}
export interface Drawn {
  /** Take the present values of all uniforms. */
  load():void
  run(a:number,b:number,c:number):void
  /** What the last run gave. */
  out:Float64Array
  /** What it is made of, to know it again. */
  code:string
}
const flatten=(lines:Lines):string=>lines.map(line=>typeof line==='string'?line:flatten(line)).join('\n')
/** Turns a node into a function of the three numbers of its place. */
export function compile(node:unknown):Drawn{
  if(work)throw new Error('One function at a time')
  if(!(node instanceof Flat))throw new Error('Not a flat node')
  const lines:Lines=[]
  work={scopes:[{seen:new Map,lines}],head:[],load:[],bound:[],known:new Map,loaded:new Map,count:0}
  const out=new Float64Array(4)
  try{
    const {parts}=node.get(),{head,load,bound}=work
    const code=`${head.join('')}return {load(){${load.join('')}},run(I0,I1,I2){${flatten(lines)}\n${parts.map((p,i)=>`O[${i}]=${p};`).join('')}}}`
    const pictures:Picture[]=[],P=(i:number)=>pictures[i]??=picture(bound[i] as object)
    const made=new Function('B','H','S','O','P',code)(bound,helpers,scratch,out,P) as Pick<Drawn,'load'|'run'>
    return {...made,out,code}
  }finally{work=undefined}
}
