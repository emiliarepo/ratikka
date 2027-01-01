import type {Ink} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {dice,type Dice,type Fit} from './hall-kit.js'
import {glowing} from './station-batch.js'
import {stocked} from '../parts/passage/goods.js'

/** Furniture of Helsinki Central, each piece drawn round its own middle with its front to `z`. All shapes are ours. */
const oak=0xa5743f,oakDark=0x7d5129,walnut=0x55331d,steel=0xa7abac,iron=0x26282a,bronze=0x4a3a28,brass=0xb9904e,/** Dark enough that plates stand out under the lamps. */marble=0x948c80,white=0xece9e2
const greens=[0x3f6b35,0x4f7d3c,0x2f5a33,0x5d8a45] as const
const round=()=>initialLevel.compact?7:12
/** A shade lighter or darker, so that no two boards or cups are quite alike. */
export function near(ink:number,d:Dice,by=.09):number{
  const k=1+(d.next()*2-1)*by,c=(n:number)=>Math.min(255,Math.round((ink>>n&255)*k))
  return c(16)<<16|c(8)<<8|c(0)
}

/** The wavy oak bench of the hallway: a seat in slats that swells and narrows, with small armrests between the places. */
export function waveBench(f:Fit,length:number,seed:number){
  const d=dice(seed),n=Math.round(length/.16),w=length/n
  f.whole(()=>{
    f.hard.box(0,0,.05,length-.2,.36,.36,oakDark)
    for(let i=0;i<n;i++){
      const x=-length/2+(i+.5)*w,out=.5+.05*Math.sin(x*2.1+seed)
      f.hard.box(x,.36,out/2-.21,w-.012,.075,out,near(oak,d))
      f.hard.box(x,.47+.03*Math.sin(x*2.1+seed),-.24,w-.012,.36,.045,near(oak,d))
    }
    for(const x of [-length/6,length/6]){
      f.hard.box(x,.43,.02,.045,.2,.045,oakDark)
      f.hard.box(x,.63,.02,.07,.035,.34,oak)
    }
  })
}
/** A heavy hall bench with a back and armrests. */
export function hallBench(f:Fit,length:number,seed:number){
  const d=dice(seed)
  f.whole(()=>{
    for(let k=0;k<5;k++)f.hard.box(0,.43,-.14+k*.105,length-.08,.045,.095,near(oak,d))
    for(let k=0;k<4;k++)f.hard.beam([-length/2+.04,.56+k*.115,-.2-k*.022],[length/2-.04,.56+k*.115,-.2-k*.022],.035,.1,near(oak,d))
    const places=Math.max(1,Math.round(length/1.4))
    for(let i=0;i<=places;i++){
      const x=-length/2+.05+(length-.1)*i/places
      f.hard.box(x,0,.03,.07,.43,.46,oakDark)
      f.hard.beam([x,.42,-.18],[x,1.02,-.29],.06,.06,oakDark)
      f.hard.box(x,.44,.26,.05,.22,.05,oakDark)
      f.hard.box(x,.65,.03,.075,.04,.54,oak)
    }
  })
}
export function bin(f:Fit,kind:'round'|'sorted'){
  if(kind==='round')f.whole(()=>{
    f.hard.post(0,0,0,.24,.86,0x1d1f20,.24,round())
    f.hard.post(0,.86,0,.255,.05,steel,.255,round())
    f.hard.post(0,.91,0,.255,.005,0x111213,.12,round())
  })
  else f.whole(()=>[0x3d7a4d,0x2f5f94,0xc49a2f].forEach((ink,i)=>{
    const x=(i-1)*.43
    f.hard.box(x,.04,0,.41,1.06,.42,0x4b4f50)
    f.hard.box(x,1.1,0,.41,.03,.42,steel)
    f.hard.box(x,.86,.212,.27,.14,.01,0x101112)
    f.hard.box(x,.7,.212,.27,.1,.012,ink)
  }))
}
export function plant(f:Fit,tall:number,seed:number,pot:number=0x3a3835){
  const d=dice(seed),n=initialLevel.compact?9:22
  f.hard.post(0,0,0,.2,.46,pot,.27,round())
  f.soft.post(0,.44,0,.25,.01,0x2c2119,.02,8)
  for(let i=0;i<n;i++){
    const a=i*2.4+d.next(),r=.12+.32*Math.sqrt(d.next()),h=.5+(tall-.6)*d.next(),bend=h+.1+.2*d.next()
    f.soft.beam([.05*Math.cos(a),.45,.05*Math.sin(a)],[r*.55*Math.cos(a),h,r*.55*Math.sin(a)],.012,.012,0x4d5a2f)
    for(let k=0;k<2;k++){
      const b=a+(k-.5)*.8,x=r*.55*Math.cos(a),z=r*.55*Math.sin(a),l=.2+.16*d.next()
      f.soft.beam([x,h,z],[x+l*Math.cos(b),bend-.1*k,z+l*Math.sin(b)],.085+.05*d.next(),.006,d.pick(greens))
    }
  }
}
export function chair(f:Fit,x:number,z:number,turn:number,kind:'cane'|'velvet'|'bent',ink:number){
  const c=Math.cos(turn),s=Math.sin(turn),q=(a:number,y:number,b:number)=>[x+a*c+b*s,y,z-a*s+b*c] as const
  const leg=kind==='velvet'?0x3a2a20:walnut,rich=!initialLevel.compact
  for(const x of [-.18,.18])for(const b of [-.17,.17])f.soft.beam(q(x*1.12,0,b*1.18),q(x,.45,b),.02,.02,leg)
  const arc=(t:number,y:number,out=0)=>q((.225+out)*Math.sin(t),y,-.02-(.2+out)*Math.cos(t))
  /** A band of the back that follows its bend. A beam that lies keeps its height upright. */
  const band=(y:number,high:number,thick:number,wide:number,n:number,ink:number,out=0)=>{
    for(let i=0;i<n;i++)f.soft.beam(arc((i/n-.5)*wide,y,out),arc(((i+1)/n-.5)*wide+.02,y,out),thick,high,ink)
  }
  if(kind==='velvet'){
    f.soft.beam(q(0,.4,-.2),q(0,.4,.2),.4,.03,leg);f.soft.beam(q(0,.445,-.205),q(0,.445,.215),.43,.07,ink)
    band(.665,.3,.045,2.5,rich?10:4,ink,.012);band(.82,.03,.055,2.5,rich?10:4,near(ink,dice(7),.02),.012)
    return
  }
  f.soft.beam(q(0,.455,-.2),q(0,.455,.21),.41,.026,near(ink,dice(3),.02))
  f.soft.beam(q(-.19,.3,0),q(.19,.3,0),.012,.012,leg)
  const n=rich?8:3
  for(let i=0;i<n;i++){const [x,y,z]=arc((i/(n-1)-.5)*1.9,.465);f.soft.post(x,y,z,i%(n-1)?.0065:.011,.34,i%(n-1)?0xb98f58:walnut,.0065,5)}
  band(.815,.055,.02,2,rich?7:3,walnut)
}
/** A cup, a glass, a plate or nothing on a table. */
function served(f:Fit,x:number,y:number,z:number,d:Dice){
  const pick=d.next(),glass=(a:number,b:number)=>{f.soft.post(x+a,y,z+b,.03,.004,0xd3dedd,.03,8);f.soft.post(x+a,y+.004,z+b,.004,.075,0xd3dedd,.004,5);f.soft.post(x+a,y+.079,z+b,.018,.075,0xdfe8e6,.034,round());if(pick>.45)f.soft.post(x+a,y+.082,z+b,.019,.03,0x7b2430,.028,round())}
  if(!initialLevel.compact)glass(.11,.05)
  if(pick<.35){
    f.soft.post(x,y,z,.075,.012,white,.085,round());f.soft.post(x,y+.012,z,.03,.065,white,.042,round());f.soft.post(x,y+.066,z,.038,.002,0x3a2415,.005,8)
  }else if(pick<.6)f.soft.post(x,y,z,.03,.13,0xc9d6d6,.037,round())
  else if(pick<.8){f.soft.post(x,y,z,.1,.014,white,.12,round());f.soft.post(x,y+.014,z,.045,.04,0xb9793a,.03,8)}
}
/** A table on one foot, laid for whoever sits round it. */
export function tableTop(f:Fit,kind:'marble'|'oak',lamp:boolean,seed:number,/** Somebody else lays it. */bare=false){
  const d=dice(seed),r=.37,top=.73
  f.whole(()=>{
    f.hard.post(0,0,0,.24,.025,iron,.2,round())
    f.hard.post(0,.025,0,.035,top-.05,iron,.03,8)
    if(kind==='marble'){f.hard.post(0,top-.03,0,r,.03,marble,r,round()*2);f.soft.post(0,top,0,r,.001,marble,.01,round()*2);f.soft.post(0,top-.035,0,r+.006,.012,brass,r+.006,round()*2)}
    else{f.hard.box(0,top-.035,0,.74,.035,.74,oak);f.soft.box(0,top-.06,0,.66,.025,.66,oakDark)}
  })
  if(lamp)tableLamp(f,0,top,0)
  if(bare)return
  if(!lamp&&d.next()<.6)f.soft.box(.05,top,-.04,.09,.14,.012,near(0xe8dcc0,d))
  for(const s of [-1,1])served(f,.05*s,top,.2*s,d)
}
export function table(f:Fit,{kind,chairs,lamp=false,ink=0x2f5b4c,seed}:{kind:'marble'|'oak';chairs:number;lamp?:boolean;ink?:number;seed:number}){
  const d=dice(seed)
  tableTop(f,kind,lamp,seed)
  for(let i=0;i<chairs;i++){
    const a=i*2*Math.PI/chairs+.3*(d.next()-.5),far=.62+.16*d.next()
    chair(f,far*Math.sin(a),far*Math.cos(a),a+Math.PI+.25*(d.next()-.5),kind==='marble'?'velvet':'cane',near(ink,d))
  }
}
export function tableLamp(f:Fit,x:number,y:number,z:number){
  f.soft.post(x,y,z,.05,.012,brass,.05,round())
  f.soft.post(x,y+.01,z,.009,.2,brass,.009,6)
  f.glow.post(x,y+.2,z,.085,.085,glowing,.045,round())
}
/** Rows of bottles, tins and boxes on one shelf from `a` to `b`. */
export function goods(f:Fit,a:number,b:number,y:number,z:number,room:number,inks:readonly number[],d:Dice){
  const rich=!initialLevel.compact
  const {goods:packs,prices}=stocked(a,b,room,inks,d.next,!rich)
  for(const {kind,x,wide,tall,deep,back,colour,label,lies} of packs){
    const front=z+.075-back,ink=near(colour,d,.05)
    if(!rich){f.soft.box(x,y,front-deep/2,wide,tall,deep,ink);continue}
    if(lies)f.soft.box(x,y,front-deep/2,tall,wide,deep,ink)
    else if(kind==='bottle'){
      f.soft.post(x,y,front-wide/2,wide/2,tall*.6,ink,wide/2,7);f.soft.post(x,y+tall*.6,front-wide/2,wide/2,tall*.14,ink,wide*.17,7);f.soft.post(x,y+tall*.74,front-wide/2,wide*.17,tall*.26,ink,wide*.15,6)
      f.soft.post(x,y+tall*.15,front-wide/2,wide*.51,tall*.27,label,wide*.51,7)
    }else if(kind==='jar'||kind==='tin'){f.soft.post(x,y,front-wide/2,wide/2,tall,ink,wide/2,7);f.soft.post(x,kind==='jar'?y+tall*.84:y+tall*.25,front-wide/2,wide*.51,kind==='jar'?tall*.18:tall*.5,label,wide*.51,7)}
    else{f.soft.box(x,y,front-deep/2,wide,tall,deep,ink);f.soft.box(x,y+tall*(kind==='book'?.7:.32),front+.001,wide*.8,tall*(kind==='book'?.12:.3),.002,label)}
  }
  f.soft.box((a+b)/2,y-.033,z+.135,b-a,.034,.004,0xe4e2da)
  if(rich)for(const {x,wide,sale} of prices)f.soft.box(x,y-.031,z+.139,wide,.03,.003,sale?0xe8c52a:0xfdfdfb)
}
export function shelves(f:Fit,width:number,levels:readonly number[],inks:readonly number[],seed:number,frame:Ink=oakDark){
  const d=dice(seed),top=(levels.at(-1)??1)+.42
  f.hard.box(0,0,0,width,top,.05,frame)
  for(const x of [-width/2,width/2])f.hard.box(x,0,.16,.04,top,.34,frame)
  f.hard.box(0,0,.16,width,.1,.32,frame)
  levels.forEach((y,i)=>{
    f.soft.box(0,y-.03,.17,width,.03,.31,frame)
    f.glow.box(0,(levels[i+1]??top)-.045,.05,width-.1,.012,.02,glowing)
    goods(f,-width/2+.04,width/2-.04,y,.2,(levels[i+1]??top)-y-.07,inks,d)
  })
}
/** A counter with a stone top. `panels` gives its front boards. */
export function counter(f:Fit,width:number,{ink=0x6a4527,top=0xe2ddd4,high=1.02,deep=.68,ribs=true,till=true}:{ink?:number;top?:number;high?:number;deep?:number;ribs?:boolean;till?:boolean}={}){
  f.hard.box(0,0,0,width,.1,deep-.1,iron)
  f.hard.box(0,.1,0,width,high-.14,deep,ink)
  if(ribs&&!initialLevel.compact)for(let x=-width/2+.05;x<width/2;x+=.1)f.soft.post(x,.12,deep/2,.032,high-.2,ink,.032,6)
  f.hard.box(0,high-.04,0,width+.07,.04,deep+.08,top)
  f.soft.box(0,high-.055,deep/2+.012,width+.05,.015,.03,brass)
  if(till){
    const x=width/2-.45
    f.soft.box(x,high,-.05,.2,.02,.2,iron)
    f.soft.beam([x,high+.02,-.08],[x,high+.2,-.02],.04,.04,iron)
    f.soft.beam([x,high+.14,.02],[x,high+.37,-.1],.36,.025,iron)
    f.soft.box(x-.38,high,.12,.09,.16,.05,0x3a3d40)
  }
}
/** A glass case with things to eat on two trays, on a counter or on the floor. */
export function foodCase(f:Fit,x:number,y:number,width:number,seed:number){
  const d=dice(seed),inks=[0xc98a45,0xe0ae66,0xa8672f,0xd6a15a,0x7c3f22,0xe9d9b8,0xc4584a]
  for(const [k,z] of [[0,.05],[.2,-.08]] as const){
    f.soft.box(x,y+k+.02,z,width-.06,.015,.34,steel)
    for(let a=-width/2+.12;a<width/2-.1;a+=.14)for(const b of [-.08,.07]){
      const ink=near(d.pick(inks),d)
      if(d.next()<.5)f.soft.post(x+a,y+k+.035,z+b,.05,.05,ink,.032,7)
      else f.soft.box(x+a,y+k+.035,z+b,.1,.04+.03*d.next(),.08,ink)
    }
  }
  f.glow.box(x,y+.42,-.1,width-.1,.012,.03,glowing)
  for(const a of [-1,1])f.soft.box(x+a*width/2,y,0,.015,.46,.46,steel)
  f.soft.box(x,y+.45,-.06,width,.02,.34,0xbfc6c6)
}
export function espresso(f:Fit,x:number,y:number,z:number){
  f.soft.box(x,y+.06,z,.72,.32,.44,steel);f.soft.box(x,y+.38,z,.76,.03,.48,0xd4d8d8);f.soft.box(x,y,z,.7,.06,.4,iron)
  for(const a of [-.2,.1]){f.soft.post(x+a,y+.2,z+.25,.035,.06,iron);f.soft.beam([x+a,y+.21,z+.27],[x+a,y+.19,z+.42],.025,.025,iron)}
  for(let i=0;i<5;i++)f.soft.post(x-.25+i*.12,y+.41,z-.05,.03,.07,white,.042,8)
}
/** Lamps over a counter or a table: a metal shade on a rod with its bulb inside. */
export function pendant(f:Fit,x:number,z:number,from:number,to:number,ink:number=0x2a2521,r=.17){
  f.soft.box(x,to+.2,z,.012,from-to-.2,.012,iron)
  f.soft.post(x,to,z,r,.2,ink,.05,round())
  f.glow.post(x,to+.005,z,r*.72,.03,glowing,r*.5,round())
}
/** Luggage lockers in steps of size, with a paying screen in their middle. */
export function lockers(f:Fit,columns:number,seed:number){
  const d=dice(seed),wide=.47,width=columns*wide,screen=Math.floor(columns/2)
  f.hard.box(0,0,0,width+.06,2.18,.78,0x3b4145)
  for(let i=0;i<columns;i++){
    const x=-width/2+(i+.5)*wide
    if(i===screen){
      f.soft.box(x,.12,.395,wide-.03,1.98,.012,0x1b4f72)
      f.glow.box(x,1.3,.405,.27,.36,.01,0x9ed0ea);f.soft.box(x,1.08,.41,.14,.15,.04,iron)
      continue
    }
    const doors=i%3===0?[[.1,.98],[1.12,.98]]:i%3===1?[[.1,.48],[.61,.48],[1.12,.98]]:[[.1,.4],[.53,.4],[.96,.4],[1.39,.7]]
    for(const [y,h] of doors){
      const free=d.next()<.6
      f.soft.box(x,y,.4,wide-.035,h,.02,near(0xd8a531,d,.05))
      f.soft.box(x+.15,y+h/2-.05,.413,.045,.1,.02,0x55595b)
      f.glow.box(x+.15,y+h/2+.07,.415,.02,.02,.01,free?0x58d06a:0xe25440)
    }
  }
}
export function machine(f:Fit,ink:number,kind:'tickets'|'photo'|'drinks'|'numbers'|'cash',seed:number){
  const d=dice(seed)
  f.whole(()=>{
    if(kind==='photo'){
      f.hard.box(0,0,0,1.5,1.98,.74,ink)
      f.soft.box(-.42,.25,.375,.6,1.6,.02,0x35211d)
      for(let i=0;i<9;i++)f.soft.box(-.69+i*.067,.25,.39,.045,1.55,.03,near(0x8c2f38,d))
      f.glow.box(.38,1.05,.375,.52,.62,.012,0xf4ead2);f.soft.box(.38,.62,.38,.2,.3,.03,iron)
      f.glow.box(0,1.86,.372,1.3,.1,.012,glowing)
    }else if(kind==='drinks'){
      f.hard.box(0,0,0,.92,1.86,.78,ink)
      f.soft.box(-.1,.45,.393,.64,1.3,.006,0x14181b)
      for(let k=0;k<5;k++){
        f.glow.box(-.1,.67+k*.25,.4,.6,.012,.01,glowing)
        for(let i=0;i<7;i++)f.soft.post(-.36+i*.087,.47+k*.25,.41,.028,.17,near(d.pick([0xc8372d,0x3f8e4c,0xe5a62b,0x2f64a5,0xe9e6de]),d),.02,7)
      }
      f.soft.box(.36,.9,.395,.12,.4,.02,iron);f.soft.box(-.1,.16,.395,.6,.18,.02,0x0d0f10)
    }else if(kind==='numbers'){
      f.hard.post(0,0,0,.17,.03,iron,.17,round());f.hard.box(0,.03,0,.09,.98,.07,steel)
      f.hard.beam([0,.95,.03],[0,1.35,-.06],.32,.09,ink);f.glow.beam([0,1.08,.052],[0,1.29,.004],.24,.02,0xdfeaf2)
      f.soft.box(0,1,.09,.1,.02,.05,white)
    }else{
      f.hard.box(0,0,0,.72,1.86,.42,ink)
      f.soft.box(0,.02,.2,.74,.1,.05,iron);f.glow.box(0,1.1,.214,.42,.3,.012,kind==='cash'?0x8fc3dd:0xbfe3ea)
      // The page that waits for the next customer.
      f.soft.box(0,1.335,.222,.4,.05,.004,ink)
      for(let k=0;k<6;k++)f.soft.box(k%2?.098:-.098,1.13+Math.floor(k/2)*.065,.222,.18,.05,.004,[0x2f64a5,0x2f64a5,0x6b8fb5,0x6b8fb5,0xe5a62b,0x6b8fb5][k])
      f.soft.box(0,1.45,.213,.58,.26,.008,kind==='cash'?0x14305c:0x1c5a3c)
      f.soft.box(.12,.88,.225,.2,.13,.04,0x55595b);f.soft.box(-.17,.9,.225,.1,.1,.05,iron);f.soft.box(0,.55,.216,.4,.14,.015,0x101213)
    }
  })
}
/** A double door of oak or metal with panes, shut. */
export function doubleDoor(f:Fit,width:number,high:number,ink:number,glass:number,panes=5,handle=true){
  f.hard.box(0,0,0,width+.24,high+.12,.07,near(ink,dice(3),.2))
  for(const s of [-1,1]){
    const x=s*width/4,w=width/2-.012
    f.soft.box(x,.01,.045,w,high-.02,.03,ink)
    for(let k=0;k<panes;k++){
      const h=(high-.35)/panes
      f.soft.box(x,.24+k*h,.062,w-.24,h-.1,.008,k===0?ink:glass)
      f.soft.box(x,.24+k*h-.03,.065,w-.2,.022,.016,ink)
    }
    if(handle){f.soft.box(s*.07,.86,.1,.03,.55,.03,brass);for(const y of [.9,1.34])f.soft.box(s*.07,y,.075,.022,.022,.05,brass)}
    f.soft.box(x,.02,.064,w-.04,.18,.006,brass)
  }
}
/** Low barriers round the tables of a café. */
export function railing(f:Fit,length:number,ink:number=iron){
  const n=Math.max(1,Math.round(length/1.4))
  for(let i=0;i<=n;i++){const x=-length/2+length*i/n;f.hard.box(x,0,0,.04,.86,.04,ink);f.hard.post(x,0,0,.13,.02,ink,.13,round())}
  f.hard.box(0,.82,0,length,.045,.05,ink)
  for(const y of [.18,.5])f.soft.box(0,y,0,length,.016,.016,ink)
}
export function radiator(f:Fit,width:number){
  f.hard.box(0,.08,0,width,.74,.1,0x3c3b38)
  for(let x=-width/2+.05;x<width/2;x+=.07)f.soft.box(x,.12,.06,.028,.66,.03,0x504e4a)
  f.soft.box(0,.82,0,width+.04,.03,.16,0x5a5751)
}
export function extinguisher(f:Fit){
  f.soft.box(0,.62,.08,.32,.78,.16,0xb5271f);f.soft.box(0,.68,.163,.22,.5,.006,0x6e1712);f.soft.box(0,1.62,.02,.24,.24,.012,0xc42d22);f.soft.box(0,1.68,.028,.05,.12,.006,white)
}
export function vent(f:Fit,width:number,high:number){
  f.soft.box(0,0,.012,width,high,.02,0x8e8a80)
  for(let y=.03;y<high-.02;y+=.045)f.soft.box(0,y,.026,width-.06,.016,.014,0x4a4843)
}
export function aBoard(f:Fit,ink:number){
  f.whole(()=>{for(const s of [-1,1]){f.hard.beam([0,.02,s*.27],[0,1.05,s*.03],.62,.03,oakDark);f.hard.beam([0,.1,s*.27],[0,.98,s*.062],.5,.02,ink)}})
}
/** A sofa along a wall, in places of its own width. */
export function banquette(f:Fit,length:number,ink:number,seed:number){
  const d=dice(seed),n=Math.max(1,Math.round(length/.62)),w=length/n
  f.whole(()=>{
    f.hard.box(0,0,0,length,.3,.52,walnut)
    for(let i=0;i<n;i++){
      const x=-length/2+(i+.5)*w,c=near(ink,d,.06)
      f.hard.box(x,.3,.03,w-.012,.15,.54,c)
      f.hard.beam([x,.45,-.2],[x,1.02,-.29],w-.012,.1,c)
    }
    f.hard.box(0,1.03,-.27,length,.04,.12,oakDark)
  })
}
export function stool(f:Fit,x:number,z:number,ink:number,high=.74){
  f.hard.post(x,0,z,.2,.025,iron,.17,round());f.hard.post(x,.02,z,.025,high-.08,brass,.025,8)
  f.soft.post(x,.26,z,.15,.02,brass,.15,round());f.hard.post(x,high-.07,z,.17,.08,ink,.18,round());f.soft.post(x,high+.01,z,.18,.012,ink,.03,round())
}
export function basin(f:Fit,x:number){
  f.hard.box(x,.72,0,.58,.14,.44,0xeef0ef);f.soft.post(x,.862,.03,.17,.002,0xc6cccd,.12,round());f.soft.beam([x,.86,-.16],[x,1.02,-.16],.03,.03,steel);f.soft.beam([x,1.02,-.17],[x,1.0,-.02],.03,.03,steel)
  f.soft.box(x,1.15,-.2,.54,.85,.02,0x9fb3bb);f.glow.box(x,2.05,-.18,.5,.05,.05,glowing)
}
export function rack(f:Fit,inks:readonly number[],seed:number){
  const d=dice(seed)
  f.whole(()=>{
    f.hard.box(0,0,0,.9,1.66,.06,0x35383a)
    for(let k=0;k<4;k++){
      f.hard.box(0,.32+k*.33,.07,.88,.03,.12,steel)
      for(let i=0;i<5;i++)if(d.next()<.86)f.soft.beam([-.34+i*.17,.35+k*.33,.09],[-.34+i*.17,.59+k*.33,.04],.13,.012+.02*d.next(),near(d.pick(inks),d))
    }
  })
}
/** A case on wheels with its handle pulled out. */
export function wheeledCase(f:Fit,x:number,z:number,ink:number,high=.62){
  f.whole(()=>{
    f.hard.box(x,.06,z,.42,high,.25,ink)
    if(!initialLevel.compact)for(let k=-2;k<=2;k++)f.soft.box(x+k*.075,.1,z+.128,.02,high-.08,.012,ink)
    f.soft.box(x,.06+high*.45,z,.428,.014,.258,iron);f.soft.box(x,.06+high,z,.14,.025,.03,iron)
    for(const s of [-1,1]){f.soft.box(x+s*.17,0,z-.09,.035,.07,.06,iron);f.soft.box(x+s*.09,.06+high,z-.1,.014,.36,.014,steel)}
    f.hard.box(x,.42+high,z-.1,.22,.03,.03,iron)
  })
}
/** The machine that washes the floors, parked by a wall with its hose and its mop bucket. */
export function floorWasher(f:Fit){
  f.whole(()=>{
    f.hard.box(0,.1,-.08,.6,.42,1.1,0x3b4043);f.hard.box(0,.52,-.12,.54,.38,.9,0x2f7f8c);f.hard.box(0,.9,-.3,.46,.08,.5,0x3b4043)
    f.hard.post(0,.02,.42,.3,.14,iron,.27,round());f.soft.post(0,.16,.42,.24,.06,0xd8b23a,.2,round())
    f.soft.box(0,.015,-.72,.82,.07,.09,iron)
    for(const s of [-1,1]){f.soft.box(s*.27,0,-.4,.07,.24,.24,iron);f.soft.beam([s*.2,.92,-.5],[s*.2,1.08,-.76],.03,.03,iron)}
    f.hard.beam([-.26,1.08,-.76],[.26,1.08,-.76],.04,.04,iron);f.soft.beam([.2,.86,-.55],[.2,.1,-.7],.05,.05,0x55595c)
    f.soft.box(-.12,.98,-.42,.16,.02,.1,0xc2362c)
  })
  f.hard.post(.78,.02,-.2,.15,.3,0xd8b23a,.19,round());f.hard.beam([.78,.12,-.2],[.62,1.34,-.62],.028,.028,oak);f.soft.box(.78,.24,-.2,.2,.14,.2,0xb9b6ab)
}
/** A yellow board that folds out where a floor is wet: a triangle and a figure that has slipped. */
export function wetFloor(f:Fit){
  f.whole(()=>{for(const s of [-1,1]){
    f.hard.beam([0,.01,s*.17],[0,.62,s*.02],.3,.02,0xe8c21f)
    const p=(y:number)=>s*(.17-.15*(y-.01)/.61+.013)
    f.soft.beam([-.09,.24,p(.24)],[0,.42,p(.42)],.018,.006,iron);f.soft.beam([.09,.24,p(.24)],[0,.42,p(.42)],.018,.006,iron)
    f.soft.beam([-.09,.24,p(.24)],[.09,.24,p(.24)],.006,.018,iron);f.soft.beam([-.03,.27,p(.27)],[.02,.34,p(.34)],.022,.006,iron)
  }})
}
/** A stand for coats with a few of them, and an umbrella that somebody forgot. */
export function coatStand(f:Fit,seed:number){
  const d=dice(seed)
  f.whole(()=>{f.hard.post(0,0,0,.24,.03,iron,.2,round());f.hard.post(0,.03,0,.022,1.75,walnut,.018,8)})
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,x=Math.cos(a),z=Math.sin(a)
    f.soft.beam([0,1.6,0],[x*.17,1.72,z*.17],.02,.02,walnut)
    if(d.next()<.3)continue
    const ink=near(d.pick([0x2b3340,0x4a3a30,0x6b6f58,0x7c2f35,0x1f2226,0x8a7a62]),d),long=.75+.35*d.next()
    f.soft.post(x*.17,1.68-long,z*.17,.12,long*.72,ink,.1,7);f.soft.post(x*.17,1.68-long*.28,z*.17,.1,long*.28,ink,.025,7)
  }
  f.soft.beam([.2,.02,.1],[.05,.85,.02],.03,.03,0x20262f)
}
/** The desk where guests are met: menus, a lamp, and the book with the tables. */
export function hostDesk(f:Fit,ink:number){
  f.whole(()=>{
    f.hard.box(0,0,0,.72,.08,.5,iron);f.hard.box(0,.08,0,.68,.96,.46,ink);f.hard.box(0,1.04,0,.78,.035,.56,oakDark)
    for(const x of [-.17,.17])f.soft.box(x,.2,.235,.28,.68,.012,near(ink,dice(5),.12))
  })
  f.soft.beam([-.1,1.085,.16],[-.1,1.13,-.14],.34,.02,0xe9e2d0);for(let i=0;i<5;i++)f.soft.box(.24,1.076+i*.012,-.02+i*.004,.2,.01,.3,i%2?0x5a2322:0x6b2b29)
  tableLamp(f,-.3,1.075,-.12)
}
/** Two sofas back to back, with a trough of leaves on top between them. */
export function divider(f:Fit,back:Fit,length:number,ink:number,seed:number){
  banquette(f,length,ink,seed);banquette(back,length,ink,seed+1)
  const d=dice(seed)
  f.hard.box(0,0,-.37,length+.06,1.24,.14,walnut);f.hard.box(0,1.24,-.37,length+.12,.03,.24,oak);f.hard.box(0,1.27,-.37,length,.1,.16,0x2c2a28)
  for(let i=0;i<(initialLevel.compact?length*3:length*11);i++){
    const x=(d.next()-.5)*(length-.1),z=-.37+d.between(-.05,.05),h=.12+.2*d.next(),a=d.next()*7
    f.soft.beam([x,1.36,z],[x+.13*Math.cos(a),1.36+h,z+.1*Math.sin(a)],.045,.006,d.pick(greens))
  }
}
/** A ladder that leans on a wall. Somebody means to change a lamp. */
export function ladder(f:Fit){
  const at=(y:number):number=>.75*(1-y/3.1)+.05
  f.whole(()=>{for(const s of [-1,1])f.hard.beam([s*.2,0,at(0)],[s*.2,3.1,at(3.1)],.03,.07,0xb9bcbc)})
  for(let i=0;i<10;i++){const y=.28+i*.29;f.soft.beam([-.2,y,at(y)],[.2,y,at(y)],.03,.03,0xc9cccc)}
}
/** Buckets of cut flowers on steps, as they stand before a flower shop. */
export function flowerBuckets(f:Fit,width:number,seed:number){
  const d=dice(seed),blooms=[0xd9466b,0xf0c545,0xf3eee4,0x9b5bb0,0xe8763a,0xc62d3a]
  f.whole(()=>{f.hard.box(0,0,-.16,width,.3,.3,oakDark);f.hard.box(0,0,.14,width,.05,.3,oakDark)})
  for(const [y,z] of [[.3,-.16],[.05,.14]] as const)for(let x=-width/2+.16;x<width/2-.1;x+=.3){
    const ink=d.pick(blooms),h=y+.26
    f.soft.post(x,y,z,.085,.26,d.pick([0x8f979a,0x4a5157,0x5d6a4d]),.115,round())
    for(let i=0;i<(initialLevel.compact?4:11);i++){
      const a=i*2.4,r=.13*Math.sqrt(i/11),up=.16+.12*d.next(),p=[x+r*Math.cos(a),h+up,z+r*Math.sin(a)] as const
      f.soft.beam([x+r*.4*Math.cos(a),h-.02,z+r*.4*Math.sin(a)],p,.008,.008,0x4f7d3c)
      f.soft.post(p[0],p[1],p[2],.018,.035,near(ink,d,.14),.04,6);if(i%3===0)f.soft.beam([x,h,z],[x+r*1.7*Math.cos(a),h+up*.7,z+r*1.7*Math.sin(a)],.04,.005,0x4f7d3c)
    }
  }
}
