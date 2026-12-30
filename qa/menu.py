"""Production menu and journey checks, one GPU context at a time. Name chromium or webkit to run just one."""
import sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from browser import ROOT, OUT, serve
from trip import choose, chosen, go


def check_shell(browser, url):
    page = browser.new_page(viewport=dict(width=320, height=568), has_touch=True, reduced_motion='reduce')
    page.route('**/app.js', lambda route: route.fulfill(
        content_type='text/javascript', body='export function start(shell){window.shell=shell}'))
    page.clock.set_fixed_time(datetime(2026, 7, 14, 10, tzinfo=timezone.utc))
    page.route('https://opendata.fmi.fi/**', lambda route: route.fulfill(
        headers={'Access-Control-Allow-Origin': '*'}, body='<BsWfs:Time>2026-07-14T09:50:00Z</BsWfs:Time>'
        '<BsWfs:ParameterName>n_man</BsWfs:ParameterName><BsWfs:ParameterValue>0</BsWfs:ParameterValue>'))
    images=[]
    page.on('request', lambda r: images.append(r.url) if '/menu-' in r.url and r.url.endswith('.webp') else None)
    page.add_init_script("""localStorage.setItem('ratikka.v1.session',JSON.stringify({
        kind:'metro',mode:'ride',time:43200,stationName:'Helsingin yliopisto · Helsingfors universitet'}))""")
    page.goto(url)
    page.locator('#journeys [data-do=trip]').wait_for()
    page.wait_for_function('JSON.parse(localStorage.getItem("ratikka.v1.lastSky"))==="clear"')
    assert page.locator('#still').get_attribute('class')=='portrait summer grey'
    assert page.locator('#journeys button').evaluate_all('bs=>bs.map(b=>b.dataset.do)') == [
        'continue', 'trip', 'notebook', 'screensaver', 'settings']
    for w,h in [(320,568),(568,320),(844,390),(1280,800)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.evaluate('document.fonts.ready')
        bad=page.locator('#menu button:visible').evaluate_all("""bs=>bs.filter(b=>{
            const r=b.getBoundingClientRect()
            return r.width<44||r.height<44||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||
              b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1
        }).map(b=>b.dataset.do)""")
        assert not bad,(w,bad)
        dock=page.locator('#journeys').bounding_box()
        brand=page.locator('.brand').bounding_box()
        assert page.locator('#title-motion').is_hidden()
        assert brand['y']+brand['height'] <= dock['y']
        for action in ['changes','help','about','mute']:
            box=page.locator('#menu-bar [data-do='+action+']').bounding_box()
            assert box and box['width']>=44 and box['height']>=44,(w,action,box)
            if w<=h or h<=540 or w<=760:
                assert dock['y']+dock['height'] <= box['y'],(w,action,box)
    assert len(images)==1 and images[0].endswith('menu-portrait-grey.webp'),images
    page.reload()
    page.locator('#journeys [data-do=trip]').wait_for()
    assert page.locator('#still').get_attribute('class')=='landscape summer day'
    page.locator('#journeys [data-do=trip]').focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    page.locator('#page .sightings').wait_for()
    assert page.evaluate('!window.shell')
    page.keyboard.press('Escape')
    assert page.locator('#journeys [data-do=notebook]').evaluate('b=>document.activeElement===b')
    page.close()


def check_early_pages(browser, url):
    """Keep the real city pending, then reject it while the player is reading."""
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, reduced_motion='reduce')
    page.add_init_script("""localStorage.setItem('ratikka.v1.notebook','["x54"]')
      localStorage.setItem('ratikka.v1.preferences','{"live":false,"muted":true}')
      const read=window.fetch
      window.fetch=(url,...args)=>String(url).endsWith('/timetable.rc')
        ?new Promise((resolve,reject)=>window.failCity=()=>reject(Error('City offline')))
        :read(url,...args)""")
    page.goto(url, wait_until='domcontentloaded')
    page.locator('#journeys [data-do=trip]').wait_for()
    for close in ['Escape', 'Close']:
        for name, title in [('changes','What’s new'), ('about','Credits'), ('help','Controls'),
                            ('notebook','Spotter’s notebook'), ('screensaver','Screensaver'), ('settings','Settings')]:
            if name=='settings' and close=='Escape':
                assert page.evaluate('!window.failCity')
                page.locator('#journeys [data-do=trip]').tap()
                page.wait_for_function('!!window.failCity')
            opener=page.locator('#menu [data-do='+name+']')
            opener.tap()
            page.locator('#heading').wait_for()
            assert page.locator('#heading').inner_text()==title
            assert page.locator('#load').is_hidden()
            if name=='notebook':
                assert page.locator('.sightings b').first.inner_text()=='Artic X54'
                page.locator('[data-do=leaf]').last.tap()
                assert page.locator('[data-do=leaf]').last.get_attribute('aria-pressed')=='true'
            if name=='settings':
                page.locator('[data-tab=display]').tap()
                page.select_option('#appearance','dark')
                assert page.evaluate("JSON.parse(localStorage['ratikka.v1.preferences']).appearance")=='dark'
                if close=='Escape':
                    page.evaluate('failCity()')
                    page.wait_for_function('window.__ratikkaSmoke?.startsWith("FAIL")')
                    assert page.locator('#appearance').input_value()=='dark'
            if close=='Escape':
                page.keyboard.press('Escape')
            else:
                page.locator('#page [data-do=close]').tap()
            assert opener.evaluate('b=>document.activeElement===b')
    page.close()


def check_jobs(page):
    find=page.locator
    for sub, mode in [('night','drive'), ('errand','walk')]:
        row=find('[data-sub='+sub+']')
        row.tap()
        start=find('[data-do=launch][data-mode='+mode+']')
        assert start.is_disabled()
        choices=find('[data-do='+sub+']')
        assert choices.count()>=2
        for button in choices.all():
            button.tap()
            assert button.get_attribute('aria-pressed')=='true'
            assert start.is_enabled() and find('#load').is_hidden()
        if sub=='night':
            assert '02:00' in find('#page').inner_text() and 'Line 13' in find('#page').inner_text()
            find('[data-do=off]').tap()
        else:
            page.keyboard.press('Escape')
        assert row.evaluate('el=>el===document.activeElement')
        assert find('[data-do=way][data-value="12-1"]').get_attribute('aria-pressed')=='true'


def check_early_trip(browser, url, launch):
    """Hold the facades until the player has used the planner."""
    page = browser.new_page(viewport=dict(width=390, height=844) if launch else dict(width=1280, height=800),
                            has_touch=launch, reduced_motion='reduce')
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""localStorage.setItem('ratikka.v1.preferences','{"live":false,"time":43200,"graphics":1,"muted":true}')
      const read=window.fetch
      const wait=new Promise(resolve=>window.buildCity=resolve)
      window.fetch=async (url,...args)=>{
        if(String(url).endsWith('/fronts.json')){window.held=true;await wait}
        return read(url,...args)
      }""")
    page.goto(url, wait_until='domcontentloaded')
    find=page.locator
    opener=find('#menu [data-do=trip]')
    opener.click()
    find('#trip-find').wait_for()
    assert page.evaluate('!!window.held') == (not launch)
    assert page.evaluate('!window.__ratikkaSmoke')
    assert find('#load').is_hidden()
    assert find('#atlas canvas').first.is_visible()
    page.keyboard.press('Escape')
    assert opener.evaluate('b=>document.activeElement===b')
    find('#changes').click()
    find('#page [data-do=close]').click()
    opener.click()
    find('[data-line="12"]').first.click()
    find('[data-do=way][data-value="12-1"]').click()
    find('[data-sub=from]').click()
    find('[data-do=stop][data-value="1"]').click()
    assert find('[data-do=way][data-value="12-1"]').get_attribute('aria-pressed')=='true'
    if launch:
        check_jobs(page)
        go(page,'drive',touch=True)
        assert find('#load').is_visible()
        page.wait_for_function('window.held')
        assert find('#percent').inner_text()!='0%'
    else:
        find('#trip-find').fill('Pasila')
        page.evaluate('window.searchBox=document.activeElement')
    page.evaluate('buildCity()')
    page.wait_for_function('window.__ratikkaSmoke')
    assert page.evaluate('window.__ratikkaSmoke.startsWith("PASS")'),page.evaluate('window.__ratikkaSmoke')
    if launch:
        page.wait_for_function("document.body.dataset.mode==='drive'")
        find('#load').wait_for(state='hidden')
    else:
        assert page.evaluate("document.activeElement===searchBox && searchBox.value==='Pasila'")
        page.keyboard.press('Escape')
        assert find('[data-do=way][data-value="12-1"]').get_attribute('aria-pressed')=='true'
        page.keyboard.press('Escape')
        assert opener.evaluate('b=>document.activeElement===b')
    assert not errors,errors
    page.close()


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
        find('#journeys [data-do=trip]').focus()
        for name in ['changes','help','about','notebook','screensaver','settings']:
            opener=find('#menu [data-do='+name+']')
            opener.tap()
            assert find('#menu').evaluate('el=>el.inert&&!el.hidden')
            assert find('#journeys .on').get_attribute('data-do')==('trip' if name in ('changes','help','about') else name)
            key('Shift+Tab')
            assert page.evaluate('document.activeElement.closest("#screen")!==null')
            if name=='changes':
                shot(str(w)+'-history')
            key('Escape')
            assert opener.evaluate('el=>el===document.activeElement')
    find('#journeys [data-do=trip]').tap()
    assert chosen(page)=='12-0'
    assert find('.trip-go [data-main]').get_attribute('data-mode')=='drive'
    assert find('.line-group').evaluate_all('g=>g.map(e=>e.getAttribute("aria-label"))')[0]=='Trams'
    # Every line on offer has one tile, and depot runs have none.
    # The Metro joins the page when its data arrives.
    page.wait_for_function('''()=>{const rides=ratikka.pages.directions.filter(d=>d.ride)
        const kind=new Map(rides.map(d=>[d.line,d.metro?1:d.vehicle?2:0]))
        const lines=[...kind.keys()].sort((a,b)=>kind.get(a)-kind.get(b)||a.localeCompare(b,'fi',{numeric:true}))
        return String([...document.querySelectorAll('.line-tile')].map(b=>b.textContent))===String(lines)}''')
    find('[data-sub=when]').tap()
    assert not find('#real').is_checked()
    assert find('[data-do=day][aria-pressed=true]').inner_text()=='Mon'
    key('Escape')
    # Every row opens a page that goes back to the same row.
    for sub in ('from','when','vehicle','shift'):
        row=find('[data-sub='+sub+']')
        row.focus()
        key('Enter')
        assert find('#page.deep').count()==1 and page.evaluate('document.activeElement.closest(".scroll")!==null')
        key('Escape')
        assert row.evaluate('el=>el===document.activeElement')
    # Arrow keys move between neighbours, and the search finds stops without accents.
    find('[data-line="12"]').focus()
    key('ArrowUp')
    above=page.evaluate('document.activeElement.dataset.line')
    assert above and above!='12'
    find('#trip-find').fill('hakaniemi')
    assert not find('.trip-go').count()
    key('Enter')
    assert find('#heading').inner_text()=='Hakaniemi'
    for expected in ('spot','trip'):
        shown=find('#page.spot').count()
        assert shown==(expected=='spot')
        if shown:key('Escape')
    assert page.evaluate('document.activeElement.dataset.line')=='12'
    assert chosen(page)=='12-0'
    for w,h in [(1280,800),(390,844),(667,375),(320,568)]:
        page.set_viewport_size(dict(width=w,height=h))
        for theme in ('light','dark'):
            page.emulate_media(color_scheme=theme)
            shot(f'{w}-trip-{theme}')
        page.wait_for_timeout(100)
        # A line tile reaches for the finger with an empty box wider than itself, so its text is measured instead.
        bad=find('#page button,#page input').evaluate_all('''n=>{const text=document.createRange(),wide=(e,r)=>{
            if(!e.matches('button'))return false
            if(!e.matches('.line-tile'))return e.scrollWidth>e.clientWidth+1
            text.selectNodeContents(e);const t=text.getBoundingClientRect();return t.left<r.left-1||t.right>r.right+1}
            return n.filter(e=>{const r=e.getBoundingClientRect();
            return r.left<0||r.right>innerWidth||r.height<40||r.width<32||wide(e,r)}).map(e=>e.outerHTML.slice(0,90))}''')
        assert not bad,(w,bad)
        # The direction, the start and the vehicle need no scrolling.
        if h>=375 and w!=320:
            foot=find('.trip-go').bounding_box()['y']
            for name in ('.trip-way','[data-sub=from]','[data-sub=vehicle]'):
                box=find(name).bounding_box()
                assert box['y']+min(box['height'],24)<=foot,(w,name,box,foot)
    page.set_viewport_size(dict(width=1280,height=800))
    choose(page,'12-0',2,touch=True)
    departure=find('#trip-next').inner_text()
    go(page,'ride',touch=True)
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
        assert find('.options kbd').count()==(0 if w<900 else 6)
        find('.options [data-do=trip]').tap()
        assert find('#heading').inner_text()=='Change trip' or w<700 or h<500
        assert chosen(page)=='12-0' and page.evaluate('ratikka.pages.form.index')==2
        assert find('.trip-go [data-main]').get_attribute('data-mode')=='ride'
        find('[data-sub=when]').tap()
        assert find('#time').input_value()==page.evaluate('new Date(ratikka.game.clock*1000).toISOString().slice(11,16)')
        assert not find('#real').is_checked()
        find('#time').fill('17:32')
        key('Tab')
        find('[data-do=weather][data-value=snow]').tap()
        shot(str(w)+'-when')
        key('Escape')
        assert find('#trip-next').inner_text()==departure
        shot(str(w)+'-plan')
        choose(page,'12-1',touch=True)
        if w==390:
            find('#page [data-do=back]').tap()
        else:
            key('Escape')
        assert page.evaluate(snapshot)==before
        assert page.evaluate("ratikka.pages.type==='pause'&&!ratikka.playing")
    # Close goes straight back to the trip, from any depth, and changes nothing.
    find('.options [data-do=trip]').tap()
    find('[data-sub=from]').tap()
    find('#page [data-do=close]').tap()
    # The trip runs again, so only its clock may have moved on by now.
    saved,clock,seat,_,weather=page.evaluate(snapshot)
    assert page.evaluate('ratikka.playing') and [saved['key'],seat,weather]==[before[0]['key'],before[2],before[4]]
    assert 0<=clock-before[1]<30
    key('p')
    find('.options [data-do=trip]').tap()
    choose(page,'12-1',touch=True)
    go(page,'ride',touch=True)
    ready()
    assert page.evaluate("ratikka.playing&&ratikka.game.key==='12-1'&&ratikka.saved.key==='12-1'")
    shot('new-ride')
    page.evaluate("ratikka.start({mode:'walk',key:'12-0',time:43200,index:2})")
    ready()
    key('p')
    find('.options [data-do=trip]').tap()
    assert chosen(page)=='12-0' and page.evaluate('ratikka.pages.form.index')==2
    assert find('.trip-go [data-main]').get_attribute('data-mode')=='walk'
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
        for engine in sys.argv[1:] or ('chromium','webkit'):
            browser=getattr(pw,engine).launch(**(dict(channel='chromium',args=['--enable-gpu','--use-angle=metal']) if engine=='chromium' else {}))
            try:
                check_shell(browser,url)
                check_early_pages(browser,url)
                check_early_trip(browser,url,engine=='chromium')
                check(browser,engine,url)
            finally:
                browser.close()
