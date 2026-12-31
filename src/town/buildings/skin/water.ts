import type {Work} from '../../../core/works.js'
import {dice} from '../aged/runs.js'
import {PACE,type Front} from './front.js'

/** What years of rain leave on a front. Every storm falls on the whole wall at once and runs down it row by row. Glass takes in no water, so all that
 * hits a window comes off its sill, most of it as drops into the street and some at the two ends of the sill, where it runs on down the wall.
 * Water takes dirt along and leaves it where the wall drinks it up. What the rain never reaches keeps its dust. */
export interface Weathered {
  across:number;down:number
  /** Dirt that lies on the wall, how much water has passed, and rust. The first row is the upper edge. */
  dirt:Float32Array;wet:Float32Array;rust:Float32Array
  /** 0 is wall, 1 glass or a door, and 2 what a ledge covers. */
  taken:Uint8Array
  /** The share of the rain that ledges let through, of 255. */
  free:Uint8Array
}
export const GLASS=1,COVERED=2
const STORMS=14
/** Of the water on a sound ledge and on a bad one, what comes back to the wall. The rest drips off its front edge. */
const SOUND=.07,BAD=.42
/** Dust that a square metre gathers between two storms. */
const DUST=.006,LYING=.03

/** Even noise with cells of `across` by `up` metres, laid over one row after the other. */
export function layer(seed:number,across:number,up:number,texel:number){
  const at=(i:number,k:number)=>{let n=Math.imul(i,0x27d4eb2d)^Math.imul(k,0x165667b1)^Math.imul(seed,0x9e3779b1);n=Math.imul(n^n>>>15,0x85ebca6b);n=Math.imul(n^n>>>13,0xc2b2ae35);return((n^n>>>16)>>>0)/4294967296-.5}
  const step=texel/across
  return (out:Float32Array,y:number,much:number)=>{
    const v=y/up,k=Math.floor(v),t=v-k,s=t*t*(3-2*t)
    let cell=-1,a=0,b=at(0,k)*(1-s)+at(0,k+1)*s
    for(let x=0,u=0;x<out.length;x++,u+=step){
      const i=Math.floor(u)
      while(cell<i){cell++;a=b;b=at(cell+1,k)*(1-s)+at(cell+1,k+1)*s}
      const f=u-i
      out[x]+=much*(a+(b-a)*f*f*(3-2*f))
    }
  }
}
/** A list of squares of `PACE` as a row of the wall, smooth between their middles. */
export function squares(list:Float32Array,{wide,tall,texel}:Front){
  const n=Math.ceil(wide/PACE),rows=Math.ceil(tall/PACE)
  return (out:Float32Array,y:number)=>{
    const v=Math.max(0,Math.min(rows-1.001,y/PACE-.5)),k=Math.floor(v),t=v-k,at=(i:number)=>list[k*n+i]*(1-t)+list[Math.min(rows-1,k+1)*n+i]*t
    for(let x=0;x<out.length;x++){const u=Math.max(0,Math.min(n-1.001,(x+.5)*texel/PACE-.5)),i=Math.floor(u);out[x]=at(i)+(at(Math.min(n-1,i+1))-at(i))*(u-i)}
  }
}
/** The height of the pavement at `u` metres along. */
export function groundAt({pavement}:Pick<Front,'pavement'>,u:number){
  const v=Math.max(0,Math.min(pavement.length-1.001,u/PACE)),i=Math.floor(v)
  return pavement[i]+(pavement[i+1]-pavement[i])*(v-i)
}

/** Where water comes off a ledge or a sill: a place, the share of its water, and whether iron rusts there. */
interface Spout {x:number;share:number;rust:number}
interface Shelf {row:number;from:number;to:number;water:number;load:number;/** The dust that lies on it before each storm, for a texel of its length. */dust:number;spouts:Spout[]}

/** A few of many get much. */
const uneven=(roll:()=>number)=>Math.exp((roll()+roll()+roll()-1.5)*1.9)

function shelves(front:Front,down:number,across:number,roll:()=>number):Shelf[]{
  const {texel,tall,ledges}=front
  return ledges.map(({left,right,y,out,sill})=>{
    const back=roll()<(sill?.24:.4)+front.worn*.3?BAD*(.5+roll()):SOUND*(.3+1.4*roll()),from=Math.max(0,Math.round(left/texel)),to=Math.min(across,Math.round(right/texel)),spouts:Spout[]=[]
    const put=(u:number,share:number,rust=0)=>{const x=Math.round(u/texel);if(x>=0&&x<across)spouts.push({x,share,rust})}
    if(sill){
      // The sheet of a sill is turned up at its ends, better at some than at others.
      for(const [u,side] of [[left,-1],[right,1]] as const)put(u+side*.012,.5*uneven(roll),roll()<.1?.5:0)
      if(roll()<.22)put(left+(right-left)*(.15+.7*roll()),.3*uneven(roll))
    }else for(let u=left+roll()*2;u<right;u+=1.75+roll()*.5)put(u,(roll()<.3?.9:.22)*uneven(roll),roll()<.12?.7:0)
    const sum=spouts.reduce((a,s)=>a+s.share,0)
    for(const s of spouts)s.share*=back/Math.max(.01,sum)
    return {row:Math.round((tall-y)/texel),from,to,water:0,load:0,dust:LYING*out/texel,spouts}
  }).sort((a,b)=>a.row-b.row)
}

export function* weather(front:Front):Work<Weathered>{
  const {wide,tall,texel,openings,ledges,pipes,irons,base}=front,across=Math.floor(wide/texel),down=Math.floor(tall/texel),size=across*down
  const roll=dice(front.seed),dirt=new Float32Array(size),wet=new Float32Array(size),rust=new Float32Array(size),taken=new Uint8Array(size),free=new Uint8Array(size).fill(255)
  const rowOf=(y:number)=>Math.max(0,Math.min(down,Math.round((tall-y)/texel))),columnOf=(u:number)=>Math.max(0,Math.min(across,Math.round(u/texel)))
  for(const {left,right,bottom,top} of openings)for(let r=rowOf(top);r<rowOf(bottom);r++)taken.fill(GLASS,r*across+columnOf(left),r*across+columnOf(right))
  for(const {left,right,y,high} of ledges)for(let r=rowOf(y+high);r<rowOf(y);r++)taken.fill(COVERED,r*across+columnOf(left),r*across+columnOf(right))
  // Drops come at many slopes. Below a ledge the steep ones are missing first.
  for(const {left,right,y,out} of ledges)for(let r=rowOf(y),end=rowOf(y-out*5);r<end;r++){
    const deep=(tall-(r+.5)*texel-y)/-out,kept=1-1/(1+deep**2.4)
    for(let x=columnOf(left-out);x<columnOf(right+out);x++){
      const u=(x+.5)*texel,over=Math.max(0,Math.min(1,.5+Math.min(u-left,right-u)/out)),i=r*across+x
      free[i]=Math.min(free[i],255*(1-over*(1-kept)))
    }
  }
  yield
  const all=shelves(front,down,across,roll),rainAt=squares(front.rain,front),rain=new Float32Array(across),guide=new Float32Array(across),pores=new Float32Array(across)
  // The float, the trowel and the sand under the paint. Water keeps to its hollows.
  const relief=[[.34,.6,.5],[.09,.13,.55],[.035,.05,.5],[.012,.02,.6]].map(([a,b,much],i)=>({add:layer(front.seed+i,Math.max(a,texel*2.2),Math.max(b,texel*2.2),texel),much})),drink=[layer(front.seed+11,.8,1.3,texel),layer(front.seed+12,.13,.2,texel)]
  /** The hollows, from -1 to 1 as -100 to 100, and how much the wall drinks, from 0 to 2 as 0 to 250. They are the same in every storm. */
  const hollows=new Int8Array(size),thirst=new Uint8Array(size)
  for(let r=0;r<down;r++){
    const y=tall-(r+.5)*texel,start=r*across
    guide.fill(0);pores.fill(1)
    for(const {add,much} of relief)add(guide,y,much)
    drink[0](pores,y,.8);drink[1](pores,y,.5)
    for(let x=0;x<across;x++){hollows[start+x]=guide[x]*100;thirst[start+x]=pores[x]*125}
    if(r%256===0)yield
  }
  const grounds=Float32Array.from({length:across},(_,x)=>groundAt(front,(x+.5)*texel)),street=new Float32Array(across),/** Texels that dirt can creep in the wet coat. */reach=Math.max(3,Math.round(.07/texel)),settles=texel*.9
  for(let storm=0;storm<STORMS;storm++){
    // Most rain only wets a wall. A few storms of a year run down it.
    const force=.45+1.5*roll()**2,gusts=[layer(front.seed+101+storm,.09,.5,texel),layer(front.seed+201+storm,.03,.09,texel)],gust=new Float32Array(across)
    let q=new Float32Array(across),load=new Float32Array(across),red=new Float32Array(across),q2=new Float32Array(across),load2=new Float32Array(across),red2=new Float32Array(across),shelf=0
    for(let r=0;r<down;r++){
      const y=tall-(r+.5)*texel,start=r*across
      rainAt(rain,y)
      while(shelf<all.length&&all[shelf].row<=r){
        const s=all[shelf++]
        for(const {x,share,rust:iron} of s.spouts){
          // It leaves the metal over a finger's width, never through one point.
          for(let k=-1;k<=1;k++){const i=Math.max(0,Math.min(across-1,x+k)),part=share*(k?.27:.46);q[i]+=s.water*part;load[i]+=s.load*part;red[i]+=iron*s.water*part}
        }
        s.water=s.load=0
      }
      const stone=y<base
      // The wind and the last drops on the wall lead each storm a little astray, so that many threads make one soft run.
      gust.fill(0);gusts[0](gust,y,1.1);gusts[1](gust,y,.7)
      if(r%8===0)for(let x=0;x<across;x++)street[x]=Math.exp(-Math.max(0,y-grounds[x])*.28)
      for(let x=0;x<across;x++){
        const i=start+x,falls=rain[x]*force*free[i]/255*texel
        if(taken[i]){
          q[x]+=falls
          continue
        }
        // Dust settles in every dry spell, more where the street throws it up and where it lies undisturbed.
        dirt[i]+=(DUST+.036*(1-free[i]/255)+.016*street[x])*(1+hollows[i]*.005)
        const water=q[x]+falls,drunk=Math.min(water,(stone?.35:1)*thirst[i]*texel*.0064),runs=water-drunk
        const taking=dirt[i]*.5*(1-Math.exp(-runs*2.5)),carried=load[x]+taking
        // A run leaves some of its load all the way, and most of it where it thins out and ends.
        const left=water>0?carried*Math.min(1,drunk/water*(runs>0?.75:1)+settles):0
        // The coat beside a run draws in some of its water, and with it dirt, which stays where that dries: at the rims of the run.
        const rim=runs>.004&&x>reach&&x<across-reach-1?Math.min(.05,runs*1.2)*carried*(1-(left/Math.max(carried,1e-9))):0,side=2+Math.floor(roll()**1.5*(reach-1))
        dirt[i]+=left-taking
        if(rim){dirt[taken[i-side]?i:i-side]+=rim*.5;dirt[taken[i+side]?i:i+side]+=rim*.5}
        wet[i]+=water
        const bled=red[x]*(water>0?Math.min(1,drunk/water+.012):0)
        rust[i]+=bled
        if(runs>0){
          const l=r+1<down?i+across:i,a=x>0?hollows[l-1]*.01+gust[x-1]+Math.min(.2,wet[l-1]*.2):-9,b=hollows[l]*.01+gust[x]+.2+Math.min(.2,wet[l]*.2),c=x+1<across?hollows[l+1]*.01+gust[x+1]+Math.min(.2,wet[l+1]*.2):-9
          const to=b>=a&&b>=c?x:a>c?x-1:x+1,on=carried-left-rim,stays=red[x]-bled
          // The more of it there is, the wider it runs.
          const wide=Math.min(.24,runs*4),low=to>0?to-1:to,high=to+1<across?to+1:to,main=.8-2*wide
          q2[to]+=runs*main;load2[to]+=on*main;red2[to]+=stays*main
          q2[x]+=runs*.2;load2[x]+=on*.2;red2[x]+=stays*.2
          q2[low]+=runs*wide;load2[low]+=on*wide;red2[low]+=stays*wide
          q2[high]+=runs*wide;load2[high]+=on*wide;red2[high]+=stays*wide
        }
      }
      // All that reaches a ledge or a pane is on it at once.
      for(const s of all)if(s.row===r+1)for(let x=s.from;x<s.to;x++){s.water+=q[x]+q2[x];s.load+=load[x]+load2[x]+s.dust;q[x]=q2[x]=load[x]=load2[x]=red[x]=red2[x]=0}
      for(let x=0;x<across;x++)if(taken[start+x]){q2[x]+=q[x];load2[x]+=load[x]}
      ;[q,q2]=[q2,q];[load,load2]=[load2,load];[red,red2]=[red2,red]
      q2.fill(0);load2.fill(0);red2.fill(0)
      if(r%256===0)yield
    }
  }
  // A pipe leaks at one of its joints, for ten years. Around it the wall never dries.
  for(const {u,low,top} of pipes)for(let y=low+1.6;y<top;y+=3.1)if(roll()<.3){
    const x=columnOf(u),r=rowOf(y),long=1.2+roll()*2.2
    for(let k=r;k<Math.min(down,r+long/texel);k++)for(let j=-60;j<=60;j++){
      const i=k*across+x+j,t=(k-r)*texel/long
      if(x+j>=0&&x+j<across&&!taken[i]){const near=Math.exp(-((j*texel/(.05+.12*Math.sqrt(t)))**2))*(1-t)*Math.min(1,(k-r)*texel*8);wet[i]+=near*3;dirt[i]+=near*.5}
    }
  }
  for(const {u,y} of irons)for(let k=rowOf(y),n=k+Math.round((.25+roll()*.5)/texel);k<Math.min(n,down);k++)for(let j=-3;j<=3;j++){
    const x=columnOf(u)+j
    if(x>=0&&x<across)rust[k*across+x]+=.05*Math.exp(-j*j*.5)*(n-k)*texel
  }
  return {across,down,dirt,wet,rust,taken,free}
}
