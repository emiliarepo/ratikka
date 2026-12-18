"""Matched ordinary approach screenshot, not an additional complete station walk."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageChops

from browser import chromium
from fleet_menu import ready

p=ArgumentParser(description=__doc__)
p.add_argument('base')
p.add_argument('--app-sha',required=True)
p.add_argument('--city-sha',required=True)
p.add_argument('--baseline',type=Path,required=True)
p.add_argument('--before-url',required=True)
p.add_argument('--before-sha',required=True)
p.add_argument('--output',type=Path,required=True)
opts=p.parse_args()
assert urlparse(opts.base).hostname==urlparse(opts.before_url).hostname=='127.0.0.1'

def grass(source):
    im=Image.open(source).convert('RGB')
    assert im.size==(1280,820)
    w,h=im.size
    crop=im.crop((int(.54*w),int(.53*h),int(.76*w),int(.94*h)))
    return sum(g-r>=8 and g-b>=8 and g>36 for r,g,b in crop.get_flattened_data())

def capture(b,url,app_sha,path):
    page=b.new_page(viewport={'width':1280,'height':820})
    page.set_default_timeout(15000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text or 'INVALID_OPERATION: useProgram' in m.text else None)
    page.goto(url+'/?qa&aalto-a-street&aalto-southeast-street', wait_until='domcontentloaded')
    for k,v in [('app',app_sha),('city',opts.city_sha)]:
        assert page.locator('meta[name=ratikka-'+k+']').get_attribute('content')==v
    ready(page)
    page.wait_for_function('()=>ratikka.subway?.data.stations.length===16&&!!ratikka.subway.aaltoSouthArt')
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option('n5026528602')
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('()=>ratikka.playing&&ratikka.game.walking&&!ratikka.loading&&ratikka.game.walker.y>6')
    page.locator('#load').wait_for(state='hidden')
    report=page.evaluate('''()=>{
      const a=ratikka,s=a.stage,g=a.game,p=g.walker,d=s.display,gl=d.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
      const renders={main:0,other:0}; const render=d.render,scene=s.scene,camera=s.camera,roads=g.roads,service=a.subway.service
      d.render=function(o,c){if(c===camera){if(o===scene)renders.main++;else renders.other++}return render.call(this,o,c)}
      window.aaltoSouthFlank=()=>({renders,xyz:camera.position.toArray(),quaternion:camera.quaternion.toArray(),
        same:a.stage===s&&a.game===g&&g.roads===roads&&a.subway.service===service})
      return {p:[p.x,p.y,p.z,p.bearing,p.pitch],metro:!!a.metro,kind:s.city.ground.surface(p.x,p.z,p.y).kind,
        hardware:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
    }''')
    assert report['p'][0]==-6664.814216505736 and report['p'][2]==-1653.687893002294 and not report['metro'],report
    assert 'Metal' in report['hardware'] and report['kind'] in ('setts','pavement'),report
    page.wait_for_function('()=>aaltoSouthFlank().renders.main>=8')
    path.parent.mkdir(parents=True,exist_ok=True)
    raw=page.screenshot(path=path)
    report.update({'green':grass(BytesIO(raw)),**page.evaluate('aaltoSouthFlank()'),'errors':errors})
    print('CAPTURE',app_sha,json.dumps(report),flush=True)
    assert not errors and report['same'] and not report['renders']['other'],report
    page.close()
    return report,Image.open(BytesIO(raw)).convert('RGB')

def outer_difference(a,b):
    # The static outside flanks, excluding the sky, closest interior and HUD.
    z=ImageChops.difference(a,b)
    patches=[z.crop((8,126,161,726)),z.crop((1128,155,1274,720))]
    px=[max(rgb) for im in patches for rgb in im.get_flattened_data()]
    return {'meanMax':sum(px)/len(px),'over8':sum(v>8 for v in px)/len(px)}

old=grass(opts.baseline)
assert old>2000,old
with chromium() as b:
    before=a_img=None
    before,a_img=capture(b,opts.before_url,opts.before_sha,opts.output.with_name('01-actual-approach-before.png'))
    after,b_img=capture(b,opts.base,opts.app_sha,opts.output)
    pairs={k:max(abs(a-b) for a,b in zip(before[k],after[k])) for k in ('p','xyz','quaternion')}
    outer=outer_difference(a_img,b_img)
    summary={'baselineGreen':old,'beforeGreen':before['green'],'afterGreen':after['green'],'matchedPoseMaxDelta':pairs,'outsideDifference':outer}
    print('MATCH',json.dumps(summary),flush=True)
    assert max(pairs.values())<1e-6 and before['green']>old*.85 and after['green']<old*.12,summary
    assert outer['meanMax']<2.0 and outer['over8']<.018,summary
