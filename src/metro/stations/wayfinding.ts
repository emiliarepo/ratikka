import type {Batch,Point} from './frame.js'

import {metroRed,signBlue,signSymbol,type SignSymbol,type Arrow,type Connection} from './symbols.js'
export {metroRed,signSymbol} from './symbols.js'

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

type Exit=readonly [letters:string,fi:string,sv:string,connections?:readonly Connection[],access?:'escalator'|'lift']
type Paint=CanvasRenderingContext2D
const paper='#f9fbff',ink='#101419'
const destinations:Record<string,readonly [Exit,Exit?]>={
  '2000107':[['A-C','Meritie, Finnoonsilta','Sjövägen, Finnobron']],
  '2000108':[['A','Kaitaantie','Kaitansvägen']],
  '2000109':[['C','Yläkartanontie','Övergårdsvägen'],['A, B','Soukantori · Soukantie','Sökötorget · Sökövägen']],
  '2000104':[['A, B','Jousenpuisto','Bågparken',['bus']],['C','Urheilupuisto','Idrottsparken']],
  '2000105':[['A, C','Niitty','Niitty',[],'escalator'],['A, C','Niitty','Niitty',[],'lift']],
  '2000106':[['D, E','Suomenlahdentie','Finnviksvägen'],['A-C','Iso Omena','Iso Omena',['bus']]],
  '2000102':[['B','Tietotie','Datavägen'],['A','Otaniementie','Otnäsvägen',['trunk','bus']]],
  '2000101':[['B, G','Keilaranta','Kägelstranden',['tram']],['A, F','Keilasatama','Kägelhamnen']],
  '1000119':[['A','Sotkatie','Dykandsvägen']],
  '1000118':[['A','Gyldénintie','Gyldénsvägen'],['B','Lauttis','Lauttis']],
  '1000101':[['A-B','Itämerenkatu','Östersjögatan']],
  '1000102':[['A-C','Salomonkatu','Salomonsgatan'],['D','Narinkka','Narinken']],
  '1000103':[['A-S','Rautatieasema','Järnvägsstation',['rail']]],
  '1000104':[['A-G','Kaisaniemenkatu','Kajsaniemigatan']],
  '1000105':[['A','Toinen linja','Andra linjen'],['B','Porthaninkatu','Porthansgatan']],
  '1000106':[['A-E','Hämeentie','Tavastvägen']],
  '1000108':[['A','Ukko-Pekan porras','Ukko-Pekkas trappstig']],
  '1000109':[['C','Hertta','Hertta'],['A-B','Hiihtomäentie','Skidbacksvägen']],
  '1000110':[['A-B','Siilitie','Igelkottsvägen']],
}

export function exitBanks(station:{id:string;entrances:{label:string}[]}):readonly [Exit,Exit?]{
  return destinations[station.id]??[[[...new Set(station.entrances.map(e=>e.label))].join(', '),'','']]
}

const styles=['650 ','450 ','italic 450 ']
function lettering(c:Paint,size:number,style:number){
  c.font=styles[style]+size.toFixed(2)+'px Manrope,Arial,sans-serif'
}
export function fitText(c:Paint,text:string,x:number,y:number,width:number){
  const measured=c.measureText?.(text)?.width
  if(!measured||measured<=width)return c.fillText(text,x,y)
  const font=c.font
  c.font=font.replace(/([\d.]+)px/,(_,px:string)=>(Number(px)*width/measured).toFixed(2)+'px')
  c.fillText(text,x,y)
  c.font=font
}

function measure(c:Paint,name:string,size:number){
  return c.measureText?.(name)?.width||name.length*.54*size
}
export function stationName(c:Paint,y:number,height:number,fi:string,sv:string,width=1024,aspect=width/height,centred=false,withEnglish=true){
  const university=fi==='Helsingin yliopisto'
  const english=university?'University of Helsinki':fi==='Aalto-yliopisto'?'Aalto University':
    fi==='Rautatientori'?'Central Railway Station':''
  const parts=[fi,university?'Helsingfors universitet':sv,withEnglish?english:''].filter(Boolean)
  const unit=width/aspect,gap=unit*.58,size=unit*.746
  c.save()
  c.translate(0,y)
  c.scale(1,height/unit)
  c.fillStyle=metroRed
  c.fillRect(0,0,width,unit)
  c.fillStyle='white'
  c.textAlign='left'
  c.textBaseline='alphabetic'
  const widths=parts.map((name,i)=>{
    lettering(c,size,i)
    return measure(c,name,size)
  })
  const total=widths.reduce((sum,w)=>sum+w,0)
  const scale=Math.min(1,(width-unit*.5-gap*(parts.length-1))/total)
  let x=centred?(width-scale*total-gap*(parts.length-1))/2:unit*.25
  parts.forEach((name,i)=>{
    const w=widths[i]*scale
    lettering(c,size*scale,i)
    c.fillText(name,x,unit*(.5+.27*scale))
    x+=w+gap
  })
  c.restore()
}

function exitLetters(s:string){
  const letters=s.replace(/–/g,'-').split(' ')
  if(letters.length===1||!letters.every(l=>/^[A-Z]$/.test(l)))return letters.join(' ')
  const groups:string[]=[]
  for(let i=0;i<letters.length;i++){
    const first=letters[i]
    while(i+1<letters.length&&letters[i+1].charCodeAt(0)===letters[i].charCodeAt(0)+1)i++
    groups.push(first===letters[i]?first:first+'-'+letters[i])
  }
  return groups.join(', ')
}

export function exitBoard(c:Paint,y:number,height:number,exit:Exit,arrow:Arrow,x=0,width=1024,cell=height,withAccess:boolean|'escalator'|'lift'=false){
  if(Math.abs(cell-height)>.001){
    c.save()
    c.translate(0,y)
    c.scale(1,height/cell)
    exitBoard(c,0,cell,exit,arrow,x,width,cell,withAccess)
    c.restore()
    return
  }
  const [letters,fi,sv,connections=[]]=exit
  const right=arrow==='→',icons:SignSymbol[]=[arrow,...(withAccess==='escalator'?['escalator'] as const:withAccess?['lift','access'] as const:[]),...connections]
  const icon=Math.min(cell,width/(icons.length+3.4)),pad=icon*.2
  c.fillStyle=paper
  c.fillRect(x,y,width,height)
  icons.forEach((s,j)=>signSymbol(c,s,x+(right?width-icon*(j+1):icon*j),y+(height-icon)/2,icon*.986,icon))
  const start=x+(right?0:icons.length*icon)+pad,available=width-icons.length*icon-2*pad
  const size=height*.37
  const title=letters?'Ulos '+exitLetters(letters):'Ulos'
  c.fillStyle=ink
  c.textAlign=right?'right':'left'
  c.textBaseline='alphabetic'
  const top=y+height*107/240,base=y+height*199/240
  lettering(c,size,0)
  const column=Math.min(fi?available*.47:available,Math.max(measure(c,title,size),icon*1.35))
  const margin=start+(right?available:0)
  fitText(c,title,margin,top,column)
  lettering(c,size,1)
  const ut=measure(c,'Ut',size)
  lettering(c,size,2)
  const en=measure(c,'Exit',size)
  const half=Math.min(1,column/(ut+en+pad*.56))
  fitText(c,'Exit',right?margin:margin+(ut+pad*.56)*half,base,en*half)
  lettering(c,size,1)
  fitText(c,'Ut',right?margin-(en+pad*.56)*half:margin,base,ut*half)
  if(fi){
    const space=column+icon*.42,cap=available-space
    const dest=margin+(right?-space:space)
    lettering(c,size,0)
    fitText(c,fi,dest,top,cap)
    lettering(c,size,1)
    fitText(c,sv,dest,base,cap)
  }
}

export function platformStrip(c:Paint,y:number,height:number,first:Exit,second:Exit|undefined,reverse:boolean,width=1024,aspect=10){
  const cell=width/(aspect*2)
  if(second){
    const left=reverse?second:first,right=reverse?first:second
    exitBoard(c,y,height,left,'←',0,width/2,cell,left[4]??true)
    exitBoard(c,y,height,right,'→',width/2,width/2,cell,right[4]??true)
  }else exitBoard(c,y,height,first,reverse?'→':'←',0,width,cell,true)
}

export function liftPair(c:Paint,h:number,fi:string,sv:string){
  const cell=h*.5
  stationName(c,0,cell,fi,sv,1024,undefined,false,false)
  c.fillStyle='#fffcf4'
  c.fillRect(0,cell,1024,cell)
  for(const mid of [256,768]){
    signSymbol(c,'M',mid-1.5*cell,cell,cell)
    signSymbol(c,'lift',mid-.5*cell,cell,cell)
    signSymbol(c,'access',mid+.5*cell,cell,cell)
  }
  signSymbol(c,'escape',1024-cell,cell,cell)
}

export function hallStrip(c:Paint,y:number,height:number,fi:string,sv:string,letter?:string,
                          options:{lift?:boolean;shelter?:boolean}={}){
  const half=height*.5
  if(letter){
    signSymbol(c,'M',0,y,half)
    c.save()
    c.translate(half,0)
    stationName(c,y,half,fi,sv,1024-half,undefined,false,false)
    c.restore()
  }else stationName(c,y,half,fi,sv)
  c.fillStyle=paper
  c.fillRect(0,y+half,1024,half)
  if(letter){
    if(options.lift){
      signSymbol(c,'lift',0,y+half,half)
      signSymbol(c,'access',half,y+half,half)
    }
    signSymbol(c,'camera',1024-half*(options.shelter?3:2),y+half,half)
    if(options.shelter)signSymbol(c,'shelter',1024-half*2,y+half,half)
    c.fillStyle=signBlue
    c.fillRect(1024-half,y+half,half,half)
    c.fillStyle=paper
    c.textAlign='center'
    lettering(c,half*.8,0)
    fitText(c,letter,1024-half*.5,y+half*1.79,half*.89)
  }else for(const [i,s] of (['↑','M','lift','access'] as const).entries())
    signSymbol(c,s,i*half,y+half,half*.986,half)
}
