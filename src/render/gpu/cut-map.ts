import {DataTexture,FloatType,RGBAFormat,Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,bool,dot,floor,int,ivec2,positionWorld,texture,uniform} from 'three/tsl'
import type {Keep} from './openings.js'

// Safari needs about a second to build a shader that spells out the openings of every station. A level surface cuts
// them all at one height, where each is an outline with straight sides. So a picture of numbers holds the outlines,
// and one short shader looks up those of its own square of the map.

/** What lies on the positive side of all planes `[a,b,c,d]`, a·x+b·y+c·z+d, within a box `[x0,z0,x1,z1]`. */
export interface Hollow {readonly planes:readonly (readonly [number,number,number,number])[];readonly box:readonly [number,number,number,number]}
type Point=readonly [x:number,z:number]
type Side=readonly [a:number,c:number,d:number]
interface Outline {sides:readonly Side[];x0:number;z0:number;x1:number;z1:number}

/** Metres along a square. */
const SQUARE=128
/** The most sides of an outline, and the numbers of one: its box, then its sides. */
const SIDES=7,LONG=SIDES+1
const WIDTH=256
const height=([a,c,d]:Side,[x,z]:Point)=>a*x+c*z+d

/** The outline of a hollow at height `y`. Nothing if it does not reach there. */
export function outlineAt({planes,box:[x0,z0,x1,z1]}:Hollow,y:number):Outline|undefined{
  let shape:Point[]=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]
  const sides:Side[]=[]
  for(const [a,b,c,d] of planes){
    const side:Side=[a,c,b*y+d]
    if(shape.every(p=>height(side,p)>=0))continue
    sides.push(side)
    shape=shape.flatMap((p,i)=>{
      const q=shape[(i+1)%shape.length],s=height(side,p),t=height(side,q),cut=s/(s-t)
      return [...s>=0?[p]:[],...s*t<0?[[p[0]+(q[0]-p[0])*cut,p[1]+(q[1]-p[1])*cut] as const]:[]]
    })
    if(shape.length<3)return
  }
  if(sides.length>SIDES)throw Error('An opening has too many sides')
  const xs=shape.map(p=>p[0]),zs=shape.map(p=>p[1])
  return {sides,x0:Math.min(...xs),z0:Math.min(...zs),x1:Math.max(...xs),z1:Math.max(...zs)}
}

export interface CutMap {data:Float32Array<ArrayBuffer>;rows:number;west:number;north:number;across:number;down:number}
/** First one entry for each square, where its outlines begin and how many they are, then the outlines. */
export function drawCuts(hollows:readonly Hollow[],y:number):CutMap{
  const all=hollows.flatMap(h=>outlineAt(h,y)??[]),square=(v:number)=>Math.floor(v/SQUARE)
  const range=(low:(o:Outline)=>number,high:(o:Outline)=>number):[number,number]=>{
    let from=Infinity,to=-Infinity
    for(const o of all){from=Math.min(from,square(low(o)));to=Math.max(to,square(high(o)))}
    return all.length?[from,to-from+1]:[0,0]
  }
  const [west,across]=range(o=>o.x0,o=>o.x1),[north,down]=range(o=>o.z0,o=>o.z1)
  const squares=Array.from({length:across*down},():Outline[]=>[])
  for(const o of all)for(let k=square(o.z0);k<=square(o.z1);k++)for(let i=square(o.x0);i<=square(o.x1);i++)squares[(k-north)*across+i-west].push(o)
  const rows=Math.max(1,Math.ceil((squares.length+LONG*squares.reduce((n,s)=>n+s.length,0))/WIDTH)),data=new Float32Array(rows*WIDTH*4)
  let at=squares.length
  squares.forEach((list,n)=>{
    data.set([at,list.length],n*4)
    for(const {sides,x0,z0,x1,z1} of list){
      // From the corner of its box, or the last centimetres are lost far from the middle of the map.
      data.set([x0,z0,x1-x0,z1-z0],at*4)
      for(let j=0;j<SIDES;j++){
        const [a,c,d]=sides[j]??[0,0,1]
        data.set([a,c,a*x0+c*z0+d],(at+1+j)*4)
      }
      at+=LONG
    }
  })
  return {data,rows,west:west*SQUARE,north:north*SQUARE,across,down}
}

/** `keep` is true where a level surface at height `y` stays, outside all of these hollows. `redraw` takes others, for
 * stations that open later. */
export function keepOutside(hollows:readonly Hollow[],y:number):{keep:Keep;redraw(hollows:readonly Hollow[]):void}{
  const draw=(hollows:readonly Hollow[])=>{
    const {data,rows,west,north,across,down}=drawCuts(hollows,y),picture=new DataTexture(data,WIDTH,rows,RGBAFormat,FloatType)
    picture.needsUpdate=true
    return {picture,area:new Vector4(west/SQUARE,north/SQUARE,across,down)}
  }
  const {picture,area}=draw(hollows)
  const map=texture(picture),squares=uniform(area),read=(i:Node<'int'>)=>map.load(ivec2(i.mod(int(WIDTH)),i.div(int(WIDTH)))) as unknown as Node<'vec4'>
  const keep=Fn(()=>{
    const keep=bool(true).toVar(),place=positionWorld.xz.toVar()
    const at=floor(place.div(SQUARE)).toVar(),i=int(at.x.sub(squares.x)).toVar(),k=int(at.y.sub(squares.y)).toVar()
    If(i.greaterThanEqual(int(0)).and(k.greaterThanEqual(int(0))).and(i.lessThan(int(squares.z))).and(k.lessThan(int(squares.w))),()=>{
      const list=read(k.mul(int(squares.z)).add(i)).toVar()
      Loop({start:int(0),end:int(list.y),type:'int',condition:'<'},({i:n}:{i:Node<'int'>})=>{
        const first=int(list.x).add(n.mul(int(LONG))).toVar(),box=read(first).toVar(),p=place.sub(box.xy).toVar()
        If(p.x.greaterThan(0).and(p.y.greaterThan(0)).and(p.x.lessThan(box.z)).and(p.y.lessThan(box.w)),()=>{
          const inside=bool(true).toVar()
          Loop({start:int(1),end:int(LONG),type:'int',condition:'<'},({i:j}:{i:Node<'int'>})=>{
            const side=read(first.add(j)).toVar()
            If(dot(side.xy,p).add(side.z).lessThan(0),()=>{inside.assign(bool(false));Break()})
          })
          If(inside,()=>{keep.assign(bool(false));Break()})
        })
      })
    })
    return keep
  })() as unknown as Keep
  return {keep,redraw(hollows){
    const old=map.value,{picture,area}=draw(hollows)
    map.value=picture
    squares.value.copy(area)
    old.dispose()
  }}
}
