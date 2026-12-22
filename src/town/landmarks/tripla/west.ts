import {PI,noise,type atelier} from '../asema/atelier.js'
import {sign} from './sign.js'

const slate=0x35444a, bronze=0x997253, pearl=0xd4cabc, gold=0xffdbac, stone=0x908679
const door=-91.4

// Pasilankatu descends almost a storey past the lower shopping level.
// Step the glazing and granite kick plates down beneath a continuous lintel.
export function west(g: ReturnType<typeof atelier>){
  const {wall,block,panel,bar}=g
  wall(-260.6,door,PI/2)
  for(const [a,b] of [[-49.9,-4],[4,50.1]]){
    const count=12,w=(b-a)/count
    block((a+b)/2,b-a,15,27.12,-.32,-14.6,slate,true)
    for(let i=0;i<count;i++){
      const x=a+(i+.5)*w
      const y=x<0?21.19+i*.148:23.1+i*.154
      const h=Math.min(26.87,y+3.32)
      const tint=[0xa88665,0x597986,0x386170,0xc0a37c,0x537079][i%5]
      block(x,w-.035,18.5,y+.17,.045,-.38,stone)
      panel(x,w-.14,y+.17,h,-.27,tint,'window',.39,1.4)
      panel(x,w-.16,y+.23,y+.55,-.235,slate)
      panel(x,w-.17,h-.19,h-.12,-.21,gold,'lamp')
      panel(x,.081,y+.18,h,-.18,slate)
      if(i%3===0){
        panel(x,w*.8,y+.93,y+1.02,-.16,pearl)
        for(const k of [-1,1])panel(x+k*.14,.043,y+.69,y+1.28,-.12,bronze)
      }else{
        for(let j=0;j<3;j++){
          const u=x+.46+j*.4
          panel(u,.29,y+.56,y+.81+noise(i*3+j)*.58,-.21,j===1?bronze:slate)
        }
      }
      if(h<26.84){
        panel(x,w-.05,h,26.94,-.19,bronze)
        for(let j=1;j<10;j++)panel(x+(j/10-.5)*w,.09,h,26.94,-.14,slate)
      }
      block(x-w/2+.065,.19,y-.29,27.15,.095,-.37,pearl)
    }
  }
  block(.1,100,26.9,27.19,.48,-.4,slate)
  panel(.1,99.94,27.07,27.16,.495,bronze)
  // w736724245 is a real recessed building passage, terminating at the
  // interior doors. The private stair and internal circulation are omitted.
  // Narrow timber reveals, visible in the oblique tram view.
  for(const k of [-1,1]){
    wall(-258.77,door+3.78*k,k>0?PI:0)
    for(let i=0;i<14;i++){
      const u=(i-6.5)*.24
      block(u,.115,22.64,26.36,.1,-.05,bronze)
    }
    panel(0,3.54,23.06,23.34,.12,slate)
    panel(0,3.5,25.9,25.96,.12,gold,'lamp')
  }
  wall(-260.6,door,PI/2)
  block(0,8,15,27.15,-3.62,-14.6,slate,true)
  block(0,8,26.29,27.19,.22,-3.68,bronze)
  for(const k of [-1,1]){
    block(3.91*k,.24,20.8,27.16,.19,-3.7,pearl)
    for(let j=0;j<3;j++)panel(k*(.62+1.23*j),1.16,22.94,26.17,-3.57,
      j===0?0xaf9373:0x537686,'window',.46,1.21)
    panel(k*.17,.063,23.72,24.49,-3.49,pearl)
  }
  for(const z of [-3.02,-1.7,-.38])g.face(gold,[-3.73,26.27,z],[3.73,26.27,z],
    [3.73,26.27,z+.11],[-3.73,26.27,z+.11],'lamp')
  panel(0,7.44,24.04,24.14,-3.48,pearl)
  block(0,10.4,26.26,26.55,1.66,.08,slate)
  panel(0,10.32,26.32,26.39,1.67,gold,'lamp')
  block(0,8.52,26.55,28.14,.63,.03,slate)
  sign(g,'TRIPLA',0,26.91,.71,.86,true)
  // Return the base round Firdonkatu, where the street falls farther east.
  wall(-210.5,-141.3,PI)
  block(-7.3,85.6,14.4,24.7,0,-13,slate,true)
  block(42.8,14.6,14.4,27.1,0,-.34,slate,true)
  for(let i=0;i<25;i++){
    const x=i*4-48
    panel(x,3.92,15,24.6,.035,i%3?stone:0x797470)
    panel(x,3.78,22.24,24.41,.054,slate)
    for(let j=0;j<5;j++)bar(x-1.89,22.44+j*.42,x+1.89,22.44+j*.42,.072,.076,pearl)
  }
}

// A stepped stone toe protects the foot/cycle path below the mapped rock cut.
export function cut(g: ReturnType<typeof atelier>){
  const {wall,block,panel}=g
  wall(-257.6,28,PI/2)
  for(let i=0;i<14;i++){
    const x=i*4+2,y=24.75-i*.14,h=y+1.22+.27*noise(i)
    block(x,3.99,y-.62,h,.18,-2.58,i%3?0x847e76:0x777470,true)
    block(x,4,h,h+.12,.24,-2.68,pearl)
    for(let j=1;j<=3;j++)panel(x,3.99,h-j*.37-.02,h-j*.37,.19,slate)
    panel(x,.062,y-.46,h,.19,slate)
  }
}

// Lined tunnel below the T at Kronqvistinkatu. Support walls stay out of
// the swept path where the two sections of the lower loop join.
const walls=[[-356.22,-258.95,0,13.55],[-348,-260.65,0,18.9],
  [-361.7,-252,10.75,0],[-365.7,-243,18.6,0],[-375,-251.5,0,17.9],[-348,-247.5,0,9.9],
  [-345.61,-242.83,4.87,0],[-377.82,-242.83,5.88,0],[-352,-274.1,8.85,0]]
// The lower road keeps descending between the raised access lanes.
const wings=[[-356.9,1,22.94],[-347.51,-1,24.36]]
export function underpass(g: ReturnType<typeof atelier>){
  const {wall,block,panel}=g
  for(const [u,side,top] of wings){
    wall(u,-242.56,-side*PI/2)
    for(let i=0;i<9;i++){
      const x=-side*(i+.5)*4
      const h=top-(top-22.56)*Math.sqrt(i/8)
      block(x,4,19,h,0,-1.91,stone,true)
      block(x,4,h,h+.13,.066,-1.98,pearl,true)
      panel(x,.053,20,h,.01,slate)
      panel(x,4,h-.39,h-.29,.01,bronze)
    }
  }
  for(const [x,z,w,d] of walls){
    wall(x,z,d?PI/2:0)
    const length=w||d
    block(0,length,18.7,24.01,.26,-.26,stone,true)
    for(const k of [-1,1]){
      for(let j=1;j<length/2;j++)panel(j*2-length/2,.037,20.5,24,k*.268,slate)
      panel(0,length,20.12,20.66,k*.28,slate)
      panel(0,length,21.14,21.33,k*.28,bronze)
      let left=-(length-.55)/2,right=-left
      if(w)for(const [a,b,,depth] of walls){
        if(!depth||Math.abs(Math.abs(z+k*.28-b)-depth/2)>.001)continue
        if(Math.abs(x+right-a)<.26)right=a-x-.26
        if(Math.abs(x+left-a)<.26)left=a-x+.26
      }
      if(left<right)panel((left+right)/2,right-left,23.45,23.55,k*.28,gold,'lamp')
    }
  }
}

export function lowerBlocks(u: number,v: number,y: number){
  if(v>=-242.56&&v<=-206.56&&u>-360&&u< -345&&
     wings.some(([x,side])=>side*(u-x)<.23&&side*(u-x)>-2))return true
  if(v< -240&&y<24.01&&u< -342&&u> -382)return walls.some(([x,z,w,d])=>
    Math.abs(u-x)<(w||.52)/2+.24&&Math.abs(v-z)<(d||.52)/2+.24)
  if(v>=28&&v<=84&&u>=-258.08&&u<=-254.92)return true
  if(v< -141.3||v> -41.3||u< -260.6||u> -160.4||y>=27.1)return false
  if(u<=-246)return y>=15&&(Math.abs(v-door)>=3.75||u>=-257.05||y>=26.29)
  return v<=-128.3&&y>=14.4
}
