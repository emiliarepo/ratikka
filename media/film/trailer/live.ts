// The trailer's own operator: a keyframed crane on the shared director, a
// player who walks and rides by script, and the sets that build and light up.
type TrailerKey=[beat:number,...value:number[]]
type TrailerFrame='tram'|'track'|'world'|'metro'|'plough'|'work'|'path'|'person'|'poster'
type TrailerLine={pose(s:number):TrailerPose;stations:{fi:string}[]}
type TrailerSky={season?:string;weather?:string;/** How wet the street is, from 0 to 1, whatever the weather. */wet?:number;hour?:TrailerKey[];air?:number|TrailerKey[];cloud?:number;/** 0 is a mirror of a sea, .5 a fair day. */wind?:number}
type TrailerShot=FilmShot & {
  frames:number; fps:number; seed:number
  /** Keyframes against beats. Tram, track and metro positions are metres ahead, right and up.
      Without `look` keys the camera looks `follow` beats along its own path. */
  cam?:{eye:TrailerKey[];look?:TrailerKey[];follow?:number;fov?:TrailerKey[];roll?:TrailerKey[];in?:TrailerFrame;aim?:TrailerFrame
    /** Swing in from, and away to, this many degrees within half a beat of the cut. */
    whip?:{in?:[yaw:number,pitch:number];out?:[yaw:number,pitch:number];beats?:number}}
  /** Simulated seconds for each filmed second. */
  pace?:TrailerKey[]
  /** Extra exposures on each side of these beats, for whips. */
  blur?:{from:number;to:number;samples:number}[]
  sky?:TrailerSky
  warm?:number
  /** Meet a Metro train `lead` seconds after the first frame, passing a chainage or standing with open doors. */
  meet?:{direction:0|1;s?:number;station?:string;lead?:number;stock?:string}
  /** Start this many seconds before a timetable train reaches `path`. The front of a long train comes up to 2.5 seconds earlier. */
  passes?:number
  /** Whole layers left out, such as the sea in a tunnel below it. */
  hide?:string[]
  /** Wait for something the game does. `plough` lets the camera follow a snow tractor,
      and `work` waits for a track maintenance car to set off. */
  scene?:'plough'|'work'|'person'
  /** A street scene from src/life/sketches to call up. `warm` runs it to the moment the shot needs. */
  play?:string
  /** A background story by name, such as the sauna raft, which otherwise waits for its turn. */
  story?:string
  /** For `person`, the walker to follow: with a pram, in a wheelchair, or anybody. */
  aid?:'pram'|'chair'|'stick'|''
  /** Keep a passing tram behind one pedestrian, whichever side of the tracks they take. */
  tracksBehind?:boolean
  /** For the frame `poster`: an advert by name at a Metro station, seen first from `near`. `nth` picks one of its copies.
      Positions are metres out from the middle of the paper, left on it and up. */
  poster?:{station:string;name:string;near:[number,number,number];nth?:number}
  /** For the frame `path`: any line of the network and metres along it, without a train of our own. */
  path?:[key:string,s:number]
  /** Metres the filmed tram has gone at each beat, for arrivals and departures. Its `speed` no longer moves it. */
  run?:TrailerKey[]
  /** Doors of the filmed tram: from each beat on, open or shut. */
  open?:[beat:number,open:boolean][]
  /** Shadows over a square around one place, for a camera high above. The game draws them within 76 m of the eye only. */
  shade?:{at:[number,number,number];half:number}
  effect?:string
  effectArgs?:Record<string,number|number[]>
}
type TrailerContext={hour:number;season:string;weather:string;wet?:number;wind?:number;night:number;time:number}
type TrailerCity={
  recording?:{radius:number;coarse:number;high:number;mid:number}
  origin:{x:number;z:number}; pending:Map<string,unknown>; loaded:Map<string,unknown>
  renderQueue:unknown[]; loadQueue:unknown[]; failed:Set<string>
  select(x:number,z:number,tx?:number,tz?:number):void
  process(budget?:number):void
  prepare(p:{x:number;z:number;tx?:number;tz?:number},report?:undefined,all?:boolean):Promise<void>
}
type TrailerCamera={
  position:{x:number;y:number;z:number;set(x:number,y:number,z:number):void}
  fov:number; near:number; rotateZ(angle:number):void; updateMatrixWorld():void; updateProjectionMatrix():void
}
type TrailerWalker={id:number;x:number;y:number;z:number;yaw:number;speed:number;aid?:string}
type TrailerPose={x:number;y:number;z:number;tx:number;tz:number}
type TrailerTrain={s:number;speed:number;stop?:number;doors:number;run:object;path?:{pose(s:number):TrailerPose}}
type TrailerMetro={clock:number;stockFor(train:TrailerTrain):string;frames(direction:0|1):TrailerTrain[]
  routes:Record<0|1,TrailerLine>;routeFor(direction:0|1,run:unknown):TrailerLine}
type TrailerCar={id:number;x:number;y:number;z:number;yaw:number;speed:number;plough?:boolean}
type TrailerApp=RecorderApp & {
  subway?:{cityJourney:TrailerMetro}
  game:{clock:number;traffic:{key:string;s:number;speed:number;run:{work?:object}}[]}
  settings:Record<string,unknown>
  stage:{
    display:{missed:number}
    waitForScans():Promise<void>
    act:{play?(dt:number,ctx:TrailerContext):void}
    hold:{begin():void;end():void}; scenes:{summon(id:string):void}
    stories:{wants(id?:string):boolean;show(id:string,p:{x:number;y:number;z:number}):boolean}
    camera:TrailerCamera; city:TrailerCity; life:{cars:TrailerCar[];people:TrailerWalker[]}
    layers:Record<string,{visible:boolean}>
    table:{at(time:number):{key:string;s:number;speed:number}[]}
    routes:Record<string,{first:number;pose(s:number,lateral?:number):TrailerPose}>
  }
}
type TrailerEffect=(beat:number,args:Record<string,number|number[]>,ctx:TrailerContext)=>void
type TrailerDirector={start(shot:FilmShot):Promise<unknown>;frame(u:number,dt:number):void}

async () => {
  const app=window.ratikka as TrailerApp
  const {stage}=app,{city}=stage
  if((window as {filmDetail?:boolean}).filmDetail)city.recording={radius:640,coarse:2600,high:390,mid:520}
  // A player sees a new material a moment later. A film waits for it.
  stage.hold.end();stage.hold.begin=()=>{}
  const {director,effects}=window as Window & typeof globalThis & {director:TrailerDirector;effects?:Record<string,TrailerEffect>}
  const BEAT=(window as {filmBeat?:number}).filmBeat??28
  const paper=document.createElement('canvas'),ink=paper.getContext('2d')
  if(!ink)throw Error('Missing canvas')
  const canvas=stage.display.domElement
  let shot:TrailerShot|undefined,beat=0,sims:number[]=[],travel:number[]=[],met:object|undefined,opened=0
  let tractor:TrailerCar|undefined,follow={x:0,y:0,z:0,yaw:0},pinned=false

  // Smooth through unevenly spaced keys without swinging past them.
  function at(keys:TrailerKey[]|undefined,t:number,rest:number[]):number[]{
    if(!keys?.length)return rest
    if(t<=keys[0][0])return keys[0].slice(1)
    const last=keys[keys.length-1]
    if(t>=last[0])return last.slice(1)
    const i=keys.findIndex(k=>k[0]>t)-1,a=keys[i],b=keys[i+1],h=b[0]-a[0],q=(t-a[0])/h
    const slope=(k:number,c:number)=>{
      const p=keys[k-1],m=keys[k],n=keys[k+1]
      if(!p||!n)return 0
      const l=(m[c]-p[c])/(m[0]-p[0]),r=(n[c]-m[c])/(n[0]-m[0])
      return l*r<=0?0:2*l*r/(l+r)
    }
    return a.slice(1).map((x,j)=>{
      const c=j+1,m0=slope(i,c)*h,m1=slope(i+1,c)*h,q2=q*q,q3=q2*q
      // The ends of a move start and stop at full speed: the cut hides them.
      const d=b[c]-x,s0=i===0?(keys.length===2?d:2*d-m1)*.75:m0,s1=i===keys.length-2?(keys.length===2?d:2*d-m0)*.75:m1
      return (2*q3-3*q2+1)*x+(q3-2*q2+q)*s0+(3*q2-2*q3)*b[c]+(q3-q2)*s1
    })
  }
  // The train's own timetable moves it, so its place follows from the clock alone.
  function aboard(t:number):{s:number;pose(s:number):TrailerPose}{
    const j=app.subway?.cityJourney,direction=shot?.meet?.direction??0
    if(!j)throw Error('No Metro')
    const {clock}=j
    j.clock=opened+sims[Math.min(sims.length-1,Math.max(0,Math.round(t*BEAT)))]
    const train=j.frames(direction).find(f=>f.run===met)
    j.clock=clock
    if(!train)throw Error('The train has gone')
    const path=train.path??j.routeFor(direction,train.run)
    return {s:train.s,pose:s=>path.pose(s)}
  }
  function place(v:number[],frame:TrailerFrame,station:number,t:number):[number,number,number]{
    if(!shot||frame==='world')return [v[0],v[1],v[2]]
    if(frame==='path'){
      const [key,s]=shot.path!,p=stage.routes[key].pose(s+v[0],v[1])
      return [p.x,p.y+v[2],p.z]
    }
    if(frame==='poster'&&!pinned){
      const [x,y,z]=shot.poster!.near
      return [x+v[0],y,z+v[1]]
    }
    if(frame==='plough'||frame==='person'||frame==='poster'){
      const {x,y,z,yaw}=follow,fx=-Math.sin(yaw),fz=-Math.cos(yaw)
      return [x+fx*v[0]-fz*v[1],y+v[2],z+fz*v[0]+fx*v[1]]
    }
    if(frame==='work'){
      // Until it turns up, the filmed tram stands in for it.
      const car=working()??shot,p=stage.routes[car.key].pose(car.s+v[0],v[1])
      return [p.x,p.y+v[2],p.z]
    }
    if(frame==='metro'){
      const train=aboard(t),p=train.pose(train.s+v[0])
      return [p.x-p.tz*v[1],p.y+v[2],p.z+p.tx*v[1]]
    }
    const p=stage.routes[shot.key].pose((frame==='track'?shot.s:station)+v[0],v[1])
    return [p.x,p.y+v[2],p.z]
  }
  function working(){
    const c=stage.camera.position,away=(e:{key:string;s:number})=>{
      const p=stage.routes[e.key].pose(e.s)
      return Math.hypot(p.x-c.x,p.z-c.z)
    }
    return app.game.traffic.filter(e=>e.run.work&&e.speed>.4).sort((a,b)=>away(a)-away(b))[0]
  }
  const pace=(t:number)=>at(shot?.pace,t,[1])[0]
  // Every tile the eye can see is in place before the picture is taken.
  async function settle(eye:[number,number,number],look:[number,number,number]){
    const [x,,z]=eye
    if(Math.hypot(city.origin.x-x,city.origin.z-z)>30){
      const d=Math.hypot(look[0]-x,look[2]-z)||1
      city.select(x,z,(look[0]-x)/d,(look[2]-z)/d)
    }
    await drain()
  }
  const busy=()=>city.pending.size||city.loadQueue.length||city.loaded.size||city.renderQueue.length
  async function drain(){
    for(let i=0;i<4000&&busy();i++){
      city.process(40)
      await new Promise(resolve=>setTimeout(resolve))
    }
    if(busy())throw Error('Unfinished city tiles')
    if(city.failed.size)throw Error('Missing tiles '+[...city.failed].join(' '))
  }
  // A shower with clearer air. The sky sets its own haze once a second, so take a share of that.
  const thin={fog:0,air:0},whole={fog:0,air:0},{scene,sky:{u:{haze,air,cloud}}}=stage as unknown as
    {scene:{fog:{density:number}|null;onBeforeRender(...args:unknown[]):void};sky:{u:Record<'haze'|'air'|'cloud',{value:number}>}},draw=scene.onBeforeRender
  scene.onBeforeRender=(...args:unknown[])=>{
    const {fog}=scene
    draw.apply(scene,args)
    const clear=shot?.sky?.air,share=Array.isArray(clear)?at(clear,beat,[1])[0]:clear??1
    if(shot?.sky?.cloud)cloud.value=shot.sky.cloud
    if(!fog)return
    if(fog.density!==thin.fog)whole.fog=fog.density
    if(air.value!==thin.air)whole.air=air.value
    fog.density=haze.value=thin.fog=whole.fog*share
    air.value=thin.air=whole.air*share
  }
  // The square stands still, or its edge would run through the picture.
  type Light={position:import('three').Vector3;target:{position:import('three').Vector3};shadow:{camera:import('three').OrthographicCamera}}
  const heaven=(stage as unknown as {sky:{update(...args:unknown[]):number;sun:Light;u:{sunDir:{value:import('three').Vector3}}}}).sky,rise=heaven.update,near76={near:.5,far:333,left:-76,right:76,bottom:-76,top:76}
  let shaded:TrailerShot['shade']
  heaven.update=(...args)=>{
    const night=rise(...args),{sun,u}=heaven,wide=shot?.shade
    if(wide!==shaded){
      shaded=wide
      const h=wide?.half??0
      Object.assign(sun.shadow.camera,wide?{near:-3*h,far:6*h,left:-h,right:h,bottom:-h,top:h}:near76)
      sun.shadow.camera.updateProjectionMatrix()
    }
    if(wide){
      const d=u.sunDir.value
      sun.target.position.set(...wide.at)
      sun.position.copy(sun.target.position).addScaledVector(d,160)
      if(d.y<.09)sun.position.y=wide.at[1]+14.4
    }
    return night
  }
  const {stories}=stage,wants=stories.wants.bind(stories),show=stories.show.bind(stories)
  stories.wants=id=>shot?.story?!id||id===shot.story:wants(id)
  stories.show=(id,p)=>shot?.story?id===shot.story:show(id,p)
  const inner=stage.act.play
  stage.act.play=(dt,ctx)=>{
    inner?.(dt,ctx)
    if(!shot)return
    const {sky,cam}=shot
    if(sky?.season)ctx.season=sky.season
    if(sky?.weather)ctx.weather=sky.weather
    if(sky?.wet!==undefined)ctx.wet=sky.wet
    if(sky?.wind!==undefined)ctx.wind=sky.wind
    if(sky?.hour)ctx.hour=((at(sky.hour,beat,[12])[0]%24)+24)%24
    if(cam){
      const c=stage.camera,[roll]=at(cam.roll,beat,[0])
      c.fov=at(cam.fov,beat,[shot.fov])[0]
      // Passengers sit within reach of a camera in the aisle.
      if(shot.meet)c.near=.065
      c.updateProjectionMatrix()
      if(roll)c.rotateZ(roll*Math.PI/180)
      c.updateMatrixWorld()
    }
    for(const name of shot.hide??[])stage.layers[name].visible=false
    if(shot.effect)effects?.[shot.effect]?.(beat,shot.effectArgs??{},ctx)
  }
  function swing(t:number):[number,number]{
    const whip=shot?.cam?.whip
    if(!shot||!whip)return [0,0]
    const span=whip.beats??.5,end=shot.frames/BEAT
    const a=Math.max(0,1-t/span)**3,b=Math.max(0,1-(end-t)/span)**3
    return [a*(whip.in?.[0]??0)+b*(whip.out?.[0]??0),a*(whip.in?.[1]??0)+b*(whip.out?.[1]??0)]
  }
  function ahead(keys:TrailerKey[],t:number,lead:number,frame:TrailerFrame,station:number){
    // Past the last key the path runs on in a straight line.
    const end=keys[keys.length-1][0],on=t+lead,a=at(keys,Math.min(on,end),[0,0,0])
    const back=at(keys,end-.1,[0,0,0]),last=at(keys,end,[0,0,0]),over=Math.max(0,on-end)/.1
    return place(a.map((v,i)=>v+(last[i]-back[i])*over),frame,station,t)
  }
  const pose=(t:number,station:number)=>{
    const cam=shot?.cam
    if(!cam)return
    const eye=place(at(cam.eye,t,[0,0,0]),cam.in??'tram',station,t)
    const look=cam.look?place(at(cam.look,t,[0,0,0]),cam.aim??cam.in??'tram',station,t):ahead(cam.eye,t,cam.follow??.5,cam.in??'tram',station)
    const [yaw,pitch]=swing(t)
    if(yaw||pitch){
      const x=look[0]-eye[0],y=look[1]-eye[1],z=look[2]-eye[2],d=Math.hypot(x,z)
      const a=Math.atan2(x,-z)+yaw*Math.PI/180,b=Math.min(1.5,Math.max(-1.5,Math.atan2(y,d)+pitch*Math.PI/180)),r=Math.hypot(d,y)
      look[0]=eye[0]+r*Math.cos(b)*Math.sin(a);look[1]=eye[1]+r*Math.sin(b);look[2]=eye[2]-r*Math.cos(b)*Math.cos(a)
    }
    return {eye,look}
  }
  let walker:TrailerWalker|undefined
  /** The nearest working snow tractor or the chosen walker, with a steady hand on the camera. */
  function track(ease:number){
    if(walker){
      walker=stage.life.people.find(p=>p.id===walker?.id)??walker
      let turn=walker.yaw-follow.yaw
      turn=Math.atan2(Math.sin(turn),Math.cos(turn))
      follow={x:walker.x,y:walker.y,z:walker.z,yaw:follow.yaw+turn*ease*.3}
      return true
    }
    const {cars}=stage.life
    tractor=cars.find(c=>c.id===tractor?.id&&c.plough)
    if(!tractor)return false
    let turn=tractor.yaw-follow.yaw
    turn=Math.atan2(Math.sin(turn),Math.cos(turn))
    follow={x:tractor.x,y:tractor.y,z:tractor.z,yaw:follow.yaw+turn*ease}
    return true
  }
  async function stageWinter(next:TrailerShot,along:(u:number)=>number){
    const {life}=stage,wait=async(ready:()=>boolean,seconds:number,place:(second:number)=>number)=>{
      for(let i=0;i<seconds*15;i++){
        if(ready())return
        // The street wakes up around the tram, so the tram waits there for its cue.
        const s=place(i/15);next.station=()=>s;next.rig=undefined
        director.frame(0,1/15)
        if(i%10===9)await new Promise(resolve=>setTimeout(resolve))
      }
      throw Error('Nothing came along for '+next.name)
    }
    if(next.scene==='person'){
      // Look down the line until somebody comes towards the tram.
      for(let k=0;k<24&&!walker;k++){
        const s=next.s+70*k,c=stage.routes[next.key].pose(s)
        next.station=()=>s;next.rig=undefined
        await settle([c.x,c.y,c.z],[c.x+c.tx,c.y,c.z+c.tz])
        for(let i=0;i<8;i++)director.frame(0,1/8)
        const alone=(p:TrailerWalker)=>!stage.life.people.some(q=>q.id!==p.id&&Math.hypot(q.x-p.x,q.z-p.z)<3)
        const parallel=(p:TrailerWalker)=>Math.abs(Math.sin(p.yaw)*c.tx+Math.cos(p.yaw)*c.tz)>.93
        walker=stage.life.people.filter(p=>(next.aid?p.aid===next.aid:!p.aid)&&p.speed>.6&&Math.hypot(p.x-c.x,p.z-c.z)<70)
          .filter(p=>!next.tracksBehind||parallel(p)&&alone(p)&&Math.abs(p.y-c.y)<2)
          .sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]
        if(walker&&next.tracksBehind&&next.cam){
          const dx=walker.x-c.x,dz=walker.z-c.z,across=dx*Math.cos(walker.yaw)-dz*Math.sin(walker.yaw)
          for(const eye of next.cam.eye)eye[2]=Math.sign(across)*Math.abs(eye[2])
          travel=travel.map(v=>v-next.s+s+dx*c.tx+dz*c.tz-7)
        }else if(walker)travel=travel.map(v=>v-next.s+s)
      }
      if(!walker)throw Error('Nobody came along for '+next.name)
      follow={...walker}
    }else if(next.scene==='work'){
      await wait(()=>!!working(),300,()=>next.s)
    }else{
      await wait(()=>{
        const c=stage.camera.position
        tractor=life.cars.filter(a=>a.plough&&a.speed>4).sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]
        return !!tractor
      },240,()=>next.s)
      if(tractor)follow={...tractor}
    }
    next.station=along;next.rig=(u:number)=>pose(u*next.frames/BEAT,along(u))
  }
  /** The posters change every second week, so the station is opened in a week that shows this one. */
  async function campaign({station,name}:NonNullable<TrailerShot['poster']>){
    const choice='./town/adverts/choice.js',{hanging}:{hanging(station:string,now:number):string[]}=await import(choice)
    const day=86400e3,now=Date.now.bind(Date)
    let shift=0
    while(!hanging(station,now()+shift).includes(name))if((shift+=14*day)>5e3*day)throw Error('No poster '+name)
    Date.now=()=>now()+shift
    return {cell:hanging(station,now()+shift).indexOf(name),done(){Date.now=now}}
  }
  async function pin(poster:NonNullable<TrailerShot['poster']>,cell:number){
    for(let i=0;i<400;i++){
      expose(0,1/15)
      await new Promise(resolve=>setTimeout(resolve,50))
      const found:{x:number;y:number;z:number;yaw:number;away:number}[]=[]
      ;(scene as unknown as import('three').Scene).traverse(o=>{
        if(o.name!=='adverts'||!o.children.length)return
        const mesh=o.children[0] as import('three').Mesh,{position:p,uv}=mesh.geometry.attributes
        const at=(k:number)=>mesh.localToWorld(mesh.position.clone().set(p.getX(k),p.getY(k),p.getZ(k)))
        // Four strips of card, then the poster, from its lower left corner around.
        for(let k=16;k<p.count;k+=20){
          const us=[0,1,2,3].map(n=>uv.getX(k+n)),vs=[0,1,2,3].map(n=>uv.getY(k+n))
          if(Math.floor(Math.min(...us)*3+.05)+(Math.min(...vs)<.4?3:0)!==cell)continue
          const a=at(k),b=at(k+1),c=at(k+2),x=(a.x+c.x)/2,y=(a.y+c.y)/2,z=(a.z+c.z)/2
          found.push({x,y,z,yaw:Math.atan2(b.z-a.z,-(b.x-a.x)),away:Math.hypot(x-poster.near[0],z-poster.near[2])})
        }
      })
      found.sort((a,b)=>a.away-b.away)
      const one=found[poster.nth??0]
      if(one&&one.away<200){
        follow=one;pinned=true
        return
      }
    }
    throw Error('The poster never came: '+poster.name)
  }
  // Does the camera run into anything, or does something close stand in the picture?
  let before:[number,number,number]|undefined,touched:string[]=[]
  async function feel(i:number){
    // In a cab or a cabin the camera moves with everything around it.
    if(!shot||shot.view)return
    const T=await import('three'),c=stage.camera as unknown as import('three').PerspectiveCamera
    const eye=c.getWorldPosition(new T.Vector3()),near:import('three').Object3D[]=[],ball=new T.Sphere()
    const say=(what:string)=>touched.push(`${i} ${what}`)
    const visit=(o:import('three').Object3D)=>{
      if(!o.visible)return
      const m=o as import('three').Mesh
      if(m.isMesh&&m.geometry.index!==undefined&&!(m.geometry as import('three').InstancedBufferGeometry).isInstancedBufferGeometry){
        const many=m as import('three').InstancedMesh
        if(many.isInstancedMesh&&!many.boundingSphere)many.computeBoundingSphere()
        if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere()
        const round=many.isInstancedMesh?many.boundingSphere:m.geometry.boundingSphere
        if(round&&ball.copy(round).applyMatrix4(m.matrixWorld).distanceToPoint(eye)<3)near.push(m)
      }
      for(const k of o.children)visit(k)
    }
    visit(scene as unknown as import('three').Scene)
    const name=(o:import('three').Object3D|null):string=>{
      const names:string[]=[]
      for(;o&&names.length<3;o=o.parent)if(o.name)names.push(o.name)
      return names.join(' < ')||'?'
    }
    const ray=new T.Raycaster(),cast=(from:import('three').Vector3,way:import('three').Vector3,far:number)=>{
      ray.set(from,way.normalize());ray.near=0;ray.far=far
      return ray.intersectObjects(near,false).find(h=>{
        const m=(h.object as import('three').Mesh).material
        return !Array.isArray(m)&&m.visible&&(!m.transparent||m.opacity>.5)
      })
    }
    // Between two pictures.
    if(before){
      const from=new T.Vector3(...before),way=eye.clone().sub(from),far=way.length()
      const hit=far>.001&&far<20?cast(from,way,far):undefined
      if(hit)say('passes through '+name(hit.object))
    }
    before=[eye.x,eye.y,eye.z]
    // Around the camera, and what fills the picture.
    for(let k=0;k<8;k++){
      const hit=cast(eye,new T.Vector3(Math.cos(k*Math.PI/4),0,Math.sin(k*Math.PI/4)),.3)
      if(hit){say(`${hit.distance.toFixed(2)} m from ${name(hit.object)}`);break}
    }
    let close=0,what=''
    for(const x of [-.8,-.4,0,.4,.8])for(const y of [-.6,0,.6]){
      const hit=cast(eye,new T.Vector3(x,y,.5).unproject(c).sub(eye),1.1)
      if(hit){close++;what=name(hit.object)}
    }
    if(close>3)say(`${close} of 15 parts of the picture closer than 1.1 m: ${what}`)
    for(const p of stage.life.people)if(Math.hypot(p.x-eye.x,p.z-eye.z)<.6&&eye.y-p.y>-.3&&eye.y-p.y<1.95)say('in a person')
    for(const p of stage.life.cars)if(Math.hypot(p.x-eye.x,p.z-eye.z)<1.6&&eye.y-p.y>-.3&&eye.y-p.y<1.8)say('in a car')
  }
  function expose(t:number,dt:number){
    if(!shot)return
    if(tractor||walker)track(1-Math.exp(-6*dt))
    beat=t
    const doors=shot.open?.findLast(([from])=>from<=t)
    if(doors)app.game.train.open=doors[1]
    director.frame(t*BEAT/shot.frames,dt)
  }
  async function complete(t:number,dt:number){
    expose(t,dt)
    // A cab or a tracking shot can move the eye during the exposure itself.
    for(let i=0;i<8&&(busy()||stage.display.missed);i++){
      await drain()
      if(stage.display.missed)await new Promise(resolve=>setTimeout(resolve,16))
      expose(t,0)
    }
    if(busy()||city.failed.size||stage.display.missed)throw Error('Incomplete exposure at beat '+t)
  }
  function meeting({direction,s=0,station,lead=0,stock}:NonNullable<TrailerShot['meet']>,hour:number){
    const j=app.subway?.cityJourney
    if(!j)throw Error('No Metro')
    const {clock}=j
    try{
      for(let t=hour*3600;t<hour*3600+1800;t+=.5){
        j.clock=t
        const train=j.frames(direction).find(f=>(!stock||j.stockFor(f)===stock)&&(station?f.stop!==undefined&&j.routeFor(direction,f.run).stations[f.stop].fi===station&&f.doors>.9
          :f.speed>8&&f.s>=s&&f.s-f.speed*.5<s))
        if(train){met=train.run;return opened=t-lead}
      }
    }finally{j.clock=clock}
    throw Error('No train at '+(station??s))
  }
  /** The moment, in seconds, when a timetable train passes the place of the shot at speed. */
  function passing([key,s]:[string,number],hour:number){
    const nearest=(t:number)=>stage.table.at(t).find(e=>e.key===key&&e.speed>15&&Math.abs(e.s-s)<e.speed*2)
    for(let t=hour*3600;t<hour*3600+1800;t++){
      const train=nearest(t)
      if(train)return t+(s-train.s)/train.speed
    }
    throw Error('No train passes on '+key)
  }
  Object.assign(window,{take:{
    async start(next:TrailerShot){
      if(shot?.effect)effects?.[shot.effect+'End']?.(0,{}, {} as TrailerContext)
      for(const name of shot?.hide??[])stage.layers[name].visible=true
      shot=next;beat=0;pinned=false;before=undefined;touched=[]
      const week=next.poster&&await campaign(next.poster)
      // Snow and fallen leaves lie by the season in the settings.
      Object.assign(next,{season:next.sky?.season,weather:next.sky?.weather})
      sims=[0];travel=[next.s+(next.run?.[0][1]??0)]
      for(let i=0;i<next.frames;i++){
        sims.push(sims[i]+pace(i/BEAT)/next.fps)
        travel.push(next.s+(next.run?at(next.run,(i+1)/BEAT,[0])[0]:sims[i+1]*next.speed))
      }
      const along=(u:number)=>{
        const f=Math.min(next.frames,Math.max(0,u*next.frames)),i=Math.floor(f)
        return i>=next.frames?travel[next.frames]:travel[i]+(travel[i+1]-travel[i])*(f-i)
      }
      if(next.cam||next.run)Object.assign(next,{station:along})
      if(next.cam)Object.assign(next,{rig:(u:number)=>pose(u*next.frames/BEAT,along(u))})
      app.settings.ultra=true
      if(next.meet)next.hour=(meeting(next.meet,next.hour)-(next.warm??0))/3600
      if(next.passes!==undefined)next.hour=(passing(next.path!,next.hour)-next.passes-(next.warm??0))/3600
      const found=await director.start(next)
      if(city.recording)await stage.waitForScans()
      stage.display.setPixelRatio(1)
      tractor=undefined;walker=undefined
      if(next.scene)await stageWinter(next,along)
      if(next.poster&&week){
        const {near:[x,,z]}=next.poster
        await city.prepare({x,z},undefined,true)
        await pin(next.poster,week.cell)
        week.done()
      }
      const p=pose(0,next.s)
      if(p){
        await city.prepare({x:p.eye[0],z:p.eye[2]},undefined,true)
        await settle(p.eye,p.look)
      }
      if(next.play)stage.scenes.summon(next.play)
      for(let i=0;i<(next.warm??0)*15;i++)expose(0,1/15)
      for(let i=0;i<3;i++)expose(0,1/60)
      return [found,canvas.width,canvas.height]
    },
    /** What the camera ran into, by picture. */
    touched:()=>touched,
    /** Let a frame pass without taking its picture. */
    async skip(i:number){
      const t=i/BEAT,p=pose(t,travel[Math.min(i,travel.length-1)])
      if(p)await settle(p.eye,p.look)
      expose(t,pace(t)/shot!.fps)
    },
    async frame(i:number,step=1){
      if(!shot)throw Error('No shot')
      const t=i/BEAT,p=pose(t,travel[Math.min(i,travel.length-1)])
      if(p)await settle(p.eye,p.look)
      else await drain()
      const dt=pace(t)*step/shot.fps
      const [a,b]=swing(t),[c,d]=swing(t+1/BEAT),turn=Math.hypot(a-c,b-d)
      const n=step>1?1:shot.blur?.find(b=>t>=b.from&&t<b.to)?.samples??(turn>.6?6:1)
      if(n===1){
        await complete(t,dt)
        const picture=canvas.toDataURL('image/jpeg',.95).split(',')[1]
        if(i%2===0)await feel(i)
        return picture
      }
      paper.width=canvas.width;paper.height=canvas.height
      for(let k=0;k<n;k++){
        await complete(Math.max(0,t+(k/n-.5)*.9/BEAT),dt/n)
        ink.globalAlpha=1/(k+1)
        ink.drawImage(canvas,0,0)
      }
      return paper.toDataURL('image/jpeg',.95).split(',')[1]
    }
  }})
}
