import type {Matrix4} from 'three'
import type {Part,ShapeKit} from './kit.js'
import {V,pi,sides} from './kit.js'

export function bicycles(part:Part) {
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
  const frame=part(24,kit=>bikeFrame(kit),'paint')
  const fittings=part(24,({rod,ball,box,tube})=>{
    rod(alloy,new V(0,.74,.15),new V(0,.873,.19),.016)
    ball(black,0,.854,.17,.088,.034,.132)
    rod(alloy,new V(0,.9,-.372),new V(0,1.036,-.338),.016)
    for(const z of [.41,.53,.65,.749])rod(alloy,new V(-.063,.761,z),new V(.063,.761,z),.006,.006,5)
    for(const s of sides){
      const a=new V(s*.235,1.042,-.303)
      rod(alloy,new V(0,1.036,-.338),a,.012)
      rod(black,a,new V(s*.304,1.042,-.269),.019)
      const lever=new V(s*.215,1.037,-.364)
      rod(black,a,lever,.009)
      rod(alloy,lever,new V(s*.294,1.028,-.332),.006,.004,5)
      const cable=new V(s*.085,.97,-.49)
      rod(black,lever,cable,.003,.003,4)
      rod(black,cable,new V(s*.025,.72,-.435),.003,.003,4)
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
  return (base:Matrix4,tint:number,angle:number)=>{
    frame(base,tint)
    fittings(base)
    for(const s of sides){
      wheel(base,undefined,0,.344,s>0?.57:-.54,angle*1.384)
      pedal(base,undefined,.059*s,.304,.032,angle, s>0?0:pi)
    }
  }
}

export function bikeFrame({rod,tube}:ShapeKit,colour?:number){
  const seat=new V(0,.76,.158), crank=new V(0,.304,.032), stem=new V(0,.8,-.4)
  rod(colour,seat,crank,.022)
  rod(colour,crank,stem,.024)
  rod(colour,new V(0,.59,.109),new V(0,.73,-.42),.016)
  rod(colour,new V(0,.70,-.427),new V(0,.906,-.372),.023)
  for(const s of sides){
    const rear=new V(s*.048,.344,.57)
    rod(colour,rear,seat,.011)
    rod(colour,rear,crank,.012)
    rod(colour,new V(s*.048,.344,-.54),new V(s*.018,.714,-.426),.014)
    tube(colour,0,.344,s>0?.57:-.54,.369,.012,21,2.52,.31)
  }
}

export function cityKit({box}:ShapeKit){
  const yellow=0xffc400,ink=0x202c32
  box(yellow,0,.545,.56,.127,.26,.45)
  box(0xe7402a,0,.6,.79,.07,.045,.02)
  box(ink,0,.8,-.59,.38,.025,.28)
  for(const side of sides){
    box(ink,.066*side,.55,.56+.05*side,.01,.15,.025)
    for(const dy of [-1,1]){
      box(ink,.066*side,.55+dy*.038,.56,.01,.025,.12,dy*.68*side)
      box(ink,side*.19,.89,-.59+dy*.13,.018,.2,.018)
    }
    for(const y of [.86,.92,.99]){
      box(ink,0,y,-.59+side*.13,.39,.015,.017)
      box(ink,side*.19,y,-.59,.017,.015,.26)
    }
  }
}
