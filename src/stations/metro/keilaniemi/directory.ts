import type {Group,Texture} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {fitText,signSymbol} from '../../parts/platforms/wayfinding.js'

export function keilaDirectory(){
  return batchArtwork(1200,480,c=>{
    c.fillStyle='#007abd';c.fillRect(0,0,1200,480)
    c.fillStyle='#f6fbfd';c.fillRect(9,53,658,416);c.fillRect(677,53,513,416)
    c.fillStyle='#fff';c.font='650 28px Manrope,Arial'
    c.fillText('Keilaniemi   Kägeludden',22,37)
    c.fillText('Uloskäynnit   Utgångar',693,37)
    c.fillStyle='#e2e8ec';c.fillRect(26,262,627,104)
    c.fillStyle='#494f5a';c.fillRect(121,276,425,5);c.fillRect(121,347,425,5)
    c.fillStyle='#e75b2e';c.fillRect(135,292,399,45)
    c.fillStyle='#fff';c.font='650 24px Manrope,Arial';c.fillText('Metro',293,324)
    c.lineWidth=15;c.strokeStyle='#1b977f';c.lineJoin='round'
    c.beginPath()
    for(const [x,y] of [[48,155],[93,204],[218,204],[256,314],[412,314],[450,204],[579,204],[624,155]]){
      if(x===48)c.moveTo(x,y)
      else c.lineTo(x,y)
    }
    c.stroke()
    for(const [x,y] of [[183,155],[488,155]]){
      c.beginPath();c.moveTo(x,y);c.lineTo(x,204);c.stroke()
    }
    for(const [x,y] of [[81,179],[215,239],[407,239],[563,179]])signSymbol(c,'lift',x,y,34)
    for(const [i,[letter,fi,sv]] of ([
      ['G','Keilaranta','Kägelstranden'],['B','Keilaportti','Kägelporten'],
      ['A','Keilaniementie','Kägeluddsvägen'],['F','Keilasatama','Kägelhamnen']
    ] as const).entries()){
      const x=[48,183,488,624][i],y=83+i*95
      c.fillStyle='#067eb7'
      c.fillRect(x-25,102,50,53);c.fillRect(705,y,62,61)
      c.textAlign='center';c.fillStyle='#fff';c.font='650 36px Manrope,Arial'
      c.fillText(letter,x,142);c.fillText(letter,736,y+43)
      c.textAlign='left';c.fillStyle='#163952';c.font='650 29px Manrope,Arial'
      c.fillText(fi,788,y+25);c.font='25px Manrope,Arial';c.fillText(sv,788,y+57)
    }
    c.fillStyle='#123953';c.font='650 21px Manrope,Arial'
    c.fillText('← Tapiola   Hagalund',27,404)
    fitText(c,'Itäkeskus   Östra centrum →',342,404,302)
    signSymbol(c,'tram',1095,80,54)
    signSymbol(c,'bus',1095,271,54)
  })
}

export function mountKeilaDirectory(group:Group,map:Texture,place:(p:Point)=>Point,width:number){
  const posts=new Batch(place),board=new Batch(place,map)
  const half=width/2,h=width*.4,bottom=1.42-h/2,top=bottom+h
  posts.box(0,bottom-.043,0,width+.087,h+.086,.11,0x93918c)
  for(const k of [-1,1]){
    posts.box(k*(half+.034),-.18,0,.065,top+.248,.123,0xd1d2d1)
    posts.box(k*(half+.034),.003,0,.17,.025,.165,0x747477)
    const p=(u:number,y:number):Point=>[k*half*u,y,k*.06]
    board.quad(p(-1,bottom),p(1,bottom),p(1,top),p(-1,top),0xffffff)
  }
  const a=posts.finish(group),b=board.finish(group)
  return ()=>{a();b()}
}
