// Films consecutive frames with the camera fixed to one moving body, and
// counts the pixels on it that jump away in brightness and come back.
type FlickerPose={x:number;y:number;z:number;yaw:number}
type FlickerPoint=[ahead:number,right:number,up:number]
type FlickerRig={eye:FlickerPoint;aim:FlickerPoint;fov:number}
type FlickerTrain={s:number;speed:number;run?:object;path?:{pose(s:number):FlickerRail}}
type FlickerRail={x:number;y:number;z:number;tx:number;tz:number}
type FlickerShot={
  start:{mode:string;key:string;time:number;[name:string]:unknown}
  /** Metres a second for the player's own vehicle. */
  speed?:number
  look?:{yaw?:number;pitch?:number}
  /** Follow the nearest one of these to `near`, or to the player. */
  follow?:'own'|'car'|'tram'|'person'|'metro'; rig?:FlickerRig; near?:{key:string;s:number}|{x:number;y:number;z:number}
  /** Ride the Metro out into the daylight from this station. */
  metro?:{station:string;view:string;seconds:number}
  /** Frames to wait after a redraw of the still shadows. */
  phase?:number
  photo?:boolean
  /** Measure the whole picture, not only what moves. */
  whole?:boolean
  /** Simulated seconds before the first frame, and the longest wait for somebody to follow. */
  warm?:number; patience?:number
}
type FlickerActor={id:number;x:number;y:number;z:number;yaw:number;speed:number}
type FlickerApp={
  loading:boolean; playing:boolean; settings:Record<string,unknown>; action(name:string):unknown
  subway:{
    cityJourney:{clock:number;train?:FlickerTrain;route:{pose(s:number):FlickerRail};rider?:{bearing:number}
      routes:Record<number,{stations:{fi:string}[]}>;frames(direction:0|1):FlickerTrain[]
      start(o:object):void;advance(dt:number,input:object,rate:number):void}
    world?:{choose(view:string):void;look(x:number,y:number):void}
    preparePosition():Promise<void>;occupy(street:boolean):void;end():void;frame(now:number,dt:number,input:object):void
  }
  stage:{
    act:{play?(dt:number,ctx:unknown):void}
    scene:import('three').Scene;camera:import('three').PerspectiveCamera;display:import('three').WebGLRenderer
    city:{prepare(p:object,report:()=>void,all:boolean):Promise<unknown>;failed:Set<string>}
    lens:{yaw:number;pitch:number;bird?:unknown}
    game:{pose:FlickerRail;stock:string;clock:number;train:FlickerTrain&{holding?:boolean};paused:boolean;traffic:{uid:string;key:string;s:number;speed:number}[]}
    fleet:{group:import('three').Object3D;visible:{entry:{uid:string;speed:number};dist:number}[]}
    life:{group:import('three').Object3D;cars:FlickerActor[];people:FlickerActor[]}
    hold:{readonly busy:boolean}
    shadows:{moving:ReadonlySet<import('three').Object3D>;refresh():void}
    routes:Record<string,{pose(s:number):FlickerRail}>
    frame(dt:number,input:object):void;prepare(o:object):Promise<void>;resize():void
  }
}

async () => {
  const T=await import('three')
  const app=(window as Window&typeof globalThis&{ratikka:FlickerApp}).ratikka,{stage}=app
  const {scene,camera,display,game,fleet,life}=stage,gl=stage.gl
  // Something may pass in front or cast its shadow. Flicker turns back again and again.
  const again=4
  app.loading=true
  const heading=(p:FlickerRail)=>({x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-p.tx,-p.tz)})
  let shot:FlickerShot|undefined,spot:FlickerPose|undefined,body:(()=>FlickerPose|undefined)|undefined
  function place({x,y,z,yaw}:FlickerPose,{eye,aim,fov}:FlickerRig){
    const f=[-Math.sin(yaw),-Math.cos(yaw)]
    const at=([a,r,u]:FlickerPoint)=>new T.Vector3(x+f[0]*a-f[1]*r,y+u,z+f[1]*a+f[0]*r)
    camera.position.copy(at(eye))
    camera.lookAt(at(aim))
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const inner=stage.act.play
  stage.act.play=(dt,ctx)=>{
    inner?.(dt,ctx)
    if(!shot?.rig)return
    const p=body?.()??spot
    if(p)place(p,shot.rig)
  }
  // Frames since the shadows of still things were redrawn, and that count before the last redraw.
  let since=0,gap=0
  const {refresh}=stage.shadows
  stage.shadows.refresh=()=>{
    gap=since
    since=0
    refresh()
  }
  /** How much a body flickers depends on where the redraws fall in the film, so begin right after one.
   * Two equal gaps in a row belong to the steady rhythm, not to a tile that arrived. */
  function align(extra:number){
    for(let i=0,last=-1;i<200;i++){
      step(0)
      if(since)continue
      if(gap===last)break
      last=gap
    }
    for(let i=0;i<extra;i++)step(0)
  }
  function step(dt:number){
    since++
    if(shot?.metro)app.subway.frame(performance.now(),dt,{})
    else{
      if(shot?.speed)Object.assign(game.train,{speed:shot.speed,holding:false})
      stage.frame(dt,{})
    }
  }
  const near=<A extends {x:number;z:number}>(rows:readonly A[],p:{x:number;z:number})=>
    [...rows].sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]
  function choose(){
    const from=spot??camera.position
    if(shot?.follow==='own')return ()=>heading(game.pose)
    if(shot?.follow==='tram'){
      const car=fleet.visible.filter(v=>v.entry.speed>3).sort((a,b)=>a.dist-b.dist)[0]
      if(!car)return
      return ()=>{
        const row=game.traffic.find(t=>t.uid===car.entry.uid)
        return row&&heading(stage.routes[row.key].pose(row.s))
      }
    }
    if(shot?.follow==='car'||shot?.follow==='person'){
      const kind=shot.follow==='car'?'cars':'people'
      const {id}=near(life[kind].filter(a=>a.speed>(kind==='cars'?3:.5)),from)??{}
      if(id===undefined)return
      // Cars and people may be updated less often than they are drawn. Between
      // updates the camera goes on at an even speed, as the body should.
      let last:FlickerPose&{clock:number}|undefined,v={x:0,y:0,z:0,yaw:0}
      return ()=>{
        const a=life[kind].find(a=>a.id===id),{clock}=game
        if(!a)return
        if(!last||a.x!==last.x||a.z!==last.z){
          const dt=last?clock-last.clock:0
          if(last&&dt>0)v={x:(a.x-last.x)/dt,y:(a.y-last.y)/dt,z:(a.z-last.z)/dt,yaw:Math.atan2(Math.sin(a.yaw-last.yaw),Math.cos(a.yaw-last.yaw))/dt}
          last={x:a.x,y:a.y,z:a.z,yaw:a.yaw,clock}
        }
        const dt=clock-last.clock
        return {x:last.x+v.x*dt,y:last.y+v.y*dt,z:last.z+v.z*dt,yaw:last.yaw+v.yaw*dt}
      }
    }
  }
  // A canvas can be copied until the end of the task that drew it, on WebGPU as
  // on WebGL. Rows run from the bottom up.
  const copy=new OffscreenCanvas(1,1),ink=copy.getContext('2d',{willReadFrequently:true})!
  function grab(){
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    if(copy.width!==w||copy.height!==h)Object.assign(copy,{width:w,height:h})
    ink.setTransform(1,0,0,-1,0,h)
    ink.drawImage(display.domElement,0,0)
    return new Uint8Array(ink.getImageData(0,0,w,h).data.buffer)
  }
  function without<R>(objects:readonly import('three').Object3D[],draw:()=>R){
    const was=objects.map(o=>o.visible)
    for(const o of objects)o.visible=false
    try{return draw()}finally{objects.forEach((o,i)=>{o.visible=was[i]})}
  }
  const late=display as {missed?:number;beginFrame?():void}
  /** A phone leaves out what has no shader yet, and a film without the saloon shows the street go by instead. It counts
   * those shapes, but a vehicle far away only waits in the queue of `hold`. Shaders are only built between frames, so
   * wait for them until this many in a row were whole. WebGL builds them at once and counts nothing. */
  async function whole(draw:()=>void,rows:number){
    if(late.missed===undefined)return
    for(let i=0,good=0;good<rows;i++){
      draw()
      const waiting=late.missed||stage.hold.busy
      good=waiting?0:good+1
      if(!waiting)continue
      if(i>=900)throw Error(`${late.missed||'Some'} shapes were never drawn`)
      await new Promise(resolve=>setTimeout(resolve,50))
    }
  }
  // Pixels of the moving bodies, but not of the street behind their glass.
  async function outline(){
    const clear:import('three').Object3D[]=[],roots:import('three').Object3D[]=[fleet.group,life.group]
    const metro=scene.getObjectByName('Metro trains')
    if(metro)roots.push(metro)
    scene.traverseVisible(o=>{
      const m:unknown='material' in o?o.material:undefined
      if([m].flat().some(m=>m instanceof T.Material&&m.transparent))clear.push(o)
    })
    const auto=display.shadowMap.autoUpdate
    display.shadowMap.autoUpdate=false
    const draw=()=>{display.render(scene,camera);return grab()}
    const hide=()=>without(clear,()=>[draw(),without(roots,draw)])
    // Nothing else draws straight to the canvas, so this needs shaders of its own.
    let pair=hide()
    await whole(()=>{
      // Every frame may bring back only so many shapes, too.
      late.beginFrame?.()
      pair=hide()
    },1)
    const [a,b]=pair
    display.shadowMap.autoUpdate=auto
    return Uint8Array.from({length:a.length/4},(_,i)=>+(Math.abs(a[i*4]-b[i*4])+Math.abs(a[i*4+1]-b[i*4+1])+Math.abs(a[i*4+2]-b[i*4+2])>6))
  }
  // Moving casters that a cached shadow map would leave behind.
  const poses=new WeakMap<import('three').Object3D,string>()
  function stray(found:Set<string>){
    scene.traverseVisible(o=>{
      if(!(o instanceof T.Mesh)||!o.castShadow)return
      const now=o.matrixWorld.elements.join(),was=poses.get(o)
      poses.set(o,now)
      if(was===undefined||was===now)return
      const names:string[]=[]
      for(let a:import('three').Object3D|null=o;a;a=a.parent){
        if(stage.shadows.moving.has(a))return
        names.push(a.name||a.type)
      }
      found.add(names.join(' < '))
    })
  }
  let film:{frames:Uint8Array[];turns:Uint8Array;mask:Uint8Array;w:number;h:number}|undefined
  return Object.assign(window,{flicker:{
    async start(next:FlickerShot){
      shot=next
      body=spot=undefined
      if(stage.lens.bird){
        app.loading=false
        app.action('photo')
        while(stage.lens.bird)await new Promise(requestAnimationFrame)
      }
      if(app.subway.world)app.subway.end()
      app.loading=true
      if(next.metro){
        const j=app.subway.cityJourney,index=j.routes[0].stations.findIndex(s=>s.fi===next.metro?.station)
        if(index<0)throw Error('No station '+next.metro.station)
        j.start({mode:'ride',index,direction:0,time:next.start.time})
        for(let t=0;t<next.metro.seconds;t+=.5)j.advance(.5,{},1)
        await app.subway.preparePosition()
        app.subway.occupy(false)
        app.subway.world!.choose(next.metro.view)
        if(j.rider&&next.look?.yaw)j.rider.bearing=next.look.yaw
      }else{
        await stage.prepare(next.start)
        if(next.start.stock&&game.stock!==next.start.stock)throw Error(`${next.start.stock} does not run here`)
        Object.assign(stage.lens,next.look)
        if(next.near){
          spot='key' in next.near?heading(stage.routes[next.near.key].pose(next.near.s)):{...next.near,yaw:0}
          await stage.city.prepare({...spot,tx:1,tz:0},()=>{},true)
        }
      }
      for(let t=0;t<(next.warm??0);t+=1/15)step(1/15)
      for(let t=0;next.follow&&!(body=choose());t+=1/15){
        if(t>(next.patience??90))throw Error('Nobody to follow')
        step(1/15)
      }
      if(next.photo){
        app.playing=true
        app.loading=false
        app.action('photo')
        if(!stage.lens.bird)throw Error('No photo mode')
        app.loading=true
      }
      if(app.settings.shadows&&!next.metro)align(next.phase??0)
    },
    async set(settings:Record<string,unknown>){
      Object.assign(app.settings,settings)
      stage.resize()
      // Some shadows and pictures are drawn anew only in every ninth frame or so.
      await whole(()=>step(0),20)
      if(app.settings.shadows&&shot&&!shot.metro)align(shot.phase??0)
      // Tiles and the resized buffers.
      for(let i=0;i<8;i++)step(1/60)
    },
    /** `area` keeps to the middle of the picture, where the followed body is. */
    async film(count:number,hz:number,area:[w:number,h:number],threshold:number){
      const frames:Uint8Array[]=[],strays=new Set<string>(),redrawn:number[]=[],began=game.train.s
      for(let i=0;i<count;i++){
        step(1/hz)
        if(i)stray(strays);else stray(new Set())
        if(!since)redrawn.push(i)
        frames.push(grab())
      }
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,mask=shot?.photo||shot?.whole?new Uint8Array(w*h).fill(1):await outline()
      const turns=new Uint8Array(w*h)
      let size=0,patch=0
      const light=(p:Uint8Array,i:number)=>(p[i*4]*54+p[i*4+1]*183+p[i*4+2]*19)>>8
      for(let i=0;i<w*h;i++){
        if(Math.abs(i%w/w-.5)*2>area[0]||Math.abs(Math.floor(i/w)/h-.5)*2>area[1])mask[i]=0
        if(!mask[i])continue
        size++
        let lo=light(frames[0],i),hi=lo,way=0
        for(let k=1;k<count;k++){
          const v=light(frames[k],i)
          if(v>hi)hi=v
          if(v<lo)lo=v
          if(way>=0&&hi-v>threshold){turns[i]+=+(way>0);way=-1;lo=hi=v}
          else if(way<=0&&v-lo>threshold){turns[i]+=+(way<0);way=1;lo=hi=v}
        }
      }
      // A thin edge crawls as it moves, so count only pixels inside a patch.
      const around=[-w-1,-w,-w+1,-1,1,w-1,w,w+1]
      for(let i=w+1;i<w*h-w-1;i++)if(turns[i]>=again&&around.reduce((n,d)=>n+ +(turns[i+d]>=again),0)>6)patch++
      if(gl.getError()||stage.city.failed.size)throw Error('Failed scene '+[...stage.city.failed,...(display as {faults?:string[]}).faults??[]].join(' ').slice(0,1500))
      film={frames,turns,mask,w,h}
      return {body:size/(w*h),flicker:patch/Math.max(1,size),moved:game.train.s-began,strays:[...strays],redrawn}
    },
    /** One filmed frame, with the flicker in red on request. */
    picture(frame:number,marked:boolean){
      if(!film)throw Error('Nothing filmed')
      const {frames,turns,mask,w,h}=film,canvas=document.createElement('canvas')
      Object.assign(canvas,{width:w,height:h})
      const ink=canvas.getContext('2d')!,image=ink.createImageData(w,h),p=frames[frame]
      for(let i=0;i<w*h;i++){
        const o=((h-1-Math.floor(i/w))*w+i%w)*4,dim=marked?mask[i]?.6:.2:1
        for(let c=0;c<3;c++)image.data[o+c]=p[i*4+c]*dim
        if(marked&&turns[i]>=again)image.data[o]=255
        image.data[o+3]=255
      }
      ink.putImageData(image,0,0)
      return canvas.toDataURL('image/jpeg',.9).split(',')[1]
    },
  }})&&true
}
