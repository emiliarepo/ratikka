// Do the street doors of the Metro let people in and out, and do the walls beside them keep people out?
// Walks everywhere round every door in a staged city, without a browser.
// node qa/metro_walls.mjs STAGE [--part 1/4] [--only Kontula] [--high]
import {DynamicDrawUsage,InstancedMesh,Matrix4,Mesh,Sphere,Vector3,type BufferGeometry,type Object3D} from 'three'
import {wholeMetro} from './metro_stations.mjs'
import {scout,type Door,type OnFoot} from './page/metro-walks.mjs'
import {openingPoints} from '../web/stations/parts/access/street-portal.js'
import type {WalkPose} from '../web/stations/parts/access/walk-surface.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const [stage,...rest]=process.argv.slice(2)
const option=(name:string)=>{const i=rest.indexOf('--'+name);return i<0?undefined:rest[i+1]}
if(!stage)throw Error('Usage: node qa/metro_walls.mjs STAGE [--part 1/4] [--only NAME] [--high]')
const [part,parts]=(option('part')??'1/1').split('/').map(Number),only=option('only')
const city=await wholeMetro(stage,rest.includes('--high')?'high':'light'),{ground,portals,sourceEast,westRooms,service,doorsAt}=city
const walls=ground.passageContact
const reach=8,grid=.25
/** Where a body meets a wall, in metres above the feet. */
const levels=[.35,.6,.85,1.1,1.35,1.6],shoulders=Array.from({length:18},(_,i)=>.31+i*.08)

/** The upright faces drawn round a door. The game has its own reader, so the two check each other. */
class Faces {
  private readonly cells=new Map<string,number[]>()
  private readonly corners:number[]=[]
  private readonly names:string[]=[]
  constructor(models:readonly Object3D[],[x,y,z]:Point,reach:number){
    const ball=new Sphere(),centre=new Vector3(x,y,z),a=new Vector3(),b=new Vector3(),c=new Vector3(),u=new Vector3(),v=new Vector3()
    const add=(geometry:BufferGeometry,at:Matrix4,name:string)=>{
      const p=geometry.getAttribute('position'),index=geometry.index
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      if(!geometry.boundingSphere)return
      ball.copy(geometry.boundingSphere).applyMatrix4(at)
      if(ball.center.distanceTo(centre)>ball.radius+reach*1.6)return
      for(let i=0,n=index?.count??p.count;i+2<n;i+=3){
        for(const [k,q] of [a,b,c].entries())q.fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(at)
        if(Math.min(a.y,b.y,c.y)>y+4.5||Math.max(a.y,b.y,c.y)<y-2.5||
          Math.min(a.x,b.x,c.x)>x+reach||Math.max(a.x,b.x,c.x)<x-reach||Math.min(a.z,b.z,c.z)>z+reach||Math.max(a.z,b.z,c.z)<z-reach)continue
        const normal=u.subVectors(b,a).cross(v.subVectors(c,a)),area=normal.length()
        if(area<1e-9||Math.abs(normal.y)>.6*area)continue
        const id=this.names.length
        this.names.push(name)
        this.corners.push(...a.toArray(),...b.toArray(),...c.toArray())
        for(let s=Math.floor(Math.max(x-reach,Math.min(a.x,b.x,c.x)));s<=Math.min(x+reach,Math.max(a.x,b.x,c.x));s++)
          for(let t=Math.floor(Math.max(z-reach,Math.min(a.z,b.z,c.z)));t<=Math.min(z+reach,Math.max(a.z,b.z,c.z));t++){
            const key=s+':'+t,row=this.cells.get(key)
            if(row)row.push(id)
            else this.cells.set(key,[id])
          }
      }
    }
    for(const model of models){
      model.updateWorldMatrix(true,true)
      model.traverse(o=>{
        if(!(o instanceof Mesh))return
        let name=''
        for(let at:Object3D|null=o;at&&!name;at=at.parent)name=at.name
        if(!(o instanceof InstancedMesh))add(o.geometry,o.matrixWorld,name)
        else if(o.instanceMatrix.usage!==DynamicDrawUsage)for(let i=0;i<o.count;i++){
          const at=new Matrix4()
          o.getMatrixAt(i,at)
          add(o.geometry,at.premultiply(o.matrixWorld),name)
        }
      })
    }
  }
  /** The name of what a step goes through between the knees and the head. */
  through(p:Point,q:Point,heights=levels){
    const dx=q[0]-p[0],dz=q[2]-p[2],c=this.corners
    for(const key of new Set([p,q].map(([x,,z])=>Math.floor(x)+':'+Math.floor(z))))for(const id of this.cells.get(key)??[])
      for(const level of heights){
        const h=(p[1]+q[1])/2+level,ends:number[]=[]
        for(let k=0;k<3;k++){
          const i=9*id+3*k,j=9*id+3*((k+1)%3),s=c[i+1]-h,t=c[j+1]-h
          if(s>0===t>0)continue
          const f=s/(s-t)
          ends.push(c[i]+f*(c[j]-c[i]),c[i+2]+f*(c[j+2]-c[i+2]))
        }
        if(ends.length<4)continue
        const ex=ends[2]-ends[0],ez=ends[3]-ends[1],d=dx*ez-dz*ex
        if(Math.abs(d)<1e-9)continue
        const u=ends[0]-p[0],v=ends[1]-p[2],t=(u*ez-v*ex)/d,s=(u*dz-v*dx)/d
        if(t>=0&&t<=1&&s>=0&&s<=1)return this.names[id]+' at '+level+' m'
      }
  }
}

const enters=(from:Point,p:WalkPose)=>westRooms.some(r=>r.crossing(from,p,true))||!!portals.crossing(from,p,true)||
  service.stations.some(s=>sourceEast.crossing(from,[p.x,p.y,p.z],true,s.id))
// Some western rooms start their way on the map up to 20 m from the door itself, so the nearest open door gives the name.
const doors=service.stations.flatMap(s=>doorsAt(s.id).map(d=>({name:s.fi+' '+d.label,station:s.id,at:d.at[0]})))
const closed=new Set(portals.doors.filter(d=>!portals.canEnter(d.entrance)).map(d=>d.threshold))
const open=city.thresholds.filter(door=>!closed.has(door)).map(door=>{
  const far=({at:[x,,z]}:typeof doors[number])=>Math.hypot(x-door.point[0],z-door.point[2])
  const {name,station}=doors.reduce((a,b)=>far(b)<far(a)?b:a)
  return {door,name,station}
})
if(open.length!==doors.length)throw Error(open.length+' door lines for '+doors.length+' doors')
const rows=open.filter((r,i)=>i%parts===part-1&&(!only||r.name.startsWith(only)))
const bad:string[]=[]

for(const {name,station,door} of rows){
  const {point:[x,y,z],outward,halfWidth,secondOffset}=door
  await city.streets([[x,y,z]],1)
  const s=Math.sin(outward),c=Math.cos(outward),faults:string[]=[],notes:string[]=[]
  const place=(out:number,side:number):WalkPose=>{
    const u=x+out*s+side*c,v=z-out*c+side*s
    return {x:u,y:ground.surface(u,v,y).y,z:v,bearing:0,pitch:0}
  }
  const free=(p:WalkPose)=>!ground.surface(p.x,p.z,y).blocked&&Math.abs(p.y-y)<1.2
  const out=(p:WalkPose)=>(p.x-x)*s-(p.z-z)*c
  // Straight in, across the usable width, and out again. A post between two leaves may stand in the middle.
  const exits=doorsAt(station),{j:room}=city.arrive(station,0)
  for(const middle of secondOffset===undefined?[0]:[0,secondOffset]){
    let places=0,ways=0
    const beside=(middle?'second opening ':'')
    for(const f of [-.95,-.5,0,.5,.95])for(const step of [.02,.09]){
      const p=place(1.2,middle+f*(halfWidth-.22))
      let inside=false,stopped=false
      while(!inside&&!stopped&&out(p)>-2.5){
        const from:Point=[p.x,p.y,p.z]
        stopped=!ground.move(p,-step*s,step*c)
        inside=!stopped&&enters(from,p)
      }
      if(!inside&&!stopped)faults.push(beside+'walks past the door '+(f*halfWidth).toFixed(1)+' m from its middle')
      if(!inside)continue
      places++
      for(let k=0;k*step<.5&&room.move(p,-step*s,step*c);k++);
      let street=false,free=true
      while(free&&out(p)<1){
        const from:Point=[p.x,p.y,p.z]
        free=street?ground.move(p,step*s,-step*c):room.move(p,step*s,-step*c)
        street||=free&&exits.some(d=>d.leaves(from,p))
      }
      if(street&&!free)faults.push(beside+'holds people on the street at '+out(p).toFixed(1)+'/'+(f*halfWidth).toFixed(1))
      if(street)ways++
    }
    if(places<4)faults.push(beside+'lets people in at '+places+' of 10 tries')
    else if(ways<4)faults.push(beside+'lets people out at '+ways+' of '+places+' tries')
  }
  // The walls take nothing from the width that the pavement leaves open, straight or at a slant.
  // Whoever comes at a slant may touch what is drawn beside the door with a shoulder.
  const openings=openingPoints(door),around=reach+Math.abs(secondOffset??0),faces=new Faces(city.models,[x,y,z],around)
  const touches=(p:WalkPose)=>Array.from({length:48},(_,k)=>k*Math.PI/24).some(a=>
    faces.through([p.x,p.y,p.z],[p.x+.35*Math.cos(a),p.y,p.z+.35*Math.sin(a)],shoulders))
  const enter=(side:number,lean:number)=>{
    const p=place(1.5,side+lean*1.5),end=place(-.3,side-lean*.3),dx=(end.x-p.x)/45,dz=(end.z-p.z)/45
    for(let k=0;k<45;k++){
      const from:Point=[p.x,p.y,p.z]
      if(!ground.move(p,dx,dz))return lean&&touches(p)?'touches the frame':'stopped at '+out(p).toFixed(1)
      if(enters(from,p))return 'in'
    }
    return Math.abs(p.y-y)<.4?'past':'on another level'
  }
  const lost:string[]=[],slips:string[]=[]
  for(const middle of secondOffset===undefined?[0]:[0,secondOffset]){
    for(const f of [-.95,-.5,0,.5,.95])for(const lean of [-.6,0,.6]){
      const side=middle+f*(halfWidth-.24)
      ground.passageContact=city.pavement
      const before=enter(side,lean)
      ground.passageContact=walls
      const now=enter(side,lean)
      if(before==='in'&&now!=='in'&&now!=='touches the frame')lost.push(f+'/'+lean+' '+now)
    }
    for(const sign of [-1,1])for(let far=halfWidth-.2;far<halfWidth+.57;far+=.05)
      if(enter(middle+sign*far,0)==='past')slips.push((middle+sign*far).toFixed(2))
  }
  if(lost.length)faults.push('walls refuse '+lost.length+' ways in: '+lost.slice(0,6).join(', '))
  if(slips.length)faults.push('people slip in beside the door at '+slips.join(' '))
  // Everywhere on the street around the door.
  const start=[[1.5,0],[3,0],[2,1.5],[2,-1.5],[1,0]].map(([o,side])=>place(o,side)).find(free)
  const seen=new Set<string>(),queue=start?[start]:[],through=new Map<string,string[]>()
  const key=(p:WalkPose)=>Math.round((p.x-x)/grid)+','+Math.round((p.z-z)/grid)+','+Math.round((p.y-y)/.8)
  let away=false,entered=false
  if(start)seen.add(key(start))
  // The leaves of an open door may be drawn across its usable width.
  const inside=(...both:WalkPose[])=>both.every(q=>Math.abs(out(q))<.6&&
    openings.some(([u,,w])=>Math.abs((q.x-u)*c+(q.z-w)*s)<=halfWidth-.22))
  for(const at of queue)for(const [u,v] of [[grid,0],[-grid,0],[0,grid],[0,-grid]]){
    const p={...at},from:Point=[at.x,at.y,at.z]
    if(!ground.move(p,u,v))continue
    if(enters(from,p)){entered=true;continue}
    away||=Math.hypot(p.x-x,p.z-z)>4
    if(openings.every(([u,,w])=>Math.max(Math.abs(p.x-u),Math.abs(p.z-w))>reach)||Math.abs(p.y-y)>2.2)continue
    const wall=inside(at,p)?undefined:faces.through(from,[p.x,p.y,p.z])
    if(wall){
      const row=through.get(wall)??[]
      row.push([out(p),(p.x-x)*c+(p.z-z)*s,p.y-y].map(v=>v.toFixed(1)).join('/'))
      through.set(wall,row)
    }
    if(seen.has(key(p)))continue
    seen.add(key(p))
    queue.push(p)
  }
  // A way that somebody finds along the street can also be walked, there and back.
  if(start){
    const person={...start},street:OnFoot<undefined>={person,clock:0,walking:true,direction:0,station:undefined,traffic:true,
      move:(p,dx,dz)=>ground.move(p,dx,dz),advance:()=>{},lift:()=>undefined}
    const goal:Door={entrance:'street',label:'street',leaves:(_,p)=>Math.hypot(p.x-x,p.z-z)>14,
      at:Array.from({length:208},(_,i):Point=>[x+15*Math.sin(outward+i*Math.PI/8),y+(Math.floor(i/16)-6)*.9,z-15*Math.cos(outward+i*Math.PI/8)])}
    const way=scout(street,[start.x,start.y,start.z],[goal],'any').ways.get('street')
    const path=way?.legs.flatMap(leg=>leg.kind==='walk'?leg.path:[])??[]
    if(!path.length)faults.push('no way along the street')
    for(const [name,points] of [['out',path],['back',path.toReversed()]] as const){
      const p={...start}
      if(points.length)[p.x,p.y,p.z]=points[0]
      for(const [u,,w] of points.slice(1)){
        const n=Math.max(1,Math.ceil(Math.hypot(u-p.x,w-p.z)/.05)),dx=(u-p.x)/n,dz=(w-p.z)/n
        let k=0
        while(k<n&&ground.move(p,dx,dz))k++
        if(k===n)continue
        faults.push('the way along the street sticks on the way '+name+' at '+[out(p),(p.x-x)*c+(p.z-z)*s,p.y-y].map(v=>v.toFixed(1)).join('/'))
        break
      }
    }
  }
  if(!away)faults.push('the pavement leads nowhere')
  if(!entered)faults.push('nobody on the street finds the way in')
  const thin=[...through.values()].flat().length<3
  for(const [wall,steps] of through)(thin?notes:faults).push(steps.length+' steps through '+wall+', out/side/up '+steps.slice(0,5).join(' '))
  if(faults.length)bad.push(name)
  console.log(name+':',faults.length?[...new Set(faults)].join('; '):['ok',...notes].join(', but '))
}
console.log(rows.length+' doors, '+bad.length+' with faults')
if(!rows.length||bad.length)process.exit(1)
