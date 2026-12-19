import {add,normal,point,type Plan} from '../access/passage.js'
import type {Batch,Point} from '../stations/frame.js'
import {board} from './boards.js'
import {publicLifts,publicDoors} from './public-plan.js'

const metal=0x9ca5aa,ink=0x32353a

export function liftSurrounds(solid:Batch,labels:Batch){
  for(const {cx,cz,levels:[top,bottom],yaw,width,depth,upperSide} of publicLifts){
    const u:Plan=[Math.cos(yaw),-Math.sin(yaw)]
    const p=(x:number,y:number,d:number)=>point(add(add([cx,cz],u,x),normal(u),d),y)
    for(const k of [-1,1]){
      const wall=(a:number,b:number,y:number,z:number,tint:number,light:number[])=>{
        const x=k*(width+.095)
        solid.quad(p(x,y,a),p(x,y,b),p(x,z,b),p(x,z,a),tint,light)
      }
      const sides=depth+.06
      wall(-sides,sides,bottom,bottom+.17,ink,[.69,.69,.8,.8])
      wall(-sides,sides,bottom+.17,bottom+2.42,metal,[.46,.75,.91,1.05])
      wall(-sides,sides,bottom+2.42,bottom+2.46,ink,[.78,.78,.85,.85])
      wall(-sides,sides,bottom+2.46,bottom+2.78,0xd91f20,[1,1,1,1])
      wall(-sides,sides,bottom+2.78,bottom+3.095,0xf6faff,[1,1,1,1])
      const count=Math.ceil((top-bottom-.625)/1.64)
      const shell=top-bottom-.625
      for(let j=0;j<count;j++){
        const a=bottom+3.095+j*shell/count,b=bottom+3.095+(j+1)*shell/count
        wall(-sides,sides,a,b-.011,0xe9ebea,[.54,.79,.98,1.17])
        wall(-sides,sides,b-.011,b,metal,[.64,.64,.68,.68])
      }
      for(const h of [-1,1]){
        const [x,,z]=p(k*(width+.102),bottom,h*sides)
        solid.box(x,bottom,z,.041,top-bottom+2.46,.041,metal)
      }
      if(top<0){
        board(labels,p(k*(width+.11),bottom+2.464,k*sides),p(k*(width+.11),bottom+2.464,-k*sides),.312,'name')
        const d=depth+.12
        board(labels,p(k*(width+.116),bottom+.429,k*.676),p(k*(width+.116),bottom+.429,-k*.676),1.904,'guide')
        const v=upperSide*d
        if(k===1)solid.quad(p(-width,bottom+2.5,v),p(width,bottom+2.5,v),p(width,top,v),p(-width,top,v),
          0xdee2e1,[.65,.96,.78,1.03])
      }
    }
    for(const [y,k] of [[top,upperSide],[bottom,-upperSide]]){
      const d=(depth+.133)*k
      for(const s of [-1,1]){
        const a=.837*s,b=.998*s
        solid.quad(p(a,y,d),p(b,y,d),p(b,y+2.31,d),p(a,y+2.31,d),metal,[.39,.89,.97,.51])
        const [x,,z]=p(.915*s,y,d+.02*k)
        solid.box(x,y+.928,z,.104,.255,.045,ink)
        solid.box(x,y+1.01,z+k*.028,.059,.06,.021,0x68cfdd)
      }
      solid.quad(p(-1,y+2.253,d),p(1,y+2.253,d),p(1,y+2.808,d),p(-1,y+2.808,d),ink)
    }
  }
}

export function vestibules(solid:Batch,glass:Batch){
  for(const {threshold,label} of publicDoors){
    const {point:[x,y,z],outward,halfWidth:w}=threshold
    const u:Plan=[-Math.sin(outward),Math.cos(outward)],v=normal(u)
    const p=(s:number,h:number,t:number):Point=>point(add(add([x,z],u,s),v,t),y+h)
    if(label!=='H'){
      solid.quad(p(.17,.005,-w),p(.17,.005,w),p(1.47,.005,w),p(1.47,.005,-w),0x4d5053)
      for(let j=0;j<20;j++){
        const s=.24+j*.06
        solid.quad(p(s,.007,-w),p(s,.007,w),p(s+.014,.007,w),p(s+.014,.007,-w),0x727677)
      }
      for(const k of [-1,1]){
        const t=k*(w-.027)
        glass.quad(p(.08,.14,t),p(1.01,.14,t),p(1.01,2.222,t),p(.08,2.222,t),0x85aeaf)
        for(const h of [.11,1.015,2.195]){
          solid.quad(p(.08,h,t),p(1.01,h,t),p(1.01,h+.042,t),p(.08,h+.042,t),metal)
        }
        const [a,,b]=p(1.014,0,t)
        solid.box(a,y+.076,b,.053,2.167,.053,metal)
      }
    }
    const length=label==='H'?1.26:label==='B'?8.55:label==='G'?5.66:2.86
    solid.quad(p(.12,.011,-.145),p(.12,.011,.145),p(length,.011,.145),p(length,.011,-.145),0xece7df)
  }
}
