"""Photograph the street scenes in the real client, from their opening to their ending.

.venv/bin/python -m qa.scenes STAGE vali                 # one scene
.venv/bin/python -m qa.scenes STAGE                      # all of them
.venv/bin/python -m qa.scenes STAGE vali --hz 60 --quality 0 --season winter --hour 17

STAGE holds a pinned regional city. Pictures go to .local/captures/scenes. Each scene is
seen from the street at five moments, from close by, and with the player in the middle.
"""
from argparse import ArgumentParser
import base64
from pathlib import Path

from qa.browser import chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, pinned_city

LIST = """async()=>(await import(new URL('kohtaukset/scenes.js',document.baseURI).href)).scenes.map(s=>s.id)"""
PLAY = """async([id,hz,season,hour])=>{
  const {scenes}=await import(new URL('kohtaukset/scenes.js',document.baseURI).href)
  const a=window.player,s=a.stage,g=a.game,scene=scenes.find(x=>x.id===id),{gate}=scene,out=[]
  a.loading=true;a.playing=false
  a.settings.season=season??gate.seasons?.[0]??'summer'
  a.settings.weather=gate.weather?.[0]??'clear'
  const spot=(x,z)=>({x:scene.x+x*Math.cos(scene.yaw)+z*Math.sin(scene.yaw),z:scene.z-x*Math.sin(scene.yaw)+z*Math.cos(scene.yaw)})
  await s.prepareEmergence({x:scene.x,z:scene.z,tx:1,tz:0})
  const put=(x,z)=>{
    const p=spot(x,z),dx=scene.x-p.x,dz=scene.z-p.z
    const y=s.city.ground.surface(p.x,p.z,scene.y).y
    return {...p,y,bearing:Math.atan2(dx,-dz),pitch:Math.atan2(scene.y+.9-y-1.6,Math.hypot(dx,dz)||1)}
  }
  const from=gate.fromHour??12,to=gate.toHour??from+2,mid=(from+((to-from+24)%24||24)*.4)%24
  g.startOnFoot((hour??mid)*3600,put(2,Math.min(12,scene.room+4)))
  s.scenes.summon(id)
  const step=async seconds=>{
    for(let i=0;i<seconds*hz;i++){
      g.advance(1/hz,{});s.frame(1/hz,{})
      if(i%30===29)await new Promise(r=>setTimeout(r))
    }
  }
  const shoot=name=>{
    s.frame(0,{})
    const people=s.life.guests.length,playing=s.scenes.playing
    if(playing?.id!==id||!people)throw Error('Nobody at '+id+' '+name)
    out.push({name,people,t:+playing.t.toFixed(1),ended:playing.ended,draws:s.scenes.group.children.filter(m=>m.visible).length,
      pixels:s.display.domElement.toDataURL().split(',')[1]})
  }
  const turn=async()=>{
    // Some scenes only go on while nobody looks.
    const b=g.walker.bearing
    g.walker.bearing=b+Math.PI;await step(2.5);g.walker.bearing=b
  }
  await step(1)
  shoot('0-start')
  for(let i=1;i<=4;i++){
    if(id==='lumiukko')for(let k=0;k<2;k++){await step(1.5);await turn()}
    await step(Math.max(0,scene.length*i/4+.5-s.scenes.playing.t))
    shoot(i+'-'+(i===4?'end':'quarter'))
  }
  Object.assign(g.walker,put(1.5,5));await step(.3);shoot('5-close')
  s.scenes.summon(id);s.frame(0,{});await step(2)
  Object.assign(g.walker,put(.7,1.6));await step(4)
  Object.assign(g.walker,put(1.5,6.5));s.frame(0,{});shoot('6-after-reaction')
  if(s.gl.getError()||s.city.failed.size)throw Error('Render failure at '+id)
  return out
}"""


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--hz', type=int, choices=(15, 60), default=15)
    parser.add_argument('--quality', type=int, choices=(0, 1, 2), default=2)
    parser.add_argument('--season', choices=('spring', 'summer', 'autumn', 'winter'))
    parser.add_argument('--hour', type=float)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/captures/scenes')
    args = parser.parse_args()
    out = args.out/f'q{args.quality}-{args.hz}{"-"+args.season if args.season else ""}'
    out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage, ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 540})
        page.set_default_timeout(180000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.evaluate('q=>{player.settings.quality=q;player.stage.resize()}', args.quality)
        for name in args.names or page.evaluate(LIST):
            for shot in page.evaluate(PLAY, [name, args.hz, args.season, args.hour]):
                path = out/f'{name}-{shot["name"]}.png'
                path.write_bytes(base64.b64decode(shot.pop('pixels')))
                print(path, shot, flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
