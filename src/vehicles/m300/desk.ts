import type {Group} from 'three'
import {complete} from '../../core/works.js'
import {stockGeometry,type MetroStock} from '../metro-stock.js'
import {dashboard} from '../desk/dashboard.js'
import {dials} from '../desk/dials.js'
import {RAISED,metroCabSteps,metroPanel,metroTip} from './console.js'

/** The least and the greatest height of the picture from the driver's seat, in degrees. */
export const cabSight={least:65,most:114}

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

/** The cabs at both ends of a train, built in steps. The leading one gets its instruments when somebody drives. */
export function* buildDeskSteps(lead:Group,tail:Group,stock:MetroStock){
  const cab=yield* metroCabSteps(stock)
  yield
  const rear=cab.twin(),z=metroTip(stock)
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
      screen??=stock==='M100'?dials(cab,[cabX,0,0],metroPanel,100):dashboard(cab,[cabX,0,0],metroPanel,{},'',[3,3,3,3],100,{name:stock,volts:'750 V'})
      screen.refresh(speed,doors,{line,destination,limit:Math.round(limit*3.6),distance,clock,nextStop:stop,traction:power,brake,night},status)
      cab.follow(brake>0?-brake:power,doors>0,clock)
    },
    dispose(){
      cab.material.dispose()
      screen?.dispose()
    }
  }
}

/** The cabs at both ends of a train. The leading one gets its instruments when somebody drives. */
export function buildDesk(lead:Group,tail:Group,stock:MetroStock){
  return complete(buildDeskSteps(lead,tail,stock))
}
