// The trailer's own operator: a keyframed crane on the shared director, a
// player who walks and rides by script, and the sets that build and light up.
type TrailerKey=[beat:number,...value:number[]]
type TrailerFrame='tram'|'track'|'world'|'metro'|'plough'|'work'|'path'|'person'
type TrailerSky={season?:string;weather?:string;hour?:TrailerKey[]}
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
  meet?:{direction:0|1;s?:number;station?:string;lead?:number}
  /** Start this many seconds before a timetable train reaches `path`. The front of a long train comes up to 2.5 seconds earlier. */
  passes?:number
  /** Whole layers left out, such as the sea in a tunnel below it. */
  hide?:string[]
  /** Wait for something the game does in winter. `parked` starts the shot with the owner already running,
      and puts the tram `s` metres short of the car. `plough` lets the camera follow a snow tractor,
      and `work` waits for a track maintenance car to set off. */
  scene?:'parked'|'plough'|'work'|'person'
  /** A street scene from src/life/sketches to call up. `warm` runs it to the moment the shot needs. */
  play?:string
  /** For `person`, the walker to follow: with a pram, in a wheelchair, or anybody. */
  aid?:'pram'|'chair'|'stick'|''
  /** For the frame `path`: any line of the network and metres along it, without a train of our own. */
  path?:[key:string,s:number]
  effect?:string
  effectArgs?:Record<string,number|number[]>
}
type TrailerContext={hour:number;season:string;weather:string;night:number;time:number}
type TrailerCity={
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
type TrailerMetro={clock:number;frames(direction:0|1):TrailerTrain[]
  routes:Record<0|1,{pose(s:number):TrailerPose;stations:{fi:string}[]}>}
type TrailerCar={id:number;x:number;y:number;z:number;yaw:number;speed:number;plough?:boolean}
type TrailerApp=RecorderApp & {
  subway?:{cityJourney:TrailerMetro}
  game:{clock:number;traffic:{key:string;s:number;speed:number;run:{work?:object}}[]}
  settings:Record<string,unknown>
  stage:{
    act:{play?(dt:number,ctx:TrailerContext):void}
    hold:{begin():void;end():void}; scenes:{summon(id:string):void}
    camera:TrailerCamera; city:TrailerCity; life:{region?:unknown;cars:TrailerCar[];people:TrailerWalker[]}
    winter:{summoned:boolean;car?:{phase:string;time:number;s:number}}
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
  // A player sees a new material a moment later. A film waits for it.
  stage.hold.end();stage.hold.begin=()=>{}
  const {director,effects}=window as Window & typeof globalThis & {director:TrailerDirector;effects?:Record<string,TrailerEffect>}
  const BEAT=28
  const paper=document.createElement('canvas'),ink=paper.getContext('2d')
  if(!ink)throw Error('Missing canvas')
  const canvas=stage.display.domElement
  let shot:TrailerShot|undefined,beat=0,sims:number[]=[],travel:number[]=[],met:object|undefined,opened=0
  let tractor:TrailerCar|undefined,follow={x:0,y:0,z:0,yaw:0}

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
    const path=train.path??j.routes[direction]
    return {s:train.s,pose:s=>path.pose(s)}
  }
  function place(v:number[],frame:TrailerFrame,station:number,t:number):[number,number,number]{
    if(!shot||frame==='world')return [v[0],v[1],v[2]]
    if(frame==='path'){
      const [key,s]=shot.path!,p=stage.routes[key].pose(s+v[0],v[1])
      return [p.x,p.y+v[2],p.z]
    }
    if(frame==='plough'||frame==='person'){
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
    for(let i=0;i<4000&&(city.pending.size||city.loadQueue.length||city.loaded.size||city.renderQueue.length);i++){
      city.process(40)
      await new Promise(resolve=>setTimeout(resolve))
    }
    if(city.failed.size)throw Error('Missing tiles '+[...city.failed].join(' '))
  }
  const inner=stage.act.play
  stage.act.play=(dt,ctx)=>{
    inner?.(dt,ctx)
    if(!shot)return
    const {sky,cam}=shot
    if(sky?.season)ctx.season=sky.season
    if(sky?.weather)ctx.weather=sky.weather
    if(sky?.hour)ctx.hour=((at(sky.hour,beat,[12])[0]%24)+24)%24
    if(cam){
      const c=stage.camera,[roll]=at(cam.roll,beat,[0])
      c.fov=at(cam.fov,beat,[shot.fov])[0]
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
    const {winter,life}=stage,wait=async(ready:()=>boolean,seconds:number,place:(second:number)=>number)=>{
      for(let i=0;i<seconds*15;i++){
        if(ready())return
        // The street wakes up around the tram, so the tram waits there for its cue.
        const s=place(i/15);next.station=()=>s;next.rig=undefined
        director.frame(0,1/15)
        if(i%10===9)await new Promise(resolve=>setTimeout(resolve))
      }
      throw Error('Nothing came along for '+next.name)
    }
    if(next.scene==='parked'){
      winter.summoned=true
      const short=travel[0]
      // Try along the line until there is a house to come out of.
      await wait(()=>!!winter.car,120,second=>300+100*Math.floor(second/2))
      const {car}=winter
      if(!car)return
      car.phase='running';car.time=0
      next.s=car.s-short
      travel=travel.map(s=>s-short+next.s)
    }else if(next.scene==='person'){
      // Look down the line until somebody comes towards the tram.
      for(let k=0;k<24&&!walker;k++){
        const s=next.s+70*k,c=stage.routes[next.key].pose(s)
        next.station=()=>s;next.rig=undefined
        await settle([c.x,c.y,c.z],[c.x+c.tx,c.y,c.z+c.tz])
        for(let i=0;i<8;i++)director.frame(0,1/8)
        walker=stage.life.people.filter(p=>(next.aid?p.aid===next.aid:!p.aid)&&p.speed>.6&&Math.hypot(p.x-c.x,p.z-c.z)<70)
          .sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]
        if(walker)travel=travel.map(v=>v-next.s+s)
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
  function expose(t:number,dt:number){
    if(!shot)return
    if(tractor||walker)track(1-Math.exp(-6*dt))
    beat=t
    director.frame(t*BEAT/shot.frames,dt)
  }
  function meeting({direction,s=0,station,lead=0}:NonNullable<TrailerShot['meet']>,hour:number){
    const j=app.subway?.cityJourney
    if(!j)throw Error('No Metro')
    const {clock}=j,{stations}=j.routes[direction]
    try{
      for(let t=hour*3600;t<hour*3600+1800;t+=.5){
        j.clock=t
        const train=j.frames(direction).find(f=>station?f.stop!==undefined&&stations[f.stop].fi===station&&f.doors>.9
          :f.speed>8&&f.s>=s&&f.s-f.speed*.5<s)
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
      shot=next;beat=0
      // Snow and fallen leaves lie by the season in the settings.
      Object.assign(next,{season:next.sky?.season,weather:next.sky?.weather})
      sims=[0];travel=[next.s]
      for(let i=0;i<next.frames;i++){
        sims.push(sims[i]+pace(i/BEAT)/next.fps)
        travel.push(next.s+sims[i+1]*next.speed)
      }
      const along=(u:number)=>{
        const f=Math.min(next.frames,Math.max(0,u*next.frames)),i=Math.floor(f)
        return i>=next.frames?travel[next.frames]:travel[i]+(travel[i+1]-travel[i])*(f-i)
      }
      if(next.cam)Object.assign(next,{station:along,rig:(u:number)=>pose(u*next.frames/BEAT,along(u))})
      app.settings.ultra=true
      if(next.meet)next.hour=(meeting(next.meet,next.hour)-(next.warm??0))/3600
      if(next.passes!==undefined)next.hour=(passing(next.path!,next.hour)-next.passes-(next.warm??0))/3600
      const found=await director.start(next)
      stage.display.setPixelRatio(1)
      tractor=undefined;walker=undefined
      if(next.scene)await stageWinter(next,along)
      const p=pose(0,next.s)
      if(p){
        await city.prepare({x:p.eye[0],z:p.eye[2]},undefined,true)
        await settle(p.eye,p.look)
      }
      for(let i=0;i<600&&!stage.life.region;i++)await new Promise(resolve=>setTimeout(resolve,50))
      if(next.play)stage.scenes.summon(next.play)
      for(let i=0;i<(next.warm??0)*15;i++)expose(0,1/15)
      for(let i=0;i<3;i++)expose(0,1/60)
      return [found,canvas.width,canvas.height,!!stage.life.region]
    },
    async frame(i:number,step=1){
      if(!shot)throw Error('No shot')
      const t=i/BEAT,p=pose(t,travel[Math.min(i,travel.length-1)])
      if(p)await settle(p.eye,p.look)
      const dt=pace(t)*step/shot.fps
      const [a,b]=swing(t),[c,d]=swing(t+1/BEAT),turn=Math.hypot(a-c,b-d)
      const n=step>1?1:shot.blur?.find(b=>t>=b.from&&t<b.to)?.samples??(turn>.6?6:1)
      if(n===1){
        expose(t,dt)
        return canvas.toDataURL('image/jpeg',.95).split(',')[1]
      }
      paper.width=canvas.width;paper.height=canvas.height
      for(let k=0;k<n;k++){
        expose(Math.max(0,t+(k/n-.5)*.9/BEAT),dt/n)
        ink.globalAlpha=1/(k+1)
        ink.drawImage(canvas,0,0)
      }
      return paper.toDataURL('image/jpeg',.95).split(',')[1]
    }
  }})
}
