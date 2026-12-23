import type {HallFloor} from '../west/contact.js'
import {Group,SRGBColorSpace} from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {layDeck} from '../../parts/hall/deck.js'
import {flightModel} from '../../parts/hall/flights.js'
import {hangSign} from '../../parts/hall/sign-plate.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {hallStrip,liftPair,signSymbol} from '../../parts/platforms/wayfinding.js'
import {axis,banks,hall,lifts,passageFixtures,platform,portals,roof,street,turn,type Exit,type Plan} from './access.js'
import {mallDoors} from './doors.js'
import {islandScreen} from './screen.js'
import {liftShafts} from './shafts.js'
import {underpassWalls} from './underpass.js'

const stripes=[0x05678c,0x243b76,0x058990,0x09739e,0x324d88,0x52a99d,0x0e4980]
export function createNiittykumpuAccess(quality:'light'|'high'){
  const floors:HallFloor[]=[]
  const group=new Group(),batch=new Batch(p=>p),glass=new Batch(p=>p)
  axis.place(group)
  const signs:(()=>void)[]=[]
  function sign(at:Point,yaw:number,width:number,letter?:Exit|'B'|'lift'|'←'|'→'|'mall'|'platform'|'closed'){
    if(typeof document==='undefined')return
    const map=drawnPicture(1024,128,paint=>{
      if(letter==='lift')liftPair(paint,128,'Niittykumpu','Ängskulla')
      else if(letter==='closed'){
        paint.fillStyle='#28313a'
        paint.fillRect(0,0,1024,128)
        paint.fillStyle='#fff'
        paint.font='600 64px Arial'
        paint.fillText('B   Suljettu • Stängd • Closed',42,87,940)
      }else if(letter==='←'||letter==='→'||letter==='mall'||letter==='platform'){
        paint.fillStyle='#fffcf4'
        paint.fillRect(0,0,1024,128)
        signSymbol(paint,'M',0,0,128)
        signSymbol(paint,'lift',128,0,128)
        signSymbol(paint,'access',256,0,128)
        paint.fillStyle='#101419'
        paint.font='600 74px Arial'
        paint.fillText(letter==='mall'?'A / C   Niitty':letter==='platform'?'−3   Metro':'Hissi • Hiss',420,91,450)
        signSymbol(paint,letter==='mall'?'→':letter==='platform'?'←':letter,896,0,128)
      }else hallStrip(paint,0,128,'Niittykumpu','Ängskulla',letter,{lift:true})
    })
    map.colorSpace=SRGBColorSpace
    signs.push(hangSign(group,map,at,yaw,width))
  }
  function wall(a:Point,b:Point,h:number,color:number){
    batch.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],color,[.69,.69,1,1])
  }
  function room(y:number,plan:Plan[],open:number[],blue:number[]=[]){
    floors.push({y,plan,open})
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    layDeck(plan,at,roof,batch,y===street?0x736f6a:0xd9d3c9,batch,0xf4f3ef)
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
  // OSM 489603962 and 872951883 meet the cycleway below Merituulentie.
  // Stop before both ramps. Keep the fitted hall datum until a section establishes grades.
  const underpass:Plan[]=[
    [-15.6,16.3],[-23.7,16.55],[-60.56,20.12],[-64.8,18.55],
    [-67,22.7],[-73.3,26.8],[-76.2,22.2],[-70.1,18.2],[-68.7,15.4],
    [-72.1,7.4],[-84.4,-27.9],[-78.7,-29.9],[-66.4,5.5],
    [-63.5,13.8],[-60.56,15.12],[-23.7,11.55],[-12.8,11.4],
  ]
  room(hall,[[0,-4.4],[0,1.2],[7.2,1.2],[7.2,6.35],[13.9,6.35],
    [14.55,5.93],[19.25,9.22],[17,13],[1,15],[-7,21],long.at(long.run,2.8),
    long.at(long.run,-2.8),[-16,17],...underpass,[-12,10],[-8,6],[-8,-4.4]],
    [0,2,5,10],[7,8,11,12,13+underpass.length,14+underpass.length])
  underpassWalls(batch,underpass,(p,yaw)=>sign(p,yaw,3.8,'closed'))
  for(const [x,z,width] of [[-16,14,4.2],[4,4,3.8],[9.8,10,3.8]]){
    batch.box(x,hall+2.7,z,.14,.56,width,0x293740)
    for(const side of [-1,1])batch.box(x,hall+3.26,z+side*width*.38,.04,roof-3.26,.04,0x727d7d)
  }
  sign([-15.91,hall+2.98,14],Math.PI/2,4.1,'closed')
  sign([-16.09,hall+2.98,14],-Math.PI/2,4.1)
  sign([4.09,hall+2.98,4],Math.PI/2,3.72,'platform')
  sign([9.89,hall+2.98,10],Math.PI/2,3.72,'mall')
  for(const {kind,x,z,width,depth} of passageFixtures){
    if(kind==='jamb'){
      batch.box(x,hall,z,width,2.65,depth,0x35615f)
      continue
    }
    for(const side of [-1,1])batch.box(x+side*(width-depth)/2,hall,z,depth,.82,depth,0x98a3a4)
    batch.box(x,hall+.82,z,width,.07,depth,0xc0caca)
  }
  batch.box(-60.56,hall+2.65,17.62,.18,roof-2.65,5,0x30414a)
  for(const side of [-1,1]){
    sign([-60.56+side*.11,hall+3.1,17.62],side*Math.PI/2,4.4,'B')
    for(let i=0;i<15;i++){
      const x=-15-i*3
      const z=14.05+Math.max(0,-23.7-x)*.097+side*1.16
      batch.box(x,hall+roof-.06,z,2.97,.05,.077,0xffffef)
    }
  }
  for(let i=0;i<12;i++){
    const x=-66.2-i*1.19,z=12.8-i*3.4
    for(const side of [-1,1])batch.box(x+side*1.32,hall+roof-.12,z,.36,.12,.36,0x343b3c)
    for(const side of [-1,1])batch.box(x+side*1.32,hall+roof-.13,z,.23,.012,.23,0xffffef)
  }
  room(street,[[15.54,-4.4],[17.6,-4.4],[17.6,-8],[24.4,-8],[24.4,40],
    [17.6,40],[17.6,6.35],[9.55,6.35],[9.55,1.2],[15.54,1.2]],[2,4,7,9],[1,6])
  mallDoors(batch,glass,wall,sign)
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
  batch.box(21,street+2.78,3.78,4.6,.62,.14,0x323d42)
  sign([21,street+3.09,3.70],Math.PI,4.5,'→')
  sign([21,street+3.09,3.86],0,4.5,'←')
  // Recessed shop windows along the mall spine, with paired metal mullions.
  for(const x of [17.6,24.4]){
    const side=x<21?1:-1
    for(let i=0;i<10;i++){
      const z=8.2+i*3.2
      const pane=(v:number,h:number):Point=>[x+side*.18,street+h,z+v]
      batch.box(x+side*.025,street+.16,z,.04,2.69,3.13,i%3?0x473d35:0x344953)
      batch.box(x+side*.08,street+2.56,z,.055,.09,2.45,0xffedc4)
      for(const h of [.46,.91,1.36])batch.box(x+side*.09,street+h,z,.08,.048,2.68,0xb7a58d)
      for(const v of [-1.52,0]){
        glass.quad(pane(v,.22),pane(v+1.52,.22),pane(v+1.52,2.85),pane(v,2.85),
          0x8cbbcf,[.42,.69,1.29,.94])
        batch.box(x+side*.18,street+.16,z+v,.065,2.7,.044,0x48525b)
      }
      batch.box(x+side*.15,street+.03,z-1.54,.16,3.04,.075,0xa7acaa)
      batch.box(x+side*.15,street+2.86,z,.16,.22,3.18,0x29373d)
      batch.box(x+side*.16,street+.31,z,.11,.08,3.13,0xb7bdba)
      for(const h of [1.01,1.12])batch.box(x+side*.20,street+h,z,.015,.035,3.08,0xd7d8d1)
    }
  }
  function column(x:number,y:number,z:number,r:number,color:number){
    const edge=(i:number):Point=>[x+r*Math.cos(i*Math.PI/8),y,z+r*Math.sin(i*Math.PI/8)]
    for(let i=0;i<16;i++)wall(edge(i),edge(i+1),roof,color)
  }
  for(const z of [-5,1,7]){
    for(const x of [18.5,23.5]){
      if(x<21&&z===1)continue
      column(x,street,z,.19,0xf5f2e9)
      batch.box(x,street+.01,z,.41,.19,.41,0x7d848a)
    }
  }
  function guide(y:number,...nodes:Plan[]){
    floorGuide(batch,nodes.map(([x,z])=>[x,y,z]),guideRibs([-.09,0,.09],.038,y===street?0xe5d7ab:0x626563),.008)
  }
  guide(street,[21,portals[0].z],[21,portals[1].z])
  guide(street,[21,3.78],[10.5,3.78])
  guide(street,[10.5,2.56],[10.5,5])
  guide(hall,[4.9,2.56],[4.9,5],[3.6,8.7],[10,10])
  for(const [x,z] of lifts[1]){
    guide(street,[10.5,z],[x+1.65,z])
    guide(hall,[4.9,z],[x-1.65,z])
  }
  for(const [x,z] of lifts[0]){
    const approach:Plan=[x-1.85,z+2.65],sill:Plan=[x-.95,z+1.36]
    guide(hall,[10,10],approach,sill)
    guide(platform,[14,11.8],approach,sill)
  }
  for(const {at,low,high,run} of banks){
    for(const [end,side,y] of [[0,-1,low],[run,1,high]]){
      const p=(d:number,w:number,h:number):Point=>{
        const [x,z]=at(end+side*d,w)
        return [x,y+h,z]
      }
      for(const lane of [-1.8,0,1.8]){
        batch.quad(p(0,lane-.74,.004),p(.56,lane-.74,.004),p(.56,lane+.74,.004),p(0,lane+.74,.004),0x888d90)
        for(const d of [.06,.51])batch.quad(p(d,lane-.74,.007),p(d+.02,lane-.74,.007),
          p(d+.02,lane+.74,.007),p(d,lane+.74,.007),0x42494d)
      }
      for(let j=-31;j<=31;j++)for(const d of [.79,.87,.95]){
        const w=j*.08
        batch.quad(p(d-.023,w,.012),p(d,w-.023,.012),p(d+.023,w,.012),p(d,w+.023,.012),
          y===street?0xf2e5bc:0x797872,[.7,.85,1.2,1])
      }
    }
  }
  const releaseScreen=islandScreen(group,glass,sign)
  // Green entrance posts, validation terminals and the illuminated header.
  for(const x of [-7.3,-.6]){
    column(x,hall,6,.225,0x36935c)
    batch.box(x,hall,7,.28,1.1,.28,0x54585a)
    batch.box(x,hall+1.1,7,.36,.25,.36,0x272d32)
    batch.box(x,hall+1.15,7.19,.25,.14,.025,0x9be5de)
  }
  batch.box(-3.95,hall+2.7,6,6.65,.85,.16,0x394251)
  for(const side of [-1,1])sign([-3.95,hall+3.12,6+side*.1],side>0?0:Math.PI,6.58)
  const belts=banks.map(flight=>{
    const {run,rise,low,at}=flight,bank=flightModel(flight,quality)
    group.add(bank.group)
    const count=Math.ceil(run/1.1)
    for(let j=0;j<count;j++){
      function section(i:number,side:number,h=0):Point{
        const d=run*i/count,[u,v]=at(d,side*2.8)
        return [u,low+escalatorHeight(d,run,rise)+h,v]
      }
      // Stand just clear of the lobby walls that share this line.
      for(const side of [-1,1]){
        const inner=side*2.78/2.8
        wall(section(j,inner,-.22),section(j+1,inner,-.22),roof+.07,j%2?0xa4a8aa:0x9fa4a8)
        wall(section(j,inner,roof-.15),section(j+1,inner,roof-.15),.15,0xffffef)
      }
      // Meet the lobby corners at both ends.
      if(j===0||j===count-1)for(const side of [-1,1]){
        const end=j&&count
        wall(section(end,side*2.78/2.8,-.22),section(end,side,-.22),roof+.22,0x9fa4a8)
      }
      for(const h of [-.22,roof])batch.quad(section(j,-1,h),section(j,1,h),section(j+1,1,h),
        section(j+1,-1,h),h<0?0x303135:0x656467)
    }
    return bank
  })
  const shafts=liftShafts(group,wall,sign)
  const release=batch.finish(group),releaseGlass=glass.finish(group,.34)
  return {group,floors,
    update(seconds:number){for(const b of belts)b.update(seconds)},
    dispose(){group.removeFromParent();release();releaseGlass();releaseScreen();for(const releaseSign of signs)releaseSign();for(const b of belts)b.dispose();for(const free of shafts)free()}}
}
