"""Write .local/auditions/auditions.html from the finished MP3 files."""
import pickle
from html import escape

from check import read
from desk import OUT, RATE, SONGS, np

# key: title, meaning, direction, colour, text, place, sections as (second bar of the song, name)
SHEET = dict(
    tango=('Vaihto Hakaniemessä', 'Change at Hakaniemi', 'Finnish tango on rails', '#a3263a',
           'An accordion states a grave tune in D minor, the strings take it to F major and hope for a moment, and then everybody returns to the matter at hand. '
           'It is played with complete seriousness, as a missed connection should be.',
           'The inspectors, autumn rides and the title screen on some evenings.', [(1, 'Intro'), (5, 'Tune'), (21, 'Bridge'), (37, 'Return'), (53, 'End')]),
    night=('Viimeinen vuoro ei odota', 'The last service does not wait', 'Night tram', '#3f5f8a',
           'Electric piano, double bass and brushes play a slow swing with rain on the window. A vibraphone looks out for eight bars and sits down again.',
           'Trams after ten in the evening and rides in the rain.', [(1, 'Intro'), (5, 'Tune'), (13, 'Again'), (21, 'Vibraphone'), (29, 'Last verse'), (37, 'End')]),
    city=('Ikkunapaikka merelle', 'Window seat towards the sea', 'City pop', '#0f7f76',
          'Round bass, glassy electric piano, clean guitar and synth brass on a summer evening with nothing left to do. The chorus is the brightest of the five, and the guitar gets a solo because it asked.',
          'Summer rides along the shore, and the title screen in June.', [(1, 'Intro'), (5, 'Verse'), (13, 'Climb'), (19, 'Chorus'), (35, 'Guitar'), (43, 'Chorus'), (51, 'End')]),
    metro=('Seuraava asema, sama tunneli', 'Next station, same tunnel', 'Metro', '#c4570a',
           'A sequencer runs the four notes of the shared call while wheels cross rail joints. Every station adds a layer after an invented platform chime, the tunnel takes most of them away, and the far side gives them back.',
           'Metro rides, starting as the doors close.', [(1, 'Depart'), (9, 'Bass'), (17, 'Tune'), (33, 'Tunnel'), (41, 'Arrive'), (57, 'End')]),
    snow=('Lunta vaihteessa', 'Snow in the points', 'Kantele and snow', '#5b6b78',
          'A kantele walks in five beats like an old rune song, with harmonium, low strings and a few small bells. A violin sings the middle verse to nobody in particular.',
          'Winter mornings, snowfall and walking.', [(1, 'Intro'), (3, 'Tune'), (11, 'Violin'), (17, 'Return'), (25, 'End')]))

STYLE = '''
:root{--ground:#f4f3ef;--ink:#1d2126;--quiet:#5d656e;--rule:#d3d1c9}
@media (prefers-color-scheme:dark){:root{--ground:#15181c;--ink:#eceae4;--quiet:#9da5ad;--rule:#343a41}}
*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font:17px/1.55 "Avenir Next","Segoe UI",system-ui,sans-serif}
main{max-width:46rem;margin:0 auto;padding:3.5rem 1.25rem 5rem}
h1{font-size:2.1rem;line-height:1.15;margin:0 0 .8rem;font-weight:650;text-wrap:balance}
p{margin:0 0 .8rem;max-width:62ch}
ol{list-style:none;margin:2.75rem 0 0;padding:0}
li{position:relative;padding:0 0 3rem 3.4rem}
li:before{content:"";position:absolute;left:.85rem;top:1.2rem;bottom:-1.2rem;width:.3rem;background:var(--line)}
li:last-child:before{display:none}
.stop{position:absolute;left:0;top:.1rem;width:2rem;height:2rem;border-radius:50%;background:var(--line);color:#fff;font-weight:650;display:grid;place-items:center}
h2{font-size:1.35rem;line-height:1.25;margin:.15rem 0 .1rem;font-weight:650}
.sub,.place,footer{color:var(--quiet)}
.sub{margin-bottom:.8rem}
svg{display:block;width:100%;height:auto;margin:1rem 0 .35rem;color:var(--line)}
.marks{position:relative;height:1.4rem;font-size:.8rem;color:var(--quiet)}
.marks span{position:absolute;white-space:nowrap}
audio{display:block;width:100%;margin-top:.5rem}
audio:focus-visible{outline:3px solid var(--line);outline-offset:3px}
@media (max-width:34rem){li{padding-left:2.7rem}.marks span:nth-child(even){display:none}}
'''


def wave(x):
    parts = np.array_split(np.abs(x).max(1), 150)
    level = np.array([np.sqrt(np.mean(part**2)) for part in parts])
    level = np.maximum(.03, level/level.max())
    bars = ''.join(f'<rect x="{i*4}" y="{30-28*v:.1f}" width="2.6" height="{56*v:.1f}" rx="1.2"/>' for i, v in enumerate(level))
    return f'<svg viewBox="0 0 600 60" fill="currentColor" aria-hidden="true">{bars}</svg>'


def main():
    items = []
    for number, (key, (title, meaning, direction, colour, text, place, sections)) in enumerate(SHEET.items(), 1):
        file = SONGS[key]
        x = read(OUT/f'{file}.mp3')
        with open(OUT/'check'/f'{file}.pickle', 'rb') as f:
            bars = pickle.load(f)['bars']
        length = len(x)/RATE
        marks = ''.join(f'<span style="left:{max(0, bars[bar-1])/length*100:.1f}%">{name}</span>' for bar, name in sections)
        items.append(f'''<li style="--line:{colour}"><span class="stop">{number}</span>
<h2 lang="fi">{escape(title)}</h2>
<p class="sub">{escape(direction)}. The title means “{escape(meaning)}”. {int(length//60)}:{int(length % 60):02d}</p>
<p>{escape(text)}</p>
<p class="place">In the game: {escape(place)}</p>
{wave(x)}<div class="marks" aria-hidden="true">{marks}</div>
<audio controls preload="none" src="{file}.mp3" aria-label="{escape(title)}"></audio></li>''')
    page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RATIKKA auditions</title><style>{STYLE}</style></head>
<body><main><h1>Five songs, one of which gets the job</h1>
<p>All five are built on the same four notes, A D E B, which already open the title music and the trailer. Pick the direction you would like to hear for a whole game.</p>
<ol>{"".join(items)}</ol>
<footer><p>Composed and performed by code. Strings, double bass, piano, vibraphone, cymbals and small percussion are CC0 recordings, which also add an edge to the accordion and kantele. They come from VSCO 2 Community Edition and the Versilian Community Sample Library. Everything else is synthesised.</p></footer></main>
<script>const all=[...document.querySelectorAll('audio')];all.forEach(a=>a.addEventListener('play',()=>all.forEach(b=>b!==a&&b.pause())))</script></body></html>
'''
    (OUT/'auditions.html').write_text(page)
    print(OUT/'auditions.html')


if __name__ == '__main__':
    main()
