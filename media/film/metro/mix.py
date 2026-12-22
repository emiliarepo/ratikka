"""Reproduce the game sound engine, then lay Holvikäytävä and station call over it."""
import base64
import json
import subprocess
import numpy as np
from scipy.io import wavfile
from shoot import OUT, ROOT, shots, serve, chromium, FPS

RATE = 48000


def render():
    automation = []
    for shot in shots:
        frames = json.loads((OUT/'frames'/shot['name']/'sound.json').read_text())
        if shot['view']=='street':
            frames = [None]*shot['frames']
        assert len(frames)==shot['frames']
        automation.extend(frames)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page()
        p.route('**/studio',lambda r:r.fulfill(content_type='text/html',body="""
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        p.goto(url+'/studio')
        p.route('**/sound.mjs',lambda r:r.fulfill(path=OUT/'media/film/metro/sound.mjs',content_type='text/javascript'))
        length = p.evaluate("async a=>(await import('/sound.mjs')).render(...a)",[automation,FPS])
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
    # Start on bar two and let the last chord ring through the street cut.
    cue = decode('tracks/arcade.mp3')
    skip = round(6.45*RATE)
    score = cue[skip:skip+len(t)]
    voice = decode('speech/stops/H0026.mp3')
    for name,signal in [('running',game),('score',score),('call',voice)]:
        print(name,'peak and RMS dB',20*np.log10([np.abs(signal).max(),np.sqrt(np.mean(signal**2))]))
    track = score*envelope(t,[(0,0),(.38,1),(61.8,1),(62.46,.17),(65.2,.17),(66.4,1),(93,1),(96,0)])
    track += game*1.65*envelope(t,[(11,0),(11.7,.75),(34,.75),(38,.48),(61,.55),
                                  (62.46,.15),(65.2,.15),(66.5,.58),(87.3,.65),(88,0)])
    start = round(62.65*RATE)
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
    rendered = OUT/'rendered.wav'
    subprocess.run(command+[norm,'-ar',str(RATE),'-c:a','pcm_s24le',rendered],check=True,capture_output=True)
    rendered.replace(OUT/'master.wav')


if __name__ == '__main__':
    render()
    mix()
