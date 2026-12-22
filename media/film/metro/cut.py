"""Typeset at delivery size and encode the two editions."""
from functools import lru_cache
import subprocess
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shoot import OUT, ROOT, shots, FPS

SIZE = (1920,1080)
INK = '#062532'
PAPER = '#fffef3'
ORANGE = '#ff6333'
MASTER = OUT/'RATIKKA-Into-Daylight.mp4'
SHARE = OUT/'RATIKKA-Into-Daylight-720p.mp4'
STOPS = dict(hall='Rautatientori',university='Helsingin yliopisto',window='Hakaniemi',
             sornainen='Sörnäinen',arrival='Kalasatama')
CONTROLS = dict(stairs=('E','Enter the metro'),board=('E','Board'),cab=('C','Change view'))


@lru_cache(None)
def font(size,weight=750,face='Manrope'):
    f = ImageFont.truetype(str(ROOT/f'web/identity/fonts/{face}.ttf'),size)
    f.set_variation_by_axes([weight])
    return f


def titles(name, *, combined=False):
    if name not in {*STOPS,*CONTROLS,'square','city','call','headlights'}:
        return
    layer = Image.new('RGBA',SIZE)
    draw = ImageDraw.Draw(layer)
    def label(x,y,text,size,weight=750,fill=PAPER,anchor='lm',face='Manrope'):
        draw.text((x,y),text,font=font(size,weight,face),fill=fill,anchor=anchor)
    if name in CONTROLS:
        key,words = CONTROLS[name]
        if combined and name=='stairs':
            key,words = 'W','Walk in'
        y = 772 if name=='stairs' else 0
        length = round(font(48).getlength(words))
        draw.rounded_rectangle((108,y+95,252+length,y+191),radius=17,fill=INK)
        draw.rounded_rectangle((121,y+108,191,y+178),radius=10,fill=PAPER)
        label(156,y+141,key,46,800,INK,'mm')
        label(215,y+141,words,48)
        return layer
    if name=='city':
        layer.paste((3,19,30,169),(0,0,*SIZE))
        draw.line((880,191,1040,191),fill=ORANGE,width=12)
        label(960,330,'RATIKKA',184,800,anchor='mm')
        label(960,516,'Play in your browser',56,650,PAPER,'mm')
        label(960,623,'ratikka.emiliarepo.dev',94,800,PAPER,'mm')
        if combined:
            label(960,854,'Music   Aamun puolella    /    Holvikäytävä',46,550,PAPER,'mm','Finlandica')
            label(960,927,'Map data © OpenStreetMap contributors',42,550,PAPER,'mm','Finlandica')
            return layer
        label(960,893,'Music   Holvikäytävä     •     Map data © OpenStreetMap contributors',
              46,550,PAPER,'mm','Finlandica')
        return layer
    if name=='call':
        draw.rounded_rectangle((552,859,1368,971),radius=19,fill=INK)
        label(960,912,'Kalasatama  ·  Fiskehamnen',58,700,PAPER,'mm')
        return layer
    for y in range(1080):
        alpha = int(246*np.clip((y-350)/560,0,1)**1.25)
        draw.line((0,y,1920,y),fill=(0,17,29,alpha))
    if name=='square':
        draw.rounded_rectangle((114,699,212,779),radius=12,fill='#ed3812')
        label(163,737,'M',60,800,PAPER,'mm')
        label(242,736,'M1   /   Metro' if combined else 'RATIKKA   /   Helsinki Metro',52)
        label(107,876,'Rautatientori' if combined else 'Into daylight',123,800)
    elif name=='headlights':
        label(114,911,'M300',79,800)
        draw.line((114,834,221,834),fill=ORANGE,width=9)
    else:
        n = list(STOPS).index(name)
        for k in range(5):
            x = 138+k*72
            if k<4:
                draw.line((x,819,x+72,819),fill=ORANGE if k<n else PAPER,width=6)
            r = 17 if k==n else 10
            draw.ellipse((x-r,819-r,x+r,819+r),fill=ORANGE if k<=n else PAPER)
        label(116,917,STOPS[name],78,800)
    return layer


def picture(frame,layer,sh,i):
    if layer is None:
        return frame
    t = i/FPS
    name = sh['name']
    duration = sh['seconds']
    start = 2 if name=='stairs' and not sh.get('walk') else .12
    end = duration-.18
    if name=='call':
        start,end=.22,3.55
    if name=='city':
        start,end=.22,duration+1
    fade = min(1,max(0,(t-start)/.38),max(0,(end-t)/.32))
    if name=='square':
        fade = min(1,max(0,(end-t)/.32))
    if not fade:
        return frame
    k = fade**2*(3-2*fade)
    mask = layer.getchannel('A')
    if k<1:
        mask = mask.point(lambda v:round(v*k))
    frame.paste(layer,(0,round(16*(1-k))),mask)
    return frame


def stills():
    sheet = Image.new('RGB',(3*480,6*270),INK)
    for n,sh in enumerate(shots):
        tag = sh['name']
        i = sh['frames']//2
        path = OUT/'frames'/tag/f'{i:04}.jpg'
        if not path.exists():
            continue
        frame = picture(Image.open(path),titles(tag),sh,i)
        sheet.paste(frame.resize((480,270),Image.Resampling.LANCZOS),(480*(n%3),270*(n//3)))
    sheet.save(OUT/'storyboard.jpg',quality=94)


def encode():
    common = ['-c:v','libx264','-threads','6','-pix_fmt','yuv420p','-colorspace','bt709',
              '-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart']
    temp = OUT/'assembling.mp4'
    command = ['ffmpeg','-loglevel','error','-y','-f','rawvideo','-s','1920x1080',
               '-pix_fmt','rgb24','-r',str(FPS),'-i','-','-i',OUT/'master.wav',
               '-vf','scale=out_color_matrix=bt709:out_range=tv',*common,'-preset','fast',
               '-crf','16','-c:a','aac','-b:a','224k',temp]
    with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
        for sh in shots:
            tag = sh['name']
            print(tag,flush=True)
            layer = titles(tag)
            for i in range(sh['frames']):
                with Image.open(OUT/'frames'/tag/f'{i:04}.jpg') as frame:
                    assert frame.size==SIZE and frame.mode=='RGB'
                    encoder.stdin.write(picture(frame,layer,sh,i).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('Master encode failed')
    temp.replace(MASTER)
    subprocess.run(['ffmpeg','-v','error','-y','-i',MASTER,'-vf','scale=1280:720:flags=lanczos',
                    *common,'-preset','fast','-crf','23','-maxrate','5200k','-bufsize','10400k',
                    '-c:a','copy',SHARE],check=True)


if __name__ == '__main__':
    stills()
    if '--proof' not in sys.argv:
        encode()
