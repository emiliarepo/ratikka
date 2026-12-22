"""Yli veden • an original, 28-bar variation on the first five notes of the RATIKKA title.
Use the game's string, piano and kantele instruments. The door hiss, rail ticks,
bell, percussion, motors, pads and sea wind are synthesized specifically for the cut.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'media/score'))
from studio import Take, pitch, RATE, noise, filt, curve, np, signal, wavfile

OUT = ROOT/'.local/dev/film'
F = RATE
TAU = np.pi*2
SECONDS = 58
rng = np.random.default_rng(411)
track = Take(18, [2.]*28, 4, .44, 4.7)
track.starts -= .187
# bass, close voicing, moving inner voice and a pickup for the next bar
harmony = [
    ('D2','A3+D4+E4','F#4','B4'), ('D2','A3+C#4+E4','F#4','A4'),
    ('G2','D3+A3+B3','D4','B3'), ('A2','E3+B3+D4','C#4','E4'),
    ('B2','F#3+B3+D4','A4','F#4'), ('G2','D3+G3+B3','A4','B4'),
    ('D2','A3+D4+F#4','E4','F#4'), ('A2','E3+A3+C#4','B4','A4'),
    ('B2','F#3+A3+D4','E4','F#4'), ('G2','D3+A3+B3','D4','G4'),
    ('D2','D3+F#3+A3','F#4','E4'), ('E2','A3+B3+E4','G4','A4'),
    ('F#2','C#4+E4+A4','A4','C#5'), ('G2','D4+F#4+B4','D5','A4'),
    ('D2','F#3+B3+D4','E4','A4'), ('A2','E3+A3+D4','E4','C#4'),
    ('G2','B3+D4+G4','B4','A4'), ('A2','A3+C#4+E4','F#4','E4'),
    ('B2','F#3+B3+D4','E4','F#4'), ('D2','A3+C#4+F#4','A4','C#5'),
    ('G2','D3+A3+B3','D4','G4'), ('E2','G3+B3+D4','G4','A4'),
    ('B2','F#3+B3+D4','A4','F#4'), ('A2','E3+A3+C#4','E4','B4'),
    ('G2','D3+G3+B3','A4','D5'), ('A2','E3+A3+D4','E4','C#5'),
    ('D2','A3+D4+F#4','A4','E5'), ('D2','D3+A3+E4','F#4','A4')
]

def score():
    for i,(root, chord, top, up) in enumerate(harmony):
        main = 4 <= i < 12 or 16 <= i <= 25
        loud = 16 <= i <= 25
        level = 1.15 if loud else .89 if main else .66
        a,b,c = chord.split('+')
        track.play('a',i,f'0:{chord}:3.85:46',.67*level)
        if main or i in (0,2,14,26):
            track.play('s',i,f'0:{root}+{b}:3.85:43',.64*level)
            track.play('b',i,f'0:{root}:2.1:68',.76*level)
        if main:
            track.play('p',i,f'0:{a}+{c}:1.15:55 1.5:{b}:.65:48 2.5:{top}:.68:48 3.5:{up}:.58:43',.72*level)
            if i not in (7,11,25):
                track.play('k',i,f'.5:{b}:.6:37 1:{c}:.5:40 1.5:{top}:.5:47 2.5:{b}:.42:43 3:{c}:.44:46 3.5:{top}:.47:52',.46*level)
            if loud:
                track.play('s',i,f'0:{top}:1.35:43 1.45:{c}:1.05:38 2.5:{up}:1.55:47',.52)
                track.play('b',i,f'1.5:{root}:.81:50 2.5:{a}:.77:46 3.5:{root}:.46:46',.65)
    # A–D–E–B–A. The first call is incomplete until the doors open.
    for i,line in {
        0:'1.5:A4:1.55:55 3:D5:.84:59',1:'0:E5:2.55:57 3:B4:.99:48',
        2:'0:A4:2.9:58 2.5:F#4:1.3:43',3:'1:E4:1.6:49 3:A4:.8:56',
        4:'0:B4:1.4:67 1.5:D5:.65:58 2:E5:2.4:63',5:'1:F#5:1.8:59 2.5:E5:.7:50 3:D5:1.7:57',
        6:'0:A4:1.25:58 1.5:F#4:.68:52 2:A4:1.5:61 3.5:B4:.47:53',7:'0:C#5:2:63 2.5:A4:1.27:60',
        8:'0:A4:1.42:65 1.5:D5:.61:64 2:E5:1.4:68 3.5:B4:.7:63',9:'0:A4:1.6:64 2:D4:1:57 3:G4:1:58',
        10:'0:F#4:1.3:62 1.5:A4:.82:64 2.5:D5:1.42:65',11:'0:B4:2.6:60 3:E4:1.44:39',
        12:'.5:C#5:1.24:45 2.4:E5:1.3:48',13:'.5:B4:2.55:47 3:A4:.89:41',
        14:'0:F#4:1.4:48 1.5:E4:1.8:46 3:D4:1.56:48',15:'.6:A3:1.36:39 2:E4:1.47:43 3.5:A4:.6:57',
        16:'0:B4:1.5:75 1.5:D5:.58:62 2:G5:1.7:73',17:'0:F#5:1.6:70 1.5:E5:1.5:67 3:C#5:.97:62',
        18:'0:D5:1.34:73 1.5:A4:.72:62 2:F#5:1.33:68 3.5:E5:.62:63',19:'0:A5:2.32:70 2.5:F#5:1.24:62',
        20:'0:G5:1.67:69 2:D5:1.2:62 3:B4:1.26:64',21:'.5:A4:1.63:66 2:B4:1.46:64 3.5:D5:.49:57',
        22:'0:F#5:2.2:76 2.5:E5:.57:65 3:D5:1.1:73',23:'0:C#5:1.45:69 1.5:B4:.85:61 2.5:A4:1.53:64',
        24:'0:B4+D5:1.46:68 1.5:D5:.68:61 2:G5:1.8:74',25:'0:E5+A5:1.5:65 1.5:F#5:.56:61 2:E5:1.47:68',
        26:'0:D4+A4+D5:3.74:68 3.5:E5:2.15:43',27:'1:A4:2.78:42'
    }.items():
        track.play('p',i,line,1.)
        if i in (0,1,6,8,12,16,19,24,26):
            track.play('k',i,line,.36)
    return track.finish()

def place(bus, at, samples, gain, pan=0):
    start=round(at*F)
    n=min(len(samples),len(bus)-start)
    pan=np.asarray(pan)
    if pan.ndim:pan=pan[:n,None]
    bus[start:start+n]+=samples[:n,None]*gain*np.sqrt(1+pan*np.array([[-1,1]]))

def time(n):
    return np.arange(round(n*F))/F

def env(t,attack,decay):
    return -np.expm1(-t/attack)*np.exp(-t/decay)

def drive():
    bus=np.zeros((SECONDS*F,2))
    t=time(1.05)
    kick=(np.sin(TAU*(54*t+2.6*(1-np.exp(-36*t))))+.3*np.sin(TAU*106*t))*env(t,.002,.147)
    knock=noise(rng,len(t),[115,1850])*env(t,.002,.078)
    rim=(np.sin(TAU*t*307)+noise(rng,len(t),[400,4700])*.65)*env(t,.0006,.036)
    hat=noise(rng,len(t),[6100,11900])*env(t,.006,.046)
    for i in list(range(4,12))+list(range(15,26)):
        loud=i>=16 and i<25
        gain=1.18 if loud else .74
        seq=[0,1.5,2.5,3.5] if i in (7,17,21,24) else [0,2,2.75] if loud else [0,2.5]
        for j in seq:
            place(bus,i*2+j*.5,kick,(.79 if j==0 else .55)*gain)
        for j in range(8):
            if i in (11,25) and j>4:break
            sec=i*2+j*.25+.012*(j%2)
            place(bus,sec,hat,(.027+.047*(j%2))*gain,(-1)**j*.47)
            if j in (2,6):
                place(bus,sec+.015,knock,.24*gain,-.12)
                place(bus,sec+.017,rim,.17*gain,.21)
        hz=440*2**((pitch(harmony[i][0])-69-12)/12)
        t2=time(2)
        pad=np.tanh(1.5*np.sin(TAU*hz*t2)+.32*np.sin(TAU*hz*2*t2))
        place(bus,i*2,pad*curve(t2,(0,0),(.15,.83),(1.6,.59),(2,0)),.31*gain)
    return bus

def effects():
    bus=np.zeros((SECONDS*F,2))
    # Mechanical bell pair with independently decaying inharmonic modes.
    t=time(3.9)
    bell=sum(a*np.sin(TAU*f*t)*env(t,.001,d) for f,a,d in
             [(876,.85,.85),(881,.39,.99),(1352,.49,.59),(2091,.26,.56),(3158,.18,.27),(4234,.18,.16)])
    for at,k in ((.37,.68),(.73,.41),(23.81,.38),(51.62,.39),(52.,.55)):
        place(bus,at,bell,.52*k,.16)
    for pan in (-.96,.96):
        t=time(SECONDS)
        water=noise(rng,len(t),[120,1400])*.48+noise(rng,len(t),[1350,7000])*.21
        place(bus,0,water*curve(t,(0,0),(.5,1.1),(4,.32),(9,.1),(22,.1),(24,.32),(31,.22),(39,.42),(43,.08),(48,.44),(52,.5),(57,0)),.079,pan)
    # Traction tone sweeps and the pair of trucks going through a joint.
    for i,(at,n,near) in enumerate(((2.9,5,.67),(8.,7,.54),(15.1,8,.6),(22.5,2.5,.35),(28.,4,.37),(32,6,.71),(38.55,3.1,.46),(44,7.88,.75))):
        t=time(n)
        u=t/n
        f=np.cumsum(120+36*np.sin(2.94*u-.6)-47*u**6)/F
        body=.25*np.sin(TAU*f)+.17*np.sin(TAU*2.997*f)+.078*np.sin(TAU*8.01*f)
        wash=noise(rng,len(t),[78,380])*.69+noise(rng,len(t),[370,3100])*.18
        place(bus,at,(body+wash)*np.sin(np.pi*u)**1.43,.255*near,(u*2-1)*(-1)**i)
        for j in (0,.135,.78,.915):
            tick=time(.29)
            place(bus,at+.39*n+j,(noise(rng,len(tick),[180,2200])+.68*np.sin(TAU*287*tick))*env(tick,.0008,.042),.21*near,.19)
    for at in [6.15,24.04,30.77]:
        t=time(1.37)
        place(bus,at,noise(rng,len(t),[520,4100])*env(t,.035,.28),.133,-.22)
    for end in (8,16,32,40,48,52):
        t=time(2.)
        swell=filt(noise(rng,len(t),[72,4400]),2200)
        place(bus,end-2,swell*np.sin(np.pi/2*(t/2))**9,.076,.25)
        place(bus,end,np.sin(TAU*(41*t+.31*(1-np.exp(-25*t))))*env(t,.005,.385),.53)
    for ch in range(2):
        impulse=noise(rng,round(F*1.65),[540,5000])*env(time(1.65),.027,.294)
        bus[:,ch]+=.0022*signal.oaconvolve(bus[:,ch],impulse)[:len(bus)]
    return bus

def render():
    OUT.mkdir(parents=True,exist_ok=True)
    data=score()[:SECONDS*F].astype('d')
    for layer,gain in ((data,.195),(drive(),.148),(effects(),.084)):
        if layer is data:
            master=data*(gain/np.mean(layer**2)**.5)
        else:
            master+=layer*(gain/np.mean(layer**2)**.5)
    # Allow a breath at the doors and a longer release on the final chord.
    fade=curve(time(SECONDS),(0,0),(.22,.96),(22,.98),(23.6,.72),(24,.94),(32,1),(54,1),(57.92,0))
    left=np.max(np.abs(master),axis=1)
    follow=signal.sosfilt(signal.butter(1,7,fs=F,output='sos'),left)
    mixed=.90*np.tanh(master*1.24/(1+.95*follow[:,None]))*fade[:,None]
    wavfile.write(OUT/'yli-veden.wav',F,(np.clip(mixed,-1,1)*32767).astype('<i2'))
    print('peak',abs(mixed).max(),'rms',np.mean(mixed**2)**.5)

if __name__=='__main__':
    render()
