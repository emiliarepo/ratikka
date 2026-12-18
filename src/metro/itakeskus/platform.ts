import {exitBoard} from '../stations/wayfinding.js'
import {nameplate,paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import type {Group} from 'three'
import {banks,lifts,liftDepth,liftWidth,itisMallSides,itisWorld,platformY,railY,streetY} from './layout.js'
import {paving,stoneFinish,stoneUV} from './halls.js'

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
  const value=(j:number)=>.54+.81*Math.cos(j*2*Math.PI/n)**10+.43*Math.cos(j*6*Math.PI/n)**14
  for(let i=0;i<n;i++){
    const s=value(i),t=value(i+1)
    const a=platformY,d=a+1.965,e=h
    b.quad(p(i,a,.41),p(i+1,a,.41),p(i+1,d,.41),p(i,d,.41),0xd3d3cc,[s*.7,t*.7,t,s])
    b.quad(p(i,d,.4),p(i+1,d,.4),p(i+1,e,.4),p(i,e,.4),0xafa393,[.75+.17*s,.75+.17*t,.5,.5])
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

function information(group:Group,b:Batch,ceil:number){
  const y=platformY
  const map=paint(1024,1024,c=>{
    c.fillStyle='#192331';c.fillRect(0,0,1024,1024)
    for(const [i,pair] of [['M1   Kivenlahti   Stensvik','M2   Tapiola   Hagalund'],
      ['M1   Vuosaari   Nordsjö','M2   Mellunmäki   Mellungsbacka']].entries()){
      const v=i*192
      c.fillStyle='#1037b3';c.fillRect(0,v,818,190)
      c.fillStyle='#f8fdff';c.font='bold 59px Arial'
      pair.forEach((s,j)=>c.fillText(s,19,v+72+j*87,782))
      c.beginPath();c.arc(923,v+95,84,0,Math.PI*2);c.fill()
      c.fillStyle='#17273b';c.font='bold 100px Arial';c.fillText(String(2-i),895,v+132)
    }
    exitBoard(c,384,128,['A B','Bussit ja raitiovaunu','Bussar och spårvagn'],'↑')
    exitBoard(c,512,128,['C','Tallinnanaukio','Revalsplan'],'↑')
    exitBoard(c,640,128,['D','Itis','Tallinnanaukio / Revalsplan'],'↑')
    c.fillStyle='#dfeced';c.fillRect(0,768,1024,256)
    for(let i=0;i<15;i++){
      c.fillStyle=i%3?'#cfcdbe':'#9bc698'
      c.fillRect(i*69,810+(i%3)*15,59,101)
      c.fillStyle='#ee3228';c.fillRect(0,956,1024,12)
      c.fillStyle='#102842';c.fillRect(i*69+19,947,26,29)
    }
    c.fillStyle='#007cbc';c.fillRect(0,768,1024,44)
    c.fillStyle='#fff';c.font='bold 32px Arial';c.fillText('B    Itäkeskus    Östra centrum',18,802)
  })
  const panel=new Batch(itisWorld,map)
  function hanging(x:number,z:number,row:number,reverse:number){
    const w=row<2?2.16:2.63,h=row<2?.437:.35
    b.box(x,y+2.286,z,.154,h+.052,w+.058,0x202126)
    for(const s of sides){
      b.box(x,y+2.3+h,z+s*w*.34,.034,ceil-y-2.27-h,.038,iron)
      const u=x-s*.081,a=z-s*w/2,e=z+s*w/2,v=y+2.31
      const i=s===1?row:reverse,top=i<2?i*192:384+(i-2)*128
      const scale=(i<2?192:128)/1024
      panel.quad([u,v,a],[u,v,e],[u,v+h,e],[u,v+h,a],0xffffff,undefined,1,scale-.004,1-top/1024-scale+.002)
    }
  }
  for(const z of [1.71,18.42]){
    const east=z>10
    for(const x of [9.5,31.9,54.1])hanging(x,z,east?1:0,east?1:0)
    for(const x of [6.8,61.2])hanging(x,z,east?4:3,2)
  }
  for(const x of [15.2,37.9,53.05]){
    b.box(x,y+.802,20.502,2.77,1.116,.124,0x464747)
    panel.quad([x+1.34,y+.858,20.435],[x-1.34,y+.858,20.435],[x-1.34,y+1.869,20.435],
      [x+1.34,y+1.869,20.435],0xffffff,undefined,1,.248,.001)
    b.box(x,y+1.89,20.409,2.71,.033,.077,0xfff6df)
  }
  const dispose=panel.finish(group)
  return ()=>{dispose();map.dispose()}
}

function trackPanels(group:Group,b:Batch){
  const art=paint(768,384,c=>{
    c.fillStyle='#153835';c.fillRect(0,0,768,384)
    const leaves=(count:number,base:number,seed:number)=>{
      for(let j=seed;j<seed+count;j++){
        c.fillStyle=['#155648','#0a8067','#48a77a','#608650','#188a88','#185537'][j%6]
        c.beginPath()
        c.ellipse(j*137%768,base+(j*73%127),9+j%12,21+j%49,j*.81,0,2*Math.PI)
        c.fill()
      }
    }
    leaves(120,-30,1)
    c.fillStyle='#ffd481';c.beginPath();c.arc(194,152,79,0,Math.PI*2);c.fill()
    c.fillStyle='#80984c';c.fillRect(0,244,768,140)
    for(let i=0;i<4;i++){
      const x=88+i*157
      c.fillStyle='#ec652f';c.fillRect(x,174,151,84)
      c.fillStyle='#ffc45d';c.fillRect(x,173,151,6)
      c.fillStyle='#233f41'
      for(let j=0;j<4;j++)c.fillRect(x+8+j*36,189,29,j===1?57:32)
    }
    leaves(143,288,158)
    for(let i=0;i<42;i++){
      c.fillStyle=i%2?'#f9b548':'#fbe0bc';c.beginPath();c.arc(i*103%768,274+(i*157%96),3+i%6,0,Math.PI*2);c.fill()
    }
  })
  const panels=new Batch(itisWorld,art)
  for(let x=-42.3;x<84;x+=8.2){
    b.box(x,platformY+.28,-6.328,3.8,1.79,.084,0x292426)
    panels.quad([x-1.84,platformY+.33,-6.28],[x+1.84,platformY+.33,-6.28],
      [x+1.84,platformY+2.02,-6.28],[x-1.84,platformY+2.02,-6.28],0xffffff)
  }
  const dispose=panels.finish(group)
  return ()=>{dispose();art.dispose()}
}

function vending(b:Batch,x:number,z:number){
  const y=platformY
  b.box(x,y,z,.99,1.98,.83,iron)
  b.box(x,y+.08,z,.95,1.86,.86,0xb51728)
  for(const k of sides){
    const f=z+k*.448
    b.box(x,y+.63,f,.87,1.18,.066,0x192331)
    b.box(x,y+.29,f,.6,.18,.057,0x343338)
    b.box(x,y+1.86,f,.83,.046,.078,0xfff6df)
    for(let i=0;i<5;i++){
      b.box(x,y+.69+i*.208,f+k*.034,.81,.019,.073,chrome)
      for(let j=0;j<7;j++)b.box(x-.332+j*.11,y+.719+i*.208,f+k*.046,.081,.132,.026,
        [0xabb9c5,0xc33625,0xf5bd66,0x477684,0x8db756][(j+2*i)%5])
    }
  }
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
  const finish:(()=>void)[]=[],stone=stoneFinish(high)
  if(stone)finish.push(()=>stone.dispose())
  const concreteSlab=stone?new Batch(itisWorld,stone,undefined,stoneUV):b
  for(const [a,e,f,g] of [[-45.88,90.55,westEdge,7.065],[-46.52,88.14,eastEdge,20.56]]){
    const deck=boarding||stone?new Batch(([x,y,z])=>{
      // Transform only this deck's floor paving / fascia and marker paint.
      // Stair shaft, floor levels, columns, roof and all public paths stand.
      const rail=boarding?.(f===westEdge?'west':'east',x,f)??f
      return itisWorld([x,y,rail+(z-f)*(g-rail)/(g-f)])
    },stone,undefined,stoneUV):b
    const n=boarding?Math.ceil((e-a)/.45):1
    for(let i=0;i<n;i++){
      const lo=a+(e-a)*i/n,hi=a+(e-a)*(i+1)/n
      paving(deck,y,lo,hi,f,g,0xd0c7b4,high?.5:.74,
        (x,z)=>.78+.12*Math.sin(x*1.65)**2+.34*Math.cos((z-f-1.24)*1.3)**8)
      deck.box((lo+hi)/2,shoulderY,(f+g)/2,hi-lo,railY-.072-shoulderY,g-f,0x60594f)
      deck.box((lo+hi)/2,railY-.075,(f+g)/2,hi-lo,y-railY+.07,g-f,0x786f62)
      for(const z of [f+.18,...(f===westEdge?[g-.19]:[])]){
        const k=z===f+.18?-1:1
        deck.quad([lo,y+.008,z],[hi,y+.008,z],[hi,y+.008,z+k*.069],[lo,y+.008,z+k*.069],
          0xd9ae50,[.86,.94,1.02,1.03])
      }
    }
    if(deck!==b)finish.push(deck.finish(group))
  }

  ballastShoulder(b,-45.88,88.14,-6.67,1.35,high)
  ballastShoulder(b,-45.88,88.14,6.99,17.33,high)
  dWellBacking(b)
  b.box(77.78,shoulderY,22.07,20.72,y-shoulderY,3,0x736b60)
  b.box(66.55,shoulderY,22.07,1.74,y-shoulderY,3,0x736b60)
  b.box(65.76,y,22.05,.17,streetY-y-.27,2.98,0x786e62)
  b.box(66.55,y,23.54,1.74,streetY-y-.27,.17,0x786e62)
  b.box(66.55,streetY-.29,22.05,1.74,.19,2.98,0x786e62)
  paving(b,y,65.83,68.25,20.56,23.5,0xcac1b2)

  // Concrete waffle slab is opaque and continuous only off the open
  // approach wells. The painted red hall roof is visible above each well.
  const lo=-48,hi=91,zl=-6.93,zr=21.4
  const holes=Object.values(banks).map(f=>[
    Math.min(f.top,f.bottom)-.15,Math.max(f.top,f.bottom)+.15,f.z-f.half-.02,f.z+f.half+.02,
  ])
  for(const l of lifts)holes.push([l.x-liftDepth,l.x+liftDepth,l.z-liftWidth,l.z+liftWidth])
  const holeAt=(x:number,z:number,w:number,h:number)=>
    holes.some(([a,e,l,r])=>x-w/2<e&&x+w/2>a&&z-h/2<r&&z+h/2>l)
  const step=1.39
  for(let x=lo;x<hi;x+=step)for(let z=zl;z<zr;z+=step){
    const w=Math.min(step,hi-x),h=Math.min(step,zr-z),a=x+w/2,t=z+h/2
    if(holeAt(a,t,w,h))continue
    b.box(a,ceil,t,w,.13,h,0x847f71)
    b.box(a,ceil-.32,z,w,.321,.134,concrete)
    b.box(x,ceil-.32,t,.134,.321,h,concrete)
    if(high){
      concreteSlab.quad([x+.12,ceil-.072,z+.12],[x+w-.12,ceil-.072,z+.12],[x+w-.12,ceil-.072,z+h-.12],
        [x+.12,ceil-.072,z+h-.12],0x686259,[.47,.65,.82,.74])
    }
  }

  for(const [l,r,c] of [[-46.1,22.17,20.56],[22.17,65.76,20.56],[68.25,89.3,20.56]]){
    const edges=[l,r,...holes.flatMap(([a,e,near,far])=>near<c&&far>c?
      [a,e].filter(x=>x>l&&x<r):[])].sort((a,b)=>a-b)
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1],e=edges[i]
      if(!holeAt((a+e)/2,c,e-a,.24))tiledBrick(b,a,e,c+.135,ceil,high)
    }
  }
  // The opposite backdrop is a dark enclosing wall behind the rail, not
  // an opening to daylight alongside the concourse.
  b.box((lo+hi)/2,shoulderY,-6.67,hi-lo,ceil-shoulderY,.38,0x64594e)
  for(let x=lo+1.6;x<hi-1;x+=8.2){
    b.box(x,railY-.19,-6.44,.45,ceil-railY+.15,.23,0x837a6c)
    b.box(x+3.46,y+.81,-6.449,5.72,.033,.026,0x705e50)
  }
  for(const h of [2.09,2.27])b.box(21,y+h,-6.295,137,h<2.1?.18:.26,.057,h<2.1?0xf9eac9:0xc72828)
  for(const z of [1.73,6.21,17.1,19.5]){
    for(let x=lo+1;x<hi-1;x+=2.52){
      if(holeAt(x,z,2.56,.37))continue
      b.box(x,ceil-.654,z,2.511,.148,.154,iron)
      b.box(x,ceil-.505,z,.039,.505,.034,0x3c3933)
      b.quad([x-1.203,ceil-.661,z-.062],[x+1.203,ceil-.661,z-.062],
        [x+1.203,ceil-.661,z+.062],[x-1.203,ceil-.661,z+.062],0xfffadc,[1.34,1.34,1.34,1.34])
    }
  }
  for(const axis of [5.93,19.25])for(let x=lo+3.1;x<hi;x+=7.58){
    const middle=x>8&&x<61,z=axis<10&&middle?3.78:axis
    if(holeAt(x,z,1.98,1.22))continue
    column(b,x,z,ceil-.16,high)
    if(!middle)continue
    if(z<10||x<11||x>56)bench(b,x+1.8,z<10?z:20.13)
    if(z>10&&x>11&&x<56)bench(b,x-1.73,20.13)
    b.box(x,y+.55,z-.46,.36,.46,.24,chrome)
    b.box(x,y+1.01,z-.46,.37,.017,.24,0x393935)
  }
  vending(b,20.62,3.78)
  vending(b,43.32,3.78)
  vending(b,28.27,20.02)
  if(typeof document!=='undefined')finish.push(information(group,b,ceil),trackPanels(group,b))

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
  if(concreteSlab!==b)finish.push(concreteSlab.finish(group))
  finish.push(b.finish(group))
  return ()=>{for(const drop of finish)drop()}
}
