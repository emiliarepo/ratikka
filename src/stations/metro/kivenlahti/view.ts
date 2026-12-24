import {Group} from 'three'
import {layDeck} from '../../parts/hall/deck.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {signSymbol} from '../../parts/platforms/symbols.js'
import {exitBoard,hallStrip,liftPair,stationName} from '../../parts/platforms/wayfinding.js'
import {black,kivenlahtiFinish,steel,stone,white} from './finish.js'
import {kivenlahtiFront,type Exterior} from './front.js'
import {escalatorShaft} from './shaft.js'
import {apronEnd,apronHeight,entrance,vestibule,back,banks,barriers,columns,columnV,floors,front,hall,middle,platform,readers,readerV,roof} from './plan.js'

export function* kivenlahtiView(quality:'light'|'high',exterior?:Exterior){
  const group=new Group(),solid=new Batch(p=>p),glass=new Batch(p=>p)
  const {stoneMap,ceilingMap,perforated,gravel}=kivenlahtiFinish(!!exterior)
  const screens=new Batch(p=>p,perforated)
  const ballast=new Batch(p=>p,gravel,undefined,([x,,z])=>[x/3,z/3])
  const tiles=new Batch(p=>p,stoneMap,undefined,([x,,z])=>[x/4,z/4])
  const ceiling=new Batch(p=>p,ceilingMap,undefined,([x,,z])=>[x/4,z/4])
  const boards=signPanels<'landing'|'lift'|'entry'|'exit'|'liftExit'|'street'|'platform'|'gallery'>((c,face,h)=>{
    if(face==='lift')liftPair(c,h,'Kivenlahti','Stensvik')
    else if(face==='landing'){
      stationName(c,0,h/2,'Kivenlahti','Stensvik',1024,undefined,false,false)
      c.fillStyle='#fffcf4'
      c.fillRect(0,h/2,1024,h/2)
      for(const mid of [256,768]){
        signSymbol(c,'lift',mid-h/2,h/2,h/2)
        signSymbol(c,'access',mid,h/2,h/2)
      }
    }else if(face==='entry')hallStrip(c,0,h,'Kivenlahti','Stensvik','A',{lift:true})
    else if(face==='platform'||face==='gallery'){
      c.fillStyle='#fffcf4'
      c.fillRect(0,0,1024,h)
      signSymbol(c,'↑',0,0,h)
      signSymbol(c,'M',h,0,h)
      if(face==='gallery'){
        signSymbol(c,'lift',2*h,0,h)
        signSymbol(c,'access',3*h,0,h)
      }
      c.fillStyle='#141820'
      c.font='bold '+Math.floor(h*.46)+'px Arial'
      c.textBaseline='middle'
      c.fillText(face==='gallery'?'Hissit   Hissar   Lifts':'M1   Vuosaari   Nordsjö',h*(face==='gallery'?4.2:2.2),h*.52,1024-h*(face==='gallery'?4.4:2.4))
    }else exitBoard(c,0,h,['A','Kivenlahdentori','Stensviksplatsen'],'↑',0,1024,h,face==='exit'?'escalator':face==='liftExit')
  })
  for(const {plan,y,open} of floors){
    yield
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    layDeck(plan,at,roof,tiles,0xd0cec9,ceiling,white)
    for(let i=0;i<plan.length;i++){
      yield
      if(open.includes(i))continue
      const j=(i+1)%plan.length
      const [x,,z]=at(i),[u,,v]=at(j)
      const window=y===hall&&(i===8||i===10)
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
        }else{
          // The hall is cast concrete. The turn below it is pale stone.
          face(solid,.12,roof,y===hall?[0xb7b5b0,0xbdbbb6,0xb3b1ac][n%3]:n%2?0xdedbd4:0xe1dfd8)
          for(const h of [1.32,2.52,3.72])face(solid,h,h+.012,0xb6b4ae)
        }
        const [a,,b]=p(n,0),w=window?.105:.017
        // Keep the glazing mullions behind the header and its signs.
        if(window&&(i===8?n>=count-1:n<2)){
          solid.box(a,y,b,w,2.55,w,black)
          solid.box(a,y+3.2,b,w,roof-3.2,w,black)
        }else solid.box(a,y,b,w,roof,w,window?black:steel)
      }
    }
  }
  yield* kivenlahtiFront({solid,glass,ceiling,screens,ballast},boards,exterior)
  // The guide branches toward the lift gallery before the reader line and runs on to the doors.
  const ribs=guideRibs([-.105,-.035,.035,.105],.032,0xe2c46a)
  const sill=(d:number,h=0):Point=>{const [u,v]=entrance(d);return [u,apronHeight(d)+h,v]}
  const bend=sill(-4.6)
  floorGuide(solid,[[27,hall,.4],[27,hall,bend[2]],bend,sill(-vestibule)],ribs,.011)
  if(exterior)floorGuide(solid,[sill(0),sill(apronEnd)],ribs,.011)
  for(const v of [.4,4.6])floorGuide(solid,[[27,hall,v],[24.6,hall,v]],ribs,v===.4?.011:.013)
  // Black studded pads warn before both banks. The same black bands cross the turn on -1.
  const pad=0x2d2d2d,studs=0x565655
  function warning(x:number,y:number,z:number,w:number,d:number){
    solid.box(x,y+.004,z,w,.006,d,pad)
    for(let i=0;i<Math.floor(w/.3);i++)for(let j=0;j<Math.floor(d/.3);j++)
      solid.box(x-w/2+.15+i*.3,y+.01,z-d/2+.15+j*.3,.07,.006,.07,studs)
  }
  warning(34.5,hall,30.75,5.4,.9)
  warning(34.5,middle,.75,5.4,.9)
  warning(25.75,middle,-5,.9,5.4)
  floorGuide(solid,[[34.5,hall,31.2],[34.5,hall,bend[2]-.12]],[[-.3,.3,pad]],.008)
  floorGuide(solid,[[26.2,middle,-5],[34.5,middle,-5],[34.5,middle,.3]],[[-.3,.3,pad]],.008)
  for(const [x,y,side] of [[front,platform,-1],[back,hall,1]]){
    yield
    solid.box(x,y+2.45,2.5,.15,roof-2.45,7.4,y===platform?0x292934:stone)
    for(const [v,w] of [[-1.015,.37],[2.5,1.74],[6.015,.37]])solid.box(x,y,v,.15,2.45,w,steel)
    boards.face([x+side*.1,y+2.91,2.5+side*3],[x+side*.1,y+2.91,2.5-side*3],.62,y===hall?'lift':'landing')
  }
  for(const z of [-1.12,6.12])solid.box(front/2,platform+roof-.07,z,front,.065,.15,black)
  for(let i=1;i<21;i+=2)for(const z of [.4,2.5,4.6])solid.box(i,platform+roof-.06,z,.14,.05,.14,white)
  solid.box(front/2,platform+.005,2.5,front,.005,.056,0xe2c46a)
  for(let i=26;i<39;i+=2)solid.box(i,middle+roof-.08,-3,.09,.04,8.7,white)
  for(let i=25;i<43;i+=2)solid.box(i,hall+roof-.08,32.8,.09,.04,5.4,white)
  for(let i=0;i<30;i+=2)solid.box(27.5,hall+roof-.09,i,7.6,.05,.12,white)
  for(const x of readers){
    yield
    solid.box(x,hall,readerV,.12,1.08,.14,steel)
    solid.box(x,hall+1.04,readerV,.2,.29,.2,black)
    solid.box(x,hall+1.12,readerV+.11,.15,.13,.025,0x2384c2)
    solid.box(x,hall+.003,readerV+.75,.7,.004,.42,0x2b78b4)
  }
  // The yellow line marks the platform area. Blue panels guide people toward the readers.
  solid.box(33.2,hall+.003,readerV,18.6,.003,.09,0xe0ab2c)
  for(const [a,b] of barriers){
    yield
    for(const x of [a,b])solid.box(x,hall,readerV,.06,1,.06,steel)
    solid.box((a+b)/2,hall+.97,readerV,b-a+.06,.05,.06,steel)
    solid.box((a+b)/2,hall+.42,readerV,b-a-.1,.46,.03,0x2874b2)
  }
  solid.box(0,platform,-1.65,.12,roof,.9,stone)
  solid.box(0,platform+2.74,-.85,.18,.83,13.95,black)
  boards.face([-.1,platform+2.8,-7.77],[-.1,platform+2.8,-2.23],.7,'exit')
  boards.face([-.1,platform+2.8,-1.1],[-.1,platform+2.8,6.1],.7,'liftExit')
  boards.face([.1,platform+2.8,-2.23],[.1,platform+2.8,-7.77],.7,'platform')
  boards.face([.1,platform+2.8,6.1],[.1,platform+2.8,-1.1],.7,'platform')
  for(const [x,y,z] of [[34.5,middle,1.45],[34.5,hall,30],[27.5,hall,25]]){
    yield
    solid.box(x,y+2.76,z,5.7,.72,.12,black)
    for(const side of [-1,1])solid.box(x+side*2.35,y+3.48,z,.04,roof-3.48,.04,steel)
    boards.face([x-2.8,y+2.8,z+.07],[x+2.8,y+2.8,z+.07],.64,x===27.5?'gallery':'entry')
    boards.face([x+2.8,y+2.8,z-.07],[x-2.8,y+2.8,z-.07],.64,x===27.5?'street':'exit')
  }
  solid.box(25.4,middle+2.76,-5,.12,.72,5.7,black)
  boards.face([25.47,middle+2.8,-2.2],[25.47,middle+2.8,-7.8],.64,'platform')
  for(const side of [-1,1])solid.box(25.4,middle+3.48,-5+side*2.35,.04,roof-3.48,.04,steel)
  for(const x of columns){
    yield
    solid.box(x,hall,columnV,.36,roof,.36,0xb9b7b1)
    solid.box(x,hall,columnV,.38,.16,.38,steel)
  }
  const stairs:{update(t:number):void;dispose():void}[]=[]
  for(const bank of banks)stairs.push(yield* escalatorShaft(group,bank,ceilingMap,quality))
  const release=[yield* solid.finishing(group),yield* glass.finishing(group,.32),yield* boards.finishing(group),yield* tiles.finishing(group),yield* ceiling.finishing(group),yield* screens.finishing(group),yield* ballast.finishing(group),
    ()=>perforated?.dispose(),()=>gravel?.dispose(),
    ()=>stoneMap?.dispose(),()=>ceilingMap?.dispose()]
  return {group,update(seconds:number){for(const stair of stairs)stair.update(seconds)},
    dispose(){for(const stair of stairs)stair.dispose();for(const free of release)free()}}
}
