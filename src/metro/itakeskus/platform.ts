import {nameplate} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import type {Group} from 'three'
import {banks,itisMallSides,itisWorld,platformY,railY,streetY} from './layout.js'
import {paving} from './halls.js'

const brick=0xa66443,concrete=0x9b968b,iron=0x4c4945,chrome=0x9daca9
const sides=[-1,1]

function bench(b:Batch,x:number,z:number){
  const y=platformY
  for(const k of sides)b.box(x+k*.68,y,z,.097,.45,.551,iron)
  for(let i=0;i<6;i++)b.box(x,y+.448+(i-3)**2*.002,z+(i-2.7)*.078,1.68,.04,.063,0xb99760)
  for(let i=0;i<5;i++)b.box(x,y+.53+i*.073,z+.238+i*.019,1.68,.054,.044,0xc3a277)
}

function column(b:Batch,x:number,z:number,h:number,high:boolean){
  const n=high?24:12
  const p=(i:number,y:number,r:number):Point=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]
  for(let i=0;i<n;i++){
    const s=.68+.48*Math.abs(Math.cos(i*4*Math.PI/n))**7
    const a=platformY,d=a+1.06,e=h
    b.quad(p(i,a,.41),p(i+1,a,.41),p(i+1,d,.41),p(i,d,.41),chrome,[s*.64,s*.78,s,s])
    b.quad(p(i,d,.4),p(i+1,d,.4),p(i+1,e,.4),p(i,e,.4),0x8e887b,[.76,.7,.61,.66])
  }
}

function tiledBrick(b:Batch,a:number,e:number,z:number,ceil:number,high:boolean){
  const y=platformY
  b.box((a+e)/2,y-.02,z,e-a,.22,.21,0x64645b)
  b.box((a+e)/2,y+.2,z,e-a,ceil-y-.18,.176,0x705945)
  const dy=high?.119:.19,dx=high?.29:.46
  const rows=Math.floor((ceil-y-.18)/dy)
  for(let row=0;row<rows;row++){
    const h=y+.21+row*dy
    for(let i=-1;a+i*dx<e;i++){
      const lo=Math.max(a,a+(i+(row%2)*.5)*dx+.007),hi=Math.min(e,a+(i+1+(row%2)*.5)*dx-.007)
      if(hi<=lo)continue
      const k=.74+.25*Math.sin(i*35.2+row*78.8)**2
      b.quad([lo,h,z-.091],[hi,h,z-.091],[hi,h+dy-.012,z-.091],[lo,h+dy-.012,z-.091],brick,[k,k,k+.1,k+.1])
    }
  }
  b.box((a+e)/2,y+2.015,z-.108,e-a,.144,.042,0xddcdb3)
  b.box((a+e)/2,y+2.162,z-.108,e-a,.218,.042,0xb22f21)
}

const shoulderY=railY-.56

/** Station shoulder only: beneath both running beds and the platform edge,
 * bounded by the existing slab and outward retaining side. Native rail and
 * approach lining are separate surfaces. No secondary track or threshold. */
function ballastShoulder(b:Batch,a:number,e:number,l:number,r:number,high:boolean){
  b.quad([a,shoulderY,l],[e,shoulderY,l],[e,shoulderY,r],[a,shoulderY,r],
    0x494647,[.75,.8,.93,.8])
  const nx=Math.ceil((e-a)/(high?.53:.84)),nz=Math.ceil((r-l)/(high?.47:.79))
  const dx=(e-a)/nx,dz=(r-l)/nz
  const hash=(i:number,j:number,k:number)=>{
    const x=Math.sin(i*84.171+j*137.713+k*18.203)*43758.5457
    return x-Math.floor(x)
  }
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const u=a+dx*(i+.22+hash(i,j,0)*.56),v=l+dz*(j+.22+hash(i,j,1)*.56)
    const w=dx*(.10+hash(i,j,2)*.10),h=dz*(.10+hash(i,j,3)*.10)
    const tint=.69+hash(i,j,4)*.36
    const y=shoulderY+.003+hash(i,j,5)*.003
    b.quad([u-w,y,v],[u,y,v-h],[u+w,y,v+.15*h],[u,y,v+h],
      i%3===0?0x767370:0x5c595a,[tint,tint*.87,tint,tint*1.08])
  }
}

function dWellBacking(b:Batch){
  // Below the known D gallery's mall-side footprint, not the public glass
  // span, stair lane or hidden tail. Extends no farther than the D landing.
  const a=67.42,e=88.14,z=itisMallSides.mallZ+.078,top=streetY-.07,n=12
  const depth=.156
  b.box((a+e)/2,shoulderY,z,e-a,top-shoulderY,depth,0x766e65)
  const span=(e-a)/n
  for(let i=0;i<n;i++){
    const x=a+(i+.5)*span
    b.box(x,shoulderY+.2,z-.072,span-.021,top-shoulderY-.22,.028,i%3===0?0x847b70:0x80776c)
  }
  b.box((a+e)/2,railY+1.23,z-.097,e-a,.052,.022,0x666054)
}

export type ItisBoardNear=(island:'west'|'east',x:number,baseline:number)=>number

// Separate island footprints, never fill in a track as a shortcut. The
// third boarding face has art only: no route or authority to board there
// until the operational geometry supplies its actual tangent.
export function buildItisPlatforms(group:Group,quality:'light'|'high',boarding?:ItisBoardNear){
  const high=quality==='high',b=new Batch(itisWorld)
  const y=platformY,ceil=y+3.68
  const westEdge=.56,eastEdge=15.99
  const finish:(()=>void)[]=[]
  for(const [a,e,f,g] of [[-45.88,90.55,westEdge,7.065],[-46.52,88.14,eastEdge,20.56]]){
    const deck=boarding?new Batch(([x,y,z])=>{
      // Transform only this deck's floor paving / fascia and marker paint.
      // Stair shaft, floor levels, columns, roof and all public paths stand.
      const rail=boarding(f===westEdge?'west':'east',x,f)
      return itisWorld([x,y,rail+(z-f)*(g-rail)/(g-f)])
    }):b
    const n=boarding?Math.ceil((e-a)/.45):1
    for(let i=0;i<n;i++){
      const lo=a+(e-a)*i/n,hi=a+(e-a)*(i+1)/n
      paving(deck,y,lo,hi,f,g,f===westEdge?0xb2afa3:0xb1ada1,high?.55:.86)
      deck.box((lo+hi)/2,shoulderY,(f+g)/2,hi-lo,railY-.072-shoulderY,g-f,0x60594f)
      deck.box((lo+hi)/2,railY-.075,(f+g)/2,hi-lo,y-railY+.07,g-f,0x786f62)
      for(const z of [f+.18,...(f===westEdge?[g-.19]:[])]){
        const k=z===f+.18?-1:1
        deck.quad([lo,y+.008,z],[hi,y+.008,z],[hi,y+.008,z+k*.069],[lo,y+.008,z+k*.069],
          0xd9ae50,[.86,.94,1.02,1.03])
      }
    }
    if(boarding)finish.push(deck.finish(group))
  }

  ballastShoulder(b,-45.88,88.14,-6.67,1.35,high)
  ballastShoulder(b,-45.88,88.14,6.99,17.33,high)
  dWellBacking(b)

  // Concrete waffle slab is opaque and continuous only off the open
  // approach wells. The painted red hall roof is visible above each well.
  const lo=-48,hi=91,zl=-6.93,zr=21.4
  const holes=Object.values(banks).map(f=>[
    Math.min(f.top,f.bottom)-.15,Math.max(f.top,f.bottom)+.15,f.z-f.half-.02,f.z+f.half+.02,
  ])
  const holeAt=(x:number,z:number,w:number,h:number)=>
    holes.some(([a,e,l,r])=>x-w/2<e&&x+w/2>a&&z-h/2<r&&z+h/2>l)
  const step=1.89
  for(let x=lo;x<hi;x+=step)for(let z=zl;z<zr;z+=step){
    const w=Math.min(step,hi-x),h=Math.min(step,zr-z),a=x+w/2,t=z+h/2
    if(holeAt(a,t,w,h))continue
    b.box(a,ceil,t,w,.13,h,0x847f71)
    b.box(a,ceil-.29,z,w,.291,.222,concrete)
    b.box(x,ceil-.29,t,.222,.291,h,concrete)
    if(high){
      b.quad([x+.12,ceil-.072,z+.12],[x+w-.12,ceil-.072,z+.12],[x+w-.12,ceil-.072,z+h-.12],
        [x+.12,ceil-.072,z+h-.12],0x7b766a,[.55,.71,.86,.82])
    }
  }

  for(const [l,r,c] of [[-46.1,22.17,20.56],[22.17,89.3,20.56]]){
    const edges=[l,r,...holes.flatMap(([a,e,near,far])=>near<c&&far>c?
      [a,e].filter(x=>x>l&&x<r):[])].sort((a,b)=>a-b)
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1],e=edges[i]
      if(!holeAt((a+e)/2,c,e-a,.24))tiledBrick(b,a,e,c+.135,ceil,high)
    }
  }
  // The opposite backdrop is a dark enclosing wall behind the rail, not
  // an opening to daylight alongside the concourse.
  b.box((lo+hi)/2,railY-.188,-6.67,hi-lo,ceil-railY+.188,.38,0x64594e)
  for(let x=lo+1.6;x<hi-1;x+=8.2){
    b.box(x,railY-.19,-6.44,.45,ceil-railY+.15,.23,0x837a6c)
    b.box(x+3.46,y+.81,-6.449,5.72,.033,.026,0x705e50)
  }
  for(const z of [1.73,6.21,17.1,19.5]){
    for(let x=lo+1;x<hi;x+=3.8){
      if(holeAt(x,z,2.13,.37))continue
      b.box(x,ceil-.618,z,2.41,.148,.112,iron)
      b.quad([x-1.11,ceil-.625,z-.050],[x+1.11,ceil-.625,z-.050],
        [x+1.11,ceil-.625,z+.05],[x-1.11,ceil-.625,z+.05],0xfffadc,[1.34,1.34,1.34,1.34])
    }
  }
  for(const z of [5.93,19.25])for(let x=lo+3.1;x<hi;x+=7.58){
    if(holeAt(x,z,1.98,1.22))continue
    column(b,x,z,ceil-.16,high)
    if(z>15 && x>11 && x<62)bench(b,x+1.71,20.13)
  }

  // The photographed separator has a deep green grille, distinct lower
  // yellow guard and a darker horizontal handrail. Retain its old endpoints,
  // outside both public platforms and clear of the reviewed eastbound body.
  const divider={first:-44,last:69,z:13.05}
  const length=divider.last-divider.first,mid=(divider.first+divider.last)*.5
  const mesh=0x284747
  b.box(mid,railY+1.31,divider.z,length,.047,.061,0x345556)
  b.box(mid,railY+.52,divider.z,length,.027,.039,mesh)
  b.box(mid,railY+.32,divider.z,length,.024,.038,mesh)
  b.box(mid,railY+.134,divider.z,length,.084,.057,0x9f8038)
  b.box(mid,railY+.201,divider.z,length,.022,.061,0xd4ac50)
  const n=Math.ceil(length/1.17),span=length/n,m=high?8:5
  for(let i=0;i<=n;i++){
    const x=divider.first+i*span
    b.box(x,railY+.195,divider.z,.034,1.148,.06,0x345556)
    if(i===n)continue
    for(let j=1;j<m;j++)
      b.box(x+j*span/m,railY+.231,divider.z,high?.016:.019,1.095,.019,mesh)
  }
  const plate=nameplate('Itäkeskus','Östra centrum')
  if(plate){
    const labels=new Batch(itisWorld,plate)
    for(const z of [-6.25,20.54]){
      const k=z<0?1:-1
      for(let x=-37;x<88;x+=15.16){
        if(holeAt(x,z,4.7,.32))continue
        const a=x-k*2.28,e=x+k*2.28,v=z+k*.062
        b.box(x,y+1.98,z,4.64,.52,.112,iron)
        labels.quad([a,y+2.02,v],[e,y+2.02,v],[e,y+2.46,v],[a,y+2.46,v],0xffffff)
      }
    }
    finish.push(labels.finish(group),()=>plate.dispose())
  }
  finish.push(b.finish(group))
  return ()=>{for(const drop of finish)drop()}
}
