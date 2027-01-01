import {dice,type Box,type Dice} from './hall-kit.js'

/** Pictures on the walls of the west wing, all drawn here: murals of the city, small paintings, posters and lists. */
type Paint=(c:CanvasRenderingContext2D,box:Box)=>void
const skies=[['#f3b26b','#e9798a'],['#8cc6d9','#f1e3b4'],['#33406f','#d97a86']] as const
const fronts=['#d8573f','#e9a53b','#3f7f86','#f0e2c0','#6d5a8c','#8fb36b','#c98a9a','#2f5f8c'] as const

function house(c:CanvasRenderingContext2D,x:number,w:number,floor:number,tall:number,d:Dice){
  c.fillStyle=d.pick(fronts)
  c.fillRect(x,floor-tall,w,tall)
  c.fillStyle='rgba(40,28,44,.75)'
  c.beginPath();c.moveTo(x-2,floor-tall);c.lineTo(x+w/2,floor-tall-8-d.next()*16);c.lineTo(x+w+2,floor-tall);c.fill()
  for(let y=floor-tall+7;y<floor-10;y+=13)for(let k=x+5;k<x+w-6;k+=11){
    c.fillStyle=d.next()<.5?'#ffe39a':'rgba(30,30,60,.55)'
    c.fillRect(k,y,5,7)
  }
}
/** The city as a painter with a broad brush sees it. A `fine` picture has so many times the pixels and shows the same houses. */
export const mural=(seed:number,fine=1):Paint=>(c,[,,across,down])=>{
  const w=across/fine,h=down/fine
  c.scale(fine,fine)
  const d=dice(seed),[top,low]=skies[seed%3],sky=c.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,top);sky.addColorStop(1,low)
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  c.fillStyle='rgba(255,244,214,.9)';c.beginPath();c.arc(w*(.2+.6*d.next()),h*.3,h*.12,0,7);c.fill()
  for(let i=0;i<9;i++){
    c.fillStyle='rgba(255,255,255,'+(.1+.16*d.next())+')'
    c.beginPath();c.ellipse(d.next()*w,h*(.1+.4*d.next()),40+60*d.next(),5+9*d.next(),0,0,7);c.fill()
  }
  for(const [floor,least] of [[.74,.2],[.88,.26]] as const)for(let x=-10;x<w;){const b=26+34*d.next();house(c,x,b,h*floor,h*(least+.26*d.next()),d);x+=b+1}
  c.fillStyle='#35424f';c.fillRect(0,h*.88,w,h*.12)
  // A tram runs along the foot of the picture.
  const x=w*(.15+.45*d.next()),y=h*.8
  c.fillStyle='#2f7a45';c.fillRect(x,y,w*.3,h*.12);c.fillStyle='#f2dc8a';c.fillRect(x,y+h*.015,w*.3,h*.045)
  c.fillStyle='#22313a';for(let i=0;i<7;i++)c.fillRect(x+6+i*w*.042,y+h*.018,w*.03,h*.04)
  c.strokeStyle='rgba(30,30,40,.6)';c.lineWidth=1.4
  for(let i=0;i<8;i++){const a=d.next()*w,b=h*(.08+.3*d.next());c.beginPath();c.moveTo(a-6,b-3);c.lineTo(a,b);c.lineTo(a+6,b-3);c.stroke()}
  // Dry brush over everything takes the edge off.
  for(let i=0;i<240;i++){c.fillStyle=d.next()<.5?'rgba(255,248,230,.05)':'rgba(40,20,40,.05)';c.fillRect(d.next()*w,d.next()*h,20+50*d.next(),1.5)}
}
/** Small paintings of a museum that anybody may fill: landscapes, faces of houses, circles and lines. */
export const painting=(seed:number):Paint=>(c,[,,w,h])=>{
  const d=dice(seed+40),kind=seed%4
  c.fillStyle=['#e8dcc4','#23313d','#d9c7b8','#efe9dc'][kind];c.fillRect(0,0,w,h)
  if(kind===0)for(let i=0;i<6;i++){
    c.fillStyle=['#a9c0c4','#7f9aa0','#5d7d79','#4a6a58','#38533f','#26392c'][i]
    c.beginPath();c.moveTo(0,h)
    for(let x=0;x<=w;x+=w/12)c.lineTo(x,h*(.25+i*.12)+h*.1*Math.sin(x*.02+i*2+seed)*d.next())
    c.lineTo(w,h);c.fill()
  }else if(kind===1)for(let i=0;i<26;i++){
    c.strokeStyle=d.pick(fronts);c.lineWidth=2+9*d.next()
    c.beginPath();c.arc(d.next()*w,d.next()*h,10+60*d.next(),d.next()*6,d.next()*6);c.stroke()
  }else if(kind===2)for(let i=0;i<5;i++){
    c.fillStyle=d.pick(fronts);c.fillRect(w*(.06+i*.18),h*(.2+.3*d.next()),w*.15,h)
  }else for(let i=0;i<60;i++){
    c.fillStyle='rgba(30,30,34,'+(.2+.6*d.next())+')';c.fillRect(w*.2+i*w*.01,h*(.2+.2*d.next()),w*.006,h*(.2+.4*d.next()))
  }
}
const lines=['A','E','I','K','L','P','U','X','Y'],towns=['Tampere','Turku','Oulu','Joensuu','Kuopio','Vaasa','Pori','Jyväskylä','Rovaniemi','Mikkeli','Lahti','Kouvola','Riihimäki','Hämeenlinna','Kirkkonummi','Lentoasema','Kerava','Leppävaara','Järvenpää','Karjaa'] as const
/** A printed timetable in two columns: the time, where the train goes and its track. It reads from two steps away. The trains are ours. */
export const timetable=(title:string,ink:string,seed:number,hour=12):Paint=>(c,[,,w,h])=>{
  const d=dice(seed),head=h*.125,rows=12,row=(h-head*1.62)/rows
  c.fillStyle='#f7f5ee';c.fillRect(0,0,w,h);c.fillStyle=ink;c.fillRect(0,0,w,head)
  c.fillStyle='#fff';c.textAlign='left';c.font='600 '+Math.round(head*.56)+'px Arial';c.fillText(title,w*.02,head*.7,w*.96)
  let minutes=hour*60+3
  for(let k=0;k<2;k++){
    const x=w*(.02+k*.5),wide=w*.46
    c.fillStyle='#5b616b';c.font=Math.round(head*.24)+'px Arial'
    for(const [word,at] of [['Aika',0],['Juna',.2],['Asema',.34],['Raide',.88]] as const)c.fillText(word,x+wide*at,head*1.4)
    for(let i=0;i<rows;i++){
      const y=head*1.55+i*row,long=d.next()<.4
      minutes+=2+Math.floor(d.next()*7)
      if(i%2===0){c.fillStyle='#e6e9ee';c.fillRect(x-w*.006,y,wide+w*.012,row)}
      c.fillStyle='#1b1e24';c.font='700 '+Math.round(row*.62)+'px Arial'
      c.fillText(String(Math.floor(minutes/60)%24).padStart(2,'0')+'.'+String(minutes%60).padStart(2,'0'),x,y+row*.74)
      c.fillStyle=long?'#a03a2a':'#2f6a45';c.font='600 '+Math.round(row*.5)+'px Arial'
      c.fillText(long?'IC '+(20+Math.floor(d.next()*160)):d.pick(lines),x+wide*.2,y+row*.71,wide*.125)
      c.fillStyle='#1b1e24';c.font=Math.round(row*.6)+'px Arial'
      c.fillText(d.pick(long?towns.slice(0,10):towns.slice(10)),x+wide*.34,y+row*.74,wide*.5)
      c.font='700 '+Math.round(row*.62)+'px Arial';c.fillText(String(1+Math.floor(d.next()*19)),x+wide*.9,y+row*.74)
    }
  }
}
export const poster=(words:readonly [string,string],back:string,ink:string,seed:number):Paint=>(c,[,,w,h])=>{
  const d=dice(seed)
  c.fillStyle=back;c.fillRect(0,0,w,h)
  for(let i=0;i<7;i++){c.fillStyle='rgba(255,255,255,'+.12*d.next()+')';c.beginPath();c.arc(d.next()*w,d.next()*h,h*.4*d.next(),0,7);c.fill()}
  // A printed edge with round corners.
  c.strokeStyle=ink;c.globalAlpha=.55;c.lineWidth=2;c.beginPath();c.roundRect(w*.03,h*.05,w*.94,h*.9,h*.07);c.stroke();c.globalAlpha=1
  c.fillStyle=ink;c.textAlign='center';c.font='700 '+Math.round(h*.2)+'px Arial';c.fillText(words[0],w/2,h*.48,w-24)
  c.font='400 '+Math.round(h*.11)+'px Arial';c.fillText(words[1],w/2,h*.7,w-24)
}
/** A sign: white on the blue of the railway, or other colours for a shop. */
export const lettering=(text:string,back='#14305c',ink='#ffffff',size=.62):Paint=>(c,[,,w,h])=>{
  c.fillStyle=back;c.fillRect(0,0,w,h)
  c.fillStyle=ink;c.font='600 '+Math.round(h*size)+'px Arial';c.textAlign='center';c.fillText(text,w/2,h*(.5+size*.36),w-20)
}
/** The high painting of the eastern restaurant: rock and old pines over a long lake with islands, in our own hand. */
export const lakeland:Paint=(c,[,,w,h])=>{
  const d=dice(77),sky=c.createLinearGradient(0,0,0,h*.5)
  sky.addColorStop(0,'#8fb0bf');sky.addColorStop(.7,'#dfd6b4');sky.addColorStop(1,'#efdba6')
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  for(let i=0;i<46;i++){c.fillStyle='rgba(255,247,226,'+(.06+.12*d.next())+')';c.beginPath();c.ellipse(d.next()*w,h*.32*d.next(),w*(.04+.1*d.next()),h*.016,-.05,0,7);c.fill()}
  const ridge=(y:number,rise:number,ink:string,k:number)=>{
    c.fillStyle=ink;c.beginPath();c.moveTo(0,h)
    for(let x=0;x<=w;x+=w/90)c.lineTo(x,y*h-rise*h*(.5+.5*Math.sin(x/w*k+k))-h*.008*d.next())
    c.lineTo(w,h);c.fill()
  }
  ridge(.42,.06,'#8aa3a4',5);ridge(.45,.05,'#6d8b8a',8)
  c.fillStyle='#b9cbc6';c.fillRect(0,h*.45,w,h*.3)
  for(let i=0;i<170;i++){c.fillStyle=d.next()<.6?'rgba(240,226,184,.22)':'rgba(70,100,110,.2)';c.fillRect(d.next()*w,h*(.45+.28*d.next()),w*(.02+.09*d.next()),h*.004)}
  for(let i=0;i<11;i++){
    const x=w*d.next(),y=h*(.48+.17*d.next()),b=w*(.03+.08*d.next())
    c.fillStyle='#45614f';c.beginPath();c.ellipse(x,y,b,h*.012,0,Math.PI,0);c.fill()
    for(let k=-b*.8;k<b*.8;k+=w*.007){const t=h*(.012+.016*d.next());c.beginPath();c.moveTo(x+k,y-t);c.lineTo(x+k+w*.004,y);c.lineTo(x+k-w*.004,y);c.fill()}
  }
  ridge(.72,.07,'#4d6b48',4);ridge(.8,.1,'#3a5539',3)
  // Pale rock in the foreground.
  for(let i=0;i<60;i++){const x=w*d.next(),y=h*(.84+.18*d.next());c.fillStyle=d.pick(['#b8b0a0','#9d9688','#cfc7b4','#7f7b72']);c.beginPath();c.ellipse(x,y,w*(.03+.06*d.next()),h*(.01+.025*d.next()),-.12,0,7);c.fill()}
  for(const [x,tall,lean] of [[.09,.78,.02],[.2,.6,-.012],[.83,.7,-.02],[.94,.85,.01]] as const){
    c.strokeStyle='#8a4f32';c.lineWidth=w*.011;c.beginPath();c.moveTo(x*w,h);c.quadraticCurveTo((x+lean)*w,h*(1-tall/2),(x+lean*2)*w,h*(1-tall));c.stroke()
    for(let i=0;i<150;i++){const t=.4+.62*d.next(),b=w*.075*(1.25-t);c.fillStyle=d.pick(['#26402c','#34553a','#4b6b41','#1f3325']);c.beginPath();c.ellipse((x+lean*2*t)*w+(d.next()*2-1)*b,h*(1-tall*t)+h*.03*(d.next()-.5),w*.018*(.5+d.next()),h*.009,0,0,7);c.fill()}
  }
  for(let i=0;i<900;i++){c.fillStyle=d.next()<.5?'rgba(255,240,200,.05)':'rgba(30,40,30,.06)';c.fillRect(d.next()*w,d.next()*h,w*.03*d.next(),2)}
}
/** Chalk on a tall board. The cell is wide, so the letters are drawn narrow and stand right once they hang. */
export const chalk=(lines:readonly string[],back:string,ink:string,tall=1.76):Paint=>(c,[,,w,h])=>{
  const wide=h/tall,d=dice(lines[0].length)
  c.fillStyle=back;c.fillRect(0,0,w,h);c.scale(w/wide,1)
  c.fillStyle=ink;c.textAlign='center'
  lines.forEach((text,i)=>{
    c.font=(i?'400 ':'700 ')+Math.round(h*(i?.075:.115))+'px Georgia'
    c.fillText(text,wide/2,h*(.2+i*.7/lines.length),wide*.86)
  })
  c.globalAlpha=.16;for(let i=0;i<40;i++)c.fillRect(d.next()*wide,d.next()*h,wide*.16*d.next(),1)
}
