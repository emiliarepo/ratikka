"""Look around inside the trams and trains as a passenger does.

python3 qa/turn.py browser .venv/bin/python -m qa.saloons STAGE --out DIR [--web OLD] [names...]
Name a view as VEHICLE-PLACE@hour[,weather[,season]], such as x54-window@21.5,rain,autumn. The vehicles and
places are listed below. `cab` looks from the middle door of a tram towards its cab, `length` the other way along the car,
`bench` across the seats behind that door, and `map` up at the panel above it, `rider` from a seat along the car, and `floor` down beside the door. An older build gives matching pictures, and qa/pair_sheet.py joins the two folders.
"""
import argparse
import base64
import json
from pathlib import Path

from qa.immersion import open_game
from qa.regional_selector import ROOT, chromium, pinned_city


def car(key, at, stock=None, number=638, seat=26, across=27, end=1, stand=0):
    """`seat` is at the window, and `across` looks over the rows of seats."""
    return dict(key=key, at=at, stock=stock, number=number, seat=seat, across=across, end=end, stand=stand)


CARS = {
    'x54': car('12-0', 700, seat=35, across=20),
    'x34': car('3-0', 700, 'x34', 441, 35, 32),
    'valmet': car('3-0', 700, 'valmet', 109, 14, 16),
    'sparakoff': car('3-0', 700, 'sparakoff', 175, 11, 5),
    'sm5': car('I-0', 9000, 'sm5', 1, 29, 21),
    'sm7': car('R-0', 9000, 'sm7', 1, 23, 20),
    'sm4': car('D-0', 9000, 'sm4', 1, 24, 21),
    'sm2': car('D-0', 9000, 'sm2', 1, 24, 21),
    'M300': dict(metro='M300'), 'M200': dict(metro='M200'), 'M100': dict(metro='M100'),
}
# How far the head turns from the usual view, or for `glass` from straight out of the window, and tips.
PLACES = {'window': (0, 0), 'glass': (.2, 0), 'seats': (0, -.1), 'aisle': (0, -.12), 'wall': (.9, -.3), 'roof': (.25, .45)}
# Where an eye stands in the first body of a tram: metres from its nose, from the middle and above the rail, the turn from the way ahead, the tip and the field of view.
STANDS = {'cab': (8.35, 0, 1.72, 0, -.07, 62), 'length': (2.35, 0, 1.72, 3.1416, -.09, 62), 'bench': (6.3, -.35, 1.5, -1.15, -.16, 62), 'map': (7.4, -.55, 1.6, -1.5, .32, 62), 'rider': (6.1, -.5, 1.5, 3.49, -.05, 66), 'floor': (7.15, .1, 1.5, -.5, -.95, 62)}
# Other cars have their doors, seats and floors in other places.
OWN_STANDS = {'x34': {'cab': (8.5, 0, 1.95, 0, -.07, 62), 'length': (4.1, 0, 1.95, 3.1416, -.1, 62), 'rider': (4.1, -.35, 1.9, 3.4, -.09, 66), 'floor': (6.6, 0, 1.6, -.5, -.95, 62)},
    # From the last seats, high above the rails, over the whole tram to its cab.
    'valmet': {'length': (24.3, .2, 2.5, 0, -.13, 62), 'cab': (9.3, .2, 2.5, 0, -.12, 62), 'rider': (22.4, .22, 2.25, .3, -.12, 66), 'floor': (6.2, .2, 2.3, -.35, -.95, 62)}}

TAKE = """async ([v,quality])=>{
  const a=player,s=a.stage,g=a.game,b=a.subway
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,time:v.hour*3600,graphics:quality,season:v.season,weather:v.weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:true,inspectors:false})
  s.resize()
  const [yaw,pitch]=v.turn,pause=()=>new Promise(requestAnimationFrame)
  let draw,seen={}
  if(v.metro){
    a.loading=false
    const j=b.cityJourney
    b.launch({mode:'ride',direction:0,index:3,time:v.hour*3600,line:'M1'})
    while(a.loading||!j.train)await new Promise(done=>setTimeout(done,20))
    a.frame=()=>{};a.loading=true
    const index=j.route.stations.findIndex(o=>o.fi===v.station)
    let time=v.hour*3600
    while(j.route.next(index,time,undefined,'M1').run.stock!==v.metro&&time<v.hour*3600+7200)time+=60
    j.start({mode:'ride',direction:0,index,time,line:'M1'})
    for(let i=0;i<v.ride*4;i++)b.frame(performance.now(),.25,{})
    const z=j.train?-j.saloon.nearestDoor({z:0}):0
    Object.assign(j.rider,v.place==='window'?{x:-.26,z:z+3.1,bearing:-.95,pitch:-.12}:v.place==='glass'?{x:-.8,z:z+3.4,bearing:-1.45,pitch:-.05}:
      v.place==='seats'?{x:.26,z:z+3.6,bearing:-.62,pitch:-.36}:{x:0,z:z+3.4,bearing:-yaw,pitch})
    draw=()=>b.frame(performance.now(),0,{})
    seen={stock:j.stockFor(j.train),s:j.train.s}
  }else{
    // Or the last view would hold the eye, and with it the streets, at its own place.
    s.lens.operator=undefined
    await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.stands?'aisle':'saloon',stock:v.stock??undefined,number:v.number})
    g.seat=v.place==='seats'?v.across:v.seat
    if(g.seat>=g.interior.seats.length)throw Error('No such seat')
    g.train.speed=8
    if(v.fixed){
      const [z,x,y,turned,tip,fov]=v.fixed,{group,length}=s.fleet.player.sections[0]
      s.lens.operator={place(lens){
        group.updateWorldMatrix(true,false)
        group.localToWorld(lens.eye.position.set(x,y,z-length/2))
        lens.eye.rotation.set(tip,turned,0,'YXZ')
        lens.eye.quaternion.premultiply(group.quaternion)
        lens.frame(fov)
        return true
      }}
    }
    const seat=g.interior.seats[g.seat]
    s.lens.yaw=v.place==='glass'?0:v.place==='seats'?Math.sign(seat.x)*seat.facing:yaw
    s.lens.pitch=pitch
    draw=()=>s.frame(1e-3,{})
    for(let i=0;i<30;i++)s.frame(1/30,{})
    if(v.place==='glass'){
      const eye=s.camera.position,heading=(x,z)=>Math.atan2(-x,-z),from=eye.clone(),look=eye.clone()
      g.train.s+=1
      draw()
      const ahead=heading(eye.x-from.x,eye.z-from.z)
      s.camera.getWorldDirection(look)
      s.lens.yaw=ahead-Math.sign(seat.x)*(Math.PI/2-yaw)-heading(look.x,look.z)
    }
    g.train.s=v.at
    seen={stock:g.stock}
  }
  for(let i=0;i<300&&(i<6||s.city.changingStreets);i++){draw();await pause()}
  draw()
  if(s.gl.getError()||s.city.failed.size)throw Error('Failed scene')
  const {render:drawn}=s.display.info
  return {...seen,calls:drawn.drawCalls,triangles:drawn.triangles,pixels:s.display.domElement.toDataURL('image/png').split(',')[1]}
}"""


def view(text):
    look, _, sky = text.partition('@')
    vehicle, _, place = look.partition('-')
    if vehicle not in CARS or place not in PLACES | STANDS:
        raise argparse.ArgumentTypeError(f'Expected one of {", ".join(CARS)} and one of {", ".join(PLACES | STANDS)}')
    hour, *rest = sky.split(',') if sky else ['13']
    more = dict(weather='clear', season='autumn') | dict(zip(('weather', 'season'), rest))
    return text.replace('@', '-').replace(',', '-'), CARS[vehicle] | more | dict(
        hour=float(hour), place=place, turn=PLACES.get(place, (0, 0)), fixed=OWN_STANDS.get(vehicle, {}).get(place) or STANDS.get(place), stands=place not in ('window', 'glass', 'seats'), station='Kulosaari', ride=34)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('views', nargs='+', type=view)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/saloons/after')
    parser.add_argument('--level', type=int, default=5, help='Graphics step, counted from one')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--height', type=int, help='Otherwise five eighths of the width')
    parser.add_argument('--day', help='Hold the calendar and the lots, as qa.immersion does')
    parser.add_argument('--phone', action='store_true', help='Portrait touch page')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, args.width, phone=args.phone, level=args.level-1, height=args.height, day=args.day)
        for name, look in args.views:
            data = page.evaluate(TAKE, [look, args.level-1])
            (args.out/f'{name}.png').write_bytes(base64.b64decode(data.pop('pixels')))
            print(name, json.dumps(data), flush=True)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
