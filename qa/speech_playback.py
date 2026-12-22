"""Exercise the bilingual Finnish and Swedish PA and street voices in the real client."""
import argparse
import gzip
import json
from pathlib import Path
from urllib.parse import urlparse
from browser import ROOT, OUT, chromium, serve
from playwright.sync_api import sync_playwright


COLLECT = """()=>{
 const live = ratikka.stage.sound.context()
 const monitor=live.createScriptProcessor(4096,2,1)
 const gain=live.createGain()
 gain.gain.value=0
 const feed=window.__gameOutput
 if(!feed)throw Error('Missing game compressor')
 feed.connect(monitor)
 monitor.connect(gain).connect(live.destination)
 let peak=0,sum=0,total=0
 monitor.onaudioprocess=e=>{
   for(let j=0;j<2;j++)for(const v of e.inputBuffer.getChannelData(j)){
     sum+=v*v;peak=Math.max(peak,Math.abs(v));total++
   }
 }
 window.meter=()=>({peak,rms:Math.sqrt(sum/total),total})
}"""

START = """async ([key,hz])=>{
 const {stage:s,game:g}=ratikka
 ratikka.loading=true
 const route=s.routes[key],index=1,stop=route.stops[index]
 const near=route.first+19
 const time=13*3600+5
 await s.prepare({mode:'drive',view:key.startsWith('15-')?'saloon':'cab',stock:'x54',key,time,s:near})
 const clip=speechIndex.stops.find(v=>v.codes.includes(stop.code))
 if(!clip)throw Error('No speech for '+stop.code)
 Object.assign(g.train,{speed:6,holding:false})
 for(let i=0;i<3;i++)s.frame(1/hz,{})
 ratikka.loading=false
 ratikka.play()
 return {key,code:stop.code,caption:clip.fi+' / '+clip.sv,clip:clip.id,now:g.next}
}"""

STREET = """async ([name,hz])=>{
 const {stage:s,settings}=ratikka
 ratikka.loading=true
 const {street,onStage}=await import('/life/encounters/street.js')
 const scene=street.find(a=>a.cast[0][0]===name)
 const d=s.paths.platforms.find(k=>k.code===scene.code)
 const key=name==='midway'?'8-0':name==='bargain'?'1T-0':d.track
 let hour=12
 while(!onStage(d.code,key,hour)&&hour<21.5)hour+=.5
 if(!onStage(d.code,key,hour))throw Error('Quiet arrival '+name)
 const route=s.routes[d.track],at=d.s+scene.along
 const point=route.pose(at+3.1,d.side*2.1)
 const target=route.pose(at,d.side*(1.35+Math.min(3.18,d.width-.55)))
 point.bearing=Math.atan2(target.x-point.x,point.z-target.z)
 point.pitch=Math.atan2(target.y-point.y-.14,Math.hypot(target.x-point.x,target.z-point.z))
 settings.season=scene.season??'summer'
 await s.prepare({mode:'walk',key,point,time:hour*3600+2.25})
 for(let i=0;i<3;i++)s.frame(1/hz,{})
 ratikka.loading=false
 ratikka.play()
 const clip=speechIndex.voices.find(v=>v.role===name)
 return {key,name,clip:clip.id,caption:clip.subtitle}
}"""


def exercise(browser, url, folder, keys, phone=False):
    out = OUT/'speech'/folder
    out.mkdir(exist_ok=True, parents=True)
    view = dict(width=390, height=844) if phone else dict(width=1030, height=655)
    page = browser.new_page(viewport=view,is_mobile=phone,has_touch=phone)
    errors, clips = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: clips.append(urlparse(r.url).path.split('/')[-1]) if '/audio/speech/' in r.url and urlparse(r.url).path.endswith('.mp3') else None)
    page.add_init_script("""(()=>{
        localStorage.setItem('ratikka.v1.preferences',JSON.stringify({quality:0,volume:.68,effects:1,music:0,muted:false}))
        const create=AudioContext.prototype.createDynamicsCompressor
        AudioContext.prototype.createDynamicsCompressor=function(){
          const output=create.call(this);window.__gameOutput=output;return output
        }
    })()""")
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke',timeout=120000)
    assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
    page.evaluate("""async()=>{
      await ratikka.stage.sound.start()
      window.speechIndex=await (await fetch('/audio/speech/index.json')).json()
      const load=document.querySelector('#load')
      load.hidden=false;load.classList.remove('out')
    }""")
    assert not page.locator('#voice-credit').count()
    assert 'AI-generated' not in page.locator('#load').inner_text()
    page.screenshot(path=out/'loading.jpg')
    page.evaluate("document.querySelector('#load').hidden=true")
    page.get_by_role('button',name='Settings',exact=True).click()
    page.locator('[data-tab="sound"]').click()
    assert 'AI-generated' not in page.locator('body').inner_text()
    for field in ('calls','voices','captions'):
        setting=page.locator('[data-setting="'+field+'"]')
        assert setting.is_checked(),field
        setting.locator('..').click()
        assert not page.evaluate('key=>ratikka.settings[key]',field)
        setting.locator('..').click()
        assert page.evaluate('key=>ratikka.settings[key]',field)
    page.locator('[data-setting="speech"]').scroll_into_view_if_needed()
    page.screenshot(path=out/'controls.jpg')
    page.keyboard.press('Escape')
    page.locator('#screen').wait_for(state='hidden')
    page.evaluate(COLLECT)
    for name in keys:
        for hz in (15,60):
            count=len(clips)
            row=page.evaluate(START if '-' in name else STREET,[name,hz])
            try:
                page.wait_for_function("""line=>{
                  const tag=document.querySelector('#speech-caption')
                  return !tag.hidden && tag.innerText===line
                }""",arg=row['caption'],timeout=6000)
            except Exception:
                print(row, clips[count:], errors[:2],page.evaluate("""()=>{
                  const {game:g,stage:s}=ratikka
                  return [g.mode,g.next,g.key,g.view,g.train.speed,g.paused,s.sound.context().state,document.querySelector('#speech-caption').outerHTML]
                }"""),flush=True)
                raise
            page.screenshot(path=out/f'{name}-{hz}.jpg')
            assert clips[count:]==[row['clip']+'.mp3'],(name,clips[count:])
            print(name,hz,row,flush=True)
            if hz==15:
                page.evaluate('ratikka.open("pause")')
                page.locator('#speech-caption').wait_for(state='hidden')
                page.evaluate('ratikka.play()')
            page.locator('#speech-caption').wait_for(state='hidden',timeout=7000)
            assert clips[count:]==[row['clip']+'.mp3']
    page.evaluate('ratikka.settings.muted=true')
    count=len(clips)
    page.evaluate(START,[keys[0],60])
    page.wait_for_timeout(800)
    assert count==len(clips) and page.locator('#speech-caption').is_hidden()
    page.evaluate("""()=>{
        ratikka.loading=true
        Object.assign(ratikka.settings,{muted:false,captions:false})
    }""")
    with page.expect_request(lambda r: '/speech/stops/' in r.url and urlparse(r.url).path.endswith('.mp3'),timeout=6000) as playing:
        final=page.evaluate(START,[keys[0],60])
    assert urlparse(playing.value.url).path.endswith('/'+final['clip']+'.mp3')
    page.wait_for_function("""line=>{
        const tag=document.querySelector('#speech-caption')
        return tag.textContent===line && tag.hidden
    }""",arg=final['caption'],timeout=6000)
    assert count+1==len(clips),(count,clips[count:])
    reading=page.evaluate('meter()')
    print(reading,flush=True)
    assert .001<reading['rms']<reading['peak']<1 and reading['total']>48000
    assert not errors,errors[:5]
    page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--webkit',action='store_true')
    parser.add_argument('--phone',action='store_true')
    args=parser.parse_args()
    rows=json.loads((args.web/'audio/speech/index.json').read_bytes())
    print('Station announcements and encounter voices.',len(rows['stops']),len(rows['voices']),flush=True)
    keys=['12-0','12-1']
    if '15-0' in json.loads(gzip.decompress((args.web/'city/paths.rc').read_bytes()))['routes']:
        keys += ['15-0','15-1']
    keys += ['nesting','otter','midway','beacon']
    with serve(args.web.resolve()) as url:
        if args.webkit:
            with sync_playwright() as pw:
                webkit=pw.webkit.launch(headless=True)
                try:
                    exercise(webkit,url,'webkit',keys,args.phone)
                finally:
                    webkit.close()
        else:
            with chromium() as client:
                exercise(client,url,'phone' if args.phone else 'desktop',keys,args.phone)


if __name__=='__main__':
    main()
