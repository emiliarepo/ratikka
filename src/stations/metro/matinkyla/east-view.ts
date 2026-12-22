import {CanvasTexture,Color,Group,Mesh,MeshBasicMaterial,PlaneGeometry,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {stoneEdge} from './stone.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import type {HallFloor} from '../west/contact.js'
import type {eastBanks,eastCars,eastDoors,underpass} from './east.js'

export function* eastView(quality:'light'|'high',floors:HallFloor[],banks:typeof eastBanks,cars:typeof eastCars,doors:typeof eastDoors,path:typeof underpass){
  const group=new Group(),batch=new Batch(p=>p),release:(()=>void)[]=[]
  const roof=3.65,steel=0x32383e,stone=0xc4bdb2
  const [{y:platform},{y:turn},{y:hall},{y:bridge}]=floors
  function wall(a:Point,b:Point,h:number,tint:number){
    batch.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],tint,[.68,.68,1,1])
  }
  // The terminal widens towards the bus bays. Fit the stone joints and
  // recessed lights to the two diverging edges of the C passage.
  const terminal=floors[2].plan
  function passage(t:number,side:number,h:number):Point{
    const [x,z]=terminal[14],[a,b]=terminal[15],[u,v]=terminal[21],[c,d]=terminal[20]
    const left=x+t*(a-x),near=z+t*(b-z)
    return [left+(u+t*(c-u)-left)*side,hall+h,near+(v+t*(d-v)-near)*side]
  }
  for(let i=1;i<16;i++){
    yield
    const t=i/16
    batch.quad(passage(t,0,.009),passage(t,1,.009),passage(t+.001,1,.009),passage(t+.001,0,.009),0x908b82)
    for(const side of [.006,.994]){
      yield
      wall(passage(t,side,0),passage(t+.002,side,0),roof,0x878888)
      wall(passage(t-1/16,side,0),passage(t,side,0),.18,steel)
    }
    if(i%2===0)for(const [h,inset,tint] of [[roof-.06,.12,steel],[roof-.09,.17,0xfff7dc]]){
      batch.quad(passage(t,inset,h),passage(t,1-inset,h),passage(t+.009,1-inset,h),
        passage(t+.009,inset,h),tint)
    }
  }
  for(const {y,plan,open} of floors){
    yield
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      yield
      batch.quad(at(a),at(b),at(c),at(c),y===hall?0xb7afa4:0xdedbd2)
      batch.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),0xebeae6)
    }
    for(let i=0;i<plan.length;i++){
      yield
      if(open.includes(i))continue
      stoneEdge(batch,plan,i,y,roof,stone)
    }
    // Meet the island's end wall at both corners.
    if(y===platform)for(const [u,v] of [plan[0],plan[6]])batch.box(u,y,v,.06,roof,.06,steel)
  }
  function sign(x:number,y:number,z:number,yaw:number,fi:string,sv:string,width=3.6){
    if(typeof document==='undefined')return
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=144
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#192530';ctx.fillRect(0,0,1024,144)
    ctx.fillStyle='#e14228';ctx.fillRect(0,0,1024,12)
    ctx.fillStyle='white';ctx.textAlign='center'
    ctx.font='bold 62px sans-serif';ctx.fillText(fi,512,73,992)
    ctx.font='48px sans-serif';ctx.fillText(sv,512,128,992)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const mesh=new Mesh(new PlaneGeometry(width,width*144/1024),new MeshBasicMaterial({map,fog:false}))
    mesh.position.set(x,y+2.86,z);mesh.rotation.y=yaw
    group.add(mesh)
    release.push(()=>{mesh.geometry.dispose();mesh.material.dispose();map.dispose()})
  }
  const east=Math.PI/2,west=-east
  sign(2.98,platform-.11,1.1,west,'↑ A B C   Iso Omena · Bussiterminaali','↑ A B C   Iso Omena · Bussterminal',6)
  sign(3.1,platform,1.1,east,'Matinkylä','Mattby',6)
  sign(53.2,turn,-3,0,'↑ Lippuhalli','↑ Biljetthall')
  sign(48.4,hall,-43,0,'← A   Suomenlahdentie','← A   Finnviksvägen')
  sign(47,hall,-61,0,'← C   Bussiterminaali     B →','← C   Bussterminal     B →',5)
  sign(51.5,hall,-66.5,west,'B   Piispansilta','B   Biskopsbron')
  function lights(x:number,y:number,z:number,width:number,across=false){
    batch.box(x,y+roof-.09,z,across ? .22:width,.08,across?width:.22,steel)
    for(const k of [-.32,0,.32])for(const offset of [-.1,.1]){
      const d=width*k+offset
      batch.box(x+(across?0:d),y+roof-.11,z+(across?d:0),.13,.025,.13,0xfffaeb)
    }
  }
  for(let u=6;u<45;u+=4)lights(u,platform,-2.45,3.8,true)
  for(let u=4;u<45;u+=1.3){
    yield
    batch.box(u,platform+.005,-2.45,.013,.005,4.58,0xb7b4ae)
    batch.box(u,platform+.04,-4.73,.018,3.55,.026,0x918d86)
    if(u>9.6)batch.box(u,platform+.04,-.17,.018,3.55,.026,0x918d86)
  }
  for(const z of [-4.68,-.22])batch.box(27.5,platform,z,35.6,.14,.08,steel)
  for(const z of [-4.45,-.48])batch.box(25,platform+.012,z,39,.01,.085,0x817e78)
  lights(53.2,turn,1,5)
  for(let v=-4;v> -36;v-=4)lights(49.1,hall,v,2.4)
  for(let v=-39;v> -64;v-=4)lights(v> -46?49:47,hall,v,5)
  for(let v=-10;v> -39;v-=5)lights(39.3,hall,v,5)
  lights(62.8,bridge,-71,2.6)
  // The dark glazed station surround faces the shared mall lobby.
  for(const u of [48.04,55.8]){
    yield
    batch.box(u,hall,-36.6,.22,roof,.32,steel)
    batch.box(u,hall+.93,-36.6,.26,.055,.36,0xe85a33)
  }
  batch.box(51.92,hall+2.52,-36.6,8,.95,.25,steel)
  batch.box(51.92,hall+3.45,-36.6,8,.13,.28,0xee4b2b)
  sign(51.92,hall,-36.76,Math.PI,'M   Matinkylä','M   Mattby',6.5)
  sign(51.92,hall,-36.44,0,'← A    ↑ B C   Bussit','← A    ↑ B C   Bussar',6.5)
  // The two shopfronts follow the oblique walls into the terminal.
  for(let i=0;i<12;i++){
    yield
    const edge=(t:number,side:number,h:number,inset=0):Point=>
      [45-2*t+side*7+(side?-1:1)*(.055+inset),hall+h,-46-17.5*t]
    for(const side of [0,1]){
      yield
      const l=i/12,r=(i+1)/12
      wall(edge(l,side,0),edge(r,side,0),2.76,steel)
      wall(edge(l+.002,side,.16,.02),edge(r-.002,side,.16,.02),2.48,side?0x96765e:0x516979)
      wall(edge(l,side,2.72,.05),edge(r,side,2.72,.05),.37,side?0x393e43:0xa37143)
      wall(edge(l,side,2.58,.04),edge(r,side,2.58,.04),.055,0xffecc0)
      wall(edge(l,side,.96,.04),edge(r,side,.96,.04),.04,0xdacbaf)
      if(i%4===2)for(const d of [-.08,.08]){
        const [u,y,v]=edge((i+.5)/12,side,.84,.075)
        batch.box(u,y,v+d,.05,.51,.04,0xd9d8d0)
      }
    }
    const t=i/12
    batch.quad(edge(t,0,.009),edge(t,1,.009),edge(t+.001,1,.009),edge(t+.001,0,.009),0x837f78)
  }
  for(let v=-10;v> -35;v-=1.5){
    yield
    batch.box(39.3,hall+.005,v,5.35,.006,.014,0x89857e)
    for(const u of [36.68,41.92]){
      yield
      batch.box(u,hall,v,.07,roof,.062,steel)
      batch.box(u,hall+.12,v,.04,2.51,1.44,0x607a85)
      batch.box(u,hall+2.65,v,.08,.43,1.5,steel)
    }
  }
  for(let u=-43;u<42;u+=1.5)batch.box(u,hall+.005,-66.25,.018,.006,5.42,0x87837d)
  for(const v of [-68.5,-64])batch.box(-1.5,hall+.009,v,85,.006,.12,0xe1c477)
  // The ten terminal bays face the shops across the concourse.
  for(let i=0;i<10;i++){
    yield
    const u=37.25-8.5*i
    for(const offset of [-2,2])lights(u+offset,hall,-66.25,5.25,true)
    for(const side of [-1,1]){
      yield
      const z=-66.25+side*2.7
      batch.box(u,hall,z,8.48,2.7,.06,side>0?0x587488:0x806950)
      for(let j=-3;j<=3;j++)batch.box(u+j*1.38,hall,z-side*.06,.07,2.76,.08,steel)
      for(const k of [-1,1]){
        batch.box(u+k*.66,hall+.15,z-side*.08,1.25,2.31,.04,side>0?0x365568:0xa5805c)
        batch.box(u+k*.66,hall+1.08,z-side*.12,1.28,.065,.04,side>0?0xe1b94c:0xe9ddd2)
        batch.box(u+k*.13,hall+.89,z-side*.16,.04,.48,.06,0xced3d5)
      }
      batch.box(u,hall+2.7,z,8.5,.9,.13,side>0?0xb3804d:steel)
      batch.box(u,hall+2.65,z-side*.08,6,.04,.025,0xffe6b1)
    }
    sign(u,hall,-63.7,Math.PI,'Laituri '+(i+1),'Plattform '+(i+1),2.6)
  }
  sign(41,hall,-66.25,east,'↑ Laiturit 1–10','↑ Plattformar 1–10')
  sign(40.9,hall,-66.25,west,'↑ Metro · Piispansilta','↑ Metro · Biskopsbron')
  for(let i=1;i<path.length;i++){
    yield
    const a=path[i-1],b=path[i]
    const at=(p:typeof a,k:number,h=0):Point=>[p.u+k*p.half,p.y+h,p.v]
    batch.quad(at(a,-1),at(a,1),at(b,1),at(b,-1),0xb9b5ad)
    if(i===path.length-1){
      batch.box(a.u,a.y+3.32,a.v,5.14,2.43,.26,0x99978f)
      batch.box(a.u,a.y+3.28,a.v,5.24,.18,.4,steel)
      sign(a.u,a.y,a.v+.21,0,'M   Matinkylä   A','M   Mattby',4.35)
    }
    if(i<path.length-1)batch.quad(at(a,-1,3.35),at(a,1,3.35),at(b,1,3.35),at(b,-1,3.35),0x6a6b69)
    for(const k of [-1,1]){
      yield
      wall(at(a,k),at(b,k),i===path.length-1?1:3.35,0x486573)
      if(i===path.length-1){
        // Retaining walls step down with the bank outside the deck.
        batch.quad(at(a,k,1),at(b,k,1),at(b,k,1.15),at(a,k,3.6),0xaaa79f,[.7,.7,1,1])
        continue
      }
      const count=Math.ceil((b.v-a.v)/2)
      for(let j=0;j<count;j++){
        const t=(j+.5)/count
        const x=a.u+(b.u-a.u)*t+k*(a.half+(b.half-a.half)*t-.1)
        const y=a.y+(b.y-a.y)*t,z=a.v+(b.v-a.v)*t
        batch.box(x,y,z,.16,3.35,.13,steel)
        if(j%2===0){
          const lamp=(n:number):Point=>[x-k*.19+.28*Math.cos(n*Math.PI/6),y+2.88,z+.28*Math.sin(n*Math.PI/6)]
          for(let n=0;n<12;n++){
            wall(lamp(n),lamp(n+1),.13,0xffdf96)
            batch.quad(lamp(n),lamp(n+1),lamp(n+1),[x-k*.19,y+2.88,z],0xfff7d8)
          }
        }
      }
    }
  }
  for(const {entrance:{y,label},local,half} of doors){
    yield
    const at=(d:number,h:number,out=0):Point=>{
      const [x,z]=local(d,out)
      return [x,y+h,z]
    }
    // The packed exterior also renders from inside. Line the inner face
    // without extending the opening or covering the outside cladding.
    const limits=label==='B'?[2.15,7.6]:[2.35,2.35]
    for(const side of [-1,1]){
      yield
      const limit=limits[side<0?0:1]
      const [x,z]=local(side*half)
      const [u,v]=label==='A'?terminal[side<0?4:9]:local(side*limit)
      const count=Math.ceil(Math.hypot(u-x,v-z)/1.2)
      const pane=(i:number,h:number,depth:number):Point=>label==='A'?
        [x+(u-x)*i/count,y+h,z+(v-z)*i/count+depth-.06]:at(side*(half+(limit-half)*i/count),h,depth)
      for(let j=0;j<count;j++){
        wall(pane(j,0,-.045),pane(j+1,0,-.045),roof,steel)
        wall(pane(j+.03,.17,-.06),pane(j+.97,.17,-.06),2.29,0x526c77)
        wall(pane(j,1,-.07),pane(j+1,1,-.07),.054,0xf2dda4)
      }
      wall(at(side*(half-.12),0),at(side*half,0),2.65,steel)
      wall(at(side*(half-.12),0),at(side*(half-.12),0,.32),2.65,steel)
    }
    wall(at(-half,2.55,-.05),at(half,2.55,-.05),roof-2.55,steel)
    batch.quad(at(-half,.015,-.18),at(half,.015,-.18),at(half,.015,.25),at(-half,.015,.25),0x787777)
    batch.quad(at(-half,2.55,-.06),at(half,2.55,-.06),at(half,2.55,.34),at(-half,2.55,.34),steel)
    wall(at(-half,2.56,.33),at(half,2.56,.33),.62,0xd93e23)
    const [x,z]=local(0,.35),[a,b]=local(1,.35)
    const [u,v]=local(0,-.4)
    const [fi,sv]=label==='A'?['Suomenlahdentie','Finnviksvägen']:
      label==='B'?['Piispansilta','Biskopsbron']:['Bussiterminaali','Bussterminal']
    sign(u,y,v,Math.atan2(z-b,a-x),label+'   '+fi,label+'   '+sv,half*1.95)
    sign(x,y,z,Math.atan2(b-z,x-a),'M   Matinkylä   '+label,'M   Mattby',half*1.95)
  }
  for(const {u,v,low,high} of cars){
    yield
    for(const side of [-1,1]){
      yield
      const z=v+side*1.15
      wall([u-1.15,low,z],[u+1.15,low,z],high-low+roof,steel)
      const x=u+side*1.15,y=side<0?low:high
      wall([x,y+2.4,v-1.15],[x,y+2.4,v+1.15],roof-2.4,steel)
      if(side>0)wall([x,low,v-1.15],[x,low,v+1.15],high-low,steel)
      else wall([x,low+roof,v-1.15],[x,low+roof,v+1.15],high-low,steel)
      sign(x+side*.06,y,v,side*east,'Hissi','Hiss',2)
    }
  }
  const belts=banks.map(({u,v,north,run,low,high,lanes},index)=>{
    const rise=high-low,half=lanes*.9+.1,offset=lanes===3?-.9:0
    const belt=createEscalator({run,rise,width:lanes*1.8,lanes,quality})
    belt.group.position.set(north?u+offset:u,low,north?v:v+offset)
    if(north)belt.group.rotation.y=east
    group.add(belt.group)
    const count=Math.ceil(run/.65)
    function at(i:number,side:number,h=0):Point{
      const d=run*i/count,y=low+escalatorHeight(d,run,rise)+h
      return north?[u+side*half,y,v-d]:[u+d,y,v+side*half]
    }
    for(let i=0;i<count;i++){
      const colour=index===0?new Color(0xffdf78).lerp(new Color(0x9fe5ca),i/count).getHex():stone
      for(const side of [-1,1])wall(at(i,side,-.2),at(i+1,side,-.2),roof+.2,colour)
      for(const h of [-.2,roof])batch.quad(at(i,-1,h),at(i,1,h),at(i+1,1,h),at(i+1,-1,h),
        h<0?steel:index===0?0x686f69:0xe6e5e2)
    }
    return belt
  })
  // One spine joins A, B, C, the banks and both lift stops.
  const ribs=guideRibs([-.09,0,.09],.038,0x55585a)
  const guide=(y:number,...line:[number,number][])=>floorGuide(batch,line.map(([u,v])=>[u,y,v]),ribs,.013)
  const [A,B,C]=doors.map(d=>d.local(0,-.6))
  guide(turn,[51.5,3],[53.2,3],[53.2,-2.4])
  guide(hall,[53.2,-27.6],[53.2,-36.6],[48.4,-46],[46.6,-66.25],C)
  guide(hall,[49.1,-2.45],[49.1,-36],[50.7,-41.5])
  guide(hall,A,[39.3,-9.5],[39.3,-37.8],[49.6,-43.65])
  guide(hall,[46.6,-66.25],[50.6,-66.5])
  guide(hall,[55.1,-71.3],[48,-71.3],[46.6,-66.25])
  guide(bridge,[63.1,-66.5],B)
  guide(bridge,[59.9,-71.3],B)
  floorGuide(batch,path.map(p=>[p.u,p.y,p.v]),ribs,.013)
  release.push(yield* batch.finishing(group))
  return {group,update(seconds:number){for(const b of belts)b.update(seconds)},
    dispose(){group.removeFromParent();for(const b of belts)b.dispose();for(const fn of release)fn()}}
}
