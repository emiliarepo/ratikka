import type {HallFloor} from '../west/contact.js'
import {CanvasTexture,Group,Mesh,MeshBasicMaterial,PlaneGeometry,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,type Point} from '../stations/frame.js'
import {hallStrip,liftPair} from '../stations/wayfinding.js'
import {angle,banks,hall,lifts,platform,street,turn,world,type Plan} from './access.js'

const stripes=[0x05678c,0x243b76,0x058990,0x09739e,0x324d88,0x52a99d,0x0e4980]
const roof=3.8
export function createNiittykumpuAccess(quality:'light'|'high',live=false){
  const floors:HallFloor[]=[]
  const group=new Group(),batch=new Batch(p=>p)
  group.position.set(...world([0,0],0))
  group.rotation.y=-angle
  const signs:(()=>void)[]=[]
  function sign(at:Point,yaw:number,width:number,letter?:string){
    if(typeof document==='undefined')return
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=128
    const paint=canvas.getContext('2d')!
    if(letter!=='lift')hallStrip(paint,0,128,'Niittykumpu','Ängskulla',letter,{lift:true})
    else liftPair(paint,128,'Niittykumpu','Ängskulla')
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const mesh=new Mesh(new PlaneGeometry(width,width/8),new MeshBasicMaterial({map,fog:false}))
    mesh.position.set(...at)
    mesh.rotation.y=yaw
    group.add(mesh)
    signs.push(()=>{mesh.geometry.dispose();mesh.material.dispose();map.dispose()})
  }
  function wall(a:Point,b:Point,h:number,color:number){
    batch.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],color,[.69,.69,1,1])
  }
  function room(y:number,plan:Plan[],open:number[],blue:number[]=[]){
    floors.push({y,plan,open})
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      batch.quad(at(a),at(b),at(c),at(c),y===street?0x736f6a:0xd9d3c9)
      batch.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),0xf4f3ef)
    }
    for(let i=0;i<plan.length;i++){
      if(open.includes(i))continue
      const a=at(i),b=at((i+1)%plan.length)
      if(!blue.includes(i)){wall(a,b,roof,0xb7bdbe);continue}
      const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.17)
      const along=(j:number):Point=>[a[0]+(b[0]-a[0])*j/count,y+.18,a[2]+(b[2]-a[2])*j/count]
      wall(a,b,.18,0x7d848a)
      for(let j=0;j<count;j++)wall(along(j),along(j+1),roof-.18,stripes[j%stripes.length])
    }
  }
  const [first,long]=banks
  // The island owns the platform floor. Keep the two equipment openings clear.
  room(turn,[first.at(first.run,-2.8),first.at(first.run,2.8),[-33,58],
    long.at(0,2.8),long.at(0,-2.8),[-43,56],[-38,63],[-25,71]],[0,3],[5,6])
  room(hall,[[0,-4.4],[0,1.2],[7.2,1.2],[7.2,6.35],[13.9,6.35],
    [14.55,5.93],[19.25,9.22],[17,13],[1,15],[-7,21],long.at(long.run,2.8),
    long.at(long.run,-2.8),[-16,17],[-12,10],[-8,6],[-8,-4.4]],[0,2,5,10],[7,8,11,12,13,14])
  room(street,[[15.54,-4.4],[17.6,-4.4],[17.6,-8],[24.4,-8],[24.4,40],
    [17.6,40],[17.6,6.35],[9.55,6.35],[9.55,1.2],[15.54,1.2]],[2,4,7,9],[1,6])
  for(const [z,end,y,letter,side] of [[-8,-11.56,4.19306,'A',-1],[40,43.38,4.31,'C',1]] as const){
    const a:Point=[17.6,street,z],b:Point=[24.4,street,z],d:Point=[17.6,y,end],e:Point=[24.4,y,end]
    batch.quad(a,b,e,d,0x777878)
    batch.box(21,y-.07,end+side*.175,4.3,.092,.35,0x8c9495)
    const up=([x,h,v]:Point):Point=>[x,h+roof,v]
    batch.quad(up(a),up(b),up(e),up(d),0xcecdca)
    wall(a,d,roof,0x404c57)
    wall(b,e,roof,0x404c57)
    batch.box(21,y+2.55,end,6.8,roof-2.55,.14,0x293740)
    // Line the inside of the packed facade, including the angled corner beside C.
    for(const k of [-1,1]){
      batch.box(21+k*2.22,y-.02,end,.14,2.57,.28,0x74818b)
      batch.box(21+k*2.79,y-.06,end-side*.10,1.22,2.62,.05,0x354752)
      for(const h of [.22,1.08,1.18])batch.box(21+k*2.84,y+h,end-side*.15,1.1,.035,.04,0xb7bdba)
    }
    sign([21,y+3.12,end+side*.16],side>0?0:Math.PI,4.28,letter)
    sign([21,y+3,end-side*.09],side>0?Math.PI:0,6.4,letter)
  }
  // Recessed circular fittings in the transfer hall and intermediate passage.
  function light(x:number,y:number,z:number){
    const point=(i:number,r:number,h:number):Point=>[x+r*Math.cos(i*Math.PI/12),y+roof-h,z+r*Math.sin(i*Math.PI/12)]
    for(let i=0;i<24;i++){
      batch.quad(point(i,.81,.02),point(i+1,.81,.02),point(i+1,.71,.09),point(i,.71,.09),0xc7c8c6)
      const centre=point(i,0,.09)
      batch.quad(centre,point(i,.71,.09),point(i+1,.71,.09),centre,0xfffefa)
    }
  }
  for(const [x,z] of [[-4,-1],[-4,4],[-4,9],[-8,14],[-11,18],[1,10],[6,10],[11,10],[3,4]])light(x,hall,z)
  for(const [x,z] of [[-27,67],[-32,63],[-36,60],[-39,55]])light(x,turn,z)
  for(let z=-6;z<40;z+=3){
    for(const x of [19.3,22.7])batch.box(x,street+roof-.06,z,.75,.05,.75,0xfffdf3)
    batch.box(21,street+roof-.02,z+1.5,6.78,.015,.04,0x545353)
  }
  // Recessed shop windows along the mall spine, with paired metal mullions.
  for(const x of [17.6,24.4]){
    const side=x<21?1:-1
    for(let i=0;i<10;i++){
      const z=8.2+i*3.2
      batch.box(x+side*.06,street+.16,z,.1,2.65,3.13,i%3?0x435762:0x566774)
      batch.box(x+side*.15,street+.03,z-1.54,.16,3.04,.075,0xa7acaa)
      batch.box(x+side*.15,street+2.86,z,.16,.22,3.18,0x29373d)
      batch.box(x+side*.16,street+.31,z,.11,.08,3.13,0xb7bdba)
      for(const h of [1.01,1.12])batch.box(x+side*.126,street+h,z,.015,.035,3.08,0xd7d8d1)
    }
  }
  for(const z of [-5,1,7]){
    for(const x of [18.5,23.5]){
      if(x<21&&z===1)continue
      batch.box(x,street,z,.37,roof,.37,0xf5f2e9)
      batch.box(x,street+.01,z,.41,.19,.41,0x7d848a)
    }
  }
  // The island shell supplies the floor and meadow panels behind the screen.
  const screen=new Group(),posts=new Batch(p=>p)
  const [u,v]=first.at(-1.35)
  screen.position.set(u,platform,v)
  screen.rotation.y=first.yaw
  for(const side of [-1,1]){
    posts.box(.78,0,side*2.86,1.14,6.1,.12,0xd7cbbd)
    posts.box(0,0,side*2.88,.5,6.1,.34,0xd7cbbd)
    posts.box(-.28,0,side*2.69,.13,2.7,.14,0x3e474f)
  }
  posts.box(0,2.7,0,.4,.8,5.55,0x383c46)
  for(const z of [-2.7,-1.35,0,1.35,2.7])posts.box(0,3.5,z,.12,2.6,.06,0x3e474f)
  posts.box(1.35,roof,0,.1,6.1-roof,5.6,0xb7bdbe)
  posts.box(.8,6.1,0,1.1,.18,5.72,0xd7cbbd)
  posts.box(0,6.1,0,.5,.18,6.1,0xd7cbbd)
  const [sx,sz]=first.at(-1.58)
  sign([sx,platform+3.1,sz],first.yaw-Math.PI/2,5.5)
  group.add(screen)
  const releaseScreen=posts.finish(screen)
  // Green entrance posts, validation terminals and the illuminated header.
  for(const x of [-7.3,-.6]){
    batch.box(x,hall,6,.45,roof,.45,0x6da568)
    batch.box(x,hall,7,.28,1.1,.28,0x54585a)
    batch.box(x,hall+1.1,7,.36,.25,.36,0x272d32)
    batch.box(x,hall+1.15,7.19,.25,.14,.025,0x9be5de)
  }
  batch.box(-3.95,hall+2.7,6,6.65,.85,.16,0x394251)
  for(const side of [-1,1])sign([-3.95,hall+3.12,6+side*.1],side>0?0:Math.PI,6.58)
  const belts=banks.map(({run,low,high,at,yaw})=>{
    const rise=high-low
    const bank=createEscalator({run,rise,width:5.4,lanes:3,quality})
    const [x,z]=at(0,-.9)
    bank.group.position.set(x,low,z)
    bank.group.rotation.y=yaw
    group.add(bank.group)
    const count=Math.ceil(run/1.1)
    for(let j=0;j<count;j++){
      function section(i:number,side:number,h=0):Point{
        const d=run*i/count,[u,v]=at(d,side*2.8)
        return [u,low+escalatorHeight(d,run,rise)+h,v]
      }
      for(const side of [-1,1]){
        wall(section(j,side),section(j+1,side),roof-.15,j%2?0xa4a8aa:0x9fa4a8)
        wall(section(j,side,roof-.15),section(j+1,side,roof-.15),.15,0xffffef)
      }
      for(const h of [-.22,roof])batch.quad(section(j,-1,h),section(j,1,h),section(j+1,1,h),
        section(j+1,-1,h),h<0?0x303135:0x656467)
    }
    return bank
  })
  const cars=lifts.map((pair,i)=>pair.map(([x,z])=>{
    const shaft=new Group(),frame=new Batch(p=>p)
    const low=i?hall:platform,high=i?street:hall
    shaft.position.set(x,0,z)
    shaft.rotation.y=i?0:.96
    group.add(shaft)
    for(const side of [-1,1]){
      frame.box(0,low,side*1.14,2.32,high-low+roof,.06,0x344452)
      if(!i&&side===1){
        frame.box(1.15,low,0,.06,high-low+roof,2.24,0x65727a)
        continue
      }
      const bottom=side<0?low+roof:low,ceiling=i&&side<0?high+roof:high
      frame.box(side*1.15,bottom,0,.08,ceiling-bottom,2.24,0x46525b)
    }
    for(const y of [low,high]){
      const side=i&&y===high?1:-1
      for(const k of [-1,1])frame.box(side*1.15,y,k*.97,.16,2.5,.32,0x828b8e)
      frame.box(side*1.15,y+2.5,0,.16,roof-2.5,2.28,0x22364a)
      const yaw=shaft.rotation.y
      sign([x+side*1.25*Math.cos(yaw),y+2.78,z-side*1.25*Math.sin(yaw)],yaw+side*Math.PI/2,2.24,'lift')
    }
    // Bridge the small offsets between mapped car centres and straight lobby edges.
    for(const y of [low,high]){
      const side=i&&y===high?1:-1
      frame.box(side*1.21,y-.08,0,.32,.073,1.9,0x808689)
    }
    const disposeFrame=frame.finish(shaft)
    if(live)return {dispose:disposeFrame}
    const car=new Group(),cab=new Batch(p=>p)
    shaft.add(car)
    for(const side of [-1,1])cab.box(0,0,side*1.07,2.3,2.36,.05,0xb6bfc2)
    cab.box(0,-.09,0,2.3,.09,2.12,0x9fa7a9)
    cab.box(0,2.36,0,2.3,.09,2.12,0xfffdf4)
    car.position.y=low
    const disposeCab=cab.finish(car)
    return {dispose(){disposeCab();disposeFrame()},move(y:number){car.position.y=Math.max(low,Math.min(high,y))}}
  }))
  const release=batch.finish(group)
  return {group,floors,moveLift(bank:0|1,index:0|1,y:number){cars[bank][index].move?.(y)},
    update(seconds:number){for(const b of belts)b.update(seconds)},
    dispose(){group.removeFromParent();release();releaseScreen();for(const releaseSign of signs)releaseSign();for(const b of belts)b.dispose();for(const car of cars.flat())car.dispose()}}
}
