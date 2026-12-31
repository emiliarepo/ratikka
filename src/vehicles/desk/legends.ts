import {CanvasTexture,SRGBColorSpace,type Texture} from 'three'
import {initialLevel} from '../../render/levels.js'
import type {Region} from './kit.js'

/** Below the first 512 points are the second pages, which a phone does without, below them on High and Ultra the names of the keys
 * of an old desk, and last the pictograms of the small keys on Ultra. */
const WIDE=512,PAGES=640,PLATES=initialLevel.detail===2?256:0,HIGH=initialLevel.compact?512:PAGES+PLATES+(initialLevel.deep?384:0)
/** The first square stays empty, for all that carries no print. */
const cell=(x:number,y:number,w=64,h=64):Region=>[(x+1)/WIDE,1-(y+h-1)/HIGH,(x+w-1)/WIDE,1-(y+1)/HIGH]
export const legend={
  open:cell(64,0),shut:cell(128,0),bell:cell(192,0),turn:cell(256,0),lamp:cell(320,0),wiper:cell(384,0),sand:cell(448,0),
  warn:cell(0,64),heat:cell(64,64),speak:cell(128,64),light:cell(192,64),stop:cell(256,64),
  lock:cell(384,64,128,128),scale:cell(0,128,64,128),slip:cell(64,128,160,96),card:cell(224,192,288,64),
  gauge:cell(0,384,128,128),holes:cell(128,384,128,128),sheet:cell(256,384,96,128),nextCard:cell(0,512,288,64),nextSheet:cell(288,512,96,128),keypad:cell(352,384,64,128)
}
/** What is engraved beside the switches of the trains. */
const words=['VETO','JARRU','OVET','VALOT','KUULUTUS','AJOVALOT','SEIS','RADIO','HÄTÄSEIS','KULKU','VIRTA','PYYHIN','PESIN','LÄMMITYS','KELLO','SUUNTA',
  'AUKI','KIINNI','OHJAAMO','ÄÄNIMERKKI','KISKOJARRU','VIRVE','AVAIN','208','150','309-D','TURVA','HIEKKA','VARA','TESTI','SOS','JKV'] as const
export type Word=typeof words[number]
const plate=(word:Word):readonly [x:number,y:number]=>{
  const i=words.indexOf(word)
  return [i%6*85,256+Math.floor(i/6)*20]
}
export const label=(word:Word)=>{
  const [x,y]=plate(word)
  return cell(x+1,y+1,83,18)
}
/** What stands on coloured keys, in dark print. */
const marks=['P','V','!','O','A','L','MG','↔','S','T','K','M','1','2','3','SOS','R','I','II','△','OVET','SEIS','AJO','X'] as const
export type Mark=typeof marks[number]
const small=(mark:Mark):readonly [x:number,y:number]=>[416+marks.indexOf(mark)%4*24,384+Math.floor(marks.indexOf(mark)/4)*20]
export const markOf=(mark:Mark)=>cell(...small(mark),24,20)
/** What the small keys in rows do. Each is drawn twice: in white for black keys, and in black for pale ones. */
const pictograms=['beam','low','fog','left','right','hazard','defrost','fan','cold','seat','door1','door2','door3','door4','door5','shutAll','up','down','ramp','talk','horn','camera','cabin','saloon',
  'straight','bendLeft','bendRight','couple','park','reset','test','wash','fire','locked','radio','heat','sand','stop','one','two'] as const
export type Pictogram=typeof pictograms[number]
const ACROSS=10,SMALL=48
const corner=(name:Pictogram,dark:boolean):readonly [x:number,y:number]=>{
  const i=pictograms.indexOf(name)
  return [i%ACROSS*SMALL,PAGES+PLATES+(Math.floor(i/ACROSS)+(dark?4:0))*SMALL]
}
export const pictogram=(name:Pictogram,dark=false)=>cell(...corner(name,dark),SMALL,SMALL)
/** What is printed on the square keys of a desk of 1983, in one line or two. */
const names=['OVI 1.1','OVI 1.2','OVI 2','OVI 3','OVI 4','OVIEN|VAPAUTUS','ULKOVALOT|POIS','OHJAUTOM.|POIS','TUULILASIN|HUUHTELU','TUULILASIN|PYYHKIJÄ','LASTENVAUN|AUKI','LASTENVAUN|KIINNI',
  'PYSÄYTYS','HÄIRIÖ','LATAUS','TUULETUS|SYÖTTÖ','TUULETUS|POISTO','LÄMMITYS|1','LÄMMITYS|2','VALOT|OHJAAMO','VALOT|VAUNU','AJOVALOT','SUMUVALOT','VAROITUS|VILKKU','HIEKKA','KISKO-|JARRU',
  'VIRROITIN|YLÖS','VIRROITIN|ALAS','KUULUTUS','LINJA-|KILPI','VAIHDE|VASEN','VAIHDE|OIKEA','VAIHDE|SUORAAN','TESTI','OVET','KELLO','SEIS'] as const
export type Name=typeof names[number]
const plateAt=(i:number):readonly [x:number,y:number]=>[i%8*64,PAGES+Math.floor(i/8)*40]
export const nameOf=(name:Name)=>cell(...plateAt(names.indexOf(name)),64,40)
/** The scales around knobs on square plates: five steps, forwards and back, and the wipers. */
const scales=['steps','ways','wipers'] as const
export const scaleOf=(name:typeof scales[number])=>cell(320+scales.indexOf(name)*64,PAGES+176,64,64)
let drawing:Texture|undefined
/** Everything that is printed on the desks, drawn once for all vehicles. */
export function legends(){
  if(drawing)return drawing
  const canvas=document.createElement('canvas')
  canvas.width=WIDE
  canvas.height=HIGH
  const c=canvas.getContext('2d')
  if(!c)throw Error('Cannot draw the legends of a desk')
  const white='#e4e6e0',dark='#1b1f20'
  c.lineCap=c.lineJoin='round'
  function sign(x:number,y:number,draw:()=>void,colour=white){
    if(!c)return
    c.save()
    c.translate(x+32,y+32)
    c.strokeStyle=c.fillStyle=colour
    c.lineWidth=4.5
    draw()
    c.restore()
  }
  function line(...at:number[]){
    if(!c)return
    c.beginPath()
    for(let i=0;i<at.length;i+=2)c.lineTo(at[i],at[i+1])
    c.stroke()
  }
  function arc(x:number,y:number,r:number,from=0,to=2*Math.PI,fill=false){
    if(!c)return
    c.beginPath()
    c.arc(x,y,r,from,to)
    if(fill)c.fill()
    else c.stroke()
  }
  function doors(way:number){
    line(0,-20,0,20)
    for(const s of [-1,1]){
      line(s*9,0,s*24,0)
      line(s*(way>0?17:16),-7,s*(way>0?24:9),0,s*(way>0?17:16),7)
    }
  }
  sign(64,0,()=>doors(1),dark)
  sign(128,0,()=>doors(-1),dark)
  sign(192,0,()=>{
    arc(0,-2,14,Math.PI,2*Math.PI)
    line(-14,-2,-14,8,-19,13,19,13,14,8,14,-2)
    arc(0,18,3,0,2*Math.PI,true)
  })
  sign(256,0,()=>{
    line(-10,20,-10,-14)
    line(-18,-6,-10,-16,-2,-6)
    line(10,-20,10,14)
    line(2,6,10,16,18,6)
  })
  sign(320,0,()=>{
    arc(2,0,14,-Math.PI/2,Math.PI/2)
    line(2,-14,2,14)
    for(const y of [-11,0,11])line(-22,y+3,-6,y)
  })
  sign(384,0,()=>{
    arc(0,16,26,-Math.PI*.85,-Math.PI*.15)
    line(0,18,12,-8)
    line(-6,20,6,20)
  })
  sign(448,0,()=>{
    arc(0,-4,13)
    arc(0,-4,2,0,2*Math.PI,true)
    for(const x of [-14,-5,4,13])arc(x,18,1.6,0,2*Math.PI,true)
  })
  sign(0,64,()=>{
    line(0,-20,22,17,-22,17,0,-20)
    line(0,-8,0,5)
    arc(0,11,1,0,2*Math.PI,true)
  })
  sign(64,64,()=>{
    for(const x of [-13,0,13]){
      line(x-3,-18,x+3,-9,x-3,0,x+3,9)
    }
    line(-20,19,20,19)
  })
  sign(128,64,()=>{
    line(-18,-6,-9,-6,2,-16,2,16,-9,6,-18,6,-18,-6)
    for(const r of [11,20])arc(2,0,r,-.8,.8)
  })
  sign(192,64,()=>{
    arc(0,0,9)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      line(15*Math.cos(a),15*Math.sin(a),22*Math.cos(a),22*Math.sin(a))
    }
  })
  sign(256,64,()=>{
    arc(0,0,20)
    line(-10,0,10,0)
  })
  const text=(value:string,x:number,y:number,px:number,colour:string,align:CanvasTextAlign='left',face='Arial, sans-serif')=>{
    c.font=px+'px '+face
    c.fillStyle=colour
    c.textAlign=align
    c.fillText(value,x,y)
  }
  // The lock, and the scratches of a key that was in a hurry.
  text('0',404,134,22,dark,'center')
  text('I',448,88,22,dark,'center')
  text('II',492,134,22,dark,'center')
  c.lineWidth=1
  for(let i=0;i<46;i++){
    const a=i*2.4,r=26+(i*37%23),turn=a+1.2+Math.sin(i*5)*.5
    const x=448+r*Math.cos(a),y=128+r*Math.sin(a),l=5+i*13%16
    c.strokeStyle=i%3?'rgba(230,232,228,.55)':'rgba(40,42,44,.5)'
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+l*Math.cos(turn),y+l*Math.sin(turn))
    c.stroke()
  }
  // Steps of the lever, from full power down to the last brake.
  for(let i=0;i<11;i++){
    c.fillStyle=i===5?'#d9a93a':white
    c.fillRect(i===5?14:26,136+i*11,i===5?40:20,i===5?4:2.5)
  }
  text('EI SAA',144,164,33,'#23304f','center','"Bradley Hand", "Segoe Print", cursive')
  text('PAINAA.',146,202,33,'#23304f','center','"Bradley Hand", "Segoe Print", cursive')
  // The running sheet in millimetres: a head, and two columns of times and stops. Its paper is as grey as paper in the shade, or the sun would wash the print out.
  const card=(left:number,up:number,page:number)=>{
    c.save()
    c.translate(left,up)
    c.scale(1.8,64/70)
    c.fillStyle='#b4b1a5'
    c.fillRect(0,0,160,70)
    c.fillStyle='#1f5c60'
    c.fillRect(0,0,160,13)
    text('AJOVUORO',5,10.2,10,'#eef0ea')
    text('12',155,10.2,10,'#eef0ea','right')
    for(let i=0;i<10;i++){
      const x=i<5?5:85,y=16+i%5*10.6,t=332+page*130+i*13
      text(`${Math.floor(t/60)}.${String(t%60).padStart(2,'0')}`,x,y+8,9,'#17191b')
      c.fillStyle='#26292b'
      c.fillRect(x+23,y+1.8,24+(i*29+page*7)%16,5.8)
      c.fillRect(x+63,y+1.8,8,5.8)
    }
    c.restore()
  }
  card(224,192,0)
  c.font='14px Arial, sans-serif'
  c.fillStyle='#c9ccc6'
  c.textAlign='center'
  for(const word of words){
    const [x,y]=plate(word)
    c.fillText(word,x+42.5,y+15,79)
  }
  c.font='bold 15px Arial, sans-serif'
  c.fillStyle='#14171a'
  for(const mark of marks){
    const [x,y]=small(mark)
    c.fillText(mark,x+12,y+15,21)
  }
  // A gauge of its own, up to 10 bar.
  c.fillStyle='#d9d8d0'
  c.fillRect(2,386,124,124)
  sign(32,416,()=>{
    for(let i=0;i<=50;i++){
      const a=Math.PI*(.75+1.5*i/50),far=i%10?i%5?52:49:45
      c.lineWidth=i%5?1.2:2.4
      line(far*Math.cos(a),far*Math.sin(a),57*Math.cos(a),57*Math.sin(a))
      if(i%10===0)text(String(i/5),35*Math.cos(a),35*Math.sin(a)+4.5,13,dark,'center')
    }
    text('bar',0,34,11,dark,'center')
    c.lineWidth=3
    line(-12*Math.cos(3.9),-12*Math.sin(3.9),46*Math.cos(3.9),46*Math.sin(3.9))
    arc(0,0,5,0,2*Math.PI,true)
  },dark)
  // The holes over a loudspeaker.
  c.fillStyle='#050606'
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
    const x=(i+(j&1)/2)*9.4,y=j*8.2
    if(Math.hypot(x,y)>55)continue
    c.beginPath()
    c.arc(192+x,448+y,2.6,0,2*Math.PI)
    c.fill()
  }
  // A sheet of the timetable on the same grey paper, and the keys of a telephone.
  const table=(x:number,y:number,page:number)=>{
    c.fillStyle='#b4b1a5'
    c.fillRect(x,y,96,128)
    c.fillStyle='#1f3c52'
    c.fillRect(x+6,y+6,50,7)
    for(let i=0;i<12;i++){
      const down=y+18+i*8.8
      c.fillStyle=(i+page)%4===3?'#7a2a20':'#26292b'
      c.fillRect(x+6,down,22+(i+page*5)*17%24,4.4)
      c.fillRect(x+58,down,13,4.4)
      c.fillRect(x+77,down,13,4.4)
    }
  }
  table(256,384,0)
  c.fillStyle='#8fa7a0'
  c.fillRect(358,390,52,40)
  for(let i=0;i<15;i++){
    c.fillStyle=i===12?'#a33a2c':i===14?'#3f8a55':'#9ba19f'
    c.fillRect(359+i%3*18,437+Math.floor(i/3)*14,13,9)
  }
  if(HIGH>512){
    card(0,512,1)
    table(288,512,1)
  }
  if(PLATES){
    c.textAlign='center'
    for(const [i,name] of names.entries()){
      const [x,y]=plateAt(i),lines=name.split('|')
      // Fingers have rubbed some of them paler.
      c.fillStyle=`rgba(24,26,27,${1-i*7%5*.07})`
      c.font=`bold ${lines.length>1?11:15}px Arial, sans-serif`
      for(const [k,line] of lines.entries())c.fillText(line,x+32,y+(lines.length>1?17+k*14:25),58)
    }
    const around=(name:typeof scales[number],marks:readonly (readonly [text:string,turn:number])[])=>{
      const x=352+scales.indexOf(name)*64,y=PAGES+208
      c.strokeStyle='#d8d4c0'
      c.lineWidth=1.6
      for(const [mark,turn] of marks){
        const s=Math.sin(turn),up=-Math.cos(turn)
        line(x+20*s,y+20*up,x+23*s,y+23*up)
        text(mark,x+28*s,y+28*up+3.5,11,'#d8d4c0','center')
      }
    }
    around('steps',['1','2','3','4','5'].map((mark,i)=>[mark,-.6+i*.6] as const))
    around('ways',[['E',.58],['T',-.58]])
    around('wipers',[['0',-.7],['A',0],['1',.7]])
  }
  if(initialLevel.deep){
    const tram=()=>line(-17,8,-17,-8,-13,-13,13,-13,17,-8,17,8,-17,8),leafs=(n:number)=>{
      line(-19,-17,-19,17,19,17,19,-17,-19,-17)
      text(String(n),0,10,28,String(c.fillStyle),'center')
    },arrow=(x:number,y:number,turn:number)=>{
      c.save()
      c.translate(x,y)
      c.rotate(turn)
      line(0,14,0,-14)
      line(-9,-4,0,-14,9,-4)
      c.restore()
    },lampOf=(slope:number)=>{
      arc(6,0,14,-Math.PI/2,Math.PI/2)
      line(6,-14,6,14)
      for(const y of [-10,0,10])line(-20,y+slope,-2,y)
    }
    const drawn:Record<Pictogram,()=>void>={
      beam:()=>lampOf(0),low:()=>lampOf(6),
      fog:()=>{
        lampOf(4)
        line(-12,-14,-9,-5,-14,4,-10,16)
      },
      left:()=>arrow(0,0,-Math.PI/2),right:()=>arrow(0,0,Math.PI/2),
      hazard:()=>{
        line(0,-19,20,16,-20,16,0,-19)
        line(0,-6,10,10,-10,10,0,-6)
      },
      defrost:()=>{
        line(-20,14,-15,-13,15,-13,20,14,-20,14)
        for(const x of [-8,0,8])line(x,9,x-3,3,x+3,-2,x,-8)
      },
      fan:()=>{
        for(let i=0;i<3;i++){
          const a=i*Math.PI*2/3
          arc(9*Math.cos(a),9*Math.sin(a),8)
        }
        arc(0,0,3,0,2*Math.PI,true)
      },
      cold:()=>{
        for(let i=0;i<3;i++){
          const a=i*Math.PI/3+Math.PI/6
          line(-19*Math.cos(a),-19*Math.sin(a),19*Math.cos(a),19*Math.sin(a))
        }
        arc(0,0,8)
      },
      seat:()=>line(-11,-19,-6,6,13,6,13,17,-9,17),
      door1:()=>leafs(1),door2:()=>leafs(2),door3:()=>leafs(3),door4:()=>leafs(4),door5:()=>leafs(5),
      shutAll:()=>{
        line(0,-18,0,18)
        for(const s of [-1,1]){
          line(s*20,0,s*6,0)
          line(s*13,-7,s*6,0,s*13,7)
        }
      },
      up:()=>{
        line(-16,16,0,3,16,16)
        line(-16,-12,16,-12)
        line(0,2,0,-10)
      },
      down:()=>{
        line(-16,16,0,8,16,16)
        line(-16,-14,16,-14)
        line(-5,-6,0,1,5,-6)
      },
      ramp:()=>{
        arc(-3,7,11,-.6,Math.PI*1.35)
        line(-3,-12,-3,3,9,3,14,15)
        arc(-3,-17,3,0,2*Math.PI,true)
      },
      talk:()=>{
        line(-19,-13,19,-13,19,8,2,8,-7,18,-7,8,-19,8,-19,-13)
        line(-10,-3,10,-3)
      },
      horn:()=>{
        line(-18,-5,-6,-5,12,-15,12,15,-6,5,-18,5,-18,-5)
        line(18,-5,18,5)
      },
      camera:()=>{
        line(-19,-10,9,-10,9,10,-19,10,-19,-10)
        line(9,-3,20,-10,20,10,9,3)
      },
      cabin:()=>{
        arc(0,-4,12,Math.PI*.8,Math.PI*2.2)
        line(-8,6,-6,16,6,16,8,6)
      },
      saloon:()=>{
        tram()
        for(const x of [-8,0,8])line(x,14,x,19)
      },
      straight:()=>arrow(0,0,0),bendLeft:()=>{
        line(8,18,8,0,-6,-12)
        line(-8,-1,-7,-13,5,-13)
      },
      bendRight:()=>{
        line(-8,18,-8,0,6,-12)
        line(8,-1,7,-13,-5,-13)
      },
      couple:()=>{
        line(-20,0,-3,0,-3,-8,5,-8)
        line(20,0,5,0,5,8,-3,8)
      },
      park:()=>{
        arc(0,0,19)
        text('P',0,10,28,String(c.fillStyle),'center')
      },
      reset:()=>{
        arc(0,0,15,-Math.PI*.35,Math.PI*1.4)
        line(-2,-19,8,-13,0,-5)
      },
      test:()=>{
        arc(0,0,15)
        line(-10,-10,10,10)
        line(10,-10,-10,10)
      },
      wash:()=>{
        arc(0,17,24,-Math.PI*.8,-Math.PI*.2)
        for(const x of [-9,0,9])line(x,-14,x,-19)
        line(0,17,9,-3)
      },
      fire:()=>line(0,19,-12,10,-10,-3,-3,-8,-2,-19,8,-8,12,3,10,12,0,19),
      locked:()=>{
        line(-13,-2,13,-2,13,17,-13,17,-13,-2)
        arc(0,-5,9,Math.PI,2*Math.PI)
      },
      radio:()=>{
        line(-14,-4,14,-4,14,16,-14,16,-14,-4)
        line(-9,-5,3,-20)
        arc(6,6,4)
      },
      heat:()=>{
        for(const x of [-12,0,12])line(x,16,x-5,6,x+5,-5,x,-16)
      },
      sand:()=>{
        arc(0,-5,12)
        for(const x of [-12,-4,4,12])arc(x,16,2,0,2*Math.PI,true)
      },
      stop:()=>line(-8,-19,8,-19,19,-8,19,8,8,19,-8,19,-19,8,-19,-8,-8,-19),
      one:()=>text('1',0,13,38,String(c.fillStyle),'center'),two:()=>text('2',0,13,38,String(c.fillStyle),'center')
    }
    for(const name of pictograms)for(const black of [false,true]){
      const [x,y]=corner(name,black)
      c.save()
      c.translate(x+SMALL/2,y+SMALL/2)
      c.strokeStyle=c.fillStyle=black?dark:white
      c.lineWidth=3.6
      drawn[name]()
      c.restore()
    }
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  drawing=map
  return map
}
