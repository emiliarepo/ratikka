import {Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,stationFrame,type Obstacle,type Point,type Station} from '../stations/frame.js'
import {finishes,signs} from '../stations/finishes.js'
import {KEILA_A,KEILA_B,radians} from './geometry.js'

export function createKeilaniemiPlatform(station:Station,line:readonly Station[],quality:'light'|'high',
    maps:ReturnType<typeof finishes>,obstacles:Obstacle[]){
  const group=new Group(),frame=stationFrame(station),{length,world,half}=frame
  group.name=station.fi
  const high=quality==='high'
  const atlas=signs(station,line)
  const walls=new Batch(world),liftGlass=new Batch(world),floors=new Batch(world,maps.floor),tactile=new Batch(world,maps.tactile),
    labels=new Batch(world,atlas.map)
  const black=0x1d2126,steel=0x9ca8af,aluminium=0xefefeb,lining=0x2d4556
  const orange=0xd91f20
  function sign(a:Point,b:Point,h:number,row:number){
    labels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,
      [1.01,1.14,1.21,1.13],1,.97/atlas.rows,(row+.015)/atlas.rows)
  }
  function block(x:number,z:number,radius:number){
    const [a,,c]=world([x,0,z]);obstacles.push({stationId:station.id,x:a,z:c,radius})
  }
  function panel(a:number,b:number,z0:(x:number)=>number,z1:(x:number)=>number,
                 h0:number,h1:number,color:number,light=[1,1,1,1]){
    walls.quad([a,h0,z0(a)],[b,h0,z0(b)],[b,h1,z1(b)],[a,h1,z1(a)],color,light)
  }
  const cap=6.75,ridge=8.15,slot=3.76
  const n=Math.ceil(length/(high?2.16:3.18))
  for(let i=0;i<n;i++){
    const a=length*i/n,b=length*(i+1)/n,x=(a+b)/2,g=.86+.13*Math.cos(x*1.12)
    panel(a,b,()=>-slot,()=>slot,ridge,ridge,black,[.79,.94,.87,.72])
    // White carved side bands belong to the assembly, not sloped glass.
    for(const d of [-1,1]){
      const f=(s:number,u:number)=>d*(half(s)+u)
      const off=(u:number)=>(s:number)=>f(s,u)
      panel(a,b,()=>d*slot,()=>d*slot,ridge,ridge-.65,0x2a2d32,[.67,.88,1.08,.88])
      panel(a,b,()=>d*slot,off(3.69),ridge-.65,cap,aluminium,[g,1.05,1.21,1.08])
      panel(a,b,off(3.69),off(4.7),cap,cap,0xd1d2cd,[1.15,1.21,.92,.9])
      panel(a,b,off(4.7),off(4.7),-1.10,2.25,0x15191e,[.36,.41,.83,.68])
      panel(a,b,off(4.7),off(4.7),2.25,2.57,0xf5f8ff)
      panel(a,b,off(4.7),off(4.7),2.57,2.89,orange)
      panel(a,b,off(4.7),off(4.7),2.89,cap,aluminium,[1.22,1.28,.69,.65])
      panel(a,b,off(4.65),off(4.65),2.89,2.955,black)
      if(high){
        panel(b-.014,b,off(3.72),off(4.69),cap-.01,cap-.01,0x4c5d64)
        panel(b-.012,b,off(4.694),off(4.694),2.96,cap,0xbec5cd)
      }
      const inner=(s:number)=>d*(half(s)-.72)
      const lip=(s:number)=>d*(half(s)-.07)
      floors.quad([a,0,0],[b,0,0],[b,0,inner(b)],[a,0,inner(a)],0x4c5158,
        [.86,g,1.56,1.49],(b-a)/3.2,half(a)/3.2,a/3.2)
      floors.quad([a,.001,inner(a)],[b,.001,inner(b)],[b,.001,lip(b)],[a,.001,lip(a)],0xa7a8a4,
        [1.16,1.19,.99,.97],(b-a)/3.2,.23,a/3.2)
      const dots=(s:number)=>d*(half(s)-.46)
      tactile.quad([a,.003,inner(a)],[b,.003,inner(b)],[b,.003,dots(b)],[a,.003,dots(a)],0xd6c6a9,
        [1,1,1,1],(b-a)/.45,1,a/.45)
      panel(a,b,lip,off(0),0,-1.10,0x333e43,[1.15,1.18,.71,.67])
      for(const inset of [1.32,2.81]){
        const v=off(-inset)
        panel(a,b,v,off(.038-inset),.004,.004,0xaaaeb1)
      }
    }
  }

  for(const d of [-1,1]){
    const p=(u:number):Point=>[u,2.25,d*(half(u)+4.69)]
    for(let x=6;x<length-3;x+=13)
      sign(p(x+d*3.1),p(x-d*3.1),.64,atlas.ribbon(d,x,0))
  }

  for(const a of [0,length]){
    const facing=a===0?1:-1,e=a+facing*.022
    const width=half(a)
    for(const side of [-1,1]){
      const ext=side*(width+4.7)
      const lip=side*width
      walls.quad([e,cap,ext],[e,cap,0],[e,4.13,0],[e,4.13,ext],lining)
      walls.quad([e,cap,ext],[e,cap,0],[e,ridge,0],[e,ridge,ext],black)
      walls.quad([e,4.13,lip],[e,4.13,0],[e,3.54,0],[e,3.54,lip],black)
    }
  }

  for(let i=0;i<Math.floor(length/1.53);i++){
    const x=(i+.52)*1.53
    if(x<6||x>length-6)continue
    for(const s of [-1,1]){
      const z=s*(1.56+.9*Math.cos(i*1.61+s)),y=ridge-1.16-.62*Math.cos(i*2.39+s)
      const dx=i%3?.86:.023,dz=i%3?.023:.89
      walls.box(x,y,z,dx*2,.056,dz*2,0xdce9ee)
      walls.quad([x-dx,y-.004,z-dz],[x+dx,y-.004,z-dz],
        [x+dx,y-.004,z+dz],[x-dx,y-.004,z+dz],0xe9f9ff,[2,2,2,2])
      if(high)for(const d of [-1,1])walls.box(x+d*dx*.87,y+.056,z+d*dz*.87,.013,ridge-y-.056,.013,steel)
    }
  }
  for(const x of [18.3,36.2,54.1,72.0].filter(x=>x<length-9)){
    const z=0,d=x%2<1?1:-1
    walls.box(x,.018,z,3.62,.122,1.89,0x353942)
    walls.box(x,.14,z,3.61,.062,1.87,steel)
    for(const m of [-1,1]){
      walls.box(x+m*1.22,.19,z,.085,.245,1.38,0x46525b)
      for(let j=-2;j<=2;j++){
        const a=x+j*.69
        walls.box(a,.442,z+m*.44,.65,.063,.46,0x242931)
        walls.box(a,.505,z+m*.17,.65,.405,.055,0x292f39)
        if(high)for(const k of [-1,0,1])walls.box(a,.71+k*.108,z+m*.202,.51,.014,.006,steel)
      }
    }
    for(const a of [x-1.36,x-.71,x,x+.71,x+1.36])block(a,z,.97)
    if(d>0){
      walls.box(x+3.1,.044,1.18,.44,1.14,.42,0x27343b)
      block(x+3.1,1.18,.38)
    }
  }

  // Actual M1/M2 service destinations: western track follows the positive
  // X->Z deck basis toward Aalto; verify against this pack's two berth sides.
  for(const x of [19,71].filter(x=>x<length-7))for(const d of [-1,1]){
    const z=d*(half(x)-1.9)
    walls.box(x,2.88,z,.14,.64,3.87,black)
    for(const q of [-1,1])walls.box(x,3.53,z+q*1.47,.051,ridge-3.63,.051,steel)
    for(const q of [-1,1])sign([x+q*.079,2.94,z+q*1.88],[x+q*.079,2.94,z-q*1.88],.49,
      d>0?atlas.eastbound:atlas.westbound)
  }

  for(const [id,yaw] of [[KEILA_A,radians(22.5)],[KEILA_B,radians(202.5)]] as const){
    const e=station.entrances.find(e=>e.id===id)!
    const [x,y,z]=e.landing
    const portal=new Batch(([along,h,d])=>[
      x+along*Math.sin(yaw)+d*Math.cos(yaw),y+h,z-along*Math.cos(yaw)+d*Math.sin(yaw)])
    const north=id===KEILA_B, label=station.entrances.findIndex(e=>e.id===id)+1
    for(const s of [-1,1]){
      portal.box(-2.01,-.007,s*1.86,3.95,.073,.18,steel)
      portal.box(-2.03,0,s*1.93,4.06,3.34,.145,lining)
      portal.box(-.20,0,s*2.08,.24,3.385,.37,steel)
    }
    portal.box(-2.05,3.37,0,4,.187,4.17,black)
    portal.box(-.22,3.29,0,.2,.125,4.22,0x899597)
    portal.box(-.12,3.19,0,.12,.064,3.53,0xf3f4ea)
    const board=new Batch(([along,h,d])=>[
      x+along*Math.sin(yaw)+d*Math.cos(yaw),y+h,z-along*Math.cos(yaw)+d*Math.sin(yaw)],atlas.map)
    const secondary=station.entrances.findIndex(e=>e.label===(north?'G':'F'))+1
    for(const [i,row] of [label,secondary].entries()){
      const a=i*-1.82-.04
      board.quad([-.044,2.74,a+1.78],[-.044,2.74,a],[-.044,3.158,a],[-.044,3.158,a+1.78],0xffffff,
        [1.08,1.13,1.16,1.02],1,.97/atlas.rows,(row+.015)/atlas.rows)
    }
    // Border supporting the gate, not a row of invisible blockers across it.
    for(const side of [-1,1]){
      const P=[x+side*2.14*Math.cos(yaw),z+side*2.14*Math.sin(yaw)]
      obstacles.push({stationId:station.id,x:P[0],z:P[1],radius:.29})
    }
    const liftX=frame.local(e.landing)[0]+(north?5.7:-5.7)
    if(liftX>3.1&&liftX<length-3.1){
      const zz=north?-1.98:1.98
      walls.box(liftX,.01,zz,1.84,.184,1.83,0x586673)
      walls.box(liftX,2.51,zz,1.84,.55,1.83,0x707d84)
      for(const u of [-.895,.895])for(const v of [-.892,.892])
        walls.box(liftX+u,.17,zz+v,.065,2.44,.065,0x9caab0)
      for(const d of [-1,1]){
        const v=zz+d*.888,u=liftX+d*.89
        liftGlass.quad([liftX-.89,.23,v],[liftX+.89,.23,v],[liftX+.89,2.55,v],[liftX-.89,2.55,v],
          0x9eafb5,[.92,.98,1.24,1.17])
        liftGlass.quad([u,.23,zz-.89],[u,.23,zz+.89],[u,2.55,zz+.89],[u,2.55,zz-.89],
          0x8eabb6,[.9,.95,1.1,1.2])
        walls.box(liftX,1.02,v,.046,.16,.026,steel)
      }
      walls.box(liftX,.14,zz+Math.sign(zz)*.94,.027,2.36,.063,0x465b68)
      for(const q of [-.54,.54])for(const s of [-.53,.53])block(liftX+q,zz+s,.59)
    }
    const free=[portal.finish(group),board.finish(group)]
    group.userData.portals??=[]
    group.userData.portals.push(...free)
  }
  const releases=[floors,tactile,walls,labels,liftGlass].map(b=>b.finish(group))
  const glass=group.children.at(-1)
  if(glass instanceof Mesh&&glass.material instanceof MeshBasicMaterial){
    glass.material.transparent=true;glass.material.depthWrite=false;glass.material.opacity=.67
  }
  return {group,centre:frame.centre,dispose(){
    releases.forEach(done=>done())
    for(const free of group.userData.portals as (()=>void)[])free()
    atlas.map.dispose()
  }}
}
