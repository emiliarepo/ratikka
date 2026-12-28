"""Take the picture that a phone draws, at fixed places along the lines, for several settings or builds.

Run PYTHONPATH=.:qa .venv/bin/python -m qa.phone_views STAGE [--web WEB] [--out DIR] [--look NAME ...] [PLACE ...]

A look is a set of graphics settings, see LOOKS. The page is 440 by 880 points at three
pixels a point, like a recent phone, and every picture is enlarged to the whole screen as
the phone does. Each row says how many pixels were drawn, the draw calls, the shaders and the faults.
"""
import argparse
import base64
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

# Line, stop (or metres from the start), metres past it, eye to the right, then the point looked at.
KOIRA = '12-0', 5405
PLACES = {
    'avenue': dict(at=(*KOIRA, 0), right=-2.7, look=(60, -27)),
    'shed': dict(at=(*KOIRA, 150), right=3.6, look=(60, 36)),
    'blocks': dict(at=(*KOIRA, -150), right=-3.6, look=(70, -36)),
    'red-house': dict(at=(*KOIRA, 300), right=-2.7, look=(60, -27)),
    'centre': dict(at=('4-0', 'Ylioppilas', 60), right=2.5, look=(60, -8)),
    'suburb': dict(at=('15-0', 'Laajalahti', 60), right=3, look=(60, 24)),
    'houses': dict(at=('15-0', 20420, 0), right=-3, look=(45, -34)),
    'gardens': dict(at=('15-0', 10330, 0), right=-3, look=(45, -34)),
    'yards': dict(at=('15-0', 10480, 0), right=-3, look=(45, -20)),
    'clouds': dict(at=(*KOIRA, 300), right=-2.7, look=(60, -27), weather='clouds'),
    'autumn': dict(at=(*KOIRA, -150), right=-3.6, look=(70, -36), season='autumn'),
    'night': dict(at=('4-0', 'Ylioppilas', 60), right=2.5, look=(60, -8), hour=22.5, season='autumn'),
    'lamps': dict(at=(*KOIRA, 0), right=-2.7, look=(60, -27), hour=22.5, season='autumn'),
    'snow': dict(at=(*KOIRA, -150), right=-3.6, look=(70, -36), hour=12, season='winter', weather='snow'),
}
LIGHT = dict(quality=0, ultra=False, resolution=.91, shadows=False, reflections=False, optics=True)
LOOKS = {
    'start': {},
    'old': LIGHT,
    'new': LIGHT | dict(shadows=True),
    'balanced': LIGHT | dict(quality=1, shadows=True),
    'high': LIGHT | dict(quality=2, shadows=True, reflections=True),
}

SHOOT = """async ([place,look,pixels])=>{
  const a=window.player,s=a.stage,[key,stop,past]=place.at,routes=a.stage.game.routes,route=routes[key]
  const found=typeof stop==='number'?{s:stop}:route.stops.find(x=>x.name.includes(stop))
  if(!found)throw Error('No stop '+stop+' on '+key+': '+route.stops.map(x=>x.name).join(', '))
  window.phoneLook??=[{...a.settings}][0]
  if(!s.phoneRatio){
    const set=s.display.setPixelRatio.bind(s.display)
    s.phoneRatio={times:1};s.display.setPixelRatio=r=>set(Math.min(devicePixelRatio,r*s.phoneRatio.times))
  }
  s.phoneRatio.times=pixels
  Object.assign(a,{interrupted:true,loading:true,playing:false})
  Object.assign(a.settings,window.phoneLook,look,{live:false,reduced:true,season:place.season??'summer',weather:place.weather??'clear'})
  s.resize();a.tickets.reset();s.lens.free=null
  const at=found.s+past,[along,aside]=place.look
  await s.prepare({mode:'drive',key,time:(place.hour??13)*3600,s:at,view:'exterior'})
  const p=route.pose(at),x=p.x-p.tz*place.right,z=p.z+p.tx*place.right,ax=p.x+p.tx*along-p.tz*aside,az=p.z+p.tz*along+p.tx*aside,d=Math.hypot(ax-x,az-z)
  await s.city.prepare({x,z,tx:(ax-x)/d,tz:(az-z)/d},()=>{},true)
  s.lens.fly({x,y:p.y+5,z,pitch:0,yaw:Math.atan2(x-ax,z-az),fov:62})
  // The eye has jumped here, and a phone leaves out what is new until its shader is there.
  const from=performance.now()
  for(let i=0;i<50||s.hold.busy||s.display.missed;i++){
    if(performance.now()-from>30000)throw Error('Something is still left out of the picture')
    s.frame(1/60,{})
    await new Promise(requestAnimationFrame)
  }
  s.frame(0,{})
  const {domElement:canvas,info}=s.display
  return {picture:canvas.toDataURL('image/png').split(',')[1],api:s.display.api,size:[canvas.width,canvas.height],draws:info.render.drawCalls,
    triangles:info.render.triangles,shaders:info.memory.programs,faults:s.display.faults?.length??0}
}"""


def take(stage, web, places, looks, count=''):
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_context(viewport=dict(width=440, height=880), device_scale_factor=3, is_mobile=True, has_touch=True).new_page()
        page.set_default_timeout(200000)
        page.on('pageerror', lambda e: print('page:', str(e)[:300], flush=True))
        page.on('console', lambda m: m.type == 'error' and print('page:', m.text[:300], flush=True))
        page.add_init_script('(()=>{let s=42;Math.random=()=>(s=s*16807%2147483647)/2147483647})()')
        if count:
            page.add_init_script(f'({count})()')
        expose_player(page)
        page.goto(url + '/?stage', wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        for look in looks:
            name, _, pixels = look.partition('@')
            for place in places:
                row = page.evaluate(SHOOT, [PLACES[place], LOOKS[name], float(pixels or 1)])
                picture = Image.open(io.BytesIO(base64.b64decode(row.pop('picture')))).convert('RGB')
                print(look, place, json.dumps(row), flush=True)
                yield look, place, picture


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('places', nargs='*', default=list(PLACES))
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--out', type=Path, default=ROOT / '.local' / 'phone')
    parser.add_argument('--look', nargs='+', default=['start'], help='Names from LOOKS, with @1.5 for that many more pixels each way')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for look, place, picture in take(args.stage, args.web.resolve(), args.places or list(PLACES), args.look):
        picture = picture.resize((1320, 2640), Image.Resampling.BILINEAR)
        ImageDraw.Draw(picture).text((12, 12), f'{look} {place}', fill='red', font_size=40)
        picture.save(args.out / f'{place}-{look}.jpg', quality=90)


if __name__ == '__main__':
    main()
