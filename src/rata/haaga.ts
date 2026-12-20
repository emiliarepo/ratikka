import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import type {StationLift} from './station-lifts.js'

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

export function haaga(ids:Set<string>,m:Batch,root:Group){
  const roofs:string[]=[]
  if(ids.has('w88221987')&&ids.has('w88221984'))roofs.push('bw27780124')
  if(ids.has('w22889182'))roofs.push('bw147139003')
  if(ids.has('w22889185'))roofs.push('bw154572972')
  const lifts:StationLift[]=[],paths:ReturnType<typeof accessDeck>[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[]
  function path(id:string,width:number,steps:number,...points:Point[]){
    paths.push(accessDeck({id,width,steps,points,covered:false},m))
  }
  function sign(p:LinePose,r:number,h:number,s:number,side:number,text:string){
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=164
    const c=canvas.getContext('2d')!
    c.fillStyle='#132758'
    c.fillRect(0,0,1024,164)
    c.fillStyle='white'
    c.font='bold 84px Arial'
    c.textAlign='center'
    c.fillText(text,512,113,975)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const face=new Mesh(new PlaneGeometry(4,.64),new MeshBasicMaterial({map}))
    face.rotation.y=Math.atan2(side*p.tz,-side*p.tx)
    face.position.set(...xyz(p,r,h,s))
    face.userData.dispose=()=>{map.dispose();face.geometry.dispose();face.material.dispose()}
    root.add(face)
  }
  function lift(p:LinePose,id:string,hint:string,r:number,s:number,street:number,tracks:string,exit:string,end:number){
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id,hint,center:[x,z],direction:[end*p.tx,end*p.tz],levels:[p.y,street],destinations:[tracks,exit]})
    const height=p.y-street+2.7
    m.axis(p,r,2.7,s,2.6,.18,2.9,steel)
    for(const side of [-1,1]){
      m.axis(p,r+side*1.08,2.7-height/2,s,.14,height,2.6,green)
      for(const end of [-1,1])m.axis(p,r+side*1.1,2.7-height/2,s+end*1.24,.2,height,.18,steel)
    }
  }
  function seat(p:LinePose,r:number,s:number,side:number){
    for(const d of [-.8,.8])m.axis(p,r,.21,s+d,.46,.42,.09,steel)
    for(const d of [-.16,0,.16])m.axis(p,r+d,.46,s,.145,.09,2.2,0xbe8053)
    for(const h of [.72,.91])m.axis(p,r+side*.24,h,s,.08,.16,2.2,0xae7247)
    barriers.push((x,z)=>Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz-r)<.49&&Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz-s)<1.3)
  }
  function canopy(p:LinePose,side:number,r:number,a:number,b:number,name:string){
    const paint=p===north?green:blue
    const n=Math.ceil((b-a)/6),bay=(b-a)/n
    for(let i=0;i<=n;i++){
      const s=a+i*bay
      m.axis(p,r,1.66,s,.16,3.32,.16,paint)
      for(const d of [-1,1])m.beam(xyz(p,r-side,3.31,s),xyz(p,r-side+d*1.53,3.49,s),.13,.14,steel)
      if(i===n)break
      for(const d of [-1,1]){
        const edge=r-side+d*1.53
        m.quad(xyz(p,r-side,3.4,s),xyz(p,edge,3.58,s),xyz(p,edge,3.58,s+bay),xyz(p,r-side,3.4,s+bay),0xaaa79f)
        m.axis(p,edge,3.55,s+bay/2,.08,.2,bay,paint)
      }
      m.axis(p,r,1.05,s+bay/2,.09,2.1,bay,0x82999d)
      m.axis(p,r-side*1.5,3.28,s+bay/2,.16,.07,2.6,0xfff5dc)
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
      path('Pohjois-Haaga',4,0,at(0,0,h),at(side*21,0,h))
      lift(p,west?'n4574649483':'n4574649481','Pohjois-Haaga',r,-7,street,west?'Raide 1':'Raide 2','Asemahalli',1)
      // The lower doors open away from the stairs.
      path('Pohjois-Haaga',3,0,at(r,-8.2,h),at(r,-11,h),at(side*14,-11,h),at(side*14,0,h))
      m.axis(p,side*9.8,3.82,4,8.6,.36,31,0xb7b8b2)
      for(const s of [-10,-4,4,12,19])m.axis(p,side*13.4,(3.7+h)/2,s,.28,3.7-h,.28,green)
      sign(p,side*12.8,2.7,4,side,'↓  Asemahalli · Stationshall')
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
      path(west?'w672842645':'w672842641',2.7,0,xyz(rock,side*7.4,0,114),xyz(rock,side*7.6,-.23,131),xyz(rock,side*7.3,west?.38:-.58,155))
    }
  }
  const junction=ids.has('w852607670')&&ids.has('w852607669')
  if(junction){
    roofs.push('b838904')
    const p=hoplax
    const at=(r:number,s:number,y=22.71)=>xyz(p,r,y-p.y,s)
    lift(p,'n4548292513','Huopalahti',1.6,0,17.27,'Raiteet 3–4','Pikaraitiolinja 15',1)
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
  function cut(x?:number,z?:number,size=0){
    if(!junction||x!==undefined&&z!==undefined&&(x> -2930||x+size< -2995||z> -5400||z+size< -5460))return ''
    return `{vec2 d=worldPos.xz-vec2(-2965.52,-5436.17),a=vec2(-.812,${hoplax.tz.toFixed(7)});
      float s=dot(d,a),r=dot(d,vec2(-a.y,a.x));
      if((abs(r-1.6)<1.17&&abs(s)<1.36)||(r> -12.0&&r<2.8&&abs(s+1.8)<1.25)
        ||(r> -12.0&&r<1.88&&abs(s+12.0)<1.42))discard;}`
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
  return {surface,lifts,barriers,roofs,cut,overTram}
}
