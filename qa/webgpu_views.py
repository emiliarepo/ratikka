"""Take the same fixed views from two builds and lay them side by side.

Run .venv/bin/python -m qa.webgpu_views STAGE --before OLD_WEB [--web WEB] [names...].
OLD_WEB is the web/ folder of a build of main and STAGE holds city/ and
release.json. The sheet shows main, this build and their difference, brightened
four times. The game is paused at the same second in both.

The pictures have lamp light, reflections and the other passes of src/render/optics.
--plain turns them off, --quality 3 is Ultra. Every view also reports how many
shaders were built while the picture stood still, which has to be none.

--webgl takes this build with its WebGL 2 fallback. --unported prints the
materials in each view that still hold GLSL. --shader NAME writes the shader that
Three made for the object of that name. Views are those of qa/immersion.py.
"""
import argparse
import base64
import io
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import Error

from qa.immersion import SCENES, fly, ride
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city



def stand(hall, eye, aim, hour=13):
    """Stand in a Metro station, with the eye 1.66 m above the floor."""
    return dict(hall=hall, stand=eye, aim=aim, hour=hour, weather='clear', season='summer')


def metro(camera, seconds, hall='Kamppi', direction=0):
    """Look out of a Metro train this long after it was 8 s from leaving."""
    return dict(hall=hall, camera=camera, seconds=seconds, direction=direction, hour=13, weather='clear', season='summer')


VIEWS = {**SCENES, 'line12-clouds': fly([160, 60, 10], [60, 90, -250], 64, 14, 'clouds'),
         'tapiola-openings': fly([-7780, 60, -560], [-7780, 0, -690], 60, 13),
         'line12-cab': ride('cab', '12-0', 300, 13, speed=0),
         'line12-outside': ride('chase', '12-0', 300, 13, speed=0),
         'line12-dusk': ride('chase', '12-0', 300, 19.1, 'clear', 'autumn', speed=0),
         'line12-night': ride('chase', '12-0', 300, 23, 'clear', 'autumn', speed=0),
         'line12-rain': ride('chase', '12-0', 300, 23, 'rain', 'autumn', speed=0),
         'line12-snow': ride('chase', '12-0', 300, 12, 'snow', 'winter', speed=0),
         'shore-houses': fly([3930, 12, 30], [4010, 14, 110], 60, 13),
         'shore-houses-night': fly([3930, 12, 30], [4010, 14, 110], 60, 23, 'clear', 'autumn'),
         'shore-wall': fly([769, 2.2, -866], [758, .9, -876], 60, 13),
         'shore-site': fly([3935, 9, 690], [3895, 2, 730], 60, 13),
         'shore-pier': fly([3533, 3.6, 68], [3550, 1, 88], 60, 13),
         'shore-pier-night': fly([3533, 3.6, 68], [3550, 1, 88], 60, 23, 'clear', 'autumn'),
         'street-snow': fly([94, 1.7, -210], [140, 0, -255], 60, 12, 'snow', 'winter'),
         'asema-noon': fly([-232, 6, -66], [-248, 15, -100], 62, 13),
         'asema-night': fly([-232, 6, -66], [-248, 15, -100], 62, 23, 'clear', 'autumn'),
         'eliel-noon': fly([-338, 9, -246], [-320, 17, -290], 62, 13),
         'eliel-night': fly([-338, 9, -246], [-320, 17, -290], 62, 23, 'clear', 'autumn'),
         'platforms-noon': fly([-243, 6, -178], [-238, 8, -300], 62, 13),
         'platforms-night': fly([-243, 6, -178], [-238, 8, -300], 62, 23, 'clear', 'autumn'),
         'hakaniemensilta-noon': fly([712, 9, -752], [660, 4, -860], 60, 13),
         'hakaniemensilta-rain': fly([712, 9, -752], [660, 4, -860], 60, 14, 'rain', 'autumn'),
         'hakaniemensilta-snow': fly([712, 9, -752], [660, 4, -860], 60, 12, 'snow', 'winter'),
         'pasila-noon': fly([-655, 48, -3075], [-720, 24, -3150], 64, 13),
         'pasila-night': fly([-655, 48, -3075], [-720, 24, -3150], 64, 23, 'clear', 'autumn'),
         'pasila-rain': fly([-655, 48, -3075], [-720, 24, -3150], 64, 14, 'rain', 'autumn'),
         'pasila-snow': fly([-655, 48, -3075], [-720, 24, -3150], 64, 12, 'snow', 'winter'),
         'pitkasilta-noon': fly([236, 9, -690], [232, 5, -760], 64, 13),
         'pitkasilta-rain': fly([236, 9, -690], [232, 5, -760], 64, 23, 'rain', 'autumn'),
         'merihaansilta-noon': fly([1174, 12, -930], [1090, 3, -985], 64, 13),
         'merihaansilta-night': fly([1174, 12, -930], [1090, 3, -985], 64, 23, 'clear', 'autumn'),
         'tripla-noon': fly([-688, 35, -3120], [-712, 33, -3172], 64, 13),
         'tripla-rain': fly([-688, 35, -3120], [-712, 33, -3172], 64, 22, 'rain', 'autumn'),
         'puistola-noon': fly([5028, 21, -11800], [5011, 20, -11730], 64, 13),
         'puistola-night': fly([5028, 21, -11800], [5011, 20, -11730], 64, 23, 'clear', 'autumn'),
         'airport-noon': fly([1250, 9.3, -16230], [1292, 9.8, -16315], 64, 13),
         'aviapolis-noon': fly([560, 8.5, -14954], [640, 9, -15040], 64, 13),
         'kivisto-noon': fly([-5450, 49.7, -16132], [-5350, 50.5, -16225], 64, 13),
         'kivisto-night': fly([-5450, 49.7, -16132], [-5350, 50.5, -16225], 64, 23, 'clear', 'autumn'),
         'train-cab': ride('cab', 'P-0', 2500, 13, speed=0),
         'train-saloon-noon': ride('saloon', 'P-0', 2500, 13, speed=0),
         'train-saloon-night': ride('saloon', 'I-0', 2500, 23, 'clear', 'autumn', speed=0),
         'train-outside-night': ride('chase', 'I-0', 2500, 23, 'clear', 'autumn', speed=0),
         'ilmala-noon': fly([-1545, 50, -4050], [-1505, 56, -4107], 64, 13),
         'ilmala-night': fly([-1545, 50, -4050], [-1505, 56, -4107], 64, 23, 'clear', 'autumn'),
         'halli-noon': fly([300, 9, -1085], [262, 9, -1126], 64, 13),
         'halli-night': fly([300, 9, -1085], [262, 9, -1126], 64, 23, 'clear', 'autumn'),
         'halli-snow': fly([300, 9, -1085], [262, 9, -1126], 64, 12, 'snow', 'winter'),
         'kamppi-noon': fly([-620, 14, -44], [-682, 15, -2], 64, 13),
         'kamppi-night': fly([-620, 14, -44], [-682, 15, -2], 64, 23, 'clear', 'autumn'),
         'lansi-noon': fly([-1690, 10, 2147], [-1712, 10, 2190], 64, 13),
         'lansi-night': fly([-1690, 10, 2147], [-1712, 10, 2190], 64, 23, 'clear', 'autumn'),
         'lansi-snow': fly([-1690, 10, 2147], [-1712, 10, 2190], 64, 12, 'snow', 'winter'),
         'olympia-noon': fly([682, 11, 1033], [698, 9.5, 1025], 64, 13),
         'olympia-night': fly([682, 11, 1033], [698, 9.5, 1025], 64, 23, 'clear', 'autumn'),
         'olympia-snow': fly([682, 11, 1033], [698, 9.5, 1025], 64, 12, 'snow', 'winter'),
         'redi-noon': fly([1690, 14, -1890], [1740, 20, -1930], 64, 13),
         'redi-night': fly([1690, 14, -1890], [1740, 20, -1930], 64, 23, 'clear', 'autumn'),
         'redi-rain': fly([1690, 14, -1890], [1740, 20, -1930], 64, 14, 'rain', 'autumn'),
         'tuomiokirkko-noon': fly([345, 12, 45], [345, 28, -40], 64, 13),
         'tuomiokirkko-night': fly([345, 12, 45], [345, 28, -40], 64, 23, 'clear', 'autumn'),
         'vanhahalli-noon': fly([410, 7, 375], [380, 7, 405], 64, 13),
         'vanhahalli-night': fly([410, 7, 375], [380, 7, 405], 64, 23, 'clear', 'autumn'),
         'vanhahalli-rain': fly([410, 7, 375], [380, 7, 405], 64, 14, 'rain', 'autumn'),
         'ympyra-noon': fly([225, 12, -1120], [163, 12, -1166], 64, 13),
         'ympyra-night': fly([225, 12, -1120], [163, 12, -1166], 64, 23, 'clear', 'autumn'),
         'ympyra-rain': fly([225, 12, -1120], [163, 12, -1166], 64, 14, 'rain', 'autumn'),
         'yliopisto-noon': fly([90, 14.5, -138], [87, 12.5, -160], 64, 13),
         'yliopisto-night': fly([90, 14.5, -138], [87, 12.5, -160], 64, 23, 'clear', 'autumn'),
         'metro-platform': stand('Kamppi', [-800, -13.34, 97], [-850, -14.6, 137]),
         'metro-west-hall': stand('Kamppi', [-873, 18.16, 146], [-890, 17.4, 162]),
         'metro-east-hall': stand('Kamppi', [-745, 11.96, 90], [-775, 11, 108]),
         'metro-tapiola': stand('Tapiola', [-7900, -22.34, -588], [-7870, -23, -582]),
         'metro-tapiola-lobby': stand('Tapiola', [-7826, -15.54, -586], [-7828, -16, -572]),
         'metro-keilaniemi': stand('Keilaniemi', [-6456, -18.34, -666], [-6480, -19, -625]),
         'metro-keilaniemi-hall': stand('Keilaniemi', [-6455, -0.54, -701], [-6423, -1.4, -725]),
         'metro-koivusaari': stand('Koivusaari', [-5162, -28.34, 685], [-5130, -29, 696]),
         'metro-koivusaari-hall': stand('Koivusaari', [-5012, 1.96, 730], [-5030, 1.6, 735]),
         'metro-ruoholahti': stand('Ruoholahti', [-1732.74, -20.34, 757.95], [-1687.86, -20.6, 754.7]),
         'metro-ruoholahti-hall': stand('Ruoholahti', [-1748, 5.36, 747], [-1766, 4.6, 746]),
         'metro-university': stand('Helsingin yliopisto', [114, -20.34, -254], [104, -20.6, -236]),
         'metro-university-hall': stand('Helsingin yliopisto', [88, 1.26, -178], [89, 0.4, -215]),
         'metro-sornainen': stand('Sörnäinen', [863, 13.36, -1983], [840, 12.6, -2003]),
         'metro-cab': metro('cab', 0),
         'metro-saloon': metro('saloon', 0),
         'metro-tunnel': metro('saloon', 45),
         'metro-outside': metro('exterior', 0),
         'hall-kamppi': dict(hall='Kamppi', hour=13, weather='clear', season='summer'),
         'hall-kulosaari': dict(hall='Kulosaari', hour=22, weather='clear', season='autumn'),
         'hall-urheilupuisto': dict(hall='Urheilupuisto', hour=22, weather='clear', season='autumn'),
         'hall-vuosaari': dict(hall='Vuosaari', hour=22, weather='clear', season='autumn'),
         'metro-night': {**metro('exterior', 0, 'Urheilupuisto'), 'hour': 22},
         'metro-night-open': {**metro('exterior', 0, 'Vuosaari', 1), 'hour': 22}}
START = ['line12-cab', 'line12-outside']

TAKE = """async ([v,quality,lights])=>{
  const a=window.player,s=a.stage
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,quality:Math.min(quality,2),ultra:quality===3,season:v.season,weather:v.weather,resolution:1,shadows:true,optics:lights,reflections:lights,reduced:true})
  s.resize()
  const t=performance.now()
  if(a.subway?.world)a.subway.end()
  if(v.hall){
    const j=a.subway.cityJourney,at=r=>r.stations.findIndex(st=>st.fi===v.hall),line=['M1','M2'].find(l=>at(j.service.forLine(l)[v.direction??0])>=0),index=at(j.service.forLine(line)[v.direction??0])
    j.start({line,mode:v.camera?'ride':'walk',index,direction:v.direction??0,time:v.hour*3600})
    for(let i=0;i<(v.seconds??0)*10;i++)j.advance(.1,{},1)
    if(v.stand){
      const [x,h,z]=v.stand,[u,w,q]=v.aim
      j.person={x,y:h-1.66,z,bearing:Math.atan2(u-x,z-q),pitch:Math.atan2(w-h,Math.hypot(u-x,q-z))}
    }
    await a.subway.preparePosition()
    a.subway.occupy(false)
    if(v.camera)a.subway.world.choose(v.camera)
    // As the game does while its loading cover is up.
    await a.subway.settle()
  }else await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.view||'exterior'})
  const prepared=performance.now()-t
  if(v.eye){
    const [x,h,z]=v.eye,[u,w,q]=v.aim,d=Math.hypot(u-x,q-z)
    await s.city.prepare({x,z,tx:(u-x)/d,tz:(q-z)/d},()=>{},true)
    const y=h<2?s.city.ground.surface(x,z,s.city.ground.height?.(x,z)??3).y+h:h
    s.lens.fly({x,y,z,pitch:Math.atan2(w-y,d),yaw:Math.atan2(x-u,z-q),fov:v.fov})
  }
  const built=()=>(s.display.info.programs?.length??s.display.info.memory.programs)
  let early=0
  for(let i=0;i<40;i++){if(i===20)early=built();v.hall?a.subway.frame(performance.now(),i<20?1/30:0,{}):s.frame(i<20?1/30:0,{});await new Promise(requestAnimationFrame)}
  // Shapes in view may still wait for their shaders.
  for(const t=performance.now();v.hall&&performance.now()<t+(s.hold?.busy?9000:2000);){a.subway.frame(performance.now(),0,{});await new Promise(requestAnimationFrame)}
  if(v.hall)a.subway.frame(performance.now(),0,{})
  else s.frame(0,{})
  const {info}=s.display,pixels=s.display.domElement.toDataURL('image/png').split(',')[1]
  return {pixels,prepared:Math.round(prepared),draws:info.render.drawCalls??info.render.calls,shaders:built(),late:built()-early,
    api:s.display.api??'WebGL main',faults:(s.display.faults??[]).length||(s.gl.getError?.()??0),unported:s.unported?.()??[]}
}"""


SHADER = """async name=>{
  const {scene,camera,display}=player.stage,o=scene.getObjectByName(name)
  if(!o)throw Error('Nothing is named '+name)
  const {vertexShader,fragmentShader}=await display.debug.getShaderAsync(scene,camera,o)
  return {vertex:vertexShader,fragment:fragmentShader}
}"""


def take(stage, web, names, quality=2, query='', size=(1200, 750), full=False, shader=None, lights=True):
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
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.evaluate('player.loading=true')
        for name in names:
            try:
                result = page.evaluate(TAKE, [VIEWS[name], quality, lights])
            except Error as fault:
                print(name, str(fault).split('\n')[0], flush=True)
                continue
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
    parser.add_argument('--quality', type=int, choices=(0, 1, 2, 3), default=2)
    parser.add_argument('--plain', action='store_true', help='Leave out what src/render/optics and reflections add')
    parser.add_argument('--webgl', action='store_true')
    parser.add_argument('--unported', action='store_true')
    parser.add_argument('--shader', metavar='NAME')
    parser.add_argument('--again', action='store_true', help='Take the pictures of main again')
    parser.add_argument('--full', action='store_true', help='Print long shader errors in full')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    kind = f'q{args.quality}{"-plain" if args.plain else ""}'
    kept = {n: args.out / f'{n}-{kind}-main.png' for n in args.names}
    old = [n for n, p in kept.items() if args.again or not p.exists()]
    if old:
        for name, (picture, _) in take(args.stage, args.before, old, args.quality, lights=not args.plain).items():
            picture.save(kept[name])
    new = take(args.stage, args.web, args.names, args.quality, '?webgl' if args.webgl else '', full=args.full, shader=args.shader, lights=not args.plain)
    for name, (picture, result) in new.items():
        if not kept[name].exists():
            continue
        page, mean = sheet(name, Image.open(kept[name]).convert('RGB'), picture)
        path = args.out / f'{name}-{kind}{"-webgl" if args.webgl else ""}.png'
        page.save(path)
        print(f'{path}  mean difference {mean:.2f} of 255')
        if args.unported:
            for row in result['unported']:
                print(f"  {row['objects']:5} objects {row['materials']:4} materials  {row['material']}  on {row['on']}")
