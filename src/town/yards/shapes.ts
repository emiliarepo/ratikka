import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {random} from '../../core/random.js'
import {FAR,type Thing} from './sizes.js'

type Rand=()=>number
type Shape=(p:LinePose,m:Batch,r:Rand,level:number,size:number)=>void
const pick=<V>(r:Rand,list:readonly V[])=>list[Math.floor(r()*list.length)]
/** The same colour, a little lighter or darker, for boards that did not come from one tree. */
function shade(ink:number,by:number){
  const f=(s:number)=>Math.max(0,Math.min(255,Math.round((ink>>s&255)*by)))<<s
  return f(16)|f(8)|f(0)
}
const STEEL=0x7c8587,GALV=0x969d9d,DARK=0x24292a,RUST=0x6b4a35,TIMBER=0x8d7f6b,TAR=0x33322f
/** What Finnish yards are painted with: red earth, ochre, grey, brown and green. */
const BOARDS=[0x683b32,0x6d3f35,0x9a8557,0x7d7c74,0x57483a,0x4b5a4a] as const
/** A pipe between two places given as across, up and along. */
const pipe=(m:Batch,p:LinePose,a:Point,b:Point,w:number,ink:number)=>m.beam(xyz(p,...a),xyz(p,...b),w,w,ink)
/** A lying ring of `n` sides. */
function ring(m:Batch,p:LinePose,y:number,r:number,R:number,ink:number,n=16,from=0,rise=0){
  const at=(q:number,i:number,h:number)=>xyz(p,q*Math.cos(i*2*Math.PI/n),h,from+q*Math.sin(i*2*Math.PI/n))
  for(let i=0;i<n;i++)m.quad(at(r,i,y+rise),at(r,i+1,y+rise),at(R,i+1,y),at(R,i,y),ink)
}

/** A wheeled bin for a whole house. Its colour says nothing, its lid says what goes in. */
function bin(m:Batch,p:LinePose,x:number,z:number,lid:number,r:Rand){
  const turn=(r()-.5)*.12,q:LinePose={x:xyz(p,x,0,z)[0],y:p.y,z:xyz(p,x,0,z)[2],tx:p.tx-p.tz*turn,tz:p.tz+p.tx*turn},ink=shade(0x3e4644,.9+.2*r())
  const at=(u:number,y:number,v:number)=>xyz(q,u,y,v)
  // Narrower at the foot, as they come out of the mould.
  const low=[[-.27,-.5],[.27,-.5],[.27,.5],[-.27,.5]] as const,high=[[-.37,-.6],[.37,-.6],[.37,.6],[-.37,.6]] as const
  for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(at(low[i][0],.14,low[i][1]),at(low[j][0],.14,low[j][1]),at(high[j][0],1.02,high[j][1]),at(high[i][0],1.02,high[i][1]),ink)}
  m.axis(q,0,1.05,0,.8,.06,1.26,shade(ink,.8))
  m.axis(q,-.05,1.1,0,.66,.07,1.2,lid)
  m.axis(q,.4,.98,0,.04,.04,.9,DARK)
  for(const [u,v] of [[-.24,-.45],[.24,-.45],[-.24,.45],[.24,.45]])m.axis(q,u,.08,v,.06,.16,.16,DARK)
}

/** Where a house keeps its bins. Either a house of boards with doors, or a pen of slats that shows them. */
function shed(p:LinePose,m:Batch,r:Rand,level:number){
  const ink=pick(r,BOARDS),L=2.25,W=1.2,H=2.15,open=r()<.55,trim=r()<.5?0xcfcabd:shade(ink,.72)
  m.axis(p,0,-.12,0,2*W+.2,.34,2*L+.2,0x8b8a84)
  for(const x of [-W,W])for(const z of [-L,0,L])m.axis(p,x,H/2,z,.1,H,.1,trim)
  const boards=(a:Point,b:Point,high:number)=>{
    const l=Math.hypot(b[0]-a[0],b[2]-a[2]),step=level?l:open?.17:.125,n=Math.max(1,Math.round(l/step))
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t,wide=l/n-(level?0:open?.045:.006),along=Math.abs(b[2]-a[2])>Math.abs(b[0]-a[0])
      m.axis(p,x,a[1]+high/2,z,along?.024:wide,high-(r()<.1?.02:0),along?wide:.024,shade(ink,.86+.28*r()))
    }
  }
  const high=open?1.62:H-.12
  boards([-W,.12,-L],[-W,.12,L],high)
  for(const z of [-L,L])boards([-W,.12,z],[W,.12,z],high)
  if(open){
    // One leaf of the gate stands as the last one left it.
    boards([W,.12,.35],[W,.12,L],high)
    pipe(m,p,[W,1.74,-L],[W,1.74,L],.07,trim)
    if(!level)[0x2f5d3a,0x5a4028,0x2c4b77,0x3b3f3f].forEach((lid,i)=>{if(i<3||r()<.4)bin(m,p,-.35+.12*r(),-1.62+i*1.08,lid,r)})
  }else{
    boards([W,.12,-L],[W,.12,L],high)
    for(const z of [-1.1,1.1]){
      for(const d of [-.52,.52])m.axis(p,W+.03,1.05,z+d,.03,1.98,.09,trim)
      m.axis(p,W+.03,2.02,z,.03,.09,1.13,trim)
      m.axis(p,W+.05,1.02,z+.4,.05,.16,.04,DARK)
    }
  }
  // A roof that sheds the rain to the back, of felt or of sheet iron, with a little moss.
  const roof=pick(r,[TAR,0x4a4f4e,0x55403a]),at=(x:number,z:number,d=0)=>xyz(p,x,H+.12+(x+W)*.1+d,z)
  const l=L+.28,w=W+.3
  m.quad(at(-w,-l,.05),at(-w,l,.05),at(w,l,.05),at(w,-l,.05),roof)
  m.quad(at(-w,-l),at(w,-l),at(w,l),at(-w,l),shade(TIMBER,.7))
  for(const [a,b,c,d] of [[-w,-l,w,-l],[w,-l,w,l],[w,l,-w,l],[-w,l,-w,-l]])m.quad(at(a,b,-.09),at(c,d,-.09),at(c,d,.06),at(a,b,.06),trim)
  if(!level)for(let i=-4;i<=4;i++)m.beam(at(-w,i*.6,.065),at(w,i*.6,.065),.03,.025,shade(roof,1.15))
}

/** The rack that carpets are beaten on, with its rails at the heights of an arm. */
function beater(p:LinePose,m:Batch,r:Rand){
  const ink=pick(r,[0x49634f,0x6d7375,0x53617a,0x7a4a38]),l=1.25
  for(const z of [-l,l]){
    pipe(m,p,[-.32,-.1,z],[-.32,1.95,z],.055,ink)
    pipe(m,p,[.32,-.1,z],[.32,1.35,z],.055,ink)
    pipe(m,p,[-.32,1.32,z],[.32,1.32,z],.045,ink)
  }
  for(const [x,y] of [[-.32,1.95],[-.32,1.32],[.32,1.35]])pipe(m,p,[x,y,-l-.03],[x,y,l+.03],.055,shade(ink,1.1))
  if(r()<.4){
    // Somebody left one to air.
    const rug=pick(r,[[0x8c3b36,0xc9b68e],[0x3f5876,0xb9b3a2],[0x5b6b46,0xd0c08a]] as const),z=(r()-.5)*1.2
    for(let i=0;i<8;i++)for(const [x,low] of [[-.355,1.02],[-.285,1.2]])m.axis(p,x,(1.98+low)/2+.01,z-.35+i*.1,.012,1.98-low,.1,rug[i%3?0:1])
  }
}
/** Two posts with arms and the lines between them. The washing hangs on them only while the weather is for it, see `washing`. */
function drier(p:LinePose,m:Batch,r:Rand,level:number){
  const ink=pick(r,[GALV,0x55695a,0x8a8f8d])
  for(const z of [-1.4,1.4]){
    pipe(m,p,[0,-.1,z],[0,1.85,z],.06,ink)
    pipe(m,p,[-.75,1.85,z],[.75,1.85,z],.045,ink)
    pipe(m,p,[-.45,1.85,z],[0,1.45,z],.03,ink)
    pipe(m,p,[.45,1.85,z],[0,1.45,z],.03,ink)
  }
  if(!level)for(const x of LINES)m.wire(xyz(p,x,1.87,-1.4),xyz(p,x,1.87,1.4),.004,0xc9cdc8)
}
const LINES=[-.7,-.35,.35,.7] as const
/** What hangs on the lines of a drier: sheets, towels and shirts, each a cloth with a fold. */
export function washing(p:LinePose,m:Batch,seed:number){
  // Not every house washes on the same day.
  if(seed%5===0)return
  const r=random(seed^0x3a7)
  for(const x of LINES){
    if(r()<.25)continue
    for(let z=-1.25+r()*.4;z<1;){
      const wide=pick(r,[.32,.4,.55,.9,1.1]),low=wide>.8?.85+.2*r():1.25-.2*r(),ink=pick(r,[0xe8e6df,0xdcd8cc,0xbcc7d4,0xd4a9a0,0x46566d,0x9fb09a,0xc9b06c,0xe9e9e6])
      if(z+wide>1.3)break
      const n=Math.max(2,Math.round(wide/.16))
      for(let i=0;i<n;i++){
        const at=(j:number,y:number)=>xyz(p,x+Math.sin(j*2.1+z*9)*.025*(1.87-y)/.6,y,z+wide*j/n)
        m.quad(at(i,1.875),at(i+1,1.875),at(i+1,low),at(i,low),shade(ink,.94+.1*r()))
      }
      z+=wide+.06+r()*.25
    }
  }
}

function sandpit(p:LinePose,m:Batch,r:Rand,level:number){
  const wood=pick(r,[0x8b7a5f,0x77736a,0x9b8157]),l=1.5
  for(const s of [-l,l]){
    m.axis(p,s,.08,0,.16,.34,2*l+.16,wood)
    m.axis(p,0,.08,s,2*l-.16,.34,.16,shade(wood,1.08))
  }
  // Sand that was dug over: low in the middle, heaped where a castle was.
  const n=level?2:8,hill=[(r()-.5)*1.4,(r()-.5)*1.4],at=(i:number,k:number)=>{
    const x=(i/n-.5)*2*(l-.07),z=(k/n-.5)*2*(l-.07),d=Math.hypot(x-hill[0],z-hill[1])
    return xyz(p,x,.11+.16*Math.exp(-d*d*9)+.03*Math.sin(x*5.1+1)*Math.cos(z*4.3),z)
  }
  for(let i=0;i<n;i++)for(let k=0;k<n;k++)m.quad(at(i,k),at(i,k+1),at(i+1,k+1),at(i+1,k),shade(0xb79f78,.93+.12*r()))
  if(level)return
  for(let i=0;i<2+r()*4;i++){
    const x=(r()-.5)*2.2,z=(r()-.5)*2.2,ink=pick(r,[0xb93a2e,0x2f63a0,0xd8a51f,0x3b8450,0xc7577f])
    if(r()<.5)m.post(xyz(p,x,.11,z),.07,.16,ink,.095,10)
    else{pipe(m,p,[x,.14,z],[x+.2*r(),.16,z+.24],.02,ink);m.axis(p,x,.14,z,.09,.02,.12,ink)}
  }
}
function swing(p:LinePose,m:Batch,r:Rand,level:number){
  const ink=pick(r,[0x8f3a2f,0x47657c,0xa47d3a,GALV]),l=1.75,h=2.15
  for(const z of [-l,l])for(const x of [-.85,.85])pipe(m,p,[x,-.1,z*1.03],[0,h,z],.085,ink)
  pipe(m,p,[0,h,-l-.08],[0,h,l+.08],.095,ink)
  for(const z of [-.8,.8]){
    const lean=(r()-.5)*.1
    for(const d of [-.21,.21])if(!level)m.wire(xyz(p,0,h,z+d),xyz(p,lean,.5,z+d),.007,0x9aa09f)
    m.axis(p,lean,.48,z,.2,.045,.46,0x26282a)
    // The hollow that feet have dug below.
    const [x,,at]=xyz(p,0,0,z),q={...p,x,z:at}
    ring(m,q,.012,0,.26,0x65523b,10)
    ring(m,q,.012,.26,.44,0x78654a,10,0,0)
    ring(m,q,.012,.44,.58,0x8b7a58,10,0,.014)
  }
}
function rocker(p:LinePose,m:Batch,r:Rand){
  const ink=pick(r,[0xb5402f,0x2f6a9c,0xcf9a22,0x4a8a4d])
  for(let i=0;i<20;i++){const a=i*.9,b=a+.9;pipe(m,p,[.09*Math.cos(a),.02+i*.02,.09*Math.sin(a)],[.09*Math.cos(b),.04+i*.02,.09*Math.sin(b)],.022,DARK)}
  const side=[[-.38,.62],[-.42,.86],[-.28,.92],[-.18,.72],[.2,.7],[.36,.82],[.34,.55],[.1,.44],[-.2,.44]] as const
  for(const x of [-.09,.09])for(let i=1;i+2<side.length;i+=2){
    const q=(j:number)=>xyz(p,x,side[j%side.length][1],side[j%side.length][0])
    m.quad(q(0),q(i),q(i+1),q(Math.min(i+2,side.length-1)),shade(ink,x>0?1.05:.9))
  }
  m.axis(p,0,.71,.02,.2,.035,.3,TIMBER)
  m.axis(p,0,.8,-.2,.42,.03,.03,DARK)
}
function trampoline(p:LinePose,m:Batch,r:Rand,level:number){
  const pad=pick(r,[0x40566e,0x4a6650,0x2b2f33]),R=1.65,n=level?10:20
  ring(m,p,.82,1.4,R,pad,n,0,.02)
  ring(m,p,.8,0,1.4,0x1b1d1f,n)
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.4,b=a+.55,at=(t:number,q:number,y:number):Point=>[q*Math.cos(t),y,q*Math.sin(t)]
    for(const t of [a,b])pipe(m,p,at(t,R-.06,0),at(t,R-.06,.8),.045,GALV)
    pipe(m,p,at(a,R-.06,.03),at(b,R-.06,.03),.045,GALV)
  }
  if(r()<.7)for(let i=0;i<6;i++){
    const at=(k:number,y:number):Point=>[(R+.05)*Math.cos(k*Math.PI/3),y,(R+.05)*Math.sin(k*Math.PI/3)]
    pipe(m,p,at(i,.3),at(i,2.55),.045,shade(pad,.8))
    pipe(m,p,at(i,2.5),at(i+1,2.46),.025,0x3a3f41)
    if(!level)for(let j=1;j<6;j++)m.wire(xyz(p,...at(i,.84+j*.28)),xyz(p,...at(i+1,.84+j*.28)),.003,0x32373a)
  }
}
function table(p:LinePose,m:Batch,r:Rand,level:number){
  const ink=pick(r,[0xd9d8d2,0x6f6250,0x9c7a52,0x4d5653])
  for(let i=0;i<(level?1:5);i++)m.axis(p,level?0:-.3+i*.15,.72,0,level?.76:.14,.03,1.3,shade(ink,.92+.14*r()))
  for(const [x,z] of [[-.3,-.55],[.3,-.55],[-.3,.55],[.3,.55]])m.axis(p,x,.35,z,.05,.72,.05,shade(ink,.85))
  if(level)return
  for(const [x,z,way] of [[-.62,-.32,-1],[-.62,.34,-1],[.62,-.3,1],[.62,.36,1]]){
    if(r()<.18)continue
    const u=x+way*r()*.12,v=z+(r()-.5)*.12
    for(let i=0;i<4;i++)m.axis(p,u-.17+i*.115,.43,v,.095,.025,.44,shade(ink,.9+.15*r()))
    for(let i=0;i<3;i++)m.axis(p,u+way*(.22+i*.025),.56+i*.13,v,.022,.09,.44,shade(ink,.9+.15*r()))
    for(const a of [-.18,.18])for(const b of [-.2,.2])m.axis(p,u+a,.21,v+b,.035,.44,.035,shade(ink,.82))
  }
  if(r()<.5){m.post(xyz(p,.05,.735,(r()-.5)*.7),.07,.12,0xa5603f,.09,10);m.post(xyz(p,.05,.83,0),.08,.1,0x4c6b35,.13,7)}
}
/** Birch split for the stove, stacked between two posts. No two logs are alike, and the top is as uneven as whoever carried it last left it. */
function woodpile(p:LinePose,m:Batch,r:Rand,level:number){
  const l=1.2,wood=[0xc3a578,0xb08f63,0xcdb48c,0x9a7d58,0xbb9c74] as const,bark=[0xd6d2c6,0xb9b4a8,0x5a4d42] as const
  const wave=r()*6,top=(z:number)=>.98+.09*Math.sin(z*2.3+wave)+.05*Math.sin(z*6.1+wave*2)
  // The dark between the logs.
  const n=level?1:8
  for(let i=0;i<n;i++){const z=-l+(i+.5)*2*l/n;m.axis(p,0,top(z)/2+.02,z,.34,top(z)-.1,2*l/n,0x33291f)}
  for(const z of [-l-.04,l+.04])for(const x of [-.13,.13])m.axis(p,x,.62,z,.07,1.36,.06,TIMBER)
  for(const x of [-.13,.13])m.axis(p,x,.05,0,.08,.08,2*l,shade(TIMBER,.8))
  if(level)for(const side of [-1,1])m.quad(xyz(p,.19*side,.1,-l*side),xyz(p,.19*side,.1,l*side),xyz(p,.19*side,.98,l*side),xyz(p,.19*side,.98,-l*side),wood[1])
  else for(const side of [-1,1])for(let y=.1,row=0;y<1.12;row++){
    const h=.085+.045*r()
    for(let z=-l+.01,i=row;z<l-.05;i++){
      // Wedges lie nose to tail, so that they hold each other. Here and there one is still whole.
      const w=Math.min(l-z,.085+.075*r()),out=side*(.185+.035*r()),tilt=(r()-.5)*.018,ink=shade(pick(r,wood),.82+.3*r()),lean=(i%2?1:-1)*w*(.18+.12*r())
      if(y+h*.7<top(z+w/2)){
        const at=(u:number,v:number)=>xyz(p,out,y+v*h+tilt*(u*2-1),side>0?z+w-u*w:z+u*w),low=Math.max(0,lean/w),high=Math.max(0,-lean/w)
        m.quad(at(low+.04,.03),at(.96-low,.03),at(.96-high,.95),at(high+.04,.95),ink)
        const edge=i%2?.95:.03,cut=i%2?high:low,skin=pick(r,bark)
        if(r()<.7)m.quad(at(cut+.03,edge-.07),at(.97-cut,edge-.07),at(.97-cut,edge+.05),at(cut+.03,edge+.05),skin)
      }
      z+=w
    }
    y+=h
  }
  if(!level)for(let z=-l+.06;z<l-.03;z+=.09+.03*r())m.axis(p,(r()-.5)*.03,top(z)-.035,z,.35+.05*r(),.06,.07,shade(pick(r,[...bark,...wood]),.75+.25*r()))
  // At the ends one sees the logs from the side.
  if(!level)for(const z of [-l,l])for(let y=.13;y<top(z)-.04;y+=.075+.03*r())m.axis(p,(r()-.5)*.03,y,z,.34+.05*r(),.066,.05,shade(pick(r,[...bark,...wood]),.7+.25*r()))
  if(r()<.5){
    // A tarpaulin sags between the logs and hangs over the edges.
    const ink=pick(r,[0x3e5548,0x46566a,0x5a5f5c]),at=(x:number,z:number)=>xyz(p,x*.3,top(z)+.045-(Math.abs(x)>1?.2+.06*Math.sin(z*7+x):.02*Math.cos(z*9)),z)
    const k=level?1:9
    for(let i=0;i<k;i++)for(const [c,d] of [[-1.02,-.9],[-.9,.9],[.9,1.02]])m.quad(at(c,-l+.1+i*(2*l-.3)/k),at(c,-l+.1+(i+1)*(2*l-.3)/k),at(d,-l+.1+(i+1)*(2*l-.3)/k),at(d,-l+.1+i*(2*l-.3)/k),shade(ink,.92+.16*r()))
  }else{
    const ink=pick(r,[0x5d6464,RUST,0x3c5145]),at=(x:number,z:number,d=0)=>xyz(p,x*.36,1.3+x*.05+d,z*(l+.12))
    m.quad(at(-1,-1,.02),at(-1,1,.02),at(1,1,.02),at(1,-1,.02),ink);m.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),shade(ink,.6))
  }
}
/** Either a closed bin with a lid and a hatch, or a pen of boards with gaps. */
function compost(p:LinePose,m:Batch,r:Rand,level:number){
  if(r()<.55){
    const ink=pick(r,[0x24382b,0x202322,0x2c3f2c]),at=(q:number,y:number,i:number)=>xyz(p,q*[1,1,-1,-1][i%4],y,q*[-1,1,1,-1][i%4])
    for(let i=0;i<4;i++)m.quad(at(.42,0,i),at(.42,0,i+1),at(.35,.84,i+1),at(.35,.84,i),shade(ink,1+.05*(i%2)))
    m.axis(p,0,.86,0,.8,.06,.8,shade(ink,1.2))
    m.axis(p,0,.91,0,.5,.05,.5,shade(ink,1.3))
    m.axis(p,0,.945,0,.05,.03,.2,shade(ink,.8))
    m.quad(xyz(p,.425,.06,-.2),xyz(p,.425,.06,.2),xyz(p,.405,.34,.2),xyz(p,.405,.34,-.2),shade(ink,1.35))
    return
  }
  const ink=pick(r,[0x77705f,0x8a7a60,0x5f5548])
  for(const x of [-.44,.44])for(const z of [-.44,.44])m.axis(p,x,.42,z,.07,.92,.07,shade(ink,.8))
  for(let k=0;k<(level?1:6);k++)for(const s of [-1,1]){
    const y=level?.42:.08+k*.14,h=level?.8:.095,f=()=>shade(ink,.85+.3*r())
    m.axis(p,.47*s,y,0,.022,h,.96,f());m.axis(p,0,y,.47*s,.9,h,.022,f())
  }
  // Leaves and cut grass, higher in the middle.
  const at=(i:number,q:number,y:number)=>xyz(p,q*Math.cos(i*Math.PI/4),y,q*Math.sin(i*Math.PI/4))
  for(let i=0;i<8;i++)m.quad(at(i,0,.74),at(i,0,.74),at(i+1,.48,.52),at(i,.48,.52),shade(pick(r,[0x5b4a2f,0x4d5a30,0x6d5733]),.8+.4*r()))
}
function flagpole(p:LinePose,m:Batch,r:Rand){
  const h=6.5+2*r()
  m.post(xyz(p,0,-.1),.055,h,0xe2e2dc,.03,8)
  m.post(xyz(p,0,h-.1),.055,.07,0xc9a640,.03,8)
  for(const x of [-.11,.11])m.axis(p,x,.4,0,.05,1,.12,0x70726f)
  m.wire(xyz(p,.06,1,.03),xyz(p,.04,h-.2,.02),.004,0xd2d2cc)
}
function greenhouse(p:LinePose,m:Batch,r:Rand){
  const l=1.25,w=.9,h=1.5,top=2.05,frame=pick(r,[0xc9cdca,0x47574b]),glass=0x9db0ad
  m.axis(p,0,.02,0,2*w+.1,.26,2*l+.1,0x8b8a84)
  for(const x of [-w,w])m.quad(xyz(p,x,.15,-l),xyz(p,x,.15,l),xyz(p,x,h,l),xyz(p,x,h,-l),glass)
  for(const z of [-l,l]){
    m.quad(xyz(p,-w,.15,z),xyz(p,w,.15,z),xyz(p,w,h,z),xyz(p,-w,h,z),glass)
    m.quad(xyz(p,-w,h,z),xyz(p,w,h,z),xyz(p,0,top,z),xyz(p,0,top,z),glass)
  }
  for(const x of [-w,w])m.quad(xyz(p,x,h,-l),xyz(p,x,h,l),xyz(p,0,top,l),xyz(p,0,top,-l),shade(glass,1.12))
  for(let i=0;i<=4;i++){
    const z=-l+i*l/2
    for(const x of [-w,w]){pipe(m,p,[x*1.01,.12,z],[x*1.01,h,z],.035,frame);pipe(m,p,[x*1.01,h,z],[0,top+.01,z],.035,frame)}
  }
  for(const [x,y] of [[-w,h],[w,h],[0,top],[-w,.85],[w,.85]])pipe(m,p,[x*1.01,y,-l],[x*1.01,y,l],.035,frame)
}
/** A small boat on trestles, below its cover for the winter or for years. */
function boat(p:LinePose,m:Batch,r:Rand,level:number){
  const ink=pick(r,[0x5a675f,0x56616c,0x858883,0xa9a89d]),hull=0xcfd0c8,n=level?5:12,L=2.35
  const cut=(t:number):Point[]=>{
    const u=t*2-1,wide=.86*Math.sqrt(Math.max(0,1-Math.max(0,u*1.02)**2.4))*(u<-.9?.94:1),z=u*L,keel=.42+Math.max(0,u)**3*.45,ridge=1.5-.22*Math.abs(u)
    return [[0,keel,z],[wide*.72,keel+.2,z],[wide,1.02+.12*Math.max(0,u),z],[0,ridge+.04*Math.sin(t*19),z],[-wide,1.02+.12*Math.max(0,u),z],[-wide*.72,keel+.2,z]]
  }
  for(let i=0;i<n;i++){
    const a=cut(i/n),b=cut((i+1)/n)
    for(let j=0;j<6;j++){const k=(j+1)%6;m.quad(xyz(p,...a[j]),xyz(p,...b[j]),xyz(p,...b[k]),xyz(p,...a[k]),j===2||j===3?shade(ink,.95+.1*r()):hull)}
  }
  const s=cut(0)
  m.quad(xyz(p,...s[0]),xyz(p,...s[1]),xyz(p,...s[2]),xyz(p,...s[3]),ink);m.quad(xyz(p,...s[3]),xyz(p,...s[4]),xyz(p,...s[5]),xyz(p,...s[0]),ink)
  for(const z of [-1.3,.9]){m.axis(p,0,.36,z,1.3,.09,.1,TIMBER);for(const x of [-.5,.5])for(const d of [-.2,.2])pipe(m,p,[x,.34,z],[x*1.15,-.05,z+d],.07,TIMBER)}
}
/** A post between two bays with the sockets that keep engines warm in winter. */
function post(p:LinePose,m:Batch,r:Rand){
  m.axis(p,0,.4,0,.07,.95,.07,GALV)
  m.axis(p,0,.98,0,.2,.34,.15,pick(r,[0x8f9693,0x5b6462,0xa3a49c]))
  m.axis(p,0,1.17,0,.24,.03,.19,0x4a504f)
  for(const x of [-.105,.105])m.axis(p,x,.94,0,.02,.12,.09,DARK)
  if(r()<.25)pipe(m,p,[.12,.9,0],[.3,.03,-.35],.018,0x1d1f20)
}
function barrow(p:LinePose,m:Batch,r:Rand){
  const ink=pick(r,[0x4a614f,0x84453a,0x7d8583]),at=(q:Point)=>xyz(p,...q)
  const low:readonly Point[]=[[-.2,.32,-.3],[.2,.32,-.3],[.2,.32,.2],[-.2,.32,.2]],high:readonly Point[]=[[-.32,.6,-.42],[.32,.6,-.42],[.32,.62,.42],[-.32,.62,.42]]
  m.quad(at(low[0]),at(low[1]),at(low[2]),at(low[3]),shade(ink,.7))
  for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(at(low[i]),at(low[j]),at(high[j]),at(high[i]),ink)}
  for(const x of [-.24,.24]){pipe(m,p,[x,.34,.5],[x,.52,-.85],.03,GALV);pipe(m,p,[x,.4,-.3],[x,.02,-.36],.03,GALV)}
  const wheel=(a:number):Point=>[0,.18+.18*Math.sin(a),.55+.18*Math.cos(a)]
  for(let i=0;i<10;i++)pipe(m,p,wheel(i*Math.PI/5),wheel((i+1)*Math.PI/5),.07,DARK)
}
function grill(p:LinePose,m:Batch){
  const y=.72
  for(let i=0;i<3;i++){const a=i*2.094;pipe(m,p,[.12*Math.cos(a),y-.12,.12*Math.sin(a)],[.3*Math.cos(a),0,.3*Math.sin(a)],.022,GALV)}
  m.post(xyz(p,0,y-.2),.1,.2,0x1f2122,.28,14)
  m.post(xyz(p,0,y),.285,.12,0x292b2c,.22,14)
  m.post(xyz(p,0,y+.12),.22,.08,0x292b2c,.05,14)
  m.axis(p,0,y+.23,0,.1,.03,.03,TIMBER)
}
/** An open steel box for what a builder throws away. */
function skip(p:LinePose,m:Batch,r:Rand){
  const ink=pick(r,[0x4a5b69,0x86683f,0x5d6a5d,0x704a40]),L=2,W=.9,H=1.15
  const low=[[-W,-L+.35],[W,-L+.35],[W,L-.35],[-W,L-.35]] as const,high=[[-W,-L],[W,-L],[W,L],[-W,L]] as const
  for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(xyz(p,low[i][0],.01,low[i][1]),xyz(p,low[j][0],.01,low[j][1]),xyz(p,high[j][0],H,high[j][1]),xyz(p,high[i][0],H,high[i][1]),ink)}
  m.quad(xyz(p,-W,.75,-L+.1),xyz(p,-W,.75,L-.1),xyz(p,W,.7,L-.1),xyz(p,W,.7,-L+.1),0x6d665a)
  for(const x of [-W,W])for(let i=-3;i<=3;i++)m.axis(p,x*1.03,.62,i*.45,.06,1,.07,shade(ink,.86))
  for(const x of [-W,W])pipe(m,p,[x,H,-L],[x,H,L],.08,ink)
  for(const z of [-L,L])pipe(m,p,[-W,H,z],[W,H,z],.08,ink)
  for(let i=0;i<9;i++){
    const x=(r()-.5)*1.1,z=(r()-.5)*2.8,a=r()*3,l=.3+r()*.6
    pipe(m,p,[x,.8+r()*.2,z],[x+Math.cos(a)*l*.4,.85+r()*.5,z+Math.sin(a)*l],.05+.14*r(),pick(r,[0x9d8c6f,0xb8b4a8,0x7a4c3c,0x6f7472]))
  }
}
function pallets(p:LinePose,m:Batch,r:Rand){
  for(let k=0,n=1+Math.floor(r()*r()*9);k<n;k++){
    const y=k*.145,d=(r()-.5)*.06,ink=shade(0x9a8a70,.8+.3*r())
    for(const x of [-.35,0,.35])m.axis(p,x+d,y+.055,0,.1,.09,1.2,shade(ink,.8))
    for(let i=0;i<5;i++)m.axis(p,d,y+.115,-.54+i*.27,.8,.022,.12,shade(ink,.92+.16*r()))
  }
}
function vent(p:LinePose,m:Batch,r:Rand){
  const h=.7+.5*r(),ink=pick(r,[GALV,0x4f5a55,0x838885])
  m.post(xyz(p,0,-.1),.1,h+.1,ink,.1,12)
  m.post(xyz(p,0,h),.19,.07,shade(ink,.9),.19,12)
  m.post(xyz(p,0,h+.07),.19,.07,ink,.02,12)
}
/** Two metres of a fence. All of one plot are alike, so `r` belongs to the plot. */
function fence(p:LinePose,m:Batch,r:Rand,level:number,high:number){
  const type=r(),ink=pick(r,[0xcfccc1,0x683b32,0x5c4a3a,0x7d7c74,0xa98b52]),l=.78
  if(type<.3){
    for(const z of [-l,l])pipe(m,p,[0,-.1,z],[0,high,z],.045,0x46584c)
    for(const y of [.06,high-.02])pipe(m,p,[0,y,-l],[0,y,l],.02,0x46584c)
    if(!level)for(let i=0;i<30;i++)m.wire(xyz(p,0,.05,-l+i*.052),xyz(p,0,high,-l+i*.052),.003,0x50625a)
    return
  }
  m.axis(p,-.03,high*.45,-l,.09,high*1.05,.09,shade(ink,.85))
  for(const y of [.25,high-.2])m.axis(p,-.02,y,0,.04,.08,1.56,shade(ink,.9))
  const step=type<.7?.13:.19,n=level?0:Math.round(1.56/step)
  if(!n)m.axis(p,.015,high/2+.04,0,.02,high-.08,1.4,shade(ink,.93))
  for(let i=0;i<n;i++)m.axis(p,.015,high/2+.04+(type<.7?(i%2)*.03:0),-l+(i+.5)*step,.022,high-.08,step*(type<.7?.6:.88),shade(ink,.88+.2*r()))
}

/** The letterboxes of a few neighbours on one board, each bought by somebody else. */
function mail(p:LinePose,m:Batch,r:Rand){
  const n=1+Math.floor(r()*3),l=n*.17
  for(const z of n>1?[-l*.7,l*.7]:[0])m.axis(p,-.06,.5,z,.07,1.2,.07,TIMBER)
  m.axis(p,-.02,1.02,0,.03,.12,2*l,shade(TIMBER,1.1))
  for(let i=0;i<n;i++){
    const z=(i-(n-1)/2)*.34,ink=pick(r,[0x3f5e46,0x4a5568,0x8a3a2e,0x2d3032,0xb9b6aa,0xc9a24a]),h=.34+.06*r()
    m.axis(p,.12,1.06+h/2,z,.26,h,.28,ink)
    m.quad(xyz(p,-.03,1.1+h,z-.155),xyz(p,-.03,1.1+h,z+.155),xyz(p,.28,1.04+h,z+.155),xyz(p,.28,1.04+h,z-.155),shade(ink,1.2))
    m.axis(p,.254,1.06+h*.72,z,.008,.025,.2,DARK)
    m.axis(p,.254,1.06+h*.35,z,.008,.06,.13,0xd9d6ca)
  }
}
/** The bin of one house, by the gate for the lorry. */
function can(p:LinePose,m:Batch,r:Rand){
  const ink=pick(r,[0x35403b,0x2f4a3a,0x3c3f42]),lid=pick(r,[0x2b3331,0x2f5d3a,0x5a4028,0x2c4b77])
  const at=(w:number,d:number,y:number,i:number)=>xyz(p,w*[1,1,-1,-1][i%4],y,d*[-1,1,1,-1][i%4])
  for(let i=0;i<4;i++)m.quad(at(.22,.2,.09,i),at(.22,.2,.09,i+1),at(.29,.28,.94,i+1),at(.29,.28,.94,i),ink)
  m.axis(p,0,.97,0,.66,.06,.6,lid)
  m.axis(p,-.33,.92,0,.04,.04,.46,ink)
  for(const z of [-.24,.24])m.axis(p,-.22,.09,z,.18,.18,.05,DARK)
}

const shapes:Partial<Record<Thing,Shape>>={shed,beater,drier,sandpit,swing,rocker,trampoline,table,woodpile,compost,flagpole,greenhouse,boat,post,barrow,grill,skip,pallets,vent,fence,mail,can}
/** Everything about one thing follows from its `seed`. A hedge has no shape here, it grows with the other shrubs. */
export function drawThing(kind:Thing,p:LinePose,m:Batch,seed:number,level:number,size:number){
  if(!level||FAR.has(kind))shapes[kind]?.(p,m,random(Math.imul(seed^seed>>>15,0x2c1b3c6d)),level,size)
}

/** Leaves that the wind has blown against the foot of a fence or a hedge. */
export function drift(p:LinePose,m:Batch,seed:number,lie:(p:LinePose,x:number,z:number,rise:number)=>Point){
  const r=random(Math.imul(seed^seed>>>14,0x2545f491)),side=r()<.5?-1:1
  for(let i=0,n=18+r()*26;i<n;i++){
    const z=(r()-.5)*1.6,x=side*(.08+.5*r()**2.2),a=r()*6.28,l=.035+.03*r(),w=l*.62,c=Math.cos(a),s=Math.sin(a),up=.012+.05*r()*(1-Math.abs(x)*1.6),lean=(r()-.5)*.04
    const at=(u:number,v:number,h:number)=>lie(p,x+u*c-v*s,z+u*s+v*c,Math.max(.008,up+h))
    m.quad(at(-l,0,-lean),at(0,-w,0),at(l,0,lean),at(0,w,0),shade(pick(r,[0xb98a34,0x9c6a2c,0x7d4f2a,0xc2a04a,0x8a3f26]),.8+.35*r()))
  }
}

/** What stands by the wall of a small house: a kick sled, skis and a shovel in winter, pots and boots in summer. The wall is behind -x. */
export function porch(p:LinePose,m:Batch,seed:number,winter:boolean){
  const r=random(Math.imul(seed^seed>>>13,0x5bd1e995))
  if(winter){
    if(r()<.7){
      const ink=pick(r,[0x8c3a30,0x3d5a78,0x3f6a4b])
      for(const x of [-.17,.17]){
        // One runner bends up in front and stands far out behind.
        const run:Point[]=[[x,.24,-.98],[x,.09,-.86],[x,.03,-.68],[x,.03,.95]]
        for(let i=0;i<3;i++)pipe(m,p,run[i],run[i+1],.018,GALV)
        pipe(m,p,[x,.03,-.4],[x,.42,-.33],.024,ink);pipe(m,p,[x,.03,-.02],[x,.88,.12],.024,ink)
      }
      for(let i=0;i<4;i++)m.axis(p,-.13+i*.087,.42,-.18,.07,.018,.36,0xa98a5c)
      pipe(m,p,[-.25,.88,.12],[.25,.88,.12],.028,DARK)
    }
    if(r()<.6)for(let i=0,n=2+2*Math.floor(r()*2.4);i<n;i++){
      const z=.95+i*.085,high=1.55+.3*(Math.floor(i/2)%2),ink=pick(r,[0x9a3c32,0x35557b,0xc9c6b8,0x2f3436])
      pipe(m,p,[-.05,.04,z],[-.36,high,z+.03],.045,ink)
      if(i%2)pipe(m,p,[.02,.03,z+.05],[-.34,1.25,z+.06],.014,GALV)
    }
    if(r()<.7){
      const z=-1.25,ink=pick(r,[0x3a3f41,0x8a3a2c,0x3f5e7a])
      m.quad(xyz(p,.08,.02,z-.24),xyz(p,.08,.02,z+.24),xyz(p,-.06,.42,z+.24),xyz(p,-.06,.42,z-.24),ink)
      pipe(m,p,[-.03,.33,z],[-.36,1.4,z],.03,0xa08660)
    }
    return
  }
  for(let i=0,n=1+Math.floor(r()*3);i<n;i++){
    const z=-.9+i*.55+r()*.2,x=-.1+.2*r(),q=.13+.07*r(),h=.2+.12*r(),bloom=pick(r,[0xc4546e,0xd8a832,0xe8e4dc,0x8a5fa8,0xb8402f])
    m.post(xyz(p,x,0,z),q*.75,h,pick(r,[0x9b5a3d,0x54585a,0xc4bfb2]),q,10)
    for(let k=0;k<30;k++){
      const a=r()*6.28,d=q*1.25*Math.sqrt(r()),y=h+.05+r()*.22,w=.018+.018*r(),ink=k%3?shade(0x4b6a34,.8+.5*r()):bloom
      const at=(b:number,c:number)=>xyz(p,x+Math.cos(a)*d+w*b,y+w*c*.7,z+Math.sin(a)*d+w*(b-c)*.6)
      m.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),ink)
    }
  }
  if(r()<.35)for(const z of [.9,1.04]){m.axis(p,0,.05,z,.27,.08,.095,0x35513c);m.axis(p,-.08,.2,z,.11,.26,.1,0x35513c)}
}
