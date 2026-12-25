import type {Group,Material} from 'three'
import {paint,xyz,type Batch,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {noise} from '../metro/finnoo/rock.js'
import {entrances} from './airport-plan.js'
import {onBend,polishedConcrete} from './aviapolis-finish.js'
import type {AviapolisPrint} from './aviapolis-print.js'
import {Sheets,toned,type Corners} from './lentoasema-finish.js'
import type {RingKit} from './ring-kit.js'
import {layFloor} from './slabs.js'
import {StationBatch} from './station-batch.js'
import {VAULT,endWall,frames} from './vault.js'

// Photographs of 2015–2022 give the sprayed vault behind steel arches, the white ceiling on thin rods over the
// platform, the light boxes with red ends, the blue information walls and the shelters of pierced steel and glass.
// HSL's map of July 2026 gives the order of the furniture. Heights are judged from the photographs.
const RISE=13.9,PLATFORM=.55
// Half the width of the white ceiling, and its height in the middle and at the edges.
const CEILING=7.6,HIGH=11.6,LOW=9.7
// Steel arches between two points of the centreline, and rows of the vault from its foot to its crown.
const QUARTERS=4,ROWS=18
/** The arches stand this far in from the vault. */
const ARCH=.62
/** Light that a wall and a ceiling take from the room, so that a paint of 1 means what it shows. */
const WALL=.52,UNDER=.32
const steel=0xa9abaa,dark=0x26292b,lamp=0xfff3dc,black=0x22262a
/** Where the light boxes hang: every second point from here to there, to the left and to the right in turn. */
const BOXES={from:15,to:34,out:2.9,height:6.1}

const ceiling=(r:number)=>HIGH-(HIGH-LOW)*(r/CEILING)**2
/** A place on the vault: an angle from the floor of one side, and how far in from it. */
const vault=(angle:number,into=0):[r:number,h:number]=>[(VAULT-into)*Math.cos(angle),1.2+(RISE-into)*Math.sin(angle)]

/** A white lamp shaped like a wave, with a red window in each end. */
function lightBox(m:StationBatch,p:LinePose,r:number){
  const LENGTH=5,PARTS=8,half=.42,h=6.1
  const at=(k:number,x:number,y:number):Point=>{
    const u=k/PARTS
    return xyz(p,r+x+.16*Math.sin(u*2*Math.PI),h+y+.2*Math.sin(u*2*Math.PI+.9),(u-.5)*LENGTH)
  }
  const ring=[[-half,-half],[half,-half],[half,half],[-half,half]] as const
  for(let k=0;k<PARTS;k++)for(let j=0;j<4;j++){
    const [a,b]=ring[j],[c,d]=ring[(j+1)%4]
    m.glow.quad(at(k+1,a,b),at(k+1,c,d),at(k,c,d),at(k,a,b),toned(0xfff6e8,j===0?2.6:j===2?1:1.7))
  }
  for(const k of [0,PARTS])for(const [size,off,colour] of [[1,0,0xd8d0c6],[.6,.012,0xc65345],[.4,.02,0xf0b9a6]] as const){
    const s=k?off:-off
    const [a,b,c,d]=ring.map(([x,y])=>{
      const q=at(k,x*size,y*size)
      return [q[0]+p.tx*s,q[1],q[2]+p.tz*s] as Point
    })
    if(k)m.glow.quad(d,c,b,a,colour)
    else m.glow.quad(a,b,c,d,colour)
  }
  for(const k of [1,PARTS-1])for(const lean of [-1,1]){
    const [x,y,z]=at(k,lean*half*.8,half),top=xyz(p,r+lean*1.5,ceiling(r+lean*1.5),(k/PARTS-.5)*LENGTH+(k===1?-.5:.5))
    m.beam([x,y,z],top,.03,.03,toned(0xb9bdbf,1.5))
  }
  m.lamp(xyz(p,r,h-half-.1),14,85)
}

export function* aviapolis(points:Point[],root:Group,structures:Batch[],floor:Batch,material:ReturnType<typeof paint>,bores:Point[][],kit:RingKit<AviapolisPrint>,keepOut?:(m:Material)=>void):
  Generator<undefined,{blocked:(x:number,z:number)=>boolean,dispose():void},void>{
  const m=new StationBatch(),poses=frames(points),{cast,print,printed}=kit
  /** A place part of the way between two points of the centreline. */
  function at(i:number):LinePose{
    const n=Math.min(poses.length-2,Math.floor(i)),u=i-n,a=poses[n],b=poses[n+1]
    const mix=(k:'x'|'y'|'z'|'tx'|'tz')=>a[k]+(b[k]-a[k])*u,length=Math.hypot(mix('tx'),mix('tz'))
    return {x:mix('x'),y:mix('y'),z:mix('z'),tx:mix('tx')/length,tz:mix('tz')/length}
  }
  const bend=(p:LinePose)=>onBend(p.x,p.z).along
  const banks=entrances.filter(e=>e.station==='Aviapolis').map(e=>e.platform)
  // The ceiling ends where the landings above the escalators begin.
  const under=(p:LinePose)=>banks.every(b=>(p.x-b.x)*b.tx+(p.z-b.z)*b.tz<b.length-.4)
  const quarters=(poses.length-1)*QUARTERS,inside=Array.from({length:quarters+1},(_,n)=>under(at(n/QUARTERS)))
  const [from,to]=[inside.indexOf(true),inside.lastIndexOf(true)].map(n=>bend(at(n/QUARTERS)))
  const first=bend(at(BOXES.from+.2)),step=bend(at(BOXES.from+4.2))-first

  const concrete=polishedConcrete(poses[20].y+PLATFORM,{first,step,out:BOXES.out,height:poses[20].y+BOXES.height},[from,to]),deck=floor.add(root,concrete,'Laiturikiveys')
  if(deck)layFloor(deck,poses[20].tx,poses[20].tz,1.6)
  const ways=bores.map((path,i)=>frames(path).at(i<2?-1:0)!)
  endWall(m,poses[0],RISE,ways.slice(0,2),0x5b574f,0x5b574f)
  endWall(m,poses.at(-1)!,RISE,ways.slice(2),0x5b574f,0x5b574f)

  // Sprayed concrete, smooth in long strokes. Lamps in the ledge light its foot.
  const spray=new Sheets(4.2,2.1),stone=paint({map:kit.rock})
  keepOut?.(stone)
  const row=(k:number)=>k===0?0:(k-1)/(ROWS-1)*Math.PI/2
  const glowAt=(s:number,k:number,open:boolean)=>{
    const h=k?vault(row(k))[1]:0
    const foot=.85*Math.exp(-Math.max(0,h-.6)/1.9),high=(open?.3:.62)*Math.exp(-(((h-6.2)/4.4)**2))
    return 2.9*(.1+foot*.6+high*.8)*(.84+.32*noise(s/3.3,k*.7))
  }
  const arcs=[.06,.16,.27,.39,.52,.65,.78,.92,1.06,1.2]
  for(let n=0;n<quarters;n++){
    if(n%2===0)yield
    const a=at(n/QUARTERS),b=at((n+1)/QUARTERS),covered=inside[n]&&inside[n+1],sa=bend(a),sb=bend(b)
    m.stripe(a,b,-VAULT,VAULT,-.47,0x35353a)
    for(const side of [-1,1]){
      const on=(p:LinePose,angle:number,into=0)=>{const [r,h]=vault(angle,into);return xyz(p,side*r,h)}
      for(let k=0;k<ROWS;k++){
        // The white ceiling hides the crown of the vault.
        if(covered&&row(k)>1.2)continue
        const low=(p:LinePose)=>k?on(p,row(k)):xyz(p,side*VAULT,-.47),v=k*1.2
        spray.sheet([low(a),low(b),on(b,row(k+1)),on(a,row(k+1))],[[sa,v],[sb,v],[sb,v+1.2],[sa,v+1.2]],0xdce6f0,
          [glowAt(sa,k,!covered),glowAt(sb,k,!covered),glowAt(sb,k+1,!covered),glowAt(sa,k+1,!covered)])
      }
      // An arch of pale steel, with its foot on the ledge.
      const line:[number,number][]=[[VAULT-1.35,.42],...arcs.map(v=>vault(v,ARCH))]
      for(let k=1;k<line.length;k++){
        const [r0,h0]=line[k-1],[r1,h1]=line[k],shade=k<3?1.3:k<5?1.05:k<8?.8:.6
        const l=Math.hypot(r1-r0,h1-h0),u=(h1-h0)/l*.3,v=(r1-r0)/l*-.3
        m.quad(xyz(a,side*r0,h0,-.09),xyz(a,side*r0,h0,.09),xyz(a,side*r1,h1,.09),xyz(a,side*r1,h1,-.09),toned(steel,shade*1.3))
        m.quad(xyz(a,side*r0,h0),xyz(a,side*(r0+u),h0+v),xyz(a,side*(r1+u),h1+v),xyz(a,side*r1,h1),toned(steel,shade*.62))
      }
      for(const v of [.27,.52,.78,1.06])m.beam(on(a,v,ARCH-.12),on(b,v,ARCH-.12),.05,.09,toned(steel,v<.6?.75:.5))
      // A low concrete ledge follows the wall, with small lights in it.
      const inner=side*(VAULT-1.75),r=side*VAULT
      cast.sheet([xyz(a,inner,-.47),xyz(b,inner,-.47),xyz(b,inner,.42),xyz(a,inner,.42)],[[sa,0],[sb,0],[sb,.9],[sa,.9]],toned(0xf3efe6,.62))
      cast.sheet([xyz(a,inner,.42),xyz(b,inner,.42),xyz(b,r,.42),xyz(a,r,.42)],[[sa,1],[sb,1],[sb,2.75],[sa,2.75]],toned(0xf3efe6,.62))
      const [x,y,z]=xyz(a,inner+side*.32,.435),q=.11
      m.glow.quad([x-q,y,z+q],[x+q,y,z+q],[x+q,y,z-q],[x-q,y,z-q],lamp)
      // One thin line of light runs the length of the vault.
      m.glow.beam(xyz(a,side*12.2,5.1),xyz(b,side*12.2,5.1),.06,.09,lamp)
      m.beam(xyz(a,side*12.26,5.2),xyz(b,side*12.26,5.2),.16,.08,dark)
      // Boards on the arches, four bays long, with the name or the map of the line. One bay stays free after them.
      const part=n%6
      if(part<4){
        const low=(p:LinePose)=>xyz(p,side*11.98,1.3),high=(p:LinePose)=>xyz(p,side*12.12,2.12)
        m.quad(high(a),high(b),xyz(b,side*12.42,2.12),xyz(a,side*12.42,2.12),0xc9ccce)
        m.quad(low(a),low(b),xyz(b,side*12.38,1.32),xyz(a,side*12.38,1.32),0x6f7476)
        const name:AviapolisPrint=Math.floor(n/6)%2?side<0?'lineP':'lineI':'names',l=part/4
        const [u,v]=side>0?[b,a]:[a,b],cell=side<0?printed(name,l,l+.25):printed(name,.75-l,1-l)
        print.sheet([low(u),low(v),high(v),high(u)],cell,toned(0xffffff,1.02))
      }
    }
    if(!covered)continue
    // The white ceiling: smooth panels, brightest over the light boxes.
    const white=(s:number,r:number)=>{
      const t=(s-first)/step+(r>0?.5:0),d=(t-Math.round(t))*step
      return (.47+.55*Math.exp(-((d/3.6)**2)-(((Math.abs(r)-BOXES.out)/2.6)**2))-.14*(r/CEILING)**2+.05*noise(s/2,r))/UNDER
    }
    const COLUMNS=12,l=(j:number)=>(j/COLUMNS*2-1)*CEILING
    for(let j=0;j<COLUMNS;j++){
      const [u,v]=[l(j),l(j+1)],k=m.c.length
      m.quad(xyz(a,v,ceiling(v)),xyz(b,v,ceiling(v)),xyz(b,u,ceiling(u)),xyz(a,u,ceiling(u)),0xf4f1ea)
      const light=[white(sa,v),white(sb,v),white(sb,u),white(sa,u)]
      for(let c=0;c<12;c++)m.c[k+c]*=light[Math.floor(c/3)]
      if(j&&j%2===0)m.stripe(a,b,u-.018,u+.018,ceiling(u)-.012,toned(0x8f8c84,2.2))
      if(n%2===0)m.quad(xyz(a,u,ceiling(u)-.012,-.02),xyz(a,v,ceiling(v)-.012,-.02),xyz(a,v,ceiling(v)-.012,.02),xyz(a,u,ceiling(u)-.012,.02),toned(0x8f8c84,2.2))
      // Thin rods bend below the ceiling and carry it.
      if(n%2===1){
        const drop=(r:number)=>ceiling(r)-.34+.16*(r/CEILING)**2
        m.beam(xyz(a,u,drop(u)),xyz(a,v,drop(v)),.05,.05,toned(0x4a4d4f,1.3))
        if(j%2===0)for(const e of [-.45,.45])m.beam(xyz(a,v,drop(v)),xyz(a,v,ceiling(v),e),.028,.028,toned(0x6a6d6f,1.4))
      }
    }
    for(const side of [-1,1]){
      const r=side*CEILING
      m.quad(xyz(a,r,LOW-.02),xyz(b,r,LOW-.02),xyz(b,r+side*.05,LOW+.34),xyz(a,r+side*.05,LOW+.34),toned(0xcfccc4,1.4))
      m.beam(xyz(a,r+side*.5,LOW+.5),xyz(b,r+side*.5,LOW+.5),.42,.3,dark)
      m.beam(xyz(a,r+side*.22,LOW+.08),xyz(b,r+side*.22,LOW+.08),.1,.12,0x3b4043)
    }
  }
  yield* spray.hang(root,stone,'Aviapoliksen holvi')
  yield
  for(let i=BOXES.from;i<=BOXES.to;i+=2)lightBox(m,at(i+.2),(i%4===3?-1:1)*BOXES.out)
  yield

  const show=(name:AviapolisPrint,corners:Corners,light=1,u0=0,u1=1)=>print.sheet(corners,printed(name,u0,u1),0xffffff,[light,light,light,light])
  // Dark beams on double posts carry the signs over both sides of the platform.
  const middle=(BOXES.from+BOXES.to)/2
  for(const i of [16.9,20.3,23.6,26.9,30.2,33.4])for(const side of [-1,1]){
    const p=at(i),r=side*4.35,way=(k:number)=>k<middle?'south':'north'
    m.axis(p,r,4.62,0,3.5,.17,.17,dark)
    for(const u of [-1.55,-1.2,1.2,1.55])m.beam(xyz(p,r+u,4.6),xyz(p,r+u,ceiling(r+u)),.05,.05,dark)
    for(const u of [-1.1,1.1])m.beam(xyz(p,r+u,3.7),xyz(p,r+u,4.6),.05,.05,dark)
    // Each side of a sign shows the way out ahead.
    kit.sign(m,p,0,r,3.7,2.9,.5,i>middle?way(i):'north',i<middle?way(i):'south')
    m.names.push(xyz(p,r,3.7))
    // The last numbers hang on the near side, or they would hide the way to the lift.
    const q=at(i+(i>33?-1.2:1.2)),h=3.62
    m.beam(xyz(q,r,h),xyz(q,r,ceiling(r)),.05,.05,dark)
    kit.sign(m,q,0,r,h,.62,.62,side<0?'one':'two',side<0?'one':'two')
  }
  for(const [i,name] of [[17.6,'E'],[22.2,'D'],[27.6,'C'],[32.6,'B']] as const)for(const side of [-1,1]){
    const p=at(i),r=side*5.9
    m.beam(xyz(p,r,3.6),xyz(p,r,ceiling(r)),.05,.05,dark)
    kit.sign(m,p,0,r,3.6,.56,.56,name,name)
  }
  yield

  // From Tikkurilantie to Aviabulevardi: a blue wall, cabinets, three shelters with their seats, a cabinet, black
  // stones to sit on, the ticket machine and the other blue wall. They fill the platform between the escalators
  // in the shares that the map gives them.
  const box=(p:LinePose,r:number,w:number,h:number,l:number,ink:Ink)=>m.solid.axis(p,r,PLATFORM+h/2,0,w,h,l,ink)
  const sides=(name:AviapolisPrint,p:LinePose,s:number,out:number,low:number,tall:number,l:number,light=1,u0=0,u1=1)=>{
    for(const side of [-1,1]){
      const a=s-side*l/2,b=s+side*l/2
      show(name,[xyz(p,side*out,low,a),xyz(p,side*out,low,b),xyz(p,side*out,low+tall,b),xyz(p,side*out,low+tall,a)],light,u0,u1)
    }
  }
  function blueWall(i:number){
    const p=at(i)
    box(p,0,.86,2.7,7,0x141b52)
    m.axis(p,0,PLATFORM+2.73,0,.9,.05,7.04,0x2b3270)
    sides('wall',p,0,.436,PLATFORM+.04,2.64,6.98,.95)
    for(const way of [-1,1] as const){
      kit.facing('wallEnd',p,way*3.506,0,PLATFORM+1.36,.85,2.64,way,.95)
      m.solid.axis(p,0,PLATFORM+.62,way*3.72,.44,.72,.3,0x9ba0a2)
      kit.facing('bin',p,way*3.876,0,PLATFORM+.62,.43,.7,way,1.1)
    }
  }
  function cabinet(i:number,l:number){
    const p=at(i)
    box(p,0,1.6,2.45,l,0x3d4247)
    // Slats in a frame along the sides, flat doors at the ends and a foot of pale steel.
    m.axis(p,0,PLATFORM+.1,0,1.64,.2,l+.04,0x8d9496)
    sides('louvres',p,0,.806,PLATFORM+.21,2.22,l-.02,1.25,0,Math.min(1,l/6.4))
    for(const way of [-1,1] as const)kit.facing('panels',p,way*(l/2+.006),0,PLATFORM+1.32,1.58,2.22,way,1.25)
  }
  function stones(i:number,s:number){
    const p=at(i)
    for(const [d,r] of [[-.75,-.55],[-.7,.6],[.1,.05],[.8,-.6],[.85,.55]] as const){
      m.solid.axis(p,r,PLATFORM+.27,s+d,.55,.42,.55,black)
      m.axis(p,r,PLATFORM+.03,s+d,.5,.07,.5,0x8d9294)
    }
    m.seats.push(xyz(p,0,PLATFORM,s))
  }
  /** Pierced steel to the height of the hips and printed glass above it, around benches. One long side has a row of seats. */
  function shelter(i:number){
    const p=at(i),w=1.05,L=11.6,tall=2.6,n=5,d=L/n
    m.solid.whole(()=>{
      for(const side of [-1,1]){
        m.solid.axis(p,side*w,PLATFORM+.09,0,.12,.18,L,0x3c4144)
        m.solid.axis(p,side*w,PLATFORM+tall,0,.12,.12,L,0x34393c)
      }
      m.solid.axis(p,0,PLATFORM+1.3,0,2*w-.08,2.4,L-.1,0x2b3032)
    })
    for(let k=0;k<n;k++){
      const s=(k+.5)*d-L/2
      sides('mesh',p,s,w,PLATFORM+.18,.95,d,1.15)
      sides('frosted',p,s,w,PLATFORM+1.13,tall-1.19,d,1.2)
    }
    for(let k=0;k<=n;k++)for(const side of [-1,1])m.axis(p,side*w,PLATFORM+tall/2,k*d-L/2,.1,tall,.1,dark)
    m.glow.axis(p,0,PLATFORM+tall+.02,0,.12,.05,L-.6,lamp)
    m.axis(p,0,PLATFORM+tall+.08,0,2*w+.14,.05,L+.1,0x3a3f41)
    for(const way of [-1,1] as const){
      kit.facing('mesh',p,way*(L/2+.01),0,PLATFORM+.655,2*w,.95,way,1.15)
      kit.facing('frosted',p,way*(L/2+.01),0,PLATFORM+1.835,2*w,1.41,way,1.2)
    }
    for(const s of [-4.2,-1.4,1.4,4.2]){
      for(const side of [-1,1]){
        m.solid.axis(p,side*(w+.38),PLATFORM+.44,s,.5,.09,1.95,black)
        for(const u of [-.75,.75])m.axis(p,side*(w+.38),PLATFORM+.2,s+u,.4,.4,.08,0x3a3f42)
      }
      m.seats.push(xyz(p,w+.38,PLATFORM,s),xyz(p,-w-.38,PLATFORM,s))
    }
  }
  yield
  for(const i of [16.4,31.8])blueWall(i)
  cabinet(17.8,2.2);cabinet(19.5,6.4);cabinet(27.8,2.6)
  yield
  for(const i of [21.7,23.6,25.5])shelter(i)
  yield
  stones(29,-1.6);stones(29,1.6)
  const machine=at(30.3)
  box(machine,0,.72,1.95,.86,0x0b5aa8)
  sides('tickets',machine,0,.366,PLATFORM+.05,1.88,.85,1.25)
  yield
  const mesh=yield* m.meshing(material,'Aviapolis')
  if(mesh)root.add(mesh)
  m.clear()
  // Its light fittings are drawn with the rest of the station.
  structures.push(m)
  // Drawing stops people at the furniture. The banks have walls of their own.
  const solid=m.solid
  return {
    blocked:(x,z)=>solid.meets(x,z,poses[20].y+PLATFORM)||banks.some(b=>{
      // Concrete closes the space under the escalators, and two columns carry the landing.
      const s=(x-b.x)*b.tx+(z-b.z)*b.tz,r=(z-b.z)*b.tx-(x-b.x)*b.tz
      return s>.3&&s<b.length+.35&&Math.abs(r)<2.6||Math.abs(s-b.length-.6)<.4&&Math.abs(Math.abs(r)-3.3)<.4
    }),
    dispose(){concrete.map?.dispose();concrete.dispose();stone.dispose()}
  }
}
