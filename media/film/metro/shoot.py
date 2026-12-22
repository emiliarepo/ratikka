"""Frame-clock recording, east from Central Station."""
import argparse
import base64
import json
from pathlib import Path
import sys
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT/'qa'))
from browser import serve, chromium

OUT = ROOT/'build/metro'
FPS = 30
shots = []


def take(name,end,index,view,offset,fov,angle=(0,0),pan=(0,0),**kw):
    frames = round(end*FPS)-sum(s['frames'] for s in shots)
    shots.append(dict(name=name,index=index,frames=frames,seconds=frames/FPS,
                      view=view,offset=offset,fov=fov,angle=angle,pan=pan,**kw))


def street(name,end,s,v,eye,look,dolly,world=False):
    take(name,end,2,'street',0,42,key='12-0',hour=12,weather='clear',
         s=s,speed=v,eye=eye,look=look,dolly=dolly,world=world)


street('square',6.5,7547,4.7,[32,-8,3.8],[6,0,2],[-3,0,-1])
shots[-1]['key']='12-1'
street('stairs',11,41,0,[-317,5.9,-99.8],[-317,6.6,-92],[0,.4,3.8],True)
take('hall',15,2,'platform',-40,62,eye=[-355,-20,-50],look=[-320,-20,-48],dolly=[5,-.4,1])
take('friends',20,2,'platform',-35,40,eye=[-328,-20.5,-46.25],look=[-329.8,-20.86,-49.65],dolly=[-2.4,0,-.25])
take('headlights',26,2,'platform',-15,37,eye=[-351,-20.6,-45],look=[-389,-20,-41],dolly=[-4,0,0])
take('orange',30,2,'platform',-1,52,eye=[-340,-20.4,-47],look=[-330,-20.5,-43],dolly=[3,0,0])
take('board',34,2,'platform',-2,70)
take('seated',39,2,'saloon',1,65,angle=[-.65,0],pan=[.54,0])
take('cab',44,2,'cab',9,66,angle=[.12,.07],pan=[-.12,-.13])
take('university',49,3,'exterior',-4,49,pan=[-.2,0])
take('window',54,4,'saloon',-6,64,angle=[-.1,0],pan=[-.75,0])
take('curve',58,4,'cab',21,49,angle=[0,-.08])
take('sornainen',62,5,'platform',-6,43,eye=[773,-4.5,-1894],look=[759,-4.8,-1857],dolly=[-1,0,3])
take('call',67,5,'saloon',7,64,angle=[.06,.02],pan=[.51,0])
take('sun',78,5,'cab',1,55,angle=[0,-.07])
take('glass',83,5,'saloon',54,68,angle=[-.4,0],pan=[-.45,0])
take('arrival',88,6,'exterior',-4,51,pan=[-.15,0])
street('city',96,3400,0,[1733,6,-1941],[1724,6,-1959],[-6,0,-8],True)


def contact(folder, chosen, count):
    sheet = Image.new('RGB',(320*count,180*len(chosen)))
    draw = ImageDraw.Draw(sheet)
    for row, sh in enumerate(chosen):
        for col in range(count):
            path = folder/sh['name']/f'{col:04}.jpg'
            if path.exists():
                sheet.paste(Image.open(path).resize((320,180)),(col*320,row*180))
        draw.text((6,row*180+4),sh['name'],stroke_width=2,stroke_fill='black')
    sheet.save(folder/'sheet.jpg',quality=94)


def shoot():
    parser = argparse.ArgumentParser()
    parser.add_argument('names',nargs='*')
    parser.add_argument('--proof',type=int)
    args = parser.parse_args()
    chosen = [sh for sh in shots if not args.names or sh['name'] in args.names]
    if not chosen or set(args.names)-{sh['name'] for sh in chosen}:
        parser.error('Unknown take')
    if args.proof is not None and args.proof<1:
        parser.error('Proof count must be positive')
    folder = OUT/('proof' if args.proof else 'frames')
    width = 704 if args.proof else 1920
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport=dict(width=width,height=width*9//16))
        errors = []
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.add_init_script("localStorage.setItem('ratikka.v1.preferences',JSON.stringify({quality:2,muted:true}))")
        p.goto(url+'/?qa',wait_until='domcontentloaded')
        p.wait_for_function('window.__ratikkaSmoke',timeout=90000)
        assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
        p.evaluate((ROOT/'media/film/camera.js').read_text())
        p.route('**/live.mjs',lambda r:r.fulfill(path=OUT/'media/film/metro/live.mjs',content_type='text/javascript'))
        p.evaluate("async()=>{window.live=await (await import('/live.mjs')).setup()}")
        for sh in sorted(chosen,key=lambda s:s['view']!='street'):
            dest = folder/sh['name']
            dest.mkdir(exist_ok=True,parents=True)
            street_view = sh['view']=='street'
            setup = 'sh=>director.start({...sh,view:"exterior"})' if street_view else 'sh=>live.start(sh)'
            print(sh['name'],p.evaluate(setup,sh),flush=True)
            p.wait_for_timeout(350)
            n = sh['frames']
            samples = args.proof or n
            for i in range(samples):
                frame = round(i*(n-1)/max(1,samples-1))
                data = (p.evaluate('u=>director.render(u,1/30)',frame/(n-1)) if street_view
                        else p.evaluate('i=>live.render(i)',frame))
                assert data and not errors,errors
                (dest/f'{i:04}.jpg').write_bytes(base64.b64decode(data))
            audio = [] if street_view else p.evaluate('live.audio')
            (dest/'sound.json').write_text(json.dumps(audio))
        if args.proof:
            contact(folder,chosen,args.proof)


if __name__ == '__main__':
    shoot()
