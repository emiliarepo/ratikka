"""Write .local/auditions/auditions.html from the finished MP3 files."""
import pickle
from html import escape

from check import read
from desk import OUT, RATE, SONGS, np

# key: title, meaning, direction, colour, text, place, sections as (first bar, name)
SHEET = dict(
    tango=('Vaihto Hakaniemessä', 'Change at Hakaniemi', 'Finnish tango on rails', '#a3263a',
           'An accordion states a grave tune in D minor, the strings take it to F major and hope for a moment, and then everybody returns to the matter at hand. '
           'It is played with complete seriousness, as a missed connection should be.',
           'The title screen, taking turns with number 7.', [(1, 'Intro'), (5, 'Tune'), (21, 'Bridge'), (37, 'Return'), (53, 'End')]),
    city=('Ikkunapaikka merelle', 'Window seat towards the sea', 'City pop', '#0f7f76',
          'Round bass, glassy electric piano, clean guitar and synth brass on a summer evening with nothing left to do. The chorus is the brightest of the five, and the guitar gets a solo because it asked.',
          'Clear days by the sea.', [(1, 'Intro'), (5, 'Verse'), (13, 'Climb'), (19, 'Chorus'), (35, 'Guitar'), (43, 'Chorus'), (51, 'End')]),
    metro=('Seuraava asema, sama tunneli', 'Next station, same tunnel', 'Metro', '#c4570a',
           'A sequencer runs the four notes of the shared call while wheels cross rail joints. The high bell is gone and the stop chime is now low and soft. Every station still adds a layer, and the tunnel still takes most of them away.',
           'Underground, by day and by night.', [(1, 'Depart'), (9, 'Bass'), (17, 'Tune'), (33, 'Tunnel'), (41, 'Arrive'), (57, 'End')]),
    snow=('Lunta vaihteessa', 'Snow in the points', 'Kantele and snow', '#5b6b78',
          'A kantele walks in five beats like an old rune song, with harmonium, low strings and a few small bells. A violin sings the middle verse to nobody in particular.',
          'Snow and winter, one time in four, so that it stays special.', [(1, 'Intro'), (3, 'Tune'), (11, 'Violin'), (17, 'Return'), (25, 'End')]),
    escalator=('Haitari liukuportaissa', 'Accordion on the escalator', 'Tango over the Metro sequencer', '#b5431c',
               'The accordion plays a new tune over the sequencer from number 4, and the last note of the call sinks as it does in the tango. The strings get on in the middle.',
               'Underground and on trains, sharing with number 4.', [(1, 'Depart'), (9, 'Tune'), (25, 'Strings'), (33, 'Tunnel'), (37, 'Return'), (53, 'End')]),
    standing=('Merinäköala, seisomapaikka', 'Sea view, standing room', 'City pop by the tango band', '#7a5a12',
              'The verse is the tango, the chorus is the city pop song, and the same accordion has to be serious about both. Strings take the second verse.',
              'The title screen and ordinary daytime rides.', [(1, 'Intro'), (5, 'Tango'), (13, 'Chorus'), (21, 'Tango'), (29, 'Chorus'), (45, 'End')]),
    empty=('Tyhjä vaunu, valot päällä', 'Empty carriage, lights on', 'Night and rain', '#4a4f8f',
           'A slow new tune for accordion and one violin over the sequencer at half speed, with rail joints far away. It has no swing, no electric piano and no brushes.',
           'After dark and in the rain.', [(1, 'Intro'), (5, 'Accordion'), (13, 'Violin'), (21, 'Both'), (37, 'End')]),
    solo=('Vaihto Hakaniemessä, yksin', 'Change at Hakaniemi, alone', 'The tango, slowly', '#a3263a',
          'The same tune at walking pace for accordion, cellos, double bass and a little piano. The drums and violins have already gone home.',
          'Autumn, rain and evening rides.', [(1, 'Intro'), (3, 'Tune'), (19, 'Bridge'), (27, 'Return')]),
    shade=('Ikkunapaikka, varjon puoli', 'Window seat, shady side', 'City pop without the big chorus', '#0f7f76',
           'Keys, one guitar, bass and a shaker play the same song a little slower. The chorus tune is still there, only nobody raises their voice.',
           'Ordinary daytime rides.', [(1, 'Intro'), (5, 'Verse'), (13, 'Tune'), (21, 'Climb'), (27, 'Tune')]))

GROUPS = [('Fixed and mixed', ('metro', 'escalator', 'standing', 'empty')),
          ('Calmer versions for riding', ('solo', 'shade')),
          ('Heard before, unchanged', ('tango', 'city', 'snow'))]

STYLE = '''
:root{--ground:#f4f3ef;--ink:#1d2126;--quiet:#5d656e;--rule:#d3d1c9}
@media (prefers-color-scheme:dark){:root{--ground:#15181c;--ink:#eceae4;--quiet:#9da5ad;--rule:#343a41}}
*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font:17px/1.55 "Avenir Next","Segoe UI",system-ui,sans-serif}
main{max-width:46rem;margin:0 auto;padding:3.5rem 1.25rem 5rem}
h1{font-size:2.1rem;line-height:1.15;margin:0 0 .8rem;font-weight:650;text-wrap:balance}
p{margin:0 0 .8rem;max-width:62ch}
ol{list-style:none;margin:1.5rem 0 0;padding:0}
li{position:relative;padding:0 0 3rem 3.4rem}
li:before{content:"";position:absolute;left:.85rem;top:1.2rem;bottom:-1.2rem;width:.3rem;background:var(--line)}
li:last-child:before{display:none}
.stop{position:absolute;left:0;top:.1rem;width:2rem;height:2rem;border-radius:50%;background:var(--line);color:#fff;font-weight:650;display:grid;place-items:center}
h3{font-size:1.35rem;line-height:1.25;margin:.15rem 0 .1rem;font-weight:650}
.group{font-size:1.6rem;margin:3.5rem 0 0;font-weight:650}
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


def item(key):
    title, meaning, direction, colour, text, place, sections = SHEET[key]
    file = SONGS[key]
    x = read(OUT/f'{file}.mp3')
    with open(OUT/'check'/f'{file}.pickle', 'rb') as f:
        bars = pickle.load(f)['bars']
    length = len(x)/RATE
    marks = ''.join(f'<span style="left:{max(0, bars[bar-1])/length*100:.1f}%">{name}</span>' for bar, name in sections)
    number = file.split('-')[0]
    return f'''<li style="--line:{colour}"><span class="stop">{number}</span>
<h3 lang="fi">{escape(title)}</h3>
<p class="sub">{escape(direction)}. The title means “{escape(meaning)}”. {int(length//60)}:{int(length % 60):02d}</p>
<p>{escape(text)}</p>
<p class="place">In the game: {escape(place)}</p>
{wave(x)}<div class="marks" aria-hidden="true">{marks}</div>
<audio controls preload="none" src="{file}.mp3" aria-label="{escape(title)}"></audio></li>'''


def main():
    blocks = []
    for heading, keys in GROUPS:
        blocks.append(f'<h2 class="group">{heading}</h2><ol>{"".join(item(key) for key in keys)}</ol>')
    page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RATIKKA auditions</title><style>{STYLE}</style></head>
<body><main><h1>Second round: more accordions than strictly necessary</h1>
<p>Four pieces to judge first, then two calmer versions, then the three you have already heard. Say yes or no to each one. Everything still grows from the same four notes.</p>
{"".join(blocks)}
<footer><p>Composed and performed by code. Strings, double bass, piano, cymbals and small percussion are CC0 recordings, which also add an edge to the accordion and kantele. They come from VSCO 2 Community Edition and the Versilian Community Sample Library. Everything else is synthesised.</p></footer></main>
<script>const all=[...document.querySelectorAll('audio')];all.forEach(a=>a.addEventListener('play',()=>all.forEach(b=>b!==a&&b.pause())))</script></body></html>
'''
    (OUT/'auditions.html').write_text(page)
    print(OUT/'auditions.html')


if __name__ == '__main__':
    main()
