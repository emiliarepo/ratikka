import {paint,signPanels} from '../../parts/platforms/finishes.js'
import {exitBanks,exitBoard,fitText,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import type {Batch,Point,Station} from '../../parts/platforms/frame.js'

export function endSigns(station:Station){
  const [west,east]=exitBanks(station)
  return signPanels<{campus:boolean;lift:boolean}>((c,{campus,lift},height)=>{
    const h=height/2,exit=campus?east!:west
    stationName(c,0,h,station.fi,station.sv,1024,undefined,false,!lift)
    c.fillStyle='#fffcf4'
    c.fillRect(0,h,1024,h)
    const w=lift?625:486
    exitBoard(c,h,h,exit,'↑',0,w,h,lift?true:'escalator')
    signSymbol(c,'escapeUp',w,h,h)
    signSymbol(c,'escape',w+h,h,h)
    if(lift)signSymbol(c,'access',w+2*h,h,h)
  })
}

export function aaltoSigns(door:'A'|'B'){
  return signPanels<number>((c,row,h)=>{
    const campus=door==='A'
    const text=(s:string,x:number,y:number,px:number,w:number)=>{
      c.font='600 '+px+'px Manrope,Arial,sans-serif'
      fitText(c,s,x,y,w)
    }
    c.textAlign='left'
    c.textBaseline='middle'
    if(row===0)return hallStrip(c,0,h,'Aalto-yliopisto','Aalto-universitetet')
    if(row===14){
      c.fillStyle='#009c59';c.fillRect(0,0,1024,h)
      signSymbol(c,'escapeUp',.455*h,0,h)
      signSymbol(c,'escape',1024-1.455*h,0,h)
      return
    }
    if(row===13){
      stationName(c,0,h/2,'Aalto-yliopisto','Aalto-universitetet',1024,undefined,true,false)
      c.fillStyle='#fffcf4';c.fillRect(0,h/2,1024,h/2)
      return
    }
    if(row===12){
      c.fillStyle='#e84828';c.fillRect(0,0,1024,h)
      c.fillStyle='#fff'
      text('Metro    Aalto-yliopisto    Aalto-universitetet',27,h*.086,h*.075,962)
      for(const [i,line,fi,sv] of [[0,'M1','Kivenlahti','Stensvik'],[1,'M2','Tapiola','Hagalund'],
        [2,'M1','Vuosaari','Nordsjö'],[3,'M2','Mellunmäki','Mellungsbacka']] as const){
        const y=(.184+i*.191)*h
        c.fillStyle='#f3f8fc';c.fillRect(21,y,982,h*.18)
        c.fillStyle='#e74b27';c.fillRect(47,y+12,141,h*.18-24)
        c.fillStyle='white';text(line,68,y+h*.09,h*.104,103)
        c.fillStyle='#143952'
        text(fi,221,y+h*.09,h*.09,349)
        text(sv,601,y+h*.09,h*.079,384)
      }
      return
    }
    if(row===10||row===11){
      const size=h/2
      stationName(c,0,size,'Aalto-yliopisto','Aalto-universitetet',1024,undefined,false,false)
      c.fillStyle='#fffcf4';c.fillRect(0,size,1024,size)
      if(row===10){
        for(const [i,s] of (['↑','M','lift','access'] as const).entries())signSymbol(c,s,i*size,size,size)
        c.fillStyle='#192d38'
        text('Laituri   Plattform   Platform',4.24*size,size*1.52,size*.54,970-4.24*size)
      }else{
        exitBoard(c,size,size,['B','Tietotie','Datavägen'],'↑',0,1024-size*4.2,size,true)
        for(const [i,s] of (['escapeUp','escape','↑','access'] as const).entries())
          signSymbol(c,s,1024-(4-i)*size,size,size)
      }
    }else if(row===1){
      c.fillStyle='#f6fafb';c.fillRect(0,0,1024,h)
      signSymbol(c,'↑',0,0,h);signSymbol(c,'M',h,0,h)
      c.fillStyle='#122933'
      text('Laituri   Plattform   Platform',2*h+20,h*.51,h*.43,990-2*h)
    }else if(row===2){
      stationName(c,0,h/2,'Aalto-yliopisto','Aalto-universitetet')
      exitBoard(c,h/2,h/2,[door,campus?'Otaniementie':'Tietotie',campus?'Otnäsvägen':'Datavägen'],'↑')
    }else if(row===3){
      c.fillStyle='#007ac3';c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      text('Liput   Biljetter   Tickets',36,h*.51,h*.6,929)
    }else if(row===4){
      c.fillStyle='#272e35';c.fillRect(0,0,1024,h)
      signSymbol(c,'access',0,0,h)
      c.fillStyle='#fff'
      text('WC',h+12,h*.52,h*.56,143)
      text('Esteetön   Tillgänglig   Accessible',h+177,h*.52,h*.33,825-h)
    }else if(row===5){
      c.fillStyle='#cd2625';c.fillRect(0,0,1024,h/2)
      c.fillStyle='#ebeae8';c.fillRect(0,h/2,1024,h/2)
      for(const x of [154,474,800]){
        c.fillStyle='#087ab8';c.fillRect(x-h*.375,h*.5,h*.75,h*.5)
        c.fillStyle='#fff';text('WC',x-h*.303,h*.76,h*.32,h*.61)
      }
    }else if(row===9){
      c.fillStyle='#135788';c.fillRect(0,0,1024,h)
      c.fillStyle='#e6f4fb'
      text('Voimassa oleva lippu',40,h*.24,h*.28,940)
      text('Giltig biljett',40,h*.53,h*.24,940)
      text('Valid ticket',40,h*.8,h*.24,940)
    }else if(row===8){
      c.fillStyle='#24303a';c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      text('WC',353,h*.5,h*.68,327)
    }else{
      c.fillStyle='#cd2625';c.fillRect(0,0,1024,h/2)
      c.fillStyle='#ebeae8';c.fillRect(0,h/2,1024,h/2)
    }
  })
}

export function ticketReader(b:Batch,s:number,d:number){
  const box=b.box.bind(b)
  for(let i=0;i<12;i++){
    const p=(j:number,y:number,r:number):Point=>[s+r*Math.cos(j*Math.PI/6),y,d+r*Math.sin(j*Math.PI/6)]
    const lit=(j:number)=>.4+.84*Math.cos(j*Math.PI/3+.28)**6+.17*Math.sin(j)
    const a=lit(i),z=lit(i+1)
    b.quad(p(i,0,.115),p(i+1,0,.115),p(i+1,.91,.115),p(i,.91,.115),0xb5b7b7,[.76*a,.76*z,z,a])
    b.quad(p(i,.91,.115),p(i+1,.91,.115),p(i+1,.92,.032),p(i,.92,.032),0xe5e6e3)
  }
  box(s,.918,d,.065,.185,.07,0xcecec7)
  box(s,1.05,d,.162,.302,.232,0x194979)
  for(const k of [-1,1]){
    box(s+.084*k,1.09,d,.015,.24,.209,0x17232f)
    box(s+.093*k,1.205,d,.01,.097,.18,0xc1f2ff)
    box(s+.097*k,1.114,d,.012,.059,.067,0x219cd8)
    box(s+.101*k,1.318,d,.008,.015,.186,0x75ebb4)
  }
  box(s+.002,1.35,d,.167,.016,.235,0x215580)
}

export function directoryPanel(b:Batch,labels:ReturnType<typeof aaltoSigns>,s:number,d:number,row:number,width:number,y:number,h:number){
  const k=Math.sign(d),v=d-.022*k,w=width*k/2
  b.box(s,y-.044,d,width+.08,h+.088,.04,0x292a2d)
  const p=(u:number,z:number):Point=>[s+u,z,v]
  labels.face(p(w,y),p(-w,y),h,row)
}

export function hallMap(){
  return paint(768,448,c=>{
    c.fillStyle='#f6fafb';c.fillRect(0,0,768,448)
    c.fillStyle='#087ab8';c.fillRect(0,0,768,53)
    c.font='bold 28px Arial';c.fillStyle='#fff';fitText(c,'Aalto-yliopisto    Aalto-universitetet',22,37,704)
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
