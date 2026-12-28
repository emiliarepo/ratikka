import * as T from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {initialLevel} from '../../../render/levels.js'

export type AtlasUV=[number,number,number,number]
type Label={uv:AtlasUV;blank:AtlasUV;aspect:number;page:number}
type Paint=string|CanvasGradient|CanvasPattern

function sheet(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){
  const texture=drawnPicture(width,height,draw)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

function paint(c:CanvasRenderingContext2D){
  const rect=(x:number,y:number,w:number,h:number,paint:Paint)=>{
    c.fillStyle=paint
    c.fillRect(x,y,w,h)
  }
  const disc=(x:number,y:number,r:number,paint:Paint)=>{
    c.fillStyle=paint
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  for(let i=0;i<16;i++){
    const x=i%4*512,y=Math.floor(i/4)*256
    c.save()
    c.translate(x,y)
    c.scale(1,.5)
    c.beginPath()
    c.rect(0,0,512,512)
    c.clip()
    const shade=c.createLinearGradient(0,0,0,512)
    const tones=['#614a37','#73482c','#443533','#36483e','#493a38','#534a39','#25516a','#695e49']
    const stops=['#182832',tones[i%8],'#23353a','#0d2028']
    stops.forEach((col,j)=>shade.addColorStop(j/3,col))
    rect(0,0,512,512,shade)
    const wood='#422d21',iron='#142126',paper='#e4d3ab'
    const inks=['#aa593a','#d2b88a','#686650','#d89a53','#813d29','#49706c']
    const ink=(n:number)=>inks[(i+n)%6]
    for(let k=0;k<4&&i<8;k++){
      rect(38+k*123,106,94,152,wood)
      rect(44+k*123,112,82,140,ink(3*k))
      disc(85+k*123,160,29,ink(k+1))
      rect(62+k*123,207,48,3,paper)
    }
    for(let k=0;k<3&&i!==8;k++){
      const a=84+174*k,b=72+(k*37+i*29)%80
      const glow=c.createRadialGradient(a,b,0,a,b,110)
      glow.addColorStop(0,'#ffb25fcc')
      glow.addColorStop(1,'#ffb25f00')
      rect(a-110,b-110,220,220,glow)
      rect(a-2,0,4,b,iron)
      disc(a,b,15,'#fff5b2')
      c.fillStyle=iron
      c.beginPath()
      c.arc(a,b-3,28,Math.PI,2*Math.PI)
      c.fill()
    }
    if(i<3||i===15){
      // Bentwood chairs, café counters and small table lamps.
      for(let k=0;k<3;k++){
        const a=44+k*185+i*15
        rect(a-6,330,12,175,iron)
        rect(a-80,326,160,11,'#aa7448')
        rect(a-62,355,11,155,wood)
        rect(a-108,351,62,18,wood)
        rect(a-102,401,60,10,wood)
        rect(a+16,294,19,32,ink(3))
        for(let l=-1;l<=1;l++)disc(a+26+l*11,289-Math.abs(l)*9,11,'#6b8150')
        rect(a-34,308,22,18,paper)
      }
    }else if(i===3){
      for(let k=0;k<10;k++){
        const a=25+k*53,b=352+(k%3)*35
        rect(a-24,b,48,100,ink(k))
        for(let j=0;j<24;j++){
          const u=a+Math.sin(j*47)*36,v=b-15-(j*37+k*17)%90
          disc(u,v,14,'#395e48')
          if(j%2)disc(u,v-8,10,ink(k+j))
        }
      }
    }else if(i===8){
      // A dim vestibule beyond the double doors.
      rect(82,52,348,460,'#192229')
      rect(97,64,318,448,'#344142')
      rect(97,74,318,14,paper)
      rect(247,92,16,420,iron)
      rect(114,140,106,82,paper)
      for(let j=0;j<4;j++)rect(124,150+j*14,71,5,iron)
    }else if(i===9){
      for(let j=0;j<3;j++){
        const a=77+j*176
        rect(a-72,139,145,227,ink(j))
        disc(a,235,65,'#13181d')
        disc(a,235,47,'#282a2d')
        disc(a,235,21,ink(j+1))
        disc(a,235,4,paper)
      }
      for(let k=0;k<24;k++)rect(k*22,366+k%3*5,20,104,ink(k))
    }else if(i===10||i===11){
      // Salon mirrors, brass-edged counters and foliage.
      for(let j=0;j<2;j++){
        const a=128+j*255
        disc(a,218,101,'#bc9961')
        disc(a,218,94,'#658087')
        rect(a-100,335,200,12,wood)
        rect(a-69,352,138,69,iron)
        rect(a-10,395,20,75,iron)
      }
      for(let j=0;j<18;j++)disc(256+Math.sin(j)*44,407-j*11,16,'#46644b')
      rect(220,390,72,93,ink(i))
    }else if(i===12||i===13){
      for(let j=0;j<4;j++){
        const b=200+j*68
        rect(0,b,512,7,paper)
        for(let k=0;k<6;k++){
          const a=45+k*85
          if(i===12){
            rect(a-28,b-24,56,4,iron)
            for(const l of [-1,1]){
              disc(a+15*l,b-21,14,iron)
              disc(a+15*l,b-21,11,'#8ba6a2')
            }
          }else{
            rect(a-29,b-49,59,48,'#d7e1d8')
            rect(a-29,b-19,59,12,j%2?'#5ea992':'#598ba7')
          }
        }
      }
    }else if(i===14){
      rect(0,227,512,220,'#804c35')
      for(let k=0;k<12;k++){
        const a=20+42*k
        rect(a,200,23,58,ink(k))
        rect(a+6,186,11,21,ink(k))
        rect(a+3,211,17,22,paper)
      }
      rect(0,255,512,17,'#b68b53')
      for(let j=0;j<3;j++){
        rect(60+175*j,337,80,16,iron)
        rect(93+175*j,350,13,150,iron)
      }
    }else{
      for(let k=0;k<3;k++){
        const b=290+k*79
        rect(0,b,512,13,wood)
        for(let j=0;j<13;j++){
          const h=32+(j*13+k*17)%32,a=10+j*39
          rect(a,b-h,30,h,ink(j+k))
          rect(a+3,b-h+8,24,10,paper)
          if(i===4)rect(a+8,b-h-10,14,10,iron)
        }
      }
    }
    // Cool reflected street silhouette over the warm interior.
    const glass=c.createLinearGradient(0,0,100,512)
    glass.addColorStop(0,'#7595a9aa')
    glass.addColorStop(.63,'#2c495847')
    glass.addColorStop(1,'#18262f99')
    rect(0,0,512,512,glass)
    c.transform(1,0,-.37,1,160,0)
    rect(15,0,80,512,'#c7e7ee13')
    rect(108,0,17,512,'#c7e7ee10')
    c.restore()
  }
}

export function makeAtlas(){
  // A phone shows a window with a quarter of these pixels from seven metres away.
  const scale=initialLevel.compact?.5:1
  const texture=sheet(2048*scale,1024*scale,c=>{
    c.scale(scale,scale)
    paint(c)
  })
  const uv=(x:number,y:number,w:number,h:number):AtlasUV=>[x/2048,1-(y+h)/1024,(x+w)/2048,1-y/1024]
  const panes=Array.from({length:16},(_,i)=>uv(i%4*512+5,Math.floor(i/4)*256+3,502,250))
  const measure=document.createElement('canvas').getContext('2d')
  if(!measure)throw new Error('Missing streetfront Canvas2D')
  return {texture,panes,measure}
}

// One tile owns each sheet. Store V in rows until the final height is known.
export function tileLabels(measure:CanvasRenderingContext2D){
  const capacity=32
  const labels=new Map<string,Label>()
  const rows:{name:string;bg:number;font:string}[]=[]
  function label(name:string,bg:number,serif=false){
    const key=[name,bg,serif].join('|')
    const existing=labels.get(key)
    if(existing)return existing
    const page=Math.floor(rows.length/capacity),row=rows.length%capacity
    const font=serif?'bold 44px Georgia, serif':'bold 43px Arial, sans-serif'
    measure.font=font
    const width=Math.min(480,measure.measureText(name).width)
    const uv:AtlasUV=[(248-width/2)/512,row+4/64,(264+width/2)/512,row+60/64]
    // Text never reaches the left edge of its row.
    const blank:AtlasUV=[2/512,uv[1],10/512,uv[3]]
    const result={page,uv,blank,aspect:(width+16)/56}
    labels.set(key,result)
    rows.push({name,bg,font})
    return result
  }
  function draw(page:number){
    const names=rows.slice(page*capacity,(page+1)*capacity)
    const texture=sheet(512,names.length*64,c=>{
      c.textAlign='center'
      c.textBaseline='middle'
      for(const [i,{name,bg,font}] of names.entries()){
        const y=(names.length-i-1)*64
        c.fillStyle='#'+bg.toString(16).padStart(6,'0')
        c.fillRect(0,y,512,64)
        c.fillStyle=bg===0xf6f3df?'#141c20':'#fff4d7'
        c.font=font
        c.fillText(name,256,y+34,480)
      }
    })
    texture.repeat.y=1/names.length
    return texture
  }
  return {label,draw}
}
