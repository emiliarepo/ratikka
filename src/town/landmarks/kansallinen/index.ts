import {ShapeUtils,Vector2} from 'three'
import {Batch,group,paint,type Point} from '../../../render/mesh.js'
import {plan,type Plan} from './plan.js'

const granite=0xa69b8a,ashlar=0xbeb6a5,sand=0xdfc9a5,brick=0x9d503b
const copper=0x405352,patina=0x76a899,shade=0x37302c,glass=0x29363c

function triangle(m:Batch,a:Point,b:Point,c:Point,color:number){
  const j=m.p.length/3
  for(const p of [a,b,c])m.vertex(p,color)
  m.i.push(j,j+1,j+2)
}

// Outward normal is on the left when walking clockwise around the surveyed ring.
function wall(m:Batch,[x,z]:Plan,[u,v]:Plan){
  const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
  const p=(s:number,y:number,d=0):Point=>[x+dx*s+dz*d,y,z+dz*s-dx*d]
  function panel(l:number,r:number,y:number,h:number,c:number,d=0){
    m.quad(p(l,y,d),p(r,y,d),p(r,h,d),p(l,h,d),c)
  }
  function arch(s:number,y:number,h:number,r:number,d=.08){
    panel(s-r,s+r,y,h,glass,d)
    for(let i=0;i<8;i++){
      const end=(j:number,w:number)=>p(s+w*Math.cos(j*Math.PI/8),h+w*Math.sin(j*Math.PI/8),d)
      triangle(m,p(s,h,d),end(i,r),end(i+1,r),shade)
      m.quad(end(i,r),end(i+1,r),end(i+1,r+.19),end(i,r+.19),i%2?sand:ashlar)
    }
    for(const a of [-1,1])panel(s+a*r-.09,s+a*r+.09,y,h,sand,d+.04)
    panel(s-.045,s+.045,y,h,granite,d+.08)
    panel(s-r-.13,s+r+.13,y-.08,y+.08,granite,d+.11)
  }
  return {p,panel,arch,len}
}

function wings(m:Batch,detail:boolean){
  for(const ring of plan)ring.forEach((a,i)=>{
    const b=ring[(i+1)%ring.length],{panel,arch,len,p}=wall(m,a,b)
    panel(0,len,9.96,15,granite)
    panel(0,len,15,19.7,ashlar)
    panel(0,len,19.7,22.6,sand)
    if(len<2.8)return
    m.beam(p(0,15),p(len,15),.25,.24,ashlar)
    const n=Math.max(1,Math.round(len/3.45))
    for(let j=0;j<n;j++){
      const s=(j+.5)*len/n
      if(ring===plan[0]&&i===29)continue
      if(ring===plan[0]&&a[0]>-4){
        arch(s,16,19.25,.74)
        panel(s-.53,s+.53,12.2,13.8,shade,.07)
        if(detail)for(const y of [12.9,17.4,18.55])panel(s-.54,s+.54,y,y+.07,granite,.21)
      }else panel(s-.67,s+.67,16,20,glass,.07)
    }
    if(detail&&ring===plan[0]&&a[0]>-5){
      for(let j=0;j<12;j++){
        const y=14+j*.46
        panel(0,len,y,y+.034,0x897f72,.032)
        for(let l=j%2?.71:1.42;l<len;l+=1.5)panel(l,l+.035,y+.034,y+.46,0x928977,.032)
      }
    }
  })
  const rings=plan.map(r=>r.map(([x,z])=>new Vector2(x,z)))
  const pts:Point[]=rings.flat().map(p=>[p.x,22.6,p.y])
  for(const [a,b,c] of ShapeUtils.triangulateShape(rings[0],rings.slice(1)))triangle(m,pts[a],pts[b],pts[c],copper)
}

// Intersecting pitched spans leave both open courts visible.
function roofs(m:Batch,detail:boolean){
  function ridge(a:Plan,b:Plan,w:number,h:number,hip=0){
    const {p,len}=wall(m,a,b)
    const left=p(hip,h),right=p(len-hip,h)
    for(const sign of [-1,1]){
      const A=p(0,22.54,w*sign),B=p(len,22.54,w*sign)
      m.quad(A,B,right,left,sign<0?0x39464a:copper)
      m.beam(A,B,.22,.21,patina)
      if(detail)for(let i=1;i<len-hip;i+=1.4){
        const r=hip+i*(len-2*hip)/len
        m.quad(p(i,22.59,w*sign),p(i+.055,22.59,w*sign),p(r+.055,h+.05),p(r,h+.05),0x516460)
      }
    }
    for(const i of [0,len]){
      const apex=i?right:left
      triangle(m,p(i,22.54,-w),p(i,22.54,w),apex,hip?copper:sand)
      for(const s of [-1,1])m.beam(p(i,22.54,w*s),apex,.23,.22,patina)
    }
  }
  ridge([-51.4,-6.8],[.2,-6.8],7.93,33.4,2)
  ridge([-10,24.53],[-10,-4],7.24,30.45)
  ridge([3.55,-54.5],[3.55,-6],7.69,33.42,3.8)
  ridge([15.12,-5.7],[.1,-5.7],6.92,32.62)
  ridge([-18.5,-53.4],[-18.5,-9],4.99,29.6,3)
  ridge([-18.5,-47.7],[4,-47.7],5.3,27.9,2)
  ridge([-35.8,-2],[-35.8,22],2.42,25.4,1)
  ridge([-36,16.58],[-15,16.58],5.08,25.1,3)
  const east=wall(m,[15.12,-12.62],[15.12,1.22])
  for(let i=-3;i<=3;i++)east.panel(6.77+i*.76,7.07+i*.76,24,28.6-Math.abs(i)*.83,shade,.08)
  east.panel(3.88,9.96,23.56,23.76,granite,.08)
  east.panel(6.79,7.05,29,31.25,granite,.08)
  east.panel(6.23,7.61,30,30.23,granite,.08)
  const gable=wall(m,[-3,24.53],[-17,24.53])
  for(let i=-4;i<=4;i++)gable.panel(6.88+i*.73,7.12+i*.73,23,26.5-Math.abs(i)*.42,shade,.06)
  gable.panel(6.9,7.1,26.7,29,granite,.07)
  gable.panel(6.3,7.7,28,28.2,granite,.07)
  for(let j=0;j<5;j++){
    const z=5+j*3.48
    triangle(m,[-4.55,24.4,z-.52],[-4.55,24.4,z+.52],[-4.55,25.36,z],sand)
    for(const s of [-1,1])triangle(m,[-4.55,24.4,z+s*.52],[-4.55,25.36,z],[-6,25.94,z],patina)
  }
}

function tower(m:Batch,detail:boolean){
  for(let side=0;side<4;side++){
    function corner(w:number,i:number):Plan{
      const corners:Plan[]=[[-w,-w],[w,-w],[w,w],[-w,w]]
      return corners[i%4]
    }
    const face=(w:number)=>wall(m,corner(w,side),corner(w,side+1))
    const {panel,p,arch}=face(2.68)
    panel(0,5.36,22.58,43.6,ashlar)
    panel(0,5.36,43.6,48.6,brick)
    for(const y of [26,32,37])panel(2.46,2.9,y,y+1.67,shade,.08)
    if(detail&&(side===1||side===2))for(let i=0;i<43;i++){
      const y=22.69+i*.48
      panel(0,5.36,y,y+.035,0x897e70,.021)
      for(let j=0;j<4;j++){
        const s=(j+.21+(i%2)*.49)*1.32
        panel(s,s+.04,y+.035,y+.48,0x968d83,.021)
      }
    }
    for(const x of [2.26,3.1])panel(x-.28,x+.28,41.6,43.55,glass,.08)
    m.beam(p(1.69,41.4,.22),p(3.67,41.4,.22),.64,.52,granite)
    for(let i=0;i<8;i++)m.beam(p(1.82+i*.25,41.46,.5),p(1.82+i*.25,42,.5),.11,.12,sand)
    for(let i=0;i<12;i++){
      const at=(j:number)=>p(2.68+.72*Math.cos(j*Math.PI/6),45.58+.72*Math.sin(j*Math.PI/6),.08)
      triangle(m,p(2.68,45.58,.08),at(i),at(i+1),shade)
      m.beam(at(i),at(i+1),.16,.16,0xc17a57)
    }
    for(let j=0;j<16;j++)panel(j*.33,j*.33+.17,47.73,48.45,0x723e31,.09)
    const belfry=face(1.79),skirt=face(2.99),cap=face(2.05)
    m.quad(skirt.p(0,48.39),skirt.p(5.98,48.39),belfry.p(3.58,53.52),belfry.p(0,53.52),copper)
    belfry.panel(0,3.58,53.52,57.4,brick)
    for(const s of [1.05,2.53])belfry.arch(s,54.24,56.04,.52)
    triangle(m,cap.p(0,57.29),cap.p(4.1,57.29),[0,68.22,0],0x42645f)
    m.beam(cap.p(0,57.29),[0,68.18,0],.09,.09,patina)
    for(const [f,y] of [[skirt,48.39],[cap,57.29]] as const)
      m.beam(f.p(0,y),f.p(f.len,y),.24,.23,shade)
    if(side===2){
      arch(2.68,22.87,24.67,.6)
      for(const s of [.4,1.15,4.21,4.96])m.beam(p(s,22.62,.12),p(s,25.9,.12),.28,.27,sand)
    }
  }
  const front=wall(m,plan[0][29],plan[0][30])
  front.arch(2.69,14.68,17.4,1.23)
  for(const s of [.46,1.03,4.35,4.92]){
    m.beam(front.p(s,14.3,.16),front.p(s,21.37,.16),.4,.44,sand)
    front.panel(s-.11,s+.11,19.1,21.22,shade,.42)
  }
  // Timber closure inside the arch during the renovation.
  for(let i=0;i<9;i++)front.panel(1.58+i*.25,1.81+i*.25,14.7,17.31,0x714832,.21)
  front.panel(1.51,3.86,15.55,15.69,0xb08a5f,.25)
  // The compiled slope has two flights separated by a shallow landing.
  // Treads follow its sampled profile and leave the walking surface alone.
  const profile=[14.7,14.7,14.7,14.52,14.12,13.66,13.2,12.82,12.66,12.57,12.47,12.2,11.86,11.52,11.39]
  let last=14.7
  for(let i=0;i<profile.length-1;i++){
    const count=Math.max(1,Math.ceil((profile[i]-profile[i+1])/.17))
    for(let j=0;j<count;j++){
      const y=profile[i]+(profile[i+1]-profile[i])*j/count
      const z=i+4+j/count,end=i+4+(j+1)/count
      const start=i+j===0?3.62:z
      m.quad([-1.85,y,start],[2.65,y,start],[2.65,y,end],[-1.85,y,end],ashlar)
      if(y<last)m.quad([-1.85,last,z],[2.65,last,z],[2.65,y,z],[-1.85,y,z],granite)
      for(const x of [-1.85,2.65])m.quad([x,y,start],[x,y,end],[x,y-.45,end],[x,y-.45,start],granite)
      last=y
    }
  }
  m.quad([-1.85,last,18],[2.65,last,18],[2.65,11.26,18],[-1.85,11.26,18],granite)
  const gallery=wall(m,plan[0][27],plan[0][28])
  for(let i=0;i<8;i++){
    const a=gallery.p(i*1.24+.32,22.26,.07)
    m.beam(a,[a[0],23.55,a[2]],.42,.51,sand)
  }
  for(const y of [20.82,22.28])m.beam(gallery.p(0,y),gallery.p(gallery.len,y),.35,.27,sand)
  const oriel:Point=[14.2,22.54,.12]
  m.post(oriel,2.07,5.1,copper,.48,8)
  for(let i=22;i<27;i++){
    const bay=wall(m,plan[0][i],plan[0][i+1])
    for(const y of [17.6,20.06])bay.panel(.19,bay.len-.19,y,y+1.85,glass,.12)
    for(const y of [17.4,19.86,22.2])m.beam(bay.p(0,y,.09),bay.p(bay.len,y,.09),.32,.19,sand)
  }
  m.post([14.2,27.64,.12],.48,1.55,patina,.01,8)
}

export function createKansallinen(quality:number){
  const root=group('Kansallismuseo'),m=new Batch(),stone=paint()
  root.position.set(-777.3,0,-561.3)
  root.rotation.y=Math.atan2(.454,.891)
  wings(m,quality>0)
  roofs(m,quality>0)
  tower(m,quality>0)
  m.add(root,stone,'Kansallismuseo · Mannerheimintie 34',true)
  return {group:root,update(night:number){
    stone.emissive.setHex(0xe5edff).multiplyScalar(.05*night)
  },dispose(){
    root.removeFromParent()
    root.userData.dispose()
    stone.dispose()
  }}
}
