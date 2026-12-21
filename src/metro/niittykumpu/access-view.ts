import type {HallFloor} from '../west/contact.js'
import {CanvasTexture,Group,Mesh,MeshBasicMaterial,PlaneGeometry,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,type Point} from '../stations/frame.js'
import {hallStrip,liftPair,signSymbol} from '../stations/wayfinding.js'
import {angle,banks,hall,lifts,passageFixtures,platform,portals,roof,street,turn,world,type Exit,type Plan} from './access.js'

const stripes=[0x05678c,0x243b76,0x058990,0x09739e,0x324d88,0x52a99d,0x0e4980]
// Original geometric forest and striped okapi motifs for the cycle passage.
function underpassWalls(batch:Batch,plan:Plan[],closed:(p:Point,yaw:number)=>void){
  const greens=[0x45736a,0x205451,0x81b9ae,0xa7cec2,0x346763,0x173e39]
  for(let i=0;i<plan.length-1;i++){
    const [x,z]=plan[i],[u,v]=plan[i+1],length=Math.hypot(u-x,v-z)
    const dx=(u-x)/length,dz=(v-z)/length
    const at=(d:number,h:number,inset=.015):Point=>[x+dx*d-dz*inset,hall+h,z+dz*d+dx*inset]
    if(i===5||i===10){
      closed(at(length/2,1.9,.05),Math.atan2(-dz,dx))
      for(let j=0;j<38;j++){
        const h=j*.1
        batch.quad(at(0,h),at(length,h),at(length,h+.1),at(0,h+.1),0x526265,[.55,.55,1,1])
      }
      continue
    }
    const count=Math.ceil(length/1.6)
    for(let j=0;j<count;j++){
      const d=j*length/count,e=(j+1)*length/count
      const top=(k:number)=>k*length/count+(k>0&&k<count?.38*Math.sin(i+2*k):0)
      batch.quad(at(d,0),at(e,0),at(top(j+1),roof),at(top(j),roof),greens[(i+j)%greens.length])
    }
    // Vary the silhouettes and clearings along the long walls.
    const bays=Math.ceil(length/5)
    for(let j=0;j<bays;j++){
      const a=j*length/bays,b=(j+1)*length/bays
      const rise=(k:number)=>.7+.44*Math.sin(i+k*2.7)
      batch.quad(at(a,0,.022),at(b,0,.022),at(b,rise(j+1),.022),at(a,rise(j),.022),0x255451)
      if(j%3===1)continue
      const trunk=(b-a)*.06
      batch.quad(at(a,0,.025),at(a+trunk,0,.025),at(a+trunk*2,roof,.025),at(a,roof,.025),0x143d3b)
    }
    for(let d=4+i%4;d<length-3;d+=13){
      const p=(a:number,h:number)=>at(d+a,h,.032)
      const ink=0x211e24
      batch.quad(p(-1,1),p(.61,.93),p(.7,1.56),p(-.85,1.73),ink)
      batch.quad(p(.41,1.33),p(.73,1.1),p(1.05,2.19),p(.73,2.09),0x492f38)
      batch.quad(p(.72,2.15),p(1.42,1.86),p(1.5,2.02),p(.97,2.3),ink)
      batch.quad(p(.74,2.1),p(.48,2.57),p(.81,2.46),p(.95,2.15),ink)
      batch.quad(p(1.11,2.11),p(1.46,1.84),p(1.54,2.01),p(1.3,2.13),0xe5dfcf)
      batch.quad(at(d+.99,2.13,.04),at(d+1.05,2.13,.04),at(d+1.05,2.2,.04),at(d+.99,2.2,.04),0xf5f2e7)
      for(const a of [-.9,-.59,.34,.58]){
        batch.quad(p(a,.22),p(a+.11,.22),p(a+.04,1.13),p(a-.12,1.13),ink)
        for(let j=0;j<4;j++){
          const h=.55+j*.12
          batch.quad(at(d+a-.09,h,.04),at(d+a+.1,h+.04,.04),
            at(d+a+.1,h+.1,.04),at(d+a-.09,h+.06,.04),0xf5f2e7)
        }
      }
    }
  }
}

export function createNiittykumpuAccess(quality:'light'|'high',live=false){
  const floors:HallFloor[]=[]
  const group=new Group(),batch=new Batch(p=>p),glass=new Batch(p=>p)
  group.position.set(...world([0,0],0))
  group.rotation.y=-angle
  const signs:(()=>void)[]=[]
  function sign(at:Point,yaw:number,width:number,letter?:Exit|'B'|'lift'|'←'|'→'|'mall'|'platform'|'closed'){
    if(typeof document==='undefined')return
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=128
    const paint=canvas.getContext('2d')!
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
  for(const {z,end,y,letter,side} of portals){
    const a:Point=[17.6,street,z],b:Point=[24.4,street,z],d:Point=[17.6,y,end],e:Point=[24.4,y,end]
    batch.quad(a,b,e,d,0x777878)
    batch.box(21,y-.055,end+side*.175,4.3,.058,.35,0x8c9495)
    for(const d of [.04,.11,.18,.25,.32])batch.box(21,y+.003,end+side*d,4.28,.003,.012,0x434d52)
    for(let i=0;i<15;i++){
      const v=end-side*(.09+i*.07),h=y+(street-y)*(v-end)/(z-end)
      batch.box(21,h+.002,v,4.25,.004,.061,0x424749)
    }
    const mat=end-side*1.12,level=y+(street-y)*(mat-end)/(z-end)
    for(const x of [20.91,21,21.09]){
      batch.quad([x-.019,street+.008,z],[x+.019,street+.008,z],
        [x+.019,level+.008,mat],[x-.019,level+.008,mat],0xe5d7ab)
    }
    const up=([x,h,v]:Point):Point=>[x,h+roof,v]
    batch.quad(up(a),up(b),up(e),up(d),0xcecdca)
    wall(a,d,roof,0x404c57)
    wall(b,e,roof,0x404c57)
    batch.box(21,y+2.55,end,6.8,roof-2.55,.14,0x293740)
    // Line the inside of the packed facade, including the angled corner beside C.
    for(const k of [-1,1]){
      batch.box(21+k*2.22,y-.02,end,.14,2.57,.28,0x74818b)
      batch.box(21+k*2.79,y-.06,end-side*.10,1.22,2.62,.05,0x354752)
      // The east end of C turns back into the packed wall at u = 23.89.
      const width=letter==='C'&&k>0?.56:1.04,x=21+k*(2.3+width/2)
      for(const face of [-1,1]){
        const v=end+face*.22
        const pane=(u:number,h:number):Point=>[x+u*width,y+h,v]
        glass.quad(pane(-.5,.1),pane(.5,.1),pane(.5,2.52),pane(-.5,2.52),0x92bfd4,[.38,.67,1.42,.83])
        for(const h of [.11,1.04,1.15,2.46])batch.box(x,y+h,v,width,.042,.026,0xc3cbc9)
        for(const edge of [-.5,.5])batch.box(x+edge*width,y,v,.052,2.55,.085,0x27343d)
      }
    }
    batch.box(21,y+2.55,end+side*.19,5.75,.12,.43,0x26323b)
    batch.box(21,y+2.54,end+side*.32,4.28,.016,.06,0xfff7dc)
    if(letter==='A')for(let i=0;i<12;i++){
      const edge=(j:number,h:number):Point=>[17.4+j*.6,y+h,end-.14-(j%2)*.24]
      batch.quad(edge(i,3.55),edge(i+1,3.55),edge(i+1,4.8),edge(i,4.8),0xd6dedc,
        i%2?[.6,.89,1,.75]:[.85,.68,.77,1])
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
    const last=nodes.length-1
    const heading=(i:number)=>{
      const [x,z]=nodes[i],[u,v]=nodes[i+1],length=Math.hypot(u-x,v-z)
      return [(u-x)/length,(v-z)/length]
    }
    // Mitre each turn so all three ribs keep their width through it.
    const joint=(i:number,d:number):Point=>{
      const a=heading(Math.max(0,i-1)),b=heading(Math.min(last-1,i))
      const reach=d/(1+a[0]*b[0]+a[1]*b[1])
      return [nodes[i][0]-reach*(a[1]+b[1]),y+.008,nodes[i][1]+reach*(a[0]+b[0])]
    }
    for(let i=0;i<last;i++)for(const d of [-.09,0,.09]){
      batch.quad(joint(i,d-.019),joint(i+1,d-.019),joint(i+1,d+.019),joint(i,d+.019),
        y===street?0xe5d7ab:0x626563)
    }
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
  // The island shell supplies the floor and meadow panels behind the screen.
  const screen=new Group(),posts=new Batch(p=>p)
  const [u,v]=first.at(-1.35)
  screen.position.set(u,platform,v)
  screen.rotation.y=first.yaw
  for(const side of [-1,1]){
    posts.box(.82,0,side*2.85,1.22,6.1,.2,0xd7cbbd)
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
  const screenPane=(w:number,h:number):Point=>{
    const [x,z]=first.at(-1.35,w)
    return [x,platform+h,z]
  }
  glass.quad(screenPane(-2.7,3.5),screenPane(2.7,3.5),screenPane(2.7,6.1),screenPane(-2.7,6.1),
    0x97b1bc,[.58,.74,1.16,1.02])
  group.add(screen)
  const releaseScreen=posts.finish(screen)
  // Green entrance posts, validation terminals and the illuminated header.
  for(const x of [-7.3,-.6]){
    column(x,hall,6,.225,0x36935c)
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
      // Stand just clear of the lobby walls that share this line.
      for(const side of [-1,1]){
        const inner=side*2.78/2.8
        wall(section(j,inner),section(j+1,inner),roof-.15,j%2?0xa4a8aa:0x9fa4a8)
        wall(section(j,inner,roof-.15),section(j+1,inner,roof-.15),.15,0xffffef)
      }
      for(const h of [-.22,roof])batch.quad(section(j,-1,h),section(j,1,h),section(j+1,1,h),
        section(j+1,-1,h),h<0?0x303135:0x656467)
    }
    return bank
  })
  // Close the lobby walls between and beside the lift shafts.
  for(const [y,ends] of [
    [hall,[[14.55,5.93],[14.75,6],[16.58,7.28],[17.52,7.94],[19.35,9.22],[19.25,9.22]]],
    [hall,[[7.21,1.2],[7.21,1.43],[7.21,3.69],[7.21,3.87],[7.21,6.13],[7.21,6.35]]],
    [street,[[9.54,1.2],[9.54,1.43],[9.54,3.69],[9.54,3.87],[9.54,6.13],[9.54,6.35]]],
  ] as [number,Plan[]][])for(let i=0;i<ends.length;i+=2){
    const [a,b]=[ends[i],ends[i+1]]
    wall([a[0],y,a[1]],[b[0],y,b[1]],roof,0xb7bdbe)
  }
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
  const release=batch.finish(group),releaseGlass=glass.finish(group,.34)
  return {group,floors,moveLift(bank:0|1,index:0|1,y:number){cars[bank][index].move?.(y)},
    update(seconds:number){for(const b of belts)b.update(seconds)},
    dispose(){group.removeFromParent();release();releaseGlass();releaseScreen();for(const releaseSign of signs)releaseSign();for(const b of belts)b.dispose();for(const car of cars.flat())car.dispose()}}
}

// The local city keeps the packed collision rings under these three covers.
export const underpassShells=['bw1490674123','bw1490674124','bw926192955']

export function createUnderpassCovers(group:Group,quality:'light'|'high'){
  const skin=new Batch(p=>p)
  const greens=[0x235942,0x68a13f,0x385c4c,0x849e3a,0x427756,0x416464]
  const steps=quality==='high'?16:8
  function cover(bays:number,point:(t:number,across:number)=>Plan,base:number,crown:(t:number)=>number){
    // Section A-A has nearly vertical sides and two arcs meeting at the ridge.
    function at(t:number,j:number,rib=false):Point{
      const angle=Math.PI*(j/steps-.5),u=Math.sin(angle)
      const [x,z]=point(t,u*(rib?1.018:1))
      const h=crown(t)-base
      return [x,base+(h+(rib?.07:0))*(Math.cos(angle)*.86+.14*(1-Math.abs(u))),z]
    }
    // The packed ground drops inside the covered ramp. Continue the
    // plinth below grade without flattening the road or opening a hole.
    const foot=([x,,z]:Point):Point=>[x,hall+roof+.1,z]
    for(let i=0;i<bays;i++){
      const a=i/bays,b=(i+1)/bays
      for(const j of [0,steps]){
        const p=at(a,j),q=at(b,j)
        skin.quad(foot(p),foot(q),q,p,0x69716c)
      }
      for(let j=0;j<steps;j++){
        const color=greens[(i*5+Math.floor(j/2))%greens.length]
        skin.quad(at(a,j),at(b,j),at(b,j+1),at(a,j+1),color,[.72,.88,1,.86])
        skin.quad(at(a,j,true),at(a+.063/bays,j,true),at(a+.063/bays,j+1,true),at(a,j+1,true),0xd3dccb)
      }
    }
    for(const t of [0,1]){
      // A shutter marks the missing street connection at each end.
      for(let j=0;j<steps;j++){
        const a=at(t,j),b=at(t,j+1)
        skin.quad(foot(a),foot(b),b,a,j%2?0x4b605d:0x516664,[.52,.52,1,1])
        skin.quad(a,b,at(t,j+1,true),at(t,j,true),0xd3dccb)
      }
    }
  }
  function straight(a:Plan,b:Plan,c:Plan,d:Plan){
    return (t:number,u:number):Plan=>{
      const s=(u+1)/2
      const axis=(i:0|1)=>(1-t)*(a[i]*(1-s)+b[i]*s)+t*(c[i]*(1-s)+d[i]*s)
      return [axis(0),axis(1)]
    }
  }
  cover(52,straight([-10225.65,-208.34],[-10218.46,-208.75],[-10221.57,-152.84],[-10216.2,-153.17]),
    3.48,t=>8.48-2.18*t)
  cover(10,straight([-10212.67,-163.81],[-10209.47,-164.1],[-10211.77,-153.9],[-10208.57,-154.19]),
    4,t=>6.52+1.53*t)
  cover(40,(t,u)=>{
    const angle=-2.8+5.06*t,r=5.1+4.05*u
    return [-10227.8+r*Math.cos(angle),-95.52+r*Math.sin(angle)]
  },3.8,t=>6.32+2.45*t)
  return skin.finish(group)
}
