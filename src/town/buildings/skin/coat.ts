import type {Work} from '../../../core/works.js'
import {dice} from '../aged/runs.js'
import type {Front} from './front.js'
import {GLASS,groundAt,layer,squares,weather,type Weathered} from './water.js'

/** The skin of a front as two pictures below each other, the upper edge of the wall first: its colour as square roots with the roughness, and how it
 * leans along and up the wall, its dirt and where water runs. */
export interface Skin {across:number;down:number;pixels:Uint8Array<ArrayBuffer>}
/** How much the wall may lean, as a slope. */
export const STEEP=.22

type RGB=readonly [number,number,number]
const SOOT:RGB=[.085,.079,.07],DUST:RGB=[.2,.18,.15],GREEN:RGB=[.1,.125,.06],RUST:RGB=[.27,.105,.035],RENDER:RGB=[.5,.415,.275],LIME:RGB=[.55,.53,.49]
const clamp=(v:number,a=0,b=1)=>v<a?a:v>b?b:v,smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

/** A place that somebody has mended: smoother than the rest, of another day's paint, with an edge from the trowel. */
interface Patch {left:number;right:number;bottom:number;top:number;tone:RGB;turn:number}
/** Where a board has hung: the coat behind it kept its colour, and its four holes were filled. */
interface Board {left:number;right:number;bottom:number;top:number}

/** What people have done to a front, each at a place that gives a reason for it. */
export function history(front:Front,roll:()=>number){
  const {openings,ledges,base,wide,tall,worn,pavement}=front,patches:Patch[]=[],boards:Board[]=[]
  const tone=():RGB=>{const v=1+(roll()-.45)*.09,warm=(roll()-.5)*.03;return [v*(1+warm),v,v*(1-warm*1.4)]}
  const upper=openings.filter(o=>o.bottom>base+.5&&!o.door)
  // Plaster comes loose below the ends of a sill, and at the head of an opening where its lintel works.
  for(let n=Math.round(wide/11*(.5+worn));n>0&&upper.length;n--){
    const o=upper[Math.floor(roll()*upper.length)],side=roll()<.5?-1:1,u=side<0?o.left:o.right,high=.35+roll()*.9,long=.3+roll()*.55,low=roll()<.7
    const y=low?o.bottom-.2-high:o.top+.1
    if(y>base+.2&&y+high<tall-.5)patches.push({left:u-(side<0?long*.8:long*.25),right:u+(side<0?long*.25:long*.8),bottom:y,top:y+high,tone:tone(),turn:(roll()-.5)*.05})
  }
  // The ledge over the street floor lets water into the coat above it. That strip was done again, a plank long.
  const course=ledges.find(l=>!l.sill&&Math.abs(l.y-base)<.6)
  if(course)for(let n=worn>.3?2:1;n>0;n--){const u=roll()*(wide-3);patches.push({left:u,right:u+1.3+roll()*2,bottom:course.y+course.high-.02,top:course.y+course.high+.3+roll()*.3,tone:tone(),turn:0})}
  // The board of a shop hung beside its window, above the heads of the people.
  const low=openings.filter(o=>o.bottom<base).sort((a,b)=>a.left-b.left)
  const piers=low.slice(1).map((o,i)=>({left:low[i].right+.25,right:o.left-.25})).filter(p=>p.right-p.left>.7)
  if(piers.length){
    const p=piers[Math.floor(roll()*piers.length)],w=Math.min(p.right-p.left,.6+roll()*.5),u=(p.left+p.right-w)/2,y=groundAt({pavement},u)+2.15
    boards.push({left:u,right:u+w,bottom:y,top:y+.42+roll()*.3})
  }
  return {patches,boards}
}

/** Fine cracks. An opening weakens a wall, so they start at its corners and climb or fall away from it, and the longest join two windows that
 * stand above each other. `into` gets the share of a texel that is open. */
function crack(front:Front,{across,down,taken}:Weathered,roll:()=>number){
  const {openings,texel,tall,worn,base}=front,into=new Map<number,number>()
  for(const {left,right,bottom,top,door} of openings)if(!door&&bottom>base)for(const [u,y,side,up] of [[left,top,-1,1],[right,top,1,1],[left,bottom,-1,-1],[right,bottom,1,-1]] as const){
    if(roll()>.1+.22*worn)continue
    let x=u+side*.02,v=y+up*.02,way=.35+roll()*.5,wide=.0005+roll()*.0009
    const long=.3+roll()**2*1.6
    for(let s=0;s<long;s+=texel*.5){
      if(roll()<.12)way=clamp(way+(roll()-.5)*.9,-.25,1.1)
      x+=side*Math.sin(way)*texel*.5;v+=up*Math.cos(way)*texel*.5
      const c=Math.floor(x/texel),r=Math.floor((tall-v)/texel)
      if(c<0||r<0||c>=across||r>=down||taken[r*across+c])break
      const i=r*across+c
      into.set(i,Math.min(1,(into.get(i)??0)+wide*(1-s/long)/texel*.7))
    }
  }
  return into
}

/** What wheels and boots throw against the foot of a wall: single drops, which are close together at the bottom and rare at the height of a knee. */
function splashes({texel,wide,pavement,tall}:Front,across:number,down:number,roll:()=>number){
  const rows=Math.ceil(1.3/texel)+Math.ceil((Math.max(...pavement)-Math.min(...pavement))/texel),first=Math.max(0,down-Math.ceil((tall-Math.max(...pavement))>0?(Math.max(...pavement)+1.3)/texel:rows)),out=new Float32Array((down-first)*across)
  const busy=Float32Array.from({length:Math.ceil(wide)+2},()=>.35+roll()*.9)
  for(let n=wide*2600;n>0;n--){
    const u=roll()*wide,i=Math.floor(u),much=busy[i]+(busy[i+1]-busy[i])*(u-i)
    if(roll()>much)continue
    const up=-Math.log(1-roll()*.997)*(.07+.12*much),size=.002+.011*roll()**5,y=groundAt({pavement},u)+up,x0=u/texel,r0=(tall-y)/texel-first,reach=size/texel
    // A drop runs down a little before it dries.
    const run=size>.007?reach*(1+roll()*3):0
    for(let r=Math.floor(r0-reach);r<=r0+reach+run;r++)for(let x=Math.floor(x0-reach);x<=x0+reach;x++){
      if(r<0||r>=down-first||x<0||x>=across)continue
      const d=Math.hypot(x+.5-x0,Math.max(0,Math.abs(r+.5-r0-run/2)-run/2))
      out[r*across+x]+=clamp(reach+.5-d)*Math.min(1,reach*reach*3)*(.35+.4*roll())
    }
  }
  return {first,out}
}

export function* skinOf(front:Front):Work<Skin>{
  const seen=yield* weather(front)
  const {across,down,dirt,wet,rust,taken,free}=seen,{texel,tall,base,bays,course,worn,paint,stone,seed,facing}=front
  const roll=dice(seed^0x5bd1e995),{patches,boards}=history(front,roll),cracks=crack(front,seen,roll),splash=splashes(front,across,down,roll)
  yield
  const pixels=new Uint8Array(across*down*8),second=across*down*4,sunAt=squares(front.sun,front)
  const row=()=>new Float32Array(across),sun=row(),broad=row(),mottle=row(),fine=row(),rag=row(),lift=row(),grain=row(),open=row()
  /** The cracks of each row. */
  const slits=new Map<number,[number,number][]>()
  for(const [i,wide] of cracks){const r=Math.floor(i/across),list=slits.get(r)??[];list.push([i-r*across,wide]);slits.set(r,list)}
  const make=(n:number,a:number,b:number)=>layer(seed+n,a,b,texel)
  const cloud=make(21,3.1,2.2),hand=make(22,.5,.7),palm=make(23,.1,.09),speck=make(24,.022,.022),edge=[make(25,.16,.16),make(26,.045,.045),make(27,.016,.016)],warm=make(28,2.3,3.7),dust=make(29,.031,.027)
  const wave=[[make(31,.42,.3),.00042],[make(32,.12,.15),.00018],[make(33,.032,.03),.00007]] as const
  const dress=[[make(35,.2,.16),.0011],[make(36,.05,.045),.0008],[make(37,.02,.02),.0005]] as const
  const grounds=Float32Array.from({length:across},(_,x)=>groundAt(front,(x+.5)*texel)),joint=row()
  /** Bay by bay, how the stones of the street floor lie, as `blocks` in facade.ts cuts them. */
  const bayOf=new Int16Array(across).fill(-1)
  bays.forEach(({left,right},i)=>bayOf.fill(i,Math.max(0,Math.round(left/texel)),Math.min(across,Math.round(right/texel))))
  const own=(a:number,b:number)=>{let n=Math.imul(a+17,0x27d4eb2d)^Math.imul(b+seed,0x165667b1);n=Math.imul(n^n>>>15,0x85ebca6b);return((n^n>>>13)>>>0)/4294967296}
  const put=(at:number,v:number,by:number)=>{const n=v*255+by+.5;pixels[at]=n<0?0:n>255?255:n}
  let above=row(),here=row(),below=row()
  const heightOf=(out:Float32Array,r:number)=>{
    const y=tall-(r+.5)*texel
    out.fill(0)
    if(y<base){for(const [add,much] of dress)add(out,y,much)}else for(const [add,much] of wave)add(out,y,much)
    for(const p of patches)if(y>p.bottom&&y<p.top&&y>base)for(let x=Math.max(0,Math.round(p.left/texel));x<Math.min(across,p.right/texel);x++)out[x]=out[x]*.6+.0006
    for(const [x,open] of slits.get(r)??[])out[x]-=open*.002
  }
  // The threads of water are a texel wide. The wet coat between them is not. Nothing is taken from panes and ledges.
  const mean=(list:Float32Array,i:number,x:number)=>{
    if(x<1||x>across-2||i<across||i>=across*(down-1))return list[i]
    let sum=list[i]*4,n=4
    if(!taken[i-1]){sum+=list[i-1]*2;n+=2}
    if(!taken[i+1]){sum+=list[i+1]*2;n+=2}
    if(!taken[i-across]){sum+=(list[i-across]*2+list[i-across-1]*(taken[i-across-1]?0:1)+list[i-across+1]*(taken[i-across+1]?0:1));n+=4-(taken[i-across-1]?1:0)-(taken[i-across+1]?1:0)}
    if(!taken[i+across]){sum+=(list[i+across]*2+list[i+across-1]*(taken[i+across-1]?0:1)+list[i+across+1]*(taken[i+across+1]?0:1));n+=4-(taken[i+across-1]?1:0)-(taken[i+across+1]?1:0)}
    return sum/n
  }
  heightOf(here,0);heightOf(above,0)
  const lowSun=1-clamp(facing[1]*.5+.5),old=.35+worn*1.1
  for(let r=0;r<down;r++){
    const y=tall-(r+.5)*texel,s=r*across
    if(r+1<down)heightOf(below,r+1);else below.set(here)
    for(const list of [broad,mottle,fine,rag,lift,grain,joint])list.fill(0)
    open.fill(0)
    for(const [x,wide] of slits.get(r)??[])open[x]=wide
    sunAt(sun,y)
    cloud(broad,y,1);hand(mottle,y,.7);palm(mottle,y,.4);speck(fine,y,1);edge[0](rag,y,.5);edge[1](rag,y,.32);edge[2](rag,y,.2);warm(lift,y,1);dust(grain,y,1)
    const inStone=y<base,near=patches.filter(p=>y>p.bottom-.05&&y<p.top+.05),line=inStone?Math.floor((y)/course):0
    for(let x=0;x<across;x++){
      const i=s+x,o=i*4,u=(x+.5)*texel,h=y-grounds[x],shade=1-free[i]/255
      let R:number,G:number,B:number,rough:number
      const d=mean(dirt,i,x),w=mean(wet,i,x),iron=mean(rust,i,x)
      let film=.72*(1-Math.exp(-d*(inStone?2.2:4.9)*old)),lean=0
      if(inStone){
        const bay=bayOf[x]
        let lot=.5,other=.5,to=1
        if(bay>=0){
          const {left,right,stones}=bays[bay],along=(u-left)/(right-left)*stones+(line&1)*.5,k=Math.floor(along),at=along-k
          lot=own(k+bay*31,line);other=own(k+bay*31+7,line+91)
          to=Math.min(at,1-at)*(right-left)/stones
        }
        const bed=(y/course-line)*course,gap=Math.min(to,bed,course-bed)
        const tone=(.9+.2*lot)*(1+broad[x]*.06+mottle[x]*.09+fine[x]*.12),pink=(other-.5)*.04
        R=stone[0]*tone*(1+pink);G=stone[1]*tone;B=stone[2]*tone*(1-pink)
        rough=.74+.1*(lot-.5)
        // Every stone was set by hand and leans its own way by a hair.
        lean=(other-.5)*.012
        // Lime comes out of a few of the beds and runs down over the stone below.
        const lime=lot>.95?smooth(.3,.75,mottle[x]+.5+grain[x]*.3)*Math.exp(-(course-bed)*7)*smooth(0,.16,to+rag[x]*.1)*.3:0
        R+=(LIME[0]-R)*lime;G+=(LIME[1]-G)*lime;B+=(LIME[2]-B)*lime
        film=Math.min(.8,film+.12*Math.exp(-gap*38)*(.6+rag[x]))
        const soil=.12+.5*Math.exp(-Math.max(0,h)*1.1)
        R+=(SOOT[0]+(DUST[0]-SOOT[0])*soil-R)*film*.8;G+=(SOOT[1]+(DUST[1]-SOOT[1])*soil-G)*film*.8;B+=(SOOT[2]+(DUST[2]-SOOT[2])*soil-B)*film*.8
        // Hands, coats and bags have rubbed it smooth between the knee and the shoulder.
        rough-=.14*smooth(.4,.8,h)*smooth(1.7,1.25,h)*(.5+worn*.5)
        for(const b of boards)if(u>b.left&&u<b.right&&y>b.bottom&&y<b.top){R*=1.07;G*=1.075;B*=1.08;rough-=.05}
      }else{
        let tone=1+broad[x]*.022+mottle[x]*.016+fine[x]*.02,hue=lift[x]*.018
        let pr=1,pg=1,pb=1,smoothed=0
        for(const p of near){
          if(u<p.left-.05||u>p.right+.05)continue
          const in_=Math.min(u-p.left+p.turn*(y-p.bottom),p.right-u-p.turn*(y-p.bottom),y-p.bottom,p.top-y)+rag[x]*.045,is=smooth(-texel*.6,texel*.6,in_)
          pr+=(p.tone[0]-1)*is;pg+=(p.tone[1]-1)*is;pb+=(p.tone[2]-1)*is
          smoothed=Math.max(smoothed,is)
          tone-=.035*(1-smooth(0,texel*1.6,Math.abs(in_)))
        }
        // The sun takes the yellow out of the coat, least where a ledge shades it.
        const bleach=sun[x]*(1-shade*.6)*(1-smoothed*.5)*(.1+.12*worn),grey=.2126*paint[0]+.7152*paint[1]+.0722*paint[2]
        R=paint[0]*tone*(1+hue)*pr;G=paint[1]*tone*pg;B=paint[2]*tone*(1-hue*1.5)*pb
        R+=(grey*1.16-R)*bleach;G+=(grey*1.14-G)*bleach;B+=(grey*1.08-B)*bleach
        rough=.87-.07*smoothed
        // Where years of water got behind the paint it lets go, and the grey render shows.
        const weak=smooth(1.2,5,w)*.55+Math.exp(-Math.max(0,h)*2.2)*.35-smoothed*.4,gone=smooth(.3,.35,mottle[x]*.55+rag[x]*.3+weak*worn*.4)
        if(gone){tone=.9+fine[x]*.16+grain[x]*.1;R+=(RENDER[0]*tone-R)*gone;G+=(RENDER[1]*tone-G)*gone;B+=(RENDER[2]*tone-B)*gone;rough+=.06*gone;film*=1-.4*gone}
        R+=(SOOT[0]-R)*film;G+=(SOOT[1]-G)*film;B+=(SOOT[2]-B)*film
      }
      // Algae want water often and sun seldom.
      const damp=smooth(.9,4,w)*(1-sun[x])*lowSun*(.35+rag[x])*old*.5
      if(damp>0){R+=(GREEN[0]-R)*damp;G+=(GREEN[1]-G)*damp;B+=(GREEN[2]-B)*damp}
      const red=1-Math.exp(-iron*1.6*old)
      R+=(RUST[0]-R)*red;G+=(RUST[1]-G)*red;B+=(RUST[2]-B)*red
      if(h<1.5&&r>=splash.first){
        const mud=1-Math.exp(-splash.out[(r-splash.first)*across+x]*(.95+.6*worn)),salt=Math.exp(-(((h-.3-broad[x]*.18)/.07)**2))*smooth(-.1,.5,mottle[x])*.3,film2=Math.exp(-Math.max(0,h)*7)*.42*(.8+mottle[x])
        const all=1-(1-mud)*(1-film2)
        R+=(DUST[0]*.62-R)*all;G+=(DUST[1]*.6-G)*all;B+=(DUST[2]*.57-B)*all
        R+=(LIME[0]*.8-R)*salt;G+=(LIME[1]*.8-G)*salt;B+=(LIME[2]*.8-B)*salt
        rough+=(.95-rough)*all
        film=Math.max(film,all)
      }
      if(open[x]){const k=1-open[x]*.85;R*=k;G*=k;B*=k}
      rough+=(.94-rough)*film
      // Eight bits are too few for a calm wall. A fine grain hides their steps.
      const a=own(x,r)-.5,b=own(r+3,x+7)-.5
      put(o,Math.sqrt(Math.max(0,R)),a);put(o+1,Math.sqrt(Math.max(0,G)),a);put(o+2,Math.sqrt(Math.max(0,B)),a);put(o+3,rough,b)
      const flat=taken[i]===GLASS?0:1,lx=x>0&&x<across-1?(here[x-1]-here[x+1])/(2*texel):0,ly=(below[x]-above[x])/(2*texel)
      put(second+o,clamp((lx+lean)*flat/STEEP*.5+.5),a);put(second+o+1,clamp((ly+lean*.6)*flat/STEEP*.5+.5),b);put(second+o+2,film,b);put(second+o+3,1-Math.exp(-w*.35),a)
    }
    const last=above;above=here;here=below;below=last
    if(r%128===0)yield
  }
  return {across,down,pixels}
}
