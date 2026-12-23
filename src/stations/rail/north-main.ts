import {cutAround,type Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {malmiHall} from './malmi.js'
import {accessDeck} from './access.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'
import {glowing} from './station-batch.js'

function frame(x:number,z:number,tx:number):LinePose{
  return {x,z,tx,tz:-Math.sqrt(1-tx*tx),y:0}
}
const kapyla=frame(35.87,-5597.59,.77657024),oulu=frame(1092.58,-6436.15,.69930172)
const pukin=frame(2650.51,-8054.95,.68837551),malmi=frame(3585.39,-9021.2,.67504241)
const steel=0x455158,cream=0xe3e0d1,green=0x48776b,blue=0x245893
const shared=[
  {pose:oulu,ids:['w34858640','w34858637'],holes:[{r:-.2,s:-86.5,w:3.7,l:56}]},
  {pose:pukin,ids:['w25701834','w465425217'],holes:[{r:1.2,s:19,w:2.6,l:12.4},{r:.8,s:-88.4,w:2.5,l:11.2}]},
  {pose:malmi,ids:['w479888077','w479888078'],holes:[]}
]
const across=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
const along=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz

export function northPlatform(ids:string[],points:Point[]){
  const island=shared.find(i=>i.ids.some(id=>ids.includes(id)))
  if(!island)return
  const {pose,holes}=island
  const seams:number[]=[]
  for(let i=1;i<points.length;i++){
    const [x,,z]=points[i-1],[u,,v]=points[i]
    if(Math.max(Math.abs(across(pose,x,z)),Math.abs(across(pose,u,v)))<1.6)seams.push(i-1)
  }
  return {pose,holes,seams,colour:pose===pukin?0xb29991:0xb4afa4}
}

export function northMainRoofs(ids:Set<string>){
  const roofs:string[]=[]
  if(ids.has('w26504264'))roofs.push('b755109','b768947','bw1556186592')
  if(ids.has('w34858640'))roofs.push('bw1556192003')
  if(ids.has('w25701834'))roofs.push('bw1556192016')
  if(ids.has('w479888077'))roofs.push('bw44707027','bw152258453','bw383482773')
  return roofs
}

export function northMain(ids:Set<string>,m:Batch,root:Group){
  const paths:ReturnType<typeof accessDeck>[]=[],lifts:StationLift[]=[]
  const cuts:Cut[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[]
  function route(p:LinePose,id:string,width:number,steps:number,...line:Point[]){
    const points=line.map(([r,y,s])=>xyz(p,r,y,s))
    const sample=accessDeck({id,width,steps,points,covered:false},m)
    if(steps)paths.unshift(sample)
    else paths.push(sample)
  }
  function car(p:LinePose,id:string,r:number,s:number,side:number,top:number,bottom:number,destinations:[string,string]){
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id,center:[x,z],direction:[side*p.tx,side*p.tz],levels:[top,bottom],destinations})
    m.axis(p,r,top+2.7,s,2.7,.24,3.1,steel)
    for(const d of [-1,1]){
      m.axis(p,r+1.12*d,(top+bottom)/2+1.27,s,.16,top-bottom+2.6,2.75,cream)
      for(const e of [-1,1])m.axis(p,r+1.12*d,(top+bottom)/2+1.27,s+e*1.35,.2,top-bottom+2.6,.18,blue)
    }
  }
  function cover(p:LinePose,r:number,a:number,b:number,y:number,width:number,colour:number){
    const len=b-a,s=(a+b)/2
    m.axis(p,r,y+3.6,s,width,.21,len,colour)
    for(const side of [-1,1]){
      m.axis(p,r+side*width*.47,y+3.48,s,.17,.34,len,colour)
      m.axis(p,r+side*width*.29,y+3.45,s,.13,.08,len,glowing)
      for(let j=a+1;j<b;j+=6)m.axis(p,r+side*(width/2-.22),y+1.72,j,.14,3.5,.14,colour)
    }
  }
  function underpass(p:LinePose,name:string,s:number,y:number,a:number,b:number){
    route(p,name,5,0,[a,y,s],[b,y,s])
    cuts.push(cutAround(p,(a+b)/2,s,b-a,5))
    for(const side of [-1,1]){
      for(const [left,right] of [[a,-2.5],[3,b]]){
        const r=(left+right)/2
        m.axis(p,r,y+1.65,s+side*2.52,right-left,3.5,.2,0xb5b6b0)
        m.axis(p,r,y+3.47,s,right-left,.28,5.25,steel)
        m.axis(p,r,y+3.3,s+side*1.4,right-left,.07,.15,glowing)
      }
    }
  }
  function well(p:LinePose,r:number,width:number,a:number,b:number,floor:number,top:number){
    for(const side of [-1,1]){
      const x=r+side*width/2
      m.axis(p,x,(top+floor)/2,(a+b)/2,.22,top-floor,b-a,0xb7b9b3)
      m.axis(p,x,top+.02,(a+b)/2,.28,.13,b-a,steel)
    }
  }
  function canopy(p:LinePose,name:string,sv:string,r:number,a:number,b:number,y:number,slope:number,w:number,colour:number,tracks:string[]){
    const n=Math.round((b-a)/7),half=w/2
    const at=(s:number)=>y+s*slope
    for(const side of [-1,1]){
      const e=r+side*half
      m.quad(xyz(p,r,at(a)+3.6,a),xyz(p,e,at(a)+3.96,a),xyz(p,e,at(b)+3.96,b),xyz(p,r,at(b)+3.6,b),cream)
      m.beam(xyz(p,e,at(a)+3.91,a),xyz(p,e,at(b)+3.91,b),.14,.28,colour)
      m.beam(xyz(p,r+side*half*.6,at(a)+3.57,a),xyz(p,r+side*half*.6,at(b)+3.57,b),.13,.09,glowing)
    }
    for(let i=0;i<=n;i++){
      const s=a+(b-a)*i/n,h=at(s)
      for(const side of [-1,1])m.beam(xyz(p,r,h+3.46,s),xyz(p,r+side*half,h+3.86,s),.18,.19,colour)
      if(p===pukin&&(s>10&&s<28||s< -79))continue
      m.post(xyz(p,r,h-.25,s),.15,3.85,colour)
      m.post(xyz(p,r,h-.25,s),.24,.55,steel)
      barriers.push((x,z)=>Math.abs(across(p,x,z)-r)<.4&&Math.abs(along(p,x,z)-s)<.4)
      if(i%5===1)for(const track of tracks){
        const offset=tracks.length===1?0:track==='3'?-1.65:1.65
        platformBoard(root,m,p,r+offset,h+2.81,s+1,track,name,sv)
        for(const d of [-1,1])m.axis(p,r+offset+d,h+3.38,s+1,.04,.5,.04,steel)
      }
      if(i%4===2&&i<n&&!(p===pukin&&s>4&&s<30)){
        for(let j=-3;j<=3;j++)m.axis(p,r+j*.105,h+.45,s+3,.094,.065,2.5,0xa57452)
        for(const d of [-1,1])m.axis(p,r,h+.19,s+3+d,.55,.49,.1,steel)
        barriers.push((x,z)=>Math.abs(across(p,x,z)-r)<.67&&Math.abs(along(p,x,z)-s-3)<1.53)
      }
    }
  }
  if(ids.has('w26504264')){
    const p=kapyla
    canopy(p,'Käpylä','Kottby',-10.7,-47,42,27.12,.0015,4.7,blue,['3'])
    canopy(p,'Käpylä','Kottby',6.55,-47,42,27.12,.0015,4.3,blue,['4'])
    route(p,'Panuntie',5,0,[-50,33.3,130],[-6,34.2,123],[14,34.2,120],[40,33.9,116])
    route(p,'w26504262',2.55,45,[-8,27.24,121],[-8,34.2,135])
    route(p,'Panuntie 3',2.8,0,[-8,34.2,135],[-5.4,34.2,135])
    route(p,'w32960270',2.3,44,[9,27.25,105],[9,34.2,118.3])
    for(const [r,s,track,id] of [[-5.4,142.2,3,4575441973],[14,140.4,4,4575441972]]){
      const base=track===3?-5.7:10
      route(p,'Raide '+track,2.2,0,[base,27.24,115],[r,27.26,s-1])
      route(p,'Panuntie '+track,2.4,0,[r,34.2,120],[r,34.2,s-1.4])
      route(p,'Hissi '+track,2.4,0,[r,34.2,s+1],[r,34.2,s+3],[r+3,34.2,s+3],[r+3,34.2,119])
      for(const d of [-1,1]){
        if(d<0&&track===3)continue
        const edge=r+1.5+d*2.7
        m.axis(p,edge,34.72,(s+124)/2,.12,1.05,s-116,blue)
        m.axis(p,edge,35.28,(s+124)/2,.16,.09,s-116,steel)
      }
      car(p,'n'+id,r,s,1,34.2,27.26,['Panuntie','Raide '+track])
      cover(p,r+1.5,120,s+4,34.2,6.6,blue)
    }
    platformBoard(root,m,p,-8,36.94,134,'↑','Panuntie','Panuvägen')
    for(const d of [-1,1])m.axis(p,-8+d,37.54,134,.06,.65,.06,blue)
    route(p,'w26504263',3,48,[-7.5,26.94,-123],[-6.2,34,-147.7])
    route(p,'Lisäpuistonpolku',4,0,[-46,31,-147.7],[-6.2,34,-147.7],[20,31.55,-147.7])
    // Railings on both sides of the bridge, open where the stair arrives.
    for(const [s,a,b] of [[-149.6,-46,19.6],[-145.8,-46,-8],[-145.8,-4.4,19.6]] as const){
      const h=(r:number)=>r<-6.2?34+3*(r+6.2)/39.8:34-2.45*(r+6.2)/26.2,n=Math.round((b-a)/2),at=(i:number)=>a+(b-a)*i/n
      for(let i=0;i<=n;i++)m.axis(p,at(i),h(at(i))+.55,s,.06,1.1,.06,steel)
      for(let i=0;i<n;i++)for(const up of [.3,.7,1.1])m.beam(xyz(p,at(i),h(at(i))+up,s),xyz(p,at(i+1),h(at(i+1))+up,s),up>1?.07:.035,up>1?.07:.035,steel)
    }
    cover(p,-7,-150,-124,34,4.4,blue)
  }
  if(ids.has('w34858640')){
    const p=oulu
    cover(p,-.2,-90,-63,22.45,3.8,0x768684)
    canopy(p,'Oulunkylä','Åggelby',-.15,-49,60,22.34,-.0018,7.8,0x768684,['3','4'])
    route(p,'w30490642',3.65,0,[-.2,22.45,-58],[-.2,18.2,-115])
    cuts.push(cutAround(p,-.2,-86.5,3.7,57))
    well(p,-.2,3.8,-112.5,-58,17.8,22.58)
    m.axis(p,-.2,22.28,-101.25,3.95,.32,22.5,steel)
    m.axis(p,-.2,22.08,-101.25,.18,.07,22.5,glowing)
    for(const d of [-1,1])for(const h of [.52,1.02])
      m.beam(xyz(p,-.2+d*1.78,22.45+h,-58),xyz(p,-.2+d*1.78,18.2+h,-113),.08,.08,steel)
    underpass(p,'w19835389',-115,18.2,-33,22)
    m.axis(p,.25,19.86,-117.52,5.55,3.54,.22,cream)
    platformBoard(root,m,p,-.2,20.23,-117.34,'↔','Ulos','Ut')
    m.axis(p,.25,21.67,-115,5.55,.29,5.3,steel)
  }
  if(ids.has('w25701834')){
    const p=pukin
    canopy(p,'Pukinmäki','Bocksbacka',.6,-92,93,15.9,.0055,5.25,0x82a69a,['3','4'])
    well(p,.8,2.64,-91.5,-82.8,8.1,15.46)
    well(p,1.2,2.73,6.1,25.2,7.5,16.04)
    well(p,.2,4.87,94,104.5,9.85,16.4)
    m.axis(p,1.2,12.25,9.5,2.85,.35,7.2,steel)
    m.axis(p,1.2,12.04,9.5,.18,.07,6.9,glowing)
    m.axis(p,1.2,14.12,12.95,2.7,3.8,.22,cream)
    platformBoard(root,m,p,1.2,13.4,13.12,'↓','Kehä I','Ring I')
    route(p,'w53016506',2.5,49,[.8,15.45,-82.8],[.8,8.35,-94])
    underpass(p,'Savela',-94,8.35,-27,8)
    route(p,'w969258813',4,0,[8,8.35,-94],[21,10,-87])
    route(p,'w233093256',2.6,64,[1.2,16.04,25.2],[1.2,8.5,13])
    route(p,'w53016505',2.6,0,[1.2,8.5,13],[1.2,8.5,6.5])
    route(p,'w205321593',2.6,4,[1.2,8.5,6.5],[1.2,7.85,3.7])
    route(p,'Kehä I',3.6,0,[1.2,7.85,3.7],[23,7.75,3.7])
    route(p,'w286249352',2.4,38,[1.35,16.4,93.8],[1.35,10.15,105.4])
    route(p,'Eskolantie',3,0,[1.35,10.15,105.4],[1.35,10.15,107])
    underpass(p,'w286249362',107,10.15,-38,22)
    car(p,'n3273641432',-1,100.9,-1,16.4,10.15,['Raiteet 3–4','Eskolantie'])
    route(p,'w1445947401',2,0,[-1,16.4,93],[-1,16.4,100])
    route(p,'w1445947400',2,0,[-1,10.15,101.8],[-1,10.15,107])
    cover(p,.2,93,103,16.4,5.7,green)
    cuts.push(cutAround(p,.8,-88.4,2.5,11.4),cutAround(p,1.2,14.5,2.6,22),
      cutAround(p,12,3.7,22,3.6),cutAround(p,.2,100.5,4.8,13.5))
  }
  if(ids.has('w479888077')){
    const p=malmi
    // The south end leads down from the road bridge, whose railing is open here.
    const road=23.66
    route(p,'w25701122',2.8,33,[-.6,18.46,-60],[-.8,road,-73.3])
    route(p,'w34939391',5.4,0,[.5,road,-73.3],[.5,road,-75.2])
    route(p,'Eteläpää ylhäällä',8.3,0,[-.95,road,-75.2],[-.95,road,-77.9])
    route(p,'w34939389',2.6,0,[2.05,road,-77.9],[2.05,road+.01,-81.4])
    for(const [[r,s],[u,v]] of [[[3.2,-73.4],[3.2,-77.9]],[[3.35,-77.9],[3.35,-81.6]],[[.75,-77.9],[.75,-80.7]],
      [[.75,-77.9],[-5.1,-77.9]],[[-5.1,-77.9],[-5.1,-75.3]],[[3.2,-73.4],[.75,-73.4]]] as const){
      const n=Math.ceil(Math.hypot(u-r,v-s)/1.6),at=(i:number,h:number)=>xyz(p,r+(u-r)*i/n,road+h,s+(v-s)*i/n)
      for(let i=0;i<=n;i++)m.beam(at(i,-.1),at(i,1.1),.06,.06,steel)
      for(const h of [.3,.7,1.1])m.beam(at(0,h),at(n,h),h>1?.07:.035,h>1?.07:.035,steel)
    }
    route(p,'Eteläpää',2.4,0,[-3.9,18.46,-59],[-3.9,18.46,-72.5])
    car(p,'n2070560352',-3.9,-73.5,-1,road,18.46,['Kirkonkyläntie','Raiteet 3–4'])
    cover(p,-1,-77.6,-69,road,7.6,green)
    route(p,'w58650377',2.3,53,[1.9,18.25,60],[1.9,26,92.2])
    route(p,'w462333761',1.5,53,[0,18.25,60],[0,26,92.2])
    route(p,'Ylä-Malmi',7,0,[-54,26,80.2],[-1,26,80.2])
    route(p,'Ala-Malmi',7,0,[3.2,26,80.2],[51,26,80.2])
    // The floor goes round the stairwell to the lifts.
    route(p,'Malmin Nova',3.3,0,[4.88,26,62.8],[4.88,26,100.1])
    route(p,'Asemahalli',4.3,0,[-3.08,26,62.8],[-3.08,26,100.1])
    route(p,'Hissiaula',7.9,0,[1.14,26,92.2],[1.14,26,100.1])
    for(const [r,id] of [[-2.3,4577379410],[2.3,4577379409]]){
      car(p,'n'+id,r,101.5,-1,26,18.25,['Malmin Nova','Raiteet 3–4'])
      route(p,'Hissi '+id,2.4,0,[r,26,92.2],[r,26,100.5])
    }
    route(p,'Pohjoispää',2.7,0,[-3.7,18.25,59],[-3.7,18.25,104],[2.3,18.25,104])
    malmiHall(p,m,root,(r,s)=>barriers.push((x,z)=>Math.hypot(across(p,x,z)-r,along(p,x,z)-s)<.6))
    // West, a passage leads round to the stair below the bridge. East, the stair goes down along the hall.
    route(p,'w152258457',2.8,0,[-25,26,83],[-25,26,94.4])
    route(p,'w383483267',2.8,0,[-23.6,26,93],[-34.1,26,93])
    route(p,'w152258460',3,56,[-32.6,26,91.6],[-32.6,17.4,72.4])
    cover(p,-25,84,91.4,26,3.4,cream)
    cover(p,-28.7,91.4,94.6,26,11.2,cream)
    route(p,'w58650375',3,56,[15.4,26,83.5],[15.4,16.4,96])
    route(p,'w58650379',4,0,[15.4,16.4,96],[15.4,16.4,99])
    // The packed malls have solid interiors. Place their public lifts at the bridge thresholds.
    for(const [r,y,id] of [[-48,17.65,4577379400],[46,16.55,4577379396]]){
      route(p,'Silta '+id,3,0,[r,26,83.5],[r,26,85])
      route(p,'Tori '+id,4,0,[r,y,87],[r,y,101])
      platformBoard(root,m,p,r,28.38,84.43,'↕',r<0?'Ylä-Malmi':'Ala-Malmi',r<0?'Övre Malm':'Nedre Malm')
      car(p,'n'+id,r,86,-1,26,y,['Asemasilta',r<0?'Ylä-Malmi':'Ala-Malmi'])
    }
    // The lift from Malmin asematie opens to the footway along the road.
    car(p,'n12589924677',-3.7,-124.2,1,23.9,17.7,['Kirkonkyläntie','Malmin asematie'])
    route(p,'w1360067969',2.4,0,[-3.7,23.9,-123.2],[-3.7,23.9,-118.6])
    route(p,'w1360067968',2.5,0,[-3.7,17.7,-125.2],[-3.7,17.7,-131])
    for(const s of [-44,-12,24,49])for(const side of [-1,1])
      platformBoard(root,m,p,side*1.72,21.14,s,side<0?'3':'4','Malmi','Malm')
  }
  const active=shared.filter(i=>i.ids.some(id=>ids.has(id)))
  const sites=active.map(i=>i.pose)
  if(ids.has('w26504264'))sites.push(kapyla)
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||!sites.some(p=>Math.abs(x-p.x)<190&&Math.abs(z-p.z)<190))return null
    for(const sample of paths){
      const hit=sample(x,z,y)
      if(hit)return hit
    }
    for(const {pose,holes} of active){
      if(holes.some(o=>Math.abs(across(pose,x,z)-o.r)<o.w/2&&Math.abs(along(pose,x,z)-o.s)<o.l/2))
        return {x,z,y,blocked:true,kind:'steps',id:'aukko'}
    }
    return null
  }
  return {surface,cuts,lifts,barriers,hasCuts:cuts.length>0}
}
