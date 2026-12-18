import {exitBoard,hallStrip,stationName} from '../stations/wayfinding.js'
import {paint as draw} from '../stations/finishes.js'

export function siiliMaterialMaps(){
  let seed=637132
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tone=(n:number,g=0,b=g)=>'rgb('+n+','+(n+g)+','+(n+b)+')'
  const floor=draw(512,512,c=>{
    c.fillStyle='#585957';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=-1;j<5;j++){
      const n=163+Math.round(next()*10)
      const x=128*j+i%2*64,y=i*64
      c.fillStyle=tone(n,-2,-8);c.fillRect(x+.7,y+.6,126.6,62.8)
      c.fillStyle=tone(n+7,-2,-8);c.fillRect(x+.7,y+.6,126.6,.7)
    }
    for(let i=0;i<14000;i++){
      const n=88+Math.round(next()*110)
      c.fillStyle=tone(n,-3,-9);c.globalAlpha=.16
      c.fillRect(next()*512,next()*512,next()*1.8+1,1.05)
    }
  })
  const soffit=draw(512,512,c=>{
    c.fillStyle='#33271e';c.fillRect(0,0,512,512)
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const n=166+Math.round(next()*11),x=i*128+.65,y=j*128+.7
      c.fillStyle=tone(n,-40,-74);c.fillRect(x,y,126.6,126.7)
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
      const value=80+Math.round(next()*72)
      for(const s of [-512,0,512])for(const t of [-512,0,512]){
        c.fillStyle=tone(value,Math.round(next()*10-7),Math.round(next()*12-10))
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
    c.fillStyle='#777568';c.fillRect(0,0,512,512)
    for(let i=0;i<12000;i++){
      const value=65+Math.round(next()*99),x=next()*512,y=next()*512
      c.fillStyle=tone(value,-2,-7);c.globalAlpha=.51
      c.fillRect(x,y,2+next()*11,.8+next()*3.2)
    }
    for(let i=0;i<190;i++){
      const x=next()*512,y=next()*512,n=35+Math.round(next()*67)
      c.globalAlpha=.48
      c.strokeStyle=tone(n,-1,-3);c.lineWidth=.6+next()*2.9
      c.beginPath();c.moveTo(x,y);c.lineTo(x-15+next()*40,y+next()*44);c.lineTo(x-40+next()*44,y+next()*66);c.stroke()
    }
  })
  const screen=draw(384,192,c=>{
    for(const y of [0,48,96,144]){
      const shine=c.createLinearGradient(0,y,0,y+25)
      shine.addColorStop(0,'#ece8dc')
      shine.addColorStop(.24,'#919699')
      shine.addColorStop(1,'#646869')
      c.fillStyle=shine;c.fillRect(0,y,384,26)
    }
    const steel=c.createLinearGradient(0,0,85,0)
    steel.addColorStop(0,'#222325');steel.addColorStop(.31,'#64666b')
    steel.addColorStop(.67,'#999a95');steel.addColorStop(1,'#383d40')
    c.fillStyle=steel;c.fillRect(0,0,85,192)
    c.globalCompositeOperation='destination-out'
    for(const y of [48,144]){
      c.beginPath();c.arc(42,y,34,0,2*Math.PI);c.fill()
    }
  })
  const info=draw(512,768,c=>{
    c.fillStyle='#b93123';c.fillRect(0,0,512,768)
    c.fillStyle='#fff9ee';c.fillRect(12,82,488,590)
    c.font='bold 34px Arial';c.fillText('M   Siilitie',20,49)
    c.font='26px Arial';c.fillText('Igelkottsvägen',214,49)
    const stops=['Itäkeskus','Siilitie','Herttoniemi','Kulosaari','Kalasatama','Sörnäinen','Hakaniemi','Helsingin yliopisto','Rautatientori','Kamppi','Ruoholahti']
    c.fillStyle='#e44722';c.fillRect(58,118,9,500)
    for(const [i,name] of stops.entries()){
      const y=118+i*50
      c.fillStyle=i===1?'#bd201c':'#23394b'
      c.beginPath();c.arc(62,y,i===1?17:10,0,Math.PI*2);c.fill()
      c.font=i===1?'bold 36px Arial':'27px Arial';c.fillText(name,94,y+9)
      c.fillStyle='#fff';c.fillRect(58,y-4,8,8)
    }
    c.font='bold 26px Arial';c.fillText('Laituri    Plattform    Platform',23,730)
  })
  const signs=[
    null,null,
    ['B     ↕   Hissi   Hiss   Lift','#126ba3','#fff'],
    ['1    Itään  Österut   →','#182a57','#eff2ff'],
    ['2    Keskustaan  Mot centrum   ←','#182a57','#eff2ff'],
    ['Liput  Biljetter  Tickets','#f8f9fa','#18588e'],
    ['←   Itään  Österut    1','#182a57','#eff2ff'],
    ['Keskustaan  Mot centrum   →    2','#182a57','#eff2ff'],
    ['←  1 Itään · Österut      2 Keskustaan · Mot centrum  →','#182a57','#eff2ff'],
    null,null,null,
    ['↑     Ulos    Ut   Exit','#1a774b','#fff'],
    ['R-kioski','#ffde32','#1c4496'],
    ['HSL   HRT','#f5f2e7','#17619a'],
    ['WC     ♿︎','#1573a9','#fff'],
    ['↓    Pyörät   Cyklar','#1d475c','#ffda47'],
  ] as const
  const atlas=draw(1024,128*signs.length,c=>{
    for(const [i,entry] of signs.entries()){
      if(!entry){
        if(i===0)stationName(c,0,128,'Siilitie','Igelkottsvägen')
        else if(i===1)exitBoard(c,128,128,['A','Siilitie','Igelkottsvägen'],'↑')
        else hallStrip(c,i*128,128,'Siilitie','Igelkottsvägen',i===9?'A':i===10?'B':undefined)
        continue
      }
      const [text,bg,fg]=entry
      c.fillStyle=bg;c.fillRect(0,128*i,1024,128)
      c.textBaseline='middle'
      c.font='600 80px system-ui, sans-serif';c.fillStyle=fg
      c.textAlign='center';c.fillText(text,512,i*128+65,946)
    }
  })
  return {floor,soffit,gabion,rock,screen,atlas,info,signRows:signs.length}
}
