import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,Vector4} from 'three'
import {EAST,WEST,FLOOR,DECK,flights,garage,garageFront,kerb,rooms,wallAway,within,type Spot} from './central-tunnel-plan.js'
import type {Glints} from './central-tunnel-finish.js'
import type {Work} from './ground-cuts.js'

export interface TunnelLamp {u:number,v:number,h:number,power:number
  /** A round light in the ceiling, or the way of a long one with its length and width. */
  long?:readonly [du:number,dv:number,length:number,width:number]}

/** The middle of the ways between the tiled walls. */
export const paths:readonly (readonly Spot[])[]=[
  [[EAST-1,-248.1],[-11,-246.8],[-24,-246.8],[-36,-246.2],[-46,-244.7],[-56,-242],[-64.4,-238],[-70.3,-231.5],[-74.7,-225.4],[-82,-208.6],[-87.4,-195.5],[-88.6,-189.5]],
  [[-93.6,-191.8],[-91.2,-187],[-91.2,-182.7],[-96.4,-182.7]],
  [[-86,-253.4],[-84.8,-248.5],[-82.3,-244.6],[-72,-236.5]]
]
/** Places along a way, this far apart, with its direction. */
export function* walk(path:readonly Spot[],gap:number,first=gap/2){
  let left=first,run=0
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[p,q]=path[i],l=Math.hypot(p-a,q-b),du=(p-a)/l,dv=(q-b)/l
    for(;left<l;left+=gap){yield {u:a+du*left,v:b+dv*left,du,dv,run:run+left}}
    left-=l
    run+=l
  }
}
function plan(){
  const lamps:TunnelLamp[]=[],tiled=rooms.filter(r=>r.finish==='tiles'),wide=rooms.find(r=>r.finish==='stone')
  for(const path of paths)for(const {u,v,du,dv} of walk(path,1.9))for(const side of [-1.35,0,1.35]){
    const a=u-dv*side,b=v+du*side,room=tiled.find(r=>within(r.outline,a,b))
    if(!room||wallAway(room,a,b)<.45||lamps.some(l=>Math.hypot(l.u-a,l.v-b)<1.05))continue
    lamps.push({u:a,v:b,h:room.ceiling(a),power:.86})
  }
  if(wide)for(const [i,o] of [-2.6,.35,2.75].entries())for(let u=WEST+1.5+i*1.1;u<EAST-.8;u+=3.3){
    const v=kerb(u)+o,dv=(kerb(u+.5)-kerb(u-.5)),n=Math.hypot(1,dv)
    if(wallAway(wide,u,v)<.45)continue
    lamps.push({u,v,h:wide.ceiling(u),power:2.1,long:[1/n,dv/n,1.2,.16]})
  }
  // Two rows of tubes in the bicycle garage.
  for(const deep of [2.1,5.6])for(let u=garage.from+1.5;u<garage.to;u+=3.8)
    lamps.push({u,v:garageFront(u)+deep,h:3,power:1.7,long:[1,0,1.4,.09]})
  return lamps
}
export const lamps:readonly TunnelLamp[]=plan()

interface Window {u:number,v:number,h:number,du:number,dv:number,area:number}
/** Where the sky looks in: both mouths, and the foot of every stair. */
const windows:readonly Window[]=[
  ...[-255.2,-252.6,-250,-247.6].map((v):Window=>({u:EAST,v,h:1.5,du:-1,dv:0,area:7})),
  ...[-255.2,-252.5,-249.8].map((v):Window=>({u:WEST,v,h:2,du:1,dv:0,area:8})),
  ...flights.map(({foot:[u,v],head:[p,q],width}):Window=>{
    const l=Math.hypot(u-p,v-q)
    return {u,v,h:1.7,du:(u-p)/l,dv:(v-q)/l,area:width*1.1}
  })
]
const CELL=4,REACH=8,cells=new Map<string,TunnelLamp[]>()
for(const l of lamps){
  const i=Math.floor(l.u/CELL),j=Math.floor(l.v/CELL),n=REACH/CELL
  for(let a=i-n;a<=i+n;a++)for(let b=j-n;b<=j+n;b++){
    const key=a+' '+b,row=cells.get(key)
    if(row)row.push(l);else cells.set(key,[l])
  }
}
/** The light of the lamps and of the sky on a surface that faces `n`, both in yard metres with the height last. */
export function lightAt(u:number,v:number,h:number,nu:number,nv:number,nh:number):[lamp:number,sky:number]{
  let direct=0,near=0
  for(const l of cells.get(Math.floor(u/CELL)+' '+Math.floor(v/CELL))??[]){
    const a=l.u-u,b=l.v-v,y=Math.max(l.h-h,.02),d2=a*a+b*b+y*y
    if(d2>REACH*REACH)continue
    const fade=(1-d2/(REACH*REACH))**2,d=Math.sqrt(d2)
    direct+=l.power*fade*Math.max(0,(a*nu+b*nv+y*nh)/d)*(y/d)/(d2+.35)
    near+=l.power*fade/(d2+6)
  }
  let sky=0
  for(const w of windows){
    const a=w.u-u,b=w.v-v,y=w.h-h,d=Math.hypot(a,b,y)||1
    const out=-(a*w.du+b*w.dv)/d
    if(d>42||out<=0)continue
    const facing=Math.max(0,(a*nu+b*nv+y*nh)/d)
    sky+=w.area*out*(facing+.16)/(Math.PI*d*d+w.area*.8)
  }
  // Pale walls and the ceiling hand light on to each other. Less of it reaches the foot of a wall.
  const bounce=Math.min(.6,near*.42)*(nh<-.5?.95:nh>.5?.6:.62+.12*Math.min(1,(h-FLOOR)/1.2))
  return [Math.min(1.35,direct*1.05+bounce),Math.min(1.1,sky)]
}
/** On a stair the sky takes over from the lamps on the way up. */
export function stairLight(h:number,nh:number):[lamp:number,sky:number]{
  const up=Math.max(0,Math.min(1,(h-FLOOR)/(DECK-FLOOR)))
  return [.42*(1-up)**1.5,(.2+.75*up)*(nh>.5?1:.72)]
}

const AREA=[WEST-2,-273,168,92] as const,PER=6
/** A picture of the lamps in the ceiling, for their image in tiles and wet pavers. */
export function* lampImage(axis:readonly [number,number]):Work<Glints>{
  const w=AREA[2]*PER,h=AREA[3]*PER,pixels=new Uint8Array(w*h)
  yield
  for(const [n,{u,v,long}] of lamps.entries()){
    if(n%60===59)yield
    const [du,dv,length,width]=long??[1,0,.22,.22],r=Math.hypot(length,width)/2+.2
    for(let j=Math.floor((v-r-AREA[1])*PER);j<=(v+r-AREA[1])*PER;j++)for(let i=Math.floor((u-r-AREA[0])*PER);i<=(u+r-AREA[0])*PER;i++){
      if(i<0||j<0||i>=w||j>=h)continue
      const a=AREA[0]+(i+.5)/PER-u,b=AREA[1]+(j+.5)/PER-v,x=Math.abs(a*du+b*dv),y=Math.abs(b*du-a*dv)
      const cover=Math.max(0,Math.min(1,(length/2-x)*PER+.5))*Math.max(0,Math.min(1,(width/2-y)*PER+.5))
      pixels[j*w+i]=Math.max(pixels[j*w+i],255*cover)
    }
  }
  const map=new DataTexture(pixels,w,h,RedFormat)
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.unpackAlignment=1
  map.needsUpdate=true
  return {map,area:new Vector4(AREA[0],AREA[1],1/AREA[2],1/AREA[3]),height:2.75,axis}
}
