"""Probe the pinned client with its public admission path and no QA URL flags."""


def expose_player(page):
    # Instrument only the local test response. The qa flag changes door admission.
    def expose(route):
        response = route.fetch()
        source = response.text()
        needle = 'const player = new Player(stage);'
        assert source.count(needle) == 1
        route.fulfill(response=response, body=source.replace(needle, 'const player = window.player = new Player(stage);'))

    page.route('**/main.js*', expose)


def check_rooms(page):
    page.wait_for_function('window.player?.subway?.cityJourney')
    print(page.evaluate("""async()=>{
      const a=window.player,s=a.stage,b=a.subway,j=b.cityJourney,p=s.streetAccess.portals,gl=s.display.getContext()
      a.loading=true
      if(s.meta.cells.length!==18298||s.nativeRoomFailures.size||!s.sourceEast?.live())throw Error('Missing regional rooms')
      const absent=s.metro.stations.filter(st=>!j.hasRoom(st.id))
      if(absent.length)throw Error('Missing walks '+absent.map(st=>st.fi))
      for(const key of ['12-0','12-1'])for(const hz of [15,60]){
        await s.prepare({mode:'drive',key,index:0,time:30600,view:'cab'})
        for(let i=0;i<5;i++)s.frame(1/hz,{})
        if(a.game.key!==key||gl.getError()||s.city.failed.size)throw Error('Line 12 '+key+' at '+hz)
      }
      const doors=p.doors.filter(d=>p.canEnter(d.entrance))
      const gates=[...doors,...s.sourceEast.gates]
      if(doors.length!==82||s.sourceEast.gates.length!==10||s.westRooms.length!==8)throw Error('Incomplete door roster')
      a.playing=true
      for(const d of gates){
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
      let westernGates=0
      for(const room of s.westRooms){
        const st=s.metro.stations.find(st=>st.id===room.station)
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
      if(gl.getError()||s.city.failed.size)throw Error('Rendering or streaming failure')
      return {stations:s.metro.stations.length,gates:gates.length,westernRooms:s.westRooms.length,westernGates,line12:['12-0','12-1']}
    }"""))
