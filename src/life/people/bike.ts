import {Matrix4} from 'three'
import type {Part,ShapeKit} from './kit.js'
import {V,pi,sides} from './kit.js'

function handlebar({rod}:Pick<ShapeKit,'rod'>,s:number,rental=false){
  const side=s*(rental?.69:1),rise=rental?.072:0
  const black=0x242729,alloy=0xb3b6b4
  const a=new V(side*.235,1.042+rise,-.303)
  rod(alloy,new V(0,1.036+rise,-.338),a,.012)
  rod(black,a,new V(side*.304,1.042+rise,-.269),.019)
  const lever=new V(side*.215,1.037+rise,-.364)
  rod(black,a,lever,.009)
  rod(alloy,lever,new V(side*.294,1.028+rise,-.332),.006,.004,5)
  const cable=new V(s*.085,.97,-.49)
  rod(black,lever,cable,.003,.003,4)
  rod(black,cable,new V(s*.025,.72,-.435),.003,.003,4)
}

// The same windbreaker and gloves are visible at the handlebars and in the follow camera.
export const riderJacket=0x223342,riderGloves=0x342e2b
function gloves({rod,ball}:ShapeKit){
  const cloth=riderJacket,leather=riderGloves
  for(const s of sides){
    const wrist=new V(.174*s,1.148,-.217),elbow=new V(.245*s,1.032,.035)
    rod(cloth,elbow,wrist,.067,.048)
    rod(0xcb933c,wrist,new V(.166*s,1.152,-.234),.05,.05)
    ball(leather,.171*s,1.143,-.272,.059,.046,.069)
    for(let i=0;i<4;i++){
      const x=s*(.13+i*.025)
      rod(leather,new V(x,1.159,-.284),new V(x,1.115,-.313),.015,.013)
      ball(leather,x,1.115,-.313,.013,.018,.014)
    }
    rod(leather,new V(s*.141,1.146,-.25),new V(s*.115,1.112,-.277),.021,.017)
  }
}

export function bicycles(part:Part,rental=false) {
  const black=0x242729, alloy=0xb3b6b4
  const wheel=part(48,({tube,rod})=>{
    tube(black,0,0,0,.323,.021,32)
    tube(alloy,0,0,0,.299,.009,32)
    rod(alloy,new V(-.055,0,0),new V(.055,0,0),.028)
    for(let i=0;i<20;i++) {
      const t=i*pi/10
      rod(0x858988,new V((i%2-.5)*.064,0,0),new V(0,.3*Math.sin(t),.3*Math.cos(t)),.002,.002,3)
    }
  })
  const frame=rental?undefined:part(24,kit=>bikeFrame(kit),'paint')
  const fittings=part(rental?1:24,kit=>{
    // Keep the yellow frame and panel in the same draw as the rack from the first frame.
    if(rental){
      bikeFrame(kit,0xffc400,false)
      cityPanel(kit)
    }
    const {rod,ball,box,tube}=kit
    rod(alloy,new V(0,.74,.15),new V(0,.873,.19),.016)
    ball(black,0,.854,.17,.088,.034,.132)
    if(!rental)rod(alloy,new V(0,.9,-.372),new V(0,1.036,-.338),.016)
    for(const z of [.41,.53,.65,.749])rod(alloy,new V(-.063,.761,z),new V(.063,.761,z),.006,.006,5)
    for(const s of sides){
      if(!rental)handlebar({rod},s)
      rod(alloy,new V(s*.063,.761,.405),new V(s*.063,.761,.755),.008)
      for(const z of [.43,.7])rod(alloy,new V(s*.057,.344,.57),new V(s*.063,.76,z),.006)
      rod(black,new V(.052,.304+s*.08,.032),new V(.052,.344+s*.035,.57),.005)
    }
    tube(black,.052,.304,.032,.078,.012)
    box(0xe74a30,0,.736,.753,.075,.045,.02)
    ball(0xfffce1,0,.827,-.458,.038,.033,.036)
  })
  const pedal=part(48,({rod,box})=>{
    rod(alloy,new V(),new V(0,0,.165),.012)
    box(black,.043,0,.165,.093,.017,.077)
  })
  const front=new Matrix4(),turn=new Matrix4()
  const fork=rental?part(1,kit=>{
    kit.rod(alloy,new V(0,.9,-.372),new V(0,1.108,-.338),.016)
    for(const s of sides)handlebar(kit,s,true)
    frontFork(kit,0xffc400)
    cityBasket(kit)
  }):undefined
  let hands:ReturnType<Part>|undefined
  return (base:Matrix4,tint:number,angle:number,spin=angle*1.384,steer=0,saddle=false)=>{
    if(fork){
      front.copy(base).multiply(turn.makeTranslation(0,0,-.415))
        .multiply(turn.makeRotationY(-steer)).multiply(turn.makeTranslation(0,0,.415))
      fork(front)
      if(saddle)(hands??=part(1,gloves))(front)
    }
    frame?.(base,tint)
    fittings(base)
    for(const s of sides){
      wheel(fork&&s<0?front:base,undefined,0,.344,s>0?.57:-.54,spin)
      pedal(base,undefined,.059*s,.304,.032,angle, s>0?0:pi)
    }
  }
}

function frontFork({rod,tube}:ShapeKit,colour?:number){
  for(const s of sides)rod(colour,new V(s*.048,.344,-.54),new V(s*.018,.714,-.426),.014)
  tube(colour,0,.344,-.54,.369,.012,21,2.52,.31)
}

export function bikeFrame(kit:ShapeKit,colour?:number,front=true){
  const {rod,tube}=kit
  const seat=new V(0,.76,.158), crank=new V(0,.304,.032), stem=new V(0,.8,-.4)
  rod(colour,seat,crank,.022)
  rod(colour,crank,stem,.024)
  rod(colour,new V(0,.59,.109),new V(0,.73,-.42),.016)
  rod(colour,new V(0,.70,-.427),new V(0,.906,-.372),.023)
  for(const s of sides){
    const rear=new V(s*.048,.344,.57)
    rod(colour,rear,seat,.011)
    rod(colour,rear,crank,.012)
  }
  tube(colour,0,.344,.57,.369,.012,21,2.52,.31)
  if(front)frontFork(kit,colour)
}

export function cityKit(kit:ShapeKit){
  cityPanel(kit)
  cityBasket(kit)
}

function cityPanel({box}:ShapeKit){
  const yellow=0xffc400,ink=0x202c32
  box(yellow,0,.545,.56,.127,.26,.45)
  box(0xe7402a,0,.6,.79,.07,.045,.02)
  for(const side of sides){
    box(ink,.066*side,.55,.56+.05*side,.01,.15,.025)
    for(const dy of [-1,1]){
      box(ink,.066*side,.55+dy*.038,.56,.01,.025,.12,dy*.68*side)
    }
  }
}

function cityBasket({box}:ShapeKit){
  const ink=0x202c32
  box(ink,0,.8,-.59,.38,.025,.28)
  for(const side of sides){
    for(const dy of [-1,1]){
      box(ink,side*.19,.89,-.59+dy*.13,.018,.2,.018)
    }
    for(const y of [.86,.92,.99]){
      box(ink,0,y,-.59+side*.13,.39,.015,.017)
      box(ink,side*.19,y,-.59,.017,.015,.26)
    }
  }
}
