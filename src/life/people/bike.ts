import type {Matrix4} from 'three'
import type {Part} from './kit.js'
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
  const frame=part(24,({rod,tube})=>{
    const seat=new V(0,.76,.158), crank=new V(0,.304,.032), stem=new V(0,.8,-.4)
    rod(undefined,seat,crank,.022)
    rod(undefined,crank,stem,.024)
    rod(undefined,new V(0,.59,.109),new V(0,.73,-.42),.016)
    rod(undefined,new V(0,.70,-.427),new V(0,.906,-.372),.023)
    for(const s of sides){
      const rear=new V(s*.048,.344,.57)
      rod(undefined,rear,seat,.011)
      rod(undefined,rear,crank,.012)
      rod(undefined,new V(s*.048,.344,-.54),new V(s*.018,.714,-.426),.014)
      tube(undefined,0,.344,s>0?.57:-.54,.369,.012,21,2.52,.31)
    }
  },'paint')
  const fittings=part(24,({rod,ball,box,tube})=>{
    rod(alloy,new V(0,.74,.15),new V(0,.873,.19),.016)
    ball(black,0,.854,.17,.088,.034,.132)
    rod(alloy,new V(0,.9,-.372),new V(0,1.036,-.338),.016)
    box(alloy,0,.761,.58,.14,.016,.354)
    for(const s of sides){
      const a=new V(s*.235,1.042,-.303)
      rod(alloy,new V(0,1.036,-.338),a,.012)
      rod(black,a,new V(s*.304,1.042,-.269),.019)
      rod(alloy,new V(s*.057,.344,.57),new V(s*.057,.76,.7),.006)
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
