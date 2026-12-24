import {Group,type Texture} from 'three'
import type {Steps} from '../../../core/works.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {flightModel,type Flight} from '../../parts/hall/flights.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {black,steel,stone,white} from './finish.js'
import {roof} from './plan.js'

/** One bank of escalators in its sloping shaft. */
export function* escalatorShaft(group:Group,bank:Flight,ceilingMap:Texture|undefined,quality:'light'|'high'):Steps<{update(t:number):void;dispose():void}>{
  const {u,v,low:y,run,rise,up:[,turn]}=bank
  // The shaft carries the flight, so the model starts at its foot.
  const stair=flightModel({...bank,u:0,v:0,low:0,up:[1,0]},quality,'glass')
  const shaft=new Group(),shell=new Batch(p=>p)
  const soffit=new Batch(p=>p,ceilingMap,undefined,([s,,t])=>[s/4,t/4])
  shaft.position.set(u,y,v)
  shaft.rotation.y=turn?-Math.PI/2:0
  shaft.add(stair.group)
  group.add(shaft)
  const p=(s:number,t:number,h:number):Point=>[s,escalatorHeight(s,run,rise)+h,t]
  const count=Math.ceil(run*2)
  // Open the final six metres to the glazed gallery at hall level.
  const reveal=run*(count-12)/count
  if(turn){
    const h=escalatorHeight(reveal,run,rise)+roof
    shell.quad([reveal,h,-2.9],[reveal,h,2.9],[reveal,rise+roof,2.9],[reveal,rise+roof,-2.9],0xd6d5ce)
    for(const t of [-1.45,0,1.45])shell.box(reveal,h,t,.025,rise+roof-h,.014,steel)
    soffit.quad([reveal,rise+roof,-2.9],[reveal,rise+roof,2.9],[run,rise+roof,2.9],[run,rise+roof,-2.9],white)
  }
  for(let i=0;i<count;i++){
    const a=i*run/count,b=(i+1)*run/count
    const open=turn&&a>=reveal
    for(const t of [-2.9,2.9]){
      if(open){
        shell.quad(p(a,t,-.25),p(b,t,-.25),[b,rise,t],[a,rise,t],white)
        continue
      }
      shell.quad(p(a,t,-.25),p(b,t,-.25),p(b,t,roof),p(a,t,roof),
        turn?white:i%8<4?stone:0xd2cfc8,[.58,.58,1,1])
      if(i%4===0)shell.box(a,p(a,t,0)[1],t,.022,roof,.022,steel)
    }
    shell.quad(p(a,-2.9,-.25),p(a,2.9,-.25),p(b,2.9,-.25),p(b,-2.9,-.25),black)
    if(!open)soffit.quad(p(a,-2.9,roof),p(a,2.9,roof),p(b,2.9,roof),p(b,-2.9,roof),white)
    if(!open&&i%3===1){
      const [x,h]=p(a,0,roof)
      shell.box(x,h-.1,0,.14,.05,5.7,0xfffdfa)
      for(let j=-5;j<=5;j++)shell.box(x+.07,h-.08,j*.46,.055,.03,.055,black)
    }
  }
  const free=yield* shell.finishing(shaft),freeCeiling=yield* soffit.finishing(shaft)
  return {update:stair.update,dispose(){free();freeCeiling();stair.dispose()}}
}
