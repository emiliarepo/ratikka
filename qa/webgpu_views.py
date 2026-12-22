"""Take the same fixed views from two builds and lay them side by side.

Run .venv/bin/python -m qa.webgpu_views STAGE --before OLD_WEB [--web WEB] [names...].
OLD_WEB is the web/ folder of a build of main and STAGE holds city/ and
release.json. The sheet shows main, this build and their difference, brightened
four times. The game is paused at the same second in both, and the
WebGL-only passes of main are off, so what differs is the port.

--webgl takes this build with its WebGL 2 fallback. --unported prints the
materials in each view that still hold GLSL. --shader NAME writes the shader that
Three made for the object of that name. Views are those of qa/immersion.py.
"""
import argparse
import base64
import io
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

from qa.immersion import SCENES, fly, ride
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

VIEWS = {**SCENES, 'line12-clouds': fly([160, 60, 10], [60, 90, -250], 64, 14, 'clouds'),
         'line12-cab': ride('cab', '12-0', 300, 13, speed=0),
         'line12-outside': ride('chase', '12-0', 300, 13, speed=0)}
START = ['line12-cab', 'line12-outside']

TAKE = """async ([v,quality])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{quality,ultra:false,season:v.season,weather:v.weather,resolution:1,shadows:true,optics:false,reflections:false,reduced:true})
  s.resize()
  const t=performance.now()
  await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.view||'exterior'})
  const prepared=performance.now()-t
  if(v.eye){
    const [x,h,z]=v.eye,[u,w,q]=v.aim,d=Math.hypot(u-x,q-z)
    await s.city.prepare({x,z,tx:(u-x)/d,tz:(q-z)/d},()=>{},true)
    const y=h<2?s.city.ground.surface(x,z,s.city.ground.height?.(x,z)??3).y+h:h
    s.lens.fly({x,y,z,pitch:Math.atan2(w-y,d),yaw:Math.atan2(x-u,z-q),fov:v.fov})
  }
  for(let i=0;i<20;i++){s.frame(1/30,{});await new Promise(requestAnimationFrame)}
  s.frame(0,{})
  const {info}=s.display,pixels=s.display.domElement.toDataURL('image/png').split(',')[1]
  return {pixels,prepared:Math.round(prepared),draws:info.render.drawCalls??info.render.calls,
    api:s.display.api??'WebGL main',faults:(s.display.faults??[]).length||(s.gl.getError?.()??0),unported:s.unported?.()??[]}
}"""


SHADER = """async name=>{
  const {scene,camera,display}=player.stage,o=scene.getObjectByName(name)
  if(!o)throw Error('Nothing is named '+name)
  const {vertexShader,fragmentShader}=await display.debug.getShaderAsync(scene,camera,o)
  return {vertex:vertexShader,fragment:fragmentShader}
}"""


def take(stage, web, names, quality=2, query='', size=(1200, 750), full=False, shader=None):
    pictures = {}
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': size[0], 'height': size[1]})
        page.set_default_timeout(150000)
        seen = {}

        def note(text):
            seen[text] = seen.get(text, 0) + 1
            if seen[text] == 1:
                print('  page:', text[:1800 if full else 300], flush=True)
        page.on('pageerror', lambda e: note((e.stack or str(e))))
        page.on('console', lambda m: note(m.text.split('\n')[0] if not full else m.text) if m.type in {'error', 'warning'} else None)
        expose_player(page)
        page.goto(url + query, wait_until='commit')
        page.wait_for_function('window.player')
        page.evaluate('player.loading=true')
        for name in names:
            result = page.evaluate(TAKE, [VIEWS[name], quality])
            picture = Image.open(io.BytesIO(base64.b64decode(result.pop('pixels')))).convert('RGB')
            pictures[name] = picture, result
            if shader:
                for stage_name, text in page.evaluate(SHADER, shader).items():
                    path = ROOT / '.local' / 'webgpu' / f'{shader}.{stage_name}.wgsl'
                    path.write_text(text or '')
                    print(' ', path)
            print(name, {k: v for k, v in result.items() if k != 'unported'}, flush=True)
    return pictures


def sheet(name, before, after):
    gap = ImageChops.difference(before, after)
    rows = [('main', before), ('this build', after), ('difference x4', gap.point(lambda v: min(255, v * 4)))]
    page = Image.new('RGB', (sum(p.width for _, p in rows), before.height))
    draw, x = ImageDraw.Draw(page), 0
    for label, picture in rows:
        page.paste(picture, (x, 0))
        draw.text((x + 8, 8), f'{label} · {name}', fill='red')
        x += picture.width
    histogram = gap.convert('L').histogram()
    return page, sum(i * n for i, n in enumerate(histogram)) / sum(histogram)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*', default=START)
    parser.add_argument('--before', type=Path, required=True)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--out', type=Path, default=ROOT / '.local' / 'webgpu')
    parser.add_argument('--quality', type=int, choices=(0, 1, 2), default=2)
    parser.add_argument('--webgl', action='store_true')
    parser.add_argument('--unported', action='store_true')
    parser.add_argument('--shader', metavar='NAME')
    parser.add_argument('--again', action='store_true', help='Take the pictures of main again')
    parser.add_argument('--full', action='store_true', help='Print long shader errors in full')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    kept = {n: args.out / f'{n}-q{args.quality}-main.png' for n in args.names}
    old = [n for n, p in kept.items() if args.again or not p.exists()]
    if old:
        for name, (picture, _) in take(args.stage, args.before, old, args.quality).items():
            picture.save(kept[name])
    new = take(args.stage, args.web, args.names, args.quality, '?webgl' if args.webgl else '', full=args.full, shader=args.shader)
    for name, (picture, result) in new.items():
        page, mean = sheet(name, Image.open(kept[name]).convert('RGB'), picture)
        path = args.out / f'{name}-q{args.quality}{"-webgl" if args.webgl else ""}.png'
        page.save(path)
        print(f'{path}  mean difference {mean:.2f} of 255')
        if args.unported:
            for row in result['unported']:
                print(f"  {row['objects']:5} objects {row['materials']:4} materials  {row['material']}  on {row['on']}")
