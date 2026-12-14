()=>{
  // The main loop relinquishes the frame clock to the recorder. Each take
  // still renders the game's train, crowds, lights, weather and passing traffic.
  const a=window.ratikka,s=a.stage,g=a.game
  a.loading=true
  let shot
  const slide=(p,d,q)=>p.map((x,i)=>x+(d?.[i]??0)*q)
  function frame(u,dt){
    const sh=shot, q=u*.73+.27*u*u*(3-2*u)
    const station=sh.s+u*sh.seconds*sh.speed
    const lens=s.lens
    const orient=slide(sh.angle??[0,0],sh.pan,q)
    const r=g.route
    function world(v){
      if(sh.world)return v
      const p=r.pose(station+v[0],v[1])
      return [p.x,p.y+v[2],p.z]
    }
    if(sh.eye){
      const [x,y,z]=world(slide(sh.eye,sh.dolly,q))
      const [tx,ty,tz]=world(slide(sh.look,sh.aim,q))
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

  window.director={
    async start(sh){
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
    render(u,dt){
      frame(u,dt)
      return s.display.domElement.toDataURL('image/jpeg',.987).split(',')[1]
    }
  }
}
