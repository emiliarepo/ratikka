// Legacy CPU receipt adapter. It now uses normal stock and normal materials.
import {createM300} from './index.js'
export function m300CabEgressStockStudy(){
  const stock=createM300({detail:'near'}),lead=stock.leadCab
  if(!lead)throw Error('Missing actual near M300 cab partition')
  return {stock,car:lead.car,partition:lead.partition.group,
    leaf:(angle:number)=>lead.partition.setAngle(angle),dispose:()=>stock.dispose()}
}
