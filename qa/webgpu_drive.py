"""Drive a line both ways on the new renderer, then lose the graphics card.

Run .venv/bin/python -m qa.webgpu_drive STAGE [--webgl] [--phone] [--line 12] [--points 12] [--out DIR].
Each direction is driven in stretches of three seconds spread over the line, at
15 and 60 steps a second, by day and at night, in the cab and outside. The Metro
(--line M1) is ridden from every station. No stretch may bring up a fault, a
failed tile or a console error. At the end the graphics process is crashed for
real. The game must resume at the same place until it runs out of lighter graphics,
then ask before reloading again.
"""
import argparse
from base64 import b64decode
from collections import Counter
from pathlib import Path

from qa.regional_rooms import expose_player, open_stage
from qa.regional_selector import ROOT, chromium, pinned_city

DRIVE = """async ([key,at,view,hz,hour])=>{
  const a=window.player,s=a.stage,g=a.game,wait=()=>new Promise(requestAnimationFrame)
  a.loading=true;a.playing=false
  await s.prepare({mode:'drive',key,time:hour*3600,s:at*s.routes[key].length,view})
  let worst=0
  for(let i=0;i<hz*3;i++){
    if(i%4===0)await wait()
    Object.assign(g.train,{speed:12,holding:false})
    const t=performance.now()
    s.frame(1/hz,{})
    if(i)worst=Math.max(worst,performance.now()-t)
  }
  const small=document.createElement('canvas')
  Object.assign(small,{width:480,height:300})
  small.getContext('2d').drawImage(s.display.domElement,0,0,480,300)
  await wait()
  return {s:g.train.s,worst,faults:s.display.faults.splice(0),error:s.gl.getError(),failed:[...s.city.failed].map(String),
    picture:small.toDataURL('image/jpeg',.85).split(',')[1]}
}"""

# From each station towards the next: doors, a tunnel or open track, and the train at speed.
METRO = """async ([line,direction,index,view,hz,hour])=>{
  const a=window.player,s=a.stage,wait=()=>new Promise(requestAnimationFrame)
  a.loading=true;a.playing=false
  if(a.subway.world)a.subway.end()
  const j=a.subway.cityJourney,{stations}=j.service.forLine(line)[direction]
  if(index>=stations.length-1)return null
  j.start({line,mode:'ride',index,direction,time:hour*3600})
  await a.subway.preparePosition()
  a.subway.occupy(false)
  a.subway.world.choose(view)
  await a.subway.settle()
  let worst=0
  for(const seconds of [0,45]){
    for(let i=0;i<seconds*10;i++)j.advance(.1,{},1)
    // The game shows its cover when the next station is not ready after such a jump.
    await a.subway.settle()
    for(let i=0;i<hz*2;i++){
      if(i%4===0)await wait()
      const t=performance.now()
      a.subway.frame(t,1/hz,{})
      if(i)worst=Math.max(worst,performance.now()-t)
    }
  }
  const small=document.createElement('canvas')
  Object.assign(small,{width:480,height:300})
  small.getContext('2d').drawImage(s.display.domElement,0,0,480,300)
  await wait()
  return {s:index,at:stations[index].fi,worst,faults:s.display.faults.splice(0),error:s.gl.getError(),failed:[...s.city.failed].map(String),
    picture:small.toDataURL('image/jpeg',.85).split(',')[1]}
}"""

RIDE = """async()=>{
  const a=window.player
  a.loading=false
  await a.start({mode:'drive',key:'12-0',index:6,time:13*3600})
  if(!a.playing)throw Error('No journey')
  a.save()
  return a.game.train.s
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--webgl', action='store_true')
    parser.add_argument('--phone', action='store_true', help='A small screen under a finger, with the pictures and shaders of a phone')
    parser.add_argument('--line', default='12')
    parser.add_argument('--points', type=int, default=12)
    parser.add_argument('--out', type=Path, default=ROOT / '.local/webgpu-drive')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    said, bad = Counter(), []
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        page = browser.new_page(**(dict(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True) if args.phone else
                                   dict(viewport=dict(width=960, height=600))))
        page.set_default_timeout(120000)
        page.on('console', lambda m: m.type in ('error', 'warning') and said.update([m.text[:220]]))
        crashing = False

        def page_error(error):
            # Chromium rejects unfinished shader queries when we kill its graphics process.
            if crashing and str(error) == 'Instance dropped error in getCompilationInfo':
                return
            bad.append(str(error))

        page.on('pageerror', page_error)
        expose_player(page)
        open_stage(page, url + ('?webgl' if args.webgl else ''))
        metro = args.line.startswith('M')
        for direction in (0, 1):
            key = f'{args.line}-{direction}'
            for i in range(40 if metro else args.points):
                view, hz, hour = ('cab', 'exterior' if metro else 'chase')[i % 2], (60, 15)[i // 2 % 2], (13, 23)[i // 4 % 2]
                row = page.evaluate(METRO, [args.line, direction, i, view, hz, hour]) if metro else \
                    page.evaluate(DRIVE, [key, (i + .5) / args.points, view, hz, hour])
                if not row:
                    break
                (args.out / f'{key}-{i:02}{"-webgl" if args.webgl else ""}{"-phone" if args.phone else ""}.jpg').write_bytes(b64decode(row.pop('picture')))
                print(key, view, f"{hz} Hz, {hour}:00, {row.get('at', f"{row['s']:.0f} m")}, slowest frame {row['worst']:.0f} ms", flush=True)
                if row['faults'] or row['error'] or row['failed']:
                    bad.append(f"{key} {row['s']:.0f} m: {row['error']} {row['failed'][:2]} {row['faults'][:1]}"[:700])
        at = page.evaluate(RIDE)
        api = page.evaluate('player.stage.display.api')
        # Phones step down twice. A desktop resumes once. Both can then fall back to WebGL.
        recoveries = [api] * (2 if args.phone else 1)
        if api == 'WebGPU':
            recoveries.append('WebGL 2')
        for i, expected in enumerate(recoveries):
            page.evaluate('window.crashed=true')
            if i == 0:
                crashing = True
                browser.new_browser_cdp_session().send('Browser.crashGpuProcess')
            else:
                # Repeated process crashes can disable the browser's GPU. Lose only this page's device.
                page.evaluate('''() => {
                  const d = player.stage.display
                  if (d.backend.gl) d.backend.gl.getExtension('WEBGL_lose_context').loseContext()
                  else d.onDeviceLost({api:d.api,reason:'unknown',message:'test device loss'})
                }''')
            page.wait_for_function('!window.crashed&&window.player?.playing&&!player.loading')
            crashing = False
            key, back, renderer = page.evaluate('[player.game.key,player.game.train.s,player.stage.display.api]')
            print(f'lost card: resumed on {renderer} at {key} {back:.0f} m, before {at:.0f} m', flush=True)
            assert renderer == expected, (renderer, expected)
            if key != '12-0' or abs(back - at) > 60:
                bad.append('the journey did not go on where it was')
            at = back
        page.evaluate("player.stage.display.backend.gl.getExtension('WEBGL_lose_context').loseContext()")
        page.locator('#retry').wait_for(state='visible', timeout=20000)
        print('lost again within a minute:', page.evaluate("document.querySelector('#recovery').innerText").replace('\n', ' | '))
    for text, count in said.most_common(12):
        print(f'{count:4} x {text}')
    if bad:
        raise SystemExit('\n'.join(bad))


if __name__ == '__main__':
    main()
