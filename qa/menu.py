"""Production menu and journey checks, one GPU context at a time."""
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from browser import ROOT, OUT, serve


def check(browser, engine, url):
    folder = OUT/'menu'/engine
    folder.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=1280, height=800), has_touch=True)
    page.set_default_timeout(60000)
    page.clock.set_fixed_time(datetime(2026, 12, 14, 15, 32, tzinfo=timezone.utc))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:180], flush=True) if m.type == 'error' else None)
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    find = page.locator
    key = page.keyboard.press
    def ready():
        find('#load').wait_for(state='hidden')
    def shot(name):
        page.wait_for_timeout(330)
        page.screenshot(path=folder/f'{name}.png')
        print(engine, name, flush=True)
    ready()
    for i in range(3):
        page.wait_for_function('i=>ratikka.stage.titleTime>=28*i+1', arg=i, timeout=100000)
        assert page.evaluate('i=>!document.querySelector("#wash img")&&Math.floor(ratikka.stage.titleTime/28)===i',i)
        for w,h in [(1280,800),(390,844),(667,375)]:
            page.set_viewport_size(dict(width=w,height=h))
            shot(str(w)+'-view'+str(i))
        page.set_viewport_size(dict(width=1280,height=800))
    for w,h in [(1280,800),(390,844),(667,375)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.emulate_media(color_scheme='light' if w==390 else 'dark')
        find('#journeys [data-do=ride]').focus()
        for name in ['changes','about','settings','help']:
            opener=find('#menu [data-do='+name+']')
            opener.tap()
            assert find('#menu').evaluate('el=>el.inert&&!el.hidden')
            assert find('#journeys .on').get_attribute('data-do')=='ride'
            key('Shift+Tab')
            assert page.evaluate('document.activeElement.closest("#screen")!==null')
            if name=='changes':
                shot(str(w)+'-history')
            key('Escape')
            assert opener.evaluate('el=>el===document.activeElement')
    find('#journeys [data-do=ride]').tap()
    assert find('#route-dir').evaluate('el=>el.value')=='12-0'
    assert not find('[data-setting=real]').is_checked()
    assert find('#day').input_value() == '0'
    find('#station').select_option('2')
    departure=find('.departure').inner_text()
    find('[data-do=launch]').tap()
    ready()
    key('p')
    snapshot='[ratikka.saved,ratikka.game.clock,ratikka.game.seat,ratikka.game.train.s,ratikka.settings.weather]'
    before=page.evaluate(snapshot)
    for w,h in [(1280,800),(390,844),(667,375),(320,568)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.emulate_media(color_scheme='light' if w==390 else 'dark')
        page.evaluate('v=>ratikka.setting("touch",v)',w<900)
        page.evaluate('ratikka.open("pause")')
        shot(str(w)+'-pause')
        assert find('.options').evaluate('e=>e.scrollWidth<=e.clientWidth')
        assert find('.options kbd').count()==(0 if w<900 else 5)
        find('.options [data-do=ride]').tap()
        assert find('#station').input_value()=='2'
        assert find('#time').input_value()==page.evaluate('new Date(ratikka.game.clock*1000).toISOString().slice(11,16)')
        assert not find('[data-setting=real]').is_checked()
        find('#time').fill('17:32')
        key('Tab')
        assert find('.departure').inner_text()==departure
        shot(str(w)+'-plan')
        find('[data-setting=weather]').select_option('snow')
        find('[data-do=swap]').click()
        if w==390:
            find('#page header [data-do=back]').tap()
        else:
            key('Escape')
        assert page.evaluate(snapshot)==before
        assert page.evaluate("ratikka.pages.type==='pause'&&!ratikka.playing")
    key('p')
    assert page.evaluate('ratikka.playing')
    key('p')
    find('.options [data-do=ride]').tap()
    find('[data-do=swap]').tap()
    find('[data-do=launch]').tap()
    ready()
    assert page.evaluate("ratikka.playing&&ratikka.game.key==='12-1'&&ratikka.saved.key==='12-1'")
    shot('new-ride')
    page.evaluate("ratikka.start({mode:'walk',key:'12-0',time:43200,index:2})")
    ready()
    key('p')
    find('.options [data-do=ride]').tap()
    assert find('#route-dir').evaluate('el=>el.value')=='12-0'
    assert find('#station').input_value()=='2'
    key('Escape')
    find('.options [data-do=back]').tap()
    assert page.evaluate("ratikka.playing&&ratikka.game.walking")
    # Exercise slow loading without delaying or replacing a real city request.
    page.evaluate('''async()=>{ratikka.open("pause");const ui=await import("./ui/title.js");
        ui.loading("Finding departure");ui.progress(.47)}''')
    seen=set()
    for index in range(5):
        if index:
            page.wait_for_function('s=>document.querySelector("#print").src!==s',arg=last)
        page.wait_for_timeout(450)
        last=find('#print').evaluate('e=>e.src')
        assert last not in seen
        seen.add(last)
        assert find('#percent').inner_text()=='47%'
        for w,h in [(1280,800),(390,844)]:
            page.set_viewport_size(dict(width=w,height=h))
            shot(str(w)+'-'+find('#print-name').inner_text())
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_timeout(5700)
    assert find('#print').evaluate('e=>e.src')==last
    assert not errors, errors
    page.close()


if __name__=='__main__':
    with serve(ROOT/'web') as url, sync_playwright() as pw:
        for engine in ('chromium','webkit'):
            browser=getattr(pw,engine).launch(**(dict(channel='chromium',args=['--enable-gpu','--use-angle=metal']) if engine=='chromium' else {}))
            try:
                check(browser,engine,url)
            finally:
                browser.close()
