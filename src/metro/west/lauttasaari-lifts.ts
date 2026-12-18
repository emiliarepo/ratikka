import {inclinedLift} from '../access/inclined-lift.js'
import {createLiftCar} from '../access/lift-car.js'
import {add,normal,point,unit,type Plan} from '../access/passage.js'
import type {Point} from '../stations/frame.js'
import {otavantieIncline} from './lauttasaari-incline-b.js'

export const gyldenGround=3.53,gyldenHall=gyldenGround-9
export const gyldenAxes:Plan[]=[[-3848.048,1209.874],[-3846.238,1210.201]]
export function gyldenVertical(){
  return gyldenAxes.map(([cx,cz],i)=>createLiftCar({
    cx,cz,width:.795,depth:.91,door:.55,levels:[gyldenGround,gyldenHall],upperSide:1,
    travel:8,name:'Gyldénintie '+(i+1),cab:'Lauttasaari A '+(i+1),hint:'Gyldénintie · Gyldénsvägen',
    destinations:['Gyldénintie · Gyldénsvägen','Lippuhalli · Biljetthall'],atBottom:i===1,
  }))
}

function track(name:string,upper:string,head:Point,toe:Point,corner:Plan,second:boolean){
  const car=inclinedLift({head,toe,upper,lower:'Laituri · Plattform',name:'Lauttasaari '+name,
    hint:'Lauttasaari · '+name,first:second?1:0})
  return {...car,head,toe,corner,landing:car.plan(car.sill(1)-.012,0)}
}

export function gyldenInclines(bank:{run:number;xyz(s:number,d:number):Point}){
  return [-3.23,-5.43].map((d,i)=>{
    const at=(s:number,y:number):Point=>{
      const [x,,z]=bank.xyz(s,d)
      return [x,y,z]
    }
    const [x,,z]=at(-4.3,-25)
    return track('A '+(i+3),'Lippuhalli · Biljetthall',at(bank.run-3,gyldenHall),at(bank.run-14,-25),[x,z],i===1)
  })
}

const {head,toe,corner}=otavantieIncline
const lateral=normal(unit([head[0],head[2]],[toe[0],toe[2]]))
const beside=(p:Plan)=>add(p,lateral,-2.16)
export const otavantieSecond=track('B 2','Otavantie · Karlavägen',point(beside([head[0],head[2]]),head[1]),
  point(beside([toe[0],toe[2]]),toe[1]),beside(corner),true)
