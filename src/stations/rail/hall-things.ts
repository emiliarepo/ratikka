import {dice,type Fit} from './hall-kit.js'
import {flowerBuckets,near,plant} from './hall-furniture.js'
import type {Setting} from '../../town/landmarks/asema/dining-plan.js'
import {glowing} from './station-batch.js'

/** What people bring, use and leave in the halls and restaurants of Helsinki Central. Each thing is drawn round its own middle with its front to `z`. Phones have none of it. */
const oak=0xa5743f,oakDark=0x7d5129,walnut=0x55331d,steel=0xa7abac,iron=0x26282a,brass=0xb9904e,white=0xece9e2,linen=0xe9e2d2
type At=readonly [x:number,z:number]

/** The place of one guest: a plate at the edge of the table on the side of `dx`, `dz`, with what belongs beside it. */
function cover(f:Fit,y:number,[x,z]:At,[dx,dz]:At,setting:Setting,d:ReturnType<typeof dice>){
  const q=(out:number,side:number):At=>[x+dx*out-dz*side,z+dz*out+dx*side]
  const post=(p:At,h:number,r:number,t:number,ink:number,top=r,n=10)=>f.soft.post(p[0],y+h,p[1],r,t,ink,top,n)
  const fork=(side:number,ink=steel)=>{const a=q(.08,side),b=q(-.09,side);f.soft.beam([a[0],y+.004,a[1]],[b[0],y+.004,b[1]],.012,.004,ink)}
  const glass=(p:At,drink?:number)=>{
    post(p,0,.028,.004,0x8f9c9b);post(p,.004,.004,.07,0x8f9c9b,.004,5);post(p,.074,.017,.075,0x9aa7a6,.033)
    if(drink!==undefined)post(p,.078,.018,.035,drink,.027)
  }
  if(setting==='laid'||setting==='reserved'){
    post([x,z],0,.085,.012,white,.115,14);fork(-.15);fork(.15);fork(.175)
    f.soft.beam([x-dz*.045,y+.016,z+dx*.045],[x+dz*.045,y+.05,z-dx*.045],.07,.012,d.pick([0xe9e2d2,0x7a2e32,0x2f4a44]))
    glass(q(-.17,.11))
  }else if(setting==='coffee'){
    post([x,z],0,.07,.01,white,.08);post([x,z],.01,.028,.06,white,.04);post([x,z],.062,.036,.002,0x3a2415,.004,8)
    if(d.next()<.7){const p=q(-.02,.2);post(p,0,.075,.01,white,.095,12);f.soft.box(p[0],y+.01,p[1],.09,.045,.06,near(d.pick([0xb9793a,0x6b3a20,0xe3c27a,0xd98f6a]),d));fork(.3)}
  }else{
    const clean=setting==='left'
    post([x,z],0,.09,.012,white,.125,14)
    for(let i=0;i<(clean?3:6);i++){
      const a=d.next()*7,r=.02+.05*d.next()
      f.soft.post(x+r*Math.cos(a),y+.012,z+r*Math.sin(a),clean?.01:.026,clean?.006:.022,near(d.pick([0xc98a45,0x6f8f4a,0xd9c07a,0x9c4a32,0xe0d2b0]),d,.14),clean?.004:.014,6)
    }
    const a=q(.03,.05),b=q(-.1,-.07),e=q(.04,-.02),g=q(-.12,-.02)
    f.soft.beam([a[0],y+.02,a[1]],[b[0],y+.02,b[1]],.012,.004,steel);f.soft.beam([e[0],y+.022,e[1]],[g[0],y+.022,g[1]],.014,.004,steel)
    glass(q(-.17,.12),clean?undefined:d.pick([0x7b2430,0xd9b65a,0xe8e2cf]))
    const n=q(.02,.2);f.soft.beam([n[0]-.04,y+.012,n[1]-.02],[n[0]+.04,y+.03,n[1]+.03],.08,.02,linen)
  }
}
/** Everything on one table. `seats` are the ways to its places, in metres from its middle, and `f` looks south whatever way the table stands. */
export function laidTable(f:Fit,seats:readonly At[],setting:Setting,long:boolean,lamp:boolean,seed:number){
  const d=dice(seed),y=.732
  for(const [x,z] of seats){
    const far=Math.hypot(x,z)||1,dx=long?0:x/far,dz=long?Math.sign(z):z/far
    // A few places of a table stay as the waiter laid them.
    cover(f,y,long?[x,dz*.22]:[dx*.22,dz*.22],[dx,dz],d.next()<.14&&setting!=='left'?'laid':setting,d)
  }
  if(setting==='reserved'){for(const s of [-1,1])f.soft.beam([0,y,s*.035],[0,y+.1,s*.006],.13,.006,0xf4efe2);for(const s of [-1,1])f.soft.beam([0,y+.045,s*.026],[0,y+.06,s*.021],.1,.004,0x8c2f2a)}
  else if(setting==='left'){f.soft.post(.06,y,.02,.03,.11,0x8f9c9c,.036,10);f.soft.beam([-.1,y+.01,.05],[-.02,y+.014,-.03],.07,.004,0xf6f4ec);f.soft.post(-.04,y+.012,.01,.011,.003,brass,.011,8)}
  else if(!lamp){f.soft.post(0,y,0,.035,.13,0x8a9a9c,.03,12);f.soft.post(.1,y,-.03,.014,.06,white,.012,8);f.soft.post(.13,y,-.03,.014,.06,0x3a3835,.012,8)}
}
/** A table for four on two feet. */
export function longTable(f:Fit,kind:'marble'|'oak'){
  const top=kind==='marble'?0x948c80:oak
  f.whole(()=>{
    for(const s of [-1,1]){f.hard.post(s*.42,0,0,.2,.025,iron,.17,12);f.hard.post(s*.42,.025,0,.03,.68,iron,.028,8)}
    f.hard.box(0,.695,0,1.34,.035,.74,top);f.soft.box(0,.67,0,1.26,.025,.66,kind==='marble'?brass:oakDark)
  })
}
/** A stand with the page of the day, by the door of a restaurant. */
export function menuStand(f:Fit){
  f.whole(()=>{f.hard.post(0,0,0,.19,.03,iron,.16,14);f.hard.post(0,.03,0,.018,1.12,brass,.018,8)})
  f.soft.beam([0,1.1,.13],[0,1.5,-.05],.36,.025,walnut);f.soft.beam([0,1.125,.136],[0,1.475,-.02],.3,.012,0xf3ecd9)
  for(let i=0;i<8;i++){const t=.16+i*.085,w=i%4===0?.14:.22;f.soft.beam([0,1.125+.35*t,.145-.156*t],[0,1.133+.35*t,.142-.156*t],w,.003,i%4===0?0x8c2f2a:0x55524c)}
}
/** The station where guests take trays, cutlery, napkins and water. */
export function trayStation(f:Fit,ink:number,seed:number){
  const d=dice(seed)
  f.whole(()=>{f.hard.box(0,0,0,1.3,.08,.5,iron);f.hard.box(0,.08,0,1.34,.8,.54,ink);f.hard.box(0,.88,0,1.4,.035,.6,0x3a2c22)})
  for(const x of [-.34,.34])f.soft.box(x,.14,.272,.6,.68,.012,near(ink,d,.12))
  for(let i=0;i<11;i++)f.soft.box(-.42+d.between(-.006,.006),.915+i*.013,0,.44,.01,.32,i%3?0x6a4a30:0x7d5a3c)
  for(let i=0;i<4;i++){const x=-.08+i*.11;f.soft.box(x,.915,.1,.095,.13,.12,0x8d9193);for(let k=0;k<6;k++)f.soft.beam([x+d.between(-.03,.03),.95,.1+d.between(-.03,.03)],[x+d.between(-.04,.04),1.1+.03*d.next(),.1+d.between(-.04,.04)],.012,.005,steel)}
  f.soft.box(.06,.915,-.13,.16,.09,.16,white);f.soft.post(.5,.915,-.08,.1,.3,0xbfd0d2,.085,14);f.soft.post(.5,1.215,-.08,.03,.03,steel,.03,8)
  for(let i=0;i<6;i++)f.soft.post(.36+(i%3)*.075,.915,.1+(i>2?.08:0),.027,.1,0xcfdcdc,.033,8)
}
/** A cart on wheels for what guests have left. */
export function busCart(f:Fit,seed:number){
  const d=dice(seed)
  f.whole(()=>{
    for(const x of [-.4,.4])for(const z of [-.22,.22])f.hard.box(x,.08,z,.025,.92,.025,steel)
    for(const y of [.16,.52,.88]){f.hard.box(0,y,0,.84,.02,.48,0xb9bdbe);for(const z of [-.235,.235])f.soft.box(0,y+.02,z,.84,.03,.008,steel)}
    for(const x of [-.4,.4])for(const z of [-.22,.22])f.soft.post(x,.01,z,.035,.07,iron,.035,8)
  })
  f.soft.box(-.2,.9,0,.36,.14,.4,0x4a5157)
  for(let i=0;i<8;i++)f.soft.post(.22+d.between(-.008,.008),.9+i*.014,-.05,.1,.011,white,.12,12)
  for(let i=0;i<5;i++)f.soft.post(.05+(i%3)*.09,.54,-.1+(i>2?.13:0),.028,.07,white,.04,8)
  for(let i=0;i<5;i++)f.soft.post(-.2+d.between(-.01,.01),.54+i*.014,.02,.1,.011,white,.12,12)
  f.soft.box(.1,.18,0,.5,.18,.38,0x3f4a3a);f.soft.beam([.3,.93,.2],[.3,.7,.245],.2,.01,0xd8e0df)
}
/** Chairs for small children, one in the other, and one beside them. */
export function highChairs(f:Fit,many:number){
  const one=(x:number,y:number,z:number,ink:number)=>{
    for(const a of [-1,1])for(const b of [-1,1])f.soft.beam([x+a*.23,y,z+b*.22],[x+a*.17,y+.72,z+b*.15],.03,.03,ink)
    f.soft.box(x,y+.5,z,.35,.025,.32,ink);for(const b of [-1,1])f.soft.box(x+b*.17,y+.71,z,.03,.03,.34,ink)
    f.soft.box(x,y+.71,z-.16,.36,.05,.03,ink);f.soft.box(x,y+.71,z+.16,.36,.04,.03,ink)
    f.soft.box(x,y+.22,z+.2,.38,.03,.03,ink);f.soft.box(x,y+.56,z+.15,.03,.15,.02,0x3a2a20)
  }
  for(let i=0;i<many;i++)one(-.28,i*.17,0,i%2?0xb98a50:oak)
  one(.3,0,.04,0xb98a50)
  f.whole(()=>{f.hard.box(-.28,.03,0,.3,.02,.26,oak);f.hard.box(.3,.03,.04,.3,.02,.26,oak)})
}
/** A bag that lies or stands on the floor or on a bench. */
export function rucksack(f:Fit,x:number,y:number,z:number,ink:number){
  f.soft.post(x,y,z,.15,.32,ink,.13,8);f.soft.post(x,y+.32,z,.13,.09,near(ink,dice(3),.16),.05,8);f.soft.post(x,y+.04,z+.1,.09,.16,near(ink,dice(5),.2),.08,8)
  for(const s of [-1,1])f.soft.beam([x+s*.07,y+.34,z-.13],[x+s*.08,y+.06,z-.16],.04,.014,iron)
}
/** A kiosk with eight sides that sells flowers: a counter, a roof on slim posts, and buckets all round. */
export function florist(f:Fit,seed:number){
  const d=dice(seed),green=0x2f4f3d,side=(i:number)=>i*Math.PI/4+Math.PI/8,r=1.02
  const corner=(i:number,out:number,y:number):readonly [number,number,number]=>[out*Math.sin(side(i)),y,out*Math.cos(side(i))]
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4+Math.PI/4,x=Math.sin(a),z=Math.cos(a),mid=r*Math.cos(Math.PI/8),back=i===3
    const c=corner(i,r,0),e=corner(i+1,r,0)
    f.hard.beam([c[0],.045,c[2]],[e[0],.045,e[2]],.1,.09,iron)
    if(!back){
      f.hard.beam([c[0],.48,c[2]],[e[0],.48,e[2]],.05,.8,green)
      f.soft.beam([c[0]*1.03,.5,c[2]*1.03],[e[0]*1.03,.5,e[2]*1.03],.012,.5,near(green,d,.25))
      f.hard.beam([c[0]*1.02,.9,c[2]*1.02],[e[0]*1.02,.9,e[2]*1.02],.3,.04,oak)
    }
    f.hard.beam(c,corner(i,r,2.5),.05,.05,brass)
    // The roof: a deep edge with a lamp behind it, and eight low slopes.
    const g=corner(i,1.3,2.52),h=corner(i+1,1.3,2.52),t=corner(i,.16,3.02),u=corner(i+1,.16,3.02)
    f.soft.beam(g,h,.05,.26,green);f.soft.beam([g[0],2.66,g[2]],[h[0],2.66,h[2]],.07,.03,brass)
    for(let k=0;k<4;k++){const p=(n:number,a:typeof g,b:typeof t)=>[a[0]+(b[0]-a[0])*n,a[1]+.14+(b[1]-a[1])*n,a[2]+(b[2]-a[2])*n] as const,n=(k+.5)/4;f.soft.beam(p(n,g,t),p(n,h,u),.33,.025,near(0x38604a,d,.05))}
    f.glow.beam(corner(i,1.18,2.5),corner(i+1,1.18,2.5),.05,.02,glowing)
    // Bouquets in paper on the counter, or a vase.
    if(!back)for(const k of [-.2,.16]){
      const p=[x*mid+z*k,z*mid-x*k] as const,paper=d.pick([0xd9c7a2,0xf0ece2,0xb9c9b0])
      f.soft.post(p[0],.92,p[1],.03,.24,paper,.09,8)
      const bloom=d.pick([0xd9466b,0xf0c545,0xf3eee4,0x9b5bb0,0xe8763a,0xc62d3a])
      for(let j=0;j<9;j++){const b=j*2.4,q=.085*Math.sqrt(j/9);f.soft.post(p[0]+q*Math.cos(b),1.15+.05*d.next(),p[1]+q*Math.sin(b),.016,.035,j%4===3?0x4f7d3c:near(bloom,d,.14),.034,6)}
    }
  }
  f.soft.post(0,3.14,0,.16,.14,brass,.03,8)
  f.soft.beam([0,2.86,1.33],[0,2.62,1.34],1.1,.02,0xf2ead6)
}
/** The steps of buckets before the kiosk, on three of its sides. */
export function floristBuckets(at:(yaw:number,out:number)=>Fit,seed:number){
  for(const [i,a] of [-Math.PI/2,Math.PI,Math.PI*.75,-Math.PI*.75].entries())flowerBuckets(at(a,1.34),.86,seed+i)
}
/** A clock with four faces on a post, where people meet. */
export function stationClock(f:Fit){
  const green=0x23342f
  f.whole(()=>{f.hard.box(0,0,0,.46,.1,.46,0x3b3e3f);f.hard.post(0,.1,0,.17,.5,green,.1,14);f.hard.post(0,.6,0,.065,2.5,green,.05,12)})
  for(const y of [.6,1.7,3.02])f.soft.post(0,y,0,.1,.06,brass,.1,14)
  f.soft.box(0,3.1,0,.74,.74,.74,green);f.soft.box(0,3.84,0,.84,.06,.84,brass);f.soft.box(0,3.06,0,.84,.05,.84,brass);f.soft.post(0,3.9,0,.3,.2,green,.04,8)
}
/** Ticket machines in a row that stand back to back with a wall of their own. */
export function ticketIsland(f:Fit,machine:(f:Fit,x:number)=>void){
  f.hard.box(0,0,-.2,3.5,2.1,.1,0x1f3a33);f.soft.box(0,2.1,-.06,3.56,.34,.4,0x14305c);f.glow.box(0,2.24,.145,3.2,.05,.012,glowing);f.soft.box(0,2.08,-.06,3.6,.03,.44,steel)
  for(const x of [-1.2,-.4,.4,1.2])machine(f,x)
}
/** Carts for luggage, pushed into each other. */
export function luggageCarts(f:Fit,many:number){
  f.whole(()=>{
    for(let i=0;i<many;i++){
      const x=-1.05+i*.36
      for(const z of [-.24,.24]){f.hard.beam([x-.3,.16,z*.8],[x+.45,.2,z],.03,.03,steel);f.hard.beam([x+.42,.18,z],[x+.52,.98,z],.03,.03,steel);f.soft.post(x+.42,0,z,.06,.1,iron,.06,8)}
      f.soft.post(x-.27,0,0,.05,.1,iron,.05,8)
      for(let k=0;k<4;k++)f.soft.beam([x-.24+k*.18,.19,-.22],[x-.24+k*.18,.19,.22],.02,.015,steel)
      f.hard.beam([x+.52,.98,-.26],[x+.52,.98,.26],.045,.045,0xc8402c)
      for(const y of [.45,.7])f.soft.beam([x+.455+.1*(y-.18)/.8,y,-.24],[x+.455+.1*(y-.18)/.8,y,.24],.014,.014,steel)
      f.soft.box(x+.5,.74,0,.02,.18,.34,0x14305c)
    }
  })
}
/** A round bench with a tree in its middle. */
export function ringBench(f:Fit,seed:number){
  const d=dice(seed),n=24
  f.whole(()=>{
    f.hard.post(0,0,0,.58,.62,0x3a3835,.64,24);f.soft.post(0,.6,0,.6,.01,0x2c2119,.02,16)
    f.hard.post(0,.05,0,.95,.32,oakDark,.95,24)
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=a+2*Math.PI/n-.02
      for(const r of [.75,.89,1.03])f.hard.beam([r*Math.sin(a),.41,r*Math.cos(a)],[r*Math.sin(b),.41,r*Math.cos(b)],.125,.05,near(oak,d))
    }
  })
  plant(f,2.9,seed+1);plant(f,2.3,seed+2)
}
/** A pram that somebody has parked beside a bench. */
export function pram(f:Fit,ink:number){
  f.whole(()=>{
    for(const x of [-.25,.25])for(const z of [-.32,.3]){f.soft.beam([x-.02,.13,z],[x+.02,.13,z],.24,.24,iron);f.soft.beam([x,.16,z],[x*.8,.55,-z*.5],.025,.025,steel)}
    f.hard.box(0,.5,.02,.4,.24,.78,ink);f.soft.post(0,.72,.2,.2,.24,near(ink,dice(9),.12),.1,10)
    f.soft.box(0,.74,-.16,.38,.05,.4,0xe3dccb);for(const x of [-.18,.18])f.soft.beam([x,.6,-.34],[x,1.02,-.62],.025,.025,steel)
    f.hard.beam([-.2,1.02,-.62],[.2,1.02,-.62],.035,.035,iron);f.soft.box(0,.24,0,.36,.14,.5,0x3a3d40)
  })
}
/** A shelf to stand at, with sockets for the phones of travellers. */
export function chargingShelf(f:Fit,length:number){
  f.hard.box(0,1.02,.02,length,.045,.34,oak);f.hard.box(0,0,-.1,length,.1,.08,iron);f.soft.box(0,1.1,-.13,length,.34,.03,walnut)
  for(let i=0;i<4;i++){
    const x=-length/2+length*(i+.5)/4
    f.hard.box(x,.1,.02,.04,.92,.26,iron)
    for(const s of [-.1,.1]){f.soft.box(x+s,1.2,-.112,.085,.085,.012,white);f.soft.box(x+s,1.225,-.104,.04,.035,.006,iron)}
    f.glow.box(x,1.335,-.112,.05,.012,.01,0x6fd08a)
  }
  f.soft.beam([-.35,1.2,-.1],[-.3,1.07,.08],.012,.012,white);f.soft.box(-.3,1.066,.1,.075,.01,.15,0x16181a)
}
