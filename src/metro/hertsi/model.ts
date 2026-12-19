import {concourseSigns} from '../access/concourse-signs.js'
import {passageEscalators} from '../access/passage.js'
import {hertsiBelts,hertsiPublicLabel,hertsiTransport} from './access.js'
import {clockHands} from '../east/kurvi-bank.js'
import {exitBoard,platformStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {finishes,paint} from '../stations/finishes.js'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,
  HERTSI_PORTALS,HERTSI_SHAFT,hertsiArtEdge,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from './survey.js'

const pine=0x658362,darkPine=0x344c39,ply=0xf2bc5c,steel=0xc6c7c7,
  darkSteel=0x5c6166,concrete=0xb6aca0,tiles=0xccc6bc,red=0xd91f20,
  black=0x313435,brokenWhite=0xe6e1d6,white=0xfff9e9
const {hall,platform}=HERTSI_LEVELS, {west,east}=HERTSI_PLATFORM_ART
const maxHalf=6.17
const lightWells:[number,number,number,number][]=[[-22.48,-16.65,-5.73,5.73],[10.23,20.51,-5.73,5.73]]

const inLightWell=(x:number)=>lightWells.some(([a,b])=>x>a&&x<b)

type Surface='all'|'platform'|'AB'|'C'

export function createHerttoniemiStudy(quality:'light'|'high',surface:Surface='all',
    fitted?:typeof hertsiArtEdge,hasCorridorRails=false){
  const high=quality==='high',group=new Group()
  const local=new Group(),transport=hertsiTransport(),fixtures=new Batch(p=>p)
  const wayfinding=concourseSigns(fixtures,'Herttoniemi','Hertonäs')
  const [x0,,z0]=hertsiWorld([0,0,0]),[x1,,z1]=hertsiWorld([1,0,0])
  local.rotation.y=Math.atan2(z0-z1,x1-x0)
  local.position.set(x0,0,z0)
  group.add(local)
  local.add(transport.dynamic)
  const belts=passageEscalators(local,surface==='C'?[]:hertsiBelts,quality)
  const resources: (()=>void)[]=[],clocks:ReturnType<typeof clockHands>[]=[]
  group.name='Herttoniemi · architecture study'
  const maps=finishes(),solid=new Batch(hertsiWorld),glass=new Batch(hertsiWorld),metal=new Batch(hertsiWorld)
  const textures:Batch[]=[]
  function texture(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void,uv?:(p:Point)=>[number,number]){
    const map=paint(w,h,draw),batch=new Batch(hertsiWorld,map,undefined,uv)
    textures.push(batch)
    resources.push(()=>map.dispose())
    return batch
  }
  const floor=texture(512,512,c=>{
    c.drawImage(maps.floor.image,0,0)
    c.globalAlpha=.43
    c.drawImage(maps.stone.image,0,0)
    c.globalAlpha=1
    let seed=127
    for(let i=0;i<42000;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0
      c.fillStyle=i%4?'#40363351':'#fffcf4b0'
      c.fillRect(seed%512,(seed>>>16)%512,1+(i%3)*.33,1)
    }
    for(let i=0;i<512;i+=64){
      c.fillStyle='#594d403c';c.fillRect(0,i,512,1);c.fillRect(i,0,1,512)
      c.fillStyle='#fefbec5c';c.fillRect(0,i+1,512,1);c.fillRect(i+1,0,1,512)
    }
  },([x,,z])=>[x/2.4,z/2.4])
  const tactile=texture(128,64,c=>{
    c.fillStyle='#b9b5b2';c.fillRect(0,0,128,64)
    for(let x=5;x<128;x+=16)for(let y=4;y<64;y+=8){
      const u=x+(y%16===4?0:8)
      for(const [dy,ink] of [[2,'#696063'],[0,'#e1dbcf'],[-1,'#fafafa']] as const){
        c.fillStyle=ink;c.beginPath();c.arc(u,y+dy,dy===-1?1.8:3.64,0,Math.PI*2);c.fill()
      }
    }
  })
  const grout=texture(384,384,c=>{
    c.fillStyle='#636567';c.fillRect(0,0,384,384)
    for(let i=0;i<6;i++)for(let j=0;j<9;j++){
      c.fillStyle=['#ffffff','#f8fafc','#f3f5f9'][(i*3+j*i+j)%3]
      c.fillRect(i*64+1,j*384/9+1,61.8,40.5)
      c.fillStyle='#e6eceb';c.fillRect(i*64+1,j*384/9+1,63,1.3)
    }
  },([x,y])=>[x/1.20,y/.94])
  const concreteWall=new Batch(hertsiWorld,maps.stone,undefined,([x,y])=>[x/3.2,y/3.2])
  const soffit=new Batch(hertsiWorld,maps.stone,undefined,([x,,z])=>[x/2.2,z/2.2])
  const mesh=texture(256,256,c=>{
    c.fillStyle='#1d282c';c.fillRect(0,0,256,256)
    for(let i=0;i<256;i+=8){
      c.fillStyle='#697578';c.fillRect(i,0,2,256)
      c.fillStyle='#384246';c.fillRect(0,i,256,2)
      c.fillStyle='#9da7a4';c.fillRect(i,0,1,256)
    }
  })
  const guard=texture(256,256,c=>{
    for(const dir of [-1,1])for(let i=-16;i<32;i++){
      c.beginPath();c.moveTo(i*16,0);c.lineTo(i*16+dir*256,256)
      c.strokeStyle='#263228';c.lineWidth=3.6;c.stroke()
      c.strokeStyle='#879283';c.lineWidth=1.6;c.stroke()
    }
  })
  const enamel=texture(128,256,c=>{
    const image=c.createImageData(128,256)
    for(let j=0;j<512;j+=2)for(let i=0;i<512;i+=4){
      const gleam=.67+.09*Math.sin(i*.024+j*.001)+.46*Math.exp(-((j-163-23*Math.sin(i*.009))**2)/631)
        +.11*Math.cos(i*.021+j*.001)**18+.22*Math.exp(-((j-369)**2)/2500)
      const pixel=j*256+i
      image.data[pixel]=83*gleam
      image.data[pixel+1]=52*gleam
      image.data[pixel+2]=47*gleam
      image.data[pixel+3]=255
    }
    c.putImageData(image,0,0)
  })
  const satin=texture(256,256,c=>{
    for(let i=0;i<256;i++){
      const gain=.72+.12*Math.sin(i*.027)+.19*Math.sin(i*.037)**8
      c.fillStyle='rgb('+[196,198,195].map(a=>Math.round(a*gain)).join(',')+')'
      c.fillRect(i,0,1,256)
    }
    c.fillStyle='#f8feff38'
    for(let j=64;j<94;j+=3)c.fillRect(0,j,256,2)
  })
  const machine=texture(384,576,c=>{
    c.fillStyle='#242931';c.fillRect(0,0,384,576)
    c.fillStyle='#0080bd';c.fillRect(7,6,370,78)
    c.fillStyle='#fafdff';c.font='bold 31px Arial';c.fillText('HSL    HRT',26,55)
    c.fillStyle='#cdd7de';c.fillRect(13,101,358,236)
    c.fillStyle='#0786c7';c.fillRect(26,114,332,209)
    c.fillStyle='#ebf5f8';c.font='bold 21px Arial';c.fillText('Kertalippu     Enkelbiljett',42,152)
    for(const [i,t] of ['AB','BC','ABC'].entries()){
      c.fillStyle='#fcfeff';c.fillRect(42+i*105,175,88,67)
      c.fillStyle='#066bb6';c.fillText(t,65+i*105,216)
    }
    c.fillStyle='#ecf4f7';c.font='19px Arial';c.fillText('Suomi       Svenska      English',42,287)
    c.fillStyle='#868f93';c.fillRect(32,379,137,14);c.fillRect(186,379,154,97)
    c.fillStyle='#090f19';c.fillRect(194,389,137,78)
    for(const r of [12,22,32]){
      c.beginPath();c.arc(249,428,r,-.99,.99);c.strokeStyle='#e7e9ef';c.lineWidth=4;c.stroke()
    }
    c.fillStyle='#3fa298';c.fillRect(37,399,129,8);c.fillRect(67,512,250,6)
    c.fillStyle='#030608';c.fillRect(68,522,249,31)
  })
  const shopWindow=texture(512,512,c=>{
    c.fillStyle='#161e21';c.fillRect(0,0,512,512)
    for(let i=0;i<6;i++){
      const y=90+70*i
      for(let j=0;j<22;j++){
        const x=18+22*j,h=19+Math.sin(j*.19+i*1.72)**2*30
        c.fillStyle=['#a44729','#e7c894','#4f874f','#772f22','#c7c245','#b36a58'][Math.floor(j/3+i*1.91)%6]
        c.fillRect(x,y-h,20,h)
        c.fillStyle='#efeed1';c.fillRect(x+2,y-h*.78,15,4)
        c.fillStyle='#20272a';c.fillRect(x+3,y-h*.46,9,3)
      }
      c.fillStyle='#635043';c.fillRect(12,y,488,15)
      c.fillStyle='#d3b594';c.fillRect(12,y,488,4)
      c.fillStyle='#fef5c5';c.fillRect(12,y+16,488,2)
    }
    c.fillStyle='#08141474';c.fillRect(0,0,512,512)
    c.fillStyle='#d6ecf921'
    for(let i=0;i<5;i++)c.fillRect(24+133*i,0,10+i*13,512)
    c.fillStyle='#e2f5ff4a';c.fillRect(0,272,512,38);c.fillRect(0,40,512,7)
  })
  const reader=texture(144,192,c=>{
    c.fillStyle='#0366a7';c.fillRect(0,0,144,192)
    c.fillStyle='#122448';c.fillRect(10,11,124,111)
    c.fillStyle='#f8fcff';c.font='bold 14px Arial';c.fillText('A   B   C   D',26,37)
    for(let i=0;i<4;i++)c.fillRect(19+28*i,63,21,21)
    c.font='13px Arial';c.fillText('HSL     HRT',34,105)
    for(const r of [6,12,18]){
      c.beginPath();c.arc(62,157,r,-1,1);c.strokeStyle='#ffffff';c.lineWidth=2;c.stroke()
    }
  })
  const glowMap=paint(96,96,c=>{
    for(let i=47;i>0;i--){
      c.fillStyle='rgba(255,244,215,.014)';c.beginPath();c.arc(48,48,i,0,Math.PI*2);c.fill()
    }
  })
  const glow=new Batch(hertsiWorld,glowMap)
  const shadeMap=paint(64,64,c=>{
    for(let i=31;i>0;i--){
      c.fillStyle='rgba(20,14,9,.028)'
      c.beginPath();c.arc(32,32,i,0,Math.PI*2);c.fill()
    }
  })
  const shadows=new Batch(hertsiWorld,shadeMap)
  function shadow(x:number,y:number,z:number,u:number,v:number){
    const h=y+.003
    shadows.quad([x-u,h,z-v],[x+u,h,z-v],[x+u,h,z+v],[x-u,h,z+v],0xffffff)
  }
  const cPlinth=new Batch(hertsiWorld)
  function horizontal(batch:Batch,a:number,b:number,y:number,c:number,d:number,color:number,reps=2,light?:number[]){
    batch.quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],color,light,Math.max((b-a)/reps,.2),Math.max((d-c)/reps,.2))
  }
  function side(batch:Batch,a:number,b:number,y0:number,y1:number,z:number,color:number,light?:number[]){
    batch.quad([a,y0,z],[b,y0,z],[b,y1,z],[a,y1,z],color,light)
  }
  function end(batch:Batch,z0:number,z1:number,y0:number,y1:number,x:number,color:number,light?:number[]){
    batch.quad([x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],color,light)
  }
  function rod(a:Point,b:Point,r:number,color:number,n=8){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const len=Math.hypot(dx,dy,dz),plan=Math.hypot(dx,dz)
    if(len<.002)return
    const u=plan?dz/plan:1,v=plan?-dx/plan:0
    const section=(i:number)=>{
      const angle=Math.PI*2*i/n,cos=Math.cos(angle),sin=Math.sin(angle)
      const x=r*(u*cos-v*dy/len*sin),y=-r*plan/len*sin,z=r*(v*cos+u*dy/len*sin)
      const light=color===white?1.58:n>=24?
        .19+.45*Math.cos(angle*3)**4+1.17*Math.sin(angle*5)**18:
        .53+.36*Math.max(0,.64*cos-.56*sin)+.28*Math.max(0,-cos*.67-sin*.71)**7
      const ring=([l,h,k]:Point):Point=>[l+x,h+y,k+z]
      return {p:ring(a),q:ring(b),light}
    }
    let prev=section(0),start=prev
    for(let i=1;i<=n;i++){
      const next=section(i)
      metal.quad(prev.p,next.p,next.q,prev.q,color,[prev.light*.81,next.light*.81,next.light,prev.light])
      if(r>=.04&&i%2===0){
        metal.quad(a,start.p,prev.p,next.p,color)
        metal.quad(b,start.q,prev.q,next.q,color)
        start=next
      }
      prev=next
    }
  }
  const messages=['Herttoniemi','WC','Liput   Biljetter','Kivenlahti','Vuosaari',
    'Ulos A-B','Ulos C','Hissi','A','B','C','Laituri','R-kioski','Hätäuloskäynti',
    '← A-B   C →','← C   A-B →'] as const
  type Message=typeof messages[number]
  const count=messages.length
  const marker=paint(1024,224*count,ctx=>{
    for(const [i,title] of messages.entries()){
      const y=i*224
      if(title==='Herttoniemi'){stationName(ctx,y,224,'Herttoniemi','Hertonäs');continue}
      if(title==='Ulos A-B'||title==='Ulos C'){
        const main=title==='Ulos A-B'
        stationName(ctx,y,112,'Herttoniemi','Hertonäs')
        exitBoard(ctx,y+112,112,main?['A-B','Bussit','Bussar',['bus']]:['C','Hertta','Hertta',['trunk']],'↑',0,1024,112,main?'escalator':true)
        continue
      }
      if(title==='← A-B   C →'||title==='← C   A-B →'){
        platformStrip(ctx,y,224,['A-B','','',['bus']],['C','','',['trunk']],title==='← C   A-B →',1024,11)
        continue
      }
      if(title==='Hissi'||title==='A'||title==='B'||title==='C'){
        ctx.fillStyle='#d91f20';ctx.fillRect(0,y,1024,112)
        ctx.fillStyle='#fff';ctx.fillRect(0,y+112,1024,112)
        signSymbol(ctx,'M',0,y,112)
        signSymbol(ctx,'lift',0,y+112,112)
        signSymbol(ctx,'access',112,y+112,112)
        ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle'
        ctx.font='650 81px Manrope,Arial';ctx.fillText('Herttoniemi',133,y+58,468)
        ctx.font='450 81px Manrope,Arial';ctx.fillText('Hertonäs',645,y+58,355)
        if(title==='Hissi'){
          ctx.fillStyle='#171d25';ctx.font='650 64px Manrope,Arial';ctx.fillText('Hissi   Hiss   Lift',255,y+170)
        }else{
          signSymbol(ctx,'camera',798,y+112,112)
          ctx.fillStyle='#007ac9';ctx.fillRect(912,y+112,112,112)
          ctx.fillStyle='#fff';ctx.font='650 97px Manrope,Arial';ctx.fillText(title,931,y+170)
        }
        continue
      }
      if(title==='Laituri'){
        ctx.fillStyle='#fff';ctx.fillRect(0,y,1024,224)
        signSymbol(ctx,'↓',0,y,224);signSymbol(ctx,'M',225,y,224)
        ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#171d25'
        ctx.font='650 80px Manrope,Arial';ctx.fillText('Laituri',478,y+58)
        ctx.font='450 74px Manrope,Arial';ctx.fillText('Plattform   Platform',478,y+161,518)
        continue
      }
      if(title==='R-kioski'){
        ctx.fillStyle='#292d64';ctx.fillRect(0,y,1024,224)
        ctx.fillStyle='#ffbf16';ctx.beginPath();ctx.arc(200,y+112,106,0,Math.PI*2);ctx.fill()
        ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle'
        ctx.font='bold 179px Arial';ctx.fillText('kioski',326,y+125)
        ctx.fillStyle='#292d64';ctx.fillText('R',136,y+125)
        continue
      }
      if(title==='Hätäuloskäynti'){
        ctx.fillStyle='#03985b';ctx.fillRect(0,y,1024,224)
        ctx.save();ctx.translate(411,y+112);ctx.rotate(Math.PI)
        signSymbol(ctx,'escapeUp',-102,-112,205,224)
        ctx.restore()
        signSymbol(ctx,'escape',514,y,205,224)
        continue
      }
      if(title==='Kivenlahti'||title==='Vuosaari'){
        const lines=title==='Kivenlahti'?['Kivenlahti / Stensvik','Tapiola / Hagalund']:['Vuosaari / Nordsjö','Mellunmäki / Mellungsbacka']
        ctx.fillStyle='#0c2962';ctx.fillRect(0,y,1024,224)
        ctx.fillStyle='#1d4693';ctx.fillRect(0,y+111,1024,110)
        ctx.fillStyle='#f3fcff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='bold 64px Arial'
        lines.forEach((s,j)=>{ctx.fillText('M'+(j+1),17,y+57+j*111);ctx.fillText(s,155,y+57+j*111,849)})
        continue
      }
      ctx.fillStyle='#007ac9';ctx.fillRect(0,y,1024,224)
      ctx.fillStyle='#fff';ctx.font='bold 134px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillText(title,512,y+115,966)
    }
  })
  const lettering=new Batch(hertsiWorld,marker)
  function sign(a:Point,b:Point,h:number,message:Message){
    const row=messages.indexOf(message)
    lettering.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,218/(count*224),1-(row+.986)/count)
  }
  function exitStrip(x:number,y:number,z:number,dir:number){
    sign([x+dir*1.64,y,z],[x-dir*1.64,y,z],.146,dir>0?'← A-B   C →':'← C   A-B →')
  }
  const dial=texture(256,256,c=>{
    c.fillStyle='#18202a';c.fillRect(0,0,256,256)
    c.beginPath();c.arc(128,128,124,0,Math.PI*2);c.fillStyle='#f5fbff';c.fill()
    c.save();c.translate(128,128);c.fillStyle='#1b2837'
    for(let i=0;i<60;i++){
      c.fillRect(i%5?-1:-3,-118,i%5?2:6,i%5?9:22)
      c.rotate(Math.PI/30)
    }
    c.restore()
  })
  function clock(x:number,y:number,z:number,dx:number,dz:number){
    const p=(u:number,v:number):Point=>[x+dz*u,y+v,z-dx*u]
    dial.quad(p(-.27,-.27),p(.27,-.27),p(.27,.27),p(-.27,.27),0xffffff)
    const timer=clockHands({x:x+dx*.014,y:y-2.88,z:z+dz*.014,bearing:Math.atan2(-dx,dz)})
    clocks.push(timer);local.add(timer.hands);timer.update(0)
    resources.push(timer.dispose)
  }
  function lamp(a:number,b:number,y:number,z:number,w:number){
    horizontal(solid,a,b,y,z-w/2,z+w/2,white,1,[2.55,2.55,2.15,2.15])
  }
  function post(x:number,y:number,z:number,head:number){
    shadow(x,y,z,.74,.66)
    rod([x,y,z],[x,head,z],.138,concrete,high?14:10)
    rod([x,y,z],[x,y+2.42,z],.167,steel,high?48:24)
    for(const dy of [.045,2.38])rod([x,y+dy,z],[x,y+dy+.026,z],.17,darkSteel)
    if(y===platform){
      solid.box(x,head-.07,z,.398,.07,.398,0x646263)
    }
  }
  function bench(x:number,y:number,z:number,num:number,face:1|-1){
    const w=num*.54
    shadow(x,y,z,w*.84,.84)
    for(const dx of [-w*.36,w*.36]){
      solid.box(x+dx,y,z,.083,.37,.11,darkSteel)
      solid.box(x+dx,y+.022,z,.107,.04,.5,steel)
      solid.box(x+dx,y+.33,z,.11,.08,.56,steel)
    }
    solid.box(x,y+.314,z,w-.19,.06,.105,darkSteel)
    const profile=[[-.288,.388],[-.273,.431],[-.211,.44],[-.105,.438],[.039,.425],[.126,.434],
      [.19,.472],[.218,.528],[.236,.636],[.257,.744],[.277,.85],[.265,.874]]
    for(let i=0;i<num;i++){
      const centre=x+(i-(num-1)/2)*.54
      const p=(u:number,v:number,h:number):Point=>[centre+u,y+h,z+face*v]
      for(let j=1;j<profile.length;j++){
        const [v,a]=profile[j-1],[u,b]=profile[j],k=j<6?.036:.014
        const rise=j<6?.005:.033
        const corner=(s:number,t:number):Point=>p(s*.256,v+(u-v)*t,a+(b-a)*t)
        const under=(s:number,t:number):Point=>p(s*.256,v+(u-v)*t+rise,a+(b-a)*t-k)
        solid.quad(corner(-1,0),corner(1,0),corner(1,.96),corner(-1,.96),ply,[.75,.78,1.22,1.15])
        solid.quad(under(-1,0),under(1,0),under(1,1),under(-1,1),0x92623a)
        if(high)for(const d of [-1,1])solid.quad(under(d,0),corner(d,0),corner(d,1),under(d,1),0xba843e)
      }
      rod(p(0,0,.352),p(0,.248,.433),.038,darkSteel)
      rod(p(0,.248,.433),p(0,.305,.84),.038,darkSteel)
    }
  }
  function screen(x:number,y:number,z:number,along:'x'|'z',length:number,h:number){
    const p=(t:number,v:number):Point=>[x+(along==='x'?t:0),y+v,z+(along==='z'?t:0)]
    const n=Math.ceil(length/1.8),w=length/n
    for(let i=0;i<=n;i++){
      const t=i*w-length/2
      rod(p(t,.015),p(t,h),.031,h>2?pine:steel)
      if(i<n)guard.quad(p(t,.08),p(t+w,.08),p(t+w,h-.026),p(t,h-.026),0xffffff,undefined,w/.46,h/.46)
    }
    for(const a of [.06,h])rod(p(-length/2,a),p(length/2,a),a===h?.038:.026,h>2?pine:steel)
  }
  function core(){
    const {x,z,depth,width}=HERTSI_LIFTS.AB
    const lacquer=0x462e28
    const booth=texture(512,256,c=>{
      c.fillStyle='#192327';c.fillRect(0,0,512,256)
      c.fillStyle='#354345';c.fillRect(0,40,385,141)
      for(let shelf=0;shelf<3;shelf++)for(let j=0;j<21;j++){
        c.fillStyle=['#a59973','#7d6948','#42504c','#a0b7bc'][Math.floor(Math.abs(Math.cos(j*2.9+shelf))*4)%4]
        c.fillRect(15+j*17,54+shelf*38,12,31)
      }
      c.fillStyle='#111416';c.fillRect(149,90,142,82);c.fillRect(205,172,26,38)
      c.fillStyle='#32393b';c.fillRect(169,97,102,64);c.fillRect(123,204,182,12)
      c.fillStyle='#857a66';c.fillRect(0,216,512,12)
      c.fillStyle='#5677932f';c.fillRect(0,0,512,256)
      c.fillStyle='#110e0d70';c.fillRect(0,0,512,256)
      for(const i of [25,131,227,341,477]){
        c.fillStyle='#a1ccfd1a';c.fillRect(i,0,48,256)
        c.fillStyle='#f8fdff39';c.fillRect(i,0,6,256)
      }
      c.fillStyle='#f3fff373';c.fillRect(0,38,512,5);c.fillRect(204,11,214,3)
      c.fillStyle='#fdffff36';c.fillRect(0,164,512,23)
    })
    const capY=hall+3.475
    solid.box(x,capY,z,2*width+.34,.162,2*depth+.246,0xb7aa9c)
    const outer=depth+z+.137
    for(const d of [-1,1]){
      const u=x+d*(width-.01)
      side(enamel,u-.141,u+.14,hall+.103,capY,outer,0xf2eeea,[.85,.76,1.34,.97])
      solid.box(u,hall,outer,.28,.112,.032,steel)
    }
    for(const y of [2.717,3.439]){
      solid.box(x,hall+y,outer+.011,2*width+.282,.012,.014,0x211c1c)
    }
    solid.box(x,hall+2.691,z,2*width+.31,.79,2*depth+.22,lacquer)
    for(const dir of [-1,1]){
      const wall=x+dir*(width+.112)
      solid.box(wall,hall,z,.051,3.55,2*depth+.23,lacquer)
      for(let j=0;j<3;j++){
        const a=z-depth+j*(depth*2/3)
        end(enamel,a,a+.69,hall+.13,hall+3.46,wall+.029*dir,0xffffff,[.86,.94,1.42,.83])
      }
      for(const h of [.05,2.77,3.46])solid.box(wall,hall+h,z,.092,.047,depth*2+.21,steel)
    }
    const kiosk=-1.98
    solid.box(kiosk,hall,-.62,1.44,3.33,3.32,lacquer)
    shadow(kiosk,hall,1,.89,1.27)
    shadow(x,hall,outer+.49,1.54,.59)
    shadow(x,hall,-3.55,2.14,1.07)
    const front=1.061
    side(shopWindow,kiosk-.66,kiosk+.66,hall+.712,hall+2.417,front,0xfffcf4)
    for(const u of [kiosk-.669,kiosk+.669,kiosk+.14])
      solid.box(u,hall+.63,front,.041,1.84,.041,black)
    for(const dy of [.655,1.03,2.434])solid.box(kiosk,hall+dy,front,1.41,.054,.041,steel)
    solid.box(kiosk,hall+.91,front+.066,1.37,.057,.175,black)
    sign([kiosk-.68,hall+2.511,front],[kiosk+.68,hall+2.511,front],.318,'R-kioski')
    const office=x-width-.61
    solid.box(office,hall,.424,.96,2.68,3.02,lacquer)
    for(const d of [-1,1]){
      const a=office+d*.48
      end(booth,-1.05,1.906,hall+.76,hall+2.376,a+d*.015,0xffffff,[.46,.65,1.23,.86])
      for(const v of [-1.056,.061,1.02,1.913])
        solid.box(a,hall+.733,v,.038,1.693,.044,black)
      for(const h of [.085,.712,2.385])solid.box(a,hall+h,.435,.048,.045,2.97,h>0.1?darkSteel:steel)
    }
    side(booth,office-.462,office+.462,hall+.77,hall+2.38,1.945,0xacabaa)
    side(enamel,office-.469,office+.469,hall+.098,hall+.76,1.953,0xffffff)
    for(const h of [.069,.712,2.385])solid.box(office,hall+h,1.95,.963,.055,.048,steel)
    solid.box(office,hall+2.68,.67,.842,.588,.491,0xaeaca9)
    for(let j=0;j<10;j++)solid.box(office,hall+2.733+j*.046,.928,.775,.021,.029,black)
    rod([office-.101,hall+2.974,.918],[office-.101,hall+2.974,.942],.224,black,24)
    for(let i=0;i<14;i++){
      const angle=Math.PI*i/7
      rod([office-.101,hall+2.974,.948],[office-.101+Math.sin(angle)*.217,hall+2.974+Math.cos(angle)*.217,.948],.009,steel,4)
    }
    rod([office-.101,hall+2.974,.941],[office-.101,hall+2.974,.955],.049,steel,12)
    for(const d of [-1,1]){
      const side=x+d*(width+.111)
      const g=side+d*.036
      end(satin,z-.638,z+.628,hall+.20,hall+2.766,g,0x485355)
      for(const y of [.22,1.07,1.58,2.76])solid.box(g,hall+y,z,.043,.039,1.262,0x242521)
      for(const v of [z-.636,z+.636])solid.box(g,hall+.20,v,.046,2.58,.042,0x292c2a)
      for(const y of [1.71,2.52])solid.box(g+.016*d,hall+y,z,.041,.039,.91,steel)
    }
    for(const dir of [-1,1]){
      const v=kiosk+dir*.726
      end(enamel,-2.27,1.03,hall+.09,hall+3.28,v,0xffffff)
      for(let j=0;j<4;j++)solid.box(v,hall+.096,-2.27+j*1.09,.013,3.18,.014,0x211c1c)
    }
    const wc=z-2.27
    solid.box(x,hall,wc,3.05,3.25,2.18,lacquer)
    for(const dir of [-1,1]){
      const face=wc-1.10,centre=x+dir*.718
      const endWall=x+dir*1.533
      end(enamel,wc-1.088,wc+1.088,hall+.094,hall+3.237,endWall,0xffffff)
      for(const v of [wc-1.09,wc,wc+1.09])solid.box(endWall,hall+.094,v,.036,3.13,.014,black)
      solid.box(centre,hall,face,1.24,2.34,.04,darkSteel)
      side(satin,centre-.545,centre+.545,hall+.06,hall+2.28,face-.027,0xffffff,[.49,.74,1.27,.64])
      solid.box(centre+.39,hall+.96,face-.07,.165,.034,.105,steel)
      sign([centre+.28,hall+1.49,face-.036],[centre-.28,hall+1.49,face-.036],.22,'WC')
    }
    for(const [u,v,axis] of [[x,z+depth,1],[x,z-depth,-1]] as const){
      const h=axis>0?hall:platform
      const skin=v+.122*axis
      solid.box(u,h+2.254,v+.077*axis,2*width,.436,.115,black)
      const fascia=v+.151*axis
      sign([u-.84*axis,h+2.29,fascia],[u+.84*axis,h+2.29,fascia],.37,'Hissi')
      if(axis===-1){
        for(const d of [-1,1]){
          const wall=u+d*(width+.136)
          end(enamel,z-depth-.111,z+depth+.09,h+.109,h+4.48,wall,0xeee9e4)
          for(const dy of [.09,2.67,4.35])solid.box(wall,h+dy,z,.05,.043,2*depth+.21,steel)
        }
        side(enamel,u-width,u+width,h+.11,h+4.46,z+depth+.071,0xffffff)
      }
      for(const d of [-1,1]){
        const a=u+d*(width-.059)
        solid.box(a,h,skin,.08,2.27,.084,steel)
        side(solid,a-.025,a+.025,h+.12,h+2.08,skin+.046*axis,0xedece3,[.6,.38,1.5,.57])
      }
      const call=u-axis*.733
      solid.box(call,h+.88,skin,.165,.343,.066,0x42434b)
      rod([call,h+1.04,skin],[call,h+1.04,skin+axis*.05],.051,0x9bdffc,12)
      side(enamel,u-width,u+width,h+2.689,h+(axis>0?3.469:4.47),skin,0xffffff)
      horizontal(solid,u-.64,u+.64,h+.008,Math.min(v,v+.25*axis),Math.max(v,v+.25*axis),steel)
    }
    for(const [a,b,v] of [[kiosk-.72,kiosk+.72,1.049],[x-1.52,x+1.52,wc-1.102]]){
      side(enamel,a,b,hall+2.427,hall+3.25,v,0xffffff)
      solid.box((a+b)/2,hall+.01,v,b-a,.083,.045,steel)
    }
  }
  function cPavilion(){
    const {x1,x2,z1,z2,ceiling}=HERTSI_HALLS.C
    const cap=hall+1.29
    const [,toe,c,d]=HERTSI_BANKS[2].cut
    const landing=platform+3.46
    end(solid,c,d,cap,cap+.22,x2,concrete)
    end(solid,c,d,cap+.22,ceiling,x2,0xd5e4de,[.84,.93,1.34,1.26])
    for(const z of [c,.5,d])solid.box(x2,cap,z,.087,ceiling-cap,.075,pine)
    for(const y of [cap+.23,cap+.89,ceiling-.12])solid.box(x2,y,(c+d)/2,.145,.082,d-c,pine)
    solid.quad([x2,cap,c],[x2,cap,d],[toe,landing,d],[toe,landing,c],0x827d72,[1.22,1.3,.57,.53])
    const slope=(landing-cap)/(toe-x2)
    const drip=x2+(hall-.21-cap)/slope
    const flashing=(u:number,z:number):Point=>[u,cap+(u-x2)*slope+.069,z]
    solid.quad(flashing(x2,c-.1),flashing(x2,d+.1),flashing(drip,d+.1),flashing(drip,c-.1),pine)
    for(let v=c-.088;v<d+.1;v+=.315)rod(flashing(x2,v),flashing(drip,v),.018,darkPine)
    for(const v of [c-.1,d+.1]){
      solid.quad([x2,hall-.24,v],flashing(x2,v),flashing(drip,v),[drip,hall-.24,v],darkPine,[.74,1.22,.91,.76])
      rod(flashing(x2,v),flashing(drip,v),.042,pine)
    }
    for(const x of [-108.55,-106.14,-103.81]){
      const y=cap+(landing-cap)*(x-x2)/(toe-x2)
      solid.box(x,y-.092,.5,.136,.099,d-c,concrete)
      for(const z of [-.93,1.93])solid.box(x,y-.114,z,.096,.023,1.03,white)
    }
    for(const v of [c,d]){
      grout.quad([x2,platform,v],[x2,cap,v],[toe,landing,v],[toe,platform,v],0xacd4ea,[.54,1.44,.89,.55])
      side(glass,-110.77,x2,hall,ceiling,v,0xe5f2fb,[.84,1.24,1.68,1.13])
      const innerShell=v-Math.sign(v)*.043
      solid.box(-109.69,hall-.133,v,2.164,.11,.203,concrete)
      side(glass,-110.77,x2,hall,cap+.018,v+.033*Math.sign(v),0xf3ffff,[1.53,1.27,1.04,1.65])
      side(grout,-110.77,x2,platform,hall+.063,innerShell,0xadd7ec,[.41,.63,1.28,1.06])
      solid.box(-109.69,hall-.05,v,2.17,.142,.135,pine)
      for(const x of [-110.76,-109.58,x2])solid.box(x,hall,v,.065,ceiling-hall,.066,pine)
      for(const y of [hall+.05,hall+.81,cap])solid.box(-109.68,y,v,2.18,.065,.09,pine)
      const inner=HERTSI_LIFTS.C.z+Math.sign(v)*.704
      side(solid,-109.03,x2,platform,cap+.11,inner,0xc3bfb6)
      grout.quad([x2,platform,inner],[x2,cap,inner],[toe,landing,inner],[toe,platform,inner],0xaad6ee,[.41,1.24,.88,.57])
    }
    solid.box(-109.78,hall+2.72,.5,2.05,.375,1.61,steel)
    for(const z of [-.23,1.23]){
      const v=z+Math.sign(z)*.015
      side(satin,-110.75,-108.99,hall+.096,hall+2.69,v+Math.sign(z)*.046,0xffffff)
      screen(-109.74,hall,v,'x',1.99,1.06)
    }
    for(const lane of HERTSI_BANKS[2].lanes){
      const a=lane.z-.68,b=lane.z+.68
      end(solid,a,b,cap+.026,cap+.147,x2-.11,white,[1.44,1.65,1.47,1.3])
      for(const u of [a,b])solid.box(x2-.032,cap-.15,u,.146,.31,.05,steel)
    }
    for(const v of [z1,z2]){
      const d=Math.sign(v),u=v+d*.08
      for(const [a,b] of [[x1,-112.86],[-110.16,x2]]){
        side(guard,a,b,hall+.16,hall+1.12,u,0x717977)
        for(const y of [.13,1.13])solid.box((a+b)/2,hall+y,u,b-a,.044,.061,darkPine)
      }
      lamp(x1+.17,x2-.17,ceiling-.207,v-d*.64,.075)
    }
    horizontal(solid,x1,x2,ceiling+.12,z1,z2,0x667942)
  }
  function upper(section:'AB'|'C'){
    const {x1,x2,z1,z2,ceiling}=HERTSI_HALLS[section],ab=section==='AB'
    const cuts=HERTSI_BANKS.filter(b=>ab?b.id!=='C':b.id==='C').map(b=>b.cut)
    if(ab)cuts.push(...lightWells)
    const doors=ab?[HERTSI_PORTALS.A,HERTSI_PORTALS.B]:[HERTSI_PORTALS.C1,HERTSI_PORTALS.C2]
    const ramps=doors.map((p,i)=>{
      const [x,y]=hertsiLocal(p.position), z=i===0?z2:z1
      const inner=z-Math.sign(z)*(ab?.82:.35)
      return {x,y,z,inner,span:[x-1.10,x+1.10,Math.min(inner,z),Math.max(inner,z)] as const}
    })
    for(const [a,b,c,d] of hertsiFloorTiles([x1,x2+(ab?0:6.1),z1,z2],[...cuts,...(ab?[HERTSI_SHAFT]:[]),...ramps.map(r=>r.span)])){
      const light=(v:number)=>.88+.41*Math.abs(v)/z2
      const strips=ab?Math.ceil((b-a)/1.3):1
      for(let i=0;i<strips;i++){
        const u=a+(b-a)*i/strips,v=a+(b-a)*(i+1)/strips
        const lum=(x:number,z:number)=>light(z)*(.87+.22*Math.cos(x*1.48)+.37*Math.cos(x*2.83)**4)
        horizontal(floor,u,v,hall,c,d,tiles,3.1,[lum(u,c),lum(v,c),lum(v,d),lum(u,d)])
      }
      horizontal(solid,a,b,hall-.23,c,d,concrete)
    }
    for(const {x,y,z,inner} of ramps){
      const near=z+Math.sign(z)*.013, join=inner-Math.sign(z)*.012
      floor.quad([x-1.10,y,near],[x+1.10,y,near],[x+1.10,hall,join],[x-1.10,hall,join],
        tiles,[1.09,1.06,.92,.97],.76,.31)
      solid.quad([x-1.10,y+.002,z],[x+1.10,y+.002,z],
        [x+1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],[x-1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],darkSteel)
    }
    horizontal(soffit,x1,x2,ceiling,z1,z2,0x736e65,1,[1.32,.81,.72,1.14])
    for(const z of [z1,z2])solid.box((x1+x2)/2,ceiling-.216,z,x2-x1,.344,.12,darkPine)
    for(const x of [x1,x2])solid.box(x,ceiling-.216,(z1+z2)/2,.12,.344,z2-z1,darkPine)
    if(ab)horizontal(solid,x1,x2,ceiling+.119,z1,z2,0x66745c)
    if(ab){
      for(const [a,b,c,d] of lightWells){
        for(const x of [a,b])end(solid,c,d,hall-.83,hall,x,0xc0b5a9,[.46,.65,1.1,1.17])
        for(const z of [c,d])side(solid,a,b,hall-.83,hall,z,0xc0b5a9,[.46,.65,1.1,1.22])
      }
      for(const z of [-4.33,4.36]){
        rod([x1,ceiling-.46,z],[x2,ceiling-.46,z],.119,0xb7b5aa,16)
        for(let x=x1+.5;x<x2;x+=2.16)rod([x,ceiling-.46,z],[x+.032,ceiling-.46,z],.125,darkSteel)
      }
    }
    if(ab)for(const z of [-8.85,8.85]){
      solid.box(-.96,ceiling-.61,z,x2-x1,.12,.19,darkPine)
      for(let x=x1+.4;x+2.3<x2;x+=3.1)lamp(x,x+2.3,ceiling-.627,z,.081)
    }
    for(let x=x1+.19;x<x2;x+=high?.22:.32)solid.box(x,ceiling-.115,(z1+z2)/2,.049,.107,z2-z1,0xa9a9a0)
    for(const z of ab?[-5.66,0,5.72]:[-1.85,1.92]){
      if(!ab){
        solid.box((x1+x2)/2,ceiling-.24,z,x2-x1,.114,.135,pine)
        lamp(x1+.17,x2-.17,ceiling-.253,z,.054)
        continue
      }
      solid.box((x1+x2)/2,ceiling-.83,z,x2-x1,.094,.109,pine)
      for(let x=x1+.48;x+1.86<x2;x+=1.88){
        rod([x,ceiling-.79,z],[x+.94,ceiling-.13,z],.028,pine,4)
        rod([x+.94,ceiling-.13,z],[x+1.86,ceiling-.79,z],.028,pine,4)
      }
    }
    for(let x=x1+.72;x<x2;x+=ab?4.37:2.81){
      const cross=ceiling-(ab?.79:.247)
      solid.box(x,cross,(z2+z1)/2,.106,.094,z2-z1,0xb5b6b0)
      if(ab)for(let k=-8;k<8;k+=2)for(const d of [0,2])rod([x,cross,k+d],[x,ceiling-.10,k+1],.028,0xc9cbc5,4)
      if(ab&&Math.abs(x)>1&&!inLightWell(x)){
        for(const z of [-4.32,4.36])post(x,hall,z,cross)
      }
    }
    const halfWidth=ab?1.23:1.075
    function door(q:number,z:number,label:string){
      const q0=q-halfWidth,q1=q+halfWidth
      horizontal(solid,q-.03,q+.03,hall+.002,z-.58,z+.58,darkSteel)
      for(const x of [q0,q1])solid.box(x,hall,z,.085,2.72,.13,steel)
      solid.box(q,hall+2.47,z,halfWidth*2,.24,.14,steel)
      const inward=z>0?-.033:.033
      const dir=z>0?1:-1
      const shadeY=ceiling-(ab?.54:.061)
      const w=ab?29.76:4.19,reach=ab?3.64:.71,mid=z+dir*reach/2
      solid.box(q,shadeY,mid,w,.12,reach,0x7d7a70)
      for(const edge of [z,z+dir*reach])solid.box(q,shadeY-.098,edge,w,.217,.092,pine)
      horizontal(soffit,q-w/2,q+w/2,shadeY-.004,z,z+dir*reach,0xa29587,2,[.84,.93,1.42,1.26])
      for(let u=q-w/2;u<=q+w/2;u+=.16){
        solid.box(u,shadeY-.052,mid,.057,.063,reach,0x96948a)
        horizontal(soffit,u-.029,u+.029,shadeY-.053,z,z+dir*reach,0xada595)
      }
      const bays=ab?12:2
      for(let i=0;i<bays;i++){
        const end=z+dir*reach,u=q-w/2+w*i/bays
        rod([u,shadeY+.11,z],[u,shadeY+.66,z],.041,pine)
        rod([u,shadeY+.65,z],[u,shadeY+.089,end],.024,darkPine)
        solid.box(u,shadeY-.174,mid,.098,.182,reach,pine)
        if(ab)for(const d of [.126,.78]){
          const v=z+dir*(d*reach)
          rod([u,shadeY-.38,v],[u,shadeY-.159,v],.089,0xd3cdbf)
          rod([u,shadeY-.394,v],[u,shadeY-.379,v],.084,white)
        }
        else lamp(u+.022,u+w/bays-.08,shadeY-.081,mid,.088)
      }
      for(const d of [1,3])solid.box(q,shadeY-.157,z+dir*reach*d/4,w,.133,.093,pine)
      const nameWidth=halfWidth*2+.81
      const lightbox=(x:number)=>{
        const v=z+dir*(ab?.131:reach+.106)
        solid.box(x,hall+2.408,v-dir*.123,nameWidth+.076,.516,.218,black)
        if(!ab)solid.box(x,hall+2.408,z,nameWidth+.076,.516,.218,black)
        sign([x-dir*nameWidth/2,hall+2.44,v],[x+dir*nameWidth/2,hall+2.44,v],.464,label==='A'||label==='B'?label:'C')
        solid.box(x,hall+2.419,v,.02,.494,.022,darkSteel)
        wayfinding.face([x,z-dir*.128],[0,dir],hall+2.44,nameWidth,.464,[label,label==='A'?'Hiihtomäentie':ab?'Bussit':'Hertta',
          label==='A'?'Skidbacksvägen':ab?'Bussar':'Hertta','↑'])
      }
      lightbox(q)
      if(ab){
        const edge=q+dir*4.97,front=z+dir*.18
        lightbox(edge)
        for(const leaf of [-1,1]){
          const x=edge+leaf*.488
          side(glass,x-.447,x+.447,hall+.331,hall+2.23,front,0x829aa1)
          for(const d of [-1,1])solid.box(x+d*.452,hall+.04,front,.086,2.369,.086,steel)
          for(const h of [.07,.338,2.251])solid.box(x,hall+h,front,.91,.108,.092,steel)
          side(satin,x-.409,x+.409,hall+.169,hall+.342,front+dir*.046,0xe5e7db)
          const u=x-leaf*.295
          rod([u,hall+.828,front+dir*.133],[u,hall+1.317,front+dir*.133],.023,steel)
          for(const h of [.828,1.317])rod([u,hall+h,front],[u,hall+h,front+dir*.133],.023,steel)
        }
      }
      const pole=q+dir*(ab?3.66:1.782),front=z+dir*(reach-.116)
      solid.box(pole,shadeY-(ab?.69:.076),front,.079,ab?.97:.34,.079,steel)
      solid.box(pole,shadeY+.18,front,.67,1.046,.67,red)
      for(const axis of [[0,1],[0,-1],[1,0],[-1,0]] as const)
        wayfinding.face([pole-.34*axis[0],front-.34*axis[1]],axis,shadeY+.56,.64,.64,'metro')
      const clockX=ab?pole:x1+.43,clockY=ab?shadeY-.723:ceiling+.468,clockZ=ab?front:z-dir*.334
      if(!ab)solid.box(clockX,ceiling+.088,clockZ,.066,.247,.066,steel)
      rod([clockX,clockY,clockZ-.087],[clockX,clockY,clockZ+.087],.324,black,32)
      for(const s of [-1,1])clock(clockX,clockY,clockZ+s*.099,0,s)
      for(const s of [-1,1]){
        const u=q+s*(halfWidth-.172)
        solid.box(u,hall+.035,z,.057,2.32,.128,steel)
        solid.box(u+.083*s,hall+.071,z,.16,.154,.165,darkSteel)
        for(const dy of [.86,1.26])solid.box(u+.092*s,hall+dy,z,.189,.04,.205,steel)
        side(glass,u,q+s*halfWidth,hall+.067,hall+2.33,z,0x8298a7)
      }
      const inner=z-dir*1.85
      if(!ab){
        const v=z-dir*.155
        for(const s of [-1,1]){
          const x=q+s*.52
          solid.box(x,hall+2.2,z-dir*.114,.439,.194,.071,black)
          sign([x+dir*.212,hall+2.206,v],[x-dir*.212,hall+2.206,v],.181,'Hätäuloskäynti')
        }
      }
      if(ab)horizontal(solid,q-1.21,q+1.21,hall+.005,inner-.68,inner+.68,0x373837)
      // Dark steel portal sits in the glass wall; daylight reads through
      // the actual open leaves, not a textured solid glass substitute.
      for(const x of [q0+.051,q1-.051])solid.box(x,hall+.17,z,.036,2.28,.165,darkSteel)
      solid.box(q,hall+2.38,z,halfWidth*2,.056,.22,pine)
      for(const x of [q0+.27,q1-.27]){
        solid.box(x,hall+2.545,z+inward*3.1,.23,.145,.045,0x368457)
        side(solid,x-.077,x+.077,hall+2.583,hall+2.602,z+inward*3.4,white,[1.15,1.15,1.15,1.15])
      }
    }
    function facade(z:number,q:number,label:string){
      for(const [a,b] of [[x1,q-halfWidth],[q+halfWidth,x2]]){
        side(glass,a,b,hall+(ab?.177:.65),ceiling-.192,z,0x829b9b,[.61,.76,1.14,1.32])
        for(let x=a;x<b;x+=ab?1.86:1.25){
          const u=Math.min(x+(ab?1.86:1.25),b)
          if(u-x<.25)continue
          const v=z+Math.sign(z)*.014
          side(glass,x,u,hall+1.75,hall+2.403,v,0x849eaa,[.72,1.16,1.95,1.42])
          side(glass,x,u,hall+.711,hall+.92,v,0xdde8e9,[.6,1.23,.9,.51])
        }
        side(solid,a,b,hall,hall+(ab?.184:.65),z,ab?0x536050:0x505c52,[.57,.79,1.25,1.1])
        for(const y of [.15,.63,1.14,2.43])solid.box((a+b)/2,hall+y,z,b-a,.055,.119,pine)
        if(ab)for(const [lo,hi] of lightWells){
          if(a>=hi||b<=lo)continue
          const v=z+Math.sign(z)*.064
          side(solid,lo,hi,hall+.162,hall+2.43,v,0x39464d,[.56,.84,1.13,.97])
          const face=v+Math.sign(z)*.015
          guard.quad([lo,hall+.162,face],[hi,hall+.162,face],[hi,hall+2.43,face],[lo,hall+2.43,face],0xffffff,undefined,(hi-lo)/.44,4)
          for(const y of [.14,1.19,2.42])solid.box((hi+lo)/2,hall+y,face,hi-lo,.055,.104,pine)
        }
        // The original city sheet is intentionally retained up to the
        // glazing. Lap the opaque panel and tile by 36 mm on the inside:
        // this covers the 23 mm retained rim above the slab without
        // moving the glass, the entrance or the exterior grade.
        if(!ab)cPlinth.box((a+b)/2,hall-.012,z-Math.sign(z)*.018,b-a,.120,.036,0x505c52)
        solid.box((a+b)/2,hall+1.76,z,b-a,.055,.103,pine)
        for(let x=a;x<b;x+=ab?1.86:1.25)solid.box(x,hall,z,.064,ceiling-hall,.10,pine)
      }
      side(glass,q-halfWidth,q+halfWidth,hall+2.72,ceiling-.24,z,0xaec1bb)
      door(q,z,label)
    }
    for(const [i,p] of doors.entries()){const [x]=hertsiLocal(p.position);facade(i===0?z2:z1,x,hertsiPublicLabel(p.id)!)}
    for(const x of [x1,x2])for(const [a,b] of (!ab&&x===x2?[[z1,-1.82],[2.86,z2]]:[[z1,z2]])){
      end(glass,a,b,hall+.63,ceiling-.25,x,0x9bbaaf,[.73,.79,.92,.99])
      end(solid,a,b,hall,hall+.63,x,pine)
      if(ab)for(const y of [.61,1.56,2.51]){
        const v=x+Math.sign(x)*.062
        solid.box(x,hall+y,(a+b)/2,.136,.066,b-a,pine)
        guard.quad([v,hall+y,a],[v,hall+y,b],[v,hall+y+.94,b],[v,hall+y+.94,a],0xffffff,undefined,(b-a)/.45,2)
      }
      for(let z=a;z<b;z+=ab?1.79:1.08)solid.box(x,hall,z,.069,ceiling-hall,.062,pine)
    }
    if(!ab)cPavilion()
    if(ab){
      for(const x of [-6.19,-.25]){
        for(let i=-6;i<=6;i++){
          const z=i*1.22,u=x+.183*Math.sin(i*.62)
          const drop=.925+.267*Math.cos(i*.97+x)
          pendant(u,ceiling,z,drop)
          for(const d of [-1,1]){
            const branch=u+d*.53
            if(branch>-5.76&&branch<-1.02&&Math.abs(z)<3.2)continue
            rod([u,ceiling-.161,z],[branch,ceiling-.161,z+.47],.021,black,4)
            pendant(branch,ceiling-.161,z+.47,drop-.08*d)
          }
        }
      }
      for(const bank of HERTSI_BANKS.slice(0,2)){
        const sign=Math.sign(bank.lower-bank.upper)
        for(let i=0;i<8;i++){
          const u=bank.upper+sign*(i+1)*1.02
          for(const d of [-1,0,1]){
            const z=.23+d*(1.09+.21*Math.cos(i*1.45))
            const length=1.15+.412*i+.286*Math.sin(2.42*i+d)
            pendant(u+d*.28,ceiling-.129,z,length,.34)
          }
        }
      }
      for(const u of [-12.66,-3.22,6.42]){
        for(const v of [-6.44,-3.88,3.88,6.44]){
          solid.box(u,ceiling-.428,v,.086,.061,2.09,0x666762)
          horizontal(solid,u-.039,u+.039,ceiling-.437,v-1.026,v+1.026,white)
        }
      }
      for(const d of [-1,1]){
        const v=d*4.28
        rod([-3.47,ceiling-.786,v],[-3.47,ceiling-.39,v],.023,black)
        rod([-3.47,ceiling-.849,v-.08],[-3.47,ceiling-.849,v+.08],.314,black,32)
        for(const axis of [-1,1])clock(-3.47,ceiling-.849,v+axis*.094,0,axis)
      }
      core()
      for(const z of [-8.67,8.67])for(const x of [-4.39,3.72])bench(x,hall,z,5,z>0?1:-1)
      for(const wing of [-16.41,9.86])screen(wing,hall,0,'z',18.76,3.11)
      for(const dir of [-1,1]){
        const x=dir>0?1.27:-7.9,z=dir*2.85
        rod([x,hall,z],[x,hall+1.12,z],.064,steel,24)
        solid.box(x,hall+.94,z,.28,.36,.19,darkSteel)
        const face=z+.101*dir
        side(reader,x-.127*dir,x+.127*dir,hall+.951,hall+1.295,face,0xffffff)
        solid.box(x,hall+1.293,z,.27,.013,.179,0x08bf87)
        solid.box(x,hall+.027,z,.243,.059,.245,steel)
        shadow(x,hall,z,.49,.42)
        const start=dir>0?-1.31:-7.9,end=dir>0?1.27:-5.32
        horizontal(solid,start,end,hall+.004,z-.041,z+.041,0xe9aa34)
        horizontal(mesh,start+.071,end-.071,hall+.006,z+(dir>0?.085:-1.56),z+(dir>0?1.56:-.085),0xbeaba1,.53)
        const u=x-dir*.332
        rod([u,hall,z],[u,hall+.918,z],.03,steel,24)
        rod([u,hall+.918,z],[u,hall+.918,z-.655*dir],.028,steel)
        rod([u,hall+.918,z-.655*dir],[u,hall,z-.655*dir],.028,steel)
        const display=x+dir*1.56
        solid.box(display,hall+2.25,z,1.23,.697,.108,black)
        for(const k of [-1,1])solid.box(display+k*.43,hall+2.9,z,.04,.88,.04,steel)
        for(const k of [-1,1])for(const j of [0,1]){
          const y=hall+2.286+j*.315,v=z+.061*k
          sign([display-.587*k,y,v],[display+.587*k,y,v],.311,j?'Vuosaari':'Kivenlahti')
        }
      }
      for(const [x,z] of [[-8.8,-7.7],[8.93,6.45]]){
        const d=Math.sign(x),u=x-d*.28
        solid.box(x,hall,z,.54,1.99,1.08,steel)
        end(solid,z-.47,z+.47,hall+.29,hall+1.86,u,0x263344)
        end(machine,z-.449*d,z+.449*d,hall+.397,hall+1.747,u-d*.015,0xffffff)
        solid.box(u,hall+.345,z,.19,.065,.93,black)
        const face=u-d*.019
        sign([face,hall+1.814,z-.503*d],[face,hall+1.814,z+.503*d],.163,'Liput   Biljetter')
      }
      for(const bank of HERTSI_BANKS.filter(b=>b.id!=='C')){
        const [a,b,c,d]=bank.cut
        for(const z of [c,d])screen((a+b)/2,hall,z,'x',b-a,1.12)
        screen(bank.lower<bank.upper?a:b,hall,(c+d)/2,'z',d-c,1.12)
      }
      for(const bank of HERTSI_BANKS.slice(0,2)){
        const d=Math.sign(bank.lower-bank.upper),u=bank.upper-.126*d
        solid.box(u,hall+2.41,.2,.125,.326,1.524,black)
        for(const z of [-.38,.78])solid.box(u,hall+2.729,z,.018,.481,.024,steel)
        const v=u-d*.069
        sign([v,hall+2.429,.2-d*.724],[v,hall+2.429,.2+d*.724],.29,'Laituri')
        sign([u+d*.069,hall+2.429,.2+d*.462],[u+d*.069,hall+2.429,.2-d*.462],.29,'Hätäuloskäynti')
      }
      for(const dir of [-1,1]){
        const side=dir>0?'B':'A'
        wayfinding.hanging([.02,dir*6.02],[0,dir],hall,3.23,
          [side,dir>0?'Bussit':'Hiihtomäentie',dir>0?'Bussar':'Skidbacksvägen','↑'],'platform',3.13)
      }
    }
  }
  function posters(){
    const designs=[['SAARISTO','SKÄRGÅRD','#14445c','#d9884d','#f4e3b4'],['KESÄ','SOMMAR','#21534d','#b7c87b','#f4c572'],
      ['JAZZ','HELSINKI','#412f47','#c85542','#ffdbaa'],['YÖ','NATT','#222e45','#51849c','#d1d7bc']]
    const map=paint(512,1536,c=>designs.forEach(([fi,sv,ink,sky,sun],i)=>{
      const y=(3-i)*384
      c.fillStyle=sky;c.fillRect(0,y,512,384)
      c.fillStyle=sun;c.beginPath();c.arc(362,y+149,99,0,Math.PI*2);c.fill()
      for(let j=0;j<4;j++){
        c.fillStyle=[ink,sky,sun,ink][j];c.beginPath()
        c.moveTo(0,y+384)
        for(let x=0;x<=512;x+=8)c.lineTo(x,y+193+j*41+Math.sin(x*.019+i+j)*24+Math.cos(x*.043+j)*9)
        c.lineTo(512,y+384);c.fill()
      }
      c.fillStyle='#fff9e9';c.font='bold 72px Arial';c.fillText(fi,24,y+80,422)
      c.font='36px Arial';c.fillText(sv,27,y+124,290)
    }))
    resources.push(()=>map.dispose())
    const art=new Batch(hertsiWorld,map)
    for(const dir of [-1,1])for(const [i,x] of [-103,-81,-77.95,-49,-46,-22.3,-4.7,2.4,11.9].entries()){
      const z=dir*10.284
      solid.box(x,platform+.16,z,2.67,1.71,.085,steel)
      solid.box(x,platform+.22,z-dir*.046,2.57,1.59,.031,0x282729)
      const row=(i+(dir>0?1:0))%designs.length
      const v=z-dir*.067
      art.quad([x+dir*1.25,platform+.27,v],[x-dir*1.25,platform+.27,v],
        [x-dir*1.25,platform+1.77,v],[x+dir*1.25,platform+1.77,v],0xffffff,[.86,.89,1.17,1.07],1,.248,.001+row*.25)
    }
    for(let i=0;i<3;i++){
      const x=-98.44+i*1.46,v=.44-2.816
      side(solid,x,x+1.01,platform+.43,platform+1.83,v-.013,steel)
      art.quad([x+.021,platform+.48,v],[x+.979,platform+.48,v],
        [x+.979,platform+1.79,v],[x+.021,platform+1.79,v],0xffffff,[.86,.89,1.17,1.07],1,.248,.001+.25*i)
    }
    resources.push(art.finish(group))
  }
  function platformEnds(){
    const edge=fitted??hertsiArtEdge
    for(const dir of [-1,1]){
      const x=(dir<0?west:east)-dir*.58
      const u=edge(x,-1)+.19,v=edge(x,1)-.19,mid=(u+v)/2
      screen(x,platform,mid,'z',v-u,1.31)
      for(const h of [.31,.95])solid.box(x,platform+h,mid,.055,.047,v-u,darkSteel)
      const y=platform+1.12
      for(const z of [mid-1.6,mid+1.6]){
        solid.box(x-dir*.036,y-.28,z,.03,.35,.35,brokenWhite)
        rod([x-dir*.058,y-.10,z],[x-dir*.069,y-.10,z],.145,red,24)
        solid.box(x-dir*.078,y-.132,z,.014,.064,.242,white)
      }
    }
  }
  function platformFurniture(){
    platformEnds()
    for(const x of [-76.5,-35.8]){
      shadow(x,platform,0,1.25,1.11)
      solid.box(x,platform,0,1.13,1.94,.83,0x9f2522)
      for(const dir of [-1,1]){
        const z=dir*.426
        side(solid,x-.51,x+.51,platform+.46,platform+1.82,z,0x252731)
        for(let j=0;j<5;j++){
          const y=platform+.49+.257*j
          solid.box(x,y,z,.92,.035,.035,steel)
          for(let k=0;k<6;k++){
            const u=x-.38+.15*k
            solid.box(u,y+.033,z+dir*.024,.105,.17,.073,[0xc34136,0x476790,0xd3a452,0x4c9079][(j+k*3)%4])
            side(solid,u-.048,u+.048,y+.09,y+.133,z+.064*dir,brokenWhite)
          }
        }
        solid.box(x,platform+.19,z,.67,.144,.069,black)
        solid.box(x,platform+1.84,z,1.02,.079,.049,white)
      }
    }
    for(const [x,z] of [[-18.2,.22],[11.3,.28],[-88.04,.35]]){
      const w=3.63,y=platform+2.23
      const well=inLightWell(x)
      solid.box(x,y,z,.135,.676,w,black)
      for(const d of [-1,1]){
        solid.box(x,y+.67,z+d*1.36,.063,well?HERTSI_HALLS.AB.ceiling-y-.76:1.65,.066,darkSteel)
        const v=x+d*.073
        sign([v,y+.028,z+d*1.78],[v,y+.028,z-d*1.78],.621,x<0&&d===1?'Ulos C':'Ulos A-B')
      }
    }
  }
  function pendant(x:number,top:number,z:number,length:number,body=.325){
    const y=top-length
    rod([x,y+body,z],[x,top,z],.007,black,4)
    rod([x,y,z],[x,y+body,z],.059,darkPine,high?10:6)
    rod([x,y-.144,z],[x,y,z],.056,white,high?12:6)
    side(glow,x-.23,x+.23,y-.30,y+.16,z,0xffefda)
    end(glow,z-.23,z+.23,y-.30,y+.16,x,0xffefda)
  }
  function platformCeiling(){
    const crown=platform+4.55
    const openings=[...HERTSI_BANKS.map(b=>b.cut),HERTSI_SHAFT,...lightWells]
    const roofBands=hertsiFloorTiles([west,east,-maxHalf-4.45,maxHalf+4.45],openings)
    for(const [a,b,c,d] of roofBands)horizontal(soffit,a,b,crown,c,d,0x655b54,2,[.57,.79,.78,.64])
    const ribs=[-10.59,-8.58,-6.49,-4.47,-2.62,-.68,1.37,3.37,5.47,7.44,9.49,10.59]
    for(const z of ribs){
      for(const [a,b] of hertsiFloorTiles([west,east,z-.078,z+.078],openings)){
        const bright=Math.abs(z)<5.6
        solid.box((a+b)/2,crown-.55,z,b-a,.55,.156,bright?0xa29580:0x554e45)
        horizontal(soffit,a,b,crown-.551,z-.078,z+.078,bright?0xd4c0a5:0x857162)
      }
    }
    const bays=Math.ceil((east-west)/2.05),step=(east-west)/bays
    for(let i=0;i<bays;i++){
      const x=west+step*i
      for(const [a,b,c,d] of hertsiFloorTiles([x,x+.156,ribs[0],ribs.at(-1)!],openings)){
        solid.box((a+b)/2,crown-.548,(c+d)/2,b-a,.548,d-c,0x756760)
        horizontal(soffit,a,b,crown-.549,c,d,0xc3ac91,2,[.48,.57,.65,.59])
      }
      for(const dir of [-1,1]){
        const a=x+.16,b=x+step,z=.44+dir*3.956
        const well=lightWells.some(([lo,hi])=>x<hi&&x+step>lo)
        const bright=well?1.38:.76
        const up=crown-.452
        for(const k of [-1,1]){
          const v=z+k*.955
          if(!well)side(solid,a,b,up,crown-.012,v,0xc2ad92,[.66,.47,1.4,1.17])
          if(!well)horizontal(solid,a,b,crown-.01,v,z,0xd2c1aa,1,[.53,.39,1.02,1.04])
          solid.box((a+b)/2,up+.145,z+k*.179,b-a,.114,.048,steel)
        }
        if(!well)for(const u of [a+.006,b-.006])
          end(solid,z-.934,z+.934,up,crown-.019,u,0xb9a892,[.64,.52,1.14,1.05])
        solid.box((a+b)/2,up+.062,z,b-a,.098,.303,steel)
        if(well){
          solid.box((x+b)/2,up+.167,z,b-x,.076,.089,darkPine)
          solid.box(x,up+.105,z,.24,.046,.276,darkSteel)
        }
        horizontal(solid,a+.036,b-.036,up+.054,z-.115,z+.115,0xfffce4,1,[2.24,2.33,2.35,2.17])
        solid.box((b+x)/2,up-.184,z+dir*.932,b-x,.036,.044,0x76706a)
        if(high)solid.box(x+.064,up-.184,z+dir*.932,.042,.118,.053,steel)
        const face=dir*(maxHalf+4.4)
        const tint=(i%3)*.035+bright
        concreteWall.quad([x,platform-1.38,face],[b,platform-1.38,face],[b,platform+4.57,face],[x,platform+4.57,face],
          0x9e9287,[.12,.24,tint*.65,tint])
        const rib=face-dir*.11
        solid.box(x,platform-1.29,rib,.185,5.75,.155,0x80766b)
        side(concreteWall,x-.094,x+.094,platform-1.26,crown-.49,rib-dir*.081,0xb7afa4,[.38,.22,.52,.71])
        side(solid,x,b,platform+2.49,platform+2.55,face-dir*.207,darkSteel)
        side(solid,x,b,platform+.13,platform+1.93,face-dir*.202,0x4c4947,[.52,.68,.81,.76])
        for(const y of [.096,1.89])solid.box((x+b)/2,platform+y,face-dir*.212,b-x,.048,.045,0x999591)
        solid.box((x+b)/2,platform-.86,face-dir*.38,b-x,.073,.12,0x926b26)
        side(solid,x,b,platform+2.2,platform+2.52,face-dir*.22,red,[tint,.94,1.17,.83])
        side(solid,x,b,platform+2.026,platform+2.2,face-dir*.22,brokenWhite)
        side(solid,x,b,platform+1.95,platform+2.026,face-dir*.22,black)
        solid.box(x,platform-.72,face-dir*.02,.014,4.24,.037,darkSteel)
        if(i%6===2){
          const m=(x+b)/2
          sign([m+dir*1.64,platform+2.208,face-dir*.235],[m-dir*1.64,platform+2.208,face-dir*.235],.304,'Herttoniemi')
          if(m>-90&&m<-18)exitStrip(m,platform+2.039,face-dir*.235,dir)
        }
      }
    }
    const centre=.39,y=platform+3.41
    for(let i=0;i<13;i++){
      const x=-86.24+5.23*i
      const a=x-1.28,b=x+1.28
      for(let k=0;k<4;k++){
        const v=centre-2.25+k*1.125
        horizontal(mesh,a,b,y,v,v+1.106,0x7d886b,.82,[.37,.57,.79,.59])
        solid.box(x,y-.019,v-.012,b-a,.099,.026,0x768069)
      }
      for(const u of [a,b]){
        solid.box(u,y-.023,centre,.052,.134,4.52,darkPine)
        end(solid,centre-2.25,centre+2.25,y+.052,y+.076,u+Math.sign(u-x)*.028,0x9fa893)
        for(const d of [-1,1])solid.box(u,y+.11,centre+d*1.54,.02,.99,.02,black)
      }
      const bar=x+2.615
      for(const d of [-1,1]){
        solid.box(bar+d*.63,y+.66,centre,.063,.078,3.54,steel)
        solid.box(bar,y+.66,centre+d*1.77,1.32,.078,.073,steel)
        lamp(bar-.58,bar+.58,y+.636,centre+d*1.74,.043)
        for(const v of [-1.34,.04,1.32])pendant(bar+d*.45,y+.765,centre+v,.37+.12*d*Math.cos(v*3),.20)
      }
      for(const v of [-.7,.76])pendant(bar,y+.765,centre+v,.538,.23)
    }
  }
  function lower(){
    posters()
    platformFurniture()
    const bands=high?100:64, dx=(east-west)/bands
    const boundary=fitted??hertsiArtEdge
    function floorStrip(a:number,b:number){
      const edgeA=(side:number)=>boundary(a,side),edgeB=(side:number)=>boundary(b,side)
      const levels=[0,.092,.159,.265,.388,.49,.61,.725,.833,.92,1]
      const tint=[1.54,1.38,1.66,.72,.91,1.19,.87,.73,1.63,1.34,1.54]
      const lane=(u:number,v:number,t:number)=>u+(v-u)*t
      const brightness=(x:number)=>.83+.31*Math.cos((x+83.625)*Math.PI*2/5.23)+
        .74*Math.exp(-((x+19)**2)/18)+.78*Math.exp(-((x-15)**2)/35)
      const p=(x:number,i:number):Point=>[x,platform,lane(boundary(x,-1),boundary(x,1),levels[i])]
      for(let i=1;i<levels.length;i++){
        const f=brightness(a),g=brightness(b)
        floor.quad(p(a,i-1),p(b,i-1),p(b,i),p(a,i),0xb6b8b2,[f*tint[i-1],g*tint[i-1],g*tint[i],f*tint[i]])
      }
      for(const dir of [-1,1]){
        const ribbon=(batch:Batch,inner:number,outer:number,y:number,color:number,reps:number)=>{
          const at=edgeA(dir),end=edgeB(dir)
          batch.quad([a,y,at-dir*inner],[b,y,end-dir*inner],[b,y,end-dir*outer],[a,y,at-dir*outer],
            color,undefined,(b-a)/reps,1)
        }
        ribbon(floor,.98,.013,platform+.002,0xebe4d6,1)
        ribbon(tactile,.955,.572,platform+.004,0xe8c983,.62)
        ribbon(solid,1.04,.966,platform+.004,0xe5a73b,1)
        solid.quad([a,platform-1.14,edgeA(dir)],[b,platform-1.14,edgeB(dir)],
          [b,platform,edgeB(dir)],[a,platform,edgeA(dir)],0x716b63,[.51,.56,1,1])
      }
    }
    for(let i=0;i<bands;i++){
      const a=west+dx*i,b=a+dx
      // Finer authored slab edges must not multiply signs, posts or wall bays.
      const n=fitted?Math.ceil(dx/.5):1
      for(let j=0;j<n;j++)floorStrip(a+j*dx/n,a+(j+1)*dx/n)
    }
    platformCeiling()
    for(let i=1;i<21;i++){
      const x=-91.47+5.23*i
      if(x>-16.8&&x<9.5)continue
      for(const dir of [-1,1]){
        const z=.39+dir*2.08
        const well=inLightWell(x)
        post(x,platform,z,well?HERTSI_HALLS.AB.ceiling-.87:platform+4.55)
        if(well)solid.box(x,HERTSI_HALLS.AB.ceiling-.907,z,.172,.795,.159,pine)
        if((i+(dir>0?0:1))%4===0){
          const bin=z-dir*.32
          rod([x,platform+.52,bin],[x,platform+.93,bin],.16,steel,24)
          rod([x,platform+.926,bin],[x,platform+.953,bin],.171,darkSteel)
          rod([x,platform+.949,bin],[x,platform+.955,bin],.131,black)
        }
      }
    }
    for(const x of [-66.55,-47,-25.1,14.4])for(const dir of [-1,1] as const)bench(x,platform,.35+dir*.44,4,dir===1?-1:1)
    // A render-only representation of the two straight platform tracks,
    // built along the reviewed boarding edges, not a loaded runtime railway.
    for(const dir of [-1,1]){
      const y=platform-1.1, wall=dir*(maxHalf+4.44)
      const edge=(x:number)=>hertsiArtEdge(x,dir), rail=(x:number)=>edge(x)+dir*1.68
      const x0=west-21,x1=east+18
      solid.quad([x0,y-.18,edge(x0)],[x1,y-.18,edge(x1)],[x1,y-.18,wall],[x0,y-.18,wall],
        0x423e3d,[.58,.59,.78,.62])
      if(!hasCorridorRails){
        for(let x=x0;x<x1;x+=.625)solid.box(x,y-.12,rail(x),.205,.08,2.37,0x7d7771)
        for(const side of [-.762,.762]){
          for(const [a,b] of [[x0,-110.5],[-110.5,17.42],[17.42,x1]]){
            const c=rail(a)+side,d=rail(b)+side
            solid.quad([a,y-.001,c-.038],[b,y-.001,d-.038],[b,y-.001,d+.038],[a,y-.001,c+.038],
              steel,[.81,.94,1.11,1.05])
            solid.quad([a,y-.001,c+.04],[b,y-.001,d+.04],[b,y-.081,d+.044],[a,y-.081,c+.044],darkSteel)
          }
        }
      }
      for(const finishAt of [west-15,east+14]){
        const face=wall
        solid.box(finishAt,platform+2.92,rail(finishAt),.27,.39,4.35,0x473e37)
        side(solid,Math.min(finishAt,finishAt<west?west:east),Math.max(finishAt,finishAt<west?west:east),
          platform-1.38,platform+4.49,face,0x54504b,[.62,.50,.53,.78])
        const from=finishAt<west?finishAt:finishAt-16
        horizontal(solid,from,from+16,platform+4.46,Math.min(edge(finishAt),wall),Math.max(edge(finishAt),wall),0x54504b)
      }
    }
  }
  function lowerC(){
    const [a,b]=[-102.01,-90.46],hw=2.86,centre=.44,roof=platform+3.46
    const l=centre-hw,r=centre+hw,bays=4,step=(b-a)/bays
    horizontal(soffit,a,b,roof,l,r,0x64584d)
    for(const dir of [-1,1]){
      const head=-110.12,z=centre+dir*hw
      side(solid,head,a,platform,platform+3.89,z,0x8e8b81,[.54,.64,.92,.88])
      side(grout,head,a,platform+.26,platform+2.06,z-dir*.05,0xacdef1,[.66,.72,.92,.89])
      for(let x=head+.38;x<a;x+=1.36)solid.box(x,platform+.24,z-dir*.055,.013,1.8,.019,0x60717a)
      side(concreteWall,a,b,platform+2.44,platform+4.54,z,0x938375,[1.09,.98,.44,.51])
      side(solid,a,b,platform+2.079,platform+2.236,z,brokenWhite)
      side(solid,a,b,platform+2.236,platform+2.46,z,red)
      solid.box((a+b)/2,platform,z,b-a,.046,.054,0x7d6851)
      for(const x of [a+2.95,b-2.95]){
        const v=z-dir*.017
        sign([x+dir*1.64,platform+2.251,v],[x-dir*1.64,platform+2.251,v],.195,'Herttoniemi')
        exitStrip(x,platform+2.083,v,dir)
      }
    }
    for(let i=0;i<bays;i++){
      const x=a+i*step
      for(let j=0;j<4;j++){
        const s=x+step*j/4,t=x+step*(j+1)/4
        const glow=(k:number)=>.81+.47*Math.cos(k*Math.PI/2)
        const f=glow(j),g=glow(j+1)
        horizontal(floor,s,t,platform+.005,l,r,0xccc6bc,2,[f,g,g,f])
        for(const v of [l,r])side(grout,s,t,platform,platform+2.079,v,0xb5c9d8,[f*.68,g*.68,g*1.36,f*1.36])
      }
      const y=platform+2.953
      for(let j=0;j<3;j++){
        const z=l+.30+j*1.71
        horizontal(mesh,x+.22,x+step-.22,y,z,z+1.68,0x849394,.66)
        solid.box(x+step/2,y-.008,z,step-.4,.088,.035,0x879697)
      }
      for(const u of [x+.2,x+step-.2]){
        solid.box(u,y-.016,centre,.052,.109,5.23,0x84969c)
        for(const v of [l+.85,r-.85])rod([u,y+.092,v],[u,roof,v],.012,black)
      }
      for(const v of [l+.17,r-.17]){
        solid.box(x+step/2,y+.136,v,step,.128,.16,0x74746b)
        lamp(x+.06,x+step-.06,y+.118,v,.121)
      }
      solid.box(x,roof-.19,centre,.14,.19,r-l,0x755f51)
      solid.box(x,roof-.129,centre,.105,.111,3.98,steel)
      horizontal(solid,x-.036,x+.036,roof-.134,l+.9,r-.9,white)
    }
    const cabinet=-99.17
    solid.box(cabinet,platform+.061,r-.163,1.03,.878,.309,0xd3cfc5)
    solid.box(cabinet,platform,r-.158,.91,.093,.227,darkSteel)
    for(const d of [-1,1])solid.box(cabinet+.493*d,platform+.061,r-.324,.028,.876,.041,steel)
    side(satin,-99.626,-98.713,platform+.132,platform+.883,r-.338,0xe9e9e9)
    solid.box(-97.13,platform+.83,r-.041,1.91,1.18,.104,steel)
    side(satin,-96.269,-97.991,platform+.891,platform+1.961,r-.101,0x9f9e96)
    for(const x of [-97.69,-97.06,-96.45]){
      side(solid,x+.197,x-.197,platform+1.34,platform+1.872,r-.122,0xfffdf4)
      for(let j=0;j<9;j++)solid.box(x,platform+1.41+j*.04,r-.13,.297,.008,.01,darkSteel)
    }
    const k=HERTSI_LIFTS.C
    for(const dir of [-1,1]){
      const y=dir>0?platform:hall,x=k.x+dir*(k.depth+.12)
      const face=x+dir*.037
      sign([face,y+2.29,k.z+dir*.651],[face,y+2.29,k.z-dir*.651],.329,'Hissi')
      for(const d of [-1,1]){
        const v=k.z+.621*d
        solid.box(x,y,v,.082,2.261,.084,steel)
        end(satin,v-.038,v+.038,y+.076,y+2.182,x+dir*.048,0xffffff)
      }
      const call=k.z+dir*.613
      solid.box(x+dir*.072,y+.854,call,.066,.328,.126,darkSteel)
      rod([x+dir*.074,y+1,call],[x+dir*.114,y+1,call],.043,0xa0e6f4,12)
      end(satin,k.z-.683,k.z+.683,y+2.68,y+2.859,x,0xf8f8fc)
    }
    for(const z of [-1.34,2.38]){
      const x=-102.04
      solid.box(x,platform+2.613,z,.104,.213,.46,black)
      solid.box(x,platform+2.826,z,.026,.26,.026,steel)
      for(const d of [-1,1]){
        const u=x+d*.057
        sign([u,platform+2.621,z+d*.223],[u,platform+2.621,z-d*.223],.197,'Hätäuloskäynti')
      }
    }
    const head=k.x+k.depth-.023
    horizontal(solid,head,a,platform+2.91,-.20,1.13,0x8e8278)
    end(solid,-.211,1.21,platform+2.91,platform+3.91,a,0xb7b2aa)
    for(const v of [l,r])end(solid,Math.min(v,v>0?2.86:-1.82),Math.max(v,v>0?2.86:-1.82),platform,platform+3.78,a-.026,0xaea697)
    for(const sign of [-1,1]){
      const lane=k.z+sign*.71
      side(solid,-109.09,a,platform,platform+2.92,lane,0xd1cdc5,[.46,.65,1.02,.92])
      solid.box(-105.56,platform+.843,lane-sign*.099,6.91,.039,.159,darkSteel)
      rod([-108.92,platform+.94,lane-sign*.105],[-102.17,platform+.94,lane-sign*.105],.032,steel)
      lamp(head,a,platform+2.89,.5+.36*sign,.081)
    }
  }
  function bank(bank:typeof HERTSI_BANKS[number]){
    const {upper,lower,lanes}=bank
    const lo=platform+.005,hi=hall,run=upper-lower
    const steps=Math.ceil((hi-lo)/.174)
    const [a,b,c,d]=bank.cut
    const cap=upper>lower?b:a, lip=upper+Math.sign(lower-upper)*.016
    horizontal(floor,Math.min(cap,lip),Math.max(cap,lip),hall,c,d,tiles)
    for(const v of [c+.018,d-.018]){
      solid.quad([lower,lo,v],[upper,lo,v],[upper,hi,v],[lower,lo,v],0x8e8d88,[.69,.41,1.05,.69])
      solid.quad([lower,lo,v],[upper,hi,v],[upper,hi+.057,v],[lower,lo+.057,v],steel)
    }
    if(bank.id!=='C'){
      const bottom=Math.min(upper,lower),top=Math.max(upper,lower)
      const stop=upper-Math.sign(run)*.04
      end(solid,c,d,lo,hi-.012,stop,0x939694,[.54,.56,1.17,1])
      for(let x=bottom+.5;x<top;x+=1.17){
        const y=lo+(hi-lo)*(x-lower)/run
        for(const v of [c+.014,d-.014])solid.box(x,lo,v,.019,y-lo,.026,darkSteel)
      }
    }
    for(const {z,width,shape} of lanes){
      if(shape==='escalator')continue
      const z0=z-width/2,z1=z+width/2
      for(let i=0;i<steps;i++){
        const a=lower+run*i/steps,b=lower+run*(i+1)/steps
        const y=lo+(hi-lo)*i/steps, h=(hi-lo)/steps
        horizontal(solid,Math.min(a,b),Math.max(a,b),y,z0,z1,bank.id==='C'?0x70685d:0x736e68,.7,[1.15,.88,.86,1.0])
        end(solid,z0,z1,y,y+h,b,bank.id==='C'?0x514b44:0x635e58,[.52,.62,.97,.87])
        const nose=a+Math.sign(run)*.027
        horizontal(solid,Math.min(nose,a),Math.max(nose,a),y+.002,z0,z1,bank.id==='C'?0xaba395:0xb1a99d)
        if(high)for(const edge of [z0+.026,z1-.071])
          horizontal(solid,Math.min(nose,a),Math.max(nose,a),y+.004,edge,edge+.042,0xffc735)
      }
      for(const zz of [z0-.07,z1+.07]){
        const section=bank.id==='C'?solid:satin
        section.quad([lower,lo,zz],[upper,hi,zz],[upper,hi+.73,zz],[lower,lo+.73,zz],
          bank.id==='C'?0xada392:0xe9e9e9,[.68,.74,1.04,.94])
        for(let i=0;i<=6;i++){
          const u=lower+(upper-lower)*i/6,h=lo+(hi-lo)*i/6
          rod([u,h+.703,zz],[u,h+.89,zz],.019,darkSteel)
        }
        rod([lower,lo+.737,zz],[upper,hi+.737,zz],.023,bank.id==='C'?pine:darkSteel)
        rod([lower,lo+.89,zz],[upper,hi+.89,zz],.042,steel,high?24:12)
        rod([lower-.48*Math.sign(run),lo+.86,zz],[lower,lo+.89,zz],.042,steel)
        rod([upper+Math.sign(run)*.425,hi+.87,zz],[upper,hi+.89,zz],.042,steel,24)
        rod([upper+Math.sign(run)*.425,hi,zz],[upper+Math.sign(run)*.425,hi+.87,zz],.033,steel,16)
        rod([lower-.48*Math.sign(run),lo,zz],[lower-.48*Math.sign(run),lo+.86,zz],.033,steel,16)
      }
    }
  }

  if(surface==='all'||surface==='platform'){lower();lowerC()}
  if(surface==='all'||surface==='AB')upper('AB')
  if(surface==='all'||surface==='C')upper('C')
  for(const b of HERTSI_BANKS)if(surface==='all'||surface==='platform'||(b.id==='C'?surface==='C':surface==='AB'))bank(b)
  resources.push(wayfinding.finish(local),fixtures.finish(local))
  for(const batch of [solid,metal,concreteWall,soffit,lettering,...textures])resources.push(batch.finish(group,batch===guard?.94:1))
  if(surface==='all'||surface==='C'){
    resources.push(cPlinth.finish(group))
    group.children.at(-1)!.name='Herttoniemi C interior glazing plinth'
  }
  resources.push(glow.finish(group,.35),()=>glowMap.dispose(),shadows.finish(group,.84),()=>shadeMap.dispose(),glass.finish(group))
  const glazing=group.children[group.children.length-1] as Mesh
  const g=glazing.material as MeshBasicMaterial
  g.transparent=true;g.opacity=.29;g.depthWrite=false;glazing.renderOrder=3
  return {group,dynamic:transport.dynamic,contact:transport.contact,update(time:number){
    belts.update(time)
    for(const clock of clocks)clock.update(time)
  },dispose(){
    transport.dispose();belts.dispose()
    group.removeFromParent()
    for(const resource of resources)resource()
    for(const map of Object.values(maps))map.dispose()
    marker.dispose()
    group.clear()
  }}
}
