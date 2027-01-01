"""Count motor vehicles by their visible area in the cab, once a second.

python3 -m qa.cab_traffic STAGE OUT [--web web]
"""
from argparse import ArgumentParser
import json
from pathlib import Path

from qa import immersion
from qa.regional_selector import chromium, pinned_city

# Start at the preceding stop. Take pictures at the first, middle and last second.
# Times are seconds after midnight in the pinned weekday timetable.
RIDES = [
    ('Kaisaniemenkatu', '9-0', 9, 59034, 59097),
    ('Mannerheimintie', '4-0', 9, 59289, 59334),
    ('Hämeentie', '6-0', 12, 59121, 59176),
    ('Bulevardi', '6-0', 4, 59428, 59475),
    ('Mäkelänkatu', '1-0', 19, 60838, 60895),
    ('Helsinginkatu', '8-0', 3, 59340, 59395),
]

INSTALL = """async journey => {
  player.frame=()=>{}
  Object.assign(player.settings,{season:'summer',weather:'clear',live:false,muted:true,resolution:1})
  player.stage.resize()
  await player.start(journey)
  while(!player.playing||player.loading)await new Promise(requestAnimationFrame)
  player.last=1e7
  player.nextSave=Infinity
  const T=await import('three'), {uniform,vec2,vec4,float,instanceIndex,positionView,screenUV}=await import('three/tsl')
  const {metresOf,pick,depthOf}=await import('/render/gpu/passes.js')
  const {life,display,camera,optics}=player.stage, fleet=life.fleet
  const owners=new Map(), offsets=new Map()
  // Each vehicle can fill several batches (body, wheels, windows). Record which
  // slots it filled while the renderer still knows the vehicle's identity.
  const {reset,add}=fleet
  fleet.reset=function(...args){owners.clear();reset.apply(this,args)}
  fleet.add=function(car,...args){
    add.call(this,car,...args)
    for(const mesh of fleet.group.children){
      if(!mesh.isInstancedMesh||!mesh.count||mesh.material.transparent)continue
      if(!owners.has(mesh))owners.set(mesh,[])
      const row=owners.get(mesh)
      while(row.length<mesh.count)row.push(car)
    }
  }
  const width=1440,height=900
  const target=new T.RenderTarget(width,height,{type:T.FloatType,format:T.RGBAFormat})
  const scene=new T.Scene(), paint=new T.MeshBasicNodeMaterial({fog:false,blending:T.NoBlending})
  const base=uniform(0).onObjectUpdate(({object})=>offsets.get(object))
  const metres=uniform(new T.Vector2())
  const at=vec2(screenUV.x,screenUV.y.oneMinus()),size=uniform(new T.Vector2())
  const front=metres.x.div(pick(depthOf(optics.city),at,size).r.add(metres.y))
  // Match the visible surface in the actual frame, allowing for subpixel
  // sampling at a different resolution. A nearer surface hides the vehicle.
  paint.fragmentNode=vec4(base.add(float(instanceIndex)),positionView.z.negate().sub(front),0,1)
  scene.overrideMaterial=paint
  scene.background=new T.Color(0)
  window.measureCab=async()=>{
    const slots=[null], pixels=new Map()
    offsets.clear()
    scene.children=[]
    for(const [mesh,row] of owners){
      if(!mesh.visible)continue
      offsets.set(mesh,slots.length)
      slots.push(...row)
      scene.children.push(mesh)
    }
    if(optics.city.width<=1)throw Error('Missing street depth')
    size.value.set(optics.city.width,optics.city.height)
    metresOf(camera,metres.value)
    const previous=display.getRenderTarget()
    try{
      display.setRenderTarget(target)
      display.render(scene,camera)
    }finally{display.setRenderTarget(previous)}
    const data=await display.readRenderTargetPixelsAsync(target,0,0,width,height)
    const stride=data.length/height,webgl=display.api==='WebGL 2'
    for(let y=0;y<height;y++)for(let i=y*stride;i<y*stride+width*4;i+=4){
      const car=slots[Math.round(data[i])]
      if(!car?.kind||Math.abs(data[i+1])>=.15)continue
      const x=(i-y*stride)/4,top=webgl?height-1-y:y
      if(!pixels.has(car))pixels.set(car,{area:0,left:x,right:x,top,bottom:top})
      const box=pixels.get(car)
      box.area++
      box.left=Math.min(box.left,x)
      box.right=Math.max(box.right,x)
      box.top=Math.min(box.top,top)
      box.bottom=Math.max(box.bottom,top)
    }
    return {clock:player.game.clock,s:player.game.car.s,vehicles:[...pixels].map(([a,box])=>
      ({id:a.id,type:a.type,speed:a.speed,distance:Math.sqrt(a.d),...box}))}
  }
}"""

ADVANCE = """async goal=>{
  const {game,stage:{city}}=player
  const frame=()=>new Promise(requestAnimationFrame)
  const settle=async()=>{
    if(!city.pending.size&&!city.loadQueue.length&&!city.renderQueue.length)return
    // Build the queued tiles without repainting the full street for each one.
    // The final draw must include every tile before we read the depth buffer.
    const deadline=performance.now()+120000
    while(city.pending.size||city.loadQueue.length||city.renderQueue.length){
      if(performance.now()>deadline)throw Error('Street did not load')
      city.process(40,true)
      await frame()
    }
    player.step(player.last)
    await player.stage.display.drawn()
  }
  if(game.clock>goal+.02||goal-game.clock>120)throw Error('Departure outside sample window: '+game.clock)
  while(goal-game.clock>.02){
    const until=Math.min(goal,game.clock+6)
    while(until-game.clock>.02){
      const before=game.clock
      game.advance(Math.min(.1,until-before-1/60))
      if(game.clock<=before)throw Error('Ride stopped at '+before)
    }
    player.step(player.last+1000/60)
    await frame()
    if(goal-game.clock<=.02)await settle()
  }
}"""


def ride(browser, url, out, name, key, index, start, first):
    errors = []
    page = immersion.open_game(browser, url, errors, 1440, level=immersion.graphics_step(1))
    try:
        journey = dict(mode='ride', key=key, index=index, time=start, view='cab')
        page.evaluate(INSTALL, journey)
        print(name, 'ready', flush=True)
        counts = []
        with (out / f'{name}.jsonl').open('w') as log:
            for second in range(first, first + 21):
                page.evaluate(ADVANCE, second)
                if (second - first) % 10 == 0:
                    print(name, second, flush=True)
                    page.screenshot(path=out / f'{name}-{second}.png', scale='css')
                sample = page.evaluate('measureCab()')
                if errors:
                    raise RuntimeError(errors)
                count = sum(a['area'] >= 144 for a in sample['vehicles'] if a['type'] == 'car')
                counts.append(count)
                print(json.dumps(dict(sample, cars=count)), file=log, flush=True)
        print(name, counts, counts.count(0), 'empty seconds', flush=True)
    finally:
        page.close()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--web', type=Path, default=Path('web'))
    parser.add_argument('--street', choices=[r[0] for r in RIDES])
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        for route in RIDES:
            if args.street is None or args.street == route[0]:
                ride(browser, url, args.out, *route)


if __name__ == '__main__':
    main()
