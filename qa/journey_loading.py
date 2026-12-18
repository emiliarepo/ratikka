"""Loopback browser test for coverage before synchronous journey preparation."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from browser import chromium, serve
from fleet_menu import ready
from metro_planner import select_metro

INSPECT = """([target,method]) => {
  const a=window.ratikka, object=target==='metro'?a.subway:a.stage;
  const original=object[method];
  window.coverReceipt=null;
  let frames=0;
  window.resetCoverFrames=()=>{frames=0;};
  let pending=true;
  const state=()=> {
    const load=document.getElementById('load');
    return !load.hidden&&!load.classList.contains('out')&&Number(getComputedStyle(load).opacity)>.9;
  };
  requestAnimationFrame(function tick() {
    if(pending) {
      if(state())frames++;
      requestAnimationFrame(tick);
    }
  });
  object[method]=function(...args) {
    pending=false;
    window.coverReceipt={ visible:state(), priorFrames:frames };
    object[method]=original;
    delete window.resetCoverFrames;
    return original.apply(this,args);
  };
}"""

QUICK_CONTINUE = """async () => {
  const cover=document.getElementById('load');
  const start=performance.now();
  while(performance.now()-start<15000) {
    const opacity=Number(getComputedStyle(cover).opacity);
    if(!cover.hidden&&cover.classList.contains('out')&&opacity<.30) {
      const resume=document.querySelector('#menu:not([hidden]) [data-do=continue]');
      if(!resume) throw Error('No Continue for the saved ride');
      if(getComputedStyle(cover).pointerEvents!=='none') throw Error('Title is not interactive');
      window.resetCoverFrames();
      resume.click();
      return opacity;
    }
    await new Promise(requestAnimationFrame);
  }
  throw Error('Missed the title fade window');
}"""

def exercise(browser, url, mode, old, quick=False):
    mobile=mode in ('cab','walk')
    page=browser.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=1320,height=820),
                          has_touch=mobile,is_mobile=mobile)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('ratikka.subway?.data.stations.length===16')
    page.locator('#load').wait_for(state='hidden')
    def start(method, selector, target='metro'):
        page.evaluate(INSPECT,[target, method])
        before=page.evaluate(QUICK_CONTINUE) if selector is None else None
        if selector is not None:
            page.locator(selector).click()
        page.wait_for_function('!!window.coverReceipt')
        sample=page.evaluate('coverReceipt')
        print(mode, method, {**sample,'previousFadeOpacity':before}, flush=True)
        if old:
            assert not sample['visible'] and not sample['priorFrames'],sample
        else:
            assert sample['visible'] and sample['priorFrames']>=1,sample
        page.wait_for_function('ratikka.playing && !ratikka.loading')
        page.locator('#load').wait_for(state='hidden')
        assert not errors,errors

    if mode=='tram':
        page.locator('#menu [data-do=drive]').click()
        start('prepare','#screen [data-do=launch]','surface')
        assert page.evaluate('ratikka.game.mode')=='drive'
    else:
        planner='drive' if mode=='cab' else mode
        select_metro(page,planner,2,0,'M1',touch=mobile)
        start('begin','#screen [data-do=launch]')
        assert page.evaluate('ratikka.metro.journey.mode')==planner
        if mode=='ride' and not old:
            page.evaluate('ratikka.save()')
            if quick:
                page.locator('#underground .metro-tools [data-do=pause]').click()
                page.locator('#screen [data-do=home]').click()
                start('restore',None)
            else:
                page.reload(wait_until='domcontentloaded')
                ready(page)
                page.wait_for_function('!!ratikka.subway')
                page.locator('#load').wait_for(state='hidden')
                start('restore','#menu [data-do=continue]')
            assert page.evaluate('ratikka.metro.journey.mode')=='ride'
    page.close()

# No city or WebGL needed: use the exact production markup, stylesheet
# and overlay module, but withhold the game bootstrap. A frame of full
# opacity must already have been presented before either journey's work.
COVER_FADE = """async label => {
  const cover = document.getElementById('load');
  const { loading, reveal } = await import('/ui/title.js');
  const opacity = () => Number(getComputedStyle(cover).opacity);
  const frame = () => new Promise(requestAnimationFrame);
  const series = async state => {
    const result = [];
    for (let i=0; i<2; i++) {
      await frame();
      result.push({state, opacity:opacity(), hidden:cover.hidden});
    }
    return result;
  };

  loading('Preparing Helsinki', true);
  await series('title');
  reveal();
  // The fading cover no longer intercepts input, like the real title.
  const nonblocking = getComputedStyle(cover).pointerEvents === 'none';
  let fading = opacity();
  const start = performance.now();
  while (fading >= .30 && performance.now()-start < 700) {
    await frame();
    fading = opacity();
  }
  const interrupted = !cover.hidden && cover.classList.contains('out');

  loading(label, false, !label.includes('Metro'));
  const samples = await series('preparation');
  // Do not let the interrupted fade's hide timer remove the new cover.
  await new Promise(r => setTimeout(r, 490));
  const persists = !cover.hidden && !cover.classList.contains('out') &&
    document.getElementById('state').textContent === label;
  const indeterminate = cover.classList.contains('indeterminate');

  reveal();
  let finalFade = opacity();
  const end = performance.now();
  while(finalFade >= 1 && performance.now()-end < 250) {
    await frame();
    finalFade = opacity();
  }
  await new Promise(r => setTimeout(r, 490));
  return { fading, interrupted, nonblocking, samples, persists,
    indeterminate, finalFade, finallyHidden:cover.hidden };
}"""

def overlay_fade(old):
    web = Path(__file__).resolve().parents[1] / 'web'
    with serve(web) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium', headless=True, args=['--disable-gpu'])
        try:
            for label, mobile, reduced in (
                ('Resuming your Metro journey', True, False),
                ('Preparing tram', False, False),
                ('Resuming your Metro journey', True, True),
            ):
                page = browser.new_page(
                    viewport=dict(width=390,height=844) if mobile else dict(width=1320,height=820),
                    has_touch=mobile,is_mobile=mobile,
                    reduced_motion='reduce' if reduced else 'no-preference')
                page.route('**/main.js', lambda route: route.fulfill(status=200, body='', content_type='text/javascript'))
                page.goto(url, wait_until='load')
                receipt = page.evaluate(COVER_FADE, label)
                print(label, 'reduced motion' if reduced else 'motion enabled', receipt, flush=True)
                assert receipt['interrupted'] and receipt['nonblocking'] and receipt['fading'] < .30,receipt
                assert receipt['persists'] and receipt['finallyHidden'],receipt
                assert (receipt['finalFade'] == 0 if reduced else 0 < receipt['finalFade'] < 1),receipt
                assert receipt['indeterminate'] == mobile,receipt
                assert all(not sample['hidden'] for sample in receipt['samples']),receipt
                if old and not reduced:
                    assert max(sample['opacity'] for sample in receipt['samples']) < .9,receipt
                else:
                    assert all(sample['opacity'] == 1 for sample in receipt['samples']),receipt
                page.close()
        finally:
            browser.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base',nargs='?')
    parser.add_argument('--overlay-only',action='store_true',help='run only the GPU-free shared overlay fade regression')
    parser.add_argument('--fade-baseline',action='store_true',help='expect interrupted fade to be transparent (with --overlay-only)')
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--quick-continue-only',action='store_true',help='start one ride and use Continue during the title fade')
    args=parser.parse_args()
    if args.overlay_only:
        overlay_fade(args.fade_baseline)
        raise SystemExit
    if not args.base:
        parser.error('base is required unless --overlay-only is selected')
    base=args.base.rstrip('/')
    assert urlparse(base).hostname in ('localhost','127.0.0.1','::1')
    with chromium() as client:
        for mode in (('ride',) if args.baseline or args.quick_continue_only else ('ride','cab','walk','tram')):
            exercise(client,base,mode,args.baseline,args.quick_continue_only)
