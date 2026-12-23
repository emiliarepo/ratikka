"""Listen to the calls of real Metro rides, from the timetable to the sound that comes out.

Run PYTHONPATH=.:qa .venv/bin/python -m qa.metro_speech STAGE, or leave STAGE out for the installed city.
"""
import argparse
from pathlib import Path
from urllib.parse import urlparse

from browser import ROOT, chromium, serve
from fleet_menu import ready
from metro_planner import launch_metro, select_metro
from qa.regional_selector import pinned_city

# These follow each other on M1. The calls of the other stations work the same way.
STOPS = [
    ('H0010', 'Koivusaari / Björkholmen'),
    ('H0012', 'Lauttasaari / Drumsö'),
    ('H0014', 'Ruoholahti / Gräsviken'),
    ('H0016', 'Kamppi / Kampen'),
    ('H0342', 'Rautatientori / Järnvägstorget'),
    ('H0020', 'Helsingin yliopisto / H:fors universitet'),
    ('H0251', 'Hakaniemi / Hagnäs'),
    ('H0024', 'Sörnäinen / Sörnäs'),
    ('H0026', 'Kalasatama / Fiskehamnen'),
    ('H0028', 'Kulosaari / Brändö'),
]

# Keep the real destination clock running behind a silent gain. Probe the last
# compressor created (the metro limiter), downstream of speech volume and mute.
PROBE = """(()=>{
 localStorage.setItem('ratikka.v1.preferences',JSON.stringify({
   quality:0,volume:.7,effects:0,music:0,speech:1,muted:false,calls:true,captions:true
 }))
 const connect=AudioNode.prototype.connect
 AudioNode.prototype.connect=function(to,...args){
   if(to!==this.context.destination)return connect.call(this,to,...args)
   const sink=this.context.createGain()
   sink.gain.value=0
   connect.call(sink,to)
   connect.call(this,sink,...args)
   if(this instanceof DynamicsCompressorNode){
     const meter=this.context.createAnalyser()
     meter.fftSize=4096
     connect.call(this,meter)
     const data=new Float32Array(meter.fftSize)
     window.peak=()=>{
       meter.getFloatTimeDomainData(data)
       return Math.max(...data.map(Math.abs))
     }
   }
   return to
 }
 window.beeps=[]
 const start=AudioParam.prototype.setValueAtTime
 AudioParam.prototype.setValueAtTime=function(value,at){
   if(value===938)beeps.push(at)
   return start.call(this,value,at)
 }
})()"""

SETUP = """hz=>{
 const client=ratikka.subway
 const frame=client.frame.bind(client)
 // Replace animation timing and skip GPU draws only. Keep the world, service,
 // controls, HUD and sound updates on the normal metro frame path.
 client.frame=()=>{}
 ratikka.stage.display.render=()=>{}
 let now=performance.now()
 window.step=seconds=>{
   for(let i=0;i<Math.round(seconds*hz);i++)frame(now+=1000/hz,1/hz,ratikka.input.sample(1/hz))
 }
 const tag=document.querySelector('#speech-caption')
 window.lines=[]
 new MutationObserver(records=>{
   for(const record of records)for(const node of record.addedNodes)
     if(node.textContent)lines.push(node.textContent)
 }).observe(tag,{childList:true})
}"""


def exercise(browser, url, hz):
    phone = hz == 60
    page = browser.new_page(viewport=dict(width=390, height=844) if phone else dict(width=1100, height=700),
                            is_mobile=phone, has_touch=phone)
    clips, errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: clips.append(urlparse(r.url).path.split('/')[-1]) if '/speech/stops/' in r.url else None)
    page.add_init_script(PROBE)
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    names = page.evaluate("ratikka.subway.data.stations.map(s=>s.fi+' / '+s.sv)")
    stops = [item for item in STOPS if item[1] in names]
    first = names.index(stops[0][1])
    assert len(stops) > 2 and names[first:first+len(stops)] == [line for _, line in stops], names
    inventory = page.request.get(url+'/audio/speech/index.json').json()['stops']
    for clip, line in stops:
        assert [row['id'] for row in inventory if row['fi']+' / '+row['sv'] == line] == [clip], line
    page.evaluate(SETUP, hz)
    tag = page.locator('#speech-caption')

    def click(action, root='#page'):
        button = page.locator(f'{root} [data-do="{action}"]').first
        button.tap() if phone else button.click()

    def ride(seconds):
        # A call has two real seconds to load, so let the page work between the steps.
        for _ in range(seconds):
            page.evaluate('step(1)')

    def aboard(line):
        # The train's own displays show the stop inside, so there is no sign on the screen to read.
        assert page.evaluate("""()=>{
          const {route,train}=ratikka.metro.journey,{fi,sv}=route.stations[train.stop??train.next]
          return fi+' / '+sv
        }""") == line

    def begin(index, mode='ride'):
        origin = index - 1 if index else 1
        select_metro(page, mode, first+origin, int(index == 0), touch=phone)
        launch_metro(page, mode, touch=phone)
        assert page.evaluate('ratikka.metro.journey.mode') == mode
        aboard(stops[origin][1])
        assert tag.is_hidden()
        page.evaluate('step(1)')

    def home():
        click('pause', '#hud-tools')
        assert tag.is_hidden()
        click('home')
        page.wait_for_function('!ratikka.metro && ratikka.game.mode==="menu"')
        assert not errors, errors

    def call(index):
        clip, line = stops[index]
        page.evaluate('step(10)')
        assert not clips and tag.is_hidden(), clips
        ride(3)
        aboard(line)
        tag.wait_for(timeout=4000)
        assert tag.inner_text() == line
        page.wait_for_function('peak()>.01', timeout=2000)
        page.evaluate('step(2)')
        assert clips == [clip+'.mp3'] and page.evaluate('lines') == [line], (clips, page.evaluate('lines'))
        print(hz, line, clips, flush=True)
        clips.clear()
        page.evaluate('lines.length=0')

    defects = []
    control = stops[1][0]+'.mp3'
    for index in [*range(1, len(stops)), 0]:
        begin(index)
        call(index)
        if index == 1:
            click('pause', '#hud-tools')
            assert tag.is_hidden()
            click('back')
            page.evaluate('step(1)')
        elif index == 2:
            page.evaluate("ratikka.setting('muted',true); step(.2)")
            page.wait_for_timeout(250)
            level = page.evaluate('peak()')
            if level > .0001 or tag.is_visible():
                defects.append((hz, 'live mute', level, tag.is_visible()))
            page.evaluate("ratikka.setting('muted',false); step(.2)")
        else:
            tag.wait_for(state='hidden', timeout=5000)
        page.wait_for_function('peak()<.0001')
        assert not clips and not page.evaluate('lines')
        home()

    for key, value in [('calls', False), ('speech', 0), ('captions', False), ('muted', True)]:
        page.evaluate('([k,v])=>ratikka.setting(k,v)', [key, value])
        begin(1)
        ride(13)
        if key == 'captions':
            page.wait_for_function('peak()>.01', timeout=2000)
            assert clips == [control]
        else:
            if key == 'muted':
                page.evaluate("ratikka.setting('muted',false); step(5)")
            page.wait_for_timeout(250)
            assert not clips and page.evaluate('peak()<.0001'), (key, clips)
        assert tag.is_hidden(), key
        home()
        clips.clear()
        page.evaluate('lines.length=0')
        page.evaluate('([k,v])=>ratikka.setting(k,v)', [key, 1 if key == 'speech' else not value])

    begin(1, 'drive')
    page.evaluate('beeps.length=0; step(9)')
    assert page.evaluate('ratikka.metro.journey.train.doors===1 && !beeps.length')
    page.keyboard.press('Space')
    page.evaluate('step(2)')
    assert page.evaluate('beeps.length===3 && ratikka.metro.journey.train.doors===0'), page.evaluate('beeps')
    page.keyboard.down('w')
    page.evaluate('step(6)')
    page.keyboard.up('w')
    tag.wait_for(timeout=4000)
    assert tag.inner_text() == stops[1][1]
    page.wait_for_function('peak()>.01', timeout=2000)
    home()
    assert clips == [control]
    clips.clear()
    page.evaluate('lines.length=0')

    # Hold a real response across exit, then release it in a different train.
    pending = []
    page.route(lambda url: urlparse(url).path.endswith('/speech/stops/'+control), lambda route: pending.append(route))
    begin(1)
    ride(13)
    page.wait_for_timeout(100)
    assert len(pending) == 1
    home()
    begin(len(stops)-1)
    pending[0].continue_()
    page.wait_for_timeout(400)
    assert tag.is_hidden() and not page.evaluate('lines') and page.evaluate('peak()<.0001')
    home()
    print(hz, 'controls, driver and exit checked', defects, flush=True)
    page.close()
    return defects


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', nargs='?', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    with pinned_city(args.stage, args.web) if args.stage else serve(args.web.resolve()) as url, chromium() as browser:
        failures = [item for hz in (15, 60) for item in exercise(browser, url, hz)]
        assert not failures, failures
