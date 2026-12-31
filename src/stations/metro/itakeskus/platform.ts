import {complete} from '../../../core/works.js'
import {initialLevel} from '../../../render/levels.js'
import {painted} from '../../../render/dress.js'
import {carriageLight} from '../../parts/platforms/gleam.js'
import {dressLast,laidBricks,rawConcrete,steelColumn,trodden} from '../../parts/platforms/surfaces.js'
import {platformLightSteps} from '../../parts/platforms/illumination.js'
import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {exitBoard,stationName,signSymbol} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {Batch,type Point,type Obstacle} from '../../parts/platforms/frame.js'
import {drinksMachine} from '../../parts/platforms/belongings.js'
import {Mesh,type Group} from 'three'
import {Fn} from 'three/tsl'
import {ITAKESKUS,banks,lifts,liftWidth,liftOpening,itisMallSides,itisWorld,platformY,railY,streetY,ceilingY,shoulderY,tallinnanaukioCover,westPlatformEdge,wellStart} from './layout.js'
import {paving,toilets,stoneFinish,stoneUV} from './halls.js'

const iron=0x433934,chrome=0xc0c1ba
const sides=[-1,1]
const ultra=initialLevel.passes===3
const origin=itisWorld([0,0,0]),along=itisWorld([1,0,0]),axis=[along[0]-origin[0],along[2]-origin[2]]
const bay=7.58
const piers=Array.from({length:18},(_,i)=>-44.9+bay*i)
const columns=piers.flatMap(x=>{
  const displayBay=x>22&&x<25
  const east=[x,displayBay?20.12:19.25]
  if(Math.abs(x-banks.eastW.bottom)<2)return [east]
  return [[x,x>8&&!displayBay?3.78:5.93],east]
})
const seats=[[10.15,3.78],[24.9,3.78],[55.2,3.78],[10.15,20.13],[16.77,20.13],[39.24,20.13],[47.34,20.13],[55.13,20.13]]
const vendingSites=[[20.62,3.78],[43.32,3.78],[28.27,20.02]]
const cases=[[13.09,3.78],[36.16,3.78],[51.14,3.78],[13.09,20.35],[36.16,20.35],[51.14,20.35]]

const wells=Object.values(banks)
const holes=wells.map(f=>[
  f.zone==='mall'?f.bottom-.15:wellStart(f),Math.max(f.top,f.bottom),f.z-f.half-.02,f.z+f.half+.02,
])
for(const l of lifts)holes.push(liftOpening(l,0))
const holeAt=(x:number,z:number,w:number,h:number)=>
  holes.some(([a,e,l,r])=>x-w/2<e&&x+w/2>a&&z-h/2<r&&z+h/2>l)
const supports=columns.filter(([x,z])=>!holeAt(x,z,1.98,.86))
const hasBin=(x:number,z:number)=>x>=8&&x<=61&&z!==5.93

export function itisPlatformObstacles():Obstacle[]{
  function disc(u:number,v:number,radius:number){
    const [x,,z]=itisWorld([u,platformY,v])
    return {stationId:ITAKESKUS,x,z,radius}
  }
  function row(x:number,z:number,width:number,radius:number){
    const span=width-2*radius
    if(span<=0)return [disc(x,z,radius)]
    const n=Math.ceil(span/Math.min(2*radius,radius+.24))
    return Array.from({length:n+1},(_,i)=>disc(x+span*(i/n-.5),z,radius))
  }
  return [
    ...supports.flatMap(([x,z])=>hasBin(x,z)?[disc(x,z,.412),disc(x,z-.48,.18)]:[disc(x,z,.412)]),
    ...seats.flatMap(([x,z])=>row(x,z,1.8,z<10?.47:.25)),
    ...cases.flatMap(([x,z])=>row(x,z,2.77,.12)),
    ...vendingSites.map(([x,z])=>disc(x,z,.53)),
    ...lifts.map(({x,z})=>disc(x,z,liftWidth)),
    ...toilets.filter(t=>t.base===platformY).map(({x,z,width,depth,across})=>
      disc(across?x+depth/2:x,across?z:z+depth/2,width/2)),
    ...wells.flatMap(f=>row((f.top+f.bottom)/2,f.z,Math.abs(f.top-f.bottom),f.half)),
  ]
}

function bench(b:Batch,x:number,z:number){
  const y=platformY
  for(const k of sides){
    b.box(x+k*.67,y,z,.129,.406,.174,chrome)
    b.box(x+k*.67,y+.008,z,.164,.035,.231,iron)
    b.box(x+k*.67,y+.395,z,.073,.046,z<10?.942:.502,iron)
  }
  for(const k of z<10?sides:[1]){
    const seat=z<10?z-k*.25:z
    for(let i=0;i<5;i++){
      const lo=k*(i*.076-.224),hi=lo+k*.071
      const h=y+.444+(i-3)**2*.003
      for(let j=-2;j<=2;j++)b.box(x+j*.362,h,seat+(lo+hi)/2,.351,.036,.071,0xecc180)
    }
    for(let i=0;i<5;i++)for(let j=-2;j<=2;j++)
      b.box(x+j*.362,y+.491+i*.078,seat+k*(.141+.018*i),.351,.072,.036,0xe3b577)
    for(const s of sides)for(const d of [0,.028]){
      const u=x+s*.67+d
      b.quad([u,y+.417,seat+k*.07],[u,y+.417,seat+k*.179],[u,y+.879,seat+k*.272],[u,y+.879,seat+k*.243],chrome)
    }
  }
}

function column(b:Batch,stone:Batch,sheet:Batch|undefined,x:number,z:number,h:number,high:boolean){
  const n=high?48:20
  const p=(i:number,y:number,r:number):Point=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]
  const a=platformY,d=a+1.965
  function gloss(i:number){
    const t=i*2*Math.PI/n
    return .28+.34*Math.cos(3*t)**4+.52*Math.cos(5*t+.16)**8+1.08*Math.sin(4*t+.45)**22
  }
  for(let i=0;i<n;i++){
    const s=gloss(i),t=gloss(i+1)
    const ring=(y:number,e:number,r:number,color:number,lo:number,hi:number)=>
      b.quad(p(i,y,r),p(i+1,y,r),p(i+1,e,r),p(i,e,r),color,[s*lo,t*lo,t*hi,s*hi])
    if(sheet)sheet.quad(p(i,a,.41),p(i+1,a,.41),p(i+1,d,.41),p(i,d,.41),0xc8d1d2,[.6,.6,1,1],(i+1)/n,d-a,0,i/n)
    else{
    ring(a,a+.047,.411,0x928573,.54,.8)
    ring(a+.047,a+.25,.41,0xc1b3a5,.47,.71)
    ring(a+.25,a+.92,.41,0xd4c9bd,.66,.97)
    ring(a+.92,d-.023,.41,0xc8d1d2,.95,1.18)
    }
    ring(d-.023,d,.412,0x958870,.58,1.55)
    stone.quad(p(i,d,.4),p(i+1,d,.4),p(i+1,h,.4),p(i,h,.4),0xcabead,[.68+.21*s,.68+.21*t,.25,.25])
  }
}

function coffer(b:Batch,x:number,u:number,z:number,v:number,h:number,flat:boolean){
  const lamp=Math.max(...[.34,5.98,17.42,20].map(t=>Math.max(0,1-Math.abs(t-(z+v)/2)/2.13)))
  const l=(.64+.37*lamp)*(.94+.06*Math.sin(x*17+z*13))
  const square=(a:number,y:number):Point[]=>[[x+a,y,z+a],[u-a,y,z+a],[u-a,y,v-a],[x+a,y,v-a]]
  const rim=square(0,h),throat=square(.066,h),crown=square(.132,h+.312)
  if(flat||Math.min(u-x,v-z)<.48){
    b.quad(rim[0],rim[1],rim[2],rim[3],0xafa292,[.83*l,l,l,.88*l])
    return
  }
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    b.quad(rim[j],rim[k],throat[k],throat[j],0xc2b7a3,[l,l,.81*l,.88*l])
    b.quad(throat[j],throat[k],crown[k],crown[j],0x918574,[.84*l,.97*l,.23*l,.18*l])
  }
  b.quad(crown[0],crown[1],crown[2],crown[3],0x847970,[.26*l,.41*l,.47*l,.36*l])
}

function fluorescent(b:Batch,x:number,z:number,h:number,high:boolean){
  const w=2.504,c=0x532c24
  b.box(x,h,z,w,.135,.184,c)
  b.box(x,h+.135,z,.036,.235,.034,0x282320)
  for(const k of sides){
    const s=z+k*.044,a=x-w*.471,e=x+w*.471
    b.quad([a,h-.036,s-.038],[e,h-.036,s-.038],[e,h-.036,s+.038],[a,h-.036,s+.038],
      0xfff6df,[1.34,1.42,1.42,1.34])
    b.quad([a,h-.036,s+k*.038],[e,h-.036,s+k*.038],[e,h+.005,s+k*.038],[a,h+.005,s+k*.038],0xffebcc)
    if(high)b.box(x+k*1.206,h-.047,z,.066,.077,.188,0xcac1b2)
  }
}

function bricks(){
  if(typeof document==='undefined')return
  return paint(512,512,c=>{
    c.fillStyle='#43372f';c.fillRect(0,0,512,512)
    for(let i=0;i<16;i++)for(let j=-1;j<8;j++){
      const v=Math.floor(14*Math.sin(i*86+(j+8)%8*184)),x=j*64+(i%2)*32,y=i*32
      c.fillStyle='rgb('+(186+v)+','+(106+v)+','+(62+v)+')'
      c.fillRect(x,y,61,27)
      c.fillStyle='#c98a5c';c.fillRect(x,y,61,1)
      c.fillStyle='#6d432d';c.fillRect(x,y+26,61,2)
    }
  })
}

function tiledBrick(b:Batch,wall:Batch,a:number,e:number,z:number,ceil:number){
  const y=platformY,k=z<0?1:-1
  const base=y+(k>0?.44:.167)
  b.box((a+e)/2,shoulderY,z-k*.103,e-a,ceil-shoulderY,.18,0x524a43)
  for(let x=a;x<e;x+=3.79){
    const u=Math.min(e,x+3.79),h=y+2.32,l=.94+.09*Math.sin(x*57)
    const color=wall===b?0x984d34:0xe6d6c9
    wall.quad([x,base,z],[u,base,z],[u,h,z],[x,h,z],color,[.49*l,.53*l,1.08*l,l])
    wall.quad([x,h,z],[u,h,z],[u,ceil,z],[x,ceil,z],color,[l,1.08*l,.18*l,.18*l])
  }
  const m=(a+e)/2
  b.box(m,base-.157,z,e-a,.157,.082,0x756b61)
  b.box(m,y+1.956,z+k*.076,e-a,.53,.127,0x453533)
  for(const [h,t,color] of [[1.995,2.184,bandWhite],[2.184,2.449,bandRed]]){
    const face=z+k*.149
    b.quad([a,y+h,face],[e,y+h,face],[e,y+t,face],[a,y+t,face],color)
  }
}

function* informationSteps(group:Group,b:Batch,ceil:number){
  const y=platformY
  const height=1704
  const map=batchArtwork(1024,height,c=>{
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
    for(const [i,exit] of ([
      ['A B','Bussit ja raitiovaunu','Bussar och spårvagn'],
      ['C','Tallinnanaukio','Revalsplan'],
      ['D','Itis','Tallinnanaukio / Revalsplan'],
      ['A B','Bussit ja raitiovaunu','Bussar och spårvagn'],
    ] as const).entries()){
      const y=384+i*168
      stationName(c,y,84,'Itäkeskus','Östra centrum')
      exitBoard(c,y+84,84,exit,'↑',0,768)
      signSymbol(c,'access',770,y+84,83,84)
      signSymbol(c,'lift',855,y+84,83,84)
      c.save()
      c.fillStyle='#007ac9';c.fillRect(940,y+84,84,84)
      c.translate(982,y+126);c.rotate(i<2?Math.PI/4:-Math.PI/4)
      signSymbol(c,'↑',-29,-29,58)
      c.restore()
    }
    stationName(c,1056,96,'Itäkeskus','Östra centrum')
    c.fillStyle='#fffcf3';c.fillRect(0,1152,1024,40)
    c.fillStyle='#bd241b';c.fillRect(0,1192,1024,512)
    for(const [i,title] of ['B   Itäkeskus','Östra centrum'].entries()){
      const x=512*i
      c.fillStyle=i?'#1185b2':'#cf2d1f';c.fillRect(x,1192,512,512)
      c.fillStyle='#fff';c.font='bold 34px Arial';c.fillText(title,x+13,1223,489)
      for(let j=0;j<4;j++)for(let k=0;k<2;k++){
        const a=x+j*125+8,v=1252+k*225
        c.fillStyle='#fffdf8';c.fillRect(a,v,119,215)
        c.fillStyle=i?'#005884':'#f8963b';c.fillRect(a+2,v+3,115,23)
        for(let l=0;l<14;l++){
          c.fillStyle=l%4?'#829093':'#182b4b'
          c.fillRect(a+4,v+34+12*l,19,6)
          c.fillRect(a+30,v+34+12*l,63+(l+j*k)%4*5,5)
        }
      }
    }
  })
  const panel=new Batch(itisWorld,map)
  function hanging(x:number,z:number,row:number,reverse:number){
    const w=row<2?2.16:3.26,h=row<2?.437:.535
    b.box(x,y+2.286,z,.154,h+.052,w+.058,0x202126)
    for(const s of sides){
      b.box(x,y+2.3+h,z+s*w*.34,.034,ceil-y-2.27-h,.038,iron)
      const u=x-s*.081,a=z-s*w/2,e=z+s*w/2,v=y+2.31
      const i=s===1?row:reverse,top=i<2?i*192:384+(i-2)*168
      const scale=(i<2?192:168)/height
      panel.quad([u,v,a],[u,v,e],[u,v+h,e],[u,v+h,a],0xffffff,undefined,1,scale-.002,1-top/height-scale+.001)
    }
  }
  for(const z of [1.39,17.73]){
    const east=z>10
    for(const x of [9.5,32.88,55.33])hanging(x,z,east?1:0,east?1:0)
    const back=east?banks.westReturnE:banks.westReturnW
    hanging(back.bottom-1.42,back.z,5,east?1:0)
    hanging(5.17,east?18.7:3.96,east?4:3,2)
    hanging(east?66.98:68.54,east?18.83:1.75,east?4:3,2)
  }
  for(const [x,z] of cases){
    b.box(x,y+.686,z,2.77,1.321,.124,0x464747)
    for(const k of sides)b.box(x+k*1.08,y,z,.082,.687,.081,chrome)
    for(const k of z<10?sides:[-1]){
      const a=x-k*1.34,e=x+k*1.34,v=z+k*.068
      for(const [lo,hi,top,scale] of [[.729,1.693,1192,512],[1.711,1.964,1056,136]])
        panel.quad([a,y+lo,v],[e,y+lo,v],[e,y+hi,v],[a,y+hi,v],0xffffff,undefined,1,
          (scale-3)/height,1-(top+scale-1.5)/height)
      b.box(x,y+1.68,v,2.71,.033,.077,0xfff6df)
    }
  }
  const dispose=yield* panel.finishing(group)
  return ()=>{dispose();map.dispose()}
}

function* trackPanelsSteps(group:Group,b:Batch){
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
  for(const [i,x] of piers.entries()){
    if(i===piers.length-1)continue
    for(const [j,dx] of [2,5.58].entries()){
      const u=x+dx,y=platformY+.486
      b.box(u,y,-6.27,3.55,1.421,.092,0x403331)
      if((j+i)%3===0){
        panels.quad([u-1.72,y+.039,-6.211],[u+1.72,y+.039,-6.211],
          [u+1.72,y+1.367,-6.211],[u-1.72,y+1.367,-6.211],0xffffff)
      }else{
        const tone=[0x318084,0xd86040,0x4b4583,0xe6a348,0xaacacf][(i+j)%5]
        for(let l=-1;l<=1;l++){
          b.box(u+l*1.15,y+.039,-6.205,1.117,1.324,.044,l===1?0xebd2a4:tone)
          for(let t=0;t<6;t++)b.box(u+l*1.15-.08,y+1.12-.082*t,-6.175,.69-.07*(t%3),.038,.029,0xf5ebd7)
        }
      }
    }
  }
  const dispose=yield* panels.finishing(group)
  return ()=>{dispose();art.dispose()}
}

function vending(b:Batch,x:number,z:number){
  const y=platformY
  b.box(x,y,z,.927,1.976,.86,0x8e8782)
  b.box(x,y+.035,z,.976,1.882,.834,0xd0151c)
  for(const k of sides){
    const f=x+k*.49
    b.box(f,y+.63,z-.053,.034,1.18,.668,0x192331)
    b.box(f,y+.29,z-.061,.028,.157,.56,0x423e3d)
    b.box(f,y+.12,z+.341,.033,1.69,.113,0x242027)
    b.box(f+k*.029,y+1.622,z+.341,.033,.071,.089,0x37b8e3)
    b.box(f,y+1.824,z,.026,.067,.78,0xfff6df)
    for(let i=0;i<5;i++){
      const h=y+.659+i*.225
      b.box(f+k*.031,h,z-.034,.049,.015,.683,chrome)
      for(let j=0;j<6;j++){
        const u=z-.314+j*.102
        b.box(f+k*.028,h+.03,u,.044,.138,.086,
          [0xabb9c5,0xc33625,0xf5bd66,0x477684,0x8db756][(j+2*i)%5])
        b.box(f+k*.052,h+.091,u,.012,.035,.071,0xf0d4bd)
      }
    }
    for(let j=0;j<7;j++)b.box(x,y+.12+j*.026,z+k*.434,.593,.009,.014,iron)
    b.box(x,y+.721,z+k*.434,.473,.929,.017,0x25212b)
    b.box(x,y+.778,z+k*.448,.32,.053,.019,0xeda35b)
    for(let i=0;i<18;i++){
      const p=i*Math.PI/9
      b.box(x+.15*Math.sin(p),y+1.318+.15*Math.cos(p),z+k*.448,.048,.048,.022,i%2?0xa13328:0xdb7354)
    }
  }
}

/** Station shoulder only: beneath both running beds and the platform edge,
 * bounded by the existing slab and outward retaining side. Native rail and
 * approach lining are separate surfaces. No secondary track or threshold. */
function* ballastShoulderSteps(group:Group,b:Batch,covered:boolean){
  const gravel=typeof document==='undefined'?undefined:paint(512,512,c=>{
    let seed=5011
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    c.fillStyle='#322e2b';c.fillRect(0,0,512,512)
    for(let i=0;i<6300;i++){
      const x=noise()*512,y=noise()*512,w=3+noise()*8,h=3+noise()*7
      c.fillStyle=['#655e53','#655f59','#564e47','#91897c','#504f4c'][i%5]
      c.beginPath();c.moveTo(x-w,y);c.lineTo(x-w*.4,y-h)
      c.lineTo(x+w,y-h*.33);c.lineTo(x+w*.6,y+h);c.fill()
      c.fillStyle='#f0dac955';c.fillRect(x-w*.43,y-h,1+w*.57,1.6)
    }
  })
  const batch=gravel?new Batch(itisWorld,gravel):b,a=-45.88,e=88.14
  for(const [l,r] of [[-6.67,1.35],[6.99,17.33]]){
    batch.quad([a,shoulderY,l],[e,shoulderY,l],[e,shoulderY,r],[a,shoulderY,r],
      gravel?0xc2c3c6:0x494647,[.75,.8,.93,.8],(e-a)/2.69,(r-l)/2.69)
  }
  if(covered){
    const {end,north,south}=tallinnanaukioCover
    batch.quad([e,shoulderY,north-.2],[end,shoulderY,north-.2],[end,shoulderY,south],[e,shoulderY,south],
      gravel?0xc2c3c6:0x494647,[.75,.28,.3,.81],(end-e)/2.69,(south-north+.2)/2.69)
  }
  for(const x of covered?[a]:[a,e]){
    const top=railY+.05
    batch.quad([x,shoulderY,7],[x,shoulderY,13.05],[x,top,13.05],[x,top,7],
      gravel?0xa2978d:0x524a43,[.51,.52,.78,.87],2.25,.23)
  }
  const dispose=gravel?yield* batch.finishing(group):undefined
  return ()=>{dispose?.();gravel?.dispose()}
}

function plazaUnderside(b:Batch){
  const {start,end,north,south}=tallinnanaukioCover
  const top=ceilingY-.32,panels=Math.ceil((end-start)/3)
  for(let i=0;i<panels;i++){
    const a=start+(end-start)*i/panels,e=start+(end-start)*(i+1)/panels
    const light=(1-i/panels)**2
    b.quad([a,top,north],[e,top,north],[e,top,south],[a,top,south],
      0x918777,[.064+.53*light,.046+.38*light,.046+.38*light,.064+.53*light])
    for(const z of [north,south]){
      const k=z<0?1:-1
      b.quad([a,shoulderY,z],[e,shoulderY,z],[e,top,z],[a,top,z],
        0x80766b,[.093+.44*light,.071+.37*light,.12+.71*light,.14+.72*light])
      b.box(a,shoulderY,z+.054*k,.104,top-shoulderY,.127,0x443f39)
      for(const h of [.72,.88])b.box((a+e)/2,railY+h,z+k*.169,e-a,.052,.044,0x2d2925)
      if(i%3===0)b.box((a+e)/2,top-.24,z+k*.174,.93,.068,.084,0xd3cfc2)
    }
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
export function buildItisPlatforms(...args:Parameters<typeof buildItisPlatformsSteps>){
  return complete(buildItisPlatformsSteps(...args))
}

export function* buildItisPlatformsSteps(group:Group,quality:'light'|'high',boarding?:ItisBoardNear){
  const high=quality==='high',b=new Batch(itisWorld)
  const y=platformY,ceil=ceilingY
  const westEdge=.56,eastEdge=15.99
  const finish:(()=>void)[]=[],stone=stoneFinish(high),brick=bricks()
  const slab=stone?new Batch(itisWorld,stone,undefined,stoneUV):b
  const wall=brick?new Batch(itisWorld,brick,undefined,([x,h])=>[x/2.1,h/1.21]):b
  // The picture only lets its corners count the way round a column.
  const sheet=ultra&&brick?new Batch(itisWorld,brick):undefined,decks:Mesh[]=[]
  const tile=typeof document==='undefined'?undefined:paint(512,512,c=>{
    c.fillStyle='#a49d92';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const v=Math.floor(240+8*Math.sin(i*84+j*172))
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(i*64,j*64,62.8,62.8)
    }
    if(stone){c.globalAlpha=.46;c.drawImage(stone.image,0,0)}
  })
  if(stone)finish.push(()=>stone.dispose())
  if(brick)finish.push(()=>brick.dispose())
  if(tile)finish.push(()=>tile.dispose())
  const shadows=[...seats,...vendingSites,...cases,...supports,...lifts.map(({x,z})=>[x,z])]
  for(const f of wells){
    const count=Math.ceil(Math.abs(f.top-f.bottom))
    for(let i=0;i<count;i++){
      const x=f.top+(f.bottom-f.top)*i/count
      for(const k of sides)shadows.push([x,f.z+k*(f.half-.27)])
    }
  }
  for(const [a,e,f,g] of [[-45.88,90.55,westEdge,7.065],[-46.52,88.14,eastEdge,20.56]]){
    const west=f===westEdge
    const front=(x:number)=>{
      const edge=west?westPlatformEdge(x):f
      return boarding?.(west?'west':'east',x,edge)??edge
    }
    const deck=tile?new Batch(itisWorld,tile,undefined,([x,,z])=>[(x+z)/3.96,(x-z)/3.96]):b
    const n=Math.ceil((e-a)/.45)
    const strips=west?15:9
    const shafts=lifts.filter(l=>l.deck===(west?1:0)).map(l=>liftOpening(l,-1))
    const joints=Array.from({length:n+1},(_,i)=>a+(e-a)*i/n)
    for(const [from,to] of shafts)joints.push(from,to)
    joints.sort((a,b)=>a-b)
    for(let i=1;i<joints.length;i++){
      if(i%60===0)yield
      const lo=joints[i-1],hi=joints[i],left=front(lo),right=front(hi)
      const shaft=shafts.find(([start,end])=>lo>=start&&hi<=end)
      const inShade=shadows.filter(([x])=>Math.abs(x-lo)<2)
      const light=([x,,z]:Point)=>{
        const glow=west?Math.min(Math.abs(z-.34),Math.abs(z-5.98)):Math.abs(z-17.42)
        const shadow=inShade.reduce((sum,[u,v])=>sum+.72*Math.exp(-((x-u)**2*.69+(z-v)**2*2)),0)
        return (.87+.18*Math.cos(x*1.25)**2+.61*Math.exp(-glow*glow*.82)-Math.min(shadow,.7))
      }
      const band=(l:number,r:number,t:number,u:number,tone:number,batch:Batch,h=y)=>{
        function span(a:number,b:number,c:number,d:number){
          if(a>=c&&b>=d)return
          const q:[Point,Point,Point,Point]=[[lo,h,a],[hi,h,b],[hi,h,Math.max(d,b)],[lo,h,Math.max(c,a)]]
          batch.quad(...q,tone,q.map(light))
        }
        if(!shaft)return span(l,r,t,u)
        const [,,near,far]=shaft
        span(l,r,Math.min(t,near),Math.min(u,near))
        span(Math.max(l,far),Math.max(r,far),t,u)
      }
      const back=west?g-.84:g
      band(left,right,left+.732,right+.732,0xa99e90,slab)
      band(left+.732,right+.732,left+.823,right+.823,0xdd9a2e,b)
      band(left+.823,right+.823,left+.84,right+.84,0xffedc1,b)
      if(west){
        band(back,back,g-.732,g-.732,0xdd9a2e,b)
        band(g-.732,g-.732,g,g,0xa99e90,slab)
      }
      const row=(v:number,j:number)=>v+.84+(back-v-.84)*j/strips
      for(let j=0;j<strips;j++)
        band(row(left,j),row(right,j),row(left,j+1),row(right,j+1),0xd6cfc3,deck)
      for(const [l,r] of [[left,right],[g,g]]){
        const face=(h:number,t:number,tone:number)=>b.quad([lo,h,l],[hi,h,r],[hi,t,r],[lo,t,l],tone,[.41,.4,.77,.83])
        face(shoulderY,y-.155,0x514742)
        face(y-.155,y,0xb7b0a5)
      }
      band(left,right,g,g,0x60594f,b,y-.012)
    }
    if(deck!==b){
      finish.push(yield* deck.finishing(group))
      const floor=ultra&&dressLast(group,Fn(()=>trodden(painted.mul(.64),8).add(carriageLight()))() as ReturnType<typeof trodden>)
      if(floor instanceof Mesh)decks.push(floor)
    }
  }

  finish.push(yield* ballastShoulderSteps(group,b,!!boarding))
  if(boarding)plazaUnderside(b)
  dWellBacking(b)
  yield
  b.box(77.78,shoulderY,22.07,20.72,y-shoulderY,3,0x736b60)
  b.box(66.55,shoulderY,22.07,1.74,y-shoulderY,3,0x736b60)
  b.box(65.76,y,22.05,.17,streetY-y-.27,2.98,0x786e62)
  b.box(66.55,y,23.54,1.74,streetY-y-.27,.17,0x786e62)
  b.box(66.55,streetY-.29,22.05,1.74,.19,2.98,0x786e62)
  paving(b,y,65.83,68.25,20.56,23.5,0xcac1b2)

  const lo=-48,hi=91,zl=-6.93,zr=21.4
  function cuts(a:number,e:number,idx:number){
    return [...new Set([a,e,...holes.flatMap(f=>f.slice(idx,idx+2).filter(t=>t>a&&t<e))])].sort((a,b)=>a-b)
  }
  const pitch=bay/7
  for(let i=-3;piers[0]+(i-.5)*pitch<hi;i++){
    if((i+3)%16===15)yield
    for(let j=-10;3.78+(j-.5)*pitch<zr;j++){
    const x=Math.max(lo,piers[0]+(i-.5)*pitch),z=Math.max(zl,3.78+(j-.5)*pitch)
    const u=Math.min(hi,piers[0]+(i+.5)*pitch),v=Math.min(zr,3.78+(j+.5)*pitch)
    if(u<=x||v<=z)continue
    if(!holeAt((u+x)/2,(v+z)/2,u-x,v-z)){
      coffer(slab,x,u,z,v,ceil-.32,j===0||j===14||i%21===0)
      continue
    }
    const xs=cuts(x,u,0),zs=cuts(z,v,2)
    for(let k=1;k<xs.length;k++)for(let l=1;l<zs.length;l++){
      const a=xs[k-1],e=xs[k],s=zs[l-1],t=zs[l]
      if(!holeAt((a+e)/2,(s+t)/2,.001,.001))
        coffer(slab,a,e,s,t,ceil-.32,true)
    }
  }
  }
  yield
  for(const [a,e,z] of [[lo,hi,-6.47],[-46.1,65.76,20.605],[68.25,89.3,20.605]]){
    const edges=cuts(a,e,0)
    for(let i=1;i<edges.length;i++){
      const u=edges[i-1],v=edges[i]
      if(!holeAt((u+v)/2,z,v-u-.001,.21))tiledBrick(b,wall,u,v,z,ceil-.29)
    }
  }
  for(const x of piers)b.box(x,railY-.19,-6.407,.33,ceil-railY-.12,.224,0x8c8275)
  for(const h of [-.61,-.39])b.box(21,y+h,-6.26,137,.066,.059,0x332f2d)
  for(let x=lo;x<hi;x+=.164)b.box(x,y-.88,-6.395,.044,1.31,.063,0xa8a295)
  for(const z of [.34,5.98,17.42,20]){
    for(let x=lo+1.3;x<hi-1;x+=2.52){
      if(holeAt(x,z,2.56,.37)||supports.some(([u,v])=>Math.abs(u-x)<1.674&&Math.abs(v-z)<.516))continue
      fluorescent(b,x,z,ceil-.654,high)
    }
  }
  for(const [x,z] of supports){
    column(b,slab,sheet,x,z,ceil-.31,high)
    if(!hasBin(x,z))continue
    const bin=(i:number,h:number,r:number):Point=>[x+Math.sin(i*Math.PI/8)*r,y+h,z-.48+Math.cos(i*Math.PI/8)*r]
    for(let i=0;i<16;i++){
      const l=.34+.75*Math.cos(i*.79)**4
      b.quad(bin(i,.58,.161),bin(i+1,.58,.161),bin(i+1,.98,.18),bin(i,.98,.18),chrome,[l,.82*l,1.15*l,1.22*l])
      b.quad(bin(i,.98,.18),bin(i+1,.98,.18),bin(i+1,.98,.131),bin(i,.98,.131),0xf0f0e2)
      b.quad(bin(i,.93,.153),bin(i+1,.93,.153),bin(i,.93,0),bin(i,.93,0),0x443c32)
    }
  }
  for(const [x,z] of seats)bench(b,x,z)
  if(ultra){
    // One machine that sells to both sides.
    const panes=new Batch(itisWorld)
    for(const [x,z] of vendingSites)for(const k of sides)drinksMachine(b,panes,x+k*.07,z,[k,0],platformY,-.07)
    finish.push(yield* panes.finishing(group,.2))
  }else for(const [x,z] of vendingSites)vending(b,x,z)
  yield
  if(typeof document!=='undefined')finish.push(yield* informationSteps(group,b,ceil),yield* trackPanelsSteps(group,b))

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
  for(const [x,a,e] of [[-45.39,.86,6.85],[-46.13,17.14,20.36],[90.45,-.66,6.91],[87.93,16.77,20.36]]){
    const z=(a+e)/2
    b.box(x,y,z,.082,1.04,e-a,0x4c5753)
    b.box(x,y+1.04,z,.108,.073,e-a,0xe2bc47)
    b.box(x,y+1.123,z,.105,ceil-y-1.41,e-a,0x504840)
    for(let u=a;u<e;u+=.294)b.box(x,y+.103,u,.126,2.889,.044,0x797265)
  }

  // The name stands in the red half of the strip on the wall.
  const plate=typeof document==='undefined'?undefined:paint(1024,64,c=>stationName(c,0,64,'Itäkeskus','Östra centrum'))
  if(plate){
    const labels=new Batch(itisWorld,plate)
    for(const z of [-6.317,20.452]){
      const k=z<0?1:-1
      for(let x=-33.57;x<87;x+=15.16){
        if(holeAt(x,z,4.7,.32))continue
        const a=x-k*2.12,e=x+k*2.12
        labels.quad([a,y+2.184,z],[e,y+2.184,z],[e,y+2.449,z],[a,y+2.449,z],0xffffff)
      }
    }
    finish.push(yield* labels.finishing(group),()=>plate.dispose())
  }
  if(slab!==b)finish.push(yield* slab.finishing(group))
  if(ultra&&slab!==b)dressLast(group,rawConcrete(.66))
  if(wall!==b)finish.push(yield* wall.finishing(group))
  if(ultra&&wall!==b)dressLast(group,laidBricks)
  if(sheet){
    finish.push(yield* sheet.finishing(group))
    dressLast(group,steelColumn(axis))
  }
  finish.push(yield* b.finishing(group))
  const lamplight=yield* platformLightSteps(group,{length:134,world:([x,h,z])=>itisWorld([x-46,h+y,z+10])},tile,'covered',stone)
  if(lamplight)finish.push(lamplight)
  // Finished floors join the group once more, so that whoever mirrors the room in them hears of it.
  for(const floor of decks){
    if(!Array.isArray(floor.material))floor.material.userData.platformFloor=true
    group.add(floor)
  }
  return ()=>{for(const drop of finish)drop()}
}
