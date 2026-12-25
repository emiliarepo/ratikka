import {CylinderGeometry,Group,Mesh,MeshBasicMaterial,ShapeUtils,Vector2} from 'three'
import {floorGuide} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {reedGlass,smoke,type Clear} from './glazing.js'
import type {Finnoonsilta} from './finnoonsilta.js'
import {finnooRooms,guideBands,hallClock,spans} from './meritie-view.js'
import {rockFinish,rockWall} from './rock.js'
import type {finnooWestPlan} from './west.js'

type Pair=[number,number]
type West=ReturnType<typeof finnooWestPlan>
const steel=0xa9adaf,dark=0x34363b,light=0xfffcf4

export function* finishFinnoonsilta(group:Group,west:West,plan:Finnoonsilta,release:(()=>void)[]){
  const rooms=finnooRooms(group,release)
  yield* finishGallery(group,west,plan,release,rooms(west))
  yield* finishHall(group,west,plan,release,rooms(plan.silta))
}
type Room=ReturnType<ReturnType<typeof finnooRooms>>

function* finishGallery(group:Group,west:West,plan:Finnoonsilta,release:(()=>void)[],room:Room){
  const {V,passage,bay,recess,lining,islands,below,gate:[gate,plane],jamb,trunk,outer,cars,depth}=plan
  const {roof,end,wall}=west
  const {mesh,box,board}=room
  const last=passage.plan.length
  room.shell(passage,V+roof,[],[0,1,last-3,...lining],{island:islands.V.plan})
  below.draw(mesh,V,V+roof,false)
  // The dark bay continues under the folds of the rock.
  const [[ax,az],[bx,bz]]=recess,[cx,cz]=passage.plan[1],[ex,ez]=passage.plan[2]
  const at=(t:number,w:number,h:number):Point=>{
    const x=ax+(bx-ax)*t,z=az+(bz-az)*t
    return [x+w*(cx-ax+(ex-bx-cx+ax)*t),V+h,z+w*(cz-az+(ez-bz-cz+az)*t)]
  }
  mesh.quad(at(0,-.9,roof),at(1,-.9,roof),at(1,1,roof),at(0,1,roof),dark)
  mesh.quad(at(0,-.9,0),at(0,1,0),at(0,1,roof),at(0,-.9,roof),dark)
  // The rock closes the bay beside the door.
  const corner:Pair=[63,94.2]
  for(const [h,color] of [[0,0x353535],[roof,dark]])
    mesh.quad([bx,V+h,bz],[corner[0],V+h,corner[1]],[62.4,V+h,96.4],[57.6,V+h,95],color)
  const rows=164,tiles=15
  for(let j=0;j<rows;j++)for(let k=0;k<tiles;k++){
    yield
    const l=-.9+1.9*k/tiles,r=l+1.9/tiles,s=j/rows,e=(j+1)/rows
    const shade=(l<0?.52:.74)+.16*Math.sin(j*89+k*17)
    mesh.quad(at(s,l,0),at(e,l,0),at(e,r,0),at(s,r,0),0x494848,[shade,shade,shade,shade])
  }
  mesh.quad([18.1,V,wall+.1],[20,V,wall+.1],[20,V,12],[18.1,V,12],0x353535)
  mesh.quad([18.1,V+roof,wall+.1],[20,V+roof,wall+.1],[20,V+roof,12],[18.1,V+roof,12],dark)
  // A recessed white line borders the dark paving.
  floorGuide(mesh,[[cx,V,cz],[ex,V,ez]],[[-.03,.03,light]],.004)

  // The concrete side catches the end of each transverse ceiling light.
  const [[nx,nz],[mx,mz]]=[passage.plan[last-2],passage.plan[last-3]],run=Math.hypot(mx-nx,mz-nz)
  const concrete=(t:number,h:number,inset=0):Point=>
    [nx+(mx-nx)*t-inset*(mz-nz)/run,V+h,nz+(mz-nz)*t+inset*(mx-nx)/run]
  const bays=31
  for(let i=0;i<bays;i++){
    yield
    for(let k=0;k<8;k++){
      yield
      const a=(i+k/8)/bays,b=a+1/(8*bays)
      const wash=(s:number)=>.67+.78*Math.sin(s*Math.PI/8)**6
      mesh.quad(concrete(a,0),concrete(b,0),concrete(b,roof),concrete(a,roof),
        0xdedbd2,[.57,.57,wash(k+1),wash(k)])
    }
    const panel=(a:number,b:number,y:number,h:number,w:number,color:number)=>{
      const p=(d:number,z:number)=>concrete((i+d)/bays,z,w)
      mesh.quad(p(a,y),p(b,y),p(b,h),p(a,h),color)
    }
    panel(0,1,0,.13,.01,0x787777)
    for(const s of [.18,.68])for(let h=.56;h<roof;h+=1.17)panel(s,s+.009,h,h+.028,.012,0x746e66)
    if(i%8===5||i%8===7){
      const door=i%8===7
      panel(.28,.62,door ? .13 : .6,door?2.36:1.55,.025,0x636468)
      panel(.295,.605,door ? .15 : .64,door?2.32:1.51,.045,0x8e8d8a)
      panel(.56,.59,.98,1.05,.065,steel)
      panel(.41,.5,2.56,2.84,.025,0xb51b17)
      panel(.443,.467,2.6,2.77,.048,0xffffff)
    }
  }

  // Blasted rock behind the walking edge, meeting the suspended soffit.
  const finish=yield* rockFinish(),rock=new Batch(p=>p,finish)
  for(const [a,b] of [[passage.plan[0],passage.plan[1]],recess,[recess[1],corner]] as const){
    yield
    const main=a===recess[0],[x,z]=a,[u,v]=b
    const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
    const count=Math.max(1,Math.round(len/3)),pitch=len/count
    const lamps=Array.from({length:count},(_,j)=>(j+.5)*pitch)
    yield* rockWall(rock,a,b,V,roof,lamps)
    const p=(d:number,w:number,h:number):Point=>[x+dx*d+dz*w,V+h,z+dz*d-dx*w]
    const panel=(start:number,stop:number,l:number,r:number,h:number,color:number)=>
      mesh.quad(p(start,l,h),p(stop,l,h),p(stop,r,h),p(start,r,h),color)
    for(const [j,d] of lamps.entries()){
      yield
      for(const [w,h] of [[.85,.014],[1.84,roof-.23]]){
        for(let k=0;k<12;k++){
          const ring=(m:number,r:number):Point=>p(d+Math.cos(m*Math.PI/6)*r,w+Math.sin(m*Math.PI/6)*r,h)
          mesh.quad(ring(k,.09),ring(k+1,.09),ring(k+1,.056),ring(k,.056),steel)
          mesh.quad(ring(k,.056),ring(k+1,.056),p(d,w,h),p(d,w,h),0xfffef2)
        }
      }
      if(!main)continue
      const edge=7.6+.8*d/len
      panel(d-.09,d+.09,2.7,edge,roof-.2,0x15151a)
      const split=j%3===0?5.25:edge
      panel(d-.065,d+.065,2.95,split-.12,roof-.21,0xfffcf6)
      if(split<edge)panel(d-.065,d+.065,split+.12,edge,roof-.21,0xfffcf6)
      for(let k=0;k<4;k++){
        const s=(j+k/4)*pitch
        panel(s+.012,s+pitch/4-.012,2.7,edge,roof-.17,0x53535b)
      }
    }
    panel(.01,len-.01,1.14,main?2.69:2.21,roof-.19,0x18181e)
    if(main){
      panel(0,len,2.36,2.39,roof-.2,steel)
      for(let k=0;k<15;k++)panel(0,len,2.8+k*.31,2.82+k*.31,roof-.18,0x333339)
    }
  }
  release.push(yield* rock.finishing(room.node),()=>finish.dispose())

  // Grey ribbed panels and the continuous light follow the outer gallery.
  for(const i of lining){
    yield
    const [x,z]=passage.plan[i],[u,v]=passage.plan[i+1]
    const len=Math.hypot(u-x,v-z),n=Math.ceil(len/.065)
    const p=(t:number,h:number):Point=>[x+(u-x)*t,V+h,z+(v-z)*t]
    mesh.quad(p(0,0),p(1,0),p(1,.15),p(0,.15),steel)
    for(let j=0;j<n;j++){
      yield
      const shade=j%2?.84:1
      mesh.quad(p(j/n,.15),p((j+1)/n,.15),p((j+1)/n,roof),p(j/n,roof),0x828088,[.46*shade,.65*shade,1.3*shade,.85*shade])
    }
  }
  const bright=(from:number,to:number,radius:number)=>
    floorGuide(mesh,below.arc(from,to,radius).map(([x,z]):Point=>[x,V+roof-.05,z]),[[-.05,.05,0xfff9f0]],0)
  bright(1.03,-1.27,13.7)
  bright(1.0,-1.0,below.outer+.35)
  for(let i=0;i<cars.length;i++){
    yield
    const [a,b]=below.polar(cars[i].angle,ringLight)
    box(a,V+roof-.06,b,.3,.04,.3,light)
  }
  // Lights of the neck run across the walking line.
  for(let v=96;v<=106;v+=2)for(const [a,b] of spans([passage.plan,islands.V.plan],v,true))
    if(b-a>1.4)box((a+b)/2,V+roof-.06,v,b-a-.8,.04,.09,light)

  floorGuide(mesh,[...trunk,...outer.map(([x,z]):Point=>[x,V,z])],guideBands,.02)
  for(const {offset} of cars)stub(mesh,offset(-depth-.02),offset(-(12.2-8.6)+.5),V)

  function suspended(x:number,z:number,out:'C'|'return',back:'left'|'change'|'M',width:number){
    board(x,V+2.55,z,2,out,width)
    board(x,V+2.55,z+.08,0,back,width)
    for(const s of [-1,1])box(x+s*width*.36,V+2.55+width/8,z+.04,.04,roof-2.55-width/8,.04,steel)
  }
  suspended(22.7,7,'C','left',4.5)
  suspended(gate,plane,'return','change',4.5)
  suspended(65.1,104.4,'C','M',2.9)
  // The door stays on the guide axis. Side walls close the rock bay.
  const glass=new Batch(([a,h,b])=>west.world(a,h,b))
  for(const s of [-1,1]){
    yield
    const edge=gate+s*3
    const wallEnd=s<0?gate-3.2:nx+(mx-nx)*(plane-nz)/(mz-nz)+.1
    box((edge+wallEnd)/2,V,plane,Math.abs(edge-wallEnd),roof,.15,0xcecac1)
    for(const d of [jamb,2.15,3])box(gate+s*d,V,plane,.075,d===3?roof:2.5,.12,dark)
    const centre=gate+s*(3+jamb)/2
    glass.box(centre,V,plane,3-jamb,2.5,.025,0x8da3aa)
    for(const h of [.12,.97,1.05,1.52,2.45])
      box(centre,V+h,plane,3-jamb,.035,.06,h<.2||h>2?dark:0xf9f8ed)
  }
  release.push(yield* glass.finishing(group,.38))
  box(gate,V+2.49,plane,6,.06,.15,dark)
  box(gate,V+3.12,plane,6,roof-3.12,.07,0x72787d)
  for(const s of [-1,1])box(gate+s*2.63,V+2.55,plane,.74,.57,.07,0x72787d)
  yield* room.finishing()
}
const ringLight=12

/** Branch that stops at the edge of the line it leaves. */
function stub(mesh:Batch,[x,z]:Pair,[u,v]:Pair,y:number){
  floorGuide(mesh,[[u,y,v],[x,y,z]],[[-.5,.5,guideBands[0][2]]],.017)
}

function* finishHall(group:Group,{roof}:West,plan:Finnoonsilta,release:(()=>void)[],room:Room){
  const {C,street,islands,above,approach,inner,lobby,frontCars,depth,rails,column,silta,
    plazaHalf,plazaDepth,recessDepth,screenEnd,reader}=plan
  const {mesh,box,board}=room,sides=street.plan.length
  room.shell(street,C+roof,[1,sides-2,sides-1],[],{island:islands.C.plan,ceiling:0xc4c6c5})
  above.draw(mesh,C,C+roof,true)
  // Pale metal ceiling with narrow lights parallel to the façade (ARK 065).
  for(let v=1;v<18.5;v+=.5)for(const [a,b] of spans([street.plan,islands.C.plan],v,true)){
    yield
    const lamp=v%2===1,len=b-a-(lamp ? .7 : 0)
    if(len>.4)box((a+b)/2,C+roof-(lamp ? .05 : .012),v,len,lamp ? .04 : .012,lamp ? .07 : .014,lamp?light:0x8b8e8f)
  }
  const at=([x,z]:Pair):Point=>[x,C,z]
  floorGuide(mesh,approach.map(at),guideBands,.02)
  floorGuide(mesh,inner.map(at),guideBands,.023)
  for(const {offset} of frontCars)stub(mesh,offset(depth+.02),offset(8.6-5.2-.5),C)
  // Studs mark the decision point where the line meets the arc.
  const [jx,jz]=above.polar(0,5.2)
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)box(jx+i*.135,C+.022,jz+j*.135,.042,.006,.042,0xe9e6d9)

  // Portal, inner doors and the first rail.
  box(0,C-.16,-plazaDepth/2,2*plazaHalf,.16,plazaDepth,0xb7b2aa)
  for(const d of [2.4,4.8])box(0,C+.001,-d,2*plazaHalf,.002,.14,0x575654)
  for(let i=-5;i<=5;i++)box(i,C,-3,.012,.001,6,0x87847f)
  box(0,C+.003,-1,4.4,.002,2,0x827f79)
  for(let i=1;i<20;i++)box(0,C+.005,-i*.1,4.4,.002,.018,dark)
  box(0,C+2.52,-1,5.1,.7,recessDepth+.2,steel)
  box(0,C+2.74,0,4.8,roof-2.74,.16,dark)
  for(const s of [-1,1]){
    yield
    box(s*2.35,C,-1,.1,2.52,recessDepth,steel)
    box(s*2.12,C,0,.36,2.52,.12,dark)
    // Fixed side lights and the parked leaves of the inner doors.
    room.panes.box(s*2.35,C,1.1,.07,2.52,2.2,smoke)
    room.panes.box(s*2.12,C,screenEnd,.36,2.52,.08,smoke)
    for(const x of [1.96,2.3])box(s*x,C,screenEnd,.04,2.52,.1,dark)
    for(const h of [.12,1.1,2.45])box(s*2.35,C+h,1.1,.09,.05,2.2,dark)
    for(const x of [2.1,3.4])box(s*x,C,reader,.07,1.05,.07,steel)
    box(s*2.75,C+1,reader,1.3,.06,.07,steel)
    box(s*2.75,C+.46,reader,1.24,.5,.04,0x087cad)
    box(s*2.75,C+.83,reader,1.12,.025,.05,0xc0e2e8)
    box(s*1.7,C+3.16,4.04,.04,roof-3.16,.04,steel)
  }
  box(0,C+2.45,screenEnd,4.8,.12,.14,dark)
  box(0,C+2.52,1.1,4.8,.1,2.2,steel)
  for(const d of [-1.6,1.1])box(0,C+2.49,d,3.6,.03,.09,light)
  board(0,C+2.57,-recessDepth-.18,2,'portalC')
  board(0,C+2.76,.11,0,'C')
  board(0,C+2.55,4,2,'toLifts')
  board(0,C+2.55,4.08,0,'C')
  for(const [[x,a],[,b]] of rails){
    yield
    box(x,C+1,(a+b)/2,.06,.06,b-a,steel)
    box(x,C+.46,(a+b)/2,.04,.5,b-a-.1,0x087cad)
    for(const z of [a+.05,(a+b)/2,b-.05])box(x,C,z,.07,1.05,.07,steel)
  }
  const pole=new Mesh(new CylinderGeometry(.29,.29,roof,32),new MeshBasicMaterial({color:0xcfcabd}))
  pole.position.set(...silta.world(column[0],C+roof/2,column[1]))
  group.add(pole)
  release.push(()=>{pole.removeFromParent();pole.geometry.dispose();pole.material.dispose()})
  box(9.2,C+3.28,9.6,.05,roof-3.28,.05,dark)
  hallClock(group,release,silta.world(9.2,C+2.9,9.57),Math.atan2(-silta.dz,silta.dx)+Math.PI)
  board(-5.1,C+2.42,8,1,'WC',1.8)
  box(-5.15,C,8,.1,2.25,1.4,steel)
  exterior(room,C,roof,street.plan[sides-2][1])
  yield* room.finishing()
}

// Mapped shell bw988405304 in the hall frame. Reeded glass runs the full
// height of the street front (ARK 1/2023, site plan and frame 065).
const shell:Pair[]=[[-5.4,0],[28.2,0],[28.2,13.8],[11.76,23.2],[4.6,27],[.8,28.3],[-5.3,29.3]]
function exterior({mesh,panes,pylon}:Room,C:number,roof:number,depth:number){
  const top=C+8,foot=C-1.2,out=.08,clear:Clear={panes,from:C,to:C+roof}
  shell.forEach(([x,z],i)=>{
    const [u,v]=shell[(i+1)%shell.length],len=Math.hypot(u-x,v-z)
    const nx=out*(v-z)/len,nz=-out*(u-x)/len
    if(i){
      // Only the eastern side has the hall behind it, as far as the lifts. Rock and stone fill the others.
      const part=i===1?depth/len:0,m:Pair=[x+(u-x)*part+nx,z+(v-z)*part+nz]
      reedGlass(mesh,[x+nx,z+nz],m,foot,top,smoke,undefined,clear)
      reedGlass(mesh,m,[u+nx,v+nz],foot,top,smoke)
      return
    }
    for(const [a,b,low] of [[x,-2.45,foot],[2.45,u,foot],[-2.45,2.45,C+3.2]])
      reedGlass(mesh,[a,-out],[b,-out],low,top,smoke,undefined,clear)
  })
  const points=shell.map(([x,z])=>new Vector2(x,z)),p=(i:number):Point=>[shell[i][0],top,shell[i][1]]
  for(const [a,b,c] of ShapeUtils.triangulateShape(points,[]))mesh.quad(p(a),p(b),p(c),p(c),0x5b5f61)
  shell.forEach(([x,z],i)=>{
    const [u,v]=shell[(i+1)%shell.length]
    floorGuide(mesh,[[x,top,z],[u,top,v]],[[-.15,.15,0x2c2f33]],.02)
  })
  pylon(4.6,C,-3.6)
}
