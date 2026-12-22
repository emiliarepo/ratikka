import {stockGeometry,type ClassicStock} from '../metro-stock.js'

export function classicRows(stock:ClassicStock){
  const {centres,doors,cab}=stockGeometry(stock)
  const [rear,mid,front]=doors.slice(9).map(door=>centres[3]-door)
  function bay(a:number,b:number,pairs:number){
    const pitch=(b-a)/pairs
    return Array.from({length:pairs},(_,i)=>{
      const centre=a+(i+.5)*pitch
      return [{z:centre-pitch/2+.28,dir:1},{z:centre+pitch/2-.28,dir:-1}]
    }).flat()
  }
  return [...bay(cab.partitionZ+.10,front-.81,1),...bay(front+.81,mid-.81,3),...bay(mid+.81,rear-.81,3)]
}
