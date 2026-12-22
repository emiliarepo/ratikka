import {Mesh,PlaneGeometry,type Group,type Material} from 'three'
import {Batch,paint,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {entrances} from './airport-plan.js'
import {boardMaterial,platformBoard} from './platform-boards.js'
import {islandSigns} from './rail-signs.js'
import {layFloor,slabs} from './slabs.js'
import {StationBatch} from './station-batch.js'
import {VAULT,endWall,frames} from './vault.js'

// The architect's photographs give the ribbed concrete vault, the white ceiling over the platform,
// the light boxes with red ends and the blue information walls. The HSL diagram gives the order of
// the furniture. Heights are judged from the photographs.
const RISE=13.9,PLATFORM=.55
// Half the width of the white ceiling, and its height in the middle and at the edges.
const CEILING=7.6,HIGH=11.6,LOW=9.7
// Quarters of a step between two points of the centreline, and the vault's facets.
const QUARTERS=4,FACETS=24
const steel=0x55595a,dark=0x2f3234,navy=0x171c55,ledge=0x8d877c,lamp=0xfff3dc

/** The same place gets the same shade each time. */
const pick=(i:number,j:number)=>{
  const n=Math.sin(i*127.1+j*311.7)*43758.5453
  return n-Math.floor(n)
}
const grey=(level:number)=>Math.round(level*255)<<16|Math.round(level*249)<<8|Math.round(level*238)
const ceiling=(r:number)=>HIGH-(HIGH-LOW)*(r/CEILING)**2

/** A vertical picture on both sides of something, `out` metres from its middle. */
function pictures(root:Group,material:Material & {map?:{dispose():void}|null},w:number,h:number,p:LinePose,r:number,y:number,out:number){
  const panel=new PlaneGeometry(w,h)
  for(const side of [-1,1]){
    const face=new Mesh(panel,material)
    face.position.set(...xyz(p,r+side*out,y))
    face.rotation.y=Math.atan2(-side*p.tz,side*p.tx)
    if(side===1)face.userData.dispose=()=>{panel.dispose();material.map?.dispose();material.dispose()}
    root.add(face)
  }
}

const WALL_LENGTH=7,WALL_HEIGHT=2.75
/** The blue wall's long face: the name, two dark hatches and four lit posters. */
const wallFace=()=>boardMaterial(1400,550,c=>{
  c.fillStyle='#1a2068'
  c.fillRect(0,0,1400,550)
  c.fillStyle='#11154a'
  for(const x of [2,350,700,1050])c.fillRect(x,0,4,550)
  c.fillRect(0,430,1400,3)
  c.fillStyle='white'
  c.font='92px Arial'
  c.fillText('Aviapolis',500,118)
  c.fillStyle='#090b1c'
  for(const x of [500,650])c.fillRect(x,215,130,150)
  for(let k=0;k<4;k++){
    const x=870+k*126
    c.fillStyle='#f4f6f4'
    c.fillRect(x,165,112,236)
    c.fillStyle=k===1?'#7d3f8c':'#2f6fb0'
    c.fillRect(x,165,112,22)
    if(k===1){
      // A map with the two ways round the ring.
      c.lineWidth=5
      c.strokeStyle='#7d3f8c'
      c.beginPath()
      c.ellipse(x+56,285,34,66,.2,0,7)
      c.stroke()
      c.strokeStyle='#8fa7b8'
      c.beginPath()
      c.moveTo(x+14,370);c.lineTo(x+60,300);c.lineTo(x+98,210)
      c.stroke()
      continue
    }
    c.fillStyle='#7f8c94'
    for(let j=0;j<16;j++)c.fillRect(x+10,198+j*12,40+(j*17+k*23)%46,5)
  }
})
const endFace=()=>boardMaterial(180,550,c=>{
  c.fillStyle='#1a2068'
  c.fillRect(0,0,180,550)
  c.fillStyle='white'
  c.beginPath()
  c.arc(90,110,46,0,7)
  c.fill()
  c.fillStyle='#1a2068'
  c.font='bold 76px Georgia'
  c.textAlign='center'
  c.fillText('i',90,136)
  c.fillStyle='white'
  c.font='bold 46px Arial'
  c.fillText('1',62,230)
  c.fillText('2',118,230)
})

function informationWall(m:StationBatch,root:Group,p:LinePose){
  const y=PLATFORM+WALL_HEIGHT/2
  m.axis(p,0,y,0,.86,WALL_HEIGHT,WALL_LENGTH,navy)
  m.axis(p,0,PLATFORM+WALL_HEIGHT+.02,0,.9,.05,WALL_LENGTH+.04,0x2a3076)
  pictures(root,wallFace(),WALL_LENGTH,WALL_HEIGHT,p,0,y,.435)
  const across:LinePose={...p,tx:-p.tz,tz:p.tx}
  pictures(root,endFace(),.86,WALL_HEIGHT,across,0,y,WALL_LENGTH/2+.005)
}

/** A plain technical cabinet in dark panels. */
function cabinet(m:Batch,p:LinePose){
  m.axis(p,0,PLATFORM+1.2,0,1.5,2.4,3.2,0x3a3c3e)
  for(const s of [-.8,0,.8])for(const r of [-.755,.755])m.axis(p,r,PLATFORM+1.2,s,.012,2.3,.03,0x1f2122)
}

/** A long glass shelter with black benches along the side of track 2. */
function shelter(m:StationBatch,glass:Batch,p:LinePose){
  const half=.95,length=8.4,top=PLATFORM+2.5
  for(const r of [-half,half])for(let k=0;k<=6;k++)m.axis(p,r,PLATFORM+1.25,(k/6-.5)*length,.07,2.5,.07,dark)
  for(const r of [-half,half]){
    m.axis(p,r,top,0,.09,.12,length,dark)
    m.axis(p,r,PLATFORM+.12,0,.09,.18,length,dark)
    glass.quad(xyz(p,r,PLATFORM+.2,-length/2),xyz(p,r,PLATFORM+.2,length/2),xyz(p,r,top,length/2),xyz(p,r,top,-length/2),0xc6d6d4)
    // A frosted band at the height of the eyes keeps people from walking into the panes.
    m.axis(p,r,PLATFORM+1.45,0,.02,.16,length,0xb4bab8)
  }
  for(const s of [-length/2,length/2]){
    m.axis(p,0,top,s,2*half,.12,.09,dark)
    glass.quad(xyz(p,-half,PLATFORM+.1,s),xyz(p,half,PLATFORM+.1,s),xyz(p,half,top,s),xyz(p,-half,top,s),0xc6d6d4)
  }
  m.seats.push(xyz(p,0,PLATFORM))
  m.axis(p,-.25,PLATFORM+.46,0,.46,.07,length-.8,0x202224)
  for(let s=-3.4;s<=3.4;s+=1.7)m.axis(p,-.25,PLATFORM+.22,s,.36,.42,.08,0x2b2d2f)
  for(const s of [-2.8,0,2.8])m.axis(p,half+.42,PLATFORM+.25,s,.5,.5,1.7,0x26282a)
}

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
    m.glow.quad(at(k+1,a,b),at(k+1,c,d),at(k,c,d),at(k,a,b),j===0?0xfffaf0:j===2?0xc9c2b4:0xe9e2d5)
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
  for(const k of [1,PARTS-1]){
    const [x,y,z]=at(k,0,half)
    m.beam([x,y,z],[x,p.y+ceiling(r),z],.045,.045,dark)
  }
  m.lamp(xyz(p,r,h-half-.1),14,85)
}

export function* aviapolis(points:Point[],root:Group,structures:Batch[],floor:Batch,material:ReturnType<typeof paint>,bores:Point[][]){
  const m=new StationBatch(),panes=new Batch(),poses=frames(points)
  const sign=islandSigns('Aviapolis','Aviapolis',root,m)
  // Large pale slabs, laid along the platform.
  const stones=slabs('#aaa69d',(i,j)=>221+(i*7+j*3)%5*2,true,4),paving=paint({map:stones}),deck=floor.add(root,paving,'Laiturikiveys')
  if(deck){
    layFloor(deck,poses[20].tx,poses[20].tz,7.2)
    const release=deck.userData.dispose
    deck.userData.dispose=()=>{release();stones.dispose();paving.dispose()}
  }
  const banks=entrances.filter(e=>e.station==='Aviapolis').map(e=>e.platform)
  const ways=bores.map((path,i)=>frames(path).at(i<2?-1:0)!)
  endWall(m,poses[0],RISE,ways.slice(0,2),0x5b574f,0x5b574f)
  endWall(m,poses.at(-1)!,RISE,ways.slice(2),0x5b574f,0x5b574f)
  /** A place part of the way between two points of the centreline. */
  function at(i:number):LinePose{
    const n=Math.min(poses.length-2,Math.floor(i)),u=i-n,a=poses[n],b=poses[n+1]
    const mix=(k:'x'|'y'|'z'|'tx'|'tz')=>a[k]+(b[k]-a[k])*u,length=Math.hypot(mix('tx'),mix('tz'))
    return {x:mix('x'),y:mix('y'),z:mix('z'),tx:mix('tx')/length,tz:mix('tz')/length}
  }
  // The ceiling ends where the landings above the escalators begin.
  const under=(p:LinePose)=>banks.every(b=>(p.x-b.x)*b.tx+(p.z-b.z)*b.tz<b.length-.4)
  const quarters=(poses.length-1)*QUARTERS
  for(let n=0;n<quarters;n++){
    if(n%QUARTERS===0)yield
    const a=at(n/QUARTERS),b=at((n+1)/QUARTERS),covered=under(a)&&under(b)
    m.stripe(a,b,-VAULT,VAULT,-.47,0x4a4640)
    for(let j=0;j<FACETS;j++){
      const side=j<FACETS/2?1:-1,low=Math.min(j,FACETS-1-j)
      const shade=(.6-.014*low)*(.93+.14*pick(n,j))
      const edge=(p:LinePose,k:number,into:number)=>{
        const angle=Math.PI*k/FACETS
        return xyz(p,(VAULT-into)*Math.cos(angle),1.2+(RISE-into)*Math.sin(angle))
      }
      m.quad(edge(a,j,0),edge(a,j+1,0),edge(b,j+1,0),edge(b,j,0),grey(shade*.83))
      // The white ceiling hides the top of the vault, and no ribs are needed there.
      if(low>8)continue
      // A deep rib in every quarter, lit from the platform's side.
      const [f,g]=[.3,.62].map(u=>at((n+u)/QUARTERS)),deep=.42
      m.quad(edge(f,j,deep),edge(f,j+1,deep),edge(g,j+1,deep),edge(g,j,deep),grey(shade*1.1))
      m.quad(edge(f,j,0),edge(f,j+1,0),edge(f,j+1,deep),edge(f,j,deep),grey(shade*(side>0?1:.72)))
      m.quad(edge(g,j,0),edge(g,j+1,0),edge(g,j+1,deep),edge(g,j,deep),grey(shade*(side>0?.72:1)))
    }
    for(const side of [-1,1]){
      const r=side*VAULT,inner=side*(VAULT-1.75)
      m.quad(xyz(a,r,-.47),xyz(a,r,1.2),xyz(b,r,1.2),xyz(b,r,-.47),0x67625a)
      // A low concrete ledge follows the wall, with small lights in it.
      m.stripe(a,b,r,inner,.42,ledge)
      m.stripe(a,b,inner,inner,.42,0x6d685f,-.47)
      const [x,y,z]=xyz(a,inner+side*.32,.435),q=.11
      m.glow.quad([x-q,y,z+q],[x+q,y,z+q],[x+q,y,z-q],[x-q,y,z-q],lamp)
      // One thin line of light runs the length of the vault.
      m.glow.beam(xyz(a,side*12.35,5.1),xyz(b,side*12.35,5.1),.07,.1,lamp)
      if(n%6===2){
        const tilt=(p:LinePose,h:number)=>xyz(p,side*(VAULT-.55+(h-.5)*.12),h)
        const c=at((n+2)/QUARTERS)
        m.quad(tilt(a,.62),tilt(c,.62),tilt(c,1.95),tilt(a,1.95),0xd9d6cd)
        m.quad(tilt(a,.62),tilt(a,1.95),xyz(a,side*VAULT,1.95),xyz(a,side*VAULT,.62),steel)
        m.quad(tilt(c,.62),tilt(c,1.95),xyz(c,side*VAULT,1.95),xyz(c,side*VAULT,.62),steel)
      }
    }
    if(!covered)continue
    const bands=[-1,-.68,-.34,0,.34,.68,1].map(u=>u*CEILING)
    for(let j=1;j<bands.length;j++){
      const l=bands[j-1],r=bands[j],middle=Math.abs(l+r)/2/CEILING
      m.glow.stripe(a,b,r,l,ceiling(r),grey((.8-.17*middle*middle)*(.985+.03*pick(n>>1,j))),ceiling(l))
      if(j>1)m.stripe(a,b,l-.02,l+.02,ceiling(l)-.015,0x77736a)
      if(n%2===0)m.quad(xyz(a,l,ceiling(l)-.015),xyz(a,r,ceiling(r)-.015),xyz(a,r,ceiling(r)-.015,.045),xyz(a,l,ceiling(l)-.015,.045),0x77736a)
    }
    for(const r of [-CEILING,CEILING])m.stripe(a,b,r,r,LOW+.32,0xb8b4aa,LOW-.03)
  }
  yield
  for(let i=15;i<=34;i+=2)lightBox(m,at(i+.2),i%4===3?-2.9:2.9)
  yield
  for(const i of [18,23,28,33])sign(poses[i],ceiling(2.35))
  for(const i of [18,24,30])for(const side of [-1,1]){
    platformBoard(root,m,poses[i],side*4.38,3.54,0,side<0?'1':'2',side<0?'P  Tikkurila':'I  Myyrmäki','Helsinki · Helsingfors')
    for(const u of [-1,1])m.beam(xyz(poses[i],side*4.38+u,3.85),xyz(poses[i],side*4.38+u,ceiling(4.4)),.05,.05,dark)
  }
  yield
  const solid:{p:LinePose,half:number,length:number}[]=[]
  const stand=(i:number,half:number,length:number)=>{
    const p=at(i)
    solid.push({p,half,length:length/2})
    return p
  }
  for(const i of [16.6,31.8])informationWall(m,root,stand(i,.62,WALL_LENGTH+.4))
  for(const i of [17.7,18.6,28.9])cabinet(m,stand(i,.95,3.5))
  for(const i of [21.5,22.9,24.3])shelter(m,panes,stand(i,1.35,8.8))
  // A ticket machine stands between two rows of black blocks to sit on.
  const machine=stand(30.2,.6,6.6)
  m.axis(machine,0,PLATFORM+.95,0,.62,1.9,.8,0x1f57a6)
  for(const side of [-1,1]){
    m.glow.axis(machine,side*.315,PLATFORM+1.35,0,.012,.42,.52,0xbfd9ea)
    for(const s of [1.5,2.5])m.axis(machine,0,PLATFORM+.24,side*s,.55,.48,.62,0x26282a)
  }
  const glazing=paint({transparent:true,opacity:.3,depthWrite:false}),glass=panes.add(root,glazing,'Katosten lasit')
  if(glass){
    const release=glass.userData.dispose
    glass.userData.dispose=()=>{release();glazing.dispose()}
  }
  yield
  const mesh=yield* m.meshing(material,'Aviapolis')
  if(mesh)root.add(mesh)
  m.clear()
  // Its light fittings are drawn with the rest of the station.
  structures.push(m)
  return (x:number,z:number)=>banks.some(b=>{
    // Concrete closes the space under the escalators, and two columns carry the landing.
    const s=(x-b.x)*b.tx+(z-b.z)*b.tz,r=(z-b.z)*b.tx-(x-b.x)*b.tz
    return s>.3&&s<b.length+.35&&Math.abs(r)<2.6||Math.abs(s-b.length-.6)<.4&&Math.abs(Math.abs(r)-3.3)<.4
  })||solid.some(({p,half,length})=>Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)<half&&Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<length)
}
