"""Choose and operate every active direction in a real browser, including shared stops."""
import argparse
import json
from pathlib import Path
from browser import ROOT, OUT, serve, chromium, hardware


def run(browser, url, out, profile):
    width,height={'portrait':(420,912),'landscape':(912,420),'desktop':(1440,900)}[profile]
    touch=profile!='desktop'
    page=browser.new_page(viewport=dict(width=width,height=height),is_mobile=touch,has_touch=touch)
    page.set_default_timeout(30000)
    out.mkdir(exist_ok=True,parents=True)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:400]) if m.type=='error' else None)

    def shot(name):
        page.wait_for_timeout(150)
        page.screenshot(path=out/(name+'.png'))
        assert not errors,errors[:5]

    def click(selector):
        item=page.locator(selector+':visible').first
        item.tap() if touch else item.click()

    def action(name):
        click('[data-do="'+name+'"]')

    def check(expression):
        result=page.evaluate('()=>{const a=ratikka,s=a.stage,g=a.game,r=g.route;return '+expression+'}')
        assert result,expression+' '+str(errors[:3])

    page.goto(url+'/?qa',wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    print(hardware(page)['renderer'],flush=True)
    dirs=page.evaluate("""Object.entries(ratikka.stage.routes).map(([key,r])=>({
       key,line:r.line,code:r.stops[0].code,count:r.serviceCount,dest:r.destination}))""")
    for mode in ('drive','ride'):
        for index,d in enumerate(dirs):
            tag=mode+'-'+d['key']
            if page.evaluate('ratikka.playing'):
                page.evaluate('ratikka.open("pause")')
                action('home')
                page.wait_for_selector('#load',state='hidden')
            action(mode)
            shortcut='.line-strip [aria-label="Line '+d['line']+'"]'
            if page.locator(shortcut).is_visible():
                click(shortcut)
            else:
                click('#route-dir')
                click('.line-list [data-key="'+d['key']+'"]')
            if page.get_attribute('#route-dir','value')!=d['key']:
                action('swap')
            assert page.get_attribute('#route-dir','value')==d['key'],tag
            assert page.locator('#station option').count()==d['count']-1,tag
            page.select_option('#station','0')
            if mode=='drive':shot('plan-'+d['key'])
            action('launch')
            page.wait_for_function('ratikka.playing&&!ratikka.loading&&document.querySelector("#load").hidden')
            page.wait_for_function('document.querySelector("#hud-route")?.textContent==="'+d['line']+'"')
            check('g.mode==="'+mode+'"&&g.key==="'+d['key']+'"&&g.train.stop===0')
            if d['line'] in ('2','3'):
                check("g.stock==='valmet'&&g.interior.seats.length===49")
            check('!s.gl.getError()&&!s.city.failed.size')
            shot(tag)
            if mode=='ride':
                check('g.train.doors>.85&&g.controlled')
                # Explicit exit avoids standing up and walking along the aisle,
                # which is covered independently in qa/interior.py.
                check('g.alight()')
                check('g.walking')
                check('!!g.boardable()')
                page.evaluate('ratikka.action("board")')
                check('g.mode==="ride"&&g.key==="'+d['key']+'"')
            else:
                check('r.destination==='+json.dumps(d['dest']))
                if page.evaluate('ratikka.game.train.open'):page.evaluate('ratikka.action("doors")')
                page.wait_for_function('!ratikka.game.train.doors&&!ratikka.game.train.interlock')
                page.keyboard.down('w')
                page.wait_for_function('ratikka.game.train.speed>.3')
                page.keyboard.up('w')
                check('g.train.s>r.first')
            action('map')
            assert page.get_attribute('#find-dir','value')==d['key'],tag
            other=dirs[(index+2)%len(dirs)]
            click('#find-dir')
            click('.line-list [data-key="'+other['key']+'"]')
            assert page.get_attribute('#find-dir','value')==other['key']
            check('g.key==="'+d['key']+'"')
            action('back')
            print(profile,tag,'ok',flush=True)
    print(profile,len(dirs),'directions',flush=True)
    assert not errors,errors[:3]
    page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile',default='desktop',choices=['all','desktop','portrait','landscape'])
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'multiline')
    args=parser.parse_args()
    with serve(args.web.resolve()) as url, chromium() as client:
        for profile in (['desktop','portrait','landscape'] if args.profile=='all' else [args.profile]):
            run(client,url,args.out/profile,profile)


if __name__=='__main__':
    main()
