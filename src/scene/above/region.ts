import * as T from 'three'
import type {CompactWays} from '../../ui/map/compact.js'
import {LIT} from '../../town/far/houses.js'

/** Metres between two points of a shore, a wood and a street that are kept. */
export const GAPS={sea:5,water:6,green:14,main:5} as const
/** Half the width of a large street, and how far the light of a lamp reaches on the ground. */
const STREET=13,POOL=21

interface Shape {spots:Float32Array;from:number;to:number}
/** Rows of a texel that are looked at for its share of a shape. */
const PARTS=4
/** Draws on one of four channels, in texels. Safari does not always give the pixels of a canvas back. */
function painter(data:Uint8Array,wide:number,high:number){
  /** What lies between each second pair of edges is inside, so a ring in a ring is a hole. */
  function* fill(channel:number,shapes:readonly Shape[]):Generator<void>{
    let low=Infinity,far=-Infinity
    for(const {spots,from,to} of shapes)for(let i=from+1;i<to;i+=2){low=Math.min(low,spots[i]);far=Math.max(far,spots[i])}
    const first=Math.max(0,Math.ceil(low*PARTS-.5)),last=Math.min(high*PARTS-1,Math.floor(far*PARTS-.5))
    if(first>last)return
    const rows:number[][]=Array.from({length:last-first+1},()=>[])
    let edges=0
    for(const {spots,from,to} of shapes)for(let i=from,j=to-2;i<to;j=i,i+=2){
      if(++edges%20000===0)yield
      const over=spots[i+1]<spots[j+1],[a,b]=over?[i,j]:[j,i],x=spots[a],y=spots[a+1],lean=(spots[b]-x)/(spots[b+1]-y)
      const end=Math.min(last,Math.ceil(spots[b+1]*PARTS-.5)-1)
      for(let row=Math.max(first,Math.ceil(y*PARTS-.5));row<=end;row++)rows[row-first].push(x+((row+.5)/PARTS-y)*lean)
    }
    const add=(o:number,share:number)=>{data[o]=Math.min(255,data[o]+Math.round(256/PARTS*share))}
    for(const [k,cuts] of rows.entries()){
      const start=4*wide*Math.floor((first+k)/PARTS)+channel
      cuts.sort((a,b)=>a-b)
      for(let i=1;i<cuts.length;i+=2){
        const a=Math.max(0,cuts[i-1]),b=Math.min(wide,cuts[i])
        if(a>=b)continue
        const u=Math.floor(a),v=Math.floor(b)
        if(u===v){add(start+4*u,b-a);continue}
        add(start+4*u,u+1-a)
        for(let x=u+1;x<v;x++)add(start+4*x,1)
        if(v<wide)add(start+4*v,b-v)
      }
      if(k%256===255)yield
    }
  }
  function stroke(channel:number,{spots,from,to}:Shape,width:number){
    const reach=width/2+.5
    for(let i=from+2;i<to;i+=2){
      const x=spots[i-2],y=spots[i-1],dx=spots[i]-x,dy=spots[i+1]-y,long=dx*dx+dy*dy
      const right=Math.min(wide-1,Math.floor(Math.max(x,x+dx)+reach)),below=Math.min(high-1,Math.floor(Math.max(y,y+dy)+reach))
      for(let v=Math.max(0,Math.floor(Math.min(y,y+dy)-reach));v<=below;v++)for(let u=Math.max(0,Math.floor(Math.min(x,x+dx)-reach));u<=right;u++){
        const a=u+.5-x,b=v+.5-y,t=long?Math.min(1,Math.max(0,(a*dx+b*dy)/long)):0,share=reach-Math.hypot(a-t*dx,b-t*dy),o=4*(v*wide+u)+channel
        if(share>0)data[o]=Math.max(data[o],Math.round(255*Math.min(1,share)))
      }
    }
  }
  return {fill,stroke}
}

/** What lies on the ground of the whole region, as a picture: water, greenery, large streets and the light of lamps. */
export function* paintRegion(ways:Pick<CompactWays,'batches'>,bounds:readonly number[],lamps:Iterable<readonly [x:number,z:number,power:number]>,texel:number):Generator<void,T.DataTexture>{
  const [left,top,right,bottom]=bounds,wide=Math.round((right-left)/texel),high=Math.round((bottom-top)/texel)
  const data=new Uint8Array(4*wide*high),paint=painter(data,wide,high)
  let done=0
  const sea:Shape[]=[]
  for(const {kind,points,ends} of ways.batches){
    // The points in texels, as painting needs them.
    const spots=Float32Array.from(points,(v,i)=>(v-(i%2?top:left))/texel)
    for(let i=0;i<ends.length;i++){
      const shape:Shape={spots,from:i?ends[i-1]:0,to:ends[i]}
      if(kind==='sea')sea.push(shape)
      else if(kind==='main')paint.stroke(2,shape,STREET/texel)
      else yield* paint.fill(kind==='green'?1:0,[shape])
      if(++done%400===0)yield
    }
  }
  yield* paint.fill(0,sea)
  yield
  const light=new Float32Array(wide*high),reach=Math.ceil(POOL/texel)+1
  done=0
  for(const [x,z,power] of lamps){
    const u=(x-left)/texel-.5,v=(z-top)/texel-.5,a=Math.round(u),b=Math.round(v)
    for(let j=Math.max(0,b-reach);j<=Math.min(high-1,b+reach);j++)for(let i=Math.max(0,a-reach);i<=Math.min(wide-1,a+reach);i++){
      const far=Math.hypot(i-u,j-v)*texel/POOL
      if(far<1)light[j*wide+i]+=power*(1-far*far)**2
    }
    if(++done%4000===0)yield
  }
  for(let l=0;l<light.length;l++){
    if(light[l])data[4*l+3]=Math.min(255,Math.round(LIT*Math.sqrt(light[l])))
    if(l%1e6===0)yield
  }
  const map=new T.DataTexture(data,wide,high)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.needsUpdate=true
  return map
}
