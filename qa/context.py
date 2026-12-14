"""Interrupt and restore WebGL on a real title, passenger ride and paused game."""
from browser import ROOT, OUT, serve, chromium


def check(page,url,profile):
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' or 'WebGL: INVALID_' in msg.text else None)
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    for step in ('title','moving','paused'):
        if step=='moving':
            page.evaluate("ratikka.start({mode:'ride',key:'13-0',time:63115,index:3})")
            page.wait_for_function('ratikka.playing&&ratikka.game.train.s>1068')
        if step=='paused':
            page.evaluate("ratikka.open('pause')")
        page.wait_for_selector('#load',state='hidden')
        pos=page.evaluate("""()=>{
          const a=ratikka,s=a.stage
          window.lost=s.gl.getExtension('WEBGL_lose_context')
          window.beforeLoss=a.game.ride?.run??a.game.train
          window.lost.loseContext()
          return a.game.mode
        }""")
        page.wait_for_selector('#recovery',state='visible')
        page.wait_for_timeout(120)
        marker=page.evaluate('ratikka.game.clock')
        page.wait_for_timeout(350)
        assert page.evaluate('ratikka.game.clock')==marker
        page.evaluate('window.lost.restoreContext()')
        page.wait_for_function('!ratikka.interrupted&&!ratikka.stage.gl.isContextLost()')
        page.wait_for_timeout(600)
        assert page.is_hidden('#recovery')
        assert page.evaluate('ratikka.game.mode')==pos
        assert page.evaluate('beforeLoss===(ratikka.game.ride?.run??ratikka.game.train)')
        assert page.evaluate('ratikka.stage.gl.getError()')==0
        if step=='moving':
            assert page.evaluate('ratikka.game.clock')>marker
        if step=='paused':
            assert page.evaluate('ratikka.game.clock')==marker
        path=OUT/'context'/(profile+'-'+step+'.jpg')
        page.screenshot(path=path,scale='css',quality=90)
        print(profile,step,marker,errors[:2],flush=True)
        assert not errors


if __name__=='__main__':
    with serve(ROOT/'web') as url,chromium() as browser:
        for profile,width,height,touch in [('touch',440,956,True),('desktop',1440,900,False)]:
            p=browser.new_page(viewport=dict(width=width,height=height),has_touch=touch,is_mobile=touch)
            check(p,url,profile)
            p.close()
