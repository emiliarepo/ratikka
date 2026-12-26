"""Check colour scheme changes against the game, including a cached journey map."""
from pathlib import Path
import argparse

from browser import ROOT, OUT, chromium, serve


def check(page, url, folder):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(45000)
    folder.mkdir(exist_ok=True, parents=True)
    view = page.viewport_size
    name = str(view['width'])
    def shot(label):
        page.wait_for_timeout(380)
        page.screenshot(path=folder/f'{name}-{label}.png', animations='disabled')
        print(name, label)
    def theme(value):
        page.wait_for_function('t=>document.documentElement.dataset.theme===t',arg=value)
        assert page.evaluate('getComputedStyle(document.documentElement).colorScheme') == value
    def open_game():
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        page.locator('#load').wait_for(state='hidden')
    def settings():
        page.locator('[data-do=settings]:visible').first.click()
        page.locator('[data-tab=display]').click()
        return page.locator('#appearance')
    def close():
        page.locator('#page [data-do=close]').first.click()
    def map_sample():
        return page.evaluate("""() => {
          const c = document.querySelector('#atlas canvas')
          const pixel = c.getContext('2d').getImageData(0,0,c.width,c.height).data
          let total=0
          for (let i=0;i<pixel.length;i+=256) total+=pixel[i+1]
          return Math.round(total*256/pixel.length)
        }""")
    page.emulate_media(color_scheme='dark')
    open_game()
    theme('dark')
    box = settings()
    assert box.input_value() == 'system'
    await_choice = """value=>JSON.parse(localStorage.getItem('ratikka.v1.preferences')).appearance===value"""
    shot('system-dark')
    page.emulate_media(color_scheme='light')
    theme('light')
    shot('system-light')
    box.select_option('dark')
    theme('dark')
    page.wait_for_function(await_choice,arg='dark')
    page.emulate_media(color_scheme='dark')
    page.emulate_media(color_scheme='light')
    theme('dark')
    close()
    open_game()
    theme('dark')
    assert settings().input_value() == 'dark'
    box.select_option('light')
    page.emulate_media(color_scheme='dark')
    theme('light')
    box.select_option('system')
    theme('dark')
    page.wait_for_function(await_choice,arg='system')
    close()
    page.locator('#menu [data-do=more]').click()
    page.locator('#page [data-do=changes]').click()
    shot('changes')
    close()
    page.locator('#journeys [data-do=trip]').click()
    page.locator('.line-tile').first.wait_for()
    page.locator('#atlas canvas').first.wait_for()
    page.wait_for_timeout(700)
    shot('map-dark')
    dark=map_sample()
    page.emulate_media(color_scheme='light')
    theme('light')
    shot('map-light')
    light=map_sample()
    assert dark < 100 and light-dark>80,(dark,light)
    page.emulate_media(color_scheme='dark')
    theme('dark')
    page.fill('#trip-find','hakan')
    page.locator('.trip-found .trip-row').first.wait_for()
    shot('search')
    page.keyboard.press('Escape')
    close()
    page.evaluate("ratikka.start({mode:'ride',key:'12-0',time:43200,index:0})")
    page.locator('#load').wait_for(state='hidden')
    page.wait_for_function("ratikka.playing&&ratikka.game.key==='12-0'")
    shot('ride')
    assert page.locator('#retry').evaluate("el=>getComputedStyle(el).color")=='rgb(16, 46, 50)'
    page.keyboard.press('KeyP')
    page.locator('#page [data-do=trip]').click()
    page.locator('#atlas canvas').first.wait_for()
    shot('live-map')
    markers = page.evaluate("""() => {
      const live = document.querySelectorAll('#atlas canvas')[1]
      const p = live.getContext('2d').getImageData(0,0,live.width,live.height).data
      let gold=0,ink=0
      for (let i=0;i<p.length;i+=4) {
        if (p[i+3]!==255) continue
        if (p[i]===255 && p[i+1]===205 && p[i+2]===76) gold++
        if (p[i]===16 && p[i+1]===46 && p[i+2]===50) ink++
      }
      return {gold,ink}
    }""")
    assert markers['gold'] and markers['ink'], markers
    page.locator('#page [data-do=back]').click()
    assert page.evaluate("ratikka.pages.type==='pause'")
    page.locator('#page [data-do=seats]').click()
    shot('seats')
    page.locator('#page [data-do=back]').click()
    assert page.evaluate("ratikka.pages.type==='pause'")
    assert settings().input_value() == 'system'
    box.select_option('light')
    theme('light')
    assert page.evaluate('ratikka.game.mode') == 'ride'
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('web',nargs='?',type=Path, default=ROOT/'web')
    args=parser.parse_args()
    with serve(args.web) as url, chromium() as browser:
        for w,h in [(1280,790),(390,844),(844,390)]:
            check(browser.new_page(viewport=dict(width=w,height=h),has_touch=w<900),url,OUT/'appearance')
