import type {Batch,Point} from '../stations/frame.js'
import type {TicketHall} from '../passage/hall.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'
import type {WestPanels} from './panels.js'

// A short return at the street jamb and the constrained links to the
// platform use the same local materials as the rooms. Follow the actual
// walking centreline; no props encroach on the registered 3.6 m corridor.
export function westGallery(hall:TicketHall,plain:Batch,tiles:Batch,skin:WestPanels,start:number,end:number,high:boolean){
  const sea=hall.stationId===KOIVUSAARI,harbour=hall.stationId===RUOHOLAHTI
  const top=end<=hall.start,lit=sea&&top,glass=lit||harbour&&top
  const n=Math.ceil((end-start)/(high?.33:.48))
  for(let i=0;i<n;i++){
    const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n
    const light=(s:number)=>.86+.15*Math.cos(s*1.72)
    const u=light(a),v=light(b),q=i%12
    tiles.quad([a,0,-1.8],[a,0,1.8],[b,0,1.8],[b,0,-1.8],hall.floorTint,[u,u,v,v],1,(b-a)/3.6,a/3.6)
    if(lit){
      plain.quad([a,3.54,-1.21],[a,3.54,1.21],[b,3.54,1.21],[b,3.54,-1.21],0xf3eee6,[u,u,v,v])
    }else{
      skin.panel('grid',[a,3.54,-1.21],[a,3.54,1.21],[b,3.54,1.21],[b,3.54,-1.21],0xffffff,[u,u,v,v],[0,.67,q/12,(q+1)/12])
    }
    for(const side of [-1,1]){
      const z=1.8*side
      const p=(s:number,h:number,inset=0):Point=>[s,h,z-inset*side]
      const open=glass&&side<0
      plain.quad(p(a,0),p(a,.15),p(b,.15),p(b,0),0x6a6b69)
      const key=open?sea?'view':'glass':sea?'slate':'tile'
      skin.panel(key,p(a,.15),p(b,.15),p(b,2.95),p(a,2.95),0xf9fafc,
        [.6*u,.63*v,1.09*v,1.13*u],[q/12,(q+1)/12,0,1])
      if(open&&i%4===0)plain.quad(p(a,.14,.01),p(a+.043,.14,.01),p(a+.043,2.95,.01),p(a,2.95,.01),0x4e5053)
      if(!lit&&side>0&&hall.stationId===LAUTTASAARI){
        plain.quad(p(a,.15,.014),p(b,.15,.014),p(b,1.44,.014),p(a,1.44,.014),0x94c9d1,[1.34,1.21,.84,.69])
      }
      plain.quad(p(a,2.95),p(b,2.95),p(b,3.54,.59),p(a,3.54,.59),lit?0xf9f6ec:0x626568,[u,v,v*.55,u*.55])
      plain.quad(p(a,3.425,.49),p(b,3.425,.49),p(b,3.46,.563),p(a,3.46,.563),0xfffef9)
      plain.quad(p(a,.88,.084),p(b,.88,.084),p(b,.932,.084),p(a,.932,.084),0xb9bec1)
      plain.quad(p(a,.932,.084),p(b,.932,.084),p(b,.942,.014),p(a,.942,.014),0xe6e5e3)
      plain.quad(p(a,.006),p(b,.006),p(b,.006,.14),p(a,.006,.14),0x615e5d)
    }
  }
}
