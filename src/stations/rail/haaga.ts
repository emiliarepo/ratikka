import {tramStair} from './huopalahti-plan.js'
import {cutAlong,type Cut} from './ground-cuts.js'
import {directionBoard} from './platform-boards.js'
import type {Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck,deckAt,type Walk} from './access.js'
import {platformLift,type StationLift} from './station-lifts.js'
import {glowing,type StationBatch} from './station-batch.js'

// Along increases towards the airport on P. Across is positive on the I side.
function frame(x:number,z:number,y:number,tx:number){
  return {x,z,y,tx,tz:-Math.sqrt(1-tx*tx)}
}
const hoplax=frame(-2965.52,-5436.17,22.71,-.812)
const north=frame(-3453.93,-6747.62,28.81,.393)
const gamlas=frame(-3800.71,-7764.3,24.56,-.841)
const gamlasScreen=(side:number)=>side<0?-6.1:7.33
const rock=frame(-4689.79,-8878.56,23.91,-.432)
const steel=0x46525b,green=0x236e70,blue=0x244882

export function haagaRoofs(ids:Set<string>){
  const roofs:string[]=[]
  if(ids.has('w88221987')&&ids.has('w88221984'))roofs.push('bw27780124')
  if(ids.has('w22889182'))roofs.push('bw147139003')
  if(ids.has('w22889185'))roofs.push('bw154572972')
  if(ids.has('w22889182')&&ids.has('w22889185'))roofs.push('bw439866570')
  return roofs
}

export function haaga(ids:Set<string>,m:StationBatch,root:Group,panes:Batch,level:(x:number,z:number,y:number)=>number){
  const lifts:StationLift[]=[],paths:Walk[]=[],cuts:Cut[]=[]
  function path(id:string,width:number,steps:number,...points:Point[]){
    paths.push(accessDeck({id,width,steps,points,covered:false},m))
  }
  function sign(p:LinePose,r:number,h:number,s:number,side:number,text:string,size:'wide'|'compact'='wide'){
    directionBoard(root,xyz(p,r,h,s),Math.atan2(side*p.tz,-side*p.tx),text,size)
  }
  function lift(p:LinePose,id:string,r:number,s:number,street:number,tracks:string,exit:string,end:number){
    lifts.push(platformLift(m,p,r,s,end,{id,levels:[p.y,street],destinations:[tracks,exit]},'haaga',green))
  }
  function seat(frame:LinePose,r:number,s:number,side:number,y=frame.y){
    const p={...frame,y},colour=frame===rock?0xa9a9a0:0xb33442
    m.seats.push(xyz(p,r,0,s))
    m.solid.whole(()=>{
      for(const d of [-.8,.8])m.solid.axis(p,r,.21,s+d,.46,.42,.09,steel)
      for(const d of [-.16,0,.16])m.solid.axis(p,r+d,.46,s,.145,.09,2.2,frame===hoplax?0xbe8053:colour)
      for(const h of [.72,.91])m.solid.axis(p,r+side*.24,h,s,.08,.16,2.2,frame===hoplax?0xae7247:colour)
    })
  }
  // The waist rail keeps the glass solid even where the platform rises above the sill.
  function screen(p:LinePose,r:number,a:number,b:number,low:number,high:number,colour:number){
    const n=Math.ceil((b-a)/1.55),at=(h:number,s:number)=>xyz(p,r,h,s)
    for(let i=0;i<n;i++){
      const s=a+(b-a)*i/n,t=a+(b-a)*(i+1)/n
      panes.quad(at(low,s),at(high,s),at(high,t),at(low,t),0xb6ccd4)
      if(i)m.axis(p,r,(low+high)/2,s,.067,high-low,.065,colour)
    }
    m.solid.axis(p,r,low+.95,(a+b)/2,.093,.069,b-a,colour)
    for(const h of [low,high])m.axis(p,r,h,(a+b)/2,.093,.069,b-a,colour)
    if(high-low>2)m.axis(p,r,low+1.86,(a+b)/2,.093,.069,b-a,colour)
  }
  function canopy(p:LinePose,side:number,r:number,a:number,b:number,name:string){
    const paint=p===north?green:blue
    const n=Math.ceil((b-a)/6),bay=(b-a)/n
    // The eave on the track side stops short of the trains.
    const eaves=[-1,1].map(d=>r-side+d*(d===side?1.53:1.25))
    for(let i=0;i<=n;i++){
      const s=a+i*bay
      m.solid.axis(p,r,1.66,s,.16,3.72,.16,paint)
      for(const edge of eaves)m.beam(xyz(p,r-side,3.31,s),xyz(p,edge,3.49,s),.13,.14,steel)
      if(i===n)break
      for(const edge of eaves){
        m.quad(xyz(p,r-side,3.4,s),xyz(p,edge,3.58,s),xyz(p,edge,3.58,s+bay),xyz(p,r-side,3.4,s+bay),0xaaa79f)
        m.axis(p,edge,3.55,s+bay/2,.13,.28,bay,paint)
        for(let j=1;j<5;j++){
          const u=s+j*bay/5
          m.beam(xyz(p,r-side,3.37,u),xyz(p,edge,3.55,u),.06,.08,steel)
        }
      }
      m.axis(p,r-side,3.28,s+bay/2,.3,.22,bay,paint)
      m.solid.axis(p,r,.08,s+bay/2,.16,.56,bay,0x99978c)
      // Leave space above the glass for transverse displays on the narrow platforms.
      const named=i%4===1
      screen(p,r,s,s+bay,.36,p===gamlas||named?3.49:2.2,paint)
      if(p===gamlas){
        const tint=side<0?0xaf3b45:0x245eb1
        m.axis(p,r,2.96,s+bay/2,.023,.76,bay,tint)
      }
      m.axis(p,r-side*1.4,3.28,s+bay/2,.16,.07,2.6,glowing)
      if(named){
        const [x,y,z]=xyz(p,r-side*.4,0,s+bay/2)
        seat(p,r-side*.4,s+bay/2,side,level(x,z,y))
        m.axis(p,r-side*.09,2.44,s+bay/2,.09,.66,4.04,steel)
        sign(p,r-side*.14,2.44,s+bay/2,side,(side<0?'1   ':'2   ')+name)
      }
    }
  }
  for(const side of [-1,1]){
    const west=side<0
    if(ids.has(west?'w88221987':'w88221984')){
      const p=north,r=side*10.6,street=22.94,h=street-p.y
      const at=(u:number,s:number,y=0)=>xyz(p,u,y,s)
      canopy(p,side,side*6.28,-77,-15,'Pohjois-Haaga · Norra Haga')
      canopy(p,side,side*6.16,24,80,'Pohjois-Haaga · Norra Haga')
      path('Pohjois-Haaga',6,0,at(side*5,-3),at(r,-3))
      path('Pohjois-Haaga',5,0,at(side*5,18),at(r,18))
      path('Pohjois-Haaga',2.8,35,at(r,15.5),at(r,1,h))
      path('Pohjois-Haaga',4,0,at(r,-5,h),at(r,2,h))
      path('Pohjois-Haaga',4,0,at(0,0,h),at(west?-18:21,0,h))
      lift(p,west?'n4574649483':'n4574649481',r,-7,street,west?'Raide 1':'Raide 2','Asemahalli',1)
      // The lower doors open away from the stairs.
      path('Pohjois-Haaga',3,0,at(r,-8.2,h),at(r,-11,h),at(side*14,-11,h),at(side*14,0,h))
      m.axis(p,side*9.8,3.82,4,8.6,.36,31,0xb7b8b2)
      for(const s of [-10,-4,4,12,19])m.axis(p,side*13.4,(3.7+h)/2,s,.28,3.7-h,.28,green)
      for(const s of [2.4,5.6])m.axis(p,side*12.8,3.31,s,.06,.7,.06,steel)
      sign(p,side*12.8,2.7,4,side,'↓  Asemahalli · Stationshall')
      for(const [a,b] of [[-11.4,-2.5],[2.5,19.5]]){
        const mid=(a+b)/2
        m.axis(p,side*15.65,h+.49,mid,.18,.98,b-a,0xa76657)
        screen(p,side*15.65,a,b,h+.98,h+2.9,green)
        m.axis(p,side*15.65,h+2.96,mid,.22,.28,b-a,green)
        for(let s=a;s<=b;s+=2.2)m.axis(p,side*15.65,h+1.5,s,.15,3,.14,steel)
      }
      m.axis(p,side*11.4,h+3.26,0,9,.31,5.1,0xb3b4ac)
      for(const s of [-1.8,1.8])m.axis(p,side*11.4,h+3.06,s,8,.08,.15,glowing)
      sign(p,side*15.8,h+2.64,0,-side,west?'1  P   Lentoasema':'2  I   Helsinki')
      if(!west){
        m.axis(p,8.04,h+1.44,-6,2.2,2.88,4.5,0x948a7b)
        m.axis(p,9.16,h+1.05,-5.45,.09,2.1,1.1,green)
        sign(p,9.24,h+2.5,-6,-1,'WC')
      }
      // The central span links the two lower halls below the tracks.
      m.axis(p,side*3.45,h+3.26,0,6.9,.31,6.64,0xb3b4ac)
      for(const s of [-3,3]){
        m.axis(p,side*4,h+1.56,s,.64,3.12,.64,0xab7266)
        for(const y of [.15,2.91])m.axis(p,side*4,h+y,s,.72,.3,.72,steel)
      }
    }
    if(ids.has(west?'w22889182':'w22889185')){
      const p=gamlas,r=gamlasScreen(side)
      canopy(p,side,west?r:6.8,-39,west?-25:0,'Kannelmäki · Gamlas')
      canopy(p,side,r,west?-15:9,40,'Kannelmäki · Gamlas')
      const s=west?-20:4.4
      path(west?'w147151808':'w331519713',3,0,xyz(p,r-side,0,s),xyz(p,west?-15.5:20.7,west?.2:.56,s))
      if(!west)path('w38078649',3,0,xyz(p,6,0,45.8),xyz(p,23.9,-.15,45.8))
    }
    if(ids.has(west?'w30727334':'w30727336')){
      for(const s of [-72,-24,24,72])seat(rock,side*8.46,s,side)
      path(west?'w248446667':'w190644723',2.7,0,xyz(rock,side*7.4,0,-114),xyz(rock,west?-7.7:7.1,-.42,-141),xyz(rock,west?-8.6:7.3,-.6,-168))
      // The paths turn away from the tracks before they leave the bank.
      const width=2.7,way=[xyz(rock,side*7.4,0,114),xyz(rock,side*7.6,-.23,131),xyz(rock,side*7.3,west?.38:-.58,155),
        xyz(rock,side*7.25,-.65,210),xyz(rock,west?-12.2:15.1,-1.06,251)]
      path(west?'w672842645':'w672842641',width,0,...way)
      for(let i=1;i<way.length;i++)cuts.push({...cutAlong(way[i-1],way[i],width,.3),below:28})
    }
  }
  if(ids.has('w30727334')&&ids.has('w30727336')){
    // Match the protective lining at the two surveyed portal centres.
    const p=frame(-4639.492,-8773.587,23.36,-100.114/Math.hypot(100.114,208.911))
    for(const end of [-1,1]){
      const s=end<0?0:Math.hypot(100.114,208.911)
      for(let j=0;j<20;j++){
        const arch=(i:number,d:number)=>{
          const a=Math.PI*i/20
          return xyz(p,(10.4+d)*Math.cos(a),3.12+(5.33+d)*Math.sin(a),s+end*.15)
        }
        m.quad(arch(j,0),arch(j+1,0),arch(j+1,.52),arch(j,.52),0xaba99e)
        const top=(i:number)=>xyz(p,10.92*Math.cos(Math.PI*i/20),end<0?10:13,s+end*.15)
        m.quad(arch(j,.52),arch(j+1,.52),top(j+1),top(j),j%3===0?0x706963:0x78716b)
      }
      for(const side of [-1,1]){
        m.axis(p,side*11.92,4.55,s,3.04,10.1,.48,0x78716b)
        m.axis(p,side*10.64,1.51,s+end*.18,.52,3.3,.38,0xaba99e)
      }
      m.axis(p,0,9.33,s+end*.22,22,.48,.34,blue)
    }
  }
  const detour=ids.has('w22889182')&&ids.has('w22889185')
  if(detour){
    const p=gamlas
    // OSM places the closed bridge roof two levels above Sitratie.
    m.axis(p,-20.35,6.65,21.3,25,.34,4,0x93999a)
    for(const s of [19.55,23.05]){
      m.axis(p,-20.35,6.31,s,25,.5,.2,steel)
      for(const r of [-31.9,-9.1])m.axis(p,r,3.04,s,.3,6.1,.3,steel)
    }
    for(const [side,r,s] of [[-1,-7.2,20],[1,8.4,26]]){
      m.solid.whole(()=>{
        for(const d of [-2,2])m.solid.axis(p,r,1.1,s+d,.1,2.2,.1,steel)
        for(const h of [.46,1.1,1.8])m.solid.axis(p,r,h,s,.09,.16,4.1,0xe68c34)
      })
      // The bars stand outside the shelter. Read the notice from the platform.
      sign(p,gamlasScreen(side)-side*.14,1.66,s,side,'Asemasilta suljettu · Stängd','compact')
    }
    const at=(r:number,s:number,y:number)=>xyz(p,r,y-p.y,s)
    path('w1512379957',2,0,at(-5.3,42,24.5),at(-5.32,121,24.43),at(-6.3,123.5,24.43))
    path('w330716954',2.3,32,at(-6.3,123.5,24.43),at(-6.4,137.4,19.2))
    path('w331218055',3,0,at(-6.4,137.4,19.2),at(-6.3,139.4,19.15),at(11.3,133,19))
    path('w22975334',2.3,30,at(13,130.1,19),at(13,117.5,24))
    path('w1550658830',2.4,0,at(13,130.1,19),at(11.3,133,19))
    path('w1512379958',2.5,0,at(6.3,85.3,24.45),at(12.9,85.4,24.35),at(13,117.5,24))
    path('w154572964',2.1,0,at(6.2,45.8,24.5),at(6.3,85.3,24.45))
    for(const side of [-1,1]){
      const r=side*6.4
      m.axis(p,r,2.36,44,.12,4.72,.12,blue)
      sign(p,r,2.65,44,side,'↑  Kiertotie · Omväg')
      for(const s of [129,143])m.axis(p,side*3.4,-3.18,s,.42,4.2,.42,0x989491)
    }
  }
  const junction=ids.has('w852607670')&&ids.has('w852607669')
  if(junction){
    const p=hoplax
    const at=(r:number,s:number,y=22.71)=>xyz(p,r,y-p.y,s)
    path('w458899750',2.4,0,at(1.6,-1.2,17.27),at(1.6,-1.8,17.27),at(-11.7,-1.8,17.23))
    path('w25423951',2.8,0,at(.4,-18.3,16.96),at(.4,-12,16.96),at(-11.7,-12,16.96))
    for(const side of [-1,1]){
      const r=.35+side*1.52
      m.axis(p,r,.51,-30.5,.1,1.02,12.4,green)
      m.axis(p,r,1.06,-30.5,.15,.1,12.4,steel)
      sign(p,r+side*.12,2.4,-30,-side,'↓  15   Eliel Saarisen tie')
      for(const s of [-36,-30,-24])m.axis(p,r,1.77,s,.13,3.54,.13,green)
    }
    m.axis(p,.35,3.6,-30,3.6,.18,13,0x928979)
    for(const s of [28,56,84]){
      seat(p,-.33,s,-1)
      seat(p,.95,s,1)
      m.axis(p,.31,1.72,s,.17,3.44,.17,green)
      for(const side of [-1,1])sign(p,.31+side*.12,2.72,s,side,side<0?'4   Huopalahti · Hoplax':'3   Huopalahti · Hoplax')
    }
  }
  if(junction){
    // Keep the outside bank out of the two packed rail stairs, from
    // the lower landing through the slot in the platform above.
    for(const [s,r,low,high] of [[-18.05,.35,16.96,22.54],[-16.5,18.91,17.02,22.48]] as const){
      // The treads belong to the city tile. The station ground survey
      // needs the supporting slab beneath them to cut the sloping bank.
      const a=r-1.5,b=r+1.5,end=-36.6
      const foot=(d:number)=>xyz(hoplax,d,low-.5-hoplax.y,s)
      const head=(d:number)=>xyz(hoplax,d,high-.5-hoplax.y,end)
      m.quad(foot(a),head(a),head(b),foot(b),0x89857e)
      for(const d of [a,b])m.axis(hoplax,d,-2.4,(s+end)/2,.12,6.8,s-end,0xb9b4a8)
      cuts.push({p:hoplax,s:[end,s],r:[a,b],lined:true})
    }
    // A footing under each tiled turn closes the seam where the bank
    // drops below the floor. Keep the cut faces behind the room lining.
    for(const [s0,s1,r0,r1,y] of [[-18.55,-13.95,-13.7,-9.7,16.96],[1.5,5.85,-33.1,-29,16.98]] as const){
      m.axis(hoplax,(r0+r1)/2,y-.5-hoplax.y,(s0+s1)/2,r1-r0,.16,s1-s0,0x89857e)
      cuts.push({p:hoplax,s:[s0,s1],r:[r0,r1],above:y-.04,below:y+3,lined:true})
    }
    for(const [r0,r1,s0,s1] of [[-12,2.8,-3.05,-.55],[-12,1.88,-13.42,-10.58]] as const)
      cuts.push({p:hoplax,s:[s0,s1],r:[r0,r1]})
  }
  function surface(x:number,z:number,y:number){
    if(x> -2750||z> -5200||z< -9200||!Number.isFinite(y))return null
    return (junction&&tramStair(x,z,y))||deckAt(paths,x,z,y)
  }
  // The packed tram lining extends above rail level. Only the two upper
  // walking strips cross its walls. Keep all lower collisions and stair jambs.
  function overTram([,y]:Point,x:number,z:number){
    if(!junction||Math.abs(y-hoplax.y)>.08||Math.abs(x-hoplax.x)>24)return false
    const s=(x-hoplax.x)*hoplax.tx+(z-hoplax.z)*hoplax.tz
    const r=(z-hoplax.z)*hoplax.tx-(x-hoplax.x)*hoplax.tz
    return s> -20&&s<7&&r> -4.25&&r<4.9&&(r< -1.35||r>2.2||s> -13)
  }
  return {surface,lifts,cuts,overTram}
}
