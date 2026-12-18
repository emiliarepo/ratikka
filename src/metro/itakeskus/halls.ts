import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint,terrazzo} from '../stations/finishes.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {passage,section,inPassage,passageFloor,passageCarry,passageEscalators} from '../access/passage.js'
import type {StationContact} from '../access/walk-surface.js'
import {banks,lifts,liftDepth,liftWidth,itisLocal,doors,footprints,itisMallSides,itisWorld,itisYaw,platformY,streetY,type Bank,type XY} from './layout.js'

const red=0x9e2521,trim=0x342c28,iron=0x4a4b49,silver=0x8e9694,warm=0xffeed4
const white=0xe0ded3,rough=0x77736a
type Quality='light'|'high'
type Zone=keyof typeof footprints
const zones=['west','east','mall'] as const
const bankList=Object.values(banks)
const y=streetY
const directions=[[-11.06,4,1,-1],[-11.01,17.4,2,-1],[88.38,.68,1,1],[84.74,19.77,2,1]] as const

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

export function stoneFinish(high:boolean){
  if(!high||typeof ImageData==='undefined')return
  const {stone}=terrazzo()
  const map=paint(512,512,c=>{
    c.fillStyle='#fff'
    c.fillRect(0,0,512,512)
    c.globalAlpha=.54
    c.drawImage(stone.image,0,0)
  })
  stone.dispose()
  return map
}
export const stoneUV=([x,y,z]:Point):[number,number]=>[(x-.53*y)*.28,(z+.74*y)*.28]

function floor(b:Batch,z:Zone){
  const holes=bankList.filter(f=>f.zone===z).map(hatch)
  for(const l of lifts)if(l.zone===z)holes.push([l.x-liftDepth,l.x+liftDepth,l.z-liftWidth,l.z+liftWidth])
  for(const [a,e,l,r] of upperTiles[z]){
    const split=(min:number,max:number,idx:number)=>
      [...new Set([min,max,...holes.flatMap(f=>f.slice(idx,idx+2).filter(t=>t>min&&t<max))])].sort((a,b)=>a-b)
    const xs=split(a,e,0),zs=split(l,r,2)
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const lo=xs[i-1],hi=xs[i],near=zs[j-1],far=zs[j]
      const x=(lo+hi)*.5,t=(near+far)*.5
      if(holes.some(([u,v,f,n])=>u<x&&x<v&&f<t&&t<n))continue
      const tint=z==='mall'?0xcac6bd:0xd9d3c7
      paving(b,y,lo,hi,near,far,tint,.49,(x,t)=>{
        const sun=Math.max(0,1-(t-l)/(r-l)*1.5)
        const bars=Math.cos((x-t*.55)*Math.PI/2.48)**16
        return .72+.086*Math.sin(x*.45+t*.28)+sun*(.95-bars*.93)+.19*Math.sin(t*1.3)**8
      })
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
    const grain=.966+.066*Math.cos(i*162+j*95)
    const at=(x:number,z:number)=>grain*(light?.(x,z)??1)
    b.quad([u,y,f],[v,y,f],[v,y,t],[u,y,t],tone,[at(u,f),at(v,f),at(v,t),at(u,t)])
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
        const opaque=zone==='west'&&(i===1||i===2&&j<7||i===7&&(j<2||j>5))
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
          for(let h=sill;h<wallTop;h+=.61)panel(s,t,h,h+.038,trim,.012)
        }else{
          g.add(at(s,sill),at(t,sill),at(t,wallTop-.061),at(s,wallTop-.061),zone==='mall'?0x6b899f:i%2===0?0x91aebb:0x98b7bf)
          panel(s,t,y+1.69,y+1.765,trim)
          panel(s,t,y+.26,y+.32,iron,.015)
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
  const west=zone==='west',pitch=west?3.13:2.7
  for(let x=a+.82;x<e-.58;x+=pitch){
    b.box(x,skin-.29,z,.068,.084,2*core,0xd1cabc)
    for(const k of [-1,1]){
      truss(b,[x,outer,z+k*half],[x,skin,z+k*core],.062,trim)
      b.box(x,y+3.03,z+k*half,.082,.23,.09,trim)
      for(let t=0;t<core-.7;t+=1.36){
        const edge=Math.min(t+1.36,core)
        const peak:Point=[x,skin-.035,z+k*(t+edge)/2]
        truss(b,[x,skin-.25,z+k*t],peak,.023,0xd3cbbc)
        truss(b,peak,[x,skin-.25,z+k*edge],.023,0xd3cbbc)
      }
    }
    for(const d of west?[-6.3,-2.1,2.1,6.3]:[-2.2,0,2.2]){
      const zz=z+d,low=skin-(west?.46:.64)
      const width=west?2.36:1.55
      for(const s of [-1,1])b.box(x,low+.09,zz+s*width*.35,.016,skin-low-.09,.016,iron)
      b.box(x,low,zz,west?.21:.076,west?.132:.32,width,west?0xc9c5ba:0xa73429)
      if(!west)b.box(x,low,zz-.034,1.58,.32,.068,0xa73429)
      b.quad([x-.039,low-.005,zz-width/2],[x+.039,low-.005,zz-width/2],
        [x+.039,low-.005,zz+width/2],[x-.039,low-.005,zz+width/2],warm,[1.55,1.55,1.55,1.55])
      if(!west)b.quad([x-.79,low-.008,zz-.07],[x+.79,low-.008,zz-.07],
        [x+.79,low-.008,zz+.006],[x-.79,low-.008,zz+.006],0xfffbee)
    }
  }
  for(const d of west?[-5.28,0,5.28]:[-1.28,1.28])b.box((a+e)/2,skin-.21,z+d,e-a,.13,.119,0xd1cabc)
  if(high)for(let f=z-core+.12;f<z+core;f+=.105){
    b.quad([a,skin-.012,f],[e,skin-.012,f],[e,skin-.012,f+.011],[a,skin-.012,f+.011],0x848278)
  }
}

function rail(b:Batch,lo:number,hi:number,z:number){
  b.box((lo+hi)/2,y+1.01,z,hi-lo,.055,.057,0xe6ded0)
  b.box((lo+hi)/2,y+.22,z,hi-lo,.032,.043,0xcacac7)
  b.box((lo+hi)/2,y+.51,z,hi-lo,.028,.045,silver)
  for(let s=lo+.08;s<hi;s+=1.46)b.box(s,y,z,.043,1.02,.056,0xb0b1ad)
}

function belt(f:Bank){
  const dir=Math.sign(f.bottom-f.top)
  const w=f.steps?f.half/2:f.half,z=f.steps?f.z-w:f.z
  const edge=(x:number)=>section([x,z],[dir,0],w)
  return passage(edge(f.top),edge(f.bottom),y,platformY,{lanes:f.lanes===3?[-1,-1,1]:[-1]})
}

function stair(b:Batch,f:Bank){
  const d=Math.abs(f.top-f.bottom),sgn=Math.sign(f.bottom-f.top)
  const low=Math.min(f.top,f.bottom),hi=Math.max(f.top,f.bottom)
  const e=f.zone==='east'?73.98:f.zone==='mall'?69.68:low
  if(f.zone!=='west'){
    const a=upperTiles[f.zone][0][0]
    const l=f.z-f.half-.09,r=f.z+f.half+.09
    paving(b,y,a,e,l,r,0xcac1b2)
    b.box((a+e)/2,y-.49,f.z,e-a,.478,r-l,rough)
    for(const h of [.22,.52,.99])b.box(e-.06,y+h,f.z,.048,.045,r-l,silver)
    for(const k of [-1,0,1])b.box(e-.06,y,f.z+k*f.half,.048,1,.047,iron)
  }
  for(const k of [-1,1]){
    const z=f.z+k*(f.half+.09)
    rail(b,e,hi,z)
    const A:Point=[f.top,y-.071,z],B:Point=[f.bottom,platformY+.04,z]
    const below=(q:Point):Point=>[q[0],q[1]-.31,q[2]]
    b.quad(A,B,below(B),below(A),rough,[1.08,.87,.62,.74])
    b.box((f.top+f.bottom)/2,y-.68,z,hi-low,.656,.17,rough)
    b.box((f.top+f.bottom)/2,y-.035,z,hi-low,.054,.21,0xc3b7a3)
    if(k>0&&f.steps){
      truss(b,[f.top,y+.88,z-k*.13],[f.bottom,platformY+.88,z-k*.13],.034,silver)
      for(let s=.075;s<1;s+=.128)b.box(f.top+(f.bottom-f.top)*s,y-s*(y-platformY),z-k*.13,.045,.9,.047,silver)
    }
  }
  if(f.steps){
    const cw=f.half,z=f.z+f.half/2
    const count=Math.ceil((y-platformY)/.155)
    const edge=(x:number,h:number,k:number):Point=>[x,h-.31,z+k*cw/2]
    b.quad(edge(f.top,y,1),edge(f.top,y,-1),edge(f.bottom,platformY,-1),edge(f.bottom,platformY,1),0x6a655b)
    for(let i=0;i<count;i++){
      const x=f.top+(i+.5)*sgn*d/count,h=y-(i+1)*(y-platformY)/count
      b.box(x,h-.23,z,d/count,.232,cw,i%4===0?0x8e877d:0x9f9688)
      b.box(x-sgn*d/count*.39,h+.004,z,.019,.016,cw-.07,0xd3c5a5)
    }
  }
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

function plazaScreen(b:Batch,g:Windows,high:boolean){
  const x=105.31,l=-2.4,r=4.96,h=y+7.13
  for(const [a,e,base] of [[l,-.48,y],[2.43,r,y],[-.48,2.43,y+3.06]]){
    g.add([x,base,a],[x,base,e],[x,h,e],[x,h,a],0xcd482e)
    for(let i=base+.05;i<h;i+=high?.061:.123)b.quad(
      [x+.018,i,a],[x+.018,i,e],[x+.018,i+.02,e],[x+.018,i+.02,a],0xae3b2e)
    for(const z of [a,e])b.box(x,base,z,.21,h-base,.074,red)
    b.box(x,base,a+(e-a)/2,.33,.071,e-a,red)
  }
  for(const t of [3.1,5.08,7.13])b.box(x,y+t,(l+r)/2,.39,.066,r-l,red)
  for(let i=0;i<8;i++){
    const z=l+i*.92
    b.box(x-.23,y+3.1,z,.063,4,.063,red)
    truss(b,[x-.23,y+3.1,z],[x-.23,h,z+.92],.02,red)
    truss(b,[x-.23,h,z],[x-.23,y+3.1,z+.92],.02,red)
  }
  const m=1.28
  for(const k of [-1,1]){
    const a=m+k*2.82
    b.box(x+.069,y+.36,a,.14,h-y-.36,.151,0xe9dfca)
    truss(b,[x+.06,h,a],[x+.06,y+3.18,m],.097,0xd9d3c7)
    b.box(x-.03,y,.96+k*1.52,.49,3.04,.159,trim)
  }
  b.box(x-.038,y+2.55,.96,.49,.5,3.12,trim)
}

function fixtures(b:Batch,g:Windows){
  for(const [x,z] of directions){
    const sign=x<0?1:-1
    b.box(x+sign*.057,y+2.291,z,.099,.48,4.76,0x26292a)
    for(const k of [-1,1])b.box(x,y+2.756,z+k*1.72,.041,x===84.74?.5:1.4,.039,iron)
  }
  const steel=0x9ca5a8,ink=0x253343
  const screen=(x:number,z:number,k:number)=>{
    b.box(x,y,z,.54,.046,.53,iron)
    b.box(x,y,z,.106,1.27,.104,steel)
    b.box(x,y+.92,z,.27,.374,.266,0x186bae)
    b.box(x+k*.14,y+1,z,.027,.24,.207,ink)
    b.box(x+k*.157,y+1.092,z,.015,.1,.152,0x6ac9ec)
    b.box(x+k*.159,y+.992,z,.013,.024,.18,0x54f0ab)
  }
  for(const [x,z,k] of [[-11,6.17,-1],[-11,15.92,-1],[-17,6.17,1],[-17,15.92,1],
    [89.68,-.46,1],[84.56,22.43,1],[84.56,16.98,1]])screen(x,z,k)
  b.box(-8.98,y,11.31,.27,.89,10.33,0x988d7e)
  b.box(-8.98,y+.89,11.31,.34,.052,10.35,0xc3b9ab)
  for(let i=0;i<6;i++){
    const z=6.15+i*1.72
    g.add([-8.98,y+.93,z],[-8.98,y+.93,z+1.72],[-8.98,y+4.1,z+1.72],[-8.98,y+4.1,z],0x819199)
  }
  for(let i=0;i<=6;i++)b.box(-8.98,y+.93,6.15+i*1.72,.092,3.21,.076,trim)
  for(const h of [2.78,3.56])b.box(-8.98,y+h,11.31,.08,.102,10.4,trim)
  for(const z of [6.57,16.04]){
    b.box(-9.44,y,z,.72,1.02,.58,steel)
    b.box(-9.78,y+.78,z,.093,.162,.49,ink)
    b.box(-9.44,y+1.016,z,.76,.062,.61,0xdedbc8)
  }
  for(let i=0;i<3;i++){
    const z=10.89+i*.4
    b.box(-9.42,y,z,.47,.29,.386,iron)
    b.box(-9.44,y+.29,z,.34,.79,.31,i===1?0x297abe:0xe9a331)
    for(let j=0;j<6;j++)b.box(-9.617,y+.42+j*.101,z,.026,.041,.32,0xdddfd1)
  }
  for(const [x,z] of [[-36.83,6.1],[-36.83,14.18],[97.65,-1.69]]){
    b.box(x,y,z,.69,1.83,.77,steel)
    b.box(x+.36,y+.66,z,.057,1.16,.71,0x0080be)
    b.box(x+.41,y+1.06,z,.057,.43,.48,ink)
    b.box(x+.45,y+1.093,z,.023,.34,.42,0x99d5ee)
    for(const h of [.72,.88])b.box(x+.424,y+h,z,.05,.058,.24,iron)
  }
  for(const z of [5.53,14.78]){
    b.box(-34.51,y+2.39,z,8.48,.67,.15,red)
    for(const x of [-38.45,-36.18,-32.84,-30.33])b.box(x,y,z,.13,2.4,.15,steel)
    b.box(-34.51,y+2.32,z,8.48,.067,.24,warm)
    b.box(-34.51,y+3.06,z,8.5,.099,.23,iron)
  }
  for(const z of [6.26,14.88]){
    b.box(-29.43,y,z,.17,3.69,.75,trim)
    b.box(-29.43,y+.18,z,.189,2.34,.768,red)
  }
  b.box(-29.42,y+2.46,10.56,.161,.68,8.83,trim)
  for(const z of [7.64,13.43]){
    b.box(-30.17,y+.007,z,.35,.009,3.54,0xc0ad81)
    for(let i=0;i<28;i++)b.box(-30.17,y+.016,z-1.67+i*.123,.293,.013,.024,0xf6d379)
  }
  for(const z of [7.4,13.63]){
    b.box(-38.52,y+.24,z,.48,2.1,2.26,red)
    b.box(-38.26,y+.59,z,.084,1.56,2.05,0xf5ecd1)
    for(let i=0;i<5;i++){
      const d=z-.82+i*.406
      b.box(-38.205,y+1.93,d,.028,.122,.37,i%2?0x0981af:0xe9872b)
      for(let j=0;j<13;j++)b.box(-38.207,y+.71+j*.088,d,.031,.023,.34,j%5?0x9ca8a7:0x516a70)
    }
  }
  for(const z of [5.92,16.75]){
    b.box(-8.04,y+2.404,z,.18,.62,1.69,0x252a31)
    b.box(-8.04,y+3.01,z,.061,1.16,.057,0x444645)
    for(let i=0;i<4;i++){
      const h=y+2.49+i*.13
      for(const [offset,w] of [[-.64,.19],[-.13,.66],[.58,.31]])b.box(-8.14,h,z+offset,.021,.045,w,0xfcbb54)
    }
  }
  for(const z of [6.73,8.2,9.78,12.58,14.14]){
    b.box(-29.42,y,z,.13,2.47,.128,steel)
    b.box(-29.34,y+.68,z,.06,.91,.051,0xe5e4d7)
  }
  for(const {x,z,zone} of lifts){
    for(const k of [-1,1]){
      const side=z+k*(liftWidth+.101)
      b.box(x,y,side,1.74,2.61,.026,zone==='west'?0x9d302a:0x9b9f9e)
      for(const h of [.19,1.03,1.16,2.19,2.56])b.box(x,y+h,side+k*.021,1.77,.028,.031,0xbdc1c3)
      b.box(x-liftDepth+.02,y,side,.084,2.63,.068,0x353a41)
    }
    const rear=x-liftDepth
    b.box(rear-.064,y,z,.044,2.63,1.77,0x959b99)
    for(const h of [.12,1.12,2.19,2.54])b.box(rear-.108,y+h,z,.061,.041,1.75,0xc0c0b4)
    for(const k of [-1,1]){
      const h=k>0?y:platformY
      for(let j=-5;j<=5;j++)b.box(x+k*1.39,h+.006,z+.1*j,.32,.013,.041,0xe1bb64)
    }
  }
}

function wayfinding(group:Group){
  const b=new Batch(p=>p),s=concourseSigns(b,'Itäkeskus','Östra centrum')
  for(const {x,z} of lifts)for(const k of [-1,1]){
    const h=k>0?y:platformY
    if(k<0)s.face([x-liftDepth-.15,z],[1,0],y+1.54,1.54,.34,'lift')
    s.face([x+k*(liftDepth+.119),z],[-k,0],h+2.326,1.48,.32,'lift')
  }
  for(const [z,k,letter,stops] of [[5.61,-1,'A','21–32'],[14.7,1,'B','11–19, 41–42']] as const){
    s.face([-34.51,z],[0,k],y+2.478,5.6,.46,[letter,'Laiturit '+stops,'Plattformar '+stops,'↑'])
    s.face([-34.51,z+k*.397],[0,-k],y+2.48,6.22,.47,{letter,fascia:true})
  }
  s.face([-29.33,8.43],[-1,0],y+2.51,4.21,.55,['A','Laiturit 21–32','Plattformar 21–32','→'])
  s.face([-29.33,12.68],[-1,0],y+2.51,4.21,.55,['B','Laiturit 11–19, 41–42','Plattformar 11–19, 41–42','←'])
  s.face([-29.509,10.56],[1,0],y+2.51,8.31,.55,'name')
  for(const [x,z] of directions){
    const k=x<0?1:-1
    s.face([x+k*.113,z],[-k,0],y+2.33,4.69,.41,x<0?['A B','Bussit','Bussar','↑']:
      [z<10?'C':'D','Tallinnanaukio','Revalsplan','↑'])
  }
  s.face([105.53,.96],[-1,0],y+2.58,3.01,.429,{letter:'C',fascia:true})
  s.face([104.99,.96],[1,0],y+2.58,3.01,.429,['C','Tallinnanaukio','Revalsplan','↑'])
  s.hanging([-22.32,10.56],[1,0],y,4.26,'platform',['A B','Bussit ja raitiovaunu','Bussar och spårvagn','↑'],4.04)
  s.hanging([99.05,1.52],[-1,0],y,3.45,'platform',['C','Tallinnanaukio','Revalsplan','↑'],4.04)
  s.hanging([99.05,20.06],[-1,0],y,3.45,'platform',['D','Tallinnanaukio','Revalsplan','↑'],3.17)
  const art=b.finish(group),signs=s.finish(group)
  return ()=>{art();signs()}
}

function drawSigns(group:Group){
  const rows=[
    'Itäkeskus  ·  Östra centrum',
    'Keskusta / Centrum',
    'Vuosaari / Nordsjö    Mellunmäki / Mellungsbacka',
    'Tallinnanaukio / Revalsplan'
  ]
  const map=paint(1024,512,a=>rows.forEach((t,i)=>{
    a.fillStyle='#bd241b';a.fillRect(0,128*i,1024,73)
    a.fillStyle='#fff9ea';a.font='bold 54px system-ui';a.fillText(i?'↑':'M',12,128*i+53)
    a.font='bold 45px system-ui';a.fillText(t,82,128*i+52,933)
    a.fillStyle='#fff9ea';a.fillRect(0,128*i+73,1024,55)
    a.fillStyle='#2e5865';a.font='bold 32px system-ui'
    a.fillText(['Metro   /   Tunnelbana','M1   Kivenlahti / Stensvik   ·   M2   Tapiola / Hagalund',
      'M1   Vuosaari / Nordsjö   ·   M2   Mellunmäki / Mellungsbacka',
      'Ulos D   /   Utgång D'][i],19,128*i+111,986)
  }))
  const b=new Batch(itisWorld,map)
  function sign(p:Point,q:Point,row:number,h=.41){
    const from=1-(row+1)/4+.002
    b.quad(p,q,[q[0],q[1]+h,q[2]],[p[0],p[1]+h,p[2]],0xffffff,undefined,1,.246,from)
  }
  // D at the street remains lettered; the guide repeats the metro name
  // without D on the inward ticket-hall face. Read each side independently.
  const unlettered=[106.53,y+2.595,21.64] as Point,unletteredRight=[106.53,y+2.595,18.42] as Point
  b.box(106.49,y+2.586,20.03,.064,.427,3.24,0x413b32)
  sign(unlettered,unletteredRight,0)
  sign([106.45,y+2.595,18.42],[106.45,y+2.595,21.64],3)
  for(const [x,z,r,k] of directions){
    const p:Point=[x,y+2.33,z+k*2.35],q:Point=[x,y+2.33,z-k*2.35]
    sign(p,q,r)
  }
  const dispose=b.finish(group)
  return ()=>{dispose();map.dispose()}
}

function transport(group:Group,quality:Quality){
  const dynamic=new Group(),local=new Group()
  local.rotation.y=itisYaw
  local.position.set(...itisWorld([0,0,0]))
  group.add(dynamic,local)
  const sections=bankList.map(belt)
  const moving=passageEscalators(local,sections,quality)
  const cars=lifts.map(({x,z,deck,zone})=>{
    const exit=zone==='west'?'A B':zone==='east'?'C':'D'
    const car=createLiftCar({cx:0,cz:0,depth:liftDepth,width:liftWidth,door:.55,levels:[y,platformY],
      upperSide:1,travel:5.8,atBottom:true,name:'Itäkeskus '+exit+' lift',cab:'Itäkeskus cabin',
      destinations:['Katutaso / Gatplan '+exit,deck?'Keskusta / Centrum':'Itään / Österut'],hint:'Hissi / Hiss'})
    car.group.position.set(...itisWorld([x,0,z]))
    car.group.rotation.y=local.rotation.y+Math.PI/2
    dynamic.add(car.group)
    const at=(p:Point):Point=>{
      const [s,h,t]=itisLocal(p)
      return [z-t,h,s-x]
    }
    return {car,at}
  })
  const lane=(p:Point)=>{
    const [x,h,z]=itisLocal(p),q:XY=[x,z]
    for(const s of sections){
      if(!inPassage(s,q))continue
      const floor=passageFloor(s,q)
      if(floor!==undefined&&Math.abs(floor-h)<.21)return {floor,s,q}
    }
  }
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z]
      for(const {at,car} of cars){
        const [u,,v]=at(p),f=car.contact.floor(at(from),u,v)
        if(f!==undefined)return f
      }
      return lane(p)?.floor
    },
    carry(p){
      const hit=lane(p)
      if(!hit)return
      const speed=passageCarry(hit.s,hit.q)
      if(!speed)return
      const [x,,z]=itisWorld([speed.x,0,speed.z])
      return {x:x-local.position.x,z:z-local.position.z}
    },
    obstructed:(p,q)=>cars.some(({at,car})=>car.contact.obstructed(at(p),at(q))),
    advanceSupport(p,dt){
      let support
      for(const {at,car} of cars)support=car.contact.advanceSupport!(at(p),dt)??support
      return support
    },
    interaction(p,apply){
      for(const {at,car} of cars){
        const result=car.contact.interaction!(at(p),apply)
        if(result)return result
      }
    },
    canSave:p=>cars.every(({at,car})=>car.contact.canSave!(at(p))),
    ownsFloor:p=>cars.some(({at,car})=>car.contains(at(p))),
  }
  return {dynamic,local,contact,update:moving.update,dispose(){
    moving.dispose()
    cars.forEach(({car})=>car.dispose())
    group.remove(dynamic,local)
  }}
}

export function buildItisHalls(group:Group,quality:Quality){
  const high=quality==='high',b=new Batch(itisWorld),g=windowBatch()
  const finish=stoneFinish(high),slab=finish?new Batch(itisWorld,finish,undefined,stoneUV):b
  for(const z of zones){
    floor(slab,z)
    facade(b,g,z)
    roof(b,g,z,high)
  }
  plazaScreen(b,g,high)
  fixtures(b,g)
  kiosk(b,high)
  bankList.forEach(f=>stair(b,f))
  const equipment=transport(group,quality)
  const info=wayfinding(equipment.local)
  const signs=typeof document==='undefined'?()=>{}:drawSigns(group)
  const solid=b.finish(group),glass=g.finish(group),flooring=finish?slab.finish(group):undefined
  const {contact,dynamic,update}=equipment
  return {contact,dynamic,update,dispose(){solid();glass();flooring?.();finish?.dispose();info();signs();equipment.dispose()}}
}
