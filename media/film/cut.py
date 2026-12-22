"""Edit Yli veden from the deterministic city takes and the physical-lighting insert."""
import argparse
import base64
import gzip
import json
import re
import subprocess
from pathlib import Path
from shoot import FILM, ROOT, FPS, chromium

# Source name, first frame, duration in frames, optional title.
CUT = [
    ('depot',0,96,None),
    ('lights',0,96,None),
    ('steeple',15,48,None),
    ('square',24,48,None),
    ('over',0,96,'network'),
    ('sun',8,60,'Drive'),
    ('curve',40,36,None),
    ('oldcab',20,48,None),
    ('trees',14,48,None),
    ('doors',10,48,None),
    ('x54',4,48,'Ride'),
    ('pubstreet',23,48,None),
    ('cafe',21,48,None),
    ('canal',22,48,None),
    ('walk',17,48,'Explore'),
    ('copper',36,48,None),
    ('night',23,48,None),
    ('rain',29,48,None),
    ('snow',43,48,None),
    ('evening',14,48,None),
    ('swirl',10,48,None),
    ('sea',19,96,None),
    ('bay',0,144,'end'),
]
TOTAL=sum(row[2] for row in CUT)
assert TOTAL==58*FPS
TRACK='yli-veden.wav'
MASTER='RATIKKA-trailer.mp4'


def uri(data,kind):
    return 'data:'+kind+';base64,'+base64.b64encode(data).decode()


def titles():
    identity=ROOT/'web/identity'
    fonts={face:uri((identity/'fonts'/(face+'.ttf')).read_bytes(),'font/ttf')
           for face in ['Manrope','Finlandica']}
    svg=(identity/'ratikka.svg').read_text().replace('viewBox=', 'width="1884" height="448" viewBox=')
    mark=uri(svg.encode(),'image/svg+xml')
    with gzip.open(ROOT/'web/city/paths.rc') as f:
        paths=json.load(f)['routes']
    # Use one actual alignment per numbered line. Thin the points only
    # after packing so the two ends of each path stay in the picture.
    lines=[]
    for number in range(1,14):
        route=paths[str(number)+'-0']
        points=route['points']
        line=[[x,z] for x,_,z in points[::5]]
        line.append([points[-1][0],points[-1][2]])
        lines.append(line)
    out=FILM/'type'
    out.mkdir(exist_ok=True,parents=True)
    with chromium() as client:
        page=client.new_page()
        page.evaluate((ROOT/'media/film/captions.js').read_text(),dict(mark=mark,fonts=fonts,lines=lines))
        blank=base64.b64decode(page.evaluate("frame('end',0,0)"))
        (out/'blank.png').write_bytes(blank)
        for _,_,length,key in CUT:
            if not key:continue
            for i in range(length):
                payload=page.evaluate('([tag,t,len])=>frame(tag,t,len)',[key,i/FPS,length/FPS])
                (out/f'{key}{i:04d}.png').write_bytes(base64.b64decode(payload))
            print('Set',key,length,flush=True)


def playlist(rough=False):
    from PIL import Image, JpegImagePlugin
    frames=[]
    layout=None
    overlays=[]
    for name,start,length,title in CUT:
        base=FILM/'frames'/name
        for offset in range(length):
            frame=base/f'{start+offset:04d}.jpg'
            if not frame.is_file() and rough and name=='depot':
                frame=sorted(base.glob('0???.jpg'))[-1]
            if not frame.is_file():raise FileNotFoundError(frame)
            # Mixing 4:4:4 and 4:2:0 JPEGs resets FFmpeg's filter graph,
            # including the presentation clock, halfway through the film.
            with Image.open(frame) as picture:
                current=(picture.size,JpegImagePlugin.get_sampling(picture))
            if layout is None:
                layout=current
            if current!=layout:
                raise ValueError(f'Inconsistent JPEG sampling or resolution at {frame}: {current}, expected {layout}')
            frames.append(frame)
            overlays.append(FILM/'type'/(f'{title}{offset:04d}.png' if title else 'blank.png'))
    # One concat entry per still. Reset both input clocks to the film rate
    # before compositing. No 25-to-24 drop or duplication at cut points.
    for name,sequence in [('picture',frames),('captions',overlays)]:
        (FILM/(name+'.ffconcat')).write_text('ffconcat version 1.0\n'+''.join(
            "file '"+str(frame.relative_to(FILM))+"'\nduration 0.040\n" for frame in sequence))


def loudness():
    filters='loudnorm=I=-14:TP=-1.5:LRA=10'
    command=['ffmpeg','-hide_banner','-nostats','-i',TRACK,'-af',filters+':print_format=json',
             '-f','null','-']
    stats=subprocess.run(command,cwd=FILM,capture_output=True,check=True,text=True).stderr
    measured=json.loads(re.search(r'\{[^{}]+"input_i"[^{}]+\}',stats)[0])
    return (filters+':measured_I='+measured['input_i']+':measured_TP='+measured['input_tp']+
            ':measured_LRA='+measured['input_lra']+':measured_thresh='+measured['input_thresh']+
            ':offset='+measured['target_offset']+':linear=true:print_format=summary,aresample=48000')


def edit(rough):
    playlist(rough)
    out=FILM/'assembly.mp4' if rough else ROOT/'build'/MASTER
    out.parent.mkdir(exist_ok=True,parents=True)
    target=out.with_suffix('.partial.mp4')
    command=['ffmpeg','-hide_banner','-loglevel','warning','-nostats','-y']
    for name in ['picture','captions']:
        command+=['-threads','2','-f','concat','-safe','0','-i',name+'.ffconcat']
    width=960 if rough else 1920
    graph=(f'[0:v]settb=1/{FPS},setpts=N,scale={width}:-2:in_range=pc:out_range=tv:out_color_matrix=bt709,'
           'format=yuv420p,eq=saturation=1.045:contrast=1.018:brightness=-.004[film];'
           f'[1:v]settb=1/{FPS},setpts=N,scale={width}:-2:out_color_matrix=bt709,format=yuva420p[type];'
           f'[film][type]overlay=shortest=1:format=yuv420,fade=in:s=0:n=9,'
           f'fade=out:s={TOTAL-20}:n=19,setsar=1[v]')
    command+=['-i',TRACK,'-filter_complex_threads','3','-filter_complex',graph,
              '-map','[v]','-map','2:a','-r',str(FPS),'-fps_mode','cfr','-t','58',
              '-c:v','libx264','-threads','5','-crf','20' if rough else '16',
              '-preset','veryfast' if rough else 'slow','-pix_fmt','yuv420p',
              '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
              '-af',loudness(),'-c:a','aac','-b:a','256k','-movflags','+faststart',
              '-metadata','title=RATIKKA | Helsinki Tram Simulator',
              '-metadata','comment=Original score — Yli veden. Play at https://ratikka.emialis.chatgpt.site/',
              str(target)]
    subprocess.run(command,check=True,cwd=FILM)
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',target]))
    video,audio=meta['streams']
    assert int(video['nb_frames'])==TOTAL and video['r_frame_rate']=='24/1'
    assert video['width']==width and video['height']==width*9//16
    assert abs(float(audio['duration'])-TOTAL/FPS)<.025
    target.replace(out)
    print(out,TOTAL,'frames',audio['sample_rate'],'Hz',out.stat().st_size,'bytes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reuse-titles',action='store_true')
    parser.add_argument('--rough',action='store_true',help='half-size timing review while Cycles is rendering')
    parser.add_argument('--titles-only',action='store_true')
    args=parser.parse_args()
    if not args.reuse_titles:titles()
    if not args.titles_only:edit(args.rough)
