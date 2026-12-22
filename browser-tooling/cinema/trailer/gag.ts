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
  game:{train:{s:number;speed:number;holding:boolean};table:{next(key:string,index:number,time:number):{run:{arrive:number[]}}[]}}
  stage:{resize():void;display:{domElement:HTMLCanvasElement;setPixelRatio(n:number):void}
    city:{pending:Map<string,unknown>;loaded:Map<string,unknown>;renderQueue:unknown[];loadQueue:unknown[];process(ms?:number):void}}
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
      for(let i=0;i<1000&&(!app.playing||app.loading);i++)await new Promise(resolve=>setTimeout(resolve,50))
      if(!app.playing)throw Error('The ride did not start')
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
      for(let i=0;i<400&&(stage.city.pending.size||stage.city.loaded.size||stage.city.renderQueue.length);i++){
        stage.city.process(40)
        await rest()
      }
      // The game clamps long steps, so a quick clock takes several short ones.
      const n=Math.max(1,Math.ceil(rate/2))
      for(let k=0;k<n;k++)step(rate/60/n)
      look(.1);left--
      return stage.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
    },
  }})
}
