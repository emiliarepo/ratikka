import {Group,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {flightModel} from '../../parts/hall/flights.js'
import {batchArtwork,signPanels} from '../../parts/platforms/finishes.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {signSymbol} from '../../parts/platforms/symbols.js'
import {exitBoard,hallStrip,liftPair,stationName} from '../../parts/platforms/wayfinding.js'
import {apronEnd,apronHeight,apronWidth,canopyDepth,facade,entrance,halfWidth,vestibule,back,banks,barriers,columns,columnV,floors,front,hall,middle,platform,readers,readerV,roof} from './plan.js'

const white=0xf2f1e9,stone=0xc8c3ba,black=0x252629,steel=0x82898c

export function* kivenlahtiView(quality:'light'|'high',exterior?:{outline:[number,number][];tip:[number,number]}){
  const group=new Group(),solid=new Batch(p=>p),glass=new Batch(p=>p)
  const stoneMap=typeof document==='undefined'?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#b9b8b5'
    c.fillRect(0,0,256,256)
    for(let i=0;i<16;i++){
      const v=244+(i*7)%11
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(i%4*64,Math.floor(i/4)*64,63,63)
    }
  })
  const ceilingMap=typeof document==='undefined'?undefined:batchArtwork(512,512,c=>{
    c.fillStyle='#fff'
    c.fillRect(0,0,512,512)
    let seed=711
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
    c.fillStyle='#27272b'
    for(let i=0;i<640;i++){
      c.beginPath()
      c.arc(6+500*noise(),6+500*noise(),1+5*noise()**2,0,2*Math.PI)
      c.fill()
    }
  })
  // ALA's photograph 2143 shows dark sheets with rows of round holes thinning towards the ground.
  const perforated=typeof document==='undefined'||!exterior?undefined:batchArtwork(1024,512,c=>{
    c.fillStyle='#26343d'
    c.fillRect(0,0,1024,512)
    let seed=2143
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
    for(let i=0;i<8;i++){
      const end=230+150*noise()
      for(let y=10;y<end;){
        const rows=1+Math.floor(5*noise()),radius=noise()>.35?3.6:1.9
        for(let k=0;k<rows&&y<end;k++,y+=11){
          c.fillStyle='#8f9a94'
          for(let x=8;x<126;x+=11){
            c.beginPath()
            c.arc(i*128+x,y,radius,0,2*Math.PI)
            c.fill()
          }
        }
        y+=5+11*Math.floor(2.4*noise())
      }
      c.fillStyle='#161f25'
      c.fillRect(i*128,0,2,512)
      c.fillRect(i*128,395+30*(i%3),128,1.5)
    }
  })
  const screens=new Batch(p=>p,perforated)
  const gravel=typeof document==='undefined'||!exterior?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#c9c6bf'
    c.fillRect(0,0,256,256)
    let seed=925
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
    for(let i=0;i<5200;i++){
      const tone=Math.floor(150+90*noise())
      c.fillStyle=`rgba(${tone},${tone-3},${tone-9},.6)`
      c.fillRect(256*noise(),256*noise(),1+2*noise(),1+2*noise())
    }
  })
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
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      yield
      tiles.quad(at(a),at(b),at(c),at(c),0xd0cec9)
      ceiling.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),white)
    }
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
  function door(d:number,l:number,h:number):Point{
    const [u,v]=entrance(d,l)
    return [u,apronHeight(d)+h,v]
  }
  function panel(batch:Batch,d:number,a:number,b:number,low:number,high:number,color:number){
    batch.quad(door(d,a,low),door(d,b,low),door(d,b,high),door(d,a,high),color)
  }
  for(const d of [0,-vestibule]){
    yield
    panel(glass,d,-halfWidth,halfWidth,3.2,roof,0x829eaa)
    panel(solid,d,-apronWidth,apronWidth,2.55,3.2,black)
    // One board faces the street and one faces the hall. Both screens are glass, so a second pair would show through.
    if(d===0)boards.face(door(d+.045,3,2.59),door(d+.045,-3,2.59),.57,'entry')
    else boards.face(door(d-.045,-3,2.59),door(d-.045,3,2.59),.57,'street')
    for(const side of [-1,1]){
      yield
      const a=side*halfWidth,b=side*apronWidth
      if(d!==0)panel(glass,d,a,b,0,roof,0x829eaa)
      for(const l of [a,b]){
        panel(solid,d+.02,l-.055,l+.055,0,2.55,steel)
        panel(solid,d+.02,l-.055,l+.055,3.2,roof,steel)
      }
      panel(solid,d+.02,a,b,0,.12,black)
      for(let j=1;j<16;j++)for(const h of [1.01,1.08]){
        const l=a+(b-a)*j/16
        panel(solid,d+.035,l-.018,l+.018,h,h+.036,white)
      }
    }
  }
  for(const side of [-1,1]){
    yield
    const l=side*apronWidth
    glass.quad(door(0,l,0),door(-vestibule,l,0),door(-vestibule,l,roof),door(0,l,roof),0x92afb4)
    for(const h of [0,1.01,2.55])solid.quad(door(0,l,h),door(-vestibule,l,h),
      door(-vestibule,l,h+.065),door(0,l,h+.065),steel)
  }
  if(!exterior){
    panel(glass,0,-halfWidth,halfWidth,0,2.55,0x829eaa)
    panel(solid,-.02,-.04,.04,0,2.55,steel)
    for(const h of [1.01,1.08])panel(solid,-.02,-halfWidth,halfWidth,h,h+.03,white)
  }
  function paving(a:number,b:number,l:number,r:number,h:number,color:number){
    solid.quad(door(a,l,h),door(a,r,h),door(b,r,h),door(b,l,h),color)
  }
  paving(-vestibule,0,-apronWidth,apronWidth,.006,0x55595a)
  for(let i=0;i<24;i++)paving(-.1*i-.06,-.1*i-.04,-3,3,.009,steel)
  if(exterior){
    for(let i=0;i<12;i++){
      const a=i*apronEnd/12,b=(i+1)*apronEnd/12
      for(let j=-2;j<2;j++)paving(a,b,j*1.6,(j+1)*1.6,0,(i+j)%2?0xaca9a3:0xb1afaa)
      paving(a,a+.018,-apronWidth,apronWidth,.003,steel)
    }
    for(const l of [-apronWidth,apronWidth]){
      solid.quad(door(0,l,0),door(apronEnd,l,0),door(apronEnd,l,-.5),door(0,l,-.5),stone)
      paving(0,apronEnd,l,l-Math.sign(l)*.12,.004,white)
    }
    // The triangular roof projects farther than the paving at its western tip.
    const tip=canopyDepth,[left,right]=facade
    for(const edge of facade){
      const inner=Math.sign(edge)*apronWidth
      for(let i=0;i<4;i++){
        const a=inner+(edge-inner)*i/4,b=inner+(edge-inner)*(i+1)/4
        paving(0,tip,a,b,0,i%2?0xaca9a3:0xb1afaa)
      }
      panel(solid,tip,inner,edge,-1,0,stone)
      solid.quad(door(0,edge,0),door(tip,edge,0),door(tip,edge,-1),door(0,edge,-1),stone)
    }
    const rim=[...exterior.outline,exterior.tip]
    const at=(i:number,y:number):Point=>[rim[i][0],y,rim[i][1]]
    const top=15.05
    for(const [a,b,c] of ShapeUtils.triangulateShape(exterior.outline.map(p=>new Vector2(...p)),[]))
      ballast.quad(at(a,top),at(b,top),at(c,top),at(c,top),0xbcbebc)
    ballast.quad(at(0,top),at(1,top),at(8,top),at(8,top),0xbcbebc)
    // A pressed metal kerb closes the roof edge, including the canopy tip.
    for(const [i,j] of [[1,2],[2,3],[6,7],[7,0],[0,8],[8,1]]){
      const a=at(i,top),b=at(j,top),length=Math.hypot(b[0]-a[0],b[2]-a[2])
      const side=(p:Point,out:number,h:number):Point=>[p[0]-(b[2]-a[2])/length*out,p[1]+h,p[2]+(b[0]-a[0])/length*out]
      for(const out of [-.17,.17])solid.quad(side(a,out,-.04),side(b,out,-.04),side(b,out,.3),side(a,out,.3),0xb9bab5,[.8,.8,1,1])
      solid.quad(side(a,-.17,.3),side(b,-.17,.3),side(b,.17,.3),side(a,.17,.3),0xd4d5d0)
    }
    ceiling.quad(at(0,hall+roof),at(1,hall+roof),at(8,hall+roof),at(8,hall+roof),white)
    for(const [i,j] of [[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[0,8],[8,1]]){
      const base=i===8||j===8?hall+roof:9.33
      const p=at(i,0),q=at(j,0),bays=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[2]-p[2])/2.9))
      const wall=(k:number,y:number):Point=>[p[0]+(q[0]-p[0])*k/bays,y,p[2]+(q[2]-p[2])*k/bays]
      for(let k=0;k<bays;k++)solid.quad(wall(k,base),wall(k+1,base),wall(k+1,top),wall(k,top),[0xcdcec9,0xd3d4cf,0xc8c9c4][k%3],[.72,.72,1,1])
    }
    for(const [i,l] of [[0,right],[1,left]]){
      solid.quad(at(i,9.33),door(0,l,-1.01),door(0,l,roof),at(i,hall+roof),stone)
    }
    // ALA's long section sets the tall screened plant back from the low entrance.
    const screen=[2,3,4,5,6,7]
    for(const [a,b,c] of ShapeUtils.triangulateShape(screen.map(i=>new Vector2(...rim[i])),[]))
      solid.quad(at(screen[a],21.93),at(screen[b],21.93),at(screen[c],21.93),at(screen[c],21.93),steel)
    for(const [i,a] of screen.entries()){
      const b=screen[(i+1)%screen.length]
      const p=at(a,0),q=at(b,0),width=Math.hypot(q[0]-p[0],q[2]-p[2])/14.4
      screens.quad(at(a,top),at(b,top),at(b,21.93),at(a,21.93),0xffffff,[.86,.86,1,1],width)
    }
  }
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
  for(const bank of banks){
    yield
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
    stairs.push({update:stair.update,dispose(){free();freeCeiling();stair.dispose()}})
  }
  const release=[yield* solid.finishing(group),yield* glass.finishing(group,.32),yield* boards.finishing(group),yield* tiles.finishing(group),yield* ceiling.finishing(group),yield* screens.finishing(group),yield* ballast.finishing(group),
    ()=>perforated?.dispose(),()=>gravel?.dispose(),
    ()=>stoneMap?.dispose(),()=>ceilingMap?.dispose()]
  return {group,update(seconds:number){for(const stair of stairs)stair.update(seconds)},
    dispose(){for(const stair of stairs)stair.dispose();for(const free of release)free()}}
}
