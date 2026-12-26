import {isTrain,lineStocks,trains,trainStock} from '../vehicles/train-type.js'
import type {Routes} from '../core/route.js'
import type {Turns} from '../travel/duties.js'
import {supportsX54,supportsValmet,valmetNumber,x34Number,type Stock as Model} from '../vehicles/stock.js'
type Stock=Exclude<Model,'sparakoff'>

export {labels,portrait} from './notebook-art.js'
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
