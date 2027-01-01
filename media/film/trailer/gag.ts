// The inspectors act for themselves. This plays a real ride with an empty
// wallet, waits for them, and films the stunt so that it lands on the beat.
// A stunt fills its beats, unless it has a length of its own: then the film cuts away before it ends.
type GagPhase=[on:'asking'|'windup'|'searching'|'holding'|'stunt'|'after',beats:number,rate?:number|null,whole?:number]
type GagShot={
  frames:number; season:string; weather:string; hour:number; ride:'metro'|'tram'
  key?:string; direction?:0|1; index:number; phases:GagPhase[]; fov?:number
  /** A throw of this kind and no longer than this, followed from the side. Of the open
   * views it takes the one that looks towards this place, given as x and z. */
  throw?:{kind:string;far:number;toward:[x:number,z:number];up:number;fov:number;
    /** Fly along, this many metres from the passenger, who stays large in the picture. `below` metres lower it looks up
     * a little, with sky behind them instead of ground that rushes by and flashes. */
    beside?:number;below?:number
    /** From this share of the flight on the camera stays where it is, and the passenger drops out of the picture. */
    leave?:number}
}
type GagActor={x:number;y:number;z:number}
type GagLanding={kind:string;soft:GagActor;apex:number}
type GagExit={kind:'flight';door:GagActor;out:{x:number;z:number};landing:GagLanding}|{kind:'slide'}
type GagCamera={position:{set(x:number,y:number,z:number):void};lookAt(x:number,y:number,z:number):void}
type GagCar={id:number;x:number;z:number}
type GagShow={
  playing:boolean;landed:boolean;duration:number
  begin(exit:GagExit,...rest:unknown[]):void
  draw(dt:number,clock:number,light:object,actors:readonly GagActor[],camera:GagCamera,frame:(fov:number)=>void,wearing:boolean):boolean
}
type GagTickets={
  wallet:{rides:number;bought:unknown}; summoned:boolean
  patrol?:{asking?:unknown;holding?:unknown;officers:GagActor[]}
  show?:GagShow
  vehicle?:{rise():void;rider?:{x:number;z:number;bearing:number;pitch:number}}
}
type GagApp={
  playing:boolean; loading:boolean; interrupted:boolean; last?:number
  settings:Record<string,unknown>; tickets:GagTickets
  step(now:number):void; action(name:string):void
  start(options:object):Promise<void>
  subway:{launch(start:object):void}
  game:{train:{s:number;speed:number;holding:boolean};table:{next(key:string,index:number,time:number):{run:{arrive:number[]}}[]}}
  stage:{
    life:{traffic?:{visible(...given:unknown[]):GagCar[]}}
    scene:{traverse(each:(o:{name:string;layers:{disableAll():void}})=>void):void}
    resize():void;display:{domElement:HTMLCanvasElement;setPixelRatio(n:number):void}
    city:{places?(key:string):readonly GagActor[];ground:{tiles:Map<string,{plants:[x:number,y:number,z:number,h:number,kind:string][]}>;surface(x:number,z:number,y?:number):{y:number}};pending:Map<string,unknown>;loaded:Map<string,unknown>;renderQueue:unknown[];loadQueue:unknown[];process(ms?:number):void}}
}

() => {
  const app=(window as unknown as {ratikka:GagApp}).ratikka,{tickets,stage}=app
  const rest=()=>new Promise(resolve=>setTimeout(resolve))
  const {filmBeat:BEAT=28,filmRate:RATE=60}=window as {filmBeat?:number;filmRate?:number}
  let now=0,shot:GagShot|undefined,phase=0,left=0,rate=1,facing=0
  function step(seconds:number){
    now+=seconds*1000
    app.step(now)
  }
  // The rider stands up and turns to whoever is talking.
  function look(ease=.12){
    const {vehicle:v,patrol,show}=tickets,officer=patrol?.officers[0]
    if(!v||!officer||show?.playing)return
    v.rise()
    const r=v.rider
    if(!r)return
    const turn=Math.atan2(officer.x-r.x,-(officer.z-r.z))-r.bearing
    facing=Math.atan2(Math.sin(turn),Math.cos(turn))
    r.bearing+=facing*ease
    r.pitch+=(-.12-r.pitch)*ease
  }
  const reached=(event:GagPhase[0])=>{
    const {patrol,show}=tickets
    return event==='stunt'||event==='windup'?!!show?.playing:event==='after'||event==='searching'||(event==='asking'?!!patrol?.asking:!!patrol?.holding)
  }
  /** A Metro ride can put its loading cover up again before a station. That waits for frames, so hand them out. */
  async function covered(){
    let waited=false
    for(let i=0;app.loading;i++){
      if(i>1500)throw Error('The loading cover stays up')
      waited=true
      tick(0)
      await new Promise(resolve=>setTimeout(resolve,20))
    }
    return waited
  }
  /** Choose the throw, and pan with the passenger from the door to the landing. */
  async function still(want:NonNullable<GagShot['throw']>){
    const root=document.querySelector<HTMLScriptElement>('script[type=module]')!.src
    const {findLanding,openAir,flight}=await import(new URL('scene/inspectors/landing.js',root).href) as {
      flight(from:GagActor,to:GagActor,apex:number):{at(t:number):GagActor}
      findLanding(ground:unknown,door:GagActor,platform:GagActor,season:string):GagLanding|null
      openAir(ground:unknown,x:number,y:number,z:number):boolean
    }
    const {keepClear}=await import(new URL('life/people/clear.js',root).href) as {keepClear(places:object[]):void}
    const show=tickets.show,ground=stage.city.ground
    if(!show)throw Error('No inspectors')
    const {begin,draw}=show
    // The driver's own breath in the cold would hang before the camera.
    stage.scene.traverse(o=>{if(o.name==='Hengitys ja hiekka')o.layers.disableAll()})
    let place:((camera:GagCamera,frame:(fov:number)=>void)=>void)|undefined,crew:GagActor[]=[],past=0
    show.begin=(exit,...rest)=>{
      if(exit.kind!=='flight')throw Error('Nobody flies here')
      const {door,out}=exit,x=door.x+out.x,z=door.z+out.z,foot={x,y:ground.surface(x,z,door.y-1.1).y,z}
      let best:{landing:GagLanding;eye:GagActor;close:GagActor;score:number;way:number[]}|undefined
      const seen=new Set<string>(),half=Math.tan(want.fov*Math.PI/360)
      for(let i=0;i<260;i++){
        const landing=findLanding(ground,door,foot,shot!.season)
        if(!landing)continue
        const {soft,apex,kind}=landing,dx=soft.x-door.x,dz=soft.z-door.z,d=Math.hypot(dx,dz)
        seen.add(kind+' '+d.toFixed())
        if(kind!==want.kind||d>want.far||apex>17)continue
        const u=dx/d,v=dz/d,close={x:soft.x+u*4.6-v*.9,y:soft.y+.75,z:soft.z+v*4.6+u*.9}
        let clear=true
        for(let n=0;n<12&&clear;n++){
          const f=n/12
          clear=openAir(ground,close.x+(soft.x-close.x)*f,close.y,close.z+(soft.z-close.z)*f)
        }
        if(!clear)continue
        const mid={x:door.x+dx/2,z:door.z+dz/2},top={...mid,y:door.y+apex},far=Math.max((apex+3.6)/2/half,(d+7)/2/half*9/16)
        for(let k=0;k<24;k++){
          const a=k*Math.PI/12,ex=mid.x+far*Math.cos(a),ez=mid.z+far*Math.sin(a),aside=Math.abs(Math.cos(a)*dz-Math.sin(a)*dx)/d
          if(aside<.75)continue
          const b=Math.hypot(want.toward[0]-mid.x,want.toward[1]-mid.z)
          const view=-(Math.cos(a)*(want.toward[0]-mid.x)+Math.sin(a)*(want.toward[1]-mid.z))/b
          const score=view+.4*aside-d/60-apex/40
          if(best&&score<=best.score)continue
          const floor=ground.surface(ex,ez,soft.y).y,eye={x:ex,y:floor+want.up,z:ez}
          if(Math.abs(floor-soft.y)>3)continue
          // Neither a house nor a tree between the camera and any part of the throw.
          const trees=[...new Set([...ground.tiles.values()].flatMap(t=>t.plants))].filter(p=>p[3]>1.2&&Math.hypot(p[0]-mid.x,p[2]-mid.z)<far+9)
          const lamps=[...ground.tiles.keys()].flatMap(key=>stage.city.places?.(key)??[]).filter(p=>Math.hypot(p.x-mid.x,p.z-mid.z)<far+9)
          let open=true
          // Nor a lamp post before the door or the landing.
          for(const aim of [door,soft])for(let n=0;n<12;n++){
            const f=.2+n*.07,x=eye.x+(aim.x-eye.x)*f,z=eye.z+(aim.z-eye.z)*f
            if(lamps.some(p=>Math.hypot(p.x-x,p.z-z)<1.9))open=false
          }
          for(const aim of [door,{x:(door.x+mid.x)/2,y:door.y+apex*.75,z:(door.z+mid.z)/2},top,{x:(soft.x+mid.x)/2,y:door.y+apex*.75,z:(soft.z+mid.z)/2},soft])for(let n=0;n<24&&open;n++){
            const f=n/24,x=eye.x+(aim.x-eye.x)*f,y=eye.y+(aim.y+.4-eye.y)*f,z=eye.z+(aim.z-eye.z)*f
            open=openAir(ground,x,y,z)&&!trees.some(p=>Math.hypot(p[0]-x,p[2]-z)<Math.max(1.2,p[3]*.32)&&y<p[1]+p[3]+.5)
          }
          if(open)best={landing,eye,close,score,way:[d,apex,far,a,ex,ez]}
        }
      }
      if(!best)throw Error('No such throw here, only '+[...seen].sort().join(', '))
      const {landing,eye,close}=best,{soft,apex}=landing,arc=flight(door,soft,apex)
      const d=Math.hypot(soft.x-door.x,soft.z-door.z),u=(soft.x-door.x)/d,v=(soft.z-door.z)/d
      place=(camera,frame)=>{
        // The legs from close by, with the tram behind them.
        if(past>show.duration+.3){
          camera.position.set(close.x,close.y,close.z)
          camera.lookAt(soft.x-v*.25,soft.y+.85,soft.z+u*.25)
          frame(42)
          return
        }
        if(want.beside){
          const p=arc.at(Math.min(past,(want.leave??1)*show.duration)),dx=eye.x-p.x,dz=eye.z-p.z,near=want.beside/Math.hypot(dx,dz),y=Math.max(p.y+.3-(want.below??0),soft.y+1.5)
          camera.position.set(p.x+dx*near,y,p.z+dz*near)
          camera.lookAt(p.x,p.y+.3,p.z)
          frame(want.fov)
          return
        }
        // Stay on the clear sight line, inside the parked vans, as the passenger turns.
        const p=arc.at(past),dx=eye.x-p.x,dy=eye.y-p.y,dz=eye.z-p.z,scale=10/Math.hypot(dx,dy,dz)
        camera.position.set(p.x+dx*scale,p.y+dy*scale,p.z+dz*scale)
        camera.lookAt(p.x,p.y+.25,p.z)
        frame(34)
      }
      past=-.75
      console.warn('throw',landing.kind,best.way.map(w=>w.toFixed(1)).join(' '))
      begin.call(show,{...exit,landing},...rest)
      // The two inspectors have stepped out with the passenger, and nobody else stands before the door.
      crew=[1,-1].map(side=>({x:door.x+out.x*.75-out.z*side*.95,y:foot.y,z:door.z+out.z*.75+out.x*side*.95,
        yaw:Math.atan2(-out.x,-out.z),speed:0,pose:'stand',officer:true,id:side>0?70113:70241}))
      // Nor does anybody around the landing, or between it and the camera.
      const away=Math.hypot(eye.x-soft.x,eye.z-soft.z),watch=[9,12].map(m=>({x:soft.x+(eye.x-soft.x)*m/away,y:soft.y,z:soft.z+(eye.z-soft.z)*m/away,radius:3}))
      keepClear([...[0,1.5,3,4.5,6].map(m=>({x:door.x+out.x*m,y:foot.y,z:door.z+out.z*m,radius:2.4})),{x:soft.x,y:soft.y,z:soft.z,radius:8},...watch])
      // No car stands or stops around the landing. One that is taken away stays away.
      const {traffic}=stage.life
      if(traffic){
        const {visible}=traffic,gone=new Set<number>()
        traffic.visible=(...given)=>visible.apply(traffic,given).filter(c=>{
          if(Math.hypot(c.x-soft.x,c.z-soft.z)<14||Math.hypot(c.x-eye.x,c.z-eye.z)<5)gone.add(c.id)
          return !gone.has(c.id)
        })
      }
    }
    show.draw=(dt,clock,light,actors,camera,frame,wearing)=>{
      const flying=show.playing
      if(flying)past+=dt
      const up=Math.min(1,Math.max(0,past/.5))
      const done=draw.call(show,dt,clock,light,flying&&crew.length?crew.map(c=>({...c,look:[0,.7*up*(1-Math.min(1,Math.max(0,past-show.duration+.8)))]})):actors,camera,frame,wearing)
      // After the doorway, and until the game shows the fine on the forehead.
      if(flying&&place&&past>.22&&past<show.duration+1.6)place(camera,frame)
      return done
    }
  }
  /** Finish the rooms of the station ahead between two frames, so the cover stays down. */
  async function ready(){
    const {works}=await import(new URL('core/works.js',document.querySelector<HTMLScriptElement>('script[type=module]')!.src).href) as {works:{idle:boolean;run(ms:number):void}}
    for(let i=0;i<4000&&!works.idle&&!app.loading;i++){
      works.run(24)
      await rest()
    }
  }
  async function until(event:GagPhase[0],limit=260){
    for(let i=0;i<limit*15;i++){
      // The inspectors get off when it does, so ask for them again.
      if(await covered())tickets.summoned=true
      if(reached(event)){
        for(let k=0;k<40;k++)look()
        return
      }
      step(1/15);look()
      await ready()
      if(i%6===5)await rest()
    }
    throw Error('The inspectors never reached '+event)
  }
  // The driver's own view, controls included. The page itself is photographed.
  Object.assign(window,{shift:{
    async start({key,s,speed,hour,season,weather}:{key:string;s:number;speed:number;hour:number;season:string;weather:string}){
      app.loading=false
      Object.assign(app.settings,{season,weather,reduced:false,quality:2,ultra:true})
      stage.resize()
      stage.display.setPixelRatio(devicePixelRatio)
      await app.start({key,mode:'drive',s,time:hour*3600,view:'cab'})
      app.interrupted=true
      window.requestAnimationFrame=()=>0
      now=(app.last??performance.now())+16
      const {train}=app.game
      for(let i=0;i<60;i++){
        train.speed=speed;train.holding=false
        step(1/30)
        if(i%6===5)await rest()
      }
      return [train.s,train.speed]
    },
    frame(){app.game.train.speed+=.72/RATE;step(1/RATE)},
  }})
  async function load(){
    for(let i=0;i<400&&(stage.city.pending.size||stage.city.loaded.size||stage.city.renderQueue.length);i++){
      stage.city.process(40)
      await rest()
    }
  }
  async function playing(){
    // The Metro starts to play once under its cover before the station is ready.
    let steady=0
    for(let i=0;i<1200&&steady<10;i++){
      steady=app.playing&&!app.loading?steady+1:0
      if(steady)app.interrupted=true
      // Loading waits for frames, also when we hand them out ourselves.
      if(due.length)tick(1/60)
      await new Promise(resolve=>setTimeout(resolve,50))
    }
    if(steady<10)throw Error('The trip did not start')
  }
  let due:FrameRequestCallback[]=[]
  function tick(seconds:number){
    now+=seconds*1000
    const calls=due
    due=[]
    for(const call of calls)call(now)
  }
  Object.assign(window,{gag:{
    async start(next:GagShot){
      shot=next;phase=0;left=0
      // The street director holds the game in its loading state.
      app.loading=false
      Object.assign(app.settings,{season:next.season,weather:next.weather,reduced:false,quality:2,ultra:true,fov:next.fov??62})
      stage.resize()
      stage.display.setPixelRatio(devicePixelRatio)
      tickets.wallet.rides=3;tickets.wallet.bought=null;tickets.summoned=true
      if(next.ride==='metro')app.subway.launch({mode:'ride',index:next.index,direction:next.direction??0,time:next.hour*3600})
      else{
        const key=next.key??'',{run}=app.game.table.next(key,next.index,next.hour*3600)[0]
        await app.start({key,mode:'ride',index:next.index,time:run.arrive[next.index]-6})
      }
      await playing()
      app.interrupted=true
      // The interrupted game takes no steps of its own in these.
      window.requestAnimationFrame=f=>due.push(f)
      now=(app.last??performance.now())+16
      await until(next.phases[0][0])
      if(next.throw)await still(next.throw)
      return [tickets.show?.duration,facing]
    },
    async frame(){
      if(!shot)throw Error('No shot')
      if(left<=0){
        const [event,beats,pace,whole]=shot.phases[phase++]
        if(event==='searching')app.action('ticket')
        await until(event)
        // The film may have cut away in the middle of the flight. Nobody sees the rest of it.
        if(event==='after')for(let i=0;i<600&&tickets.show?.playing&&!tickets.show.landed;i++)step(1/60)
        left=Math.round(beats*BEAT)
        // A flight or a slide always ends exactly on its last beat.
        rate=pace??(event==='stunt'?(tickets.show?.duration??1)/((whole??beats)*BEAT/RATE):1)
      }
      await load()
      // The game clamps long steps, so a quick clock takes several short ones.
      const n=Math.max(1,Math.ceil(rate*30/RATE))
      for(let k=0;k<n;k++)step(rate/RATE/n)
      await ready()
      if(await covered())step(0)
      look(.1);left--
      return stage.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
    },
  }})
}
