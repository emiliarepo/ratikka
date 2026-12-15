"""Ride the installed game through every station and compare matched 15 and 60 Hz views."""
from base64 import b64decode
import argparse
from io import BytesIO
import json
import subprocess

from PIL import Image, ImageChops, ImageStat

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready


def sample(client, host, quality, output, script, portals=False, eastern=False):
    page = client.new_page(viewport=dict(width=960, height=540))
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.route('**/metro-views.mjs', lambda route: route.fulfill(path=script, content_type='text/javascript'))
    page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({{quality:{quality}}}))")
    page.goto(host+'/?qa', wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    page.locator('#menu [data-do=metro]').first.click()
    page.locator('[data-do=metro-mode][data-mode=ride]').first.click()
    page.select_option('#metro-from','0')
    page.evaluate('''q=>{
      if(ratikka.stage.city.quality!==q)throw Error('Mismatched surface quality')
      let x=224
      Math.random=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
    }''', quality)
    page.locator('[data-do=metro-go]').click()
    page.wait_for_function("ratikka.playing&&ratikka.metro?.journey.mode==='ride'")
    fixture=page.evaluate_handle("async ()=>(await import('/metro-views.mjs')).setup()")
    if portals or eastern:
        for direction in (0,1):
            for view,hour in [('cab',12),('saloon',21)]:
                portal(fixture,direction,view,hour,quality,output,eastern)
        page.close()
        assert not errors,errors
        return
    log = []
    for direction in [0,1]:
        pairs = {}
        for hz in [15,60]:
            run = fixture.evaluate('(f,d)=>f.start(d)', direction)
            shots = run['samples']
            for row in list(shots):
                if row['phase']=='stop' and row['view']=='cab':
                    shots.append({**row,'phase':'boarding','view':'platform'})
            for shot in shots:
                name = f"{quality}-{direction}-{shot['index']}-{shot['phase']}-{shot['view']}"
                row = fixture.evaluate('(f,[hz,shot])=>f.frame(hz,shot)', [hz,shot])
                png = b64decode(row.pop('image'))
                pic = Image.open(BytesIO(png)).convert('RGB')
                light = ImageStat.Stat(pic.convert('L'))
                assert light.stddev[0]>2 and row['calls']>0 and row['triangles']>0, (name,light.mean,row)
                (output / f'{name}-{hz}.png').write_bytes(png)
                if hz == 15:
                    pairs[name] = row
                else:
                    other = pairs.pop(name)
                    assert max(abs(x-y) for x,y in zip(row['matrix'],other['matrix']))<1e-5, name
                    with Image.open(output/f'{name}-15.png') as ref:
                        diff = ImageChops.difference(pic,ref.convert('RGB'))
                        row['difference'] = sum(ImageStat.Stat(diff).mean)/3
                log.append(dict(name=name,hz=hz,trip=run['trip'],light=light.mean[0],**row))
            print('rendered',quality,direction,hz,len(shots),run['names'],flush=True)
        assert not pairs
    assert not errors,errors
    page.close()
    maximum=max(r.get('difference',0) for r in log)
    (output / f'quality-{quality}.json').write_text(json.dumps(log,indent=2))
    print('matched cameras',len(log)//2,'maximum mean RGB difference',maximum,flush=True)
    assert maximum < 1, maximum


def portal(fixture,direction,view,hour,quality,output,east=False):
    name = f'{quality}-{direction}-{view}-{hour}'
    reference = []
    for hz in (15,60):
        frames = []
        index = 0
        ride = fixture.evaluate_handle('(f,args)=>f.cross(...args)',[direction,hz,view,hour,east])
        while True:
            row = ride.evaluate('next=>next()')
            distance = row['distance']
            encoded = row.pop('image')
            if encoded:
                png = b64decode(encoded)
                pic = Image.open(BytesIO(png)).convert('RGB')
                light = ImageStat.Stat(pic.convert('L'))
                row['luminance'] = light.mean[0]
                assert light.stddev[0]>2 and row['calls']>0, (name,distance)
                path = f'{name}-{index:03d}'
                (output/f'{path}-{hz}.png').write_bytes(png)
                if hz==60:
                    old = reference[index]
                    assert max(abs(x-y) for x,y in zip(row['matrix'],old['matrix']))<1e-5, name
                    with Image.open(output/f'{path}-15.png') as ref:
                        difference = ImageChops.difference(pic,ref.convert('RGB'))
                        row['difference'] = sum(ImageStat.Stat(difference).mean)/3
                index+=1
                frames.append(row)
            if (distance if direction==0 else -distance)>170:
                break
        ride.dispose()
        assert len(frames)>=50, (name,len(frames))
        (output/f'{name}-{hz}.json').write_text(json.dumps(frames,indent=2))
        jump = max(abs(a['luminance']-b['luminance']) for a,b in zip(frames,frames[1:])
                   if abs(a['distance']-b['distance'])<3)
        print('portal',name,hz,len(frames),'frames, largest luminance step',round(jump,3),
              'max RGB difference',round(max(f.get('difference',0) for f in frames),3),flush=True)
        if hz==15:
            reference = frames
        else:
            assert len(frames)==len(reference)
            assert max(f['difference'] for f in frames)<1, name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--portals',action='store_true',help='Ride through the daylight transition in motion')
    parser.add_argument('--underpass',action='store_true',help='Ride through the eastern road underpass in motion')
    args = parser.parse_args()
    folder = ROOT/'.local/metro-views'
    output = OUT/('metro-underpass' if args.underpass else 'metro-portals' if args.portals else 'metro-views')
    output.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node_modules/.bin/tsc','--ignoreConfig','--strict','--target','es2023',
                    '--module','nodenext','--rootDir','.','--outDir',str(folder),
                    'browser-tooling/metro-views.mts'], check=True, cwd=ROOT)
    script = folder/'browser-tooling/metro-views.mjs'
    with serve(ROOT/'web') as host, chromium() as client:
        for quality in [2,0]:
            sample(client,host,quality,output,script,args.portals,args.underpass)


if __name__ == '__main__':
    main()
