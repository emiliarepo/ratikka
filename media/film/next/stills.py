"""Stills of the next trailer that need a moment of a moving ride: a storm, a midnight, a tram that arrives.

STILLS.py STAGE OUT WEB NAME...     within a browser turn, as the studio calls a script

A shot of ten.py with `ride` is one of qa/ride.py, stopped at the second `take`. One with `view` goes through qa/immersion.py,
one with `film` is filmed whole with its sound, and one with `shot` is a shot of the recorder in media/film/trailer, taken at the beat `take`.
"""
import base64
from pathlib import Path
import sys
from time import monotonic

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'trailer'), str(ROOT)]
import match_cut  # noqa: E402
import ten  # noqa: E402
import shoot  # noqa: E402
from qa.immersion import TAKE, open_game  # noqa: E402
from qa.regional_selector import chromium, pinned_city  # noqa: E402
from qa.ride import START, film  # noqa: E402

HZ = 30
# A ride of qa/ride.py knows neither the type of the tram nor another seat.
RIDE = START.replace('s:v.at,view:v.view}', 's:v.at,view:v.view,stock:v.stock,seat:v.seat}', 1)
assert RIDE != START


def rides(stage, out, web, shots, began):
    bad, errors = 0, []
    with pinned_city(stage, web) as url, chromium() as browser:
        page, used = None, 0
        for shot in shots:
            try:
                if page is None or used == 8:
                    if page:
                        page.close()
                    page, used = open_game(browser, url, errors, ten.WIDTH, level=5, height=ten.HEIGHT), 0
                used += 1
                errors.clear()
                if shot.get('film'):
                    # Of a ride's sound every page keeps one copy.
                    page.close()
                    page = open_game(browser, url, errors, 1280, level=5, height=720)
                    film(page, out, shot['name'], shot['ride'], 5, HZ, True, errors, '12M')
                    page.close()
                    page = None
                    continue
                if 'ride' in shot:
                    page.evaluate(RIDE, [shot['ride'], 5])
                    last = round(shot['take']*HZ)
                    for i in range(last+1):
                        data = page.evaluate('([i,hz,p])=>rideStep(i,hz,p)', [i, HZ, i == last])
                    picture = base64.b64decode(data)
                else:
                    page.evaluate('()=>{player.stage.lens.operator=undefined}')
                    got = page.evaluate(TAKE.replace("toDataURL('image/png')", "toDataURL('image/jpeg',.93)"), [dict(ten.view(None, shot), graphics=5), 3, 60, .5])
                    picture = base64.b64decode(got['pixels'])
                if errors:
                    raise RuntimeError(errors[:2])
                (out/f"{shot['name']}.jpg").write_bytes(picture)
                print(shot['name'], round(monotonic()-began), flush=True)
            except Exception as problem:
                bad += 1
                print('FAILED', shot['name'], str(problem)[:500], flush=True)
                if page:
                    page.close()
                page = None
    return bad


def recorded(stage, out, web, shots, began):
    bad = 0
    shoot.ROOT = web.parent
    with shoot.studio(stage, web, ten.WIDTH) as pages:
        page = None
        for shot in shots:
            try:
                page = page or pages()
                shoot.start(page, shot['shot'])
                last = round(shot['take']*28)
                step = 7 if shot['shot']['kind'] == 'stage' else 1
                for i in range(last % step, last+1, step):
                    data = page.evaluate(shoot.GRAB[shot['shot']['kind']], [i, step])
                (out/f"{shot['name']}.jpg").write_bytes(base64.b64decode(data))
                print(shot['name'], round(monotonic()-began), flush=True)
            except Exception as problem:
                bad += 1
                print('FAILED', shot['name'], str(problem)[:500], flush=True)
                if page:
                    page.close()
                page = None
    return bad


def main():
    stage, out, web = (Path(p).resolve() for p in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    ten.CITY = match_cut.City(stage)
    shots, began = ten.pick(sys.argv[4:]), monotonic()
    plain, own = [s for s in shots if 'shot' not in s], [s for s in shots if 'shot' in s]
    bad = rides(stage, out, web, plain, began) if plain else 0
    bad += recorded(stage, out, web, own, began) if own else 0
    sys.exit(bad)


if __name__ == '__main__':
    main()
