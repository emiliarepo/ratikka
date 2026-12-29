"""Reload the game after a ride on an emulated phone, and check a page kept for the Back button.

The reloaded page must not start beside the memory of the old one, and closing
a page on purpose must not look like lost graphics. `--memory` samples the
WebKit processes, which only a Mac can do.
"""
import argparse
import json
import threading
from pathlib import Path
from time import monotonic, sleep

from qa.browser import ROOT, serve, sync_playwright

PREFERENCES = dict(quality=0, shadows=False, reflections=False, optics=True, resolution=.91,
    season='winter', weather='overcast', time=36000, live=False)


class Memory:
    """The physical footprint of every WebKit process started after this one, in MB."""
    def __init__(self):
        from qa.start_memory import footprint, processes
        self.footprint, self.processes = footprint, processes
        self.before, self.rows, self.on = set(processes('webkit')), [], True
        threading.Thread(target=self.sample, daemon=True).start()

    def sample(self):
        while self.on:
            found = [self.footprint(p) for p, kind in self.processes('webkit').items()
                if p not in self.before and kind in ('page', 'graphics')]
            self.rows.append((monotonic(), sum(f[0] for f in found if f)/1048576))
            sleep(.15)

    def peak(self, since):
        return round(max(size for at, size in self.rows if at >= since))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--memory', action='store_true')
    parser.add_argument('--menu', type=float, default=5, help='seconds to watch the menu')
    args = parser.parse_args()
    memory = Memory() if args.memory else None
    with serve(args.web) as base, sync_playwright() as pw:
        browser = pw.webkit.launch()
        page = browser.new_page(viewport=dict(width=420, height=746), is_mobile=True, has_touch=True, device_scale_factor=3)
        page.set_default_timeout(90000)
        errors, said, starts, opened = [], [], [], monotonic()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda line: line.type in ('error', 'warning') and said.append(f'{monotonic()-opened:.1f} {line.text[:300]}'))
        page.on('crash', lambda: said.append(f'{monotonic()-opened:.1f} the page crashed'))
        page.on('domcontentloaded', lambda _: starts.append(round(monotonic()-opened, 1)))
        page.add_init_script(f"localStorage['ratikka.v1.preferences']??={json.dumps(json.dumps(PREFERENCES))}")

        def story():
            """Everything the page and its last sessions can say about a failure."""
            print('page starts, in seconds:', starts, flush=True)
            print('page errors:', errors, *said[-30:], sep='\n  ', flush=True)
            print(page.evaluate('''()=>{
              const read=(where,key)=>JSON.parse(where.getItem('ratikka.v1.'+key)??'null')
              const shown=['problem','recovery','loading'].map(id=>document.getElementById(id)).filter(e=>e&&!e.hidden)
              return JSON.stringify({smoke:window.__ratikkaSmoke,shown:shown.map(e=>e.id+': '+e.innerText.slice(0,300)),
                unclean:read(sessionStorage,'unclean'),comeback:read(sessionStorage,'comeback'),
                steady:read(localStorage,'steady'),flat:read(localStorage,'flat'),
                sessions:[read(localStorage,'trace'),...read(localStorage,'trace.past')??[]]},null,1)}'''), flush=True)

        def menu(what, go):
            began, before = monotonic(), len(starts)
            go()
            page.wait_for_function('window.__ratikkaSmoke')
            smoke = page.evaluate('window.__ratikkaSmoke')
            assert smoke.startswith('PASS'), smoke
            assert len(starts) == before+1, f'{what}: the page started again by itself, at {starts[before:]}'
            loaded = monotonic()
            print(f'{what}: {loaded-began:.1f} s,', page.evaluate('ratikka.stage.display.api'), flush=True)
            page.wait_for_timeout(args.menu*1000)
            print(what, *([f'loading {memory.peak(began)} MB, menu {memory.peak(loaded)} MB'] if memory else ['menu']), flush=True)

        def ride(seconds):
            page.evaluate("""ratikka.start({key:'12-0',mode:'ride',time:36000,
              index:ratikka.game.routes['12-0'].stops.findIndex(s=>s.name==='Rautatientori')})""")
            page.wait_for_function('ratikka.playing&&!ratikka.loading')
            page.evaluate('ratikka.game.rate=8')
            page.wait_for_timeout(seconds*1000)

        try:
            menu('cold open', lambda: page.goto(base+'/?qa'))
            for _ in range(2):
                ride(15)
                menu('reload after a ride', page.reload)
                text = page.evaluate("(ratikka.lastSession??ratikka.lastSessions).split('\\n\\n')[0]")
                assert 'Ended: closed normally' in text and 'context lost' not in text, text
                assert page.evaluate("document.querySelector('#recovery').hidden")
                print('ride before it:', ' | '.join(page.evaluate("JSON.parse(localStorage['ratikka.v1.trace.past'])[0].steps")[-8:]), flush=True)
                facts = page.evaluate("JSON.parse(localStorage['ratikka.v1.trace'])")
                facts = facts[-1]['facts'] if isinstance(facts, list) else facts['facts']
                # A machine that dropped the shadows during the ride starts without them, which is not a crash.
                slow = page.evaluate("'ratikka.v1.flat' in localStorage")
                assert facts['starts cut short'] == 0 and facts['reduced'] is slow, facts
                if slow:
                    print('the ride was slow, so this start has lighter graphics', flush=True)

            # Safari keeps a page for the Back button with all its memory, so a phone empties it and starts it again on
            # the way back, in the same journey. WebKit did not keep this one in a check, so send its events.
            ride(3)
            page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
            left = page.evaluate('({at:ratikka.game.clock,shapes:ratikka.stage.display.info.memory.geometries})')
            assert left['shapes'] < 50, left
            def back():
                with page.expect_navigation():
                    page.evaluate("setTimeout(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))")
            menu('back to a kept page', back)
            page.wait_for_function('ratikka.game.mode==="ride"&&!ratikka.loading')
            # The pause opens a moment after the cover goes.
            page.wait_for_function('!ratikka.playing', timeout=3000)
            state = page.evaluate("({at:ratikka.game.clock,playing:ratikka.playing,recovery:!document.querySelector('#recovery').hidden})")
            assert abs(state['at']-left['at']) < 5 and not state['playing'] and not state['recovery'], (left, state)
            print('a kept page starts again in the same journey, paused', state, flush=True)
            assert not errors, errors
        except Exception:
            story()
            raise
        browser.close()
    if memory:
        memory.on = False


main()
