import {trains,type TrainStock} from '../vehicles/train-type.js'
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
