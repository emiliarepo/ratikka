import {hallStrip,signSymbol} from '../stations/wayfinding.js'
import {paint as draw} from '../stations/finishes.js'

export function siiliMaterialMaps(){
  let seed=637132
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tone=(n:number,g=0,b=g)=>'rgb('+n+','+(n+g)+','+(n+b)+')'
  const floor=draw(512,512,c=>{
    c.fillStyle='#585957';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=-1;j<5;j++){
      const n=163+Math.round(next()*13)
      const x=128*j+i%2*64,y=i*64
      c.fillStyle=tone(n,-2,-8);c.fillRect(x+.7,y+.6,126.6,62.8)
      c.fillStyle=tone(n+7,-2,-8);c.fillRect(x+.7,y+.6,126.6,.7)
    }
    for(let i=0;i<24000;i++){
      const n=88+Math.round(next()*110)
      c.fillStyle=tone(n,-3,-9);c.globalAlpha=.24
      c.fillRect(next()*512,next()*512,next()*1.8+1,1.05)
    }
  })
  const soffit=draw(512,512,c=>{
    c.fillStyle='#33271e';c.fillRect(0,0,512,512)
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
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
  })
  const gabion=draw(512,512,c=>{
    c.fillStyle='#393834';c.fillRect(0,0,512,512)
    for(let k=0;k<1400;k++){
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
  const rock=draw(512,512,c=>{
    c.fillStyle='#484345';c.fillRect(0,0,512,512)
    for(const scale of [92,38,12,4]){
      for(let j=0;j<620000/(scale*scale);j++){
        const x=next()*512,y=next()*512,v=Math.round(32+next()*138)
        const r=scale*(.48+next()),dy=r*(.45+next())
        c.fillStyle=tone(v,-4,-10);c.globalAlpha=scale>20?.81:.34
        c.beginPath();c.moveTo(x,y);c.lineTo(x+r*.51,y+dy)
        c.lineTo(x+r,y+dy*.68);c.lineTo(x+r*.53,y-r*.56);c.closePath();c.fill()
        c.strokeStyle=j%4?'#211e25':'#e4d7ba';c.lineWidth=r*.066;c.stroke()
      }
    }
  })
  const screen=draw(192,96,c=>{
    const shine=c.createLinearGradient(0,0,0,48)
    shine.addColorStop(0,'#eef4ff')
    shine.addColorStop(.24,'#c7cdd3')
    shine.addColorStop(1,'#858d92')
    c.fillStyle=shine;c.fillRect(0,0,192,48)
  })
  const web=draw(128,96,c=>{
    const steel=c.createLinearGradient(0,0,128,0)
    steel.addColorStop(0,'#161c21');steel.addColorStop(.2,'#30353a')
    steel.addColorStop(.83,'#626566');steel.addColorStop(1,'#20252a')
    c.fillStyle=steel;c.fillRect(0,0,128,96)
    c.globalCompositeOperation='destination-out'
    c.beginPath();c.arc(64,48,38,0,2*Math.PI);c.fill()
  })
  const pane=draw(128,512,c=>{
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
  const steel=draw(256,512,c=>{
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
  const info=draw(512,768,c=>{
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
  const signs=[
    ['A   Ulos   Ut   Exit','#007db9','#ffffff'],null,null,null,null,
    ['Liput  Biljetter  Tickets','#f8f9fa','#18588e'],
    ['M   Laiturille    Till plattformen   ↑','#155c85','#ffffff'],
    ['Sammutin    Brandsläckare','#be251f','#ffffff'],
    ['←  1 Itään · Österut      2 Keskustaan · Mot centrum  →','#182a57','#eff2ff'],
    null,null,null,
    ['↑  ↗','#1a774b','#fff'],
    ['R-kioski','#ffde32','#1c4496'],
    ['HSL   HRT','#f5f2e7','#17619a'],
    ['WC','#007ac9','#fff'],
    ['↓    Pyörät   Cyklar','#1d475c','#ffda47'],
    ['B   Hissi   Hiss   Lift','#007db9','#ffffff'],
    ['←   WC','#007ac9','#fff'],
    ['WC','#007ac9','#fff'],
    ['Liput   Biljetter   Tickets','#125ca3','#fff'],
    ['Valvomo   Kontrollrum','#405057','#fff'],
  ] as const
  const atlas=draw(1024,128*signs.length,c=>{
    for(const [i,entry] of signs.entries()){
      if(!entry){
        if(i===1){
          c.fillStyle='#f5f7fb';c.fillRect(0,128,1024,128)
          const line=['Kamppi','Rautatientori','Helsingin yliopisto','Hakaniemi','Sörnäinen','Kalasatama','Kulosaari','Herttoniemi','Siilitie','Itäkeskus']
          c.fillStyle='#e24428';c.fillRect(36,190,951,6)
          c.textAlign='center';c.textBaseline='middle'
          for(const [j,name] of line.entries()){
            const x=55+j*101
            c.fillStyle=j===8?'#d82d20':'#263239'
            c.font=j===8?'bold 26px Arial':'19px Arial'
            c.fillText(name,x,j%2?222:163,108)
            c.beginPath();c.arc(x,193,j===8?11:6,0,Math.PI*2);c.fill()
            c.fillStyle='white';c.fillRect(x-3,190,6,6)
          }
        }else if(i===2){
          c.fillStyle='#07699c';c.fillRect(0,256,1024,128)
          signSymbol(c,'lift',0,256,128,128);signSymbol(c,'access',130,256,128,128)
          c.fillStyle='#fff';c.font='bold 80px Arial';c.textAlign='left';c.fillText('B    Hissi   Hiss   Lift',286,323,715)
        }else if(i===3||i===4||i===11){
          const y=i*128
          hallStrip(c,y,128,'Siilitie','Igelkottsvägen')
          c.fillStyle='#f8fcff';c.fillRect(0,y+64,1024,64)
          const right=i===3,start=right?829:0
          signSymbol(c,i===11?'↑':right?'→':'←',start,y+64,63,64)
          signSymbol(c,'lift',start+65,y+64,63,64);signSymbol(c,'access',start+130,y+64,63,64)
          c.fillStyle='#22303f';c.textAlign=right?'right':'left';c.font='bold 31px Arial'
          c.fillText('Ulos A–B',right?817:210,y+81)
          c.font='25px Arial';c.fillText('Ut   Exit',right?817:210,y+111)
        }else{
          const y=i*128
          hallStrip(c,y,128,'Siilitie','Igelkottsvägen',i===9?'A':'B',{lift:i===10})
        }
        continue
      }
      const [text,bg,fg]=entry
      c.fillStyle=bg;c.fillRect(0,128*i,1024,128)
      c.textBaseline='middle';c.textAlign='center'
      c.font='600 80px system-ui, sans-serif';c.fillStyle=fg
      if(i===15||i===18||i===19){
        const y=i*128
        c.save()
        c.translate(0,y)
        c.scale(i===15?3.4:i===18?2.45:5,1)
        if(i===18)signSymbol(c,'←',0,0,124)
        if(i!==19)signSymbol(c,'access',i===15?0:120,0,124)
        c.font='bold 92px Arial'
        c.fillText('WC',i===15?207:i===18?322:102,67)
        c.restore();continue
      }
      if(i===12){
        const y=i*128
        c.fillStyle='#fff';c.fillRect(580,y+15,295,99)
        c.fillStyle='#1a774b';c.fillRect(595,y+22,221,92)
        c.save();c.translate(55,y);c.scale(4.5,1)
        c.fillStyle='#fff';c.font='bold 120px Arial';c.fillText('↑',47,57)
        c.beginPath();c.arc(138,36,9,0,Math.PI*2);c.fill()
        c.strokeStyle='#fff';c.lineWidth=7;c.beginPath();c.moveTo(117,98)
        c.lineTo(133,67);c.lineTo(150,90);c.lineTo(161,90);c.moveTo(133,67)
        c.lineTo(136,47);c.lineTo(124,48);c.lineTo(118,62);c.moveTo(136,47);c.lineTo(150,65);c.stroke()
        c.restore();continue
      }
      c.fillText(text,512,i*128+65,946)
    }
  })
  return {floor,soffit,gabion,rock,screen,web,pane,steel,atlas,info,signRows:signs.length}
}
