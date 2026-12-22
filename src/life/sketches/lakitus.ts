import {mod,smooth} from '../../core/route.js'
import {studentCap} from '../people/headwear.js'
import {V} from '../people/kit.js'
import {beat,blend,glance,towards,type Scene,type Spot} from './staging.js'

const TOP=.86,CROWN=14,CAPS=20.5,CREW=[[0,.62],[-.66,-.3],[.68,-.26]] as const

/** The students of Kontula wash and cap their own monument for Vappu. It is a bollard. */
export const lakitus:Scene={
  id:'lakitus',station:'Kontula',x:7660,y:30.23,z:-7253,yaw:0,room:5.4,length:36,
  gate:{seasons:['spring'],fromHour:10,toHour:22},
  build(part){
    const bollard=part(1,({loft})=>loft(0x9a9b98,[[0,.15,.15],[.05,.13,.13],[.74,.115,.115],[.82,.1,.1],[TOP,.05,.05]],16),'paint')
    const cap=part(1,kit=>studentCap(kit))
    const brush=part(1,({box})=>{
      box(0x3d8fd1,0,0,.06,.014,.012,.18)
      box(0xf7f7f2,0,-.014,-.02,.014,.018,.035)
    })
    const foam=part(14,({ball})=>ball(0xf6fafc,0,0,0,.02,.02,.02))
    const tape=part(1,({tube})=>tube(0xf4cf3a,0,0,0,.125,.009,20))
    return ({t,clock,base,player,floor,crowd,cast,say})=>{
      const y=floor(0,0),leaning=!!player&&Math.hypot(player.x,player.z)<1.4
      if(leaning&&t>1)say('Älä nojaa juhlakaluun. · Please don’t lean on the guest of honour.')
      if(t>2)say('Korvien takaa myös. · Behind the ears, too.')
      if(t>10.6)say('Viisikymmentäkahdeksan. Ei ole kasvanut. · Fifty-eight. It hasn’t grown.')
      if(t>CAPS+1.2)say('Hyvää vappua! · Happy Vappu!')
      if(t>29)say('Valmistui viimeinkin. · It graduated at last.')

      bollard(base,undefined,0,y,0)
      const wash=beat(t,.4,7.6),measure=beat(t,8.2,12.8),low=smooth(Math.max(0,Math.min(1,(t-CROWN+1.2)/1.2)))
      const scrub=.1*Math.sin(clock*13),brushAt:Spot=blend([.24,.86,-.12],[.05+scrub,.8,-.47],wash)
      // From the bearer's hands to the crown of the bollard.
      const carried=1-low,capY=TOP-.045+.4*carried
      cap(base,undefined,.44*carried,y+capY,-.17*carried,0,-.4*carried)
      if(wash>.4)for(let i=0;i<14;i++){
        const f=mod(clock*.35+i/14,1),a=i*2.4
        foam(base,undefined,.13*Math.sin(a),y+.84-.5*f,.13*Math.cos(a),0,0,0,1-.6*f,1-.6*f,1-.6*f)
      }
      if(measure>.6)tape(base,undefined,0,y+.76,0,.04*Math.sin(clock*2))
      const wearing=t>CAPS+.4,donning=beat(t,CAPS-.5,CAPS+1.1,.5),clapping=t>CAPS+2&&t<28
      const solemn=t>CROWN+.4&&t<CAPS-.6
      const hands=(i:number,left:Spot,right:Spot):{left:Spot;right:Spot}=>{
        const lift:Spot=[.13,1.68,-.08],k=.04+.13*Math.abs(Math.sin(clock*7+i*1.3))
        if(clapping){const f=beat(t,CAPS+2,28);return {left:blend(left,[-k,1.18,-.36],f),right:blend(right,[k,1.18,-.36],f)}}
        return {left,right:blend(right,lift,donning)}
      }
      const rest=[[-.25,.8,0],[.25,.8,0]] as const
      const person=(n:number,x:number,z:number,left:Spot,right:Spot,bow=0)=>{
        const yaw=towards(x,z,0,0),turn=leaning&&player?glance({x,z,yaw},player.x,player.z):undefined
        cast(n,{x,z,yaw,pose:'stand',bow,wears:wearing?'cap':undefined,hands:hands(n,left,right),
          look:turn??[.03*Math.sin(clock*.6+n),solemn?-.34:-.2+.05*Math.sin(clock*.5+n)]})
        return yaw
      }
      person(0,...CREW[0],rest[0],brushAt,.45*wash)
      if(t<8)brush(base,undefined,brushAt[0],y+brushAt[1],CREW[0][1]+brushAt[2],0,0,0)
      person(1,...CREW[1],blend(rest[0],[-.13,.8,-.62],measure),blend(rest[1],[.13,.8,-.62],measure),.4*measure)
      const bearing=t<CROWN?1:1-smooth(Math.min(1,(t-CROWN)/1))
      const palm=.86+.4*carried
      person(2,...CREW[2],blend(rest[0],[-.14,palm,-.32-.3*low],bearing),blend(rest[1],[.14,palm,-.32-.3*low],bearing),.3*low*bearing)
      const n=crowd?7:4
      for(let i=0;i<n;i++){
        const a=(i-(n-1)/2)*.36
        person(3+i,3.3*Math.sin(a),3.3*Math.cos(a),...rest)
      }
    }
  }
}
