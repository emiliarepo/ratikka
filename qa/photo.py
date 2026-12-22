"""Take a photo by keyboard, gamepad and touch, and check that the journey comes back unchanged.

.venv/bin/python -m qa.photo STAGE [--out DIR]
"""
import argparse
from pathlib import Path

from qa.browser import chromium
from qa.immersion import pinned_city
from qa.shift import PAD, READY, SIZES

ROOT = Path(__file__).resolve().parents[1]
STATE = '''()=>JSON.stringify([ratikka.game.save(),ratikka.settings,ratikka.stage.camera.fov,ratikka.hidden,
  localStorage.getItem('ratikka.v1.preferences')])'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/photo')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        context = browser.new_context(viewport=dict(width=1440, height=900), has_touch=True, accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(60000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script('('+PAD+')()')
        page.add_init_script("localStorage.setItem('ratikka.v1.preferences','{\"muted\":true,\"touch\":false}');"
                             "navigator.canShare=()=>true;navigator.share=async d=>{window.shared=d.files[0].size}")

        def shots(name):
            for suffix, (width, height) in SIZES.items():
                page.set_viewport_size(dict(width=width, height=height))
                page.wait_for_timeout(700)
                page.screenshot(path=args.out/f'{name}{suffix}.png')
            page.set_viewport_size(dict(width=1440, height=900))
            page.wait_for_timeout(300)
            print(name, flush=True)

        def take(name, trigger):
            with page.expect_download() as download:
                trigger()
            assert download.value.suggested_filename.endswith('.png')
            download.value.save_as(args.out/f'{name}.png')
            print(name, (args.out/f'{name}.png').stat().st_size, flush=True)
        page.goto(url+'?qa')
        page.wait_for_function(READY)
        page.evaluate("ratikka.start({mode:'drive',key:'12-0',time:131400,s:4306,manual:{speed:9,holding:false}})")
        page.wait_for_function("ratikka.playing&&document.querySelector('#load').hidden")
        page.keyboard.press('Escape')
        shots('pause')
        before = page.evaluate(STATE)
        page.click('.options [data-do=photo]')
        page.wait_for_selector('#bird.photo')
        shots('start')
        page.click('#bird [data-do=guide]')
        page.locator('#bird [name=time]').fill('1290')
        page.select_option('#bird [name=season]', 'winter')
        page.select_option('#bird [name=weather]', 'snow')
        page.locator('#bird [name=lens]').fill('35')
        assert page.inner_text('[data-out=time]') == '21:30'
        page.wait_for_function('document.querySelector("[data-out=lens]").textContent==="35 mm"')
        page.wait_for_timeout(1500)
        shots('light')
        page.locator('#world').focus()
        take('keyboard', lambda: page.keyboard.press('Space'))
        page.keyboard.down('KeyW')
        page.wait_for_timeout(500)
        page.keyboard.up('KeyW')
        page.evaluate('window.padOn=true')
        page.wait_for_timeout(500)
        take('gamepad', lambda: page.evaluate('void press(0)'))
        page.evaluate("window.padOn=false")
        page.click('#bird [data-do=hud]')
        assert page.locator('#bird').is_hidden()
        page.touchscreen.tap(700, 450)
        page.locator('#bird').wait_for()
        page.click('#bird [data-do=share]')
        page.wait_for_function('window.shared>10000')
        page.keyboard.press('KeyN')
        page.wait_for_function('ratikka.playing&&!ratikka.stage.lens.bird')
        page.evaluate("ratikka.game.paused=true")
        # The next frame sets the journey's own lens again.
        page.wait_for_timeout(300)
        after = page.evaluate(STATE)
        same = page.evaluate('''([a,b])=>{a=JSON.parse(a);b=JSON.parse(b);
          const moved=[b[0].time-a[0].time,b[0].s-a[0].s];
          for(const x of [a,b])for(const k of ['time','s','manual','queue','meters'])delete x[0][k];
          return [a.map((x,i)=>JSON.stringify(x)===JSON.stringify(b[i])?'':JSON.stringify([x,b[i]])).join(''),moved]}''', [before, after])
        assert not same[0] and 0 <= same[1][0] < 3, same
        page.evaluate("()=>{ratikka.setting('touch',true);ratikka.game.paused=false}")
        page.set_viewport_size(dict(width=390, height=844))
        page.evaluate("void ratikka.action('photo')")
        page.wait_for_selector('#bird.photo')
        shots('touch')
        page.set_viewport_size(dict(width=390, height=844))
        page.locator('#bird [data-do=guide]').tap()
        assert page.locator('#bird aside').is_visible()
        page.wait_for_timeout(500)
        page.screenshot(path=args.out/'touch-light-phone.png')
        take('touch-photo', lambda: page.locator('#shutter').tap())
        page.locator('#bird [data-do=photo]').tap()
        page.wait_for_function('ratikka.playing&&!ratikka.stage.lens.bird')
        context.close()
    assert not errors, errors[:5]
    print('PASS')


if __name__ == '__main__':
    main()
