import {Mesh,PlaneGeometry,type Group} from 'three'
import {xyz,type Batch,type Point} from '../../render/mesh.js'
import {end,run,type Run} from './airport-plan.js'
import {boardMaterial,platformBoard} from './platform-boards.js'
import {glowing,type StationBatch} from './station-batch.js'

// The architect's photographs give red concrete beside the escalators, glass over it, and street
// halls with white sides, a long round-ended window and a ringed metal back.
const rust=[0x8b5543,0x845040,0x925b47,0x7c4b3b],steel=0x55595a,dark=0x33383a,white=0xe8e6de
// Lit surfaces inside, seen through the glass after dark.
const pale=0xe4e0d4,lit=0xc8c1aa
// Where the escalators stand, and the way that also holds the two sloping lifts.
export const WELL=2.4,LIFTS=7
// How far a street hall reaches behind and in front of the top step, and to its sides.
export const HALL={back:-17,front:12.4,left:-5.1,right:8.7,height:5.5}
/** The well stays open this far down from the top step. */
export const OPEN=8.7
const PARAPET=1.1

/** Red concrete walls beside a bank of escalators, a metre and a half to a panel. */
export function wellWalls(m:StationBatch,p:Run,shaft:boolean){
  const n=Math.round(p.length/1.5),slope=p.rise/p.length
  const foot=(s:number)=>shaft?s*slope-.42:0
  // Inside a street hall the walls stop at a parapet above the floor.
  const head=(s:number,side:number)=>{
    const low=s*slope+PARAPET
    return !shaft||side>0?low:Math.max(low,Math.min(s*slope+3.8,p.rise+PARAPET))
  }
  for(const side of [-1,1]){
    const r=side*WELL
    for(let k=0;k<n;k++){
      const a=k*p.length/n,b=(k+1)*p.length/n
      m.quad(xyz(p,r,foot(a),a),xyz(p,r,foot(b),b-.025),xyz(p,r,head(b,side),b-.025),xyz(p,r,head(a,side),a),rust[(k*k+k+(side>0?1:0))%4])
      m.beam(xyz(p,r,head(a,side),a),xyz(p,r,head(b,side),b),.16,.08,steel)
      // The joints between the panels are dark, and not open to the outside.
      const back=r+side*.05
      m.quad(xyz(p,back,foot(a),a),xyz(p,back,foot(b),b),xyz(p,back,head(b,side),b),xyz(p,back,head(a,side),a),dark)
    }
  }
  if(!shaft){
    // The wall across the back, under the landing.
    for(let k=0;k<3;k++)m.quad(xyz(p,-WELL+k*1.6,0,p.length+.3),xyz(p,-WELL+k*1.6+1.575,0,p.length+.3),
      xyz(p,-WELL+k*1.6+1.575,p.rise-.3,p.length+.3),xyz(p,-WELL+k*1.6,p.rise-.3,p.length+.3),rust[k])
    for(const side of [-1,1])m.quad(xyz(p,side*WELL,0,p.length),xyz(p,side*WELL,0,p.length+.3),xyz(p,side*WELL,p.rise,p.length+.3),xyz(p,side*WELL,p.rise,p.length),rust[0])
    return
  }
  const last=p.length-OPEN,at=(s:number,r:number,h:number)=>xyz(p,r,s*slope+h,s)
  m.glow.quad(at(last,-WELL,3.66),at(last,WELL+.3,3.66),at(0,WELL+.3,3.66),at(0,-WELL,3.66),pale)
  // The sloping lifts run in tubes of their own. A strip closes the gap from their roof to the ceiling.
  m.glow.quad(at(last,WELL+.3,2.3),at(0,WELL+.3,2.3),at(0,WELL+.3,3.66),at(last,WELL+.3,3.66),lit)
  // The ceiling of the shaft ends above the ceiling of the hall below.
  m.glow.quad(at(0,WELL+.3,3.3),at(0,-WELL,3.3),at(0,-WELL,3.7),at(0,WELL+.3,3.7),pale)
  m.beam(at(0,-WELL+.12,3.3),at(last,-WELL+.12,3.3),.1,.08,glowing)
  for(let s=3;s<last;s+=6)m.beam(at(s,-WELL,3.6),at(s,WELL+.3,3.6),.1,.09,steel)
}

/** The landing above the platform hangs in the hall behind glass. */
export function landingGlass(m:StationBatch,glass:Batch,p:Run,opening:(x:number,z:number)=>boolean){
  const length=p.length+7.6,top=p.rise+3.55
  function side(a:Point,b:Point){
    const q=run(a,b),n=Math.max(1,Math.round(q.length/1.4))
    for(let i=0;i<n;i++){
      const s=i*q.length/n,e=(i+1)*q.length/n,[x,,z]=xyz(q,0,0,(s+e)/2)
      if(opening(x,z))continue
      m.axis(q,0,PARAPET/2-.2,(s+e)/2,.12,PARAPET+.4,e-s-.02,rust[i%4])
      glass.quad(xyz(q,0,PARAPET,s),xyz(q,0,PARAPET,e),xyz(q,0,3.5,e),xyz(q,0,3.5,s),0x9db3b0)
      for(const at of [s,e])m.axis(q,0,1.75,at,.09,3.5,.09,dark)
      for(const h of [PARAPET+.04,2.4,3.5])m.axis(q,0,h,(s+e)/2,.1,.08,e-s,dark)
    }
  }
  const corner=(r:number,s:number)=>xyz(p,r,p.rise,s)
  side(corner(-4,p.length),corner(-4,length));side(corner(4,length),corner(4,p.length))
  side(corner(-4,length),corner(4,length))
  side(corner(4,p.length),corner(WELL,p.length));side(corner(-WELL,p.length),corner(-4,p.length))
  // A white ceiling over the landing, a slab under it and two columns to the platform.
  m.glow.quad(xyz(p,-4,top,length),xyz(p,4,top,length),xyz(p,4,top,p.length),xyz(p,-4,top,p.length),pale)
  m.quad(xyz(p,-4,top+.2,p.length),xyz(p,4,top+.2,p.length),xyz(p,4,top+.2,length),xyz(p,-4,top+.2,length),0x5b5f60)
  m.axis(p,0,p.rise-.2,p.length+3.8,8.1,.3,7.6,0x8b867c)
  for(const r of [-3.3,3.3])m.axis(p,r,(p.rise-.3)/2,p.length+.6,.28,p.rise-.3,.28,steel)
}

/** The name on the glass, and the smaller words after it. */
const lettering=()=>{
  const material=boardMaterial(1024,220,c=>{
    c.fillStyle='rgba(226,232,226,.9)'
    c.font='178px Arial'
    c.fillText('Aviapolis',8,172)
    c.font='40px Arial'
    for(const [i,line] of ['Rautatieasema','Järnvägsstation','Railway station'].entries())c.fillText(line,730,82+i*46)
  })
  material.transparent=true
  material.depthWrite=false
  return material
}

/** A street hall. Its frame starts at the top step and points towards the doors. */
export function streetHall(root:Group,m:StationBatch,glass:Batch,upper:Run,name:string){
  const {back,front,left,right,height}=HALL,p=run(end(upper),end(upper,0,1)),middle=(left+right)/2,width=right-left
  const PARTS=14,R=height/2,centre=back+5.4,ROUND=2.12,mid=2.62
  const angle=(k:number)=>Math.PI*(k/PARTS-.5)
  // The round back as seen from the side, and the round end of the window.
  const outer=(k:number):[number,number]=>[back-R*Math.cos(angle(k)),R+R*Math.sin(angle(k))]
  const inner=(k:number):[number,number]=>[centre-ROUND*1.25*Math.cos(angle(k)),mid+ROUND*Math.sin(angle(k))]
  for(const r of [left,right]){
    const out=Math.sign(r)*.12
    const at=([s,h]:[number,number],o=out)=>xyz(p,r+o,h,s)
    const wall=(a:[number,number],b:[number,number],c:[number,number],d:[number,number])=>{
      m.quad(at(a),at(b),at(c),at(d),white)
      const inside=[a,b,c,d].map(q=>at(q,-out)) as [Point,Point,Point,Point]
      if(r<0)inside.reverse()
      m.glow.quad(...inside,lit)
    }
    for(let k=0;k<PARTS;k++){
      const a=inner(k),b=inner(k+1)
      wall(outer(k),outer(k+1),b,a)
      // The reveal of the window and the steel edge of the round back.
      m.quad(at(a),at(b),at(b,-out),at(a,-out),dark)
      m.beam(at(outer(k),out*1.3),at(outer(k+1),out*1.3),.2,.16,steel)
      glass.quad(at(a,0),at(b,0),at([centre,b[1]],0),at([centre,a[1]],0),0x7f9c9a)
    }
    const top=mid+ROUND,low=mid-ROUND
    wall([centre,top],[front,top],[front,height],[centre,height])
    m.axis(p,r,low/2-.15,(back+front)/2,.3,low+.3,front-back,0x6e6f6c)
    glass.quad(at([centre,low],0),at([front,low],0),at([front,top],0),at([centre,top],0),0x7f9c9a)
    const posts=Math.round((front-centre)/1.9)
    for(let i=0;i<=posts;i++)m.axis(p,r,mid,centre+(front-centre)*i/posts,.1,2*ROUND,.12,dark)
    for(const h of [low+.05,1.55,3.35,top-.05])m.axis(p,r,h,(centre-1.5+front)/2,.11,.09,front-centre+1.5,dark)
    const words=new PlaneGeometry(8.4,1.8),ink=lettering(),face=new Mesh(words,ink)
    face.position.set(...xyz(p,r+Math.sign(r)*.09,2.7,front-5.1))
    face.rotation.y=Math.atan2(-Math.sign(r)*p.tz,Math.sign(r)*p.tx)
    face.userData.dispose=()=>{words.dispose();ink.map?.dispose();ink.dispose()}
    root.add(face)
    // Seats of black stone in front of the window.
    m.glow.axis(p,r*.55,height-.09,(back+front)/2+2,.14,.05,front-back-8,glowing)
  }
  // The back is a half tube of dark perforated metal with steel rings.
  for(let k=0;k<PARTS;k++){
    const [s,h]=outer(k),[t,g]=outer(k+1),level=k%2?0x5f5148:0x68594f
    m.quad(xyz(p,left,h,s),xyz(p,right,h,s),xyz(p,right,g,t),xyz(p,left,g,t),level)
    m.glow.quad(xyz(p,left,g,t+.25),xyz(p,right,g,t+.25),xyz(p,right,h,s+.25),xyz(p,left,h,s+.25),lit)
    for(let i=0;i<=7;i++){
      const r=left+width*i/7
      m.beam(xyz(p,r,h,s-.05),xyz(p,r,g,t-.05),.09,.1,0x9a958c)
    }
    m.beam(xyz(p,left,h,s-.03),xyz(p,right,h,s-.03),.04,.04,0x4c423c)
  }
  for(let i=0;i<7;i++){
    // Uplights at the foot of the metal back.
    const at=xyz(p,left+width*(i+.5)/7,.16,back-R*.62)
    m.axis({...p,x:at[0],z:at[2]},0,.1,0,.3,.14,.2,dark)
    if(i%3===0)m.lamp(xyz(p,left+width*(i+.5)/7,.8,back-R-.5),6,16)
  }
  // The roof thins out to a point over the doors.
  const tip=front+4.4,roof=height+.3
  m.quad(xyz(p,left-.3,roof,back),xyz(p,right+.3,roof,back),xyz(p,right+.3,roof,front),xyz(p,left-.3,roof,front),0x8f9391)
  m.quad(xyz(p,left-.3,roof,front),xyz(p,right+.3,roof,front),xyz(p,right+.3,roof+.12,tip),xyz(p,left-.3,roof+.12,tip),0x8f9391)
  m.glow.quad(xyz(p,left-.3,roof,tip),xyz(p,right+.3,roof,tip),xyz(p,right+.3,height-.05,front),xyz(p,left-.3,height-.05,front),0xb9b5aa)
  m.glow.quad(xyz(p,left,height-.06,front),xyz(p,right,height-.06,front),xyz(p,right,height-.06,back),xyz(p,left,height-.06,back),0xcfcaba)
  for(const r of [left-.3,right+.3]){
    m.quad(xyz(p,r,height-.05,back),xyz(p,r,height-.05,front),xyz(p,r,roof,front),xyz(p,r,roof,back),white)
    m.quad(xyz(p,r,height-.05,front),xyz(p,r,roof,tip),xyz(p,r,roof+.12,tip),xyz(p,r,roof,front),white)
  }
  m.quad(xyz(p,left-.3,roof,tip),xyz(p,right+.3,roof,tip),xyz(p,right+.3,roof+.12,tip),xyz(p,left-.3,roof+.12,tip),white)
  m.axis(p,middle+1,roof+.9,back+9,6.4,1.8,7.5,0x565a5a)
  // Glass doors under the canopy, with a gap in the middle.
  for(const [a,b] of [[left,-2.65],[2.65,right]]){
    glass.quad(xyz(p,a,.1,front),xyz(p,b,.1,front),xyz(p,b,height,front),xyz(p,a,height,front),0x7f9c9a)
    for(const h of [.12,1.55,3.2])m.axis(p,(a+b)/2,h,front,b-a,.1,.1,dark)
    const n=Math.round((b-a)/1.5)
    for(let i=0;i<=n;i++)m.axis(p,a+(b-a)*i/n,height/2,front,.1,height,.12,dark)
  }
  glass.quad(xyz(p,-2.65,3.2,front),xyz(p,2.65,3.2,front),xyz(p,2.65,height,front),xyz(p,-2.65,height,front),0x7f9c9a)
  m.axis(p,0,3.2,front,5.3,.14,.12,dark)
  platformBoard(root,m,p,0,3.75,front+.3,'J','Aviapolis',name)
  platformBoard(root,m,p,-1.2,3.3,.6,'↓','Raiteet 1–2','Spår · Tracks')
  for(const u of [-1,1])m.beam(xyz(p,-1.2+u,3.6,.6),xyz(p,-1.2+u,height,.6),.05,.05,dark)
  for(const s of [-12,-4,4,10])m.lamp(xyz(p,middle,height-.4,s),13,70)
  // A parapet closes the end of the well, over the escalators.
  m.axis(p,(LIFTS-WELL)/2,PARAPET/2,-OPEN,LIFTS+WELL,PARAPET,.16,rust[1])
  m.axis(p,(LIFTS-WELL)/2,PARAPET+.04,-OPEN,LIFTS+WELL,.08,.2,steel)
  m.axis(p,(LIFTS-WELL)/2,-.35,-OPEN,LIFTS+WELL,.7,.2,rust[2])
}
