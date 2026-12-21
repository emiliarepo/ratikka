import {type CanvasTexture,ClampToEdgeWrapping,Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {batchArtwork} from '../stations/finishes.js'
import {Batch,bindArtwork,type Point} from '../stations/frame.js'
import type {Layout} from './layout.js'

const steel=0x878e94,white=0xe7e6de,black=0x24282d,red=0xc62528
export function room({world,station,ends,half,length,dx,dz,span,furniture}:Layout,group=new Group()){
  const free:(()=>void)[]=[]
  const solid=new Batch(world),glass=new Batch(world)
  const box=solid.box.bind(solid)
  const buried=station.id==='1000115',terminal=station.id==='1000117'
  const frame=terminal?white:buried?steel:0x394147
  const cars:(()=>void)[]=[]
  group.name=station.fi
  const labels=new Map<string,CanvasTexture>()
  function sign(text:string,at:Point,width:number,across:boolean){
    let map=labels.get(text)
    if(!map){
      map=batchArtwork(1024,112,ctx=>{
        ctx.fillStyle='#17488a';ctx.fillRect(0,0,1024,112)
        ctx.fillStyle='#cc302b';ctx.fillRect(0,0,1024,16)
        ctx.fillStyle='white';ctx.font='bold 64px sans-serif';ctx.textAlign='center'
        ctx.fillText(text,512,87,986)
      })
      map.wrapS=map.wrapT=ClampToEdgeWrapping
      map.anisotropy=1
      labels.set(text,map)
    }
    for(const side of [-1,1]){
      const mesh=new Mesh(new PlaneGeometry(width,width*.11),new MeshBasicMaterial({map}))
      free.push(()=>{mesh.geometry.dispose();mesh.material.dispose()})
      bindArtwork(mesh,map)
      mesh.rotation.y=-Math.atan2(dz,dx)+(across?Math.PI/2:0)+(side<0?Math.PI:0)
      mesh.position.set(...world(at))
      group.add(mesh)
    }
  }
  for(let j=0;j<Math.round(length/span);j++){
    const a=span*j,b=a+span,x=(a+b)/2
    const left=half(a),right=half(b)
    box(x,-1.85,0,span,.24,buried?20:28,0x443f3c)
    for(const z of [-2,2])box(x,.015,z,.018+span,.008,.024,0x99978f)
    for(let k=0;k<4;k++)box(a+k*span/4,.015,0,.022,.008,2*half(x)-1.5,0xaaa79e)
    solid.quad([a,0,-left],[a,0,left],[b,0,right],[b,0,-right],j%2?0xd4cfc5:0xccc8c2)
    for(const side of [-1,1]){
      const z=side*half(x)
      box(x,-1,z-side*.08,span,1,.16,0x787777)
      box(x,.008,z-side*.57,span,.012,.27,0xdac271)
      box(x,.01,z-side*.19,span,.01,.35,white)
      box(x,3.98,z,span,.12,.38,0xfff9df)
      box(x,4.11,z,span,.26,.56,frame)
      if(buried){
        box(x,-1.65,side*10,span,6.25,.18,0x90959c)
        if(side===1&&j>10&&j<24){
          const panes=[0xdfb12c,0x5ca2c8,0xc6524e,0x436480]
          for(let k=0;k<4;k++)box(a+(k+.5)*span/4,1.3,9.79,span/4-.06,1.45,.07,panes[(j+k)%4])
        }
        box(x,1.2,side*9.88,span,1.65,.1,j%7===0?0x9fabc0:white)
      }else{
        box(x,-1.8,side*10,span,1.9,.26,0x707579)
        box(a,0,side*10,.19,5.6,.19,frame)
        for(const y of [.14,1.4,3.8,5.38])box(x,y,side*10,span,.1,.13,frame)
        if(!terminal&&side<0){
          box(x,-1.72,side*12,span,4.4,1.5,j%3===0?0x656467:0x777474)
          box(x,2.65,side*12,span,.18,1.74,0xaaaaa4)
        }
        glass.box(x,0,side*10,span,5.6,.06,0xadd7e2)
        box(x,2.4,side*9.91,span,.16,.08,red)
      }
      if(j%6===2)sign(station.fi+'  '+station.sv,[x,2.44,side*9.78],5.8,false)
    }
    const aboveFlight=ends.some(e=>(x-e.toe)*e.sign>-4)
    if(!aboveFlight){
      if(buried)box(x,4.42,0,span,.28,20,0x393e43)
      else{
        const ridge=terminal?7.2:5.9
        for(const s of [-1,1]){
          glass.quad([a,ridge,0],[b,ridge,0],[b,5.5,s*10],[a,5.5,s*10],0xb8deef)
          solid.quad([a,ridge,0],[a+.15,ridge,0],[a+.15,5.5,s*10],[a,5.5,s*10],frame)
          for(let k=1;k<5;k++){
            const y=ridge+(5.5-ridge)*k/5
            box(x,y-.07,s*k*2,span,.1,.1,frame)
            if(terminal){
              const z=s*k*2
              solid.quad([a,5.28,z-s*2],[a,5.44,z-s*2],[a,y,z],[a,y-.16,z],frame)
            }
          }
        }
        box(a,5.26,0,.16,.22,20,frame)
      }
    }
  }
  for(const {x,seat} of furniture){
    if(seat){
      box(x,.43,0,2.5,.13,.8,0xab8764)
      for(const u of [-1,1])box(x+u,0,0,.11,.44,.68,steel)
    }else{
      box(x,0,0,buried?.62:.25,buried?4.43:5.5,.38,frame)
      box(x,1.3,0,buried?.65:.28,.14,.42,red)
    }
  }
  for(const e of ends){
    const {toe,sign:s,run,rise,top,lane,north,south,end}=e
    const width=south-north,mid=(north+south)/2
    const long=(a:number,b:number,y:number,z:number,h:number,w:number,color:number)=>
      box((a+b)/2,y,z,Math.abs(b-a),h,w,color)
    if(top<0||top>length)long(s<0?0:length,top+s*2.6,-.3,0,.3,7,0xb7b5af)
    const steps=Math.ceil(rise/.165)
    for(let i=0;i<steps;i++){
      const x=toe+s*(i+.5)*run/steps,y=rise*(i+1)/steps
      box(x,y-.22,lane,run/steps,.22,2.92,steel)
      box(x,y,lane,run/steps*.17,.01,2.92,0xd7d3bd)
      if(!e.stairsOnly)box(x,y+.012,lane-.71,run/steps*.75,.01,1.28,0x454a4c)
      if(e.twin)box(x,y+.012,lane+.71,run/steps*.75,.01,1.28,0x454a4c)
    }
    for(const offset of [-1.46,0,1.46]){
      const z=lane+offset
      if(e.stairsOnly&&offset===0){
        for(let i=0;i<steps;i+=5)box(toe+s*i*run/steps,rise*i/steps,z,.055,1,.055,steel)
      }else glass.quad([toe,0,z],[toe,1,z],[top,rise+1,z],[top,rise,z],0x8db3c7)
      solid.quad([toe,.95,z],[toe,1.04,z],[top,rise+1.04,z],[top,rise+.95,z],black)
    }
    // A level guard follows each open side of the upper landing.
    for(const side of [-1,1]){
      const z=lane+side*1.46
      long(toe,top,rise,z,1.04,.065,steel)
      for(const h of [.14,.58,1.05])long(toe,top,rise+h,z,.055,.12,black)
    }
    box(toe,rise,lane,.1,1.04,2.92,steel)
    box(toe,rise+1.04,lane,.12,.065,3,black)
    sign('↓  Laituri · Plattform',[top,rise+2.9,lane],3.7,true)
    for(const z of [lane-1.22,lane+1.22])box(top,rise+3.09,z,.045,1.1,.045,frame)
    long(toe,top,rise-.25,(north+lane-1.46)/2,.25,lane-1.46-north,white)
    long(toe,top,rise-.25,(south+lane+1.46)/2,.25,south-lane-1.46,white)
    // Cut the upper deck around each travelling car.
    const near=top+s*.3,far=top+s*2.5
    long(top,near,rise-.25,mid,.25,width,0xcac9c6)
    long(far,end,rise-.25,mid,.25,width,0xcac9c6)
    let edge=north
    for(const l of e.lifts){
      long(near,far,rise-.25,(edge+l.z-1.05)/2,.25,l.z-1.05-edge,0xcac9c6)
      edge=l.z+1.05
    }
    long(near,far,rise-.25,(edge+south)/2,.25,south-edge,0xcac9c6)
    if(buried){
      long(toe,end,-1.6,0,.4,20,0x444344)
      box(end,-1.6,0,.35,rise+1.6,7.2,0x87827d)
      for(const side of [-1,1])long(toe,end,-1.6,side*3.58,rise+1.3,.16,0x9d9990)
      const mouth=s<0?-13:length+13
      box(mouth,4.0,0,.45,rise-4.3,20,0x3e3d40)
      for(const side of [-1,1]){
        box(mouth,0,side*9.38,.45,4,1.25,0x454448)
        box(mouth,0,side*4.02,.45,4,.65,0x454448)
      }
      for(const v of [-1,1]){
        long(toe,end,-1.6,v*9.8,rise+1.6,.25,0x746e6a)
        long(toe,end,rise-.35,v*9.2,.29,5,0x9c9b96)
      }
    }
    if(!buried){
      for(const side of [-1,1]){
        const v=side*9.95
        long(toe,end,-1.7,v,1.7,.35,0x74777b)
        long(toe,end,0,v,.2,.35,frame)
        long(toe,end,4.7,v,.2,.35,frame)
        for(let x=0;x<Math.abs(end-toe);x+=4)box(toe+s*x,-1.7,v,.27,rise+1.7,.27,frame)
      }
    }
    const overhang=buried?1.6:.4,inner=toe-s*overhang,outer=end+s*overhang
    const peak=terminal?1.42:e.stairsOnly?.94:0
    if(peak){
      for(const z of [north,south]){
        glass.quad([inner,rise+4.3,z],[outer,rise+4.3,z],
          [outer,rise+4.3+peak,mid],[inner,rise+4.3+peak,mid],0x9ccade)
        for(let k=1;k<=4;k++)long(inner,outer,rise+4.25+peak*k/4,z+(mid-z)*k/4,.1,.1,frame)
        for(const x of [toe,end])glass.quad([x,rise+4.3,z],[x,rise+4.3,mid],
          [x,rise+4.3+peak,mid],[x,rise+4.3,z],0x9ccade)
      }
    }else{
      long(inner,outer,rise+4.3,mid,.22,width+2*overhang,0x44484d)
      for(const z of [north,south])long(inner,outer,rise+4.16,z+Math.sign(z)*overhang,.32,.14,frame)
    }
    glass.box(toe,rise,mid,.08,4.3,width,0x9fbdd1)
    if(buried)box(toe,rise,mid,.14,2.8,width,0xb4afa8)
    for(let z=north+1.5;z<south;z+=1.5)box(toe,rise,z,.12,4.3,.09,frame)
    for(const h of [.12,2.45,4.16])box(toe,rise+h,mid,.14,.12,width,frame)
    const finish=buried?0x918e8a:0x9f9e99
    for(let i=1;i<Math.abs(end-top)-2.5;i++){
      const x=top+s*(2.5+i)
      box(x,rise+.002,mid,.018,.006,width,finish)
    }
    for(const l of e.cars)sign('↕  Hissi · Hiss',[l.x-l.sign*1.15,rise+2.57,l.z],2.2,true)
    for(let x=0;x<Math.abs(end-toe);x+=3){
      for(const z of [north,south]){
        if(!e.entries.some(d=>d.side&&Math.abs(d.x-toe-s*x)<1.9))box(toe+s*x,rise,z,.18,4.3,.18,frame)
      }
      const u=toe+s*x
      if(peak)for(const z of [north,south]){
        solid.quad([u,rise+4.2,z],[u,rise+4.35,z],[u,rise+4.35+peak,mid],[u,rise+4.2+peak,mid],frame)
        box(u,rise+4.18,mid,.1,peak,.1,frame)
      }
      box(u,rise+4.1,mid,.16,.2,width,frame)
      for(const z of [mid-2,mid+2])box(toe+s*x,rise+4,z,1.15,.12,.17,0xfffcde)
    }
    for(const z of [north,south]){
      const entry=e.entries.find(d=>d.side&&d.out===Math.sign(z))
      const pieces=entry?[[Math.min(toe,end),entry.x-1.5],[entry.x+1.5,Math.max(toe,end)]]:[[toe,end]]
      for(const [a,b] of pieces){
        glass.box((a+b)/2,rise,z,Math.abs(b-a),4.3,.06,0x9fbdd1)
        if(buried)long(a,b,rise,z,2.8,.14,0xb4afa8)
        else long(a,b,rise+2.45,z,.1,.09,red)
      }
    }
    for(const z of [north,south]){
      long(toe,end,rise+3.1,z,.16,.22,frame)
      long(toe,end,rise+4.16,z,.18,.23,frame)
    }
    const front=e.entries.find(d=>!d.side)
    const panels=front?[[north,front.z-1.5],[front.z+1.5,south]]:[[north,south]]
    for(const [a,b] of panels){
      glass.box(end,rise,(a+b)/2,.08,4.3,b-a,0x9fbdd1)
      if(buried)box(end,rise,(a+b)/2,.14,2.8,b-a,0xb4afa8)
      for(let z=a+1.5;z<b;z+=1.5)box(end,rise,z,.12,4.3,.09,frame)
    }
    for(const door of e.entries){
      const {x,z,side,out}=door
      if(e.streetLift&&side){
        const {x:lx,bottom}=e.streetLift
        box(lx+3.05,rise-.24,north-1.35,3.9,.24,2.7,white)
        box(lx+3.45,bottom-.24,north-3.5,9.1,.24,7,0xb6b8b8)
        sign('B  '+station.fi,[x,bottom+2.55,z-2.6],3.2,false)
      }else if(door.apron){
        const [depth,left,right]=door.apron,middle=(left+right)/2
        const cx=x+(side?middle:out*depth/2),cz=z+(side?out*depth/2:middle)
        const w=side?right-left:depth,d=side?depth:right-left
        box(cx,rise-.35,cz,w,.35,d,0xb6b8b8)
        for(let i=1;i<w;i++)box(cx-w/2+i,rise,cz,.018,.008,d,steel)
        if(!buried)for(const v of [-1,1]){
          box(cx,rise-.85,cz+v*(d/2-.3),w,.5,.5,0x64666a)
          box(cx,-1.7,cz+v*(d/2-.3),.54,rise+.9,.54,0x949799)
        }
      }
      for(const flank of [-1,1]){
        const u=x+(side?flank*1.52:0),v=z+(side?0:flank*1.52)
        box(u,rise,v,.15,3.2,.15,steel)
      }
      box(x,rise+2.52,z,side?3.2:.26,.12,side?.26:3.2,black)
      sign('M  '+station.fi+'   '+door.label,[x,rise+2.86,z],4.6,!side)
      if(door.bus)sign(door.label+'   Bussit · Bussar   '+door.bus,
        [x-(side?0:out*.24),rise+3.46,z-(side?out*.24:0)],5.4,!side)
    }
    sign(e.entries.map(d=>d.label).join('  ')+'   ↑   Ulos · Ut',[toe-s*1.5,2.8,0],4.3,true)
    if(e.stairs){
      const {from,to,count,z,bottom}=e.stairs,step=(to-from)/count
      for(let i=0;i<count;i++){
        const y=bottom+(rise-bottom)*(i+1)/count
        box(from+(i+.5)*step,y-.28,z,step,.28,2.1,0x9d9990)
      }
      for(const v of [-1,1]){
        const edge=z+v*1.05
        solid.quad([from,bottom,edge],[from,bottom+1,edge],[to,rise+1,edge],[to,rise,edge],steel)
      }
      long(to,end,rise-.24,z,.24,2.1,white)
    }
    for(const l of e.cars){
      const {sign:s,bottom}=l
      const car=new Group(),deck=new Batch(world)
      deck.box(l.x,-.14,l.z,2.2,.15,2.1,0x59636a)
      deck.box(l.x,2.3,l.z,2.2,.12,2.1,white)
      free.push(deck.finish(car));group.add(car)
      for(const side of [-1,1]){
        glass.box(l.x,bottom,l.z+side*1.05,2.2,rise-bottom+2.5,.08,0x9fcddd)
        for(const v of [-1,1])box(l.x+v*1.1,bottom,l.z+side*1.05,.11,rise-bottom+2.5,.11,steel)
      }
      glass.box(l.x+s*1.1,bottom,l.z,.08,rise-bottom+2.5,2.1,0x99aebe)
      sign('↕  Hissi · Hiss',[l.x-s*1.15,bottom+2.57,l.z],2.2,true)
      const leaves=[rise,bottom].map(y=>[-1,1].map(side=>{
        const leaf=new Group(),panel=new Batch(world)
        panel.box(l.x-s*1.1,y,l.z+side*.52,.06,2.3,1.04,steel)
        free.push(panel.finish(leaf));group.add(leaf)
        const [a,,b]=world([l.x,0,l.z]),[c,,d]=world([l.x,0,l.z+side])
        return (open:number)=>leaf.position.set((c-a)*open,0,(d-b)*open)
      }))
      cars.push(()=>{
        const state=l.car.state()
        car.position.y=state.y
        leaves.forEach((pair,i)=>pair.forEach(move=>move(state.doors[i])))
      })
    }
  }
  free.push(solid.finish(group),glass.finish(group,.29))
  return {group,update(){for(const draw of cars)draw()},dispose(){
    for(const release of free)release()
    for(const map of labels.values())map.dispose()
  }}
}
