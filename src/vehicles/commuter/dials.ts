import type {Object3D,Vector3Tuple} from 'three'
import type {VehicleState} from '../artic/index.js'
import {screens,HIGH,WIDE} from '../desk/screens.js'
import {dialPanel,dials as places} from './sm2-console.js'

const ivory='#e6e0c8',black='#0b0c0c',red='#d8402c',amber='#e59a28',green='#4fae6d'
/** The instruments of the oldest trains: pressures, a speedometer and six signal lamps. */
export function dials(parent:Object3D,tip:Vector3Tuple){
  const {c,rect,text,ring,show,copy,dispose}=screens(parent,tip,dialPanel,true)
  const angle=(part:number)=>Math.PI*(.75+1.5*Math.min(1,Math.max(0,part)))
  function gauge([x,y,r]:readonly [number,number,number],reading:number,max:number,unit:string){
    const step=max/5
    for(let i=0;i<=25;i++){
      const a=angle(i/25),long=i%5?.07:.14
      ring(x,y,r*(.88-long/2),a-.012,a+.012,r*long,ivory)
      if(i%5===0)text(i/5*step,x+Math.cos(a)*r*.58,y+Math.sin(a)*r*.58+r*.07,r*.2,ivory,r*.5,'center')
    }
    text(unit,x,y+r*.62,r*.17,ivory,r,'center')
    c.save()
    c.translate(x,y)
    c.rotate(angle(reading/max))
    rect(-.18*r,-.028*r,.96*r,.056*r,'#f4efe0')
    c.restore()
    c.beginPath()
    c.arc(x,y,r*.11,0,2*Math.PI)
    c.fillStyle='#2a2c2b'
    c.fill()
  }
  function refresh(speed:number,open:number,state:VehicleState){
    const {limit=0,traction=0,brake=0,night=0}=state,kph=Math.round(Math.abs(speed)*3.6)
    const pressed=Math.round(brake*20)/20,on=[open>0,brake>0,traction>0,limit>0&&kph>limit,false,false]
    show([kph,pressed,...on].join('|'),night,()=>{
      rect(0,0,WIDE,HIGH,black)
      gauge(places[0],5-1.6*pressed,10,'bar')
      gauge(places[1],3.8*pressed,10,'bar')
      gauge(places[2],kph,150,'km/h')
      for(const [i,label] of ['OVET','SEIS','AJO','JKV','MG','R'].entries()){
        const x=824+(i%3)*122,y=22+Math.floor(i/3)*78,ink=[amber,red,green,red,amber,ivory][i]
        rect(x,y,108,64,'#050606')
        rect(x+5,y+5,98,54,on[i]?ink:'#2a2c28')
        text(label,x+54,y+43,30,on[i]?black:'#8d8a78',90,'center',600)
      }
    })
  }
  return {copy,refresh,dispose}
}
