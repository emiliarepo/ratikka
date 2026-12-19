import {Group} from 'three'
import {keilaDirectory,mountKeilaDirectory} from './directory.js'
import {reflectGrille} from './lighting.js'
import {add,dist,dot,inPassage,normal,passage,passageCarry,passageEscalators,passageFloor,point,section,sub,unit,
  type Passage,type Plan,type Section} from '../access/passage.js'
import {footprint} from '../access/footprint.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {joinStationContact,type StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {destinationList,paint} from '../stations/finishes.js'
import {exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'
import {ticketReader} from '../aalto/guide.js'
import {glazedVestibule,islandOpenings,platformLifts as lower,streetLifts as upper} from './vestibule.js'
import {keilaStone} from './platform.js'
import {KEILA_A,KEILA_B,KEILA_F,keilaShells,direction,radians} from './geometry.js'

function frame(origin:Plan,axis:Plan,sign=1){
  const side=normal(axis)
  const at=(s:number,d=0)=>add(add(origin,axis,s),side,d*sign)
  return {at,axis,side,sign,
    local:(p:Plan)=>[dot(sub(p,origin),axis),dot(sub(p,origin),side)*sign] as Plan,
    world:([s,y,d]:Point)=>point(at(s,d),y)}
}
type Frame=ReturnType<typeof frame>
function keilaGrille(){
  return paint(512,512,c=>{
    c.fillStyle='#222024';c.fillRect(0,0,512,512)
    for(let i=0;i<128;i++)for(let j=0;j<64;j++){
      const x=j*8+4*(i%2),y=i*4
      c.fillStyle='#655f59';c.fillRect(x,y,6,3)
      c.fillStyle='#968e86';c.fillRect(x,y,5,1.4)
    }
    for(let i=0;i<512;i+=128){
      c.fillStyle='#373438';c.fillRect(i,0,1.5,512);c.fillRect(0,i,512,1.5)
      c.fillStyle='#c0bdb4';c.fillRect(i+2,0,1,512);c.fillRect(0,i+2,512,1)
    }
    for(const [x,y] of [[64,64],[320,320]]){
      for(let j=12;j>0;j--){
        c.fillStyle='#fff5d90c'
        c.fillRect(x-j,y-48-j,2*j,96+2*j)
      }
      c.fillStyle='#fffcf5';c.fillRect(x-4,y-49,8,98)
    }
  })
}

function blueGlass(){
  return paint(512,512,c=>{
    c.fillStyle='#ebefff';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i++){
      const v=.12+.28*Math.sin(i/128)**2
      c.fillStyle='rgba(20,29,60,'+v+')'
      c.fillRect(0,i,512,1)
    }
    for(const y of [0,170,340]){
      c.fillStyle='#ffffffa3';c.fillRect(0,y,512,1.35)
      c.fillStyle='#141b3355';c.fillRect(0,y+1.4,512,1)
    }
    for(const x of [0,256]){
      c.fillStyle='#171e39';c.fillRect(x,0,1.1,512)
      c.fillStyle='#ffffffcf';c.fillRect(x+1.1,0,1.1,512)
    }
  })
}

function shaft(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower:boolean){
  const car=createLiftCar({cx:0,cz:0,width:.96,depth:1,door:.65,glazed:true,levels,upperSide:out,
    travel:Math.max(6,levels[0]-levels[1]),name,cab:name+' · Hissi / Hiss',hint:'Hissi · Hiss',
    destinations:lower?['Lippuhalli · Biljetthall','Laituri · Plattform']:['Katutaso · Gatuplan','Lippuhalli · Biljetthall']})
  car.group.position.set(...point(f.at(s,d),0))
  car.group.rotation.y=Math.atan2(f.axis[0],f.axis[1])
  const local=([x,y,z]:Point):Point=>{
    const [a,b]=f.local([x,z])
    return [(d-b)*f.sign,y,a-s]
  }
  const c=car.contact
  const contact:StationContact={
    floor(from,x,z){const [u,,v]=local([x,from[1],z]);return c.floor(local(from),u,v)},
    obstructed:(a,b)=>c.obstructed(local(a),local(b)),
    advanceSupport:(a,dt)=>c.advanceSupport!(local(a),dt),
    interaction:(a,apply)=>c.interaction!(local(a),apply),
    ownsFloor:a=>c.ownsFloor!(local(a)),canSave:a=>c.canSave!(local(a)),
  }
  return {...car,contact}
}

export function keilaEnd(station:Station,north:boolean,main:StreetThreshold,side:StreetThreshold,quality:'light'|'high'){
  const group=new Group(),grille=keilaGrille(),stone=keilaStone(),enamel=blueGlass(),release:(()=>void)[]=[]
  const [x,deck,z]=station.entrances.find(e=>e.id===(north?KEILA_B:KEILA_A))!.landing
  const m=frame([x,z],direction(radians(north?22.5:202.5)),north?-1:1)
  const street=(t:StreetThreshold)=>frame([t.point[0],t.point[2]],direction(t.outward+Math.PI))
  const a=street(main),b=street(side),lobby=glazedVestibule(north,main)
  const high=main.point[1],other=side.point[1],hall=north?-2.2:-1.1
  const primary=north?'B':'A',secondary=north?'G':'F'
  group.name='Keilaniemi '+primary+' / '+secondary
  const mainExit=[primary,north?'Keilaportti':'Keilaniementie',north?'Kägelporten':'Kägeluddsvägen','↑'] as const
  const sideExit=[secondary,north?'Keilaranta · 15':'Keilasatama',north?'Kägelstranden · 15':'Kägelhamnen','↑'] as const
  const tileUV=([x,,z]:Point):[number,number]=>{
    const [u,v]=m.local([x,z])
    return [u/4.8,v/4.8]
  }
  const solid=new Batch(p=>p),art=new Batch(m.world),stairs=new Batch(b.world)
  const floor=new Batch(p=>p,stone,undefined,tileUV),ceiling=new Batch(p=>p,grille,undefined,tileUV)
  const lining=new Batch(p=>p,enamel),shaftRoof=new Batch(p=>p,grille)
  const concrete=new Batch(m.world,stone)
  const signs=concourseSigns(solid,station.fi,station.sv)
  const fixtures=paint(1024,800,c=>{
    for(const [i,[letter,fi,sv]] of [mainExit,sideExit].entries()){
      const y=i*160
      stationName(c,y,80,station.fi,station.sv)
      signSymbol(c,'lift',0,y+80,79,80)
      signSymbol(c,'access',80,y+80,79,80)
      exitBoard(c,y+80,80,[letter,fi,sv],'↑',160,716)
      signSymbol(c,'escapeUp',876,y+80,74,80)
      signSymbol(c,'escape',950,y+80,74,80)
    }
    destinationList(c,320,1024,352,['M1   Kivenlahti  /  Stensvik','M2   Tapiola  /  Hagalund',
      'M1   Vuosaari  /  Nordsjö','M2   Mellunmäki  /  Mellungsbacka'])
    signSymbol(c,'escapeUp',0,672,128)
    signSymbol(c,'escape',128,672,128)
  })
  const info=new Batch(m.world,fixtures)
  const readers=new Batch(([s,h,d])=>m.world([s,hall+h,d]))
  const volumes:ReturnType<typeof footprint>[]=[]
  const paths:Passage[]=[],cars:ReturnType<typeof shaft>[]=[]
  const blue=0x143f83,pale=0xf5ffec,steel=0x98a4aa,black=0x262d30
  const near=north?-6:-3,far=north?24:23.5,link=north?-2.6:4.2
  const columns=north?[4.2,12.6,21]:[4.8,13,21.2]
  const blockers:Plan[]=[],validators:Plan[]=[]
  function wall(p:Plan,q:Plan,y:number,h=3.45,color=blue){
    const count=Math.ceil(dist(p,q)/3),axis=unit(p,q),run=dist(p,q)/count
    for(let i=0;i<count;i++){
      const a=add(p,axis,i*run),b=add(p,axis,(i+1)*run)
      solid.quad(point(a,y-.08),point(b,y-.08),point(b,y+.115),point(a,y+.115),steel,[.51,.59,.78,.85])
      lining.quad(point(a,y+.115),point(b,y+.115),point(b,y+h),point(a,y+h),color,
        [.52,.61,1.18,1.04],1,1)
    }
  }
  function guide(f:Frame,s:number,e:number,d:number,y:number,width=.038){
    const p=(u:number,k:number)=>point(f.at(u,d+k*width/2),y+.004)
    solid.quad(p(s,-1),p(e,-1),p(e,1),p(s,1),0xdad7c8)
  }
  function slab(u:Section,v:Section,y:number,h=3.45,kind?:'underpass'|'link'|'island'|'hall'){
    const path=passage(u,v,y)
    paths.push(path)
    const [p,q,r,t]=path.poly
    if(!h)return
    if(y+h>-.2)volumes.push(footprint([path.poly],y-.08,y+h+.04))
    const mouth=kind==='island'
    const joinIsland=(p:Plan)=>{
      const local=(i:number)=>m.local([station.platform[i][0],station.platform[i][2]])
      const [a,d]=local(north?0:1),[b,e]=local(north?3:2),offset=m.local(p)[1]
      return m.at(a+(b-a)*(offset-d)/(e-d),offset)
    }
    const a=mouth?joinIsland(p):p,b=mouth?joinIsland(q):q
    if(kind!=='hall')floor.quad(point(a,y),point(b,y),point(r,y),point(t,y),kind==='underpass'?0x494547:0x686867,
      mouth?[2.52,2.52,.83,.88]:[.84,1.07,1.16,.94])
    if(kind==='hall'){
      const shade=(s:number,d:number)=>{
        const col=Math.hypot(Math.abs(s-48)-3,Math.min(...columns.map(v=>Math.abs(v-d))))
        const edge=Math.min(s-42,54-s,d-near,far-d)
        const light=.71*Math.exp(-((s-48)**2+(d-13)**2)/14)+.13*Math.cos(s*1.35+d*.38)
        return (.96+light)*(1-.68*Math.exp(-col*col/.59))*(1-.39*Math.exp(-edge*edge/.75))
      }
      for(let i=0;i<24;i++)for(let j=0;j<(far-near)*2;j++){
        const s=42+i*.5,d=near+j*.5,at=(x:number,z:number)=>point(m.at(x,z),y)
        floor.quad(at(s,d),at(s+.5,d),at(s+.5,d+.5),at(s,d+.5),0x686867,
          [shade(s,d),shade(s+.5,d),shade(s+.5,d+.5),shade(s,d+.5)])
      }
      const x=[42,46.2,49.8,54],z=[near,11,15,far]
      const at=(i:number,j:number,rise=0)=>point(m.at(x[i],z[j]),y+h+rise)
      for(let i=0;i<3;i++)for(let j=0;j<3;j++){
        const well=i===1&&j===1
        if(!well)ceiling.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),0xfff9f4,[.83,.97,.94,.85])
        else{
          const corner=[[1,1],[2,1],[2,2],[1,2]]
          for(let k=0;k<4;k++){
            const [u,v]=corner[k],[l,r]=corner[(k+1)%4]
            solid.quad(at(u,v),at(l,r),at(l,r,1.1),at(u,v,1.1),0xecf4fc,[.8,.88,1.13,1.1])
          }
          solid.quad(at(1,1,1.1),at(2,1,1.1),at(2,2,1.1),at(1,2,1.1),0xf6fdff)
        }
      }
    }else ceiling.quad(point(p,y+h),point(q,y+h),point(r,y+h),point(t,y+h),y===deck?0x8c8987:0xe0dfe4)
    if(kind==='underpass'||kind==='link'){
      wall(p,t,y,h,pale);wall(r,q,y,h,blue)
      const dir=unit(q,r),offset=normal(dir)
      const at=(u:number,v:number,z:number)=>point(add(add(q,dir,u),offset,v),y+z)
      const run=dist(q,r)
      for(const level of [.69,.94]){
        solid.quad(at(.1,.092,level),at(run-.1,.092,level),at(run-.1,.092,level+.049),at(.1,.092,level+.049),
          0xccc8be,[.51,.51,1.22,1.22])
        solid.quad(at(.1,.092,level+.049),at(run-.1,.092,level+.049),at(run-.1,.047,level+.049),at(.1,.047,level+.049),steel)
      }
      for(let d=.6;d<run;d+=2.1)solid.quad(at(d,.01,.62),at(d,.084,.62),at(d,.084,1.01),at(d,.01,1.01),steel)
      if(kind==='underpass')for(const [a,b] of [[p,t],[q,r]] as const){
        const axis=unit(a,b),inner=normal(axis),k=a===p?-1:1
        for(const u of [.25,dist(a,b)-2.15]){
          const panel=(d:number,h:number)=>point(add(add(a,axis,d),inner,k*.018),y+h)
          solid.quad(panel(u,0),panel(u+.95,0),panel(u+.95,2.25),panel(u,2.25),0x11151e,[.49,.62,1.23,1.18])
          const handle=(d:number,h:number)=>point(add(add(a,axis,d),inner,k*.039),y+h)
          solid.quad(handle(u+.12,.96),handle(u+.33,.96),handle(u+.33,1),handle(u+.12,1),steel)
        }
      }
      const guidePoint=(a:Plan,b:Plan,k:number)=>point(add(a,sub(b,a),.5+.02*k/dist(a,b)),y+.004)
      solid.quad(guidePoint(p,q,-1),guidePoint(p,q,1),guidePoint(t,r,1),guidePoint(t,r,-1),0xeeeace)
    }
  }
  function rect(f:Frame,s:number,end:number,d:number,e:number,y:number,h=3.45){
    slab([f.at(s,d),f.at(s,e)],[f.at(end,d),f.at(end,e)],y,h)
  }
  function lift(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower=false){
    const car=shaft(f,s,d,levels,out,name,lower)
    cars.push(car);group.add(car.group)
    if(!lower)volumes.push(footprint([[f.at(s-1,d-.96),f.at(s-1,d+.96),f.at(s+1,d+.96),f.at(s+1,d-.96)]],
      levels[1]-.12,levels[0]+.72))
    for(const [i,y] of levels.entries()){
      const k=i===0?out:-out
      const gap=f===b?1.23:1.14
      for(const sign of [-1,1])wall(f.at(s+k,d+sign*1.02),f.at(s+k,d+sign*gap),y,f===b?3.05:3.45,steel)
      const top=f===b?3.05:3.45
      const jamb=(side:number,h:number)=>point(f.at(s+k,d+side*1.02),y+h)
      solid.quad(jamb(-1,2.45),jamb(1,2.45),jamb(1,top),jamb(-1,top),steel)
      const frame=f===b?stairs:art
      for(const j of [-1,1]){
        frame.box(s+k*1.07,y,d+j*.982,.19,2.77,.074,0x353942)
        frame.box(s+k*1.18,y+.012,d+j*.958,.052,2.7,.028,0xdddee2)
        frame.box(s+k*1.101,y+.035,d+j*.824,.017,2.13,.027,0xe5e6db)
      }
      frame.box(s+k*1.09,y+2.285,d,.138,.42,1.91,black)
      frame.box(s+k*1.19,y+2.242,d,.052,.04,1.63,0xfffaeb)
      const face:Plan=[-k*f.axis[0],-k*f.axis[1]]
      if(f===b)signs.face(f.at(s+k*1.18,d),face,y+2.32,1.67,.31,'lift')
      else{
        frame.box(s+k*1.102,y+2.41,d,.123,1.04,2.28,0x151f2c)
        for(const v of [-1,1])frame.box(s+k*1.123,y,d+v*1.045,.098,2.45,.182,0x233541)
        frame.box(s+k*1.186,y+2.092,d,.055,.16,.254,0x343b3c)
        frame.box(s+k*1.225,y+2.152,d,.022,.023,.074,0xf5ebca)
      }
    }
  }
  function pair(bank:typeof upper,s:number,levels:readonly[number,number],out:1|-1,name:string){
    const d=bank.centre,width=bank.end-bank.start
    bank.doors.forEach((v,i)=>lift(m,s,v,levels,out,name+' '+(i+1),bank===lower))
    for(const [i,y] of levels.entries()){
      const k=i===0?out:-out,face:Plan=[-k*m.axis[0],-k*m.axis[1]]
      const at=m.at(s+k*1.236,d)
      art.box(s+k*1.19,y+2.393,d,.086,.49,width,black)
      signs.face(at,face,y+2.64,width,.215,'name')
      signs.face(at,face,y+2.422,width,.218,'lift')
      art.box(s+k*1.18,y,d,.072,2.395,.235,0x44484a)
      art.box(s+k*1.224,y+.87,d,.028,.41,.136,0x878a8b)
      art.box(s+k*1.245,y+1.014,d,.022,.082,.08,0x133546)
      art.box(s+k*1.258,y+1.031,d,.007,.047,.046,0xe9eff5)
    }
  }
  function flight(f:Frame,s:number,end:number,d:number,y:number,target:number,bank:boolean,lintel?:number){
    const width=bank?2.7:1.42,axis=unit(f.at(s,d),f.at(end,d))
    const path=passage(section(f.at(s,d),axis,width),section(f.at(end,d),axis,width),y,target,
      {lanes:bank?[-1,-1,1]:[0]})
    paths.push(path)
    const count=path.n,h=bank?3.45:3.05
    const w=(p:number,t:number,j:number)=>point(f.at(p,d+j*width),t)
    const upper=bank&&y===high
    const firstHeight=lintel===undefined?(upper?4.95:h):lintel-y
    if(lintel!==undefined)solid.quad(w(s,lintel,-1),w(s,lintel,1),w(s,y+h,1),w(s,y+h,-1),0x6a6b75)
    const levels=upper?[s,31,end]:[s,end]
    for(let i=1;i<levels.length;i++){
      const a=levels[i-1],b=levels[i],roof=lintel??y+path.rise*(a-s)/(end-s)+h
      const open=upper&&i===1,grade=(path.rise+(lintel===undefined?0:h-firstHeight))/path.len
      if(roof>-.2)volumes.push(footprint([[f.at(a,d-width),f.at(a,d+width),f.at(b,d+width),f.at(b,d-width)]],
        y+path.rise*(b-s)/(end-s)-.15,open?high+.14:roof+.025,.014,open?undefined:[axis[0]*grade,axis[1]*grade]))
    }
    if(!bank){
      for(let i=0;i<count;i++){
        const u=s+(end-s)*i/count,v=s+(end-s)*(i+1)/count
        const lo=y+path.rise*i/count,hi=y+path.rise*(i+1)/count
        const v0=v-.041
        solid.quad(w(u,lo,-1),w(v0,lo,-1),w(v0,lo,1),w(u,lo,1),0xaaa7a2,[.58,.99,.96,.59])
        solid.quad(w(v0,lo,-1),w(v,lo,-1),w(v,lo,1),w(v0,lo,1),i===0||i===count-1?0xf8e8b3:0xd9d3be)
        solid.quad(w(v,lo,-1),w(v,hi,-1),w(v,hi,1),w(v,lo,1),0x555660)
      }
      for(const k of [-1,1]){
        for(const level of [.69,.94]){
          const v=k*.92
          solid.quad(w(s,y+level,v),w(end,target+level,v),w(end,target+level+.044,v),w(s,y+level+.044,v),0xd3cdbe)
          solid.quad(w(s,y+level,v),w(end,target+level,v),w(end,target+level,v+k*.027),w(s,y+level,v+k*.027),0x494848)
          if(end<17)stairs.box(end+.5,target+level,k*1.306,1,.045,.043,steel)
        }
        for(let i=0;i<4;i++){
          const t=(i+.5)/4
          stairs.box(s+(end-s)*t,y+path.rise*t+.62,k*1.36,.039,.35,.122,steel)
        }
      }
    }
    const panels=upper?16:Math.ceil(path.len/1.45)
    const pose=(i:number)=>{
      const t=i/panels
      return {p:s+(end-s)*t,y:y+path.rise*t,h:h+(firstHeight-h)*Math.max(0,1-(upper?3:1)*t)}
    }
    for(let i=0;i<panels;i++){
      const a=pose(i),b=pose(i+1)
      const left=w(a.p,a.y+a.h,-1),right=w(b.p,b.y+b.h,-1)
      if(!upper||i>=9)shaftRoof.quad(left,w(a.p,a.y+a.h,1),w(b.p,b.y+b.h,1),right,bank&&!upper?0x929092:0xe3e1df,
        [.97,.96,1.06,1.04],2*width/4.8,path.len/(4.8*panels),i*path.len/(4.8*panels))
      for(const k of [-1,1]){
        const tint=bank&&!upper?k<0?0xcde6d9:0x9ca9a8:k<0?pale:blue
        if(upper&&i<9){
          lining.quad(w(a.p,a.y-.45,k),w(b.p,b.y-.45,k),w(b.p,y-.16,k),w(a.p,y-.16,k),k<0?0xafb0b9:blue)
          continue
        }
        lining.quad(w(a.p,a.y-.45,k),w(b.p,b.y-.45,k),w(b.p,b.y+b.h,k),w(a.p,a.y+a.h,k),
          tint,[.77,.74,1.12,1.24],.5,1)
        if(bank){
          const l=(t:typeof a,h:number)=>w(t.p,t.y+t.h-h,k*.997)
          const light=k<0?0xc2ded9:0x9ec5df
          solid.quad(l(a,.023),l(b,.023),l(b,.061),l(a,.061),light)
          if(i%2===0){
            const u={p:(a.p+b.p)*.5,y:(a.y+b.y)*.5,h:(a.h+b.h)*.5}
            solid.quad(l(a,.83),l(u,.83),l(u,.85),l(a,.85),light,[.54,.8,.82,.55])
          }
        }
      }
    }
  }
  for(const [door,f] of [[main,a],[side,b]] as const){
    rect(f,-.24,2.4,-door.halfWidth+.23,door.halfWidth-.23,door.point[1],0)
  }
  if(main.secondOffset)rect(a,-.24,2.4,-main.secondOffset-main.halfWidth+.22,-main.secondOffset+main.halfWidth-.22,high,0)
  flight(m,22,38,20,high,hall,true)
  const shaftS=north?32:32.8,sill=shaftS+1,toe=shaftS-1
  const liftMid=(7+toe)/2
  pair(upper,23,[high,hall],-1,primary)
  rect(m,24,sill,lower.end,upper.end,hall)
  rect(m,sill,38,lower.start,upper.end,hall)
  rect(m,38,42,lower.start,22.7,hall)
  wall(m.at(24,lower.end),m.at(24,upper.start),hall)
  wall(m.at(24,lower.end),m.at(sill,lower.end),hall)
  wall(m.at(sill,lower.start),m.at(42,lower.start),hall)
  wall(m.at(24,upper.end),m.at(38,upper.end),hall)
  wall(m.at(38,upper.end),m.at(38,17.3),hall)
  wall(m.at(38,22.7),m.at(42,22.7),hall)
  slab([m.at(42,near),m.at(42,far)],[m.at(54,near),m.at(54,far)],hall,3.45,'hall')
  for(const [p,q] of [[near,-1.2],[4.2,lower.start],[22.7,far]])wall(m.at(42,p),m.at(42,q),hall)
  for(const d of [near,far])wall(m.at(42,d),m.at(54,d),hall)
  for(const [p,q] of [[near,link-2],[link+2,far]])wall(m.at(54,p),m.at(54,q),hall)
  flight(m,42,7,1.5,hall,deck,true)
  pair(lower,shaftS,[hall,deck],1,primary+' '+secondary)
  rect(m,7,toe,lower.start,lower.end,deck)
  for(const d of [lower.start,lower.end])wall(m.at(7,d),m.at(toe,d),deck,3.45,d===lower.start?0x7c8680:0x717e7b)
  const {bank,divider,lift:liftSide,panels}=islandOpenings
  slab([m.at(3.8,bank),m.at(3.8,liftSide)],[m.at(7,bank),m.at(7,liftSide)],deck,3.45,'island')
  for(const d of [bank,liftSide])wall(m.at(3.84,d),m.at(7,d),deck,3.45,pale)
  rect(m,0,3.8,bank,liftSide,deck,0)
  wall(m.at(3.84,divider),m.at(7,divider),deck,3.45,pale)
  for(const d of [bank,divider,liftSide]){
    art.box(3.805,deck,d,.095,3.46,.06,0x151618)
    art.box(3.753,deck,d,.028,2.46,.017,0x888684)
  }
  guide(m,3.55,7,lower.centre,deck)
  guide(m,3.55,7,1.5,deck)
  wall(m.at(7,4.2),m.at(7,lower.start),deck)
  for(const h of [.72,.98]){
    art.box(30.92,hall+h,upper.end-.104,13.62,.043,.058,0xbec5c8)
    for(let i=25;i<38;i+=1.55)art.box(i,hall+h-.078,upper.end-.054,.032,.096,.112,0x64666a)
  }
  rect(b,1.1,2.4,-1.42,3.76,other,0)
  lift(b,3.4,2.65,[other,hall],-1,secondary)
  rect(b,4.4,17,1.42,3.88,hall,3.05)
  wall(b.at(4.4,3.88),b.at(17,3.88),hall,3.05)
  wall(b.at(4.4,1.433),b.at(17,1.433),hall,3.05,pale)
  for(let i=0;i<3;i++){
    const s=2.4+i*5.2,y=other+(hall-other)*i/3,end=other+(hall-other)*(i+1)/3
    flight(b,s,s+4.2,0,y,end,false,!north&&i===1?keilaShells[KEILA_F]!.foundation-.04:undefined)
    if(i<2){
      rect(b,s+4.2,s+5.2,-1.42,1.42,end,3.05)
      for(const d of [-1.42,1.42])wall(b.at(s+4.2,d),b.at(s+5.2,d),end,3.05)
    }
  }
  rect(b,17,20,-1.42,3.88,hall,3.05)
  for(const d of [-1.42,3.88])wall(b.at(17,d),b.at(20,d),hall,3.05)
  const bend=m.at(north?58.5:59.2,north?-3.4:.35)
  const bendFace=section(bend,unit(b.at(20,1.23),bend),north?2.25:2.1)
  slab([b.at(20,3.88),b.at(20,-1.42)],bendFace,hall,3.05,'underpass')
  slab(bendFace,section(m.at(54,link),[-m.axis[0],-m.axis[1]],2),hall,3.05,'link')
  solid.quad(point(m.at(54,link-2),hall+3.05),point(m.at(54,link+2),hall+3.05),
    point(m.at(54,link+2),hall+3.45),point(m.at(54,link-2),hall+3.45),pale)
  signs.hanging(b.at(18.5,1),b.axis,hall,3.8,'platform',sideExit,3.05)
  for(const [i,s,d,direction] of [[0,39.5,20,-1],[1,53.35,link,1]]){
    const u=s-direction*.084,k=direction*m.sign
    art.box(s,hall+2.274,d,.15,.586,3.68,black)
    for(const j of [-1,1])art.box(s,hall+2.86,d+j*1.25,.031,.59,.031,steel)
    info.quad([u,hall+2.288,d-k*1.81],[u,hall+2.288,d+k*1.81],[u,hall+2.847,d+k*1.81],[u,hall+2.847,d-k*1.81],
      0xffffff,[1.09,1.1,1.09,1.1],1,158/800,(641-i*160)/800)
    signs.face(m.at(s+direction*.084,d),[-m.axis[0]*direction,-m.axis[1]*direction],hall+2.288,3.62,.559,'platform')
  }
  signs.hanging(m.at(43.6,1.5),m.axis,hall,4.4,sideExit,'platform',3.45)
  for(const [s,d] of [[38.35,20],[42.34,1.5]]){
    for(const k of [-1,1]){
      const v=d+.9*k
      ticketReader(readers,s,v)
      validators.push(m.at(s,v))
    }
    art.box(s,hall+3.06,d,.044,.39,.044,steel)
    art.box(s,hall+2.99,d,.208,.084,.208,0xd7d5d3)
    art.box(s,hall+2.876,d,.141,.119,.141,black)
  }
  for(const [s,d,side] of [[sill+.23,10.78,1],[53.59,12.78,-1]]){
    art.box(s,hall+2.05,d,.235,.76,1.96,black)
    for(const i of [-1,1])art.box(s,hall+2.81,d+i*.66,.049,.64,.051,black)
    const at=(k:number,h:number):Point=>[s+.12*side,hall+h,d-m.sign*side*k*.93]
    info.quad(at(-1,2.11),at(1,2.11),at(1,2.744),at(-1,2.744),0xffffff,[1.29,1.12,1.12,1.29],1,349/800,129/800)
  }
  signs.hanging(m.at(20,20),m.axis,high+.49,4.95,'platform',mainExit,4.49)
  for(const d of [.14,2.89]){
    const p=(u:number,h:number):Point=>[7.016,deck+h,d+u*m.sign]
    art.box(7.13,deck+3.095,d,.177,.339,.627,black)
    info.quad(p(-.29,3.116),p(.29,3.116),p(.29,3.405),p(-.29,3.405),
      0xffffff,[1.34,1.34,1.34,1.34],255/1024,127/800,.5/800)
  }
  guide(b,17,20,1.23,hall)
  guide(b,4.4,17,2.65,hall)
  for(const h of [.72,.98]){
    art.box(liftMid,deck+h,lower.end-.105,toe-7,.046,.048,0xcac9c6)
    for(let i=8;i<toe;i+=1.65)art.box(i,deck+h-.09,lower.end-.05,.028,.102,.107,0x64666a)
  }
  for(const s of [-1,1])art.box(liftMid,deck+.004,lower.centre+2.07*s,toe-7,.003,.075,0xb7b2a8)
  guide(m,7,toe,lower.centre,deck)
  guide(m,24,42,upper.centre,hall)
  guide(m,48.22,54,link,hall)
  guide(m,sill,47.78,lower.centre,hall)
  guide(m,38,47.78,20,hall)
  guide(m,42,47.78,1.5,hall)
  const firstGuide=Math.min(1.5,link),span=20-firstGuide+.45
  art.box(48,hall+.002,10+firstGuide/2,.44,.004,span,0xd5cfbf)
  for(const i of [-1,1])art.box(48+i*.27,hall+.002,10+firstGuide/2,.034,.004,span,0xe5dfcf)
  const topP=(d:number,h:number)=>point(m.at(22,d),high+h)
  wall(m.at(22,upper.end),m.at(22,17.3),high,4.95)
  lining.quad(topP(upper.start,3.45),topP(upper.end,3.45),topP(upper.end,4.95),topP(upper.start,4.95),blue)
  for(const d of [17.3,22.7]){
    art.box(21.86,high,d,.14,4.95,.128,0x777777)
    art.box(21.76,high,d,.06,4.92,.045,0xd5cfc4)
  }
  art.box(21.84,high+4.9,20,.054,.041,5.23,0xfff9ec)
  const handrail=(s:number,d:number,h:number)=>point(m.at(s,d),high+h)
  for(const [d,shade] of [[17.3,0xa4a4ab],[22.7,blue]]){
    const sill=d===17.3?1.12:4.95
    for(let i=0;i<6;i++){
      const s=22+i*1.5
      lining.quad(handrail(s,d,-.19),handrail(s+1.5,d,-.19),handrail(s+1.5,d,sill),handrail(s,d,sill),
        shade,[.65,.85,1.22,1.17])
      if(d===17.3)art.box(s+.75,high+1.1,d,1.5,.04,.18,steel)
    }
  }
  art.box(30.97,high-1.21,20,.11,2.59,5.46,0x9e9fa8)
  for(const s of [23.38,29.88]){
    art.box(s,high-.1,17.07,.38,5.09,.42,0xada9a4)
    art.box(s,high+.11,17.07,.43,.22,.46,steel)
  }
  for(const [s,t] of [[lobby.limit,22],[22,31]]){
    wall(m.at(s,lobby.back),m.at(t,lobby.back),high,4.95)
  }
  const back=lobby.back-.041
  art.box((lobby.limit+31)/2,high+4.78,back,31-lobby.limit,.061,.092,0xfffcf0)
  for(const height of [1.71,3.33]){
    art.box((lobby.limit+31)/2,high+height,back+.029,31-lobby.limit,.014,.026,0xacc4d7)
  }
  for(let s=20.72;s>lobby.limit;s-=1.51){
    art.box(s,high+.12,back+.024,.017,4.67,.031,0x465b78)
    art.box(s-.011,high+.12,back+.018,.009,4.67,.021,0xc0c6d0)
  }
  wall(m.at(lobby.limit,north?17.15:19.1),m.at(lobby.limit,lobby.back),high,4.95,0x656773)
  const [approachS,approachD]=m.local(a.at(1.3,-(main.secondOffset??0)))
  guide(m,approachS,21.7,20,high,.4)
  const u=(s:number,d:number)=>point(m.at(s,d),high+.004)
  art.quad(u(approachS-.2,approachD),u(approachS+.2,approachD),u(approachS+.2,19.8),u(approachS-.2,19.8),0xdad7c8)
  for(const d of columns){
    for(const s of [45,51]){
      for(const k of [-1,1]){
        const wall=(u:number,v:number,h:number)=>[s+u,hall+h,d+v] as Point
        concrete.quad(wall(-.29,.29*k,0),wall(.29,.29*k,0),wall(.29,.29*k,3.45),wall(-.29,.29*k,3.45),
          0xcac1b2,[.86,1.26,.69,.51],.098,.041,.013)
        concrete.quad(wall(.29*k,-.29,0),wall(.29*k,.29,0),wall(.29*k,.29,3.45),wall(.29*k,-.29,3.45),
          0xc4bcae,[.69,.99,.51,.28],.098,.041,.013)
      }
      art.box(s,hall+3.38,d,.612,.057,.612,0x525357)
      art.box(s,hall,d,.63,.17,.63,black)
      blockers.push(m.at(s,d))
    }
  }
  const washS=north?54:24,inward=north?-1:1,mid=north?19:10.85
  for(const [u,w] of (north?[[-1.42,1.3],[-.2,1.08],[.91,1.08],[2.02,1.08]]:[[-.67,1.42],[.66,1.17]])){
    const d=mid+u
    const front=(depth:number)=>washS+inward*depth
    art.box(front(.027),hall,d,.053,2.4,w,0x1f282d)
    art.box(front(.063),hall+.02,d,.03,2.29,w-.067,0xc0c1c1)
    art.box(front(.087),hall+.84,d-w*.33,.019,.31,.054,0x424648)
    art.box(front(.106),hall+1.01,d-w*.33+.08,.042,.034,.21,steel)
    art.box(front(.099),hall+1.91,d,.026,.153,.127,0x1762a1)
  }
  const wcAxis:Plan=[-m.axis[0]*inward,-m.axis[1]*inward]
  signs.face(m.at(washS+.093*inward,mid),wcAxis,hall+2.42,north?4.6:3.26,.39,'wc')
  for(const [d,s,k] of [[10.26,sill,1],[12.78,54,-1]]){
    const part=(x:number,y:number,z:number,w:number,h:number,l:number,c:number)=>art.box(s+k*x,hall+y,z,w,h,l,c)
    part(.47,0,d,.79,1.86,.87,0x0076af)
    part(.88,1.02,d,.067,.5,.68,black)
    part(.92,1.09,d,.02,.36,.56,0xbce0e7)
    part(.88,.66,d,.081,.09,.46,steel)
    part(.887,.078,d,.031,.437,.877,0xe0e2d9)
    part(.896,1.654,d,.038,.15,.891,0xe6e9e9)
    part(.922,.749,d,.06,.065,.51,black)
    part(.932,.943,d+.21,.031,.068,.12,0xffc840)
    part(.926,1.147,d-.309,.018,.235,.087,steel)
    for(const j of [-1,0,1])part(.939,1.264+j*.064,d-.308,.011,.036,.056,black)
    blockers.push(m.at(s+.47*k,d))
    signs.face(m.at(s+.953*k,d),[-m.axis[0]*k,-m.axis[1]*k],hall+1.649,.89,.147,'tickets')
  }
  signs.hanging(m.at(48,10),[m.side[0]*m.sign,m.side[1]*m.sign],hall,4.4,[primary,mainExit[1],mainExit[2],north?'→':'←'],[secondary,sideExit[1],sideExit[2],north?'←':'→'],3.45)
  const directory=keilaDirectory(),mapCentre=8.39,mapWidth=3.12
  release.push(mountKeilaDirectory(group,directory,([u,h,v])=>m.world([51+v,hall+h,mapCentre-m.sign*u]),mapWidth))
  const belts=passageEscalators(group,paths,quality)
  release.push(signs.finish(group),...[solid,art,stairs,concrete,shaftRoof,ceiling,info,readers,lining].map(o=>o.finish(group)))
  reflectGrille(group,grille,m.axis,m.sign,m.at(0),'glass',{shaftS,hall,deck})
  release.push(floor.finish(group))
  reflectGrille(group,grille,m.axis,m.sign,m.at(0),'stone',{shaftS,hall,deck})
  function surface([,y]:Point,x:number,z:number){
    const p:Plan=[x,z]
    for(const path of paths){
      if(y>path.y+.205||y<path.y+path.rise-.205||!inPassage(path,p))continue
      const h=passageFloor(path,p)
      if(h!==undefined&&Math.abs(h-y)<.205)return {path,h}
    }
  }
  const base:StationContact={
    floor:(from,x,z)=>surface(from,x,z)?.h??(Math.abs(from[1]-high)<.205&&lobby.inside([x,z],...m.local([x,z]))?high:undefined),
    obstructed:(_,[x,y,z])=>{
      if(Math.abs(y-high)<.2){
        return lobby.blocks([x,z],...m.local([x,z]))
      }
      if(Math.abs(y-deck)<.2){
        const [s,d]=m.local([x,z])
        return (s>3.18&&s<4.64&&panels.some(k=>Math.abs(k-d)<.265))||
          (s>=4.64&&s<7.3&&Math.abs(d-divider)<.25)
      }
      if(Math.abs(y-hall)>.2)return false
      const [s,d]=m.local([x,z])
      return (Math.abs(s-51)<.336&&Math.abs(d-mapCentre)<mapWidth/2+.33)||blockers.some(([u,v])=>Math.hypot(u-x,v-z)<.64)||
        validators.some(([u,v])=>Math.hypot(u-x,v-z)<.4)
    },
    carry(at){
      const p=surface(at,at[0],at[2])
      return p&&passageCarry(p.path,[at[0],at[2]])
    }
  }
  const contact=cars.reduce((c,car)=>joinStationContact(car.contact,c),base)
  const contains=(p:Point)=>contact.floor(p,p[0],p[2])!==undefined
  return {group,contact,contains,m,b,lobby:{...lobby,grille,directory,ceiling:hall+3.45},volumes,
    update(seconds:number){belts.update(seconds);cars.forEach(c=>c.update())},
    dispose(){belts.dispose();cars.forEach(c=>c.dispose());release.forEach(f=>f());grille.dispose();stone.dispose();directory.dispose();enamel.dispose();fixtures.dispose();group.clear()}}
}
