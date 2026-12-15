"""Reproduce the game sound engine, then lay the waltz and station call over it."""
import base64
import json
import subprocess
import numpy as np
from scipy.io import wavfile
from shoot import OUT, HERE, ROOT, shots, serve, chromium, FPS

RATE = 48000


def render():
    automation = []
    for shot in shots:
        frames = json.loads((OUT/'frames'/shot['name']/'sound.json').read_text())
        assert len(frames) == shot['frames']
        if shot.get('live'):
            assert frames[0]['view']=='walk' and frames[-1]['view']=='saloon'
            assert frames[-1]['stock']=='x54' and frames[-1]['doors']>.9
        if shot.get('take'):
            assert frames[0]['view']=='cab' and frames[-1]['speed']>frames[0]['speed']
        if shot.get('stock'):
            assert frames[0]['stock']==shot['stock']
        automation.extend(frames)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page()
        p.goto(url+'/audio/index.js')
        length = p.evaluate((HERE/'sound.js').read_text(),dict(automation=automation,fps=FPS))
        with (OUT/'running.f32').open('wb') as out:
            for start in range(0,length,49152):
                chunk = p.evaluate('i=>btoa(String.fromCharCode(...new Uint8Array(pcm.buffer.slice(i,i+49152))))',start)
                out.write(base64.b64decode(chunk))


def decode(name):
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',ROOT/'web/audio'/name,
                                   '-ar',str(RATE),'-ac','2','-f','f32le','-'])
    return np.frombuffer(raw,'<f').reshape(-1,2)


def envelope(times, points):
    return np.interp(times,*zip(*points))[:,None]


def mix():
    game = np.fromfile(OUT/'running.f32','<f').reshape(-1,2)
    assert len(game) == sum(x['frames'] for x in shots)*RATE//FPS
    t = np.arange(len(game))/RATE
    cue = decode('tracks/dawn.mp3')
    # Resolve the C7 at the end of bar 16 directly to the final two bars in F.
    skip = round(sum([4.73,4.58,4.72,4.9,4.8,5.13])*RATE)
    blend = envelope(t,[(72.36,0),(72.68,1)])
    score = cue[:len(t)]*(1-blend)+cue[skip:skip+len(t)]*blend
    voice = decode('speech/stops/E0772.mp3')
    for name,signal in [('running',game),('score',score),('call',voice)]:
        print(name,'peak and RMS dB',20*np.log10([np.abs(signal).max(),np.sqrt(np.mean(signal**2))]))
    track = score*envelope(t,[(0,1),(53.6,1),(54.35,.2),(57.68,.2),(58.7,1),(81,1),(84,0)])
    track += game*2.15*envelope(t,[(0,.8),(8,.8),(10,.43),(14,.43),(15,.75),(17,.5),(53,.5),
                              (54,.23),(57.8,.23),(59,.6),(74,.65),(81,.5),(84,0)])
    start = round(54.48*RATE)
    track[start:start+len(voice)] += voice*1.22
    wavfile.write(OUT/'mix.wav',RATE,track.astype('f'))
    command = ['ffmpeg','-v','info','-nostats','-y','-i',OUT/'mix.wav','-af']
    norm = 'loudnorm=I=-16:LRA=12:TP=-1.8'
    stats = subprocess.run(command+[norm+':print_format=json','-f','null','-'],
                           check=True,capture_output=True,text=True).stderr
    data = json.loads(stats[stats.rindex('{'):stats.rindex('}')+1])
    print(data)
    for param in ('I','LRA','TP','thresh'):
        norm += ':measured_'+param+'='+data['input_'+param.lower()]
    norm += ':offset='+data['target_offset']+':linear=true'
    subprocess.run(command+[norm,'-ar',str(RATE),'-c:a','pcm_s24le',OUT/'master.wav'],check=True,capture_output=True)


if __name__ == '__main__':
    render()
    mix()
