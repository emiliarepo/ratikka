"""Run from the project root with python -m qa.voices. No output to speakers."""
from qa.browser import ROOT, serve, sync_playwright

START = """async () => {
 const {createSoundscape} = await import('/web/audio/index.js');
 window.make = createSoundscape;
 window.Real = AudioContext;
 let count = 0;
 window.AudioContext = class extends Real {
   constructor(){super(); count++}
 };
 const s = make();
 s.update({stock:'sparakoff', muted:true});
 if(count) throw Error('eager context');
 document.body.onclick = () => window.ready = (async () => {
   await s.start(); await s.start();
   const c = s.context();
   if(count !== 1 || c.state !== 'running') throw Error('start');
   await s.suspend();
   if(c.state !== 'suspended') throw Error('pause');
   await s.resume();
   await Promise.all([s.suspend(), s.resume()]);
   if(c.state !== 'running') throw Error('fast resume');
   await s.dispose(); await s.start();
   if(c.state !== 'closed' || count !== 1) throw Error('dispose');
   return 'startup, pause, fast resume and disposal passed';
 })();
}"""

RENDER = """async ([stock, fps]) => {
 const rate = 48000, seconds = 16;
 const c = new OfflineAudioContext(2, seconds * rate, rate);
 let time = 0;
 // Schedule the same frame sequence before rendering. WebKit lacks offline suspend.
 window.AudioContext = function(){return new Proxy(c,{get(t,k){
   if(k==='currentTime') return time;
   if(k==='state') return 'running';
   if(k==='resume'||k==='close'||k==='suspend') return async()=>{};
   const v=t[k];return typeof v==='function'?v.bind(t):v;
 }})};
 const s=make();
 if(stock===null) stock=undefined;
 s.update({stock});
 await s.start();
 for(let i=0;i<seconds*fps;i++){
   time=i/fps;
   const t=time, n=Math.floor(t);
   if(n===12){if(t===12)await s.suspend();continue}
   if(t===13)await s.resume();
   s.update({stock:n===10?'valmet':n===11?'sparakoff':stock,
     time:t,dt:1/fps,view:'saloon',
     speed:n===1?(t-1)*10:n===2||n===3?10:n===4?(5-t)*10:
           n===7?-9:n===8||n===9?21:n>=13?11:0,
     traction:n===1||n===2||n===8||n===9||n>=13?1:n===7?-1:0,
     brake:n===4?1:0, curvature:n===8?.04:0,bridge:n===8,
     doors:n===5?t-5:n===6?7-t:n===10?1:0,
     weather:n===8?'rain':'clear', muted:n===9||n===15});
   if(t===8||t===9)s.bell();
 }
 const audio=await c.startRendering();
 const rms=[],energy=Array(seconds).fill(0);
 let peak=0, edge=0;
 for(let ch=0;ch<2;ch++){
   const a=audio.getChannelData(ch);
   for(let i=0;i<a.length;i++){
     const n=Math.floor(i/rate);
     peak=Math.max(peak,Math.abs(a[i]));
     if(i%rate>=rate*.25)energy[n]+=a[i]*a[i];
     if(i>0 && [10,11,12,13,15].includes(n) && i%rate<rate*.02)
       edge=Math.max(edge,Math.abs(a[i]-a[i-1]));
   }
 }
 for(const e of energy)rms.push(+((10*Math.log10(e/(rate*1.5)+1e-14)).toFixed(2)));
 const a=audio.getChannelData(0);
 function tone(f){
   let re=0,im=0;
   for(let i=rate*2.5;i<rate*3;i++){
     const phase=2*Math.PI*f*i/rate;
     re+=Math.cos(phase)*a[i];im+=Math.sin(phase)*a[i];
   }
   return Math.round(20*Math.log10(4*Math.hypot(re,im)/rate+1e-10));
 }
 return {peak,edge,rms,tones:[tone(164),tone(302),tone(142),tone(172)]};
}"""

with serve(ROOT) as url, sync_playwright() as pw:
    for engine in [pw.chromium, pw.webkit]:
        browser = engine.launch(**({'channel':'chromium','args':['--mute-audio']} if engine == pw.chromium else {}))
        page = browser.new_page()
        page.goto(url + '/web/audio/')
        page.evaluate(START)
        page.locator('body').click()
        print(engine.name, page.evaluate('ready'), flush=True)
        for index, stock in enumerate(['x54', 'valmet', 'sparakoff', 'x34']):
            for fps in [15, 60]:
                result = page.evaluate(RENDER, [stock, fps])
                print(stock, fps, result, flush=True)
                rms = result['rms']
                assert 0 < result['peak'] < .85 and result['edge'] < .1
                assert max(rms[9], rms[12], rms[15]) < -85
                assert min(rms[2], rms[5], rms[6], rms[7]) > rms[0] + 4
                assert result['tones'][index] > -50
                if fps == 15:
                    slow = rms
                else:
                    assert max(abs(a-b) for a,b in zip(slow, rms)) < 3
            if index == 0:
                default = page.evaluate(RENDER, [None,60])
                assert abs(default['peak'] - result['peak']) < .005, default
                assert max(abs(a-b) for a,b in zip(default['rms'], rms)) < .1, default
        browser.close()
