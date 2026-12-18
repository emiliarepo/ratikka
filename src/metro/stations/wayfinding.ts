import type {Batch,Point} from './frame.js'

type Sign=(a:Point,b:Point,h:number,row:number)=>void

// The two decks use opposite approaches. +z always serves eastbound trains
// but it is on the left when approaching from the east (Sörnäinen).
export function arrivalBoards(b:Batch,sign:Sign,diagram:number,x:number,z:number,forward:1|-1){
  const u=x-.108*forward
  const p=(height:number,offset:number):Point=>[u-.012*forward,height,offset]
  for(const k of [-1,1]){
    const d=z+k*2.08,w=d+k*1.615,h=2.866
    b.box(x,2.52,d,.184,.68,3.97,0x292d34)
    b.box(x,3.20,d,.084,.7,.095,0x9ca5a5)
    b.box(u+.016*forward,2.552,w,.03,.591,.565,0x225788)
    const centre=d-k*.25
    sign([u,2.575,centre-1.62*forward],[u,2.575,centre+1.62*forward],.54,k<0?diagram-1:diagram-2)
    b.quad(p(h-.064,w-k*.152),p(h-.064,w+k*.027),p(h+.06,w+k*.027),p(h+.06,w-k*.152),0xf1fbff)
    b.quad(p(h-.129,w-k*.008),p(h,w+k*.172),p(h+.129,w-k*.008),p(h+.129,w-k*.008),0xf1fbff)
  }
}

type Exit=readonly [letters:string,fi:string,sv:string]

const destinations:Record<string,readonly [Exit,Exit?]>={
  '2000102':[['B','Tietotie','Datavägen'],['A','Otaniementie','Otnäsvägen']],
  '2000101':[['B G','Keilaportti','Kägelporten'],['A F','Keilaniementori','Kägeluddstorget']],
  '1000119':[['A','Sotkatie','Dykandsvägen']],
  '1000118':[['A','Gyldénintie','Gyldénsvägen'],['B','Lauttis','Lauttis']],
  '1000101':[['A B','Itämerenkatu','Östersjögatan']],
  '1000102':[['A–C','Salomonkatu','Salomonsgatan'],['D','Narinkka','Narinken']],
  '1000103':[['A–S','Rautatieasema','Järnvägsstation']],
  '1000104':[['A–G','Kaisaniemenkatu','Kajsaniemigatan']],
  '1000105':[['A B','Toinen linja','Andra linjen']],
  '1000106':[['A–E','Hämeentie','Tavastvägen']],
}

export function exitBanks(station:{id:string;entrances:{label:string}[]}):readonly [Exit,Exit?]{
  return destinations[station.id]??[[[...new Set(station.entrances.map(e=>e.label))].join(' '),'','']]
}

export const metroRed='#d91f20'
const signBlue='#0077bb',paper='#f7fbff',ink='#192d40'
type Paint=CanvasRenderingContext2D

export function stationName(c:Paint,y:number,height:number,fi:string,sv:string){
  const university=fi==='Helsingin yliopisto'
  const english=university?'University of Helsinki':fi==='Aalto-yliopisto'?'Aalto University':''
  const parts=[fi,university?'Helsingfors universitet':sv,english].filter(Boolean)
  const gap=32,styles=['bold ','','italic ']
  c.fillStyle=metroRed
  c.fillRect(0,y,1024,height)
  c.fillStyle='white'
  c.textAlign='left'
  c.textBaseline='middle'
  const widths=parts.map((name,i)=>{
    c.font=styles[i]+'100px Arial, sans-serif'
    return c.measureText?.(name)?.width??name.length*53
  })
  const total=widths.reduce((sum,w)=>sum+w,0)
  const scale=Math.min(height*.0077,(982-gap*(parts.length-1))/total)
  let x=(1024-total*scale-gap*(parts.length-1))/2
  parts.forEach((name,i)=>{
    const w=widths[i]*scale
    c.font=styles[i]+Math.round(height*.77)+'px Arial, sans-serif'
    c.fillText(name,x,y+height*.535,w)
    x+=w+gap
  })
}

type Arrow='↑'|'←'|'→'|'↓'

export function exitBoard(c:Paint,y:number,height:number,exit:Exit,arrow:Arrow,x=0,width=1024){
  const [letters,fi,sv]=exit
  const right=arrow==='→',icon=Math.min(height,width*.16),gap=icon*.23
  c.fillStyle=paper
  c.fillRect(x,y,width,height)
  c.fillStyle=signBlue
  const bx=right?x+width-icon:x
  c.fillRect(bx,y,icon,height)
  c.fillStyle='white'
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='bold '+Math.round(height*.87)+'px Arial, sans-serif'
  c.fillText(arrow,bx+icon/2,y+height*.45,icon*.86)
  const start=x+(right?gap:icon+gap)
  const available=width-icon-2*gap
  const split=fi?available*.38:available
  c.fillStyle=ink
  c.textAlign='left'
  function pair(first:string,second:string,at:number,w:number){
    c.font='bold '+Math.round(height*.44)+'px Arial, sans-serif'
    c.fillText(first,at,y+.29*height,w)
    c.font=Math.round(height*.41)+'px Arial, sans-serif'
    c.fillText(second,at,y+.75*height,w)
  }
  pair(letters?'Ulos '+letters:'Ulos','Ut  Exit',right?start+available-split:start,split-gap)
  if(fi)pair(fi,sv,right?start:start+split,available-split-gap)
}

export function hallStrip(c:Paint,y:number,height:number,fi:string,sv:string,letter?:string){
  const half=height*.5
  c.textBaseline='middle'
  c.textAlign='left'
  c.fillStyle=metroRed
  c.fillRect(0,y,1024,half)
  c.fillStyle=paper
  c.fillRect(0,y+half,1024,half)
  c.font='bold '+Math.round(half*.73)+'px Arial, sans-serif'
  const first=Math.min(515,c.measureText?.(fi)?.width??fi.length*half*.37)
  c.fillText(fi,10,y+half*.545,515)
  c.font=Math.round(half*.73)+'px Arial, sans-serif'
  c.fillText(sv,first+34,y+half*.545,972-first)
  c.fillStyle=signBlue
  if(letter){
    c.fillRect(1024-half,y+half,half,half)
    c.fillStyle=paper
    c.textAlign='center'
    c.font='bold '+Math.round(half*.84)+'px Arial'
    c.fillText(letter,1024-half*.5,y+half*1.55,half*.89)
    return
  }
  c.textAlign='center'
  c.font='bold '+Math.round(half*.85)+'px Arial'
  for(const [i,symbol] of ['↑','M','↕','♿︎'].entries()){
    const x=(half+2)*i
    c.fillStyle=i===1?metroRed:signBlue
    c.fillRect(x,y+half,half,half)
    c.fillStyle=paper
    c.fillText(symbol,x+half*.5,y+half*(i?1.54:1.43),half*.87)
  }
}

type Symbol='lift'|'access'|'bus'|'trunk'|'M'|'↑'|'←'|'→'

export function signSymbol(c:Paint,s:Symbol,x:number,y:number,w:number,h:number){
  const bg=s==='M'?metroRed:s==='trunk'?'#f67618':signBlue
  c.fillStyle=bg;c.fillRect(x,y,w,h)
  c.fillStyle=paper
  if(s==='bus'||s==='trunk'){
    c.fillRect(x+.16*w,y+.2*h,.68*w,.6*h)
    for(const k of [.23,.655])c.fillRect(x+k*w,y+.8*h,.115*w,.1*h)
    c.fillStyle=bg;c.fillRect(x+.22*w,y+.28*h,.56*w,.32*h)
    for(const k of [.24,.68])c.fillRect(x+k*w,y+.68*h,.08*w,.064*h)
  }else if(s==='lift'){
    c.fillRect(x+.14*w,y+.31*h,.72*w,.61*h)
    c.fillStyle=bg;c.fillRect(x+.19*w,y+.36*h,.62*w,.51*h)
    c.fillStyle=paper
    for(const u of [.355,.645]){
      c.beginPath();c.arc(x+u*w,y+.465*h,w*.065,0,Math.PI*2);c.fill()
      c.fillRect(x+(u-.075)*w,y+.54*h,.15*w,.17*h)
      c.fillRect(x+(u-.05)*w,y+.69*h,.1*w,.13*h)
      const dir=u<.5?-1:1
      c.fillRect(x+(u-.027)*w,y+.048*h,.054*w,.236*h)
      for(let j=0;j<7;j++)c.fillRect(x+(u-.02*j)*w,y+(.16+dir*(.112-.022*j))*h,(.03+.04*j)*w,.027*h)
    }
  }else{
    c.textAlign='center';c.textBaseline='middle'
    c.font='bold '+Math.round(h*(s==='access'?.8:.89))+'px Arial, sans-serif'
    c.fillText(s==='access'?'♿︎':s,x+w*.5,y+h*(s==='M'?.55:.49),w*.93)
  }
}

export function aaltoDirections(c:Paint,y:number,west:Exit,east:Exit){
  c.fillStyle=paper;c.fillRect(0,y,1024,80)
  for(const [i,[letters,fi,sv]] of [west,east].entries()){
    const right=i===1,dir=right?-1:1
    const icons:Symbol[]=[right?'→':'←','lift','access']
    if(letters==='A')icons.push('trunk','bus')
    const margin=48*icons.length
    icons.forEach((s,j)=>signSymbol(c,s,right?1024-(j+1)*48:j*48,y,46,80))
    const x=right?1024-margin-10:margin+10
    c.fillStyle=ink;c.textBaseline='middle';c.textAlign=right?'right':'left'
    for(const [index,name] of [fi,sv].entries()){
      c.font=(index?'':'bold ')+'32px Arial, sans-serif'
      c.fillText(index?'Ut  Exit':'Ulos '+letters,x,y+21+38*index,78)
      c.fillText(name,x+dir*94,y+21+38*index,391-margin)
    }
  }
}
