import {exitBoard,stationName} from '../stations/wayfinding.js'
import {CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'

function draw(w:number,h:number,bake:(c:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  bake(c.getContext('2d')!)
  const map=new CanvasTexture(c)
  map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  return map
}
export function siiliMaterialMaps(){
  let seed=637132
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tone=(n:number,g=0,b=g)=>'rgb('+n+','+(n+g)+','+(n+b)+')'
  const floor=draw(512,512,c=>{
    c.fillStyle='#777773';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=-1;j<5;j++){
      const n=155+Math.round(next()*12)
      const x=128*j+i%2*64,y=i*64
      c.fillStyle=tone(n,-2,-8);c.fillRect(x+1.6,y+1.3,124.6,61.4)
      c.fillStyle=tone(n+7,-2,-8);c.fillRect(x+1.6,y+1.3,124.6,.7)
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
    }
  })
  const gabion=draw(512,512,c=>{
    c.fillStyle='#393834';c.fillRect(0,0,512,512)
    for(let k=0;k<1400;k++){
      const x=next()*512,y=next()*512,r=3+next()*11
      const value=50+Math.round(next()*61)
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
      c.fillStyle=tone(value,-2,-7);c.globalAlpha=.27
      c.fillRect(x,y,2+next()*11,.8+next()*3.2)
    }
    for(let i=0;i<190;i++){
      const x=next()*512,y=next()*512,n=35+Math.round(next()*67)
      c.globalAlpha=.21
      c.strokeStyle=tone(n,-1,-3);c.lineWidth=.6+next()*2.9
      c.beginPath();c.moveTo(x,y);c.lineTo(x-15+next()*40,y+next()*44);c.lineTo(x-40+next()*44,y+next()*66);c.stroke()
    }
  })
  const screen=draw(192,192,c=>{
    const grad=c.createLinearGradient(0,0,192,0)
    grad.addColorStop(0,'#283941');grad.addColorStop(.14,'#5d6e71');grad.addColorStop(.72,'#394d51');grad.addColorStop(1,'#9b9f8c')
    c.fillStyle=grad;c.fillRect(6,0,41,192)
    c.globalCompositeOperation='destination-out'
    c.beginPath();c.ellipse(26.5,96,15,67,0,0,2*Math.PI);c.fill()
    c.globalCompositeOperation='source-over'
    for(const y of [10,70,130]){
      const shine=c.createLinearGradient(0,y,0,y+23)
      shine.addColorStop(0,'#728287b8');shine.addColorStop(.4,'#a4aaa7ba');shine.addColorStop(1,'#657370c9')
      c.fillStyle=shine;c.fillRect(48,y,144,21)
    }
  })
  const signs=[
    null,null,
    ['B        Hissi   Hiss','#24669a','#fff'],
    ['1    Itään  Österut   →','#182a57','#eff2ff'],
    ['2    Keskustaan  Mot centrum   ←','#182a57','#eff2ff'],
    ['Liput  Biljetter','#1d77aa','#fff'],
    ['←   Itään  Österut    1','#182a57','#eff2ff'],
    ['Keskustaan  Mot centrum   →    2','#182a57','#eff2ff'],
    ['←  1 Itään · Österut      2 Keskustaan · Mot centrum  →','#182a57','#eff2ff'],
  ] as const
  const atlas=draw(1024,128*signs.length,c=>{
    for(const [i,entry] of signs.entries()){
      if(!entry){
        if(i===0)stationName(c,0,128,'Siilitie','Igelkottsvägen')
        else exitBoard(c,128,128,['A','Siilitie','Igelkottsvägen'],'↓')
        continue
      }
      const [text,bg,fg]=entry
      c.fillStyle=bg;c.fillRect(0,128*i,1024,128)
      c.textBaseline='middle'
      c.font='600 80px system-ui, sans-serif';c.fillStyle=fg
      c.textAlign='center';c.fillText(text,512,i*128+65,946)
    }
  })
  return {floor,soffit,gabion,rock,screen,atlas,signRows:signs.length}
}
