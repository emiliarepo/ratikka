"""Probe the pinned client with its public admission path and no QA URL flags."""
from json import dumps

# What is wrong with the picture or the city by now, or nothing. A fault stays, whichever frame it came from.
TROUBLE = """window.trouble=()=>{
  const {gl,city,display}=window.player.stage,code=gl.getError()
  return code||city.failed.size?'Rendering or streaming failure '+JSON.stringify({error:code,lost:gl.isContextLost(),
    faults:display.faults.slice(0,3).map(f=>f.slice(0,800)),failedTiles:[...city.failed].slice(0,5),pendingTiles:[...city.pending.keys()].slice(0,5)}):null
}"""


def open_stage(page, url):
    """Touch screens wait for a journey choice before building the city."""
    if page.evaluate("matchMedia('(pointer:coarse)').matches"):
        url += '&stage' if '?' in url else '/?stage'
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')


def start_on(page, step):
    """Open the page on this graphics step, counted from zero. Call it before the page is opened."""
    page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," + dumps(dumps(dict(graphics=step))) + ')')


def keep_step(page):
    """Materials, signs and stations are built once, for the step on which the page was opened. A step chosen later would
    show them beside the resolution and the light of another step, so refuse it. Ultra also keeps all its points, however slow
    the pictures are."""
    page.evaluate("""()=>{
      player.points?.hold()
      const {settings}=player,step=settings.graphics
      // Older builds have no such step.
      if(typeof step!=='number')return
      Object.defineProperty(settings,'graphics',{configurable:true,enumerable:true,get:()=>step,set(other){
        if(other!==step)throw Error(`This page was opened on graphics step ${step}. Open another one for step ${other}, see start_on.`)
      }})
    }""")


def wait_for_start(page):
    """A software renderer draws the first pictures. The slowest machines take over 90 seconds."""
    page.wait_for_function('window.player?.subway?.cityJourney', timeout=240000)


def expose_player(page):
    # Instrument only the local test response. The qa flag changes door admission.
    def expose(route):
        response = route.fetch()
        source = response.text()
        needle = 'const player = new Player('
        assert source.count(needle) == 1
        route.fulfill(response=response, body=source.replace(needle, 'const player = window.player = new Player('))

    page.route('**/app.js*', expose)
    page.add_init_script(TROUBLE)


def check_rooms(page, part='1/1'):
    page.wait_for_function('window.player?.subway?.cityJourney')
    n, of = map(int, part.split('/'))
    assert 1 <= n <= of, f'No part {part}'
    print(page.evaluate("""async([n,of])=>{
      // Every part counts all doors and walks through its share of them.
      const mine=(_,i)=>i%of===n-1
      const a=window.player,s=a.stage,b=a.subway,j=b.cityJourney,p=s.streetAccess.portals,gl=s.gl
      a.loading=true
      if(s.meta.cells.length<18298||s.nativeRoomFailures.size||!s.sourceEast?.live())throw Error('Missing regional rooms')
      const absent=s.metro.stations.filter(st=>!j.hasRoom(st.id))
      if(absent.length)throw Error('Missing walks '+absent.map(st=>st.fi))
      const driven=['12-0','12-1'].filter(mine)
      for(const key of driven)for(const hz of [15,60]){
        await s.prepare({mode:'drive',key,index:0,time:30600,view:'cab'})
        for(let i=0;i<5;i++)s.frame(1/hz,{})
        const wrong=trouble()
        if(a.game.key!==key||wrong)throw Error('Line 12 '+key+' at '+hz+': '+(wrong??a.game.key))
      }
      const doors=p.doors.filter(d=>p.canEnter(d.entrance))
      const gates=[...doors,...s.sourceEast.gates]
      if(doors.length!==82||s.sourceEast.gates.length!==10||s.westRooms.length!==8)throw Error('Incomplete door roster')
      a.playing=true
      for(const d of gates.filter(mine)){
        const {point:[x,y,z],outward:t,secondOffset}=d.threshold
        if(!s.city.ground.tiles.has(Math.floor(x/192)+'_'+Math.floor(z/192)))
          await s.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})
        const at=(k,r)=>[x+k*Math.sin(t)+r*Math.cos(t),y,z-k*Math.cos(t)+r*Math.sin(t)]
        let ok=false
        for(const r of [0,.15,-.15,.35,-.35,.55,-.55,.8,-.8,1,-1,1.3,-1.3,secondOffset].filter(Number.isFinite)){
          for(const k of [.08,.16,.03,.01,.24]){
            const from=at(k,r),[u,,w]=at(-k,r)
            const pos={x:from[0],y,z:from[2],bearing:t,pitch:0}
            if(!s.city.ground.move(pos,u-pos.x,w-pos.z))continue
            if(p.crossing(from,pos,true)!==d&&s.sourceEast.crossing(from,[pos.x,pos.y,pos.z],true)?.id!==d.entrance)continue
            a.game.startOnFoot(30600,pos)
            b.streetApproach=from
            b.surface()
            if(!b.world)continue
            if(j.station.id!==d.station)throw Error('Wrong station '+d.station)
            const exit=s.sourceEast.hertsi.leaves.find(leaf=>leaf.route.id===d.entrance)?.exitGate.point
            const offset=exit?Math.hypot(exit[0]-x,exit[2]-z):0
            const [xx,yy,zz]=at(offset+k,r)
            Object.assign(j.person,{x:xx,y:yy,z:zz})
            if(!b.leaveStation(at(offset-k,r),b.network))throw Error('Cannot exit '+d.entrance)
            ok=true
            break
          }
          if(ok)break
        }
        if(!ok)throw Error('Cannot enter '+d.station+' '+d.entrance)
      }
      // Underground at Tapiola the western rooms are far away. The street has to show each of them again.
      const line=j.routes.find(r=>r.stations.some(st=>st.fi==='Tapiola'))
      j.start({mode:'walk',index:line.stations.findIndex(st=>st.fi==='Tapiola'),direction:0,time:30600})
      b.occupy(false)
      b.still()
      b.end()
      a.playing=true
      let westernGates=0
      for(const room of s.westRooms.filter(mine)){
        const st=s.metro.stations.find(st=>st.id===room.station)
        s.metroNetwork.surface(30600,s.camera.position.clone().set(...st.platform[0]).setY(st.entrances[0].y+1.6))
        if(!room.group.visible)throw Error('Hidden from the street after a Metro trip: '+st.fi)
        if(!room.points?.length)throw Error('No street points at '+st.fi)
        for(const pin of room.points){
          const entry=st.entrances.find(e=>e.id===pin.entrance)
          let crossed=false
          for(const mouth of [entry,pin].filter(Boolean))for(const angle of [0,Math.PI,Math.PI/2,-Math.PI/2]){
            if(crossed)break
            const t=pin.bearing+angle,{x,y,z}=mouth
            if(!s.city.ground.tiles.has(Math.floor(x/192)+'_'+Math.floor(z/192)))
              await s.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})
            const at=k=>[x+k*Math.sin(t),y,z-k*Math.cos(t)]
            const [u,,v]=at(-.08),pos={x:u,y,z:v,bearing:t,pitch:0}
            if(room.crossing(at(.08),pos,true)?.id!==entry.id)continue
            a.game.startOnFoot(30600,pos)
            b.streetApproach=at(.08)
            b.surface()
            if(!b.world||j.station.id!==room.station)throw Error('Cannot enter '+st.fi+' '+pin.label)
            const [xx,,zz]=at(.08)
            Object.assign(j.person,{x:xx,z:zz})
            if(!b.leaveStation(at(-.08),b.network))throw Error('Cannot exit '+st.fi+' '+pin.label)
            crossed=true
            westernGates++
          }
          if(!crossed)throw Error('Missing crossing '+st.fi+JSON.stringify({pin,entry}))
        }
      }
      const wrong=trouble()
      if(wrong)throw Error(wrong)
      return {stations:s.metro.stations.length,gates:gates.filter(mine).length+' of '+gates.length,westernRooms:s.westRooms.filter(mine).length+' of '+s.westRooms.length,westernGates,line12:driven}
    }""", [n, of]))


def check_missing_room(page, url, blocked):
    """A Metro file that cannot load leaves the trams, trains, menu and saved Metro trip alone."""
    save = {'v': 1, 'kind': 'metro', 'mode': 'walk', 'direction': 0, 'station': '1000101',
            'stationName': 'Ruoholahti', 'time': 30600,
            'person': {'x': -2540, 'y': -19, 'z': 780, 'bearing': 0, 'pitch': 0}}
    page.add_init_script(f"localStorage.setItem('ratikka.v1.session-east-both',{dumps(dumps(save))})")
    page.route(blocked, lambda route: route.abort())
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player && player.metroFailed && !document.querySelector("#menu").hidden')
    assert page.evaluate('!player.metro && !player.subway')
    if page.evaluate('player.hasMetro'):
        page.click('#menu [data-do=continue]')
        page.wait_for_function('!player.loading && !document.querySelector("#menu").hidden')
    else:
        assert not page.locator('#menu [data-do=continue]').count()
    notice = page.locator('#notice').text_content()
    assert 'metro' in notice.lower(), notice
    for key in ('12-0', '12-1', 'I-0'):
        assert page.evaluate("""async key=>{
          const a=player,g=a.game
          await a.start({key,mode:'ride',index:0,time:30600})
          for(const hz of [15,60])for(let i=0;i<hz;i++)a.stage.frame(1/hz,{})
          a.save()
          const ok=a.playing&&g.key===key&&!a.stage.gl.getError()&&!a.stage.city.failed.size
          a.menu()
          return ok
        }""", key), key
    kept, tram = page.evaluate("""()=>['east-both','rail-unavailable-tram'].map(key=>
        JSON.parse(localStorage.getItem('ratikka.v1.session-'+key)))""")
    assert kept == save
    assert tram['key'] == 'I-0', tram
    print(blocked, 'blocked:', notice)
    page.unroute(blocked)
