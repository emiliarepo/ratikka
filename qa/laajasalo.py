"""Line 12 sightlines over the same 2/15 second interval at both sample rates."""
import gzip
import json

from browser import ROOT, OUT, chromium, serve, hardware
from civic import PREPARE
from stage import INIT, PAGE

INSTALL = """async quality=>{
  const {createLaajasalo}=await import('./landmarks/laajasalo/index.js')
  const church=createLaajasalo(quality)
  r.city.layers.landmarks.add(church.group)
  const update=hook
  window.hook=ctx=>{
    update(ctx)
    church.update(ctx.night)
    if(r.city.layers.landmarks.children.filter(o=>o.name===church.group.name).length!==1)
      throw Error('Expected one church')
  }
}"""


def run():
    out = OUT/'laajasalo'
    out.mkdir(exist_ok=True, parents=True)
    with gzip.open(ROOT/'web/city/paths.rc') as stream:
        routes = {k:v for k,v in json.load(stream)['routes'].items() if k.startswith('12-')}
    with serve(ROOT/'web') as url, chromium() as browser:
        for preset,w,h,q in [('desktop',1152,696,1),('phone',844,390,0)]:
            page = browser.new_page(viewport=dict(width=w,height=h),is_mobile=q==0,has_touch=q==0)
            errors = []
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
            page.goto(url+'/kit')
            print(hardware(page),flush=True)
            page.evaluate(INIT.replace('horizon,sky,1',f'horizon,sky,{q},{str(q==0).lower()}'))
            page.evaluate(PREPARE.replace('tram.setRoute','tram.group.visible=true;tram.setRoute'),routes)
            page.evaluate(INSTALL,q)
            for key,s,seat,cab,walk in [('12-0',7548,19,7480,[5811,7.15,-1000]),
                                        ('12-1',135,20,63,[5790.944,7.15,-1029.543])]:
                for mode in ['cab','seat','walk']:
                    for hz in [15,60]:
                        name = f'{preset}-{key}-{mode}-{hz}'
                        for frame in range(2*hz//15+1):
                            t = frame/hz
                            target = [5953,17,-950]
                            if mode=='walk':
                                x,y,z = walk
                                page.evaluate('v=>street(v)',[[x,y,z+1.4*t],target,56,13])
                            else:
                                distance = (cab if mode=='cab' else s)+8*t
                                page.evaluate('v=>ride(v)',[name,key,distance,-1 if mode=='cab' else seat,target])
                            assert page.evaluate('r.display.getContext().getError()')==0
                            assert not errors,errors
                            if frame in (0,2*hz//15):
                                page.screenshot(path=out/f'{name}-{frame}.jpg',quality=94)
                        print(name,flush=True)
            page.evaluate('v=>street(v)',[[5920,10,-938],[5948,15,-955],60,13])
            page.screenshot(path=out/f'{preset}-church.jpg',quality=94)
            page.close()


if __name__=='__main__':
    run()
