import type {Stock} from '../../vehicles/stock.js'

/** Seats with nothing but glass before the eye. By the others a post, or the end of a wall, stands at arm's length in the picture.
 * `company` is for a window with somebody next to it, `alone` for one without, where one sits further back, and `aisle` for a place at the aisle. */
const VIEWS:Partial<Record<Stock,Record<'company'|'alone'|'aisle',readonly number[]>>>={
  x54:{company:[8,11,32,35,56,59],alone:[4,7,60,63],aisle:[21,22,25,26,41,42,45,46]},
  x34:{company:[4,8,58,62],alone:[],aisle:[13,53,55,67]},
  valmet:{company:[31,37,43],alone:[21,23,24,25,26],aisle:[19,29]},
}
/** Trains have wide windows. Only by these does a wall end. */
const WALLS:Partial<Record<Stock,readonly number[]>>={sm5:[105,109,110,114]}

/** The free seats with a clear view, the best first: at a window next to somebody, rather with company before it too, and not the ones behind the driver. */
export function places(stock:Stock,seats:readonly Readonly<{x:number;z:number;section:number}>[],free:(i:number)=>boolean){
  const views=VIEWS[stock],found:{i:number;worth:number}[]=[]
  for(const [i,a] of seats.entries()){
    if(!free(i)||WALLS[stock]?.includes(i))continue
    let worth=a.section?0:-.6,window=true,company=false
    for(const [k,b] of seats.entries())if(k!==i&&b.section===a.section&&b.x*a.x>0){
      const gap=Math.abs(b.z-a.z)
      if(gap<.25){if(Math.abs(b.x)>Math.abs(a.x))window=false;if(!free(k))company=true}
      else if(gap<1.1&&!free(k))worth+=.5
    }
    if(views?!views[!window?'aisle':company?'company':'alone'].includes(i):!window)continue
    found.push({i,worth:worth+(window?company?4:2:0)})
  }
  return found.sort((a,b)=>b.worth-a.worth).map(({i})=>i)
}
