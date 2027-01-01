import {DataTexture,LinearFilter} from 'three'
import {CELL,ROW} from '../saloon/portraits.js'
import {firstPassenger} from '../saloon/layout.js'
import {frontRows} from './interior.js'

type Paint=(pixels:Uint8Array,id:number,season:string,width:number,column:number,row:number)=>void

/** One picture per seat in the first section, facing the driver.
 * The atlas changes only when somebody sits down, leaves or changes coats. */
export function reflection(number:number){
  const width=3*CELL,height=frontRows.length*ROW,first=firstPassenger(number)
  const pixels=new Uint8Array(width*height*4),map=new DataTexture(pixels,width,height)
  map.magFilter=map.minFilter=LinearFilter
  let shown=-1,clothes=''
  return {map,show(people:readonly {id:number}[],paint:Paint,season='autumn'){
    let taken=0
    for(const {id} of people){
      const seat=id-first
      if(seat>=0&&seat<frontRows.length*3)taken|=1<<seat
    }
    if(shown===taken&&season===clothes)return
    shown=taken
    clothes=season
    pixels.fill(0)
    for(let i=0;i<frontRows.length*3;i++)if(taken&(1<<i))paint(pixels,first+i,season,width,i%3,Math.floor(i/3))
    map.needsUpdate=true
  }}
}
