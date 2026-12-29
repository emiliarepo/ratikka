import type {Work} from '../../core/works.js'
import {parseOpenings,type Expr,type Statement} from '../../render/gpu/openings.js'

// Stations write their openings in the ground as text, which a shader can read for every pixel.
// Nearly all of them have straight sides. This file reads the same text as solids with flat
// sides, so that `carve.ts` can cut them out of the triangles and all ground shares a shader.

/** `[a,b,c,d]` stands for a·x+b·y+c·z+d, in metres of the world. */
export type Line=readonly [number,number,number,number]
export type Box=readonly [x0:number,z0:number,x1:number,z1:number]
/** Upright faces that look along one axis of the map, such as the skirt at the edge of a tile. */
export type Facing='x'|'z'
/** What lies on the positive side of all planes goes. The box holds all of it. With `facing`, only such faces go. */
export interface Solid {planes:readonly Line[];box:Box;facing?:Facing}

type Rule=boolean|{plane:Line}|{facing:Facing}|{all:readonly Rule[]}|{any:readonly Rule[]}|{pick:Rule;a:Rule;b:Rule}|{not:Rule}
type Size={line:Line}|{least:readonly Size[]}|{most:readonly Size[]}|{when:Rule;a:Size;b:Size}
type Value=
  |{is:'size';size:Size}
  |{is:'rule';rule:Rule}
  |{is:'place';parts:readonly Size[]}
  |{is:'table';bits:readonly number[]}
  /** Which way the face looks, of no known length. */
  |{is:'facing'}
  /** Whole numbers of cells: the sum of floor(line)×times. */
  |{is:'cell';sum:readonly {line:Line;times:number}[]}
type Names=Map<string,Value>

/** Says that an opening is not made of flat sides, so that a shader has to read it. */
class Curved extends Error {}
const curved=(why:string):never=>{throw new Curved(why)}

const line=(a:number,b:number,c:number,d:number):Size=>({line:[a,b,c,d]})
const fixed=(v:number)=>line(0,0,0,v)
const all=(...rules:Rule[]):Rule=>rules.includes(false)?false:{all:rules.filter(r=>r!==true)}
const any=(...rules:Rule[]):Rule=>rules.includes(true)?true:{any:rules.filter(r=>r!==false)}
function not(rule:Rule):Rule{
  if(typeof rule==='boolean')return !rule
  if('plane' in rule)return {plane:rule.plane.map(v=>-v) as unknown as Line}
  if('all' in rule)return any(...rule.all.map(not))
  if('any' in rule)return all(...rule.any.map(not))
  // An outline that turns `inside` over at every edge must not grow with each turn.
  return 'not' in rule?rule.not:{not:rule}
}
const pick=(test:Rule,a:Rule,b:Rule):Rule=>typeof test==='boolean'?test?a:b:{pick:test,a,b}
function times(size:Size,by:number):Size{
  const each=(list:readonly Size[])=>list.map(s=>times(s,by))
  if('line' in size)return {line:size.line.map(v=>v*by) as unknown as Line}
  if('when' in size)return {when:size.when,a:times(size.a,by),b:times(size.b,by)}
  if('least' in size)return by<0?{most:each(size.least)}:{least:each(size.least)}
  return by<0?{least:each(size.most)}:{most:each(size.most)}
}
function plus(p:Size,q:Size):Size{
  if('when' in p)return {when:p.when,a:plus(p.a,q),b:plus(p.b,q)}
  if('when' in q)return {when:q.when,a:plus(p,q.a),b:plus(p,q.b)}
  if('line' in p&&'line' in q)return {line:p.line.map((v,i)=>v+q.line[i]) as unknown as Line}
  const pairs=(a:readonly Size[],b:readonly Size[])=>a.flatMap(s=>b.map(t=>plus(s,t)))
  if(!('most' in p)&&!('most' in q))return {least:pairs('least' in p?p.least:[p],'least' in q?q.least:[q])}
  if(!('least' in p)&&!('least' in q))return {most:pairs('most' in p?p.most:[p],'most' in q?q.most:[q])}
  return curved('a sum of a minimum and a maximum')
}
const constant=(size:Size)=>'line' in size&&!size.line[0]&&!size.line[1]&&!size.line[2]?size.line[3]:undefined
function above(size:Size):Rule{
  const known=constant(size)
  if(known!==undefined)return known>0
  if('line' in size){
    const n=Math.hypot(size.line[0],size.line[1],size.line[2])
    return n<1e-9?size.line[3]>0:{plane:size.line.map(v=>v/n) as unknown as Line}
  }
  if('when' in size)return pick(size.when,above(size.a),above(size.b))
  return 'least' in size?all(...size.least.map(above)):any(...size.most.map(above))
}
function product(p:Size,q:Size):Size{
  const a=constant(p),b=constant(q)
  return b!==undefined?times(p,b):a!==undefined?times(q,a):curved('a product of places')
}

const sizeOf=(v:Value)=>v.is==='size'?v.size:curved('a size was expected')
const ruleOf=(v:Value)=>v.is==='rule'?v.rule:curved('a test was expected')
const partsOf=(v:Value)=>v.is==='place'?v.parts:[sizeOf(v)]
const size=(s:Size):Value=>({is:'size',size:s}),rule=(r:Rule):Value=>({is:'rule',rule:r})
/** Work on each part of two places. A single size counts for every part. */
function each(p:Value,q:Value,work:(a:Size,b:Size)=>Size):Value{
  if(p.is!=='place'&&q.is!=='place')return size(work(sizeOf(p),sizeOf(q)))
  const a=partsOf(p),b=partsOf(q)
  return {is:'place',parts:(a.length>1?a:b).map((_,i)=>work(a[a.length>1?i:0],b[b.length>1?i:0]))}
}
const isNumber=(e:Expr,v:number)=>e.kind==='number'&&parseFloat(e.text)===v
const isPair=(e:Expr,op:string):e is Extract<Expr,{kind:'binary'}>=>e.kind==='binary'&&e.op===op
const inner=(e:Expr)=>e.kind==='call'&&(e.name==='uint'||e.name==='int')&&e.args.length===1?e.args[0]:e

function read(e:Expr,names:Names):Value{
  const of=(x:Expr)=>read(x,names),sizes=(list:readonly Expr[])=>list.map(x=>sizeOf(of(x)))
  switch(e.kind){
    case 'number':return size(fixed(parseFloat(e.text)))
    case 'name':
      if(e.name==='true'||e.name==='false')return rule(e.name==='true')
      return names.get(e.name)??curved('the ground does not know '+e.name)
    case 'unary':{
      const v=of(e.of)
      if(e.op==='!')return rule(not(ruleOf(v)))
      return e.op==='-'?each(v,size(fixed(-1)),product):v
    }
    case 'part':{
      const parts=partsOf(of(e.of)),picked=[...e.name].map(c=>parts['xyz'.indexOf(c)]??curved('the part '+e.name))
      return picked.length>1?{is:'place',parts:picked}:size(picked[0])
    }
    case 'choice':{
      const test=ruleOf(of(e.test)),a=of(e.a),b=of(e.b)
      return choose(test,a,b)
    }
    case 'item':return curved('a table outside of its usual test')
    case 'binary':{
      const {op}=e
      if(op==='&&')return rule(all(ruleOf(of(e.a)),ruleOf(of(e.b))))
      if(op==='||')return rule(any(ruleOf(of(e.a)),ruleOf(of(e.b))))
      if(op==='=='||op==='!='){
        const cells=op==='=='?openCells(e,names):undefined
        if(cells!==undefined)return rule(cells)
        const a=ruleOf(of(e.a)),b=ruleOf(of(e.b))
        return rule(op==='=='?pick(a,b,not(b)):pick(a,not(b),b))
      }
      const facing=op==='<'?faces(e,names):undefined
      if(facing)return rule({facing})
      const a=of(e.a),b=of(e.b)
      if(a.is==='cell'||b.is==='cell')return cellSum(op,a,b)
      if(op==='+')return each(a,b,plus)
      if(op==='-')return each(a,b,(p,q)=>plus(p,times(q,-1)))
      if(op==='*')return each(a,b,product)
      if(op==='/')return each(a,b,(p,q)=>times(p,1/(constant(q)??curved('a division by a place'))))
      // Whether the side itself belongs to the hole makes no difference to a triangle.
      if(op==='>'||op==='>=')return rule(above(plus(sizeOf(a),times(sizeOf(b),-1))))
      if(op==='<'||op==='<=')return rule(above(plus(sizeOf(b),times(sizeOf(a),-1))))
      return curved('the sign '+op)
    }
    case 'call':{
      const {name,args}=e
      switch(name){
        case 'float':case 'bool':return of(args[0])
        case 'vec2':case 'vec3':{
          const whole=args.length===1?of(args[0]):undefined
          if(whole?.is==='facing')return whole
          const parts=args.flatMap(x=>[...partsOf(of(x))]),n=name==='vec2'?2:3
          return {is:'place',parts:parts.length===1?Array<Size>(n).fill(parts[0]):parts.slice(0,n)}
        }
        case 'int':case 'uint':{
          const v=of(args[0])
          if(v.is==='cell')return v
          const s=sizeOf(v),known=constant(s)
          return known!==undefined?size(fixed(Math.trunc(known))):'line' in s?{is:'cell',sum:[{line:s.line,times:1}]}:curved('whole numbers of a corner')
        }
        case 'dot':{
          const a=partsOf(of(args[0])),b=partsOf(of(args[1]))
          return size(a.map((p,i)=>product(p,b[i])).reduce(plus))
        }
        case 'cross':
          return args.length===2&&args.every((x,i)=>x.kind==='call'&&x.name===['dFdx','dFdy'][i]&&x.args[0].kind==='name'&&x.args[0].name==='worldPos')?
            {is:'facing'}:curved('the function cross')
        case 'abs':return each(of(args[0]),size(fixed(0)),p=>({most:[p,times(p,-1)]}))
        case 'clamp':{
          // A flared entrance is straight between its two changes of slope.
          // Keep the choices explicit so several ramps can be added together.
          const [v,lo,hi]=sizes(args)
          const ramp:Size={when:above(plus(v,times(lo,-1))),a:v,b:lo}
          return size({when:above(plus(v,times(hi,-1))),a:hi,b:ramp})
        }
        case 'mix':{
          const [from,to,share]=args.map(of)
          return each(from,each(each(to,from,(p,q)=>plus(p,times(q,-1))),share,product),plus)
        }
        case 'min':return size({least:sizes(args)})
        case 'max':return size({most:sizes(args)})
        default:return curved('the function '+name)
      }
    }
  }
}
function choose(test:Rule,a:Value,b:Value):Value{
  if(a.is==='rule')return rule(pick(test,a.rule,ruleOf(b)))
  return each(a,b,(p,q)=>({when:test,a:p,b:q}))
}
function cellSum(op:string,a:Value,b:Value):Value{
  if(op==='*'){
    const [cell,by]=a.is==='cell'?[a,b]:[b,a],known=constant(sizeOf(by))
    if(cell.is!=='cell'||known===undefined)return curved('a product of cells')
    return {is:'cell',sum:cell.sum.map(c=>({...c,times:c.times*known}))}
  }
  return op==='+'&&a.is==='cell'&&b.is==='cell'?{is:'cell',sum:[...a.sum,...b.sum]}:curved('cells with '+op)
}
/** `(gone[cell>>5]>>uint(cell&31)&1u)==1u`, where the cell is a row times the columns, and a column. */
function openCells(e:Extract<Expr,{kind:'binary'}>,names:Names):Rule|undefined{
  if(!isNumber(e.b,1)||!isPair(e.a,'&')||!isNumber(e.a.b,1)||!isPair(e.a.a,'>>'))return
  const {a:item,b:shift}=e.a.a,rest=inner(shift)
  if(item.kind!=='item'||item.of.kind!=='name'||!isPair(item.at,'>>')||!isNumber(item.at.b,5)||!isPair(rest,'&')||!isNumber(rest.b,31))return
  if(JSON.stringify(inner(rest.a))!==JSON.stringify(inner(item.at.a)))return
  const table=names.get(item.of.name),cell=read(item.at.a,names)
  if(table?.is!=='table'||cell.is!=='cell'||cell.sum.length!==2||cell.sum[1].times!==1)return
  const [{line:u,times:cols},{line:v}]=cell.sum,{bits}=table,rows=Math.floor(bits.length*32/cols)
  const open=(i:number,j:number)=>{const n=i*cols+j;return (bits[n>>5]>>>(n&31)&1)===1}
  // Few large rectangles instead of many cells: runs along a row, and equal runs below each other.
  const found:Rule[]=[];let last=new Map<string,number>()
  const side=([a,b,c,d]:Line,at:number,sign:number):Rule=>above({line:[sign*a,sign*b,sign*c,sign*(d-at)]})
  for(let i=0;i<=rows;i++){
    const now=new Map<string,number>()
    if(i<rows)for(let j=0;j<cols;j++){
      if(!open(i,j))continue
      const from=j
      while(j<cols&&open(i,j))j++
      const run=from+' '+j
      now.set(run,last.get(run)??i)
    }
    for(const [run,top] of last)if(!now.has(run)){
      const [from,to]=run.split(' ').map(Number)
      found.push(all(side(u,top,1),side(u,i,-1),side(v,from,1),side(v,to,-1)))
    }
    last=now
  }
  return any(...found)
}

/** `abs(n.x)+abs(n.y)<.01*abs(n.z)`, where `n` is the way that the face looks. */
function faces(e:Extract<Expr,{kind:'binary'}>,names:Names):Facing|undefined{
  const {a:sum,b:most}=e
  if(!isPair(sum,'+')||!isPair(most,'*')||!isNumber(most.a,.01))return
  const parts=[sum.a,sum.b,most.b].map(x=>x.kind==='call'&&x.name==='abs'&&x.args[0].kind==='part'&&x.args[0].of.kind==='name'&&
    names.get(x.args[0].of.name)?.is==='facing'?x.args[0].name:'').join('')
  return parts==='xyz'?'z':parts==='yzx'?'x':undefined
}
/** When the text throws a place away. */
function discards(program:readonly Statement[]):Rule{
  const found:Rule[]=[]
  const run=(list:readonly Statement[],outer:readonly Names[],when:Rule)=>{
    const own:Names=new Map(),scopes=[...outer,own],names=()=>new Map(scopes.flatMap(s=>[...s]))
    for(const s of list)switch(s.kind){
      case 'block':run(s.body,scopes,when);break
      case 'declare':own.set(s.name,read({kind:'call',name:s.type,args:[s.value]},names()));break
      case 'list':own.set(s.name,{is:'table',bits:s.values});break
      case 'assign':{
        const scope=scopes.findLast(x=>x.has(s.name)),old=scope?.get(s.name),value=read(s.value,names())
        if(!scope||!old)curved('the name '+s.name)
        else scope.set(s.name,when===true?value:choose(when,value,old))
        break
      }
      case 'discard':found.push(when);break
      case 'if':{
        const test=ruleOf(read(s.test,names()))
        // What the first branch assigns does not change the test of the second.
        run([s.then],scopes,all(when,test))
        if(s.other)run([s.other],scopes,all(when,not(test)))
      }
    }
  }
  const place:Value={is:'place',parts:[line(1,0,0,0),line(0,1,0,0),line(0,0,1,0)]}
  run(program,[new Map([['worldPos',place],['vSurface',place]])],true)
  return any(...found)
}

type Shape=readonly (readonly [x:number,z:number])[]
const height=([a,,c,d]:Line,[x,z]:Shape[number])=>a*x+c*z+d
/** The part of an outline on the map that an upright side leaves. */
function trim(shape:Shape,side:Line):Shape{
  if(side[1]||shape.every(p=>height(side,p)>=0))return shape
  return shape.flatMap((p,i)=>{
    const q=shape[(i+1)%shape.length],s=height(side,p),t=height(side,q)
    return [...s>=0?[p]:[],...s>0&&t<0||s<0&&t>0?[[p[0]+(q[0]-p[0])*s/(s-t),p[1]+(q[1]-p[1])*s/(s-t)] as const]:[]]
  })
}
/** Metres. Nothing thinner than this is cut out. */
const THIN=1e-4
interface Part {planes:readonly Line[];shape:Shape;facing?:Facing}
const real=({shape}:Part)=>shape.length>2
const flip=(side:Line)=>side.map(v=>-v) as unknown as Line
const add=(part:Part,side:Line):Part=>({...part,planes:[...part.planes,side],shape:trim(part.shape,side)})
/** Whether a rule holds all over a part, or the side that has to divide the part first. */
function settle(rule:Rule,part:Part,seen:Map<Rule,Line|boolean>):Line|boolean{
  if(typeof rule==='boolean')return rule
  const known=seen.get(rule)
  if(known!==undefined)return known
  const of=(r:Rule)=>settle(r,part,seen)
  const find=():Line|boolean=>{
    if('plane' in rule){
      const side=rule.plane
      for(const p of part.planes){
        if(p.every((v,i)=>v===side[i]))return true
        if(p.every((v,i)=>v===-side[i]))return false
      }
      if(side[1])return side
      const heights=part.shape.map(p=>height(side,p))
      return Math.min(...heights)>-THIN?true:Math.max(...heights)<THIN?false:side
    }
    if('facing' in rule)return curved('a choice by the way a face looks')
    if('not' in rule){const r=of(rule.not);return typeof r==='boolean'?!r:r}
    if('pick' in rule){const r=of(rule.pick);return typeof r==='boolean'?of(r?rule.a:rule.b):r}
    const every='all' in rule,list='all' in rule?rule.all:rule.any
    let open:Line|undefined
    for(const r of list){
      const v=of(r)
      if(typeof v!=='boolean')open??=v
      else if(v!==every)return v
    }
    return open??every
  }
  const found=find()
  seen.set(rule,found)
  return found
}
/** Divides a part until the rule holds all over a piece, or nowhere in it. */
function* divide(rule:Rule,part:Part,sure=new Map<Rule,Line|boolean>()):Work<readonly Part[]>{
  if(!real(part))return []
  // What holds all over a part holds all over its halves.
  const seen=new Map([...sure].filter(([,v])=>typeof v==='boolean')),side=settle(rule,part,seen)
  if(typeof side==='boolean')return side?[part]:[]
  if(part.planes.length%PAUSE===0)yield
  const halves=[add(part,side),add(part,flip(side))],found:(readonly Part[])[]=[]
  for(const half of halves)found.push(yield* divide(rule,half,seen))
  // Both halves whole: the side was not needed.
  return halves.every((half,i)=>found[i].length===1&&found[i][0]===half||!real(half))?[part]:found.flat()
}
/** After so many sides of a part the next frame may go on. */
const PAUSE=3
/** The solids of a rule: one for each way through its choices. */
function* spread(rule:Rule,parts:readonly Part[]):Work<readonly Part[]>{
  if(typeof rule==='boolean')return rule?parts:[]
  if('plane' in rule)return parts.map(part=>add(part,rule.plane)).filter(real)
  if('facing' in rule)return parts.filter(part=>(part.facing??rule.facing)===rule.facing).map(part=>({...part,facing:rule.facing}))
  if('all' in rule){
    let left=parts
    for(const r of rule.all)left=yield* spread(r,left)
    return left
  }
  const found:Part[]=[]
  if('any' in rule)for(const r of rule.any)found.push(...yield* spread(r,parts))
  else for(const part of parts)found.push(...yield* divide(rule,part))
  return found
}
function* solids(rule:Rule,[x0,z0,x1,z1]:Box):Work<Solid[]>{
  const parts=yield* spread(rule,[{planes:[],shape:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]}])
  return parts.map(({planes,shape,facing})=>{
    const xs=shape.map(p=>p[0]),zs=shape.map(p=>p[1])
    // An upright side that the outline does not touch at two corners bounds nothing.
    const own=planes.filter(p=>p[1]||shape.filter(q=>Math.abs(height(p,q))<THIN/10).length>1)
    return {planes:own,box:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)],...facing&&{facing}}
  })
}

/** The statements of a text, one by one. */
function* statements(text:string){
  const code=text.replace(/\/\/[^\n]*|\/\*[^]*?\*\//g,' ')
  let from=0,depth=0
  for(let i=0;i<code.length;i++){
    const c=code[i]
    if(c==='{'||c==='(')depth++
    else if(c==='}'||c===')')depth--
    if(depth||c!==';'&&c!=='}'||/^\s*else\b/.test(code.slice(i+1)))continue
    yield code.slice(from,i+1).trim()
    from=i+1
  }
  if(code.slice(from).trim())yield code.slice(from).trim()
}

export interface Holes {solids:Solid[];rest:string}
/**
 * Reads openings as solids within an area. `rest` is the text of those that only a shader can read.
 * It stops after every opening, so that a frame need not wait for all of a long text.
 */
export function* readHoles(text:string,area:Box):Work<Holes>{
  const found:Solid[]=[]
  let names='',rest=''
  for(const part of statements(text)){
    if(!/^(?:if\b|\{)/.test(part)){names+=part;continue}
    yield
    try{found.push(...yield* solids(discards(parseOpenings(names+part)),area))}
    catch(error){
      if(!(error instanceof Curved))throw error
      // Its own names must not meet those of the next one.
      rest+=names?`{${names}${part}}`:part
    }
  }
  return {solids:found,rest}
}
