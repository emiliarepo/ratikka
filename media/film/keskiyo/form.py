"""The form of Yövuoro: every part, cut, hit and stop, in bars. The music and cues.json both read it.

A bar is four oom-pahs of 28 pictures at 60 a second. python media/film/keskiyo/form.py FILE writes the list.
"""
import json
import sys
from pathlib import Path

PICTURES, BARS = 28, 61
PARTS = dict(stones=(1, 4), travel=(5, 16), weather=(17, 24), stations=(25, 34), october=(35, 38), winter=(39, 44), hush=(45, 47),
             count=(48, 51), midnight=(52, 58), end=(59, 61))
TITLES = dict(stones='1 Wet stones: the whistle alone', travel='2 Six ways to travel: accordion, bass, brushes, trombone', weather='3 Weather pushes the band',
              stations='4 Stations: wide and grand, then four hits', october='5 October, tender', winter='6 Winter, a music box', hush='7 Hush: the driver forgets',
              count='8 Ten hits and one silent beat', midnight='9 Midnight, everybody', end='10 End card: the bell has the last word')
# part, bar, oom-pah (1 to 4), what the music does there. Each is a place to cut.
CUTS = [
    ('stones', 1, 1, 'drops, a hum, the whistle begins'), ('stones', 2, 3, 'rail joints come nearer'), ('stones', 4, 1, 'doors; the bell on oom-pah 3; the bass walks in'),
    *(('travel', 5+i, 1, f'way {i//2+1}, {"oom: from the seat" if i % 2 == 0 else "pah: from outside"}') for i in range(12)),
    ('weather', 17, 1, 'first gust in the brass'), ('weather', 18, 1, 'second gust, stronger'), ('weather', 19, 1, 'first drops, the brushes become wipers'), ('weather', 20, 1, 'rain by night'),
    ('weather', 21, 1, 'rain on the window, the tune below'), ('weather', 22, 1, 'the storm, the band leans'), ('weather', 23, 1, 'the band nearly falls, and finds the beat on oom-pah 4'), ('weather', 24, 1, 'sun under the cloud'),
    ('stations', 25, 1, 'the glide begins, one wide line'), ('stations', 28, 1, 'the escalator, going down'), ('stations', 29, 1, 'a train comes in, doors on oom-pah 3'),
    ('stations', 30, 1, 'station hit 1'), ('stations', 31, 1, 'station hit 2'), ('stations', 32, 1, 'station hit 3'), ('stations', 33, 1, 'station hit 4, with the dead stop in it'),
    ('october', 35, 1, 'tender'), ('october', 37, 1, 'the answer'), ('october', 38, 1, 'a place for one dry joke, points on oom-pah 3'),
    *(('winter', 39+i, 1, text) for i, text in enumerate(('music box, first flakes', 'the blizzard goes by', 'snow thrown aside', 'low sun', 'frost', 'steam of breath, the box runs down'))),
    ('hush', 45, 1, '23:59, the relay ticks'), ('hush', 46, 3, 'the driver tries again'),
    ('midnight', 52, 1, 'everybody'), ('midnight', 54, 1, 'the tune goes up'), ('midnight', 56, 1, 'the whole town'), ('midnight', 57, 1, 'the last line, over the water'),
    ('end', 59, 1, 'the last chord rings'), ('end', 60, 3, 'the bell, far away')]
# The first five last two oom-pahs, the others one.
HITS = [(48, 1), (48, 3), (49, 1), (49, 3), (50, 1), (50, 3), (50, 4), (51, 1), (51, 2), (51, 3)]
# bar and sixteenth, from and to. The dead stop leaves out a pah and comes back in on a pah.
STOP = (33, 6), (33, 14)
SILENCE = (51, 12), (52, 0)

# The short form: whole bars of the finished render, first and last. It keeps every part, and 12.5 is the middle of bar 12.
SHORT = [(1, 1), (4, 12), (21, 22), (24, 25), (30, 31), (33, 35), (38, 38), (40, 41), (45, 45), (47, 53), (57, 61.5)]


def runs():
    """The short form as places to join: from the start of one bar to the start of another."""
    return [(first, last+1 if last == int(last) else last) for first, last in SHORT]


def moment(bar, step=0):
    picture = ((bar-1)*16+step)*PICTURES//4
    return dict(seconds=round(picture/60, 3), picture=picture)


def cues(accents=()):
    beat = lambda bar, oompah: moment(bar, (oompah-1)*4)
    span = lambda start, end: {'from': moment(*start), 'to': moment(*end)}
    return dict(
        title='Yövuoro', pictures_a_second=60, pictures_an_oompah=PICTURES, oompahs_a_bar=4, length=moment(BARS+1),
        parts=[dict(part=TITLES[name], oompahs=(last-first+1)*4, **span((first, 0), (last+1, 0))) for name, (first, last) in PARTS.items()],
        cuts=[dict(part=part, music=text, **beat(bar, oompah)) for part, bar, oompah, text in CUTS],
        hits=[dict(number=10-i, oompahs=2 if i < 5 else 1, **beat(*hit)) for i, hit in enumerate(HITS)],
        stops=[dict(what='dead stop, mid-step: hold one still picture, no cut', **span(*STOP)), dict(what='one silent beat before midnight', **span(*SILENCE))],
        accents=[dict(sound=sound, **moment(bar, step)) for sound, bar, step in accents])


def shorter(whole):
    """The cues of the short form from those of the whole piece."""
    spans, here = [], 0
    for first, last in runs():
        low, high = (moment(1, (bar-1)*16)['picture'] for bar in (first, last))
        spans.append((int(low), int(high), here))
        here += int(high-low)

    def moved(picture, end=False):
        for low, high, start in spans:
            if low < picture <= high if end else low <= picture < high:
                return picture-low+start

    def told(entry):
        picture = moved(entry['picture'])
        return None if picture is None else dict(entry, seconds=round(picture/60, 3), picture=picture)
    when = lambda picture: dict(seconds=round(picture/60, 3), picture=picture)

    def spanned(entry):
        low, high = entry['from']['picture'], entry['to']['picture']
        inside = [(max(a, low)-a+s, min(b, high)-a+s) for a, b, s in spans if min(b, high) > max(a, low)]
        return dict(entry, **{'from': when(inside[0][0]), 'to': when(inside[-1][1])}) if inside else None
    some = lambda entries, change: [new for entry in entries if (new := change(entry))]
    parts = some(whole['parts'], spanned)
    for part in parts:
        part['oompahs'] = (part['to']['picture']-part['from']['picture'])/PICTURES
    return dict(whole, title=whole['title']+', short', length=when(here), parts=parts, cuts=some(whole['cuts'], told), hits=some(whole['hits'], told),
                stops=some(whole['stops'], spanned), accents=some(whole['accents'], told), seams=[when(start) for _, _, start in spans[1:]])


def write(path, accents=()):
    Path(path).write_text(json.dumps(cues(accents), ensure_ascii=False, indent=1)+'\n', encoding='utf8', newline='\n')


if __name__ == '__main__':
    write(sys.argv[1])
