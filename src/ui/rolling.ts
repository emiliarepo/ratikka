import {isTrain,lineStocks,trainNames,trains,trainStock} from '../vehicles/train-type.js'
import type {Routes} from '../core/route.js'
import type {Turns} from '../travel/duties.js'
import {supportsX54,supportsValmet,valmetNumber,x34Number,type Stock as Model} from '../vehicles/stock.js'
type Stock=Exclude<Model,'sparakoff'>

export const labels:Record<Model,string>={...trainNames,x54:'Artic X54',x34:'Artic X34',valmet:'Valmet MLNRV II',sparakoff:'SpåraKOFF'}
const choices:readonly Stock[]=['x54','x34','valmet']

// Keep fleet identities separate when the route changes or the player tries
// the other tram. The vector preview works before its 3D model loads.
export class RollingStock {
  preference:Stock='x54'
  private train?:Stock
  private readonly numbers:Record<Stock,number>={sm2:16,sm4:12,sm5:36,sm7:7,x54:638,x34:441,valmet:109}

  constructor(private readonly routes:Routes,private readonly turns:Turns){}

  allows(key:string){
    return supportsValmet(key,this.routes,this.turns)
  }

  current(key:string):Stock{
    if(this.routes[key]?.vehicle==='sm5'){
      const {line}=this.routes[key]
      return lineStocks(line).find(kind=>kind===this.train)??trainStock(line)
    }
    if(!this.allows(key))return 'x54'
    if(this.preference==='x54'&&!supportsX54(key,this.routes))return 'valmet'
    return this.preference
  }

  select(key:string,stock:string){
    if(isTrain(stock)&&this.routes[key]?.vehicle==='sm5'&&lineStocks(this.routes[key].line).includes(stock))this.train=stock
    if(stock==='x54'&&supportsX54(key,this.routes)||((stock==='valmet'||stock==='x34')&&this.allows(key)))
      this.preference=stock
  }

  number(key:string,value:number){
    const model=this.current(key)
    if(isTrain(model)?Number.isInteger(value)&&value>=1&&value<=trains[model].units:model==='valmet'?valmetNumber(value):model==='x34'?x34Number(value):Number.isInteger(value)&&value>=638&&value<=647){
      this.numbers[model]=value
    }
  }

  options(key:string){
    const stock=this.current(key)
    return {stock,number:this.numbers[stock]}
  }

  list(key:string):[number,string][]{
    const model=this.current(key)
    const [first,length]=isTrain(model)?[1,trains[model].units]:model==='x34'?[403,70]:model==='valmet'?[71,42]:[638,10]
    return Array.from({length},(_,i)=>{
      const number=first+i
      return [number,String(number)]
    })
  }

  /** The models a player can pick on this line. */
  models(key:string):readonly Stock[]{
    if(this.routes[key]?.vehicle==='sm5')return lineStocks(this.routes[key].line)
    return this.allows(key)?choices.filter(kind=>kind!=='x54'||supportsX54(key,this.routes)):[this.current(key)]
  }
}

/** A side view of a tram, or nothing for a train. */
export function portrait(stock:Stock){
  if(isTrain(stock))return ''
  const wheels=(centres:number[])=>centres.map(x=>
    `<circle cx="${x}" cy="27.4" r="2.8" fill="#192831"/><circle cx="${x}" cy="27.4" r="1.25" fill="#a6b0a7"/>`).join('')
  const section=(x:number,w:number,count:number,door:boolean)=>{
    const step=(w-2-(door?8:0))/count
    return `<g transform="translate(${x} 0)">
      <rect x="0" y="12" width="${w}" height="15" rx=".7" fill="#08745b"/>
      <path d="M0 13h${w}v9H0z" fill="#f3d09a"/>
      ${Array.from({length:count},(_,i)=>`<rect x="${1+i*step}" y="14" width="${step-1}" height="6.8" fill="#183c45"/>`).join('')}
      ${door?`<path d="M${w-9} 14h8v13h-8z" fill="#202c31"/><path d="M${w-8} 15h2.5v9h-2.5zM${w-4.5} 15H${w-2}v9h-2.5z" fill="#608682"/>`:''}
      </g>`
  }
  const old=stock==='valmet'
  const body=stock==='x34'?
    `<path d="M12 19Q14 12 23 12H113Q117 12 119 17V27H12Z" fill="#133b34"/>
      <path d="M19 11H110L114 13H16Z" fill="#7a8786"/>
      ${section(20,28,3,true)}${section(51,30,3,true)}${section(84,29,3,true)}
      <path d="M13 18L17 14H20V22H12ZM113 14H116L119 18V22H113Z" fill="#17303a"/>
      <path d="M12 22H20V26H12ZM113 22H119V26H113Z" fill="#f3d09a"/>
      <path d="M12 26H119" stroke="#138361" stroke-width="2"/>
      ${wheels([23,29,51,57,76,82,102,108])}`:
    old?
    `<path d="M19 11h29v2h-29zm62 0h32v3H81z" fill="#506265"/>
      <path d="M10 15l4-3h104l4 4v11H10z" fill="#1e3439"/>
      ${section(14,32,3,true)}${section(49,33,3,true)}${section(85,31,3,true)}
      <path fill="#f1ca86" d="M9 21l2-7h4v8h-6ZM116 14h4l3 7h-7z"/>
      <path fill="#183239" d="M10 20l2-5h2v5zM117 15h3l2 5h-5z"/>
      <path fill="#007359" d="M9 22h7v5H9zm107 0h7v5h-7z"/>
      ${wheels([21,27,42,48,84,90,106,112])}`:
    `<path d="M8 16q2-4 8-4h104q5 .4 9 10v4H3v-4z" fill="#164037"/>
      <path d="M12 12h108v2H12z" fill="#606e6e"/>
      ${section(12,21,2,true)}${section(36,18,2,true)}${section(57,18,2,false)}${section(78,18,2,true)}${section(99,21,2,true)}
      <path d="M12 14H9l-6 7h9zm108 0h3l6 7h-9z" fill="#16383e"/>
      <path d="M12 22H3l.4 4H12zm108 0h9l-.4 4H120z" fill="#eac88d"/>
      <path d="M3 25h126" stroke="#159768" stroke-width="2"/>
      <path d="M3 22h3m120 0h3" stroke="#fffcbd" stroke-width="1.5"/>
      ${wheels([17,23,39,45,87,93,109,115])}`
  const p=old?52:stock==='x34'?36:88
  return `<svg class="tram-profile" viewBox="0 0 132 32" aria-hidden="true">
    <path d="M${p} 12l-9-5 12-4h9m-29 9h29" fill="none" stroke="#314649" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M7 30.5h118" stroke="#859a8d" stroke-width=".75"/>
    ${body}</svg>`
}
