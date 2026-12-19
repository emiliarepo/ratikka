import {concourseSigns} from '../access/concourse-signs.js'
import {passageEscalators} from '../access/passage.js'
import {hertsiBelts,hertsiPublicLabel,hertsiTransport} from './access.js'
import {clockHands} from '../east/kurvi-bank.js'
import {signSymbol,stationName} from '../stations/wayfinding.js'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {finishes,paint} from '../stations/finishes.js'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,
  HERTSI_PORTALS,HERTSI_SHAFT,hertsiArtEdge,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from './survey.js'

const pine=0x618565,darkPine=0x375143,ply=0xe6b564,steel=0xc6c7c7,
  darkSteel=0x5c6166,concrete=0xb6aca0,tiles=0xccc6bc,red=0xd91f20,
  black=0x313435,brokenWhite=0xe6e1d6,white=0xfff9e9,blue=0x31618d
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
    c.fillStyle='#b8c2c2';c.fillRect(0,0,384,384)
    for(let i=0;i<6;i++)for(let j=0;j<9;j++){
      c.fillStyle=['#ffffff','#f8fafc','#f3f5f9'][(i*3+j*i+j)%3]
      c.fillRect(i*64+1,j*384/9+1,62.9,41.5)
      c.fillStyle='#e6eceb';c.fillRect(i*64+1,j*384/9+1,63,1.3)
    }
  },([x,y])=>[x/1.26,y/1.26])
  const concreteWall=new Batch(hertsiWorld,maps.stone,undefined,([x,y])=>[x/3.2,y/3.2])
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
  const enamel=texture(512,512,c=>{
    for(let j=0;j<512;j+=2)for(let i=0;i<512;i+=4){
      const gleam=.67+.09*Math.sin(i*.024+j*.001)+.46*Math.exp(-((j-163-23*Math.sin(i*.009))**2)/631)
        +.11*Math.cos(i*.021+j*.001)**18+.22*Math.exp(-((j-369)**2)/2500)
      c.fillStyle='rgb('+[83,52,47].map(a=>Math.round(a*gleam)).join(',')+')'
      c.fillRect(i,j,4,2)
    }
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
  const messages=[
    ['Herttoniemi   Hertonäs',red],['WC',blue],['Liput   Biljetter',blue],['Kivenlahti',blue],['Vuosaari',blue],
    ['Ulos A B',red],['Ulos C',red],
  ] as const
  const count=messages.length
  const marker=paint(1024,224*count,ctx=>{
    for(const [i,[title,base]] of messages.entries()){
      const y=i*224
      ctx.fillStyle='#'+base.toString(16).padStart(6,'0')
      ctx.fillRect(0,y,1024,224)
      if(i===0){stationName(ctx,y,224,'Herttoniemi','Hertonäs');continue}
      if(i===5||i===6){
        stationName(ctx,y,112,'Herttoniemi','Hertonäs')
        ctx.fillStyle='#f8fcff';ctx.fillRect(0,y+112,1024,112)
        signSymbol(ctx,'↑',0,y+112,104,112)
        signSymbol(ctx,'bus',107,y+112,104,112)
        signSymbol(ctx,'trunk',214,y+112,104,112)
        ctx.textAlign='left';ctx.textBaseline='middle'
        ctx.fillStyle='#192d40';ctx.font='bold 49px Arial'
        ctx.fillText(title,344,y+142);ctx.fillText('Bussit',694,y+142)
        ctx.font='44px Arial';ctx.fillText('Ut  Exit',344,y+194);ctx.fillText('Bussar',694,y+194)
        continue
      }
      if(i===3||i===4){
        const lines=i===3?['Kivenlahti / Stensvik','Tapiola / Hagalund']:['Vuosaari / Nordsjö','Mellunmäki / Mellungsbacka']
        ctx.fillStyle='#0c2962';ctx.fillRect(0,y,1024,224)
        ctx.fillStyle='#1d4693';ctx.fillRect(0,y+111,1024,110)
        ctx.fillStyle='#f3fcff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='bold 64px Arial'
        lines.forEach((s,j)=>{ctx.fillText('M'+(j+1),17,y+57+j*111);ctx.fillText(s,155,y+57+j*111,849)})
        continue
      }
      ctx.fillStyle='#fff';ctx.font='bold 134px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillText(title,512,y+115,966)
    }
  })
  const lettering=new Batch(hertsiWorld,marker)
  function sign(a:Point,b:Point,h:number,row:number){
    lettering.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,218/(count*224),1-(row+.986)/count)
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
    const lacquer=0x3f2824
    solid.box(x,hall+2.74,z,2*width+.31,.89,2*depth+.22,lacquer)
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
    shadow(kiosk,hall,1,1.59,1.27)
    shadow(x,hall,.99,1.54,1.4)
    shadow(x,hall,-3.55,2.14,1.07)
    side(satin,kiosk-.69,kiosk+.69,hall+.09,hall+2.42,1.051,0xffffff)
    solid.box(kiosk,hall+.565,1.13,.97,1.43,.152,black)
    side(machine,kiosk-.451,kiosk+.451,hall+.62,hall+1.96,1.214,0xffffff)
    solid.box(kiosk,hall+.553,1.213,.98,.061,.193,darkSteel)
    sign([kiosk-.67,hall+2.52,1.07],[kiosk+.67,hall+2.52,1.07],.26,2)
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
      sign([centre+.28,hall+1.49,face-.036],[centre-.28,hall+1.49,face-.036],.22,1)
    }
    for(const [u,v,axis] of [[x,z+depth,1],[x,z-depth,-1]] as const){
      const h=axis>0?hall:platform
      const skin=v+.122*axis
      solid.box(u,h+2.254,v+.077*axis,2*width,.436,.115,black)
      wayfinding.face([u,v+.147*axis],[0,-axis],h+2.29,1.68,.365,'lift')
      for(const d of [-1,1]){
        const a=u+d*(width-.059)
        solid.box(a,h,skin,.08,2.27,.084,steel)
        side(solid,a-.025,a+.025,h+.12,h+2.08,skin+.046*axis,0xedece3,[.6,.38,1.5,.57])
      }
      const call=u-axis*.733
      solid.box(call,h+.88,skin,.165,.343,.066,0x42434b)
      rod([call,h+1.04,skin],[call,h+1.04,skin+axis*.05],.051,0x9bdffc,12)
      side(enamel,u-width,u+width,h+2.73,h+(axis>0?3.616:4.47),skin,0xffffff)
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
      const a=x1+.30
      for(let i=0;i<6;i++)solid.box(a+i*.33,hall+.41,v+.09*Math.sign(v),.27,1.89,.12,0x405b36)
      const green=[0x476c37,0x688047,0x315a3d,0x91a152,0x68854a]
      for(let i=0;i<24;i++)for(let j=0;j<22;j++){
        const x=a-.077+i*.077,h=hall+.424+j*.082
        const k=(i*i+2*j+i*j)%green.length
        const p=v+Math.sign(v)*(.16+.017*k)
        const t=Math.sin(i*37+j*17)*.055
        solid.quad([x-.056,h+.09,p],[x+t,h-.031,p+.064*Math.sign(v)],[x+.059,h+.091,p],[x-t,h+.161,p],
          green[k],[.87,.53,1.09,1.45])
      }
    }
    horizontal(solid,x1,x2,ceiling+.12,z1,z2,0x667942)
    for(const v of [z1,z2])solid.box((x1+x2)/2,ceiling-.19,v,x2-x1,.37,.11,pine)
    for(const u of [x1,x2])solid.box(u,ceiling-.19,(z1+z2)/2,.12,.37,z2-z1,pine)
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
      const light=(v:number)=>.81+.56*Math.abs(v)/z2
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
    horizontal(solid,x1,x2,ceiling,z1,z2,0x746e64,1,[1.32,.81,.72,1.14])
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
      solid.box((x1+x2)/2,ceiling-.83,z,x2-x1,.094,.109,pine)
      for(let x=x1+.48;x+1.86<x2;x+=1.88){
        rod([x,ceiling-.79,z],[x+.94,ceiling-.13,z],.028,pine,4)
        rod([x+.94,ceiling-.13,z],[x+1.86,ceiling-.79,z],.028,pine,4)
      }
    }
    for(let x=x1+.72;x<x2;x+=ab?4.37:2.81){
      const cross=ceiling-.79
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
      const shadeY=ceiling-(ab?.32:.044)
      const w=ab?21.48:4.19,reach=ab?3.15:1.75,mid=z+dir*reach/2
      solid.box(q,shadeY,mid,w,.12,reach,0x6a795f)
      for(const edge of [z,z+dir*reach])solid.box(q,shadeY-.098,edge,w,.217,.092,pine)
      for(let u=q-w/2;u<=q+w/2;u+=.34)solid.box(u,shadeY-.033,mid,.097,.045,reach,steel)
      for(let u=q-w/2;u<q+w/2-.16;u+=w/(ab?6:2)){
        const end=z+dir*reach
        rod([u,shadeY+.11,z],[u,shadeY+.74,z],.041,pine)
        rod([u,shadeY+.73,z],[u,shadeY+.089,end],.024,darkPine)
        solid.box(u,shadeY-.146,mid,.087,.146,reach,pine)
        lamp(u+.022,u+w/(ab?6:2)-.08,shadeY-.081,mid,.122)
      }
      const nameWidth=halfWidth*2+.81
      solid.box(q,hall+2.408,z,nameWidth+.076,.516,.218,black)
      wayfinding.face([q,z+dir*.121],[0,-dir],hall+2.44,nameWidth,.464,{letter:label,fascia:true})
      wayfinding.face([q,z-dir*.128],[0,dir],hall+2.44,nameWidth,.464,{letter:label,fascia:true})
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
        side(glass,a,b,hall+.65,ceiling-.254,z,0x93b3b0,[.61,.74,.98,1.12])
        side(solid,a,b,hall,hall+.65,z,ab?0x536050:0x505c52,[.57,.79,1.25,1.1])
        for(const y of [.15,.63,2.43])solid.box((a+b)/2,hall+y,z,b-a,.055,.119,pine)
        if(ab)for(const [lo,hi] of lightWells){
          if(a>=hi||b<=lo)continue
          const v=z+Math.sign(z)*.064
          guard.quad([lo,hall+.162,v],[hi,hall+.162,v],[hi,hall+2.43,v],[lo,hall+2.43,v],0xffffff,undefined,(hi-lo)/.44,4)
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
      for(const x of [-10.3,-5.95,-.47,5.56]){
        for(let i=-6;i<=6;i++){
          const z=i*1.22
          const branch=x+(Math.abs(i)%3)*.153
          const drop=.99+.22*Math.cos(i*.97+x)
          const light=(a:number,b:number,length:number)=>{
            const y=ceiling-length
            rod([a,y+.346,b],[a,ceiling-.02,b],.009,black,5)
            rod([a,y,b],[a,y+.346,b],.057,pine)
            rod([a,y-.145,b],[a,y,b],.055,white,high?12:8)
            const f=.28
            side(glow,a-f,a+f,y-f-.08,y+f-.08,b,0xffffcc)
            end(glow,b-f,b+f,y-f-.08,y+f-.08,a,0xffffcc)
            rod([a,y-.16,b],[a,y-.145,b],.057,white)
          }
          light(branch,z,drop)
          for(const d of [-1,1])light(branch+d*.54,z+.47,drop+.08*d)
        }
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
        horizontal(mesh,start+.071,end-.071,hall+.006,z+.085,z+1.56,0xbeaba1,.53)
        const display=x+dir*1.56
        solid.box(display,hall+2.25,z,1.23,.697,.108,black)
        for(const k of [-1,1])solid.box(display+k*.43,hall+2.9,z,.04,.88,.04,steel)
        for(const k of [-1,1])for(const j of [0,1]){
          const y=hall+2.286+j*.315,v=z+.061*k
          sign([display-.587*k,y,v],[display+.587*k,y,v],.311,j+3)
        }
      }
      for(const [x,z] of [[-8.8,-7.7],[8.93,6.45]]){
        const d=Math.sign(x),u=x-d*.28
        solid.box(x,hall,z,.54,1.99,1.08,steel)
        end(solid,z-.47,z+.47,hall+.29,hall+1.86,u,0x263344)
        end(machine,z-.449*d,z+.449*d,hall+.397,hall+1.747,u-d*.015,0xffffff)
        solid.box(u,hall+.345,z,.19,.065,.93,black)
      }
      for(const bank of HERTSI_BANKS.filter(b=>b.id!=='C')){
        const [a,b,c,d]=bank.cut
        for(const z of [c,d])screen((a+b)/2,hall,z,'x',b-a,1.12)
        screen(bank.lower<bank.upper?a:b,hall,(c+d)/2,'z',d-c,1.12)
      }
      wayfinding.hanging([-5.96,0],[1,0],hall,3.72,'platform',['A B','Bussit','Bussar','↑'],3.12)
      wayfinding.hanging([-.31,.13],[-1,0],hall,3.59,'platform',['A B','Bussit','Bussar','↑'],3.12)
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
    for(const dir of [-1,1])for(let i=0;i<46;i++){
      const x=-110.3+2.78*i,z=dir*10.444
      if(i%11>3&&i%11!==8)continue
      solid.box(x,platform+.16,z,2.67,1.71,.085,steel)
      solid.box(x,platform+.22,z-dir*.046,2.57,1.59,.031,0x282729)
      const row=(i+2*Math.floor(i/11)+(dir>0?1:0))%4
      const v=z-dir*.067
      art.quad([x+dir*1.25,platform+.27,v],[x-dir*1.25,platform+.27,v],
        [x-dir*1.25,platform+1.77,v],[x+dir*1.25,platform+1.77,v],0xffffff,[.86,.89,1.17,1.07],1,.248,.001+row*.25)
    }
    for(const dir of [-1,1])for(let i=0;i<3;i++){
      const x=-100.4+i*1.46,v=dir*2.785
      side(solid,x,x+1.01,platform+.43,platform+1.83,dir*2.802,steel)
      art.quad([x+.50+dir*.479,platform+.48,v],[x+.50-dir*.479,platform+.48,v],
        [x+.50-dir*.479,platform+1.79,v],[x+.50+dir*.479,platform+1.79,v],
        0xffffff,[.86,.89,1.17,1.07],1,.248,.001+.25*(i+(dir>0?1:0)))
    }
    resources.push(art.finish(group))
  }
  function platformFurniture(){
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
    for(const [x,z] of [[-18.2,.22],[11.3,.28],[-90,.35]]){
      const dir=x>0?-1:1,w=3.63,y=platform+2.23
      const well=inLightWell(x)
      solid.box(x,y,z,.135,.676,w,black)
      for(const d of [-1,1]){
        solid.box(x,y+.67,z+d*1.36,.063,well?HERTSI_HALLS.AB.ceiling-y-.76:1.65,.066,darkSteel)
        const v=x+d*.073
        sign([v,y+.028,z+d*1.78],[v,y+.028,z-d*1.78],.621,d===-dir?5:6)
      }
    }
  }
  function platformCeiling(){
    const crown=platform+4.55
    const openings=[...HERTSI_BANKS.map(b=>b.cut),HERTSI_SHAFT,...lightWells]
    const roofBands=hertsiFloorTiles([west,east,-maxHalf-4.45,maxHalf+4.45],openings)
    for(const [a,b,c,d] of roofBands)horizontal(solid,a,b,crown,c,d,0x504743,2,[.57,.79,.78,.64])
    const ribs=[-10.59,-8.58,-6.49,-4.47,-2.62,-.68,1.37,3.37,5.47,7.44,9.49,10.59]
    for(const z of ribs){
      for(const [a,b] of hertsiFloorTiles([west,east,z-.078,z+.078],openings)){
        solid.box((a+b)/2,crown-.55,z,b-a,.55,.156,0x938579)
      }
    }
    const bays=Math.ceil((east-west)/2.05),step=(east-west)/bays
    for(let i=0;i<bays;i++){
      const x=west+step*i
      for(const [a,b,c,d] of hertsiFloorTiles([x,x+.156,ribs[0],ribs.at(-1)!],openings)){
        solid.box((a+b)/2,crown-.548,(c+d)/2,b-a,.548,d-c,0x8c8078)
      }
      for(const dir of [-1,1]){
        const a=x+.16,b=x+step,z=.44+dir*3.956
        const well=lightWells.some(([lo,hi])=>x<hi&&x+step>lo)
        const bright=well?1.78:1
        const up=crown-.452
        for(const k of [-1,1]){
          const v=z+k*.955
          if(!well)side(solid,a,b,up,crown-.012,v,0xffe6c6,[.92,.74,1.42,1.6])
          if(!well)horizontal(solid,a,b,crown-.01,v,z,0xffe4be,1,[.71,.61,1.31,1.21])
          solid.box((a+b)/2,up+.145,z+k*.179,b-a,.114,.048,steel)
        }
        if(!well)for(const u of [a+.006,b-.006])
          end(solid,z-.934,z+.934,up,crown-.019,u,0xffe6cb,[.71,.66,1.37,1.19])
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
          0xbfb5ac,[.22,.31,tint*.8,tint])
        side(solid,x,b,platform+2.2,platform+2.52,face-dir*.031,red,[tint,1,1.12,.97])
        side(solid,x,b,platform+2.026,platform+2.2,face-dir*.034,brokenWhite)
        side(solid,x,b,platform+1.95,platform+2.026,face-dir*.035,black)
        solid.box(x,platform-.72,face-dir*.02,.014,4.24,.037,darkSteel)
        if(i%6===2){
          const m=(x+b)/2
          sign([m+dir*1.64,platform+2.208,face-dir*.048],[m-dir*1.64,platform+2.208,face-dir*.048],.304,0)
        }
      }
    }
    const centre=.39,y=platform+3.46
    for(let i=0;i<15;i++){
      const x=-91.47+5.23*i
      if(x+5.23>lightWells[0][0])break
      for(let j=0;j<2;j++){
        const a=x+.131+j*2.615,b=a+2.36
        for(let k=0;k<4;k++){
          const v=centre-2.465+k*1.234
          horizontal(mesh,a,b,y,v,v+1.21,0x78b5c5,.93,[.64,.77,1.18,1.37])
          solid.box((a+b)/2,y-.023,v-.011,b-a,.119,.024,0x759ca5)
        }
        for(const u of [a,b]){
          solid.box(u,y-.033,centre,.049,.156,4.947,0x779fa7)
          end(solid,centre-2.464,centre+2.464,y+.066,y+.107,u+.029,0xa4ced0)
          for(const d of [-1,1])solid.box(u,y+.12,centre+d*1.53,.036,.94,.036,black)
        }
      }
      const u=x+2.6
      solid.box(u,y-.171,centre,.15,.25,5.21,0x576a6c)
      horizontal(solid,u-.067,u+.067,y-.18,centre-2.55,centre+2.55,0xfffcde,1,[1.45,1.71,1.56,1.69])
    }
  }
  function lower(){
    posters()
    platformFurniture()
    const bands=high?100:64, dx=(east-west)/bands
    const boundary=fitted??hertsiArtEdge
    function floorStrip(a:number,b:number){
      const edgeA=(side:number)=>boundary(a,side),edgeB=(side:number)=>boundary(b,side)
      const levels=[0,.092,.23,.49,.79,.92,1]
      const tint=[1.54,1.28,.73,1.03,.69,1.25,1.54]
      const lane=(u:number,v:number,t:number)=>u+(v-u)*t
      const brightness=(x:number)=>.94+.22*Math.cos((x-2.61)*Math.PI*2/5.23)+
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
        ribbon(tactile,.915,.532,platform+.004,0xf6f5ee,.62)
        ribbon(solid,1.04,.966,platform+.004,0xf2bd41,1)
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
    for(let i=0;i<21;i++){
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
    for(const x of [-87,-66.55,-47,-25.1,14.4])for(const dir of [-1,1] as const)bench(x,platform,.35+dir*.44,4,dir===1?-1:1)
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
    const [a,b]=[-102.01,-93.45],hw=2.86,roof=platform+2.87
    horizontal(floor,a,b,platform+.005,-hw,hw,tiles,2)
    horizontal(solid,a,b,roof,-hw,hw,0x726f68)
    for(const dir of [-1,1]){
      const head=-110.12
      side(solid,head,a,platform,platform+3.89,dir*hw,0x8e8b81,[.54,.64,.92,.88])
      side(grout,head,a,platform+.26,platform+2.06,dir*(hw-.05),0xacdef1,[.66,.72,.92,.89])
      for(let x=head+.38;x<a;x+=1.36)solid.box(x,platform+.24,dir*(hw-.055),.013,1.8,.019,0x60717a)
      side(grout,a,b,platform,platform+2.079,dir*hw,0xb6e0f6,[.68,.74,1.25,1.16])
      side(solid,a,b,platform+2.46,roof+.01,dir*hw,0x736d63)
      side(solid,a,b,platform+2.079,platform+2.208,dir*hw,brokenWhite)
      side(solid,a,b,platform+2.208,platform+2.46,dir*hw,red)
      sign([-95.5+dir*1.64,platform+2.224,dir*(hw-.028)],[-95.5-dir*1.64,platform+2.224,dir*(hw-.028)],.21,0)
    }
    for(let x=a+.1;x+1.72<b;x+=2.09){
      horizontal(mesh,x,x+1.91,roof-.093,-2.64,2.64,0x80bacc,.84)
      for(const u of [x,x+1.91])solid.box(u,roof-.102,0,.043,.096,5.36,0x6a949f)
      for(const z of [-2.49,2.49]){
        solid.box(x+.945,roof-.119,z,1.94,.09,.121,darkSteel)
        lamp(x,x+1.85,roof-.137,z,.093)
      }
    }
    const k=HERTSI_LIFTS.C
    for(const dir of [-1,1]){
      const y=dir>0?platform:hall,x=k.x+dir*(k.depth+.12)
      wayfinding.face([x,k.z],[-dir,0],y+2.30,1.33,.291,'lift')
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
    wayfinding.hanging([-100.42,.47],[-1,0],platform,2.99,['C','Hertta','Hertta','↑'],'platform',2.76)
    const head=k.x+k.depth-.023
    horizontal(solid,head,a,platform+2.91,-.20,1.13,darkSteel)
    for(const sign of [-1,1]){
      const lane=k.z+sign*.71
      side(grout,-109.09,a,platform,platform+2.92,lane,0xb2d9ec,[.47,.65,1.12,.99])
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
        horizontal(solid,Math.min(a,b),Math.max(a,b),y,z0,z1,bank.id==='C'?0x4c4945:0x88847b,.7,[1.15,.88,.86,1.0])
        end(solid,z0,z1,y,y+h,b,bank.id==='C'?0x615f5d:concrete,[.52,.62,.97,.87])
        const nose=a+Math.sign(run)*.027
        horizontal(solid,Math.min(nose,a),Math.max(nose,a),y+.002,z0,z1,bank.id==='C'?0x928e84:0xd3cfc4)
      }
      for(const zz of [z0-.07,z1+.07]){
        const section=bank.id==='C'?grout:satin
        section.quad([lower,lo,zz],[upper,hi,zz],[upper,hi+.73,zz],[lower,lo+.73,zz],
          bank.id==='C'?0xbadcf1:0xe9e9e9,[.68,.74,1.04,.94])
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
  for(const batch of [solid,metal,concreteWall,lettering,...textures])resources.push(batch.finish(group,batch===guard?.94:1))
  if(surface==='all'||surface==='C'){
    resources.push(cPlinth.finish(group))
    group.children.at(-1)!.name='Herttoniemi C interior glazing plinth'
  }
  resources.push(glow.finish(group,.35),()=>glowMap.dispose(),shadows.finish(group,.84),()=>shadeMap.dispose(),glass.finish(group))
  const glazing=group.children[group.children.length-1] as Mesh
  const g=glazing.material as MeshBasicMaterial
  g.transparent=true;g.opacity=.16;g.depthWrite=false;glazing.renderOrder=3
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
