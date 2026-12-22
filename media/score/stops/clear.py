"""Generate the private Supertonic PA pack; no writes to the game checkout."""
import argparse, hashlib, json, re, subprocess, sys
from pathlib import Path
import numpy as np
from supertonic import TTS

HERE = Path(__file__).resolve().parent
import announce as a

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('feed', type=Path)
parser.add_argument('paths', type=Path, nargs='+')
parser.add_argument('--metro', type=Path, required=True)
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--model', type=Path, default=HERE.parents[2]/'.local/clear/model')
parser.add_argument('--model-ledger', type=Path, default=HERE/'clearassets.json')
parser.add_argument('--inventory', action='store_true', help='Validate source and print prompts, no audio.')
args = parser.parse_args()
clips = list(a.prompts(*a.coverage(args.paths, args.feed, args.metro)))
codes = [c for r in clips for c in r['codes']]
assert len(set(codes)) == len(codes), 'ambiguous platform code'
assert len({r['id'] for r in clips}) == len(clips)
assert all(re.fullmatch(r'[A-Z][0-9]{4}', r['id']) for r in clips)
if args.inventory:
    print(json.dumps(dict(codes=len(codes), calls=len(clips), clips=clips), ensure_ascii=False))
    sys.exit(0)

assert (HERE.parents[2]/'.local') in args.out.resolve().parents, 'Render under the private .local directory'
args.out.mkdir(exist_ok=False)
(args.out/'clips').mkdir()
model = args.model
for i in json.loads(args.model_ledger.read_text()):
    file = model/i['path']
    if not file.is_file() or file.is_symlink() or a.digest(file) != i['sha256']:
        raise ValueError(f'Unverified model input {file}')
revision = '3cadd1ee6394adea1bd021217a0e650ede09a323'
model_license=f'https://huggingface.co/Supertone/supertonic-3/blob/{revision}/LICENSE'
notice = 'Synthetic stop announcements (Supertonic 3, OpenRAIL-M); not original HSL audio. Stop names © HSL, GTFS CC BY 4.0, adapted for speech.'
tts = TTS(model_dir=model, auto_download=False, intra_op_num_threads=2, inter_op_num_threads=1)
rate = tts.sample_rate
style = tts.get_voice_style(voice_name='F1')
speed, pause, pitch, bright = 1.0, .29, .32, 2.1  # Clear: approved audition, duration-preserving pitch
shift=round(rate*2**(pitch/12))
filt=f'asetrate={shift},aresample={rate},atempo={rate/shift:.8f},highpass=f=130:p=2,lowpass=f=5600:p=2,equalizer=f=2300:t=o:w=1.2:g={bright},acompressor=threshold=0.105:ratio=2:attack=6:release=65:makeup=1.08'
base=['ffmpeg','-hide_banner','-loglevel','error','-f','f32le','-ar',str(rate),'-ac','1','-i','-']
def run(extra, audio):
    return subprocess.run(base+extra,input=np.asarray(audio,dtype='<f4').tobytes(),capture_output=True,check=True).stdout
def take(prompt,lang):
    seed=int.from_bytes(hashlib.sha256((lang+':'+prompt).encode()).digest()[:4],'big')
    np.random.seed(seed)
    y,_=tts.synthesize(prompt, style, total_steps=16, speed=speed, lang=lang)
    y=np.asarray(y).reshape(-1); nz=np.flatnonzero(abs(y)>.002)
    y=y[max(0,nz[0]-400):min(len(y),nz[-1]+760)]
    assert np.isfinite(y).all() and .32*rate<len(y)<6*rate,(prompt,lang)
    return y*min(.76/abs(y).max(),.085/np.sqrt(np.mean(y*y)))
for r in clips:
    fi,sv=(take(p,lang) for p,lang in zip(r['prompts'],('fi','sv')))
    samples=np.concatenate((fi,np.zeros(round(rate*pause)),sv))
    shaped=np.frombuffer(run(['-af',filt,'-f','f32le','-'],samples),dtype='<f4')
    assert np.isfinite(shaped).all()
    shaped=shaped*min(.70/abs(shaped).max(),.06/np.sqrt(np.mean(shaped*shaped)))
    path=f"clips/{r['id']}.mp3"
    run(['-ar','24000','-c:a','libmp3lame','-b:a','56k','-metadata',f'comment={notice}',str(args.out/path)],shaped)
    decoded=subprocess.run(['ffmpeg','-v','error','-i',str(args.out/path),'-f','f32le','-'],capture_output=True,check=True).stdout
    seconds=len(decoded)/(4*24000)
    assert abs(seconds-len(shaped)/rate)<.03, (r['id'],seconds,len(shaped)/rate)
    r.update(path=path,duration=round(seconds,4),fiEnd=round(len(fi)/rate,4),sha256=a.digest(args.out/path))
    print(r['id'],r['prompts'],r['duration'],flush=True)
manifest=dict(version=1,notice=notice,model='Supertonic 3',revision=revision,voice={'fi':'F1','sv':'F1'},
              variant='clear',license=model_license,credit=notice,clips=clips,gtfs=a.digest(args.feed),
              paths=[a.digest(p) for p in args.paths],metro=a.digest(args.metro),sources=a.digest(args.model_ledger),
              readings=a.digest(a.READINGS),script=a.digest(Path(__file__)))
(args.out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
