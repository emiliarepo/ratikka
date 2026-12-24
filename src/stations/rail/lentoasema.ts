import type {Group,Material} from 'three'
import {paint,xyz,type Batch,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import type {Work} from '../../core/works.js'
import {noise} from '../metro/finnoo/rock.js'
import {entrances} from './airport-plan.js'
import {DRAPE,Sheets,drapery,rockPaint,terrazzoPaint,toned,type Corners} from './lentoasema-finish.js'
import type {LentoasemaKit} from './lentoasema-kit.js'
import {printed,type Print} from './lentoasema-print.js'
import {layFloor} from './slabs.js'
import {StationBatch} from './station-batch.js'
import {VAULT,endWall,frames} from './vault.js'

// Photographs of 2015–2026 give the grey sprayed rock behind steel arches, the wall art, the pale band
// with the line maps, the white ceiling with its row of lamps, the shards in the floor and the furniture.
// HSL's map of July 2026 gives the order of the furniture. Heights are judged from the photographs.
const RISE=10.3,PLATFORM=.55
/** Half the width of the white ceiling, and its height in the middle and at the edges. */
const CEILING=6.2,HIGH=8.8,LOW=6.75
/** Half the width and the height of the lid over the ceiling. */
const LID={r:5.2,h:10.86}
/** Metres between two steel arches, and the radius on which they stand. */
const BAY=2.5,ARCH=VAULT-.5
/** Metres between the hanging lamps, and their height. */
const LAMPS=12.5,LAMP=5.95
/** Light that a wall and a ceiling take from the room, so that a paint of 1 means what it shows. */
const WALL=.52,UNDER=.32
/** Where the art covers the walls: from, to and side. */
const art=[[88,113.5,-1],[133,160.5,-1],[96,123.5,1],[150.5,175.5,1]] as const
const steel=0xa3a7a9,dark=0x24282b,iron=0x3b4043,black=0x17191a

const ceiling=(r:number)=>HIGH-(HIGH-LOW)*(r/CEILING)**2
/** A place on the vault: an angle from the floor of one side, and how far out from the arch of this radius. */
const vault=(angle:number,out=0):[r:number,h:number]=>[(VAULT+out)*Math.cos(angle),1.2+(RISE+out)*Math.sin(angle)]

export function* lentoasema(points:Point[],root:Group,structures:Batch[],floor:Batch,lining:ReturnType<typeof paint>,bores:Point[][],kit:LentoasemaKit,keepOut?:(m:Material)=>void):
  Generator<undefined,{blocked:(x:number,z:number)=>boolean,dispose():void},void>{
  const m=new StationBatch(),[a]=frames(points),length=Math.hypot(points.at(-1)![0]-a.x,points.at(-1)![2]-a.z),own:{dispose():void}[]=[]
  const keep=<T extends {dispose():void}>(o:T)=>{own.push(o);return o}
  const at=(s:number,r:number,h:number)=>xyz(a,r,h,s),pose=(s:number):LinePose=>{const [x,,z]=at(s,0,0);return {...a,x,z}}
  const place=(x:number,z:number)=>({s:(x-a.x)*a.tx+(z-a.z)*a.tz,r:(z-a.z)*a.tx-(x-a.x)*a.tz})
  const banks=entrances.filter(e=>e.station==='Lentoasema').map(e=>e.platform)
  // Along the hall, the road is before the airport. The white ceiling ends where the landings begin.
  const [west,east]=banks.map(b=>place(b.x,b.z).s),from=west-banks[0].length,to=east+banks[1].length
  const lamps={first:from+(to-from)%LAMPS/2,last:0,step:LAMPS}
  lamps.last=lamps.first+Math.floor((to-from)/LAMPS)*LAMPS

  const terrazzo=keep(terrazzoPaint({...a,y:a.y+PLATFORM},lamps,[from,to])),deck=floor.add(root,terrazzo,'Laiturikiveys')
  if(terrazzo.map)keep(terrazzo.map)
  if(deck)layFloor(deck,a.tx,a.tz,1.6)
  yield
  const ways=bores.map((path,i)=>frames(path).at(i<2?-1:0)!)
  endWall(m,a,RISE,ways.slice(0,2),0x4b4c4e,0x4b4c4e)
  endWall(m,pose(length),RISE,ways.slice(2),0x4b4c4e,0x4b4c4e)

  // The rock. Small lamps in the ledge light its foot, and what the white ceiling throws back lights the rest.
  const rock=new Sheets(4.2,2.1),stone=keep(rockPaint(kit.rock,a))
  keepOut?.(stone)
  const ROWS=20,STEP=1.25,columns=Math.round(length/STEP)
  const bumps=(s:number,k:number)=>{
    const end=Math.min(1,s/6,(length-s)/6)
    return Math.max(0,end)*(.34*noise(s/4.1,k*.42)+.2*noise(s/1.7+30,k*.8)+.08*noise(s/.7,k*1.9))
  }
  const row=(k:number)=>k<2?0:(k-2)/(ROWS-2)*Math.PI/2
  const rockAt=(s:number,side:number,k:number)=>{
    const [r,h]=vault(row(k),bumps(s+(side<0?700:0),k)*(k<ROWS?1:0))
    return at(s,side*r,k===0?-.47:k===1?.5:h)
  }
  const glowAt=(s:number,k:number)=>{
    const h=k<2?k*.6:vault(row(k))[1],bay=.5+.5*Math.cos((s/BAY-.5)*2*Math.PI),covered=s>from&&s<to
    const foot=(.95+.75*bay)*Math.exp(-Math.max(0,h-.5)/1.15),ceilingLight=(covered?.36:.2)*Math.exp(-(((h-4.2)/2.8)**2))
    return 3*(.055+foot*.66+ceilingLight*(.75+.25*Math.cos((s-lamps.first)/LAMPS*2*Math.PI)))
  }
  for(let i=0;i<columns;i++){
    if(i%4===0)yield
    const s=i*STEP,t=s+STEP,covered=s>from+4&&t<to-4
    // Over the white ceiling a dark lid closes the crown. From beside the track people see past the ceiling's edge.
    if(covered)m.quad(at(s,LID.r,LID.h),at(t,LID.r,LID.h),at(t,-LID.r,LID.h),at(s,-LID.r,LID.h),0x1f2123)
    for(const side of [-1,1])for(let k=0;k<ROWS;k++){
      if(covered&&row(k)>1.17)continue
      const v0=k*1.02,v1=v0+1.02
      rock.sheet([rockAt(s,side,k),rockAt(t,side,k),rockAt(t,side,k+1),rockAt(s,side,k+1)],
        [[s,v0],[t,v0],[t,v1],[s,v1]],0xdce8f6,[glowAt(s,k),glowAt(t,k),glowAt(t,k+1),glowAt(s,k+1)])
    }
  }
  yield* rock.hang(root,stone,'Lentoaseman kallio')

  const {cast,print}=kit
  const show=(name:Print,corners:Corners,light=1,u0=0,u1=1)=>print.sheet(corners,printed(name,u0,u1),0xffffff,[light,light,light,light])
  const facing=(name:Print,s:number,r:number,h:number,w:number,tall:number,way:-1|1,light?:number)=>{kit.facing(name,a,s,r,h,w,tall,way,light)}

  // Steel arches stand on a concrete ledge beside each track, with rails between them.
  const arcs=[.1,.22,.34,.47,.6,.73,.87,1.02,1.18]
  const bays=Math.round(length/BAY),artOver=(s:number,side:number)=>art.some(([b,e,o])=>o===side&&s>b-.1&&s<e+.1)
  for(let n=0;n<bays;n++){
    if(n%2===0)yield
    const s=n*BAY,t=s+BAY
    m.stripe(pose(s),pose(t),-VAULT-.4,VAULT+.4,-.47,0x35353a)
    for(const side of [-1,1]){
      const top=(r:number,h:number,z=s)=>at(z,side*r,h)
      cast.sheet([top(11.15,-.47),top(11.15,-.47,t),top(11.15,.5,t),top(11.15,.5)],[[s,0],[t,0],[t,.97],[s,.97]],toned(0xffffff,.62))
      cast.sheet([top(11.15,.5),top(11.15,.5,t),top(VAULT+.5,.5,t),top(VAULT+.5,.5)],[[s,1],[t,1],[t,3.4],[s,3.4]],toned(0xffffff,.45))
      const [x,y,z]=at(s+BAY/2,side*12.55,.52),q=.12
      m.glow.quad([x-q,y,z+q],[x+q,y,z+q],[x+q,y,z-q],[x-q,y,z-q],0xfff6e4)
      // A web and a flange, bent like the vault. The foot leans out from the ledge.
      const line:[number,number][]=[[12.05,.5],...arcs.map(v=>{const [r,h]=vault(v,ARCH-VAULT);return [r,h] as [number,number]})]
      for(let k=1;k<line.length;k++){
        const [r0,h0]=line[k-1],[r1,h1]=line[k],shade=k<3?.95:k<5?.62:k<7?.42:.28
        const l=Math.hypot(r1-r0,h1-h0),u=(h1-h0)/l*.13,v=(r1-r0)/l*-.13,ink=toned(steel,shade*1.25),web=toned(steel,shade*.72)
        m.quad(at(s-.1,side*r0,h0),at(s+.1,side*r0,h0),at(s+.1,side*r1,h1),at(s-.1,side*r1,h1),ink)
        for(const e of [-.1,.1])m.quad(at(s+e,side*r0,h0),at(s+e,side*(r0+u),h0+v),at(s+e,side*(r1+u),h1+v),at(s+e,side*r1,h1),web)
      }
      for(const v of [.34,.6,.87,1.18]){
        const [r,h]=vault(v,ARCH-VAULT+.12)
        if(!artOver(s+1,side)||v>1)m.beam(at(s,side*r,h),at(t,side*r,h),.05,.09,toned(steel,v<.7?.5:.28))
      }
      // Dark ducts and a row of small lamps run beside the ceiling.
      const [duct,over]=[7.35,8.35]
      m.beam(at(s,side*duct,over),at(t,side*duct,over),.75,.34,0x26292b)
      m.beam(at(s,side*(duct+1.15),over-.55),at(t,side*(duct+1.15),over-.55),.28,.28,0x2f3335)
      m.beam(at(s,side*7.1,LOW+.35),at(t,side*7.1,LOW+.35),.09,.12,iron)
      m.glow.axis(pose(s+BAY/2),side*7.1,LOW+.24,0,.3,.07,.3,0xfff7e8)
      if(n%4===1)m.beam(at(s,side*7.1,LOW+.35),at(s,side*7.1,over-.15),.05,.05,iron)
      if(artOver(s+1,side))continue
      // The pale band at the height of the windows.
      const low=(z:number)=>at(z,side*12.12,1.72),high=(z:number)=>at(z,side*12.28,2.5)
      m.quad(high(s),high(t),at(t,side*12.6,2.5),at(s,side*12.6,2.5),0xc9ccce)
      m.quad(low(s),low(t),at(t,side*12.5,1.74),at(s,side*12.5,1.74),0x6f7476)
      // The prints are ten metres long and repeat: the names, then a map of the line.
      const part=n%4,name:Print=Math.floor(n/4)%2?side<0?'lineP':'lineI':'names',l=part/4,r=l+.25
      const [u,v]=side>0?[t,s]:[s,t],cell=side<0?printed(name,l,r):printed(name,.75-l,1-l)
      print.sheet([low(u),low(v),high(v),high(u)],cell,toned(0xffffff,1.05))
    }
  }
  yield

  // Art on smooth boards in front of the arches.
  const cloth=keep(yield* drapery()),mural=new Sheets(...DRAPE),clothPaint=keep(paint({map:cloth}))
  for(const [n,[b,e,side]] of art.entries()){
    const parts=Math.round((e-b)/1.25),rows=12,first=.14,last=1.13
    const spot=(s:number,k:number)=>{
      const v=first+(last-first)*k/rows,[r,h]=vault(v,ARCH-VAULT-.06)
      return {p:at(s,side*r,h),v:(v-first)*11.4,light:(.3+.8*Math.exp(-(((h-3.7)/2.9)**2)))/WALL}
    }
    for(let i=0;i<parts;i++){
      if(i%4===0)yield
      const s=b+(e-b)*i/parts,t=b+(e-b)*(i+1)/parts,u=(z:number)=>side*z+n*11.3
      for(let k=0;k<rows;k++){
        const [p,q,o,w]=[spot(s,k),spot(t,k),spot(t,k+1),spot(s,k+1)]
        mural.sheet([p.p,q.p,o.p,w.p],[[u(s),p.v],[u(t),q.v],[u(t),o.v],[u(s),w.v]],0xffffff,[p.light,q.light,o.light,w.light])
        if(i&&i<parts-1)continue
        // The edge of the boards.
        const [i0,i1]=i?[q,o]:[p,w],out=(x:Point):Point=>[x[0]-a.tz*side*.12,x[1]+.05,x[2]+a.tx*side*.12]
        m.quad(i0.p,i1.p,out(i1.p),out(i0.p),0x8f9294)
      }
      m.beam(spot(s,0).p,spot(t,0).p,.12,.07,0xb9bcbd)
    }
  }
  yield* mural.hang(root,clothPaint,'Lentoaseman taideseinät')

  // The white ceiling: smooth panels between thin arches, brightest over the lamps.
  /** No lamp hangs over the escalators at the ends. */
  const hangs=(s:number)=>s>west+3&&s<east-5
  const white=(s:number,r:number)=>{
    const lamp=lamps.first+Math.round((s-lamps.first)/LAMPS)*LAMPS,pool=hangs(lamp)?.95*Math.exp(-(((s-lamp)/2.7)**2)-(r/3.1)**2):0
    return ((hangs(lamp)?.27:.2)+pool-.1*(r/CEILING)**2)/UNDER
  }
  const across=Array.from({length:11},(_,i)=>(i/5-1)*CEILING),pieces=Math.round((to-from)/1.25)
  for(let i=0;i<pieces;i++){
    if(i%6===0)yield
    const s=from+(to-from)*i/pieces,t=from+(to-from)*(i+1)/pieces
    for(let j=1;j<across.length;j++){
      const l=across[j-1],r=across[j],k=m.c.length
      m.quad(at(s,r,ceiling(r)),at(t,r,ceiling(r)),at(t,l,ceiling(l)),at(s,l,ceiling(l)),0xf4f1e8)
      const light=[white(s,r),white(t,r),white(t,l),white(s,l)]
      for(let n=0;n<12;n++)m.c[k+n]*=light[Math.floor(n/3)]
      if(j>1&&j%2===1)m.quad(at(s,l-.015,ceiling(l)-.012),at(s,l+.015,ceiling(l)-.012),at(t,l+.015,ceiling(l)-.012),at(t,l-.015,ceiling(l)-.012),toned(0x8f8c84,2))
      if(i%4===0)m.quad(at(s-.05,l,ceiling(l)-.03),at(s-.05,r,ceiling(r)-.03),at(s+.05,r,ceiling(r)-.03),at(s+.05,l,ceiling(l)-.03),toned(0x9a9890,2.2))
    }
    for(const side of [-1,1])m.quad(at(s,side*CEILING,LOW),at(t,side*CEILING,LOW),at(t,side*(CEILING+.05),LOW+.3),at(s,side*(CEILING+.05),LOW+.3),toned(0xcfccc4,1.5))
  }
  yield
  for(let s=lamps.first;s<=lamps.last+.1;s+=LAMPS)if(hangs(s))hangingLamp(m,s,at)
  yield

  // Dark beams on rods carry the signs over both sides of the platform.
  for(let s=west+9;s<east-6;s+=26)for(const side of [-1,1])for(const [d,name,back] of [[0,'airport','road'],[9,side<0?'one':'two',side<0?'one':'two']] as const){
    const z=s+d,r=side*4.35,small=d>0,w=small?.62:2.9,tall=small?.62:.5,h=small?3.62:3.7
    if(!small){
      m.axis(pose(z),r,4.62,0,3.5,.17,.17,dark)
      for(const u of [-1.55,-1.2,1.2,1.55])m.beam(at(z,r+u,4.6),at(z,r+u,ceiling(r+u)),.045,.045,dark)
      m.names.push(at(z,r,h))
    }else m.beam(at(z,r,h),at(z,r,ceiling(r)),.045,.045,dark)
    for(const u of small?[0]:[-1.1,1.1])m.beam(at(z,r+u,h),at(z,r+u,4.6),.05,.05,dark)
    kit.sign(m,a,z,r,h,w,tall,name,back)
  }
  yield

  // From the road to the airport: a blue wall, cabinets, the long enclosure with its benches, more cabinets,
  // black stones to sit on, the ticket machines and a second blue wall.
  const box=(s:number,w:number,h:number,l:number,ink:Ink)=>m.solid.axis(pose(s),0,PLATFORM+h/2,0,w,h,l,ink)
  const sides=(name:Print,s:number,out:number,low:number,tall:number,l:number,light=1,u0=0,u1=1)=>{
    for(const side of [-1,1]){
      const p=s-side*l/2,q=s+side*l/2
      show(name,[at(p,side*out,low),at(q,side*out,low),at(q,side*out,low+tall),at(p,side*out,low+tall)],light,u0,u1)
    }
  }
  function blueWall(s:number){
    box(s,.8,2.55,7,0x141b52)
    m.axis(pose(s),0,PLATFORM+2.58,0,.84,.05,7.04,0x2b3270)
    sides('wall',s,.406,PLATFORM+.04,2.5,6.98,.95)
    facing('wallEnd',s-3.506,0,PLATFORM+1.29,.79,2.5,-1,.95)
    facing('wallEnd',s+3.506,0,PLATFORM+1.29,.79,2.5,1,.95)
  }
  function cabinet(s:number,l:number){
    box(s,1.7,2.35,l,0x2a2d2f)
    sides('kiosk',s,.856,PLATFORM+.05,2.25,l-.05,1.3)
  }
  function stones(s:number){
    for(const [d,r] of [[-.75,-.55],[-.7,.6],[.1,.05],[.8,-.6],[.85,.55]] as const){
      m.solid.axis(pose(s+d),r,PLATFORM+.27,0,.55,.42,.55,black)
      m.axis(pose(s+d),r,PLATFORM+.03,0,.5,.07,.5,0x8d9294)
    }
    m.seats.push(at(s,0,PLATFORM))
  }
  function ticketMachine(s:number){
    box(s,.72,1.95,.86,0x0f8a3c)
    sides('tickets',s,.366,PLATFORM+.05,1.88,.85,1.25)
  }
  function pickup(s:number,r:number){
    m.solid.axis(pose(s),r,PLATFORM+1.1,0,.55,2.2,.14,0xdfe2e3)
    facing('pickup',s-.074,r,PLATFORM+1.1,.54,2.18,-1,1.2)
    facing('pickup',s+.074,r,PLATFORM+1.1,.54,2.18,1,1.2)
  }
  /** Steel gratings around the emergency stairs, with benches along both sides and the names on top. */
  function enclosure(b:number,e:number){
    const w=1.35,tall=2.5,n=Math.round((e-b)/2.05),d=(e-b)/n,middle=pose((b+e)/2)
    m.solid.whole(()=>{
      m.solid.axis(middle,0,PLATFORM+.09,0,2*w,.18,e-b,0x3c4144)
      m.solid.axis(middle,0,PLATFORM+tall+.06,0,2*w+.1,.12,e-b+.1,0x34393c)
    })
    // What closes it stops people too.
    m.solid.axis(middle,0,PLATFORM+1.2,0,2*w-.12,2.2,e-b-.12,0x111314)
    for(let i=0;i<n;i++){
      const s=b+(i+.5)*d
      sides('grating',s,w,PLATFORM+.18,tall-.62,d,1.05)
      for(const side of [-1,1])m.axis(pose(b+i*d),side*w,PLATFORM+tall/2,0,.1,tall,.1,dark)
      if(i%2)continue
      for(const side of [-1,1]){
        m.solid.axis(pose(s),side*(w+.36),PLATFORM+.44,0,.5,.09,1.95,black)
        for(const u of [-.75,.75])m.axis(pose(s+u),side*(w+.36),PLATFORM+.2,0,.4,.4,.08,0x3a3f42)
      }
      m.seats.push(at(s,w+.36,PLATFORM),at(s,-w-.36,PLATFORM))
    }
    for(let s=b;s<e-.1;s+=d*4)sides('enclosure',s+d*2,w+.058,PLATFORM+tall-.42,.44,Math.min(6.4,d*4-.05),1)
    for(const s of [b,e])facing('grating',s+(s===b?-.01:.01),0,PLATFORM+1.2,2*w,2.1,s===b?-1:1,1)
  }
  yield
  blueWall(west+13.5)
  cabinet(west+20.5,3.2)
  cabinet(west+27,5)
  yield
  enclosure(west+42,west+42+24.6)
  yield
  cabinet(west+76,3.2)
  stones(west+81.5);stones(west+85)
  for(const s of [west+89.4,west+91])ticketMachine(s)
  pickup(east-29.5,1.5)
  blueWall(east-24)
  stones(west+35)
  // Flat prints on the floor before the airport escalators.
  for(const [name,s,r] of [['noCases',east-3.4,-1.1],['noCases',east-3.4,1.1],['useLift',east-2.6,-4.6],['useLift',east-2.6,4.6]] as const){
    const h=PLATFORM+.014,x=.62,y=.47
    show(name,[at(s-y,r-x,h),at(s-y,r+x,h),at(s+y,r+x,h),at(s+y,r-x,h)],1)
  }
  yield
  const mesh=yield* m.meshing(lining,'Lentoasema')
  if(mesh)root.add(mesh)
  m.clear()
  // Its light fittings are drawn with the rest of the station.
  structures.push(m)
  // Drawing stops people at the furniture. The banks have walls of their own.
  const solid=m.solid
  return {
    blocked:(x,z)=>solid.meets(x,z,a.y+PLATFORM)||banks.some(b=>{
      const s=(x-b.x)*b.tx+(z-b.z)*b.tz,r=(z-b.z)*b.tx-(x-b.x)*b.tz
      return s>.3&&s<b.length+.35&&Math.abs(r)<2.75
    }),
    dispose(){for(const o of own)o.dispose()}
  }
}

/** A white trumpet with a blue window in each end, on crossed wires. */
function hangingLamp(m:StationBatch,s:number,at:(s:number,r:number,h:number)=>Point){
  const PARTS=12,LONG=4.4,half=(u:number)=>.27+.27*Math.abs(2*u-1)**2.2
  const ring=[[-1,-1],[1,-1],[1,1],[-1,1]] as const
  const corner=(u:number,x:number,y:number)=>at(s+(u-.5)*LONG,x*half(u),LAMP+y*half(u)*1.12)
  for(let k=0;k<PARTS;k++)for(let j=0;j<4;j++){
    const [a,b]=ring[j],[c,d]=ring[(j+1)%4],u=k/PARTS,v=(k+1)/PARTS
    m.glow.quad(corner(v,a,b),corner(v,c,d),corner(u,c,d),corner(u,a,b),j===0?0xffffff:j===2?0xd8dbe0:k%2?0xeef1f6:0xe4e8ef)
  }
  for(const end of [0,1]){
    const out=end?.012:-.012
    for(const [size,colour,off] of [[1,0xc9cdd2,0],[.72,0xeaf0ff,1],[.56,0x3f55ff,2],[.3,0x9db0ff,3]] as const){
      const [a,b,c,d]=ring.map(([x,y])=>at(s+(end-.5)*LONG+out*off,x*half(end)*size,LAMP+y*half(end)*1.12*size))
      if(end)m.glow.quad(d,c,b,a,colour)
      else m.glow.quad(a,b,c,d,colour)
    }
  }
  for(const e of [-1,1])for(const side of [-1,1]){
    m.beam(at(s+e*1.5,0,LAMP+.4),at(s+e*2.4,side*2.3,ceiling(2.3)),.028,.028,toned(0xb9bdbf,1.6))
    m.beam(at(s+e*1.5,side*.3,LAMP-.1),at(s+e*1.5,side*.3,ceiling(.3)),.03,.03,toned(0xb9bdbf,1.4))
  }
  m.lamp(at(s,0,LAMP-.6),15,95)
  m.lamp(at(s+LAMPS/2,0,LAMP-.6),13,60)
}
