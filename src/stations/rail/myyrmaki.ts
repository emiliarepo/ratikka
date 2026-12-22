import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {finite,numbers,record} from '../../core/rc.js'
import {xyz,type Batch} from '../../render/mesh.js'
import {footprint,frame,type Footprint} from './station-frame.js'
import {glowing,type StationBatch} from './station-batch.js'

type Pavilion=Footprint & {deck:number,stairs:[[number,number],[number,number]]}
export type Myyrmaki={hall:Footprint,west:Pavilion,east:Pavilion,one:Footprint,two:Footprint}
function pavilion(f:unknown):f is Pavilion{
  return footprint(f)&&'deck' in f&&finite(f.deck)&&f.deck>f.center[1]&&f.deck<f.center[1]+f.top&&
    'stairs' in f&&Array.isArray(f.stairs)&&f.stairs.length===2&&f.stairs.every((v:unknown)=>numbers(v)&&v.length===2)
}
export function myyrmakiData(v:unknown):v is Myyrmaki{
  return record(v)&&footprint(v.hall)&&pavilion(v.west)&&pavilion(v.east)&&footprint(v.one)&&footprint(v.two)
}

export function myyrmakiExit(d:Myyrmaki){
  const [x,z]=d.west.stairs[1],[east,south]=d.east.stairs[1]
  const length=Math.hypot(east-x,south-z)
  return {x:(x+east)/2,y:d.hall.center[1],z:(z+south)/2,tx:(z-south)/length,tz:(east-x)/length}
}

export function myyrmaki(d:Myyrmaki,m:StationBatch,root:Group){
  const concrete=0xa9a7a3,steel=0x424953,glass=0x527080,light=glowing,yellow=0xf9bd29
  const hall=frame(d.hall),posts:[number,number][]=[]
  const benches:((x:number,z:number)=>boolean)[]=[]
  m.axis(hall,0,4.35,0,d.hall.width,.66,d.hall.length,concrete)
  // Lower passage follows the transverse mapped footway between both stairs.
  const [x,z]=d.west.stairs[1],[east,south]=d.east.stairs[1]
  const length=Math.hypot(east-x,south-z)
  const cross={x,y:hall.y,z,tx:(east-x)/length,tz:(south-z)/length}
  const span=length-1.6
  for(const side of [-1,1]){
    const opening=side>0?3.5:0
    const wall=(span-opening)/2
    for(const end of [-1,1]){
      const gap=end===-side?3.1:0
      const centre=length/2+end*(opening/2+(wall-gap)/2)
      m.axis(cross,side*1.67,1.9,centre,.21,4.25,wall-gap,concrete)
      m.axis(cross,side*1.54,1.1,centre,.06,.23,wall-gap,0x29716b)
      m.axis(cross,side*1.54,2.1,centre,.06,.08,wall-gap,steel)
    }
    m.axis(cross,side*.95,3.54,length/2,.16,.08,span,light)
  }
  m.axis(cross,0,3.68,length/2,3.5,.19,span+.1,steel)

  const exit=myyrmakiExit(d)
  m.axis(exit,0,3.69,14.4,3.8,.22,25.5,steel)
  for(const side of [-1,1]){
    m.axis(exit,side*1.84,1.77,12.95,.18,3.74,22.65,concrete)
    m.axis(exit,side*.93,3.52,14.4,.15,.07,25.4,light)
    for(let i=0;i<36;i++){
      const s=2+i*.62
      const color=[0x08738b,0x237476,0xf2a641,0x1261a3,0x72bab6][(i+5+side)%5]
      const h=1.2+.65*Math.sin(i*.47)
      m.axis(exit,side*1.73,h/2,s,.06,h,.6,color)
      m.axis(exit,side*1.73,h+.24,s,.06,.32,.6,steel)
    }
    m.axis(exit,side*1.74,1.74,26.8,.2,3.66,.25,steel)
    m.axis(exit,side*1.74,.47,26.8,.24,.94,.29,yellow)
  }

  // The mapped roof of track 2 reaches over the train. Trim that eave back to the platform edge.
  for(const [side,wing,roof,number,trim] of [[-1,d.west,d.one,1,0],[1,d.east,d.two,2,.4]] as const){
    const p=frame(wing),plan=frame(roof),[cx,,cz]=xyz(plan,side*trim/2,0,0),q={...plan,x:cx,z:cz}
    const r=wing.width/2,l=wing.length/2,width=roof.width-trim
    const platform=wing.deck-p.y,h=platform+3.38
    // OSM heights are relative to the surrounding ground. Keep the
    // upper clear height above the fitted platform at both entrances.
    m.axis(p,0,h,0,wing.width+.24,.25,wing.length+.24,steel)
    m.axis(p,side*r,h/2,0,.24,h,wing.length,concrete)
    for(const end of [-1,1]){
      m.axis(p,0,h/2,end*l,wing.width,h,.2,concrete)
      for(let j=0;j<5;j++)m.axis(p,0,h*(j+1)/6,end*(l+.11),wing.width,.04,.034,0x807d75)
    }
    const [[ax,az],[bx,bz]]=wing.stairs
    const run=Math.hypot(ax-bx,az-bz)
    const flight={x:bx,y:p.y,z:bz,tx:(ax-bx)/run,tz:(az-bz)/run}
    const door=(ax-p.x)*p.tx+(az-p.z)*p.tz
    // Enclose the cuts at both ends while leaving the transverse landings open.
    for(const edge of [-1,1]){
      const start=edge===-1?1.54:-1.55
      const end=edge===-1?run-1.09:run+1.1
      m.axis(flight,edge*.94,h/2,(start+end)/2,.18,h,end-start,concrete)
      m.axis(flight,edge*.837,2.1,(start+end)/2,.035,.15,end-start,steel)
    }
    m.axis(flight,-3.69,h/2,run/2,.14,h,run-2.25,steel)
    m.axis(flight,-2.36,h-.19,run/2,.21,.08,run,light)
    // The lift opens onto the same transverse landing on both levels.
    m.axis(flight,0,platform+1.34,1.47,1.98,2.68,.12,steel)
    const liftDoor=(bx-p.x)*p.tx+(bz-p.z)*p.tz
    m.axis(flight,0,h/2,run+1.18,2.05,h,.14,concrete)
    m.axis(flight,0,h-.19,run/2,.2,.1,run,light)
    m.axis(flight,0,.03,0,1.82,.12,3,concrete)
    m.axis(flight,0,platform-.14,run,1.82,.27,2.18,concrete)
    m.axis(p,-side*(r-1.45),platform-.13,door,3.2,.25,2.13,concrete)
    for(let i=0;i<18;i++){
      const s=l*((i+.5)/9-1)
      if(Math.abs(s-door)<1.9||Math.abs(s-liftDoor)<1.9)continue
      m.axis(p,-side*r,platform+1.48,s,.1,3.16,wing.length/18,glass)
      m.axis(p,-side*(r+.09),platform+1.5,s-l/18,.12,3.18,.1,steel)
      m.axis(p,-side*(r+.06),platform+2.55,s,.05,.22,l/10,light)
    }
    for(let j=0;j<28;j++){
      const s=(j-13.5)*wing.length/28
      if(Math.abs(s-door)<1.9||Math.abs(s-liftDoor)<1.9)continue
      for(let k=0;k<4;k++)m.axis(p,-side*(r+.07),platform+.16+k*.26,s,.055,.25,wing.length/28-.01,
        [0x205070,0x12a6ad,0xd18c52,0x27477a,0x86b99b][(j+Math.floor(2*Math.sin(j*.6+k)) + 5)%5])
    }
    const span=roof.length/2,w=width/2
    for(const end of [-1,1]){
      const start=l+end*((p.x-q.x)*q.tx+(p.z-q.z)*q.tz)
      const length=span-start
      if(length<1)continue
      const centre=end*(start+length/2)
      const edge=side*(w-.12)
      const level=(s:number)=>platform+.0021*s
      for(const height of [.13,1.05])m.beam(xyz(q,edge,level(centre-length/2)+height,centre-length/2),
        xyz(q,edge,level(centre+length/2)+height,centre+length/2),.08,.09,steel)
      const count=Math.ceil(length/.18)
      for(let j=0;j<=count;j++){
        const s=centre-length/2+length*j/count
        m.axis(q,edge,level(s)+.55,s,.03,1,.028,0x44685d)
      }
    }
    m.axis(q,0,h,0,width,.2,roof.length,0x666d70)
    for(const edge of [-1,1]){
      m.axis(q,edge*w,h-.04,0,.09,.26,roof.length,steel)
      m.axis(q,edge*w*.78,h-.14,0,.1,.06,roof.length,light)
    }
    for(let i=0;i<=12;i++){
      const s=(span-2)*(i/6-1),x=side*.92
      m.axis(q,0,h-.23,s,width,.22,.21,steel)
      if(Math.abs(s)<20)continue
      const floor=platform+.0021*s
      m.axis(q,x,(h+floor)/2-.09,s,.24,h-floor+.18,.31,steel)
      const [px,,pz]=xyz(q,x,0,s)
      posts.push([px,pz])
      for(const edge of [-1,1]){
        m.axis(q,x+.39*edge,floor+.26,s,.055,.52,.06,yellow)
        for(const y of [.09,.52])m.axis(q,x,floor+y,s+.28*edge,.82,.055,.055,yellow)
        m.axis(q,x+.39*edge,floor+.52,s,.055,.055,.6,yellow)
      }
    }
    // Steel seats with concrete end supports between the guarded columns.
    for(const s of [-38,38]){
      const x=side*(w-.69),floor=platform+.0021*s
      for(const end of [-1,1])m.axis(q,x,floor+.19,s+end*1.04,.56,.47,.21,concrete)
      for(let j=0;j<7;j++){
        m.axis(q,x+side*(j-3)*.07,floor+.446,s,.061,.056,2.38,0x939fa5)
        m.axis(q,x+side*(.21+j*.012),floor+.52+j*.067,s,.05,.058,2.38,0x9aa9ae)
      }
      for(const offset of [-1.17,-.39,.39,1.17]){
        m.axis(q,x,floor+.67,s+offset,.45,.05,.042,steel)
        m.axis(q,x-side*.19,floor+.54,s+offset,.046,.26,.042,steel)
      }
      m.seats.push(xyz(q,x,floor,s))
      benches.push((east,south)=>Math.abs((east-q.x)*q.tx+(south-q.z)*q.tz-s)<1.43&&
        Math.abs((south-q.z)*q.tx-(east-q.x)*q.tz-x)<.53)
    }
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=192
    const c=canvas.getContext('2d')!
    c.fillStyle='#192e62'
    c.fillRect(0,0,1024,192)
    c.fillStyle='white'
    c.font='bold 143px Arial'
    c.fillText(String(number),28,148)
    c.font='bold 88px Arial'
    c.fillText('Myyrmäki',170,85)
    c.font='73px Arial'
    c.fillText('Myrbacka',170,164)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const panel=new PlaneGeometry(3.2,.6),mat=new MeshBasicMaterial({map})
    for(const end of [-1,1]){
      const s=end*38
      m.axis(q,0,h-.68,s,3.25,.65,.1,steel)
      for(const edge of [-1,1]){
        m.axis(q,edge*1.1,h-.2,s,.06,.42,.06,steel)
        const sign=new Mesh(panel,mat)
        sign.position.set(...xyz(q,0,h-.68,s+edge*.056))
        sign.rotation.y=Math.atan2(q.tx*edge,q.tz*edge)
        root.add(sign)
        if(end===1&&edge===1)sign.userData.dispose=()=>{panel.dispose();map.dispose();mat.dispose()}
      }
    }
  }
  return (x:number,z:number)=>Math.abs(z-hall.z)<60&&
    (posts.some(([a,b])=>Math.hypot(x-a,z-b)<.61)||benches.some(block=>block(x,z)))
}
