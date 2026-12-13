"""Measure title-camera stability on the low skerry beside T6, on hardware WebGL2."""
import argparse
import base64
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, hardware, serve


# Keep the real title, streaming, lighting and mirror cadence. Take over the
# animation clock after boot and read the framebuffer before browser compositing.
SETUP = """() => {
  const app=window.ratikka, stage=app.stage
  if(app.game.mode!=='menu'||document.querySelector('#menu').hidden)throw Error('Missing title')
  app.loading=true
  const crop=document.createElement('canvas'), ctx=crop.getContext('2d')
  crop.width=240; crop.height=60
  window.sample=(dt)=>{
    stage.frame(dt,{})
    const {camera,display,city}=stage, src=display.domElement
    const project=(x,y,z)=>{
      const p=camera.position.clone().set(x,y,z).project(camera)
      return [(p.x+1)*src.width/2,(1-p.y)*src.height/2]
    }
    const [cx,cy]=project(3135,.34,-470)
    const ratio=src.width/innerWidth
    const left=Math.round(cx-120*ratio), top=Math.round(cy-30*ratio)
    const w=Math.round(240*ratio), h=Math.round(60*ratio)
    if(crop.width!==w||crop.height!==h){crop.width=w;crop.height=h}
    ctx.drawImage(src,-left,-top)
    // Stay several metres inside the coast even on the four-metre mesh.
    const probes=[]
    for(let x=3130;x<=3140;x++)for(let z=-480;z<=-461;z++){
      const [u,v]=project(x,.34,z)
      if(u<0||u>=src.width||v<0||v>=src.height)throw Error('Probe off screen')
      probes.push([Math.floor(u)-left,Math.floor(v)-top])
    }
    return [crop.toDataURL().split(',')[1],probes,city.active.get('16_-3')?.level??'far']
  }
  return [stage.display.domElement.width,stage.optics.supported]
}"""


def stability(samples):
    """Samples are frame × fixed world point. Ignore sparse occluders and noise."""
    luma = np.stack(samples).astype(float)
    change = np.median(np.abs(np.diff(luma, axis=0)), axis=1)
    drift = np.median(np.abs(luma - luma[0]), axis=1)
    return change, drift.max(), np.median(luma, axis=1).max()


def motion(page, out, hz, seconds):
    page.evaluate("""async () => {await ratikka.stage.prepare({mode:'menu'})}""")
    frames, samples, levels = [], [], set()
    for i in range(round(hz*seconds)+1):
        png, probes, level = page.evaluate('sample', 1/hz if i else 0)
        frame = Image.open(BytesIO(base64.b64decode(png))).convert('RGB')
        x, y = np.array(probes).T
        samples.append(np.asarray(frame.convert('L'))[y, x])
        frames.append(frame)
        levels.add(str(level))
    # A bird or a shoreline pixel shouldn't dominate the registered residual.
    # Check absolute coverage as well, so persistent loss can't pass as stable.
    change, drift, peak = stability(samples)
    worst = int(change.argmax())
    assert page.evaluate('ratikka.stage.titleTime') > seconds - .1, 'Frozen menu camera'
    frames[0].save(out/'motion.png', save_all=True, append_images=frames[1:],
                   duration=1000/hz, loop=0)
    w, h = frames[0].size
    sheet = Image.new('RGB', (w, 5*h))
    start = min(max(worst-2, 0), len(frames)-5)
    for row, frame in enumerate(frames[start:start+5]):
        sheet.paste(frame, (0, row*h))
    sheet.save(out/'worst.png')
    print(out.name, sorted(levels), 'max median luma', peak, 'max median delta',
          change.max(), 'at frame', worst+1, 'max drift', drift, flush=True)
    return peak < 125 and change.max() < 30 and drift < 55


def drives(page):
    for direction in (0, 1):
        for hz in (15, 60):
            result = page.evaluate("""async ([direction,hz])=>{
              const s=ratikka.stage,key='12-'+direction
              const start=s.routes[key].nearest(3135,-470).s-105
              await s.prepare({mode:'drive',view:'front',key,s:start,time:21.51*3600,
                               manual:{speed:10,holding:false}})
              for(let i=0;i<hz;i++)s.frame(1/hz,{})
              return [s.game.key,s.game.train.s-start,!!s.game.route.bridgeAt(s.game.train.s)]
            }""", [direction, hz])
            print('drive', hz, result, flush=True)
            assert result[0] == f'12-{direction}' and 8 < result[1] < 12 and result[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=OUT/'pylon')
    parser.add_argument('--matrix', action='store_true', help='all three tiers at DPR 1 and 2')
    parser.add_argument('--seconds', type=float, default=2)
    args = parser.parse_args()
    if not .3 <= args.seconds <= 27.9:
        parser.error('use .3 to 27.9 seconds within one title loop')
    failures = []
    with serve(args.web.resolve()) as url, chromium() as browser:
        for dpr in ([1, 2] if args.matrix else [1]):
            page = browser.new_page(viewport={'width':1280,'height':800}, device_scale_factor=dpr)
            page.on('pageerror', lambda e: failures.append(str(e)))
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
            renderer = hardware(page)['renderer']
            print(renderer, 'DPR', dpr, page.evaluate(SETUP), flush=True)
            assert not any(s in renderer.lower() for s in ('swiftshader','llvmpipe','unavailable'))
            for tier in ([1, 0, 2] if args.matrix else [1]):
                print('tier', tier, 'width', page.evaluate("""q=>{
                  ratikka.settings.quality=q
                  ratikka.stage.resize()
                  return ratikka.stage.display.domElement.width
                }""", tier))
                for hz in (60, 15):
                    out = args.out/f'q{tier}-dpr{dpr}-{hz}'
                    out.mkdir(parents=True, exist_ok=True)
                    if not motion(page, out, hz, args.seconds):
                        failures.append(out.name)
                if dpr == 1 and tier == 1:
                    drives(page)
            assert page.evaluate('!ratikka.stage.gl.getError() && !ratikka.stage.city.failed.size')
            page.close()
    assert not failures, failures


if __name__ == '__main__':
    main()
