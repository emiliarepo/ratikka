import {BackSide,DoubleSide,MeshStandardMaterial} from 'three'
import {Batch,group,linePose,type Point} from '../../../render/mesh.js'
import {frame,section,narrow,type Junatie,type Road,type Ramp} from './surface.js'

const concrete=0xbcb8af,asphalt=0x494c50,chalk=0xe7e6dd,web=0x797e7e
const zinc=0x94a2a3,steel=0x435256,graphite=0x303b40,fascia=0xa8a8a2
const cycle=0x75726d,walk=0x99978f

// Loft consecutive sections with the same triangulation across all levels.
// Positive lateral offsets face south. The returned helpers are local to
// this station interval, so bends share vertices even on wide flanges.
function span(mesh:Batch,a:Road|Ramp,b:Road|Ramp){
  const at=(v:number,h:number):Point=>[a[0],a[1]+h,v]
  const end=(v:number,h:number):Point=>[b[0],b[1]+h,v]
  function face(v:number,w:number,l:number,r:number,h:number,k:number,color:number){
    mesh.quad(at(v,h),at(l,k),end(r,k),end(w,h),color)
  }
  function strip(v:number,w:number,d:number,h:number,color:number){
    face(v,w,v+d,w+d,h,h,color)
  }
  function box(v:number,w:number,d:number,lo:number,hi:number,color:number){
    strip(v,w,d,hi,color)
    strip(v+d,w+d,-d,lo,color)
    face(v,w,v,w,lo,hi,color)
    face(v+d,w+d,v+d,w+d,hi,lo,color)
  }
  return {face,strip,box}
}

function roadSpan(mesh:Batch,detail:Batch,a:Road,b:Road){
  const [u,,n,l,m,r,s]=a,[end,,N,L,M,R,S]=b
  const mall=u>=-38&&end<=222
  const {face,strip,box}=span(mesh,a,b)
  const fine=span(detail,a,b)
  const merge=u>=424&&end<=435
  if(!mall){
    face(n,N,s,S,0,0,asphalt)
    face(s,S,n,N,-1.38,-1.38,0x777b79)
    for(const [v,w,sign] of [[n,N,1],[s,S,-1]]){
      const x=v+sign*.55,y=w+sign*.55
      face(v,w,v,w,-1.38,-.22,concrete)
      face(v,w,v,w,-.22,0,asphalt)
      if(!merge||sign<0)box(v,w,.55*sign,0,.89,concrete)
      box(v-sign*.15,w-sign*.15,sign*.15,-.28,-.13,steel)
      box(v-sign*.19,w-sign*.19,sign*.19,-1.36,-1.13,chalk)
      box(v-sign*.13,w-sign*.13,sign*.13,-1.13,-.32,fascia)
      if(!merge||sign<0)fine.box(x-sign*.38,y-sign*.38,sign*.18,.89,.95,chalk)
    }
    box(m-.275,M-.275,.55,0,.89,concrete)
    // Seven beams meet the ribbed end of the fixed REDI soffit.
    for(const anchor of [-1.6,4,10,16,22,28,33.85]){
      const x=n+(anchor+2)*(s-n)/37,y=N+(anchor+2)*(S-N)/37
      const d=Math.min(1.05,s-x,S-y)
      box(x,y,d,-2.36,-1.38,web)
      fine.box(x+.08,y+.08,d-.16,-2.405,-2.36,0x5c6669)
    }
  }

  // The paths continue right across the existing asphalt slab. A light
  // flush stripe separates feet and cycles. Both share the same 60 mm lift.
  for(const [v,w,p,q,dir] of [[n,N,l,L,1],[s,S,r,R,-1]]){
    const curb=dir===1&&merge?0:.55
    const foot=dir===1?1.34:1.75
    const x=v+dir*curb,y=w+dir*curb
    const t=x+dir*foot,T=y+dir*foot
    face(x,y,t,T,.06,.06,walk)
    face(t,T,p,q,.06,.06,cycle)
    strip(t,T,.094*dir,.072,chalk)
    box(p-.18,q-.18,.36,0,.49,0xbbb9b0)
    fine.box(p-.094,q-.094,.188,.66,.76,zinc)
    fine.strip(p+dir*.38,q+dir*.38,dir*.14,.021,chalk)
  }
  for(const d of [-.68,.56])fine.strip(m+d,M+d,.12,.021,chalk)
}

function markings(mesh:Batch,rows:Road[]){
  // Carry the 5 m / 12 m cadence through both seams. Include internal
  // stations so every painted strip follows the piecewise-linear deck.
  for(let u=-97;u<573;u+=12){
    if(u>=-37&&u<222)continue
    const a=section(rows,Math.max(-96,u)),b=section(rows,Math.min(573,u+5))
    const marks=[a,...rows.filter(q=>q[0]>a[0]&&q[0]<b[0]),b]
    function lanes([,, ,l,m,r]:Road){
      const t=(m-l)/12.895,w=(r-m)/12.925
      return [l+3.62*t,l+7.02*t,r-7.7*w,r-4.3*w]
    }
    for(let i=1;i<marks.length;i++){
      const left=marks[i-1],right=marks[i],line=span(mesh,left,right)
      const x=lanes(left),y=lanes(right)
      for(let j=0;j<4;j++)line.strip(x[j],y[j],.14,.025,chalk)
    }
  }
}

function rampSpan(mesh:Batch,detail:Batch,a:Ramp,b:Ramp){
  const [u,,n,s]=a,[,,N,S]=b
  const {face,strip,box}=span(mesh,a,b)
  face(n,N,s,S,0,0,cycle)
  strip(n+.2,N+.2,1.52,0.008,walk)
  strip(n+1.72,N+1.72,.1,.015,chalk)
  face(s,S,n,N,-.88,-.88,web)
  for(const [v,w,k] of [[n,N,1],[s,S,-1]]){
    face(v,w,v,w,-.88,0,concrete)
    if(k<0&&u>=424)continue
    box(v,w,k*.15,0,.24,concrete)
    const fine=span(detail,a,b)
    for(const y of [.57,1.08,1.34])fine.box(v,w,k*.1,y,y+.074,steel)
  }
}

function box(batch:Batch,u:number,v:number,w:number,d:number,lo:number,hi:number,color:number){
  batch.axis(linePose(u,(lo+hi)/2,v,0),0,0,0,d,hi-lo,w,color)
}

function rantatie(mesh:Batch,detail:Batch,{spur,bents,stairs}:Junatie){
  // Fitted continuous collision grade with individual risers and nosings.
  // The concrete cheeks also hide the shoulder of the older terrain grid.
  for(const [a,base,n,b,top,s] of stairs){
    const steps=44
    function point(t:number,v:number,h:number):Point{
      return [a+(b-a)*t,base+(top-base)*t+h,n+(s-n)*t+v]
    }
    for(let i=0;i<steps;i++){
      const lo=i/steps,hi=(i+1)/steps
      const rise=(top-base)/steps
      const side=(v:number)=>point(lo,v,rise)
      mesh.quad(side(-1.16),side(1.16),point(hi,1.16,0),point(hi,-1.16,0),concrete)
      mesh.quad(point(lo,-1.16,0),point(lo,1.16,0),side(1.16),side(-1.16),web)
      if(i%4===0)for(const k of [-1,1])detail.post(point(lo,k*1.08,0),.044,1.13,steel,.044,6)
    }
    for(const k of [-1,1]){
      const v=k*1.12
      mesh.quad(point(0,v,-4),point(0,v,.25),point(1,v,.25),point(1,v,-4),fascia)
      mesh.beam(point(0,v,.24),point(1,v,.24),.19,.16,concrete)
      detail.post(point(1,k*1.08,0),.044,1.13,steel,.044,6)
      detail.beam(point(0,k*1.08,1.12),point(1,k*1.08,1.12),.077,.077,steel)
    }
  }
  for(let i=1;i<spur.length;i++){
    const a=spur[i-1],b=spur[i],[,,n,s]=a,[,,l,r]=b
    const {box,face}=span(mesh,a,b),fine=span(detail,a,b)
    face(n,l,s,r,0,0,asphalt)
    face(s,r,n,l,-.94,-.94,web)
    for(const [x,y,k] of [[n,l,1],[s,r,-1]]){
      box(x,y,.48*k,-.94,.39,concrete)
      box(x-.06*k,y-.06*k,.06*k,-.92,-.73,graphite)
      fine.box(x+.15*k,y+.15*k,.125*k,.58,.72,zinc)
      fine.box(x+.15*k,y+.15*k,.125*k,1.05,1.16,steel)
      fine.strip(x+k*.83,y+k*.83,.14*k,.014,chalk)
      for(const d of [1.32,3.54])box(x+k*d,y+k*d,.63*k,-1.62,-.94,web)
    }
    const mid=(s+n)/2,end=(l+r)/2
    for(const d of [-.22,.08])fine.strip(mid+d,end+d,.14,.014,chalk)
  }
  for(let u=-433;u<=-269;u+=2){
    const [,y,n,s]=narrow(spur,u)
    for(const v of [n+.21,s-.21])box(detail,u,v,.085,.081,y+.39,y+1.09,steel)
  }
  for(const [u,v,y,w] of bents){
    const [,,n,s]=narrow(spur,u),mid=(n+s)/2
    box(mesh,u,v,w,w,0,y-2.27,0xa9a59e)
    box(mesh,u,mid,w+.17,8.34,y-2.30,y-1.6,concrete)
    box(detail,u,mid,w+.24,8.39,y-1.74,y-1.68,steel)
    for(const k of [-1,1]){
      detail.beam([u,y-3.45,v+k*.32],[u,y-2.14,mid+k*3.1],w-.12,.51,fascia)
    }
  }
  for(const u of [-425,-278]){
    const [,y,n,s]=narrow(spur,u)
    box(mesh,u,(n+s)/2,2,s-n,0,y-.92,concrete)
  }
}

function structure(mesh:Batch,detail:Batch,data:Junatie){
  // Hammerheads bear against the underside of the longitudinal ribs.
  // Piers continue below the water plane, including their darker collars.
  for(const [u,v,y,w,d,drop] of data.columns){
    const small=drop<2,seat=y-drop,top=seat-(small ? .46 : .84)
    box(mesh,u,v,w,d,-2,top,0xa9a59e)
    box(mesh,u,v,w*1.12,d*1.09,-2.1,1.02,0x756f69)
    box(mesh,u,v,w+.18,d+.36,top-.24,top,web)
    box(mesh,u,v,w+.36,d*(small?2.45:3.85),top,seat,concrete)
    box(detail,u,v,w+.42,d*(small?2.49:3.9),seat-.17,seat-.08,steel)
    if(!small){
      for(const sign of [-1,1]){
        box(detail,u,v+sign*(d*.5+.013),w*.62,.034,1.03,top-.25,0x938f86)
        detail.beam([u,top-1.11,v+sign*.74],[u,top+.14,v+sign*3.54],w-.09,.57,fascia)
      }
    }
  }
  // Follow the south pier of each row down to the drainage collar.
  for(const [u,v,y] of data.columns){
    const [,,,,,,s]=section(data.road,u)
    if(Math.abs(v-(s-5))>.01)continue
    box(detail,u,s+.115,.102,.26,y-1.42,y-.13,steel)
    box(detail,u,s-.19,.205,.39,y-2.27,y-1.36,web)
    detail.beam([u,y-2.17,s-.15],[u,y-2.17,s-3.70],.147,.145,steel)
    detail.post([u,-1,s-3.70],.094,y-1.15,steel,.094,6)
    for(const h of [y-4,y-6])box(detail,u,s-3.70,.21,.23,h,h+.06,zinc)
  }
  // Facing panels cover the change from bank to open viaduct. The wing
  // returns stop behind the abutment rather than sealing the underpass.
  for(const [x,lo,hi,start,stop,sign] of [[-55.65,-3,37.4,-61,-55.65,1],[560,-4.55,33,560,564,-1]]){
    const y=section(data.road,x)[1]
    box(mesh,(start+stop)/2,(lo+hi)/2,stop-start,hi-lo,-2,y-1.37,web)
    const count=Math.floor((hi-lo)/2.3),step=(hi-lo)/count
    for(let j=0;j<count;j++){
      box(detail,x+.052*sign,lo+step*(j+.5),.105,step-.048,0,y-2.41,j%2?0xa9a79f:0xb5b3aa)
    }
    box(mesh,x+.16*sign,(lo+hi)/2,.33,hi-lo,y-2.42,y-1.41,concrete)
  }
  // Short return to the metro retaining face behind the public path.
  box(mesh,-56.09,-4.085,1.14,2.31,0,10.48,concrete)
  box(detail,-55.505,-4.085,.045,2.31,10.14,10.26,web)
  // Extend the lip, ribs and downlights to the east mall wall. There
  // is already a skin at 11.42 and asphalt on the fixed REDI deck.
  for(const v of [-1.6,4,10,16,22,28,33.85]){
    box(mesh,214.5,v+.525,15,1.05,10.44,11.42,web)
  }
  for(const [x,w] of [[-47,17],[215,14],[238,29],[277,49]]){
    const y=section(data.road,x)[1]
    for(const v of [6.8,18.6,29.4]){
      for(let a=x-w/2+3;a<x+w/2-2;a+=8){
        const h=section(data.road,a)[1]
        box(detail,a,v,3.8,.33,h-1.6,h-1.38,steel)
        box(detail,a,v,3.68,.22,h-1.63,h-1.6,0xffe6be)
      }
    }
    for(const q of [-1,1]){
      const [,,n,,,,s]=section(data.road,x)
      const v=q<0?n+.48:s-.48
      box(detail,x,v,.16,.28,y-2.22,y-1.38,steel)
    }
  }
  // Splayed retaining wall. Recess each joint below a continuous cap.
  for(let i=1;i<data.wing.length;i++){
    const [x,z,y]=data.wing[i-1],[u,v,h]=data.wing[i]
    const p=(a:number,b:number):Point=>[x+a,y+b,z]
    const q=(a:number,b:number):Point=>[u+a,h+b,v]
    mesh.quad(p(0,-9),q(0,-9),q(0,-.2),p(0,-.2),i%2?0xa9a79f:0xb5b3aa)
    mesh.quad(p(-1,-.2),q(-1,-.2),q(-1,-9),p(-1,-9),web)
    mesh.quad(p(-1,0),q(-1,0),q(.09,0),p(.09,0),concrete)
    mesh.quad(p(.09,0),q(.09,0),q(.09,-.2),p(.09,-.2),chalk)
    mesh.quad(p(-1,0),p(-1,-.2),q(-1,-.2),q(-1,0),web)
    if(i===1)mesh.quad(p(-1,-9),p(-1,0),p(0,0),p(0,-9),web)
    if(i===data.wing.length-1)mesh.quad(q(0,-9),q(0,0),q(-1,0),q(-1,-9),web)
    box(detail,x,z,.06,.073,y-8,y-.17,web)
  }
  // Solid backing at the low ramp toe.
  const ramp=data.ramp
  for(let i=1;i<ramp.length&&ramp[i-1][0]<313.4;i++){
    const a=ramp[i-1],b=ramp[i]
    const t=Math.min(1,(313.4-a[0])/(b[0]-a[0]))
    const end:Ramp=[Math.min(313.4,b[0]),a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]
    span(mesh,a,end).box(a[2]+.08,end[2]+.08,4.62,-6,-.875,web)
    if(t<1)box(mesh,end[0]-.05,end[2]+2.39,.1,4.62,-2,end[1]-.875,web)
  }
}

function fittings(detail:Batch,data:Junatie){
  // Median lanterns follow the mapped lamp stations and fitted reserve.
  for(const [,u] of data.lamps){
    const [,y,,,v]=section(data.road,u)
    detail.post([u,y+.89,v],.128,8.7,zinc,.083,8)
    detail.post([u,y+.89,v],.19,.55,steel,.17,8)
    for(const side of [-1,1]){
      detail.beam([u,y+9.54,v],[u,y+10.14,v+side*2.15],.105,.105,zinc)
      box(detail,u,v+side*2.44,.43,1.13,y+10.04,y+10.22,steel)
      box(detail,u,v+side*2.44,.35,.96,y+9.98,y+10.04,0xffedcc)
    }
  }
  for(const u of [-96,573]){
    const [,y,n,l,m,r,s]=section(data.road,u)
    const side=u<0?-1:1
    // Close the open extrusion ends, including the asphalt/terrain step.
    box(detail,u,(n+s)/2,.046,s-n,y-.23,y+.007,graphite)
    for(const x of [n+.275,s-.275,m,l,r]){
      const divider=x===l||x===r,w=divider ? .36 : .55,h=divider ? .49 : .89
      box(detail,u+side*.044,x,.09,w,y-.13,y+h,fascia)
      box(detail,u+side*.093,x,.012,w*.56,y+h-.23,y+h-.12,0xffd06a)
      if(x!==m)box(detail,u,x,.16,.12,y+h,y+(divider ? .76 : 1.3),steel)
    }
  }
  for(const u of [-38,222,424,435]){
    const [,y,n,,,,s]=section(data.road,u)
    for(const v of u<300?[n+.275,s-.275]:[n+.275]){
      box(detail,u,v,.12,.15,y+.84,y+1.31,steel)
      if(u>300)box(detail,u,v,.054,.55,y,y+.89,fascia)
    }
  }
  for(let u=-96;u<=573;u+=4){
    const [,y,n,l,m,r,s]=section(data.road,u)
    for(const v of [l,r])box(detail,u,v,.092,.11,y+.48,y+.67,steel)
    if(u>=-38&&u<=222)continue
    for(const v of [n+.275,s-.275]){
      if(v<m&&u>=424&&u<=435)continue
      box(detail,u,v,.09,.095,y+.89,y+1.23,steel)
    }
    if(u%12===0)box(detail,u,m,.135,.58,y+.49,y+.64,0xf2dda0)
  }
  for(let i=1;i<data.road.length;i++){
    const a=data.road[i-1],b=data.road[i]
    if(a[0]>=-38&&a[0]<222)continue
    const bar=span(detail,a,b)
    if(a[0]<424||a[0]>=435)bar.box(a[2]+.216,b[2]+.216,.118,1.21,1.3,steel)
    bar.box(a[6]-.334,b[6]-.334,.118,1.21,1.3,steel)
  }
  for(let i=1;i<data.ramp.length;i++){
    const [u,y,n,s]=data.ramp[i-1],[x,h,l,r]=data.ramp[i],steps=Math.ceil((x-u)/2.75)
    for(let j=0;j<steps;j++){
      const t=j/steps,a=u+(x-u)*t,b=y+(h-y)*t
      box(detail,a,n+(l-n)*t+.08,.087,.092,b+.24,b+1.41,steel)
      if(a<=424)box(detail,a,s+(r-s)*t-.08,.087,.092,b+.24,b+1.41,steel)
    }
  }
  const [u,y,n,s]=data.ramp[data.ramp.length-1]
  box(detail,u-.09,(n+s)/2,.18,s-n,y-.88,y+1.38,concrete)
}

export function createJunatie(data:Junatie){
  const root=group('Junatie ja Kulosaarensilta')
  root.position.set(frame.x,0,frame.z)
  root.rotation.y=-frame.angle
  const mesh=new Batch(),detail=new Batch()
  const mat=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.65})
  mat.shadowSide=BackSide
  for(let i=1;i<data.road.length;i++)roadSpan(mesh,detail,data.road[i-1],data.road[i])
  for(let i=1;i<data.ramp.length;i++)rampSpan(mesh,detail,data.ramp[i-1],data.ramp[i])
  markings(mesh,data.road)
  rantatie(mesh,detail,data)
  structure(mesh,detail,data)
  fittings(detail,data)
  const main=mesh.add(root,mat,'Junatie – kansi',true)
  const fine=detail.add(root,mat,'Junatie – varusteet')
  const cleanup=root.userData.dispose
  root.userData.dispose=()=>{cleanup();mat.dispose()}
  return {group:root,update(p:{x:number,z:number}){
    const dx=p.x-frame.x,dz=p.z-frame.z,c=Math.cos(frame.angle),s=Math.sin(frame.angle)
    const u=c*dx+s*dz,distance=Math.hypot(u-Math.max(-433,Math.min(573,u)),c*dz-s*dx-15)
    root.visible=distance<2200
    if(main)main.castShadow=distance<225
    if(fine)fine.visible=distance<445
  }}
}
