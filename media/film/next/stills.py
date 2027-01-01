"""Stills of the next trailer that need a moment of a moving ride: a storm, a midnight, a tram that arrives.

STILLS.py STAGE OUT WEB NAME...     within a browser turn, as the studio calls a script

A shot of ten.py with `ride` is one of qa/ride.py, stopped at the second `take`. One with `view` goes through qa/immersion.py,
`cycle` is a bicycle ride of cycles.py and `below` a Metro train from the inside, one with `film` is filmed whole with its sound, and one with `shot` is a shot of the recorder in media/film/trailer, taken at the beat `take`.
"""
import base64
from pathlib import Path
import subprocess
import sys
from time import monotonic

HERE = Path(__file__).resolve().parent
# The checks and the recorder come from the build, where they are compiled. Only the shot list is from here.
BUILD = Path(sys.argv[3]).resolve().parent
sys.path[:0] = [str(HERE), str(BUILD/'media/film/trailer'), str(BUILD)]
import shoot  # noqa: E402
from qa.immersion import TAKE, open_game  # noqa: E402
from qa.regional_selector import chromium, pinned_city  # noqa: E402
from qa.ride import START, film  # noqa: E402
import cycles  # noqa: E402
import match_cut  # noqa: E402
import ten  # noqa: E402

HZ = 30
# A ride of qa/ride.py knows neither the type of the tram nor another seat.
RIDE = START.replace('s:v.at,view:v.view}', 's:v.at,view:v.view,stock:v.stock,seat:v.seat}', 1)
assert RIDE != START
# A path in metres of the city instead of a line, for a view from above the roofs.
LINE = 'const p=g.route.pose(smooth(t,k),smooth(t,k+1))'
assert LINE in RIDE
# A tram that stands for a fixed camera, if need be with its doors open.
REST = 'if(v.night)return {}'
OFF = "  if(v.speed)g.train.speed=v.speed\n  if(v.stands)"
assert REST in RIDE and OFF in RIDE
DAY = "  if(v.mode==='walk'){"
assert DAY in RIDE
# The sky of a day comes by lot, and a page keeps the last one. Here every shot starts a new day, which is always the same one for its season and weather, or has the air it asks for.
RIDE = RIDE.replace(DAY, "  if(s.days){for(const d of [s.days,s.photoDays]){d.reset();d.fixed=true;d.held=v.air};s.passing.chance=0}\n"+DAY, 1)
RIDE = RIDE.replace(REST, 'if(v.night||v.stays)return {}').replace(OFF, '''  if(v.open){
    const at=g.route.stops.findIndex(stop=>Math.abs(stop.s-g.train.s)<3)
    Object.assign(g.train,{doors:1,open:true,stop:at,doorSide:g.route.stops[at].side})
  }
'''+OFF.replace('  if(v.speed)', '  if(v.front&&s.days){s.passing.step(0,a.settings);s.passing.begin(190-v.front/13)}\n  if(v.speed)', 1))
RIDE = RIDE.replace(LINE, '''if(v.world){
      // As for a still: an eye below two metres stands on the ground.
      const x=smooth(t,k),z=smooth(t,k+1),h=smooth(t,k+2)
      return {x,z,y:k===0&&h<2?s.city.ground.surface(x,z,s.city.ground.height?.(x,z)??3).y+h:h}
    }
    '''+LINE)
# The joke that a player gets by typing a word. Its first letter also changes the camera of a game, which lets go of the one that flies.
WORD = """async word=>{
 const a=player,{game:g,stage:{lens}}=a,{view}=g,{free}=lens,{createAntics}=await import('/scene/antics/index.js')
 createAntics(a).toggle(word);g.view=view;lens.free=free
}"""
SKY = """air=>{
 const s=player.stage
 if(s.days)for(const d of [s.days,s.photoDays]){d.fixed=true;d.held=air??undefined}
 if(s.passing)s.passing.chance=0
}"""
# Metres along the whole line, which begins further west than the one in the first data.
ALONG = """([direction,station,past])=>{
 const route=ratikka.subway.cityJourney.routes[direction],i=route.stations.findIndex(p=>p.fi===station)
 if(i<0)throw Error('No station '+station)
 return route.stops[i].s+past
}"""
BELOW = """async b=>{
 const a=player,{subway,stage:s}=a
 if(subway.world)subway.end()
 a.loading=true;a.playing=false
 Object.assign(a.settings,{live:false,season:b.season,weather:b.weather,inspectors:false,captions:false})
 s.lens.operator=undefined
 const j=subway.cityJourney,index=j.routes[b.direction].stations.findIndex(p=>p.fi===b.station)
 if(index<0)throw Error('No station '+b.station)
 j.start({mode:'ride',index,direction:b.direction,time:b.hour*3600})
 const from=j.train.s
 for(let n=0;n<900&&j.train.s<from+b.past;n++)j.advance(.1,{},1)
 if(j.train.s<from+b.past)throw Error('The train stands at '+j.train.s)
 await subway.preparePosition()
 subway.occupy(false)
 subway.world.choose(b.view)
 let now=performance.now()
 for(let i=0;i<70||i<1500&&s.display.missed;i++){subway.frame(now+=1,1e-3,{});await new Promise(requestAnimationFrame)}
 subway.frame(now+=1,1e-3,{})
 return s.display.domElement.toDataURL('image/jpeg',.93).split(',')[1]
}"""


# One step of a film from a seat in the Metro.
ABOARD = """async hz=>{
 const a=player,{subway,stage:s}=a
 // Loading keeps the loop of the game away, which would drive on in real time between two pictures.
 a.loading=a.playing=true
 window.metroNow=(window.metroNow??performance.now()+1e5)+1000/hz
 subway.frame(window.metroNow,1/hz,{})
 a.playing=false
 return s.display.domElement.toDataURL('image/jpeg',.93).split(',')[1]
}"""


def rides(stage, out, web, shots, began):
    bad, errors = 0, []
    with pinned_city(stage, web) as url, chromium() as browser:
        page, used, size, joke = None, 0, None, False
        for shot in shots:
            try:
                wide = shot.get('wide', ten.WIDTH)
                # A joke goes on until the page is closed: its rings once lay in the shot after it.
                if page is None or used == 8 or size != wide or joke:
                    if page:
                        page.close()
                    page, used = open_game(browser, url, errors, wide, level=5, height=wide*9//16), 0
                    size = wide
                    # The game on the web calls itself `ratikka`, and the bicycle and the Metro below ask for that name.
                    page.evaluate('()=>{window.ratikka??=window.player}')
                used, joke = used+1, 'word' in shot.get('ride', {})
                if used > 1 and page.evaluate('()=>!!player.subway?.world') and 'below' not in shot:
                    page.evaluate('()=>player.subway.end()')
                errors.clear()
                # Rides and fixed views say it once more. The bicycle and the Metro have no other place for it.
                page.evaluate(SKY, shot.get('air'))
                if 'beats' in shot and 'below' in shot:
                    page.evaluate(BELOW, shot['below'])
                    write(out, shot, (page.evaluate(ABOARD, shot['hz']) for _ in range(round(shot['beats']*28*shot['hz']/60))))
                    page.evaluate('()=>{player.playing=false}')
                    if errors:
                        raise RuntimeError(errors[:2])
                    print(shot['name'], round(monotonic()-began), flush=True)
                    continue
                if 'beats' in shot and 'cycle' in shot:
                    page.evaluate('()=>{player.stage.lens.operator=undefined}')
                    page.evaluate(cycles.START, shot['cycle'])
                    for _ in range(round(shot['take']*28)):
                        page.evaluate('()=>{rideFrame()}')
                    write(out, shot, (page.evaluate('()=>rideFrame()') for _ in range(shot['beats']*28)))
                    if errors:
                        raise RuntimeError(errors[:2])
                    print(shot['name'], round(monotonic()-began), flush=True)
                    continue
                if 'beats' in shot:
                    page.evaluate(RIDE, [shot.get('ride') or ten.standing(ten.CITY, shot), 5])
                    if 'word' in shot.get('ride', {}):
                        page.evaluate(WORD, shot['ride']['word'])
                    first, count = round(shot['take']*shot['hz']), round(shot['beats']*28*shot['hz']/60)
                    for i in range(first):
                        page.evaluate('([i,hz])=>{rideStep(i,hz,false)}', [i, shot['hz']])
                    write(out, shot, (page.evaluate('([i,hz])=>rideStep(i,hz,true)', [i, shot['hz']]) for i in range(first, first+count)))
                    if errors:
                        raise RuntimeError(errors[:2])
                    print(shot['name'], round(monotonic()-began), flush=True)
                    continue
                if shot.get('film'):
                    # Of a ride's sound every page keeps one copy.
                    page.close()
                    page = open_game(browser, url, errors, 1280, level=5, height=720)
                    film(page, out, shot['name'], shot['ride'], 5, shot['hz'], True, errors, '12M')
                    page.close()
                    page = None
                    continue
                if 'ride' in shot:
                    page.evaluate(RIDE, [shot['ride'], 5])
                    if 'word' in shot['ride']:
                        page.evaluate(WORD, shot['ride']['word'])
                    last = round(shot['take']*HZ)
                    for i in range(last+1):
                        data = page.evaluate('([i,hz,p])=>rideStep(i,hz,p)', [i, HZ, i == last])
                    picture = base64.b64decode(data)
                elif 'below' in shot:
                    picture = base64.b64decode(page.evaluate(BELOW, shot['below']))
                elif 'cycle' in shot:
                    page.evaluate('()=>{player.stage.lens.operator=undefined}')
                    page.evaluate(cycles.START, shot['cycle'])
                    for _ in range(round(shot['take']*28)):
                        data = page.evaluate('()=>rideFrame()')
                    picture = base64.b64decode(data)
                else:
                    page.evaluate('()=>{player.stage.lens.operator=undefined}')
                    got = page.evaluate(TAKE.replace("toDataURL('image/png')", "toDataURL('image/jpeg',.93)"), [dict(ten.view(None, shot), graphics=5), 3, 60, .5])
                    picture = base64.b64decode(got['pixels'])
                if errors:
                    raise RuntimeError(errors[:2])
                (out/f"{shot['name']}.jpg").write_bytes(picture)
                print(shot['name'], round(monotonic()-began), flush=True)
            except Exception as problem:
                bad += 1
                print('FAILED', shot['name'], str(problem)[:500], flush=True)
                if page:
                    page.close()
                page = None
    return bad


def write(out, shot, pictures):
    """A silent film of one shot: the sound of this trailer is its music."""
    encoder = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(shot['hz']), '-i', '-',
                                '-c:v', 'h264_nvenc' if sys.platform == 'win32' else 'h264_videotoolbox', '-b:v', '40M' if shot.get('wide') else '12M', '-pix_fmt', 'yuv420p', out/f"{shot['name']}.mp4"], stdin=subprocess.PIPE)
    for picture in pictures:
        encoder.stdin.write(base64.b64decode(picture))
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError('ffmpeg failed')


def recorded(stage, out, web, shots, began):
    bad = 0
    shoot.ROOT = web.parent
    with shoot.studio(stage, web, shots[0].get('wide', ten.WIDTH)) as pages:
        page, again, line = None, set(), list(shots)
        while line:
            shot = line.pop(0)
            try:
                page = page or pages()
                meet = shot['shot'].get('meet', {})
                if 'beyond' in meet:
                    # A second try finds the place already worked out.
                    meet['s'] = page.evaluate(ALONG, [meet['direction'], *meet.pop('beyond')])
                shoot.start(page, shot['shot'])
                if shot.get('film'):
                    # A draft at 15 pictures a second moves the game in steps of four.
                    step = 60//shot['hz']
                    write(out, shot, (page.evaluate(shoot.GRAB['stage'], [i, step]) for i in range(0, shot['shot']['frames'], step)))
                    print(shot['name'], round(monotonic()-began), flush=True)
                    continue
                last = round(shot['take']*28)
                step = 7 if shot['shot']['kind'] == 'stage' else 1
                for i in range(last % step, last+1, step):
                    data = page.evaluate(shoot.GRAB[shot['shot']['kind']], [i, step])
                (out/f"{shot['name']}.jpg").write_bytes(base64.b64decode(data))
                print(shot['name'], round(monotonic()-began), flush=True)
            except Exception as problem:
                # On a busy computer a connection breaks off now and then. A new page gets its tiles.
                if 'Missing city tiles' in str(problem) and shot['name'] not in again:
                    print('AGAIN', shot['name'], flush=True)
                    again.add(shot['name'])
                    line.insert(0, shot)
                else:
                    bad += 1
                    print('FAILED', shot['name'], str(problem)[:500], flush=True)
                if page:
                    page.close()
                page = None
    return bad


def main():
    stage, out, web = (Path(p).resolve() for p in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    ten.CITY = match_cut.City(stage)
    ten.SHOTS.extend(ten.finale(stage))
    shots, began = ten.pick(sys.argv[4:]), monotonic()
    plain, own = [s for s in shots if 'shot' not in s], [s for s in shots if 'shot' in s]
    bad = rides(stage, out, web, plain, began) if plain else 0
    bad += recorded(stage, out, web, own, began) if own else 0
    sys.exit(bad)


if __name__ == '__main__':
    main()
