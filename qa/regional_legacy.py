"""Generate checkpoints from the pinned V2 timetable and resume them in V3."""
from qa.regional_rooms import wait_for_start
from qa.story import Story


def check_legacy(page, url):
    story = Story(page)
    page.wait_for_function('window.player?.subway?.cityJourney')
    result = page.evaluate("""async()=>{
      const a=window.player,j=a.subway.cityJourney
      a.loading=true
      const {releasedEast,releaseHash}=await import('/stations/metro/admission/release.js')
      const {decodeEastAsset}=await import('/stations/metro/admission/contract.js')
      const {readReleasedEastService}=await import('/travel/metro/data.js')
      const {metroService}=await import('/travel/metro/service.js')
      const {MetroJourney}=await import('/travel/metro/journey.js')
      const revision=document.querySelector('meta[name="ratikka-city"]').content
      const read=async name=>(await fetch('/city/r/'+revision+'/trunk/'+name)).arrayBuffer()
      const bytes=await read('metro.rc')
      if(await releaseHash(bytes)!==releasedEast.metro)throw Error('Wrong V2 timetable')
      const data=readReleasedEastService(await decodeEastAsset(bytes),{
        manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit
      },await releaseHash(await read('tiles/-41_-3.rc')))
      const old=new MetroJourney(metroService(data),j.obstacles,undefined,j.mappedWalks)
      const failures=[]
      for(const hz of [15,60])for(const direction of [0,1]){
        const route=j.service.forLine('M2')[direction]
        const index=route.stations.findIndex(s=>s.fi===(direction?'Itäkeskus':'Tapiola'))
        j.start({mode:'ride',line:'M2',direction,index,time:30600})
        for(const target of old.service.routes[direction].stations){
          for(let i=0;i<360*hz&&!(j.station.id===target.id&&j.train?.doors>.94);i++)j.advance(1/hz,{})
          if(j.station.id!==target.id||!j.canAlight())throw Error('No landing at '+target.fi+' '+direction+' '+hz)
        }
      }
      let count=0,example
      for(const direction of [0,1]){
        const route=old.service.routes[direction]
        for(let index=0;index<route.stops.length-1;index++)for(const mode of ['ride','drive']){
          old.start({direction,index,mode,time:30600})
          const save=old.save()
          if(!save?.train)throw Error('No V2 checkpoint at '+old.station.fi)
          if(!j.restore(save)||j.station.id!==save.station||j.stockFor(j.train)!==old.stockFor(old.train)||
             j.train.run.id!==save.train.runId||j.clock!==save.time||j.mode!==mode||
             j.route.stops[j.train.stop]?.station!==save.station||!j.restore(j.save()))
            failures.push([save.stationName,direction,mode,save.train.runId])
          if(direction===1&&index===0&&mode==='ride')example=save
          if(mode==='ride'){
            old.advance(20,{})
            const moving=old.save()
            if(!moving?.train?.speed||!j.restore(moving)||j.train.run.id!==save.train.runId||
               j.train.speed!==moving.train.speed||!j.restore(j.save()))
              failures.push([save.stationName,direction,'moving',save.train.runId])
            count++
          }
          count++
        }
      }
      // Earlier Ring Rail journeys can leave a V3 save that takes precedence over V2.
      localStorage.removeItem('ratikka.v1.session-east-both')
      localStorage.setItem('ratikka.v1.session-east-trunk',JSON.stringify(example))
      return {count,failures,example}
    }""")
    print(result['count'], 'V2 checkpoints, failed', result['failures'], flush=True)
    assert result['count'] == 90
    assert not result['failures']
    page.goto(url, wait_until='commit')
    wait_for_start(page)
    assert page.evaluate('player.saved') == result['example']
    # A click waits for a few frames. On GitHub a software renderer has needed 90 seconds for nine of them.
    page.set_default_timeout(240000)
    story.count_frames()
    try:
        page.click('#menu [data-do=continue]')
        # The cover stays until the first picture is whole, and nothing is saved before that.
        page.wait_for_function('player.playing && !player.loading && player.subway.cityJourney.train')
    except Exception:
        story.tell()
        raise
    page.evaluate('player.save()')
    saved = page.evaluate("""()=>['trunk','both'].map(key=>
        JSON.parse(localStorage.getItem('ratikka.v1.session-east-'+key)))""")
    assert saved[0] == result['example']
    assert saved[1]['train']['runId'] == saved[0]['train']['runId']
    assert saved[1]['train']['origin'] != saved[0]['train']['origin']
    print(page.evaluate("""async()=>{
     const a=window.player,s=a.stage,b=a.subway,j=b.cityJourney,g=a.game
     const {plan,lobbyWorld}=await import('/stations/metro/kulosaari/native-lobby.js')
     const {stepWalker}=await import('/core/stride.js')
     const {m300DoorFrame}=await import('/vehicles/m300/geometry.js')
     const {stockGeometry}=await import('/vehicles/metro-stock.js')
     const room=(u,v)=>{const [x,,z]=lobbyWorld([u,0,v]);return [x,z]}
     const p=()=>b.world?j.person:g.walker
     const dt=1/60
     function step(input={}){
       const {x,y,z}=p(),from=[x,y,z]
       if(b.world){
         j.advance(dt,input)
         if(j.walking)b.leaveStation(from,b.network)
       }else{
         stepWalker(g.walker,g.velocity,input,dt,s.city.ground)
         g.clock+=dt
         b.surface()
       }
     }
     function go([x,z]){
       for(let i=0;i<1800;i++){
         const q=p(),dx=x-q.x,dz=z-q.z,d=Math.hypot(dx,dz)
         if(d<.13)return
         const t=Math.atan2(dx,-dz)-q.bearing,k=Math.min(1,d*3)
         step({forward:k*Math.cos(t),right:k*Math.sin(t)})
       }
       throw Error('Blocked '+JSON.stringify([p(),[x,z],!!b.world]))
     }
     function lift(){
       for(let i=0;i<16;i++)step()
       const {x,y,z}=p()
       if(!j.mappedWalk.contact.interaction([x,y,z],true)?.handled)throw Error('Lift '+[x,y,z])
       for(let i=0;i<520;i++)step()
       b.frame(performance.now(),0)
     }
     a.loading=true
     const direction=1,index=j.service.routes[direction].stations.findIndex(s=>s.fi==='Kulosaari')
     j.start({mode:'ride',line:'M2',direction,index,time:30600})
     await b.preparePosition()
     b.occupy(false)
     b.frame(performance.now(),0)
     const r=j.route,stop=r.stops[index],geometry=stockGeometry(j.stockFor(j.train))
     const {sill,out}=m300DoorFrame(r,stop.s,8,stop.side,1,geometry)
     const gap=n=>[sill.x+n*out.x,sill.z+n*out.z]
     if(!j.alight())throw Error('Alight')
     for(let i=0;i<200&&!j.walking;i++)step()
     if(!j.walking)throw Error('Still aboard')
     const link=room(33,-.46),turn=room(26,-.46),side=plan.liftD+.11
     for(const q of [room(38,-1.28),link,turn,room(25.5,side),room(plan.liftBack+.54,side)])go(q)
     if(j.mappedWalk.contact.interaction([p().x,p().y,p().z])?.label==='Call lift')lift()
     go(room(plan.liftS,side))
     lift()
     for(const q of [room(13,side),room(10,1.63),room(8,0),room(.75,-.26),room(-1.7,-.26)])go(q)
     if(b.world)throw Error('No street exit')
     s.frame(0,{})
     for(const q of [room(1,-.26),room(8,0),room(10,1.63),room(13,side),room(plan.liftS,side)])go(q)
     lift()
     for(const q of [room(18,side),room(25.5,side),turn,link,room(38,-1.28),gap(1.79),gap(1.16)])go(q)
     for(let i=0;i<60*360&&!j.canBoard();i++)step()
     if(!j.canBoard())throw Error('Board '+JSON.stringify(p()))
     for(let i=0;i<60&&j.walking;i++){
       const q=p(),t=Math.atan2(sill.x-q.x,q.z-sill.z)-q.bearing
       step({forward:Math.cos(t),right:Math.sin(t)})
     }
     for(let i=0;i<120;i++)step()
     if(!j.rider||j.crossing)throw Error('No rider')
     b.frame(performance.now(),0)
     const run=j.train.run.id
     for(let i=0;i<60*200&&!(j.station.fi==='Kalasatama'&&j.canAlight());i++)step()
     if(j.station.fi!=='Kalasatama'||!j.alight())throw Error('Arrival '+j.station.fi)
     for(let i=0;i<200&&!j.walking;i++)step()
     if(!j.walking)throw Error('No platform arrival')
     await b.preparePosition()
     b.frame(performance.now(),0)
     const wrong=trouble()
     if(wrong)throw Error(wrong)
     return [j.station.fi,run]
    }"""))
