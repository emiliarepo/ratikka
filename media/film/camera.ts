// Runtime view of the QA hook consumed by the offline recorder.
type FilmVec2 = [number, number]
type FilmVec3 = [number, number, number]
type FilmShot = {
  name: string; seconds: number; key: string; s: number; speed: number; hour: number; fov: number;
  eye?: FilmVec3|null; look?: FilmVec3|null; dolly?: FilmVec3; aim?: FilmVec3;
  angle?: FilmVec2; pan?: FilmVec2; world?: boolean; doors?: boolean;
  season?: string; weather?: string; view?: string; seat?: number; stock?: string; fullRaster?: boolean;
  station?(u: number): number; rig?(u: number): {eye: FilmVec3; look: FilmVec3}|undefined;
}
type RecorderApp = {
  loading: boolean
  settings: object
  stage: {
    lens: {free: unknown; yaw: number; pitch: number;
      fly(pose: {x: number; y: number; z: number; pitch: number; yaw: number; fov: number}): void}
    frame(dt: number, input: object): void
    resize(): void
    prepare(request: {mode: 'drive'; view: string; key: string; s: number;
      time: number; seat: number; stock?: string}): Promise<unknown>
    routes: Record<string, {first: number}>
    gl: Pick<WebGL2RenderingContext, 'getError'|'isContextLost'|'drawingBufferWidth'|'drawingBufferHeight'>
    city: {failed: {size: number}}
    display: {setPixelRatio(ratio: number): void; domElement: HTMLCanvasElement}
  }
  game: {
    stock: unknown
    route: {pose(s: number, lateral: number): {x: number; y: number; z: number}}
    train: {s: number; speed: number; open: boolean; holding: boolean; stop: unknown}
    advance(dt: number, input: object): void
  }
}

interface Window { ratikka: RecorderApp }

()=>{
  // The main loop relinquishes the frame clock to the recorder. Each take
  // still renders the game's train, crowds, lights, weather and passing traffic.
  const a=window.ratikka,s=a.stage,g=a.game
  a.loading=true
  let shot: FilmShot
  function slide(p: FilmVec2,d: FilmVec2|undefined,q: number): FilmVec2
  function slide(p: FilmVec3,d: FilmVec3|undefined,q: number): FilmVec3
  function slide(p: number[],d: number[]|undefined,q: number): number[] {
    return p.map((x,i)=>x+(d?.[i]??0)*q)
  }
  function frame(u: number,dt: number){
    const sh=shot, q=u*.73+.27*u*u*(3-2*u)
    const station=sh.station?.(u)??sh.s+u*sh.seconds*sh.speed
    const lens=s.lens
    const orient=slide(sh.angle??[0,0],sh.pan,q)
    const r=g.route
    function world(v: FilmVec3): FilmVec3{
      if(sh.world)return v
      const p=r.pose(station+v[0],v[1])
      return [p.x,p.y+v[2],p.z]
    }
    const rig=sh.rig?.(u)
    if(rig||sh.eye){
      const [x,y,z]=rig?.eye??world(slide(sh.eye!,sh.dolly,q))
      const [tx,ty,tz]=rig?.look??world(slide(sh.look!,sh.aim,q))
      lens.fly({x,y,z,pitch:Math.atan2(ty-y,Math.hypot(tx-x,tz-z)),
        yaw:Math.atan2(x-tx,z-tz),fov:sh.fov})
    }else{
      lens.free=null
      lens.yaw=orient[0]
      lens.pitch=orient[1]
    }
    g.train.s=station
    g.train.speed=sh.speed
    if(sh.doors)g.train.open=u<.68
    if(sh.speed>0)g.train.holding=false
    g.advance(dt,{})
    // The operator owns the precise chainage for crane shots. Keep other
    // actors on the normal simulation clock even when tracking the tram.
    g.train.s=station
    g.train.speed=sh.speed
    const advance=g.advance
    g.advance=()=>{}
    try{s.frame(dt,{})}finally{g.advance=advance}
    if(s.gl.getError()||s.city.failed.size||s.gl.isContextLost())throw Error('Failed scene '+sh.name)
  }

  Object.assign(window,{director:{
    frame,
    async start(sh: FilmShot){
      shot=sh
      Object.assign(a.settings,{quality:2,season:sh.season??'summer',weather:sh.weather??'clouds',
        fov:sh.fov,resolution:1,shadows:true,optics:true,reflections:true,muted:true,reduced:false})
      s.resize()
      const r=s.routes[sh.key]
      shot.s=Math.max(r.first,sh.s)
      await s.prepare({mode:'drive',view:sh.view??'exterior',key:sh.key,s:shot.s,
        time:sh.hour*3600,seat:sh.seat??0,stock:sh.stock})
      // Recording is offline. The interactive High pixel budget would cap
      // 3840 × 2160 at about 2.8k and defeat the supersampling pass.
      if(sh.fullRaster)s.display.setPixelRatio(1)
      for(let j=0;j<10;j++)frame(0,.01)
      return [g.stock,g.train.stop,s.gl.drawingBufferWidth,s.gl.drawingBufferHeight]
    },
    render(u: number,dt: number){
      frame(u,dt)
      return s.display.domElement.toDataURL('image/jpeg',.987).split(',')[1]
    }
  }})
}
