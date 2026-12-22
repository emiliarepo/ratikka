// The inspectors act for themselves. This plays a real ride with an empty
// wallet, waits for them, and films the stunt so that it lands on the beat.
type GagPhase=[on:'asking'|'windup'|'searching'|'holding'|'stunt'|'after',beats:number,rate?:number]
type GagShot={
  frames:number; season:string; weather:string; hour:number; ride:'metro'|'tram'
  key?:string; direction?:0|1; index:number; phases:GagPhase[]; fov?:number
}
type GagActor={x:number;y:number;z:number}
type GagTickets={
  wallet:{rides:number;bought:unknown}; summoned:boolean
  patrol?:{asking?:unknown;holding?:unknown;officers:GagActor[]}
  show?:{playing:boolean;duration:number}
  vehicle?:{rise():void;rider?:{x:number;z:number;bearing:number;pitch:number}}
}
type GagApp={
  playing:boolean; loading:boolean; interrupted:boolean; last?:number
  settings:Record<string,unknown>; tickets:GagTickets
  step(now:number):void; action(name:string):void
  start(options:object):Promise<void>
  subway:{launch(start:object):void}
  game:{advance(dt:number,input:object):void;onCourtesy?:(does:string)=>void;train:{s:number;speed:number;holding:boolean};table:{next(key:string,index:number,time:number):{run:{arrive:number[]}}[]}}
  stage:{routes:Record<string,{stops:{s:number}[];pose(s:number,lateral?:number):{x:number;y:number;z:number;tx:number;tz:number}}>
    lens:{fly(state:{x:number;y:number;z:number;yaw:number;pitch:number;fov:number}):void}
    resize():void;frame(dt:number,input:object):void;display:{domElement:HTMLCanvasElement;setPixelRatio(n:number):void}
    city:{pending:Map<string,unknown>;loaded:Map<string,unknown>;renderQueue:unknown[];loadQueue:unknown[];process(ms?:number):void}}
}

type GagView=[beat:number,along:number,right:number,up:number]
/** Somebody stands on the track. The camera moves in metres down the track, right and up from them. */
type WaitShot={
  frames:number; season:string; weather:string; hour:number; key:string; s:number; fov:number
  eye:GagView[]; look:GagView[]
  /** Simulated seconds for each filmed second from this beat on. */
  pace:[beat:number,rate:number][]
}

() => {
  const app=(window as unknown as {ratikka:GagApp}).ratikka,{tickets,stage}=app
  const rest=()=>new Promise(resolve=>setTimeout(resolve))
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
  async function until(event:GagPhase[0],limit=260){
    for(let i=0;i<limit*15;i++){
      if(reached(event)){
        for(let k=0;k<40;k++)look()
        return
      }
      step(1/15);look()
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
      stage.display.setPixelRatio(1)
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
    frame(){app.game.train.speed+=.012;step(1/60)},
  }})
  async function load(){
    for(let i=0;i<400&&(stage.city.pending.size||stage.city.loaded.size||stage.city.renderQueue.length);i++){
      stage.city.process(40)
      await rest()
    }
  }
  // The player stands in the way, and a timetable tram does the rest.
  let wait:WaitShot|undefined,filmed=0
  function stand(beat:number){
    if(!wait)return
    const {key,s,fov}=wait
    const [eye,look]=[wait.eye,wait.look].map(keys=>{
      const i=Math.max(0,keys.findLastIndex(k=>k[0]<=beat)),a=keys[i],b=keys[i+1]??a
      const u=Math.min(1,(beat-a[0])/(b[0]-a[0]||1)),q=u*u*(3-2*u)
      const [along,right,up]=[1,2,3].map(j=>a[j]+(b[j]-a[j])*q),p=stage.routes[key].pose(s+along,right)
      return [p.x,p.y+up,p.z]
    })
    const x=look[0]-eye[0],y=look[1]-eye[1],z=look[2]-eye[2]
    stage.lens.fly({x:eye[0],y:eye[1],z:eye[2],yaw:Math.atan2(-x,-z),pitch:Math.atan2(y,Math.hypot(x,z)),fov})
  }
  // A free camera stops the game, so the tram moves first.
  function film(beat:number,seconds:number){
    app.game.advance(seconds,{})
    stand(beat)
    stage.frame(seconds,{})
  }
  Object.assign(window,{wait:{
    async start(next:WaitShot){
      wait=next;filmed=0
      app.loading=false
      Object.assign(app.settings,{season:next.season,weather:next.weather,reduced:false,quality:2,ultra:true})
      stage.resize()
      stage.display.setPixelRatio(1)
      const route=stage.routes[next.key],p=route.pose(next.s)
      // The next tram to stop just past the player is less than a minute away.
      const index=route.stops.findIndex(stop=>stop.s>next.s),{run}=app.game.table.next(next.key,index,next.hour*3600)[0]
      await app.start({mode:'walk',view:'follow',key:next.key,time:run.arrive[index]-(route.stops[index].s-next.s)/6-30,
        point:{x:p.x,y:p.y,z:p.z,bearing:Math.atan2(-p.tx,p.tz),pitch:0}})
      if(!app.playing)throw Error('The walk did not start')
      app.interrupted=true
      window.requestAnimationFrame=()=>0
      let rung=false
      app.game.onCourtesy=()=>{rung=true}
      for(let i=0;i<240*15&&!rung;i++){
        app.game.advance(1/15,{})
        if(i%60===59)await rest()
      }
      if(!rung)throw Error('No tram came')
      for(let i=0;i<20;i++)film(0,1/60)
    },
    async frame(){
      if(!wait)throw Error('No shot')
      const beat=filmed++/28,rate=wait.pace.findLast(p=>p[0]<=beat)?.[1]??1
      await load()
      film(beat,rate/60)
      return stage.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
    },
  }})
  Object.assign(window,{gag:{
    async start(next:GagShot){
      shot=next;phase=0;left=0
      // The street director holds the game in its loading state.
      app.loading=false
      Object.assign(app.settings,{season:next.season,weather:next.weather,reduced:false,quality:2,ultra:true,fov:next.fov??62})
      stage.resize()
      stage.display.setPixelRatio(1)
      tickets.wallet.rides=3;tickets.wallet.bought=null;tickets.summoned=true
      if(next.ride==='metro')app.subway.launch({mode:'ride',index:next.index,direction:next.direction??0,time:next.hour*3600})
      else{
        const key=next.key??'',{run}=app.game.table.next(key,next.index,next.hour*3600)[0]
        await app.start({key,mode:'ride',index:next.index,time:run.arrive[next.index]-6})
      }
      // The Metro starts to play once under its cover before the station is ready.
      let steady=0
      for(let i=0;i<1200&&steady<10;i++){
        steady=app.playing&&!app.loading?steady+1:0
        if(steady)app.interrupted=true
        await new Promise(resolve=>setTimeout(resolve,50))
      }
      if(steady<10)throw Error('The ride did not start')
      app.interrupted=true
      window.requestAnimationFrame=()=>0
      now=(app.last??performance.now())+16
      await until(next.phases[0][0])
      return [tickets.show?.duration,facing]
    },
    async frame(){
      if(!shot)throw Error('No shot')
      if(left<=0){
        const [event,beats,pace]=shot.phases[phase++]
        if(event==='searching')app.action('ticket')
        await until(event)
        left=Math.round(beats*28)
        // A flight or a slide always ends exactly on its last beat.
        rate=pace??(event==='stunt'?(tickets.show?.duration??1)/(left/60):1)
      }
      await load()
      // The game clamps long steps, so a quick clock takes several short ones.
      const n=Math.max(1,Math.ceil(rate/2))
      for(let k=0;k<n;k++)step(rate/60/n)
      look(.1);left--
      return stage.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
    },
  }})
}
