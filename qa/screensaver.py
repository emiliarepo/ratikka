"""Film the cinematic ride of the screensaver in steps, and lay its pictures out on a sheet.

    .venv/bin/python -m qa.screensaver STAGE --out DIR [--hour 14] [--seed 1] [--film 120]

Each picture is named after its line, its kind of shot and what the planner thought of it.
The film runs about four times as fast as the clock on the wall, so that the streets can still load.
`--phone` films an upright phone.
"""
import argparse
import base64
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import TimeoutError as PlaywrightTimeout

from qa.browser import chromium
from qa.regional_selector import ROOT, pinned_city

RATE = 30
SEED = """seed=>{Math.random=()=>{seed=Math.imul(seed^seed>>>15,1|seed);seed^=seed+Math.imul(seed^seed>>>7,61|seed);return ((seed^seed>>>14)>>>0)/4294967296}}"""
# The ride throws dice of its own, so that one seed always gives one film.
DICE = """seed=>{const other=Math.random,own=()=>{seed=Math.imul(seed^seed>>>15,1|seed);seed^=seed+Math.imul(seed^seed>>>7,61|seed);return ((seed^seed>>>14)>>>0)/4294967296}
  Object.defineProperty(Math,'random',{configurable:true,get:()=>!ratikka.show&&new Error().stack.includes('createRide')?own:other})}"""
# Until the film starts, the ride stands still.
HOLD = """()=>{let show=ratikka.show;Object.defineProperty(ratikka,'show',{configurable:true,get:()=>show,set(to){
  show=to
  if(to){const frame=to.frame.bind(to);to.frame=dt=>frame(window.filming?dt:0)}
}})}"""
FILM = """async ([seconds,every])=>{
  const a=window.ratikka,{stage}=a,out=[],tick=()=>new Promise(requestAnimationFrame)
  const kept=window.film??={t:0,next:0,since:0,last:'',line:''}
  a.loading=true
  for(let end=kept.t+seconds;kept.t<end;){
    const {operator}=stage.lens,shot=operator?.shot
    if(!shot)return {out,over:true}
    if(shot.moving){await tick();a.show.frame(0);continue}
    const began=performance.now()
    a.show.frame(1/15)
    const work=performance.now()-began
    kept.t+=1/15;kept.since+=1/15
    const now=operator.shot
    if(now.moving)continue
    const name=now.line+' '+now.kind
    if(name!==kept.last||now.age<.1){kept.last=name;kept.next=kept.t+.4;kept.since=now.age}
    if(kept.t>=kept.next){
      kept.next=kept.t+every
      a.show.frame(0)
      const {x,y,z}=stage.camera.position
      out.push({t:+kept.t.toFixed(1),...now,x:+x.toFixed(1),y:+y.toFixed(1),z:+z.toFixed(1),work:+work.toFixed(1),
        clock:+(stage.game.clock/3600%24).toFixed(2),weather:operator.sky.weather,said:a.show.line.className==='on'?a.show.line.textContent:'',
        tiles:stage.city.pending.size+stage.city.loadQueue.length,picture:stage.display.domElement.toDataURL('image/jpeg',.85).split(',')[1]})
    }
    await tick()
  }
  return {out}
}"""


KEPT = """()=>JSON.stringify(Object.keys(localStorage).filter(k=>/journey|tram|trip|shifts|ticket/.test(k)).sort().map(k=>[k,localStorage[k]]))"""


# Whatever goes to the speakers also goes to the recorder.
TAP = """(()=>{const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(to,...rest){
    if(to instanceof AudioDestinationNode){
      const c=this.context
      if(c instanceof AudioContext)connect.call(this,(window.heard??=c.createMediaStreamDestination()).context===c?window.heard:c.createMediaStreamDestination())
    }
    return connect.call(this,to,...rest)
  }})()"""
# The picture with its caption and its fade, as the screen shows them.
PAINT = """
  const {show,stage}=ratikka,from=stage.display.domElement,to=document.createElement('canvas'),pen=to.getContext('2d')
  to.width=1280;to.height=720
  const paint=said=>{
    pen.globalAlpha=1;pen.drawImage(from,0,0,1280,720)
    const dark=Number(document.querySelector('.curtain')?.style.opacity??0)
    if(said>.01){pen.globalAlpha=said;pen.font='600 24px Finlandica';pen.fillStyle='#fcf9eb';pen.shadowColor='#061c23f2';pen.shadowBlur=14;pen.fillText(show.line.textContent,44,680);pen.shadowBlur=0}
    if(dark){pen.globalAlpha=dark;pen.fillStyle='#000';pen.fillRect(0,0,1280,720)}
  }
"""
# One film in two runs. Both take the same steps, so a busy computer cannot show in either.
# The first draws every frame, and waits for it. The second keeps up with the clock and records what is heard.
STEPS = """async ([seconds,rate,picture])=>{"""+PAINT+"""
  const {city,lens}=stage,cuts=[],tick=()=>new Promise(requestAnimationFrame)
  const busy=()=>lens.operator?.shot?.moving||city.pending.size+city.loadQueue.length+city.renderQueue.length>0
  let last='',age=0,said=0,waited=0
  const step=i=>{
    show.frame(1/rate)
    const shot=lens.operator?.shot,name=shot?.line+' '+shot?.kind
    if(name!==last||shot?.age<age)cuts.push([+(i/rate).toFixed(2),name])
    last=name;age=shot?.age??0
    said=Math.max(0,Math.min(1,said+(show.line.className==='on'?1:-1)/rate/.6))
  }
  ratikka.loading=window.filming=true
  if(picture)for(let i=0;i<seconds*rate;i++){
    const before=cuts.length
    step(i)
    for(let n=0;n<(cuts.length>before?6:0)||n<300&&busy();n++){await tick();show.frame(0);waited++}
    paint(said)
    const blob=await new Promise(done=>to.toBlob(done,'image/jpeg',.94)),read=new FileReader()
    await new Promise(done=>{read.onload=done;read.readAsDataURL(blob)})
    await window.keepFilm(read.result.slice(read.result.indexOf('base64,')+7))
    await tick()
  }else{
    let saving=Promise.resolve();const recorder=new MediaRecorder(window.heard.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192e3})
    recorder.ondataavailable=e=>{if(!e.data.size)return;saving=saving.then(async()=>{const read=new FileReader();await new Promise(done=>{read.onload=done;read.readAsDataURL(e.data)});await window.keepFilm(read.result.slice(read.result.indexOf('base64,')+7))})}
    await new Promise(done=>{recorder.onstart=done;recorder.start(1000)})
    const began=performance.now()
    for(let i=0;i<seconds*rate;){
      const now=(performance.now()-began)/1000*rate
      if(i<now&&!lens.operator?.shot?.moving)step(i++)
      waited=Math.max(waited,(now-i)/rate)
      await tick()
    }
    await new Promise(done=>{recorder.onstop=done;recorder.stop()})
    await saving
  }
  return {cuts,waited:+waited.toFixed(2)}
}"""
RECORD = """async seconds=>{"""+PAINT+"""
  const frame=show.frame.bind(show),gaps=[];let last=performance.now()
  show.frame=dt=>{
    frame(dt)
    paint(Number(getComputedStyle(show.line).opacity))
    const now=performance.now();gaps.push(now-last);last=now
  }
  const stream=to.captureStream(30)
  if(window.heard)stream.addTrack(window.heard.stream.getAudioTracks()[0])
  let saving=Promise.resolve(),bytes=0;const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:14e6})
  recorder.ondataavailable=e=>{if(!e.data.size)return;bytes+=e.data.size;saving=saving.then(async()=>{const read=new FileReader();await new Promise(done=>{read.onload=done;read.readAsDataURL(e.data)});await window.keepFilm(read.result.slice(read.result.indexOf('base64,')+7))})}
  recorder.start(1000)
  await new Promise(done=>setTimeout(done,seconds*1000))
  await new Promise(done=>{recorder.onstop=done;recorder.stop()})
  await saving
  gaps.sort((a,b)=>a-b)
  return {frames:gaps.length,'ms between frames':[.5,.95,.99].map(q=>Math.round(gaps[Math.floor(q*gaps.length)])),sound:!!window.heard,bytes}
}"""


# Where the time of slow frames goes, while the ride runs by itself and nothing is recorded.
PACE = """async seconds=>{
  const {show,stage}=ratikka,{game,city}=stage,rows=[],spent={},began=performance.now()
  const time=(of,name,as)=>{const run=of[name];of[name]=function(...a){const t=performance.now();try{return run.apply(this,a)}finally{spent[as]=(spent[as]??0)+performance.now()-t}}}
  time(stage,'frame','picture');time(game,'advance','simulation');time(stage.display,'render','drawing');time(city,'update','city');time(city,'select','tiles')
  const {device}=stage.display.backend??{}
  if(device)for(const name of ['createRenderPipeline','createRenderPipelineAsync','createShaderModule'])time(device,name,'pipelines')
  const frame=show.frame.bind(show);let last=began,before=stage.lens.operator?.shot,clock=game.clock
  show.frame=dt=>{
    for(const k in spent)delete spent[k]
    const from=performance.now(),{programs:shaders,textures}=stage.display.info.memory
    frame(dt)
    const to=performance.now(),shot=stage.lens.operator?.shot
    rows.push({t:+((to-began)/1000).toFixed(2),gap:Math.round(from-last),work:Math.round(to-from),cut:!!shot&&!!before&&(shot.kind!==before.kind||shot.age<before.age),kind:shot?.kind,moving:!!shot?.moving,
      jump:+(game.clock-clock-dt).toFixed(1),shaders:stage.display.info.memory.programs-shaders,textures:stage.display.info.memory.textures-textures,
      waiting:city.pending.size+city.loadQueue.length,...Object.fromEntries(Object.entries(spent).filter(([,v])=>v>=1).map(([k,v])=>[k,Math.round(v)]))})
    before=shot;clock=game.clock;last=from
  }
  await new Promise(done=>setTimeout(done,seconds*1000))
  show.frame=frame
  return rows
}"""


# Runs the ride as fast as it goes, for so long on the wall.
SOAK = """async seconds=>{
  const {stage}=ratikka,tick=()=>new Promise(requestAnimationFrame),end=performance.now()+seconds*1000
  window.soaked??=0;ratikka.loading=true
  while(performance.now()<end&&stage.lens.operator){
    if(!stage.lens.operator.shot.moving){for(let n=0;n<3;n++)ratikka.show.frame(.25);soaked+=.75}else ratikka.show.frame(0)
    await tick()
  }
  const {memory}=stage.display.info
  return {film:Math.round(soaked),line:stage.lens.operator?.shot.line,tiles:stage.city.active.size,shapes:memory.geometries,textures:memory.textures,shaders:memory.programs,nodes:document.querySelectorAll('*').length}
}"""


# Remember where each shape was first drawn, by the names on the way from the scene.
WATCH = """()=>{
  const known=ratikka.stage.display._geometries,update=known.updateForRender,rows=window.shapes=[]
  const given=new WeakSet(),shape=(()=>{let of;ratikka.stage.scene.traverse(o=>{of??=o.geometry});while(of&&!Object.hasOwn(of,'dispose'))of=Object.getPrototypeOf(of);return of})()
  const {dispose}=shape
  shape.dispose=function(){given.add(this);return dispose.call(this)}
  known.updateForRender=function(drawn){
    const {geometry,object}=drawn
    if(!this.has(geometry)){
      const path=[];for(let o=object;o&&o!==ratikka.stage.scene;o=o.parent)path.unshift((o.name||o.type).replace(/[-_ ]?\\d+/g,'#').slice(0,28))
      const again=given.has(geometry)?'AGAIN '+new Error().stack.split('\\n').slice(2,12).map(l=>l.trim().split(' ')[1]).join('<')+' ':''
      const row={ref:new WeakRef(geometry),path:again+path.slice(0,4).join(' > ')+' ('+Object.keys(geometry.attributes)+')',gone:false}
      geometry.addEventListener('dispose',()=>{row.gone=true})
      rows.push(row)
    }
    return update.call(this,drawn)
  }
}"""
# Shapes since then that are still on the graphics card: still in the scene, kept outside it, or dropped so that only the counter knows them.
HOLDERS = """()=>{
  const seen=new Set(),out={scene:{},kept:{},dropped:{}},{display}=ratikka.stage
  ratikka.stage.scene.traverse(o=>o.geometry&&seen.add(o.geometry))
  for(const {ref,path,gone} of shapes){
    if(gone)continue
    const geometry=ref.deref(),card=ratikka.stage.display._geometries
    if(!geometry||!card.has(geometry))continue
    const to=out[seen.has(geometry)?'scene':'kept']
    to[path]=(to[path]??0)+1
  }
  // Only the counter still knows of these.
  out.dropped.all=display.info.memory.geometries-display._geometries._tracked.size
  return out
}"""


def soak(page, seconds):
    """What stays in memory must level off."""
    cdp = page.context.new_cdp_session(page)
    for turn in range(round(seconds/15)):
        row = page.evaluate(SOAK, 15)
        cdp.send('HeapProfiler.collectGarbage')
        row['MB'] = round(cdp.send('Runtime.getHeapUsage')['usedSize']/1e6)
        if turn > 3:
            row.update({where: sum(by.values()) for where, by in page.evaluate(HOLDERS).items()})
        print(json.dumps(row), flush=True)
        if turn == 3:
            page.evaluate(WATCH)
            cdp.send('HeapProfiler.startSampling', {'samplingInterval': 65536})
    for where, by in page.evaluate(HOLDERS).items():
        print('Shapes', where, sum(by.values()), sorted(by.items(), key=lambda x: -x[1])[:12])
    # What was made since the first minute and is still there, by the functions that made it.
    made = {}

    def walk(node, path):
        call = node['callFrame']
        path = [*path, call['functionName'] or f"{call['url'].rsplit('/', 1)[-1]}:{call['lineNumber']+1}"]
        size = node['selfSize']
        if size:
            key = ' < '.join(reversed(path[-6:]))
            made[key] = made.get(key, 0)+size
        for child in node['children']:
            walk(child, path)
    walk(cdp.send('HeapProfiler.stopSampling')['profile']['head'], [])
    print('MB made since the first minute and kept:', round(sum(made.values())/1e6, 1))
    for key, size in sorted(made.items(), key=lambda x: -x[1])[:25]:
        print(f'{size/1e6:6.2f}  {key}')


def pace(page, seconds):
    rows = page.evaluate(PACE, seconds)
    gaps = sorted(r['gap'] for r in rows)
    print('Frames:', len(rows), 'ms between them (half, 95 %, 99 %, longest):', [gaps[int(q*(len(gaps)-1))] for q in (.5, .95, .99, 1)])
    # A long gap belongs to the work of the frame before it.
    for before, after in zip(rows, rows[1:]):
        if after['gap'] > 60 or before['cut']:
            print(after['gap'], 'ms after', json.dumps(before))


# A page with a moving picture and a tone, to try the recorder without a city.
TRIAL = """()=>{
  const from=document.createElement('canvas'),pen=from.getContext('2d'),line=document.createElement('p')
  from.width=1280;from.height=720;line.textContent='Test';document.body.append(line)
  const sound=new AudioContext(),tone=sound.createOscillator(),level=sound.createGain()
  level.gain.value=.2;tone.connect(level).connect(sound.destination);tone.start()
  window.ratikka={stage:{display:{domElement:from},lens:{},city:{pending:new Set(),loadQueue:[],renderQueue:[]}},show:{line,frame(){pen.fillStyle='#246';pen.fillRect(0,0,1280,720);pen.fillStyle='#fc4';pen.fillRect(performance.now()/5%1280,300,120,120)}}}
  const go=()=>{ratikka.show.frame(1/60);requestAnimationFrame(go)}
  go()
  return sound.resume()
}"""


def record(page, path, seconds):
    with path.open('wb', buffering=0) as film:
        # Each second goes to disk at once, so that a job which is cut off keeps its film.
        def keep(part):
            film.write(base64.b64decode(part))
        page.expose_function('keepFilm', keep)
        print('Video:', page.evaluate(RECORD, seconds), flush=True)


def film(page, out, seconds, picture):
    """The picture goes to film.mjpeg and the sound to sound.webm. Their cuts are kept beside them, to compare."""
    with (out/('film.mjpeg' if picture else 'sound.webm')).open('wb', buffering=0) as kept:
        def keep(part):
            kept.write(base64.b64decode(part))
        page.expose_function('keepFilm', keep)
        made = page.evaluate(STEPS, [seconds, RATE, picture])
    (out/('film.json' if picture else 'sound.json')).write_text(json.dumps(made['cuts']))
    print('Picture:' if picture else 'Sound:', made, flush=True)


def picture(page, path):
    page.wait_for_timeout(500)
    page.screenshot(path=path, type='jpeg', quality=85)


def sheet(rows, path, wide):
    pictures = []
    for row in rows:
        im = Image.open(BytesIO(base64.b64decode(row['picture']))).convert('RGB')
        im = im.resize((wide, round(im.height*wide/im.width)))
        pen = ImageDraw.Draw(im)
        label = f"{row['t']} s  {row['line']} {row['kind']} {row['score']:.2f}  {row['clock']:.1f} h {row['weather']}  {row['said']}"
        pen.rectangle((0, 0, wide, 15), fill=(0, 0, 0))
        pen.text((4, 2), label, fill=(255, 220, 90))
        pictures.append(im)
    across = max(1, round(1920/wide))
    high = pictures[0].height
    whole = Image.new('RGB', (across*wide, -(-len(pictures)//across)*high))
    for i, im in enumerate(pictures):
        whole.paste(im, (i % across*wide, i//across*high))
    whole.save(path, quality=88)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--trial', action='store_true', help='Only record five seconds of a test page with a tone')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/screensaver')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--hour', type=float, default=14)
    parser.add_argument('--season', default='summer')
    parser.add_argument('--weather', default='clouds')
    parser.add_argument('--seed', type=int, default=1)
    parser.add_argument('--film', type=float, default=90, help='Seconds of film')
    parser.add_argument('--every', type=float, default=3, help='Seconds of film between pictures')
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--metro', action='store_true', help='Film the Metro only')
    parser.add_argument('--video', type=float, default=0, help='Record so many seconds in real time, with sound, to film.webm')
    parser.add_argument('--near', help='Begin with a vehicle that reaches this stop within a kilometre')
    parser.add_argument('--look', choices=['ride', 'miniature', 'retro'], default='ride')
    parser.add_argument('--soak', type=float, default=0, help='Only run on for so many seconds, as fast as it goes, and tell what stays in memory')
    parser.add_argument('--steps', choices=['picture', 'sound'], help='With --video, film in fixed steps: every frame of the picture, or in another run the sound')
    parser.add_argument('--pace', type=float, default=0, help='Only measure the frames for so many seconds, and explain the slow ones')
    parser.add_argument('--line', help='Film this line only, or one line for the first ride and another for the next, such as 4,12')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.trial:
        with chromium() as browser:
            page = browser.new_page()
            page.add_init_script(TAP)
            page.goto('data:text/html,<body><button>Go</button>')
            page.click('button')
            page.evaluate(TRIAL)
            if args.steps:
                film(page, args.out, 5, args.steps == 'picture')
            else:
                record(page, args.out/'film.webm', 5)
        return
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = browser.new_page(**(dict(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True) if args.phone
                                   else dict(viewport=dict(width=1280, height=720))))
        page.set_default_timeout(120000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else print(m.text[:200]) if m.type == 'warning' else None)
        page.add_init_script(TAP)
        page.goto(url+'/?qa', wait_until='commit')
        page.wait_for_function('window.ratikka?.subway?.cityJourney')
        page.evaluate(SEED, args.seed)
        page.wait_for_function("!ratikka.loading&&ratikka.game.mode==='menu'")
        page.evaluate('s=>{Object.assign(ratikka.settings,s)}',
                      dict(time=2*86400+args.hour*3600, season=args.season, weather=args.weather))
        saved = page.evaluate(KEPT)
        if args.metro:
            page.evaluate('()=>{const {table}=ratikka.stage,at=table.at;table.at=function(...a){return ratikka.show||ratikka.loading?[]:at.apply(this,a)}}')
        if not args.video:
            picture(page, args.out/'menu.jpg')
        page.click('#menu [data-do=more]')
        page.click('#page [data-do=screensaver]')
        picture(page, args.out/'menu-page.jpg')
        if not args.phone and not args.video:
            page.set_viewport_size(dict(width=390, height=844))
            picture(page, args.out/'menu-page-phone.jpg')
            page.click('#page [data-do=close]')
            picture(page, args.out/'menu-phone.jpg')
            page.set_viewport_size(dict(width=1280, height=720))
            page.click('#menu [data-do=more]')
            page.click('#page [data-do=screensaver]')
        if args.line:
            page.evaluate("""([list,near])=>{const lines=list.split(','),{table,routes}=ratikka.stage,at=table.at
              ratikka.keptSubway=ratikka.subway;ratikka.subway=undefined
              table.at=function(...a){const all=at.apply(this,a);if(!new Error().stack.includes('services'))return all
                const there=e=>{const stop=!ratikka.show&&near&&routes[e.key].stops.find(s=>s.name===near);return !near||ratikka.show||!!stop&&stop.s-e.s>60&&stop.s-e.s<1000}
                const some=all.filter(e=>routes[e.key].line===lines[ratikka.show?lines.length-1:0]&&there(e))
                // The ride would look for a busier hour with fewer than four.
                return near&&!ratikka.show?[some,some,some,some].flat():some}}""", [args.line, args.near])
        page.evaluate(DICE, args.seed)
        if args.steps:
            page.evaluate(HOLD)
        page.click(f'[data-do=film-{args.look}]')
        try:
            page.wait_for_function('ratikka.show&&!ratikka.loading', timeout=70000)
        except PlaywrightTimeout:
            print('Stuck:', page.evaluate("()=>JSON.stringify({show:!!ratikka.show,loading:ratikka.loading,shot:ratikka.stage.lens.operator?.shot,metro:ratikka.subway?.cityJourney.train?.run.id,cover:document.body.innerText.slice(0,200)})"))
            print('Errors:', errors[:8])
            picture(page, args.out/'stuck.jpg')
            raise
        page.evaluate('const other=Math.random;Object.defineProperty(Math,"random",{configurable:true,writable:true,value:other})')
        page.evaluate('()=>{ratikka.loading=true;ratikka.subway??=ratikka.keptSubway}')
        if args.soak:
            soak(page, args.soak)
            assert not errors, errors[:5]
            return
        if args.pace:
            page.evaluate('ratikka.loading=false')
            pace(page, args.pace)
            return
        if args.steps:
            film(page, args.out, args.video, args.steps == 'picture')
            assert not errors, errors[:5]
            return
        if args.video:
            page.evaluate('ratikka.loading=false')
            record(page, args.out/'film.webm', args.video)
            assert not errors, errors[:5]
            return
        rows = []
        while not rows or rows[-1]['t'] < args.film-args.every:
            got = page.evaluate(FILM, [min(20, args.film), args.every])
            rows += got['out']
            if got.get('over') or not got['out']:
                break
        page.evaluate('ratikka.loading=false')
        kept = page.evaluate(KEPT) == saved
        page.keyboard.press('a')
        picture(page, args.out/'choice.jpg')
        page.click('#screensaver nav button:nth-last-child(2)' if args.metro else '#screensaver nav button')
        page.wait_for_function('!ratikka.show&&ratikka.playing')
        picture(page, args.out/'driving.jpg')
        mode = page.evaluate('ratikka.game.mode')
    sheet(rows, args.out/'sheet.jpg', 240 if args.phone else 480)
    for row in rows:
        (args.out/f"{row['t']:06.1f}-{row['line']}-{row['kind']}.jpg").write_bytes(base64.b64decode(row.pop('picture')))
        print(json.dumps(row))
    assert kept, 'The film changed what the player had saved'
    assert args.metro or mode == 'drive', mode
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
