import {Color} from 'three'
import {TRADES,wallOf} from './room.js'
import type {Fit} from '../residential/units.js'

/** Puts a part into a room: metres along the wall from the middle of the shop, metres behind the glass, and where it looks. */
export type Stand=(part:string,along:number,behind:number,size:readonly [width:number,height:number],turn?:Turn,more?:Fit&{up?:number;hue?:number})=>void
/** To the street, along the wall to either side, or away from the street. */
export type Turn='out'|'right'|'left'|'in'
export interface Interior {trade:number;kind:string;seed:number;chance:number;width:number;
  /** Metres from the glass to where the room starts and to its back wall. */
  from:number;to:number
  /** Which end has the door, if any. */
  door:number}
const woods=[0x6b4a2e,0x3b2a20,0x9a7a52,0x2b2d2c,0xc9c1b0,0x54644f].map(c=>new Color(c))
const goods=[0x7d2f2a,0x2d4a63,0x6f8257,0xc79a3c,0x53607a,0xb8846a,0x6d2c48,0xcfc4ae].map(c=>new Color(c))
const floors=[0x6d4a2c,0x8a7a66,0x4a3424,0x9b8768].map(c=>new Color(c)),tiles=[0x8d8a82,0x55575a,0xa79c86].map(c=>new Color(c))
const TALL=2.72,UNIT=1.2

/** The floor of a shop, the same behind its door, at its window and in its room. */
export function floorOf(trade:number,kind:string,seed:number){
  const sells=kind==='shoes'?kind:TRADES[trade],tiled=sells==='food'||sells==='pharmacy'||sells==='salon'||sells==='flowers'||sells==='cafe'&&seed%2===0
  return {tiled,coat:tiled?tiles[seed%tiles.length]:floors[seed%floors.length]}
}
/** Shelves, counters, tables and lamps of a shop, by its trade. Two shops of one trade get other shelves, another floor and another order. */
export function furnishRoom(stand:Stand,{trade,kind:shop,seed,chance,width,from,to,door}:Interior){
  const kind=shop==='shoes'?'shoes':TRADES[trade]??'clothes',deep=to-from,wide=width-.08,pick=<V>(list:readonly V[],k=0):V=>list[(seed+k)%list.length]
  const {tiled,coat}=floorOf(trade,shop,seed),wood=kind==='pub'?pick(woods.slice(0,2)):kind==='pharmacy'?woods[4]:pick(woods),trim=pick(goods,2)
  stand(tiled?'room-tiles':'room-boards',0,from,[wide,TALL],'out',{deep,coat,trim:wallOf(trade,chance)})
  let count=0
  const more=(k:number,part='')=>({coat:wood,trim:pick(goods,k*3),hue:part==='bench'||part==='stool'?[0,3,1,3][seed%4]:(seed+k)%4})
  /** Parts side by side along a wall, each a little wider or narrower than drawn so that they fill it. */
  function along(parts:readonly string[],length:number,put:(at:number,part:string,wide:number,k:number)=>void){
    const n=Math.max(1,Math.round(length/UNIT))
    for(let i=0;i<n;i++)put((i+.5)*length/n,parts[(i+seed)%parts.length],length/n,count++)
  }
  const back=(parts:readonly string[],high=2.2,length=wide-.1,middle=0,up=0)=>along(parts,length,(at,part,w,k)=>stand(part,middle-length/2+at,to-.01,[w,high],'out',{...more(k),up}))
  /** A side wall, from its corner at the back as far as there is room. */
  const side=(end:number,parts:readonly string[],high=2.2,gap=.42,front=.1)=>{
    const length=Math.max(0,deep-gap-front)
    if(length>.75)along(parts,length,(at,part,w,k)=>stand(part,end*(wide/2-.01),from+front+at,[w,high],end<0?'right':'left',more(k,part)))
  }
  const turn=door||(seed%2?1:-1),far=-turn
  /** A row across the room, `behind` metres from the glass. */
  const row=(part:string,behind:number,n:number,size:readonly [number,number],step=1.5,shift=0,way:Turn='out')=>{
    for(let i=0;i<n;i++)stand(part,shift+(i-(n-1)/2)*step,behind,size,way,more(count++,part))
  }
  const lamps=(part:string,rows:number,step:number,up=TALL)=>{
    const n=Math.max(1,Math.round(wide/step))
    for(let r=0;r<rows;r++)for(let i=0;i<n;i++)stand(part,(i+.5)*wide/n-wide/2,from+deep*(r+.5)/rows,[1,1],'out',{up,trim,coat:wood})
  }
  const rows=deep>2.6?2:1,across=Math.max(1,Math.floor((wide-1.6)/1.7)),middle=from+deep*.42
  /** A counter of `n` parts before the back wall, towards the end without a door. */
  const till=(part:string,n:number,behind=1.35,other=part)=>{
    const long=Math.min(n,Math.max(1,Math.floor((wide-1)/UNIT)))
    for(let i=0;i<long;i++)stand(i?other:part,far*(wide/2-.75-i*UNIT),to-behind,[UNIT,part==='case'?1.27:1.34],'out',more(count))
  }
  switch(kind){
    case 'cafe':
      back(['shelf-jars'],2.2)
      along(['menu','menu','picture'],wide-.2,(at,part,w,k)=>stand(part,at-wide/2+.1,to-.02,[Math.min(w,1.25),2.4],'out',{...more(k),up:seed%2?0:.06}))
      till('case',3,1.3,seed%3?'case':'counter')
      side(turn,seed%2?['picture']:['bench'],seed%2?2.4:1.19)
      side(far,['picture','menu'],2.4,1.7)
      row('setting',from+.62,across,[1.45,.95],1.75,far*.3)
      if(seed%2)stand('tree',turn*(wide/2-.5),to-.6,[.7,1.7],'out',more(3))
      lamps(pick(['globe','cone']),rows,1.5)
      break
    case 'clothes':
      side(-1,seed%2?['wall-rail']:['wall-rail','shelf-folded'])
      side(1,seed%2?['shelf-folded','wall-rail']:['wall-rail'])
      back(seed%3?['wall-rail','shelf-folded']:['shelf-folded','wall-rail','wall-rail'])
      row('foldtable',middle,Math.min(3,across),[UNIT,.95],1.9)
      if(seed%2)stand('counter',far*(wide/2-1.3),to-1.2,[UNIT,1.34],'out',more(1))
      lamps('downlight',rows+1,.95)
      break
    case 'shoes':
      back(['shelf-shoes'],2.15)
      side(-1,['shelf-shoes'],2.15)
      side(1,seed%2?['shelf-shoes']:['picture'],seed%2?2.15:2.4)
      row('stool',middle,Math.max(2,across),[.4,.77],1.1)
      stand('counter',far*(wide/2-1.3),to-1.2,[UNIT,1.34],'out',more(1))
      lamps('downlight',rows+1,1)
      break
    case 'food':
      back(['cooler'],2.2)
      side(-1,['shelf-food-0','shelf-food-1'],2.15,.65)
      side(1,['shelf-food-1','shelf-food-0'],2.15,.65)
      for(let i=0,n=Math.max(1,Math.floor((wide-2.2)/1.7));i<n;i++)stand('gondola',(i-(n-1)/2)*1.7,middle,[UNIT,1.5],seed%2?'out':'right',more(count++))
      lamps('strip',Math.max(1,Math.round(deep/1.5)),1.6)
      break
    case 'books':
      back(['shelf-books-0','shelf-books-1'])
      side(-1,['shelf-books-1','shelf-books-0'])
      side(1,['shelf-books-0','shelf-books-1'])
      row('booktable',middle,Math.min(3,across),[UNIT,1],1.8)
      lamps(pick(['cone','globe','downlight']),rows,1.5)
      break
    case 'flowers':
      back(seed%2?['shelf-plants','shelf-jars']:['shelf-plants'],1.9)
      side(far,['shelf-plants'],1.9,.8)
      side(turn,['picture'],2.4)
      till('counter',1,1.5)
      stand('tree',turn*(wide/2-.5),from+.7,[.75,1.8],'out',more(1))
      if(wide>4)stand('tree',far*(wide/2-1.4),from+.5,[.6,1.5],'out',more(2))
      lamps(pick(['cone','globe']),rows,1.7)
      break
    case 'salon':
      side(far,['station'],2.05,.5)
      back(['station','shelf-boxes'],2.05)
      side(turn,['picture'],2.4)
      stand('counter',turn*(wide/2-.95),from+.75,[UNIT,1.34],'in',more(1))
      if(seed%2)stand('tree',0,to-.5,[.6,1.6],'out',more(2))
      lamps('downlight',rows+1,1.1)
      break
    case 'pub':
      back(['shelf-bottles'],2.2)
      till('counter',4,1.25)
      row('stool',to-1.95,Math.max(2,Math.floor(wide/1.1)),[.4,.77],.72,far*.4)
      side(turn,['bench'],1.19)
      side(far,['bench'],1.19,1.7)
      row('setting',from+.62,across,[1.4,.95],1.75)
      along(['picture'],deep-1,(at,part,w)=>stand(part,turn*(wide/2-.04),from+.2+at,[w,2.4],turn<0?'right':'left',{...more(count),up:.2}))
      lamps(pick(['cone','globe'],1),rows,1.3)
      break
    case 'pharmacy':
      back(['shelf-boxes'],2.3)
      side(-1,['shelf-boxes'],2.3)
      side(1,['shelf-boxes'],2.3)
      till('counter',2,1.25)
      if(deep>2.4)row('gondola',middle,Math.min(2,across),[UNIT,1.5],1.9)
      lamps('strip',rows+1,1.5)
      break
    case 'glasses':
      back(['shelf-frames'],2.2)
      side(-1,['shelf-frames'],2.2)
      side(1,seed%2?['shelf-frames']:['picture'],seed%2?2.2:2.4)
      row('setting',middle,Math.min(2,across),[1.45,.95],2)
      till('counter',1,1.2)
      lamps('downlight',rows+1,1)
  }
}
