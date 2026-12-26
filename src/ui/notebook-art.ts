import type {Stock} from '../vehicles/stock.js'
import {trains,isTrain,trainNames,type TrainStock} from '../vehicles/train-type.js'
import {stockGeometry,type MetroStock} from '../vehicles/metro-stock.js'

const glass='#183c45',roof='#718184',white='#fffdf2'
const path=(fill:string,d:string)=>`<path fill="${fill}" d="${d}"/>`
const line=(stroke:string,d:string,width=1)=>`<path fill="none" stroke="${stroke}" stroke-width="${width}" d="${d}"/>`

// Draw the far cab by reflection. The short pairs get a little more room per metre at phone size.
function train(half:string,pantograph=0){
  return `<svg viewBox="0 0 160 42" aria-hidden="true">
    ${line('#859a8d','M4 36H156')}
    <g transform="translate(80 0)">${half}<g transform="scale(-1 1)">${half}</g></g>
    ${pantograph?`<g transform="translate(${pantograph} 0)">${line(glass,'M-9 13H10M5 13L-4 8 5 4M0 4H11',1.5)}</g>`:''}</svg>`
}
function wheels(at:number[]){
  return path('#192831',at.map(x=>`M${x-4} 31h8v3h-8z`).join(''))+
    at.flatMap(x=>[x-2.5,x+2.5]).map(x=>`<circle cx="${x}" cy="33" r="2.4" fill="#243439"/><circle cx="${x}" cy="33" r="1" fill="#a6b0a7"/>`).join('')
}
function doors(centres:readonly number[],scale:number,paint:string,high=false){
  return centres.filter(x=>x>0).map(x=>`<g transform="translate(${(x*scale).toFixed(1)} 0)">
    ${path(paint,'M-2.6 17h5.2v14h-5.2z')}${path(glass,'M-2 18h1.6v7H-2zM.4 18H2v7H.4z')}
    ${line(roof,high?'M-2.5 28h5m-5 2h5':'M0 25v6')}</g>`).join('')
}

export function commuter(stock:TrainStock){
  const {half,windows,doorCentres}=trains[stock]
  const scale={sm2:2,sm4:2.1,sm5:1.82,sm7:1.45}[stock]
  const end=Math.round(half*scale)
  const panes=typeof windows==='number'?'M2 18h5v6H2zM12 18h8v6h-8zM26 18h5v6h-5zM34 18h13v6H34z':
    windows.filter(w=>w.at>0).map(w=>`M${((w.at-w.width/2)*scale).toFixed(1)} 18h${(w.width*scale).toFixed(1)}v6H${((w.at-w.width/2)*scale).toFixed(1)}z`).join('')
  const chassis=wheels([5,end-9])+path(roof,`M0 14H${end-6}v3H0zM1 30H${end-4}v3H1z`)
  switch(stock){
    case 'sm2':
      return train(chassis+path(roof,'M1 16V13Q3 10 8 10H45Q51 10 52 16Z')+
        path(white,'M1 15H52L53 30H1Z')+path('#17a045','M1 25H53V31H1ZM1 15H52V17H1Z')+
        path(glass,panes+'M48 17H52V23H48Z')+doors(doorCentres,scale,white,true)+
        line('#bbcebb','M2 27H49M2 29H49')+path('#ffda75','M51 25h2v2h-2z'),48)
    case 'sm4':
      return train(chassis+path(roof,'M1 15V12H37L42 14H50L54 16Z')+
        path('#5fae3a','M1 15H52L57 25V31H1Z')+path(white,'M7 16H49L42 28H14Z')+
        path(glass,panes+'M50 17H53L56 24H50Z')+doors(doorCentres,scale,'#c5dd91')+
        line('#eef3db','M2 22L8 29 14 17M40 29L47 18 51 29',1.7)+path('#ffe490','M54 26h3v2h-3z'),61)
    case 'sm5':
      return train(chassis+wheels([32])+path(roof,'M2 15V11H24V15M35 15V12H55V15')+
        path('#773b85','M1 15H57Q62 15 67 25L66 31H1Z')+path(white,'M1 16H58L62 25H1Z')+
        path(glass,panes+'M54 17H60L65 24H54Z')+line('#bba4cd','M2 28H57L66 25',2)+
        path('#384452','M31 15H33V32H31Z')+doors(doorCentres,scale,'#dfdfdf')+
        path('#ffedac','M63 26h4v2h-4z'),98)
    case 'sm7':
      return train(chassis+wheels([37])+path(roof,'M6 15V11H33V15M42 15V10H65V15')+
        path(white,'M1 15H66Q73 15 77 27L75 31H1Z')+path('#00a94f','M1 27H63L70 20 77 27 75 31H1Z')+
        path(glass,panes+'M70 17Q74 19 76 25H70ZM36 15H39V32H36Z')+
        doors(doorCentres,scale,'#00a94f')+path('#ffedac','M73 27h4v2h-4z'),58)
  }
}

export function metro(stock:MetroStock){
  const {doors:centres,length}=stockGeometry(stock)
  const orange='#ee581c',classic=stock==='M100',through=stock==='M300'
  const cab=classic?'M1 14H70V31H1Z':through?'M0 15H59Q68 15 70 26L69 31H0Z':'M2 14H64L70 22V31H2Z'
  const windscreen=classic?'M65 17H70V24H65Z':through?'M61 16Q67 17 70 25H61Z':'M63 16H66L70 23H63Z'
  const panes=classic?'M8 18h5v6H8zM19 18h5v6h-5zM42 18h5v6h-5zM53 18h5v6h-5z':
    'M7 17h7v8H7zM18 17h7v8h-7zM41 17h7v8h-7zM52 17h7v8h-7z'
  return train(wheels([6,29,41,64])+path(roof,through?'M0 16V12H65L68 16Z':'M3 16V12H31V16M37 16V12H62L67 16Z')+
    path(orange,cab)+
    (through?line('#353e44','M0 21H61',8):line('#ff9852','M2 27H69',1.6))+
    path(through?'#51757c':glass,panes)+path(glass,windscreen+'M34 15H36V32H34Z')+
    doors(centres,140/length,classic?'#ff8141':through?'#fb6a23':'#d94015')+
    path('#ffedac','M67 26h3v2h-3z'))
}

export const labels:Record<Stock,string>={...trainNames,x54:'Artic X54',x34:'Artic X34',valmet:'Valmet MLNRV II',sparakoff:'SpåraKOFF'}

/** A side view of a tram, or nothing for a train. */
export function portrait(stock:Exclude<Stock,'sparakoff'>){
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
