import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {signSymbol} from '../stations/wayfinding.js'
import type {PlatformInterior} from '../stations/interior.js'

type Print='terminal'|'health'|'lifts'|'one'|'two'|'narinkka'|'salomonkatu'|'guide'|'blue'|'leaf'|'dusk'|'enamel'

export function graphics({group,frame:{world},line,station}:PlatformInterior){
  const labels:Print[]=['terminal','health','lifts','one','two','narinkka','salomonkatu','guide','blue','leaf','dusk','enamel']
  const height=256
  const map=paint(768,height*labels.length,c=>{
    for(const [i,key] of labels.entries()){
      c.save()
      c.translate(0,height*(labels.length-i-1))
      c.beginPath();c.rect(0,0,768,height);c.clip()
      const rect=(x:number,y:number,w:number,h:number,color:string)=>{
        c.fillStyle=color;c.fillRect(x,y,w,h)
      }
      const text=(s:string,x:number,y:number,px:number,color:string,w=710)=>{
        c.font='bold '+px+'px Arial';c.fillStyle=color;c.fillText(s,x,y,w)
      }
      const white='#fbfbf4',ink='#213245'
      c.textBaseline='middle'
      rect(0,0,768,height,ink)
      if(key==='terminal'){
        rect(0,0,768,height,'#182134')
        c.shadowBlur=22;c.shadowColor='#69d2ff'
        c.textAlign='center'
        text('KAMPPI',384,81,105,white)
        text('H E L S I N K I',384,148,29,white)
        text('Bussiterminaali  Busstation',384,207,49,white)
      }else if(key==='health'){
        rect(0,0,768,height,'#0c1019')
        c.shadowBlur=8;c.shadowColor='#69d2ff'
        text('↑',19,116,190,white,94)
        c.strokeStyle=white;c.lineWidth=4;c.strokeRect(137,44,174,157)
        text('Helsinki',148,88,47,white,148)
        text('Helsingfors',148,154,47,white,149)
        text('Terveys- ja hyvinvointikeskus',343,55,51,white,399)
        text('Central för hälsa och välbefinnande',343,126,51,white,399)
        text('Health and Well-being Centre',343,197,51,white,399)
      }else if(key==='guide'){
        rect(0,0,768,height,'#f2ebd6')
        rect(0,0,768,34,'#067eb9')
        text('Kamppi   Kampen',32,18,26,white)
        rect(48,58,14,174,'#ed5728')
        for(const [j,s] of line.entries()){
          const y=58+174*j/Math.max(1,line.length-1)
          if(s.id===station.id)rect(79,y-4,681,9,'#a8def1')
          rect(41,y-3,28,6,s.id===station.id?ink:'#e7572a')
          text(s.fi,90,y,9,ink,298);text(s.sv,414,y,9,ink,322)
        }
      }else if(key==='blue'||key==='leaf'||key==='dusk'){
        const [bg,a,b,title]=key==='blue'?['#245780','#66aac7','#e8bf7b','MERI']:
          key==='leaf'?['#265652','#779b69','#ecdc9c','KESÄ']:['#772b4e','#db6759','#eeaa63','ILTA']
        rect(0,0,768,height,bg)
        c.fillStyle=b;c.beginPath();c.ellipse(327,104,224,62,0,0,7);c.fill()
        for(let j=0;j<7;j++){
          c.fillStyle=j%2?a:bg;c.beginPath()
          c.ellipse(374+347*Math.sin(j),159+j*17,586,53,.037*Math.cos(j),0,7)
          c.fill()
        }
        c.textAlign='center'
        text(title,384,211,61,white)
        text('H E L S I N K I',384,27,19,white)
      }else if(key==='one'||key==='two'){
        const one=key==='one'
        rect(0,0,768,height,'#151c25');rect(14,15,596,226,'#1c40a4')
        text(one?'Vuosaari / Nordsjö':'Kivenlahti / Stensvik',104,80,54,white,475)
        text(one?'Mellunmäki / Mellungsbacka':'Tapiola / Hagalund',104,177,54,white,475)
        for(const j of [0,1])text('M'+(j+1),28,80+j*97,43,white)
        c.textAlign='center';text(one?'1':'2',685,128,141,white)
      }else if(key==='enamel'){
        rect(0,0,768,128,'#dd331d');rect(0,128,768,128,white)
        text('Kamppi   Kampen',28,70,100,white)
        text('Helsinki   Helsingfors',28,194,71,ink)
      }else{
        const ac=key==='salomonkatu',lift=key==='lifts'
        rect(0,0,768,height,'#f4f4e9')
        signSymbol(c,lift?'lift':'↑',0,0,180,256)
        c.textAlign='left'
        if(key==='narinkka'||key==='salomonkatu'){
          text(ac?'Ulos  A B C':'Ulos  D',205,69,77,ink,501)
          text(ac?'Salomonkatu':'Narinkka',205,185,69,ink,508)
        }else{
          text('Hissi   Hiss',204,55,61,ink,431)
          text('Ulos    Ut    Exit',204,168,61,ink,530)
        }
      }
      c.restore()
    }
  })
  const prints=new Batch(world,map)
  function print(key:Print,a:Point,b:Point,h:number){
    prints.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,.985/labels.length,(labels.indexOf(key)+.0075)/labels.length)
  }
  return {print,finish(){
    const free=prints.finish(group)
    return ()=>{free();map.dispose()}
  }}
}
export type PrintPanel=ReturnType<typeof graphics>['print']
