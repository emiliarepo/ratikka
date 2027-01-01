import {across,along} from './station-frame.js'
import {cutAround,type Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {malmiHall} from './malmi.js'
import {deckAt,platformRoutes} from './access.js'
import {stationUnderpasses} from './coast-crossings.js'
import {platformBoard} from './platform-boards.js'
import {stairwell} from './stairwell.js'
import type {StationLift} from './station-lifts.js'
import {glowing,type StationBatch} from './station-batch.js'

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

export function mainLineBands(ids:string[]){
  if(ids.includes('w26504264')||ids.includes('w479891318'))return [[0,.85,0xdedbd2],[.85,1.05,0xaaa9a1]] as const
  if(shared.some(i=>i.pose!==malmi&&i.ids.some(id=>ids.includes(id))))
    return [[0,.76,0xdedbd2],[.76,1.09,0x545353],[1.09,1.2,0xe6b948]] as const
}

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

export function northMain(ids:Set<string>,m:StationBatch,root:Group,panes:Batch){
  const lifts:StationLift[]=[]
  const cuts:Cut[]=[]
  const wells:ReturnType<typeof stairwell>[]=[]
  const {paths,route}=platformRoutes(m)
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
  function underpass(p:LinePose,name:string,s:number,y:number,a:number,b:number,opening?:{kind:'stairs'|'ramp',r:number,width:number,top:number}){
    route(p,name,5,0,[a,y,s],[b,y,s])
    cuts.push(cutAround(p,(a+b)/2,s,b-a,5))
    const ceiling=y+3.47,wall=0xb5b6b0,half=2.625
    // The ramp starts at the side wall. A stair starting midway across the
    // passage needs the same opening in the roof from its first tread.
    const roof=(left:number,right:number,end=half)=>m.axis(p,(left+right)/2,ceiling,s+(end-half)/2,right-left,.28,end+half,steel)
    const ramp=opening?.kind==='ramp'?opening:undefined
    if(opening?.kind==='stairs'){
      const {r,width,top}=opening,left=r-width/2,right=r+width/2
      roof(a,left)
      roof(left,right,0)
      roof(right,b)
      for(const edge of [left,right])m.axis(p,edge,(ceiling+top)/2,s+half/2,.2,top-ceiling,half,wall)
    }else roof(a,b)
    if(opening){
      const {r,width,top}=opening
      m.axis(p,r,(ceiling+top)/2,ramp?s+2.52:s,width,top-ceiling,.2,wall)
    }
    // Leave half a metre of paving outside each end wall for the turn onto the path.
    const start=a+.5,end=b-.5
    const [u,v]=ramp?[ramp.r-ramp.width/2,ramp.r+ramp.width/2]:[-2.5,3]
    for(const side of [-1,1]){
      for(const [left,right] of ramp&&side<0?[[start,end]]:[[start,u],[v,end]]){
        const r=(left+right)/2
        m.solid.axis(p,r,y+1.65,s+side*2.52,right-left,3.5,.2,wall)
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
    const shell=p===pukin,bay=(b-a)/n
    const underside=(offset:number,s:number)=>shell?
      3.6+.38*Math.abs(Math.sin(Math.PI*(s-a)/bay)):3.6+.36*Math.abs(offset)/half
    for(const side of [-1,1]){
      const e=r+side*half
      if(shell){
        // The precast concrete vaults run across the island, one arch per bay.
        const edge=(x:number,s:number,h=0)=>xyz(p,x,at(s)+underside(0,s)+h,s)
        for(let i=0;i<n*8;i++){
          const u=a+i*bay/8,v=a+(i+1)*bay/8
          m.quad(edge(r,u),edge(e,u),edge(e,v),edge(r,v),0xcac9c2)
          m.quad(edge(r,v,.14),edge(e,v,.14),edge(e,u,.14),edge(r,u,.14),0x969892)
          m.quad(edge(e,u),edge(e,u,.14),edge(e,v,.14),edge(e,v),cream)
        }
        for(const s of [a,b])m.quad(edge(r,s),edge(e,s),edge(e,s,.14),edge(r,s,.14),cream)
      }else{
        m.quad(xyz(p,r,at(a)+3.6,a),xyz(p,e,at(a)+3.96,a),xyz(p,e,at(b)+3.96,b),xyz(p,r,at(b)+3.6,b),cream)
        for(const t of [.33,.8]){
          const u=side*half*t,h=underside(u,a)-.04
          m.beam(xyz(p,r+u,at(a)+h,a),xyz(p,r+u,at(b)+h,b),.065,.08,colour)
        }
        m.beam(xyz(p,e,at(a)+3.91,a),xyz(p,e,at(b)+3.91,b),.14,.28,colour)
      }
      m.beam(xyz(p,r+side*half*.6,at(a)+3.57,a),xyz(p,r+side*half*.6,at(b)+3.57,b),.13,.09,glowing)
    }
    m.beam(xyz(p,r,at(a)+3.51,a),xyz(p,r,at(b)+3.51,b),.44,.18,colour)
    for(let i=0;i<=n;i++){
      const s=a+(b-a)*i/n,h=at(s)
      for(const side of [-1,1])m.beam(xyz(p,r,h+3.46,s),xyz(p,r+side*half,h+(shell?3.5:3.86),s),.18,.21,colour)
      if(p===pukin&&(s>10&&s<28||s< -79))continue
      m.solid.whole(()=>{
        m.solid.post(xyz(p,r,h-.25,s),.15,3.85,colour)
        m.solid.post(xyz(p,r,h-.25,s),.24,.55,steel)
      })
      if(i%5===1&&i<n)for(const track of tracks){
        // Keep the boards between the columns and inside the eaves on the narrower island.
        const offset=tracks.length===1?(track==='3'?1:-1):(track==='3'?-1:1)*Math.min(1.65,half-.98)
        const centre=s+(b-a)/(2*n),base=at(centre)
        platformBoard(root,m,p,r+offset,base+2.81,centre,track,name,sv)
        for(const d of [-.9,.9]){
          const u=offset+d,top=underside(u,centre)
          m.axis(p,r+u,base+(3.16+top)/2,centre,.04,top-3.16,.04,steel)
        }
      }
      if(i%4===2&&i<n&&!(p===pukin&&s>4&&s<30)){
        m.solid.whole(()=>{
          for(let j=-3;j<=3;j++)m.solid.axis(p,r+j*.105,h+.45,s+3,.094,.065,2.5,0xa57452)
          for(const d of [-1,1])m.solid.axis(p,r,h+.19,s+3+d,.55,.49,.1,steel)
        })
      }
    }
  }
  if(ids.has('w26504264')){
    const p=kapyla
    canopy(p,'Käpylä','Kottby',-10.7,-47,42,27.12,.0015,4.7,blue,['3'])
    canopy(p,'Käpylä','Kottby',6.55,-47,42,27.12,.0015,4.3,blue,['4'])
    route(p,'Panuntie',5,0,[-50,33.3,130],[-6,34.2,123],[14,34.2,120],[40,33.9,116])
    route(p,'w26504262',2.55,45,[-8,27.24,121],[-8,34.2,135])
    route(p,'Panuntie 3',2.8,0,[-8,34.2,136.35],[-5.4,34.2,136.35])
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
    underpass(p,stationUnderpasses.oulunkyla,-115,18.2,-33,22)
    route(p,'w19835389 länteen',3.6,0,[-33,18.2,-115],[-38.4,17.66,-115])
    m.axis(p,.25,19.86,-117.52,5.55,3.54,.22,cream)
    platformBoard(root,m,p,-.2,20.23,-117.34,'↔','Ulos','Ut')
  }
  if(ids.has('w25701834')){
    const p=pukin
    // At the end of the island the ramp runs down to the side of Savelanpolku.
    const r=-.5,width=3.2,top=15.04,street=9.54
    wells.push(stairwell({id:'w25701832',points:[xyz(p,r,top,-182),xyz(p,r,street,-221.5)],width,steps:0,open:34},
      m,panes,false,{wall:0xe2e1da,row:0xe2e1da,frame:green,handrails:[.64,.95]}))
    underpass(p,stationUnderpasses.savelanpolku,-224,street,-26.2,8.8,{kind:'ramp',r,width,top})
    platformBoard(root,m,p,r,top+2.35,-181.55,'↓','Savelanpolku','Lerstrandsstigen')
    canopy(p,'Pukinmäki','Bocksbacka',.6,-92,93,15.9,.0055,6.2,0x82a69a,['3','4'])
    well(p,.8,2.64,-91.5,-82.8,8.1,15.46)
    well(p,1.2,2.73,6.1,25.2,7.5,16.04)
    well(p,.2,4.87,94,104.5,9.85,16.4)
    m.axis(p,1.2,12.25,9.5,2.85,.35,7.2,steel)
    m.axis(p,1.2,12.04,9.5,.18,.07,6.9,glowing)
    m.axis(p,1.2,14.12,12.95,2.7,3.8,.22,cream)
    platformBoard(root,m,p,1.2,13.4,13.12,'↓','Kehä I','Ring I')
    route(p,'w53016506',2.5,49,[.8,15.45,-82.8],[.8,8.35,-94])
    underpass(p,'Savela',-94,8.35,-27,8,{kind:'stairs',r:.8,width:2.5,top:15.45})
    route(p,'w969258813',4,0,[8,8.35,-94],[21,10,-87])
    route(p,'w233093256',2.6,64,[1.2,16.04,25.2],[1.2,8.5,13])
    route(p,'w53016505',2.6,0,[1.2,8.5,13],[1.2,8.4,5.6])
    route(p,'w286249352',2.4,38,[1.35,16.4,93.8],[1.35,10.15,105.4])
    route(p,'Eskolantie',3,0,[1.35,10.15,105.4],[1.35,10.15,107])
    underpass(p,stationUnderpasses.eskolantie,107,10.15,-38,22)
    car(p,'n3273641432',-1,100.9,-1,16.4,10.15,['Raiteet 3–4','Eskolantie'])
    route(p,'w1445947401',2,0,[-1,16.4,93],[-1,16.4,100])
    route(p,'w1445947400',2,0,[-1,10.15,101.8],[-1,10.15,107])
    cover(p,.2,93,103,16.4,5.7,green)
    cuts.push(cutAround(p,.8,-88.4,2.5,11.4),cutAround(p,1.2,15.6,2.6,19.8),
      cutAround(p,.2,100.5,4.8,13.5))
  }
  if(ids.has('w479888077')){
    const p=malmi
    // The south end leads down from the road bridge, whose railing is open here.
    const road=24.44,footway=26.03
    route(p,'w25701122',2.8,38,[-.6,18.46,-60],[-.8,road,-73.3])
    route(p,'w34939391',5.4,0,[.5,road,-73.3],[.5,road,-75.2])
    route(p,'Eteläpää ylhäällä',8.3,0,[-.95,road,-74.95],[-.95,road,-77.9])
    route(p,'w34939389',2.6,0,[2.05,road,-77.9],[2.05,road+.01,-81.4])
    for(const [[r,s],[u,v],height=road] of [[[3.2,-73.4],[3.2,-77.9]],[[3.35,-77.9],[3.35,-81.6]],[[.75,-77.9],[.75,-80.7]],
      [[.75,-77.9],[-5.1,-77.9]],[[-5.1,-77.9],[-5.1,-75.3]],[[3.2,-73.4],[.75,-73.4]],
      [[-4.9,-123],[-4.9,-118.3],footway],[[-2.5,-123],[-2.5,-120.9],footway]] as const){
      const n=Math.ceil(Math.hypot(u-r,v-s)/1.6),at=(i:number,h:number)=>xyz(p,r+(u-r)*i/n,height+h,s+(v-s)*i/n)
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
    malmiHall(p,m,root)
    // West, a passage leads round to the stair below the bridge. East, the stair goes down along the hall.
    route(p,'w152258457',2.8,0,[-25,26,83],[-25,26,94.4])
    route(p,'w383483267',2.8,0,[-23.6,26,93],[-34.1,26,93])
    route(p,'w152258460',3,56,[-32.6,26,91.6],[-32.6,17.4,72.4])
    cover(p,-25,84,91.4,26,3.4,cream)
    cover(p,-28.7,91.4,94.6,26,11.2,cream)
    route(p,'w58650382',3,56,[11.3,26,83.5],[11.3,17.15,96])
    route(p,'w58650379',4,0,[11.3,17.15,96],[11.3,17.15,98.5])
    // The packed malls have solid interiors. Place their public lifts at the bridge thresholds.
    for(const [r,y,id] of [[-48,17.65,4577379400],[46,16.55,4577379396]]){
      route(p,'Silta '+id,3,0,[r,26,83.5],[r,26,85])
      route(p,'Tori '+id,4,0,[r,y,87],[r,y,101])
      platformBoard(root,m,p,r,28.38,84.43,'↕',r<0?'Ylä-Malmi':'Ala-Malmi',r<0?'Övre Malm':'Nedre Malm')
      car(p,'n'+id,r,86,-1,26,y,['Asemasilta',r<0?'Ylä-Malmi':'Ala-Malmi'])
    }
    // The lift from Malmin asematie opens to the footway along the road.
    car(p,'n12589924677',-3.7,-124.2,1,footway,17.7,['Kirkonkyläntie','Malmin asematie'])
    route(p,'w1360067969',2.4,0,[-3.7,footway,-123.2],[-3.7,footway,-118.6])
    route(p,'w1360067968',2.5,0,[-3.7,17.7,-125.2],[-3.7,17.7,-131])
    for(const s of [-44,-12,24,49])for(const side of [-1,1])
      platformBoard(root,m,p,side*1.72,21.14,s,side<0?'3':'4','Malmi','Malm')
  }
  const active=shared.filter(i=>i.ids.some(id=>ids.has(id)))
  const sites=active.map(i=>i.pose)
  if(ids.has('w26504264'))sites.push(kapyla)
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||!sites.some(p=>Math.abs(x-p.x)<190&&Math.abs(z-p.z)<190))return null
    const hit=deckAt(paths,x,z,y)
    if(hit)return hit
    for(const {pose,holes} of active){
      if(holes.some(o=>Math.abs(across(pose,x,z)-o.r)<o.w/2&&Math.abs(along(pose,x,z)-o.s)<o.l/2))
        return {x,z,y,blocked:true,kind:'steps',id:'aukko'}
    }
    return null
  }
  return {surface,cuts,lifts,wells,hasCuts:cuts.length>0}
}
