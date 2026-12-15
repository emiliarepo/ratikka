"""One continuous 30 fps master from the original tram and Metro camera takes."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import re
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'build/journey'
FPS = 30
MASTER = OUT/'RATIKKA-Helsinki-by-Rail.mp4'
SHARE = OUT/'RATIKKA-Helsinki-by-Rail-720p.mp4'


def source(name):
    # The two original editors import their own shot list as 'shoot'.
    folder = ROOT/'cinema'/name
    for part in ('shoot', 'cut'):
        spec = importlib.util.spec_from_file_location(part, folder/(part+'.py'))
        module = importlib.util.module_from_spec(spec)
        sys.modules[part] = module
        spec.loader.exec_module(module)
    return module


def mix(west,metro):
    # The line 12 skyline holds until second 80. The tram score rings out
    # beneath the matching tram in the square, then yields to the M300.
    cmd = ['ffmpeg','-y','-loglevel','error','-i',west.OUT/'master.wav',
           '-i',metro.OUT/'master.wav','-filter_complex',
           'acrossfade=d=4:c1=qsin:c2=qsin','-ar','48000','-c:a','pcm_s24le',OUT/'mix.wav']
    subprocess.run(cmd,check=True)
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
    west,metro = source('espoo'),source('metro')
    mix(west,metro)
    options = ['-c:v','libx264','-preset','fast','-threads','6','-pix_fmt','yuv420p',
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
                count = 80*FPS-frames if name=='sky' else shot['frames']
                layer = None if name=='sky' else unit.titles(name,combined=True)
                for i in range(count):
                    with Image.open(unit.OUT/'frames'/name/f'{i:04}.jpg') as raw:
                        picture = unit.picture(raw,layer,shot,i)
                        if frames==57:
                            picture.save(OUT/'poster.png')
                        encoder.stdin.write(picture.tobytes())
                    frames += 1
        encoder.stdin.close()
        assert encoder.wait()==0 and frames==176*FPS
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
    assert video['avg_frame_rate']=='30/1' and int(video['nb_frames'])==5280
    assert audio['codec_name']=='aac' and abs(float(audio['duration'])-176)<.05
    run = subprocess.run(['ffmpeg','-nostats','-xerror','-i',file,'-map','0:v','-vf','scale=160:90',
                          '-pix_fmt','gray','-f','rawvideo','-','-map','0:a','-af','ebur128=peak=true',
                          '-f','null','-'],capture_output=True,check=True)
    log = run.stderr.decode().split('Summary:')[-1]
    level,peak = [float(re.search(key+r':\s+(-?[\d.]+)',log)[1]) for key in ('I','Peak')]
    frames = np.frombuffer(run.stdout,np.uint8).reshape(5280,90,160)
    print(file.name,'loudness',level,'true peak',peak,'min luma',frames.mean((1,2)).min(),flush=True)
    assert -17<level<-15 and peak<-.5
    assert frames.mean((1,2)).min()>12 and frames.std((1,2)).min()>5
    for code,start in [('E0772',54.48),('H0026',142.65)]:
        call = sound(ROOT/'web/audio/speech/stops'/(code+'.mp3'))
        corr = np.corrcoef(call,sound(file,start)[:len(call)])[0,1]
        print(code,corr,flush=True)
        assert corr>.85


def sheet():
    contact = Image.new('RGB',(4*384,4*216))
    for i,second in enumerate([2,10,20,36,55,66,74,79,81,91,105,117,143,154,165,172]):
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
