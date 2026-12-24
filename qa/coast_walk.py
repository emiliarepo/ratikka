"""Walk the stations of the coast line with the player's own movement.

Every platform must lead to a street, every way out to a platform. Stairs are walked up and down,
and lifts are ridden both ways. Here and at Helsinki, people must get from the platform through the
doors of a train and back, on every track that takes passengers. Little is drawn, so a software
renderer gives the same answer."""
from json import dumps

SETUP = """async()=>{
  const {coastPlan}=await import('/stations/rail/coast-plan.js')
  const {walked}=await import('/stations/rail/coast-clearance.js')
  const {Box3,InstancedMesh,Matrix4,Triangle,Vector3}=await import('three')
  const app=window.player,{stage}=app,{ground}=app.game,{rata}=stage.paths,STEP=.5,ROOM=26,NEAR=3.5
  app.loading=true
  const flat=(a,b)=>Math.hypot(a[0]-b[0],a.at(-1)-b.at(-1))
  const nearest=(p,a,b)=>{
    const dx=b[0]-a[0],dz=b.at(-1)-a.at(-1),t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p.at(-1)-a.at(-1))*dz)/(dx*dx+dz*dz||1)))
    return Math.hypot(a[0]+t*dx-p[0],a.at(-1)+t*dz-p.at(-1))
  }
  const sides=rim=>rim.map((a,i)=>[a,rim[(i+1)%rim.length]])
  const inside=(rim,[x,z])=>sides(rim).filter(([a,b])=>(a.at(-1)>z)!==(b.at(-1)>z)&&
    x<(b[0]-a[0])*(z-a.at(-1))/(b.at(-1)-a.at(-1))+a[0]).length%2===1
  const place=p=>({x:p[0],y:p[1],z:p[2]}),spot=p=>[p.x,p.y,p.z]
  // Take small steps along a line. Return where someone is stopped, or nothing.
  const walk=(p,line)=>{
    for(const [a,b] of line.slice(1).map((b,i)=>[line[i],b]))for(let k=1,n=Math.ceil(flat(a,b)/.25);k<=n;k++){
      const x=a[0]+(b[0]-a[0])*k/n,z=a.at(-1)+(b.at(-1)-a.at(-1))*k/n
      if(!ground.move(p,x-p.x,z-p.z)||Math.hypot(p.x-x,p.z-z)>.3)return `stopped at ${spot(p).map(v=>v.toFixed(1))}`
    }
  }
  // Glass, railings and masts are drawn, but only some of them stop the player's movement.
  // Keep the upright triangles near some places, so that the walk below can go around them.
  const OWN=new Set(['platform','passage','steps','lift']),LOW=.35,HIGH=1.8,BODY=.15
  const upright=(x0,x1,z0,z1)=>{
    const cells=new Map(),m=new Matrix4(),part=new Matrix4(),n=new Vector3(),u=new Vector3()
    const look=mesh=>{
      const {index,attributes:{position}}=mesh.geometry,count=index?index.count:position.count
      const name=mesh.name||mesh.parent?.name||mesh.type
      for(let k=0;k<(mesh instanceof InstancedMesh?mesh.count:1);k++){
        m.copy(mesh.matrixWorld)
        if(mesh instanceof InstancedMesh){mesh.getMatrixAt(k,part);m.multiply(part)}
        for(let i=0;i<count;i+=3){
          const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(m))
          const xs=[a.x,b.x,c.x],zs=[a.z,b.z,c.z],left=Math.min(...xs),right=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs)
          if(right<x0||left>x1||south<z0||north>z1)continue
          n.subVectors(b,a).cross(u.subVectors(c,a))
          if(Math.abs(n.y)>.9*n.length())continue
          const t=new Triangle(a,b,c)
          t.name=name
          for(let p=Math.floor(left);p<=Math.floor(right);p++)for(let q=Math.floor(north);q<=Math.floor(south);q++){
            const key=p+','+q,row=cells.get(key)
            if(row)row.push(t);else cells.set(key,[t])
          }
        }
      }
    }
    let scene=ground.rata.group
    while(scene.parent)scene=scene.parent
    scene.updateMatrixWorld(true)
    const visit=o=>{
      if(!o.visible)return
      // The ground stops the player by itself. Where a station cuts it, only the shader leaves it out.
      if(o.isMesh&&o.geometry.attributes.position&&!/^maa /i.test(o.name||o.parent?.name))look(o)
      for(const child of o.children)visit(child)
    }
    visit(scene)
    const box=new Box3()
    // What stands between two places next to each other, at the height of a body.
    return (a,b,high=HIGH,half=BODY)=>{
      // On stairs the next step rises before the feet. On a level floor a low bar is in the way too.
      box.min.set(Math.min(a[0],b[0])-half,Math.min(a[1],b[1])+(Math.abs(a[1]-b[1])<.02?.2:LOW),Math.min(a[2],b[2])-half)
      box.max.set(Math.max(a[0],b[0])+half,Math.max(a[1],b[1])+high,Math.max(a[2],b[2])+half)
      for(let p=Math.floor(box.min.x);p<=Math.floor(box.max.x);p++)for(let q=Math.floor(box.min.z);q<=Math.floor(box.max.z);q++)
        for(const t of cells.get(p+','+q)??[])if(box.intersectsTriangle(t))return t.name
    }
  }
  window.coastWalk={names:coastPlan.map(s=>s.name),async check(name){
    const station=coastPlan.find(s=>s.name===name),faults=[],links=[]
    const decks=station.decks.map(id=>rata.islands.find(i=>i.ids.includes(id)))
    // The height of a place, or of the platform beside it.
    const corners=decks.flatMap(d=>d.points)
    const level=p=>p[2]??corners.reduce((a,b)=>flat(b,p.slice(0,2))<flat(a,p.slice(0,2))?b:a)[1]
    // The plans give x, z and sometimes a height.
    const raised=p=>[p[0],level(p),p[1]]
    const floors=walked(station,decks,level).map(({outline,floor})=>({outline,floor,
      x0:Math.min(...outline.map(p=>p[0]))-ROOM,x1:Math.max(...outline.map(p=>p[0]))+ROOM,
      z0:Math.min(...outline.map(p=>p[1]))-ROOM,z1:Math.max(...outline.map(p=>p[1]))+ROOM}))
    const x0=Math.min(...floors.map(f=>f.x0)),x1=Math.max(...floors.map(f=>f.x1)),z0=Math.min(...floors.map(f=>f.z0)),z1=Math.max(...floors.map(f=>f.z1))
    for(const f of [.1,.5,.9])await stage.city.prepare({x:x0+(x1-x0)*f,z:z0+(z1-z0)*f,tx:0,tz:1},()=>{},true)
    if(stage.city.failed.size)throw Error('Tiles failed at '+name)
    const rails=rata.lines.flatMap(l=>l.points.slice(1).map((b,i)=>[l.points[i],b]))
      .filter(([a,b])=>Math.max(a[0],b[0])>x0&&Math.min(a[0],b[0])<x1&&Math.max(a[2],b[2])>z0&&Math.min(a[2],b[2])<z1)
    // Stand in the middle, so that all of the station is drawn.
    stage.lens.fly({x:(x0+x1)/2,y:corners[0][1]+30,z:(z0+z1)/2,pitch:-.4,yaw:0,fov:62})
    for(let i=0;i<4;i++)stage.frame(1/30,{})
    const between=upright(x0,x1,z0,z1),open=new Map()
    stage.lens.free=null
    const rim=new Set(station.walks?.map(w=>w.id).filter(id=>!id.startsWith('platform')))
    const memo=new Map(),near=(x,z,room)=>{
      const key=`${Math.round(x*2)},${Math.round(z*2)},${room}`
      if(!memo.has(key))memo.set(key,{
        own:floors.some(f=>x>f.x0&&x<f.x1&&z>f.z0&&z<f.z1&&(inside(f.outline,[x,z])||sides(f.outline).some(([a,b])=>nearest([x,z],a,b)<room))),
        rails:rails.filter(([a,b])=>nearest([x,z],a,b)<2),
        // The edge of a platform.
        edge:rails.some(([a,b])=>nearest([x,z],a,b)<3)})
      return memo.get(key)
    }
    const lattice=v=>Math.round(v/STEP)*STEP,steps=new Map(),stops=[]
    // The places one step away from a place. Every search shares them.
    const around=([x,y,z])=>{
      const key=[x,y,z].map(v=>Math.round(v*4)).join()
      let row=steps.get(key)
      if(row)return row
      steps.set(key,row=[])
      for(const [dx,dz] of [[STEP,0],[-STEP,0],[0,STEP],[0,-STEP]]){
        const p={x,y,z}
        if(!ground.move(p,dx,dz)||Math.hypot(p.x-x-dx,p.z-z-dz)>.05){
          // Someone on a bridge or a landing needs a railing where the floor ends.
          const here=ground.surface(x,z,y),there=ground.surface(x+dx,z+dz,y)
          if(rim.has(here.id)&&there.y<y-.7&&!near(x,z,NEAR).edge&&!station.shafts?.some(s=>Math.hypot(s.at[0]-x-dx,s.at[1]-z-dz)<1.7)&&!between([x,y,z],[x+1.6*dx,y,z+1.6*dz],1.2,.05))open.set([x,y,z].map(v=>Math.round(v/3)).join(),[x,y,z,here.id])
        }else{
          const thing=between([x,y,z],spot(p))
          if(thing)stops.push([x,y,z,thing]);else row.push([x+dx,p.y,z+dz])
        }
      }
      return row
    }
    // Everywhere someone gets to on foot, near the station and without stepping on the tracks.
    const flood=(from,room)=>{
      const seen=new Set(),queue=[from],key=p=>p.map((v,i)=>Math.round(v/(i===1?1.5:STEP))).join()
      // Begin on the common grid, at a corner that can be reached.
      for(const x of [lattice(from[0]),lattice(from[0])+STEP,lattice(from[0])-STEP])for(const z of [lattice(from[2]),lattice(from[2])+STEP,lattice(from[2])-STEP]){
        const p=place(from)
        if(ground.move(p,x-p.x,z-p.z)&&Math.hypot(p.x-x,p.z-z)<.05&&!between(from,spot(p)))queue.push([x,p.y,z])
      }
      queue.forEach(p=>seen.add(key(p)))
      for(const here of queue.length>1?queue.slice(1):queue)grow(here)
      function grow(here){
        const rest=[here]
        for(const at of rest)for(const p of around(at)){
          if(seen.has(key(p)))continue
          const by=near(p[0],p[2],room)
          if(!by.own||by.rails.some(([a])=>p[1]<a[1]+.35&&p[1]>a[1]-1.5))continue
          seen.add(key(p));queue.push(p);rest.push(p)
        }
      }
      return queue
    }
    for(const {id,line} of [...(station.walks??[]).filter(w=>w.steps),...(station.ways??[]).map(w=>({id:w.id,line:[w.top,w.foot]}))]){
      const ends=[]
      for(const path of [line.map(raised),line.map(raised).reverse()]){
        const [x,y,z]=path[0],p={x,y:ground.surface(x,z,y+.2).y,z},from=spot(p),stop=walk(p,path)
        if(stop)faults.push(`stairs ${id} ${stop}`);else ends.push([from,spot(p)])
      }
      if(ends.length===2)links.push(ends[0])
    }
    const cabins=[]
    for(const lift of station.shafts??[]){
      const [x,z]=lift.at,d=flat(lift.at,lift.door),u=(lift.door[0]-x)/d,v=(lift.door[1]-z)/d,back=lift.sameSide?1:-1
      const outside=(y,side)=>{
        const p={x:x+side*u*1.75-v*.22,y,z:z+side*v*1.75+u*.22}
        p.y=ground.surface(p.x,p.z,y+.3).y
        return spot(p)
      }
      const low=outside(lift.lower??level(lift.at),back),high=outside(lift.upper??level(lift.at),1)
      const ride=()=>{for(let i=0;i<2700;i++)ground.rata.advanceStreetLifts(p,1/30)}
      let p
      for(const [from,to] of [[low,high],[high,low]]){
        p=place(from)
        if(ground.rata.lift(p,true)?.handled)ride()
        let stop=walk(p,[from,[x-v*.22,z+u*.22]])
        for(let i=0;i<3&&!stop&&Math.abs(p.y-to[1])>.3;i++){ground.rata.lift(p,true);ride()}
        stop??=walk(p,[spot(p),to])??(Math.abs(p.y-to[1])>.35?`ends at height ${p.y.toFixed(1)}`:undefined)
        if(stop){faults.push(`lift ${lift.id} from ${from[1].toFixed(1)} m ${stop}`);break}
        if(to===low){links.push([low,high]);cabins.push([lift,low,high])}
      }
      // The floor before the doors, and what stands on it. Doors are 1.3 m wide.
      for(const [at,side,end] of [[low,back,'lower'],[high,1,'upper']]){
        const free=out=>[-1,1].map(way=>{
          const p={x:x+side*u*out,y:at[1],z:z+side*v*out}
          let wide=0
          for(;wide<1.5;wide+=.1){
            const from=spot(p)
            if(!ground.move(p,-way*v*.1,way*u*.1)||between(from,spot(p),HIGH,.02))break
          }
          return wide
        }).reduce((a,b)=>a+b)
        const wide=[1.6,2,2.4].map(free)
        if(wide.some((w,i)=>w<(i?1.3:1)))faults.push(`lift ${lift.id}, ${end} door: the way out is ${wide.map(w=>w.toFixed(1)).join(', ')} m wide`)
        const line=[1.5,1.9,2.3].map(out=>[x+side*u*out,at[1],z+side*v*out])
        const thing=[-.3,0,.3].map(r=>line.slice(1).map((b,i)=>between(...[line[i],b].map(p=>[p[0]-v*r,p[1],p[2]+u*r]))).find(Boolean)).filter(Boolean)
        if(thing.length)faults.push(`lift ${lift.id}, ${end} door: ${[...new Set(thing)]} in the way`)
      }
    }
    // The ways out: the open ends of rooms that no other room continues, and the ends of the paths.
    const ways=[]
    for(const room of station.rooms??[])for(const [i,open] of Object.entries(room.open??{})){
      const a=room.rim[+i],b=room.rim[(+i+1)%room.rim.length],m=a.map((n,k)=>(n+b[k])/2),l=flat(a,b)
      // A lift stands behind some openings. It is ridden below.
      if(open!==true||station.shafts?.some(s=>flat(s.at,m)<2.5)||station.rooms.some(r=>r!==room&&sides(r.rim).some(([p,q])=>nearest(m,p,q)<.2)))continue
      const u=(b[2]-a[2])/l,v=(a[0]-b[0])/l,side=inside(room.rim,[m[0]+u*.2,m[2]+v*.2])?-1:1
      ways.push([room.id,[m[0]+side*u*3,m[1],m[2]+side*v*3]])
    }
    for(const {id,line} of (station.walks??[]).filter(w=>!w.dug||!w.steps))for(const p of [line[0],line.at(-1)].map(raised))
      if(!station.shafts?.some(s=>flat(s.at,p)<2.5))ways.push([id,p])
    const reached=new Set(),linked=new Set(),starts=[]
    for(const [n,deck] of decks.entries()){
      const mid=[0,2].map(k=>deck.points.reduce((s,p)=>s+p[k],0)/deck.points.length)
      const corners=deck.points.map(p=>{
        const d=flat(p,mid),x=p[0]+(mid[0]-p[0])*2.5/d,z=p[2]+(mid[1]-p[2])*2.5/d,hit=ground.surface(x,z,p[1]+.3)
        return hit&&!hit.blocked&&hit.kind==='platform'&&Math.abs(hit.y-p[1])<.3&&[x,hit.y,z]
      }).filter(Boolean),start=corners[0]
      if(!start){faults.push(`platform ${n+1}: no place to stand`);continue}
      starts.push([n,start,corners])
    }
    // Most ways out are right beside the station. Look further around it only for the others.
    for(const room of [NEAR,ROOM])for(const [n,start,corners] of starts){
      if(room===ROOM&&reached.size===ways.length&&linked.has(n))continue
      const places=flood(start,room),at=p=>places.some(q=>flat(p,q)<1.1&&Math.abs(p[1]-q[1])<1)
      // Nothing may cut a platform in two, even where another way leads around it.
      if(room===NEAR){
        const cut=corners.filter(p=>!places.some(q=>flat(p,q)<4&&Math.abs(p[1]-q[1])<1))
        if(cut.length)faults.push(`platform ${n+1}: nobody can walk from ${start.map(v=>v.toFixed(1))} to ${cut.length} of its ${corners.length} corners, such as ${cut[0].map(v=>v.toFixed(1))}`)
      }
      // Go on from the other end of the stairs and lifts that work.
      for(let more=true;more;){
        more=false
        for(const link of links)for(const [a,b] of [link,[...link].reverse()])if(at(a)&&!at(b)){for(const p of flood(b,room))places.push(p);more=true}
      }
      for(const [i,[,p]] of ways.entries())if(at(p))reached.add(i)
      // The street belongs to the city, and not to the station.
      if(places.some(([x,y,z])=>!OWN.has(ground.surface(x,z,y).kind)))linked.add(n)
    }
    // Both ends of a lift must lead on to a platform or the street without this lift.
    for(const [lift,...ends] of cabins)for(const [k,end] of ends.entries()){
      const goals=[...ways.map(w=>w[1]),...starts.map(s=>s[1])]
      let on=false
      for(const room of [NEAR,ROOM]){
        const places=flood(end,room),at=p=>places.some(q=>flat(p,q)<1.1&&Math.abs(p[1]-q[1])<1)
        for(let more=true;more&&!(on=goals.some(at));){
          more=false
          for(const link of links)if(link[0]!==ends[0]||link[1]!==ends[1])
            for(const [a,b] of [link,[...link].reverse()])if(at(a)&&!at(b)){for(const p of flood(b,room))places.push(p);more=true}
        }
        if(on)break
      }
      if(!on)faults.push(`lift ${lift.id}: nobody gets away from the ${k?'upper':'lower'} door`)
    }
    // Ground that nobody cut away stands on some floors. People walk through it, so only its height tells.
    const heaps=[],cut=new Map()
    for(const f of floors)for(let x=Math.ceil((f.x0+ROOM)*4)/4;x<f.x1-ROOM;x+=.25)for(let z=Math.ceil((f.z0+ROOM)*4)/4;z<f.z1-ROOM;z+=.25){
      if(!inside(f.outline,[x,z]))continue
      const key=Math.floor(x/192)+'_'+Math.floor(z/192),tile=ground.tiles.get(key)
      if(!tile)continue
      if(!cut.has(key))cut.set(key,ground.rata.fitGround(tile).removed)
      const y=ground.surface(x,z,f.floor(x,z)+.2),i=Math.floor(x-tile.x),k=Math.floor(z-tile.z),u=x-tile.x-i,v=z-tile.z-k
      const h=(a,b)=>tile.h[(k+b)*193+i+a]/100
      const top=u+v<=1?h(0,0)+u*(h(1,0)-h(0,0))+v*(h(0,1)-h(0,0)):h(1,1)+(1-u)*(h(0,1)-h(1,1))+(1-v)*(h(1,0)-h(1,1))
      if(OWN.has(y.kind)&&top>y.y+.15&&top<y.y+2.2&&!cut.get(key)(x,z))heaps.push([x,y.y,z,top-y.y])
    }
    if(heaps.length>2)faults.push(`ground stands on ${heaps.length} places of the floor, up to ${heaps.reduce((m,p)=>Math.max(m,p[3]),0).toFixed(1)} m high: ${heaps.filter((_,i)=>i%Math.ceil(heaps.length/6)===0).map(p=>p.map(v=>v.toFixed(1)).join(' ')).join(' | ')}`)
    if(open.size)faults.push(`no railing at ${open.size} places: ${[...open.values()].slice(0,12).map(([x,y,z,id])=>[...[x,y,z].map(v=>v.toFixed(1)),id].join(' ')).join(' | ')}`)
    for(const [n] of starts)if(!linked.has(n))faults.push(`platform ${n+1}: no way to the street`)
    for(const [i,[id,p]] of ways.entries())if(!reached.has(i)){
      // What stopped people near it.
      const things=new Set(stops.filter(q=>flat(p,q.slice(0,3))<8&&Math.abs(p[1]-q[1])<3).map(q=>q[3]))
      faults.push(`no platform leads to ${id} at ${p.map(v=>v.toFixed(1))}${things.size?', with '+[...things].join(' and ')+' in the way':''}`)
    }
    return {faults,ways:ways.length,links:links.length}
  }}
  return window.coastWalk.names
}"""

DOORS = """async()=>{
  const {interior}=await import('/vehicles/stock.js'),{trainStock}=await import('/vehicles/train-type.js')
  const {Box3,InstancedMesh,Matrix4,Triangle,Vector3}=await import('three')
  const app=window.player,{stage}=app,names=new Set(['Helsinki',...window.coastWalk.names])
  // Where each train stands. Routes that share a track share the place.
  const places=new Map()
  for(const [key,route] of Object.entries(stage.routes))if(route.vehicle==='sm5'&&!route.passing&&!route.far)route.stops.forEach((stop,index)=>{
    if(!names.has(stop.name))return
    const leaves=index<route.serviceCount-1,at=route.pose(stop.s),id=[stop.name,stop.platform,Math.round(at.x/4),Math.round(at.z/4)].join()
    if(!places.has(id)||leaves&&!places.get(id).leaves)places.set(id,{key,index,leaves,name:stop.name,track:stop.platform})
  })
  // Out from the middle of the track. A train stands about 1.6 m wide and lets people in from 2.15 m,
  // because the edge of a platform in a bend can be 2 m away.
  const SIDE=1.9,DOOR=2.1,OUT=[5.5,5,4.5,4,3.5,3]
  const go=(p,{x,z})=>{
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.1),dx=(x-p.x)/n,dz=(z-p.z)/n
    for(let i=0;i<n;i++)if(!app.game.ground.move(p,dx,dz))return false
    return Math.hypot(p.x-x,p.z-z)<.15
  }
  // The platform in line with a door, as far from the train as someone can stand.
  const middle=door=>{
    const {ground}=app.game
    for(const out of OUT){
      const {x,z}=door.point(out),hit=ground.surface(x,z,door.y+.55)
      if(hit.kind==='platform'&&!hit.blocked&&Math.abs(hit.y-door.y-.55)<.3)return {x,y:hit.y,z}
    }
  }
  // Railings of the map have no collision, so look at what is drawn as well: which strips from the
  // platform to a door have something at the height of a body?
  const LANES=[-.35,0,.35]
  const drawn=(doors,at)=>{
    let scene=stage.city.rata.group
    while(scene.parent)scene=scene.parent
    scene.updateMatrixWorld(true)
    const boxes=LANES.map(u=>new Box3(new Vector3(u-.15,.2,SIDE+.05),new Vector3(u+.15,1.8,4))),blocked=doors.map(()=>new Map())
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3(),whole=new Matrix4(),part=new Matrix4(),t=new Triangle()
    const look=mesh=>{
      const {index,attributes:{position}}=mesh.geometry,count=index?index.count:position?.count??0
      for(let n=0;n<(mesh instanceof InstancedMesh?mesh.count:1);n++){
        whole.copy(mesh.matrixWorld)
        if(mesh instanceof InstancedMesh){
          mesh.getMatrixAt(n,part);whole.multiply(part)
          if(Math.hypot(whole.elements[12]-at.x,whole.elements[14]-at.z)>60)continue
        }
        for(let i=0;i<count;i+=3){
          const read=(v,k)=>v.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(whole)
          read(a,0)
          if(Math.abs(a.x-at.x)>90||Math.abs(a.z-at.z)>90)continue
          read(b,1);read(c,2)
          for(const [d,door] of doors.entries()){
            // A sloping floor is no obstacle.
            const local=[a,b,c].map(v=>{const {out,along}=door.project(v);return new Vector3(along,v.y-door.y-.55,out)})
            if(local.every(v=>v.z<SIDE)||local.every(v=>v.z>4)||local.every(v=>v.x<-.5)||local.every(v=>v.x>.5)||local.every(v=>v.y<.2)||local.every(v=>v.y>1.8))continue
            t.set(...local)
            t.getNormal(normal)
            if(Math.abs(normal.y)>.9)continue
            for(const [lane,box] of boxes.entries())if(!blocked[d].has(lane)&&box.intersectsTriangle(t))blocked[d].set(lane,mesh.name||mesh.parent?.name||mesh.type)
          }
        }
      }
    }
    const visit=o=>{
      // The travellers of Helsinki station walk on, and nobody bumps into them. Many can be at the doors of a train that is in.
      if(!o.visible||o.name==='Matkustajat')return
      if(o.isMesh&&o.geometry.attributes.position){
        if(!(o instanceof InstancedMesh)){
          if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
          const ball=o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld)
          if(Math.hypot(ball.center.x-at.x,ball.center.z-at.z)<ball.radius+50)look(o)
        }else look(o)
      }
      for(const child of o.children)visit(child)
    }
    visit(scene)
    // A post or a waiting passenger leaves room beside them. A railing does not.
    return blocked.map(lanes=>lanes.size===LANES.length?[...new Set(lanes.values())].join(' and '):'')
  }
  window.coastDoors={places:[...places.values()],async check({key,index,leaves,name,track}){
    const route=stage.routes[key],stop=route.stops[index],at=route.pose(stop.s),faults=[]
    app.loading=true
    await stage.city.prepare({x:at.x,z:at.z,tx:at.tx,tz:at.tz},()=>{},true)
    const {portals}=interior(trainStock(route.line))
    const doors=portals(route,{s:stop.s,flip:false,doorSide:stop.side,doors:1,speed:0,stop:index})
    stage.lens.fly({x:doors[0].point(6).x,y:at.y+4,z:doors[0].point(6).z,pitch:-.2,yaw:0,fov:62})
    for(let i=0;i<4;i++)stage.frame(1/30,{})
    const things=drawn(doors,at)
    stage.lens.free=null
    const seen=things.filter(Boolean)
    if(seen.length>doors.length*.4)faults.push(`${[...new Set(seen)].join(', ')} in the way at ${seen.length} of ${doors.length} doors`)
    let open=0
    for(const door of doors){
      const from=middle(door)
      if(!from)continue
      const p={...from}
      if(go(p,door.point(DOOR))&&go(p,from))open++
    }
    if(!doors.length||open<doors.length)faults.push(`${open} of ${doors.length} doors can be reached from the platform`)
    let boarded=null
    if(leaves&&open){
      app.loading=false
      // The next train of this very route after noon, while it stands at the platform.
      const next=app.game.table.next(key,index,43200,99,`${stop.code}/${stop.platform}`).find(d=>d.key===key)
      if(!next)return {faults,doors:doors.length,open,clear:doors.length-seen.length,boarded:'no train'}
      const due=(index?next.run.arrive[index]+8:next.run.start-15)+next.offset
      await app.start({key,index,mode:'walk',time:due})
      app.playing=false
      const g=app.game
      boarded=false
      for(let i=0;i<8&&!boarded&&(!i||g.wait());i++){
        const train=g.traffic.find(t=>g.routes[t.key].vehicle==='sm5'&&t.doors>=.78&&Math.abs(t.speed)<.01&&(q=>Math.hypot(q.x-at.x,q.z-at.z)<4)(g.routes[t.key].pose(t.s)))
        if(!train)continue
        for(const door of interior(train.stock).portals(g.routes[train.key],train)){
          const from=middle(door)
          if(!from)continue
          Object.assign(g.walker,from)
          if(!go(g.walker,door.point(DOOR))||!g.board(train))continue
          boarded=g.mode==='ride'&&g.alight()&&go(g.walker,middle(door)??from)
          break
        }
      }
      if(!boarded)faults.push('nobody gets into the train and out again, last at '+Math.round(g.clock)+' s with '+g.traffic.filter(t=>g.routes[t.key].vehicle==='sm5'&&(q=>Math.hypot(q.x-at.x,q.z-at.z)<200)(g.routes[t.key].pose(t.s))).map(t=>t.key+' doors '+t.doors.toFixed(1)+' speed '+t.speed.toFixed(1)))
    }
    return {faults,doors:doors.length,open,clear:doors.length-seen.length,boarded}
  }}
  return window.coastDoors.places
}"""


def share(rows, part):
    """Every `of`th row, beginning with row `n`. The parts together hold each row once."""
    n, of = map(int, part.split('/'))
    assert 1 <= n <= of, f'No part {part}'
    return rows[n-1::of]


def check_coast(page, part='1/1'):
    page.wait_for_function('window.player?.subway?.cityJourney')
    if not page.evaluate("!!window.player.stage.paths.routes['A-0']"):
        print('This city has no trains on the coast line, so there is nothing to walk')
        return
    faults = []
    names, places = page.evaluate(SETUP), page.evaluate(DOORS)
    mine = share(names, part), share(places, part)
    print(f'Part {part}: {len(mine[0])} of {len(names)} stations and the doors at {len(mine[1])} of {len(places)} tracks', flush=True)
    for name in mine[0]:
        result = page.evaluate('name=>window.coastWalk.check(name)', name)
        print(name, dumps(result, ensure_ascii=False), flush=True)
        faults += [f'{name}: {fault}' for fault in result['faults']]
    for place in mine[1]:
        where = f"{place['name']}, track {place['track']}, {place['key']}"
        result = page.evaluate('place=>window.coastDoors.check(place)', place)
        print(where, dumps(result), flush=True)
        faults += [f'{where}: {fault}' for fault in result['faults']]
    assert not faults, '\n'.join(faults)
