"""Film a ride with its sound: python3 qa/turn.py browser .venv/bin/python -m qa.ride STAGE --out DIR [names...]

The game runs at a fixed step, whatever the computer manages, and takes the same input as a player.
Every call to the soundscape is kept and played again into a file afterwards, so the sound fits the picture to the frame.
Add --web OLD for the same ride in an older build, and --list for the rides. --seconds cuts them short.
`--sound-only` skips the pictures of a ride whose sound alone changed.
`--log` keeps what the ears found, and `node qa/replay.mjs` makes sound of it without a browser.
"""
import argparse
import base64
import gzip
import json
from pathlib import Path
import subprocess
import sys
from time import monotonic

from qa.immersion import open_game
from qa.regional_selector import ROOT, chromium, pinned_city


def drive(key, at, hour, weather='clear', season='summer', view='cab', seconds=24, **more):
    return dict(mode='drive', key=key, at=at, hour=hour, weather=weather, season=season, view=view, seconds=seconds) | more


def walk(eye, aim, hour, weather='clear', season='summer', seconds=16, **more):
    return dict(mode='walk', key='12-0', at=245, eye=eye, aim=aim, hour=hour, weather=weather, season=season, seconds=seconds) | more


def glide(key, at, speed, hour, weather, season, seconds, path, **more):
    """The tram arrives while the camera moves by itself. The points of `path` are (second, eye, aim, fov), and a place is
    (metres along the line, metres to the right of the track, metres above the rails)."""
    return drive(key, at, hour, weather, season, 'exterior', seconds, speed=speed, path=path) | more


# Five seconds before midnight.
EVE = 24 - 5/3600
RIDES = {
    # Low over the wet setts while the tram draws in, past its open doors, and on to a shop window that mirrors it.
    'hero': glide('12-0', 236, 8, 19.1, 'clear', 'autumn', 20, [
        (0, (322, -.6, .32), (285, .2, 1.5), 44), (6, (320, -.3, .42), (287, .3, 1.6), 44), (10, (315.5, 1.5, 1), (290, .6, 1.7), 47),
        (13, (308, 5.6, 1.7), (288, 1.4, 1.8), 50), (16, (299.5, 7.8, 1.75), (283, 3.2, 1.8), 50),
        (18.2, (293.5, 9.2, 1.7), (283.5, 10.5, 1.75), 48), (20, (290.3, 10.3, 1.65), (284.6, 14.4, 1.6), 46)], wet=.75),
    # From the platform with the eyes shut: the tram comes, people get off and on, and it goes again.
    'stop-dusk': glide('12-0', 236, 8, 19.1, 'clear', 'autumn', 27, [
        (0, (291, 4.4, 1.65), (262, .4, 1.6), 58), (5, (291, 4.4, 1.65), (270, .6, 1.6), 58), (9, (291, 4.4, 1.65), (280, 1, 1.6), 60),
        (19, (291, 4.4, 1.65), (284, 1, 1.6), 60), (27, (291, 4.4, 1.65), (312, .2, 1.6), 58)], wet=.75, dwell=5),
    # Start at a stop, follow the line, brake for the next one and open the doors.
    'drive-noon': drive('12-0', 120, 13),
    'drive-gold': drive('12-1', 1400, 20.2),
    'drive-dusk': drive('12-0', 120, 19.1, 'clear', 'autumn'),
    'drive-rain-night': drive('12-0', 234, 22.8, 'rain', 'autumn'),
    'drive-snow': drive('12-1', 1400, 12, 'snow', 'winter'),
    'saloon-rain': drive('12-0', 700, 21.5, 'rain', 'autumn', 'saloon'),
    # From a seat and from the middle door towards the cab, by day and at night.
    'seat-noon': drive('12-0', 120, 12.5, 'clear', 'summer', 'saloon', 20, stands=(6.1, -.5, 1.5, 3.49, -.05, 66)),
    'seat-night': drive('12-0', 120, 22.5, 'clear', 'autumn', 'saloon', 20, stands=(6.1, -.5, 1.5, 3.49, -.05, 66)),
    'door-noon': drive('12-0', 160, 12.5, 'overcast', 'winter', 'saloon', 10, stands=(8.35, 0, 1.72, 0, -.07, 62)),
    'door-night': drive('12-0', 160, 22.5, 'clear', 'autumn', 'saloon', 10, stands=(8.35, 0, 1.72, 0, -.07, 62)),
    'chase-dusk': drive('12-0', 234, 19.1, 'clear', 'autumn', 'chase'),
    'chase-rain': drive('12-0', 120, 13, 'rain', 'autumn', 'chase'),
    'chase-snow': drive('12-0', 120, 13, 'snow', 'winter', 'chase'),
    'front-frost': drive('12-0', 120, 17, 'clear', 'winter', 'front', frost=True),
    'walk-noon': walk([94, -210], [202, -315], 13),
    # A minute after the rain, for what one hears between the cars.
    'walk-dusk': walk([94, -210], [202, -315], 19.1, 'clear', 'autumn', 60, wet=.75),
    'walk-rain-night': walk([94, -210], [202, -315], 22.8, 'rain', 'autumn'),
    'walk-snow': walk([94, -210], [202, -315], 12.3, 'snow', 'winter'),
    'run-noon': walk([94, -210], [202, -315], 13, run=True),
    # Through midnight on a winter night with rockets: from the cab on the bridge to the city, a seat, and a pavement.
    'midnight-bridge': drive('12-1', 3380, EVE, 'clear', 'winter', seconds=20, speed=9, midnight=True),
    # The end of the first minute, with its last great shells and the quiet after them.
    'midnight-crown': drive('12-1', 3300, 46/3600, 'clear', 'winter', seconds=20, speed=9, midnight=True),
    'midnight-saloon': drive('12-1', 3380, EVE, 'clear', 'winter', 'saloon', 20, speed=9, midnight=True),
    'midnight-street': walk([93.6, -220.2], [182, -328.4], EVE, 'clear', 'winter', 20, midnight=True, up=.27),
    # On foot among the people on the square by the station, through the end of the minute.
    'midnight-people': walk([-284, -84], [-330, -101], 38/3600, 'clear', 'winter', 30, midnight=True, up=.2),
    # The same night for the ears, from before the first stroke until the city rolls: with a bell that asks at 25 s, with open doors, on foot, and half an hour late.
    'midnight-bell': drive('12-1', 3380, 23.9955, 'clear', 'winter', seconds=45, speed=9, midnight=True, bell=25),
    'midnight-doors': drive('12-0', 234, 23.9955, 'clear', 'winter', 'saloon', seconds=45, midnight=True, dwell=22, bell=36),
    'midnight-walk': walk([94, -210], [202, -315], 23.9955, season='winter', seconds=45, midnight=True),
    'midnight-late': walk([94, -210], [202, -315], .5, season='winter', seconds=20, midnight=True),
    # Along a row of limes with the sun behind: gusts that run down it, the tram that stirs the leaves in autumn, and crowns that come near from the cab.
    'row-june': glide('4-1', 862, 8, 14.5, 'clear', 'summer', 16, [(0, (819, 7.4, 1.6), (862, 6.6, 4.8), 58), (16, (824, 7.4, 1.7), (867, 6.6, 5), 58)]),
    'row-october': glide('4-1', 780, 8, 14.5, 'clear', 'autumn', 16, [(0, (819, 7.2, 1.1), (850, 6, 2.8), 58), (16, (824, 7.2, 1.2), (855, 6, 3), 58)], wet=.3),
    'row-cab': drive('4-1', 760, 12.5, seconds=14, speed=10),
    # The time-lapse from dusk to dawn, out of the window and back into the seat.
    'night-saloon': drive('12-0', 245, 12.3, 'clear', 'winter', 'saloon', 24, night=True),
    'night-cab': drive('12-0', 1500, 12.3, 'clear', 'winter', 'cab', 24, night=True),
    'night-rockets': drive('12-0', 1500, 12.3, 'clear', 'winter', 'cab', 24, night=True, midnight=True),
    # A clear, still winter night over the sea, with ice in the air: up from the water to a tram that crosses the bridge.
    'deep-frost': glide('12-0', 3780, 13, 22.3, 'clear', 'winter', 20, [
        (0, (3880, 84, -19.2), (4060, 0, 16), 62), (8, (3900, 74, -12), (4050, 0, 10), 57),
        (15, (3930, 53, 2), (4012, 0, 3.5), 49), (20, (3946, 46, 4.5), (4064, 0, 6), 47)], frost=True),
    'deep-frost-cab': drive('12-0', 3780, 22.3, 'clear', 'winter', 'cab', 14, speed=13, frost=True),
    # A summer thunderstorm from the first sight of the cloud to the rainbow. `storm` is its second at which the ride begins.
    'storm-shelf': drive('5-1', 4560, 17.8, seconds=10, speed=7, storm=141),
    'storm-gust': walk([-1070, -1392], [-1052, -1330], 18.7, seconds=10, storm=197, up=.1),
    'storm-curtain': drive('4-1', 4420, 18.7, seconds=10, speed=7, storm=227),
    'storm-wall': drive('4-1', 4500, 18.7, seconds=10, speed=7, storm=244, wet=.8),
    'storm-strike': drive('4-1', 4640, 18.7, view='exterior', seconds=10, speed=6, storm=265, wet=1),
    'storm-bow': drive('12-0', 3180, 18.7, seconds=10, speed=9, storm=405, wet=1),
    # A snowstorm from its first flakes until the light opens. `blizzard` is its second at which the ride begins.
    **{f'blizzard-cab-{at}': drive('12-0', 700, 14, 'overcast', 'winter', seconds=8, speed=8, blizzard=at) for at in (30, 110, 220, 340, 540)},
    **{f'blizzard-walk-{at}': walk([-1070, -1392], [-1052, -1330], 14, 'overcast', 'winter', seconds=8, still=True, blizzard=at) for at in (30, 110, 220, 340, 540)},
    # The first tram through deep untouched snow: from the pavement before it, from the cab, and behind it.
    **{f'bow-{light}-{name}': ride for light, sky in {'dusk': dict(hour=15.9, weather='overcast', season='winter', blizzard=455, untouched=True),
                                                      'sun': dict(hour=10, weather='clear', season='winter', blizzard=640, untouched=True)}.items() for name, ride in {
        'near': glide('12-1', 1370, 10, seconds=8, path=[(0, (1425, 4.3, 1.6), (1400, 0, 1), 62), (3, (1425, 4.3, 1.6), (1416, .6, .8), 62), (4.4, (1425, 4.3, 1.6), (1422, .8, .7), 66), (8, (1425, 4.3, 1.6), (1446, .6, .7), 62)], **sky),
        'street': glide('12-1', 1370, 10, seconds=8, path=[(0, (1428, 9.3, 1.7), (1396, 0, 1.2), 46), (3, (1428, 9.3, 1.7), (1413, .8, .9), 50), (4.6, (1428, 9.3, 1.7), (1424, .8, .8), 60), (8, (1428, 9.3, 1.7), (1450, .5, .8), 56)], **sky),
        'cab': drive('12-1', 1370, seconds=8, speed=10, **sky),
        'behind': glide('12-1', 1370, 10, seconds=8, path=[(0, (1362, 3.1, 1.9), (1382, 0, .4), 56), (8, (1410, 2.6, 1.7), (1436, 0, .4), 56)], **sky)}.items()},
    # The whole storm in one shot without a cut: its snow gathers twelve times as fast, and all else keeps its pace.
    'blizzard-long-walk': walk([-1070, -1392], [-1052, -1330], 14, 'overcast', 'winter', seconds=28, still=True, blizzard=18, hurry=12),
    'blizzard-long-cab': drive('12-0', 420, 14, 'overcast', 'winter', seconds=28, speed=8, blizzard=18, hurry=12),
    'blizzard-dusk': drive('12-0', 700, 15.7, 'overcast', 'winter', seconds=8, speed=8, blizzard=220),
    'blizzard-night': drive('12-0', 700, 21, 'overcast', 'winter', seconds=8, speed=8, blizzard=220),
    # Northern lights and silver clouds. `aloft` is what stands above the clouds, and `age` the seconds for which it has.
    'lights-avenue': glide('4-0', 2597, 5, 22.5, 'clear', 'winter', 15, [
        (0, (2588, -6, 4.8), (2630, -3, 14), 62), (6, (2590, -6, 4.8), (2632, -3, 16), 62), (15, (2598, -6, 4.9), (2639, -4, 22), 66)],
        frost=True, aloft={'lights': 1, 'age': 78}),
    'lights-bridge': glide('12-0', 4130, 14, 22.5, 'clear', 'winter', 20, [
        (0, (4150, 46, 9), (4170, 0, 14.5), 60), (10, (4250, 44, 8.5), (4270, 0, 14), 60), (20, (4350, 42, 8), (4372, 0, 14), 60)],
        frost=True, aloft={'lights': 1, 'age': 150}),
    'silver-avenue': drive('4-0', 3380, 1.2, 'clear', 'summer', 'cab', 10, speed=8, aloft={'silver': True}),
    'night-walk': walk([94, -210], [202, -315], 13, seconds=24, night=True),
}

START = """async ([v,quality])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,graphics:v.graphics??quality,season:v.season,weather:v.weather,resolution:1,reduced:false,muted:false,volume:1,effects:1,captions:false,inspectors:false})
  s.resize()
  // The night of rockets comes by lot. Here it is always on or off.
  if(s.midnight)s.midnight.lots.on=()=>!!v.midnight
  // So does a thunderstorm. A ride can begin at any second of one.
  if(s.thunder)s.thunder.lots.fixed=v.storm??false
  // So does the quiet night.
  if(s.hush)s.hush.lots.fixed=v.hush??false
  // A snowstorm too.
  if(s.blizzard)Object.assign(s.blizzard.lots,{fixed:v.blizzard??false,hurry:v.hurry??1,rests:!!v.untouched})
  // And the day on which the houses put out their flags.
  if(s.flags)s.flags.lots.fixed=v.flags?new Date(v.flags):false
  // The scene reads how wet the street is while it is prepared.
  if(v.wet!==undefined)s.damp.before=()=>v.wet
  // And what the night has above the clouds.
  if(s.nights)s.nights.fixed=v.aloft??{}
  // How cold this winter is. In a build that does not know it, every clear winter night is a deep frost.
  if(s.spells)s.spells.fixed=v.frost?1:0
  if(v.mode==='walk'){
    const [x,z]=v.eye,[u,w]=v.aim
    await s.prepare({mode:'walk',key:v.key,time:v.hour*3600,point:{x,z,y:s.city.ground.height?.(x,z)??6}})
    g.walker.bearing=Math.atan2(u-x,z-w);g.walker.pitch=v.up??0;g.view='walk'
  }else await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.view})
  if(v.speed)g.train.speed=v.speed
  if(v.stands){
    // An eye that stands in the first body of the tram: metres from its nose, across, and above the rail, its turn and tip, and the field of view.
    const [z,x,y,turned,tip,fov]=v.stands
    s.lens.operator={place(lens){
      const {group,length}=s.fleet.player.sections[0]
      group.updateWorldMatrix(true,false)
      group.localToWorld(lens.eye.position.set(x,y,z-length/2))
      lens.eye.rotation.set(tip,turned,0,'YXZ')
      lens.eye.quaternion.premultiply(group.quaternion)
      lens.frame(fov)
      return true
    }}
  }else s.lens.operator=undefined
  // The camera passes its points at their times and never jerks at one of them.
  const {path}=v,places=path?.map(([,...rest])=>rest.flat()),smooth=(t,k)=>{
    const i=Math.max(0,Math.min(path.length-2,path.findLastIndex(p=>p[0]<=t))),at=j=>places[j][k],when=j=>path[j][0]
    const slope=j=>j>0&&j<path.length-1?(at(j+1)-at(j-1))/(when(j+1)-when(j-1)):0
    const d=when(i+1)-when(i),u=Math.min(1,(t-when(i))/d),w=u*u*(3-2*u)
    return at(i)+(at(i+1)-at(i))*w+d*(slope(i)*u*(1-u)**2-slope(i+1)*u*u*(1-u))
  }
  const place=(t,k)=>{
    const p=g.route.pose(smooth(t,k),smooth(t,k+1))
    return {x:p.x,z:p.z,y:p.y+smooth(t,k+2)}
  }
  const lead=t=>{
    const eye=place(t,0),aim=place(t,3)
    return {...eye,pitch:Math.atan2(aim.y-eye.y,Math.hypot(aim.x-eye.x,aim.z-eye.z)),yaw:Math.atan2(eye.x-aim.x,eye.z-aim.z),fov:smooth(t,6)}
  }
  if(path)s.lens.fly(lead(0))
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
  for(const name of ['update','bell','antic','crackle']){
    // An older build does not know all of them.
    if(!sound[name])continue
    const call=sound[name].bind(sound)
    sound[name]=(...args)=>{heard.push([clock,name,args.map(plain)]);return call(...args)}
  }
  // A calm driver: up to the limit, off the power early, one even brake to the mark, doors open for a while, and on.
  let served=-1,dwell=0
  const input=t=>{
    if(v.night)return {}
    if(v.mode==='walk')return {forward:!v.still&&t>.6&&t<v.seconds-1.2?1:0,run:!!v.run}
    const train=g.train,stops=g.route.stops,speed=train.speed,grip={leaves:.65,snow:.8,first:.85,frost:.85}[train.rail(train.s)]??1
    const here=stops.findIndex(stop=>Math.abs(stop.s-train.s)<1.5)
    if(speed<.02&&here>=0&&here!==served&&t>1){
      if(!train.open){train.toggleDoors();dwell=t+(v.dwell??9)}
      else if(t>dwell){train.toggleDoors();served=here}
      return {brake:1}
    }
    if(train.open||train.doors>0||train.interlock>0)return {brake:.4}
    const next=stops.find((stop,i)=>i!==served&&stop.s>train.s-.5)
    // The signs along the line say km/h.
    const allowed=s=>g.route.limitAt(s)/3.6
    // The brake builds up over a moment, so look at where the tram will be by then.
    const needed=(room,end)=>{
      const lead=speed*Math.max(0,.8*grip+Math.min(0,train.acceleration))/1.11*.4
      return (speed**2-end**2)/(2*Math.max(.12,room-lead))
    }
    const room=(next?.s??1e9)-train.s
    if(room<.35)return {brake:1}
    let slow=needed(room-.1,0)
    for(let d=8;d<120;d+=8)slow=Math.max(slow,needed(d,allowed(train.s+d)))
    // A hill takes from the brake or adds to it.
    const hill=9.81*g.route.pose(train.s).grade,best=1.35*grip+hill
    if(slow>(train.brake>0?.3:.67*best))return {brake:Math.max(.05,Math.min(1,(slow-hill)/(1.35*grip)))}
    const limit=Math.min(allowed(train.s),room<25?.6+room*.12:1e9)
    if(speed>limit)return room<25?{}:{brake:.15}
    // The pull fades as slowly as it grows, so let go of the power in time.
    const later=speed+Math.max(0,train.acceleration)**2/2.22
    return {power:Math.max(0,Math.min(.8,.3+t*.2,(limit-later)*.9))}
  }
  window.rideStep=(i,hz,picture)=>{
    clock=i/hz
    if(v.bell!==undefined&&i===Math.round(v.bell*hz)){sound.bell();g.lastBellTime=s.ctx.time}
    // The timetable waits while the camera flies, so move the game here.
    if(path){g.advance(1/hz,input(clock));Object.assign(s.lens.free,lead(clock))}
    s.frame(1/hz,path?{}:input(clock))
    if(window.rideOver?.())return false
    if(i%hz===0&&!g.walking)track.push([Math.round(g.train.s),Math.round(g.train.speed*3.6),+g.train.doors.toFixed(1)])
    if(picture)return (window.rideFilm?.()??s.display.domElement).toDataURL('image/jpeg',.93).split(',')[1]
  }
  // The cover of the game lifts here, so a ride shows whatever still changes then.
  const {COMPUTER,untilWhole}=await import('/render/whole.js')
  await untilWhole(s.display,()=>{s.frame(0,{})},s.display.gathers?COMPUTER:undefined)
  // For a flight models arrive, streets fade in and the wheel tracks appear. The town stands almost still meanwhile.
  const long=path?3000:0
  let waited=0
  for(;waited<long&&(waited<70||s.city.changingStreets);waited++){
    s.frame(path?1e-3:1/60,{})
    await new Promise(requestAnimationFrame)
  }
  if(path&&waited===long)throw Error('The street never came to rest')
  if(v.speed)g.train.speed=v.speed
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


def film(page, out, name, ride, quality, hz, pictures, errors, rate='16M', log=False):
    began = monotonic()
    first = page.evaluate(START, [ride, quality])
    count = round(ride['seconds']*hz)
    silent = out/f'{name}-silent.mp4'
    if pictures:
        encoder = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(hz), '-i', '-',
                                    '-c:v', 'h264_nvenc' if sys.platform == 'win32' else 'h264_videotoolbox', '-b:v', rate, '-pix_fmt', 'yuv420p', silent], stdin=subprocess.PIPE)
    for i in range(count):
        frame = page.evaluate('([i,hz,p])=>rideStep(i,hz,p)', [i, hz, pictures])
        if frame is False:
            ride = ride | dict(seconds=i/hz)
            break
        if pictures:
            encoder.stdin.write(base64.b64decode(frame))
    if log:
        (out/f'{name}.heard.json.gz').write_bytes(gzip.compress(page.evaluate('()=>JSON.stringify(window.heard)').encode(), 4))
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
    parser.add_argument('--screen', action='store_true', help='2560 x 1440, as a screen of that size gets it')
    parser.add_argument('--hz', type=int, default=30)
    parser.add_argument('--seconds', type=float)
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--sound-only', action='store_true')
    parser.add_argument('--log', action='store_true', help='keep every call to the soundscape for qa/replay.mjs')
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
            shape = dict(width=1280, scale=2, height=720) if args.screen else dict(width=args.width)
            page = open_game(browser, url, errors, phone=args.phone, level=ride.get('graphics', level), **shape)
            if args.height:
                page.set_viewport_size(dict(width=args.width, height=args.height))
            film(page, out, name, ride, level, args.hz, not args.sound_only, errors, '48M' if args.screen else '16M', args.log)
            page.close()


if __name__ == '__main__':
    main()
