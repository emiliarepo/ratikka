import {platformBoard} from './platform-boards.js'
import type {Berth} from './berths.js'
import type {Departures} from './departures.js'
import {dixiHall} from './dixi-hall.js'
import {glowing,type StationBatch} from './station-batch.js'
import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {record} from '../../core/rc.js'
import {footprint,frame,type Footprint} from './station-frame.js'
import {accessDeck,type Access} from './access.js'
import {HALL,SHAFT,dixiWays,hallLifts,switchbacks,westWell} from './dixi-ways.js'
import {Batch,group,paint,xyz,type LinePose} from '../../render/mesh.js'

const parts=['hall','shops','offices','north23','north45','east6','east','roof23','roof45','roof6','link23','link45','link6','linkEast'] as const
export type Dixi=Record<typeof parts[number],Footprint>

export function dixiData(data:unknown):data is Dixi{
  return record(data)&&parts.every(key=>footprint(data[key]))
}

const northeast=(p:LinePose):Access=>({id:'w460795983',width:2.6,steps:64,covered:false,
  points:[xyz(p,32.6,19.72-p.y,35.6),xyz(p,32.6,HALL-p.y,16.6)]})

export function* dixi(d:Dixi,flights:Access[],m:StationBatch,root:Group,berths:readonly Berth[]=[]){
  const silver=0xcad3d6,iron=0x354151,glass=0x48657a,warm=glowing
  const glazing=new Batch(),stained=new Batch(),windows=group('Dixi · lasikate')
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
  // The floor leaves out the shafts of the lifts and the well of the stairs to Dixi.
  const holes=[westWell,...hallLifts.map(({at:[r,s],up:[u]})=>{
    const [w,l]=u?[SHAFT.front,SHAFT.side]:[SHAFT.side,SHAFT.front]
    return {r:[r-w,r+w],s:[s-l,s+l]}
  })]
  const cuts=[-b,...holes.flatMap(h=>h.s),b].sort((u,v)=>u-v)
  for(let i=1;i<cuts.length;i++){
    const start=cuts[i-1],end=cuts[i],s=(start+end)/2
    if(end-start<.01)continue
    let lo=-a
    for(const hi of [...holes.filter(h=>h.s[0]<s&&h.s[1]>s).sort((u,v)=>u.r[0]-v.r[0]).flatMap(h=>h.r),a].map((edge,k)=>({edge,open:k%2===1}))){
      const from=Math.max(lo,-a),to=hi.edge
      if(!hi.open&&to-from>.01){
        m.axis(p,(from+to)/2,hall.bottom+.42,s,to-from,.84,end-start,iron)
        m.axis(p,(from+to)/2,floor+.006,s,to-from,.012,end-start,0x6d6964)
      }
      lo=to
    }
  }
  const spring=hall.top-3
  for(let i=0;i<24;i++){
    const edge=(j:number,r:number)=>xyz(p,r,spring+3*Math.sin(j*Math.PI/24),b*Math.cos(j*Math.PI/24))
    const roof=i>4&&i<19?glazing:m
    roof.quad(edge(i,-a),edge(i,a),edge(i+1,a),edge(i+1,-a),i%3===0?0x99acba:0xaebeca)
    for(const side of [-1,1])m.quad(edge(i,a*side),edge(i+1,a*side),
      xyz(p,a*side,spring,b*Math.cos((i+1)*Math.PI/24)),xyz(p,a*side,spring,b*Math.cos(i*Math.PI/24)),glass)
  }
  function direction(r:number,s:number,[u,v]:readonly [number,number],number:string,lift=false){
    const street=number==='Jokiniemi'
    const board=document.createElement('canvas')
    board.width=768
    board.height=144
    const ctx=board.getContext('2d')!
    ctx.fillStyle='#0c296e'
    ctx.fillRect(0,0,768,144)
    ctx.fillStyle='white'
    ctx.font='bold 112px Arial'
    ctx.fillText(lift?'↕':'↓',25,105)
    if(!street)ctx.fillText(number,500,111,250)
    ctx.font='bold 53px Arial'
    ctx.fillText(lift?'Hissi':street?'Jokiniemi':number==='6'?'Raide':'Raiteet',135,63)
    ctx.font='45px Arial'
    ctx.fillText(lift?'Hiss  ·  Lift':street?'Ånäs':number==='6'?'Spår  ·  Track':'Spår  ·  Tracks',135,118)
    const map=new CanvasTexture(board)
    map.colorSpace=SRGBColorSpace
    const panel=new Mesh(new PlaneGeometry(lift?2.6:4.4,lift?.4875:.825),new MeshBasicMaterial({map}))
    panel.position.set(...xyz(p,r,floor+(lift?2.62:3.25),s))
    panel.rotation.y=Math.atan2(v*p.tx-u*p.tz,v*p.tz+u*p.tx)
    panel.userData.dispose=()=>{panel.geometry.dispose();panel.material.dispose();map.dispose()}
    root.add(panel)
  }
  yield
  const ways=dixiWays(p,flights,m,glazing,root)
  // The stair to Jokiniemi in the northeast stands under the same roof as the escalators.
  const covered=[...flights.filter(f=>f.steps),northeast(p)],outside=accessDeck(northeast(p),m)
  const stairs=covered.map(f=>{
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
    // The treads of an escalator start lower than those of a stair.
    const under=f.id==='w460795983'?-.35:-1
    m.beam(xyz(q,0,under),xyz(q,0,under+ey-y,len),3.38,.42,iron)
    for(const side of [-1,1]){
      const x=side*1.65
      glazing.quad(xyz(q,x),xyz(q,x,ey-y,len),xyz(q,x,ey-y+3.18,len),xyz(q,x,3.18),0x76a1b5)
    }
    direction(r,end*(b-.23),[0,-end],f.id==='w460795983'?'Jokiniemi':f.id==='w327819449'?'6':f.id==='w322534952'?'4–5':'2–3')
    return {r,end,gap,half:1.82}
  })
  const towers=switchbacks.map(({id,line,foot},i)=>{
    const f=d[id],q=frame(f),mid=(q.z-p.z)*p.tx-(q.x-p.x)*p.tz,s=(q.x-p.x)*p.tx+(q.z-p.z)*p.tz
    const end=Math.sign(s),near=s-end*f.length/2,gap=Math.abs(near)-b,half=1.5,r=line[0][0],out=line[line.length-1][0]
    const c=end*(b+gap/2),low=foot-p.y,top=17,w=f.width/2
    m.axis(p,r,floor-.2,c,2*half,.4,gap+.1,silver)
    m.axis(p,r,floor+3.46,c,2*half+.3,.22,gap+.1,iron)
    m.axis(p,r,floor+3.32,c,.2,.05,gap,warm)
    for(const side of [-1,1]){
      glazing.axis(p,r+side*half,floor+1.66,c,.05,3.32,gap,glass)
      for(const h of [.12,1,3.25])m.axis(p,r+side*half,floor+h,c,.12,.1,gap,iron)
      const edge=mid+side*w
      glazing.axis(p,edge,(top+low)/2,s,.06,top-low,f.length,glass)
      for(let j=0;j<=4;j++)m.axis(p,edge,(top+low)/2,s+f.length*(j/4-.5),.17,top-low,.14,silver)
      for(let h=low+3;h<top;h+=3.3)m.axis(p,edge,h,s,.19,.15,f.length,iron)
      barrier(hall,edge,s,.17,f.length)
      // Panes of yellow and orange glass reach up beside the stairs.
      const shade=i<2?[0xe8851c,0xf0a51e]:[0xd9d21c,0xe8a51c]
      for(const [k,[from,to,lo,hi]] of [[-.5,-.02,low+2.9,floor-1.2],[.02,.5,low+5.4,floor+2.4]].entries())
        stained.axis(p,edge-side*.07,(lo+hi)/2,s+end*f.length*(from+to)/2,.03,hi-lo,f.length*(to-from)-.1,shade[k])
    }
    // The near wall has two doors, one to the platform and one to the hall. The far wall has none.
    const wall=(at:number,from:number,to:number,lo:number,hi:number)=>{
      if(to-from<.05)return
      glazing.axis(p,(from+to)/2,(lo+hi)/2,at,to-from,hi-lo,.06,glass)
      for(const u of [from,to])m.axis(p,u,(lo+hi)/2,at,.12,hi-lo,.16,silver)
    }
    const far=s+end*f.length/2,left=mid-w,right=mid+w,door=floor+3.3
    wall(far,left,right,low,top)
    wall(near,left,out-1,low,low+2.7)
    wall(near,out+1,right,low,low+2.7)
    wall(near,left,right,low+2.7,floor-.4)
    wall(near,left,r-half,floor-.4,door)
    wall(near,r+half,right,floor-.4,door)
    wall(near,left,right,door,top)
    for(const at of [near,far])for(let h=low+2.7;h<top;h+=3.3)if(at===far||h<floor-.4||h>door)m.axis(p,mid,h,at,f.width,.15,.19,iron)
    barrier(hall,mid,far,f.width,.17)
    stained.axis(p,mid-w*.42,(low+3+floor+1)/2,far-end*.08,w*1.05,floor-low-2,.03,i<2?0xe0701a:0xe3dc22)
    // Barriers stop people on the platforms only. The landings above end at railings.
    for(const [from,to] of [[left,out-1],[out+1,right]])barrier(hall,(from+to)/2,near,to-from-.4,.17)
    m.axis(p,mid,top,s,f.width+.3,.31,f.length+.3,silver)
    m.axis(p,mid,top-.2,s,.2,.05,f.length-2,warm)
    direction(r,end*(b-.23),[0,-end],['2–3','4–5','6','Jokiniemi'][i])
    return {r,end,gap,half}
  })
  for(const {at:[r,s],up,foot,to} of hallLifts){
    // Steel corners around the shaft of the lift. The doors are on one side, on both floors.
    const q={...p,tx:up[1]*p.tx-up[0]*p.tz,tz:up[1]*p.tz+up[0]*p.tx},[x,y,z]=xyz(p,r,0,s),lift={...q,x,y,z},low=foot-p.y,top=floor+3
    for(const side of [-1,1])for(const e of [-1,1])m.axis(lift,side*SHAFT.side,(low+top)/2,e*SHAFT.front,.13,top-low,.13,iron)
    for(const h of [low+2.45,hall.bottom-.1,floor+2.3,top])m.axis(lift,0,h,0,2*SHAFT.side+.13,.13,2*SHAFT.front+.13,h===top?silver:iron)
    direction(r+up[0]*(SHAFT.front+.1),s+up[1]*(SHAFT.front+.1),up,to,true)
  }
  for(const side of [-1,1]){
    const s=side*b
    const doors=[...stairs,...towers].filter(f=>f.end===side).sort((a,b)=>a.r-b.r)
    const wall=(lo:number,hi:number)=>{
      const mid=(lo+hi)/2
      glazing.quad(xyz(p,lo,10.7,s),xyz(p,hi,10.7,s),xyz(p,hi,17,s),xyz(p,lo,17,s),0x6a9cbb)
      for(const h of [11,12,14.4,16.9])m.axis(p,mid,h,s,hi-lo,.14,.36,iron)
      const n=Math.ceil((hi-lo)/1.8)
      for(let j=0;j<=n;j++)m.axis(p,lo+(hi-lo)*j/n,13.9,s,.11,6.5,.32,silver)
    }
    let start=-a
    for(const {r,half} of doors){
      wall(start,r-half)
      m.axis(p,r,15.59,s,2*half,2.88,.18,0xb28b46)
      start=r+half
    }
    wall(start,a)
    const lo=side<0?-1.7:-1.9,hi=side<0?11:1.5
    for(const [u,v] of [[-b,lo],[hi,b]])m.axis(p,side*a,13.86,(u+v)/2,.2,6.3,v-u,glass)
    m.axis(p,side*a,15.95,(lo+hi)/2,.2,2.1,hi-lo,silver)
    if(side<0)for(const s of westWell.s){
      const [from,to]=westWell.r
      glazing.axis(p,(from+to)/2,floor+.53,s,to-from,1.06,.04,glass)
      m.axis(p,(from+to)/2,floor+1.09,s,to-from,.07,.12,silver)
    }
    m.axis(p,0,floor+.012,side*4,2*a,.02,.05,0x4b4845)
    m.axis(p,0,16.35,side*5,2*a,.14,4.7,0x2a2826)
    m.axis(p,0,16.16,side*7.28,2*a,.07,.17,warm)
  }

  yield
  const interior=yield* dixiHall(p,floor,a,m,root,berths)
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

  // Along Dixi: the open yard on the ground floor, and the south end of the landing on the first floor.
  const yard=[-58.3,-24.8] as const,LANDING=-36.8,CEILING=9.3
  for(const f of [d.shops,d.offices]){
    const q=frame(f),r=f.width/2,h=f.top,l=f.length/2
    const base=f===d.shops?5:17
    if(f===d.offices)m.axis(q,0,(base+h)/2,0,f.width,h-base,f.length,iron)
    if(f===d.shops){
      // Buses and people pass under the house in the south, where the stairs from the first floor come down.
      for(const [u,v] of [[-l,yard[0]],[yard[1],l]])m.axis(q,-4.5,8,(u+v)/2,f.width-9,20,v-u,iron)
      m.axis(q,-4.5,(18+CEILING)/2,(yard[0]+yard[1])/2,f.width-9,18-CEILING,yard[1]-yard[0],iron)
      m.axis(q,r-4.5,17,0,9,2,f.length,iron)
      for(const [u,v] of [[-l,LANDING],[21,l]])m.axis(q,r-4.5,10,(u+v)/2,9,10,v-u,iron)
      for(let j=-32;j<19;j+=3)m.axis(q,r-4.5,15.82,j,7,.08,.23,warm)
      for(let s=-l+3;s<l;s+=8)if(Math.abs(s-19)>2&&Math.abs(s-4.6)>2)m.axis(q,r-1,2,s,.85,6,.85,silver)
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
    // The ends have the windows and fins of the long sides. The one in the north closes the view along the street.
    for(const end of [-1,1]){
      for(let y=base+1;y<h;y+=3.5)m.axis(q,0,y,end*l,f.width,1.8,.1,glass)
      if(f===d.offices&&end>0)continue
      for(let x=-r+.5;x<r;x+=1.35)m.axis(q,x,(base+h)/2,end*(l+.14),.77,h-base,.35,silver)
      if(f===d.shops)m.axis(q,-4.5,2.3,end*l,f.width-10,3,.12,glass)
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
      for(const x of [-1,1])m.axis(q,x,(3.4+f.bottom)/2,s,.05,f.bottom-3.4,.05,iron)
    }
    for(let j=0;j<=8;j++){
      const s=(l-3)*(j/4-1)
      // Keep posts and seats off the southern stair and lift landings.
      if((q.x-p.x)*p.tx+(q.z-p.z)*p.tz+s< -113)continue
      m.axis(q,0,1.72,s,.26,4.55,.29,iron)
      m.axis(q,0,f.bottom-.09,s,f.width-.24,.18,.16,iron)
      for(const side of [-1,1])m.beam(xyz(q,0,f.bottom-.77,s),xyz(q,side*Math.min(1.38,r-.3),f.bottom-.16,s),.085,.105,iron)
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
  const strong=paint({transparent:true,opacity:.78,depthWrite:false})
  stained.add(windows,strong,'Porrastornien värilasit')
  const release=windows.userData.dispose
  windows.userData.dispose=()=>{tint.dispose();strong.dispose();release()}
  const openings=[...stairs,...towers]
  const shops=frame(d.shops),deep=d.shops.width-9
  function surface(x:number,z:number,y:number){
    const length=(x-shops.x)*shops.tx+(z-shops.z)*shops.tz
    // The shops stand behind an arcade that is open to the street. Both underpasses run below them.
    if(y>p.y-2.6&&y<p.y+5&&Math.abs((z-shops.z)*shops.tx-(x-shops.x)*shops.tz+4.5)<deep/2+.24&&
      Math.abs(length)<d.shops.length/2+.24&&(length<yard[0]+.24||length>yard[1]-.24))
      return {x,z,y,blocked:true,kind:'passage',id:d.shops.id,object:p}
    if(!Number.isFinite(y)||Math.abs(x-p.x)>75||Math.abs(z-p.z)>75)return null
    const way=ways.surface(x,z,y)??outside(x,z,y)
    if(way)return way
    if(Math.abs(y-p.y-floor)>.55)return null
    const r=(z-p.z)*p.tx-(x-p.x)*p.tz,s=(x-p.x)*p.tx+(z-p.z)*p.tz
    const inside=!holes.some(h=>r>h.r[0]&&r<h.r[1]&&s>h.s[0]&&s<h.s[1])&&Math.abs(r)<a-.35&&Math.abs(s)<b-.35
    const opening=openings.some(f=>Math.abs(r-f.r)<f.half-.3&&s*f.end>=b-.4&&s*f.end<b+f.gap+.1)
    return {x,z,y:p.y+floor,blocked:!inside&&!opening,kind:'passage',id:hall.id,object:p}
  }
  const blocked=(x:number,z:number)=>Math.abs(x-p.x)<120&&Math.abs(z-p.z)<180&&blocks.some(block=>block(x,z))
  return {surface,blocked,lifts:ways.lifts,advance:ways.advance,update:interior.update,dispose(){ways.dispose();interior.dispose()}}
}
