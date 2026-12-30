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
 s.update({view:'walk',rave:{set:'helios',distance:5,pan:0}});
 await s.suspend(); if(live.state!=='suspended')throw Error('pause');
 await s.resume();if(live.state!=='running')throw Error('resume');await s.dispose();await s.dispose(); await s.start();return [count,live.state]}"""))
 # Both rates render at the same time, once each soundscape has started.
 p.evaluate("""async()=>{
 const rate=48000,{ownTram}=await import('/web/audio/pack.js');
 window.offline=async(duration,light)=>{
 const c=new OfflineAudioContext(2,rate*duration,rate),count={alive:0,loads:0,made:0};
 const decode=c.decodeAudioData.bind(c);
 c.decodeAudioData=async data=>{const buffer=await decode(data);count.loads++;return buffer};
 for(const name of ['createOscillator','createBufferSource']){
 const orig=c[name].bind(c); c[name]=()=>{let n=orig();count.alive++;n.addEventListener('ended',()=>count.alive--);return n}}
 window.AudioContext=function(){return new Proxy(c,{get(t,k){if(k==='resume'||k==='close')return async()=>{};if(String(k).startsWith('create'))count.made++;let v=t[k];return typeof v==='function'?v.bind(t):v}})};
 const s=make(undefined,light);await s.start();
 return {c,s,count};
 };
 // A car goes by from left to right while others stand far away, at a walker's ears.
 window.passing=async light=>{
 const {c,s,count}=await offline(8,light),fps=30,made=count.made,crowd=Array.from({length:24},(_,i)=>({id:i+9,kind:'road',type:'car',x:90,y:-1,z:60+i,gain:.02,cut:700,speed:0,seed:i}));
 let pending=c.suspend(.001),rendered=c.startRendering(),spent=0;
 for(let i=0;i<8*fps;i++){
 await pending;
 const t=i/fps,placed=[{id:1,kind:'road',type:'car',x:-44+11*t,y:-1.2,z:4,gain:1,cut:2e4,speed:11,seed:3},...crowd],from=performance.now();
 s.update({time:t,dt:1/fps,view:'walk',placed});
 spent+=performance.now()-from;
 if(i+1<8*fps)pending=c.suspend((i+1)/fps);
 await c.resume();
 }
 const audio=await rendered,power=(ch,a,b)=>10*Math.log10(audio.getChannelData(ch).subarray(a*rate,b*rate).reduce((n,x)=>n+x*x,0)/((b-a)*rate)+1e-14);
 const row={before:[power(0,2,3),power(1,2,3)],close:power(0,3.6,4.4),after:[power(0,5,6),power(1,5,6)],step:spent/(8*fps),made:count.made-made};
 if(!(row.before[0]>row.before[1]+2&&row.after[1]>row.after[0]+2&&row.close>row.before[0]+3&&row.step<.6&&row.made===0))throw Error(JSON.stringify(row));
 return row;
 };
 // The bell, moving doors and joints all at once, after the last stage of the browser.
 window.together=async light=>{
 const {c,s}=await offline(6,light),fps=30,views=['cab','saloon','exterior'];
 let pending=c.suspend(.001),rendered=c.startRendering();
 for(let i=0;i<6*fps;i++){
 await pending;
 const t=i/fps,view=views[Math.floor(t/2)],frame={time:t,dt:1/fps,stock:'x54',view,distance:1.5,speed:9,traction:1,doors:Math.abs(t%2-1)};
 s.update({...frame,placed:ownTram(frame).map(part=>({...part,knocks:i%8?undefined:[.15,0]}))});
 if(i%9===0)s.bell();
 if(i+1<6*fps)pending=c.suspend((i+1)/fps);
 await c.resume();
 }
 const audio=await rendered,peaks=views.map((_,k)=>Math.max(...[0,1].map(ch=>audio.getChannelData(ch).subarray(k*2*rate,(k+1)*2*rate).reduce((top,x)=>Math.max(top,Math.abs(x)),0))));
 if(!peaks.every(peak=>peak>.05&&peak<1))throw Error('Too loud together: '+peaks);
 return peaks;
 };
 window.ride=async(fps,{c,s,count})=>{
 const rate=48000,duration=54;
 const base=count.alive;
 let pending=c.suspend(.001), rendered=c.startRendering();
 for(let i=0;i<duration*fps;i++){
 await pending;
 const t=i/fps, n=Math.floor(t);
 if(n>=34){
 const set=n<43?'helios':n<46?'switchyard':'orchid';
 const rave=n<52?{set,distance:n===48?110:5,pan:n<43?-1:1}:undefined;
 s.update({time:t,dt:1/fps,view:'walk',hour:22,distance:500,rave,muted:n===49,volume:n===50?0:1});
 if(i%fps===0&&[34,43,46,51].includes(n)){
   const expected=[34,43,46,51].indexOf(n)+1;
   for(let j=0;j<500&&count.loads<expected;j++)await new Promise(r=>setTimeout(r,10));
   if(count.loads!==expected)throw Error('Missing set '+set);
 }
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
 if(!(peak<1&&rms[15]<-90&&rms[6]>rms[7]+10&&rms[1]>rms[0]+5&&count.alive===base&&rms[25]>=rms[20]+4&&rms[27]>=rms[31]+4))throw Error(JSON.stringify({peak,rms,alive:count.alive,base}));
 const left=audio.getChannelData(0),right=audio.getChannelData(1);
 function power(samples,start){
 let sum=0;
 for(const x of samples.subarray((start+.25)*rate,(start+.95)*rate))sum+=x*x;
 return sum;
 }
 if(!(power(left,35)>10*power(right,35)&&power(right,44)>10*power(left,44)
   &&rms[47]>rms[48]+10&&rms[49]<-90&&rms[50]<-90&&rms[51]>rms[53]+10
   &&rms[35]>-20&&rms[44]>-20&&count.loads===4))throw Error(JSON.stringify({rms,loads:count.loads}));
 return {fps,peak,rms,alive:count.alive,base,loads:count.loads}
 };
 }""")
 for light in [False,True]:
  print('phone' if light else 'computer',p.evaluate("light=>passing(light)",light),'together',p.evaluate("light=>together(light)",light))
 for row in p.evaluate("""async()=>{
 const starts=[];for(const fps of [15,60])starts.push([fps,await offline(54,false)]);
 return Promise.all(starts.map(([fps,start])=>ride(fps,start)));
 }"""):print(row)
