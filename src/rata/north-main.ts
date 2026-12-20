import type {Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'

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

export function northMain(ids:Set<string>,m:Batch,root:Group){
  const paths:ReturnType<typeof accessDeck>[]=[],lifts:StationLift[]=[],roofs:string[]=[]
  const cuts:{p:LinePose,r:number,s:number,w:number,l:number}[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[]
  function route(p:LinePose,id:string,width:number,steps:number,...line:Point[]){
    const points=line.map(([r,y,s])=>xyz(p,r,y,s))
    const sample=accessDeck({id,width,steps,points,covered:false},m)
    if(steps)paths.unshift(sample)
    else paths.push(sample)
  }
  function car(p:LinePose,id:string,r:number,s:number,side:number,top:number,bottom:number,hint:string,destinations:[string,string]){
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id,hint,center:[x,z],direction:[side*p.tx,side*p.tz],levels:[top,bottom],destinations})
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
      m.axis(p,r+side*width*.29,y+3.45,s,.13,.08,len,0xfff5cd)
      for(let j=a+1;j<b;j+=6)m.axis(p,r+side*(width/2-.22),y+1.72,j,.14,3.5,.14,colour)
    }
  }
  function underpass(p:LinePose,name:string,s:number,y:number,a:number,b:number){
    route(p,name,5,0,[a,y,s],[b,y,s])
    cuts.push({p,r:(a+b)/2,s,w:b-a,l:5})
    for(const side of [-1,1]){
      for(const [left,right] of [[a,-2.5],[3,b]]){
        const r=(left+right)/2
        m.axis(p,r,y+1.65,s+side*2.52,right-left,3.5,.2,0xb5b6b0)
        m.axis(p,r,y+3.47,s,right-left,.28,5.25,steel)
        m.axis(p,r,y+3.3,s+side*1.4,right-left,.07,.15,0xfff6d2)
      }
    }
  }
  function canopy(p:LinePose,name:string,sv:string,r:number,a:number,b:number,y:number,slope:number,w:number,colour:number,tracks:string[]){
    const n=Math.round((b-a)/7),half=w/2
    const at=(s:number)=>y+s*slope
    for(const side of [-1,1]){
      const e=r+side*half
      m.quad(xyz(p,r,at(a)+3.6,a),xyz(p,e,at(a)+3.96,a),xyz(p,e,at(b)+3.96,b),xyz(p,r,at(b)+3.6,b),cream)
      m.beam(xyz(p,e,at(a)+3.91,a),xyz(p,e,at(b)+3.91,b),.14,.28,colour)
      m.beam(xyz(p,r+side*half*.6,at(a)+3.57,a),xyz(p,r+side*half*.6,at(b)+3.57,b),.13,.09,0xfff4ce)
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
    roofs.push('bw608624283','bw608624287','bw1556186592')
    canopy(p,'Käpylä','Kottby',-10.7,-47,42,27.12,.0015,4.7,blue,['3'])
    canopy(p,'Käpylä','Kottby',6.55,-47,42,27.12,.0015,4.3,blue,['4'])
    route(p,'Panuntie',5,0,[-50,33.3,130],[-6,34.2,123],[14,34.2,120],[40,33.9,116])
    route(p,'w26504262',2.55,45,[-8,27.24,121],[-8,34.2,135])
    route(p,'Panuntie 3',2.8,0,[-8,34.2,135],[-5.4,34.2,135])
    route(p,'w32960270',2.3,44,[9,27.25,105],[9,34.2,120])
    for(const [r,s,track,id] of [[-5.4,142.2,3,4575441973],[14,140.4,4,4575441972]]){
      const base=track===3?-5.7:10
      route(p,'Raide '+track,2.2,0,[base,27.24,115],[r,27.26,s-1])
      route(p,'Panuntie '+track,3,0,[r,34.2,120],[r,34.2,s+3],[r-3,34.2,s+3],[r-3,34.2,119])
      car(p,'n'+id,r,s,1,34.2,27.26,'Käpylä · Kottby',['Panuntie','Raide '+track])
      cover(p,r-1.5,120,s+4,34.2,6.6,blue)
    }
    route(p,'w26504263',3,48,[-7.5,26.94,-123],[-6.2,34,-147.7])
    route(p,'Lisäpuistonpolku',4,0,[-46,31,-147.7],[-6.2,34,-147.7],[24,33.1,-147.7])
    cover(p,-7,-150,-124,34,4.4,blue)
  }
  if(ids.has('w34858640')){
    const p=oulu
    roofs.push('bw1556192003')
    cover(p,-.2,-90,-63,22.45,3.8,0x768684)
    canopy(p,'Oulunkylä','Åggelby',-.15,-49,60,22.34,-.0018,7.8,0x768684,['3','4'])
    route(p,'w30490642',3.65,0,[-.2,22.45,-58],[-.2,18.2,-115])
    cuts.push({p,r:-.2,s:-86.5,w:3.7,l:57})
    for(const d of [-1,1])for(const h of [.52,1.02])
      m.beam(xyz(p,-.2+d*1.78,22.45+h,-58),xyz(p,-.2+d*1.78,18.2+h,-113),.08,.08,steel)
    underpass(p,'w19835389',-115,18.2,-33,22)
  }
  if(ids.has('w25701834')){
    const p=pukin
    roofs.push('bw1556192016')
    canopy(p,'Pukinmäki','Bocksbacka',.6,-92,93,15.9,.0055,5.25,0x82a69a,['3','4'])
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
    car(p,'n3273641432',-1,100.9,-1,16.4,10.15,'Pukinmäki · Bocksbacka',['Raiteet 3–4','Eskolantie'])
    route(p,'w1445947401',2,0,[-1,16.4,93],[-1,16.4,100])
    route(p,'w1445947400',2,0,[-1,10.15,101.8],[-1,10.15,107])
    cover(p,.2,93,103,16.4,5.7,green)
    cuts.push({p,r:.8,s:-88.4,w:2.5,l:11.4},{p,r:1.2,s:14.5,w:2.6,l:22},
      {p,r:12,s:3.7,w:22,l:3.6},{p,r:.2,s:100.5,w:4.8,l:13.5})
  }
  if(ids.has('w479888077')){
    const p=malmi
    roofs.push('bw44707027','bw152258453','bw383482773')
    route(p,'w25701122',2.8,49,[-.6,18.46,-60],[-.8,26,-73.3])
    route(p,'w34939391',5,0,[-.8,26,-73.3],[-.8,26,-134])
    route(p,'Kirkonkyläntie',4.5,0,[-37,25.5,-83.4],[-.8,26,-115],[22,25.5,-135])
    route(p,'w196764743',2.5,0,[-3.9,26,-74.5],[-3.9,26,-80.4],[-.8,26,-80.4])
    route(p,'Eteläpää',2.4,0,[-3.9,18.46,-59],[-3.9,18.46,-72.5])
    car(p,'n2070560352',-3.9,-73.5,-1,26,18.46,'Malmi · Malm',['Kirkonkyläntie','Raiteet 3–4'])
    cover(p,-2,-81,-69,26,7,green)
    route(p,'w58650377',2.3,53,[1.9,18.25,60],[1.9,26,92.2])
    route(p,'w462333761',1.5,53,[0,18.25,60],[0,26,92.2])
    route(p,'Asemasilta',7,0,[-54,26,80.2],[53,26,80.2])
    route(p,'Asemahalli',6.5,0,[-2.8,26,80.2],[-2.8,26,104])
    route(p,'Hissiaula',4,0,[-3.4,26,92.2],[2.3,26,92.2])
    for(const [r,id] of [[-2.3,4577379410],[2.3,4577379409]]){
      car(p,'n'+id,r,101.5,-1,26,18.25,'Malmi · Malm',['Malmin Nova','Raiteet 3–4'])
      route(p,'Hissi '+id,2.4,0,[r,26,92.2],[r,26,100.5])
    }
    route(p,'Pohjoispää',2.7,0,[-3.7,18.25,59],[-3.7,18.25,104],[2.3,18.25,104])
    cover(p,-.6,63,106,26,10,green)
    for(const [r,y] of [[-32.5,17.4],[15.4,16.4]]){
      route(p,'Portaat '+r,3,56,[r,26,80.2],[r,y,96])
      route(p,'Aukio '+r,4,0,[r,y,96],[r,y,103],[r+4,y,103],[r+4,y,92])
    }
    for(const [r,s,y,id] of [[-74.3,75.3,18,4577379400],[74.5,78.2,16.6,4577379396]]){
      const edge=r<0?-54:53
      route(p,'Silta '+id,4,0,[edge,26,80.2],[r,26,s-3],[r,26,s-1])
      route(p,'Tori '+id,4,0,[r,y,s+1],[r,y,s+9])
      car(p,'n'+id,r,s,-1,26,y,'Malmi · Malm',['Asemasilta',r<0?'Ylä-Malmi':'Ala-Malmi'])
    }
    car(p,'n12589924677',-3.7,-124.2,1,26,17.7,'Malmi · Malm',['Kirkonkyläntie','Malmin asematie'])
    route(p,'w1360067969',2.5,0,[-.8,26,-121],[-3.7,26,-121],[-3.7,26,-123.2])
    route(p,'w1360067968',2.5,0,[-3.7,17.7,-125.2],[-3.7,17.7,-131])
    for(const [a,b] of [[-54,-6],[5,53]]){
      m.axis(p,(a+b)/2,29.8,80.2,b-a,.35,7.7,cream)
      for(const d of [-1,1]){
        m.axis(p,(a+b)/2,26.5,80.2+d*3.55,b-a,1,.2,cream)
        for(let r=a;r<b;r+=2.8)m.axis(p,r,28,80.2+d*3.55,.14,3.65,.16,green)
      }
    }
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
  function cut(x?:number,z?:number,size=0){
    let out=''
    for(const {p,r,s,w,l} of cuts){
      const [u,,v]=xyz(p,r,0,s),radius=Math.hypot(w,l)/2
      if(x!==undefined&&z!==undefined&&(x>u+radius||x+size<u-radius||z>v+radius||z+size<v-radius))continue
      out+=`{vec2 d=worldPos.xz-vec2(${u.toFixed(3)},${v.toFixed(3)}),a=vec2(${p.tx.toFixed(6)},${p.tz.toFixed(6)});
        if(abs(dot(d,a))<${(l/2).toFixed(3)}&&abs(dot(d,vec2(-a.y,a.x)))<${(w/2).toFixed(3)})discard;}`
    }
    return out
  }
  return {surface,cut,lifts,roofs,barriers,hasCuts:cuts.length>0}
}
