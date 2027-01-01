"""Film the view from above: out of the seat, up over the city, and down into another vehicle, in one move.

python3 qa/turn.py browser PY -m qa.above STAGE --out DIR [--sky 19.5,rain,autumn] [--ride 12-0,700] [--fps 30] [--width 1280] [--rained] [--stills] [--sound]
`--trailer` is the cut of 20 seconds: dusk after rain, with sound. The last drops are heard on the pane.
The film is made first and judged afterwards, so that a fault never costs the pictures. A film whose mean light changes by more than a tenth from one picture to the next fails, and so does one that flashes.
`--stills` keeps every tenth picture and makes no film. STAGE needs `houses.rc`, from compiler/far_houses.py.
"""
import argparse
import base64
import json
from pathlib import Path
import subprocess

from qa.flashes import flashes, leaps, light
from qa.immersion import open_game
from qa.ride import HEAR
from qa.regional_selector import ROOT, chromium, pinned_city

START = """async ([key,at,hour,weather,season,level,rained,trailer])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,graphics:level,quality:2,ultra:level===5,season,weather:rained?'rain':weather,resolution:1,shadows:true,optics:true,reflections:true,reduced:false,muted:true})
  s.resize()
  const base=g.table.at(hour*3600).filter(t=>t.key===key).sort((p,q)=>Math.abs(p.s-at)-Math.abs(q.s-at))[0]
  if(!base)throw Error('Nothing runs on '+key)
  await s.prepare({mode:'ride',key,time:hour*3600,rideId:base.run.uid,offset:base.offset,view:'saloon',s:base.s})
  for(let i=0;i<400&&(i<70||s.display.missed||s.city.changingStreets);i++){s.frame(1/60,{});await new Promise(requestAnimationFrame)}
  if(rained){a.settings.weather=weather;for(let i=0;i<40&&(i<20||s.display.missed);i++){s.frame(1/60,{});await new Promise(requestAnimationFrame)}}
  a.loading=false;a.playing=true;a.interrupted=true
  await a.action('bird')
  for(let i=0;i<100&&!s.lens.bird;i++)await new Promise(done=>setTimeout(done,50))
  if(!s.lens.bird?.enter)throw Error('No view from above')
  const paper=document.createElement('canvas'),ink=paper.getContext('2d'),c=s.display.domElement
  paper.width=c.width;paper.height=c.height
  // Every call to the soundscape is kept, and played again into a file afterwards.
  const heard=window.heard=[],plain=(value,depth=0)=>{
    if(value===null||typeof value!=='object')return typeof value==='function'?undefined:value
    if(Array.isArray(value))return depth<4&&value.length<400?value.map(v=>plain(v,depth+1)):undefined
    if(depth&&Object.getPrototypeOf(value)?.isObject3D||value.isObject3D||value.isTexture||depth>3)return
    const out={}
    for(const key in value)if(!/^(sky|car|cabin|road|cars|dynamicLamps)$/.test(key))out[key]=plain(value[key],depth+1)
    return out
  }
  for(const name of ['update','bell','antic','crackle']){
    if(!s.sound[name])continue
    const call=s.sound[name].bind(s.sound)
    s.sound[name]=(...args)=>{const kept=args.map(plain);if(name==='update'){kept[0].muted=false;const t=window.film?.t??0;if(trailer&&t<2.6)Object.assign(kept[0],{weather:'rain',fall:.6*(1-t/2.6)})};heard.push([window.film?.t??0,name,kept]);return call(...args)}
  }
  // Which shapes the picture had to do without.
  const lines=s.display._pipelines,can=lines?.isReady,lacks=new Set()
  if(can)lines.isReady=d=>{const is=can.call(lines,d);if(!is)lacks.add(d.object.name||d.material.name||d.material.type);return is}
  window.film={lacks,paper,ink,t:0,done:0,took:[],since:0}
  return {line:g.route.line,at:g.train.s,vehicles:g.traffic.length,own:g.controlled,wet:+s.ctx.wet.toFixed(2),weather:s.ctx.weather,sun:+(Math.asin(s.sky.u.sunDir.value.y)*180/Math.PI).toFixed(1)}
}"""
# A few pictures at a time. The words are not in the canvas, so they are drawn onto the picture.
STEP = """async ([count,fps,stay,spot,after])=>{
  const s=player.stage,out=[],{paper,ink}=film,log=[]
  for(let i=0;i<count;i++){
    const b=s.lens.bird
    if(b?.phase==='aloft'){
      film.since+=1/fps
      if(film.since>stay*.45){
        // Somebody points at a light near this place of the picture.
        if(!film.chosen){
          const w=innerWidth,h=innerHeight
          film.chosen=b.lights.vehicles.filter(v=>v.entry&&v.entry.speed>4).map(v=>{const at=b.lights.at(b.eye,...[v].map(q=>{const p=b.eye.position.clone().set(q.x,q.y,q.z).project(b.eye);return p})[0].toArray().slice(0,2),w,h,3);return at&&{id:v.id,far:Math.hypot(at.x/w-spot[0],at.y/h-spot[1])}}).filter(Boolean).sort((p,q)=>p.far-q.far)[0]?.id
        }
        const v=b.lights.vehicles.find(v=>v.id===film.chosen)
        if(v){const p=b.eye.position.clone().set(v.x,v.y,v.z).project(b.eye);Object.assign(b.pointer,{x:(p.x+1)/2*innerWidth,y:(1-p.y)/2*innerHeight})}
        if(film.since>stay)b.pick()
      }
    }
    const began=performance.now()
    s.frame(1/fps,{})
    film.took.push(performance.now()-began)
    // Before the next tick: afterwards the canvas can be empty.
    ink.drawImage(s.display.domElement,0,0)
    // The seat fades out on a canvas of its own.
    const veil=b?.veil
    if(veil){ink.globalAlpha=+(veil.style.opacity||1);ink.drawImage(veil,0,0,paper.width,paper.height);ink.globalAlpha=1}
    await new Promise(requestAnimationFrame)
    film.t+=1/fps
    const label=b?.label
    if(label&&!label.hidden){
      const [,x,y]=/translate\\(([-\\d.]+)px, ?([-\\d.]+)px/.exec(label.style.transform),k=paper.width/innerWidth
      ink.font=`600 ${15*k}px system-ui`;ink.fillStyle='#f4eddc';ink.shadowColor='#000';ink.shadowBlur=6*k;ink.fillText(label.textContent,x*k,(y+15)*k);ink.shadowBlur=0
    }
    out.push(paper.toDataURL('image/jpeg',.93).split(',')[1])
    const {x,y,z}=s.camera.position
    log.push({t:+film.t.toFixed(2),phase:s.lens.bird?.phase??'seat',seen:+(s.lens.bird?.seen??0).toFixed(2),at:[x,y,z].map(Math.round),far:!!s.lens.bird?.far.ready,arrived:s.lens.bird?.arrived,waits:!!s.lens.bird?.rest?.wanted,label:label&&!label.hidden?label.textContent:'',calls:s.display.info.render.drawCalls,missed:s.display.missed,lacks:[...film.lacks].slice(0,12),seat:player.game.seat,line:player.game.route.line,ms:Math.round(film.took.at(-1))})
    film.lacks.clear()
    if(!s.lens.bird&&(film.done+=1/fps)>=after)return {out,log,over:true}
  }
  const fault=s.gl.getError()
  if(fault)throw Error('Drawing failed: '+(s.display.faults??[]).join(' ').slice(0,1500))
  return {out,log,over:false}
}"""


def uneven(mean, rows):
    """Where the picture gets a tenth brighter or darker at once on the way from seat to seat. `rows` has the phase of each picture."""
    way = [i for i, row in enumerate(rows) if row['phase'] != 'seat']
    # The first picture in the new seat still belongs to it.
    first, last = way[0], min(way[-1]+1, len(mean)-1)
    return [dict(picture=first+i, change=change, **{k: rows[first+i][k] for k in ('t', 'phase', 'ms')}) for i, change in leaps(mean[first:last+1])]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/above')
    parser.add_argument('--sky', default='19.5,rain,autumn')
    parser.add_argument('--ride', default='12-0,700')
    parser.add_argument('--fps', type=int, default=30)
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--level', type=int, default=5)
    parser.add_argument('--stay', type=float, default=4, help='Seconds up there before somebody points at a light and falls')
    parser.add_argument('--spot', type=float, nargs=2, default=(.55, .6), help='Where in the picture that light is')
    parser.add_argument('--after', type=float, default=3, help='Seconds in the new seat')
    parser.add_argument('--most', type=float, default=45)
    parser.add_argument('--rained', action='store_true', help='It has just rained, so the streets are wet under that sky')
    parser.add_argument('--day', default='2026-10-02', help='The date on the calendar. Birds and passers-by then draw the same lots every time')
    parser.add_argument('--sound', action='store_true', help='The film gets the sound of the game')
    parser.add_argument('--trailer', action='store_true', help='20 seconds at dusk after rain, with sound')
    parser.add_argument('--stills', action='store_true')
    args = parser.parse_args()
    if args.trailer:
        args.rained = args.sound = True
        args.sky, args.stay, args.after = '19.5,clear,autumn', 1.6, 1.2
    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob('f-*.jpg'):
        old.unlink()
    hour, weather, season = args.sky.split(',')
    key, at = args.ride.split(',')
    errors, n, rows = [], 0, []
    with pinned_city(args.stage, args.web, trial=True) as url, chromium() as browser:
        page = open_game(browser, url, errors, args.width, level=args.level, height=round(args.width*9/16), day=args.day)
        print(json.dumps(page.evaluate(START, [key, float(at), float(hour), weather, season, args.level, args.rained, args.trailer])), flush=True)
        try:
            while n < args.most*args.fps:
                found = page.evaluate(STEP, [10, args.fps, args.stay, args.spot, args.after])
                for i, picture in enumerate(found['out']):
                    if not args.stills or (n+i) % 10 == 0:
                        (args.out/f'f-{n+i:05d}.jpg').write_bytes(base64.b64decode(picture))
                n += len(found['out'])
                rows += found['log']
                print(json.dumps(rows[-1]), flush=True)
                if found['over']:
                    break
            if args.sound and not args.stills:
                try:
                    heard = base64.b64decode(page.evaluate(HEAR, n/args.fps))
                    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', '-', str(args.out/'film.wav')], input=heard, check=True)
                except Exception as fault:
                    # A film without sound is better than none.
                    args.sound = False
                    errors.append(f'No sound: {fault}')
        finally:
            (args.out/'log.json').write_text(json.dumps(rows))
            for error in errors[:5]:
                print(error[:1500], flush=True)
    if not args.stills:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(args.fps), '-i', str(args.out/'f-%05d.jpg'), *(['-i', str(args.out/'film.wav'), '-c:a', 'aac', '-b:a', '256k', '-shortest'] if args.sound else []), '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', str(args.out/'film.mp4')], check=True)
    if not args.stills:
        found = flashes(args.out/'film.mp4')
        dark = uneven(light(args.out/'film.mp4')[1].mean((1, 2)), rows)
        (args.out/'light.json').write_text(json.dumps(dict(found, leaps=dark)))
        print(json.dumps(dict(found, leaps=dark)), flush=True)
        if dark or found['over']:
            errors.append('The light of the film jumps')
    # The game asks for the weather outside when it opens. A check needs none, so its answer does not matter.
    errors = [e for e in errors if not e.startswith('Failed to load resource: the server responded with a status of 400')]
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
