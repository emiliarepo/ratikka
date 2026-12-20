import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {record} from '../core/rc.js'
import {footprint,frame,type Footprint} from './station-frame.js'
import {accessDeck,type Access} from './access.js'
import {Batch,group,paint,xyz,type Point} from '../view/mesh.js'

const parts=['hall','shops','offices','north23','north45','east6','east','roof23','roof45','roof6','link23','link45','link6','linkEast'] as const
export type Dixi=Record<typeof parts[number],Footprint>

export function dixiData(data:unknown):data is Dixi{
  return record(data)&&parts.every(key=>footprint(data[key]))
}

export function dixi(d:Dixi,flights:Access[],m:Batch,root:Group){
  const silver=0xcad3d6,iron=0x354151,glass=0x48657a,warm=0xffe6aa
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
  m.axis(p,0,hall.bottom+.42,0,2*a,.84,2*b,iron)
  const spring=hall.top-3
  for(let i=0;i<24;i++){
    const edge=(j:number,r:number)=>xyz(p,r,spring+3*Math.sin(j*Math.PI/24),b*Math.cos(j*Math.PI/24))
    const roof=i>4&&i<19?glazing:m
    roof.quad(edge(i,-a),edge(i,a),edge(i+1,a),edge(i+1,-a),i%3===0?0x99acba:0xaebeca)
    for(const side of [-1,1])m.quad(edge(i,a*side),edge(i+1,a*side),
      xyz(p,a*side,spring,b*Math.cos((i+1)*Math.PI/24)),xyz(p,a*side,spring,b*Math.cos(i*Math.PI/24)),glass)
  }
  const floor=hall.bottom+.84
  function direction(r:number,s:number,face:number,number:string){
    const board=document.createElement('canvas')
    board.width=768
    board.height=144
    const ctx=board.getContext('2d')!
    ctx.fillStyle='#0c296e'
    ctx.fillRect(0,0,768,144)
    ctx.fillStyle='white'
    ctx.font='bold 112px Arial'
    ctx.fillText('↓',25,105)
    ctx.fillText(number,500,111,250)
    ctx.font='bold 53px Arial'
    ctx.fillText('Raiteet',135,63)
    ctx.font='45px Arial'
    ctx.fillText('Spår  ·  Tracks',135,118)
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
  for(const side of [-1,1]){
    const s=side*b
    const doors=stairs.filter(f=>f.end===side).map(f=>f.r).sort((a,b)=>a-b)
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
    m.axis(p,side*a,13.86,0,.2,6.3,2*b,glass)
    m.axis(p,0,floor+.012,side*4,2*a,.02,.22,0x97918b)
    m.axis(p,0,16.3,side*5,2*a,.23,4.7,0x777e84)
    m.axis(p,0,16.16,side*7.28,2*a,.07,.17,warm)
  }
  m.axis(p,0,floor-.025,0,2*a,.06,2*b,0xc4bfb7)
  for(let i=0;i<=16;i++){
    const r=a*(i/8-1)
    for(let j=0;j<16;j++){
      const rib=(k:number)=>xyz(p,r,spring+2.9*Math.sin(k*Math.PI/16),b*.99*Math.cos(k*Math.PI/16))
      m.beam(rib(j),rib(j+1),.18,.21,iron)
    }
  }

  const tint=paint({transparent:true,opacity:.37,depthWrite:false})
  glazing.add(windows,tint,'Asemasilta')
  const release=windows.userData.dispose
  windows.userData.dispose=()=>{tint.dispose();release()}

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
    m.axis(q,0,(base+h)/2,0,f.width,h-base,f.length,iron)
    if(f===d.shops){
      m.axis(q,-3,2,0,f.width-6,6,f.length,0x939599)
      for(let s=-l+3;s<l;s+=8)m.axis(q,r-1,2,s,.85,6,.85,silver)
    }
    for(let y=base+1;y<h;y+=3.5)m.axis(q,r,y,0,.1,1.8,f.length,glass)
    for(let s=-l+.5;s<l;s+=1.35){
      m.axis(q,r+.14,(base+h)/2,s,.35,h-base,.77,silver)
      if(f===d.shops)m.axis(q,r+.15,9,s,.39,3.8,.78,s<0?0xc55334:0xb6b8bf)
    }
    if(f===d.offices){
      for(let x=-r+.5;x<r;x+=1.35)m.axis(q,x,31,l,.83,28,.32,silver)
      m.axis(q,r-4.1,40.5,l+.2,8.2,8.9,1,iron)
      m.axis(q,r-4.1,40.5,l+.73,7.1,7.9,.12,0x57b843)
    }
  }

  for(const f of [d.north23,d.north45,d.east6,d.east,d.link23,d.link45,d.link6,d.linkEast]){
    const q=frame(f),r=f.width/2,l=f.length/2,h=f.top-f.bottom,y=f.bottom+h/2
    m.axis(q,0,y,0,f.width,h,f.length,glass)
    m.axis(q,0,f.top,0,f.width+.2,.32,f.length+.2,silver)
    for(const side of [-1,1]){
      for(let j=0;j<=4;j++)m.axis(q,r*(j/2-1),y,side*l,.12,h,.16,iron)
      for(let j=0;j<=6;j++)m.axis(q,side*r,y,l*(j/3-1),.16,h,.11,iron)
      for(let j=0;j<h-3;j+=4)m.beam(xyz(q,side*r,f.bottom+j,-l),xyz(q,side*r,f.bottom+j+4,l),.14,.14,silver)
    }
    for(let j=0;j<h;j+=2)m.axis(q,0,f.bottom+j,0,f.width+.17,.11,f.length+.17,iron)
    if(!f.bottom)barrier(f,0,0,f.width,f.length)
  }
  for(const f of [d.roof23,d.roof45,d.roof6]){
    const q=frame(f),l=f.length/2,r=f.width/2
    m.axis(q,0,(f.top+f.bottom)/2,0,f.width,f.top-f.bottom,f.length,silver)
    for(const side of [-1,1]){
      m.axis(q,side*r,4.12,0,.1,.25,f.length,iron)
      m.axis(q,side*(r-.25),3.97,0,.12,.065,f.length,warm)
    }
    for(let j=0;j<=8;j++){
      const s=(l-3)*(j/4-1)
      m.axis(q,0,1.72,s,.26,4.55,.29,iron)
      barrier(f,0,s,.26,.29)
      for(const side of [-1,1])m.beam(xyz(q,0,3,s),xyz(q,side*r,4,s),.16,.13,iron)
    }
  }
  function surface(x:number,z:number,y:number){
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
    const inside=Math.abs(r)<a-.35&&Math.abs(s)<b-.35
    const opening=stairs.some(f=>Math.abs(r-f.r)<1.5&&s*f.end>=b-.4&&s*f.end<b+f.gap+.1)
    return {x,z,y:p.y+floor,blocked:!inside&&!opening,kind:'passage',id:hall.id,object:p}
  }
  const blocked=(x:number,z:number)=>Math.abs(x-p.x)<120&&Math.abs(z-p.z)<180&&blocks.some(block=>block(x,z))
  return {surface,blocked}
}
