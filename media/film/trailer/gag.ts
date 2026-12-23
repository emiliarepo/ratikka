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
  open(page:string):void
  menu():void
  pages:{map:{focus(x:number,z:number,metres:number):void};covered():{left:number;bottom:number};trip:{cars:MapCar[]}}
  game:{advance(dt:number,input:object):void;onCourtesy?:(does:string)=>void;train:{s:number;speed:number;holding:boolean};table:{next(key:string,index:number,time:number):{run:{arrive:number[]}}[]}}
  stage:{routes:Record<string,{stops:{s:number}[];pose(s:number,lateral?:number):{x:number;y:number;z:number;tx:number;tz:number}}>
    lens:{yaw:number;fly(state:{x:number;y:number;z:number;yaw:number;pitch:number;fov:number}):void}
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

type MapCar={x:number;z:number;entry?:{key:string;speed:number}}
type BoardShot={
  key:string; index:number; hour:number; season:string; weather:string
  cues:[beat:number,what:'map'|'tram'|'ride'][]
  /** Where the player looks from the seat, in radians. */
  turn:number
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
    frame(){app.game.train.speed+=.012;step(1/60)},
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
  // The map and its buttons, pressed as a player would press them.
  let board:BoardShot|undefined
  let due:FrameRequestCallback[]=[],car:MapCar|undefined
  let spot:{x:number;y:number;at:number}|undefined
  const mark=document.createElement('div')
  mark.style.cssText='position:fixed;z-index:99;width:56px;height:56px;margin:-28px;border-radius:50%;background:#fcf9ebaa;border:3px solid #102e32;pointer-events:none;opacity:0'
  function tick(seconds:number){
    now+=seconds*1000
    const calls=due
    due=[]
    for(const call of calls)call(now)
  }
  function finger(beat:number){
    const age=spot?beat-spot.at:9
    mark.style.opacity=String(age<0||age>.8?0:1-age/.8)
    if(spot)mark.style.left=spot.x+'px',mark.style.top=spot.y+'px'
    mark.style.transform=`scale(${.5+.7*Math.min(1,Math.max(0,age)/.5)})`
  }
  const press=(e:Element,x:number,y:number)=>{
    spot={x,y,at:(filmed-1)/28}
    const to={clientX:x,clientY:y,pointerId:1,pointerType:'mouse',isPrimary:true,button:0,bubbles:true}
    e.dispatchEvent(new PointerEvent('pointerdown',to))
    e.dispatchEvent(new PointerEvent('pointerup',to))
  }
  async function cue(what:BoardShot['cues'][0][1]){
    if(what==='map'){
      document.body.append(mark)
      app.open('trip')
      // A tram on its way in the middle of the free part of the map, a little closer than the whole line.
      const {map,trip}=app.pages,person=stage.routes[board!.key].stops[board!.index]
      const here=stage.routes[board!.key].pose(person.s)
      car=trip.cars.filter(c=>c.entry&&c.entry.speed>3&&/^\d+-/.test(c.entry.key)).sort((a,b)=>Math.hypot(a.x-here.x,a.z-here.z)-Math.hypot(b.x-here.x,b.z-here.z))[1]
      if(!car)throw Error('No tram on the map')
      map.focus(car.x,car.z,1500)
      for(let i=0;i<30;i++){tick(1/60);await rest()}
    }else if(what==='tram'){
      const canvas=[...document.querySelectorAll<HTMLCanvasElement>('#atlas canvas')].at(-1)!
      const setCapture=canvas.setPointerCapture
      canvas.setPointerCapture=()=>{}
      const r=canvas.getBoundingClientRect(),{left,bottom}=app.pages.covered()
      press(canvas,r.left+left+(r.width-left)/2,r.top+(r.height-bottom)/2)
      canvas.setPointerCapture=setCapture
    }else{
      const button=document.querySelector<HTMLElement>('#screen .trip-go [data-mode=ride]')
      if(!button)throw Error('No Ride button')
      const r=button.getBoundingClientRect()
      press(button,r.left+r.width/2,r.top+r.height/2)
      button.click()
      await playing()
      app.interrupted=false
      stage.lens.yaw=board!.turn
      spot=undefined
      for(let i=0;i<20;i++){tick(1/30);await rest()}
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
      stage.display.setPixelRatio(devicePixelRatio)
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
  Object.assign(window,{opening:{
    /** The title screen as it stands when the page opens, with its live view. */
    async start({season,weather,hour}:{season:string;weather:string;hour:number}){
      app.loading=false
      Object.assign(app.settings,{season,weather,time:hour*3600,reduced:false,quality:2,ultra:true})
      app.menu()
      stage.resize()
      stage.display.setPixelRatio(devicePixelRatio)
      window.requestAnimationFrame=f=>due.push(f)
      now=(app.last??performance.now())+16
      for(let i=0;i<150;i++){await load();tick(1/30);await rest()}
      return [stage.display.domElement.width]
    },
    async frame(){await load();tick(1/60);for(const a of document.getAnimations())a.finish()},
  }})
  Object.assign(window,{board:{
    /** The page itself on a clock of our own: ride, open the map, tap a moving tram and board it. */
    async start(next:BoardShot){
      board=next;filmed=0
      app.loading=false
      Object.assign(app.settings,{season:next.season,weather:next.weather,reduced:false,quality:2,ultra:true})
      stage.resize()
      stage.display.setPixelRatio(devicePixelRatio)
      tickets.wallet.bought=next.hour*3600-60
      await app.start({key:next.key,mode:'walk',index:next.index,time:next.hour*3600})
      await playing()
      app.interrupted=false
      window.requestAnimationFrame=f=>due.push(f)
      now=(app.last??performance.now())+16
      for(let i=0;i<60;i++){tick(1/30);if(i%6===5)await rest()}
      return [stage.display.domElement.width]
    },
    async frame(){
      if(!board)throw Error('No shot')
      const beat=filmed++/28
      for(const [when,what] of board.cues)if(Math.round(when*28)===filmed-1)await cue(what)
      await load()
      finger(beat)
      tick(1/60)
      // The page's own transitions run on the clock of the wall.
      for(const a of document.getAnimations())a.finish()
    },
  }})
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
      await ready()
      if(await covered())step(0)
      look(.1);left--
      return stage.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
    },
  }})
}
