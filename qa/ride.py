"""Film a ride with its sound: python3 qa/turn.py browser .venv/bin/python -m qa.ride STAGE --out DIR [names...]

The game runs at a fixed step, whatever the computer manages, and takes the same input as a player.
Every call to the soundscape is kept and played again into a file afterwards, so the sound fits the picture to the frame.
Add --web OLD for the same ride in an older build, and --list for the rides. --seconds cuts them short.
`--sound-only` skips the pictures of a ride whose sound alone changed.
"""
import argparse
import base64
import json
from pathlib import Path
import subprocess
from time import monotonic

from qa.immersion import open_game
from qa.regional_selector import ROOT, chromium, pinned_city


def drive(key, at, hour, weather='clear', season='summer', view='cab', seconds=24, **more):
    return dict(mode='drive', key=key, at=at, hour=hour, weather=weather, season=season, view=view, seconds=seconds) | more


def walk(eye, aim, hour, weather='clear', season='summer', seconds=16, **more):
    return dict(mode='walk', key='12-0', at=245, eye=eye, aim=aim, hour=hour, weather=weather, season=season, seconds=seconds) | more


RIDES = {
    # Start at a stop, follow the line, brake for the next one and open the doors.
    'drive-noon': drive('12-0', 120, 13),
    'drive-gold': drive('12-1', 1400, 20.2),
    'drive-rain-night': drive('12-0', 234, 22.8, 'rain', 'autumn'),
    'drive-snow': drive('12-1', 1400, 12, 'snow', 'winter'),
    'saloon-rain': drive('12-0', 700, 21.5, 'rain', 'autumn', 'saloon'),
    'chase-dusk': drive('12-0', 234, 19.1, 'clear', 'autumn', 'chase'),
    'chase-rain': drive('12-0', 120, 13, 'rain', 'autumn', 'chase'),
    'chase-snow': drive('12-0', 120, 13, 'snow', 'winter', 'chase'),
    'front-frost': drive('12-0', 120, 17, 'clear', 'winter', 'front'),
    'walk-noon': walk([94, -210], [202, -315], 13),
    'walk-rain-night': walk([94, -210], [202, -315], 22.8, 'rain', 'autumn'),
    'walk-snow': walk([94, -210], [202, -315], 12.3, 'snow', 'winter'),
    'run-noon': walk([94, -210], [202, -315], 13, run=True),
    # The time-lapse from dusk to dawn, out of the window and back into the seat.
    'night-saloon': drive('12-0', 245, 12.3, 'clear', 'winter', 'saloon', 24, night=True),
    'night-cab': drive('12-0', 1500, 12.3, 'clear', 'winter', 'cab', 24, night=True),
    'night-walk': walk([94, -210], [202, -315], 13, seconds=24, night=True),
}

START = """async ([v,quality])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,graphics:v.graphics??quality,season:v.season,weather:v.weather,resolution:1,reduced:false,muted:false,volume:1,effects:1,captions:false,inspectors:false})
  s.resize()
  if(v.mode==='walk'){
    const [x,z]=v.eye,[u,w]=v.aim
    await s.prepare({mode:'walk',key:v.key,time:v.hour*3600,point:{x,z,y:s.city.ground.height?.(x,z)??6}})
    g.walker.bearing=Math.atan2(u-x,z-w);g.walker.pitch=0;g.view='walk'
  }else await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.view})
  const heard=window.heard=[],track=window.track=[]
  // The frame carries the whole state of the stage. Keep numbers, words and small plain objects.
  const plain=(value,depth=0)=>{
    if(value===null||typeof value!=='object')return typeof value==='function'?undefined:value
    if(Array.isArray(value))return depth<4&&value.length<400?value.map(v=>plain(v,depth+1)):undefined
    if(depth&&Object.getPrototypeOf(value)?.isObject3D||value.isObject3D||value.isTexture||depth>3)return
    const out={}
    for(const key in value)if(!/^(sky|car|cabin|road|cars|dynamicLamps)$/.test(key))out[key]=plain(value[key],depth+1)
    return out
  }
  let clock=0
  const sound=s.sound
  for(const name of ['update','bell','antic']){
    const call=sound[name].bind(sound)
    sound[name]=(...args)=>{heard.push([clock,name,args.map(plain)]);return call(...args)}
  }
  // A calm driver: up to the limit, off the power early, one even brake to the mark, doors open for a while, and on.
  let served=-1,dwell=0
  const input=t=>{
    if(v.night)return {}
    if(v.mode==='walk')return {forward:t>.6&&t<v.seconds-1.2?1:0,run:!!v.run}
    const train=g.train,stops=g.route.stops,speed=train.speed,grip=train.sand>0?1:train.adhesion
    const here=stops.findIndex(stop=>Math.abs(stop.s-train.s)<1.5)
    if(speed<.02&&here>=0&&here!==served&&t>1){
      if(!train.open){train.toggleDoors();dwell=t+(v.dwell??9)}
      else if(t>dwell){train.toggleDoors();served=here}
      return {brake:1}
    }
    if(train.open||train.doors>0||train.interlock>0)return {brake:.4}
    const next=stops.find((stop,i)=>i!==served&&stop.s>train.s-.5)
    // The brake builds up over a moment, so look at where the tram will be by then.
    const needed=(room,end)=>{
      const lead=speed*Math.max(0,.8*grip+Math.min(0,train.acceleration))/1.11*.4
      return (speed**2-end**2)/(2*Math.max(.12,room-lead))
    }
    const room=(next?.s??1e9)-train.s
    if(room<.35)return {brake:1}
    let slow=needed(room-.1,0)
    for(let d=8;d<120;d+=8)slow=Math.max(slow,needed(d,g.route.limitAt(train.s+d)))
    // A hill takes from the brake or adds to it.
    const hill=9.81*g.route.pose(train.s).grade,best=1.35*grip+hill
    if(slow>(train.brake>0?.3:.67*best))return {brake:Math.max(.05,Math.min(1,(slow-hill)/(1.35*grip)))}
    const limit=Math.min(g.route.limitAt(train.s),room<25?.6+room*.12:1e9)
    if(speed>limit)return room<25?{}:{brake:.15}
    // The pull fades as slowly as it grows, so let go of the power in time.
    const later=speed+Math.max(0,train.acceleration)**2/2.22
    return {power:Math.max(0,Math.min(.8,.3+t*.2,(limit-later)*.9))}
  }
  window.rideStep=(i,hz,picture)=>{
    clock=i/hz
    if(v.bell!==undefined&&i===Math.round(v.bell*hz))sound.bell()
    s.frame(1/hz,input(clock))
    if(window.rideOver?.())return false
    if(i%hz===0&&!g.walking)track.push([Math.round(g.train.s),Math.round(g.train.speed*3.6),+g.train.doors.toFixed(1)])
    if(picture)return (window.rideFilm?.()??s.display.domElement).toDataURL('image/jpeg',.93).split(',')[1]
  }
  for(let i=0;i<20;i++)s.frame(1/60,{})
  heard.length=0
  if(v.night){
    const {Night}=await import('/scene/hours/index.js'),night=new Night(a),from=s.camera.matrixWorld.toArray()
    // The night makes its own sound a moment later. This one stays in its place and writes the calls down.
    const kept={frame:frame=>heard.push([clock,'night',[plain(frame)]]),stream(){},leave(){}}
    Object.defineProperty(night,'sound',{get:()=>kept,set(){}})
    // The clock is part of the film, but not of the canvas.
    const film=document.createElement('canvas'),pen=film.getContext('2d',{alpha:false}),{dial}=night
    window.rideFilm=()=>{
      const {domElement:from}=s.display,{width,height}=from
      if(film.width!==width||film.height!==height)Object.assign(film,{width,height})
      pen.drawImage(from,0,0)
      dial.paint(pen,width,height,s.lens.bird===night?night.dialled:0)
      return film
    }
    // The seconds of this ride between which the game would keep the film, and an end soon after the camera is home.
    const span=window.rideKept=[]
    window.rideOver=()=>{
      if(night.t>=.25)span[0]??=clock
      if(night.homeward)span[1]??=clock
      if(s.lens.bird!==night)span[2]??=clock
      return clock>span[2]+.4
    }
    // How far the eye is from where it left, in metres and in the parts of its bearing.
    window.rideHome=()=>s.camera.matrixWorld.toArray().map((x,i)=>Math.abs(x-from[i])).reduce((a,b)=>Math.max(a,b))
  }
  return {walking:g.walking,stop:g.route.stops.find(stop=>stop.s>g.train.s)?.s-g.train.s}
}"""

STATE = """()=>{const g=player.game,p=player.stage.camera.position
  return {home:window.rideHome?.(),film:window.rideKept?.slice(0,2),track:window.track.join(' '),s:g.train?.s,speed:g.train?.speed,x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),lost:player.stage.gl.isContextLost(),errors:player.stage.gl.getError()}}"""

HEAR = """async seconds=>{
  const {createSoundscape}=await import('/audio/index.js'),above=heard.some(([,name])=>name==='night')?(await import('/audio/night.js')).createNightSound:undefined
  const rate=48000,c=new OfflineAudioContext(2,rate*seconds,rate),Real=window.AudioContext
  window.AudioContext=function(){return new Proxy(c,{get(t,k){if(k==='resume'||k==='close'||k==='suspend')return async()=>{};if(k==='state')return 'running';const v=t[k];return typeof v==='function'?v.bind(t):v}})}
  try{
    const sound=createSoundscape(),night=above?.(c),log=window.heard,step=128/rate
    let i=0
    const play=until=>{for(;i<log.length&&log[i][0]<=until;i++){const [,name,args]=log[i];name==='night'?night.frame(...args):sound[name](...args)}}
    play(0)
    await sound.start()
    const times=[...new Set(log.map(([t])=>Math.ceil(t/step)*step))].filter(t=>t>0&&t<seconds-step)
    for(const t of times)c.suspend(t).then(()=>{play(t);c.resume()})
    const heard=await c.startRendering(),n=heard.length,out=new Int16Array(2*n)
    for(let k=0;k<2;k++){const data=heard.getChannelData(k);for(let j=0;j<n;j++)out[2*j+k]=Math.max(-1,Math.min(1,data[j]))*32767}
    let text='';const bytes=new Uint8Array(out.buffer)
    for(let j=0;j<bytes.length;j+=32768)text+=String.fromCharCode(...bytes.subarray(j,j+32768))
    return btoa(text)
  }finally{window.AudioContext=Real}
}"""


def film(page, out, name, ride, quality, hz, pictures, errors):
    began = monotonic()
    first = page.evaluate(START, [ride, quality])
    count = round(ride['seconds']*hz)
    silent = out/f'{name}-silent.mp4'
    if pictures:
        encoder = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(hz), '-i', '-',
                                    '-c:v', 'h264_videotoolbox', '-b:v', '16M', '-pix_fmt', 'yuv420p', silent], stdin=subprocess.PIPE)
    for i in range(count):
        frame = page.evaluate('([i,hz,p])=>rideStep(i,hz,p)', [i, hz, pictures])
        if frame is False:
            ride = ride | dict(seconds=i/hz)
            break
        if pictures:
            encoder.stdin.write(base64.b64decode(frame))
    if pictures:
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('ffmpeg failed')
    last = page.evaluate(STATE)
    sound = base64.b64decode(page.evaluate(HEAR, ride['seconds']))
    wav = out/f'{name}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', '-', wav], input=sound, check=True)
    if pictures:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k',
                        '-movflags', '+faststart', out/f'{name}.mp4'], check=True)
        silent.unlink()
        # Four moments side by side show whether the ride went anywhere.
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out/f'{name}.mp4', '-vf',
                        f"fps=8/{ride['seconds']},scale=640:-1,tile=4x2", '-frames:v', '1', out/f'{name}-strip.jpg'], check=True)
    print(name, json.dumps(dict(first=first, last=last, seconds=round(monotonic()-began, 1), errors=errors[:2])), flush=True)
    if errors:
        raise RuntimeError(errors[:3])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/rides')
    parser.add_argument('--quality', type=int, default=5, help='graphics step counted from zero, 5 is Ultra')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--height', type=int, help='five eighths of the width if left out')
    parser.add_argument('--hz', type=int, default=30)
    parser.add_argument('--seconds', type=float)
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--sound-only', action='store_true')
    parser.add_argument('--list', action='store_true')
    args = parser.parse_args()
    if args.list:
        print(*RIDES, sep='\n')
        return
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        for name in args.names or RIDES:
            ride = RIDES[name] | (dict(seconds=args.seconds) if args.seconds else {})
            level = 1 if args.phone else args.quality
            page = open_game(browser, url, errors, args.width, phone=args.phone, level=ride.get('graphics', level))
            if args.height:
                page.set_viewport_size(dict(width=args.width, height=args.height))
            film(page, out, name, ride, level, args.hz, not args.sound_only, errors)
            page.close()


if __name__ == '__main__':
    main()
