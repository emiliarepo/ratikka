"""Repeat the Ratapihantie street view, rail clearances and line 2 window passes."""
import base64
from io import BytesIO
from math import cos, sin

from PIL import Image

from routebook import TAKE
from stage import INIT, OUT, PAGE, ROOT, chromium, hardware, serve


def world(u, y, v):
    return [-700+u*cos(.233)+v*sin(.233), y, -3133-u*sin(.233)+v*cos(.233)]


VIEWS = [
    ('portrait', world(100.8,26.67,-172.7), world(77.3,31.5,-120.7), 65),
    ('streetside', world(89,27.2,-138), world(77,28.6,-122), 56),
    ('east', [-619,27,-3280], [-650,31,-3230], 60),
    ('approach', world(112,33,-158), world(76,37,-100), 61),
    ('reverse', world(90,31,-46), world(73,31,-105), 60),
    ('overpass', world(105,27.2,-119.1), world(77,30,-80), 54),
    ('north', world(84,26,-179), world(70,28,-141), 58),
    ('passage', world(84,27.7,-83), world(61,27,-83), 65),
    ('yard', world(68,25,-148), world(68,25,-68), 60),
    ('night', world(104,27,-176), world(76,31,-120), 55),
]


def inspect(browser, url, out, errors):
    page = browser.new_page(viewport=dict(width=674,height=1110))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route(url+'/kit', lambda r: r.fulfill(body=PAGE,content_type='text/html'))
    page.goto(url+'/kit')
    print(hardware(page))
    page.evaluate(INIT)
    for name,eye,target,fov in VIEWS:
        if name == 'streetside':
            page.set_viewport_size(dict(width=960,height=560))
            page.evaluate('r.display.setSize(innerWidth,innerHeight);r.eye.aspect=innerWidth/innerHeight')
        pose = [eye,target,fov,23 if name=='night' else 14,'summer','clear']
        page.evaluate('async c=>{await capture(c)}',pose)
        page.screenshot(path=str(out/(name+'.png')))
    page.close()


def ride(browser, url, out, errors):
    page = browser.new_page(viewport=dict(width=960,height=600))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url+'/?qa')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
    for key,distance in [('2-1',408), ('2-0',5930)]:
        for view in ['cab','saloon']:
            for hz in [15,60]:
                snippet = 'for(let i=0;i<8;i++)s.frame(1/60,{})'
                if TAKE.count(snippet) != 1:
                    raise RuntimeError('Update ride script for the current routebook')
                motion = f"""if(view==='saloon')g.seat=key==='2-1'?2:0
                for(let i=0;i<{hz*2//5};i++){{g.train.s=distance+10*(i+1)/{hz};s.frame(1/{hz},{{}})}}"""
                script = TAKE.replace('mode:', "seat:key==='2-1'?2:0,mode:").replace(snippet, motion)
                data = page.evaluate(script,[[key,distance,0,0,0,0,0,0,14],'clear','summer',view])
                with Image.open(BytesIO(base64.b64decode(data.pop('pixels')))) as picture:
                    picture.convert('RGB').save(out/f'{key}-{view}-{hz}.jpg',quality=94)
                print(view,hz,data,flush=True)
    page.close()


def main():
    out = OUT/'ratapiha'
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    with serve(ROOT/'web') as url, chromium() as browser:
        inspect(browser,url,out,errors)
        ride(browser,url,out,errors)
    if errors:
        raise RuntimeError(errors)


if __name__ == '__main__':
    main()
