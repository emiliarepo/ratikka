import type {Object3D,Vector3Tuple} from 'three'
import type {VehicleState} from '../artic/index.js'
import type {Panel} from './console.js'
import {rim} from './fittings.js'
import type {CabKit} from './kit.js'
import {HIGH,WIDE,row,screens,type Pen} from './screens.js'

const ivory='#e6e0c8',black='#0b0c0c',red='#d8402c',amber='#e59a28',green='#4fae6d'
/** Two pressures and the speed, by the middle and the radius of each dial in the drawing. */
const places=[[108,96,82],[292,96,82],[600,96,90]] as const

/** Chrome around the dials. */
export function chrome(kit:CabKit,{y,z,lean,w,step}:Panel){
  const scale=3*w/WIDE
  kit.on([0,y,z],-lean,()=>{
    for(const [u,v,r] of places){
      const i=Math.floor(u*3/WIDE)
      kit.on([(i-1)*step+(u-(i+.5)*WIDE/3)*scale,(HIGH/2-v)*scale,.004],0,()=>rim(kit,r*scale))
    }
  })
}
/** A round instrument with a hand. `steps` numbers stand around it, with four marks between them. Those that also count have `digits` of this colour. */
export function gauge({c,rect,text,ring}:Pen,[x,y,r]:readonly [x:number,y:number,r:number],reading:number,max:number,unit:string,{digits='',steps=5}={}){
  const angle=(part:number)=>Math.PI*(.75+1.5*Math.min(1,Math.max(0,part))),marks=steps*5
  for(let i=0;i<=marks;i++){
    const a=angle(i/marks),long=i%5?.07:.14,wide=.06/Math.max(5,steps)
    ring(x,y,r*(.88-long/2),a-wide,a+wide,r*long,ivory)
    // The first and the last number stand further out, beside the counter.
    if(i%5===0)text(i/marks*max,x+Math.cos(a)*r*(i%marks?.58:.65),y+Math.sin(a)*r*(i%marks?.58:.54)+r*.07,r*(steps>7?.16:.2),ivory,r*.5,'center')
  }
  text(unit,x,y+r*(digits?.8:.62),r*.17,ivory,r,'center')
  c.save()
  c.translate(x,y)
  c.rotate(angle(reading/max))
  rect(-.18*r,-.028*r,.96*r,.056*r,'#f4efe0')
  c.restore()
  c.beginPath()
  c.arc(x,y,r*.11,0,2*Math.PI)
  c.fillStyle='#2a2c2b'
  c.fill()
  if(!digits)return
  rect(x-.28*r,y+.2*r,.56*r,.42*r,'#050606')
  text(reading,x,y+.55*r,.42*r,digits,.53*r,'center',700)
}
/** The instruments of the oldest trains, with six signal lamps, or with a small display when the train has a `status`. */
export function dials(parent:Object3D,tip:Vector3Tuple,panel:Panel,top:number){
  const pen=screens(parent,row(tip,panel,true)),{c,rect,text,ring,show,copy,dispose}=pen
  function refresh(speed:number,open:number,state:VehicleState,status=''){
    const {limit=0,traction=0,brake=0,night=0,nextStop='',distance=0,clock=0}=state,kph=Math.round(Math.abs(speed)*3.6)
    const pressed=Math.round(brake*20)/20,on=[open>0,brake>0,traction>0,limit>0&&kph>limit,false,false]
    const metres=Math.round(distance),time=new Date(Math.floor(clock/60)*6e4).toISOString().slice(11,16)
    show([kph,pressed,...on,...status?[nextStop,metres,time,status,limit]:[]].join('|'),night,()=>{
      rect(0,0,WIDE,HIGH,black)
      gauge(pen,places[0],5-1.6*pressed,10,'bar')
      gauge(pen,places[1],3.8*pressed,10,'bar')
      gauge(pen,places[2],kph,top,'km/h',{digits:on[3]?red:amber})
      if(limit>0){
        ring(748,44,29,0,2*Math.PI,7,red)
        c.fillStyle='#e8d98a'
        c.fill()
        text(limit,748,56,32,black,46,'center',700)
      }
      if(status){
        rect(812,12,376,168,'#17150d')
        text(nextStop,1000,56,40,amber,356,'center',600)
        text(metres+' m',828,110,36,amber,170)
        text(time,1172,110,36,amber,150,'right')
        text(status,828,162,30,open>0?red:amber,170)
        // The four cars, with their brakes below.
        for(let i=0;i<4;i++){
          const x=1016+i*40
          rect(x,136,35,20,amber)
          for(const u of [4,14,24])rect(x+u,140,7,8,'#17150d')
          rect(x,160,35,5,pressed?red:green)
        }
        return
      }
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
