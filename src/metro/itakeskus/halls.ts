import {BoxGeometry,BufferGeometry,CanvasTexture,Color,DoubleSide,DynamicDrawUsage,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {banks,doors,footprints,itisMallSides,itisWorld,platformY,streetY,type Bank,type XY} from './layout.js'

const red=0x9e2521,trim=0x342c28,iron=0x4a4b49,silver=0x8e9694,warm=0xffeed4
const white=0xe0ded3,rough=0x77736a
type Quality='light'|'high'
type Zone=keyof typeof footprints
const zones=['west','east','mall'] as const
const bankList=Object.values(banks)
const y=streetY

export function windowBatch(){
  const data:number[]=[],tints:number[]=[]
  return {
    add(a:Point,b:Point,c:Point,d:Point,tint:number){
      const coeff=[.49,.62,1.22,1.08],color=new Color(tint)
      for(const i of [0,1,2,0,2,3]){
        const p=[a,b,c,d][i]
        data.push(...itisWorld(p))
        tints.push(color.r*coeff[i],color.g*coeff[i],color.b*coeff[i])
      }
    },
    finish(group:Group){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(data,3))
      g.setAttribute('color',new Float32BufferAttribute(tints,3))
      const m=new MeshBasicMaterial({side:DoubleSide,vertexColors:true,transparent:true,opacity:.31,depthWrite:false})
      group.add(new Mesh(g,m))
      return ()=>{g.dispose();m.dispose()}
    },
  }
}
type Windows=ReturnType<typeof windowBatch>

function span(a:number,b:number,z1:number,z2:number):number[]{ return [a,b,z1,z2] }
const upperTiles={
  west:[span(-68,-38.8,.88,20.11),span(-38.8,-29.68,5.319,14.943),span(-29.68,4.43,.424,20.12)],
  east:[span(71.21,105.07,-2.28,5)],
  mall:[span(67.42,106.49,16.42,23.55)],
}
function hatch(f:Bank){
  return [Math.min(f.top,f.bottom),Math.max(f.top,f.bottom),f.z-f.half-.09,f.z+f.half+.09]
}

function floor(b:Batch,z:Zone){
  const holes=bankList.filter(f=>f.zone===z).map(hatch)
  for(const [a,e,l,r] of upperTiles[z]){
    const split=(min:number,max:number,idx:number)=>
      [...new Set([min,max,...holes.flatMap(f=>f.slice(idx,idx+2).filter(t=>t>min&&t<max))])].sort((a,b)=>a-b)
    const xs=split(a,e,0),zs=split(l,r,2)
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const lo=xs[i-1],hi=xs[i],near=zs[j-1],far=zs[j]
      const x=(lo+hi)*.5,t=(near+far)*.5
      if(holes.some(([u,v,f,n])=>u<x&&x<v&&f<t&&t<n))continue
      const tint=z==='mall'?0xb0aaa2:0xbdb7a5
      paving(b,y,lo,hi,near,far,tint,.76,
        (x,t)=>.9+.105*Math.cos(x*.94+t*.413)**14+.055*Math.cos(x*.33-t*.73))
      b.box(x,y-.23,t,hi-lo,.223,far-near,0x948f82)
    }
  }
}

export function paving(b:Batch,y:number,a:number,e:number,l:number,r:number,tone:number,pitch=.65,light?:(x:number,z:number)=>number){
  const n=Math.ceil((e-a)/pitch),m=Math.ceil((r-l)/pitch)
  b.quad([a,y-.006,l],[e,y-.006,l],[e,y-.006,r],[a,y-.006,r],0x77766c)
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const u=a+i*(e-a)/n+.006,v=a+(i+1)*(e-a)/n-.006
    const f=l+j*(r-l)/m+.006,t=l+(j+1)*(r-l)/m-.006
    if(v<=u||t<=f)continue
    const iso=(light?.((u+v)/2,(f+t)/2)??1)*(.96+.056*Math.cos(i*162+j*95))
    b.quad([u,y,f],[v,y,f],[v,y,t],[u,y,t],tone,[iso,iso,iso*.99,iso*.98])
  }
}

function doorSpan(a:XY,b:XY,d:XY){
  const dx=b[0]-a[0],dz=b[1]-a[1],distance=Math.hypot(dx,dz)
  const offset=((d[0]-a[0])*dx+(d[1]-a[1])*dz)/distance
  const side=Math.abs((d[0]-a[0])*dz-(d[1]-a[1])*dx)/distance
  return side<.08&&offset>1&&offset<distance-1?offset:-10
}

function facade(b:Batch,g:Windows,zone:Zone){
  const outline=footprints[zone],outlineDoors=Object.values(doors).filter(d=>d.zone===zone)
  const sill=y+.41,transom=y+2.86,wallTop=y+3.26
  for(let i=1;i<outline.length;i++){
    const a=outline[i-1],e=outline[i],len=Math.hypot(e[0]-a[0],e[1]-a[1])
    const dx=(e[0]-a[0])/len,dz=(e[1]-a[1])/len
    const center=outlineDoors.reduce((val,d)=>Math.max(val,doorSpan(a,e,d.at)), -10)
    const at=(s:number,h:number,inset=0):Point=>[a[0]+s*dx-inset*dz,h,a[1]+s*dz+inset*dx]
    function panel(lo:number,hi:number,f:number,t:number,c:number,inset=0){
      b.quad(at(lo,f,inset),at(hi,f,inset),at(hi,t,inset),at(lo,t,inset),c,[.64,.76,1.03,.96])
    }
    function stud(s:number,lo:number,hi:number,r=.085){
      const [x,,z]=at(s,0)
      b.box(x,lo,z,r,hi-lo,r,trim)
    }
    const cut=[0,len,...(center>0?[center-1.42,center+1.42]:[])].sort((u,v)=>u-v)
    for(let j=1;j<cut.length;j++){
      const lo=cut[j-1],hi=cut[j],mid=(lo+hi)/2
      if(Math.abs(mid-center)<1e-5){
        panel(lo,hi,y+2.57,y+2.73,0xfaf2db)
        panel(lo,hi,y+2.73,transom,0xc3402b)
        panel(lo,hi,transom,wallTop,iron)
        for(const k of [-1,1]){
          const u=center+k*.97,v=center+k*1.41
          g.add(at(u,y+.045),at(v,y+.045),at(v,y+2.52),at(u,y+2.52),0x6a8e97)
          panel(u,v,y+.06,y+.218,iron)
          panel(u,v,y+2.46,y+2.52,silver)
          stud(u,y+.043,y+2.54,.064)
        }
        stud(lo,y,wallTop,.12);stud(hi,y,wallTop,.12)
        continue
      }
      const n=Math.ceil((hi-lo)/2.58)
      for(let j=0;j<n;j++){
        const s=lo+(hi-lo)*j/n,t=lo+(hi-lo)*(j+1)/n
        // Western hall has alternating enamel service panels among the
        // larger clear panes. Itis-side link retains its blank mall wall.
        const mallWall=zone==='mall'&&a[1]===itisMallSides.mallZ&&e[1]===itisMallSides.mallZ
        const opaque=zone==='west'&&(i===1||i===2&&j<7||i===7&&j>3)
        if(mallWall){
          panel(s,t,y,y+.12,0x6d6960)
          panel(s,t,y+.12,y+1.79,white)
          panel(s,t,y+1.79,y+1.85,0xa9a397)
          panel(s,t,y+1.85,wallTop-.072,0xe8e5da)
          panel(s,t,wallTop-.072,wallTop,0xaaa799)
          stud(s,y,wallTop,.074)
          continue
        }
        panel(s,t,y,sill,zone==='mall'?0x464745:red)
        panel(s,t,transom,transom+.063,trim)
        panel(s,t,sill+.04,sill+.097,trim)
        panel(s,t,wallTop-.087,wallTop,zone==='west'?red:trim)
        if(opaque){
          panel(s,t,sill,wallTop-.079,(j%3===0?0xab3429:red))
          panel(s,t,y+1.78,y+1.838,trim,.007)
        }else{
          g.add(at(s,sill),at(t,sill),at(t,wallTop-.061),at(s,wallTop-.061),zone==='mall'?0x6b899f:i%2===0?0x91aebb:0x98b7bf)
          panel(s,t,y+1.69,y+1.765,trim)
        }
        stud(s,y,wallTop,.1)
      }
    }
    stud(len,y,wallTop,.105)
  }
}

function truss(b:Batch,a:Point,c:Point,r:number,color:number) {
  const x=c[0]-a[0],z=c[2]-a[2],m=Math.hypot(x,z)||1
  const dx=-z/m*r,dz=x/m*r
  const p=(s:Point,k:number,h:number):Point=>[s[0]+dx*k,s[1]+h,s[2]+dz*k]
  b.quad(p(a,1,r),p(c,1,r),p(c,1,-r),p(a,1,-r),color)
  b.quad(p(a,-1,r),p(c,-1,r),p(c,-1,-r),p(a,-1,-r),color)
  b.quad(p(a,1,r),p(c,1,r),p(c,-1,r),p(a,-1,r),color,[1.1,1.12,.8,.8])
  b.quad(p(a,1,-r),p(c,1,-r),p(c,-1,-r),p(a,-1,-r),color)
}

// The mall-side D photo shows short round surface-mounted downlights,
// not the square fittings used by the preliminary model. Reuse the hall
// material batch and keep the fixture completely above walking headroom.
function mallDownlight(b:Batch,x:number,z:number,ceiling:number,high:boolean){
  const n=high?12:8,top=ceiling-.019,base=ceiling-.188
  const rim=(i:number,h:number,r:number):Point=>{
    const a=i/n*Math.PI*2
    return [x+r*Math.cos(a),h,z+r*Math.sin(a)]
  }
  for(let i=0;i<n;i++){
    b.quad(rim(i,base,.092),rim(i+1,base,.092),rim(i+1,top,.092),rim(i,top,.092),
      0xdad6c7,[.82,.85,1,1])
    b.quad(rim(i,base,.092),rim(i+1,base,.092),rim(i+1,base-.002,.072),rim(i,base-.002,.072),
      0xaaa59a)
  }
  for(let i=0;i<n/2;i++)b.quad(rim(i,base-.004,.072),rim(i+1,base-.004,.072),
    rim(n-i-1,base-.004,.072),rim(n-i,base-.004,.072),warm,[1.24,1.24,1.24,1.24])
}

function roof(b:Batch,g:Windows,zone:Zone,high:boolean){
  if(zone==='mall'){
    const [a,e,l,r]=[67.42,106.49,itisMallSides.glassZ,itisMallSides.mallZ]
    const strip=y+3.28,c=(l+r)/2
    b.quad([a,strip,l],[e,strip,l],[e,strip,r],[a,strip,r],0xd0c8b7,[.91,1.02,1.08,.94])
    if(high)for(let f=l+.14;f<r;f+=.133)
      b.quad([a,strip-.009,f],[e,strip-.009,f],[e,strip-.009,f+.011],[a,strip-.009,f+.011],0xada99c)
    for(let x=a+.44;x<e;x+=3.02){
      b.box(x,strip-.21,c,.079,.185,r-l,0xc0baac)
      for(const k of [-1,1]){
        // Two triangular roof brace bays read from either direction, set
        // next to (not inside) the existing transverse structural beam.
        const face=x+.116,span=c+k*2.7
        const peak:Point=[face,strip-.033,c+k*1.51]
        truss(b,[face,strip-.242,c+k*.20],peak,.022,0xaba698)
        truss(b,peak,[face,strip-.242,span],.022,0xaba698)
        // The first structural beam is near the end of the hall. Do
        // not hang a fitting beyond the retained roof at that end.
        if(x-.95>=a+.13)mallDownlight(b,x-.95,c+k*1.7,strip,high)
      }
    }
    return
  }
  const [a,e,l,r]=zone==='west'?[-68,4.47,.31,20.17]:[71.2,105.06,-2.31,5.03]
  const z=(l+r)/2,half=(r-l)/2
  const skin=y+4.18,outer=y+3.26,inset=zone==='west'?2.08:1.04
  const core=half-inset,beam=zone==='west'?red:iron
  b.quad([a,skin,z-core],[e,skin,z-core],[e,skin,z+core],[a,skin,z+core],0xa6a198,[.82,.91,1.06,1.12])
  for(const k of [-1,1]){
    g.add([a,outer,z+k*half],[e,outer,z+k*half],[e,skin,z+k*core],[a,skin,z+k*core],0x7d9bac)
    b.quad([a,outer-.055,z+k*half],[e,outer-.055,z+k*half],[e,outer+.085,z+k*half],
      [a,outer+.085,z+k*half],beam)
  }
  for(const edge of [a,e]){
    for(const k of [-1,1])g.add([edge,outer,z],[edge,outer,z+k*half],
      [edge,skin,z+k*core],[edge,skin,z],0x92a8af)
    b.box(edge,skin-.084,z,.106,.167,2*core+.12,beam)
  }
  const pitch=zone==='west'?3.13:2.7
  for(let x=a+.12;x<e;x+=pitch){
    b.box(x,skin-.18,z,.055,.23,2*core,iron)
    for(const k of [-1,1]){
      truss(b,[x,outer,z+k*half],[x,skin,z+k*core],.042,iron)
      if(zone==='west')truss(b,[x,skin-.23,z+k*(half-1.8)],[x+pitch*.85,skin-.65,z+k*(half-1.8)],.032,silver)
    }
    for(const d of zone==='west'?[-6.3,-2.1,2.1,6.3]:[-2.2,0,2.2]){
      const zz=z+d
      // Photographed brick-red suspended baffles with crossed strips
      // in C were added by the 2026 refurbishment.
      const reddish=zone==='east'
      const low=skin-(reddish?.48:.31)
      b.box(x,low,zz,reddish?.96:1.63,.133,reddish?1.03:.23,reddish?red:iron)
      const w=reddish?.54:.765
      b.quad([x-w,low-.015,zz-.025],[x+w,low-.015,zz-.025],[x+w,low-.015,zz+.025],
        [x-w,low-.015,zz+.025],warm,[1.53,1.51,1.48,1.45])
      if(reddish)b.quad([x-.236,low-.019,zz-.57],[x-.191,low-.019,zz-.57],
        [x-.191,low-.019,zz+.57],[x-.236,low-.019,zz+.57],0xfffbdf,[1.38,1.4,1.42,1.41])
    }
  }
  if(high)for(let f=z-core+.12;f<z+core;f+=.105){
    b.quad([a,skin-.012,f],[e,skin-.012,f],[e,skin-.012,f+.011],[a,skin-.012,f+.011],0x848278)
  }
}

function rail(b:Batch,lo:number,hi:number,z:number){
  b.box((lo+hi)/2,y+.91,z,hi-lo,.055,.053,silver)
  b.box((lo+hi)/2,y+.51,z,hi-lo,.028,.045,silver)
  for(let s=lo+.08;s<hi;s+=1.46)b.box(s,y,z,.043,.93,.056,iron)
}

function singleFlight(f:Bank,z:number,group:Group,b:Batch,g:Windows) {
  const d=Math.abs(f.top-f.bottom),sgn=Math.sign(f.top-f.bottom),height=y-platformY
  const w=1.11,step=d/Math.ceil(d/.35)
  const geo=new BoxGeometry(step*.992,.145,w)
  const mat=new MeshBasicMaterial({color:0x87908a})
  const mesh=new InstancedMesh(geo,mat,Math.ceil(d/step)+1)
  mesh.name='Itäkeskus single flight treads'
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  const v=new Matrix4()
  const yaw=sgn>0?.4974188368:Math.PI+.4974188368
  const at=(s:number,h:number,t=z):Point=>[f.bottom+sgn*s,platformY+escalatorHeight(s,d,height)+h,t]
  const speed=escalatorSpeed(d,height)
  const update=(time:number)=>{
    const phase=((time*speed)%step+step)%step
    for(let i=0;i<mesh.count;i++){
      const s=Math.min(d-step*.5,Math.max(step*.5,i*step+phase))
      v.makeRotationY(yaw).setPosition(...itisWorld(at(s,-.072)))
      mesh.setMatrixAt(i,v)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  for(const k of [-1,1]){
    const edge=z+k*.615
    for(let s=0;s<d-.01;s+=.39){
      const t=Math.min(d,s+.39)
      b.quad(at(s,0,edge),at(t,0,edge),at(t,.22,edge),at(s,.22,edge),silver)
      b.quad(at(s,.9,edge),at(t,.9,edge),at(t,.96,edge),at(s,.96,edge),iron)
      b.quad(at(s,.15,edge-k*.008),at(t,.15,edge-k*.008),at(t,.179,edge-k*.008),at(s,.179,edge-k*.008),0x6ab8a0)
      g.add(at(s,.22,edge),at(t,.22,edge),at(t,.899,edge),at(s,.899,edge),0x8eabb3)
    }
  }
  for(const s of [.19,d-.19]){
    const [x,h]=at(s,.003)
    b.box(x,h-.04,z,.381,.043,w+.12,silver)
    const [u,j]=at(s,0)
    b.box(u,j+.005,z,.031,.01,w+.06,0xeab252)
  }
  group.add(mesh);update(0)
  return {update,dispose:()=>{mesh.removeFromParent();geo.dispose();mat.dispose()}}
}

function stair(b:Batch,g:Windows,f:Bank,high:boolean,group:Group){
  const d=Math.abs(f.top-f.bottom),sgn=Math.sign(f.bottom-f.top)
  const lower=platformY-y,angle=sgn>0?Math.PI:0
  const low=Math.min(f.top,f.bottom),hi=Math.max(f.top,f.bottom)
  for(const k of [-1,1]){
    const z=f.z+k*(f.half+.09)
    rail(b,low,hi,z)
    const A:Point=[f.top,y-.071,z],B:Point=[f.bottom,platformY+.04,z]
    const below=(q:Point):Point=>[q[0],q[1]-.31,q[2]]
    b.quad(A,B,below(B),below(A),rough,[1.08,.87,.62,.74])
    b.box((f.top+f.bottom)/2,y-.28,z,hi-low,.23,.17,rough)
  }
  let moving
  if(f.lanes===1){
    const escZ=f.half>1.3?f.z-.77:f.z
    moving=singleFlight(f,escZ,group,b,g)
  }
  if(f.lanes===3){
    moving=createEscalator({run:d,rise:-lower,width:5.25,lanes:3,quality:high?'high':'light'})
    moving.group.position.set(...itisWorld([f.bottom,platformY,f.z-.875]))
    moving.group.rotation.y=angle+.4974188368
    group.add(moving.group)
  }
  if(f.lanes!==3&&(f.lanes===0||f.half>1.3)){
    const cw=f.lanes===0?f.half*2:1.48
    const z=f.lanes?f.z+.76:f.z
    const count=Math.ceil((y-platformY)/.155)
    for(let i=0;i<count;i++){
      const x=f.top+(i+.5)*sgn*d/count,h=y-(i+1)*(y-platformY)/count
      b.box(x,h-.16,z,d/count,.162,cw,i%4===0?0x9e9990:0xb0aa99)
      b.box(x-sgn*d/count*.39,h+.004,z,.019,.016,cw-.07,0xd3c5a5)
    }
  }
  return moving
}

function kiosk(b:Batch,high:boolean){
  const x=-45.1,z=9.79
  b.box(x,y,z,4.76,2.83,6.41,red)
  const face=x+2.4
  b.box(face,y+.41,z,.064,1.95,6.22,0x524634)
  b.box(face+.022,y+2.46,z,.082,.24,6.22,0x123c63)
  for(let i=-2;i<=2;i++){
    const p=z+i*1.14
    b.box(face+.084,y+.54,p,.08,1.65,1.082,0x8b6749)
    b.box(face+.144,y+2.04,p,.035,.045,1.05,warm)
    b.box(face+.154,y+.56,p-.547,.069,1.54,.033,silver)
    for(let j=0;j<4;j++){
      const h=y+.63+j*.37
      b.box(face+.132,h,p,.14,.037,1.073,white)
      for(let k=0;k<(high?6:3);k++)
        b.box(face+.194,h+.05,p-.47+k*(high?.174:.365),.121,.13+.03*((i+j+k+3)%3),.12,
          [0xca8e41,0x898662,0x615e5d,0xc5c5b0,0x995640][(i+j+k+5)%5])
    }
  }
}

function drawSigns(group:Group){
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const a=c.getContext('2d')!
  const rows=[
    'Itäkeskus  ·  Östra centrum',
    'Keskusta / Centrum',
    'Vuosaari / Nordsjö    Mellunmäki / Mellungsbacka',
    'Tallinnanaukio / Revalsplan'
  ]
  for(const [i,t] of rows.entries()){
    a.fillStyle='#bd241b';a.fillRect(0,128*i,1024,73)
    a.fillStyle='#fff9ea';a.font='bold 54px system-ui';a.fillText(i?'↑':'M',12,128*i+53)
    a.font='bold 45px system-ui';a.fillText(t,82,128*i+52,933)
    a.fillStyle='#fff9ea';a.fillRect(0,128*i+73,1024,55)
    a.fillStyle='#2e5865';a.font='bold 32px system-ui'
    a.fillText(['Metro   /   Tunnelbana','M1   Kivenlahti / Stensvik   ·   M2   Tapiola / Hagalund',
      'M1   Vuosaari / Nordsjö   ·   M2   Mellunmäki / Mellungsbacka',
      'Ulos D   /   Utgång D'][i],19,128*i+111,986)
  }
  const map=new CanvasTexture(c)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  const b=new Batch(itisWorld,map)
  function sign(p:Point,q:Point,row:number,h=.41){
    const from=1-(row+1)/4+.002
    b.quad(p,q,[q[0],q[1]+h,q[2]],[p[0],p[1]+h,p[2]],0xffffff,undefined,1,.246,from)
  }
  sign([-33,y+2.6,5.3],[-36.14,y+2.6,5.3],0)
  sign([-36.14,y+2.6,14.971],[-33,y+2.6,14.971],0)
  sign([105.12,y+2.595,2.4],[105.12,y+2.595,-.52],0)
  // D at the street remains lettered; the guide repeats the metro name
  // without D on the inward ticket-hall face. Read each side independently.
  const unlettered=[106.53,y+2.595,21.64] as Point,unletteredRight=[106.53,y+2.595,18.42] as Point
  b.box(106.49,y+2.586,20.03,.064,.427,3.24,0x413b32)
  sign(unlettered,unletteredRight,0)
  sign([106.45,y+2.595,18.42],[106.45,y+2.595,21.64],3)
  for(const [x,z,r,k] of [[-11.06,4,1,-1],[-11.01,18.65,2,-1],[89.64,1.97,1,1],[84.74,19.34,2,1]]){
    const p:Point=[x,y+2.33,z+k*2.35],q:Point=[x,y+2.33,z-k*2.35]
    sign(p,q,r)
  }
  const dispose=b.finish(group)
  return ()=>{dispose();map.dispose()}
}

export function buildItisHalls(group:Group,quality:Quality){
  const high=quality==='high',b=new Batch(itisWorld),g=windowBatch()
  for(const z of zones){
    floor(b,z)
    facade(b,g,z)
    roof(b,g,z,high)
  }
  kiosk(b,high)
  const animated=bankList.map(f=>stair(b,g,f,high,group))
  const signs=drawSigns(group)
  const solid=b.finish(group),glass=g.finish(group)
  return {update:(time:number)=>animated.forEach(e=>e?.update(time)),dispose:()=>{solid();glass();signs();animated.forEach(e=>e?.dispose())}}
}
