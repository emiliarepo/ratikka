import * as T from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {initialLevel} from '../../../render/levels.js'
import {FACES} from './looks.js'
import {lengthOf,write} from '../../streets/clutter/letters.js'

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

/** What people tape and letter on the glass, each with its size in metres. The rest of the pane stays clear. */
const POSTERS=[
  ['#c8452f','#f3e3c0','JAZZIA','PUISTOSSA','LA 14.6. KLO 15'],['#1f3f5b','#e9c86a','KESÄ-','TEATTERI','LIPUT OVELTA'],
  ['#efe9da','#23282b','KIRPPIS','SU 10–15','KAHVI 1 €'],['#4f7a5c','#f4efe0','KUORO','ETSII','YHTÄ ALTTOA'],
  ['#f6f4ec','#2b2b2b','LÖYTYNYT','1 HANSKA','VASEN, HARMAA'],['#d9a63c','#33251c','NÄYTTELY','KIVIÄ JA','LISÄÄ KIVIÄ'],
] as const
const LETTERING={cafe:'KAHVIA & PULLAA',restaurant:'LOUNAS 10.30–14',pub:'HANAT AUKI 15–',hairdresser:'HIUKSET · PARTA',florist:'KIMPUT · HAUDALLE · HÄIHIN',shop:'TERVETULOA'} as const
/** What people write by hand and tape to the door, on a sheet of its own paper. */
export const SCRAWLS=[['TULEN PIAN','T HELMI'],['OVI ON JÄYKKÄ','TYÖNNÄ!'],['KOIRAT','TERVETULLEITA'],['PULLAA','KLO 8 ALKAEN'],['SU OLEMME','MÖKILLÄ']] as const
/** Which of them hangs here. Only who bakes has buns at eight. */
export const scrawlOf=(bakes:boolean,number:number)=>bakes&&number%2?3:[0,1,2,4][(number>>>1)%4]
const PAPERS=['#f4f1e6','#f3df7d','#f2c9cf','#eef1f4','#d9e7cf'],PENS=['#1d2f6b','#23252a','#9c1f24','#1d2f6b','#23252a'],SCRAWL={w:120,h:150,at:384}
/** When each kind of shop is open, as it stands on its door. */
const OPEN={shop:['MA–PE  10–18','LA  10–15','SU  suljettu'],meal:['MA–TO  11–22','PE–LA  11–24','SU  12–21'],pub:['MA–TO  14–01','PE–LA  14–03','SU  15–24'],quick:['MA–TO  10.30–22','PE–LA  10.30–04','SU  12–22'],food:['MA–LA  7–22','SU  9–22','JUHLAT  10–18'],salon:['MA–PE  9–18','LA  SOPIMUS','SU  suljettu']} as const
type Times=keyof typeof OPEN
const TIMES:Readonly<Record<string,Times>>={restaurant:'meal',pub:'pub',bar:'pub',casino:'pub',fast_food:'quick',kiosk:'quick',convenience:'food',supermarket:'food',greengrocer:'food',hairdresser:'salon',beauty:'salon',massage:'salon',tattoo:'salon'}
/** Small round stickers of a door. The first tells what to do with it. */
const STICKERS=[['#b3231e','#fff6e8','VEDÄ',''],['#f2efe6','#1f3f5b','KORTTI','KÄY'],['#4f7a5c','#f4efe0','KOIRA','OK'],['#e0b03c','#33251c','HYMYÄ','TALLENNAMME'],['#1f3f5b','#f3e3c0','EI','MAINOKSIA']] as const
/** The sheet is longer where doors are models. Phones never see these from so close by. */
const HIGH=()=>initialLevel.compact?1056:1216
const POSTER={w:150,h:212},LINE={w:480,h:46}
function paintNotes(c:CanvasRenderingContext2D){
  const rect=(x:number,y:number,w:number,h:number,paint:string)=>{c.fillStyle=paint;c.fillRect(x,y,w,h)}
  const say=(text:string,x:number,y:number,size:number,paint:string,width:number)=>{
    c.fillStyle=paint
    c.font=`bold ${size}px Arial, sans-serif`
    c.fillText(text,x,y,width)
  }
  c.textAlign='center'
  c.textBaseline='middle'
  for(const [i,[paper,ink,first,second,small]] of POSTERS.entries()){
    const x=i*(POSTER.w+10)
    rect(x,0,POSTER.w,POSTER.h,paper)
    c.save()
    c.beginPath()
    c.rect(x,0,POSTER.w,POSTER.h)
    c.clip()
    c.fillStyle=ink
    c.globalAlpha=.8
    for(let k=0;k<5;k++){
      c.beginPath()
      if(i%2)c.arc(x+24+k*27,62+(k*47+i*19)%46,11+(k*13+i*7)%17,0,Math.PI*2)
      else c.rect(x+16+k*25,34+(k*31+i*23)%40,19,92-(k*29+i*11)%52)
      c.fill()
    }
    c.restore()
    say(first,x+POSTER.w/2,140,25,ink,132)
    say(second,x+POSTER.w/2,167,25,ink,132)
    say(small,x+POSTER.w/2,195,13,ink,132)
  }
  // Opening hours, a sale and the row of cards beside a till.
  const times=(x:number,y:number,rows:readonly string[])=>{
    rect(x,y,110,150,'#f2efe6')
    say('AVOINNA',x+55,y+18,17,'#23282b',98)
    for(const [i,row] of rows.entries())say(row,x+55,y+52+i*24,14,'#23282b',98)
    rect(x+14,y+130,82,3,'#23282b')
  }
  times(0,222,OPEN.shop)
  if(!initialLevel.compact){
    for(const [i,rows] of Object.values(OPEN).slice(1).entries())times(i*118,540,rows)
    for(const [i,[paper,ink,first,second]] of STICKERS.entries()){
      const x=600+i*84+40,y=580
      c.fillStyle=paper
      c.beginPath()
      c.arc(x,y,38,0,Math.PI*2)
      c.fill()
      c.lineWidth=2
      c.strokeStyle=ink
      c.beginPath()
      c.arc(x,y,34,0,Math.PI*2)
      c.stroke()
      say(first,x,y-(second?8:0),second?16:21,ink,58)
      if(second)say(second,x,y+10,13,ink,56)
    }
  }
  rect(120,222,170,150,'#b3231e')
  say('ALE',205,272,66,'#fff6e8',150)
  say('−30 %',205,334,40,'#fff6e8',150)
  for(let i=0;i<4;i++)rect(300+i%2*36,222+Math.floor(i/2)*26,32,21,['#e8e4da','#2d4e77','#c98f2e','#7b8a8f'][i])
  c.lineCap=c.lineJoin='round'
  for(const [i,lines] of SCRAWLS.entries()){
    const x=SCRAWL.at+i*(SCRAWL.w+8),y=222
    rect(x,y,SCRAWL.w,SCRAWL.h,PAPERS[i])
    if(i%2===0)for(let k=1;k<9;k++)rect(x,y+k*16+4,SCRAWL.w,1,'#9db4cc88')
    // Tape over the upper corners.
    for(const s of [0,1])rect(x+s*(SCRAWL.w-26),y,26,9,'#d8cfae')
    c.strokeStyle=PENS[i]
    for(const [j,line] of lines.entries()){
      const high=Math.min(27,106/lengthOf(line))
      c.lineWidth=Math.max(2.2,high*.14)
      write(line,x+7+i%3*2,-(y+62+j*42+i%2*6),high,i*7+j*3+2,([a,b],[u,v])=>{
        c.beginPath()
        c.moveTo(a,-b)
        c.lineTo(u,-v)
        c.stroke()
      })
    }
  }
  for(const [i,text] of Object.values(LETTERING).entries())say(text,LINE.w*(i%2)+LINE.w/2,395+Math.floor(i/2)*LINE.h,33,'#f1efe8',LINE.w-12)
}

export interface Note {uv:AtlasUV;w:number;h:number}
export function makeAtlas(){
  // The painted rooms only show far off, where a window is a few dozen pixels wide.
  const scale=initialLevel.compact?.5:1
  const texture=sheet(1024*scale,HIGH()*scale,c=>{
    c.scale(scale,scale)
    c.save()
    c.scale(.5,.5)
    paint(c)
    c.restore()
    c.translate(0,520)
    paintNotes(c)
  })
  const uv=(x:number,y:number,w:number,h:number):AtlasUV=>[x/1024,1-(y+h)/HIGH(),(x+w)/1024,1-y/HIGH()]
  const panes=Array.from({length:16},(_,i)=>uv(i%4*256+3,Math.floor(i/4)*128+2,250,124))
  const note=(x:number,y:number,w:number,h:number,metres:number):Note=>({uv:uv(x+.5,y+520.5,w-1,h-1),w:metres,h:metres*h/w})
  const names=Object.keys(LETTERING)
  const notes={posters:POSTERS.map((_,i)=>note(i*(POSTER.w+10),0,POSTER.w,POSTER.h,.42)),hours:(kind:string)=>{
    const at=initialLevel.compact?0:Object.keys(OPEN).indexOf(TIMES[kind]??'shop')
    return at?note((at-1)*118,540,110,150,.2):note(0,222,110,150,.2)
  },stickers:STICKERS.map((_,i)=>note(602+i*84,542,76,76,.09)),sale:note(120,222,170,150,.55),
    cards:note(300,222,68,47,.15),scrawls:SCRAWLS.map((_,i)=>note(SCRAWL.at+i*(SCRAWL.w+8),222,SCRAWL.w,SCRAWL.h,.21)),line:(name:string)=>{
      const known=names.findIndex(n=>n===name),i=known<0?names.length-1:known
      return note(LINE.w*(i%2),372+Math.floor(i/2)*LINE.h,LINE.w,LINE.h,1.7)
    }}
  const measure=document.createElement('canvas').getContext('2d')
  if(!measure)throw new Error('Missing streetfront Canvas2D')
  return {texture,panes,notes,measure}
}

// One tile owns each sheet. Store V in rows until the final height is known.
export function tileLabels(measure:CanvasRenderingContext2D){
  const capacity=32
  const labels=new Map<string,Label>()
  const rows:{name:string;bg:number;font:string}[]=[]
  function label(name:string,bg:number,face=0){
    const key=[name,bg,face].join('|')
    const existing=labels.get(key)
    if(existing)return existing
    const page=Math.floor(rows.length/capacity),row=rows.length%capacity
    const font=FACES[face]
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
    // The graphics card names it when it complains.
    texture.name='Shop signs'
    return texture
  }
  return {label,draw}
}
