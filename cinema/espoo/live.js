async () => {
  const {stage:s,game:g,settings} = ratikka
  const {street,onStage} = await import('/hetki/street.js')
  const {portals} = await import('/interior/index.js')
  let sh, last, sound
  s.sound.update = state => {
    sound = Object.fromEntries(Object.entries(state).filter(([,v])=>['number','string','boolean'].includes(typeof v)))
  }
  window.live = {
    async start(shot) {
      this.audio = []
      sh = shot
      last = -1
      if (!sh.live && !sh.cast && !sh.take) return director.start(sh)
      Object.assign(settings,{quality:2,season:'summer',weather:'clear',fov:sh.fov,
        resolution:1,shadows:true,optics:true,reflections:true,muted:true,reduced:false})
      s.resize()
      s.lens.free = null
      const {key} = sh
      if (sh.take) {
        const run = g.table.runs[key][0].find(r=>r.start>=sh.hour*3600)
        await s.prepare({mode:'ride',view:'aisle',key,index:3,s:sh.s,
          rideId:run.uid,offset:0,time:run.depart[3]+14})
        if(!g.takeOver()) throw Error('Cab unavailable')
        return [g.mode,g.train.s,g.train.speed]
      } else if (sh.live) {
        const run = g.table.runs[key][0].find(r=>r.start>=sh.hour*3600)
        const time = run.start-9
        await s.prepare({mode:'walk',key,index:0,time})
        const door = portals(g.route,g.boardable())[2]
        const point = {...door.point(4.6),bearing:door.side*-Math.PI/2-door.yaw,pitch:-.08}
        await s.prepare({mode:'walk',key,time,point})
      } else {
        const act = street.find(a=>a.cast[0][0]===sh.name)
        const d = s.paths.platforms.find(k=>k.code===act.code)
        const route = s.routes[d.track], at = d.s+act.along
        while(!onStage(d.code,key,sh.hour)) {
          sh.hour+=.5
          if(sh.hour>=22) throw Error('Encounter unavailable: '+sh.name)
        }
        const point = route.pose(at+3.1,d.side*2.1)
        const target = route.pose(at,d.side*(1.35+Math.min(3.18,d.width-.55)))
        point.bearing = Math.atan2(target.x-point.x,point.z-target.z)
        point.pitch = -.09
        await s.prepare({mode:'walk',key,point,time:sh.hour*3600+2.25})
      }
      for(let j=0;j<8;j++) s.frame(0,{})
      return [g.mode,g.walker,g.boardable()?.stock]
    },
    frame(i) {
      let image
      if (sh.take) {
        for(let j=last+1;j<=i;j++) {
          const u=j/sh.frames
          s.lens.pitch=sh.angle[1]+u*sh.pan[1]
          s.lens.yaw=sh.angle[0]+u*sh.pan[0]
          s.frame(1/30,{power:g.train.speed<12.5?.7:0})
        }
        last=i
        image=s.display.domElement.toDataURL('image/jpeg',.98).split(',')[1]
      } else if (sh.live || sh.cast) {
        for(let j=last+1;j<=i;j++) {
          const input = sh.live ? {forward:j<88?.78:0,turn:j>87?-.92:0} : {forward:.15}
          if(sh.live || j===i) s.frame(1/30,input)
          else g.advance(1/30,input)
        }
        last=i
        if (sh.live && i===sh.frames-1 &&
            (g.mode!=='ride' || g.key!==sh.key || g.stock!=='x54')) throw Error('Missed departure')
        image=s.display.domElement.toDataURL('image/jpeg',.98).split(',')[1]
      } else {
        if(sh.hold) g.train.open=true
        image=director.render(i/sh.frames,1/30)
      }
      this.audio.push({...sound,muted:false,volume:1})
      if(s.gl.getError()||s.city.failed.size||s.gl.isContextLost())throw Error(sh.name)
      return image
    }
  }
}
