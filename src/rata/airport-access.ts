import type {Group} from 'three'
import {Batch,paint,xyz,type Point} from '../view/mesh.js'
import {platformBoard} from './platform-boards.js'
import {end,entrances,run,type Run} from './airport-plan.js'
import {airportLifts} from './airport-lifts.js'
import {pavilion,enclose,type Walk} from './airport-halls.js'

type Walker={x:number,y:number,z:number}
const steel=0x9babb0,light=0xfffce9,ink=0x263344
const near=(x:number,z:number)=>x>470&&x<770&&z< -14750&&z> -15200||x>1180&&x<1330&&z< -15950&&z> -16450
const across=(p:Run,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
const along=(p:Run,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz

function escalator(root:Group,m:Batch,p:Run,accent:number,width:number,material:ReturnType<typeof paint>){
  const count=Math.ceil(p.length/.39),depth=p.length/count,height=p.rise/count
  const bands=[-1,1].map(side=>{
    const treads=new Batch(),r=side*width/2
    for(let i=0;i<count;i++){
      treads.axis(p,r,(i+.5)*height-.15,(i+.5)*depth,width-.16,.3,depth,0x51585a)
      treads.axis(p,r,(i+.5)*height+.006,i*depth+.023,width-.16,.015,.045,0xe5cf85)
    }
    const mesh=treads.add(root,material,'Liukuportaat')!
    return (time:number)=>{
      const s=side*((time*.62)%depth-depth/2)
      mesh.position.set(p.tx*s,s*p.rise/p.length,p.tz*s)
      mesh.updateMatrix()
    }
  })
  const [x,y,z]=end(p),top={...p,x,y,z}
  for(const r of [-width,0,width]){
    m.stripe(p,top,r,r,-.12,steel,.92)
    for(const h of [.08,.95])m.beam(xyz(p,r,h),xyz(p,r,p.rise+h,p.length),.14,.1,h>.5?ink:light)
  }
  for(const side of [-1,1]){
    const r=side*(width+.08)
    m.stripe(p,top,r,r,-.42,accent,3.8)
    m.beam(xyz(p,r,3.74),xyz(p,r,p.rise+3.74,p.length),.16,.19,steel)
    m.beam(xyz(p,r,1.08),xyz(p,r,p.rise+1.08,p.length),.16,.1,0xe7e6dd)
    m.beam(xyz(p,r*.94,3.33),xyz(p,r*.94,p.rise+3.33,p.length),.12,.09,light)
    for(let j=0;j<p.length;j+=1.6){
      const h=j*p.rise/p.length
      m.axis(p,r,h+1.66,j,.17,3.5,.04,steel)
    }
  }
  m.stripe(p,top,-width-.15,width+.15,3.68,0xedeee9)
  for(const s of [0,p.length]){
    const h=s?p.rise:0
    m.axis(p,0,h+3.6,s,width*2+.31,.22,.33,steel)
    for(const side of [-1,1]){
      m.axis(p,side*(width+.08),h+1.76,s,.22,3.63,.37,accent)
      m.axis(p,side*.12,h+.82,s,.095,.095,.4,side*(s?-1:1)>0?0x5bea80:0xed3a32)
    }
  }
  return (time:number)=>{for(const move of bands)move(time)}
}

export function* airportAccess(root:Group,structures:Batch[],terminal:boolean){
  const lifts=airportLifts(root,terminal),material=paint(),walks:Walk[]=[],cuts:Walk[]=[],openings:Walk[]=[]
  const glass=paint({transparent:true,opacity:.35,depthWrite:false})
  const animate:{p:Run,move:(time:number)=>void}[]=[]
  for(const {platform,station,name,sv,hall,flights,street} of entrances){
    if((station==='Lentoasema')!==terminal)continue
    const m=new Batch(),avi=station==='Aviapolis',accent=avi?0xb04532:0x287a8a
    const start=walks.length
    structures.push(m)
    if(name!=='Lentoasema'){
      const panes=new Batch()
      pavilion(root,m,panes,flights.at(-1)!,name,street)
      panes.add(root,glass,name)
    }
    function deck(axis:Run,left:number,right:number,colour=0xc4c3b9){
      const w={axis,left,right,steps:false}
      walks.push(w)
      const [x,y,z]=end(axis)
      m.stripe(axis,{...axis,x,y,z},left,right,0,colour)
      return w
    }
    function landing(p:Run,start:number,finish:number,left:number,right:number,top:boolean){
      const h=top?p.rise:0,s=top?p.length:0
      return deck(run(xyz(p,0,h,s+start),xyz(p,0,h,s+finish)),left,right)
    }
    for(const [i,p] of [platform,...flights].entries()){
      yield
      const width=name==='Tietotie'&&i>0?1.64:2.32
      const w={axis:p,left:-width,right:width,steps:true}
      walks.push(w)
      animate.push({p,move:escalator(root,m,p,accent,width,material)})
      if(i===0){
        openings.push(w,landing(p,0,7.6,-4,4,true))
        platformBoard(root,m,p,0,2.95,-.35,'↑',name,sv)
        const liftSide=name==='Aviabulevardi'||name==='Tietotie'?-1:1
        platformBoard(root,m,p,liftSide*3.86,3.2,1.6,'↕','Hissi','Hiss · Lift')
        platformBoard(root,m,p,0,p.rise+2.87,p.length+.32,'↓','Raiteet 1–2','Spår · Tracks')
      }else if(i===1){
        landing(p,-8,0,-6,avi?7:6,false)
        if(avi){
          m.axis(p,4.7,3.2,0,4.72,1.08,.32,steel)
          m.axis(p,4.7,2.77,-.19,4.36,.095,.075,light)
          m.axis(p,2.49,1.36,0,.26,2.72,.23,steel)
        }
        platformBoard(root,m,p,0,2.96,-.3,'↑',name,sv)
      }
      if(i===flights.length){
        cuts.push({...w,axis:run(xyz(p,0,p.rise-14*p.rise/p.length,p.length-14),end(p)),right:avi?7:width})
        cuts.push(landing(p,0,9,-7,7,true))
        if(name==='Tietotie')cuts.push(landing(p,-1,2,6,11,true))
        if(name==='Lentoasema'){
          const q=run(street[1],street[2])
          for(let s=1;s<q.length;s+=2.6){
            const h=s*q.rise/q.length
            m.axis(q,0,h+4.83,s,11.76,.14,.26,0xa97e59)
            for(const r of [-5.47,5.47])m.axis(q,r,h+2.42,s,.19,4.89,.19,steel)
          }
          platformBoard(root,m,q,0,3.41,7,'↑','Terminaali','Terminal · Bussit')
          platformBoard(root,m,q,0,3.41,24,'↓','Junat','Tåg · Trains')
          const lobby=run(street[2],street[3])
          m.axis(lobby,0,2.52,-5.7,12,5.08,.24,0xb7aa93)
          m.axis(lobby,0,5.03,-2.86,12,.21,5.8,0xdbd6c6)
          m.axis(lobby,0,-.08,-2.86,12,.16,5.8,0xc4c3b9)
          for(let j=-11;j<=11;j++){
            m.axis(lobby,j*.5,2.49,-5.53,.1,4.99,.16,0x8e6947)
          }
          m.axis(lobby,0,2.56,-5.31,7.23,1.52,.26,0x1e2d41)
          platformBoard(root,m,lobby,0,2.56,-5.12,'←','Junat','Tåg · Trains')
          const door=run(street[3],street[4])
          for(const r of [-2.56,2.56])m.axis(door,r,1.71,0,.24,3.42,.51,steel)
          m.axis(door,0,3.45,0,5.34,.26,.56,steel)
          m.axis(door,0,4.42,1.31,7.7,.18,3.5,0xc3b194)
          platformBoard(root,m,door,0,3.87,.36,'J','Terminaali','Terminal · Junat')
        }
      }else if(i>0){
        const next=flights[i],r=across(p,next.x,next.z)
        landing(p,0,5,Math.min(0,r)-width,Math.max(0,r)+width,true)
      }
    }
    for(const [j,points] of [hall,street].entries()){
      yield
      const outside=j===1,half=outside?5.8:3.3
      for(let i=1;i<points.length;i++){
        const p=run(points[i-1],points[i]),len=p.length
        const w=deck(p,-half,half)
        if(!outside)openings.push(w)
        else cuts.push(w)
        if(i>1)landing(p,-1.7,.1,-half,half,false)
        if(outside&&(i===points.length-1||name!=='Lentoasema'))continue
        const h=outside?5:3.57
        m.beam(xyz(p,0,h),xyz(p,0,p.rise+h,len),half*2+.44,.22,outside?0xdbd6c6:0xd9dad5)
        for(const side of [-1,1]){
          const r=side*half
          m.beam(xyz(p,r*.63,h-.15),xyz(p,r*.63,p.rise+h-.15,len),.14,.08,light)
          if(len<7)continue
          const a=i===1?3:2.5,b=len-2.5
          if(outside)m.beam(xyz(p,r,h/2,a),xyz(p,r,p.rise+h/2,b),.15,h,0x73949e)
          m.beam(xyz(p,r-side*.1,1,a),xyz(p,r-side*.1,p.rise+1,b),.1,.18,accent)
          for(let s=a;s<=b;s+=1.75){
            m.axis(p,r,h/2+p.rise*s/len,s,.24,h,.095,outside?ink:steel)
            if(!avi&&!outside)for(let k=0;k<8;k++)
              m.axis(p,r-side*.094,.3+k*.39,s+.42*Math.sin(s*k),.032,.073,.22+.13*Math.cos(k*s),ink)
          }
        }
        if(len>12)platformBoard(root,m,p,0,h-.65,len*.52,'↑',name,sv)
      }
    }
    yield
    const rooms=walks.slice(start)
    if(avi)rooms.push({axis:flights[0],left:2.4,right:6.9,steps:true})
    enclose(m,rooms,accent)
  }
  function find(x:number,z:number,y:number){
    if(!near(x,z)||!Number.isFinite(y))return
    for(const w of walks){
      const {axis:p,left,right,steps}=w,r=across(p,x,z)
      if(r<left||r>right)continue
      const s=along(p,x,z)
      if(s< -.01||s>p.length+.01)continue
      const h=p.y+s*p.rise/p.length
      if(Math.abs(y-h)>.42)continue
      return {x,y:h,z,blocked:steps&&(Math.abs(r)<.14||Math.abs(r)>right-.14),kind:steps?'escalator':'hall',object:w}
    }
  }
  function clip(list:Walk[],x?:number,z?:number,size=0){
    let code=''
    for(const {axis:p,left,right} of list){
      const [u,,v]=end(p)
      if(x!==undefined&&z!==undefined&&(x>Math.max(p.x,u)+8||x+size<Math.min(p.x,u)-8||
        z>Math.max(p.z,v)+8||z+size<Math.min(p.z,v)-8))continue
      code+=`{vec2 d=worldPos.xz-vec2(${p.x},${p.z}),t=vec2(${p.tx},${p.tz});
        float s=dot(d,t),r=dot(d,vec2(-t.y,t.x));
        if(${list===openings?`abs(worldPos.y-(${p.y}+s*${(p.rise/p.length).toFixed(6)}+1.6))<2.1&&`:''}s> -0.02&&s<${(p.length+.02).toFixed(3)}&&r>${left.toFixed(3)}&&r<${right.toFixed(3)})discard;}`
    }
    return code
  }
  return {
    platforms:new Set(['w461307443','w388159322','w462109862','w388159323']),
    cut:(x?:number,z?:number,size?:number)=>clip(cuts,x,z,size),
    openings:clip(openings),
    surface(x:number,z:number,y:number){
      if(!near(x,z))return
      const h=lifts.contact([x,y,z],x,z)
      if(typeof h==='number')return {x,y:h,z,blocked:false,kind:'lift',object:lifts}
      return find(x,z,y)
    },
    contact(from:Point,x:number,z:number){
      if(!near(x,z))return
      const h=lifts.contact(from,x,z)
      if(h!==undefined)return h
      const hit=find(x,z,from[1])
      if(hit)return hit.blocked?false:hit.y
    },
    lift:(p:Walker,apply=false)=>near(p.x,p.z)?lifts.lift(p,apply):undefined,
    canSave:(p:Walker)=>!near(p.x,p.z)||lifts.canSave(p),
    advance(p:Walker,dt:number){
      if(!near(p.x,p.z))return
      lifts.advance(p,dt)
      const hit=find(p.x,p.z,p.y)
      if(!hit?.object.steps||hit.blocked)return
      const a=hit.object.axis,s=along(a,p.x,p.z),step=Math.sign(across(a,p.x,p.z))*.62*dt
      p.x+=a.tx*step;p.z+=a.tz*step
      p.y=a.y+Math.max(0,Math.min(a.length,s+step))*a.rise/a.length
    },
    update(x:number,z:number,time:number){
      if(!near(x,z))return
      for(const {p,move} of animate)if(Math.hypot(x-p.x,z-p.z)<140)move(time)
    },
    dispose(){lifts.dispose();material.dispose();glass.dispose()}
  }
}
