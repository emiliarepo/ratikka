import {Group,ShapeUtils,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {exitBoard,hallStrip,liftPair,stationName} from '../../parts/platforms/wayfinding.js'
import {suspendedClock} from '../west/clock.js'
import {floorGuide,guideBend,type GuideBand} from '../../parts/platforms/floor-guide.js'
import {kaitaaFacade} from './facade.js'
import {apronEnd,apronHeight,apronWidth,entrance,halfWidth,bank,cars,floors,hall,lower,platform,readers,upper,opening,underpass} from './plan.js'

const roof=4.19,dark=0x25282c,steel=0x969da0,light=0xfffaeb,concrete=0xd4cfc5

export function* kaitaaView(quality:'light'|'high',closed=false){
  const group=new Group(),solid=new Batch(p=>p),glass=new Batch(p=>p)
  const signs=signPanels<'lift'|'A'|'WC'|'exit'|'stairs'|'tracks'>((c,plate,h)=>{
    if(plate==='lift')liftPair(c,h,'Kaitaa','Kaitans')
    else if(plate==='tracks'){
      c.fillStyle='#174984'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.textAlign='center'
      c.font='bold '+h*.41+'px sans-serif'
      c.fillText('←  Helsinki',256,h*.47,470)
      c.fillText('Kivenlahti  →',768,h*.47,470)
      c.font=h*.37+'px sans-serif'
      c.fillText('Helsingfors',256,h*.89,470)
      c.fillText('Stensvik',768,h*.89,470)
    }
    else if(plate==='exit'||plate==='stairs'){
      stationName(c,0,h/2,'Kaitaa','Kaitans')
      exitBoard(c,h/2,h/2,['A','Kaitaantie','Kaitansvägen'],'↑',0,1024,h/2,plate==='stairs'?'escalator':true)
    }
    else if(plate==='A')hallStrip(c,0,h,'Kaitaa','Kaitans','A',{lift:true})
    else{
      c.fillStyle='#174984'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.font='bold '+h*.77+'px sans-serif'
      c.fillText('WC',90,h*.77,844)
    }
  })
  for(const {plan,y,open} of floors){
    yield
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      yield
      solid.quad(at(a),at(b),at(c),at(c),0xbab5af)
      solid.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),dark)
    }
    for(let i=0;i<plan.length;i++){
      yield
      if(open.includes(i))continue
      const j=(i+1)%plan.length
      const [x,,z]=at(i),[u,,v]=at(j)
      const glazed=y===hall&&(i===2||i===3||i===5||i===6)
      const count=Math.ceil(Math.hypot(u-x,v-z)/(glazed?1.55:2.4))
      const p=(n:number,h:number):Point=>[x+(u-x)*n/count,y+h,z+(v-z)*n/count]
      for(let n=0;n<count;n++){
        const face=(batch:Batch,a:number,b:number,color:number)=>
          batch.quad(p(n,a),p(n+1,a),p(n+1,b),p(n,b),color,[.62,.65,1,1])
        face(solid,0,.15,dark)
        if(glazed){
          face(glass,.15,roof,0x7094a1)
          for(const h of [1.02,2.52,roof-.12])face(solid,h,h+.085,dark)
        }else face(solid,.15,roof,n%2?concrete:0xcec9bf)
        const [a,,b]=p(n,0),w=glazed?.105:.018
        solid.box(a,y,b,w,roof,w,glazed?dark:0x858481)
      }
    }
  }
  // The island crosswalk passes under the shaft before the lift lobby.
  const {run,rise,centre,foot}=bank
  const {shaftEnd}=opening
  for(const v of [opening.right,opening.shaftRight]){
    yield
    solid.box((foot+underpass)/2,platform,v,underpass-foot,6.65,.12,concrete)
    solid.box((underpass+shaftEnd)/2,platform+3.5,v,shaftEnd-underpass,3.15,.12,concrete)
  }
  solid.box(underpass,platform,centre,.12,3.5,3.8,concrete)
  solid.box((underpass+shaftEnd)/2,platform+3.45,centre,shaftEnd-underpass,.05,3.8,dark)
  solid.box(shaftEnd,platform+3.5,centre,.12,3.15,3.8,concrete)
  solid.box(foot,platform+3.16,centre,.15,3.49,3.8,dark)
  signs.face([foot-.09,platform+3.23,-.97],[foot-.09,platform+3.23,2.67],.88,'stairs')
  solid.box(-.07,platform+3.16,-3.375,.15,1.03,4.65,dark)
  signs.face([-.16,platform+3.23,-5.56],[-.16,platform+3.23,-1.19],.88,'exit')
  signs.face([.02,platform+3.23,-1.19],[.02,platform+3.23,-5.56],.88,'tracks')
  // Opposite faces of the same two through cars. The shared lift supplies the sills.
  for(const [x,y,side] of [[lower,platform,-1],[upper,hall,1]]){
    yield
    solid.box(x,y+2.45,-3.375,.15,roof-2.45,4.65,dark)
    solid.box(x,y,-3.4,.15,2.45,.18,steel)
    for(const v of [-5.63,-1.13])solid.box(x,y,v,.15,2.45,.16,dark)
    for(const v of cars){
      yield
      for(const edge of [-1,1])solid.box(x+side*.096,y,v+edge*.99,.044,2.45,.07,dark)
      solid.box(x+side*.13,y+2.66,v,.04,.055,1.9,light)
    }
    solid.box(x+side*.19,y+2.81,-3.375,.08,.55,4.4,dark)
    signs.face([x+side*.24,y+2.81,-3.375+side*2.2],[x+side*.24,y+2.81,-3.375-side*2.2],.55,side<0?'exit':'lift')
    for(let i=0;i<5;i++){
      yield
      const u=x+side*(1.2+i*1.9)
      solid.box(u,y+roof-.09,-3.375,.13,.06,4.57,light)
      solid.box(u,y+.004,-3.375,.055,.003,4.58,0x818082)
    }
  }
  const stairs=createEscalator({run,rise,width:3.6,lanes:2,skirt:'metal',quality})
  stairs.group.position.set(foot,platform,centre)
  group.add(stairs.group)
  // Formwork joints and paired tie holes follow the incline. The ceiling has
  // a perforated centre field with black recessed lighting channels either side.
  const height=(x:number)=>platform+escalatorHeight(x,run,rise)
  const p=(x:number,v:number,h:number):Point=>[foot+x,height(x)+h,centre+v]
  const count=Math.ceil(run/.5)
  for(let i=0;i<count;i++){
    yield
    const a=run*i/count,b=run*(i+1)/count
    const band=(l:number,r:number,h:number,tint:number)=>
      solid.quad(p(a,l,h),p(a,r,h),p(b,r,h),p(b,l,h),tint)
    band(-1.9,1.9,-.24,dark)
    band(-1.9,1.9,roof,0x18191c)
    band(-1.24,1.24,roof-.02,i%2?0x605e5a:0x686661)
    if(i%6===2)band(-1.24,1.24,roof-.038,light)
    for(const s of [-1,1]){
      yield
      const v=s*1.895
      solid.quad(p(a,v,-.24),p(b,v,-.24),p(b,v,roof),p(a,v,roof),i%8<4?concrete:0xd9d4ca,[.46,.46,1,1])
      if(i%4===0){
        solid.box(foot+a,height(a),centre+s*1.889,.018,roof,.018,0xa39e96)
        for(const h of [1.54,2.95])for(const offset of [.29,1.62]){
          const x=a+offset
          if(x<run)solid.box(foot+x,height(x)+h,centre+s*1.889,.045,.045,.019,0x89857e)
        }
      }
      if(i%3===0)solid.box(foot+a,height(a)+roof-.12,centre+s*1.55,.105,.04,.105,light)
    }
  }
  // The loopback archive ends at the outer doors.
  function door(d:number,l:number,h:number):Point{
    const [u,v]=entrance(d,l)
    return [u,hall+h,v]
  }
  {
    const [u,v]=entrance(0,-halfWidth)
    solid.box(u,hall,v,.105,roof,.105,dark)
  }
  solid.quad(door(0,-halfWidth,2.55),door(0,halfWidth,2.55),
    door(0,halfWidth,roof),door(0,-halfWidth,roof),dark)
  const panel=(a:number,b:number,y:number,h:number,d:number,color:number)=>
    solid.quad(door(d,a,y),door(d,b,y),door(d,b,y+h),door(d,a,y+h),color)
  const front=closed?undefined:kaitaaFacade(group,solid,glass),face=(front?.reach??0)+.055
  signs.face(door(face,1.9,2.6),door(face,-1.9,2.6),.57,'A')
  for(const s of [-1,1]){
    yield
    panel(s*halfWidth,s*apronWidth,0,.15,.025,dark)
    panel(s*(apronWidth-.06),s*apronWidth,0,3.22,.025,dark)
    for(const y of [.94,1.03,1.51])panel(s*halfWidth,s*apronWidth,y,.025,.025,light)
  }
  if(closed){
    panel(-halfWidth,halfWidth,0,2.55,0,0x80969e)
    panel(-.04,.04,0,2.55,-.02,dark)
    for(const y of [.94,1.03,1.51])panel(-halfWidth,halfWidth,y,.03,-.03,light)
  }
  const edge=(d:number,l:number,h=0)=>door(d,l,apronHeight(d)-hall+h)
  solid.quad(edge(0,-apronWidth),edge(0,apronWidth),edge(apronEnd,apronWidth),edge(apronEnd,-apronWidth),0x999995)
  for(const l of [-apronWidth,apronWidth]){
    yield
    // The mapped ground stands up to 0.2 m above the level paving on one side.
    const kerb=l+Math.sign(l)*.14
    for(const w of [l,kerb])solid.quad(edge(0,w,.2),edge(apronEnd,w,.2),edge(apronEnd,w,-1.2),edge(0,w,-1.2),concrete,[.95,.95,.6,.6])
    solid.quad(edge(0,l,.2),edge(apronEnd,l,.2),edge(apronEnd,kerb,.2),edge(0,kerb,.2),concrete)
    solid.quad(edge(apronEnd,l,.2),edge(apronEnd,kerb,.2),edge(apronEnd,kerb,-1.2),edge(apronEnd,l,-1.2),concrete)
  }
  // One dark band leads from the doors to the lifts and branches to the escalator.
  const bands:readonly GuideBand[]=[[-.5,.5,0x3b3d42],[-.56,-.5,0xfff1a4]]
  const [du,dv]=entrance(0),route:Point[]=[[du,hall,dv],[36,hall,-11.9],[31.5,hall,-3.4],[upper+.2,hall,-3.4]]
  const lane:Point[]=[route[1],[32.6,hall,-5.48],[30.6,hall,1.645],[27,hall,1.645]]
  floorGuide(solid,[route[0],...guideBend(route[0],route[1],route[2],1.6),
    ...guideBend(route[1],route[2],route[3],2.2),route[3]],bands,.02)
  floorGuide(solid,[lane[1],...guideBend(lane[1],lane[2],lane[3],2),lane[3]],[bands[0]],.017)
  // Street hall. Glazed inner doors flank the clear approach to the split.
  for(const v of [-14.85,-13.6,-10.25,-8.8]){
    yield
    solid.box(36,hall,v,.14,roof,.14,dark)
  }
  for(const [a,b] of [[-14.85,-13.6],[-10.25,-8.8]]){
    yield
    glass.quad([36,hall,a],[36,hall,b],[36,hall+2.55,b],[36,hall+2.55,a],0x7698ac)
    solid.box(36,hall+1,(a+b)/2,.08,.08,b-a,steel)
  }
  solid.box(36,hall+2.55,-11.825,.19,.78,6.05,dark)
  signs.face([35.89,hall+2.59,-14.58],[35.89,hall+2.59,-9.07],.69,'exit')
  signs.face([36.11,hall+2.59,-9.07],[36.11,hall+2.59,-14.58],.69,'A')
  solid.box(36,hall+.005,-11.925,2.15,.005,3.2,0x5c5b5b)
  for(let x=26;x<=34;x+=2){
    yield
    solid.box(x,hall+roof-.14,-6.1,.12,.08,17.35,light)
    for(let i=1;i<6;i++)solid.box(x+i*.32,hall+roof-.07,-6.1,.028,.05,17.35,0x646569)
    solid.box(x,hall+.004,-6.1,.014,.003,17.35,0x888481)
  }
  // Black vestibule ceiling and narrow linear lights inside the glazed corner.
  for(const x of [36.4,38.2,40]){
    yield
    const end=-14.9+(41.45-x)*14.65/5.9
    solid.box(x,hall+roof-.11,(end-14.9)/2,.095,.07,end+14.76,light)
  }
  // Recessed WC door, blue information display and stainless ticket readers.
  solid.box(30,hall,-14.84,1.5,2.42,.09,steel)
  solid.box(30.53,hall+.89,-14.74,.07,.29,.12,dark)
  signs.face([29.58,hall+2.48,-14.77],[30.42,hall+2.48,-14.77],.39,'WC')
  solid.box(28,hall+2.51,-14.83,2.55,1.13,.12,dark)
  solid.box(28,hall+2.57,-14.75,2.44,1,.05,0x125397)
  for(let row=0;row<5;row++)for(const [x,w] of [[27.15,.46],[28,1],[28.95,.32]])
    solid.box(x,hall+2.7+.17*row,-14.715,w,.035,.025,0xdbeaf9)
  for(const v of readers){
    yield
    solid.box(29,hall,v,.13,1.09,.16,steel)
    solid.box(29,hall+1.06,v,.19,.28,.21,dark)
    solid.box(29.1,hall+1.14,v,.016,.13,.145,0x4cb0d2)
  }
  const clock=suspendedClock([30.9,hall+roof-.34,-2.1],solid,p=>p,group)
  const release=[yield* solid.finishing(group),yield* glass.finishing(group,.29),yield* signs.finishing(group),stairs.dispose,clock.dispose,...front?[front.release]:[]]
  return {group,update(seconds:number){stairs.update(seconds);clock.update(seconds)},
    dispose(){group.removeFromParent();for(const free of release)free()}}
}
