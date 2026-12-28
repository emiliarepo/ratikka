// @ts-nocheck
// Throwaway preview only: works out where a finger should be, and shows it as a strip of light and dark cells for the computer to read.
const LINES={"walk":[[-53,-182],[-54.2,-183.5],[-54.2,-180.5],[-57.2,-177.5],[-61.7,-177.5],[-75.2,-164],[-75.2,-162.5],[-78.2,-159.5],[-78.2,-114.5],[-76.7,-113],[-76.7,-101],[-78.2,-99.5],[-78.2,-96.5],[-82.7,-92],[-85.7,-90.5],[-99.2,-90.5],[-100.7,-89],[-127.7,-89],[-129.2,-87.5],[-132.2,-89],[-150.2,-89],[-160.7,-99.5],[-162.2,-102.5],[-181.7,-102.5],[-184.7,-105.5],[-184.7,-104.9]],"ride":[[-184.7,-104.9],[-183.7,-103.9],[-176.2,-103.9],[-174.7,-102.4],[-161.2,-102.4],[-159.7,-99.4],[-149.2,-88.9],[-132.7,-88.9],[-131.2,-87.4],[-111.7,-87.4],[-110.2,-88.9],[-89.2,-88.9],[-87.7,-90.4],[-80.2,-90.4],[-71.2,-81.4],[-69.7,-81.4],[-59.2,-69.4],[-54.7,-69.4],[-50.2,-63.4],[-45.7,-54.4],[-45.7,-51.4],[-44.2,-49.9],[-44.2,-27.4],[-42.7,-25.9],[-42.7,-4.9],[-41.2,-3.4],[-41.2,8.6],[-38.2,11.6],[-38.2,14.6],[-36.7,16.1],[-36.7,20.6],[-35.2,22.1],[-35.2,35.6],[-33.7,37.1],[-33.7,50.6],[-29.2,55.1],[-29.2,58.1],[-27.7,59.6],[-27.7,85.1],[-26.2,86.6],[-26.2,94.1],[-24.7,95.6],[-24.7,137.6],[-23.2,139.1],[-23.2,166.1],[-21.7,167.6],[-21.7,173.6],[-20.2,175.1],[-20.2,220.1],[-18.7,221.6],[-18.7,229.1],[-12.7,235.1],[-12.7,241.1],[-9.7,244.1],[-9.7,266.6],[-8.2,268.1],[-8.2,289.1],[-6.7,290.6],[-6.7,293.6],[-3.7,296.6],[26.3,296.6],[27.8,295.1],[56.3,295.1],[57.8,293.6],[78.8,293.6],[90.8,305.6],[90.8,310.1],[92.3,311.6],[92.3,370.1],[93.8,371.6],[93.8,398.6],[95.3,400.1],[95.3,425.6],[96.8,427.1],[96.8,454.1],[104.3,461.6],[104.3,470.6],[105.8,472.1],[110.3,472.1],[123.8,485.6],[138.8,485.6],[141.8,488.6],[141.8,490.1],[149.3,497.6],[149.3,499.1],[158.3,508.1],[158.3,509.6],[168.8,520.1],[168.8,521.6],[173.3,526.1],[176.3,526.1],[179.3,527.6],[183.8,532.1],[185.3,532.1],[192.8,538.1],[192.5,537.8]],"a":[-186.29,-104.8,1.62024,12],"b":[192.47,537.77,-1.51308,24]}
const foot=location.search.includes('walk'),bike=foot||location.search.includes('bike'),free=location.search.includes('free')
const P=()=>globalThis.rider
try{
  localStorage.setItem('ratikka.v1.preferences',JSON.stringify({season:bike?'summer':'winter',weather:bike?'clear':'rain',time:bike?46800:64800,live:false,muted:true}))
  const rows=[],box=document.createElement('pre');box.id='pilotlog'
  const full='position:fixed;left:2px;top:100px;width:426px;height:640px;column-width:135px;column-gap:4px;column-fill:auto;overflow:hidden;z-index:99999;color:#ff0;background:#000d;font:7px/7.5px monospace;pointer-events:none;margin:0'
  const small='position:fixed;right:2px;top:200px;width:132px;height:92px;overflow:hidden;z-index:99999;color:#ff0;background:#0006;font:7px/7.5px monospace;pointer-events:none;margin:0'
  box.style.cssText=bike?small:full
  let done=false
  const kept=localStorage.getItem('pilot.log');if(kept)rows.push(...kept.split('\n').slice(-200),'==== RELOADED')
  const say=line=>{const d=new Date();rows.push(String(d.getMinutes()).padStart(2,'0')+':'+(d.getSeconds()+d.getMilliseconds()/1000).toFixed(1).padStart(4,'0')+' '+line.slice(0,33));box.textContent=rows.slice(done||!bike?-240:-12).join('\n');try{localStorage.setItem('pilot.log',rows.slice(-400).join('\n'))}catch{};console.log('PILOT '+rows.at(-1))}
  globalThis.sayNote=say
  let n=0,from=performance.now(),before=from,size='',quiet=0
  let busy=0,turns=0;const ask=globalThis.requestAnimationFrame.bind(globalThis);globalThis.requestAnimationFrame=f=>ask(t=>{const a=performance.now();f(t);const d=performance.now()-a;if(d>.3){busy+=d;turns++}})
  let bufs=0,pics=0,runs=0,pipes=0,wrote=0
  if(globalThis.GPUDevice){const D=GPUDevice.prototype,bpp={rgba16float:8,r8unorm:1,rg8unorm:2,rg16float:4,r16float:2}
    const count=(o,b,add)=>{add(b);let gone=false;const d=o.destroy;o.destroy=function(){if(!gone){gone=true;add(-b)}return d.call(o)};return o}
    const cb=D.createBuffer,ct=D.createTexture,cr=D.createRenderBundleEncoder,cp=D.createRenderPipelineAsync,cq=D.createRenderPipeline,wb=GPUQueue.prototype.writeBuffer
    D.createBuffer=function(d){return count(cb.call(this,d),d.size,v=>{bufs+=v})}
    D.createTexture=function(d){const [w,h=1,l=1]=Array.isArray(d.size)?d.size:[d.size.width,d.size.height,d.size.depthOrArrayLayers];return count(ct.call(this,d),w*h*(l||1)*(/bc|etc|astc/.test(d.format)?1:bpp[d.format]??4)*((d.mipLevelCount||1)>1?1.33:1)*(d.sampleCount||1),v=>{pics+=v})}
    D.createRenderBundleEncoder=function(d){runs++;return cr.call(this,d)}
    D.createRenderPipelineAsync=function(d){pipes++;return cp.call(this,d)};D.createRenderPipeline=function(d){pipes++;return cq.call(this,d)}
    GPUQueue.prototype.writeBuffer=function(b,o,d,s,z){wrote+=z!==undefined?z*(d.BYTES_PER_ELEMENT||1):d.byteLength;return wb.apply(this,arguments)}}
  const beat=()=>{n++;const t=performance.now();if(t-before>350)say('GAP '+Math.round(t-before));before=t
    const c=document.querySelector('#world');if(c&&c.width+'x'+c.height!==size)say('SIZE '+(size=c.width+'x'+c.height))
    if(t-from>=10000){say((quiet>t-9000&&quiet?'free ':'')+'fps '+(n*1000/(t-from)).toFixed(0)+' cpu '+(busy/(turns||1)).toFixed(1));say('gpu b'+Math.round(bufs/2**20)+' t'+Math.round(pics/2**20)+' p'+pipes+' r'+runs+' w'+Math.round(wrote/2**20));n=busy=turns=0;from=t}ask(beat)}
  ask(beat)
  const strip=document.createElement('div');strip.style.cssText='position:fixed;left:0;top:0;width:216px;height:8px;z-index:100000;pointer-events:none;background:#000'
  const cells=[...Array(27)].map((_,i)=>{const c=document.createElement('i');c.style.cssText='position:absolute;top:0;height:8px;width:8px;left:'+8*i+'px';strip.append(c);return c})
  const show=(x,y,down)=>{if(free)down=0;const b=[1,0,1,down?1:0,performance.now()<quiet||down===2?1:0];for(let i=9;i>=0;i--)b.push(Math.round(x)>>i&1);for(let i=9;i>=0;i--)b.push(Math.round(y)>>i&1);b.push(b.reduce((a,v)=>a+v)&1);b.push(done?1:0);cells.forEach((c,i)=>c.style.background=b[i]?'#fff':'#000')}
  setTimeout(()=>{document.body.append(box,strip)},1500)
  // Real touches are reported, so that a missed one is seen.
  addEventListener('pointerdown',e=>{if(e.isTrusted)say('TOUCH '+Math.round(e.clientX)+','+Math.round(e.clientY)+' '+(e.target?.closest?.('[id]')?.id??''))},true)
  const cap=Element.prototype.setPointerCapture;Element.prototype.setPointerCapture=function(id){try{cap.call(this,id)}catch{}}
  const mid=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
  const visible=q=>[...document.querySelectorAll(q)].find(e=>e.getClientRects().length)
  let ownPad=null,step=0,tap=null,rest=0,said='',ownDown=false,moved=0,last=null,lastSay=0,slow=0,falls=0,start=0,stopAt=0,look=null
  const press=(e,why)=>{const [x,y]=mid(e),top=document.elementFromPoint(x,y);if(!e.contains(top))say('COVERED '+why+' by '+(top?.id||top?.className));if(y>innerHeight||y<0)say('OFF SCREEN '+why+' '+Math.round(y));tap={x,y,from:performance.now()+900,until:performance.now()+1800};say('TAP '+why);if(free){own(0,0,false);e.click()}}
  const own=(x,y,down)=>{if(free&&ownDown&&document.querySelector('#joystick')!==ownPad)ownDown=false;ownPad=document.querySelector('#joystick'); // only during the free stretch: the page moves the stick itself, without pictures being taken
    const pad=document.querySelector('#joystick');if(!pad)return
    const send=type=>pad.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:77,pointerType:'touch',clientX:x,clientY:y}))
    if(down&&!ownDown)send('pointerdown');else if(down)send('pointermove');else if(ownDown)send('pointerup');ownDown=down}
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  const aim=(line,w,ahead)=>{let best=1e9,at=0,s=0,S=[0];for(let i=1;i<line.length;i++){const [ax,az]=line[i-1],[bx,bz]=line[i],l=Math.hypot(bx-ax,bz-az)||1e-6,t=Math.max(0,Math.min(1,((w.x-ax)*(bx-ax)+(w.z-az)*(bz-az))/l/l)),d=Math.hypot(w.x-ax-(bx-ax)*t,w.z-az-(bz-az)*t);const here=s+t*l;if(here>=moved-6&&here<moved+40&&d<best){best=d;at=here}s+=l;S.push(s)}
    if(best<1e9)moved=at;const point=g=>{g=Math.min(s,g);let i=1;while(i<S.length-1&&S[i]<g)i++;const t=(g-S[i-1])/(S[i]-S[i-1]||1);return [line[i-1][0]+(line[i][0]-line[i-1][0])*t,line[i-1][1]+(line[i][1]-line[i-1][1])*t]}
    return {left:s-at,off:best,p:point(at+ahead),q:point(at+ahead+7)}}
  // Round poles, benches and people, as a player would.
  const clear=(g,w,x,z)=>{const L=Math.hypot(x-w.x,z-w.z);let room=0;for(let d=.8;d<=L;d+=.4){const p={x:w.x+(x-w.x)*d/L,y:w.y,z:w.z+(z-w.z)*d/L},f=g.ground.surface(p.x,p.z,w.y);if(f.blocked||Math.abs(f.y-w.y)>.6||!g.vacant({...p,y:f.y})||!g.vacant({x:p.x+.3,y:f.y,z:p.z})||!g.vacant({x:p.x-.3,y:f.y,z:p.z})||!g.vacant({x:p.x,y:f.y,z:p.z+.3})||!g.vacant({x:p.x,y:f.y,z:p.z-.3}))return room;room=d}return 99}
  const round=(g,w,p)=>{const dx=p[0]-w.x,dz=p[1]-w.z,L=Math.hypot(dx,dz)||1;let best=p,most=-1;const ks=performance.now()<(round.until??0)?[round.k]:[];for(const k of [...ks,0,.8,-.8,1.5,-1.5,2.4,-2.4,3.5,-3.5,5,-5]){const q=[p[0]-dz/L*k,p[1]+dx/L*k],c=clear(g,w,q[0],q[1]);if(c>90){if(k&&!(performance.now()<(round.until??0)&&round.k===k)){round.k=k;round.until=performance.now()+3000}return q}if(c>most){most=c;best=q}}return best}
  const b0=()=>P()?.game?.bicycle
  let far=false,rails=0,jam=0,away=0,side=1
  if(bike)setInterval(()=>{
    const t=performance.now(),p=P(),g=p?.game
    if(tap){if(t<tap.until)return show(tap.x,tap.y,t>tap.from?2:0);tap=null;rest=t+1500}
    if(b0()?.railHits!==undefined&&b0().railHits!==rails){rails=b0().railHits;say('RAIL '+rails)}
    if(t<rest||done){if(free&&ownDown)own(0,0,false);return show(0,0,false)}
    if(t<5000)return show(0,0,false)
    if(step===0){if(visible('[data-do="launch"][data-mode="walk"]')){step=1;return}const e=visible('#journeys [data-do="trip"]');if(e){press(e,'trip');step=1}return show(0,0,false)}
    if(step===1){if(!visible('[data-do="launch"]')&&visible('#journeys [data-do="trip"]')){step=0;return}const e=visible('[data-do="launch"][data-mode="walk"]');if(e){e.scrollIntoView({block:'center'});press(e,'walk');step=2}return show(0,0,false)}
    if(step===2&&!start&&visible('[data-do="launch"][data-mode="walk"]')&&!visible('[data-do="launch"][data-mode="walk"]').disabled){step=1;return}
    if(!p?.playing||!g?.walker)return show(0,0,false)
    const w=g.walker,b=g.bicycle,prompt=visible('#prompt'),label=prompt&&document.querySelector('#prompt-label')?.textContent,text=prompt&&prompt.innerText.replace(/\n/g,' ')
    {const plain=text&&text.replace(/\d+/g,'#');if(plain!==said){say('PROMPT '+(text||'-'));said=plain}}
    if(!start){start=t;rest=t+3500;say('AT '+w.x.toFixed(0)+','+w.z.toFixed(0)+' '+w.bearing.toFixed(1))}
    if(b?.fallen&&!slow){falls++;say('FELL');slow=1}if(!b?.fallen&&slow===1)slow=0
    if(label==='Get up'){press(prompt,'get up');return}
    const riding=g.hire.active;if(step===3&&!riding){say('NOT TAKEN');step=2}if(step===4&&riding){say('NOT RETURNED');step=3}
    if(foot&&t-start>170000){own(0,0,false);done=true;box.style.cssText=full;say('END OF WALK');return}
    const line=riding||far?LINES.ride:LINES.walk
    if(!foot&&step===2&&label==='Take a bike'){press(prompt,'take');step=3;moved=0;return}
    if(step===3&&riding&&!prompt?.disabled&&label==='Return bike'&&moved>300){if(b&&b.speed>.3){const [cx,cy]=mid(document.querySelector('#joystick'));if(free)own(cx,cy+40,true);return show(cx,cy+40,true)}press(prompt,'return');step=4;return}
    if(step===4){{done=true;box.style.cssText=full;say('RETURNED, falls '+falls);return}}
    if(label==='Ride bike'&&riding){press(prompt,'ride on');return}
    const a=aim(line,w,riding?3+1.1*(b?.speed??0):3);if(foot&&!far&&a.left<5){far=true;moved=0;say('ON FOOT ALONG THE RIDE');return}if((riding||foot)&&a.left>5)a.p=round(g,w,a.p);const want=Math.atan2(a.p[0]-w.x,-(a.p[1]-w.z)),err=wrap(want-(b?b.heading:w.bearing)),later=wrap(Math.atan2(a.q[0]-a.p[0],-(a.q[1]-a.p[1]))-(b?b.heading:w.bearing))
    if(t-lastSay>5000){lastSay=t;const m=last?Math.hypot(w.x-last[0],w.z-last[1]):9;if(riding&&(b?.railHits??0)!==rails){rails=b?.railHits??0}say((riding?'bike ':'foot ')+a.left.toFixed(0)+'m '+(b?.speed??0).toFixed(1)+' off'+a.off.toFixed(1)+' '+(b?.surface??'')+' r'+(b?.railHits??0));if(m<.4){rest=t+800}if(m<.4)say('STUCK '+w.x.toFixed(1)+','+w.z.toFixed(1));last=[w.x,w.z]}
    const pad=document.querySelector('#joystick');if(!pad){return show(0,0,false)}
    const [cx,cy]=mid(pad),R=pad.getBoundingClientRect().width*.35
    let mx,my
    if(!riding){ // turn with the other hand's drag once, then walk where the line goes
      if(!look&&Math.abs(err)>.5){look={from:t,err};say('LOOK '+err.toFixed(1))}
      if(look&&free&&!look.done){look.done=true;const c=document.querySelector('#world'),fire=(type,x)=>c.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:78,pointerType:'touch',clientX:x,clientY:380}));fire('pointerdown',215);for(let i=1;i<9;i++)fire('pointermove',215+Math.max(-190,Math.min(190,look.err*199))*i/8);fire('pointerup',215);return}
      if(look&&!free&&t-look.from<2600){const k=t-look.from<900?0:Math.min(1,(t-look.from-900)/900);return show(215+k*Math.max(-190,Math.min(190,look.err*199)),380,true)}
      if(look&&!free&&t-look.from<3400)return show(0,0,false)
      const near=a.left<4;mx=Math.sin(err)*(near?.5:.98);my=Math.cos(err)*(near?.5:.98)
    }else{
      const bend=Math.max(Math.abs(err),Math.abs(later)),goal=a.left<22?Math.max(1.2,a.left*.2):bend>.7?2:bend>.35?3.2:5.4,v=b?.speed??0
      mx=Math.max(-.75,Math.min(.75,err*1.1));my=v>goal+.8?-.45:v<goal?.62:.12
      if(Math.abs(err)>1.2&&v<1)my=.2
      // One stop on the way, with the stick pulled back.
      if(!stopAt&&moved>250)stopAt=t;if(stopAt&&t-stopAt<5000){if(t-stopAt<60)say('BRAKE from '+v.toFixed(1));mx=0;my=-.9}
      if(stopAt&&!quiet&&t-stopAt>5200){quiet=t+45000;say('FREE')}
    }
    if(riding&&(b?.speed??0)<.25&&t-stopAt>6000&&a.left>4){jam||=t;if(t-jam>2500&&t>away+4000){away=t;side=-side;say('ROUND '+w.x.toFixed(1)+','+w.z.toFixed(1))}}else jam=0
    if(away&&t<away+2600){mx=t<away+1100?side*.75:0;my=t<away+900?0:.5}
    const x=cx+mx*R,y=cy-my*R
    if(free||t<quiet){show(0,0,false);own(x,y,true);return}
    if(ownDown)own(x,y,false)
    show(x,y,true)
  },50)
  else if(!sessionStorage.getItem('rode')){
    const hit=q=>{const e=visible(q);e?.click();return !!e};let s=0
    const timer=setInterval(()=>{if(s===0&&hit('#journeys [data-do="trip"]'))s=1;else if(s===1&&hit('[data-do="launch"][data-mode="ride"]')){sessionStorage.setItem('rode','1');clearInterval(timer)}},700)
  }
}catch(e){console.log('PILOT error '+e)}
export {}
