import {meritiePortals} from './meritie.js'
import {CylinderGeometry,Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {orientedLift} from '../access/lift-car.js'
import type {StreetPortal} from '../access/street-portal.js'
import {footprint} from '../access/footprint.js'
import {rockFinish} from './rock.js'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {insideFloor,type HallFloor} from '../west/contact.js'
import {finnooRooms,hallClock} from './meritie-view.js'
import type {createFinnooWest,finnooWestPlan} from './west.js'

type Pair=[number,number]
type West=ReturnType<typeof finnooWestPlan>

export function finnoonsiltaPath(west:West){
  const door=west.local(-13138.7944,1799.2806),[u,v]=door
  return {door,path:[west.world(u,west.levels.C,v),west.world(u,west.levels.C,v-3)]}
}

const anchors:Pair[]=[[-13141.8029,1782.4546],[-13145.9055,1783.261],
    [-13149.7849,1785.1046],[-13153.23,1789.2453]]
export const shaftOpenings=footprint(anchors.map(([x,z])=>
  [[x-2,z-2],[x+2,z-2],[x+2,z+2],[x-2,z+2]]),-4,5)

// OSM 10110998628 and 10132487407–10. The four cars fan out around
// the lobby. The V doors open onto the outside of the fan.
export function createFinnoonsilta(group:Group,west:West){
  const {local,dx,dz,high:V,wall,end,roof}=west
  const C=west.levels.C,depth=1.65
  const {door,path}=finnoonsiltaPath(west)
  const lobby=local(-13140.247,1792.3886)
  const cars=anchors.map(([x,z])=>{
    const [u,v]=local(x,z)
    const angle=Math.atan2(lobby[1]-v,lobby[0]-u),a=Math.cos(angle),b=Math.sin(angle)
    const offset=(d:number,w=0):Pair=>[u+a*d-b*w,v+b*d+a*w]
    return {x,z,offset,normal:[dx*a-dz*b,dz*a+dx*b] as Pair}
  })
  const lifts=cars.map(({x,z,normal},i)=>{
    const lift=orientedLift({cx:0,cz:0,width:1,depth,door:.69,levels:[C,V],upperSide:1,
      glazed:true,atBottom:true,travel:35,name:'Finnoonsilta C '+(i+1),
      cab:'Finnoonsilta '+(i+1),hint:'C · Finnoonsilta / Finnobron · V · 40 hlö / 3 000 kg',
      destinations:['C · Finnoonsilta / Finnobron','V · M · Vaihda hissiä / Byt hiss']},[x,z],normal)
    group.add(lift.group)
    return lift
  })
  const front=cars.flatMap(({offset})=>[offset(depth,-1),offset(depth,1)])
  // Walk around the end of the shafts to reach the opposite doors.
  const rear=cars.flatMap(({offset})=>[offset(-depth,-1),offset(-depth,1)]).reverse()
  const turn:Pair[]=[[...lobby],[56,103],[55.2,108],[56,111]]
  const route=[...turn,...cars.map(({offset})=>offset(-4))]
  const rearPath=(i:number)=>route.slice(0,turn.length+i+1)
  const passage:HallFloor={y:V,plan:[[20,wall],[20,12],[59,96],[55,99],[53,104],
    [53,111],[57,115],[66,117],[74,115],[80,110],[78,105],...rear,
    [57.2,105],[63,101],[69,95],[65,95],[end,11],[end,wall]],open:[11,13,15,17,24]}
  const street:HallFloor={y:C,plan:[[door[0]+2.4,door[1]],[door[0]-2.4,door[1]],
    [57,door[1]],[55,99],[55,106],...front,[76,104],[73,97],[69,door[1]]],open:[0,5,7,9,11]}
  const release:(()=>void)[]=[]
  if(typeof document!=='undefined'){
    const map=paint(512,96,c=>{
      c.fillStyle='#252830'
      c.fillRect(0,0,512,96)
      c.fillStyle='#fffef5'
      c.font='bold 48px sans-serif'
      c.textAlign='center'
      c.fillText('40 hlö  /  3 000 kg',256,65)
    })
    const plate=new PlaneGeometry(.96,.18),ink=new MeshBasicMaterial({map})
    for(const lift of lifts)for(const side of [-1,1]){
      const sign=new Mesh(plate,ink)
      sign.position.set(0,(side===1?C:V)+2.88,side*(depth+.07))
      sign.rotation.y=side===1?0:Math.PI
      lift.group.add(sign)
    }
    release.push(()=>{plate.dispose();ink.dispose();map.dispose()})
  }
  const room=finnooRooms(group,release)(west)
  const {mesh,box,board}=room
  const steel=0xa9adaf,dark=0x34363b
  // Keep the full corridor centred on the lift approach. The dark
  // floor is an additional bay outside the straight ceiling line.
  const recess:Pair[]=[[17.8,13.02],[56.8,97.02]]
  const lining=[4,5,6,7,8,9]
  room.shell(passage,V+roof,[12,14,16],[0,1,22,...lining])
  const walkingBay:HallFloor={y:V,open:passage.open.map(i=>i+2),plan:[...passage.plan.slice(0,2),...recess,...passage.plan.slice(2)]}
  const bay=(t:number,w:number,h:number):Point=>[17.8+39*t+2.2*w,V+h,13.02+84*t-1.02*w]
  mesh.quad(bay(0,0,roof),bay(1,0,roof),bay(1,1,roof),bay(0,1,roof),dark)
  for(const t of [0,1])mesh.quad(bay(t,0,0),bay(t,1,0),bay(t,1,roof),bay(t,0,roof),dark)
  // The concrete side catches the end of each transverse ceiling light.
  const concrete=(t:number,h:number,inset=0):Point=>[end+(65-end)*t-inset,V+h,11+84*t+inset*.47]
  const bays=31
  for(let i=0;i<bays;i++){
    for(let k=0;k<8;k++){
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
  // Recess the lower wall behind the walking edge. Roll its shoulder
  // over the path above head height, meeting the suspended soffit.

  const finish=rockFinish()
  const rock=new Batch(([a,h,b])=>west.world(a,h,b),finish)
  for(const i of [0,1]){
    const [[x,z],[u,v]]=i===1?recess:passage.plan
    const len=Math.hypot(u-x,v-z),nx=(v-z)/len,nz=(x-u)/len
    const columns=Math.ceil(len/.22),rows=20,lamps=Math.round(len/3)
    const point=(j:number,k:number)=>{
      const t=j/columns,h=k/rows,d=t*len
      const grain=Math.sin(d*11.7+k*7.3)*Math.cos(d*4.6-k*9.1)
      const wave=Math.sin(3.2*d+h*5)+.6*Math.cos(d*1.7-h*7)+.4*Math.sin(d*5+h*14)
      const shoulder=Math.max(0,(h-.53)/.47)
      const curve=1.38*(1-Math.sqrt(1-shoulder*shoulder))
      const weight=Math.min(1,d,len-d)
      const fold=.5+.5*Math.sin(d*1.14+h*2.7+Math.sin(d*2.1))
      const r=weight*((k===0?0:.09+.032*wave+.022*grain+.074*fold**3)-curve)
      const spot=Math.cos(2*Math.PI*lamps*t+Math.PI)
      const beam=Math.pow((spot+1)/2,1.3+5*h)
      const wash=.06+.22*Math.exp(-h*7)+.66*shoulder
      const light=(.064+wash*(.24+.76*beam))*(1+.25*grain+.17*wave)*(.68+.49*fold)
      const p:Point=[x+(u-x)*t-nx*r,V+roof*h,z+(v-z)*t-nz*r]
      return {p,light}
    }
    for(let j=0;j<columns;j++)for(let k=0;k<rows;k++){
      const a=point(j,k),b=point(j+1,k),c=point(j+1,k+1),d=point(j,k+1)
      const repeat=len/8.4/columns
      rock.quad(a.p,b.p,c.p,d.p,0xffffff,[a.light,b.light,c.light,d.light],
        repeat*(j+1),1/rows,k/rows,repeat*j)
    }
    const at=(d:number,w:number,h:number):Point=>[x-nz*d+nx*w,V+h,z+nx*d+nz*w]
    const panel=(start:number,stop:number,l:number,r:number,h:number,color:number)=>
      mesh.quad(at(start,l,h),at(stop,l,h),at(stop,r,h),at(start,r,h),color)
    const pitch=len/lamps
    for(let j=0;j<lamps;j++){
      const d=(j+.5)*pitch
      for(const [w,h] of [[.85,.012],[1.84,roof-.23]]){
        for(let k=0;k<12;k++){
          const ring=(m:number,r:number):Point=>at(d+Math.cos(m*Math.PI/6)*r,w+Math.sin(m*Math.PI/6)*r,h)
          mesh.quad(ring(k,.09),ring(k+1,.09),ring(k+1,.056),ring(k,.056),steel)
          mesh.quad(ring(k,.056),ring(k+1,.056),at(d,w,h),at(d,w,h),0xfffef2)
        }
      }
      if(i===1){
        const edge=7.7+.32*d/len
        panel(d-.09,d+.09,2.7,edge,roof-.2,0x15151a)
        const split=j%3===0?5.25:edge
        panel(d-.065,d+.065,2.95,split-.12,roof-.21,0xfffcf6)
        if(split<edge)panel(d-.065,d+.065,split+.12,edge,roof-.21,0xfffcf6)
        for(let k=0;k<4;k++){
          const a=(j+k/4)*pitch
          panel(a+.012,a+pitch/4-.012,2.7,edge,roof-.17,0x53535b)
        }
      }
    }
    panel(.01,len-.01,1.14,i===1?2.69:2.21,roof-.19,0x18181e)
    if(i===1){
      panel(0,len,2.36,2.39,roof-.2,steel)
      for(let k=0;k<15;k++)panel(0,len,2.8+k*.31,2.82+k*.31,roof-.18,0x333339)
    }
  }
  release.push(rock.finish(group),()=>finish.dispose())
  // Grey ribbed panels and the continuous light follow the outer gallery.
  for(const i of lining){
    const [x,z]=passage.plan[i],[u,v]=passage.plan[i+1]
    const len=Math.hypot(u-x,v-z),n=Math.ceil(len/.065)
    const p=(t:number,h:number,inset=0):Point=>[
      x+(u-x)*t+(v-z)*inset/len,V+h,z+(v-z)*t-(u-x)*inset/len]
    mesh.quad(p(0,0),p(1,0),p(1,.15),p(0,.15),steel)
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n
      const light=.84+.16*Math.cos(11*a*len)
      mesh.quad(p(a,.15),p(b,.15),p(b,roof),p(a,roof),0x828088,[.46,.65,1.3*light,.85*light])
    }
    mesh.quad(p(0,roof-.045,.37),p(1,roof-.045,.37),p(1,roof-.045,.47),p(0,roof-.045,.47),0xfff9f0)
  }
  room.shell(street,C+roof,[1,2,6,8,10,14,15])
  for(const y of [C,V]){
    const side=y===C?1:-1
    for(const {offset} of cars){
      const p=(w:number,h:number):Point=>{
        const [u,v]=offset(side*depth,w)
        return [u,y+h,v]
      }
      mesh.quad(p(-1,2.44),p(1,2.44),p(1,roof),p(-1,roof),dark)
      for(const w of [-.96,-.48,0,.48,.96]){
        const [u,v]=offset(side*(depth+.035),w)
        box(u,y+2.75,v,.045,roof-2.75,.045,steel)
      }
    }
  }
  for(let v=98;v<=104;v+=2){
    box(65,C+roof-.07,v,15,.05,.08,0xfffcf4)
    box(65,C+roof-.02,v+1,15,.02,.025,steel)
  }
  // End the four branches on the far edge of the tactile landing.
  const [jx,jz]=lobby
  const guide=(x:number,z:number,a:number,b:number)=>{
    const y=C+.005
    mesh.quad([x-.28,y,z],[x+.28,y,z],[a+.28,y,b],[a-.28,y,b],dark)
  }
  box(jx,C+.003,jz,2.4,.002,1.2,dark)
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
    box(jx+i*.135,C+.005,jz+j*.135,.042,.005,.042,0xe9e6d9)
  }
  for(const [i,{offset}] of cars.entries()){
    const [x,z]=offset(depth)
    guide(jx+(i-1.5)*.6,jz+.6,x,z)
  }
  // Join the guide at shared cross sections so the bend has no overlapping faces.
  const edges=route.map(([x,z],i)=>{
    const [a,b]=route[Math.max(0,i-1)],[u,v]=route[Math.min(i+1,route.length-1)]
    const angle=Math.atan2(v-b,u-a)
    const point=(w:number):Point=>[x+w*Math.sin(angle),V+.005,z-w*Math.cos(angle)]
    box(x,V+roof-.06,z,1.8,.04,.09,0xfffcf4)
    if(i>=turn.length){
      const [m,n]=cars[i-turn.length].offset(-depth)
      strip(V,x,z,m,n,.007)
    }
    return [point(-.28),point(.28)]
  })
  for(let i=1;i<edges.length;i++){
    const [a,b]=edges[i-1],[c,d]=edges[i]
    mesh.quad(a,b,d,c,dark)
  }
  function strip(y:number,x:number,z:number,u:number,v:number,h=.005){
    const len=Math.hypot(u-x,v-z)
    const p=(a:number,b:number,w:number):Point=>[a+w*(v-z)/len,y+h,b-w*(u-x)/len]
    mesh.quad(p(x,z,-.28),p(x,z,.28),p(u,v,.28),p(u,v,-.28),dark)
  }
  strip(V,22.7,wall,22.7,11.5)
  strip(V,22.7,11.5,62,95.5)
  const tile=(t:number,w:number)=>bay(t,w,0)
  for(let j=0;j<160;j++){
    const t=j/160,next=(j+1)/160
    for(let k=0;k<8;k++){
      const l=k/8,r=(k+1)/8
      const shade=.74+.14*Math.sin(j*89+k*17)+.18*k/8
      mesh.quad(tile(t,l),tile(next,l),tile(next,r),tile(t,r),0x494848,[shade,shade,shade,shade])
    }
  }
  strip(V,62,95.5,...lobby)
  function suspended(x:number,y:number,z:number,out:'C'|'return',back:'left'|'change'){
    board(x,y+2.55,z,2,out,4.5)
    board(x,y+2.55,z+.08,0,back,4.5)
    for(const s of [-1,1])box(x+s*1.65,y+3.12,z+.04,.04,roof-3.12,.04,steel)
  }
  suspended(22.7,V,7,'C','left')
  // The door stays on the guide axis. The side walls close the extra
  // rock bay and the splayed lobby independently of the opening.
  const gate=62,plane=95.5,jamb=1.28
  suspended(gate,V,plane,'return','change')
  const glass=new Batch(([a,h,b])=>west.world(a,h,b))
  for(const s of [-1,1]){
    const edge=gate+s*3
    const end=s<0?17.8+39*(plane-13.02)/84:69-(plane-95)
    box((edge+end)/2,V,plane,Math.abs(edge-end),roof,.15,s<0?dark:0xcecac1)
    for(const d of [jamb,2.15,3])box(gate+s*d,V,plane,.075,d===3?roof:2.5,.12,dark)
    const centre=gate+s*(3+jamb)/2
    glass.box(centre,V,plane,3-jamb,2.5,.025,0x8da3aa)
    for(const h of [.12,.97,1.05,1.52,2.45])
      box(centre,V+h,plane,3-jamb,.035,.06,h<.2||h>2?dark:0xf9f8ed)
  }
  release.push(glass.finish(group,.38))
  box(gate,V+2.49,plane,6,.06,.15,dark)
  box(gate,V+3.12,plane,6,roof-3.12,.07,0x72787d)
  for(const s of [-1,1])box(gate+s*2.63,V+2.55,plane,.74,.57,.07,0x72787d)
  board(55.2,V+2.55,106,2,'C',3.6)
  board(55.2,V+2.55,106.08,0,'M',3.6)
  for(const x of [54,56.4])box(x,V+3,106.04,.04,roof-3,.04,steel)
  const [u,v]=door
  const plazaHalf=6,plazaDepth=6,recessDepth=2,clearHalf=1.7
  const screenEnd=v+2.2,rail=v+3.45
  box(u,C-.16,v-plazaDepth/2,2*plazaHalf,.16,plazaDepth,0xb7b2aa)
  for(const d of [2.4,4.8])box(u,C+.001,v-d,2*plazaHalf,.002,.14,0x575654)
  for(let i=-5;i<=5;i++)box(u+i,C,v-3,.012,.001,6,0x87847f)
  box(u,C+.003,v-1,4.4,.002,2,0x827f79)
  for(let i=1;i<20;i++)box(u,C+.005,v-i*.1,4.4,.002,.018,dark)
  box(u,C+2.52,v-1,5.1,.7,recessDepth+.2,steel)
  box(u+4.25,C+.6,v-.12,2.8,1.5,.15,dark)
  for(const x of [3.58,4.92])box(u+x,C+.66,v-.2,1.29,1.38,.02,0xfffcf4)
  box(u,C+2.74,v,4.8,roof-2.74,.16,dark)
  for(const s of [-1,1]){
    box(u+s*2.35,C,v-1,.1,2.52,recessDepth,steel)
    box(u+s*2.12,C,v,.36,2.52,.12,dark)
    // Fixed side lights and the parked leaves of the inner doors.
    box(u+s*2.35,C,v+1.1,.07,2.52,2.2,0x89a1aa)
    box(u+s*2.12,C,screenEnd,.36,2.52,.08,0x76909b)
    for(const x of [1.96,2.3])box(u+s*x,C,screenEnd,.04,2.52,.1,dark)
    for(const h of [.12,1.1,2.45])box(u+s*2.35,C+h,v+1.1,.09,.05,2.2,dark)
    for(const x of [2.1,3.4])box(u+s*x,C,rail,.07,1.05,.07,steel)
    box(u+s*2.75,C+1,rail,1.3,.06,.07,steel)
    box(u+s*2.75,C+.46,rail,1.24,.5,.04,0x087cad)
    box(u+s*2.75,C+.83,rail,1.12,.025,.05,0xc0e2e8)
  }
  box(u,C+2.45,screenEnd,4.8,.12,.14,dark)
  box(u,C+2.52,v+1.1,4.8,.1,2.2,steel)
  for(const d of [-1.6,1.1])box(u,C+2.49,v+d,3.6,.03,.09,0xfffcf4)
  board(u,C+2.57,v-recessDepth-.18,2,'portalC')
  board(u,C+2.76,v+.11,0,'C')
  board(u,C+2.55,v+4,2,'toLifts')
  guide(u,v,u,screenEnd)
  guide(u,screenEnd,jx,jz-.6)
  board(u,C+2.55,v+4.08,0,'C')
  for(const s of [-1,1])box(u+s*1.7,C+3.16,v+4.04,.04,roof-3.16,.04,steel)
  box(56.7,C+3.28,103,.05,roof-3.28,.05,dark)
  hallClock(group,release,west.world(56.7,C+2.9,103),Math.atan2(-dz,dx)+Math.PI)
  const column=new Mesh(new CylinderGeometry(.29,.29,roof,32),new MeshBasicMaterial({color:steel}))
  column.position.set(...west.world(69,C+roof/2,100))
  group.add(column)
  release.push(()=>{column.removeFromParent();column.geometry.dispose();column.material.dispose()})
  board(58,C+2.42,v+.12,0,'WC',1.8)
  box(58,C,v+.05,1.4,2.25,.1,steel)
  room.finish()
  function apron(x:number,z:number,y:number){
    if(Math.abs(y-C)>=.24||z>v+.25||z<v-plazaDepth+.25)return false
    return Math.abs(x-u)<(z<v-recessDepth-.25?plazaHalf-.25:clearHalf)
  }
  function floor(from:Point,x:number,z:number){
    if(Math.abs(from[1]-V)<.24&&z>=wall){
      if(Math.abs(z-plane)<.315&&Math.abs(x-gate)>jamb-.28)return
      if(insideFloor(walkingBay,x,z))return V
    }
    if(Math.abs(from[1]-C)>=.24)return
    if(apron(x,z,from[1]))return C
    const lateral=Math.abs(x-u)
    if(Math.hypot(x-69,z-100)<.53)return
    if(z<screenEnd+.29&&lateral>=clearHalf&&lateral<2.64)return
    if(Math.abs(z-rail)<.28&&lateral>1.82&&lateral<3.68)return
    if(insideFloor(street,x,z))return C
  }
  return {plan:{C,V,door,path,lobby,cars,depth,rearPath,apron,clearHalf,street,plazaHalf,plazaDepth},lifts,floor,dispose:()=>release.forEach(f=>f())}
}

export function finnooWestPortals(scene:ReturnType<typeof createFinnooWest>,surfaceKey:string):StreetPortal[]{
  const {plan:{local,dx,dz},finnoonsilta:{path,C,apron,clearHalf}}=scene
  const meritie=meritiePortals(scene,surfaceKey)
  const [base]=meritie
  const shared={
    roomName:'Finnoo · Meritie / Finnoonsilta',
    streetSurface(x:number,z:number,y:number){
      if(apron(...local(x,z),y))return {x,y:C,z,blocked:false,kind:'metro-access'}
      return base.streetSurface?.(x,z,y)
    },
    streetMove(from:Point,x:number,z:number){
      if(apron(...local(x,z),from[1]))return C
      if(apron(...local(from[0],from[2]),from[1]))return false
      return base.streetMove?.(from,x,z)
    },
  }
  return [...meritie.map(door=>({...door,...shared})),{
    ...base,...shared,streetName:'Finnoonsilta 36',label:'C',entrance:'n10110998628',streetStart:path[1],
    threshold:{point:path[0],outward:Math.atan2(dz,dx),halfWidth:clearHalf},
  }]
}
