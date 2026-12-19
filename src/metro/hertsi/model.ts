import {concourseSigns} from '../access/concourse-signs.js'
import {passageEscalators} from '../access/passage.js'
import {escalatorHeight} from '../escalator/index.js'
import {hertsiBelts,hertsiPublicLabel,hertsiTransport} from './access.js'
import {clockHands} from '../east/kurvi-bank.js'
import {exitBoard,platformStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {HERTSI} from '../east-access/geometry.js'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'
import {finishes,paint} from '../stations/finishes.js'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,
  HERTSI_PORTALS,HERTSI_SHAFTS,hertsiArtEdge,hertsiBearing,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from './survey.js'

const pine=0x506c51,darkPine=0x2d4435,ply=0xf2bc5c,steel=0xc6c7c7,
  darkSteel=0x5c6166,concrete=0xb6aca0,tiles=0xccc6bc,red=0xd91f20,
  black=0x313435,brokenWhite=0xe6e1d6,white=0xfff9e9
const {hall,platform}=HERTSI_LEVELS, {west,east}=HERTSI_PLATFORM_ART
const maxHalf=6.17
const cFlight=HERTSI_BANKS[2],cLift=HERTSI_LIFTS.C
const cAisle=cFlight.lanes[1].z-cFlight.lanes[1].width/2-cLift.z-.085
const lightWells:[number,number,number,number][]=[[-22.48,-16.65,-5.73,5.73],[10.23,20.51,-5.73,5.73]]

const flankWells=HERTSI_BANKS.slice(0,2).flatMap(({upper,lower,cut}):[number,number,number,number][]=>{
  const rim=lower+Math.sign(upper-lower)*.57
  const ends=[Math.min(upper,rim),Math.max(upper,rim)] as const
  return [[...ends,-3.67,cut[2]],[...ends,cut[3],4.13]]
})
const inLightWell=(x:number)=>lightWells.some(([a,b])=>x>a&&x<b)

type Surface='all'|'platform'|'AB'|'C'

export function createHerttoniemiStudy(quality:'light'|'high',surface:Surface='all',
    fitted?:typeof hertsiArtEdge,hasCorridorRails=false){
  const high=quality==='high',group=new Group()
  const crowdObstacles:Obstacle[]=[]
  function reserve(u:number,v:number,radius:number){
    const [x,,z]=hertsiWorld([u,platform,v])
    crowdObstacles.push({stationId:HERTSI,x,z,radius})
  }
  const local=new Group(),transport=hertsiTransport(),fixtures=new Batch(p=>p)
  const wayfinding=concourseSigns(fixtures,'Herttoniemi','Hertonäs')
  const [x0,,z0]=hertsiWorld([0,0,0])
  local.rotation.y=-hertsiBearing
  local.position.set(x0,0,z0)
  group.add(local)
  group.add(transport.dynamic)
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
      c.strokeStyle='#142117';c.lineWidth=5.1;c.stroke()
      c.strokeStyle='#708172';c.lineWidth=1.44;c.stroke()
    }
  })
  const enamel=texture(128,256,c=>{
    const image=c.createImageData(128,256)
    for(let j=0;j<512;j+=2)for(let i=0;i<512;i+=4){
      const gleam=.79+.045*Math.sin(i*.024+j*.001)+.33*Math.exp(-((j-163-23*Math.sin(i*.009))**2)/631)
        +.065*Math.cos(i*.021+j*.001)**18+.16*Math.exp(-((j-369)**2)/2500)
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
      const light=color===white?1.82:n>=24?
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
  const messages=['Herttoniemi','WC','Liput   Biljetter',
    'Ulos A-B','Ulos C','Hissi','Hissi A-B','A','B','C','Laituri','R-kioski','Hätäuloskäynti',
    '← A-B   C →','← C   A-B →'] as const
  type Message=typeof messages[number]
  const count=messages.length
  const marker=paint(1024,224*count,ctx=>{
    for(const [i,title] of messages.entries()){
      const y=i*224
      if(title==='Herttoniemi'){stationName(ctx,y,224,'Herttoniemi','Hertonäs');continue}
      if(title==='Ulos A-B'||title==='Ulos C'||title==='Hissi A-B'){
        const main=title!=='Ulos C'
        stationName(ctx,y,112,'Herttoniemi','Hertonäs')
        exitBoard(ctx,y+112,112,main?['A-B','Bussit','Bussar',['bus']]:['C','Hertta','Hertta',['trunk']],'↑',0,1024,112,title==='Ulos A-B'?'escalator':true)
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
      reserve(x,z,.17)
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
      if(y===platform)reserve(centre,z,.31)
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
      rod(p(t,.015),p(t,h),.031,h>2?darkPine:steel)
      if(i<n)guard.quad(p(t,.08),p(t+w,.08),p(t+w,h-.026),p(t,h-.026),0xffffff,undefined,w/.46,h/.46)
    }
    for(const a of [.06,h])rod(p(-length/2,a),p(length/2,a),a===h?.038:.026,h>2?darkPine:steel)
  }
  function liftLanding(x:number,y:number,z:number,dir:number){
    const u=x+dir*.077,v=z+dir*.76
    solid.box(u-dir*.024,y+.844,v,.052,.377,.119,darkSteel)
    end(satin,v-.053,v+.053,y+.851,y+1.215,u+dir*.006,0xffffff)
    rod([u+dir*.007,y+1.008,v],[u+dir*.03,y+1.008,v],.042,black,12)
    rod([u+dir*.029,y+1.008,v],[u+dir*.033,y+1.008,v],.04,0x88e0ff,12)
    end(solid,v-.032,v+.032,y+1.092,y+1.163,u+dir*.009,black)
    end(solid,v-.011,v+.011,y+1.106,y+1.146,u+dir*.011,0x6ee99e)
    for(const depth of [-.048,-.008,.032,.072])
      solid.box(x+dir*depth,y+.006,z,.032,.004,1.14,depth<0?darkSteel:steel)
  }
  const lacquer=0x462e28
  function serviceBooth(){
    const booth=texture(512,256,c=>{
      c.fillStyle='#14191b';c.fillRect(0,0,512,256)
      c.fillStyle='#2e3739';c.fillRect(26,32,396,158)
      c.fillStyle='#111416';c.fillRect(153,101,142,88);c.fillRect(211,188,23,30)
      c.fillStyle='#232b2e';c.fillRect(163,110,122,68)
      c.fillStyle='#534d44';c.fillRect(0,216,512,9)
      for(const x of [6,41,108,243,302,435,484]){
        c.fillStyle='#aac1d01b';c.fillRect(x,0,x%29+5,256)
        c.fillStyle='#becedc37';c.fillRect(x,0,3,256)
      }
      for(const x of [73,126,179]){
        c.fillStyle='#d5a3476b';c.fillRect(x,191,49,26)
        c.fillStyle='#161d22';c.fillRect(x,199,49,1);c.fillRect(x,207,49,1)
      }
      for(let j=0;j<14;j++){
        const x=6+j*37,y=71-j*3
        c.fillStyle='#163a2599';c.fillRect(x,y-38,5,39)
        c.fillStyle='#fefbf296';c.fillRect(x,y,5,6)
      }
      c.fillStyle='#c9d6d959';c.fillRect(0,151,512,3);c.fillRect(0,17,512,3)
    })
    const edge=-4.17,inner=-1.46,office=(edge+inner)/2
    solid.box(office,hall,-4.08,inner-edge,2.68,1.94,lacquer)
    end(enamel,-5.021,-3.131,hall+.121,hall+.724,edge-.005,0xfff5ef)
    side(enamel,edge+.014,inner-.014,hall+.121,hall+.724,-5.053,0xfff5ef)
    solid.box(-3.11,hall,-2.14,.92,2.51,1.94,lacquer)
    end(booth,-2.46,-1.92,hall+1.07,hall+2.17,-3.589,0xdbebf4)
    for(const v of [-2.62,-1.76])solid.box(-3.576,hall,v,.017,2.265,.032,0x211815)
    solid.box(-3.601,hall+.92,-2.516,.066,.181,.045,black)
    rod([-3.643,hall+1.01,-2.516],[-3.643,hall+1.01,-2.336],.019,steel)
    solid.box(-3.602,hall+2.083,-2.19,.015,.062,.28,brokenWhite)
    shadow(edge,hall,-4.08,.71,1.41)
    end(booth,-5.007,-3.153,hall+.76,hall+2.376,edge-.012,0xf2f9fd)
    for(const v of [-5.01,-4.08,-3.15])solid.box(edge,hall+.722,v,.038,1.693,.044,black)
    side(booth,edge+.024,inner-.024,hall+.76,hall+2.376,-5.06,0xffffff,[.65,.81,1.31,1.14])
    for(const u of [edge+.022,edge+.94,edge+1.82,inner-.022])solid.box(u,hall+.73,-5.06,.034,1.666,.037,black)
    end(satin,-5.041,-3.117,hall,hall+.119,edge-.015,0xf5ebdf)
    side(satin,edge,inner,hall,hall+.119,-5.066,0xf5ebdf)
    for(const dy of [.725,2.386]){
      solid.box(office,hall+dy,-5.06,inner-edge,.051,.041,darkSteel)
      solid.box(edge,hall+dy,-4.08,.044,.051,1.96,darkSteel)
    }
    const ac=office-.59
    for(const d of [-1,1]){
      solid.box(ac+.34*d,hall+2.68,-4.1,.036,.217,.45,steel)
      solid.box(ac,hall+2.856,-4.1+.219*d,.874,.044,.033,steel)
    }
    solid.box(ac,hall+2.902,-4.1,.842,.588,.491,0xddd8d0)
    for(let j=0;j<10;j++)solid.box(ac,hall+2.958+j*.046,-4.35,.775,.021,.029,black)
    rod([ac-.101,hall+3.19,-4.36],[ac-.101,hall+3.19,-4.383],.222,black,20)
    for(let i=0;i<9;i++){
      const angle=Math.PI*i/9
      const dx=Math.cos(angle)*.222,dy=Math.sin(angle)*.222
      rod([ac-.101-dx,hall+3.19-dy,-4.39],[ac-.101+dx,hall+3.19+dy,-4.39],.006,steel,4)
    }
  }
  function kiosk(kioskZ:number){
    solid.box(-3.23,hall,kioskZ,3.32,3.32,2.09,lacquer)
    shadow(-4.75,hall,kioskZ,.88,1.15)
    end(shopWindow,kioskZ-.93,kioskZ+.93,hall+.425,hall+2.405,-4.902,0xfffcf4)
    for(const v of [kioskZ-.93,kioskZ+.93,kioskZ-.17])solid.box(-4.92,hall+.39,v,.048,2.06,.044,darkSteel)
    for(const dy of [.077,.409,1.036,2.421])solid.box(-4.93,hall+dy,kioskZ,.053,.055,2.06,steel)
    sign([-4.921,hall+2.516,kioskZ-.89],[-4.921,hall+2.516,kioskZ+.89],.366,'R-kioski')
    const windowZ=kioskZ+1.057
    for(const u of [-4.04,-2.424]){
      side(shopWindow,u-.784,u+.784,hall+.659,hall+2.396,windowZ,0xe3e1d3)
      for(const dx of [-.795,0,.795])solid.box(u+dx,hall+.64,windowZ,.044,1.81,.071,darkSteel)
    }
    for(const dy of [.068,.636,.975,2.412])solid.box(-3.23,hall+dy,windowZ,3.32,.053,.078,steel)
    sign([-4.77,hall+2.516,windowZ],[-3.04,hall+2.516,windowZ],.366,'R-kioski')
    const poster=texture(256,320,c=>{
      c.fillStyle='#f0eee3';c.fillRect(0,0,256,320)
      for(const [x,y,r] of [[17,98,97],[66,237,85]]){
        c.fillStyle='#a6531f';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
        for(let i=0;i<36;i++){
          c.fillStyle=i%3?'#d99252':'#6d311e'
          c.beginPath();c.arc(x+Math.cos(i*3.7)*i*1.93,y+Math.sin(i*3.7)*i*1.91,7,0,Math.PI*2);c.fill()
        }
      }
      c.fillStyle='#f5bd27';c.fillRect(191,234,65,56)
      c.fillStyle='#303564';c.font='bold 23px Arial'
      c.fillText('Kahvi',140,89);c.fillText('& välipala',127,118)
    })
    end(poster,kioskZ-.11,kioskZ+.89,hall+.442,hall+2.386,-4.913,0xe8ecf5)
  }
  function core(){
    const {x,z,depth,width}=HERTSI_LIFTS.AB
    const front=x-depth-.127,back=x+depth+.127
    const capY=hall+3.475
    solid.box(x,capY,z,2*depth+.34,.162,2*width+.29,0xb7aa9c)
    solid.box(x,hall+2.691,z,2*depth+.23,.78,2*width+.23,lacquer)
    for(const dir of [-1,1]){
      const wall=z+dir*(width+.112)
      solid.box(x,platform,wall,2*depth+.23,capY-platform,.051,lacquer)
      for(const y of [platform,hall]){
        const top=y===hall?capY:hall-.24
        for(let j=0;j<3;j++){
          const a=front+j*(back-front)/3
          side(enamel,a,a+(back-front)/3-.012,y+.097,top,wall+.029*dir,0xffffff,[.86,.94,1.42,.83])
        }
        for(const h of [.05,2.77])solid.box(x,y+h,wall,2*depth+.26,.045,.086,h<1?steel:0x261815)
      }
    }
    end(enamel,z-width-.11,z+width+.11,platform+.084,hall-.23,front,0xfffcf8)
    solid.box(front,platform,z,.05,.083,2*width+.22,steel)
    for(const [u,h,axis] of [[front,hall,-1],[back,platform,1]] as const){
      const top=h===hall?capY:hall-.24
      end(enamel,z-width-.11,z+width+.11,h+2.696,top,u,0xffffff)
      for(const d of [-1,1]){
        const edge=z+d*width
        end(enamel,edge-.124,edge+.124,h+.096,h+2.698,u,0xffffff)
        solid.box(u,h,edge,.041,.092,.249,steel)
        const v=z+d*.701
        solid.box(u,h+.026,v,.045,2.24,.099,steel)
        end(satin,v-.038,v+.038,h+.032,h+2.261,u+axis*.026,0xfffefa)
      }
      liftLanding(u,h,z,axis)
      solid.box(u,h+2.267,z,.063,.436,1.55,0x282425)
      const face=u+axis*.039
      sign([face,h+2.298,z+axis*.753],[face,h+2.298,z-axis*.753],.372,h===hall?'Hissi':'Hissi A-B')
      shadow(u+.56*axis,h,z,.66,1.33)
    }
    serviceBooth()
    kiosk(z+width+1.184)
    const pane=z-width-.167,centreX=x-.392
    side(solid,centreX-.47,centreX+.47,hall+.184,hall+2.819,pane,0x141819)
    const pulley=hall+2.265
    for(const [dz,r,color] of [[.013,.366,0x39745b],[.027,.308,0x142320],[.041,.124,0x295a4c],[.057,.045,steel]]){
      rod([centreX,pulley,pane-dz],[centreX,pulley,pane-dz-.013],r,color,20)
    }
    for(let i=0;i<8;i++){
      const angle=Math.PI*i/4,dx=Math.sin(angle),dy=Math.cos(angle)
      rod([centreX+.11*dx,pulley+.11*dy,pane-.036],[centreX+.32*dx,pulley+.32*dy,pane-.036],.024,0x39745b,6)
      rod([centreX+.292*dx,pulley+.292*dy,pane-.047],[centreX+.292*dx,pulley+.292*dy,pane-.061],.014,steel,6)
    }
    for(const dx of [-.365,-.342,-.11,.12,.342,.365])solid.box(centreX+dx,hall+.29,pane-.032,.013,1.976,.021,darkSteel)
    side(satin,centreX-.12,centreX+.328,hall+.34,hall+1.646,pane-.062,0xa7a699)
    side(glass,centreX-.47,centreX+.47,hall+.184,hall+2.819,pane-.098,0x8caaab,[.55,1.51,.74,1.3])
    for(const dy of [.151,1.153,1.787,2.799])solid.box(centreX,hall+dy,pane-.097,.958,.053,.045,lacquer)
    for(const dx of [-.478,.478])solid.box(centreX+dx,hall+.151,pane-.097,.041,2.701,.045,lacquer)
    const kit=front+.166
    solid.box(kit,hall+1.274,pane-.061,.257,.322,.149,0x24583e)
    side(solid,kit-.109,kit+.109,hall+1.298,hall+1.571,pane-.14,0xc0d570)
    side(solid,kit-.093,kit+.093,hall+1.321,hall+1.442,pane-.142,brokenWhite)
    solid.box(kit,hall+1.366,pane-.145,.073,.021,.003,0x1b6844)
    solid.box(kit,hall+1.341,pane-.145,.021,.071,.003,0x1b6844)
    const wc=-2.08
    solid.box(wc,hall,-.52,1.24,3.19,6.17,lacquer)
    for(const centre of [-2.39,-.82,.75]){
      const u=wc+.633
      solid.box(u,hall,centre,.046,2.34,1.24,darkSteel)
      end(satin,centre-.545,centre+.545,hall+.062,hall+2.282,u+.027,0xcac5be,[.42,.51,1.09,.86])
      for(const d of [-1,1])end(enamel,centre+d*.557,centre+d*.777,hall+.063,hall+2.357,u+.029,0xffffff)
      solid.box(u+.063,hall+.905,centre-.481,.053,.346,.062,black)
      solid.box(u+.093,hall+1.195,centre-.481,.009,.011,.036,0x66cb74)
      const bar=centre-.401
      for(const y of [.89,1.27])rod([u,hall+y,bar],[u+.11,hall+y,bar],.017,steel)
      rod([u+.11,hall+.89,bar],[u+.11,hall+1.27,bar],.022,steel)
      sign([u+.035,hall+1.55,centre+.26],[u+.035,hall+1.55,centre-.26],.191,'WC')
      end(enamel,centre-.766,centre+.766,hall+2.348,hall+3.172,u,0xfffffb)
    }
    wayfinding.face([-1.412,-2.39],[-1,0],hall+2.5,1.28,.302,'wc')
    for(const [u,v] of [[-5.38,-1.57],[-1.43,-3.62]]){
      for(const at of [v,3.37])post(u,hall,at,HERTSI_HALLS.AB.ceiling-.82)
      const face=v-.279
      solid.box(u,hall+.943,v-.214,.211,.316,.122,0x136b97)
      side(reader,u+.1,u-.1,hall+.956,hall+1.246,face,0xffffff)
      rod([u,hall,v-.192],[u,hall+.958,v-.192],.021,steel)
    }
    const rail=-1.237
    for(const v of [-3.19,-1.67])rod([rail,hall,v],[rail,hall+.98,v],.021,black)
    for(const h of [.46,.976])rod([rail,hall+h,-3.19],[rail,hall+h,-1.67],.023,steel)
    horizontal(mesh,-1.218,.16,hall+.006,-4.13,-2.889,0xbeb9b1,.5)
    horizontal(solid,-1.274,.171,hall+.004,-2.873,-2.814,0xe9aa34)
    const centre=z+.35
    rod([-5.27,hall+3.32,centre],[-5.27,hall+3.84,centre],.027,black)
    rod([-5.36,hall+3.104,centre],[-5.18,hall+3.104,centre],.318,black,32)
    clock(-5.372,hall+3.104,centre,-1,0)
    clock(-5.168,hall+3.104,centre,1,0)
  }
  function planter(x:number,y:number,z:number,width:number,dir:number){
    solid.box(x,y,z,width,.146,.24,black)
    for(let i=1;i<72;i++){
      const u=x+width*(i/72-.5),v=z+.074*Math.sin(i*3.47),h=.31+.23*Math.sin(i*.72)**4
      for(const d of [-1,1]){
        const tip:Point=[u+d*.104,y+h,v+dir*.129]
        solid.quad([u,y+.05,v],[u+.073,y+.214,v],tip,[u-.079,y+.25,v+.08*d],
          i%3===0?0x486434:0x5d8049,[.3,.51,1.35,.96])
        if(i%4===0)solid.box(tip[0],tip[1],tip[2],.067,.042,.062,i%8?0xb697be:brokenWhite)
      }
    }
  }
  function validator(x:number,z:number,facing:1|-1|'west'){
    const west=facing==='west'
    rod([x,hall,z],[x,hall+1.12,z],.064,steel,24)
    solid.box(x,hall+.94,z,west?.19:.28,.36,west?.28:.19,darkSteel)
    if(west)end(reader,z-.127,z+.127,hall+.951,hall+1.295,x-.101,0xffffff)
    else side(reader,x-.127*facing,x+.127*facing,hall+.951,hall+1.295,z+.101*facing,0xffffff)
    solid.box(x,hall+1.293,z,west?.179:.27,.013,west?.27:.179,0x08bf87)
    solid.box(x,hall+.027,z,.243,.059,.245,steel)
    shadow(x,hall,z,.49,.42)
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
      for(const {z} of cFlight.lanes)solid.box(x,y-.114,z,.096,.023,1.03,white)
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
      const inner=cLift.z+Math.sign(v)*cAisle
      side(solid,-109.03,x2,platform,cap+.11,inner,0xd1caba)
      solid.quad([x2,platform,inner],[x2,cap,inner],[toe,landing,inner],[toe,platform,inner],0xf4eee1,[.39,1.19,.86,.54])
    }
    solid.box(-109.78,hall+2.72,.5,2.05,.375,1.61,darkPine)
    for(const dir of [-1,1]){
      const v=cLift.z+dir*.799
      solid.box(-109.85,hall,v,.052,2.73,.064,darkPine)
      solid.box(-110.81,hall,v,.129,2.73,.089,pine)
      solid.box(-109.82,hall+2.69,v,2.07,.062,.105,pine)
    }
    for(const y of [.161,2.36])solid.box(-115.77,hall+y,.37,.09,.078,6.42,darkPine)
    for(const z of [-2.57,3.18]){
      horizontal(mesh,-112.42,-110.9,hall+.005,z-.36,z+.36,0xc3b7ab,.34)
    }
    for(const {z} of cFlight.lanes){
      const x=-111.13
      validator(-110.96,cLift.z+Math.sign(z)*.951,'west')
      horizontal(tactile,x-.31,x+.09,hall+.007,z-.52,z+.52,0xe4c888,.63)
      horizontal(solid,x+.083,x+.133,hall+.009,z-.55,z+.55,0xdba347)
    }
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
    if(ab)cuts.push(...lightWells,...flankWells)
    const doors=ab?[HERTSI_PORTALS.A,HERTSI_PORTALS.B]:[HERTSI_PORTALS.C1,HERTSI_PORTALS.C2]
    const ramps=doors.map((p,i)=>{
      const [x,y]=hertsiLocal(p.position), z=i===0?z2:z1
      const inner=z-Math.sign(z)*(ab?.82:.35)
      return {x,y,z,inner,span:[x-1.10,x+1.10,Math.min(inner,z),Math.max(inner,z)] as const}
    })
    for(const [a,b,c,d] of hertsiFloorTiles([x1,x2+(ab?0:6.1),z1,z2],[...cuts,...HERTSI_SHAFTS,...ramps.map(r=>r.span)])){
      const light=(v:number)=>.8+.28*Math.abs(v)/z2
      const strips=ab?Math.ceil((b-a)/1.3):1
      for(let i=0;i<strips;i++){
        const u=a+(b-a)*i/strips,v=a+(b-a)*(i+1)/strips
        const lum=(x:number,z:number)=>light(z)*(.72+.18*Math.cos(x*1.48)+.27*Math.cos(x*2.83)**4+
          (ab?.51*Math.exp(-((x+6.39)**2)/2)+.55*Math.exp(-(x**2)/2):.28))
        const colour=ab&&(c>=4.13||d<=-3.67)?0xb0aeaa:0xd9d3c7
        horizontal(floor,u,v,hall,c,d,colour,3.1,[lum(u,c),lum(v,c),lum(v,d),lum(u,d)])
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
    horizontal(soffit,x1,x2,ceiling,z1,z2,0x514c45,1,[1.09,.77,.56,1.03])
    for(const z of [z1,z2])solid.box((x1+x2)/2,ceiling-.216,z,x2-x1,.344,.12,darkPine)
    for(const x of [x1,x2])solid.box(x,ceiling-.216,(z1+z2)/2,.12,.344,z2-z1,darkPine)
    if(ab)horizontal(solid,x1,x2,ceiling+.119,z1,z2,0x66745c)
    if(ab){
      for(const [a,b,c,d] of lightWells){
        for(const x of [a,b])end(solid,c,d,hall-.83,hall,x,0xc0b5a9,[.46,.65,1.1,1.17])
        for(const z of [c,d])side(solid,a,b,hall-.83,hall,z,0xc0b5a9,[.46,.65,1.1,1.22])
      }
      for(const [a,b,c,d] of flankWells){
        for(const x of [a,b]){
          end(solid,c,d,hall-.62,hall,x,0x897a67,[.31,.54,.88,.71])
          screen(x,hall,(c+d)/2,'z',d-c,2.19)
        }
        const outer=c<0?c:d
        side(solid,a,b,hall-.62,hall,outer,0x857663,[.44,.52,.79,.69])
        screen((a+b)/2,hall,outer,'x',b-a,2.19)
        rod([a,hall+.987,outer+Math.sign(outer)*.071],[b,hall+.987,outer+Math.sign(outer)*.071],.031,steel,16)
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
    for(let x=x1+.19;x<x2;x+=high?.22:.32)solid.box(x,ceiling-.115,(z1+z2)/2,.049,.107,z2-z1,0x918d84)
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
      if(ab&&(x< -7||x>2)&&!inLightWell(x)){
        for(const z of [-4.32,4.36])post(x,hall,z,cross)
      }
    }
    const halfWidth=ab?1.23:1.075
    function door(q:number,z:number,label:'A'|'B'|'C'){
      const q0=q-halfWidth,q1=q+halfWidth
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
      const rim=z+dir*(reach-.22)
      solid.box(q,shadeY-.193,rim,w,.079,.159,darkPine)
      const bays=ab?12:2
      for(let i=0;i<bays;i++){
        const end=z+dir*reach,u=q-w/2+w*i/bays
        rod([u,shadeY+.11,z],[u,shadeY+.66,z],.041,pine)
        rod([u,shadeY+.65,z],[u,shadeY+.089,end],.024,darkPine)
        solid.box(u,shadeY-.174,mid,.098,.182,reach,pine)
        lamp(u+.055,u+w/bays-.055,shadeY-.201,rim,.095)
        if(ab){
          const v=z+dir*.45
          rod([u,shadeY-.28,v],[u,shadeY-.159,v],.089,0xd3cdbf)
          rod([u,shadeY-.294,v],[u,shadeY-.279,v],.084,white)
        }
      }
      for(const d of [1,3])solid.box(q,shadeY-.157,z+dir*reach*d/4,w,.133,.093,pine)
      if(!ab)planter(q,shadeY+.12,z+dir*(reach-.12),w,dir)
      const nameWidth=halfWidth*2+.81,v=z+dir*.131
      solid.box(q,hall+2.408,z,nameWidth+.076,.516,.218,black)
      sign([q-dir*nameWidth/2,hall+2.44,v],[q+dir*nameWidth/2,hall+2.44,v],.464,label)
      wayfinding.face([q,z-dir*.128],[0,dir],hall+2.44,nameWidth,.464,[label,label==='A'?'Hiihtomäentie':ab?'Bussit':'Hertta',
        label==='A'?'Skidbacksvägen':ab?'Bussar':'Hertta','↑'])
      const pole=ab?q+dir*3.66:x2-.35,front=z+dir*(ab?reach-.116:.074)
      const markerY=shadeY+(ab?.18:.705)
      solid.box(pole,shadeY-.69,front,.079,markerY-shadeY+.77,.079,steel)
      solid.box(pole,markerY,front,.67,1.046,.67,red)
      for(const axis of [[0,1],[0,-1],[1,0],[-1,0]] as const)
        wayfinding.face([pole-.34*axis[0],front-.34*axis[1]],axis,markerY+.38,.64,.64,'metro')
      if(ab){
        const y=shadeY-.723
        rod([pole,y,front-.087],[pole,y,front+.087],.324,black,32)
        for(const s of [-1,1])clock(pole,y,front+s*.099,0,s)
      }
      for(const s of [-1,1]){
        const u=q+s*.765,edge=q+s*halfWidth,leaf=(u+edge)/2
        solid.box(u,hall+.035,z,.061,2.38,.129,steel)
        for(const d of [-1,1]){
          side(satin,u-.03,u+.03,hall+.039,hall+2.341,z+d*.069,0xfffcf6)
          side(solid,u+s*.031,u+s*.043,hall+.051,hall+2.341,z+d*.042,black)
        }
        side(glass,u,edge,hall+.152,hall+2.396,z,0x8298a7)
        for(const h of [.075,2.321])solid.box(leaf,hall+h,z,halfWidth-.765,.083,.104,steel)
        for(const d of [-1,1]){
          side(satin,u,edge,hall+.114,hall+.296,z+d*.036,0xe5e7db)
          for(const h of [.95,1.289])for(let i=0;i<5;i++){
            const start=u+(edge-u)*(.12+i*.168)
            side(solid,start,start+s*.033,hall+h,hall+h+.031,z+d*.021,brokenWhite)
          }
          const x=u+s*.105
          rod([x,hall+.828,z+d*.104],[x,hall+1.317,z+d*.104],.019,steel)
          for(const h of [.828,1.317])rod([x,hall+h,z],[x,hall+h,z+d*.104],.019,steel)
        }
      }
      const inner=z-dir*1.85
      if(!ab){
        const inside=z-dir*.155
        for(const s of [-1,1]){
          const x=q+s*.52
          solid.box(x,hall+2.2,z-dir*.114,.439,.194,.071,black)
          sign([x+dir*.212,hall+2.206,inside],[x-dir*.212,hall+2.206,inside],.181,'Hätäuloskäynti')
        }
      }
      if(ab){
        horizontal(mesh,q-1.21,q+1.21,hall+.005,inner-.68,inner+.68,0xbfb8ab,.59)
        for(const d of [-1,1]){
          solid.box(q,hall+.005,inner+d*.681,2.44,.004,.021,darkSteel)
          solid.box(q+d*1.21,hall+.005,inner,.021,.004,1.37,darkSteel)
        }
      }
      for(const x of [q0+.051,q1-.051])solid.box(x,hall+.17,z,.036,2.28,.165,darkSteel)
      solid.box(q,hall+2.38,z,halfWidth*2,.056,.22,darkPine)
      solid.box(q,hall+2.354,z,halfWidth*2,.026,.153,darkSteel)
      solid.box(q,hall+2.846,z,halfWidth*2+.92,.102,.276,darkSteel)
      lamp(q-halfWidth,q+halfWidth,hall+2.349,z,.052)
      for(const x of [q0+.27,q1-.27]){
        solid.box(x,hall+2.545,z+inward*3.1,.23,.145,.045,0x368457)
        side(solid,x-.077,x+.077,hall+2.583,hall+2.602,z+inward*3.4,white,[1.15,1.15,1.15,1.15])
      }
    }
    function facade(z:number,q:number,label:'A'|'B'|'C'){
      for(const [a,b] of [[x1,q-halfWidth],[q+halfWidth,x2]]){
        side(glass,a,b,hall+(ab?.177:.65),ceiling-.192,z,0x7d9696,[.46,.63,1.11,1.22])
        for(let x=a;x<b;x+=ab?1.86:1.25){
          const u=Math.min(x+(ab?1.86:1.25),b)
          if(u-x<.25)continue
          const v=z+Math.sign(z)*.014
          side(glass,x,u,hall+1.75,hall+2.403,v,0x849eaa,[.72,1.16,1.95,1.42])
          side(glass,x,u,hall+.711,hall+.92,v,0xdde8e9,[.6,1.23,.9,.51])
        }
        side(solid,a,b,hall,hall+(ab?.184:.65),z,ab?0x536050:0x505c52,[.57,.79,1.25,1.1])
        for(const y of [.15,.63,1.14,2.43]){
          solid.box((a+b)/2,hall+y,z,b-a,.055,.119,pine)
          solid.box((a+b)/2,hall+y-.017,z,b-a,.017,.089,darkPine)
        }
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
        for(let i=-5;i<=5;i++){
          const z=i*1.22,u=x+.183*Math.sin(i*.62)
          const drop=1.146+.282*Math.cos(i*.97+x)
          if(Math.abs(z)<5.33)pendant(u,ceiling,z,drop)
          for(const d of [-1,1]){
            const branch=u+d*.53
            if(branch>-5.76&&branch<-1.02&&Math.abs(z)<3.2||Math.abs(z)>5.33&&x> -1)continue
            rod([u,ceiling-.161,z],[branch,ceiling-.161,z+.47],.021,black,4)
            pendant(branch,ceiling-.161,z+.47,drop-.08*d)
          }
        }
      }
      for(const bank of HERTSI_BANKS.slice(0,2)){
        const sign=Math.sign(bank.lower-bank.upper)
        const run=Math.abs(bank.lower-bank.upper),rise=hall-platform,top=ceiling-.129
        for(let i=0;i<10;i++){
          const u=bank.upper+sign*(i+.64)*.81
          for(const d of [-2,-1,0,1,2]){
            const z=.21+d*(.712+.057*Math.cos(i*1.45))
            const x=u+.176*Math.cos(i+d),along=Math.min(run,Math.abs(bank.lower-x)+.21)
            const below=platform+Math.max(escalatorHeight(along,run,rise),rise*along/run)
            pendant(x,top,z,top-below-2.43+.139*Math.sin(2.42*i+d),.395)
          }
        }
      }
      for(const u of [-12.66,-3.22,6.42]){
        for(const v of [-6.44,-3.88,3.88,6.44]){
          solid.box(u,ceiling-.428,v,.086,.061,2.09,0x666762)
          horizontal(solid,u-.039,u+.039,ceiling-.437,v-1.026,v+1.026,white)
        }
      }
      core()
      bench(3.12,hall,-4.18,4,1)
      bench(-10.52,hall,4.63,4,-1)
      for(const z of [-8.67,8.67])for(const x of [-3.02,3.11])bench(x,hall,z,5,z>0?1:-1)
      for(const wing of [-16.41,9.86])screen(wing,hall,0,'z',18.76,3.11)
      for(const dir of [-1,1] as const){
        const x=dir>0?.16:-7.01,z=dir*2.85
        validator(x,z,dir)
        const start=dir>0?-1.27:-7.01,end=dir>0?.29:-5.45
        horizontal(solid,start,end,hall+.004,z-.041,z+.041,0xe9aa34)
        horizontal(mesh,start+.071,end-.071,hall+.006,z+(dir>0?.085:-1.56),z+(dir>0?1.56:-.085),0xbeaba1,.53)
        const u=x-dir*.053
        rod([u,hall,z],[u,hall+.918,z],.03,steel,24)
        rod([u,hall+.918,z],[u,hall+.918,z-.655*dir],.028,steel)
        rod([u,hall+.918,z-.655*dir],[u,hall,z-.655*dir],.028,steel)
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
        const dir=Math.sign(bank.lower-bank.upper),rim=dir<0?a:b
        for(const z of [c,d]){
          screen((rim+bank.lower-dir*.57)/2,hall,z,'x',Math.abs(rim-bank.lower)+.57,1.12)
          screen(((dir<0?b:a)+bank.upper)/2,hall,z,'x',Math.abs((dir<0?b:a)-bank.upper),1.12)
          const u=bank.upper-.075*dir,v=z+Math.sign(z)*.69
          solid.box(u,hall+2.32,v,.127,.306,1.24,black)
          for(const dz of [-.396,.396])solid.box(u,hall+2.62,v+dz,.018,.52,.024,steel)
          sign([u-dir*.069,hall+2.34,v-dir*.589],[u-dir*.069,hall+2.34,v+dir*.589],.27,'Laituri')
          sign([u+dir*.069,hall+2.34,v+dir*.316],[u+dir*.069,hall+2.34,v-dir*.316],.27,'Hätäuloskäynti')
        }
        screen(rim,hall,(c+d)/2,'z',d-c,1.12)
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
      reserve(x,0,.68)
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
    rod([x,y+body,z],[x,top,z],.008,black,4)
    rod([x,y+body-.01,z],[x,y+body+.045,z],.021,black,6)
    rod([x,y,z],[x,y+body,z],.069,0x294334,high?14:8)
    rod([x,y-.158,z],[x,y,z],.067,white,high?12:8)
    side(glow,x-.211,x+.211,y-.29,y+.132,z,0xf5fcff)
    end(glow,z-.211,z+.211,y-.29,y+.132,x,0xf5fcff)
  }
  function platformSpots(x:number,y:number,z:number,crown:number){
    for(const dir of [-1,1]){
      const u=x+dir*.553,v=z+dir*.553
      solid.box(u,y,z,.044,.055,1.15,0xbfb8ab)
      solid.box(x,y,v,1.062,.055,.044,0xbfb8ab)
      solid.box(u,y+.054,z,.033,crown-y-.054,.032,black)
      for(const [a,b] of [[u,z],[x,v]]){
        rod([a,y-.284,b],[a,y+.035,b],.055,0x273b28,high?12:8)
        rod([a,y-.299,b],[a,y-.283,b],.048,white,8)
        const h=y-.295
        glow.quad([a-.23,h,b-.23],[a+.23,h,b-.23],[a+.23,h,b+.23],[a-.23,h,b+.23],0xfffcf6)
      }
    }
  }
  function platformCeiling(){
    const crown=platform+4.55
    const openings=[...HERTSI_BANKS.map(b=>b.cut),...HERTSI_SHAFTS,...lightWells,...flankWells]
    const roofBands=hertsiFloorTiles([west,east,-maxHalf-4.45,maxHalf+4.45],openings)
    for(const [a,b,c,d] of roofBands)horizontal(soffit,a,b,crown,c,d,0x83796b,2,[.62,.87,.92,.79])
    const ribs=[-10.59,-8.58,-6.49,-4.47,-2.62,-.68,1.37,3.37,5.47,7.44,9.49,10.59]
    for(const z of ribs){
      for(const [a,b] of hertsiFloorTiles([west,east,z-.078,z+.078],openings)){
        const bright=Math.abs(z)<5.6
        solid.box((a+b)/2,crown-.55,z,b-a,.55,.156,bright?0xad9b88:0x6a5e50)
        horizontal(soffit,a,b,crown-.551,z-.078,z+.078,bright?0xd4c0a5:0x857162)
      }
    }
    const bays=Math.ceil((east-west)/2.05),step=(east-west)/bays
    for(let i=0;i<bays;i++){
      const x=west+step*i
      for(const [a,b,c,d] of hertsiFloorTiles([x,x+.156,ribs[0],ribs.at(-1)!],openings)){
        solid.box((a+b)/2,crown-.548,(c+d)/2,b-a,.548,d-c,0x8d7f6d)
        horizontal(soffit,a,b,crown-.549,c,d,0xc3ac91,2,[.76,.81,.92,.79])
      }
      for(const dir of [-1,1]){
        const a=x+.16,b=x+step,z=.44+dir*3.956
        const well=[...lightWells,...flankWells].some(([lo,hi])=>x<hi&&x+step>lo)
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
        const panel=face-dir*.202
        side(solid,x,b,platform+.13,platform+1.93,panel,well?0x687a92:0x484742,[.39,.53,.88,.69])
        side(satin,x-.012,x+.012,platform+.13,platform+1.91,panel-dir*.006,0xaaaaaa)
        side(solid,x+.012,x+.033,platform+.13,platform+1.91,panel-dir*.005,0x241e1b)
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
    const centre=.39,y=platform+3.46
    for(let i=0;i<13;i++){
      const x=-86.24+5.23*i
      const a=x-1.28,b=x+1.28
      horizontal(solid,a,b,y+.123,centre-2.25,centre+2.25,0x151713)
      for(const d of [-1,1]){
        const v=centre+d*1.126
        horizontal(mesh,a,b,y,v-1.11,v+1.11,0x8d9374,.48,[.54,.64,.85,.67])
        solid.box(x,y-.009,v,2.55,.063,.021,0x768069)
        solid.box(x,y-.017,v+d*1.12,2.58,.089,.033,darkPine)
        const u=x+d*1.28
        solid.box(u,y-.023,centre,.052,.134,4.52,darkPine)
        end(solid,centre-2.25,centre+2.25,y+.052,y+.076,u+d*.028,0x9fa893)
        for(const z of [-1.54,1.54])solid.box(u,y+.11,centre+z,.02,.99,.02,black)
      }
      solid.box(x,y-.017,centre,2.58,.099,.037,0xbcbcac)
      solid.box(x,y-.012,centre,.033,.062,4.5,0x9fa18f)
      const bar=x+2.615
      for(const d of [-1,1])platformSpots(bar,y+.473,centre+d*.942,crown)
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
      const brightness=(x:number)=>.96+.38*Math.cos((x+83.625)*Math.PI*2/5.23)+
        .74*Math.exp(-((x+19)**2)/18)+.78*Math.exp(-((x-15)**2)/35)
      const gap=HERTSI_SHAFTS.find(([lo,hi])=>lo<(a+b)/2&&(a+b)/2<hi)
      const f=brightness(a),g=brightness(b)
      for(const side of gap?[-1,1]:[0]){
        const p=(x:number,i:number):Point=>{
          const z=lane(boundary(x,-1),boundary(x,1),levels[i])
          return [x,platform,gap?side<0?Math.min(z,gap[2]):Math.max(z,gap[3]):z]
        }
        for(let i=1;i<levels.length;i++){
          const l=p(a,i-1),r=p(b,i-1),u=p(b,i),v=p(a,i)
          if(l[2]!==v[2]||r[2]!==u[2])floor.quad(l,r,u,v,0xbfbcb2,[f*tint[i-1],g*tint[i-1],g*tint[i],f*tint[i]])
        }
      }
      for(const dir of [-1,1]){
        const ribbon=(batch:Batch,inner:number,outer:number,y:number,color:number,reps:number)=>{
          const at=edgeA(dir),end=edgeB(dir)
          batch.quad([a,y,at-dir*inner],[b,y,end-dir*inner],[b,y,end-dir*outer],[a,y,at-dir*outer],
            color,undefined,(b-a)/reps,1)
        }
        ribbon(floor,.98,.013,platform+.002,0xebe4d6,1)
        ribbon(tactile,.955,.572,platform+.004,0xf2c465,.62)
        ribbon(solid,1.04,.966,platform+.004,0xe5aa40,1)
        solid.quad([a,platform-1.14,edgeA(dir)],[b,platform-1.14,edgeB(dir)],
          [b,platform,edgeB(dir)],[a,platform,edgeA(dir)],0x716b63,[.51,.56,1,1])
      }
    }
    for(let i=0;i<bands;i++){
      const a=west+dx*i,b=a+dx
      // Finer authored slab edges must not multiply signs, posts or wall bays.
      const n=fitted?Math.ceil(dx/.5):1
      const cuts=HERTSI_SHAFTS.flatMap(([l,r])=>[l,r]).filter(x=>x>a&&x<b)
      const points=[...Array.from({length:n+1},(_,j)=>a+j*dx/n),...cuts].sort((a,b)=>a-b)
      for(let j=1;j<points.length;j++)floorStrip(points[j-1],points[j])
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
          reserve(x,bin,.17)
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
        const glow=(k:number)=>.935+.377*Math.cos(k*Math.PI/2)
        const f=glow(j),g=glow(j+1)
        horizontal(floor,s,t,platform+.005,l,r,0xdbceb9,2,[f,g,g,f])
        for(const v of [l,r])side(grout,s,t,platform,platform+2.079,v,0xb7c4c9,[f*.61,g*.61,g*1.31,f*1.31])
      }
      const y=platform+2.985
      for(let j=0;j<3;j++){
        const z=l+.30+j*1.71
        horizontal(mesh,x+.22,x+step-.22,y,z,z+1.68,0xc0b8b2,.26)
        solid.box(x+step/2,y-.021,z,step-.4,.088,.035,0x879697)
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
      solid.box(x,roof-.239,centre,.105,.116,3.98,steel)
      horizontal(solid,x-.036,x+.036,roof-.242,l+.9,r-.9,white)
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
    const k=cLift
    for(const dir of [-1,1]){
      const y=dir>0?platform:hall,x=k.x+dir*(k.depth+.12)
      const face=x+dir*.037
      solid.box(x,y+2.233,k.z,.069,.481,1.376,black)
      sign([face,y+2.283,k.z+dir*.651],[face,y+2.283,k.z-dir*.651],.38,dir>0?'Ulos C':'Hissi')
      for(const d of [-1,1]){
        const v=k.z+.621*d
        solid.box(x,y,v,.082,2.261,.084,steel)
        end(satin,v-.038,v+.038,y+.076,y+2.182,x+dir*.048,0xffffff)
      }
      liftLanding(x,y,k.z,dir)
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
    const head=k.x+k.depth
    const roofY=platform+2.91
    horizontal(soffit,head,a,roofY,k.z-cAisle,k.z+cAisle,0xb7aea1)
    end(solid,k.z-cAisle,k.z+cAisle,roofY,platform+3.91,a,0xb7b2aa)
    for(let i=0;i<5;i++){
      const u=head+(a-head)*i/5,v=head+(a-head)*(i+1)/5
      const light=i%2?.62:1.22
      horizontal(floor,u,v,platform+.005,k.z-cAisle,k.z+cAisle,0xdacdbb,1,[light,1.84-light,1.84-light,light])
      if(i%2===0){
        solid.box((u+v)/2,roofY-.092,k.z,.18,.091,1.48,darkSteel)
        horizontal(solid,(u+v)/2-.06,(u+v)/2+.06,roofY-.098,k.z-.657,k.z+.657,white)
      }
    }
    for(const v of [l,r])end(solid,Math.min(v,v>0?2.86:-1.82),Math.max(v,v>0?2.86:-1.82),platform,platform+3.78,a-.026,0xaea697)
    for(const sign of [-1,1]){
      const lane=k.z+sign*cAisle
      end(solid,Math.min(lane,k.z+sign*.659),Math.max(lane,k.z+sign*.659),platform,roofY,head+.031,0xc3bbae)
      side(solid,head,a,platform,roofY,lane-sign*.009,0xfff5e5,[.66,.44,1.05,.85])
      for(const h of [.059,2.864])solid.box((head+a)/2,platform+h,lane-sign*.025,a-head,.053,.041,darkSteel)
      const rail=lane-sign*.084
      rod([head+.33,platform+.94,rail],[a-.13,platform+.94,rail],.034,steel,high?24:12)
      for(let x=head+.33;x<=a-.09;x+=1.056)rod([x,platform+.94,rail],[x,platform+.86,lane],.021,darkSteel)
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
      concreteWall.quad([lower,lo,v],[upper,lo,v],[upper,hi,v],[lower,lo,v],0x98958c,[.51,.47,1.31,.51])
      solid.quad([lower,lo,v],[upper,hi,v],[upper,hi+.057,v],[lower,lo+.057,v],steel)
    }
    if(bank.id!=='C'){
      const bottom=Math.min(upper,lower),top=Math.max(upper,lower)
      const stop=upper-Math.sign(run)*.04
      end(solid,c,d,lo,hi-.012,stop,0x78746b,[.28,.39,.78,.62])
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
        const lit=bank.id==='C'&&z>0?1.28:1+.17*Math.cos(i*.79)
        horizontal(floor,Math.min(a,b),Math.max(a,b),y,z0,z1,0x938e85,.7,[1.34*lit,lit,.94*lit,1.24*lit])
        end(solid,z0,z1,y,y+h,b,0x494647,[.32*lit,.41*lit,1.11*lit,lit])
        end(solid,z0,z1,y+h-.014,y+h,b-Math.sign(run)*.002,0xb5ab94)
        const nose=a+Math.sign(run)*.036
        horizontal(solid,Math.min(nose,a),Math.max(nose,a),y+.002,z0,z1,0xc0b29d)
        for(const edge of [z0+.026,z1-.096])
          horizontal(solid,Math.min(nose,a),Math.max(nose,a),y+.004,edge,edge+.07,0xffc735)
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

  if(surface==='all'||surface==='platform'){
    lower();lowerC()
    for(const [a,b,l,r] of [...HERTSI_BANKS.map(bank=>bank.cut),...HERTSI_SHAFTS]){
      for(let x=a+.35;x<b;x+=.85)for(let z=l+.32;z<r;z+=.75)reserve(x,z,.42)
    }
  }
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
  return {group,crowdObstacles,dynamic:transport.dynamic,contact:transport.contact,update(time:number){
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
