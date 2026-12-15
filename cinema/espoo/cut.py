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
SEA = '#75ffe1'
MASTER = OUT/'RATIKKA-West-to-Espoo.mp4'
SHARE = OUT/'RATIKKA-West-to-Espoo-720p.mp4'
STOPS = dict(viikki=('15','Viikki'),portal=('15','Patterimäki'),campus=('15','Aalto-yliopisto'),
             coast=('15','Keilaniemi'),city=('13','Artic X34'),water=('12','Kruunuvuorensilta'))
CONTROLS = dict(board=('W','Walk aboard'),aisle=('Q','Take the controls'),power=('W','Accelerate'))


@lru_cache(None)
def font(size,weight=750,face='Manrope'):
    f = ImageFont.truetype(str(ROOT/f'web/identity/fonts/{face}.ttf'),size)
    f.set_variation_by_axes([weight])
    return f


def titles(name):
    if name not in {*STOPS,*CONTROLS,'east','sky'}:
        return
    layer = Image.new('RGBA',SIZE)
    draw = ImageDraw.Draw(layer)
    def label(x,y,text,size,weight=750,fill=PAPER,anchor='lm',face='Manrope'):
        draw.text((x,y),text,font=font(size,weight,face),fill=fill,anchor=anchor)
    def route(line,x,y):
        draw.rounded_rectangle((x,y-38,x+108,y+38),radius=15,fill=SEA if line=='15' else '#ffcf5c')
        label(x+54,y-1,line,54,800,INK,'mm')
    if name in CONTROLS:
        key,words = CONTROLS[name]
        length = round(font(45).getlength(words))
        draw.rounded_rectangle((108,98,252+length,190),radius=17,fill=INK)
        draw.rounded_rectangle((121,111,187,177),radius=10,fill=PAPER)
        label(154,142,key,43,800,INK,'mm')
        label(211,142,words,45)
        return layer
    if name=='sky':
        layer.paste((3,26,38,151),(0,0,*SIZE))
        draw.line((890,286,1030,286),fill=SEA,width=10)
        label(960,426,'RATIKKA',193,800,anchor='mm')
        label(960,608,'Play in your browser',58,650,PAPER,'mm')
        label(960,724,'ratikka.emiliarepo.dev',91,800,SEA,'mm')
        label(960,943,'Music   Aamun puolella     /     Map data © OpenStreetMap contributors',42,550,
              PAPER,'mm','Finlandica')
        return layer
    for y in range(1080):
        alpha = int(224*np.clip((y-520)/510,0,1)**1.25)
        draw.line((0,y,1920,y),fill=(0,22,32,alpha))
    if name=='east':
        route('15',116,741)
        label(251,739,'Itäkeskus',56)
        label(108,857,'West to Espoo',110,800)
        label(116,970,'The stop announcement uses an AI-generated voice.',49,600,PAPER,'lm','Finlandica')
    else:
        line,text = STOPS[name]
        route(line,116,912)
        label(251,907,text,74,800)
    return layer


def picture(frame,layer,sh,i):
    if layer is None:
        return frame
    t = i/FPS
    name = sh['name']
    duration = sh['seconds']
    start = .12 if name!='aisle' else 1.65
    end = duration-.18
    if name=='sky':
        start,end=.22,duration+1
    fade = min(1,max(0,(t-start)/.38),max(0,(end-t)/.32))
    if name=='east':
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
                    *common,'-preset','fast','-crf','21','-maxrate','5200k','-bufsize','10400k',
                    '-c:a','copy',SHARE],check=True)


if __name__ == '__main__':
    stills()
    if '--proof' not in sys.argv:
        encode()
