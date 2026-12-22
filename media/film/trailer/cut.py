"""Join the filmed shots on the beat, with titles, the score and a sheet of one frame a second.

.venv/bin/python media/film/trailer/cut.py [--web web] [--width 960] [--music MIX.wav]

Without a mix it keeps time with a click track.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT), str(ROOT/'qa'), str(HERE)]
from browser import serve, chromium  # noqa: E402
import shots as board  # noqa: E402
from shoot import TAGS  # noqa: E402

OUT = ROOT/'.local/trailer'
BEAT, BAR, FPS = board.BEAT, board.BAR, board.FPS
TOTAL = 48*BAR
ADDRESS = 'ratikka.emiliarepo.dev'
# The seasons overlap by a beat, and the change crosses the street in half of one.
WIPES = ('spring', 'summer', 'autumn', 'winter')


def bar(number, beat=1):
    return round(((number-1)*4+beat-1)*BEAT)


# (first frame, frames, kind, text, smaller text). Words appear only for a joke or a feature.
TITLES = [
    (bar(7)-BEAT//2, BEAT//2, 'black', '', ''),
    (bar(8, 3), 2*BEAT, 'line', 'Spårakoff', 'pub tram'),
    (bar(10), 2*BEAT, 'place', 'Helsingin päärautatieasema', ''),
    # Long enough to read, so it runs a beat into the balloons.
    (bar(11, 3), 5*BEAT, 'line', 'You are the reason on the delay notice.', ''),
    (bar(13, 3), 2*BEAT, 'top', 'Drive', ''),
    (bar(16), 4*BEAT, 'photo', 'Photo mode', ''),
    (bar(17, 2), 6*BEAT, 'line', 'Helsinki', 'built from open map data'),
    (bar(26, 4), BEAT, 'place', 'Niittykumpu', ''),
    (bar(27), BEAT, 'place', 'Aalto-yliopisto', ''),
    (bar(27, 2), 2*BEAT, 'place', 'Koivusaari', ''),
    (bar(27, 4), 5*BEAT, 'line', 'Matkalippu?', 'ticket?'),
    (bar(30, 3), 2*BEAT, 'place', 'Kamppi', ''),
    (bar(34), 2*BEAT, 'place', 'Kalasatama', ''),
    (bar(34, 3), 2*BEAT, 'place', 'Siilitie', ''),
    (bar(35), 2*BEAT, 'place', 'Lentoasema', ''),
    (bar(35, 3), 2*BEAT, 'place', 'Kivistö', ''),
    (bar(36), 2*BEAT, 'place', 'Pasila', ''),
    (bar(36, 3), 2*BEAT, 'place', 'Malminkartano', ''),
    (bar(37), 4*BEAT-6, 'line', 'Banaani', 'rail grinder'),
    (bar(39), 6*BEAT-6, 'season', 'kevät', 'spring'),
    (bar(40, 3), 4*BEAT-6, 'season', 'kesä', 'summer'),
    (bar(41, 3), 4*BEAT-6, 'season', 'syksy', 'autumn'),
    (bar(42, 3), BEAT, 'season', 'talvi', 'winter'),
    (bar(46), 4*BEAT-6, 'line', 'Anteeksi! Olin saunassa.', 'sorry, I was in the sauna'),
    (bar(39)-BEAT//2, BEAT//2, 'black', '', ''),
    (bar(47), 8*BEAT, 'end', '', ''),
]
PAGE = '''<!doctype html><style>
@font-face{font-family:Manrope;src:url(identity/fonts/Manrope.ttf);font-weight:100 900}
*{box-sizing:border-box}html,body{margin:0;background:transparent;overflow:hidden;color:#fcf9eb;font-family:Manrope}
body>div{position:absolute;inset:0;opacity:0}
.words{position:absolute;left:52px;bottom:44px;text-shadow:0 1px 14px #01121899,0 0 2px #011218aa}
.words b{display:block;font-size:46px;font-weight:760;letter-spacing:-1.6px;line-height:1}
.words i{display:block;font-style:normal;font-size:23px;font-weight:600;margin-top:9px}
.words u{display:block;height:4px;border-radius:2px;background:#ffcd4c;margin-top:11px;width:62px;transform-origin:left}
.shade{position:absolute;inset:auto 0 0 0;height:45%;background:linear-gradient(transparent,#011218aa)}
.top .words{bottom:auto;top:40px}.top .shade{inset:0 0 auto 0;background:linear-gradient(#011218aa,transparent)}
.season .words b{font-size:74px;letter-spacing:-2.6px}
.place .words b{font-size:33px;font-weight:700;letter-spacing:-.6px}.place .shade{height:26%}.place u{display:none}
.black{background:#000}
.photo span{position:absolute;width:44px;height:44px;border:solid #fcf9eb;border-width:3px 0 0 3px}
.photo em{position:absolute;inset:0;background:#fff}
.end{background:linear-gradient(#01121866 78%,#011218dd 92%);text-align:center}
.end img{position:absolute;left:50%;top:168px;width:500px;margin-left:-250px}
.end h1{position:absolute;inset:322px 0 auto;margin:0;font-size:25px;font-weight:700}
.end p{position:absolute;inset:auto 0 24px;margin:0;font-size:14px;line-height:1.5;font-weight:580;text-shadow:0 0 5px #011218}
</style>'''
DRAW = '''async titles=>{
  const make=([from,length,kind,text,small])=>{
    const at=document.createElement('div'),add=(tag,into,words)=>{const e=document.createElement(tag);if(words)e.textContent=words;into.append(e);return e}
    at.className=kind
    if(kind==='end'){
      add('img',at).src='identity/ratikka.svg'
      add('h1',at,ADDRESS)
      const p=add('p',at,'Map data © OpenStreetMap contributors · HSL · City of Helsinki · National Land Survey of Finland')
      add('br',p);p.append('openstreetmap.org/copyright · '+ADDRESS+'/data')
    }else if(kind!=='black'){
      if(kind==='photo'){
        for(let i=0;i<4;i++){
          const s=add('span',at)
          s.style.cssText=(i%2?'right:36px;':'left:36px;')+(i>1?'bottom:28px;':'top:28px;')+'transform:rotate('+[0,90,270,180][i]+'deg)'
        }
        at.flash=add('em',at)
      }else add('div',at).className='shade'
      const w=add('div',at);w.className='words'
      add('b',w,text);if(small)add('i',w,small);at.rule=add('u',w);at.words=w
      if(kind==='photo')w.style.left='62px',w.style.bottom='58px'
    }
    document.body.append(at)
    return {at,from,length,kind}
  }
  const rows=titles.map(make)
  await Promise.all([document.fonts.load('700 20px Manrope'),document.fonts.ready,
    ...[...document.images].map(i=>i.decode())])
  const out=x=>1-(1-Math.min(1,Math.max(0,x)))**4
  window.draw=frame=>{
    for(const {at,from,length,kind} of rows){
      const t=frame-from,on=t>=0&&t<length
      at.style.opacity=!on?0:kind==='black'||kind==='photo'?1:kind==='end'?Math.min(1,t/14):kind==='place'?1:Math.min(1,(t+1)/5,(length-t)/7)
      if(!on)continue
      if(at.words)at.words.style.transform='translateY('+(kind==='place'?0:1-out(t/16))*34+'px)'
      if(at.rule)at.rule.style.transform='scaleX('+out((t-3)/22)+')'
      if(at.flash)at.flash.style.opacity=t<28?0:.34*Math.max(0,1-(t-28)/9)
      if(kind==='end')at.children[0].style.transform='scale('+(1.12-.12*out(t/20))+')'
    }
  }
}'''


def timeline():
    """Each clip with its first frame in the film."""
    rows, at = [('pantograph', 0, 16*BEAT)], 16*BEAT
    for shot in board.SHOTS.values():
        if shot['name'] in WIPES[1:]:
            at -= BEAT
        rows.append((shot['name'], at, shot['frames']))
        at += shot['frames']
    assert at == TOTAL, (at, TOTAL)
    return rows


def titles(web, width, rows, path):
    """A transparent film of the words. Empty frames are photographed once."""
    active = {f for first, length, *_ in rows for f in range(first, first+length)}
    writer = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', str(FPS), '-i', '-',
                               '-c:v', 'qtrle', path], stdin=subprocess.PIPE)
    with serve(web) as url, chromium() as browser:
        page = browser.new_page(viewport=dict(width=960, height=540), device_scale_factor=width/960)
        page.route('**/titles.html', lambda r: r.fulfill(content_type='text/html', body=PAGE))
        page.goto(url+'/titles.html')
        page.evaluate(DRAW.replace("ADDRESS", json.dumps(ADDRESS)), rows)

        def picture(frame):
            page.evaluate('f=>draw(f)', frame)
            return page.screenshot(type='png', omit_background=True)
        blank = picture(-1)
        for frame in range(TOTAL):
            writer.stdin.write(picture(frame) if frame in active else blank)
    writer.stdin.close()
    assert writer.wait() == 0


def clicks(path):
    beat, whole = BEAT/FPS, BAR/FPS
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i',
                    f"aevalsrc='.5*exp(-60*mod(t,{beat}))*sin(2*PI*if(lt(mod(t,{whole}),{beat}),1500,900)*t)':d={TOTAL/FPS}:s=48000", path], check=True)


def flashes(video):
    """The most large brightness swings, up and back, in any second."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', 'scale=32:18,format=gray', '-f', 'rawvideo', '-'],
                         check=True, stdout=subprocess.PIPE).stdout
    size = 32*18
    light = [sum((v/255)**2.2 for v in raw[i:i+size])/size for i in range(0, len(raw), size)]
    turns, low, high, way = [], light[0], light[0], 0
    for frame, value in enumerate(light):
        low, high = min(low, value), max(high, value)
        if way <= 0 and value-low >= .1 and low < .8:
            turns.append(frame)
            way, high = 1, value
        elif way >= 0 and high-value >= .1 and value < .8:
            turns.append(frame)
            way, low = -1, value
    worst = max(((sum(f <= t < f+FPS for t in turns)+1)//2, f) for f in turns) if turns else (0, 0)
    return len(light), worst


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--width', type=int, default=960)
    parser.add_argument('--music', type=Path, help='defaults to the mix from media/film/virroitin')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    folder = OUT/str(args.width)
    rows = timeline()
    clips = {name: folder/'shots'/(name+'.mp4') for name, *_ in rows}
    missing = [n for n, p in clips.items() if not p.exists()]
    if missing:
        parser.error('Film these first: '+' '.join(missing))
    # One clip carries all four seasons.
    fades, last, at = [], '0:v', 0
    for i, (a, b) in enumerate(zip(WIPES, WIPES[1:]), 1):
        at += board.SHOTS[a]['frames']-BEAT
        fades.append(f'[{last}][{i}:v]xfade=transition=wipeleft:duration={BEAT/2/FPS}:offset={(at+BEAT/4)/FPS}[w{i}]')
        last = f'w{i}'
    year = folder/'seasons.mp4'
    sizes = [board.SHOTS[n]['frames'] for n in WIPES]
    whole = sum(sizes)-BEAT*3
    # xfade joins at its offset, so each later clip skips the part before the wipe.
    trims = [f'[{i}:v]settb=1/{FPS},trim=start_frame={0 if i == 0 else BEAT//4},setpts=PTS-STARTPTS,fps={FPS}[c{i}]' for i in range(4)]
    fades = [f.replace('[0:v]', '[c0]').replace(f'[{i}:v]', f'[c{i}]') for i, f in enumerate(fades, 1)]
    subprocess.run(['ffmpeg', '-y', '-v', 'error', *[x for n in WIPES for x in ('-i', clips[n])], '-filter_complex', ';'.join(trims+fades),
                    '-map', f'[{last}]', '-frames:v', str(whole), '-c:v', 'libx264', '-preset', 'fast', '-crf', '13', '-pix_fmt', 'yuv420p', *TAGS,
                    '-g', '30', '-bf', '0', '-r', str(FPS), year], check=True)
    order = [year if n == WIPES[0] else clips[n] for n, *_ in rows if n not in WIPES[1:]]
    listing = folder/'cut.txt'
    listing.write_text(''.join(f"file '{p.resolve()}'\n" for p in order))
    words = folder/'titles.mov'
    titles(args.web.resolve(), args.width, TITLES, words)
    music = args.music or ROOT/'.local/trailer-score/virroitin-mix.wav'
    if not music.exists():
        music = folder/'clicks.wav'
        clicks(music)
    out = args.out or folder/'trailer.mp4'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listing, '-i', words, '-i', music, '-filter_complex',
                    '[1:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[t];[0:v][t]overlay,format=yuv420p[v]', '-map', '[v]', '-map', '2:a', '-frames:v', str(TOTAL), '-t', str(TOTAL/FPS),
                    '-r', str(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', *TAGS, '-c:a', 'aac', '-b:a', '256k',
                    '-movflags', '+faststart', out], check=True)
    sheet = out.with_name(out.stem+'-sheet.jpg')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', out, '-vf', f"select='not(mod(n,{FPS}))',scale=320:-2,tile=6x15:padding=3",
                    '-frames:v', '1', '-fps_mode', 'vfr', '-q:v', '3', sheet], check=True)
    count, (most, frame) = flashes(out)
    assert count == TOTAL, (count, TOTAL)
    print(out, count, 'frames. Most large flashes in one second:', most, 'from frame', frame)
    if most > 3:
        raise SystemExit('Too many flashes')


if __name__ == '__main__':
    main()
