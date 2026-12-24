import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {noise} from '../metro/finnoo/rock.js'
import type {Walk} from './airport-halls.js'
import type {Run} from './airport-plan.js'
import type {RingKit} from './ring-kit.js'
import type {Print} from './lentoasema-print.js'
import {toned} from './lentoasema-finish.js'
import {glowing,type StationBatch} from './station-batch.js'

// Photographs of 2015–2026: blue concrete wells under glass, a steel gate before the escalators, grey cast
// concrete halls, a passage beside bare rock to Tietotie and one between metal screens to the terminal.
/** The stained concrete of Aviapolis. */
export const RED=0xb4553c
const steel=0x55595a,dark=0x24282b,sea=0x3f8f98,white=0xf4f1e8
/** The stained concrete beside the long escalators. */
const slate=0x7fa9b8
/** Light on walls and ceilings of the ways out, so that a paint of 1 means what it shows. */
const WALL=1.9,CEILING=3
export type Look='cast'|'rock'|'pierced'|'red'

/** The stain of the concrete beside the escalators: two shades of blue at the airport, two of red at Aviapolis. */
export const STAIN={blue:[sea,0x3a8090],red:[RED,0xa04a35]} as const
/** Glass, stained concrete and the gate around the escalators at a platform. The signs of the gate are `gateSigns`. */
export function well(m:StationBatch,panes:Batch,kit:RingKit,p:Run,width:number,[tone,other]:readonly [number,number],lanes=2){
  // At Aviapolis the concrete stands level, up to the head of a person at the top of the steps.
  const level=lanes===3,slope=p.rise/p.length,r=width+.12,CLEAR=8.1,n=Math.round(p.length/1.4)
  const head=(s:number)=>level?p.rise+1.8:4.7+(p.rise+1.1-4.7)*s/p.length,top=(s:number)=>level?11.32:Math.max(CLEAR,s*slope+3.68)
  for(const side of [-1,1]){
    for(let k=0;k<n;k++){
      const a=k*p.length/n,b=(k+1)*p.length/n,q=side*r
      // The stain in the concrete runs from green at the foot to blue at the top.
      const shade=(s:number,h:number)=>level?1.75+.75*noise(s*.5+side*9,h*.45)-.075*Math.abs(h-5):1.5+.5*noise(s*.7+side*9,h*.9)-.05*h
      kit.cast.sheet([xyz(p,q,0,a),xyz(p,q,0,b),xyz(p,q,head(b),b),xyz(p,q,head(a),a)],[[a,0],[b,0],[b,head(b)],[a,head(a)]],
        k%3||level?tone:other,[shade(a,0),shade(b,0),shade(b,head(b)),shade(a,head(a))])
      m.beam(xyz(p,q,head(a),a),xyz(p,q,head(b),b),.2,.09,dark)
      panes.quad(xyz(p,q,head(a),a),xyz(p,q,head(b),b),xyz(p,q,top(b),b),xyz(p,q,top(a),a),0x9db3b0)
      m.beam(xyz(p,q,head(a),a),xyz(p,q,top(a),a),.1,.1,dark)
      for(const u of [.45,.97])m.beam(xyz(p,q,head(a)+(top(a)-head(a))*u,a),xyz(p,q,head(b)+(top(b)-head(b))*u,b),.08,.08,dark)
    }
    kit.cast.sheet([xyz(p,side*r,0,p.length),xyz(p,side*r,0,p.length+.3),xyz(p,side*r,p.rise,p.length+.3),xyz(p,side*r,p.rise,p.length)],[[0,0],[.3,0],[.3,p.rise],[0,p.rise]],tone,[1.5,1.5,1.2,1.2])
  }
  kit.cast.sheet([xyz(p,-r,0,p.length+.3),xyz(p,r,0,p.length+.3),xyz(p,r,p.rise-.3,p.length+.3),xyz(p,-r,p.rise-.3,p.length+.3)],[[0,0],[2*r,0],[2*r,p.rise],[0,p.rise]],tone,[1.6,1.6,1.2,1.2])
  // Where the steps come near the ceiling of the hall, a white one of their own follows them.
  const near=(CLEAR-3.68)/slope
  if(level)for(let s=3;s<p.length;s+=4)m.lamp(xyz(p,0,s*slope+3.4,s),11,46)
  else{
    m.quad(xyz(p,-r,CLEAR,near),xyz(p,r,CLEAR,near),xyz(p,r,p.rise+3.68,p.length),xyz(p,-r,p.rise+3.68,p.length),toned(white,CEILING*.8))
    spots(m,p,near+.6,p.length-.4,3.62,.9)
  }
  // The landing hangs in the hall.
  m.axis(p,0,p.rise-.2,p.length+3.8,8.1,.3,7.6,0x8b8f90)
  if(level){glassGate(m,panes,p,r,lanes);return}
  // The gate: steel posts with a light for each direction, a flat roof, grey panels and the signs.
  for(const q of [-r,0,r]){
    m.axis(p,q,q?CLEAR/2:2.8,-.2,.24,q?CLEAR:5.6,.36,steel)
    m.axis(p,q,1.35,-.385,.2,2.7,.02,0x8f9496)
  }
  for(const side of [-1,1])m.glow.axis(p,side*.07,1.3,-.4,.07,.07,.03,side>0?0x4dff7c:0xff3a2c)
  m.axis(p,0,2.86,.1,2*r+.3,.16,1.5,dark)
  for(const side of [-1,1]){
    m.axis(p,side*r/2,4.5,-.2,r-.3,2,.1,0x7f8587)
    m.axis(p,side*r/2,4.5,-.26,.03,2,.03,0x4b5053)
  }
  m.axis(p,0,5.62,-.2,2*r+.3,.14,.4,dark)
}
/** The gate at Aviapolis: a post of brushed steel beside each lane, a glass roof over them and glass above it. */
function glassGate(m:StationBatch,panes:Batch,p:Run,r:number,lanes:number){
  const bright=0xb4b6b4,LOW=2.86,HIGH=5.6
  for(let k=0;k<=lanes;k++){
    const q=-r+2*r*k/lanes
    m.axis(p,q,LOW/2,-.25,.2,LOW,.5,toned(bright,1.25))
    m.axis(p,q,LOW/2,-.508,.05,LOW,.012,toned(bright,1.9))
    m.axis(p,q,(LOW+HIGH)/2,-.1,.12,HIGH-LOW,.12,dark)
    // A light in the post beside each lane shows its direction.
    if(k<lanes)m.glow.axis(p,q+.2,1.3,-.44,.07,.07,.03,k?0x4dff7c:0xff3a2c)
    if(k<lanes)m.axis(p,q+.14,1.3,-.4,.2,.3,.05,dark)
    if(k<lanes)panes.quad(xyz(p,q,LOW,-.1),xyz(p,q+2*r/lanes,LOW,-.1),xyz(p,q+2*r/lanes,HIGH,-.1),xyz(p,q,HIGH,-.1),0x9db3b0)
    m.beam(xyz(p,q,LOW+.05,-1.1),xyz(p,q,LOW+.05,1.1),.07,.09,steel)
  }
  panes.quad(xyz(p,-r,LOW+.1,-1.1),xyz(p,r,LOW+.1,-1.1),xyz(p,r,LOW+.1,1.1),xyz(p,-r,LOW+.1,1.1),0xc4d4d2)
  for(const s of [-1.1,0,1.1])m.axis(p,0,LOW+.05,s,2*r+.2,.1,.08,toned(bright,1.1))
  for(const h of [4.2,HIGH])m.axis(p,0,h,-.1,2*r+.1,.1,.12,dark)
}
/** What stands on the gate at Lentoasema. */
export function gateSigns(m:StationBatch,kit:RingKit<Print>,p:Run,width:number,airport:boolean){
  const r=width+.12
  if(airport){
    kit.facing('gate',p,-.45,0,3.24,2*r,.42,-1,1.25)
    m.axis(p,0,3.24,-.4,2*r+.05,.47,.09,0x17191a)
    kit.facing('hall',p,-.42,0,6.12,2*r-.2,.68,-1,1.3)
    m.axis(p,0,6.12,-.37,2*r-.16,.72,.09,0x15181a)
  }else{
    kit.facing('road',p,-.45,0,3.24,2.6,.45,-1,1.25)
    m.axis(p,0,3.24,-.4,2.66,.5,.09,0x17191a)
  }
}

/** Two rows of round lamps under a ceiling that follows the steps. */
export function spots(m:StationBatch,p:Run,from:number,to:number,h:number,out:number){
  const slope=p.rise/p.length
  for(let s=from;s<to;s+=1.9)for(const side of [-1,1]){
    const [x,y,z]=xyz(p,side*out,s*slope+h,s),q=.13
    m.glow.quad([x-q,y,z+q],[x+q,y,z+q],[x+q,y,z-q],[x-q,y,z-q],0xfff8ea)
    if(side<0)m.lamp(xyz(p,0,s*slope+h-.2,s),10,42)
  }
}

/** Metres from the steps to the roof of a shaft, and from the floor to the roof of the hall before it. */
export const TALL=5.4,HALL=7.2
/** The same near the street. */
export const ROOFED=3.8
/** Cast concrete around a long bank of escalators, high and dark above, with lamps in the roof. It opens into the
 * high hall at the foot, comes down before the street, or ends as an open well in the floor of a glass hall there. */
export function shaft(m:StationBatch,kit:RingKit,p:Run,width:number,open:boolean,street?:'covered'|'well'){
  const slope=p.rise/p.length,r=width+.13,LOW=ROOFED,PARAPET=1.05
  // The roof of a well ends where the steps have come this near the floor.
  const roof=street==='well'?p.length-(LOW+.1)/slope:p.length
  const tall=(s:number)=>street==='covered'?LOW+(TALL-LOW)*Math.max(0,Math.min(1,(p.length-12-s)/6)):
    street==='well'?s>roof-.01?p.rise+PARAPET-s*slope:LOW+(TALL-LOW)*Math.max(0,Math.min(1,(roof-1-s)/4)):TALL
  const at=(s:number,q:number,h:number)=>xyz(p,q,s*slope+h,s),y=(s:number,h:number)=>s*slope+h
  const stain=(s:number,h:number,side:number)=>.95+.5*noise(s*.6+side*7,h*.8)
  const part=(from:number,to:number,covered:boolean)=>{
    const n=Math.max(1,Math.round((to-from)/2.4))
    for(let k=0;k<n;k++){
      const a=from+k*(to-from)/n,b=from+(k+1)*(to-from)/n
      // The end of the roof belongs to it, and not to the open part.
      const high=(s:number)=>covered&&s===to?tall(s-.02):tall(s)
      for(const side of [-1,1]){
        const q=side*r
        kit.cast.sheet([at(a,q,-.42),at(b,q,-.42),at(b,q,high(b)),at(a,q,high(a))],[[a,y(a,-.42)],[b,y(b,-.42)],[b,y(b,high(b))],[a,y(a,high(a))]],slate,
          covered?[stain(a,0,side),stain(b,0,side),.62*stain(b,3,side),.62*stain(a,3,side)]:[1.2,1.2,1.5,1.5])
        m.beam(at(a,q-side*.07,1),at(b,q-side*.07,1),.1,.06,0x9ba0a2)
        if(!covered)m.beam(at(a,q,high(a)),at(b,q,high(b)),.22,.08,0x9ba0a2)
      }
      if(!covered)continue
      m.quad(at(a,-r,high(a)),at(a,r,high(a)),at(b,r,high(b)),at(b,-r,high(b)),k%2?0x4b5052:0x565b5d)
      m.beam(at(a,-r,high(a)-.1),at(a,r,high(a)-.1),.12,.2,0x2f3335)
    }
  }
  part(0,roof,true)
  if(roof<p.length){
    part(roof,p.length,false)
    // The wall across the well, from its roof to the parapet.
    const low=LOW,high=p.rise+PARAPET-roof*slope
    kit.cast.sheet([at(roof,-r,low),at(roof,r,low),at(roof,r,high),at(roof,-r,high)],[[0,0],[2*r,0],[2*r,high-low],[0,high-low]],0xffffff,[1.3,1.3,1.5,1.5])
    m.beam(at(roof,-r,high),at(roof,r,high),.22,.08,0x9ba0a2)
  }
  const ends=[...open?[]:[0],...street?[]:[p.length]]
  for(const s of ends)kit.cast.sheet([at(s,-r,3.55),at(s,r,3.55),at(s,r,TALL),at(s,-r,TALL)],[[0,0],[2*r,0],[2*r,TALL-3.55],[0,TALL-3.55]],0xffffff,[1,1,.8,.8])
  for(let s=1.5;s<roof-1;s+=2.4)for(const side of [-1,1]){
    m.glow.axis(p,side*r*.45,s*slope+tall(s)-.12,s,.24,.08,.24,0xfff8ea)
    if(side<0)m.lamp(at(s,0,tall(s)-.4),11,46)
  }
}

/** A white ceiling with one long line of light, and a dark space above it beside the rock. */
export function passageCeiling(m:StationBatch,q:Run,half:number,h:number,until=q.length){
  const p={...q,length:until}
  const w=half-.25,n=Math.max(1,Math.round(p.length/2.4))
  for(let k=0;k<n;k++){
    const a=k*p.length/n,b=(k+1)*p.length/n-.02
    m.quad(xyz(p,-w,h,a),xyz(p,-w,h,b),xyz(p,w,h,b),xyz(p,w,h,a),toned(white,CEILING*(k%2?.86:.9)))
  }
  for(const side of [-1,1])m.beam(xyz(p,side*w,h+.1),xyz(p,side*w,h+.1,p.length),.06,.24,0xc9c8c2)
  m.beam(xyz(p,.9,h-.02),xyz(p,.9,h-.02,p.length),.2,.07,glowing)
  m.beam(xyz(p,.9,h-.005),xyz(p,.9,h-.005,p.length),.34,.05,0x9ea1a2)
}

/** One side of a way out between two places on its edge. `outward` points away from the people. */
export function side(m:StationBatch,kit:RingKit,look:Look,q:Run,outward:number,from:number,to:number,H=3.62){
  const l=to-from
  if(look==='rock'&&l>5){bareRock(m,kit,q,outward,from,to,H>4?H:4.7);return}
  const sheets=look==='pierced'?kit.pierced:kit.cast,n=Math.max(1,Math.round(l/2.4))
  for(let k=0;k<n;k++){
    const a=from+l*k/n,b=from+l*(k+1)/n
    sheets.sheet([xyz(q,0,0,a),xyz(q,0,0,b),xyz(q,0,H,b),xyz(q,0,H,a)],[[a,0],[b,0],[b,H],[a,H]],look==='red'?RED:0xffffff,
      look==='red'?[2,2,1.6,1.6]:look==='pierced'?[1.35,1.35,1.9,1.9]:[WALL*.62,WALL*.62,WALL*.85,WALL*.85])
  }
  m.beam(xyz(q,-outward*.03,.06,from),xyz(q,-outward*.03,.06,to),.05,.13,0x2a2d2f)
  if(look==='cast'&&l>4)for(let s=from+l/2-Math.floor(l/9)*4.5;s<to-1;s+=9){
    m.axis(q,-outward*.05,2.72,s,.08,.12,1.9,0x9ba0a2)
    m.glow.axis(q,-outward*.1,2.72,s,.03,.08,1.84,0xfff6e2)
  }
}

/** What closes a high hall over a way in, and above the escalators. `foot` is the bank that begins there. */
export function lintel(kit:RingKit,look:Look,foot:Run,width:number,q:Run,from:number,to:number){
  const n=Math.ceil((to-from)/.3)
  for(let k=0;k<n;k++){
    const a=from+(to-from)*k/n,b=from+(to-from)*(k+1)/n,[x,,z]=xyz(q,0,0,(a+b)/2)
    const steps=(x-foot.x)*foot.tx+(z-foot.z)*foot.tz>-.15&&Math.abs((z-foot.z)*foot.tx-(x-foot.x)*foot.tz)<width+.2,low=steps?TALL-.02:3.45
    kit.cast.sheet([xyz(q,0,low,a),xyz(q,0,low,b),xyz(q,0,HALL,b),xyz(q,0,HALL,a)],[[a,low],[b,low],[b,HALL],[a,HALL]],look==='red'?RED:0xffffff,[1.6,1.6,1.3,1.3])
  }
}
/** The high hall at the foot of the long escalators, with a dark roof and lamps in it. */
export function highHall(m:StationBatch,kit:RingKit,look:Look,foot:Run,width:number,w:Walk){
  const {axis:p,left,right}=w
  w.ceiling=false
  w.side=(q,outward,from,to)=>side(m,kit,look,q,outward,from,to,HALL)
  w.over=(q,from,to)=>lintel(kit,look,foot,width,q,from,to)
  m.quad(xyz(p,left-2,HALL,-2),xyz(p,right+2,HALL,-2),xyz(p,right+2,HALL,p.length),xyz(p,left-2,HALL,p.length),0x3a3e40)
  for(let s=1;s<p.length;s+=2)for(let r=left+1;r<right;r+=2){
    m.glow.axis(p,r,HALL-.05,s,.26,.08,.26,0xfff8ea)
    if((r-left)%4===1)m.lamp(xyz(p,r,HALL-.3,s),12,52)
  }
}

/** Blasted rock behind a dark strip of floor, with steel posts along the way. */
function bareRock(m:StationBatch,kit:RingKit,q:Run,outward:number,from:number,to:number,H:number){
  const l=to-from,n=Math.round(l/.55),ROWS=Math.round(H/.4),lean=H<5?.9:0
  const spot=(i:number,k:number)=>{
    const s=from+l*i/n,ends=Math.min(1,i*l/n/3,(n-i)*l/n/3),h=H*k/ROWS
    // Sharp ridges where the rock broke, and small blocks on them.
    const ridge=(a:number)=>1-Math.abs(2*a-1),blocks=.5*ridge(noise(s/2.7+q.x+h*.35,h/2.3))+.36*ridge(noise(s/1.1+7-h*.3,h/.9+q.z))+.2*noise(s/.42,h/.4)
    // The rock leans over the way at the top, above the white ceiling.
    const out=.02+ends*(.45+1.05*blocks)-(h>3.4?(h-3.4)*lean*ends:0)
    return {p:xyz(q,outward*out,h,s),s,h,out}
  }
  for(let i=0;i<n;i++)for(let k=0;k<ROWS;k++){
    const c=[spot(i,k),spot(i+1,k),spot(i+1,k+1),spot(i,k+1)]
    // Hollows are darker. Brown iron stains the grey rock here and there.
    const light=c.map(o=>{
      const l=(1.5+1.5*Math.exp(-(((o.h-2.1)/1.7)**2)))*(1.45-.72*o.out),iron=Math.max(0,noise(o.s/3.1+3,o.h/1.3)-.42)*1.5
      return [l*(.86+.12*iron),l*(.9-.12*iron),l*(1-.52*iron)] as const
    })
    kit.rough.sheet([c[0].p,c[1].p,c[2].p,c[3].p],[[c[0].s,c[0].h],[c[1].s,c[1].h],[c[2].s,c[2].h],[c[3].s,c[3].h]],
      0xffffff,light)
  }
  for(let i=0;i<n;i+=4){
    const a=from+l*i/n,b=from+l*Math.min(n,i+4)/n
    m.quad(xyz(q,0,-.012,a),xyz(q,0,-.012,b),xyz(q,outward*1.7,-.012,b),xyz(q,outward*1.7,-.012,a),0x3a3c3e)
  }
  // Posts close the corners where rock and concrete meet.
  for(const s of [from,to])m.axis(q,outward*.1,H/2,s,.34,H,.24,dark)
  for(let s=from+2.6;s<to-1;s+=5.2){
    m.axis(q,outward*.16,H/2,s,.16,H,.16,dark)
    if(Math.round(s/5.2)%4===1)for(const d of [1.3,2.1])m.axis(q,outward*.42,.24,s+d,.5,.48,.52,0x17191a)
  }
}

/** Posters in a row on a wall across the way, for people who come up the steps. `middle` is across the bank. */
export function posterRow(kit:RingKit,m:StationBatch,p:Run,s:number,middle:number,count:number){
  for(let k=0;k<count;k++){
    const r=middle+(k-(count-1)/2)*1.6
    m.axis(p,r,1.72,s+.03,1.34,1.94,.07,dark)
    kit.posters.frame(xyz(p,r-.6,.82,s-.02),xyz(p,r+.6,.82,s-.02),1.8)
  }
}

/** Posters along a wall of metal screens, and the bright outline of a train that shows the way. */
export function posterWall(kit:RingKit,m:StationBatch,p:Run,half:number,out:-1|1,neon=true){
  // Seen from the passage, left is where the wall begins on one side and where it ends on the other.
  const r=out*(half-.07),WIDE=1.2,HIGH=1.8
  for(let s=6;s<p.length-9;s+=3.6){
    m.axis(p,out*(half-.04),1.72,s,.07,HIGH+.14,WIDE+.14,dark)
    const a=xyz(p,r-out*.012,.82,s+out*WIDE/2),b=xyz(p,r-out*.012,.82,s-out*WIDE/2)
    kit.posters.frame(a,b,HIGH)
  }
  if(neon)neonTrain(m,p,-out*(half-.06),p.length-7.5,-out)
}
const train:readonly (readonly (readonly [number,number])[])[]=[
  // An arrow, the outline of a train, its windows and lamps, and the track.
  [[0,.75],[.62,.75],[.36,.36],[.62,.36],[1.02,.93],[.62,1.5],[.36,1.5],[.62,1.11],[0,1.11],[0,.75]],
  [[1.3,1.5],[1.62,1.66],[2.35,1.78],[2.62,1.66],[2.82,.9],[2.78,.42],[2.5,.24],[1.9,.24],[1.74,.42],[1.3,1.02],[1.3,1.5]],
  [[1.92,1.5],[2.5,1.56],[2.62,.98],[1.94,.94],[1.92,1.5]],
  [[1.4,1.42],[1.52,1.46],[1.52,1.12],[1.4,1.2],[1.4,1.42]],[[1.6,1.48],[1.78,1.52],[1.78,.98],[1.6,1.08],[1.6,1.48]],
  [[2.0,.66],[2.18,.67],[2.18,.5],[2.0,.5],[2.0,.66]],[[2.46,.68],[2.64,.69],[2.62,.52],[2.46,.52],[2.46,.68]],
  [[1.3,.78],[2.2,-.08]],[[1.5,.9],[2.75,.0]],[[1.62,.5],[1.86,.62]],[[1.84,.28],[2.16,.42]],[[2.06,.05],[2.44,.22]]
]
function neonTrain(m:StationBatch,p:LinePose,r:number,s:number,side:number){
  // It reads from left to right for people who look at this wall.
  for(const line of train)for(let i=1;i<line.length;i++){
    const at=([u,h]:readonly [number,number]):Point=>xyz(p,r,.72+h*1.12,s-side*(u-1.4)*1.12)
    m.glow.beam(at(line[i-1]),at(line[i]),.035,.035,0xffffff)
  }
}

/** What stands in the glass hall at the street: round lamps on wires, a sign, a ticket machine and benches.
 * Distances along the way up count from the head of its last escalators. */
export function furnishHall(m:StationBatch,kit:RingKit<Print>,p:Run){
  const q={...p,y:p.y+p.rise},at=(r:number,s:number,h:number)=>xyz(q,r,h,p.length+s),ROOF=6.2
  for(let s=-22;s<=8;s+=6)for(const r of [-4.3,s< -7||s>6?4.3:0]){
    // Two shallow cones make a flat lamp, white below and grey above.
    m.glow.post(at(r,s,4.12),.3,.16,0xfffdf6,.82,18)
    m.glow.post(at(r,s,4.28),.82,.1,0xf4f3ee,.7,18)
    m.post(at(r,s,4.38),.5,.2,0xc4c9cb,.12,14)
    for(const u of [-.42,.42])m.beam(at(r+u,s,4.4),at(r+u*.6,s,ROOF),.022,.022,0x8f9698)
    m.lamp(at(r,s,4),11,52)
  }
  for(let s=-24;s<10;s+=3)for(const r of [-1.7,1.7])m.glow.post(at(r,s,ROOF-.05),.11,.05,0xfff6e2,.11,10)
  for(const [s,r] of [[2.4,0],[-16,-4.3]] as const){
    kit.sign(m,q,p.length+s,r,3.05,2.9,.5,'airport','trains')
    for(const u of [-1.1,1.1])m.beam(at(r+u,s,3.3),at(r+u,s,ROOF),.035,.035,dark)
  }
  // The machine and the benches keep to the long wall across from the doors.
  const machine=-6.3
  m.solid.axis(q,machine,.98,p.length-2,.6,1.96,.86,0x0f8a3c)
  const face=machine+.306,s=p.length-2
  kit.print.sheet([xyz(q,face,.04,s-.42),xyz(q,face,.04,s+.42),xyz(q,face,1.92,s+.42),xyz(q,face,1.92,s-.42)],kit.printed('tickets'),0xffffff,[1.1,1.1,1.1,1.1])
  for(const b of [3.4,-8,-14]){
    m.solid.axis(q,-6.1,.44,p.length+b,.52,.09,2.4,0x17191a)
    for(const u of [-.9,.9])m.axis(q,-6.1,.2,p.length+b+u,.42,.4,.08,0x5a6063)
    m.seats.push(at(-6.1,b,0))
  }
}
