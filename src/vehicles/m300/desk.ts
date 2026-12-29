import type {Group} from 'three'
import {stockGeometry,type MetroStock} from '../metro-stock.js'
import {dashboard} from '../desk/dashboard.js'
import {dials} from '../desk/dials.js'
import {RAISED,metroCab,metroPanel,metroTip} from './console.js'

/** The picture from the driver's seat, in degrees. `panel` is half the width of the instruments at one metre. */
export const cabSight=(stock:MetroStock='M300')=>({panel:.62,least:stock==='M300'?0:65,most:114})

export interface DeskState {
  speed: number;
  limit: number;
  distance: number;
  doors: number;
  power: number;
  brake: number;
  clock: number;
  stop: string;
  ready: boolean;
}

/** The cabs at both ends of a train. The leading one gets its instruments when somebody drives. */
export function buildDesk(lead:Group,tail:Group,stock:MetroStock){
  const cab=metroCab(stock),rear=cab.twin(),z=metroTip(stock)
  cab.position.set(0,RAISED,z)
  rear.position.set(0,RAISED,-z)
  rear.rotation.y=Math.PI
  lead.add(cab)
  tail.add(rear)
  const {cabX}=stockGeometry(stock).cab
  let screen:Pick<ReturnType<typeof dials>,'refresh'|'dispose'>|undefined
  return {
    update({speed,limit,distance,doors,power,brake,clock,stop,ready}:DeskState,line:string,destination:string,night:number){
      const status=doors>0?'OVET AUKI':!ready?'SEIS':Math.abs(speed)*3.6>=.5?'AJOSSA':'VALMIS'
      screen??=stock==='M100'?dials(cab,[cabX,0,0],metroPanel,100):dashboard(cab,[cabX,0,0],metroPanel,{},'',[3,3,3,3],100)
      screen.refresh(speed,doors,{line,destination,limit:Math.round(limit*3.6),distance,clock,nextStop:stop,traction:power,brake,night},status)
      cab.follow(brake>0?-brake:power,doors>0,clock)
    },
    dispose(){
      cab.material.dispose()
      screen?.dispose()
    }
  }
}
