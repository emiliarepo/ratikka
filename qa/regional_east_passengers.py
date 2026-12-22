"""Scheduled eastern round trips on the pinned regional city, using public street admission."""
from argparse import ArgumentParser
from base64 import b64decode
from pathlib import Path
from unittest.mock import patch

from qa import regional_rooms, regional_selector
from qa.browser import OUT, ROOT, hardware
from qa.regional_rooms import expose_player


# HSL station diagrams checked 2026-12-21. Myllypuro B is closed.
ENTRANCES = {
    'Puotila': 'AB', 'Rastila': 'ABC', 'Vuosaari': 'ABC',
    'Myllypuro': 'A', 'Kontula': 'ABCD', 'Mellunmäki': 'AB',
}
TRANSFERS = {
    'A Bussit · Bussar H4299', 'B Bussit · Bussar H4298 · H4343',
    'A Bussit · Bussar 1', 'B Bussit · Bussar 2 · 4', 'A Bussit · Bussar 11–16',
    '↑ Myllyaukio · Bussi 1, 2', '↑ A Bussi 21, 22 · B Ostoskeskus',
    '↑ Bussi 16', '↑ Kontulankaari · Bussi 12, 14, 16', '↑ Bussi 11–18, 20, 21',
}


def observe_signs(page):
    expose_player(page)
    page.add_init_script(r"""{
      const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText
      window.transferSigns=new Set()
      ctx.fillText=function(text,...args){
        if(String(text).includes('Bussi'))transferSigns.add(text.trim().replace(/\s+/g,' '))
        return draw.call(this,text,...args)
      }
    }""")


ROUND_TRIP = r"""
async ({hz,lift,direction,capture})=>{
  const a=player,b=a.subway,w=b.network,j=w.journey,s=a.stage
  a.playing=true
  const {layout}=await import('/stations/metro/vuosaari/layout.js')
  const {stationPlan}=await import('/stations/metro/mellunmaki/plan.js')
  const {m300DoorFrame}=await import('/vehicles/m300/geometry.js')
  const {stockGeometry}=await import('/vehicles/metro-stock.js')
  const results=[]
  a.loading=true
  for(const line of ['M1','M2'])for(const station of j.service.forLine(line)[0].stations.slice(-3)){
    const m=line==='M1'?layout(station):stationPlan(station)
    for(const d of station.entrances){
      const key=station.fi+d.label
      if(direction&&station===j.service.forLine(line)[0].stations.at(-1))continue
      const gate=s.streetAccess.portals.doors.find(g=>g.entrance===d.id)
      const {point:[x,y,z],outward:t}=gate.threshold
      if(capture||!s.city.ground.tiles.has(Math.floor(x/192)+'_'+Math.floor(z/192)))await s.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})
      const dt=1/hz,route=j.service.forLine(line)[direction],index=route.stations.findIndex(q=>q.id===station.id)
      const pos=()=>[j.person.x,j.person.y,j.person.z],here=()=>m.local(pos()).map(n=>+n.toFixed(2))
      async function shot(view,bearing){
        if(!capture)return
        const p=b.world?j.person:a.game.walker
        p.bearing=bearing
        p.pitch=-.09
        if(b.world)w.render(s.display,dt,false)
        else s.frame(0,{})
        const gl=s.display.getContext()
        if(!(gl instanceof WebGL2RenderingContext)||gl.isContextLost()||gl.getError()||s.city.failed.size)throw Error('WebGL')
        await saveView(key+(direction?'-westbound':'')+'-'+view,gl.canvas.toDataURL('image/jpeg',.88))
      }
      try{
        j.start({mode:'ride',line,direction,index:index-1,time:36000})
        b.world=w
        a.game.startOnFoot(j.clock,j.person)
        const run=j.train.run
        for(let i=0;i<300*hz&&!(j.train?.stop===index&&j.train.doors>.94);i++)j.advance(dt,{})
        if(!j.alight())throw Error('alight '+j.train?.stop+' '+j.mode+' '+JSON.stringify(j.rider))
        for(let i=0;i<4*hz;i++)j.advance(dt,{})
        if(!j.walking||j.station.id!==station.id)throw Error('wrong arrival')
        await shot('platform',Math.atan2(x-j.person.x,j.person.z-z))
        function go(u,v){
          const [X,,Z]=m.world([u,0,v]),p=j.person
          const n=Math.ceil(Math.hypot(X-p.x,Z-p.z)*hz/1.5)
          for(let k=n;k>0;k--){
            if(!j.move(p,(X-p.x)/k,(Z-p.z)/k))throw Error('blocked to '+[u,v])
          }
        }
        function call(){
          if(j.lift(true)?.handled)for(let i=0;i<hz*18;i++)j.advance(dt,{})
        }
        function ride(){
          if(!j.lift(true)?.handled)throw Error('lift')
          for(let i=0;i<hz*18;i++)j.advance(dt,{})
        }
        // Record station-local waypoints for the return. A null step rides the car.
        const path=[]
        // Cross the island between benches and avoid the Kontula C stairs.
        if(direction&&['Rastila','Myllypuro'].includes(station.fi))go(32,here()[2])
        if(direction&&station.fi==='Kontula'){go(45,here()[2]);go(45,2.42);go(95,2.42)}
        function via(u,v){go(u,v);path.push([u,v])}
        const [U,H,V]=m.local([x,y,z])
        const door=k=>m.local([x+k*Math.sin(t),y,z-k*Math.cos(t)])
        const inside=door(-.12)
        const e=m.ends?.find(e=>e.entries.some(q=>q.id===d.id))
        if(e){
          const l=e.lifts[hz===60&&e.twin?1:0],lane=lift?l.z:e.lane+.6
          if(station.fi==='Vuosaari')via(138,here()[2])
          via(here()[0],2)
          via(e.toe-e.sign,2)
          via(e.toe-e.sign,lane)
          if(lift){via(l.x-l.sign*1.7,l.z);call();via(l.x,l.z);ride();path.push(null,path.at(-1));via(e.top-e.sign,l.z)}
          const turn=e.top+e.sign*.15,clear=e.lifts.at(-1).z+1.35,junction=e.top+e.sign*3.4
          via(turn,lane);via(turn,clear);via(junction,clear)
          const q=e.entries.find(q=>q.id===d.id)
          if(q.side){
            via(junction,q.z-q.out*.7);via(q.x,q.z-q.out*.7)
            if(H<0){
              const car=e.streetLift
              via(q.x,car.z);via(car.x+1.6,car.z);call();via(car.x,car.z);ride();path.push(null,path.at(-1));via(q.x,car.z)
            }
          }else via(junction,q.z)
        }else{
          const bank=m.banks.find(b=>b.labels.includes(d.label))
          const {sign,x:start,end,lift:car}=bank
          const aisle=Math.abs(U-car)<1.4?car-2:U
          if(key==='KontulaD'){via(here()[0],2.42);via(45,2.42)}
          via(here()[0],.9)
          if(lift){
            const approach=sign<0?Math.max(start+1,car+1.6):Math.min(start-1,car-1.6)
            via(approach,.9);via(approach,-1.35);via(car-sign*1.6,-1.35);call();via(car,-1.35);ride();path.push(null,path.at(-1))
            via(car+sign*1.6,-1.35);via(car+sign*1.6,-2.62);via(aisle,-2.62)
          }else{
            via(start-sign,.9);via(end+sign,.9);via(end+sign,2.4);via(aisle,2.4)
          }
          if(aisle!==U){
            const approach=door(-2)
            via(aisle,approach[2]);via(approach[0],approach[2])
          }
        }
        await shot('hall',Math.atan2(x-j.person.x,j.person.z-z))
        via(inside[0],inside[2])
        const from=pos(),outside=door(.06)
        go(outside[0],outside[2])
        if(!b.leaveStation(from,w))throw Error('exit')
        const p=a.game.walker
        for(const k of [1,-1])for(let i=0;i<24;i++){
          if(!s.city.ground.move(p,k*.08*Math.sin(t),-k*.08*Math.cos(t)))throw Error('street '+i+' '+k)
          b.surface()
          if(k===1&&i===23)await shot('street',t+Math.PI)
        }
        if(!s.city.ground.move(p,-.12*Math.sin(t),.12*Math.cos(t)))throw Error('return')
        b.surface()
        if(!b.world||j.station.id!==station.id)throw Error('entry')
        for(const q of path.reverse())if(q)go(...q);else ride()
        const back=1-direction
        const r=j.service.forLine(line)[back],i=r.stations.findIndex(q=>q.id===station.id),next=j.next(back)
        const stop=r.stops[i],geometry=stockGeometry(next.run.stock)
        const targets=geometry.doors.map((_,k)=>{
          const {sill,out}=m300DoorFrame(r,stop.s,k,stop.side,1,geometry)
          const {x,z}=sill.addScaledVector(out,1)
          return m.local([x,0,z])
        }).sort((a,b)=>Math.abs(a[0]-here()[0])-Math.abs(b[0]-here()[0]))
        const [u,,v]=targets.find(([u])=>station.fi!=='Vuosaari'||u>56&&u<140)
        if(station.fi==='Kontula'){go(95,here()[2]);go(95,v)}
        go(u,here()[2]);go(u,v)
        if(!j.wait(back)||!j.board(true))throw Error('reboard '+[u,v])
        for(let i=0;i<4*hz;i++)j.advance(dt,{})
        if(!j.train||j.train.run!==next.run||j.direction!==back)throw Error('departure')
        for(let n=0;n<90*hz&&j.train.speed<1;n++)j.advance(dt,{})
        if(j.train.speed<1)throw Error('stationary')
        results.push({key,arrival:run.id,departure:j.train.run.id})

      }catch(e){results.push({key,error:e.message,at:here()})}
    }
  }
  return results
}
"""


def passengers(page):
    page.wait_for_function('window.player?.subway?.cityJourney')
    print(hardware(page))
    missing = TRANSFERS.difference(page.evaluate('[...transferSigns]'))
    assert not missing, missing
    folder = OUT / 'regional-east'
    folder.mkdir(parents=True, exist_ok=True)

    def save_view(name, data):
        (folder / (name + '.jpg')).write_bytes(b64decode(data.split(',')[1]))

    page.expose_function('saveView', save_view)
    errors = []
    for hz in (15, 60):
        for direction in (0, 1):
            for lift in (False, True):
                options = dict(hz=hz, direction=direction, lift=lift, capture=hz == 15 and not lift)
                rows = page.evaluate(ROUND_TRIP, options)
                print(options, rows, flush=True)
                expected = {name + label for name, labels in ENTRANCES.items() for label in labels
                            if not direction or name not in ('Vuosaari', 'Mellunmäki')}
                assert sorted(row['key'] for row in rows) == sorted(expected)
                errors.extend((options, row) for row in rows if 'error' in row)
    assert not errors, errors


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    args = parser.parse_args()
    with patch.object(regional_rooms, 'expose_player', observe_signs), patch.object(
            regional_rooms, 'check_rooms', passengers):
        regional_selector.check(args.stage.resolve(), ROOT / 'web', rooms=True)
