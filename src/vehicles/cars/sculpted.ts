import {BufferGeometry,Color,Float32BufferAttribute,Matrix4,Uint16BufferAttribute,Uint8BufferAttribute,Uint32BufferAttribute} from 'three'
import type {Work} from '../../core/works.js'
import {model,modelled,shaped,type Model,type Shape} from '../../render/models.js'
import {sizesOf,type Coachwork} from './coachwork.js'

// The bodies that scripts/models/cars.py and cars_more.py cut out of smooth skins, made ready for `enamel` and `pane`. Only Ultra has them.

/** What a point belongs to, for the paint. */
export const KIND={plain:0,enamel:1,bowl:2,cloth:3,plate:4,headlamp:5,daylight:6,tail:7,amber:8,shirt:9,glass:10,cover:11,red:12,windscreen:13,rear:14,tyre:15} as const
type Kind=typeof KIND[keyof typeof KIND]
/** A colour, how rough it is, and whether it is metal. */
const materials:Readonly<Record<string,readonly [ink:number,rough:number,metal:number,kind:Kind]>>={
  paint:[0xffffff,.2,0,KIND.enamel],trim:[0x27292c,.68,0,KIND.plain],gloss:[0x08090b,.14,0,KIND.bowl],rubber:[0x141518,.86,0,KIND.plain],
  chrome:[0xb4b9bc,.2,.9,KIND.plain],alloy:[0x8b9195,.36,.75,KIND.plain],rim:[0x3b3f43,.34,.6,KIND.plain],mirror:[0xc9cfd2,.12,.95,KIND.bowl],void:[0x050506,.95,0,KIND.cloth],
  cloth:[0x33353a,.95,0,KIND.cloth],dash:[0x1f2124,.8,0,KIND.cloth],lens:[0xaeb9c2,.08,0,KIND.headlamp],drl:[0xdfe6ea,.3,0,KIND.daylight],
  red:[0x4a070b,.2,0,KIND.bowl],glow:[0x8c1015,.25,0,KIND.tail],amber:[0xb35a10,.25,0,KIND.amber],plate:[0xd4d6d0,.5,0,KIND.plate],
  disc:[0x77797a,.4,.8,KIND.plain],skin:[0x8f6a55,.8,0,KIND.cloth],shirt:[0xffffff,.95,0,KIND.shirt],taxi:[0xffbd30,.5,0,KIND.cloth],
  card:[0x233a5c,.8,0,KIND.cloth],paper:[0xa8a08e,.85,0,KIND.cloth],steel:[0x1d1f22,.55,.2,KIND.plain],snow:[0xffffff,.9,0,KIND.plain],glass:[0x151a1c,.05,0,KIND.glass],clear:[0xe8eef0,.05,0,KIND.cover],'red-glass':[0x9c0c12,.05,0,KIND.red],
}
/** Half the width and the height of the lettered part of a number plate. */
const PLATE=[.234,.054] as const

interface Piece {shape:Shape;at?:Matrix4;wheel?:true}
/** Corners round the finest wheel. Every second one carries a 1, and `enamel` cuts the blocks of the tread from that. */
const ROUND=30
/** How far a tyre sinks under the weight of its car, and how far its walls give way, in metres. */
const SUNK=.011,BULGE=.009
const smooth=(t:number)=>{const k=Math.min(1,Math.max(0,t));return k*k*(3-2*k)}
/** One shape for the graphics card out of several. `ink` holds the colour and how open a point is, `finish` its kind, roughness, metal and wear. */
export function joined(pieces:readonly Piece[],names:readonly string[]){
  const points=pieces.reduce((n,{shape})=>n+shape.open.length,0),corners=pieces.reduce((n,{shape})=>n+shape.index.length,0)
  const place=new Float32Array(3*points),way=new Float32Array(3*points),ink=new Uint16Array(4*points),finish=new Uint8Array(4*points),index=new Uint32Array(corners)
  const colour=new Color()
  let from=0,corner=0
  for(const {shape,at,wheel} of pieces){
    const {position,normal,open,wear,material}=shape,kinds=names.map(name=>materials[name]??materials.trim)
    let size=0
    if(wheel)for(let i=0;i<open.length;i++)size=Math.max(size,position[3*i+1])
    const inks=kinds.map(([hex])=>colour.set(hex).toArray().map(v=>Math.round(v*65535)))
    const kindOf=Uint8Array.from(kinds,([,,,kind])=>kind),roughOf=Uint8Array.from(kinds,([,rough])=>Math.round(rough*255)),metalOf=Uint8Array.from(kinds,([,,metal])=>Math.round(metal*255)),rubber=names.indexOf('rubber')
    // The number of a plate runs over its own height, whichever end of the car it is on. A wiper measures up its own pane.
    const plates=[Infinity,Infinity],panes=[0,1].map(()=>({low:Infinity,rise:0,count:0}))
    for(let i=0;i<open.length;i++){
      const kind=kindOf[material[i]]
      if(kind===KIND.plate){
        const z=position[3*i+2]
        if(z<0)plates[0]=Math.min(plates[0],position[3*i+1])
        else if(z>0)plates[1]=Math.min(plates[1],position[3*i+1])
      }else if(kind===KIND.glass){
        const pane=panes[paneOf(kind,normal[3*i+2])] as typeof panes[number]|undefined
        if(!pane)continue
        pane.low=Math.min(pane.low,position[3*i+1])
        pane.rise+=Math.abs(normal[3*i+2])
        pane.count++
      }
    }
    for(const pane of panes)pane.rise=pane.count?pane.rise/pane.count:1
    // A body has tens of thousands of points, so nothing here makes a list or a vector for each.
    const e=at?.elements
    for(let i=0;i<open.length;i++){
      const o=from+i,own=material[i],px=position[3*i],py=position[3*i+1],pz=position[3*i+2],nx=normal[3*i],ny=normal[3*i+1],nz=normal[3*i+2]
      let a=open[i]/255,b=wear[i]/255,kind=kindOf[own] as Kind
      const pane=paneOf(kind,nz)
      if(kind===KIND.plate){
        const end=pz<0?-1:1
        a=(px*end/PLATE[0]+1)/2
        b=(py-plates[end<0?0:1])/(2*PLATE[1])
      }
      if(wheel&&own===rubber){
        kind=KIND.tyre
        b=Math.abs(Math.round(Math.atan2(py,pz)/Math.PI/2*ROUND))%2
      }
      if(pane>=0){
        kind=pane?KIND.rear:KIND.windscreen
        // Metres up the pane, for the wiper.
        b=(py-panes[pane].low)/panes[pane].rise/1.2
      }
      if(e){
        place[3*o]=e[0]*px+e[4]*py+e[8]*pz+e[12]
        place[3*o+1]=e[1]*px+e[5]*py+e[9]*pz+e[13]
        place[3*o+2]=e[2]*px+e[6]*py+e[10]*pz+e[14]
        const x=e[0]*nx+e[4]*ny+e[8]*nz,y=e[1]*nx+e[5]*ny+e[9]*nz,z=e[2]*nx+e[6]*ny+e[10]*nz,long=1/(Math.sqrt(x*x+y*y+z*z)||1)
        way[3*o]=x*long;way[3*o+1]=y*long;way[3*o+2]=z*long
        // The road presses the foot of a standing tyre flat, and its walls bulge out beside it.
        if(kind===KIND.tyre){
          const u=place[3*o],v=place[3*o+1],side=Math.sign(u)
          place[3*o]=u+side*BULGE*Math.exp(-((v/.055)**2))*smooth((Math.abs(u)-e[12]*side+.16)/.12)
          place[3*o+1]=Math.max(0,v)
        }
      }else{
        place[3*o]=px;place[3*o+1]=py;place[3*o+2]=pz
        way[3*o]=nx;way[3*o+1]=ny;way[3*o+2]=nz
      }
      if(kind===KIND.tyre)ink[4*o]=Math.round(65535*Math.min(1,Math.max(0,(Math.hypot(py,pz)/size-.7)/.3)))
      else{
        const tint=inks[own]
        ink[4*o]=tint[0];ink[4*o+1]=tint[1];ink[4*o+2]=tint[2]
      }
      ink[4*o+3]=Math.round(Math.min(1,Math.max(0,a))*65535)
      finish[4*o]=kind
      finish[4*o+1]=roughOf[own]
      finish[4*o+2]=metalOf[own]
      finish[4*o+3]=Math.round(Math.min(1,Math.max(0,b))*255)
    }
    // In a mirror, a triangle turns the other way.
    const turned=at&&at.determinant()<0?[0,2,1]:[0,1,2]
    for(let i=0;i<shape.index.length;i++)index[corner+i]=from+shape.index[i-i%3+turned[i%3]]
    from+=open.length;corner+=shape.index.length
  }
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(place,3)).setAttribute('normal',new Float32BufferAttribute(way,3))
    .setAttribute('ink',new Uint16BufferAttribute(ink,4,true)).setAttribute('finish',new Uint8BufferAttribute(finish,4,true)).setIndex(new Uint32BufferAttribute(index,1))
}
/** 0 for the windscreen, 1 for the rear window and -1 for all else. */
const paneOf=(kind:Kind,z:number)=>kind!==KIND.glass?-1:z<-.4?0:z>.4?1:-1

/** What is drawn of one body: close to the eye, and further along the street. */
export interface Sculpted {
  /** Somebody at the wheel. The nearest has no head, because a face of its own may take its place. */
  driven:readonly BufferGeometry[];head:BufferGeometry;
  /** Where that face goes, and half its height. */
  face:{x:number;y:number;z:number;h:number};
  glass:readonly BufferGeometry[];wheel:readonly BufferGeometry[]
  /** Nobody inside, on wheels that never turn. */
  parked:readonly BufferGeometry[];snow:BufferGeometry
}

/** The wheels where a body has them, with their outsides out. */
export function standing(shape:Shape,{axles,w,r}:Coachwork):Piece[]{
  return axles.flatMap((z,k)=>[-1,1].map(side=>({shape,wheel:true,at:new Matrix4().makeRotationY(side<0?Math.PI:0)
    .multiply(new Matrix4().makeRotationX(k*2.1+side*.8)).setPosition(side*(w-.012),r-SUNK,z)})))
}

/** Shape by shape, because a body in all its parts takes longer than a picture. */
export function* sculptSteps({materials:names,parts}:Model,i:number):Work<Sculpted|undefined>{
  const car=sizesOf(i),part=(name:string)=>parts.get(i+name)
  const body=part(''),half=part('-half'),glass=part('-glass'),driver=part('-driver'),head=part('-head'),wheel=part('-wheel'),snow=part('-snow')
  if(!body||!half||!glass||!driver||!head||!wheel||!snow)return undefined
  const at=[0,1,2].map(k=>{
    let low=Infinity,high=-Infinity
    for(let j=k;j<head[0].position.length;j+=3){low=Math.min(low,head[0].position[j]);high=Math.max(high,head[0].position[j])}
    return {middle:(low+high)/2,half:(high-low)/2}
  })
  // Both sides of a car come from one.
  const whole=(k:number):Piece[]=>[{shape:body[k]},{shape:half[k]},{shape:half[k],at:new Matrix4().makeScale(-1,1,1)}]
  function* each(count:number,pieces:(k:number)=>Piece[]):Work<BufferGeometry[]>{
    const made:BufferGeometry[]=[]
    for(let k=0;k<count;k++){
      made.push(joined(pieces(k),names))
      yield
    }
    return made
  }
  return {
    driven:yield* each(body.length,k=>[...whole(k),{shape:driver[k]},...k?[{shape:head[k]}]:[]]),head:joined([{shape:head[0]}],names),
    face:{x:at[0].middle,y:at[1].middle-.005,z:at[2].middle-.017,h:at[1].half-.005},
    glass:yield* each(glass.length,k=>[{shape:glass[k]}]),wheel:yield* each(wheel.length,k=>[{shape:wheel[k],wheel:true}]),
    parked:yield* each(body.length,k=>[...whole(k),...standing(wheel[k],car)]),snow:joined([{shape:snow[0]}],names),
  }
}

const made=new Map<number,Sculpted|undefined>(),making=new Set<number>()
/** The bodies lie in two files, which come one after the other. */
const files:readonly {name:string;has:(sculpt:number)=>boolean}[]=[{name:'cars',has:sculpt=>sculpt<5},{name:'cars_more',has:sculpt=>sculpt>=5}]
const found=new Map<string,Model|undefined>()
let asked=false
/** A file or a body is on its way, so whoever stands still should ask again. */
export const sculptsComing=()=>asked&&found.size<files.length||making.size>0
/** The body of a car, once its model is here. It is made in the pictures after somebody first needs it, and shared by all streets. */
export function sculpted(shape:number):Sculpted|undefined{
  if(!modelled())return
  if(!asked){
    asked=true
    for(const {name} of files)void model(name).then(m=>{found.set(name,m)})
  }
  const from=found.get(files.find(({has})=>has(shape))?.name??'')
  if(!from||made.has(shape)||making.has(shape))return made.get(shape)
  making.add(shape)
  void shaped(()=>sculptSteps(from,shape)).then(body=>{made.set(shape,body)},(error:unknown)=>{
    made.set(shape,undefined)
    console.warn('The shape in the code stays instead of car '+shape,error)
  }).finally(()=>{making.delete(shape)})
}
const rears=new Map<number,readonly [up:number,back:number]>()
/** The rear edge of the roof, where the third brake lamp sits: how high, and how far behind the middle of the car. */
export function rearEdge(shape:number){
  let edge=rears.get(shape)
  if(edge)return edge
  const body=sculpted(shape)?.driven[0],{roof,back}=sizesOf(shape)
  if(!body)return [roof-.05,back+.1] as const
  const p=body.attributes.position
  let top=0,y=0,z=-Infinity
  for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<.3&&p.getY(i)<roof+.03)top=Math.max(top,p.getY(i))
  for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<.3&&p.getY(i)>top-.17&&p.getY(i)<=top&&p.getZ(i)>z){y=p.getY(i);z=p.getZ(i)}
  rears.set(shape,edge=[y,z+.012])
  return edge
}
const loads=new Map<number,BufferGeometry|undefined>()
/** The snow of a night on the roof alone. Its rim comes down to the paint where the rest of the blanket is gone. */
export function roofLoad(shape:number){
  if(loads.has(shape))return loads.get(shape)
  const snow=sculpted(shape)?.snow
  if(!snow)return
  const p=snow.attributes.position.clone(),from=snow.index!,least=sizesOf(shape).roof-.1,kept:number[]=[],edges=new Map<string,number>()
  for(let i=0;i<from.count;i+=3){
    const three=[0,1,2].map(k=>from.getX(i+k))
    if(three.some(v=>p.getY(v)<least))continue
    kept.push(...three)
    for(let k=0;k<3;k++){
      const key=[three[k],three[(k+1)%3]].sort((a,b)=>a-b).join('_')
      edges.set(key,(edges.get(key)??0)+1)
    }
  }
  const rim=new Set([...edges].filter(([,n])=>n===1).flatMap(([key])=>key.split('_').map(Number)))
  for(const v of rim)p.setY(v,p.getY(v)-.06)
  const load=new BufferGeometry().setIndex(kept)
  for(const [name,list] of Object.entries(snow.attributes))load.setAttribute(name,name==='position'?p:list)
  loads.set(shape,load)
  return load
}
/** Metres up to which a car has the finest of them, and how much longer it keeps it. */
export const FINEST=15,LINGER=1.15
