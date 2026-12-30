import {MathUtils} from 'three'
import type {Trails} from './trails.js'

/** Runners on each side of a car, and new ones a second in hard rain. */
const MOST=150,NEW=26
/** The most strokes of one step: the bed and the head of every runner, and those that go over an edge of the picture once more. */
export const STROKES=2*MOST*3
/** Squares of the glass, 2 cm wide, that remember where water ran. It rather runs where the glass is wet. */
const CELL=.02
/** Metres a second at which the air pushes water aside as hard as its weight pulls it down. */
const EVEN=13

interface Runner {x:number;y:number;vx:number;/** How heavy it is, about 1. */mass:number;/** Seconds for which it still sticks. */stuck:number;/** Its own rhythm. */own:number;alive:boolean}

/** The water that runs down the windows on both sides of a car, on panes `wide` by `high` metres that go on at their other end. */
export function createRivers(wide:number,high:number,rand=Math.random){
  const across=Math.round(wide/CELL),up=Math.round(high/CELL)
  const sides=[0,1].map(()=>({runners:Array.from({length:MOST},():Runner=>({x:0,y:0,vx:0,mass:0,stuck:0,own:0,alive:false})),wet:new Float32Array(across*up),due:0}))
  const cell=(x:number,y:number)=>MathUtils.clamp(Math.floor(y/CELL),0,up-1)*across+(Math.floor(x/CELL)%across+across)%across
  let time=0
  return {
    sides,
    clear(){for(const {runners,wet} of sides){wet.fill(0);for(const one of runners)one.alive=false}},
    /** `speed` is that of the car, below 0 when it runs backwards. Water on the left, side 0, and on the right leans back alike, and as `x` counts
     * forwards on one and backwards on the other, `x` falls on the right. */
    step(dt:number,rain:number,speed:number,lay:Trails['add']){
      time+=dt
      const wind=(speed/EVEN)**2*Math.sign(speed),gale=Math.min(1.6,Math.abs(wind)),dried=Math.exp(-dt/7)
      for(const [row,side] of sides.entries()){
        const facing=row?1:-1,{wet,runners}=side
        for(let i=0;i<wet.length;i++)wet[i]*=dried
        side.due=Math.min(side.due+dt*NEW*rain*(1+.5*gale),4)
        for(const one of runners){
          if(!one.alive){
            if(side.due<1)continue
            side.due--
            Object.assign(one,{x:rand()*wide,y:rand()<.6?high-.02:high*rand(),vx:0,mass:.5+.7*rand()**2,stuck:.4*rand(),own:rand()*100,alive:true})
            continue
          }
          const {x,y}=one,here=wet[cell(x,y)]
          // It sticks to dry glass, lets go when it has grown, and is shaken loose at speed.
          one.stuck-=dt*(1+5*here+3*gale)
          one.mass+=dt*rain*.12
          // Even while it sticks it creeps.
          if(one.stuck>0&&one.mass<1.5)one.y-=dt*.004*one.mass
          else{
            if(one.stuck<-.25-.9*one.mass-2*here)one.stuck=(.08+.9*rand()**2)*(1-.8*Math.min(1,gale))
            const fall=(.05+.21*one.mass**1.6)*(1+1.1*here)
            // Whichever way is wetter below draws it in, but its weight counts for more. Otherwise it still runs askew down the old ways when the tram has stopped.
            const at=(aside:number)=>wet[cell(x+aside,y-.03)],pull=at(.02)+at(.04)-at(-.02)-at(-.04)
            const shake=Math.sin(time*31+one.own*7)*.6+Math.sin(time*53+one.own*13)*.4,wander=Math.sin(y*23+one.own)*.5+Math.sin(y*61+one.own*3)*.5
            const goal=fall*(MathUtils.clamp(pull*.8,-.3,.3)+wander*.16)-facing*wind*(.17+.2*one.mass)+shake*.16*gale
            one.vx+=(goal-one.vx)*Math.min(1,dt*9)
            one.x+=one.vx*dt
            one.y-=(fall*(1-.35*Math.min(1,gale))+shake*.05*gale)*dt
            // It drinks the drops on its way and leaves some of itself behind.
            one.mass=Math.min(2.6,one.mass+Math.hypot(one.x-x,one.y-y)*(.55*rain*(1-here)+.3*here-.62))
          }
          wet[cell(one.x,one.y)]=Math.min(1,here+dt*9)
          const lift=row*high,half=.0052+.0042*Math.min(2.4,one.mass)
          lay(x,y+lift,one.x,one.y+lift,half,Math.min(1,.34+.32*one.mass),0,1)
          lay(one.x-(one.x-x)*.2,one.y+lift+.001,one.x,one.y+lift,half*1.05,0,Math.min(1.3,.75+.3*one.mass))
          if(one.y<.02||one.mass<.16)one.alive=false
        }
      }
    }
  }
}
