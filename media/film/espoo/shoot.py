"""Frame-clock recording and sound automation from the 1.4 game."""
import argparse
import base64
import json
from pathlib import Path
import sys
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT/'qa'))
from browser import serve, chromium

HERE = Path(__file__).parent
OUT = ROOT/'build/espoo'
FPS = 30
shots = []


def shot(name, end, s, speed, hour, fov, eye=None, look=None, **extra):
    first = sum(x['frames'] for x in shots)
    frames = round(end*FPS)-first
    shots.append(dict(name=name, frames=frames, seconds=frames/FPS, key=extra.pop('key','15-0'),
                      s=s, speed=speed, hour=hour, fov=fov, eye=eye, look=look,
                      weather='clear', **extra))


shot('east',5.2,20,0,10,36,[28,5,2.4],[10,0,2],dolly=[-4,-1,-.8],hold=True)
shot('board',9.1,20,0,10,72,live=True)
shot('aisle',13.7,370,9,10,64,view='aisle',angle=[3,-.05],pan=[.35,.04])
shot('power',18.7,2400,12,11,68,take=True,view='cab',angle=[.12,-.18],pan=[-.14,.22])
shot('viikki',23.2,4540,8,12,45,[42,-10,11],[0,0,5],dolly=[-8,3,-4])
shot('heifer',27.55,4608,0,12,45,cast=True)
shot('wood',32.1,5840,12,13,35,[39,-3.3,2.4],[6,0,2],dolly=[-5,.3,.6])
shot('river',37.26,6380,12,14,42,[-29,8,55],[0,0,2],dolly=[14,-8,-5])
shot('trees',41.51,11100,13,15,52,view='saloon',seat=11,angle=[.45,.03],pan=[-.52,-.08])
shot('portal',45.61,15259,8,15,64,view='cab',angle=[0,.03])
shot('out',49.83,15598,13.7,15,58,view='front',angle=[0,.04])
shot('west',54.25,21200,12,17,40,[45,-6,5],[3,0,2],dolly=[-6,1,-2])
shot('campus',58.4,23310,4,17,39,[-6590,25,-1679],[-6620,13,-1658],dolly=[15,4,12],aim=[12,0,8],world=True)
shot('studio',62.68,23365,0,17,42,cast=True)
shot('coast',67.25,24443,5,18,34,[-6371,12,-802],[-6414,9,-853],dolly=[5,4,0],aim=[7,0,20],world=True)
shot('city',72.45,3800,8,18,34,[38,6,2.8],[0,0,2],dolly=[-7,-1,-1],key='13-0',stock='x34')
shot('water',77.18,4310,12,20.8,36,[43,18,8],[0,0,3],dolly=[-5,6,8],key='12-0')
shot('sky',84,4480,13,21.3,36,[-62,-48,32],[20,0,6],dolly=[-9,-26,14],key='12-0')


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
        p.goto(url+'/?qa',wait_until='domcontentloaded')
        p.wait_for_function('window.__ratikkaSmoke',timeout=90000)
        assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
        p.evaluate((ROOT/'media/film/camera.js').read_text())
        p.evaluate((HERE/'live.js').read_text())
        for sh in chosen:
            dest = folder/sh['name']
            dest.mkdir(exist_ok=True,parents=True)
            print(sh['name'],p.evaluate('sh=>live.start(sh)',sh),flush=True)
            p.wait_for_timeout(350)
            n = sh['frames']
            samples = args.proof or n
            for i in range(samples):
                frame = round(i*(n-1)/max(1,samples-1))
                data = p.evaluate('i=>live.frame(i)',frame)
                assert data and not errors,errors
                (dest/f'{i:04}.jpg').write_bytes(base64.b64decode(data))
            audio = p.evaluate('live.audio')
            (dest/'sound.json').write_text(json.dumps(audio))
        if args.proof:
            contact(folder,chosen,args.proof)


if __name__ == '__main__':
    shoot()
