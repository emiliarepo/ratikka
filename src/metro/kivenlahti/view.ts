import {Group,ShapeUtils,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {signPanels} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {exitBoard,hallStrip,liftPair} from '../stations/wayfinding.js'
import {back,banks,floors,front,hall,middle,pitch,platform,readers} from './plan.js'

const roof=4.19,white=0xf2f1e9,stone=0xc8c3ba,black=0x252629,steel=0x82898c

export function kivenlahtiView(quality:'light'|'high'){
  const group=new Group(),solid=new Batch(p=>p),glass=new Batch(p=>p)
  const boards=signPanels<'lift'|'entry'|'exit'|'liftExit'>((c,face,h)=>{
    if(face==='lift')liftPair(c,h,'Kivenlahti','Stensvik')
    else if(face==='entry')hallStrip(c,0,h,'Kivenlahti','Stensvik','A',{lift:true})
    else exitBoard(c,0,h,['A','Kivenlahdentori','Stensviksplatsen'],'↑',0,1024,h,face==='liftExit'?true:'escalator')
  })
  for(const {plan,y,open} of floors){
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      solid.quad(at(a),at(b),at(c),at(c),0xaba9a4)
      solid.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),white)
    }
    for(let i=0;i<plan.length;i++){
      if(open.includes(i))continue
      const j=(i+1)%plan.length
      const [x,,z]=at(i),[u,,v]=at(j)
      const window=y===hall&&i===8
      const guard=y===hall&&(i===2||i===4)
      const count=Math.ceil(Math.hypot(u-x,v-z)/(window||guard?1.5:2.2))
      const p=(n:number,h:number):Point=>[x+(u-x)*n/count,y+h,z+(v-z)*n/count]
      for(let n=0;n<count;n++){
        const face=(batch:Batch,a:number,b:number,color:number)=>
          batch.quad(p(n,a),p(n+1,a),p(n+1,b),p(n,b),color,[.62,.65,1,1])
        face(solid,0,.12,black)
        if(guard){
          face(glass,.12,1.14,0x83a6a8)
          face(solid,1.14,1.19,steel)
          continue
        }
        if(window){
          face(glass,.12,roof,0x829eaa)
          for(const h of [1,2.52,roof-.12])face(solid,h,h+.085,steel)
        }else face(solid,.12,roof,n%2?stone:0xd3cfc6)
        const [a,,b]=p(n,0),w=window?.105:.017
        solid.box(a,y,b,w,roof,w,window?black:steel)
      }
    }
  }
  for(const [x,y,side] of [[front,platform,-1],[back,hall,1]]){
    solid.box(x,y+2.45,2.5,.15,roof-2.45,7.4,stone)
    for(const [v,w] of [[-1.015,.37],[2.5,1.74],[6.015,.37]])solid.box(x,y,v,.15,2.45,w,steel)
    boards.face([x+side*.1,y+2.6,2.5+side*3],[x+side*.1,y+2.6,2.5-side*3],.62,y===hall?'lift':'liftExit')
  }
  // The illuminated ceiling has an irregular black perforation pattern.
  function lights(batch:Batch,x:number,y:number,z:number,width:number,index:number){
    batch.box(x,y-.08,z,.09,.04,width,0xfffcf4)
    for(let j=0;j<(quality==='high'?21:6);j++){
      const d=.025+.046*((j*13+index*17)%19)/19
      batch.box(x+.54*Math.sin(j*73+index),y-.025,z+width*((j*37+index*53)%101/101-.5),d,.02,d,black)
    }
  }
  for(let i=1;i<21;i+=2)lights(solid,i,platform+roof,2.5,7.25,i)
  for(let i=26;i<39;i+=2)lights(solid,i,middle+roof,-3,9.7,i)
  for(let i=25;i<43;i+=2)lights(solid,i,hall+roof,32.8,5.4,i)
  for(let i=0;i<30;i+=2)solid.box(27.5,hall+roof-.09,i,7.6,.05,.12,white)
  for(const x of readers){
    solid.box(x,hall,31.4,.12,1.08,.14,steel)
    solid.box(x,hall+1.04,31.4,.2,.29,.2,black)
    solid.box(x,hall+1.12,31.51,.15,.13,.025,0x2384c2)
  }
  solid.box(0,platform,-1.65,.12,roof,.9,stone)
  solid.box(0,platform+2.74,-.85,.18,.83,13.95,black)
  boards.face([-.1,platform+2.8,-7.77],[-.1,platform+2.8,-2.23],.7,'exit')
  boards.face([-.1,platform+2.8,-1.1],[-.1,platform+2.8,6.1],.7,'liftExit')
  boards.face([31.7,middle+2.8,2],[37.3,middle+2.8,2],.64,'exit')
  boards.face([37.3,hall+2.8,30],[31.7,hall+2.8,30],.64,'entry')
  const stairs=banks.map(({u,v,y,run,rise,turn})=>{
    const stair=createEscalator({run,rise,width:3*pitch,lanes:3,skirt:'glass',quality})
    // Shared three-lane model puts its origin between lanes one and two.
    stair.group.position.z=-pitch/2
    const shaft=new Group(),shell=new Batch(p=>p)
    shaft.position.set(u,y,v)
    shaft.rotation.y=turn?-Math.PI/2:0
    shaft.add(stair.group)
    group.add(shaft)
    const p=(s:number,t:number,h:number):Point=>[s,escalatorHeight(s,run,rise)+h,t]
    const count=Math.ceil(run*2)
    // Open the final six metres to the glazed gallery at hall level.
    const reveal=run-6
    if(turn){
      const h=escalatorHeight(reveal,run,rise)+roof
      shell.quad([reveal,h,-2.9],[reveal,h,2.9],[reveal,rise+roof,2.9],[reveal,rise+roof,-2.9],white)
      shell.quad([reveal,rise+roof,-2.9],[reveal,rise+roof,2.9],[run,rise+roof,2.9],[run,rise+roof,-2.9],white)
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
      for(const h of open?[-.25]:[-.25,roof])shell.quad(p(a,-2.9,h),p(a,2.9,h),p(b,2.9,h),p(b,-2.9,h),h<0?black:white)
      if(!open&&i%3===1){
        const [x,h]=p(a,0,roof)
        shell.box(x,h-.1,0,.14,.05,5.7,0xfffdfa)
        for(let j=-5;j<=5;j++)shell.box(x+.07,h-.08,j*.46,.055,.03,.055,black)
      }
    }
    const free=shell.finish(shaft)
    return {update:stair.update,dispose(){free();stair.dispose()}}
  })
  const release=[solid.finish(group),glass.finish(group,.32),boards.finish(group)]
  return {group,update(seconds:number){for(const stair of stairs)stair.update(seconds)},
    dispose(){for(const stair of stairs)stair.dispose();for(const free of release)free()}}
}
