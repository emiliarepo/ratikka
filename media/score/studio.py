"""Small acoustic ensemble. All excitation, instrument bodies and room made here."""
import os
for variable in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ[variable] = '1'

import re
import subprocess
from pathlib import Path
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 32000
OUT = Path(__file__).resolve().parents[2] / '.local' / 'score'
FF = os.environ.get('FFMPEG', 'ffmpeg')


def pitch(name):
    return 12 * (1 + int(name[-1])) + 'C D EF G A B'.index(name[0]) + name.count('#') - name.count('b')


def filt(x, freq, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=RATE, output='sos'), x)


def curve(t, *points):
    return np.interp(t, *zip(*points))


def noise(rng, n, band):
    x = filt(rng.standard_normal(n), band, 'bandpass')
    return x / np.std(x)


def strike(rng, key, hz, hold, v, part):
    # Coupled strings lose energy quickly in phase, then beat in the aftersound.
    bass, wire = part == 'b', part == 'k'
    t = np.arange(round((hold + (1.7 if wire else .83)) * RATE)) / RATE
    y = np.zeros_like(t)
    stiffness = .000055 if wire else .00019 if bass else .000105 + .000003 * abs(key-56)
    pos = rng.uniform(.145, .212) if wire or bass else .128 + .006*np.sin(key)
    detune = hz * (.00165 + .00036*np.cos(key)) if not bass else 0
    attack = .00135 if wire else .011 if bass else .0043
    for h in range(1, min(29, int(11000/hz)+1)):
        f = h * hz * np.sqrt((1 + stiffness*h*h)/(1 + stiffness))
        # Strike point, felt hardness and soundboard resonances.
        a = np.sin(np.pi*h*pos) / (np.sin(np.pi*pos) * h**(1.19 if wire else 1.53))
        a *= (1 + .21*np.sin(f/59) + .13*np.cos(f/22))
        a *= np.exp(-f / ((1100 if bass else 4100 if wire else 2050)*(.37+v)))
        life = (1.15 if bass else 3.75 if wire else 3.15)/(1 + f/1150 + .155*(h-1))
        n = min(len(t), int(8*life*RATE))
        u = t[:n]
        phase = 2*np.pi*f*u + rng.normal(0, .17)
        if bass or wire:
            phase += (1-np.exp(-u*16))*f*(.004 if bass else .00115)
        tail = np.exp(-u/life)
        # The upper modes speak briefly through the felt. A soft note
        # excites much less of this short bright component than a strong one.
        edge = min(1.0, (f/1800)**2) * v * (1 if wire else 2.6)
        tone = np.sin(phase)*(.46*tail**2 + .28*tail + edge*np.exp(-u*16))
        tone += .26*tail*np.sin(phase + (2*np.pi*detune*h)*u)
        y[:n] += a*tone
    y *= (1-np.exp(-t/attack))*np.exp(-np.maximum(t-hold, 0)*(5 if wire else 11))
    # Finger, key and soundboard before the pitched attack.
    n = min(len(t), RATE//3)
    u = t[:n]
    click = .063*noise(rng, n, [340, 5600 if wire else 3100])*np.exp(-u*84)
    knock = .115*noise(rng, n, [78, 340])*np.exp(-u*34)
    y[:n] += (click + knock)*np.minimum(1, u*1200)
    if not (wire or bass):
        # Slight return of the damper and key bed under the dying note.
        i = round(hold*RATE)
        y[i:i+n] += .15*knock*np.minimum(1, u*180)
    return y * v**1.32 * (1.03 if wire else 1.22 if bass else 1)


def sustain(rng, hz, hold, v, airy):
    # Three independent bows. Wavering bow pressure, slow drift and a late vibrato.
    t = np.arange(round((hold+1.6)*RATE))/RATE
    y = np.zeros_like(t)
    for detune in [-.0032, .0003, .003]:
        drift = np.linspace(0, t[-1], int(t[-1]*3)+2)
        speed = 1 + detune + np.interp(t, drift, rng.normal(0, .00115, len(drift)))
        speed += .0021*np.sin(2*np.pi*rng.uniform(4.4, 5.2)*t)*np.minimum(t, 1)
        speed -= .006*np.exp(-t*9)
        phase = (hz/RATE)*np.cumsum(speed) + rng.random()
        pressure = np.interp(t, drift, rng.uniform(.64, 1, len(drift)))
        x = np.zeros_like(t)
        for h in range(1, 5 if airy else 15):
            f = h*hz
            weight = np.interp(f, [80,240,490,700,1100,1700,2600,4500],
                               [.7,1,.75,1.3,.51,.73,.32,0])
            x += weight*np.sin((2*np.pi*h)*phase + rng.random()) / h**(1.86 if airy else 1.17)
        y += pressure*x
    y += .072*noise(rng,len(t), [550, 2700])
    rise = min(hold*.65, 2.45 if airy else 1.45)
    shape = curve(t, (0,0), (rise,1), (hold,.82), (hold+1.59,0))
    return y * np.sin(shape*np.pi/2)**2 * v * (.36 if airy else .41)


def room(rng, channel, decay):
    t = np.arange(round(decay*RATE))/RATE
    # Diffuse late field. Treble dies away earlier than low mids.
    ir = sum(filt(rng.standard_normal(len(t)), cut)*np.exp(-t*rate/decay)
             for cut,rate in [(710,6.8), (3200,10), (8200,18)])
    ir *= np.clip((t-.026)/.074,0,1)
    ir *= .84/np.linalg.norm(ir)
    for i, ms in enumerate([13,19,27,34,48,53,71,82]):
        ir[round((ms+rng.uniform(-2,2))*RATE/1000)] += (-1)**(i+channel)*.22*np.exp(-ms/75)
    return filt(ir, 125, 'highpass')


class Take:
    def __init__(self, seed, bars, beats, wet=.36, decay=4.4):
        self.rng = np.random.default_rng(seed)
        self.starts = np.cumsum([.23] + bars)
        self.beats, self.wet, self.decay = beats, wet, decay
        self.mix = np.zeros((round((self.starts[-1]+7)*RATE),2), dtype=np.float32)

    def play(self, part, index, line, gain=1):
        """Tokens are beat:pitch[+pitch]:hold:touch, beat zero is the downbeat."""
        start, end = self.starts[index:index+2]
        beat = (end-start)/self.beats
        for token in line.split():
            at, notes, length, touch = token.split(':')
            time = start + float(at)*beat + self.rng.normal(0,.019)
            for note in notes.split('+'):
                key = pitch(note)
                hz = 440 * 2**((key-69 + self.rng.normal(0,.008) + .000028*(key-60)**3)/12)
                v = float(touch)/100 * self.rng.uniform(.967,1.033)
                hold = float(length)*beat
                if part in ('s','a'):
                    y = sustain(self.rng, hz, hold, v, part=='a')
                else:
                    y = strike(self.rng, key, hz, hold, v, part)
                pan = dict(p=np.clip((key-60)*.015,-.29,.29), k=.36, b=-.1,s=-.33,a=.28)[part]
                pan += self.rng.uniform(-.09,.09)
                i = round(time*RATE)
                self.mix[i:i+len(y)] += y[:,None]*np.sqrt([1-pan,1+pan])*gain
                time += self.rng.uniform(.014,.045)

    def finish(self):
        send = self.mix.mean(axis=1)
        for c in range(2):
            x = self.mix[:,c]
            reflection = signal.oaconvolve(send, room(self.rng,c,self.decay).astype('f'))[:len(x)]
            x[:] = filt(x + self.wet*reflection, 52, 'highpass')
            # Give the broad low-mid swell a little less room in the cab.
            x -= .18*filt(x, [115, 345], 'bandpass', order=1)
        self.mix = self.mix[:-2*RATE]
        self.mix[-RATE*3:] *= np.linspace(1,0,RATE*3)[:,None]
        return self.mix


def measure(path):
    report = subprocess.run([FF,'-hide_banner','-nostats','-i',str(path),'-af',
                             'ebur128=peak=true','-f','null','-'],capture_output=True,
                            check=True,text=True).stderr.split('Summary:')[-1]
    return tuple(float(re.search(key+r'\s+([-\d.]+)', report)[1]) for key in ('I:', 'LRA:', 'Peak:'))


def master(name, title, take):
    OUT.mkdir(exist_ok=True,parents=True)
    target = -19 if name in ('menu','dawn') else -23
    music = take.finish()
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        wav, mp3 = Path(tmp)/'mix.wav', Path(tmp)/'track.mp3'
        wavfile.write(wav, RATE, music * (.86/np.max(np.abs(music))))
        level, _, peak = measure(wav)
        gain = min(target-level+.45, -1.65-peak)
        subprocess.run([FF,'-loglevel','error','-threads','1','-i',str(wav),'-af',
                        f'volume={gain}dB','-codec:a','libmp3lame','-b:a','160k',
                        '-metadata',f'title={title}','-metadata','album=RATIKKA',str(mp3)],check=True)
        stats = measure(mp3)
        print(name, title, len(music)/RATE, 'LUFS, LRA, dBTP',stats, flush=True)
        mp3.replace(OUT/(name+'.mp3'))
