// Feed Neighbours' existing life batches. All measurements here are in Tripla's
// local frame. The city owns both the slab and the separate platform ramps.
import {Frustum,Matrix4,Sphere} from 'three'

const c=Math.cos(.233),s=Math.sin(.233)
const world=(u,v)=>({x:-700+c*u+s*v,z:-3133-s*u+c*v})
const east=p=>(p.x+700)*c-(p.z+3133)*s
const south=p=>(p.x+700)*s+(p.z+3133)*c
const facing=(du,dv)=>.233+Math.atan2(-du,-dv)
const clamp=x=>Math.min(1,Math.max(0,x))

// Closed walks. The two sides of each zebra turn onto the end of the
// boarding island outside the rail envelope. The door leaves stay closed.
const walks=[
  [7,1.31,[[1,-60.6],[2,-51],[-7,-39],[-13,-34],[-12.6,-27],[-12.6,-3.65],[-5,-3.65],
    [-4,-2.65],[-11.6,-2.65],[-11.6,-25],[-6,-38],[4,-50],[4,-60.6]]],
  [9,1.45,[[42,-60.6],[40,-52],[16,-43],[8,-35],[5,-26],[-18,-23],[-53,-30],
    [-71,-39],[-71,-44.3],[-69,-44.3],[-69,-39],[-52,-32],[-18,-25],
    [3,-28],[7,-38],[16,-45],[40,-54],[45,-60.6]]],
  [6,1.18,[[48,-60.6],[49,-48],[53,-37],[51,-26],[35,-24],[13,-26],[9,-39],
    [10,-49],[6,-57],[6,-60.6],[8,-60.6],[12,-50],[11,-39],[15,-28],
    [35,-26],[49,-28],[51,-37],[47,-48],[46,-60.6]]],
  [5,1.37,[[-12.2,6.6],[-5,6.6],[-4,5.6],[-11.3,5.6],[-11.3,20.6],
    [6,24.8],[36,25],[57,24.8],[58,26],[34,26],[6,25.9],[-12.2,21.6]]],
  [5,1.26,[[-73,-44.3],[-73,-39],[-93,-31],[-133,-27],[-144,-18],
    [-135,-17],[-119,-23],[-92,-29],[-72,-38],[-72,-44.3]]]
]

function circuit(points){
  let length=0
  const legs=points.map(([u,v],i)=>{
    const [x,z]=points[(i+1)%points.length],d=Math.hypot(x-u,z-v)
    length+=d
    return {u,v,du:(x-u)/d,dv:(z-v)/d,start:length-d,end:length}
  })
  return {length,at(distance){
    const leg=legs.find(l=>distance<l.end)??legs[0]
    const {u,v,du,dv,start}=leg
    return {u:u+du*(distance-start),v:v+dv*(distance-start),yaw:facing(du,dv)}
  }}
}

// Road boundaries are columns 3/4 and 9/10. Blend through the lane
// drops under the zebra paint. Centre narrow tapers before the last bend.
function lane(rows,u,dir){
  const n=u-rows[0][0],i=Math.floor(n),k=dir<0?3:9
  const at=j=>rows[i][j]+(rows[i+1][j]-rows[i][j])*(n-i)
  const left=at(k),width=at(k+1)-left
  const split=clamp((u+17)/12)
  const fraction=dir<0?.25+split*clamp((70-u)/10)/4:.5+split/4
  return left+width*(.5+(fraction-.5)*clamp((width-4.1)/1.4))
}

export function createVaihto(paths,ground){
  if(!paths.pasila||!ground.pasila)return null
  const {rows,crossings}=paths.pasila
  const low=rows[0][0]+4,high=rows.at(-1)[0]-4
  const stripes=Object.values(crossings).map(line=>line[Math.floor(line.length/2)][0])
  const people=[],cars=[]
  for(const [count,pace,points] of walks){
    const path=circuit(points)
    for(let i=0;i<count;i++){
      const distance=path.length*(i+.22+.13*Math.sin(i*12.3+count))/count
      people.push({id:13700000+people.length,path,pace,distance,...path.at(distance)})
    }
  }
  for(const [dir,u] of [[-1,53],[-1,-57],[-1,-169],[1,-193],[1,-86],[1,21]]){
    cars.push({id:13701000+cars.length,dir,u,speed:6,active:true})
  }

  const frustum=new Frustum(),matrix=new Matrix4(),bubble=new Sphere()
  function visible(u,v,y,radius){
    const {x,z}=world(u,v)
    bubble.center.set(x,y+.9,z)
    bubble.radius=radius
    return frustum.intersectsSphere(bubble)
  }
  function roadVisible(u,dir){
    const v=lane(rows,u,dir),{x,z}=world(u,v)
    return visible(u,v,ground.pasila.surface(x,z).y,4)
  }
  function step(dt,trams,walker){
    for(const p of people){
      const distance=(p.distance+p.pace*dt)%p.path.length
      const next=p.path.at(distance)
      // Let a car already committed to the crossing clear it first.
      const dir=p.v<0?-1:1
      const before=dir<0?[-13.2,-4.35]:[8.55,14.4]
      const entering=before.some(b=>(p.v-b)*(next.v-b)<=0&&p.v!==next.v)
      if(entering&&Math.abs(p.u+12)<1&&cars.some(a=>a.active&&a.dir===dir&&Math.abs(a.u-p.u)<5)){
        p.speed=0
        continue
      }
      const turn=next.yaw-p.yaw
      next.yaw=p.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*7)
      Object.assign(p,next,{speed:p.pace,distance})
    }
    for(const a of cars){
      const {dir,u}=a,start=dir<0?high:low,end=dir<0?low:high
      if(!a.active){
        if(roadVisible(start,dir)||cars.some(b=>b.active&&b.dir===dir&&Math.abs(b.u-start)<50))continue
        Object.assign(a,{u:start,active:true,speed:5})
        continue
      }
      let gap=(end-u)*dir
      if(gap<.01&&!roadVisible(end,dir)){a.active=false;continue}
      for(const b of cars){
        const ahead=(b.u-u)*dir
        if(b.active&&b.dir===dir&&ahead>0)gap=Math.min(gap,ahead-7)
      }
      for(const p of people){
        if(Math.abs(p.u+12)>1||!(dir<0?p.v>=-16&&p.v<=-2.1:p.v>=5&&p.v<=17))continue
        const ahead=(-12-u)*dir
        if(ahead>4)gap=Math.min(gap,ahead-6.5)
      }
      if(walker){
        const w=east(walker),ahead=(w-u)*dir
        if(ahead>0&&ahead<25&&w>=low&&w<=high&&Math.abs(south(walker)-lane(rows,w,dir))<1.85&&
          Math.abs(walker.y-ground.pasila.surface(walker.x,walker.z).y)<1.5)
          gap=Math.min(gap,ahead-4)
      }
      let target=7.6
      for(const x of stripes){
        const ahead=(x-u)*dir
        if(ahead< -4||ahead>24)continue
        target=Math.min(target,6)
        for(const t of trams){
          if(Math.abs(t.y-31)>5||Math.abs(south(t))>6)continue
          const du=east(t)-x
          if(Math.abs(du)<21+Math.abs(t.speed||0)*1.5){
            target=3.5
            if(ahead>4&&t.doors>.05)gap=Math.min(gap,ahead-6)
          }
        }
      }
      target=Math.min(target,Math.sqrt(6*Math.max(0,gap)))
      a.braking=target<a.speed-.1||target<.1
      a.speed=Math.min(target,a.speed+1.6*dt)
      a.u+=dir*Math.min(Math.max(0,gap),a.speed*dt)
    }
  }

  return {update({dt,camera,trams=[],walker,people:out,cars:vehicles}){
    const focus=camera.position
    if((focus.x+700)**2+(focus.z+3133)**2>500**2)return
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(let t=dt>0&&dt<=1?dt:0;t>0;t-=1/15)step(Math.min(t,1/15),trams,walker)
    function emit(a,u,v,yaw,car){
      const {x,z}=world(u,v),d=(focus.x-x)**2+(focus.z-z)**2
      if(!visible(u,v,31,car?8:4))return
      const deck=ground.pasila.surface(x,z)
      if(!deck||deck.blocked)return
      const hit=car?deck:ground.surface(x,z,deck.y)
      if(hit.blocked||Math.abs(hit.y-deck.y)>.4)return
      const actor={id:a.id,x,z,y:hit.y,yaw,d,speed:a.speed??a.pace}
      if(car)vehicles.push({...actor,type:'car',braking:a.braking})
      else out.push({...actor,pose:actor.speed?'walk':'stand'})
    }
    for(const p of people)emit(p,p.u,p.v,p.yaw,false)
    for(const a of cars)if(a.active){
      const v=lane(rows,a.u,a.dir)
      emit(a,a.u,v,facing(a.dir,lane(rows,a.u+a.dir,a.dir)-v),true)
    }
  }}
}
