"""Decode each edition, check cadence and sound, and make the review assets."""
import json
import re
import subprocess
from PIL import Image
import numpy as np
from cut import MASTER, SHARE, OUT, shots, FPS
from mix import RATE, decode


def inspect(path):
    probe = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams',
                                               '-of','json',path]))
    video,audio = probe['streams']
    count = sum(x['frames'] for x in shots)
    assert video['codec_name']=='h264' and video['avg_frame_rate']==f'{FPS}/1'
    assert (video['width'],video['height'])==((1920,1080) if path==MASTER else (1280,720))
    assert video['color_space']=='bt709' and video['pix_fmt']=='yuv420p'
    assert audio['codec_name']=='aac' and audio['channels']==2 and audio['sample_rate']=='48000'
    assert abs(float(audio['duration'])-count/FPS)<.05
    print(path.name,count,video['duration'],audio['duration'])
    # Preserve the timestamps for the cadence test, decode both streams in full.
    run = subprocess.run(['ffmpeg','-hide_banner','-xerror','-nostats','-i',path,
                          '-map','0:v','-vf','scale=160:90,format=gray,showinfo','-fps_mode','passthrough',
                          '-f','rawvideo','-','-map','0:a','-af','ebur128=peak=true','-f','null','-'],
                         check=True,capture_output=True)
    log = run.stderr.decode()
    stamps = np.array(re.findall(r'pts_time:([\d.]+)',log),float)
    assert len(stamps)==count and np.max(np.abs(stamps-np.arange(count)/FPS))<.001
    summary = log.split('Summary:')[-1]
    print('\n'.join(line for line in summary.splitlines() if line.strip().startswith(('I:', 'Peak:', 'LRA:'))))
    assert -18<float(re.search(r'I:\s+(-?[\d.]+)',summary)[1])<-14
    assert float(re.search(r'Peak:\s+(-?[\d.]+)',summary)[1])<0
    # Confirm the complete bilingual clip is present over the ducked score.
    call = decode('speech/stops/H0026.mp3').mean(1)
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-ss','62.65',
                                   '-ac','1','-ar',str(RATE),'-f','f32le','-'])
    spoken = np.frombuffer(raw,'<f')[:len(call)]
    similarity = np.corrcoef(call,spoken)[0,1]
    print('Announcement correlation',similarity)
    assert similarity>.85
    frames = np.frombuffer(run.stdout,np.uint8).reshape(count,90,160)
    assert frames.mean((1,2)).min()>12 and frames.std((1,2)).min()>5
    print('Minimum luma and contrast',frames.mean((1,2)).min(),frames.std((1,2)).min())
    start = 0
    for shot in shots:
        if start:
            cut = abs(frames[start].astype(float)-frames[start-1]).mean()
            print('Cut at',start/FPS,'s, mean change',round(cut,2))
            assert cut>5,shot['name']
        end = start+shot['frames']
        change = np.diff(frames[start:end].astype(float),axis=0)
        delta = abs(change).mean((1,2))
        # Screen for frame-wide flashes as well as a stuck camera.
        reversal = (change[1:]*change[:-1]<-45**2).mean((1,2))
        assert reversal.max()<.12, (shot['name'],reversal.max())
        print(shot['name'],np.round(np.percentile(delta,[0,50,100]),3),int(np.argmax(delta)))
        assert delta.min()>0 and delta.max()<35
        start = end


def proofs():
    marks = []
    start = 0
    for sh in shots:
        marks.append(start+round(sh['frames']*dict(window=.83,stairs=.7,headlights=.59,friends=.85).get(sh['name'],.5)))
        start += sh['frames']
    select = '+'.join(f'eq(n\\,{i})' for i in marks)
    subprocess.run(['ffmpeg','-v','error','-y','-i',MASTER,'-vf',
                    f'select={select},scale=480:270:flags=lanczos,tile=3x6',
                    '-frames:v','1','-q:v','2',OUT/'contact.jpg'],check=True)
    subprocess.run(['ffmpeg','-v','error','-y','-ss','4.65','-i',MASTER,
                    '-frames:v','1',OUT/'poster.png'],check=True)
    assert Image.open(OUT/'contact.jpg').size==(1440,1620)
    assert Image.open(OUT/'poster.png').size==(1920,1080)


if __name__ == '__main__':
    inspect(MASTER)
    inspect(SHARE)
    proofs()
