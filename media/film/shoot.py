"""Record the actual running game at fixed frame times, independently of display speed."""
from pathlib import Path
from base64 import b64decode
import argparse
import sys
import time

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'qa'))
from browser import serve, chromium

FILM=ROOT/'.local/dev/film'
CAMERA=(ROOT/'media/film/camera.js').read_text()
FPS=24

# The normal lens is used for cab and passenger shots. Relative camera positions
# are metres forward, right, and above the rail. World cameras use x,y,z.
def scene(name,seconds,key,s,speed,hour,fov,eye=None,look=None,**kwargs):
    return dict(name=name,seconds=seconds,key=key,s=s,speed=speed,hour=hour,
                fov=fov,eye=eye,look=look,**kwargs)


SHOTS=[
    scene('lights',4,'12-0',4320,11.2,21.51,36,[21,5,3.8],[5,0,2.5],
          dolly=[17,4,4],aim=[0,0,.5]),
    scene('steeple',4,'12-0',72,5.9,17.3,53,[-57,14.4,-181],[-145,26,-201],
          world=True,dolly=[-26,1,-2],aim=[-11,-3,4],weather='clear'),
    scene('square',4,'4-0',1437,8,14.4,47,[293,8.3,99],[352,10.5,35],
          world=True,dolly=[24,7.8,0],aim=[-9,19,-37],weather='clear'),
    scene('over',4,'12-0',4477,13.2,20.78,31,[4,13,64],[0,0,2],
          dolly=[1,5,21],aim=[1,0,-1]),
    scene('sun',4,'12-0',4010,12,21.5,62,view='cab',angle=[-.05,-.077],pan=[.12,.08]),
    scene('curve',4,'13-0',3810,10,16.4,35,[38,4.6,3.2],[3,0,2.4],
          dolly=[-2,-.5,-1],aim=[4,0,0]),
    scene('oldcab',4,'4-1',4810,8,16.45,64,view='cab',angle=[.06,-.075],pan=[-.2,.11]),
    scene('trees',4,'3-1',3810,6.3,12.5,37,[45,-11,2.1],[-1,0,2.3],
          dolly=[-5,3,-.17],aim=[-2,0,0],weather='clear'),
    scene('doors',4,'13-0',0,0,17.4,39,[13,6.6,1.6],[6,0,1.6],
          dolly=[-3.1,-.38,.2],aim=[1.6,0,0],doors=True),
    scene('x54',4,'12-0',4385,10,20.2,46,view='saloon',seat=38,angle=[.12,.08],pan=[-.6,-.1]),
    scene('pubstreet',4,'2-0',67,3,16.7,34,[17,5.4,1.44],[2,0,1.78],
          dolly=[-8,1.4,.48],aim=[.3,0,0],stock='sparakoff'),
    scene('cafe',4,'2-0',111,4,19.65,60,view='aisle',angle=[3.04,-.09],pan=[.35,.03],stock='sparakoff'),
    scene('canal',4,'5-0',992,8.5,14.65,36,[60,-46,7.5],[1,0,6.5],
          dolly=[-12,9,0],aim=[-1,2,-1],weather='clear'),
    scene('walk',4,'2-0',1595,7.9,17.33,55,[-217,6.07,123],[-151,7,111],
          world=True,dolly=[4.6,0,-1.7],aim=[-19,2,-1],weather='clear'),
    scene('copper',4,'13-0',1264,9,12.6,45,[-44,-8,4.5],[1,0,8],
          dolly=[-9,3,7],aim=[-3,0,2]),
    scene('night',4,'12-0',385,7.5,22.88,62,view='cab',angle=[-.2,-.12],pan=[.47,.15],
          weather='rain',season='autumn'),
    scene('rain',4,'12-0',358,6.9,21.98,25,[159,7.1,-319],[135,7.55,-293],
          world=True,dolly=[-2,-.8,-1],aim=[2,0,0],weather='rain',season='autumn'),
    scene('snow',4,'12-1',7511,6.1,15.2,32,[-39,4.2,-183],[-91,12,-274],
          world=True,dolly=[-6,.84,0],aim=[1,-4,1],weather='snow',season='winter'),
    scene('evening',4,'12-0',2908,8,21,24,[2089,7.4,-816],[2048,8,-788],
          world=True,dolly=[-1.6,1,-5],aim=[3,0,.7]),
    scene('swirl',4,'11-1',7002,10,21.03,39,[-60,30,15.3],[2,0,2.2],
          dolly=[22,-9,-8],aim=[3,0,.4]),
    scene('sea',5,'12-0',4274,11.2,21.51,38,[46,26,14.4],[-1,0,4.38],
          dolly=[-9,-8,-7.2],aim=[-2,0,0]),
    scene('bay',6,'12-0',4051,12,21.33,30,[72,90,44],[1,0,3.4],
          dolly=[-39,-38,-20],aim=[1,0,2]),
]


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scenes',nargs='*')
    parser.add_argument('--proof',type=int,default=0,help='sample N frames per shot')
    parser.add_argument('--width',type=int)
    parser.add_argument('--supersample',type=int,choices=[1,2],default=1,
                        help='render at double resolution and filter down for fine moving architecture')
    args=parser.parse_args()
    width=args.width or (768 if args.proof else 1920)
    out=FILM/('proof' if args.proof else 'frames')
    chosen=args.scenes or [s['name'] for s in SHOTS]
    catalog={s['name']:s for s in SHOTS}
    out.mkdir(exist_ok=True,parents=True)
    with serve(ROOT/'web') as url,chromium() as c:
        height=round(width*9/16)
        p=c.new_page(viewport=dict(width=width*args.supersample,height=height*args.supersample))
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(url+'/?qa',wait_until='domcontentloaded')
        p.wait_for_function('window.__ratikkaSmoke',timeout=90000)
        assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
        p.evaluate(CAMERA)
        for tag in chosen:
            start=time.monotonic()
            shot=dict(catalog[tag],fullRaster=args.supersample>1)
            n=FPS*shot['seconds']
            length=args.proof or n
            folder=out/tag
            folder.mkdir(exist_ok=True)
            result=p.evaluate('async sh=>await director.start(sh)',shot)
            if args.supersample>1:
                assert result[2:]==[width*args.supersample,height*args.supersample],result
            p.wait_for_timeout(315)
            for i in range(length):
                u=i/(length-1) if length>1 else .5
                jpeg=p.evaluate('([u,dt])=>director.render(u,dt)',[u,1/FPS])
                if not jpeg or errors:
                    raise RuntimeError([tag,i,errors])
                path=folder/f'{i:04d}.jpg'
                if args.supersample==1:
                    path.write_bytes(b64decode(jpeg))
                else:
                    from PIL import Image
                    from io import BytesIO
                    with Image.open(BytesIO(b64decode(jpeg))) as picture:
                        picture.resize((width,height),Image.Resampling.LANCZOS).save(
                            path,quality=98,subsampling=2)
            print(tag,length,result,round(time.monotonic()-start,1),flush=True)

if __name__=='__main__':
    main()
