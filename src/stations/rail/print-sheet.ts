import {initialLevel} from '../../render/levels.js'
import {MeshBasicMaterial,DoubleSide,SRGBColorSpace} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {signSymbol} from '../parts/platforms/symbols.js'

export type Cell=readonly [x:number,y:number,w:number,h:number]
export const NAVY='#141b52',SIGN='#0b3fd0'
export const EXIT=['Ulos','Ut','Exit']

export function plane(c:CanvasRenderingContext2D,x:number,y:number,size:number){
  c.save()
  c.translate(x,y)
  c.scale(size/100,size/100)
  c.fillStyle='white'
  c.beginPath()
  c.moveTo(50,4)
  for(const [u,v] of [[57,16],[57,38],[96,62],[96,71],[57,60],[57,80],[69,89],[69,95],[50,90],[31,95],[31,89],[43,80],[43,60],[4,71],[4,62],[43,38],[43,16]])c.lineTo(u,v)
  c.fill()
  c.restore()
}

/** What the drawing of a sheet works with. */
export type Tools<N extends string>={
  c:CanvasRenderingContext2D,
  at(name:N,ground:string,draw:(w:number,h:number)=>void):void,
  text(words:string,x:number,y:number,size:number,most?:number,weight?:string):void,
  /** A name in three languages, one under another. */
  three(words:readonly string[],x:number,most:number):void,
  /** A sign to a way out. */
  way(name:N,arrow:'↑'|'←'|'→',words:readonly string[],symbol?:'plane'|'lift'):void,
  /** The sign to the trains, for people who come from the street. */
  trains(name:N):void,
  /** The line with its stations, the first of them being this one. */
  line(name:N,stops:readonly string[],letter:string):void,
  /** The long and the short face of a blue information wall. */
  ticketMachine(cell:N,zones:readonly [string,string,string,string]):void,
  infoWall(face:N,end:N,names:readonly (readonly [string,x:number,size:number])[]):void,
  numbers(cells:readonly (readonly [N,string])[]):void
}

/** All that is printed at one station shares one picture. Places are in points of a sheet of this size. */
export function printSheet<N extends string>(size:readonly [number,number],cells:Record<N,Cell>,draw:(t:Tools<N>)=>void){
  const [W,H]=size
  return {
    /** The corners of a print in the picture: lower left, lower right, upper right and upper left. */
    printed(name:N,from=0,to=1){
      const [x,y,w,h]=cells[name],l=(x+w*from+1)/W,r=(x+w*to-1)/W,top=1-(y+1)/H,low=1-(y+h-1)/H
      return [[l,low],[r,low],[r,top],[l,top]] as const
    },
    /** Everything that is lit from behind or painted by hand. */
    material(){
      const scale=initialLevel.compact?.5:.75
      const map=drawnPicture(W*scale,H*scale,c=>{
        c.scale(scale,scale)
        draw(tools(c,cells))
      })
      map.colorSpace=SRGBColorSpace
      map.anisotropy=8
      return new MeshBasicMaterial({map,vertexColors:true,side:DoubleSide})
    }
  }
}
export type PrintSheet<N extends string>=ReturnType<typeof printSheet<N>>

function tools<N extends string>(c:CanvasRenderingContext2D,cells:Record<N,Cell>):Tools<N>{
  const at=(name:N,ground:string,draw:(w:number,h:number)=>void)=>{
    const [x,y,w,h]=cells[name]
    c.save()
    c.beginPath();c.rect(x,y,w,h);c.clip()
    c.translate(x,y)
    c.fillStyle=ground
    c.fillRect(0,0,w,h)
    draw(w,h)
    c.restore()
  }
  const text=(words:string,x:number,y:number,size:number,most?:number,weight='')=>{
    c.font=`${weight} ${size}px Arial`
    c.fillText(words,x,y,most)
  }
  const three=(words:readonly string[],x:number,most:number)=>{
    c.fillStyle='white'
    for(const [i,word] of words.entries())text(word,x,52+i*44,40,most)
  }
  const way=(name:N,arrow:'↑'|'←'|'→',words:readonly string[],symbol?:'plane'|'lift')=>at(name,SIGN,w=>{
    signSymbol(c,arrow,14,16,128)
    c.fillStyle=SIGN
    signSymbol(c,'escape',156,16,128)
    three(EXIT,304,110)
    c.fillStyle='rgba(255,255,255,.8)';c.fillRect(424,18,4,124)
    let x=446
    if(symbol==='plane'){plane(c,x,18,124);x+=146}
    else if(symbol==='lift')for(const s of ['lift','access'] as const){signSymbol(c,s,x,16,128);x+=142}
    if(symbol==='lift')plane(c,x,18,124)
    three(words,x,w-x-12)
  })
  const trains=(name:N)=>at(name,SIGN,()=>{
    signSymbol(c,'↓',14,16,128)
    signSymbol(c,'rail',156,16,128)
    three(['Rautatieasema','Järnvägsstation','Railway station'],312,590)
  })
  const line=(cell:N,stops:readonly string[],letter:string)=>at(cell,'#e9ebee',(w,h)=>{
    c.strokeStyle='#1b6bc4';c.lineWidth=9
    c.fillStyle='#fbfcfd'
    c.beginPath();c.roundRect(60,8,w-120,h-16,16);c.fill();c.stroke()
    const from=200,step=(w-400)/(stops.length-1)
    c.strokeStyle='#8c4799';c.lineWidth=11
    c.beginPath();c.moveTo(from-70,92);c.lineTo(from+step*(stops.length-1),92);c.stroke()
    c.fillStyle='#8c4799'
    text(letter,86,108,46,undefined,'bold')
    c.textAlign='center'
    for(const [i,stop] of stops.entries()){
      const x=from+i*step
      c.fillStyle='white';c.lineWidth=5
      c.beginPath();c.arc(x,92,i?9:13,0,7);c.fill();c.stroke()
      c.fillStyle='#22272b'
      text(stop,x,56,23,step-6,i?'':'bold')
    }
    c.textAlign='left'
  })
  const infoWall=(face:N,end:N,names:readonly (readonly [string,number,number])[])=>{
    at(face,NAVY,(w,h)=>{
      c.fillStyle='#0c1138'
      for(const x of [350,700,1050])c.fillRect(x,0,3,h)
      c.fillStyle='white'
      for(const [name,x,size] of names)text(name,x,92,size)
      // Departures of trains and of aeroplanes.
      for(const x of [90,270]){
        c.fillStyle='#050713';c.fillRect(x,150,166,250)
        for(let j=0;j<17;j++){
          c.fillStyle=j%5===3?'#f0c65a':'#bcd4f4'
          c.fillRect(x+10,162+j*14,28,5);c.fillRect(x+48,162+j*14,44+(j*23)%46,5)
        }
      }
      for(let k=0;k<4;k++){
        const x=480+k*196
        c.fillStyle='#f3f6f8';c.fillRect(x,150,172,250)
        c.fillStyle=['#c8323c','#2c7cc4','#2c7cc4','#8c4799'][k];c.fillRect(x,150,172,30)
        if(k===0||k===3){
          c.fillStyle='#8a979f'
          for(let j=0;j<13;j++)c.fillRect(x+14,196+j*15,60+(j*31+k*17)%84,6)
        }else{
          // A map of the city with its rail lines.
          c.fillStyle='#cfe3ee';c.fillRect(x+6,186,160,208)
          c.fillStyle='#e8efd8';c.fillRect(x+6,186,160,120)
          c.lineWidth=5
          for(const [ink,p] of [['#8c4799',[20,200,60,250,90,380]],['#8c4799',[140,205,120,280,92,380]],['#e8731f',[14,340,90,372,158,330]],['#2c7cc4',[60,250,140,270]]] as const){
            c.strokeStyle=ink
            c.beginPath();c.moveTo(x+p[0],p[1])
            for(let j=2;j<p.length;j+=2)c.lineTo(x+p[j],p[j+1])
            c.stroke()
          }
        }
      }
    })
    at(end,NAVY,()=>{
      c.fillStyle='white'
      c.beginPath();c.arc(80,86,44,0,7);c.fill()
      c.fillStyle=NAVY;c.textAlign='center'
      text('i',80,114,80,undefined,'bold')
      c.textAlign='left'
      signSymbol(c,'tickets',44,160,72);signSymbol(c,'access',44,250,72)
    })
  }
  const ticketMachine=(cell:N,zones:readonly [string,string,string,string])=>at(cell,'#0b5aa8',w=>{
    c.fillStyle='#f3f6f8';c.fillRect(14,16,w-28,84)
    c.fillStyle='#0b5aa8'
    text('HSL',26,58,40,undefined,'bold');text('Liput · Biljetter',26,88,22,w-52)
    c.fillStyle='#0b1418';c.fillRect(24,122,w-48,170)
    c.fillStyle='#e8f1f7';c.fillRect(32,130,w-64,154)
    // Tickets by zone on the screen.
    for(const [k,ink] of ['#0b84c6','#64be14','#8c4799','#dc0451'].entries()){
      c.fillStyle=ink;c.beginPath();c.roundRect(42+k%2*74,166+Math.floor(k/2)*56,64,46,8);c.fill()
      c.fillStyle='white';text(zones[k],52+k%2*74,196+Math.floor(k/2)*56,20,46,'bold')
    }
    c.fillStyle='#0b2d4d';text('Valitse vyöhykkeet',42,152,17)
    c.fillStyle='#101517';c.fillRect(140,320,60,70);c.fillRect(30,334,84,12)
    c.fillStyle='#f0f3f0';c.fillRect(150,330,40,24)
    c.fillStyle='#64be14';c.fillRect(60,410,106,40)
  })
  const numbers=(list:readonly (readonly [N,string])[])=>{
    for(const [name,n] of list)at(name,SIGN,w=>{
      c.fillStyle='white';c.textAlign='center'
      text(n,w/2,64,66,undefined,'bold')
      c.textAlign='left'
    })
  }
  return {c,at,text,three,way,trains,line,ticketMachine,infoWall,numbers}
}
