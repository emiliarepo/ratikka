import {Mesh,PlaneGeometry,type Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {end,run,type Run} from './airport-plan.js'
import type {AviapolisPrint} from './aviapolis-print.js'
import {RED,TALL} from './lentoasema-access.js'
import {toned} from './lentoasema-finish.js'
import {noise} from '../metro/finnoo/rock.js'
import {boardMaterial,platformBoard} from './platform-boards.js'
import type {RingKit} from './ring-kit.js'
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

/** Stained concrete: paler and darker clouds of red. */
const stain=(s:number,h:number)=>1.55+.6*noise(s*.5+h*.2,h*.7)-.03*h
/** One wall of red concrete along a run, from `low` to `high` at each place, a panel at a time. */
function redWall(kit:RingKit,p:Run,r:number,from:number,to:number,low:(s:number)=>number,high:(s:number)=>number){
  const n=Math.max(1,Math.round((to-from)/1.6))
  for(let k=0;k<n;k++){
    const a=from+(to-from)*k/n,b=from+(to-from)*(k+1)/n,[al,ah,bl,bh]=[low(a),high(a),low(b),high(b)]
    kit.cast.sheet([xyz(p,r,al,a),xyz(p,r,bl,b),xyz(p,r,bh,b),xyz(p,r,ah,a)],[[a,al],[b,bl],[b,bh],[a,ah]],RED,
      [stain(a,al),stain(b,bl),stain(b,bh),stain(a,ah)])
  }
}
/** Red concrete beside the escalators at the platform, and the steel gate before them. */
export function redWell(m:StationBatch,kit:RingKit<AviapolisPrint>,p:Run,north:boolean){
  const slope=p.rise/p.length,head=(s:number)=>s*slope+PARAPET
  for(const side of [-1,1]){
    const r=side*WELL
    redWall(kit,p,r,0,p.length+.3,()=>0,s=>Math.min(head(s),p.rise+PARAPET))
    m.beam(xyz(p,r,head(0),0),xyz(p,r,head(p.length),p.length),.2,.09,steel)
  }
  kit.cast.sheet([xyz(p,-WELL,0,p.length+.3),xyz(p,WELL,0,p.length+.3),xyz(p,WELL,p.rise-.3,p.length+.3),xyz(p,-WELL,p.rise-.3,p.length+.3)],
    [[0,0],[2*WELL,0],[2*WELL,p.rise],[0,p.rise]],RED,[1.7,1.7,1.4,1.4])
  // Steel posts with a light for each direction carry a flat roof and the sign.
  for(const q of [-WELL-.1,0,WELL+.1]){
    m.axis(p,q,1.45,-.4,.24,2.9,.34,steel)
    m.axis(p,q,1.35,-.575,.2,2.7,.02,0x8f9496)
  }
  for(const side of [-1,1])m.glow.axis(p,side*.07,1.3,-.6,.07,.07,.03,side>0?0x4dff7c:0xff3a2c)
  m.axis(p,0,2.95,-.3,2*WELL+.5,.16,1.4,dark)
  kit.sign(m,p,-.5,0,3.34,2.9,.5,north?'north':'south',north?'north':'south')
}

/** A cluster of white balloons with a warm glow at the foot, hung at different heights under a roof. */
function balloons(m:StationBatch,p:LinePose,s:number,r:number,roof:number,low:number,count:number){
  const RINGS=5,SIDES=8
  for(let k=0;k<count;k++){
    const turn=k*2.4,out=.28+.3*(k%3),x=r+Math.cos(turn)*out,z=s+Math.sin(turn)*out*1.3,y=low+(k*.37)%1*Math.max(.2,(roof-low)*.45),R=.23
    const at=(i:number,j:number):Point=>{
      const v=i/RINGS*Math.PI,w=Math.sin(v)*R*(i<2?.82:1),a=j/SIDES*2*Math.PI
      return xyz(p,x+w*Math.cos(a),y-Math.cos(v)*R*1.25,z+w*Math.sin(a))
    }
    for(let i=0;i<RINGS;i++)for(let j=0;j<SIDES;j++)m.glow.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),[0xff9a5a,0xffd0a8,0xfff2e4,0xffffff,0xe9ecee][i])
    m.beam(xyz(p,x,y+R*1.2,z),xyz(p,x,roof,z),.018,.018,dark)
  }
  m.lamp(xyz(p,r,low,s),11,55)
}

/** The long way up. Bare rock and red concrete at the foot, grey concrete further up, glass and slanted steel
 * towards the lifts, a white ceiling with round lamps, and balloons where the two walls meet. */
export function tallShaft(m:StationBatch,glass:Batch,kit:RingKit<AviapolisPrint>,p:Run){
  const slope=p.rise/p.length,last=p.length-OPEN,right=LIFTS+.12,ROOF=3.62
  const tall=(s:number)=>ROOF+(TALL-ROOF)*Math.max(0,Math.min(1,(last-1-s)/6))
  const at=(s:number,r:number,h:number)=>xyz(p,r,s*slope+h,s),y=(s:number,h:number)=>s*slope+h
  const n=Math.round(last/2.4),rocky=Math.round(n*.42),l=last/n
  for(let k=0;k<n;k++){
    const a=k*l,b=(k+1)*l
    for(const [r,rock] of [[-WELL,k<rocky],[right,false]] as const){
      if(rock)continue
      kit.cast.sheet([at(a,r,-.42),at(b,r,-.42),at(b,r,tall(b)),at(a,r,tall(a))],[[a,y(a,-.42)],[b,y(b,-.42)],[b,y(b,tall(b))],[a,y(a,tall(a))]],0xf6f3ea,[1.5,1.5,1.25,1.25])
    }
    m.quad(at(a,-WELL,tall(a)),at(a,right,tall(a)),at(b,right,tall(b)-.012),at(b,-WELL,tall(b)-.012),toned(0xf4f1ea,k%2?2.5:2.65))
    // Glass between the steps and the lifts, on slanted steel.
    const q=WELL+.05,h=(s:number)=>Math.min(tall(s),TALL)
    m.beam(at(a,q,PARAPET),at(b,q,PARAPET),.14,.09,steel)
    if(k%2===0){
      m.beam(at(a,q,PARAPET),at(Math.min(last,a+3.4),q,h(Math.min(last,a+3.4))),.11,.11,dark)
      m.beam(at(a,q,h(a)),at(Math.min(last,a+1.6),q,PARAPET),.07,.07,dark)
    }
    m.beam(at(a,q,h(a)-.06),at(b,q,h(b)-.06),.1,.12,dark)
    glass.quad(at(a,q,PARAPET),at(b,q,PARAPET),at(b,q,h(b)),at(a,q,h(a)),0x9db3b0)
  }
  // Near the street the well is open, with a parapet around it in the floor of the hall.
  redWall(kit,p,-WELL,last,p.length,s=>s*slope-.42,()=>p.rise+PARAPET)
  m.beam(xyz(p,-WELL,p.rise+PARAPET,last),xyz(p,-WELL,p.rise+PARAPET,p.length),.2,.09,steel)
  redWall(kit,p,WELL+.05,last,p.length,s=>s*slope-.42,s=>s*slope+PARAPET)
  m.beam(at(last,WELL+.05,PARAPET),at(p.length,WELL+.05,PARAPET),.14,.09,steel)
  // The rock leans back behind a ledge with lamps in it.
  const L=rocky*l,cells=Math.round(L/.6),ROWS=11
  const spot=(i:number,k:number)=>{
    const s=L*i/cells,h=-.42+(tall(s)+.42)*k/ROWS,ends=Math.min(1,i*L/cells/1.5,(cells-i)*L/cells/1.5),ridge=(a:number)=>1-Math.abs(2*a-1)
    const out=.02+ends*Math.min(1,k/3)*(.3+.75*(.6*ridge(noise(s/2.6+p.x,h/2.1))+.4*ridge(noise(s/1.05+9,h/.85))))
    return {p:at(s,-WELL-out,h),s,h,out}
  }
  for(let i=0;i<cells;i++)for(let k=0;k<ROWS;k++){
    const c=[spot(i,k),spot(i+1,k),spot(i+1,k+1),spot(i,k+1)] as const
    const light=c.map(o=>{
      const lit=(1.15+2.1*Math.exp(-Math.max(0,o.h-.6)/1.5))*(1.3-.6*o.out),iron=noise(o.s/4,o.h/2.3)
      return [lit*(.9+.22*iron),lit*(.88-.06*iron),lit*(.88-.2*iron)] as const
    })
    kit.rough.sheet([c[0].p,c[1].p,c[2].p,c[3].p],[[c[0].s,c[0].h],[c[1].s,c[1].h],[c[2].s,c[2].h],[c[3].s,c[3].h]],0xffffff,light)
  }
  // Its back edges, where concrete and the hall below begin.
  for(const [s,ink] of [[L,0xf6f3ea],[0,RED]] as const)kit.cast.sheet([at(s,-WELL,-.42),at(s,-WELL-1.5,-.42),at(s,-WELL-1.5,tall(s)),at(s,-WELL,tall(s))],[[0,0],[1.5,0],[1.5,5],[0,5]],ink,[1.4,1.4,1.2,1.2])
  for(const s of [0,L])m.beam(at(s,-WELL,-.4),at(s,-WELL,tall(s)),.2,.2,steel)
  // Handrails on the walls, and round lamps in the ceiling.
  for(const r of [-WELL+.08])m.beam(at(0,r,1),at(last,r,1),.08,.06,0x9ba0a2)
  for(let s=1.8;s<last-1;s+=2.6)for(const r of [-1.5,0,1.5]){
    const x=at(s,r,tall(s)-.02)
    m.glow.post([x[0],x[1]-.16,x[2]],.13,.16,0xfff8ea,.13,8)
    const q=.12
    m.glow.quad([x[0]-q,x[1]-.161,x[2]+q],[x[0]+q,x[1]-.161,x[2]+q],[x[0]+q,x[1]-.161,x[2]-q],[x[0]-q,x[1]-.161,x[2]-q],0xffffff)
    if(!r)m.lamp(at(s,0,tall(s)-.5),11,46)
  }
  const here=(s:number):LinePose=>({...p,y:p.y+s*slope})
  for(const s of [2.6,L*.45,L+1])balloons(m,here(s),s,-1.35,tall(s),3.35,7)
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
export function streetHall(root:Group,m:StationBatch,glass:Batch,kit:RingKit<AviapolisPrint>,upper:Run,name:string){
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
    const [s,h]=outer(k),[t,g]=outer(k+1)
    // Lamps at its foot warm the metal after dark.
    const v=R*Math.PI*k/PARTS,w=v+R*Math.PI/PARTS
    kit.pierced.sheet([xyz(p,left,h,s),xyz(p,right,h,s),xyz(p,right,g,t),xyz(p,left,g,t)],[[0,v],[width,v],[width,w],[0,w]],0xb59a86)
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
  kit.sign(m,p,.6,-1.2,3.3,2.9,.5,'trains','trains')
  // Steel posts keep people in line before the steps, with a light for each direction.
  for(const r of [-2.3,0,2.3]){
    m.axis(p,r,.55,1.5,.12,1.1,.12,0xa9adaf)
    m.axis(p,r,.95,.55,.09,1.9,.09,0xa9adaf)
    m.beam(xyz(p,r,.9,.55),xyz(p,r,.5,1.5),.05,.05,0xa9adaf)
    m.glow.axis(p,r+.02,1.86,.62,.08,.08,.04,r>0?0x4dff7c:0xff3a2c)
  }
  // White balloons hang over the hall, and are seen from the street through the glass.
  for(const s of [-9,-2.5,5])balloons(m,p,s,s<0?-3.9:-1.5,height-.1,3.6,9)
  for(const u of [-1,1])m.beam(xyz(p,-1.2+u,3.6,.6),xyz(p,-1.2+u,height,.6),.05,.05,dark)
  for(const s of [-12,-4,4,10])m.lamp(xyz(p,middle,height-.4,s),13,70)
  // A parapet closes the end of the well, over the escalators.
  m.axis(p,(LIFTS-WELL)/2,PARAPET/2,-OPEN,LIFTS+WELL,PARAPET,.16,rust[1])
  m.axis(p,(LIFTS-WELL)/2,PARAPET+.04,-OPEN,LIFTS+WELL,.08,.2,steel)
  m.axis(p,(LIFTS-WELL)/2,-.35,-OPEN,LIFTS+WELL,.7,.2,rust[2])
}
