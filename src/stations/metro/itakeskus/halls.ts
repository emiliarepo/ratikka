import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from 'three'
import {complete} from '../../../core/works.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {stationName,metroRed,exitBoard,signSymbol} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,paint,terrazzo} from '../../parts/platforms/finishes.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {createLiftCar,liftContact} from '../../parts/access/lift-car.js'
import {passage,section,inPassage,passageFloor,passageCarry,passageEscalators} from '../../parts/access/passage.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {DepartureScreen} from '../../parts/access/street-portal.js'
import {banks,lifts,liftDepth,liftWidth,liftOpening,itisLocal,doors,footprints,itisMallSides,itisWorld,itisYaw,platformY,streetY,ceilingY,escalatorWidth,wellStart,type Bank,type XY} from './layout.js'

const red=0x9e2521,trim=0x342c28,iron=0x4a4b49,silver=0x8e9694,warm=0xffeed4
const white=0xe0ded3,rough=0x77736a
type Quality='light'|'high'
type Zone=keyof typeof footprints
const zones=['west','east','mall'] as const
const bankList=Object.values(banks)
const y=streetY
const ticketMachines=[[-36.83,6.1],[-36.83,14.18],[97.65,-1.69]]
const kioskFront=-38.93
const directions=[[-10.1,8.48,1,-1],[-10.1,14.14,2,-1],
  [99.05,1.52,4,1],[99.05,20.06,5,1]] as const
const bearing=Math.PI/2-itisYaw
export const itisDepartureScreens:readonly DepartureScreen[]=[
  {at:itisWorld([-9.66,y+2.32,3.98]),bearing,width:1.28,amber:true,direction:1},
  {at:itisWorld([-9.66,y+2.32,18.42]),bearing,width:1.28,amber:true,direction:0},
  {at:itisWorld([106.41,y+2.16,15.032]),bearing:Math.PI-itisYaw-.013,width:.96,wall:true,amber:true,direction:0},
  {at:itisWorld([-33.99,y+2.26,10.06]),bearing:bearing-.13,width:1.41,connections:[
    ['80','Herttoniemi','15'],['82','Herttoniemi','15'],['92','Myllypuro','12'],
    ['97','Mellunmäki','16'],['98','Rastila','14'],['500','Munkkivuori','13'],
    ['805','Myllypuro','17'],['90A','Rautatientori','41'],['90N','Rautatientori','41'],
    ['96N','Rautatientori','41'],
  ]},
  {at:itisWorld([-33.99,y+2.26,8.52]),bearing:bearing+.13,width:1.41,connections:[
    ['54','Pitäjänmäki','25'],['94','Kontulankaari','22'],['95','Keinutie','22'],
    ['554','Westendinasema','25'],['561','Kivistö','26'],['562','Lentoasema','26'],
    ['831','Landbo','21'],['841','Nikkilä','21'],['842','Eriksnäs','21'],
    ['843','Kalkkiranta','21'],['844','Taasjärvi','21'],
  ]},
]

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
  for(const l of lifts)if(l.zone===z)holes.push(liftOpening(l,1))
  for(const [a,e,l,r] of upperTiles[z]){
    const split=(min:number,max:number,idx:number)=>
      [...new Set([min,max,...holes.flatMap(f=>f.slice(idx,idx+2).filter(t=>t>min&&t<max))])].sort((a,b)=>a-b)
    const xs=split(a,e,0),zs=split(l,r,2)
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const lo=xs[i-1],hi=xs[i],near=zs[j-1],far=zs[j]
      const x=(lo+hi)*.5,t=(near+far)*.5
      if(holes.some(([u,v,f,n])=>u<x&&x<v&&f<t&&t<n))continue
      const west=z==='west',mall=z==='mall',vestibule=west&&x<-29.68
      paving(b,y,lo,hi,near,far,mall?0xc2bcb2:0xc9c5ba,.44,(x,t)=>{
        const edge=Math.min(r-t,t-l)
        const glass=mall?t-l:edge,sun=Math.max(0,1-glass*.23)
        const bars=Math.cos((x-.44*t)*Math.PI/1.76)**12
        const bulbs=Math.cos((x-.95)*Math.PI/3.02)**4*Math.cos((t-18.3)*Math.PI/3.4)**4
        const skylight=west&&Math.abs(x-.42*(t-10.3)+13)<.82?1.54*(1-Math.cos(t*Math.PI/1.17)**6):0
        const occlusion=lifts.reduce((d,p)=>Math.min(d,Math.hypot(x-p.x,t-p.z)-1),1.45)
        const light=vestibule?.96+.11*Math.cos(t*2):.76+sun*(mall?.38:1.16)*(1-.83*bars)+skylight
        const wc=toilets[0]
        const recess=west?Math.min(1,Math.hypot(Math.max(0,Math.abs(x-wc.x)-1.21),
          Math.max(0,wc.z-t,t-wc.z-2.41)),Math.hypot(x+9.26,Math.max(0,Math.abs(t-11.31)-5.13))):1
        return (light+(mall?.37*bulbs:.07*Math.cos(2*x)))*(.45+.38*occlusion)*
          (.58+.42*Math.min(1,edge*2))*(.47+.53*recess)
      })
      b.box(x,y-.23,t,hi-lo,.223,far-near,0x948f82)
    }
  }
}

export function paving(b:Batch,y:number,a:number,e:number,l:number,r:number,tone:number,pitch=.65,light?:(x:number,z:number)=>number){
  const n=Math.ceil((e-a)/pitch),m=Math.ceil((r-l)/pitch)
  b.quad([a,y-.006,l],[e,y-.006,l],[e,y-.006,r],[a,y-.006,r],0x77766c)
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const u=a+i*(e-a)/n+.002,v=a+(i+1)*(e-a)/n-.002
    const f=l+j*(r-l)/m+.002,t=l+(j+1)*(r-l)/m-.002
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
    if(zone==='west')panel(0,len,y-.39,y-.012,0x775e53)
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
          for(const d of [-.062,.062]){
            panel(u+k*.071,u+k*.099,y+.8,y+1.43,0xc3c6c6,d)
            for(const h of [.84,1.37])panel(u+k*.069,u+k*.178,y+h,y+h+.031,trim,d)
          }
          stud(u,y+.043,y+2.54,.064)
        }
        stud(lo,y,wallTop,.12);stud(hi,y,wallTop,.12)
        continue
      }
      const n=Math.ceil((hi-lo)/(zone==='west'?1.68:2.29))
      for(let j=0;j<n;j++){
        const s=lo+(hi-lo)*j/n,t=lo+(hi-lo)*(j+1)/n
        // Western hall has alternating enamel service panels among the
        // larger clear panes. Itis-side link retains its blank mall wall.
        const mallWall=zone==='mall'&&a[1]===itisMallSides.mallZ&&e[1]===itisMallSides.mallZ
        const opaque=zone==='west'&&(i===1||i===2&&j<11||i===3||i===11)
        if(mallWall){
          panel(s,t,y,y+.12,0x6d6960)
          b.quad(at(s,y+.12),at(t,y+.12),at(t,y+1.79),at(s,y+1.79),white,[.63,.67,.91,1.04])
          panel(s,t,y+1.79,y+1.85,0xa9a397)
          b.quad(at(s,y+1.85),at(t,y+1.85),at(t,wallTop-.072),at(s,wallTop-.072),
            0xe8e5da,[1.03,.96,.78,1.12])
          panel(s,t,wallTop-.072,wallTop,0xaaa799)
          panel(s,s+.046,y,wallTop,0x948f83,-.021)
          panel(s+.046,s+.063,y,wallTop,0xf6f1e7,-.018)
          continue
        }
        panel(s,t,y,sill,zone==='mall'?0x464745:red)
        panel(s,t,wallTop-.087,wallTop,zone==='west'?red:trim)
        if(opaque){
          for(let h=sill;h<wallTop-.08;h+=.482){
            const hi=Math.min(wallTop-.078,h+.482)
            const c=h>1.3+y?0xb63028:0x9a1f21
            panel(s,t,h,hi,c)
            for(const k of [-1,1]){
              panel(s,t,h,h+.042,trim,k*.012)
              panel(s,t,h+.042,h+.055,0xdc6553,k*.012)
            }
          }
        }else{
          panel(s,t,transom,transom+.063,trim)
          panel(s,t,sill+.04,sill+.097,trim)
          g.add(at(s,sill),at(t,sill),at(t,wallTop-.061),at(s,wallTop-.061),zone==='mall'?0x6b899f:i%2===0?0x91aebb:0x98b7bf)
          panel(s,t,y+1.69,y+1.765,trim)
          panel(s,t,y+1.765,y+1.778,silver,.012)
          if(zone!=='west'){
            panel(s,t,y+.992,y+1.051,trim)
            panel(s,t,y+1.052,y+1.066,silver,-.02)
            g.add(at(s,sill),at(t,sill),at(t,y+1.002),at(s,y+1.002),0x355971)
            g.add(at(s,y+2.867),at(t,y+2.867),at(t,wallTop-.061),at(s,wallTop-.061),0x456288)
          }
          g.add(at(s,sill+.13),at(t,y+1.07),at(t,y+1.23),at(s,sill+.29),0x6f91ad)
          g.add(at(s,y+2.39),at(t,y+2.61),at(t,y+2.68),at(s,y+2.46),0xd6e8ed)
          panel(s,t,y+.26,y+.32,iron,.015)
        }
        stud(s,y,wallTop,.1)
      }
    }
    stud(len,y,wallTop,.105)
  }
}

export function truss(b:Batch,a:Point,c:Point,r:number,color:number) {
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
    b.quad([a,strip,l],[e,strip,l],[e,strip,r],[a,strip,r],0xbdb7ad,[.66,.82,.96,.77])
    if(high)for(let f=l+.14;f<r;f+=.133)
      b.quad([a,strip-.009,f],[e,strip-.009,f],[e,strip-.009,f+.011],[a,strip-.009,f+.011],0xada99c)
    for(let x=a+.44;x<e;x+=3.02){
      b.box(x,strip-.21,c,.079,.185,r-l,0xc0baac)
      b.box(x,y+.021,l+.079,.105,3.073,.106,0x46484a)
      b.box(x,y+.021,r-.079,.113,3.073,.128,0xbdb9b2)
      if(x-.95>=a+.13)mallDownlight(b,x-.95,c,strip,high)
      for(const k of [-1,1]){
        // Two triangular roof brace bays read from either direction, set
        // next to (not inside) the existing transverse structural beam.
        const face=x+.116,span=c+k*2.7
        const peak:Point=[face,strip-.029,c+k*1.51]
        truss(b,[face,strip-.407,c+k*.20],peak,.022,0xddd8cd)
        truss(b,peak,[face,strip-.407,span],.022,0xddd8cd)
        b.box(face,strip-.435,c+k*1.45,.047,.058,2.52,0xcac5b9)
        // The first structural beam is near the end of the hall. Do
        // not hang a fitting beyond the retained roof at that end.
        if(x-.95>=a+.13)mallDownlight(b,x-.95,c+k*1.7,strip,high)
      }
    }
    for(const x of [81.02,90.08]){
      b.box(x,y+2.794,c,.233,.423,r-l,0xc2bdb2)
      for(const d of [-1,1])b.box(x,y+.096,c+d*3.411,.244,2.698,.227,d>0?0xc2bdb2:iron)
    }
    return
  }
  const [a,e,l,r]=zone==='west'?[-68,4.47,.31,20.17]:[71.2,105.06,-2.31,5.03]
  const z=(l+r)/2,half=(r-l)/2
  const skin=y+4.18,outer=y+3.26,inset=zone==='west'?2.08:1.04
  const core=half-inset,beam=zone==='west'?red:iron
  const openings=zone==='west'?[-25.05,-10.51]:[]
  const edges=[a,e,...openings,...openings.map(x=>x+1.62)].sort((a,b)=>a-b)
  for(let i=1;i<edges.length;i++){
    const u=edges[i-1],v=edges[i]
    const corners:[Point,Point,Point,Point]=[[u,skin,z-core],[v,skin,z-core],[v,skin,z+core],[u,skin,z+core]]
    if(openings.includes(u)){
      g.add(...corners,0xa0bdd7)
      for(const x of [u,v])b.box(x,skin-.242,z,.122,.276,core*2,trim)
      for(let t=z-core+.93;t<z+core;t+=1.17)b.box((v+u)/2,skin-.042,t,v-u,.088,.058,trim)
    }else{
      b.quad(...corners,0xbab4a8,[.77,.91,1.06,.88])
      if(high)for(let f=z-core+.12;f<z+core;f+=.105){
        b.quad([u,skin-.012,f],[v,skin-.012,f],[v,skin-.012,f+.011],[u,skin-.012,f+.011],0x777268)
      }
    }
  }
  for(const k of [-1,1]){
    g.add([a,outer,z+k*half],[e,outer,z+k*half],[e,skin,z+k*core],[a,skin,z+k*core],0x7d9bac)
    b.box((a+e)/2,skin-.101,z+k*core,e-a,.163,.157,beam)
    b.box((a+e)/2,outer-.123,z+k*half,e-a,.158,.15,beam)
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
    const chord=skin-(west?.46:.32)
    b.box(x,chord-.042,z,.088,.084,2*core,0xd1cabc)
    for(const k of [-1,1]){
      truss(b,[x,outer,z+k*half],[x,skin,z+k*core],.062,trim)
      b.box(x,y+3.03,z+k*half,.082,.23,.09,trim)
      for(let t=0;t<core-.7;t+=1.36){
        const edge=Math.min(t+1.36,core)
        const peak:Point=[x,skin-.035,z+k*(t+edge)/2]
        truss(b,[x,chord,z+k*t],peak,.023,0xd3cbbc)
        truss(b,peak,[x,chord,z+k*edge],.023,0xd3cbbc)
      }
    }
    for(const d of west?[-6.3,-2.1,2.1,6.3]:[-2.2,0,2.2]){
      const zz=z+d,low=skin-(west?.70:.64)
      const width=west?2.36:1.55
      for(const s of [-1,1])b.box(x,low+.09,zz+s*width*.35,.016,skin-low-.09,.016,iron)
      b.box(x,low,zz,west?.21:.076,west?.132:.32,width,west?0xc9c5ba:0xa73429)
      if(west)for(const k of [-1,1])b.box(x+k*.084,low-.021,zz,.027,.049,width,0x716d61)
      if(!west)b.box(x,low,zz-.034,1.58,.32,.068,0xa73429)
      b.quad([x-.039,low-.005,zz-width/2],[x+.039,low-.005,zz-width/2],
        [x+.039,low-.005,zz+width/2],[x-.039,low-.005,zz+width/2],warm,[1.55,1.55,1.55,1.55])
      if(!west)b.quad([x-.79,low-.008,zz-.07],[x+.79,low-.008,zz-.07],
        [x+.79,low-.008,zz+.006],[x-.79,low-.008,zz+.006],0xfffbee)
    }
  }
  for(const d of west?[-5.28,0,5.28]:[-1.28,1.28])b.box((a+e)/2,skin-.21,z+d,e-a,.13,.119,0xd1cabc)
  if(west){
    b.box(-9.66,skin-.51,11.31,.132,.125,15.46,0xbab5a8)
    b.box(-18.75,skin-.568,11.31,21.88,.509,.143,0xada99c)
    for(const t of [5.319,14.943]){
      b.box(-34.22,y+3.098,t,9.23,.154,.147,trim)
      g.add([-38.86,y+3.25,t],[-29.68,y+3.25,t],[-29.68,skin,t],[-38.86,skin,t],0x7697ab)
      for(let x=-38.79;x<-29.6;x+=1.51){
        b.box(x,y+3.25,t,.074,skin-y-3.25,.076,trim)
        truss(b,[x,y+3.25,t],[x+.75,skin-.05,t],.035,0xbdb9aa)
        truss(b,[x+.75,skin-.05,t],[x+1.51,y+3.25,t],.035,0xbdb9aa)
      }
    }
  }
  if(west)for(const d of [-3.61,3.61]){
    for(let i=0;i<4;i++)b.box(-34.21,skin-.24,z+d+.092*i,12,.084,.086,i%2?0x8e8477:0xb8b1a3)
    for(const x of [-36.17,-32.74]){
      b.box(x,skin-.46,z+d,.72,.44,.74,0x928d82)
      for(let i=0;i<9;i++)b.box(x-.29+.073*i,skin-.479,z+d,.035,.035,.62,trim)
    }
  }
}

function rail(b:Batch,lo:number,hi:number,z:number){
  b.box((lo+hi)/2,y+1.01,z,hi-lo,.055,.057,0xe6ded0)
  b.box((lo+hi)/2,y+.22,z,hi-lo,.032,.043,0xcacac7)
  b.box((lo+hi)/2,y+.51,z,hi-lo,.028,.045,silver)
  for(let s=lo+.08;s<hi;s+=1.46)b.box(s,y,z,.043,1.02,.056,0xb0b1ad)
}

function singleDirection(f:Bank){
  return f===banks.westW?1:-1
}

function belt(f:Bank){
  const dir=Math.sign(f.bottom-f.top)
  const w=escalatorWidth(f)/2,z=f.z-f.half+w
  const edge=(x:number)=>section([x,z],[dir,0],w)
  return passage(edge(f.top),edge(f.bottom),y,platformY,{
    lanes:f.lanes===3?[-1,-1,1]:[singleDirection(f)],skirt:f.zone==='east'?'metal':'glass',
  })
}

function infill(b:Batch,span:number,at:(u:number,h:number,out:number)=>Point){
  const count=Math.ceil(span/.88),w=span/count
  for(let i=0;i<count;i++){
    const u=i*w,v=u+w
    const stripe=(a:number,e:number,l:number,r:number,color:number|[number,number,number,number],d=0)=>
      b.quad(at(a,l,d),at(e,l,d),at(e,r,d),at(a,r,d),color)
    stripe(u,u+.036,.123,2.185,0x67271e)
    stripe(u+.036,v,.123,.22,0x713226)
    stripe(u+.036,v,.22,1.56,[0x302a26,0x39332b,0x617174,0x465b61])
    stripe(u+.036,v,1.56,1.606,0x8c3324)
    stripe(u+.036,v,1.606,2.026,[0x37484c,0x586365,0x292a26,0x353432])
    stripe(u+.036,v,2.026,2.185,0x892e23)
    const p=(s:number,h:number)=>at(u+w*s,h,.004)
    b.quad(p(.08,1.17),p(.83,1.56),p(.71,1.56),p(.08,1.24),[0x45473f,0x727c74,0x869087,0x51534d])
    b.quad(p(.24,1.909),p(.82,1.881),p(.82,1.898),p(.24,1.925),0x9a9682)
    for(let j=0;j<7;j++){
      const h=.29+j*.041
      stripe(u+.081,v-.044,h,h+.022,0x262727,.004)
    }
  }
}

function stairBase(b:Batch,stone:Batch,{top,bottom,z,half,zone}:Bank){
  const rise=y-platformY,run=bottom-top,sign=Math.sign(run)
  const low=platformY+.018,high=ceilingY-.315
  const shoulder=top+run*(y-high-.28)/rise
  const toe=bottom-run*.28/rise
  const l=z-half,r=z+half
  b.box(top+sign*.05,platformY,z,.1,high-platformY,2*half,trim)
  infill(b,2*half,(u,h,d)=>[top-sign*(.01+d),low+h,l+u])
  if(zone==='east'){
    const length=Math.abs(run)*(1-(2.28+.28)/rise)
    infill(b,length,(u,h,d)=>[top+sign*u,low+h,r+.028+d])
  }
  stone.box(top,low+2.214,z,.177,high-low-2.214,2*half,0x928678)
  b.box(top-sign*.1,low+2.204,z,.135,.108,2*half,trim)
  b.box(top-sign*.112,low+2.186,z,.104,.021,1.89*half,warm)
  for(const k of [-1,1]){
    const v=z+k*half
    stone.quad([top,platformY,v],[shoulder,platformY,v],[shoulder,high,v],[top,high,v],
      0x918577,[.39,.42,.71,.64])
    const n=Math.ceil(Math.abs(toe-shoulder)/.84)
    const edge=(t:number):Point=>[shoulder+(toe-shoulder)*t,high-(high-platformY)*t,v]
    for(let i=0;i<n;i++){
      const a=edge(i/n),e=edge((i+1)/n)
      const lower=(p:Point):Point=>[p[0],platformY,p[2]]
      stone.quad(lower(a),lower(e),e,a,0x9a8b7b,[.39,.48,.86,.74])
      b.box(a[0],platformY,v,.018,a[1]-platformY,.017,0x544e45)
    }
    truss(b,edge(0),edge(1),.016,0x766e63)
    b.box((top+toe)*.5,platformY,v,Math.abs(top-toe),.137,.034,0x514c44)
    b.box(top,platformY,v,.088,high-platformY,.032,0x9c9b8e)
  }
  stone.quad([shoulder,high,l],[shoulder,high,r],[toe,platformY,r],[toe,platformY,l],0x62584d)
}

function stair(b:Batch,slab:Batch,f:Bank){
  const d=Math.abs(f.top-f.bottom),sgn=Math.sign(f.bottom-f.top)
  const low=Math.min(f.top,f.bottom),hi=Math.max(f.top,f.bottom)
  const e=wellStart(f)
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
    if(k<0||f!==banks.westE)rail(b,e,hi,z)
    const A:Point=[f.top,y-.071,z],B:Point=[f.bottom,platformY+.04,z]
    const below=(q:Point):Point=>[q[0],q[1]-.31,q[2]]
    b.quad(A,B,below(B),below(A),rough,[1.08,.87,.62,.74])
    const outer=z+.082*k
    slab.box((f.top+f.bottom)/2,y-1.248,z,hi-low,1.202,.157,0x948677)
    for(let i=0;i<d;i+=.237){
      const h=y-1.211
      b.box(low+i,h,outer,.012,1.148,.012,0x786f60)
    }
    b.box((f.top+f.bottom)/2,y-.035,z,hi-low,.054,.21,0xc3b7a3)
    if(k>0&&f.stairWidth){
      const railZ=f.z+f.half
      truss(b,[f.top,y+.88,railZ],[f.bottom,platformY+.88,railZ],.034,silver)
      for(let s=.075;s<1;s+=.128)b.box(f.top+(f.bottom-f.top)*s,y-s*(y-platformY),railZ,.045,.9,.047,silver)
    }
  }
  stairBase(b,slab,f)
  const run=escalatorWidth(f),axis=f.z-f.half+run/2
  if(f===banks.westW||f===banks.westE){
    const x=f.top-.762,h=y+2.406,down=singleDirection(f)>0
    const centre=down?2.36:19.67
    b.box(x,h,centre,.146,.235,.718,iron)
    b.box(x-.078,h+.02,centre,.022,.195,.687,0x29302d)
    b.box(x,h+.235,centre,.043,1.52,.045,trim)
    for(const k of [-1,1]){
      const circle=(i:number):Point=>[x-.093,h+.117+.047*Math.sin(i*Math.PI/6),centre+k*.213+.047*Math.cos(i*Math.PI/6)]
      for(let i=0;i<6;i++)b.quad(circle(i),circle(i+1),circle(11-i),circle(12-i),
        down?0x09ec78:k<0?0x323331:0xff293a)
    }
  }
  const cw=f.stairWidth,stepsZ=f.z+run/2
  for(const [x,h,k] of [[f.bottom,platformY,sgn],[f.top,y,-sgn]]){
    b.box(x+k*.379,h+.001,axis,.751,.005,run-.05,0x443f3c)
    for(let i=0;i<14;i++)b.box(x+k*(.045+i*.05),h+.006,axis,.018,.004,run-.096,0x5f5a53)
    if(f.stairWidth)b.box(x+k*.379,h+.001,stepsZ,.751,.006,cw-.02,0x978c7a)
    if(f.zone==='mall')for(const v of [-1,1]){
      const t=axis+v*(f.half-.057)
      b.box(x+.374*k,h+.005,t,.081,.876,.082,silver)
      b.box(x+.37*k,h+.887,t,.088,.079,.094,0x9b2623)
    }
  }
  if(f.zone==='east')for(const v of [-1,1]){
    const z=axis+v*run/2,x=f.bottom-.71
    const light=z-v*.126
    truss(b,[f.bottom,platformY+.13,light],[f.top,y+.13,light],.012,0x95edbe)
    for(const k of [-1,1])b.box(x+k*.62,platformY,z,.041,.832,.04,0xc0c1ba)
    b.box(x,platformY+.828,z,1.276,.043,.042,0xc0c1ba)
  }
  if(f.stairWidth){
    const edgeZ=f.z+f.half+.022
    const base=platformY+.019
    slab.quad([f.bottom,base,edgeZ],[f.top,y-.28,edgeZ],[f.top,y+.604,edgeZ],
      [f.bottom,base+.618,edgeZ],0xa4917d,[.56,.42,.83,1.05])
    truss(b,[f.bottom,base+.618,edgeZ],[f.top,y+.604,edgeZ],.044,0xbfb39f)
    const count=Math.ceil((y-platformY)/.155)
    for(let i=0;i<count;i++){
      const x=f.top+(i+.5)*sgn*d/count,h=y-(i+1)*(y-platformY)/count
      slab.box(x,h-.23,stepsZ,d/count,.232,cw,i%4===0?0x7d746a:0x8f8475)
      b.box(x-sgn*d/count*.39,h+.004,stepsZ,.019,.016,cw-.07,0xd3c5a5)
    }
  }
}

function kiosk(b:Batch,g:Windows,high:boolean){
  const face=kioskFront-1.42,z=10.16
  b.box(face-2.4,y,z,4.76,3.39,8.52,0x542b20)
  b.box(kioskFront-.74,y+2.18,z,1.55,1.19,8.53,0x362a23)
  b.box(kioskFront,y+2.45,z,.219,.578,2.79,0x123c63)
  b.box(kioskFront,y+2.154,z,.18,.044,8.47,0xffe6ad)
  b.box(kioskFront-.73,y,z,1.52,.083,8.49,trim)
  for(const k of [-1,1])b.box(kioskFront-.73,y+.08,z+k*4.08,1.54,2.1,.327,red)
  for(let i=-3;i<=3;i++){
    const u=z+i*1.12
    g.add([kioskFront,y+.08,u-.56],[kioskFront,y+.08,u+.56],[kioskFront,y+2.16,u+.56],[kioskFront,y+2.16,u-.56],0x769ca7)
    b.box(kioskFront,y,u-.56,.077,2.17,.063,trim)
    b.box(kioskFront,y+.91,u,.069,.056,1.119,trim)
    if(Math.abs(i)!==1)continue
    b.box(face+.95,y+.091,u,.66,.763,1.09,0xb2783e)
    b.box(face+.95,y+.854,u,.703,.087,1.101,0xd4be9e)
    b.box(face+.86,y+1.831,u,.017,.408,.017,trim)
    b.box(face+.86,y+1.626,u,.29,.232,.298,0xf5b858)
    b.box(face+.86,y+1.604,u,.26,.027,.275,0xffeac4)
  }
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
      for(let k=0;k<(high?6:3);k++){
        const t=p-.47+k*(high?.174:.365)
        b.box(face+.194,h+.05,t,.121,.13+.046*((i+j+k+3)%3),.12,
          [0xf4922b,0x81934f,0xa33727,0xd7d8c8,0x40759f][(i+j+k+5)%5])
        if(high)b.box(face+.256,h+.114,t,.013,.046,.098,0xffe2b9)
      }
    }
  }
}

function plazaScreen(b:Batch,g:Windows,high:boolean){
  const x=105.31,l=-2.4,r=4.96,h=y+7.13
  for(const [a,e,base] of [[l,-.48,y],[2.43,r,y],[-.48,2.43,y+3.06]]){
    g.add([x,base,a],[x,base,e],[x,h,e],[x,h,a],0x9f4b39)
    for(let i=base+.05;i<h;i+=high?.061:.123)b.quad(
      [x+.018,i,a],[x+.018,i,e],[x+.018,i+.011,e],[x+.018,i+.011,a],0x91352c)
    if(high)for(let t=a+.055;t<e;t+=.106)b.quad(
      [x+.012,base,t],[x+.012,base,t+.012],[x+.012,h,t+.012],[x+.012,h,t],0x743228)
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
    b.box(x-.126,y+.36,a,.082,h-y-.36,.087,red)
    truss(b,[x-.113,h,a],[x-.113,y+3.18,m],.034,red)
    b.box(x-.03,y,.96+k*1.52,.49,3.04,.159,trim)
    b.box(x-.008,h-.37,m+k*3.77,.075,.069,.72,iron)
    b.box(x-.008,h-.514,m+k*4.029,.184,.181,.166,0xb7bbb8)
    b.box(x+.037,h-.576,m+k*4.029,.118,.074,.124,trim)
    b.box(x+.31,y-.16,.96+k*1.738,.32,1.023,.337,0x354241)
    b.box(x+.31,y+.856,.96+k*1.738,.353,.054,.375,0x596460)
    b.box(x+.31,y+.912,.96+k*1.738,.298,.012,.302,0x262524)
  }
  b.box(x-.038,y+2.55,.96,.49,.5,3.12,trim)
}

export const toilets=[
  {x:-21.42,z:15.16,base:y,across:false,accessible:true,width:2.54,depth:2.41},
  {x:-15.27,z:4.44,base:platformY,across:true,accessible:false,width:1.75,depth:1.95},
  {x:-11.94,z:18.04,base:platformY,across:false,accessible:false,width:1.75,depth:1.95},
  {x:-39.86,z:20.33,base:platformY,across:false,accessible:false,width:1.75,depth:1.95},
]

function toilet(b:Batch,{x,z,base,across,accessible,width,depth}:typeof toilets[number]){
  const steel=0x9ca6a8
  function box(u:number,h:number,d:number,w:number,rise:number,length:number,c:number){
    if(across)b.box(x-d,base+h,z+u,length,rise,w,c)
    else b.box(x-u,base+h,z-d,w,rise,length,c)
  }
  box(0,0,-depth/2,width,2.77,depth,accessible?red:0x695a4c)
  box(0,.012,.009,width,.139,.028,iron)
  box(0,2.77,-depth/2,width+.045,.074,depth+.045,trim)
  box(0,.014,.026,1.26,2.23,.064,trim)
  box(0,.029,.065,1.09,2.155,.052,0xb2bbbb)
  for(const k of [-1,1]){
    box(k*.595,.028,.078,.073,2.203,.048,steel)
    box(k*(width/2-.022),.009,.019,.064,2.755,.066,iron)
  }
  box(0,.062,.1,1.05,.215,.012,0x737c7e)
  box(0,2.147,.11,1.17,.029,.067,warm)
  box(0,1.36,.1,.475,.25,.015,iron)
  box(.421,.81,.149,.034,.436,.034,0xe3e5e3)
  for(const h of [.84,1.17])box(.421,h,.13,.033,.031,.083,steel)
  box(.729,.86,.066,.136,.398,.098,0x283338)
  box(.729,1.131,.12,.064,.046,.023,0x4ce69a)
  box(.729,.976,.12,.077,.068,.017,steel)
  if(accessible){
    box(0,2.29,.082,2.232,.354,.08,iron)
    for(const k of [-1,1]){
      box(k*width/2,0,-depth/2,.055,.16,depth,trim)
      for(const h of [.46,.94,1.42,1.9,2.38])box(k*width/2,h,-depth/2,.04,.027,depth,trim)
      box(k*width/2,0,-depth/2,.036,2.78,.036,trim)
    }
  }else box(0,2.334,.373,.033,.307,.75,0x243035)
}

function safetyPost(b:Batch,x:number,z:number){
  const rim=(i:number,h:number,r:number):Point=>[x+r*Math.cos(i*Math.PI/6),y+h,z+r*Math.sin(i*Math.PI/6)]
  for(let i=0;i<12;i++){
    const tone=[0xc3c2b9,0x67696b,0x9ba09d,0xcacbc6,0xa5aaa7,0x707877][i%6]
    b.quad(rim(i,0,.056),rim(i+1,0,.056),rim(i+1,1.165,.056),rim(i,1.165,.056),tone,[.58,.65,1,1])
    for(const [h,r,n,c] of [[.008,.067,.017,iron],[1.08,.058,.06,0xb07638]])
      b.quad(rim(i,h,r),rim(i+1,h,r),rim(i+1,h+n,r),rim(i,h+n,r),c)
    if(i<6)b.quad(rim(i,1.166,.056),rim(i+1,1.166,.056),rim(11-i,1.166,.056),rim(12-i,1.166,.056),silver)
  }
  for(const [h,c] of [[.603,red],[.674,0x007ab5],[.745,red],[.816,0x007ab5],[.927,0xff2164],[1.018,iron]]){
    const disc=(j:number):Point=>[x+.057,y+h+.031*Math.sin(j*Math.PI/6),z+.031*Math.cos(j*Math.PI/6)]
    for(let i=0;i<6;i++)b.quad(disc(i),disc(i+1),disc(11-i),disc(12-i),c)
  }
  for(const h of [.603,.745,.927])b.box(x+.058,y+h-.004,z,.003,.008,.043,warm)
}

function fixtures(b:Batch,g:Windows){
  for(const [x,z] of directions){
    const sign=x<0?1:-1
    b.box(x+sign*.057,y+2.291,z,.099,.58,3.35,0x26292a)
    for(const k of [-1,1])b.box(x,y+2.87,z+k*1.19,.041,x>0&&z>10?.41:1.31,.039,iron)
  }
  const steel=0x9ca5a8,ink=0x253343
  for(const k of [-1,1])safetyPost(b,banks.eastE.top+.834,banks.eastE.z+k*banks.eastE.half/3)
  const screen=(x:number,z:number,k:number)=>{
    b.box(x,y,z,.34,.031,.33,iron)
    b.box(x,y,z,.106,1.27,.104,steel)
    b.box(x,y+.92,z,.27,.374,.266,0x186bae)
    b.box(x,y+1.29,z,.281,.035,.28,ink)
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
    const arc=(t:number,d:number):Point=>[-9.44+.364*Math.sin(t),y+.817+.412*Math.cos(t),z+d]
    b.box(-9.44,y,z,.72,.816,.58,steel)
    b.box(-9.44,y+.015,z,.736,.075,.601,iron)
    b.box(-9.806,y+.274,z,.029,.404,.37,0xccc9b8)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/12-Math.PI/2,e=a+Math.PI/12
      b.quad(arc(a,-.291),arc(e,-.291),arc(e,.291),arc(a,.291),i<2?ink:0xc2c5bd,
        [.56+.55*Math.cos(a),.52+.58*Math.cos(e),.59+.59*Math.cos(e),.63+.59*Math.cos(a)])
      for(const d of [-.29,.29])b.quad(arc(a,d),arc(e,d),[-9.44,y+.817,z+d],[-9.44,y+.817,z+d],steel)
    }
  }
  b.box(-9.519,y+1.094,11.31,.064,.629,1.027,0x554841)
  b.box(-9.56,y+1.123,11.31,.04,.554,.98,0xe3dbc7)
  for(let j=0;j<8;j++)b.box(-9.59,y+1.179+.052*j,11.179,.012,.016,.438-.045*(j%3),0x6d7074)
  for(const z of [11.252,11.618])b.box(-9.586,y+1.196,z+.091,.013,.384,.134,0x3089a7)
  for(let i=0;i<3;i++){
    const z=10.89+i*.4
    b.box(-9.42,y,z,.47,.29,.386,iron)
    b.box(-9.44,y+.29,z,.34,.79,.31,i===1?0x297abe:0xe9a331)
    for(let j=0;j<6;j++)b.box(-9.617,y+.42+j*.101,z,.026,.041,.32,0xdddfd1)
  }
  for(const [x,z] of ticketMachines){
    b.box(x,y,z,.69,1.83,.77,steel)
    b.box(x+.36,y+.66,z,.057,1.16,.71,0x0080be)
    b.box(x+.41,y+1.06,z,.057,.43,.48,ink)
    b.box(x+.45,y+1.093,z,.023,.34,.42,0x99d5ee)
    for(const h of [.72,.88])b.box(x+.424,y+h,z,.05,.058,.24,iron)
  }
  b.box(-33.99,y+3.52,9.29,.21,.103,3.06,iron)
  b.box(-33.99,y+3.62,9.29,.081,.56,.107,trim)
  for(const z of [5.53,14.78]){
    b.box(-34.53,y+.009,z+(z>10?-.79:.79),3.12,.01,1.174,0x302f2c)
    for(const k of [-1,1]){
      const x=-34.53+k*1.319
      b.box(x,y+.107,z,.039,2.185,.044,silver)
      b.box(x,y+.827,z+(z>10?-.089:.089),.054,.824,.057,silver)
      const d=z>10?1:-1
      const t=z+d*.19
      b.box(x,y+.069,t,.579,.287,.093,0x585956)
      b.box(x,y+2.11,t,.579,.162,.085,0x666869)
      b.box(x-.28*k,y+.056,t,.067,2.208,.095,0x858e91)
      for(const h of [.28,1.17,2.16])b.box(x-.28*k,y+h,t,.097,.097,.133,0xc0c7ca)
    }
    b.box(-34.51,y+2.393,z+(z>10?.269:-.269),6.31,.629,.094,iron)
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
  for(const h of [2.351,3.147])b.box(-29.42,y+h,10.56,.178,.1,8.91,red)
  for(const z of [6.61,10.53,14.54])b.box(-29.42,y+3.25,z,.118,.92,.116,trim)
  g.add([-29.42,y+3.24,6.61],[-29.42,y+3.24,14.54],[-29.42,y+4.16,14.54],[-29.42,y+4.16,6.61],0x81949a)
  for(const z of [7.08,11.33]){
    const x=-29.295,h=y+2.803
    b.box(x,h,z,.112,.279,.589,trim)
    b.box(x+.069,h+.013,z,.043,.251,.562,0x04c186)
    const p=(u:number,v:number):Point=>[x+.096,h+v,z+u]
    b.quad(p(.103,.04),p(.129,.04),p(.129,.213),p(.103,.213),white)
    for(const k of [-1,1])b.quad(p(.117,.216),p(.109+k*.073,.137),p(.124+k*.073,.109),p(.124,.183),white)
    b.box(x+.102,h+.116,z-.127,.023,.045,.099,white)
    b.box(x+.102,h+.17,z-.112,.023,.042,.044,white)
    for(const k of [-1,1])b.quad(p(-.127,.128),p(-.127+k*.082,.026),p(-.088+k*.082,.031),p(-.096,.125),white)
  }
  for(const z of [7.64,13.43]){
    b.box(-30.17,y+.007,z,.35,.009,3.54,0xc0ad81)
    for(let i=0;i<28;i++)b.box(-30.17,y+.016,z-1.67+i*.123,.293,.013,.024,0xf6d379)
  }
  for(const z of [7.4,13.63]){
    b.box(-38.52,y,z,.48,2.34,2.26,red)
    b.box(-38.26,y+.59,z,.084,1.56,2.05,0xf5ecd1)
    for(let i=0;i<5;i++){
      const d=z-.82+i*.406
      b.box(-38.205,y+1.93,d,.028,.122,.37,i%2?0x0981af:0xe9872b)
      for(let j=0;j<13;j++)b.box(-38.207,y+.71+j*.088,d,.031,.023,.34,j%5?0x9ca8a7:0x516a70)
    }
  }
  for(const z of [6.73,8.2,9.78,12.58,14.14]){
    b.box(-29.42,y,z,.13,2.47,.17,steel)
    b.box(-29.34,y+.68,z,.06,.91,.051,0xe5e4d7)
    b.box(-29.32,y+.701,z,.023,.34,.077,0x525558)
    b.box(-29.307,y+1.252,z,.019,.067,.053,0xd4e1d6)
    b.box(-29.42,y+2.24,z,.258,.115,.196,0x545857)
  }
  for(const z of [9.18,11.31])b.box(-26.04,y+.004,z,16.58,.005,.111,0xa9a18f)
  b.box(-17.69,y+.004,10.48,.117,.005,7.99,0xa9a18f)
  b.box(-13.68,y+.004,9.18,7.91,.005,.111,0xa9a18f)
  for(const z of [8.14,9.18]){
    b.box(-9.166,y+.81,z,.246,.897,.98,0x505150)
    b.box(-9.295,y+.858,z,.031,.794,.918,z>9?0xede2c9:0x202c3b)
    if(z>9){
      for(const d of [-.35,.35])b.box(-9.334,y+1.019,z+d,.039,.458,.046,0x324657)
      b.box(-9.334,y+1.24,z,.039,.042,.729,0x324657)
      for(const h of [.966,1.478])for(const d of [-.27,.27])b.box(-9.347,y+h,z+d,.035,.108,.174,0x176d99)
    }else{
      for(let j=0;j<6;j++){
        const h=y+1.51-.105*j
        b.box(-9.321,h,z-.309,.018,.058,.158,0xf5b659)
        b.box(-9.321,h,z+.043,.018,.037,.39-.045*(j%3),0xf5ecd1)
        b.box(-9.321,h,z+.34,.018,.043,.082,0xf5b659)
      }
    }
  }
  b.box(-34.41,y+.004,10.24,.146,.005,7.01,0xa9a18f)
  for(const {x,z,zone} of lifts){
    for(const k of [-1,1]){
      const side=z+k*(liftWidth+.101)
      b.box(x,y,side,1.74,2.61,.026,zone==='west'?0x9d302a:0x9b9f9e)
      b.box(x,y+1.496,side+.023*k,1.617,.429,.027,trim)
      if(zone==='west')for(const h of [.59,1.97])b.box(x,y+h,side+.019*k,1.746,.038,.018,trim)
      for(const h of [.19,1.03,1.16,2.19,2.56])b.box(x,y+h,side+k*.021,1.77,.028,.031,0xbdc1c3)
      b.box(x-liftDepth+.02,y,side,.084,2.63,.068,0x353a41)
      b.box(x,y+.006,side,1.822,.15,.058,0x4c5052)
      b.box(x,y+2.609,side,1.875,.079,.065,trim)
    }
    const rear=x-liftDepth
    b.box(rear-.064,y,z,.044,2.63,1.77,0x959b99)
    for(let i=0;i<16;i++){
      const v=z-.876+i*.1095
      const gloss=(j:number)=>.56+.61*Math.cos(j*.466)**8
      b.quad([rear-.09,y+.124,v],[rear-.09,y+.124,v+.1095],
        [rear-.09,y+2.54,v+.1095],[rear-.09,y+2.54,v],
        0xb8b8b2,[gloss(i)*.67,gloss(i+1)*.67,gloss(i+1),gloss(i)])
    }
    b.box(rear-.129,y+1.482,z,.038,.452,1.574,trim)
    b.box(rear-.116,y+1.985,z,.044,.063,1.548,iron)
    b.box(rear-.128,y+1.977,z,.053,.019,1.499,warm)
    for(const h of [.12,1.12,2.19,2.54])b.box(rear-.108,y+h,z,.061,.041,1.75,0xc0c0b4)
    for(const k of [-1,1]){
      const h=k>0?y:platformY
      const u=x+k*(liftDepth+.107)
      for(const sign of [-1,1]){
        const v=z+sign*.872
        b.box(u,h,v,.121,2.677,.078,trim)
        b.box(u+k*.061,h+.021,v,.018,2.627,.052,0xb6b9b8)
      }
      b.box(u,h+2.218,z,.114,.064,1.785,0x41403a)
      b.box(u+k*.046,h+2.267,z,.113,.029,1.745,0xf7eed4)
      b.box(u,h+2.651,z,.161,.119,1.842,0x414648)
      b.box(u+k*.037,h+2.301,z,.113,.353,1.605,trim)
      const t=z+k*.704
      b.box(u,h+.834,t,.091,.491,.16,0x41464a)
      b.box(u+k*.052,h+.855,t,.022,.453,.137,0x9ca7a9)
      b.box(u+k*.068,h+1.19,t,.015,.057,.086,0x143457)
      b.box(u+k*.073,h+.988,t,.026,.067,.064,0x69daea)
      b.box(u+k*.062,h+.008,z,.111,.008,1.14,0xb7b9b6)
      for(const d of [.027,.068])b.box(u+k*d,h+.017,z,.009,.005,1.112,0x413e39)
      for(let j=-5;j<=5;j++)b.box(x+k*1.39,h+.006,z+.1*j,.32,.013,.041,0xe1bb64)
    }
  }
}

function* wayfindingSteps(group:Group){
  const b=new Batch(p=>p),s=concourseSigns(b,'Itäkeskus','Östra centrum')
  for(const {x,z,base,accessible} of toilets)if(accessible)
    s.face([x,z-.127],[0,1],base+2.31,2.19,.313,'wc')
  for(const {x,z} of lifts)for(const k of [-1,1]){
    const h=k>0?y:platformY
    s.face([x+k*(liftDepth+.208),z],[-k,0],h+2.326,1.48,.32,'lift')
  }
  for(const [z,k,letter,stops] of [[5.61,-1,'A','21–32'],[14.7,1,'B','11–19, 41–42']] as const){
    s.face([-34.51,z],[0,k],y+2.478,5.6,.46,[letter,'Laiturit '+stops,'Plattformar '+stops,'↑'])
    s.face([-34.51,z+k*.397],[0,-k],y+2.48,6.22,.47,{letter,fascia:true})
  }
  s.face([-29.509,10.56],[1,0],y+2.51,8.31,.55,'name')
  for(const [x,z] of directions){
    const k=x<0?1:-1
    s.face([x+k*.113,z],[-k,0],y+2.33,3.29,.498,x<0?['A B','Bussit','Bussar','↑']:
      [z<10?'C':'D','Tallinnanaukio','Revalsplan','↑'])
  }
  s.face([104.99,.96],[1,0],y+2.58,3.01,.429,['C','Tallinnanaukio','Revalsplan','↑'])
  const art=yield* b.finishing(group),signs=yield* s.finishing(group)
  return ()=>{art();signs()}
}

function* printHallSteps(group:Group){
  const map=batchArtwork(1024,1536,c=>{
    for(const [i,west] of [false,true].entries()){
      const y=i*196
      c.fillStyle=metroRed;c.fillRect(0,y,1024,98)
      c.textBaseline='middle';c.textAlign='left';c.fillStyle='#fff'
      c.font='bold 64px Arial';c.fillText('Itäkeskus',12,y+52,286)
      c.font='64px Arial';c.fillText('Östra centrum',322,y+52,409)
      exitBoard(c,y+98,98,west?['A','Laiturit 21–32','Plattformar 21–32']:['B','Laiturit 11–19, 41–42','Plattformar 11–19, 41–42'],
        west?'→':'←',west?201:0,823)
      signSymbol(c,'bus',west?100:825,y+98,98,98)
      signSymbol(c,west?'tram':'trunk',west?0:925,y+98,98,98)
    }
    const ink='#143580',paper='#fbfcf1'
    c.fillStyle='#ffce2e';c.fillRect(0,392,1024,160)
    c.fillStyle=ink;c.fillRect(0,392,300,160)
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle=paper;c.font='bold 142px Arial'
    c.fillText('R',150,481)
    c.font='bold 124px Arial';c.fillText('kioski',639,482,663)
    c.fillStyle=paper;c.fillRect(0,552,1024,148)
    c.fillStyle='#007abc';c.font='bold 99px Arial';c.fillText('Liput  Biljetter',512,628,937)
    c.fillStyle='#007ac9';c.fillRect(0,700,1024,512)
    c.fillStyle=paper;c.font='bold 389px Arial';c.fillText('WC',512,982,870)
    c.fillStyle='#087ab7';c.fillRect(0,1212,1024,324)
    c.textAlign='center';c.fillStyle=paper;c.font='bold 122px Arial'
    c.fillText('HSL   HRT',512,1316)
    for(const [i,label] of ['AB','BC','ABC','ABCD'].entries()){
      c.fillStyle=paper;c.fillRect(12+i*254,1422,233,96)
      c.fillStyle=ink;c.font='bold 69px Arial';c.fillText(label,129+i*254,1477)
    }
  })
  const b=new Batch(itisWorld,map)
  function face(x:number,z:number,base:number,w:number,h:number,top:number,n:number){
    const l=z+w*.5,r=z-w*.5
    b.quad([x,base,l],[x,base,r],[x,base+h,r],[x,base+h,l],0xffffff,undefined,1,(n-2)/1536,1-(top+n-1)/1536)
  }
  face(-29.318,12.68,y+2.49,4.21,.6,0,196)
  face(-29.318,8.43,y+2.49,4.21,.6,196,196)
  face(kioskFront+.116,10.16,y+2.468,2.71,.534,392,160)
  for(const [x,z] of ticketMachines){
    face(x+.401,z,y+1.654,.67,.113,552,148)
    face(x+.47,z,y+1.126,.434,.269,1212,324)
  }
  for(const {x,z,base,across,accessible} of toilets){
    const face=(u:number,h:number,d:number):Point=>across?[x-d,base+h,z+u]:[x-u,base+h,z-d]
    const plaque=(a:number,e:number,d:number)=>{
      b.quad(face(a,1.37,d),face(e,1.37,d),face(e,1.595,d),face(a,1.595,d),0xffffff,undefined,1,510/1536,325/1536)
    }
    plaque(-.225,.225,.109)
    if(!accessible)for(const k of [-1,1]){
      const a=face(.018*k,2.351,.418+.274*k),e=face(.018*k,2.351,.418-.274*k)
      b.quad(a,e,[e[0],base+2.625,e[2]],[a[0],base+2.625,a[2]],0xffffff,undefined,1,510/1536,325/1536)
    }
  }
  const dispose=yield* b.finishing(group)
  return ()=>{dispose();map.dispose()}
}

export function tallinnanaukioSign(c:CanvasRenderingContext2D,h:number,face:'C'|'D'|'vestibule'){
  const west=face==='C'
  const cell=h/2
  signSymbol(c,'M',0,0,cell,cell)
  c.save()
  c.translate(cell+1,0)
  stationName(c,0,cell,'Itäkeskus','Östra centrum',1023-cell)
  c.restore()
  c.fillStyle='#fffcf2';c.fillRect(0,cell,1024,cell)
  signSymbol(c,'lift',0,cell,cell-1,cell)
  signSymbol(c,'access',cell,cell,cell,cell)
  c.fillStyle='#19273b';c.textAlign='left';c.textBaseline='middle'
  c.font='bold 33px Arial';c.fillText(west?'Kivenlahti / Tapiola':'Vuosaari / Mellunmäki',2*cell+14,cell*1.27)
  c.font='32px Arial';c.fillText(west?'Stensvik / Hagalund':'Nordsjö / Mellungsbacka',2*cell+14,cell*1.76)
  if(face!=='vestibule'){
    signSymbol(c,west?'↑':'→',1023-2*cell,cell,cell,cell)
    c.fillStyle='#007ac9';c.fillRect(1024-cell,cell,cell,cell)
    c.fillStyle='white';c.font='bold 53px Arial';c.fillText(face,1024-cell+17,cell*1.55)
  }
}

function* drawSignsSteps(group:Group){
  const rows=11,h=144
  const map=batchArtwork(1024,rows*h,a=>{
    tallinnanaukioSign(a,h,'vestibule')
    a.save();a.translate(0,h*6)
    tallinnanaukioSign(a,h,'C')
    a.restore()
    exitBoard(a,3*h,h,['D','Tallinnanaukio','Revalsplan'],'↑')
    for(const i of [7,8]){
      const v=i*h
      a.fillStyle='#fffcf2';a.fillRect(0,v,1024,h)
      signSymbol(a,i===7?'←':'→',i===7?0:800,v,224,h)
      signSymbol(a,'lift',i===7?226:0,v,224,h)
      a.fillStyle='#15314b';a.textBaseline='middle';a.textAlign='center'
      a.font='bold 69px Arial';a.fillText('Hissi  Hiss  Lift',i===7?736:512,v+76,528)
    }
    for(const [i,symbol] of (['M','lift','access'] as const).entries())signSymbol(a,symbol,i*342,9*h,340,h)
    for(const [i,symbol] of (['escape','escapeUp'] as const).entries())signSymbol(a,symbol,i*512,10*h,512,h)
    for(const i of [1,2,4,5]){
      const v=i*h,west=i===1||i===4,right=i===2
      stationName(a,v,77,'Itäkeskus','Östra centrum')
      a.fillStyle='#fffcf2';a.fillRect(0,v+77,1024,67)
      signSymbol(a,i>=4?'↑':west?'←':'→',right?957:0,v+77,67,67)
      a.textAlign=right?'right':'left';a.textBaseline='middle'
      a.fillStyle='#15314b';a.font='bold 34px Arial'
      a.fillText(west?'Kivenlahti / Tapiola':'Vuosaari / Mellunmäki',right?938:85,v+95,875)
      a.font='31px Arial';a.fillText(west?'Stensvik / Hagalund':'Nordsjö / Mellungsbacka',right?938:85,v+128,875)
    }
  })
  const b=new Batch(itisWorld,map)
  function sign(p:Point,q:Point,row:number,h=.41){
    const from=1-(row+1)/rows+.001
    b.quad(p,q,[q[0],q[1]+h,q[2]],[p[0],p[1]+h,p[2]],0xffffff,undefined,1,1/rows-.002,from)
  }
  sign([105.53,y+2.58,2.465],[105.53,y+2.58,-.545],6,.429)
  for(const z of [.69,2.53]){
    const x=88.3
    b.box(x,y+2.629,z,.111,.319,.607,trim)
    b.box(x,y+2.948,z,.043,1.226,.041,trim)
    sign([x-.059,y+2.651,z-.273],[x-.059,y+2.651,z+.273],10,.274)
  }
  for(const {x,z,zone} of lifts){
    const side=zone==='west'?(z<10?1:-1):zone==='east'?-1:1
    const t=z+side*.988,u=x-liftDepth-.15,h=y+1.53,row=side===1?8:7
    sign([x-.77*side,h,t],[x+.77*side,h,t],row,.357)
    if(zone==='east')sign([u-.018,h,z-.565],[u-.018,h,z+.565],9,.374)
    else sign([u-.018,h,z-.77],[u-.018,h,z+.77],row,.357)
  }
  // D at the street remains lettered; the guide repeats the metro name
  // without D on the inward ticket-hall face. Read each side independently.
  const base=y+2.35
  b.box(106.49,base-.009,20.04,.148,.427,2.89,0x413b32)
  sign([106.57,base,21.47],[106.57,base,18.61],0)
  sign([106.41,base,18.61],[106.41,base,21.47],3)
  for(const [x,z,r,k] of directions){
    const p:Point=[x,y+2.33,z+k*1.645],q:Point=[x,y+2.33,z-k*1.645]
    sign(p,q,r,.498)
  }
  const dispose=yield* b.finishing(group)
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
      destinations:['Katutaso / Gatuplan '+exit,deck?'Keskusta / Centrum':'Itään / Österut']})
    car.group.position.set(...itisWorld([x,0,z]))
    car.group.rotation.y=local.rotation.y+Math.PI/2
    dynamic.add(car.group)
    const at=(p:Point):Point=>{
      const [s,h,t]=itisLocal(p)
      return [z-t,h,s-x]
    }
    return {car,ride:liftContact(car.contact,at)}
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
      for(const {ride} of cars){
        const f=ride.floor(from,x,z)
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
    obstructed:(p,q)=>cars.some(({ride})=>ride.obstructed(p,q)),
    advanceSupport(p,dt){
      let support
      for(const {ride} of cars)support=ride.advanceSupport(p,dt)??support
      return support
    },
    interaction(p,apply){
      for(const {ride} of cars){
        const result=ride.interaction(p,apply)
        if(result)return result
      }
    },
    canSave:p=>cars.every(({ride})=>ride.canSave(p)),
    ownsFloor:p=>cars.some(({ride})=>ride.ownsFloor(p)),
  }
  return {dynamic,local,contact,update:moving.update,dispose(){
    moving.dispose()
    cars.forEach(({car})=>car.dispose())
    group.remove(dynamic,local)
  }}
}

export function buildItisHalls(group:Group,quality:Quality){
  return complete(buildItisHallsSteps(group,quality))
}

export function* buildItisHallsSteps(group:Group,quality:Quality){
  const high=quality==='high',b=new Batch(itisWorld),g=windowBatch()
  const finish=stoneFinish(high),slab=finish?new Batch(itisWorld,finish,undefined,stoneUV):b
  for(const z of zones){
    floor(slab,z)
    yield
    facade(b,g,z)
    yield
    roof(b,g,z,high)
    yield
  }
  plazaScreen(b,g,high)
  fixtures(b,g)
  yield
  for(const room of toilets)toilet(b,room)
  kiosk(b,g,high)
  yield
  for(const f of bankList){stair(b,slab,f);yield}
  const equipment=transport(group,quality)
  yield
  const info=yield* wayfindingSteps(equipment.local)
  const printed=typeof document==='undefined'?()=>{}:yield* printHallSteps(group)
  const signs=typeof document==='undefined'?()=>{}:yield* drawSignsSteps(group)
  const solid=yield* b.finishing(group),glass=g.finish(group),flooring=finish?yield* slab.finishing(group):undefined
  const {contact,dynamic,update}=equipment
  return {contact,dynamic,update,dispose(){solid();glass();flooring?.();finish?.dispose();info();signs();printed();equipment.dispose()}}
}
