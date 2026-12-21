from qa.browser import chromium,serve,ROOT
with serve(ROOT) as url, chromium() as b:
 p=b.new_page()
 p.goto(url+'/web/audio/')
 p.evaluate("""async()=>{window.make=(await import('/web/audio/index.js')).createSoundscape;
 window.Real=AudioContext; window.count=0; window.AudioContext=class extends Real{constructor(){super(); window.live=this; count++}};
 window.s=make();s.update({volume:0});s.bell();if(count)throw Error('eager context');
 document.body.onclick=()=>window.started=s.start()}""")
 p.locator("body").click()
 print(p.evaluate("""async()=>{await started;await s.start();if(count!==1||live.state!=='running')throw Error('startup');
 s.update({view:'walk',rave:{set:'house',distance:5,pan:0}});
 await s.suspend(); if(live.state!=='suspended')throw Error('pause');
 await s.resume();if(live.state!=='running')throw Error('resume');await s.dispose();await s.dispose(); await s.start();return [count,live.state]}"""))
 for fps in [15,60]:
  print(fps,p.evaluate("""async fps=>{
 const rate=48000,duration=54;
 const c=new OfflineAudioContext(2,rate*duration,rate);
 let alive=0;
 for(const name of ['createOscillator','createBufferSource']){
 const orig=c[name].bind(c); c[name]=()=>{let n=orig();alive++;n.addEventListener('ended',()=>alive--);return n}}
 window.AudioContext=function(){return new Proxy(c,{get(t,k){if(k==='resume'||k==='close')return async()=>{};let v=t[k];return typeof v==='function'?v.bind(t):v}})};
 const s=make();await s.start(); const base=alive;
 let pending=c.suspend(.001), rendered=c.startRendering();
 for(let i=0;i<duration*fps;i++){
 await pending;
 const t=i/fps, n=Math.floor(t);
 if(n>=34){
 const set=n<43?'house':n<46?'breaks':'dub';
 const rave=n<52?{set,distance:n===48?110:5,pan:n<43?-1:1}:undefined;
 s.update({time:t,dt:1/fps,view:'walk',hour:22,distance:500,rave,muted:n===49,volume:n===50?0:1});
 }else s.update({time:t,dt:1/fps,speed:n>=20&&n<32?22*(1-Math.abs(t-26)/6):n===1||n===2||n===3?12:n===4?-12:n===5?9:n===6||n===7?12:0,
 traction:n>=20&&n<26?1:n===1?1:n===4?-1:0,brake:n>=26&&n<32?1:n===3?1:0,
 curvature:n===26?-.04:n===5?.04:0,bridge:n===5||n===26,view:n===26?'exterior':n===2||n===8?'saloon':n>=6&&n<=7?'exterior':n>=10&&n<=13?'walk':'cab',
 distance:n===7?500:0,doors:n===8?t-8:n===9?10-t:0,
 walking:n===10?1.6:0,weather:n===26?'rain':n===11?'rain':n===12?'snow':'clear',
 watery:n===11?1:0,wind:n===11?1:0,city:n===11?1:0,muted:n===15});
 if(i===26*fps||i===14*fps||i===15*fps)s.bell();
 if(i+1<duration*fps)pending=c.suspend((i+1)/fps);
 await c.resume();
 }
 const audio=await rendered;
 await new Promise(r=>setTimeout(r,40));
 let peak=0;const rms=[];
 for(let i=0;i<duration;i++){
 let sum=0;
 for(let ch=0;ch<2;ch++)for(const a of audio.getChannelData(ch).subarray((i+.2)*rate,(i+1)*rate)){peak=Math.max(peak,Math.abs(a));sum+=a*a}
 rms.push(Math.round(10*Math.log10(sum/(1.6*rate)+1e-14)))}
 for(let ch=0;ch<2;ch++)for(const a of audio.getChannelData(ch))peak=Math.max(peak,Math.abs(a));
 if(!(peak<1&&rms[15]<-90&&rms[6]>rms[7]+10&&rms[1]>rms[0]+5&&alive===base&&rms[25]>=rms[20]+4&&rms[27]>=rms[31]+4))throw Error(JSON.stringify({peak,rms,alive,base}));
 const left=audio.getChannelData(0),right=audio.getChannelData(1);
 function power(samples,start){
 let sum=0;
 for(const x of samples.subarray((start+.25)*rate,(start+.95)*rate))sum+=x*x;
 return sum;
 }
 // House's second note is a fifth above A4. Measure it again two bars later.
 function fifth(step){
 const start=Math.round((34.025+step*15/124)*rate);
 let a=0,b=0;
 for(let i=0;i<.085*rate;i++){
 const phase=2*Math.PI*659.255*i/rate;
 a+=left[start+i]*Math.sin(phase);b+=left[start+i]*Math.cos(phase);
 }
 return Math.hypot(a,b);
 }
 const call=fifth(3),answer=fifth(35),rest=fifth(33);
 if(!(power(left,35)>10*power(right,35)&&power(right,44)>10*power(left,44)
   &&rms[47]>rms[48]+10&&rms[49]<-90&&rms[50]<-90&&rms[51]>rms[53]+10
   &&call>answer&&answer>rest*3))throw Error(JSON.stringify({rms,call,answer,rest}));
 return {peak,rms,alive,base,call,answer,rest}
 }""",fps))
