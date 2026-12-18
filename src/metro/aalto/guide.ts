import {paint} from '../stations/finishes.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import type {Batch,Point} from '../stations/frame.js'

export function aaltoSigns(door:'A'|'B'){
  return paint(1024,640,c=>{
    const campus=door==='A'
    hallStrip(c,0,128,'Aalto-yliopisto','Aalto-universitetet')
    stationName(c,0,64,'Aalto-yliopisto','Aalto-universitetet')
    c.fillStyle='#f6fafb';c.fillRect(0,128,1024,128)
    signSymbol(c,'↑',0,128,124,128);signSymbol(c,'M',126,128,124,128)
    c.fillStyle='#122933';c.textAlign='left';c.font='bold 56px Arial'
    c.fillText('Laituri   Plattform   Platform',276,197,710)
    stationName(c,256,64,'Aalto-yliopisto','Aalto-universitetet')
    exitBoard(c,320,64,[door,campus?'Otaniementie':'Tietotie',campus?'Otnäsvägen':'Datavägen'],'↑')
    c.fillStyle='#007ac3';c.fillRect(0,384,1024,128)
    c.fillStyle='white';c.font='bold 80px Arial';c.fillText('Liput   Biljetter   Tickets',36,452,929)
    c.fillStyle='#272e35';c.fillRect(0,512,1024,128)
    signSymbol(c,'access',4,514,126,124)
    c.fillStyle='#fff';c.textAlign='left';c.font='bold 68px Arial'
    c.fillText('WC',154,578)
    c.font='41px Arial';c.fillText('Esteetön   Tillgänglig   Accessible',339,579,648)
  })
}

export function ticketReader(b:Batch,s:number,d:number){
  const box=b.box.bind(b)
  box(s,0,d,.42,.032,.42,0x47464b)
  box(s,.031,d,.137,1.061,.144,0xcccbbe)
  box(s,1.05,d,.162,.302,.232,0x194979)
  for(const k of [-1,1]){
    box(s+.084*k,1.09,d,.015,.24,.209,0x17232f)
    box(s+.093*k,1.205,d,.01,.097,.18,0x6593ae)
    box(s+.097*k,1.114,d,.012,.059,.145,0x0577ac)
    box(s+.101*k,1.318,d,.008,.015,.186,0x75ebb4)
  }
  box(s+.002,1.35,d,.167,.016,.235,0x215580)
}

export function directoryPanel(b:Batch,labels:Batch,s:number,d:number,row:number,width:number,y:number,h:number){
  const k=Math.sign(d),v=d-.022*k,w=width*k/2
  b.box(s,y-.044,d,width+.08,h+.088,.04,0x292a2d)
  const p=(u:number,z:number):Point=>[s+u,z,v]
  labels.quad(p(w,y),p(-w,y),p(-w,y+h),p(w,y+h),0xffffff,undefined,1,.195,1-(row+1)/5+.002)
}

export function hallMap(){
  return paint(768,448,c=>{
    c.fillStyle='#f6fafb';c.fillRect(0,0,768,448)
    c.fillStyle='#087ab8';c.fillRect(0,0,768,53)
    c.font='bold 28px Arial';c.fillStyle='#fff';c.fillText('Aalto-yliopisto    Aalto-universitetet',22,37,704)
    const route=[[68,128],[110,114],[183,181],[292,226],[337,248],[537,248],[590,228],[660,187],[706,133]]
    c.fillStyle='#dedfdf';c.fillRect(50,232,679,58)
    const stroke=(colour:string,w:number)=>{
      c.lineWidth=w;c.lineJoin='round';c.strokeStyle=colour
      c.beginPath();route.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()
    }
    stroke('#fff',43);stroke('#65717b',29);stroke('#00a2b3',18)
    c.fillStyle='#f15d25';c.fillRect(322,229,205,44)
    c.font='bold 23px Arial';c.fillStyle='#fff';c.fillText('Metro',391,260)
    c.fillStyle='#094976';c.font='bold 19px Arial'
    c.fillText('← Tapiola   Hagalund',331,211)
    c.fillText('Itäkeskus   Östra centrum →',322,297)
    for(const [x,y,text] of [[33,89,'B'],[684,97,'A']] as const){
      c.fillStyle='#076ca7';c.fillRect(x,y,44,44)
      c.font='bold 31px Arial';c.fillStyle='#fff';c.fillText(text,x+11,y+34)
    }
    c.fillStyle='#103a5b';c.font='bold 24px Arial'
    c.fillText('Tietotie',19,169);c.fillText('Otaniementie',549,90)
    for(const [x,y] of [[86,116],[188,194],[274,246],[585,217],[652,169],[677,131]]){
      signSymbol(c,'lift',x,y,29,29)
    }
    c.fillStyle='#fff';c.fillRect(12,304,744,132)
    for(const [j,l] of ['B    Tietotie    Datavägen','A    Otaniementie    Otnäsvägen'].entries()){
      c.fillStyle='#0580b6';c.fillRect(30,320+54*j,8,35)
      c.fillStyle='#14364e';c.font='bold 29px Arial';c.fillText(l,55,349+54*j)
    }
  })
}
