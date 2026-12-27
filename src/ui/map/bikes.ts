import {stations} from '../../travel/city-bikes.js'
import type {XY} from './data.js'

/** Painted with the streets, beneath routes. The minimap worker keeps this picture as it scrolls. */
export function bikeDots(c:CanvasRenderingContext2D,screen:(x:number,z:number)=>XY,w:number,h:number,k:number,mini=false){
  const radius=mini?2.3:k>=.25?4:k>=.12?3.5:k>=.05?2.5:1.9
  const names:{x:number;y:number;name:string;bikes:number}[]=[]
  c.save()
  c.beginPath()
  for(const station of stations){
    const [x,y]=screen(station.x,station.z)
    if(x<0||y<0||x>w||y>h)continue
    c.moveTo(x+radius,y)
    c.arc(x,y,radius,0,Math.PI*2)
    if(!mini&&k>=.25)names.push({x,y,name:station.name,bikes:station.bikes})
  }
  c.lineWidth=radius<2?.3:1
  c.strokeStyle='#493900'
  c.fillStyle='#ffdf12'
  c.fill()
  c.stroke()
  c.restore()
  return names
}
