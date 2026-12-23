"""Photograph outdoor scenes and lawn events, one contact sheet for each group.

.venv/bin/python -m qa.scene_gallery STAGE --sheet summer lokki kokko --sheet lawns lawns
.venv/bin/python -m qa.scene_gallery STAGE --sheet lawns lawns --plan     # no browser

STAGE holds a pinned regional city. A scene is seen at its start, middle and end, and
"lawns" shows an event on every lawn by day and night. Add a season with NAME@winter.
With --frames 10 a scene becomes a strip of ten evenly spaced pictures, to judge its motion.
One browser takes everything. Run the same command again to continue after a stop:
finished pictures are kept, and a changed build needs a new --out. --plan looks for
trees and walls in front of each camera with Node and takes no pictures.
"""
from argparse import ArgumentParser
import base64
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import time

from PIL import Image, ImageDraw
from playwright.sync_api import Error

from qa.browser import chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, pinned_city

# The best side to stand on and the moment worth seeing, in each scene's own frame.
# Eye and aim are right, up and back in metres. The middle is in seconds.
CAMERAS = {
    'vali': ([1.5, 1.6, -9.6], [.3, 1.2, 0], 16), 'lumiukko': ([1, 1.6, -9.5], [.7, 1.2, 0], 9),
    'avanto': ([-7, 1.6, 0], [0, 1.1, 1.1], 33), 'ampari': ([-4, 2.1, -9.3], [-4.2, 1, -1.5], 25),
    'tuomarit': ([.6, 1.4, -6.6], [-.5, .9, 1], 12), 'leikkuri': ([.6, 1.6, -8.4], [0, .7, 0], 14),
    'lokki': ([5.6, 1.5, 3.2], [.6, .75, .1], 9.6), 'kokko': ([0, 1.4, 4.3], [0, .5, 0], 18.9),
    'tango': ([0, 1.5, -6.3], [0, 1.1, 0], 20), 'kanootti': ([-.7, 1.6, 12.2], [-.7, 1.4, 1.6], 13),
    'rasti': ([10, 1.7, 3.5], [3.4, 1.1, 1.1], 32), 'lakitus': ([1.5, 1.6, -6.4], [0, 1.2, .3], 15.6),
    'marja': ([.7, 1.6, 9], [.7, 1.1, 0], 30.5),
}
MOMENTS = {'scene': ('start', 'middle', 'end'), 'lawn': ('day', 'night')}

# Shared by the page and by Node: turn round the subject until nothing hides it.
SIGHT = """
const cell=(x,z)=>Math.floor(x/192)+'_'+Math.floor(z/192)
function hidden(ground,eye,aim){
  const n=Math.ceil(Math.hypot(aim.x-eye.x,aim.z-eye.z)/.4),things=[]
  for(const i of [-14,14])for(const k of [-14,14]){
    const t=ground.tiles.get(cell(aim.x+i,aim.z+k))
    if(!t||things.some(o=>o.t===t))continue
    things.push({t})
    // Trunk and crown. Crowns start above a third of a tree, bushes at the ground.
    for(const [x,y,z,h,kind] of t.plants)if(h>.75)things.push({x,z,y,low:kind==='bush'?0:h*.33,r:Math.min(2.5,.4+h*.18)})
    for(const [,x,y,z] of t.props)things.push({x,z,y,low:3,r:.4})
  }
  for(let i=0;i<=n*.85;i++){
    const f=i/n,x=eye.x+(aim.x-eye.x)*f,z=eye.z+(aim.z-eye.z)*f,y=eye.y+(aim.y-eye.y)*f
    const p=ground.surface(x,z,y-1.6)
    if(p.blocked&&p.kind!=='water'||p.y>y-.3)return 'wall or ground'
    for(const o of things)if(o.r){
      const d=Math.hypot(o.x-x,o.z-z),up=y-o.y
      if(d<.35&&up<9||d<o.r&&up>=o.low)return 'tree or furniture'
    }
  }
}
function camera(ground,at,eye,aim){
  const spot=([x,h,z],turn=0)=>{
    const c=Math.cos(turn),s=Math.sin(turn),u=x*c+z*s,v=z*c-x*s,q=Math.cos(at.yaw),w=Math.sin(at.yaw)
    return {x:at.x+u*q+v*w,y:at.y+h,z:at.z-u*w+v*q}
  }
  const to=spot(aim)
  let why
  for(const turn of [0,.25,-.25,.5,-.5,.8,-.8,1.1,-1.1,1.6,-1.6,2.2,-2.2,3.1]){
    const from=spot(eye,turn),bad=hidden(ground,from,to)
    if(!bad)return {from,to,turn}
    why??=bad
  }
  return {from:spot(eye),to,turn:0,why}
}
"""

LAWNS = """
// A different act on every lawn where the programme allows it.
function book(lawns,programme){
  const seen={},plan=[]
  for(const [i,[x,z]] of lawns.entries())for(const [moment,hour] of [['day',13],['night',22]]){
    let best
    for(let seed=0;seed<256;seed++){
      const act=programme(i,hour,seed)
      if(act&&(!best||(seen[act]??0)<(seen[best.act]??0)))best={act,seed}
    }
    seen[best.act]=(seen[best.act]??0)+1
    plan.push({name:`lawn-${String(i).padStart(2,'0')}`,moment,hour,x,z,...best})
  }
  return plan
}
function settle(steps){
  for(let n=0;n<400;n++){const step=steps.next();if(step.done)return step.value}
}
"""

SETUP = """
  const load=path=>import(new URL(path,document.baseURI).href)
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  const ready=async(at,hour,season,weather)=>{
    Object.assign(a.settings,{quality,season,weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:false})
    s.resize()
    await s.prepare({mode:'drive',key:'12-0',time:hour*3600,s:245,view:'exterior'})
    await s.city.prepare({x:at.x,z:at.z,tx:1,tz:0},()=>{})
  }
  const look=({from,to},fov,away=false)=>s.lens.fly({...from,fov,pitch:Math.atan2(to.y-from.y,Math.hypot(to.x-from.x,to.z-from.z)),
    yaw:Math.atan2(from.x-to.x,from.z-to.z)+(away?Math.PI:0)})
  // The free camera stops the clock, so move the game along by hand.
  const step=async seconds=>{
    for(let i=0;i<Math.round(seconds*hz);i++){
      g.advance(1/hz,{});s.frame(1/hz,{})
      if(i%15===14)await new Promise(r=>setTimeout(r))
    }
  }
  const pixels=()=>{
    s.frame(0,{})
    if(s.gl.getError()||s.city.failed.size)throw Error('Render failure')
    return s.display.domElement.toDataURL().split(',')[1]
  }
"""

SCENE = """async ([id,season,eye,aim,middle,hz,quality,frames])=>{
""" + SIGHT + SETUP + """
  const scene=(await load('life/sketches/scenes.js')).scenes.find(x=>x.id===id),{gate}=scene,out={}
  const from=gate.fromHour??12,span=((gate.toHour??from+2)-from+24)%24||24
  season??=gate.seasons?.[0]??'summer'
  await ready(scene,(from+span*.4)%24,season,gate.weather?.[0]??'clear')
  const view=camera(s.city.ground,{...scene,y:s.city.ground.surface(scene.x,scene.z,scene.y).y},eye,aim)
  look(view,44)
  s.scenes.summon(id)
  const until=async t=>{
    for(let n=0;n<40&&(s.scenes.playing?.t??0)<t;n++){
      // The snowman only moves while nobody looks.
      if(id==='lumiukko'){await step(1.5);look(view,44,true);await step(2.5);look(view,44)}
      else await step(Math.min(5,t-(s.scenes.playing?.t??0)+1/hz))
    }
  }
  const shoot=moment=>{
    const image=pixels(),playing=s.scenes.playing,people=s.life.guests.length
    if(playing?.id!==id||!people)throw Error('Nobody is there at the '+moment)
    out[moment]={pixels:image,note:`${season} ${playing.t.toFixed(0)} s, ${people} people`+(view.why?', view may be hidden':'')}
  }
  if(frames){
    await step(1/hz)
    for(let i=0;i<frames;i++){await until(scene.length*i/(frames-1));shoot(String(i).padStart(2,'0'))}
    return out
  }
  await step(1);shoot('start')
  await until(middle??scene.length/2);shoot('middle')
  await until(scene.length+.5);shoot('end')
  return out
}"""

LAWN = """async ([item,hz,quality])=>{
""" + SIGHT + LAWNS + SETUP + """
  const {clearing}=await load('life/encounters/clearing.js'),{x,z,act,seed,hour,moment}=item
  // Autumn nights are dark enough to judge the lights.
  await ready({x,z},hour,moment==='night'?'autumn':'summer','clear')
  const spot=settle(clearing(s.city.ground,(...at)=>s.life.walkers.ways(...at),x,z))
  if(!spot)throw Error('No clear ground')
  window.showSeed=seed
  const view=camera(s.city.ground,{...spot,yaw:0},[3,3,13],[0,2.3,-1])
  look(view,58)
  const shown=()=>s.hetki.group.visible&&s.hetki.group.children.some(m=>{
    const a=m.instanceMatrix?.array
    if(!a)return false
    for(let i=0;i<m.count;i++)if(Math.hypot(a[16*i+12]-spot.x,a[16*i+14]-spot.z)<12)return true
    return false
  })
  for(let n=0;n<12&&!shown();n++)await step(1)
  if(!shown())throw Error('No event')
  await step(2)
  return {[moment]:{pixels:pixels(),note:`${act}, moved ${Math.hypot(spot.x-x,spot.z-z).toFixed(0)} m`+(view.why?', view may be hidden':'')}}
}"""

PLAN = """
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const [city,web,cameras,wanted]=process.argv.slice(1).map((v,i)=>i>1?JSON.parse(v):v)
const {openCity}=await import(new URL('../qa/landings.mjs',web).href)
const from=path=>import(new URL(path,web).href),{ground,around}=openCity(city),lines=[]
""" + SIGHT + LAWNS + """
if(wanted.scenes.length){
  const {scenes}=await from('life/sketches/scenes.js')
  for(const id of wanted.scenes){
    const s=scenes.find(s=>s.id===id)
    if(!s)throw Error('No scene '+id)
    around(s.x,s.z)
    lines.push([id,camera(ground,{...s,y:ground.surface(s.x,s.z,s.y).y},cameras[id][0],cameras[id][1]),cameras[id][2]??s.length/2])
  }
}
let plan=[]
if(wanted.lawns){
  const {lawns,programme}=await from('life/encounters/popups.js'),{clearing}=await from('life/encounters/clearing.js'),{pedestrianIndex}=await from('life/walkers/index.js')
  const index=pedestrianIndex()
  index.append(JSON.parse(gunzipSync(readFileSync(city+'/walkers.rc'))).loops)
  plan=book(lawns,programme)
  for(const item of plan){
    around(item.x,item.z)
    const spot=settle(clearing(ground,index.ways,item.x,item.z))
    if(!spot)throw Error('No clear ground at '+item.name)
    lines.push([`${item.name} ${item.x},${item.z} ${item.moment}`,camera(ground,{...spot,yaw:0},[3,3,13],[0,2.3,-1]),item.act])
  }
}
console.log(JSON.stringify({plan,lines:lines.map(([name,v,note])=>({name,note,turn:v.turn,why:v.why}))}))
"""


def scout(stage, web, scenes, lawns):
    """Book the acts and test every line of sight from city data alone."""
    run = subprocess.run(['node', '--input-type=module', '-e', PLAN, str((stage/'city').resolve()), web.resolve().as_uri()+'/',
                          json.dumps(CAMERAS), json.dumps(dict(scenes=scenes, lawns=lawns))],
                         capture_output=True, text=True, cwd=ROOT)
    if run.returncode:
        raise SystemExit(run.stderr)
    return json.loads(run.stdout)


def fingerprint(stage, web):
    digest = sha256((stage/'release.json').read_bytes())
    for path in sorted(web.rglob('*.js')):
        name = path.relative_to(web)
        if name.parts[0] not in ('city', 'vendor'):
            digest.update(str(name).encode()+path.read_bytes())
    return digest.hexdigest()


def book_from_page(page):
    # The page draws from a seed of its own. Let the script choose the act on each lawn.
    def patch(route):
        response = route.fetch()
        source, needle = response.text(), 'booking(i, hour, seed)'
        assert source.count(needle) == 1, 'The programme has changed'
        route.fulfill(response=response, body=source.replace(needle, 'booking(i, hour, window.showSeed ?? seed)'))

    page.route('**/life/encounters/popups.js*', patch)


def open_game(browser, url, quality):
    page = browser.new_page(viewport=dict(width=1120, height=700))
    page.set_default_timeout(240000)
    expose_player(page)
    book_from_page(page)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    page.evaluate('q=>{player.settings.quality=q}', quality)
    return page


def contact(out, title, rows, notes, width=560):
    """Rows of (name, moments). A missing picture stays grey, with the reason."""
    height, bar, columns = round(width*.625), 20, max(len(m) for _, m in rows)
    sheet = Image.new('RGB', (columns*width, len(rows)*(height+bar)), '#303030')
    draw = ImageDraw.Draw(sheet)
    for r, (name, moments) in enumerate(rows):
        for c, moment in enumerate(moments):
            key, x, y = f'{name}-{moment}', c*width, r*(height+bar)
            path = out/f'{key}.png'
            if path.exists():
                with Image.open(path) as image:
                    sheet.paste(image.convert('RGB').resize((width, height)), (x, y+bar))
            draw.text((x+5, y+4), f'{key}  {notes.get(key, "missing")}'[:88], fill='white')
    path = out/f'sheet-{title}.png'
    sheet.save(path)
    return path


def main():
    parser = ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('stage', type=Path)
    parser.add_argument('--sheet', action='append', nargs='+', required=True, metavar=('TITLE', 'NAME'))
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/captures/gallery')
    parser.add_argument('--hz', type=int, choices=(15, 60), default=15)
    parser.add_argument('--quality', type=int, choices=(0, 1, 2), default=2)
    parser.add_argument('--frames', type=int, default=0, help='a strip of this many pictures for each scene')
    parser.add_argument('--plan', action='store_true', help='check names and cameras without a browser')
    args = parser.parse_args()
    if args.frames:
        MOMENTS['scene'] = tuple(f'{i:02}' for i in range(max(2, args.frames)))
    names = [name for _, *group in args.sheet for name in group]
    scenes = list(dict.fromkeys(n.partition('@')[0] for n in names if n != 'lawns'))
    unknown = set(scenes)-set(CAMERAS)
    if unknown or any(len(s) < 2 for s in args.sheet):
        raise SystemExit(f'Give every sheet a title and names. No camera for: {sorted(unknown)}')
    found = scout(args.stage, args.web, scenes, 'lawns' in names)
    for line in found['lines']:
        hidden = f'  HIDDEN by {line["why"]}' if line.get('why') else ''
        print(f'{line["name"]:34} turn {line["turn"]:5} {line["note"]}{hidden}')
    lawns = {}
    for item in found['plan']:
        lawns.setdefault(item['name'], {})[item['moment']] = item
    sheets = [(title, [row for name in group for row in
                       ([(n, MOMENTS['lawn']) for n in lawns] if name == 'lawns' else [(name, MOMENTS['scene'])])])
              for title, *group in args.sheet]

    out, state = args.out, args.out/'state.json'
    setup = dict(build=fingerprint(args.stage, args.web), hz=args.hz, quality=args.quality, frames=args.frames)
    saved = json.loads(state.read_text()) if state.exists() else dict(setup=setup, notes={})
    if saved['setup'] != setup:
        raise SystemExit(f'{out} holds pictures of another build or setting. Choose a new --out.')
    notes = saved['notes']
    done = lambda key: key in notes and (out/f'{key}.png').exists()
    todo = {}
    for _, rows in sheets:
        for name, moments in rows:
            for moment in moments:
                if not done(f'{name}-{moment}'):
                    # A scene runs from start to end, so one missing moment retakes all three.
                    todo[(name, moment if name in lawns else None)] = moments
    print(f'{len(todo)} takes left, {sum(len(m) for _, r in sheets for _, m in r)} pictures in all')
    if args.plan:
        return
    out.mkdir(parents=True, exist_ok=True)

    failed = {}
    if todo:
        with pinned_city(args.stage, args.web) as url, chromium() as browser:
            page = None
            for n, (name, moment) in enumerate(todo, 1):
                began = time.monotonic()
                try:
                    page = page or open_game(browser, url, args.quality)
                    if moment:
                        shots = page.evaluate(LAWN, [lawns[name][moment], args.hz, args.quality])
                    else:
                        scene, _, season = name.partition('@')
                        shots = page.evaluate(SCENE, [scene, season or None, *CAMERAS[scene], args.hz, args.quality, args.frames])
                except Error as error:
                    # Carry on with a fresh page. The next run tries this one again.
                    failed[name] = str(error).split('\n')[0]
                    print(f'{n}/{len(todo)} {name} {moment or ""} FAILED {failed[name]}', flush=True)
                    for key in ([moment] if moment else MOMENTS['scene']):
                        notes.pop(f'{name}-{key}', None)
                    if page:
                        page.close()
                    page = None
                    continue
                for key, shot in shots.items():
                    path = out/f'{name}-{key}.png'
                    part = path.with_suffix('.part')
                    part.write_bytes(base64.b64decode(shot['pixels']))
                    part.replace(path)
                    notes[f'{name}-{key}'] = shot['note']
                state.write_text(json.dumps(dict(setup=setup, notes=notes), indent=1))
                print(f'{n}/{len(todo)} {name} {moment or ""} {time.monotonic()-began:.0f} s', flush=True)
    for title, rows in sheets:
        print(contact(out, title, rows, notes))
    if failed:
        raise SystemExit(f'Run again for: {", ".join(failed)}')


if __name__ == '__main__':
    main()
