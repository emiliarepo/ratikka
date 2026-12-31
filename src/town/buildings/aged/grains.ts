import type {Work} from '../../../core/works.js'
import {dice} from './runs.js'

/** What walls are made of, as somebody sees it who stands before them: half a metre of each in `SIDE` by `SIDE` points, so that a point is half a
 * millimetre. All of them go on over their edges. The numbers from 0 to 255 are how the surface leans along and up the wall, its shade, and one more:
 * how high it is, or for granite 0 for mica, 128 for quartz and 255 for feldspar. */
export const SIDE=1024,ACROSS=.512
export const SAND=0,GRANITE=1,CAST=2,CLAY=3,TIN=4,KINDS=5
/** A lean of 1, which is 45 degrees, is this many steps from the middle. */
export const STEEP=84

const TAU=Math.PI*2
/** Round lumps of `low` to `high` millimetres pressed into a face. Only the highest counts where they meet. */
function* lumps(into:Float32Array,roll:()=>number,count:number,low:number,high:number,stand:number):Work{
  for(let n=0;n<count;n++){
    const x=roll()*SIDE,y=roll()*SIDE,r=low+(high-low)*roll()**2,long=.75+roll()*.6,turn=roll()*TAU,c=Math.cos(turn),s=Math.sin(turn),up=stand*(.4+.6*roll())
    for(let v=Math.ceil(-r*1.4);v<=r*1.4;v++)for(let u=Math.ceil(-r*1.4);u<=r*1.4;u++){
      const a=(u*c+v*s)/long,b=(v*c-u*s)*long,d=(a*a+b*b)/(r*r)
      if(d>=1)continue
      const i=(Math.floor(y+v)&SIDE-1)*SIDE+(Math.floor(x+u)&SIDE-1),h=up*r*Math.sqrt(1-d)
      if(stand>0?h>into[i]:h<into[i])into[i]=h
    }
    if(n%9000===0)yield
  }
}
/** Soft clouds of `cells` across, which close at the edges. */
function clouds(roll:()=>number,cells:number){
  const grid=Float32Array.from({length:cells*cells},roll),step=cells/SIDE,ease=(t:number)=>t*t*(3-2*t)
  return (x:number,y:number)=>{
    const u=x*step,v=y*step,a=Math.floor(u),b=Math.floor(v),s=ease(u-a),t=ease(v-b),at=(i:number,k:number)=>grid[(k%cells)*cells+i%cells]
    return (at(a,b)*(1-s)+at(a+1,b)*s)*(1-t)+(at(a,b+1)*(1-s)+at(a+1,b+1)*s)*t
  }
}
/** Pack a height in half millimetres, a shade and a fourth number. */
function packed(out:Uint8Array,layer:number,high:Float32Array,shade:(i:number)=>number,more:(i:number)=>number,steep=1){
  const start=layer*SIDE*SIDE*4,byte=(v:number)=>Math.max(0,Math.min(255,Math.round(v)))
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    const i=y*SIDE+x,row=y*SIDE,o=start+4*i
    const dx=(high[row+(x+1&SIDE-1)]-high[row+(x-1&SIDE-1)])/2,dy=(high[(y+1&SIDE-1)*SIDE+x]-high[(y-1&SIDE-1)*SIDE+x])/2
    out[o]=byte(128-dx*STEEP*steep)
    out[o+1]=byte(128-dy*STEEP*steep)
    out[o+2]=byte(128+127*shade(i))
    out[o+3]=byte(more(i))
  }
}

/** Lime plaster: sand of one to three millimetres under coats of paint, which fill the gaps between its grains. */
function* sand(out:Uint8Array):Work{
  const roll=dice(41),high=new Float32Array(SIDE*SIDE),float=clouds(roll,40),brush=clouds(roll,170)
  yield* lumps(high,roll,62000,.9,2.5,.46)
  yield* lumps(high,roll,1500,2.2,4,.36)
  for(let i=0;i<high.length;i++)high[i]=Math.max(high[i],.42)+float(i%SIDE,i/SIDE|0)*1.7+brush(i%SIDE,i/SIDE|0)*.35
  yield
  packed(out,SAND,high,i=>(high[i]-float(i%SIDE,i/SIDE|0)*1.35-.95)*.13+(roll()-.5)*.07,i=>high[i]*60,.8)
}
/** Granite of Finland: feldspar, quartz and mica that grew into each other, three to nine millimetres large, sawn flat. */
function* granite(out:Uint8Array):Work{
  const roll=dice(97),cells=116,size=SIDE/cells,seeds=new Float32Array(cells*cells*5),high=new Float32Array(SIDE*SIDE),kind=new Uint8Array(SIDE*SIDE),tone=new Float32Array(SIDE*SIDE),drift=clouds(roll,22)
  for(let n=0;n<cells*cells;n++){
    const lot=roll()
    seeds.set([roll(),roll(),lot<.13?0:lot<.4?1:2,roll(),lot<.13?.55+roll()*.5:.85+roll()*.55],n*5)
  }
  for(let y=0;y<SIDE;y++){
    for(let x=0;x<SIDE;x++){
      const u=(x+3*drift(x,y))/size,v=(y+3*drift(y,x))/size,a=Math.floor(u),b=Math.floor(v)
      let best=99,next=99,own=0
      for(let k=-1;k<=1;k++)for(let i=-1;i<=1;i++){
        const n=(((b+k)%cells+cells)%cells*cells+((a+i)%cells+cells)%cells)*5,p=u-a-i-seeds[n],q=v-b-k-seeds[n+1],d=Math.sqrt(p*p+q*q)/seeds[n+4]
        if(d<best){next=best;best=d;own=n}else if(d<next)next=d
      }
      const i=y*SIDE+x,type=seeds[own+2],lot=seeds[own+3]
      kind[i]=type*127.5
      // Quartz is clear and lets the dark behind it through. Feldspar splits along flat planes and shows them.
      tone[i]=type===0?-.62+lot*.12:type===1?-.2+lot*.16:.05+lot*.34+(Math.abs(Math.sin((u+v*(lot-.5))*9*lot))<.12?.06:0)
      high[i]=(type===0?-.5:type===1?0:lot*.22)+Math.min(.12,next-best)*2
    }
    if(y%64===0)yield
  }
  packed(out,GRANITE,high,i=>tone[i]+(roll()-.5)*.09,i=>kind[i],.55)
}
/** Cast concrete: the skin of cement on sand, and the holes that bubbles of air left against the form. */
function* cast(out:Uint8Array):Work{
  const roll=dice(23),high=new Float32Array(SIDE*SIDE),holes=new Float32Array(SIDE*SIDE),skin=clouds(roll,60),cement=clouds(roll,13)
  yield* lumps(high,roll,16000,.8,2.4,.3)
  yield* lumps(holes,roll,1500,.9,2.3,-1)
  yield* lumps(holes,roll,110,2.2,6.5,-.9)
  for(let i=0;i<high.length;i++)high[i]=Math.max(high[i],.3)+holes[i]+skin(i%SIDE,i/SIDE|0)*.5
  yield
  packed(out,CAST,high,i=>(cement(i%SIDE,i/SIDE|0)-.5)*.16+Math.max(-.6,holes[i]*.32)+(roll()-.5)*.09,i=>Math.max(0,255+holes[i]*90),.8)
}
/** The face of a brick: clay that a wire has cut, with drag marks along it, grit that burned out, and dark breath of the kiln. */
function* clay(out:Uint8Array):Work{
  const roll=dice(61),high=new Float32Array(SIDE*SIDE),pits=new Float32Array(SIDE*SIDE),fire=clouds(roll,24),fold=clouds(roll,80),drag=Float32Array.from({length:SIDE},roll)
  yield* lumps(high,roll,9000,.8,2.8,.36)
  yield* lumps(pits,roll,3200,.6,1.9,-.5)
  for(let i=0;i<high.length;i++){
    const x=i%SIDE,y=i/SIDE|0,line=y+3*fold(x,y),l=Math.floor(line)
    high[i]=Math.max(high[i],.26)+pits[i]+fold(x,y)*.55+(drag[l%SIDE]*(1-line+l)+drag[(l+1)%SIDE]*(line-l))*.4
  }
  yield
  packed(out,CLAY,high,i=>(fire(i%SIDE,i/SIDE|0)-.5)*.42+Math.max(-.5,pits[i]*.22)+(roll()-.5)*.1,i=>Math.max(0,255+pits[i]*70),.8)
}
/** Galvanized sheet: flat flowers of zinc as wide as a thumb, each of which mirrors a little differently, with scratches along the roll. */
function* tin(out:Uint8Array):Work{
  const roll=dice(83),cells=26,size=SIDE/cells,seeds=Float32Array.from({length:cells*cells*4},roll),high=new Float32Array(SIDE*SIDE),tone=new Float32Array(SIDE*SIDE),bend=clouds(roll,31),dent=clouds(roll,9),line=Float32Array.from({length:SIDE},()=>roll()**9)
  for(let y=0;y<SIDE;y++){
    for(let x=0;x<SIDE;x++){
      const u=(x+20*bend(x,y))/size,v=(y+20*bend(y,x))/size,a=Math.floor(u),b=Math.floor(v)
      let best=99,own=0
      for(let k=-1;k<=1;k++)for(let i=-1;i<=1;i++){
        const n=(((b+k)%cells+cells)%cells*cells+((a+i)%cells+cells)%cells)*4,p=u-a-i-seeds[n],q=v-b-k-seeds[n+1],d=p*p+q*q
        if(d<best){best=d;own=n}
      }
      const i=y*SIDE+x
      tone[i]=(seeds[own+2]-.5)*.3+line[x]*.12
      high[i]=dent(x,y)*5+(seeds[own+3]-.5)*.12*((x-y)%7)
    }
    if(y%64===0)yield
  }
  packed(out,TIN,high,i=>tone[i]+(roll()-.5)*.03,i=>120+tone[i]*200)
}
export function* grains():Work<Uint8Array<ArrayBuffer>>{
  const out=new Uint8Array(SIDE*SIDE*4*KINDS)
  for(const make of [sand,granite,cast,clay,tin]){
    yield* make(out)
    yield
  }
  return out
}
