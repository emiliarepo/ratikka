import type {Routes} from '../core/route.js'
import type {Turns} from '../core/duties.js'
import {shortPlatforms,supportsValmet,valmetNumber,type Stock as Model} from '../core/stock.js'
type Stock=Exclude<Model,'sparakoff'>
import {icon} from './art.js'

const labels:Record<Stock,string>={x54:'Artic X54',valmet:'Valmet MLNRV II'}
const choices:readonly Stock[]=['x54','valmet']

// Keep fleet identities separate when the route changes or the player tries
// the other tram. The vector preview works before its 3D model loads.
export class RollingStock {
  preference:Stock='x54'
  private readonly numbers:Record<Stock,number>={x54:638,valmet:109}

  constructor(private readonly routes:Routes,private readonly turns:Turns){}

  allows(key:string){
    return supportsValmet(key,this.routes,this.turns)
  }

  current(key:string):Stock{
    if(shortPlatforms(this.routes[key]?.line))return 'valmet'
    return this.allows(key)?this.preference:'x54'
  }

  select(key:string,stock:string){
    if(shortPlatforms(this.routes[key]?.line))return
    if(stock==='x54'||(stock==='valmet'&&this.allows(key)))this.preference=stock
  }

  number(key:string,value:number){
    const model=this.current(key)
    if(model==='valmet'?valmetNumber(value):Number.isInteger(value)&&value>=638&&value<=647){
      this.numbers[model]=value
    }
  }

  options(key:string){
    const stock=this.current(key)
    return {stock,number:this.numbers[stock]}
  }

  list(key:string):[number,string][]{
    const old=this.current(key)==='valmet'
    return Array.from({length:old?42:10},(_,i)=>{
      const number=(old?71:638)+i
      return [number,String(number)]
    })
  }

  picker(key:string){
    if(!this.allows(key))return ''
    const stock=this.current(key)
    if(shortPlatforms(this.routes[key]?.line))
      return '<div class="stock fixed-car">'+portrait(stock)+'<div><small>Rolling stock</small>'+labels[stock]+'</div></div>'
    return '<div class="fleet-choice" role="group" aria-label="Tram model">'+choices.map(kind=>
      `<button type="button" class="car-choice" data-do="vehicle" data-stock="${kind}" aria-pressed="${stock===kind}">
        ${portrait(kind)}<span>${labels[kind]}</span>${stock===kind?icon('check'):''}</button>`).join('')+'</div>'
  }
}

function portrait(stock:Stock){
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
  const body=old?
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
  const p=old?52:88
  return `<svg class="tram-profile" viewBox="0 0 132 32" aria-hidden="true">
    <path d="M${p} 12l-9-5 12-4h9m-29 9h29" fill="none" stroke="#314649" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M7 30.5h118" stroke="#859a8d" stroke-width=".75"/>
    ${body}</svg>`
}
