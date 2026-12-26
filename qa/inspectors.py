"""Catch passengers in the real client and check that each can walk on.

.venv/bin/python -m qa.inspectors STAGE [--web web] [--stops 60] [--seed 1]

With --cover it only rides the Metro without a ticket while the next station is not ready.
"""
from argparse import ArgumentParser
from pathlib import Path

from qa.browser import PATIENCE, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

SETUP = """async()=>{
  const a=window.player
  a.interrupted=true
  a.settings.reduced=true
  const {metroVehicle,surfaceVehicle}=await import('/scene/inspectors/vehicle.js')
  const step=(p,move)=>{
    let ways=0
    for(let i=0;i<12;i++){
      const w={...p},b=i*Math.PI/6
      let moved=0
      for(let n=0;n<40;n++)if(move(w,Math.cos(b)*.1,Math.sin(b)*.1))moved+=.1
      if(moved>1.5)ways++
    }
    return ways
  }
  window.catchers={metroVehicle,surfaceVehicle,step}
}"""

METRO = """async direction=>{
  const a=player,j=a.subway.cityJourney,{metroVehicle,step}=catchers,out=[]
  const world={journey:j,view:'saloon',choose(){},car:undefined}
  const foot=(w,dx,dz)=>{
    const at=j.nativePlatformFoot(direction,j.index(),[w.x+dx,w.y,w.z+dz])
    if(at){w.x+=dx;w.z+=dz}
    return !!at
  }
  for(let index=0;index<j.service.routes[direction].stops.length-1;index++){
    j.start({mode:'ride',index,direction,time:43200})
    for(let i=0;i<900&&!(j.train.doors>.95);i++)j.advance(1/15,{})
    const v=metroVehicle(world),name=j.station.fi,side=v?.now.open
    if(!side){out.push({name,fault:'doors stayed shut'});continue}
    const door=v.cabin.doors.filter(d=>d.side===side&&d.z>=v.cabin.reach[0]&&d.z<=v.cabin.reach[1])
    j.rider.z=door[index*7%door.length].z;j.rider.x=0
    const exit=v.throwOut('summer')
    if(!exit||!j.walking){out.push({name,fault:'no exit'});continue}
    let bad=0
    for(let d=0;d<=exit.length;d+=.5){const p=exit.at(d);if(!foot({...p},0,0))bad++}
    const ways=step(j.person,foot)
    out.push({name,length:+exit.length.toFixed(1),house:exit.house,ways,fault:bad?bad+' steps off the platform':!exit.house&&exit.length<6?'no room to slide':ways<2?'stuck':undefined})
  }
  return out
}"""

SURFACE = """async([stops,seed])=>{
  const a=player,s=a.stage,g=a.game,{surfaceVehicle,step}=catchers,out=[],keys=Object.keys(g.routes)
  let r=seed
  const random=()=>(r=(r*16807)%2147483647)/2147483647
  for(let i=0;i<stops;i++){
    const key=keys[Math.floor(random()*keys.length)],route=g.routes[key],index=Math.floor(random()*(route.serviceCount-1))
    const season=['summer','autumn','winter','spring'][i%4],name=key+' '+route.stops[index].name+' '+season
    const run=g.table.next(key,index,43200)[0]?.run
    if(!run)continue
    await s.prepare({mode:'ride',key,index,time:run.arrive[index]+4})
    s.frame(1/15,{})
    if(!(g.train.doors>.8)||g.stop<0)for(let n=0;n<120&&!(g.train.doors>.8&&g.stop>=0);n++)s.frame(1/15,{})
    const v=surfaceVehicle(s)
    if(!v?.now.open){out.push({name,fault:'doors stayed shut'});continue}
    v.rise()
    const doors=v.cabin.doors.filter(d=>d.side===v.now.open&&d.z>=v.cabin.reach[0]&&d.z<=v.cabin.reach[1])
    g.rider.z=(doors[i%doors.length]??{z:g.rider.z}).z
    const from=performance.now(),exit=v.throwOut(season),ms=performance.now()-from
    if(!exit||!g.walking){out.push({name,fault:'no exit'});continue}
    s.frame(1/15,{})
    const w=g.walker,p=s.city.ground.surface(w.x,w.z,w.y),ways=step(w,(q,x,z)=>s.city.ground.move(q,x,z))
    const save=g.save?.()
    out.push({name,kind:exit.kind==='flight'?exit.landing.kind:'slide',ms:Math.round(ms),ways,fault:p.blocked?'blocked':Math.abs(p.y-w.y)>.3?'wrong level':ways<3?'stuck':
      !save?'cannot save':undefined})
  }
  return out
}"""

# A room that takes a while under the loading cover, as on a slow device.
LATE = """async()=>{
  const {works}=await import('/core/works.js')
  let left=20
  works.late.add({get settled(){return left<=0},hurry(){left--},finish(){}})
}"""


def cover(page):
    """The cover comes up during a check and a removal, and the inspectors are there when it lifts."""
    playing = 'player.playing&&!player.loading&&!!player.metro'
    ride = "player.subway.launch({mode:'ride',index:%d,direction:0,time:43200})"
    # Start from the menu, like a player, with nothing bought.
    page.evaluate("""()=>{player.settings.inspectors=true;player.settings.live=false
      Object.assign(player.tickets.wallet,{bought:null});player.tickets.summoned=true}""")
    page.evaluate(ride % 5)
    page.wait_for_function(playing)
    page.wait_for_function('!!player.tickets.patrol')
    page.evaluate('window.covers=0,window.patrol=player.tickets.patrol')
    page.evaluate("""()=>{const load=player.loadJourney
      player.loadJourney=async function(...a){await load.apply(this,a);covers++}}""")
    # Between two stations, so that nobody can be seen out yet.
    page.wait_for_function('player.metro.journey.train.speed>5')
    for phase, change in (('asking', "patrol.phase='asking',patrol.patience=1e9"), ('holding', 'patrol.patience=0')):
        page.evaluate(change)
        page.wait_for_function('phase=>patrol.phase===phase', arg=phase)
        if phase == 'holding':
            # The ride runs faster now, which is how a player gets to a station before it is built.
            page.wait_for_function('player.metro.journey.rate===8')
        before = page.evaluate('covers')
        page.evaluate(LATE)
        page.wait_for_function('n=>covers>n', arg=before)
        page.wait_for_function(playing)
        assert page.evaluate('player.tickets.patrol===patrol'), f'The inspectors vanished while {phase}'
        assert page.evaluate('patrol.phase') == phase, page.evaluate('patrol.phase')
        print('the inspectors stay while', phase, flush=True)
    # The next platform is the end of the ride, with the player on it.
    page.wait_for_function('player.metro.journey.walking&&!player.tickets.patrol', timeout=60000*PATIENCE)
    print('the player is seen out at', page.evaluate('player.metro.journey.station.fi'), flush=True)
    # Another journey does start without them.
    page.evaluate('player.tickets.summoned=true')
    page.evaluate(ride % 9)
    page.wait_for_function('n=>covers>n', arg=page.evaluate('covers'))
    page.wait_for_function('!!player.tickets.patrol')
    page.evaluate(ride % 12)
    page.wait_for_function(playing)
    assert page.evaluate('!player.tickets.patrol'), 'A new journey has the inspectors of the last one'
    print('a new journey starts without them', flush=True)


def main():
    parser = ArgumentParser()
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=Path('web'))
    parser.add_argument('--stops', type=int, default=60)
    parser.add_argument('--seed', type=int, default=1)
    parser.add_argument('--cover', action='store_true', help='only the loading cover during a check')
    args = parser.parse_args()
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 480, 'height': 320})
        page.set_default_timeout(120000*PATIENCE)
        expose_player(page)
        page.goto(url)
        page.wait_for_function('window.player?.subway?.cityJourney')
        if args.cover:
            return cover(page)
        page.evaluate(SETUP)
        results = [*page.evaluate(METRO, 0), *page.evaluate(METRO, 1),
                   *page.evaluate(SURFACE, [args.stops, args.seed])]
        faults = [r for r in results if r.get('fault')]
        kinds = {}
        for r in results:
            kind = r.get('kind', 'Metro slide')
            kinds[kind] = kinds.get(kind, 0) + 1
        print(len(results), 'catches', kinds, 'slowest search', max(r.get('ms', 0) for r in results), 'ms')
        print('shortest Metro slides', sorted((r['length'], r['name']) for r in results if 'length' in r)[:6])
        for r in faults:
            print(r)
        assert not faults, f'{len(faults)} unsafe exits'


if __name__ == '__main__':
    main()
