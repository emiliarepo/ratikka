"""Measure music, vehicle and announcement levels in the real client, in LUFS over 400 ms.

STAGE holds city/ and release.json, as for the visual checks.
nice -n 15 env PYTHONPATH=.:qa .venv/bin/python -m qa.music_balance "$STAGE" tram metro
"""
import argparse
import json
import math
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

# K-weighted power of everything that reaches the output, one meter for each source, taken on the audio thread.
METERS = r"""() => {
  const Base=window.AudioContext,connect=AudioNode.prototype.connect
  const code=`registerProcessor('meters',class extends AudioWorkletProcessor{
    constructor(){super();this.n=0;this.sum=new Float64Array(6)}
    process(inputs){
      inputs.forEach((input,i)=>input.forEach(c=>{for(const v of c)this.sum[i]+=v*v}))
      this.n+=128
      if(this.n>=sampleRate/10){this.port.postMessage([currentTime,...Array.from(this.sum,v=>v/this.n)]);this.n=0;this.sum.fill(0)}
      return true
    }})`
  window.levels=[];window.names=[]
  window.AudioContext=class extends Base{
    constructor(...a){
      super(...a)
      this.ready=this.audioWorklet.addModule(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))).then(()=>{
        this.meters=new AudioWorkletNode(this,'meters',{numberOfInputs:6,numberOfOutputs:1})
        this.meters.port.onmessage=e=>levels.push(e.data)
        connect.call(this.meters,this.destination)
        for(const [node,i] of this.waiting)this.tap(node,i)
      })
      this.waiting=[]
    }
    tap(node,i){
      const shelf=this.createBiquadFilter(),low=this.createBiquadFilter()
      Object.assign(shelf,{type:'highshelf'});shelf.frequency.value=1500;shelf.gain.value=4
      Object.assign(low,{type:'highpass'});low.frequency.value=38;low.Q.value=-6
      connect.call(node,shelf);connect.call(shelf,low);connect.call(low,this.meters,0,i)
    }
  }
  AudioNode.prototype.connect=function(node,...rest){
    if(node===this.context.destination&&this!==this.context.meters){
      const c=this.context,i=names.push(this.constructor.name)-1
      c.meters?c.tap(this,i):c.waiting.push([this,i])
    }
    return connect.call(this,node,...rest)
  }
}"""
STARTS = dict(tram=dict(mode='drive', key='12-0', s=700, time=57600, view='cab'),
              saloon=dict(mode='ride', key='12-0', s=700, time=57600, view='saloon'),
              street=dict(mode='walk', key='12-0', s=700, time=57600))


def loud(rows, bus=None):
    """Mean level of a stretch. No bus means all of them."""
    power = [row[bus+1] if bus is not None else sum(row[1:]) for row in rows]
    return round(-.691+10*math.log10(max(1e-12, sum(power)/max(1, len(power)))), 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('scenes', nargs='+', choices=[*STARTS, 'metro'])
    parser.add_argument('--piece', help='Play this piece instead of the next one')
    args = parser.parse_args()
    with pinned_city(args.stage, ROOT/'web') as url, chromium() as browser:
        for scene in args.scenes:
            page = browser.new_page(viewport=dict(width=800, height=500))
            page.set_default_timeout(150000)
            page.on('console', lambda m: 'navailable' in m.text and print(m.text[:300], flush=True))
            page.add_init_script('('+METERS+')()')
            expose_player(page)
            page.goto(url)
            page.wait_for_function('window.player && window.__ratikkaSmoke')
            page.evaluate("""()=>{const a=window.app=player;Object.assign(a.settings,{quality:0,resolution:.6,shadows:false,reflections:false,optics:false,
              journeys:'off',live:false,weather:'clear',season:'summer'});a.stage.resize()
              const box=document.getElementById('speech-caption');window.calls=[]
              new MutationObserver(()=>calls.push([a.score.ctx.currentTime,box.textContent])).observe(box,{childList:true,characterData:true,subtree:true})}""")
            page.keyboard.press('Shift')
            page.mouse.click(5, 5)
            page.evaluate("""async ([scene,start])=>{
              if(scene==='metro'){await app.connectMetro();if(!app.subway)throw Error('No Metro in this city');app.subway.launch({mode:'ride',index:5,direction:1,line:'M1',time:43200})}
              else await app.start(start)
            }""", [scene, STARTS.get(scene)])
            page.wait_for_function('app.playing&&!app.loading&&app.score.ctx?.state==="running"')
            page.evaluate("async ()=>{await app.score.ctx.ready;app.input.keys.KeyW=true}")
            now = lambda: page.evaluate('app.score.ctx.currentTime')
            page.wait_for_timeout(14000)
            begin = now()
            page.wait_for_timeout(9000)
            noise = begin, now()
            page.evaluate("""piece=>{const s=app.score;s.settings.journeys='often';s.configure();s.next=0;if(piece)s.load(piece)}""", args.piece)
            page.wait_for_function('!!app.score.cue')
            page.wait_for_timeout(12000)
            quiet = now()
            page.wait_for_timeout(6000)
            before = quiet, now()
            if scene != 'metro':
                page.evaluate("app.stage.sound.speaking(app.settings.volume*app.settings.speech).sayStop('H0740')")
                page.wait_for_timeout(9000)
            else:
                page.wait_for_function('calls.some(c=>c[0]>%f&&c[1])' % quiet, timeout=120000)
                page.wait_for_timeout(9000)
            data = page.evaluate('({levels,names,calls,piece:app.score.current||app.score.previous,below:app.score.below,settings:app.settings.volume})')
            rows = data['levels']
            part = lambda span: [r for r in rows if span[0] <= r[0] < span[1]]
            call = next((c for c in data['calls'] if c[0] > quiet and c[1]), None)
            end = next((c[0] for c in data['calls'] if call and c[0] > call[0]), now())
            music = data['names'].index('GainNode') if 'GainNode' in data['names'] else 0
            print(json.dumps(dict(scene=scene, piece=data['piece'], below=data['below'], sources=data['names'], seconds=len(rows)/10), ensure_ascii=False))
            print('  travel sounds', loud(part(noise)), [loud(part(noise), i) for i in range(len(data['names']))])
            print('  music', loud(part(before), music), 'with travel', loud(part(before)))
            if call:
                during = part((call[0]+.3, end))
                print('  call', call[1], f'{end-call[0]:.1f} s: all', loud(during), 'music', loud(during, music),
                      'by source', [loud(during, i) for i in range(len(data['names']))], 'music after', loud(part((end+3, end+5)), music))
            (ROOT/'.local'/f'balance-{scene}.json').write_text(json.dumps(data))
            page.close()


if __name__ == '__main__':
    main()
