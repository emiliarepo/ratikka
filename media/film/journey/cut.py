"""A two-part 30 fps edit with fresh Metro takes and a shared soundtrack."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import re
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT/'build/journey'
FPS = 30
MASTER = OUT/'RATIKKA-Helsinki-by-Rail.mp4'
SHARE = OUT/'RATIKKA-Helsinki-by-Rail-720p.mp4'


def source(name, editor='cut'):
    # The two original editors import their own shot list as 'shoot'.
    folder = ROOT/'media/film'/name
    for part in ('shoot', editor):
        spec = importlib.util.spec_from_file_location(part, folder/(part+'.py'))
        module = importlib.util.module_from_spec(spec)
        sys.modules[part] = module
        spec.loader.exec_module(module)
    return module


RATE = 48000
SECONDS = 117
CALLS = [('E0772',32.4),('H0026',93.65)]
TRAM = dict(east=4,board=3.9,aisle=3.4,power=2.5,viikki=2.5,heifer=2.5,wood=2.2,river=2.8,
            trees=2,portal=2.3,out=2.2,west=1.9,campus=4.1,studio=2.4,coast=2.9,city=2.4,water=3.4,sky=4.5)


def tram_shots(west):
    cursor = 0
    for shot in west.shots:
        name = shot['name']
        count = round(TRAM[name]*FPS)
        extra = shot['frames']-count
        assert extra>=0
        trim = 0 if name in ('east','board','campus','sky') else extra//2
        yield dict(shot,seconds=TRAM[name],frames=count,trim=trim,sound=cursor+trim)
        cursor += shot['frames']


def mix(west,metro):
    from scipy.io import wavfile
    mixer = source('metro','mix')
    mixer.OUT,mixer.shots = OUT,metro.shots
    mixer.render()
    samples = RATE//FPS
    running = np.fromfile(west.OUT/'running.f32','<f').reshape(-1,2)
    clips = []
    ramp = np.linspace(0,1,round(.015*RATE))[:,None]
    for shot in west.shots:
        i = shot['sound']*samples
        part = running[i:i+shot['frames']*samples].copy()
        part[:len(ramp)] *= ramp
        part[-len(ramp):] *= ramp[::-1]
        clips.append(part*1.15)
    join = sum(map(len,clips))
    train = np.fromfile(OUT/'running.f32','<f').reshape(-1,2)
    track = np.concatenate([*clips,train*.95])
    assert len(track)==SECONDS*RATE and join==round(51.9*RATE)
    # Keep both instrumental phrases intact over the rapid cuts.
    blend = np.linspace(0,np.pi/2,4*RATE)[:,None]
    left,right = join-2*RATE,join+2*RATE
    end = round(102.45*RATE)
    dawn = mixer.decode('tracks/dawn.mp3')[:right].copy()
    arcade = mixer.decode('tracks/arcade.mp3')[end-(len(track)-left):end].copy()
    dawn[left:] *= np.cos(blend)
    arcade[:len(blend)] *= np.sin(blend)
    track[:right] += dawn
    track[left:] += arcade
    for code,start in CALLS:
        voice = mixer.decode('speech/stops/'+code+'.mp3')
        i = round(start*RATE)
        j = i+len(voice)
        fade = np.linspace(1,.17,RATE//2)[:,None]
        track[i-len(fade):i] *= fade
        track[i:j] *= .17
        track[i:j] += voice*1.22
        track[j:j+len(fade)] *= fade[::-1]
    track[-round(2.2*RATE):] *= np.linspace(1,0,round(2.2*RATE))[:,None]
    wavfile.write(OUT/'mix.wav',RATE,track)
    base = ['ffmpeg','-nostats','-y','-i',OUT/'mix.wav','-af']
    filt = 'loudnorm=I=-16:LRA=12:TP=-1.8'
    log = subprocess.run(base+[filt+':print_format=json','-f','null','-'],
                         check=True,capture_output=True,text=True).stderr
    data = json.loads(log[log.rindex('{'):log.rindex('}')+1])
    for param in ('I','LRA','TP','thresh'):
        filt += ':measured_'+param+'='+data['input_'+param.lower()]
    filt += ':offset='+data['target_offset']+':linear=true'
    subprocess.run(base+[filt,'-ar','48000','-c:a','pcm_s24le',OUT/'master.wav'],
                   check=True,capture_output=True)


def edit():
    from capture import shots
    west,metro = source('espoo'),source('metro')
    west.shots = list(tram_shots(west))
    metro.shots,metro.OUT = shots,OUT
    mix(west,metro)
    options = ['-c:v','libx264','-preset','veryfast','-threads','8','-pix_fmt','yuv420p',
               '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
               '-movflags','+faststart']
    command = ['ffmpeg','-loglevel','error','-y','-f','rawvideo','-s','1920x1080',
               '-pix_fmt','rgb24','-r','30','-i','-','-i',OUT/'master.wav',
               '-vf','scale=out_color_matrix=bt709:out_range=tv',*options,
               '-crf','16','-c:a','aac','-b:a','224k',MASTER]
    frames = 0
    with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
        for unit in (west,metro):
            for shot in unit.shots:
                name = shot['name']
                print(frames,name,flush=True)
                count = shot['frames']
                layer = None if name=='sky' else unit.titles(name,combined=True)
                for i in range(count):
                    with Image.open(unit.OUT/'frames'/name/f"{i+shot.get('trim',0):04}.jpg") as raw:
                        picture = unit.picture(raw,layer,shot,i)
                        if frames==57:
                            picture.save(OUT/'poster.png')
                        encoder.stdin.write(picture.tobytes())
                    frames += 1
        encoder.stdin.close()
        assert encoder.wait()==0 and frames==SECONDS*FPS
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',MASTER,'-vf','scale=1280:720:flags=lanczos',
                    *options,'-crf','23','-maxrate','5200k','-bufsize','10400k','-c:a','copy',SHARE],check=True)


def sound(file,start=None):
    command = ['ffmpeg','-v','error','-i',file]
    if start is not None:
        command += ['-ss',str(start),'-t','6']
    raw = subprocess.check_output(command+['-ac','1','-ar','48000','-f','f32le','-'])
    return np.frombuffer(raw,'<f')


def verify(file,size):
    video,audio = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams',
                                                    '-of','json',file]))['streams']
    assert video['codec_name']=='h264' and int(video['width'])==size
    assert video['avg_frame_rate']=='30/1' and int(video['nb_frames'])==SECONDS*FPS
    assert audio['codec_name']=='aac' and abs(float(audio['duration'])-SECONDS)<.05
    run = subprocess.run(['ffmpeg','-nostats','-xerror','-i',file,'-map','0:v','-vf','scale=160:90',
                          '-pix_fmt','gray','-f','rawvideo','-','-map','0:a','-af','ebur128=peak=true',
                          '-f','null','-'],capture_output=True,check=True)
    log = run.stderr.decode().split('Summary:')[-1]
    level,peak = [float(re.search(key+r':\s+(-?[\d.]+)',log)[1]) for key in ('I','Peak')]
    frames = np.frombuffer(run.stdout,np.uint8).reshape(SECONDS*FPS,90,160)
    print(file.name,'loudness',level,'true peak',peak,'min luma',frames.mean((1,2)).min(),flush=True)
    assert SECONDS<=120
    luma = frames.mean((1,2))
    flick = np.abs(luma[1:-1]-(luma[2:]+luma[:-2])/2)
    assert np.max(flick)<45,('flash',flick.argmax()+1)
    print('peak isolated brightness change',round(flick.max(),2),flush=True)
    assert -17<level<-15 and peak<-.5
    assert frames.mean((1,2)).min()>12 and frames.std((1,2)).min()>5
    for code,start in CALLS:
        call = sound(ROOT/'web/audio/speech/stops'/(code+'.mp3'))
        corr = np.corrcoef(call,sound(file,start)[:len(call)])[0,1]
        print(code,corr,flush=True)
        assert corr>.85


def sheet():
    contact = Image.new('RGB',(4*384,6*216))
    for i,second in enumerate([2,6,10,13,16,22,29,34,41,46,50,53,56,60,64,67,71,77,82,94,100,105,110,115]):
        raw = subprocess.check_output(['ffmpeg','-v','error','-ss',str(second),'-i',SHARE,
                                       '-frames:v','1','-vf','scale=384:216','-pix_fmt','rgb24','-f','rawvideo','-'])
        contact.paste(Image.frombytes('RGB',(384,216),raw),(384*(i%4),216*(i//4)))
    contact.save(OUT/'contact.jpg',quality=92)


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    if '--verify' not in sys.argv:
        edit()
    verify(MASTER,1920)
    verify(SHARE,1280)
    sheet()
