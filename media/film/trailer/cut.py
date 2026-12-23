"""Join the filmed shots on the beat, with titles, the score and a sheet of one frame a second.

.venv/bin/python media/film/trailer/cut.py [--web web] [--width 960] [--music MIX.wav]

Without a mix it keeps time with a click track.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

import playwright.sync_api

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT), str(ROOT/'qa'), str(HERE)]
from browser import serve, chromium  # noqa: E402
import shots as board  # noqa: E402
from shoot import STEP, TAGS  # noqa: E402

OUT = ROOT/'.local/trailer'
BEAT, BAR, FPS = board.BEAT, board.BAR, board.FPS
TOTAL = 63*BAR
ADDRESS = 'ratikka.emiliarepo.dev'
# The seasons overlap by a beat, and the change crosses the street in half of one.
WIPES = ('spring', 'summer', 'autumn', 'winter')


# (shot, beats after its start, beats long or 0 for the whole shot, kind, text, smaller text). Few, plain, and only where they tell the viewer something.
WORDS = [
    ('power', 1, 6, 'line', 'Real Helsinki, by rail', ''),
    ('drop', -.5, .5, 'black', '', ''),
    ('central', 0, 0, 'place', 'Helsinki Central', ''),
    ('seat', 0, 0, 'line', 'Ride', ''),
    ('kauniainen', 0, 0, 'place', 'Kauniainen', ''),
    ('tuomarila', 0, 0, 'place', 'Tuomarila', ''),
    ('faces', 0, 4, 'line', 'Walk', ''),
    ('niittykumpu', 0, 0, 'place', 'Niittykumpu', ''),
    ('finnoo', 0, 0, 'place', 'Finnoo', ''),
    ('aalto', 0, 0, 'place', 'Aalto-yliopisto', ''),
    ('board', 0, 6, 'side', 'Tap a tram on the map to board it', ''),
    ('cab', 0, 4, 'top', 'Drive', ''),
    ('gables', 0, 7.5, 'line', 'Over 170,000 buildings', ''),
    ('photo', 0, 4, 'photo', 'Photo mode', ''),
    ('build', 1, 6, 'line', 'Helsinki, Espoo and Vantaa', 'built from open map data'),
    ('curling', 0, 2, 'line', 'Matkalippu?', 'Ticket?'),
    ('curling', 2, 3, 'line', 'No ticket', ''),
    ('kamppi', 0, 0, 'place', 'Kamppi', ''),
    ('lauttasaari', 0, 0, 'place', 'Lauttasaari', ''),
    ('kaitaa', 0, 0, 'place', 'Kaitaa', ''),
    ('espoonlahti', 0, 0, 'place', 'Espoonlahti', ''),
    ('matinkyla', 0, 0, 'place', 'Matinkylä', ''),
    ('tapiola', 0, 0, 'place', 'Tapiola', ''),
    ('kalasatama', 0, 0, 'place', 'Kalasatama', ''),
    ('siilitie', 0, 0, 'place', 'Siilitie', ''),
    ('koivusaari', 0, 0, 'place', 'Koivusaari', ''),
    ('aviapolis', 0, 0, 'place', 'Aviapolis', ''),
    ('lentoasema', 0, 0, 'place', 'Lentoasema', 'Airport'),
    ('kivisto', 0, 0, 'place', 'Kivistö', ''),
    ('pasila', 0, 0, 'place', 'Pasila', ''),
    ('ipasila', 0, 0, 'place', 'Itä-Pasila', ''),
    ('spring', -.5, .5, 'black', '', ''),
    ('spring', 0, 8, 'line', 'Four seasons', ''),
    ('lucia', 0, 3.75, 'line', 'Lucia procession', 'Senate Square'),
    ('lux', 0, 4, 'line', 'Lux Helsinki', 'after dark in winter'),
    ('launch', 0, 3, 'line', 'Matkalippu?', 'Ticket?'),
    ('home', 0, 8, 'end', '', ''),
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
.side .words{left:auto;right:22px;bottom:auto;top:20px}.side .shade{display:none}.side .words b{font-size:28px;letter-spacing:-.8px;background:#102e32;padding:12px 16px;border-radius:10px;text-shadow:none}.side u{display:none!important}
.place .words b{font-size:33px;font-weight:700;letter-spacing:-.6px}.place .shade{height:26%}.place u{display:none}
.black{background:#000}
.photo span{position:absolute;width:44px;height:44px;border:solid #fcf9eb;border-width:3px 0 0 3px}
.photo em{position:absolute;inset:0;background:#fff}
.end{background:linear-gradient(#01121866 78%,#011218dd 92%);text-align:center}
.end img{position:absolute;left:50%;top:168px;width:500px;margin-left:-250px}
.end h1{position:absolute;inset:322px 0 auto;margin:0;font-size:25px;font-weight:700}
.end h2{position:absolute;inset:362px 0 auto;margin:0;font-size:19px;font-weight:600}
.end p{position:absolute;inset:auto 0 24px;margin:0;font-size:14px;line-height:1.5;font-weight:580;text-shadow:0 0 5px #011218}
</style>'''
DRAW = '''async titles=>{
  const make=([from,length,kind,text,small])=>{
    const at=document.createElement('div'),add=(tag,into,words)=>{const e=document.createElement(tag);if(words)e.textContent=words;into.append(e);return e}
    at.className=kind
    if(kind==='end'){
      add('img',at).src='identity/ratikka.svg'
      add('h1',at,ADDRESS)
      add('h2',at,'Free in your browser')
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
        if shot['part'] == 'panels':
            continue
        if shot['name'] in WIPES[1:]:
            at -= BEAT
        rows.append((shot['name'], at, shot['frames']))
        at += shot['frames']
    assert at == TOTAL, (at, TOTAL)
    return rows


def captions(rows):
    """Each caption with its first frame and length. No two may share a corner."""
    starts = {name: at for name, at, _ in rows}
    placed = [(starts[n]+round(b*BEAT), round(l*BEAT) or board.SHOTS[n]['frames'], *t) for n, b, l, *t in WORDS]
    corner = {'top': 'top left', 'side': 'top right'}
    ends = {}
    for at, length, kind, text, _ in sorted(placed):
        if kind not in ('black', 'end'):
            until, before = ends.get(corner.get(kind), (0, ''))
            assert at >= until, f'{text} comes before {before} is gone'
            ends[corner.get(kind)] = at+length, text
    return placed


def split(folder, width, shot):
    """One picture that becomes four: a new corner on each beat, and the first shrinks into its own for the last."""
    out, half, high = folder/'shots'/(shot['name']+'.mp4'), width//2, width*9//32
    names, starts = zip(*shot['panels'])
    chain, last = [f'[0:v]split[whole][small]', '[whole]null[b0]'], 'b0'
    corners = [(half, 0), (0, high), (half, high)]
    chain.append(f'[small]scale={half}:{high}[p0]')
    for i, start in enumerate(starts[1:], 1):
        chain.append(f'[{i}:v]scale={half}:{high},setpts=PTS+{start*BEAT/FPS}/TB[p{i}]')
    for i, (x, y) in [*enumerate(corners, 1), (0, (0, 0))]:
        after = (starts[i] if i else starts[-1])*BEAT
        chain.append(f"[{last}][p{i}]overlay={x}:{y}:eof_action=repeat:enable='gte(n,{after})'[q{i}]")
        last = f'q{i}'
    line = max(2, width//320)
    bars = f"enable='gte(n,{starts[-1]*BEAT})'"
    chain.append(f'[{last}]drawbox=x=iw/2-{line//2}:y=0:w={line}:h=ih:color=0x011218:t=fill:{bars},'
                 f'drawbox=x=0:y=ih/2-{line//2}:w=iw:h={line}:color=0x011218:t=fill:{bars},format=yuv420p[v]')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', *[x for n in names for x in ('-i', folder/'shots'/(n+'.mp4'))], '-filter_complex', ';'.join(chain),
                    '-map', '[v]', '-frames:v', str(shot['frames']), *STEP, *TAGS,
                    '-g', '30', '-bf', '0', '-r', str(FPS), out], check=True)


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
            # The browser now and then hangs on one of thousands of pictures. The next try gets it.
            for _ in range(3):
                try:
                    return page.screenshot(type='png', omit_background=True, timeout=5000)
                except playwright.sync_api.TimeoutError:
                    pass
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
    joined = [s for s in board.SHOTS.values() if s['kind'] == 'split']
    needed = clips.keys()-{s['name'] for s in joined} | {n for s in joined for n, _ in s['panels']}
    missing = sorted(n for n in needed if not (folder/'shots'/(n+'.mp4')).exists())
    if missing:
        parser.error('Film these first: '+' '.join(missing))
    for shot in joined:
        split(folder, args.width, shot)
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
                    '-map', f'[{last}]', '-frames:v', str(whole), *STEP, '-pix_fmt', 'yuv420p', *TAGS,
                    '-g', '30', '-bf', '0', '-r', str(FPS), year], check=True)
    order = [year if n == WIPES[0] else clips[n] for n, *_ in rows if n not in WIPES[1:]]
    listing = folder/'cut.txt'
    listing.write_text(''.join(f"file '{p.resolve()}'\n" for p in order))
    words = folder/'titles.mov'
    titles(args.web.resolve(), args.width, captions(rows), words)
    music = args.music or ROOT/'.local/trailer-score/virroitin-mix.wav'
    if not music.exists():
        music = folder/'clicks.wav'
        clicks(music)
    out = args.out or folder/'trailer.mp4'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listing, '-i', words, '-i', music, '-filter_complex',
                    '[1:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[t];[0:v][t]overlay,format=yuv420p[v]', '-map', '[v]', '-map', '2:a', '-frames:v', str(TOTAL), '-t', str(TOTAL/FPS),
                    '-r', str(FPS), *STEP, *TAGS, '-c:a', 'aac', '-b:a', '256k',
                    '-movflags', '+faststart', out], check=True)
    sheet = out.with_name(out.stem+'-sheet.jpg')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', out, '-vf', f"select='not(mod(n,{FPS}))',scale=320:-2,tile=6x18:padding=3",
                    '-frames:v', '1', '-fps_mode', 'vfr', '-q:v', '3', sheet], check=True)
    count, (most, frame) = flashes(out)
    assert count == TOTAL, (count, TOTAL)
    print(out, count, 'frames. Most large flashes in one second:', most, 'from frame', frame)
    if most > 3:
        raise SystemExit('Too many flashes')


if __name__ == '__main__':
    main()
