"""Five house fronts from the real kit and shader, without a city: plaster, brick, stone, slab and sheet metal.

python3 qa/turn.py quick .venv/bin/python -m qa.walls --out DIR [--web WEB] [--views plaster-1,plaster-5]
[--sky low,grey,rain,wet] [--size 1280 800] [--level 5] [--film 0 4]

A view is HOUSE-DISTANCE or HOUSE-DISTANCE-HEIGHT in metres, or HOUSE-foot for its base from the pavement.
It takes a turn of 90 seconds, so ask for about ten pictures at a time. The houses are made up, so a pair needs a real street as well.
"""
import argparse
import base64
from pathlib import Path

from qa.browser import ROOT, chromium, serve
from qa.graphics import kit

INIT = """async level=>{
  const {startGraphics}=await import('/render/levels.js')
  startGraphics(level)
  const T=await import('three'),{createSky}=await import('/render/weather.js'),{buildingKit}=await import('/town/buildings/index.js')
  const {createResidential}=await import('/town/buildings/residential/index.js'),{createUnits}=await import('/town/buildings/residential/units.js')
  const {createKivitalo}=await import('/town/buildings/stone/index.js'),{loadScans}=await import('/render/materials.js')
  const {rideNears,modelled}=await import('/render/models.js'),air=await import('/render/rain/air.js')
  const display=await graphics.stand(),scene=new T.Scene(),eye=new T.PerspectiveCamera(46,innerWidth/innerHeight,.065,3000)
  display.adopt?.(eye)
  display.toneMapping=T.ACESFilmicToneMapping
  display.shadowMap.enabled=true
  const sky=createSky(scene,display),u=sky.u
  sky.water.visible=false
  // One coarse map of shadows stands for the finer ones of a street, so it needs more room.
  sky.sun.shadow.normalBias=.12
  const quad=(a,b,c,d)=>[...a,...b,...c,...a,...c,...d]
  const house=(id,x,wide,high,more)=>{
    const l=x-wide/2,r=x+wide/2,n=-1200,f=0,t=high*100
    return {id,seed:7,base:0,top:high,mesh:true,facade:null,address:id,
      tri:new Int16Array([...quad([l,0,f],[r,0,f],[r,t,f],[l,t,f]),...quad([r,0,n],[l,0,n],[l,t,n],[r,t,n]),...quad([r,0,f],[r,0,n],[r,t,n],[r,t,f]),
        ...quad([l,0,n],[l,0,f],[l,t,f],[l,t,n]),...quad([l,t,f],[r,t,f],[r,t,n],[l,t,n])]),
      rings:[[[[l/100+96,84],[r/100+96,84],[r/100+96,96],[l/100+96,96]]]],...more}
  }
  const rows=[house('plaster',-7000,2400,19.5,{kind:'classic',year:1898,floors:5,seed:SEED0}),house('brick',-3500,2400,17,{kind:'campus',facade:'brick',year:1911,floors:4,seed:BRICK0}),
    house('stone',0,2400,19,{kind:'jugend',year:1906,floors:5,seed:12}),house('slab',3500,2400,20.6,{kind:'apartment',facade:'concrete',year:1972,floors:7,seed:22}),
    house('metal',7000,2400,17,{kind:'office',facade:'sheet metal',year:1974,floors:5,seed:100})]
  const tile={x:0,z:0,key:'0_0',factor:1,dim:194,ground:new Uint8Array(194**2).fill(1),h:new Int16Array(193**2),blocked:new Uint8Array(4657),plants:[],props:[],lines:[],routes:[],buildings:rows}
  const houses=buildingKit({u}),units=modelled()?createUnits(u):undefined
  const add=o=>{if(o)scene.add(o);return o}
  const shell=add(houses.build(tile,new Set(),level>3))
  if(shell.position.lengthSq()===0&&shell.geometry.attributes.position.array[0]<0)shell.position.set(96,0,96)
  const trims=[createResidential(undefined,{},u.grains.value,units),createKivitalo(undefined,houses.plaster,undefined,u)]
  for(const k of trims)add(k.makeTile(tile,0))
  if(units)add(units.group)
  const floor=new T.Mesh(new T.PlaneGeometry(400,200).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x77736c,roughness:.9}))
  floor.position.set(96,-.002,96);floor.receiveShadow=true;scene.add(floor)
  scene.background=new T.Color(0xaab7c4)
  rideNears()
  loadScans(display,()=>{},'full')
  const SKIES={low:[17.6,'clear','autumn'],high:[14,'clear','summer'],grey:[13,'overcast','autumn'],rain:[13,'rain','autumn'],wet:[13,'overcast','autumn',.6]}
  const at={plaster:26,brick:61,stone:96,slab:131,metal:166},{scanned,surfaceWater,lying}=await import('/render/materials.js')
  const frame=(xyz,aim,fov,name,time)=>{
    const [hour,weather,season,wet]=SKIES[name]
    eye.position.fromArray(xyz);eye.fov=fov;eye.updateProjectionMatrix();eye.lookAt(...aim);eye.updateMatrixWorld()
    const ctx={time,hour,season,weather,wind:.4,wet,night:0},ahead=eye.getWorldDirection(new T.Vector3)
    ctx.night=sky.update(ctx,eye,ahead)
    surfaceWater.value=u.rain.value;lying.value=u.snow.value
    air.raining.value=weather==='rain'?1:0;air.rainClock.value=time
    for(const k of trims)k.update(ctx)
    units?.step(eye.position,{season})
    display.toneMappingExposure=weather==='clear'?.95:1.25
    display.beginFrame();display.render(scene,eye)
    if(display.health.getError())throw Error('Drawing failed: '+display.faults.join(' ').slice(0,1800))
  }
  const place=view=>{
    const [name,far,high]=view.split('-'),x=at[name],d=far==='foot'?1.1:+far,h=high?+high:far==='foot'?.75:1.6
    const wide=far==='foot'?-2.4:d*.35
    return [[x+wide,h,96+d],[x+(far==='foot'?0:d>7?-d*.1:-d*.12),far==='foot'?.35:d>7?h+d*.3:h+d*.16,96],far==='foot'?50:46]
  }
  window.wall={T,eye,frame,place,scene,display,u,
    step(view,sky,aside,time){
      const [from,aim,fov]=place(view);from[0]+=aside;aim[0]+=aside
      frame(from,aim,fov,sky,time)
      return display.domElement.toDataURL('image/jpeg',.93).split(',')[1]
    },
    async take(view,sky,aside=0,time=80){
      const [from,aim,fov]=place(view);from[0]+=aside;aim[0]+=aside
      const url=async()=>{frame(from,aim,fov,sky,time);const s=display.domElement.toDataURL('image/png');return s}
      let n=0
      for(;n<60&&(n<6||!scanned.value||display.missed||units&&!units.group.children.length);n++){frame(from,aim,fov,sky,time);await new Promise(requestAnimationFrame)}
      return {n,pixels:(await url()).split(',')[1]}
    }}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/walls')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--views', default='plaster-1,plaster-5,plaster-16')
    parser.add_argument('--sky', default='low')
    parser.add_argument('--size', type=int, nargs=2, default=(1280, 800))
    parser.add_argument('--level', type=int, default=5, help='Graphics step, counted from zero')
    parser.add_argument('--seed', type=int, default=7, help='Another plaster house')
    parser.add_argument('--brick', type=int, default=31, help='Another brick house, 16 for a buff one')
    parser.add_argument('--film', type=float, nargs=2, metavar=('FROM', 'TO'), help='Walk along the first view: its pictures between these seconds')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with serve(args.web) as url, chromium() as browser:
        page = browser.new_page(viewport=dict(width=args.size[0], height=args.size[1]))
        page.set_default_timeout(85000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        kit(page, url)
        try:
            page.evaluate(INIT.replace('SEED0', str(args.seed)).replace('BRICK0', str(args.brick)), args.level)
            if args.film:
                view, sky = args.views.split(',')[0], args.sky.split(',')[0]
                page.evaluate('([v,s])=>wall.take(v,s)', [view, sky])
                for n in range(round(args.film[0]*30), round(args.film[1]*30)):
                    # 1.3 m/s, as one walks.
                    data = page.evaluate('([v,s,n])=>wall.step(v,s,n/30*1.3-5,80+n/30)', [view, sky, n])
                    (args.out/f'{n:04}.jpg').write_bytes(base64.b64decode(data))
                return
            for sky in args.sky.split(','):
                for view in args.views.split(','):
                    data = page.evaluate('([v,s])=>wall.take(v,s)', [view, sky])
                    (args.out/f'{view}-{sky}.png').write_bytes(base64.b64decode(data['pixels']))
                    print(view, sky, data['n'], flush=True)
        finally:
            for error in errors[:4]:
                print(error[:1800], flush=True)
    assert not errors


if __name__ == '__main__':
    main()
