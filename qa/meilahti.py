"""Daytime Kuusitie review. Requires the built client and updated RC cells."""
import base64
import json

from browser import ROOT, OUT, chromium, hardware, serve

# Leave the opening cab at the game's actual first stop. Distances below
# are tram centres in the production alignment, not manually posed eyes.
SHOTS = {
    'kuusitie': ('3-1', None, None),
    'triangle': ('3-1', None, 'chase'),
    'transfer': ('3-1', None, 'walk'),
    'departure': ('3-1', 105, 'saloon'),
    'valpurintie': ('3-1', 166, 'cab'),
    'jalavatie': ('3-1', 315, 'cab'),
    'honkatie': ('3-1', 440, 'chase'),
    'toolontulli': ('3-1', 677, 'cab'),
    'turn': ('3-1', 996, 'cab'),
    'approach': ('3-0', 7620, 'chase'),
    'tulli-return': ('3-0', 7880, 'cab'),
    'median': ('3-0', 8120, 'saloon'),
    'jalavatie-return': ('3-0', 8220, 'cab'),
    'kuusitie-return': ('3-0', 8495, 'cab'),
    'arrival': ('3-0', 8564.86, 'saloon'),
    'loop': ('3-0', 8617, 'chase'),
}

TAKE = """async ([key,s,view])=>{
  const a=window.ratikka, stage=a.stage
  a.loading=true
  const options={mode:'drive',key,time:17*3600+32*60}
  if(view==='saloon')options.seat=s>8500?8:6
  if(s!==null)options.s=s
  if(view&&view!=='walk')options.view=view
  await stage.prepare(options)
  if(view==='walk'){
    const p=stage.city.ground.surface(-2434.59,-2811.43)
    if(p.blocked)throw Error('Blocked path to H0137')
    stage.lens.fly({...p,y:p.y+1.65,pitch:-.19,yaw:Math.atan2(-9.13,6.89),fov:66})
  }
  for(let i=0;i<4;i++)stage.frame(1/15,{})
  const {game,city,scene,camera,display,gl}=stage
  if(game.key!==key||game.stock!=='valmet'||game.view!==(options.view??'cab')||
     gl.getError()||city.failed.size)throw Error('Failed scene on '+key)
  let meshes=0
  scene.traverseVisible(o=>{if(o.name.startsWith('Mannerheimintie '))meshes++})
  if(!meshes)throw Error('Missing Meilahti details at '+game.train.s)
  return {key,s:game.train.s,view:view??game.view,eye:camera.position.toArray(),meshes,
    pixels:display.domElement.toDataURL('image/png').split(',')[1]}
}"""


def main():
    out = OUT/'meilahti'
    out.mkdir(parents=True, exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=1080, height=640))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page), flush=True)
        page.evaluate("""()=>{
          const a=window.ratikka
          Object.assign(a.settings,{season:'summer',weather:'clouds',resolution:1})
          a.stage.resize()
        }""")
        for key, shot in SHOTS.items():
            data = page.evaluate(TAKE, shot)
            (out/f'{key}.png').write_bytes(base64.b64decode(data.pop('pixels')))
            print(key, json.dumps(data), flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
