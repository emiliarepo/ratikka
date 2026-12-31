import {Vector2,Vector3,Vector4,type Color} from 'three'
import type {Node} from 'three/webgpu'
import {screenCoordinate} from 'three/tsl'

type Value=number|boolean|readonly number[]
/** Values for `property('float','name')` by name, for built-in nodes by class, and for `screenCoordinate`. */
export type Given=Readonly<Record<string,Value>>
interface Inner {
  constructor:{name:string};type:string;name?:string|null;value?:unknown;op?:string;method?:string;components?:string;convertTo?:string
  node?:Inner;nodes?:Inner[];aNode?:Inner|null;bNode?:Inner|null;cNode?:Inner|null;condNode?:Inner;ifNode?:Inner;elseNode?:Inner
}
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x))
const maths:Record<string,(a:number,b:number,c:number)=>number>={
  '+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a-b*Math.floor(a/b),
  '<':(a,b)=>+(a<b),'>':(a,b)=>+(a>b),'<=':(a,b)=>+(a<=b),'>=':(a,b)=>+(a>=b),'==':(a,b)=>+(a===b),'!=':(a,b)=>+(a!==b),
  '&&':(a,b)=>+(!!a&&!!b),'||':(a,b)=>+(!!a||!!b),'^^':(a,b)=>+(!!a!==!!b),'!':a=>+!a,'&':(a,b)=>a&b,'|':(a,b)=>a|b,
  abs:Math.abs,floor:Math.floor,ceil:Math.ceil,sin:Math.sin,cos:Math.cos,sqrt:Math.sqrt,inversesqrt:a=>1/Math.sqrt(a),exp:Math.exp,exp2:a=>2**a,log:Math.log,log2:Math.log2,sign:Math.sign,acos:Math.acos,
  fract:a=>a-Math.floor(a),negate:a=>-a,oneMinus:a=>1-a,min:(a,b)=>Math.min(a,b),max:(a,b)=>Math.max(a,b),pow:Math.pow,step:(edge,x)=>+(x>=edge),
  atan:(a,b=1)=>Math.atan2(a,b),
  mix:(a,b,t)=>a+(b-a)*t,clamp,
  smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},
}
const numbers=(value:unknown):number[]=>{
  if(typeof value==='number'||typeof value==='boolean')return [+value]
  if(Array.isArray(value))return value.map(Number)
  if(value instanceof Vector2||value instanceof Vector3||value instanceof Vector4||(value as Color)?.isColor)return (value as Vector3).toArray()
  throw new Error('This value is not a number or a vector')
}

/** Work out a TSL expression without a graphics card, so that a test can ask what
 * a shader decides. It knows plain arithmetic, not textures, `If`, `Loop` or an
 * assignment. Put a rule worth testing in a function that returns an expression. */
export function valueOf(expression:Node,given:Given={}):number[]{
  // One step may serve many later ones.
  const known=new Map<Inner,number[]>()
  const work=(n:Inner):number[]=>{
    const found=known.get(n)??solve(n)
    known.set(n,found)
    return found
  }
  const solve=(n:Inner):number[]=>{
    const kind=n.constructor.name
    // A call in Three, which knows its value only on a graphics card.
    if(n===screenCoordinate as unknown)return numbers(given.screenCoordinate)
    if(kind==='PropertyNode'||kind in given){
      const own=given[kind==='PropertyNode'?n.name??'':kind]
      if(own===undefined)throw new Error(`Give a value for ${n.name??kind}`)
      return numbers(own)
    }
    if(kind==='ConstNode'||kind==='UniformNode')return numbers(n.value)
    if(n.condNode&&n.ifNode&&n.elseNode)return work(work(n.condNode)[0]?n.ifNode:n.elseNode)
    if(kind==='JoinNode')return n.nodes!.flatMap(work)
    if(kind==='SplitNode')return [...n.components!].map(c=>work(n.node!)['xyzw'.indexOf(c)])
    if(kind==='ConvertNode'){
      const all=work(n.node!)
      const size=Number(/\d/.exec(n.convertTo!)?.[0]??1),whole=/^[iu]/.test(n.convertTo!)
      return Array.from({length:size},(_,i)=>all.length===1?all[0]:all[i]).map(x=>whole?Math.trunc(x):x)
    }
    if(kind==='VarNode')return work(n.node!)
    const inputs=[n.aNode,n.bNode,n.cNode].filter(x=>!!x).map(work),name=n.op??n.method??''
    if(name==='dot')return [inputs[0].reduce((sum,x,i)=>sum+x*inputs[1][i],0)]
    if(name==='cross'){
      const [[a,b,c],[u,v,w]]=inputs
      return [b*w-c*v,c*u-a*w,a*v-b*u]
    }
    if(name==='length')return [Math.hypot(...inputs[0])]
    if(name==='normalize')return inputs[0].map(x=>x/Math.hypot(...inputs[0]))
    const f=maths[name]
    if(!f||!inputs.length)throw new Error(`No arithmetic for ${kind} ${name}`)
    return Array.from({length:Math.max(...inputs.map(x=>x.length))},(_,i)=>{
      const [a,b=0,c=0]=inputs.map(x=>x.length===1?x[0]:x[i])
      return f(a,b,c)
    })
  }
  return work(expression as unknown as Inner)
}
