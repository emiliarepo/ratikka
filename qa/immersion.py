"""Capture a fixed set of High views on the pinned regional city.

Run .venv/bin/python -m qa.immersion STAGE --out DIR [--web WEB] [names...].
Point --web at an older build to get matching before images. Scenes cover the
cab, saloon, streets, shore, parks and weather. Frames advance at --hz steps.

Add your own camera with --view name=x,y,z,toX,toY,toZ[@hour[,weather[,season]]]
in local metres. A first height below 2 is the eye height above the pavement.
Add --sky hour[,weather[,season]] to repeat every scene you name under another
sky, once per --sky. The corner-*, back-*, shop-*, setts-* and above-* scenes are
the fixed views of the graphics plan, and menu is the title without its panels.
Use --phone for a portrait touch page on the Light setting. Join two folders
with qa/pair_sheet.py.

Add --against OLD to time both builds instead, in the order old, new, new, old.
Timing uses a Retina page, so High draws about 3.7 megapixels.

Add --motion to score shimmer while line 12 drives both ways at 15 and 60 Hz.
The score is the mean second difference of luminance over three frames, on an
eight-bit scale. Steady motion scores low and popping or crawling scores high.
The rainy cab covers a full wiper cycle so that a parked blade cannot win by chance.
"""
import argparse
import base64
import json
import os
from pathlib import Path

from qa.graphics import install
from qa.regional_rooms import expose_player, keep_step, start_on
from qa.regional_selector import ROOT, chromium, pinned_city


def fly(eye, aim, fov, hour, weather='clear', season='summer', key='12-0', at=245, speed=0, **more):
    return dict(eye=eye, aim=aim, fov=fov, hour=hour, weather=weather, season=season, key=key, at=at, speed=speed) | more


def ride(view, key, at, hour, weather='clear', season='summer', speed=8, **more):
    return dict(view=view, key=key, at=at, hour=hour, weather=weather, season=season, speed=speed) | more


STREET = [94, 1.7, -210], [202, 8, -315], 64
SQUARE = [-55, 1.7, -156], [-151, 10, -175], 60
BACK = [146, 1.7, -318], [94, 5, -210], 62
SHOP = [110.9, 1.7, -264.3], [103.1, 5.7, -268.7], 62
SETTS = [120, .6, -262], [94, 3, -210], 62
ABOVE = [70, 48, -160], [175, 6, -300], 62
QUAY = [3020, 5, -540], [2948, 13, -610], 52
# Twenty seconds after it.
MIDNIGHT = 20/3600
SCENES = {
    'cab-noon': ride('cab', '12-0', 234, 13),
    'cab-long': ride('cab', '12-0', 1500, 9.5),
    'cab-long-noon': ride('cab', '11-0', 2500, 14),
    'cab-sun': ride('cab', '12-1', 1400, 18.9),
    'cab-rain': ride('cab', '12-0', 700, 14, 'rain'),
    'saloon-rain': ride('saloon', '12-0', 700, 14, 'rain'),
    'square-sun': fly([-55, 1.7, -156], [-151, 26, -140], 60, 18.6),
    'square-night': fly([-61, 1.7, -106], [-105, 5, -210], 60, 23, 'rain', 'autumn'),
    'square-mist': fly([-61, 1.7, -106], [-105, 5, -210], 60, 22, 'mist', 'autumn'),
    'cab-gold': ride('cab', '12-1', 7000, 20.3),
    'cab-rain-night': ride('cab', '12-0', 234, 22.8, 'rain', 'autumn'),
    'cab-snow': ride('cab', '12-1', 1400, 12, 'snow', 'winter'),
    'saloon-noon': ride('saloon', '12-0', 245, 14),
    'saloon-night': ride('saloon', '12-0', 245, 23, 'clear', 'autumn'),
    # Lamps on, and the shore still blue under snow: the hardest test for what a window mirrors.
    'saloon-winter': ride('saloon', '12-0', 3300, 17, 'snow', 'winter'),
    'wall-noon': fly([150, 1.7, -262], [190, 7, -262], 62, 13),
    'wall-low': fly([94, 1.7, -210], [130, 6, -200], 62, 18),
    'lawn-noon': ride('cab', '12-1', 1400, 13),
    'lawn-low': fly([4886, 1.3, -303.5], [4850, 13.4, -300], 60, 17, key='12-1', at=1400),
    'street-noon': fly(*STREET, 13),
    'street-gold': fly(*STREET, 19.6),
    'street-blue': fly(*STREET, 19.1, 'clear', 'autumn'),
    'street-night': fly(*STREET, 23.5, 'clear', 'autumn'),
    'street-rain-night': fly(*STREET, 23.5, 'rain', 'autumn'),
    'street-overcast': fly(*STREET, 13, 'overcast'),
    'square-noon': fly(*SQUARE, 13),
    'square-rain': fly(*SQUARE, 14, 'rain'),
    'square-snow': fly(*SQUARE, 12, 'snow', 'winter'),
    'square-morning': fly(*SQUARE, 8, 'clouds'),
    'cathedral-noon': fly([315, 1.65, 50], [345, 32, -56], 52, 13),
    'shore-noon': fly(*QUAY, 14, 'clouds'),
    'shore-gold': fly(*QUAY, 21.6, 'clouds'),
    'shore-night': fly(*QUAY, 23.9, 'clear', 'autumn'),
    'park-noon': ride('chase', '11-0', 483, 14.8, 'clouds'),
    'park-gold': ride('chase', '12-1', 1400, 20.2),
    'street-far': fly([211, 9, -411], [174, 12, -368], 60, 9),
    'roofs': fly([340, 60, 150], [-78, 6, -328], 55, 10),
    'tram-noon': ride('chase', '12-0', 245, 13),
    'corner-noon': fly(*STREET, 13),
    'corner-dusk': fly(*STREET, 19.1, 'clear', 'autumn'),
    'corner-night': fly(*STREET, 22.8, 'clear', 'autumn'),
    'corner-rain-night': fly(*STREET, 22.8, 'rain', 'autumn'),
    'corner-winter': fly(*STREET, 12.3, 'clear', 'winter'),
    'back-noon': fly(*BACK, 13),
    'back-dusk': fly(*BACK, 19.1, 'clear', 'autumn'),
    'shop-noon': fly(*SHOP, 13),
    # Allow the scheduled tram to pass the camera before judging the shop light.
    'shop-dusk': fly(*SHOP, 19.1 + 15 / 3600, 'clear', 'autumn'),
    'repair-kerb': fly([240, 7.8, -769], [239, 5.4, -778], 62, 14, at=800),
    'repair-baana': fly([-1259, 8, 453], [-1257, 5, 442], 60, 14),
    'setts-low': fly(*SETTS, 18, 'clear', 'autumn'),
    'setts-dusk': fly(*SETTS, 19.1, 'clear', 'autumn'),
    'setts-rain': fly(*SETTS, 14, 'rain', 'autumn'),
    # `wet` is how wet the last rain left the street, from 0 to 1.
    'corner-drying': fly(*STREET, 13, 'clear', 'autumn', wet=.5),
    'corner-wet-night': fly(*STREET, 22.8, 'clear', 'autumn', wet=.75),
    'setts-drying': fly(*SETTS, 14, 'overcast', 'summer', wet=.5),
    'square-drying': fly(*SQUARE, 13, 'overcast', 'summer', wet=.5),
    'sea-above': fly([3280, 300, -580], [3120, 0, -410], 60, 13, at=4000),
    'sea-evening': fly([2400, 28, -1560], [3080, 0, -1490], 62, 19, at=2900),
    'above-dusk': fly(*ABOVE, 19.1, 'clear', 'autumn'),
    'above-night': fly(*ABOVE, 22.8, 'clear', 'autumn'),
    'cab-corner': ride('cab', '12-0', 315, 13),
    'cab-corner-back': ride('cab', '12-1', 7344, 13),
    # The two tram signals on line 12, the second one against the western sky.
    'signal-east': fly([4160.5, 1.7, 126.8], [4167.8, 7.4, 130.2], 50, 13),
    'signal-west': fly([4217.5, 1.7, 143.5], [4210.1, 7.1, 140.3], 50, 19.1, 'clear', 'autumn'),
    # The tram at a stop after rain, with its doors open: from the wet setts ahead of it, and from the platform.
    'hero-still': fly([97.1, 1.1, -241.5], [97.5, 7.6, -230.5], 50, 19.1, 'clear', 'autumn', at=294.8, open=True, wet=.75),
    'hero-doors': fly([100.6, 1.5, -235.2], [94, 7.6, -226], 52, 19.1, 'clear', 'autumn', at=294.8, open=True, wet=.75),
    # The night when the whole town sends up rockets, from a street, a square, a seat and the bridge to the city.
    'midnight-street': fly(*STREET, MIDNIGHT, season='winter', midnight=True),
    'midnight-square': fly(*SQUARE, MIDNIGHT, season='winter', midnight=True),
    'midnight-saloon': ride('saloon', '12-0', 245, MIDNIGHT, season='winter') | dict(midnight=True),
    'midnight-cab': ride('cab', '12-0', 1500, MIDNIGHT, season='winter') | dict(midnight=True),
    'midnight-bridge': ride('cab', '12-1', 3300, MIDNIGHT, season='winter') | dict(midnight=True),
    'menu': dict(menu=True, hour=13, weather='clear', season='summer'),
}

# Eye heights of fixed cameras are above the pavement when below two metres.
# `stock` picks the tram on a line that several kinds serve, such as 'x34' on line 4.
TAKE = """async ([v,quality,hz,seconds])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,graphics:v.graphics??(quality===0?1:quality+2),quality:Math.min(quality,2),ultra:quality===3,season:v.season,weather:v.weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:!v.speed},v.legacy)
  // A day of qa/skies.json. Older builds have none.
  if(s.days)s.days.held=s.photoDays.held=v.air
  // One day for each weather, and no shower that nobody asked for.
  if(s.days)s.days.fixed=s.photoDays.fixed=true
  if(s.passing)s.passing.chance=0
  s.resize()
  s.damp.before=()=>v.wet??0
  // The night of rockets comes by lot. Here it is always on or off.
  s.midnight&&(s.midnight.lots.on=()=>!!v.midnight)
  s.flags&&(s.flags.lots.fixed=v.flags?new Date(v.flags):false)
  if(s.spells)s.spells.fixed=v.frost?1:0
  if(s.nights)s.nights.fixed=v.aloft??{}
  if(s.hush)s.hush.lots.fixed=v.hush??false
  if(v.menu){a.settings.time=v.hour*3600;await s.prepare({mode:'menu'})}
  // On their own feet, so that whoever looks has a body.
  else if(v.foot){
    const [x,,z]=v.eye,[u,w,t]=v.aim,bearing=Math.atan2(u-x,z-t)
    await s.prepare({mode:'walk',key:v.key,time:v.hour*3600,point:{x,z,y:s.city.ground.height?.(x,z)??3,bearing,pitch:0}})
    g.walker.pitch=Math.atan2(w-g.walker.y-1.66,Math.hypot(u-x,t-z))
  }
  else await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.view||'exterior',stock:v.stock})
  // Metres to a front that comes in.
  if(v.front&&s.days){s.passing.step(0,a.settings);s.passing.begin(190-v.front/13)}
  if(v.open){
    const at=g.route.stops.findIndex(stop=>Math.abs(stop.s-v.at)<1)
    Object.assign(g.train,{doors:1,open:true,stop:at,doorSide:g.route.stops[at].side})
  }
  if(v.eye&&!v.foot){
    const [x,h,z]=v.eye,[u,w,t]=v.aim,d=Math.hypot(u-x,t-z)
    await s.city.prepare({x,z,tx:(u-x)/d,tz:(t-z)/d},()=>{},true)
    const y=h<2?s.city.ground.surface(x,z,s.city.ground.height?.(x,z)??3).y+h:h
    s.lens.fly({x,y,z,pitch:Math.atan2(w-y,d),yaw:Math.atan2(x-u,z-t),fov:v.fov})
    // Cars drive around the tram, which stands elsewhere. Without this every street far from it looks deserted.
    g.advanceRoads?.(1/60,{x,y,z})
  }
  // A scripted ride moves the camera directly. Keep the instruments at the same speed.
  if(v.speed)g.train.speed=v.speed
  // Models arrive, streets fade in, snow banks and wheel tracks appear, a market is laid out bit by bit, and a phone draws its first sun
  // shadows over many pictures, if there is a sun. Without a pause between them they never appear. The town stands almost still meanwhile, so that two builds show the same moment.
  // What a phone holds back until its shader is there is not among the missed.
  // The light in a cab is worked out once somebody sits there.
  const dim=()=>{let some=false;if(v.view==='cab')s.scene.traverseVisible(o=>{const own=o.name==='Arms'&&o.material.daylight;some||=!!own&&!own.done});return some}
  let waited=0
  for(;waited<3000&&(waited<70||dim()||s.city.changingStreets||s.life?.market?.busy||s.display.missed||s.city.hold.busy||quality===0&&!s.shadows.dark&&!s.sky.sun.shadow.intensity);waited++){
    s.frame(1e-3,{})
    await new Promise(requestAnimationFrame)
  }
  // The skin of the nearest wall takes a processor most of a minute.
  if(s.skins?.state==='working'){
    for(let i=0;i<720&&s.skins.state==='working';i++)await new Promise(done=>setTimeout(done,250))
    if(s.skins.state!=='here')throw Error('No skin')
    for(let i=0;i<60;i++){s.frame(1e-3,{});await new Promise(requestAnimationFrame)}
  }
  // `after` is the weather that follows, once what fell lies.
  if(v.after){
    for(let i=0;i<20;i++)s.frame(1,{})
    a.settings.weather=v.after
    for(let i=0;i<900&&(i<60||s.caps?.busy||s.display.missed);i++){
      s.frame(1/30,{})
      if(i%4===3)await new Promise(requestAnimationFrame)
    }
    if(v.speed)g.train.speed=v.speed
  }
  const n=Math.round(seconds*hz)
  for(let i=1;i<=n;i++){
    if(v.speed)g.train.s=v.at+v.speed*(i-n)/hz
    s.frame(1/hz,{})
  }
  // `fall` lets a 'lump' or a 'veil' of snow come down so many metres ahead, above and to the right of the eye, and shows it so many seconds later. It begins in the past, as the clock stands still while the camera flies on its own.
  if(v.fall&&s.falls){
    const [kind,ahead,up,right,wait]=v.fall,e=s.camera.matrixWorld.elements,l=Math.hypot(e[8],e[10]),f={x:-e[8]/l,z:-e[10]/l},{x,y,z}=s.camera.position,at={x:x+f.x*ahead-f.z*right,y:y+up,z:z+f.z*ahead+f.x*right}
    if(kind==='lump')s.falls.lump(g.clock-wait,at,s.city.ground.surface(at.x,at.z).y,{x:-f.z,z:f.x},1.6)
    else s.falls.veil(g.clock-wait,at,2,4)
    // What has not been in a picture before is left out until its shader is ready.
    for(let i=0;i<240&&(i<12||s.display.missed);i++){s.frame(1e-3,{});await new Promise(requestAnimationFrame)}
  }
  const gl=s.gl
  if(gl.getError()||s.city.failed.size)throw Error('Failed scene '+[...s.city.failed,...s.display.faults??[]].join(' ').slice(0,1500))
  const {x,y,z}=s.camera.position,r=s.display.info.render
  return {x,y,z,settled:waited<3000,calls:r.drawCalls,triangles:r.triangles,pixels:s.display.domElement.toDataURL('image/png').split(',')[1]}
}"""

COST = """async count=>{
  const s=player.stage
  // Drive the cab views, so motion blur and shadow redraws are in the price.
  const g=player.stage.game,drive=()=>{if(g.view==='cab')g.train.s+=.18}
  player.settings.reduced=false
  const tick=()=>new Promise(requestAnimationFrame),gpu=[],cpu=[],gaps=[]
  for(let i=0;i<25;i++){drive();s.frame(1/60,{});await tick()}
  let last=await tick()
  for(let i=0;i<count;i++){
    drive()
    const spent=graphics.timed(s.display,()=>s.frame(1/60,{}))
    cpu.push(spent.script)
    gpu.push(spent.graphics)
    const now=await tick()
    gaps.push(now-last)
    last=now
  }
  const p=(a,f)=>a[0]===null?null:+a.sort((x,y)=>x-y)[Math.floor(f*a.length)].toFixed(2),times=await Promise.all(gpu)
  const {draws,triangles,textures}=graphics.counts(s.display)
  return {gpu:p(times,.5),gpu95:p(times,.95),cpu:p(cpu,.5),gap95:p(gaps,.95),draws,triangles,textures,width:s.gl.drawingBufferWidth}
}"""

MOTION = """async ([key,at,view,hour,weather,season,hz,quality])=>{
  const a=window.player,s=a.stage,g=a.game,{gl}=s
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,graphics:quality===0?1:quality+2,quality:Math.min(quality,2),ultra:quality===3,season,weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:true})
  s.resize()
  await s.prepare({mode:'drive',key,time:hour*3600,s:at,view})
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,old=[]
  let total=0,worst=0,n=0
  // The Artic wipers take 1.65 s to sweep and return in rain. An 18-frame
  // sample at 60 Hz sometimes caught the pause and sometimes the fast sweep.
  const samples=view==='cab'&&weather==='rain'?Math.round(1.65*hz):18
  for(let i=0;i<8+samples;i++){
    g.train.s=at+8*i/hz
    s.frame(1/hz,{})
    const rgba=graphics.pixels(s.display),y=new Float32Array(w*h)
    for(let j=0;j<y.length;j++)y[j]=.2126*rgba[4*j]+.7152*rgba[4*j+1]+.0722*rgba[4*j+2]
    if(old.length===2){
      const [p,q]=old
      let sum=0,big=0
      for(let j=0;j<y.length;j++){const d=Math.abs(p[j]-2*q[j]+y[j]);sum+=d;if(d>40)big++}
      if(i>7){total+=sum/y.length;worst+=big/y.length;n++}
      old.shift()
    }
    old.push(y)
  }
  if(gl.getError()||s.city.failed.size)throw Error('Failed scene '+[...s.city.failed,...s.display.faults??[]].join(' ').slice(0,1500))
  return {shimmer:+(total/n).toFixed(3),jumps:+(100*worst/n).toFixed(3)}
}"""
DRIVES = [('12-0', 700, 'cab', 13, 'clear', 'summer'), ('12-1', 7000, 'cab', 13, 'clear', 'summer'),
          ('12-0', 700, 'cab', 23, 'rain', 'autumn'), ('12-1', 1400, 'chase', 12, 'snow', 'winter')]


def custom(text):
    """Parse one --view. Night is easier to judge in autumn, so name the season."""
    name, _, rest = text.partition('=')
    place, _, sky = rest.partition('@')
    points = [float(n) for n in place.split(',')]
    if not name or len(points) != 6:
        raise argparse.ArgumentTypeError('Expected name=x,y,z,toX,toY,toZ[@hour[,weather[,season]]]')
    hour, *rest = sky.split(',') if sky else ['13']
    return name, fly(points[:3], points[3:], 62, float(hour), *rest)


def sky(text):
    hour, *rest = text.split(',')
    return dict(weather='clear', season='summer') | dict(zip(('hour', 'weather', 'season'), (float(hour), *rest)))


def motion(args, errors):
    for label, web in (('old', args.against), ('new', args.web)):
        if not web:
            continue
        with pinned_city(args.stage.resolve(), web.resolve()) as url, chromium() as browser:
            page = open_game(browser, url, errors, 960, level=graphics_step(args.quality))
            for drive in DRIVES:
                for hz in (15, 60):
                    print(label, *drive, hz, page.evaluate(MOTION, [*drive, hz, args.quality]), flush=True)


def graphics_step(quality, phone=False):
    """The graphics step, counted from zero, of --quality 0 to 3."""
    return 1 if phone or quality == 0 else quality+2


# Rain on a window, birds and passers-by draw lots. With --day they draw the same ones every time.
LOTS = """{let n=1;Math.random=()=>{n=n+0x6d2b79f5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}"""


def open_game(browser, url, errors, width, scale=1, phone=False, level=None, height=None, day=None):
    """Open a page on graphics step `level`, counted from zero, or on the one that players start with. It stays on that step.
    With `day` the calendar stands still there, because posters and forgotten things change with the date."""
    shape = (dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True)
             if phone else dict(viewport=dict(width=width, height=height or round(width*5/8)), device_scale_factor=scale))
    page = browser.new_page(**shape)
    page.set_default_timeout(480000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    if day:
        page.clock.set_fixed_time(day+'T12:00:00+02:00')
        page.add_init_script(LOTS)
    if level is not None:
        start_on(page, level)
    expose_player(page)
    install(page)
    heard = len(errors)
    for _ in range(2):
        # Open a live stage without the QA changes to door admission.
        page.goto(url + '/?stage' if phone else url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        # On a busy computer the graphics card can answer too late. The game then draws with WebGL 2, which looks different.
        if os.environ.get('FALLBACK') or page.evaluate("player.stage.display.api??'WebGPU'") == 'WebGPU':
            keep_step(page)
            # Every ride draws a real day of its season, so two pictures of eleven in January had a red sun and a white one.
            page.evaluate('()=>{const {calendar}=player.stage;if(calendar)calendar.fixed=false}')
            return page
        del errors[heard:]
    raise SystemExit('The game got no WebGPU twice and drew with WebGL 2, so no picture was taken. Run it again when the computer is less busy.')


def cost(args, errors):
    """Time a 16:9 picture of twice --width: 1280 stands for a screen of 2560 x 1440."""
    rows = {}
    for label, web in (('old', args.against), ('new', args.web), ('new', args.web), ('old', args.against)):
        with pinned_city(args.stage.resolve(), web.resolve()) as url, chromium() as browser:
            page = open_game(browser, url, errors, args.width, 2, level=graphics_step(args.quality), height=round(args.width*9/16))
            for name in args.names or ('cab-noon', 'square-noon', 'street-rain-night', 'shore-noon'):
                page.evaluate(TAKE, [SCENES[name], args.quality, args.hz, .2])
                rows.setdefault((name, label), []).append(page.evaluate(COST, 80))
    for (name, label), runs in sorted(rows.items(), reverse=True):
        print(name, label, *(json.dumps(run) for run in runs), sep='\n  ')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/immersion/after')
    parser.add_argument('--quality', type=int, default=2, help='0 to 2, or 3 for Ultra')
    parser.add_argument('--hz', type=int, default=60)
    parser.add_argument('--seconds', type=float, default=.5)
    parser.add_argument('--width', type=int, default=1440)
    parser.add_argument('--height', type=int, help='Otherwise five eighths of the width')
    parser.add_argument('--day', help='Hold the calendar and the lots, such as 2026-12-30, to compare two computers by numbers')
    parser.add_argument('--screen', action='store_true', help='Pictures and times of 2560 x 1440, as a screen of that size gets them')
    parser.add_argument('--motion', action='store_true')
    parser.add_argument('--view', action='append', default=[], type=custom)
    parser.add_argument('--sky', action='append', default=[], type=sky, help='hour[,weather[,season]]')
    parser.add_argument('--phone', action='store_true', help='Portrait touch page at quality 0')
    parser.add_argument('--trial', action='store_true', help='Open a stage from scripts/area_bake.py that nobody has reviewed')
    parser.add_argument('--against', type=Path, help='Older built web directory to time against')
    args = parser.parse_args()
    if args.screen: args.width = 1280
    if args.against or args.motion:
        errors = []
        (motion if args.motion else cost)(args, errors)
        assert not errors, errors[:5]
        return
    args.out.mkdir(parents=True, exist_ok=True)
    scenes = SCENES | dict(args.view)
    names = [*args.names, *dict(args.view)] or SCENES
    if args.sky:
        scenes = {'-'.join([name, *(f'{v:g}' if isinstance(v, float) else v for v in (look['hour'], look['weather'], look['season']))]): scenes[name] | look for name in names for look in args.sky}
        names = list(scenes)
    quality = 0 if args.phone else args.quality
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve(), trial=args.trial) as url, chromium() as browser:
        shape = dict(width=args.width, scale=2, height=720) if args.screen else dict(width=args.width, height=args.height)
        page = open_game(browser, url, errors, phone=args.phone, level=graphics_step(quality, args.phone), day=args.day, **shape)
        for name in names:
            data = page.evaluate(TAKE, [scenes[name], quality, args.hz, args.seconds])
            (args.out/f'{name}.png').write_bytes(base64.b64decode(data.pop('pixels')))
            print(name, json.dumps(data), flush=True)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
