import {exitBoard,fitText,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,paint,signPanels} from '../../parts/platforms/finishes.js'

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

export function siiliMaterialMaps(){
  const tone=(n:number,g=0,b=g)=>'rgb('+n+','+(n+g)+','+(n+b)+')'
  // Each texture keeps the exact starting LCG state from the original shared stream so its pixels are bit-identical.
  const floor=batchArtwork(512,512,function*(c){
    const next=rng(637132)
    c.fillStyle='#585957';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=-1;j<5;j++){
      const n=163+Math.round(next()*13)
      const x=128*j+i%2*64,y=i*64
      c.fillStyle=tone(n,-2,-8);c.fillRect(x+.7,y+.6,126.6,62.8)
      c.fillStyle=tone(n+7,-2,-8);c.fillRect(x+.7,y+.6,126.6,.7)
    }
    for(let i=0;i<24000;i++){
      if(i%2000===1999)yield
      const n=88+Math.round(next()*110)
      c.fillStyle=tone(n,-3,-9);c.globalAlpha=.24
      c.fillRect(next()*512,next()*512,next()*1.8+1,1.05)
    }
  })
  const soffit=batchArtwork(512,512,function*(c){
    const next=rng(3841490364)
    c.fillStyle='#33271e';c.fillRect(0,0,512,512)
    for(let i=0;i<4;i++){
      for(let j=0;j<4;j++){
        const n=174+Math.round(next()*8),x=i*128+.65,y=j*128+.7
        c.fillStyle=tone(n,-43,-78);c.fillRect(x,y,127.1,127.1)
        for(let k=0;k<110;k++){
          c.fillStyle=tone(n+Math.round(next()*22-10),-40,-74);c.globalAlpha=.15
          c.fillRect(x+next()*50,y+next()*125,30+next()*44,.4+next()*.42)
        }
        c.globalAlpha=1
        c.fillStyle='#59452d'
        for(const u of [3,124])for(let t=4;t<128;t+=20)c.fillRect(x+u,y+t,.9,.9)
      }
      yield
    }
  })
  const gabion=batchArtwork(512,512,function*(c){
    const next=rng(4110152428)
    c.fillStyle='#393834';c.fillRect(0,0,512,512)
    for(let k=0;k<1400;k++){
      if(k%100===99)yield
      const x=next()*512,y=next()*512,r=3+next()*11
      const value=78+Math.round(next()*56)
      for(const s of [-512,0,512])for(const t of [-512,0,512]){
        c.fillStyle=tone(value,Math.round(next()*12-10),Math.round(next()*19-14))
        c.beginPath()
        for(let i=0;i<5;i++){
          const a=i/5*Math.PI*2+k*.31,px=x+s+Math.cos(a)*r,py=y+t+Math.sin(a)*r*.77
          if(i)c.lineTo(px,py)
          else c.moveTo(px,py)
        }
        c.closePath();c.fill()
        c.strokeStyle='#00000048';c.stroke()
      }
    }
    for(let i=0;i<16;i++){
      c.fillStyle='#232225';c.fillRect(i*32,0,2.1,512);c.fillRect(0,i*32,512,2.1)
      c.fillStyle='#a5a198';c.fillRect(i*32,0,.7,512);c.fillRect(0,i*32,512,.7)
    }
  })
  const rock=batchArtwork(512,512,function*(c){
    const next=rng(3117559676)
    c.fillStyle='#484345';c.fillRect(0,0,512,512)
    for(const scale of [92,38,12,4]){
      for(let j=0;j<620000/(scale*scale);j++){
        if(j%500===499)yield
        const x=next()*512,y=next()*512,v=Math.round(32+next()*138)
        const r=scale*(.48+next()),dy=r*(.45+next())
        c.fillStyle=tone(v,-4,-10);c.globalAlpha=scale>20?.81:.34
        c.beginPath();c.moveTo(x,y);c.lineTo(x+r*.51,y+dy)
        c.lineTo(x+r,y+dy*.68);c.lineTo(x+r*.53,y-r*.56);c.closePath();c.fill()
        c.strokeStyle=j%4?'#211e25':'#e4d7ba';c.lineWidth=r*.066;c.stroke()
      }
    }
  })
  const screen=paint(192,96,c=>{
    const shine=c.createLinearGradient(0,0,0,48)
    shine.addColorStop(0,'#eef4ff')
    shine.addColorStop(.24,'#c7cdd3')
    shine.addColorStop(1,'#858d92')
    c.fillStyle=shine;c.fillRect(0,0,192,48)
  })
  const web=paint(128,96,c=>{
    const steel=c.createLinearGradient(0,0,128,0)
    steel.addColorStop(0,'#161c21');steel.addColorStop(.2,'#30353a')
    steel.addColorStop(.83,'#626566');steel.addColorStop(1,'#20252a')
    c.fillStyle=steel;c.fillRect(0,0,128,96)
    c.globalCompositeOperation='destination-out'
    c.beginPath();c.arc(64,48,38,0,2*Math.PI);c.fill()
  })
  const pane=paint(128,512,c=>{
    const finish=c.createLinearGradient(0,0,0,512)
    for(const [at,tone] of [[0,'#1c222bab'],[.2,'#43362e9a'],[.28,'#422a1e98'],[.34,'#d7eaff44'],
      [.56,'#acb8ca18'],[.58,'#c5ecff4a'],[.61,'#8e9da945'],[.98,'#4346537e']] as const)
      finish.addColorStop(at,tone)
    c.fillStyle=finish;c.fillRect(0,0,128,512)
    c.fillStyle='#f6fdff50';c.fillRect(1,0,1.8,512)
    c.fillStyle='#00000054';c.fillRect(124,0,4,512)
    c.fillStyle='#e3f3ff26'
    for(const x of [6,109,119])c.fillRect(x,0,x===109?8:2,512)
  })
  const steel=paint(256,512,c=>{
    const next=rng(1598341220)
    const sheen=c.createLinearGradient(0,0,45,512)
    for(const [at,color] of [[0,'#939998'],[.11,'#e1e2d9'],[.32,'#b2babb'],[.51,'#80898b'],
      [.61,'#979690'],[.82,'#a8a59a'],[1,'#686d6e']] as const)sheen.addColorStop(at,color)
    c.fillStyle=sheen;c.fillRect(0,0,256,512)
    for(let i=0;i<512;i++){
      c.globalAlpha=next()*.091
      c.fillStyle=i%2?'#ffffff':'#252423'
      c.fillRect(0,i,256,1)
    }
  })
  const info=paint(512,768,c=>{
    c.fillStyle='#b93123';c.fillRect(0,0,512,768)
    c.fillStyle='#fff9ee';c.fillRect(12,82,488,590)
    c.font='bold 34px Arial';c.fillText('M   Siilitie',20,49)
    c.font='26px Arial';c.fillText('Igelkottsvägen',214,49)
    const navy='#17334b',blue='#0877b8'
    function row(name:string,x:number,y:number,size:number,width:number,colour=navy){
      c.font='bold '+size+'px Arial';c.fillStyle=colour;c.fillText(name,x,y,width)
    }
    const stops=['Itäkeskus','Siilitie','Herttoniemi','Kulosaari','Kalasatama','Sörnäinen','Hakaniemi','Helsingin yliopisto','Rautatientori','Kamppi','Ruoholahti']
    c.fillStyle='#e44722';c.fillRect(50,119,8,388)
    for(const [i,name] of stops.entries()){
      const y=119+i*38.8
      c.fillStyle=i===1?'#bd201c':navy
      c.beginPath();c.arc(54,y,i===1?13:7,0,Math.PI*2);c.fill()
      row(name,78,y+7,i===1?26:19,185,i===1?'#bd201c':navy)
      c.fillStyle='#fff';c.fillRect(51,y-3,6,6)
    }
    c.fillStyle='#e2f1f2';c.fillRect(271,96,212,427)
    for(const [i,letter,title,sv] of [[0,'A','Siilitie','Igelkottsvägen'],[1,'B','Hissi','Hiss / Lift']] as const){
      const y=111+i*208
      c.fillStyle=blue;c.fillRect(281,y,55,55)
      row(letter,292,y+42,42,37,'white')
      row(title,346,y+24,22,121)
      row(sv,346,y+49,16,130)
      signSymbol(c,i?'lift':'escalator',284,y+69,58)
      signSymbol(c,i?'access':'bus',348,y+69,58)
      row(i?'Pyörät':'79  ·  79B',284,y+160,24,189,blue)
      row(i?'Cyklar':'Laiturit 2 / 3',284,y+185,17,188)
    }
    for(const [i,text] of ['1    Itään   /   Österut','2    Keskustaan   /   Mot centrum'].entries()){
      const y=537+i*58
      c.fillStyle=navy;c.fillRect(31,y,450,52)
      row(text,52,y+35,24,418,'white')
    }
    row('Laituri    Plattform    Platform',23,730,26,450,'white')
  })
  return {floor,soffit,gabion,rock,screen,web,pane,steel,info}
}

const labels={
  exitA:['A   Ulos   Ut   Exit','#007db9','#ffffff'],
  tickets:['Liput  Biljetter  Tickets','#f8f9fa','#18588e'],
  platform:['M   Laiturille    Till plattformen   ↑','#155c85','#ffffff'],
  extinguisher:['Sammutin    Brandsläckare','#be251f','#ffffff'],
  directions:['←  1 Itään · Österut      2 Keskustaan · Mot centrum  →','#182a57','#eff2ff'],
  kiosk:['R-kioski','#ffde32','#1c4496'],
  hsl:['HSL   HRT','#f5f2e7','#17619a'],
  bicycles:['↓    Pyörät   Cyklar','#1d475c','#ffda47'],
  liftB:['B   Hissi   Hiss   Lift','#007db9','#ffffff'],
  ticketSide:['Liput   Biljetter   Tickets','#125ca3','#fff'],
  office:['Valvomo   Kontrollrum','#405057','#fff'],
} as const
type Plate=keyof typeof labels|'A'|'B'|'left'|'right'|'ahead'|'lift'|'escape'|'accessible'|'wcLeft'|'wc'|'route'

export function siiliSigns(){
  return signPanels<Plate>((c,plate,h)=>{
    if(plate==='A'||plate==='B')return hallStrip(c,0,h,'Siilitie','Igelkottsvägen',plate,{lift:plate==='B'})
    if(plate==='left'||plate==='right'||plate==='ahead'){
      stationName(c,0,h/2,'Siilitie','Igelkottsvägen')
      return exitBoard(c,h/2,h/2,['A–B','',''],plate==='ahead'?'↑':plate==='left'?'←':'→',0,1024,h/2,true)
    }
    c.textAlign='center'
    c.textBaseline='middle'
    if(plate==='route'){
      c.fillStyle='#f5f7fb';c.fillRect(0,0,1024,h)
      const line=['Kamppi','Rautatientori','Helsingin yliopisto','Hakaniemi','Sörnäinen','Kalasatama','Kulosaari','Herttoniemi','Siilitie','Itäkeskus']
      c.fillStyle='#e24428';c.fillRect(36,h/2-3,951,6)
      for(const [j,name] of line.entries()){
        const x=55+j*101
        c.fillStyle=j===8?'#d82d20':'#263239'
        c.font=j===8?'bold 26px Arial':'19px Arial'
        fitText(c,name,x,h*(j%2?.74:.26),Math.min(190,2*Math.min(x,1024-x)-8))
        c.beginPath();c.arc(x,h/2,j===8?11:6,0,Math.PI*2);c.fill()
        c.fillStyle='white';c.fillRect(x-3,h/2-3,6,6)
      }
      return
    }
    if(plate==='escape'){
      c.fillStyle='#009c59';c.fillRect(0,0,1024,h)
      signSymbol(c,'escapeUp',512-h,0,h)
      signSymbol(c,'escape',512,0,h)
      return
    }
    if(plate==='lift'||plate==='accessible'||plate==='wcLeft'||plate==='wc'){
      const lift=plate==='lift'
      c.fillStyle=lift?'#07699c':'#007ac9';c.fillRect(0,0,1024,h)
      if(lift||plate==='wcLeft')signSymbol(c,lift?'lift':'←',0,0,h)
      const start=plate==='wc'?0:plate==='accessible'?h:2*h
      if(start)signSymbol(c,'access',start-h,0,h)
      c.fillStyle='#fff'
      c.font='bold '+h*(lift?.62:.72)+'px Arial'
      fitText(c,lift?'B    Hissi   Hiss   Lift':'WC',512+start/2,h*.52,1000-start)
      return
    }
    const [text,bg,fg]=labels[plate]
    c.fillStyle=bg;c.fillRect(0,0,1024,h)
    c.font='600 '+h*.625+'px system-ui, sans-serif';c.fillStyle=fg
    fitText(c,text,512,h*.51,946)
  })
}
