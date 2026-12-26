"""Check actual station names, the single prompt and a narrow phone layout."""
from browser import GPU, PATIENCE, ROOT, OUT, asked, serve, sync_playwright
import argparse

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('engine',choices=['webkit','chromium'])
args=parser.parse_args()
out=OUT/'hud'/args.engine
out.mkdir(exist_ok=True,parents=True)

sizes=[(320,568),(375,812),(420,912),(568,320),(912,420),(1180,820)]
with serve(ROOT/'web') as base, sync_playwright() as pw:
    options=dict(channel='chromium',args=GPU) if args.engine=='chromium' else {}
    browser=asked(getattr(pw,args.engine).launch(**options))
    page=browser.new_page(viewport=dict(width=420,height=912),is_mobile=True,has_touch=True,device_scale_factor=2)
    page.set_default_timeout(30000*PATIENCE)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(base+'/?qa')
    page.wait_for_function('window.ratikka && document.querySelector("#load").hidden',timeout=120000*PATIENCE)
    def js(code):
        return page.evaluate('async()=>{const a=ratikka,s=a.stage,g=a.game,h=a.hud;'+code+'}')
    js("await a.start({mode:'drive',key:'12-0',time:63120});s.lens.choose(g,'chase');h.refresh();g.paused=true")
    page.wait_for_selector('#touch-doors',state='visible')
    page.wait_for_selector('#load',state='hidden')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(350)
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h))
        result=js("""const rect=id=>document.getElementById(id).getBoundingClientRect()
          const old={key:g.key,s:g.train.s},failures=[]
          let count=0,tallest=0,long=null
          for(const [key,r] of Object.entries(s.routes))for(const st of r.stops){
            g.key=key;g.train.route=r;g.train.s=st.s;h.timer=0;h.update(0)
            const a=rect('hud-station'),b=rect('hud-tools'),c=rect('touch-doors'),d=rect('pedals')
            const title=document.getElementById('stop-title')
            if(title.textContent!==(st.name??st.code)||a.right+4>b.left || a.left<0 || b.right>innerWidth
              ||title.scrollWidth>title.clientWidth+1
              ||c.height&&(c.right>innerWidth||c.height<44||c.bottom+1>d.top&&c.right>d.left||c.top<a.bottom&&c.left<a.right))
              failures.push([key,st.name,title.textContent,a.left,b.right,a.right,b.left,c.bottom,d.top,c.top,a.bottom,title.scrollWidth,title.clientWidth])
            if(a.height>tallest||a.height===tallest&&st.name.length>long.length){tallest=a.height;long={key,s:st.s,length:st.name.length}}
            count++
          }
          if(long){g.key=long.key;g.train.route=s.routes[long.key];g.train.s=long.s;h.timer=0;h.update(0)}
          return {failures,old,count,tallest}""")
        print(w,result['count'],'stop visits; tallest sign', result['tallest'],flush=True)
        page.screenshot(path=out/f'long-{w}.png',scale='css')
        assert not result['failures'],result['failures'][:3]
        page.evaluate('({key,s})=>{const a=ratikka,g=a.game;g.key=key;g.train.route=g.routes[key];g.train.s=s;a.hud.timer=0;a.hud.update(0)}',result['old'])
    js('g.paused=false')
    page.locator('#touch-doors').tap()
    page.wait_for_function('ratikka.game.train.doors>.85')
    for label in ('Step out','Board'):
        prompt=page.locator('#prompt').filter(has_text=label)
        prompt.wait_for(state='visible')
        assert prompt.bounding_box()['height']>=44
        prompt.tap()
    page.wait_for_function('ratikka.game.mode!=="walk"')
    assert not errors,errors
    browser.close()
