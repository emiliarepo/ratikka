"""Verify the browser's real decoder, mix buses and user-facing score controls."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
from browser import ROOT, chromium, serve

OUT = ROOT / '.local/captures/score'
INSTRUMENT = """() => {
  const Base=window.AudioContext
  window.AudioContext=class extends Base{
    constructor(...a){
      super(...a)
      window.taps=[]
      const dest=this.destination
      const analyser=this.createAnalyser()
      analyser.fftSize=4096
      const read=probe=>{
        const values=new Float32Array(probe.fftSize)
        probe.getFloatTimeDomainData(values)
        let sum=0,peak=0
        for(const v of values){sum+=v*v;peak=Math.max(peak,Math.abs(v))}
        return [Math.sqrt(sum/values.length),peak]
      }
      window.readMix=()=>[read(analyser),...taps.map(t=>read(t))]
      const connect=AudioNode.prototype.connect
      // Sum at a meter with a silent destination for testing only.
      const quiet=this.createGain()
      quiet.gain.value=0
      analyser.connect(quiet)
      quiet.connect(dest)
      AudioNode.prototype.connect=function(node,...rest){
        if(node!==dest)return connect.call(this,node,...rest)
        const tap=analyser.context.createAnalyser()
        tap.fftSize=4096
        taps.push(tap)
        connect.call(this,tap)
        connect.call(tap,analyser)
        return dest
      }
    }
  }
}"""


def exercise(browser, url, profile, touch=False):
    OUT.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=390, height=844) if touch else dict(width=1344,height=860),
                            has_touch=touch)
    page.set_default_timeout(22000)
    page.add_init_script('('+INSTRUMENT+')()')
    errors = []
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('console', lambda m:print(m.text[:132], flush=True) if 'unavailable music' in m.text else None)
    ev, wait = page.evaluate, page.wait_for_function
    page.goto(url+'/?qa')
    wait('window.ratikka && window.__ratikkaSmoke')
    ev("window.app=ratikka; window.score=app.score; window.scene=app.stage; true")
    page.wait_for_selector('#load',state='hidden')
    def tap(selector):
        item=page.locator(selector+':visible').first
        if touch:
            item.tap()
        else:
            item.click()
    def setting(key,n):
        page.locator('[data-setting="'+key+'"]').evaluate(
            "(e,n)=>{e.value=n; e.dispatchEvent(new Event('input',{bubbles:true}))}",n)
    def gauge(duration):
        return ev("""async duration=>{
          const readings=[],until=performance.now()+duration
          do{
            const m=readMix()
            m.forEach(([r,p],i)=>{const a=readings[i]??=[0,0];a[0]=Math.max(a[0],r);a[1]=Math.max(a[1],p)})
            await new Promise(r=>setTimeout(r,46))
          }while(performance.now()<until)
          return readings
        }""",duration)
    assert ev('!app.settings.muted && !!score.ctx')
    assert page.locator('#foot [data-do="mute"]').get_attribute('aria-label')=='Mute audio'
    automatic=ev("score.ctx.state==='running'")
    print(profile, 'sound enabled, playing before interaction', automatic, flush=True)
    if not automatic:
        page.keyboard.press('Tab')
    wait('score.current==="tango"')
    wait('readMix()[0][0]>.0001')
    tap('#journeys [data-do=settings]')
    tap('[data-tab="sound"]')
    wait('document.querySelectorAll("[data-track]").length===11')
    page.screenshot(path=OUT/(profile+'.png'))
    print(profile, 'Menu',gauge(500), flush=True)
    setting('music',0)
    wait('!score.current&&score.output.gain.value<.001')
    assert ev('app.settings.music===0')
    page.wait_for_timeout(330)
    assert gauge(500)[0][0]<.0001
    setting('music',63)
    wait('score.current==="standing"')
    for track in ('tango','window','metro','empty','solo','kantele','bay'):
        tap('[data-track="'+track+'"]')
        wait('score.current==="'+track+'"')
        wait('score.cue.source.buffer.numberOfChannels===2')
        page.wait_for_timeout(1000)
        values=gauge(1250)
        print(profile,track,values,flush=True)
        assert values[0][1]>.0001
    page.screenshot(path=OUT/(profile+'-songs.png'))
    page.locator('#score-period[data-setting]').select_option('often')
    assert ev("score.settings.journeys==='often'")
    tap('#page [data-do="close"]')
    tap('#journeys [data-do="trip"]')
    tap('[data-main]')
    wait('app.playing')
    wait('!score.menu&&score.ctx.state==="running"')
    assert ev('score.next-score.ctx.currentTime>0&&!score.current')
    # Advance only the scheduler deadline. The actual decoder, fades and
    # scheduled silences are unchanged and verified independently.
    ev("score.random=()=>.3; score.next=0")
    wait('!!score.current')
    ev("app.setting('weather','rain');app.input.keys.KeyW=true")
    page.wait_for_timeout(3320)
    ev("app.input.keys.KeyW=false")
    assert ev("taps.length===2")
    before=ev("score.output.gain.value")
    ev("app.action('bell')")
    page.wait_for_timeout(140)
    assert ev("score.output.gain.value")<before*.7
    values=gauge(2300)
    print(profile,'Bell + rain (sum, score, effects)',values,flush=True)
    assert .001<values[0][1]<.99 and values[1][1]>.0001 and values[2][1]>.0001
    ev("app.open('pause')")
    wait('score.ctx.state==="suspended"')
    pos=ev("score.ctx.currentTime")
    page.wait_for_timeout(380)
    assert abs(ev("score.ctx.currentTime")-pos)<.08
    ev("app.open('settings')")
    tap('[data-tab="sound"]')
    page.locator('#score-period[data-setting]').select_option('off')
    ev("app.play()")
    wait('!score.current&&score.ctx.state==="running"')
    page.wait_for_timeout(460)
    assert gauge(400)[1][1]<.00005
    ev("app.setting('muted',true)")
    page.wait_for_timeout(240)
    assert gauge(400)[0][1]<.00005
    ev("app.setting('muted',false)")
    ev("app.action('home')")
    wait('["tango","standing"].includes(score.current)')
    assert not errors,errors
    page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--webkit',action='store_true')
    parser.add_argument('--touch',action='store_true')
    parser.add_argument('--root',type=Path,default=ROOT/'web')
    args=parser.parse_args()
    with serve(args.root) as url:
        if args.webkit:
            with sync_playwright() as pw:
                browser=pw.webkit.launch()
                exercise(browser,url,'webkit',args.touch)
                browser.close()
        else:
            with chromium() as browser:
                exercise(browser,url,'touch' if args.touch else 'desktop',args.touch)
