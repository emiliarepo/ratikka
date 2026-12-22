"""Drive a shift through the real menus: plan, skip a wait, save, resume, turn back, finish.

.venv/bin/python -m qa.shift STAGE [--out DIR]
"""
import argparse
from pathlib import Path

from qa.browser import chromium
from qa.immersion import pinned_city
from qa.trip import choose, chosen, go

ROOT = Path(__file__).resolve().parents[1]
PAD = '''()=>{let held=-1;const button=i=>({pressed:i===held,touched:i===held,value:i===held?1:0});
navigator.getGamepads=()=>window.padOn?[{mapping:'standard',id:'qa',index:0,connected:true,axes:[0,0,0,0],
  buttons:Array.from({length:17},(_,i)=>button(i))}]:[];
window.press=i=>new Promise(r=>{held=i;setTimeout(()=>{held=-1;setTimeout(r,150)},150)})}'''
SIZES = {'': (1440, 900), '-phone': (390, 844), '-landscape': (667, 375)}
READY = 'window.__ratikkaSmoke?.startsWith("PASS")'
# Standing at the berth of the last stop. The drive between stops has its own test.
TO_END = '''()=>{const g=ratikka.game,s=ratikka.shift,l=s.leg;
  g.skipTo(l.arrive.at(-1));g.train.s=g.route.last-.5;g.train.speed=0;g.train.stop=-1}'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/shift')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        context = browser.new_context(viewport=dict(width=1440, height=900), has_touch=True)
        page = context.new_page()
        page.set_default_timeout(60000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script('('+PAD+')()')
        page.add_init_script("if(!localStorage.getItem('ratikka.v1.preferences'))localStorage.setItem("
                             "'ratikka.v1.preferences','{\"muted\":true,\"touch\":false,\"time\":131400}')")

        def shots(name):
            for suffix, (width, height) in SIZES.items():
                page.set_viewport_size(dict(width=width, height=height))
                page.wait_for_timeout(700)
                page.screenshot(path=args.out/f'{name}{suffix}.png')
            page.set_viewport_size(dict(width=1440, height=900))
            print(name, flush=True)

        def chip(text):
            page.wait_for_function('t=>{const e=document.querySelector("#shift");return !e.hidden&&e.textContent.includes(t)}', arg=text, timeout=30000)

        def prompt(label):
            page.wait_for_function('t=>!document.querySelector("#prompt").hidden&&document.querySelector("#prompt-label").textContent===t', arg=label, timeout=30000)
        page.goto(url+('&' if '?' in url else '?')+'qa')
        page.wait_for_function(READY)
        page.click('#journeys [data-do=drive]')
        choose(page, '12-0', 3)
        shift = page.locator('[data-sub=shift]')
        assert shift.locator('b').inner_text() == 'Off'
        shift.focus()
        for key in ('Enter', 'ArrowDown', 'ArrowDown'):
            page.keyboard.press(key)
        shots('lengths')
        page.keyboard.press('Enter')
        assert shift.locator('b').inner_text().startswith('2 trips')
        # A shift starts with the vehicle's trip, and picking another stop ends the plan.
        assert page.evaluate('ratikka.pages.form.index') == 0
        choose(page, '12-0', 3)
        assert shift.locator('b').inner_text() == 'Off'
        shift.click()
        page.click('[data-do=trips][data-value="2"]')
        assert page.inner_text('[data-main]').strip() == 'Start shift'
        shots('plan')
        go(page)
        page.locator('#load').wait_for(state='hidden')
        chip('Trip 1/2 · Leave')
        prompt('Open doors')
        page.keyboard.press('Space')
        prompt('Step out')
        shots('started')
        # Come early to the first stop, so there is a wait to skip.
        page.evaluate('ratikka.game.clock-=180')
        prompt('Skip the wait')
        shots('skip')
        page.keyboard.press('KeyT')
        left = page.evaluate('ratikka.shift.departure-ratikka.game.clock')
        assert 15 < left <= 20.1, left
        # The same wait by gamepad and by touch.
        page.evaluate('()=>{window.padOn=true;ratikka.game.clock-=180}')
        page.wait_for_timeout(400)
        page.evaluate('press(10)')
        assert page.evaluate('ratikka.shiftSkip') is None
        page.evaluate("()=>{window.padOn=false;ratikka.setting('touch',true);ratikka.game.clock-=180}")
        prompt('Skip the wait')
        shots('skip-touch')
        page.locator('#prompt').tap()
        page.wait_for_function('ratikka.shiftSkip===null')
        page.evaluate("ratikka.setting('touch',false)")
        page.keyboard.press('Space')
        page.wait_for_function('ratikka.game.train.doors===0')
        page.evaluate(TO_END)
        page.keyboard.press('Space')
        page.wait_for_function('ratikka.game.train.doors===1')
        page.keyboard.press('Space')
        prompt('Return trip')
        page.keyboard.press('KeyR')
        chip('Trip 2/2 · Leave')
        # Leave in the middle and come back.
        before = page.evaluate('JSON.stringify(ratikka.shift.save())')
        page.keyboard.press('Escape')
        page.click('.options [data-do=home]')
        page.wait_for_selector('#journeys [data-do=continue]')
        assert 'Shift · Trip 2 of 2' in page.inner_text('#journeys [data-do=continue]')
        page.reload()
        page.wait_for_function(READY)
        page.wait_for_timeout(800)
        shots('continue')
        page.click('#journeys [data-do=continue]')
        page.locator('#load').wait_for(state='hidden')
        chip('Trip 2/2')
        assert page.evaluate('JSON.stringify(ratikka.shift.save().legs)') in before
        assert page.evaluate('ratikka.shift.trip') == 1
        page.keyboard.press('3')
        page.keyboard.press('4')
        shots('outside')
        page.evaluate(TO_END)
        page.keyboard.press('Space')
        page.wait_for_selector('.shift-result')
        shots('result')
        score = page.evaluate('ratikka.bests["12"]')
        assert page.inner_text('.score-line b') == str(score), score
        assert not page.evaluate('"shift" in JSON.parse(localStorage.getItem("ratikka.v1.session-east-both"))')
        page.keyboard.press('Escape')
        page.wait_for_function('ratikka.playing')
        assert page.locator('#scorecard').is_hidden() and page.locator('#shift').is_hidden()
        page.evaluate("ratikka.open('shift')")
        page.click('[data-do=another]')
        assert shift.locator('b').inner_text().startswith('2 trips')
        assert f'Best on 12: {score}.' in page.inner_text('#trip-next')
        shots('another')
        # The Metro has single trips, and its train cannot skip a wait.
        page.fill('#trip-find', 'M1')
        page.keyboard.press('Enter')
        assert chosen(page).startswith('M1-')
        shift.click()
        assert page.locator('[data-do=trips]').count() == 2
        page.click('[data-do=trips][data-value="1"]')
        shots('metro-plan')
        go(page, 'drive')
        page.locator('#load').wait_for(state='hidden')
        page.locator('#shift').wait_for()  # Its departure is only seconds away.
        shots('metro')
        page.keyboard.press('Escape')
        page.click('.options [data-do=home]')
        page.wait_for_selector('#journeys [data-do=continue]')
        assert 'Shift · Trip 1 of 1 · Metro' in page.inner_text('#journeys [data-do=continue]')
        page.click('#journeys [data-do=continue]')
        page.locator('#load').wait_for(state='hidden')
        page.locator('#shift').wait_for()
        context.close()
    assert not errors, errors[:5]
    print('PASS')


if __name__ == '__main__':
    main()
