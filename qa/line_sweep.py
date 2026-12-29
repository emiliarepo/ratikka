"""Ride tram and train lines and take the same pictures each time, then lay them out on sheets.

Run .venv/bin/python -m qa.line_sweep STAGE --out DIR --lines 1 1T [--seconds 60].
Each direction gets a cab view, a side view from above and a window view every
--step metres, plus the platform at every stop. A stretch already covered by an
earlier direction is left out. A run stops after --seconds and the next one
carries on, so a long line never holds the browser. Add --sheets to lay out what
is there, and --shots NAME... to take single pictures again on another build.
"""
import argparse
import base64
import json
from pathlib import Path
import time

from PIL import Image, ImageDraw, ImageFont

from qa.immersion import graphics_step, open_game
from qa.regional_selector import ROOT, chromium, pinned_city

LINES = '12 11 13 1 1T 2 3 4 5 5T 6 7 8 9 10 15 I P'.split()
SKIES = [(13, 'clear', 'summer'), (10, 'clouds', 'summer'), (16, 'clear', 'summer'), (13, 'rain', 'autumn'),
         (12, 'clear', 'summer'), (12, 'snow', 'winter'), (14, 'clouds', 'summer'), (22.8, 'clear', 'autumn')]

# Routes run beyond their end stops, so keep to the stretch between the first and last.
PLAN = """([lines,step])=>{
  const seen={},shots=[],routes=window.player.stage.routes
  const fresh=(view,p,gap)=>{
    const old=seen[view]??=[]
    if(old.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<gap&&Math.abs(p.y-q.y)<3&&p.tx*q.tx+p.tz*q.tz>.8))return false
    old.push(p)
    return true
  }
  for(const line of lines){
    if(!routes[line+'-0']&&!routes[line+'-1'])throw Error('No line '+line+' in '+Object.keys(routes))
  }
  // The I and P trains go round the airport and have one direction each.
  for(const line of lines)for(const end of [0,1]){
    const key=line+'-'+end,r=routes[key]
    if(!r)continue
    const from=r.stops[0].s,to=r.stops[r.stops.length-1].s
    for(const t of r.stops)if(fresh('stop',r.pose(t.s),12))shots.push({key,view:'stop',s:t.s,name:t.name})
    let i=0
    for(let s=from+step/2;s<to;s+=step,i++)for(const [view,at] of [['cab',s],...(i%2?[['high',s]]:[['window',s]])])
      if(fresh(view,r.pose(at),step*.7))shots.push({key,view,s:at})
  }
  return shots.sort((a,b)=>lines.indexOf(a.key.split('-')[0])-lines.indexOf(b.key.split('-')[0])||a.key.localeCompare(b.key)||a.s-b.s)
}"""

# The window can face away from the cab. Streaming and shader preparation
# for the cab alone can leave a bare foundation or windows without walls.
SETTLE = """async s=>{
  const {city,camera,display}=s,dir=camera.getWorldDirection(camera.position.clone())
  const {x,y,z}=camera.position
  city.hold.end()
  await city.prepare({x,y,z,tx:dir.x,tz:dir.z},()=>{},true)
  const deadline=performance.now()+30000
  let whole=0
  while(whole<2){
    city.process(40,true)
    city.landmarkWork.run(40,1)
    s.frame(0,{})
    await display.drawn()
    const ready=!display.missed&&!city.pending.size&&!city.unready.size&&!city.landmarkWork.jobs.size&&
      [...city.desired.values()].every(row=>city.active.get(row.key)?.level===row.level)
    whole=ready?whole+1:0
    if(city.failed.size||performance.now()>deadline)throw Error('Incomplete street view at '+x+', '+z)
    await new Promise(resolve=>requestAnimationFrame(resolve))
  }
}"""

TAKE = """async ([v,sky,quality])=>{
  const a=window.player,s=a.stage,g=a.game,r=s.routes[v.key],[hour,weather,season]=sky
  a.loading=true;a.playing=false
  Object.assign(a.settings,{quality,ultra:false,season,weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:true})
  s.lens.free=null
  s.resize()
  await s.prepare({mode:'drive',key:v.key,time:hour*3600,s:v.s,view:v.view==='window'?'saloon':v.view==='cab'?'cab':'exterior'})
  const p=r.pose(v.s),ground=s.city.ground
  const look=(eye,aim,fov)=>s.lens.fly({...eye,pitch:Math.atan2(aim.y-eye.y,Math.hypot(aim.x-eye.x,aim.z-eye.z)),yaw:Math.atan2(eye.x-aim.x,eye.z-aim.z),fov})
  if(v.view==='window'){
    const seat=g.interior.seats.findIndex(t=>Math.abs(t.x)>.7&&t.facing===1&&t.x*(Math.round(v.s/7)%2?1:-1)>0)
    if(seat>=0)g.seat=seat
  }else if(v.view==='high'){
    const e=r.pose(v.s-40,18*(Math.round(v.s/7)%2?1:-1)),t=r.pose(v.s+22)
    look({x:e.x,y:Math.max(p.y,e.y)+25,z:e.z},t,60)
  }else if(v.view==='stop'){
    const side=g.train.doorSide||1
    let eye
    for(const d of [2.6,3.2,3.8,2.1,4.6]){
      const q=r.pose(v.s-26,d*side),f=ground.surface(q.x,q.z,p.y)
      if(!f.blocked&&Math.abs(f.y-p.y)<1){eye={x:q.x,y:f.y+1.65,z:q.z};break}
    }
    if(!eye){const q=r.pose(v.s-26,3.2*side);eye={x:q.x,y:q.y+2,z:q.z}}
    const t=r.pose(v.s+14,side*2.2)
    look(eye,{x:t.x,y:t.y+2,z:t.z},68)
  }
  for(let i=0;i<8;i++)s.frame(1/30,{})
  await ("""+SETTLE+""")(s)
  const gl=s.gl
  if(gl.getError())throw Error('Failed scene '+v.key+' '+v.s)
  const c=s.camera.position
  return {x:+p.x.toFixed(1),y:+p.y.toFixed(1),z:+p.z.toFixed(1),eye:[c.x,c.y,c.z].map(n=>+n.toFixed(1)),failed:s.city.failed.size,
    pixels:s.display.domElement.toDataURL('image/jpeg',.88).split(',')[1]}
}"""


def name(shot):
    return f"{shot['key']}_{shot['s']:05.0f}_{shot['view']}"


def sheets(out, shots, columns=4, rows=4, width=480):
    font = ImageFont.truetype('Arial', 14) if Path('/System/Library/Fonts/Supplemental/Arial.ttf').exists() else ImageFont.load_default(15)
    taken = [s for s in shots if (out/f'{name(s)}.jpg').exists()]
    for line in dict.fromkeys(s['key'].split('-')[0] for s in taken):
        for view in ('cab', 'high', 'window', 'stop'):
            group = [s for s in taken if s['key'].split('-')[0] == line and s['view'] == view]
            for page, start in enumerate(range(0, len(group), columns*rows)):
                part = group[start:start+columns*rows]
                height = width*5//8
                sheet = Image.new('RGB', (columns*width, -(-len(part)//columns)*height))
                draw = ImageDraw.Draw(sheet)
                for i, shot in enumerate(part):
                    x, y = i % columns*width, i//columns*height
                    sheet.paste(Image.open(out/f'{name(shot)}.jpg').resize((width, height), Image.LANCZOS), (x, y))
                    text = f"{shot['key']} {shot['s']:.0f} {shot.get('name', '')}"
                    draw.rectangle((x, y, x+8+8*len(text), y+18), fill='black')
                    draw.text((x+3, y+1), text, fill='yellow', font=font)
                path = out/f'sheet-{line}-{view}-{page+1}.jpg'
                sheet.save(path, quality=86)
                print(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/sweep')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--lines', nargs='*', default=LINES)
    parser.add_argument('--shots', nargs='*', default=[], help='Only these picture names, taken again')
    parser.add_argument('--step', type=float, default=140)
    parser.add_argument('--seconds', type=float, default=60)
    parser.add_argument('--quality', type=int, default=2)
    parser.add_argument('--sheets', action='store_true', help='Lay out the pictures without opening a browser')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    plan = args.out/'plan.json'
    if args.sheets:
        return sheets(args.out, [s for s in json.loads(plan.read_text()) if s['key'].split('-')[0] in args.lines])
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960, level=graphics_step(args.quality))
        if not plan.exists():
            plan.write_text(json.dumps(page.evaluate(PLAN, [LINES, args.step])))
        shots = [(i, s) for i, s in enumerate(json.loads(plan.read_text())) if s['key'].split('-')[0] in args.lines]
        shots = [(i, s) for i, s in shots if (name(s) in args.shots if args.shots else not (args.out/f'{name(s)}.jpg').exists())]
        start = time.monotonic()
        for done, (i, shot) in enumerate(shots):
            if time.monotonic()-start > args.seconds:
                print(f'{done} taken, {len(shots)-done} to go')
                break
            data = page.evaluate(TAKE, [shot, SKIES[i % len(SKIES)], args.quality])
            (args.out/f'{name(shot)}.jpg').write_bytes(base64.b64decode(data.pop('pixels')))
            with (args.out/'places.jsonl').open('a') as log:
                log.write(json.dumps({'name': name(shot), **data})+'\n')
        else:
            print(f'{len(shots)} taken, none to go')
    if errors:
        print('Errors:', *dict.fromkeys(errors), sep='\n  ')


if __name__ == '__main__':
    main()
