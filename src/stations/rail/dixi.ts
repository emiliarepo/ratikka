import {platformBoard} from './platform-boards.js'
import {glowing,type StationBatch} from './station-batch.js'
import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import type {StationLift} from './station-lifts.js'
import {record} from '../../core/rc.js'
import {footprint,frame,type Footprint} from './station-frame.js'
import {accessDeck,type Access} from './access.js'
import {Batch,group,paint,xyz,type Point} from '../../render/mesh.js'

const parts=['hall','shops','offices','north23','north45','east6','east','roof23','roof45','roof6','link23','link45','link6','linkEast'] as const
export type Dixi=Record<typeof parts[number],Footprint>

export function dixiData(data:unknown):data is Dixi{
  return record(data)&&parts.every(key=>footprint(data[key]))
}

export function dixi(d:Dixi,flights:Access[],m:StationBatch,root:Group){
  const silver=0xcad3d6,iron=0x354151,glass=0x48657a,warm=glowing
  const glazing=new Batch(),windows=group('Dixi · lasikate')
  root.add(windows)
  const blocks:((x:number,z:number)=>boolean)[]=[]
  function barrier(f:Footprint,r:number,s:number,w:number,l:number){
    const p=frame(f)
    blocks.push((x,z)=>Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz-r)<w/2+.24&&
      Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz-s)<l/2+.24)
  }

  // The barrel runs across the tracks. Leave the underside clear for the trains.
  const hall=d.hall,p=frame(hall),a=hall.width/2,b=hall.length/2
  const floor=hall.bottom+.84
  // Leave the west escalator well open through both layers of the slab.
  for(const [lo,hi,start,end] of [[-a,a,-b,-.2],[-a,a,3.2,b],[-23.1,a,-.2,3.2]]){
    m.axis(p,(lo+hi)/2,hall.bottom+.42,(start+end)/2,hi-lo,.84,end-start,iron)
    m.axis(p,(lo+hi)/2,floor+.006,(start+end)/2,hi-lo,.012,end-start,0xc4bfb7)
  }
  const spring=hall.top-3
  for(let i=0;i<24;i++){
    const edge=(j:number,r:number)=>xyz(p,r,spring+3*Math.sin(j*Math.PI/24),b*Math.cos(j*Math.PI/24))
    const roof=i>4&&i<19?glazing:m
    roof.quad(edge(i,-a),edge(i,a),edge(i+1,a),edge(i+1,-a),i%3===0?0x99acba:0xaebeca)
    for(const side of [-1,1])m.quad(edge(i,a*side),edge(i+1,a*side),
      xyz(p,a*side,spring,b*Math.cos((i+1)*Math.PI/24)),xyz(p,a*side,spring,b*Math.cos(i*Math.PI/24)),glass)
  }
  function direction(r:number,s:number,face:number,number:string,lift=false){
    const board=document.createElement('canvas')
    board.width=768
    board.height=144
    const ctx=board.getContext('2d')!
    ctx.fillStyle='#0c296e'
    ctx.fillRect(0,0,768,144)
    ctx.fillStyle='white'
    ctx.font='bold 112px Arial'
    ctx.fillText(lift?'↕':'↓',25,105)
    ctx.fillText(number,500,111,250)
    ctx.font='bold 53px Arial'
    ctx.fillText(lift?'Hissi':'Raiteet',135,63)
    ctx.font='45px Arial'
    ctx.fillText(lift?'Hiss  ·  Lift':'Spår  ·  Tracks',135,118)
    const map=new CanvasTexture(board)
    map.colorSpace=SRGBColorSpace
    const panel=new Mesh(new PlaneGeometry(4.4,.825),new MeshBasicMaterial({map}))
    panel.position.set(...xyz(p,r,floor+3.25,s))
    panel.rotation.y=Math.atan2(face*p.tx,face*p.tz)
    panel.userData.dispose=()=>{panel.geometry.dispose();panel.material.dispose();map.dispose()}
    root.add(panel)
  }
  const landings=flights.filter(f=>!f.steps).map(f=>accessDeck(f,m))
  const stairs=flights.filter(f=>f.steps).map(f=>{
    const [[x,y,z],[ex,ey,ez]]=f.points,len=Math.hypot(ex-x,ez-z)
    const q={x,y,z,tx:(ex-x)/len,tz:(ez-z)/len}
    const r=(ez-p.z)*p.tx-(ex-p.x)*p.tz,s=(ex-p.x)*p.tx+(ez-p.z)*p.tz
    const end=Math.sign(s),gap=Math.abs(s)-b
    m.axis(p,r,floor-.2,end*(b+gap/2),3.7,.4,gap+.04,0xc1bdb5)
    m.axis(p,r,floor+3.35,end*(b+gap/2),3.9,.2,gap+.16,silver)
    for(const side of [-1,1]){
      m.axis(p,r+side*1.83,floor+1.6,end*(b+gap/2),.13,3.3,gap,glass)
      for(const h of [.07,1.05,3.2]){
        m.beam(xyz(q,side*1.65,h),xyz(q,side*1.65,h+ey-y,len),.13,.13,iron)
      }
      for(let j=0;j<=9;j++)m.axis(q,side*1.65,(ey-y)*j/9+1.57,len*j/9,.11,3.26,.12,silver)
    }
    m.beam(xyz(q,0,3.27),xyz(q,0,3.27+ey-y,len),3.58,.16,silver)
    m.beam(xyz(q,0,-.35),xyz(q,0,-.35+ey-y,len),3.38,.42,iron)
    for(const side of [-1,1]){
      const x=side*1.65
      glazing.quad(xyz(q,x),xyz(q,x,ey-y,len),xyz(q,x,ey-y+3.18,len),xyz(q,x,3.18),0x76a1b5)
    }
    direction(r,end*(b-.23),-end,f.id==='w327819449'?'6':f.id==='w322534952'?'4–5':'2–3')
    m.beam(xyz(q,0,.91),xyz(q,0,.91+ey-y,len),.16,.16,iron)
    return {r,end,gap,step:accessDeck(f,m)}
  })
  const lifts:StationLift[]=[]
  const towers=[d.north23,d.north45,d.east6,d.east].map((f,i)=>{
    const q=frame(f),r=(q.z-p.z)*p.tx-(q.x-p.x)*p.tz,s=(q.x-p.x)*p.tx+(q.z-p.z)*p.tz
    const end=Math.sign(s),length=Math.abs(s)-b-1.24,mid=end*(b+length/2)
    const lower=[20.22,20.22,20.10,19.65][i]
    const destination=['Raiteet 2–3','Raiteet 4–5','Raide 6','Jokiniemi'][i]
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id:f.id,center:[x,z],direction:[-end*p.tx,-end*p.tz],levels:[p.y+floor,lower],
      destinations:['Asemasilta',destination]})
    m.axis(p,r,floor-.2,mid,3.8,.4,length+.1,silver)
    m.axis(p,r,floor+3.46,mid,4,.22,length+.1,iron)
    m.axis(p,r,floor+3.32,mid,.2,.05,length,warm)
    for(const side of [-1,1]){
      const u=r+side*1.86
      glazing.axis(p,u,floor+1.66,mid,.05,3.32,length,glass)
      for(const h of [.12,1,3.25])m.axis(p,u,floor+h,mid,.12,.1,length,iron)
      const edge=r+side*f.width/2
      glazing.axis(p,edge,10,s,.08,20,f.length,glass)
      for(let j=0;j<=6;j++)m.axis(p,edge,10,s+f.length*(j/6-.5),.17,20,.14,silver)
      for(let h=1;h<20;h+=3)m.axis(p,edge,h,s,.23,.17,f.length,iron)
      barrier(hall,edge,s,.17,f.length)
      for(const face of [-1,1]){
        const v=s+face*f.length/2
        m.axis(p,r+side*(f.width/4+.9),10,v,f.width/2-1.8,20,.17,glass)
        m.axis(p,r+side*1.8,10,v,.16,20,.22,silver)
      }
    }
    m.axis(p,r,17.35,s,f.width,5.3,f.length,glass)
    m.axis(p,r,20,s,f.width+.3,.31,f.length+.3,silver)
    const approach=xyz(p,r,lower-p.y,s+end*1.24)
    const exit=xyz(p,r,lower-p.y,s+end*(f.length/2+1.4))
    landings.push(accessDeck({id:f.id,steps:0,covered:false,width:3.45,points:[approach,exit]},m))
    if(f===d.east6||f===d.east){
      const cross=xyz(p,f===d.east6?10:34,lower-p.y,s+end*(f.length/2+1.4))
      landings.push(accessDeck({id:f.id,steps:0,covered:false,width:3.1,points:[exit,cross]},m))
    }
    direction(r,end*(b-.23),-end,['2–3','4–5','6','↗'][i],true)
    return {r,end,gap:length}
  })
  // Level 1 turns north inside the retail block before descending to Ratatie.
  const west=-42.17,mezzanine=25.65
  function route(id:string,width:number,steps:number,...points:Point[]){
    landings.push(accessDeck({id,width,steps,covered:false,points:points.map(([r,y,s])=>xyz(p,r,y-p.y,s))},m))
  }
  route('w1132594806',5,0,[-38,p.y+floor,8.67],[-46.2,p.y+floor,8.54])
  route('w395613731',3.3,30,[-23.1,p.y+floor,1.52],[west,mezzanine,1.45])
  route('w395613729',4,0,[west,mezzanine,1.45],[west,mezzanine,8.13])
  route('w395613733',3.3,34,[west,mezzanine,8.13],[west,19.65,33.87])
  route('w1005574357',3.4,0,[west,19.65,33.87],[-36.5,20.22,35])
  route('w675716162',3.2,0,[32.94,p.y+floor,-.21],[42.9,p.y+floor,-.2])
  route('w675716163',3.1,62,[42.9,p.y+floor,-.2],[55.22,19.56,-5.84])
  route('Jokiniemi',3.2,0,[55.22,19.56,-5.84],[63,19.55,-5.84])
  for(const side of [-1,1]){
    const s=side*b
    const doors=[...stairs,...towers].filter(f=>f.end===side).map(f=>f.r).sort((a,b)=>a-b)
    const wall=(lo:number,hi:number)=>{
      const mid=(lo+hi)/2
      glazing.quad(xyz(p,lo,10.7,s),xyz(p,hi,10.7,s),xyz(p,hi,17,s),xyz(p,lo,17,s),0x6a9cbb)
      for(const h of [11,12,14.4,16.9])m.axis(p,mid,h,s,hi-lo,.14,.36,iron)
      const n=Math.ceil((hi-lo)/1.8)
      for(let j=0;j<=n;j++)m.axis(p,lo+(hi-lo)*j/n,13.9,s,.11,6.5,.32,silver)
    }
    let start=-a
    for(const r of doors){
      wall(start,r-1.82)
      m.axis(p,r,15.59,s,3.64,2.88,.18,0xb28b46)
      start=r+1.82
    }
    wall(start,a)
    const lo=side<0?-1:-1.9,hi=side<0?11:1.5
    for(const [u,v] of [[-b,lo],[hi,b]])m.axis(p,side*a,13.86,(u+v)/2,.2,6.3,v-u,glass)
    m.axis(p,side*a,15.95,(lo+hi)/2,.2,2.1,hi-lo,silver)
    if(side<0)for(const s of [-.25,3.25]){
      m.axis(p,-31.32,floor+.53,s,16.44,1.06,.08,glass)
      m.axis(p,-31.32,floor+1.09,s,16.44,.07,.12,silver)
    }
    m.axis(p,0,floor+.012,side*4,2*a,.02,.22,0x97918b)
    m.axis(p,0,16.3,side*5,2*a,.23,4.7,0x777e84)
    m.axis(p,0,16.16,side*7.28,2*a,.07,.17,warm)
  }

  for(const [r,face,name,sv] of [[-18,1,'Ratatie · Dixi','Banvägen'],[29,-1,'Jokiniemi','Ånäs']] as const){
    const q={...p,tx:-face*p.tz,tz:face*p.tx}
    const [x,y,z]=xyz(p,r,floor,8.6)
    platformBoard(root,m,{...q,x,y,z},0,3.15,0,'↑',name,sv)
    for(const s of [7.6,9.6])m.axis(p,r,15.03,s,.05,1.98,.05,iron)
  }
  for(let i=0;i<=16;i++){
    const r=a*(i/8-1)
    for(let j=0;j<16;j++){
      const rib=(k:number)=>xyz(p,r,spring+2.9*Math.sin(k*Math.PI/16),b*.99*Math.cos(k*Math.PI/16))
      m.beam(rib(j),rib(j+1),.18,.21,iron)
    }
  }


  // Letter colours and the green recess at the crown identify the north approach.
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=128
  const c=canvas.getContext('2d')!
  c.fillStyle='#253441'
  c.fillRect(0,0,1024,128)
  c.font='bold 95px Arial'
  c.textAlign='center'
  for(const [i,ch] of [...'TIKKURILA'].entries()){
    c.fillStyle=['#ed4951','#ffe562','#efa562','#ff7f9a'][i%4]
    c.fillText(ch,60+i*113,96)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const sign=new Mesh(new PlaneGeometry(22,2.75),new MeshBasicMaterial({map}))
  sign.position.set(...xyz(p,0,hall.top+1.23,1))
  sign.rotation.y=Math.atan2(p.tx,p.tz)
  sign.userData.dispose=()=>{sign.geometry.dispose();sign.material.dispose();map.dispose()}
  root.add(sign)

  for(const f of [d.shops,d.offices]){
    const q=frame(f),r=f.width/2,h=f.top,l=f.length/2
    const base=f===d.shops?5:17
    if(f===d.offices)m.axis(q,0,(base+h)/2,0,f.width,h-base,f.length,iron)
    if(f===d.shops){
      m.axis(q,-4.5,8,0,f.width-9,20,f.length,iron)
      m.axis(q,r-4.5,17,0,9,2,f.length,iron)
      for(const [u,v] of [[-l,-19],[21,l]])m.axis(q,r-4.5,10,(u+v)/2,9,10,v-u,iron)
      for(let j=-2;j<19;j+=3)m.axis(q,r-4.5,15.82,j,7,.08,.23,warm)
      for(let s=-l+3;s<l;s+=8)if(Math.abs(s-19)>2)m.axis(q,r-1,2,s,.85,6,.85,silver)
    }
    for(let y=base+1;y<h;y+=3.5){
      const bays=f===d.shops?[[-l,-19],[21,l]]:[[-l,l]]
      for(const [u,v] of bays)m.axis(q,r,y,(u+v)/2,.1,1.8,v-u,glass)
      m.axis(q,-r,y,0,.1,1.8,f.length,glass)
    }
    for(let s=-l+.5;s<l;s+=1.35){
      m.axis(q,-r-.14,(base+h)/2,s,.35,h-base,.77,silver)
      if(f===d.shops&&s>-19&&s<21)continue
      m.axis(q,r+.14,(base+h)/2,s,.35,h-base,.77,silver)
      if(f===d.shops)m.axis(q,r+.15,9,s,.39,3.8,.78,s<0?0xc55334:0xb6b8bf)
    }
    if(f===d.offices){
      for(let x=-r+.5;x<r;x+=1.35)m.axis(q,x,31,l,.83,28,.32,silver)
      m.axis(q,r-4.1,40.5,l+.2,8.2,8.9,1,iron)
      m.axis(q,r-4.1,40.5,l+.73,7.1,7.9,.12,0x57b843)
    }
  }

  for(const f of [d.roof23,d.roof45,d.roof6]){
    const q=frame(f),l=f.length/2,r=f.width/2
    m.axis(q,0,(f.top+f.bottom)/2,0,f.width,f.top-f.bottom,f.length,silver)
    for(const side of [-1,1]){
      m.axis(q,side*r,4.12,0,.1,.25,f.length,iron)
      m.axis(q,side*(r-.25),3.97,0,.12,.065,f.length,warm)
    }
    for(const s of [-l+8,l-8]){
      const track=f===d.roof23?'2–3':f===d.roof45?'4–5':'6'
      platformBoard(root,m,q,0,3.05,s,track,'Tikkurila','Dickursby')
      for(const x of [-1,1])m.axis(q,x,3.7,s,.05,.66,.05,iron)
    }
    for(let j=0;j<=8;j++){
      const s=(l-3)*(j/4-1)
      // Keep posts and seats off the southern stair and lift landings.
      if((q.x-p.x)*p.tx+(q.z-p.z)*p.tz+s< -113)continue
      m.axis(q,0,1.72,s,.26,4.55,.29,iron)
      barrier(f,0,s,.26,.29)
      if(j===2||j===5){
        // The ramp of w1423819165 comes up on the other side of this post.
        const seat=s+(f===d.roof6&&j===5?-4:4)
        m.seats.push(xyz(q,0,0,seat))
        for(const side of [-1,1]){
          for(let k=0;k<4;k++)m.axis(q,side*(.14+.11*k),.36,seat,.094,.065,3.2,0xa96a3d)
          for(const v of [-1,1])m.axis(q,side*.3,.12,seat+v,.38,.49,.09,iron)
        }
        glazing.axis(q,0,1.08,seat,.04,2.38,3.3,glass)
        for(const v of [-1,1])m.axis(q,0,1.08,seat+v*1.65,.085,2.38,.085,silver)
        barrier(f,0,seat,1.08,3.4)
      }
      for(const side of [-1,1])m.beam(xyz(q,0,3,s),xyz(q,side*r,4,s),.16,.13,iron)
    }
  }
  const tint=paint({transparent:true,opacity:.37,depthWrite:false})
  glazing.add(windows,tint,'Asemasilta')
  const release=windows.userData.dispose
  windows.userData.dispose=()=>{tint.dispose();release()}
  const openings=[...stairs,...towers]
  const shops=frame(d.shops),deep=d.shops.width-9
  function surface(x:number,z:number,y:number){
    // The shops stand behind an arcade that is open to the street. Both underpasses run below them.
    if(y>p.y-2.6&&y<p.y+5&&Math.abs((z-shops.z)*shops.tx-(x-shops.x)*shops.tz+4.5)<deep/2+.24&&
      Math.abs((x-shops.x)*shops.tx+(z-shops.z)*shops.tz)<d.shops.length/2+.24)
      return {x,z,y,blocked:true,kind:'passage',id:d.shops.id,object:p}
    if(!Number.isFinite(y)||Math.abs(x-p.x)>65||Math.abs(z-p.z)>65)return null
    for(const flight of stairs){
      const step=flight.step(x,z,y)
      if(step)return step
    }
    for(const landing of landings){
      const hit=landing(x,z,y)
      if(hit)return hit
    }
    if(Math.abs(y-p.y-floor)>.55)return null
    const r=(z-p.z)*p.tx-(x-p.x)*p.tz,s=(x-p.x)*p.tx+(z-p.z)*p.tz
    const well=r< -23.1&&s>-.25&&s<3.25
    const inside=!well&&Math.abs(r)<a-.35&&Math.abs(s)<b-.35
    const opening=openings.some(f=>Math.abs(r-f.r)<1.5&&s*f.end>=b-.4&&s*f.end<b+f.gap+.1)
    return {x,z,y:p.y+floor,blocked:!inside&&!opening,kind:'passage',id:hall.id,object:p}
  }
  const blocked=(x:number,z:number)=>Math.abs(x-p.x)<120&&Math.abs(z-p.z)<180&&blocks.some(block=>block(x,z))
  return {surface,blocked,lifts}
}
