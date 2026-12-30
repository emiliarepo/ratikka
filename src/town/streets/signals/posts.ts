import type {Batch,LinePose,Point} from '../../../render/mesh.js'
import {xyz} from '../../../render/mesh.js'
import {initialLevel} from '../../../render/levels.js'
import type {Head,Sign,Signals} from './roadside.js'
import {Matrix4} from 'three'
import {upright,type Fine} from '../furniture.js'

const zinc=0x8d9597,pale=0xb9bdb9,black=0x15191a,shade=0x262b2b,white=0xe9e8e2,blue=0x174f9c,red=0xb3241f,amber=0xe9b51d,back=0x858c8d
/** From the ground to the middle lens of drivers, of those on foot and of a head on an arm. */
export const HEIGHT={drive:2.88,walk:2.32,arm:5.35,tram:2.8}
/** How tall the box of a head is. */
const TALL={drive:.92,walk:.52}
/** A head of trams on the post of others hangs this far to the side. */
export const SIDE=.36
/** From the middle lens to the ones above and below, and from the middle of the post to the glass. */
export const LENS={drive:.29,walk:.125,out:.3,walkOut:.24}
/** The face of a head points at whoever comes this way. */
export const facing=({x,y,z,dx,dz}:Omit<Head,'reach'>):LinePose=>({x,y,z,tx:-dx,tz:-dz})

/** Shapes on an upright board, in metres to the right and up from its middle as its readers see it. */
type Board=(shape:readonly (readonly [number,number])[],ink:number,layer?:number)=>void
function board(p:LinePose,m:Batch,h:number,out:number,lean=0):Board{
  const at=([u,v]:readonly [number,number],layer:number):Point=>xyz(p,(h+v)*lean-u,h+v,out+layer*.006)
  return (shape,ink,layer=0)=>{
    for(let i=1;i+1<shape.length;i+=2){
      const d=shape[Math.min(i+2,shape.length-1)]
      m.quad(at(shape[0],layer),at(shape[i],layer),at(shape[i+1],layer),at(d,layer),ink)
    }
  }
}
const ring=(r:number,n:number,turn=0,x=0,y=0)=>Array.from({length:n},(_,i):[number,number]=>
  [x+r*Math.cos(turn+i*2*Math.PI/n),y+r*Math.sin(turn+i*2*Math.PI/n)])
/** Sides of what is round near the eye. */
const ROUND=16
/** A phone has the shapes of the next tiles, but its round signs stay round. */
const plain=(level:number)=>level>0||initialLevel.compact
const FAR=14,PHONE=20,NEAR=36
const sidesOf=(level:number)=>level?FAR:initialLevel.compact?PHONE:NEAR
const block=(x:number,y:number,w:number,h:number):[number,number][]=>[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]]
const stroke=(a:readonly [number,number],b:readonly [number,number],w:number):[number,number][]=>{
  const u=b[0]-a[0],v=b[1]-a[1],d=Math.hypot(u,v)*2/w,x=-v/d,y=u/d
  return [[a[0]+x,a[1]+y],[a[0]-x,a[1]-y],[b[0]-x,b[1]-y],[b[0]+x,b[1]+y]]
}
const triangle=(r:number,up:boolean,y=0)=>ring(r,3,up?Math.PI/2:-Math.PI/2,0,y)

/** Tubes over the lenses keep the sun out, and hide the light from the side. */
function hood(p:LinePose,m:Batch,x:number,y:number,out:number,r:number,length:number){
  for(let i=0;i<5;i++){
    const a=Math.PI*(i*.24-.1),b=Math.PI*((i+1)*.24-.1)
    const at=(t:number,z:number):Point=>xyz(p,x+r*Math.cos(t),y+r*Math.sin(t),z)
    m.quad(at(a,out),at(b,out),at(b,out+length),at(a,out+length),black)
  }
}
function head(p:LinePose,m:Batch,x:number,y:number,simple:boolean,walk:boolean,shell:number,plate:boolean,fine?:Fine){
  const step=walk?LENS.walk:LENS.drive,r=walk?.095:.105,lenses=walk?[1,-1]:[1,0,-1]
  const tall=walk?TALL.walk:TALL.drive,wide=walk?.25:.29,out=walk?LENS.walkOut:LENS.out,deep=.19
  const own=fine?.simple??m
  own.axis(p,x,y,out-.012-deep/2,wide,tall,deep,shell)
  fine?.stands.push({part:walk?'signal-walk':'signal',at:upright(p,x,y),paint:shell})
  const front=board({...p,x:xyz(p,x)[0],z:xyz(p,x)[2]},own,y,out-.011)
  if(plate){
    const rear=board({...p,x:xyz(p,x)[0],z:xyz(p,x)[2]},m,y,out-.1)
    rear(block(0,0,.66,1.32),white)
    rear(block(0,0,.6,1.26),black,1)
    rear(block(0,0,.66,1.32),back,-1)
  }
  front(block(0,0,wide-.012,tall-.012),black)
  if(simple)return
  for(const n of lenses){
    front(ring(r,20,0,0,n*step),n>0?0x3a1512:n?0x12302a:0x3b2c12,1)
    if(walk)own.axis(p,x,y+n*step+r+.012,out+.055,wide-.03,.012,.13,black)
    else hood(p,own,x,y+n*step,out-.01,r+.014,.19)
  }
}

export function drawSignals(row:Signals,m:Batch,level:number,fine?:Fine){
  const simple=plain(level),drawn=new Set<string>(),shell=[0xaaa889,0x2a302f,0x2a302f,0x8f958e][Math.abs(Math.round(row.x*3+row.z))%4]
  const heads=row.approaches.flatMap(a=>a.heads),tall=new Set(heads.filter(h=>h.reach).map(h=>h.x+','+h.z))
  const mast=(h:Head)=>{
    const key=h.x+','+h.z,p=facing(h),arm=tall.has(key)
    if(drawn.has(key))return p
    drawn.add(key)
    const own=arm?m:fine?.simple??m
    if(!arm)fine?.stands.push({part:'signal-post',at:upright(p)})
    own.post(xyz(p,0,-.15),arm?.085:.056,arm?6.15:3.62,zinc,arm?.06:.056,simple?5:ROUND)
    if(!simple){
      own.post(xyz(p,0,-.05),arm?.13:.085,.13,shade,arm?.13:.085,ROUND)
      own.post(xyz(p,0,arm?5.98:3.44),.068,.06,pale,.05,ROUND)
    }
    return p
  }
  for(const h of heads){
    const p=mast(h)
    if(h.reach){
      const y=HEIGHT.arm+.62
      m.beam(xyz(p,0,y),xyz(p,h.reach+.2,y+.1),.09,.09,zinc)
      m.beam(xyz(p,h.reach,y+.08),xyz(p,h.reach,y-.2,.08),.05,.05,zinc)
      head(p,m,h.reach,HEIGHT.arm,simple,false,shell,true,fine)
    }else{
      if(!simple)for(const y of [.36,-.36]){
        (fine?.simple??m).beam(xyz(p,0,HEIGHT.drive+y),xyz(p,0,HEIGHT.drive+y,.13),.045,.045,shade)
        fine?.stands.push({part:'signal-bracket',at:upright(p,0,HEIGHT.drive+y)})
      }
      head(p,m,0,HEIGHT.drive,simple,false,shell,false,fine)
      if(h.island)pass(p,m,sidesOf(level))
    }
  }
  for(const h of row.trams){
    const p=facing(h),x=h.shared?-SIDE:0
    if(!h.shared){
      const own=fine?.simple??m
      own.post(xyz(p,0,-.15),.05,3.45,zinc,.05,simple?5:ROUND)
      if(!simple)own.post(xyz(p,0,-.05),.085,.13,shade,.085,ROUND)
      fine?.stands.push({part:'signal-post',at:upright(p)},...[.36,-.36].map(y=>({part:'signal-bracket',at:upright(p,0,HEIGHT.tram+y)})))
    }else if(!simple)m.beam(xyz(p,0,HEIGHT.tram+.3),xyz(p,x,HEIGHT.tram+.3,.1),.045,.045,shade)
    head(p,m,x,HEIGHT.tram,simple,false,0x20272a,false,fine)
  }
  for(const h of row.walks){
    const p=mast(h)
    head(p,m,0,HEIGHT.walk,simple,true,shell,false,fine)
    if(simple)continue
    fine?.stands.push({part:'signal-bracket',at:upright(p,0,HEIGHT.walk+.13)},{part:'signal-bracket',at:upright(p,0,HEIGHT.walk-.13)},
      {part:'button',at:upright({...p,tx:-p.tx,tz:-p.tz},0,1.06)})
    const own=fine?.simple??m
    // The button is for those who start here, so it looks the other way.
    own.axis(p,0,1.06,-.095,.105,.21,.09,0xd9a919)
    own.axis(p,0,1.07,-.144,.05,.05,.012,0x2a2d2c)
  }
}

// Blue, with an arrow down to the right. Its post also holds a head for those on foot, which looks across the road. The sign
// hangs below that one, the lowest of all, so that neither hides the other.
function pass(p:LinePose,m:Batch,sides:number){
  const r=.3,face=board(p,m,HEIGHT.walk-TALL.walk/2-.04-r,.075)
  face(ring(r,sides),back,-1)
  face(ring(r,sides),white)
  face(ring(.275,sides),blue,1)
  face(stroke([-.14,.14],[.07,-.07],.07),white,2)
  face([[.16,-.16],[.13,.06],[-.06,-.13]],white,2)
}

const letters:Record<string,readonly (readonly [number,number,number,number])[]>={
  S:[[1,2,0,2],[0,2,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],T:[[0,2,1,2],[.5,2,.5,0]],
  O:[[0,0,0,2],[0,2,1,2],[1,2,1,0],[1,0,0,0]],P:[[0,0,0,2],[0,2,1,2],[1,2,1,1],[1,1,0,1]],
}
function write(face:Board,word:string,x:number,y:number,size:number,weight:number,layer:number){
  const pitch=size*.92
  ;[...word].forEach((c,i)=>{
    const left=x+(i-word.length/2)*pitch+pitch*.17
    for(const [a,b,u,v] of letters[c]??[])face(stroke([left+a*size*.6,y+(b-1)*size/2],[left+u*size*.6,y+(v-1)*size/2],weight),white,layer)
  })
}
const DISC=.32
const shapes:Record<Sign['kind'],(face:Board,sides:number)=>void>={
  walk(face,sides){
    face(block(0,0,.6,.6),white)
    face(block(0,0,.565,.565),blue,1)
    face([[-.235,-.2],[.235,-.2],[0,.235]],white,2)
    if(sides===FAR){face(block(0,-.05,.07,.2),black,3);return}
    face(ring(.027,sides===NEAR?12:6,0,.012,.098),black,3)
    face(stroke([.006,.075],[-.008,-.035],.05),black,3)
    face(stroke([-.002,-.02],[.055,-.15],.03),black,3)
    face(stroke([-.01,-.02],[-.06,-.15],.03),black,3)
    face(stroke([0,.06],[.06,-.01],.02),black,3)
    face(stroke([0,.06],[-.05,-.005],.02),black,3)
    if(sides===NEAR)for(const x of [-.14,-.045,.05,.145])face(block(x,-.176,.05,.02),black,3)
  },
  yield(face){
    face(triangle(.52,false,.06),red)
    face(triangle(.37,false,.06),0xe3bf2f,1)
  },
  stop(face,sides){
    face(ring(.4,8,Math.PI/8),white)
    face(ring(.375,8,Math.PI/8),red,1)
    if(sides>FAR)write(face,'STOP',0,0,.2,.04,2)
  },
  parking(face,sides){
    face(block(0,0,.6,.6),white)
    face(block(0,0,.565,.565),blue,1)
    write(face,'P',.03,0,.36,.075,2)
    if(sides<NEAR)return
    face(block(0,-.45,.6,.24),white)
    face(block(0,-.45,.57,.21),blue,1)
    face(block(-.12,-.42,.2,.035),white,2)
    face(block(.13,-.42,.16,.035),white,2)
    face(block(0,-.49,.34,.03),white,2)
  },
  standing(face,sides){
    face(ring(DISC,sides),red)
    face(ring(DISC*.76,sides),blue,1)
    face(stroke([-DISC*.55,DISC*.55],[DISC*.55,-DISC*.55],.07),red,2)
  },
}
const outline:Record<Sign['kind'],(sides:number)=>[number,number][]>={walk:()=>block(0,0,.6,.6),parking:()=>block(0,0,.6,.6),yield:()=>triangle(.52,false,.06),
  stop:()=>ring(.4,8,Math.PI/8),standing:sides=>ring(DISC,sides)}
const backs:Record<Sign['kind'],string>={walk:'sign-square',parking:'sign-square',yield:'sign-triangle',stop:'sign-octagon',standing:'sign-disc'}
/** The middle of the lowest sign on a post. */
const SIGN=2.42
export function drawSign(sign:Sign,m:Batch,level:number,fine?:Fine){
  const p=facing(sign),sides=sidesOf(level),top=sign.over?3.72:2.8
  const foot=xyz(p,0,-.1),end=xyz(p,top*sign.lean,top)
  if(plain(level))m.beam(foot,end,.055,.055,zinc)
  else (fine?.simple??m).post(foot,.03,top+.1,zinc,.03,ROUND,end)
  // A post that leans takes its signs with it.
  const stand=(part:string,h:number,turned=false)=>fine?.stands.push({part,at:upright(turned?{...p,tx:-p.tx,tz:-p.tz}:p)
    .multiply(new Matrix4().makeShear(turned?sign.lean:-sign.lean,0,0,0,0,0)).multiply(new Matrix4().makeTranslation(0,h,0))})
  stand(sign.over?'sign-post-tall':'sign-post',0)
  const both=sign.kind==='walk',one=(kind:Sign['kind'],h:number,twice:boolean)=>{
    const front=board(p,m,h,.04,sign.lean)
    shapes[kind](front,sides)
    stand(backs[kind],h)
    if(twice)stand(backs[kind],h,true)
    if(twice)shapes[kind](board({...p,tx:-p.tx,tz:-p.tz},m,h,.04,-sign.lean),sides)
    else board(p,fine?.simple??m,h,.04,sign.lean)(outline[kind](sides),back,-1)
  }
  one(sign.kind,SIGN,both)
  if(sign.over)one(sign.over,3.28,false)
}
