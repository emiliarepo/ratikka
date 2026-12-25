import type {Cut} from './ground-cuts.js'
import {boardMaterial} from './platform-boards.js'
import {Mesh,PlaneGeometry,type Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck} from './access.js'
import type {StationLift} from './station-lifts.js'
import {glowing,type StationBatch} from './station-batch.js'

// Along increases towards the airport on P. Across is positive on the I side.
function frame(x:number,z:number,y:number,tx:number){
  return {x,z,y,tx,tz:-Math.sqrt(1-tx*tx)}
}
const hoplax=frame(-2965.52,-5436.17,22.71,-.812)
const hoplaxHoles=[{r:1.6,s:0,w:2.2,l:2.54},{r:.35,s:-30.5,w:2.93,l:12.4}]
export function haagaOpenings(ids:string[]){
  if(ids.includes('w852607670')||ids.includes('w852607669'))
    return {pose:hoplax,holes:hoplaxHoles,colour:0xb4afa4}
}
const north=frame(-3453.93,-6747.62,28.81,.393)
const gamlas=frame(-3800.71,-7764.3,24.56,-.841)
const rock=frame(-4689.79,-8878.56,23.91,-.432)
const steel=0x46525b,green=0x236e70,blue=0x244882

export function haagaRoofs(ids:Set<string>){
  const roofs:string[]=[]
  if(ids.has('w88221987')&&ids.has('w88221984'))roofs.push('bw27780124')
  if(ids.has('w22889182'))roofs.push('bw147139003')
  if(ids.has('w22889185'))roofs.push('bw154572972')
  if(ids.has('w22889182')&&ids.has('w22889185'))roofs.push('bw439866570')
  if(ids.has('w852607670')&&ids.has('w852607669'))roofs.push('b838904','b771527','b781798','b838934')
  return roofs
}

export function haaga(ids:Set<string>,m:StationBatch,root:Group){
  const lifts:StationLift[]=[],paths:ReturnType<typeof accessDeck>[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[]
  function path(id:string,width:number,steps:number,...points:Point[]){
    paths.push(accessDeck({id,width,steps,points,covered:false},m))
  }
  function sign(p:LinePose,r:number,h:number,s:number,side:number,text:string){
    const material=boardMaterial(1024,164,c=>{
      c.fillStyle='#132758'
      c.fillRect(0,0,1024,164)
      c.fillStyle='white'
      c.font='bold 84px Arial'
      c.textAlign='center'
      c.fillText(text,512,113,975)
    })
    const face=new Mesh(new PlaneGeometry(4,.64),material)
    face.rotation.y=Math.atan2(side*p.tz,-side*p.tx)
    face.position.set(...xyz(p,r,h,s))
    face.userData.dispose=()=>{material.map?.dispose();face.geometry.dispose();face.material.dispose()}
    root.add(face)
  }
  function lift(p:LinePose,id:string,r:number,s:number,street:number,tracks:string,exit:string,end:number){
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id,center:[x,z],direction:[end*p.tx,end*p.tz],levels:[p.y,street],destinations:[tracks,exit]})
    const height=p.y-street+2.7
    m.axis(p,r,2.7,s,2.6,.18,2.9,steel)
    for(const side of [-1,1]){
      m.axis(p,r+side*1.08,2.7-height/2,s,.14,height,2.6,green)
      for(const end of [-1,1])m.axis(p,r+side*1.1,2.7-height/2,s+end*1.24,.2,height,.18,steel)
    }
  }
  function seat(p:LinePose,r:number,s:number,side:number){
    m.seats.push(xyz(p,r,0,s))
    for(const d of [-.8,.8])m.axis(p,r,.21,s+d,.46,.42,.09,steel)
    for(const d of [-.16,0,.16])m.axis(p,r+d,.46,s,.145,.09,2.2,0xbe8053)
    for(const h of [.72,.91])m.axis(p,r+side*.24,h,s,.08,.16,2.2,0xae7247)
    barriers.push((x,z)=>Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz-r)<.49&&Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz-s)<1.3)
  }
  function canopy(p:LinePose,side:number,r:number,a:number,b:number,name:string){
    const paint=p===north?green:blue
    const n=Math.ceil((b-a)/6),bay=(b-a)/n
    // The eave on the track side stops short of the trains.
    const eaves=[-1,1].map(d=>r-side+d*(d===side?1.53:1.25))
    for(let i=0;i<=n;i++){
      const s=a+i*bay
      m.axis(p,r,1.66,s,.16,3.32,.16,paint)
      for(const edge of eaves)m.beam(xyz(p,r-side,3.31,s),xyz(p,edge,3.49,s),.13,.14,steel)
      if(i===n)break
      for(const edge of eaves){
        m.quad(xyz(p,r-side,3.4,s),xyz(p,edge,3.58,s),xyz(p,edge,3.58,s+bay),xyz(p,r-side,3.4,s+bay),0xaaa79f)
        m.axis(p,edge,3.55,s+bay/2,.08,.2,bay,paint)
      }
      m.axis(p,r,1.05,s+bay/2,.09,2.1,bay,0x82999d)
      m.axis(p,r-side*1.4,3.28,s+bay/2,.16,.07,2.6,glowing)
      if(i%4===1){
        seat(p,r-side*.4,s+bay/2,side)
        sign(p,r-side*.14,2.44,s+bay/2,side,(side<0?'1   ':'2   ')+name)
      }
    }
    barriers.push((x,z)=>{
      const s=(x-p.x)*p.tx+(z-p.z)*p.tz
      return s>a-.2&&s<b+.2&&Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz-r)<.28
    })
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
      sign(p,side*12.8,2.7,4,side,'↓  Asemahalli · Stationshall')
      for(const [a,b] of [[-11.4,-2.5],[2.5,19.5]]){
        const mid=(a+b)/2
        m.axis(p,side*15.65,h+1.05,mid,.18,2.1,b-a,0x968778)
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
      for(const s of [-3,3])m.axis(p,side*4,h+2.1,s,.64,4.2,.64,0x939089)
    }
    if(ids.has(west?'w22889182':'w22889185')){
      const p=gamlas,r=west?-6.42:7.54
      canopy(p,side,r,-39,west?-25:0,'Kannelmäki · Gamlas')
      canopy(p,side,r,west?-15:9,40,'Kannelmäki · Gamlas')
      const s=west?-20:4.4
      path(west?'w147151808':'w331519713',3,0,xyz(p,r-side,0,s),xyz(p,west?-15.5:20.7,west?.2:.56,s))
      if(!west)path('w38078649',3,0,xyz(p,6,0,45.8),xyz(p,23.9,-.15,45.8))
    }
    if(ids.has(west?'w30727334':'w30727336')){
      for(const s of [-72,-24,24,72])seat(rock,side*8.46,s,side)
      path(west?'w248446667':'w190644723',2.7,0,xyz(rock,side*7.4,0,-114),xyz(rock,west?-7.7:7.1,-.42,-141),xyz(rock,west?-8.6:7.3,-.6,-168))
      path(west?'w672842645':'w672842641',2.7,0,xyz(rock,side*7.4,0,114),xyz(rock,side*7.6,-.23,131),xyz(rock,side*7.3,west?.38:-.58,155),xyz(rock,side*7.25,-.65,210),xyz(rock,west?-12.2:15.1,-1.06,251))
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
      for(const d of [-2,2])m.axis(p,r,1.1,s+d,.1,2.2,.1,steel)
      for(const h of [.46,1.1,1.8])m.axis(p,r,h,s,.09,.16,4.1,0xe68c34)
      sign(p,r-side*.13,1.66,s,side,'Asemasilta suljettu · Stängd')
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
    for(const end of [-1,1]){
      const r=end<0?.2:.55,s=end<0?-133:134.7
      const start=end<0?-114.7:115.2,finish=end<0?-131.3:134.7
      path(end<0?'w84948353':'w85547462',2.8,32,at(r,start),at(r,finish,17.4))
      path(end<0?'w852607647':'w852607660',3,0,at(r,start),at(r,112*end))
      path(end<0?'w345608065':'w25595808',3.6,0,at(end<0?-1.4:-11.8,s,17.4),at(end<0?11.4:29,s,17.4))
      const middle=(start+finish)/2,len=Math.abs(start-finish)
      m.axis(p,r,3.55,middle,3.55,.24,len+1,0x897f71)
      const rooms=end<0?[[2,11.5]]:[[-9,-1.45],[2,29]]
      for(const [a,b] of rooms)m.axis(p,(a+b)/2,-1,s,b-a,.25,3.8,steel)
      for(const side of [-1,1]){
        m.axis(p,r+side*1.52,-2,middle,.18,6,len,0xb6aca1)
        for(let i=0;i<=4;i++)m.axis(p,r+side*1.52,2.18,start+(finish-start)*i/4,.14,2.65,.14,green)
        sign(p,r+side*1.68,2.25,middle,-side,'↓  Alikulku · Undergång')
        // The way to the cycle tunnel leaves through the southern wall.
        for(const [a,b] of end<0&&side<0?[[2,8]]:rooms){
          m.axis(p,(a+b)/2,-3.15,s+side*1.86,b-a,4.4,.15,0xbdb7a5)
          m.axis(p,(a+b)/2,-1.18,s+side*1.35,b-a,.08,.13,glowing)
        }
      }
    }
    // Keep the street end of the northern stair cut lined down to the underpass.
    {
      const r=-10.6,s=134.7,inner=-9.03,outer=-12.04,finish=150.5,top=22.64
      m.axis(p,(inner+outer)/2,17.21-p.y,s,inner-outer,.35,3.82,0xb2aaa0)
      m.axis(p,-9.4,(top+17.1)/2-p.y,s-1.83,.74,.18+top-17.1,.24,0x969185)
      for(const edge of [inner,outer]){
        const start=edge===inner?s+1.78:s-1.84
        const len=finish-start
        m.axis(p,edge,(top+17)/2-p.y,(finish+start)/2,.28,top-17,len,0xaaa79c)
        m.axis(p,edge,top-p.y,(finish+start)/2,.38,.16,len,steel)
      }
      m.axis(p,(r-9)/2,17.21-p.y,s,-9-r,.35,3.7,0xb2aaa0)
      // The cycle path turns at the mouth, is level where it bends, and climbs beside the tracks to Angervotie.
      path('w777949077',2.4,0,at(-10.85,s,17.4),at(-10.85,133.1,17.4),at(-12.31,130.09,17.8),at(-12.6,129.5,17.8),at(-12.64,129,17.8),at(-13.5,118,19.48))
      // A floor below each bend closes the open corner between the two pieces.
      m.axis(p,-10.9,17.24-p.y,132.95,2.3,.3,.9,0xb2aaa0)
      m.beam(at(-12.48,129.94,17.648),at(-12.72,129.06,17.648),2.36,.3,0xb2aaa0)
      // The slope meets the level part without a lip.
      m.beam(at(-11.96,130.81,17.545),at(-12.275,130.16,17.652),2.4,.3,0xb2aaa0)
      for(const [a,b,tall] of [[at(-9.72,132.7,18.9),at(-11.35,129.7,18.9),3.4],[at(-11.35,129.7,18.85),at(-12.25,118,19.15),2.3],
        [at(-12.04,132.86,18.2),at(-13.85,129.3,18.05),2],[at(-13.85,129.3,18),at(-14.75,118,18.9),1.5]] as const)m.beam(a,b,.2,tall,0xaaa79c)
    }
    // The southern underpass ends at both sides, and a passage leads on to the cycle tunnel south of it.
    for(const r of [-1.45,11.5])m.axis(p,r,-3.15,-133,.15,4.4,3.72,0xbdb7a5)
    path('w345608046',3,0,at(9.6,-134.6,17.4),at(9.6,-147.7,17.62))
    m.axis(p,9.6,-1,-140.2,3.35,.25,10.6,steel)
    for(const side of [-1,1]){
      m.axis(p,9.6+side*1.6,-3.15,-141,.15,4.4,12.3,0xbdb7a5)
      m.axis(p,9.6+side*1.3,-1.18,-140.2,.13,.08,10.6,glowing)
    }
    // The paving goes on to the wall of the southern stair.
    path('w852607669',1.36,0,at(2.47,-114.7),at(2.47,-134))
    lift(p,'n3522511513',.2,-135.5,17.4,'Raiteet 3–4','Alikulku',-1)
    path('w345608056',2.6,0,at(.2,-136.7),at(.2,-139),at(3.9,-139))
    path('w25423680',2.6,0,at(-10.6,134.7,17.4),at(-10.5,138.8,17.4))
    path('w340001795',2.6,29,at(-10.5,138.8,17.4),at(-10.3,150.5,22.1))
    for(const side of [-1,1]){
      m.axis(p,35,18.6-p.y,134.7+side*1.5,12,2.85,.18,0xaba598)
      m.axis(p,35,20.05-p.y,134.7+side*1.5,12,.14,.27,steel)
    }
    path('w25595808',3.15,0,at(29,134.7,17.4),at(41,134.7,19.04))
    lift(p,'n4548292513',1.6,0,17.27,'Raiteet 3–4','Pikaraitiolinja 15',1)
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
  const cuts:Cut[]=[]
  if(ids.has('w30727334')&&ids.has('w30727336'))
    for(const r of [[-8.72,-5.85],[5.85,8.72]] as const)cuts.push({p:rock,s:[117,225],r,below:28})
  if(junction){
    for(const [r0,r1,s0,s1] of [[28.8,41,133.18,136.22],[-1.45,11.5,-134.86,-131.14],[8.1,11.1,-147.4,-134.86],[-12,29,132.84,136.56],[-14.9,-9.6,117.8,133.2],
      [-1.34,1.74,-136.8,-114.7],[-.99,2.09,115.2,134.7],[-12.05,-9.01,134.7,150.5],
      [.43,2.77,-1.36,1.36],[-12,2.8,-3.05,-.55],[-12,1.88,-13.42,-10.58]] as const)
      cuts.push({p:hoplax,s:[s0,s1],r:[r0,r1]})
  }
  function surface(x:number,z:number,y:number){
    if(x> -2750||z> -5200||z< -9200||!Number.isFinite(y))return null
    for(const path of paths){
      const hit=path(x,z,y)
      if(hit)return hit
    }
    return null
  }
  // The packed tram lining extends above rail level. Only the two upper
  // walking strips cross its walls. Keep all lower collisions and stair jambs.
  function overTram([,y]:Point,x:number,z:number){
    if(!junction||Math.abs(y-hoplax.y)>.08||Math.abs(x-hoplax.x)>24)return false
    const s=(x-hoplax.x)*hoplax.tx+(z-hoplax.z)*hoplax.tz
    const r=(z-hoplax.z)*hoplax.tx-(x-hoplax.x)*hoplax.tz
    return s> -20&&s<7&&r> -4.25&&r<4.9&&(r< -1.35||r>2.2||s> -13)
  }
  return {surface,lifts,barriers,cuts,overTram}
}
