import {add,normal,point,sample,type Plan} from '../access/passage.js'
import type {Batch,Point} from '../stations/frame.js'
import {approaches} from './street.js'
import {board} from './boards.js'
import {eastHallFront,eastLiftSpan,publicLifts,publicDoors} from './public-plan.js'

const metal=0x9ca5aa,ink=0x32353a

export function liftSurrounds(solid:Batch,labels:Batch,ceiling:Batch){
  for(const {cx,cz,name,levels:[top,bottom],yaw,width,depth,upperSide,stops,intermediate} of publicLifts){
    const u:Plan=[Math.cos(yaw),-Math.sin(yaw)]
    const p=(x:number,y:number,d:number)=>point(add(add([cx,cz],u,x),normal(u),d),y)
    const back=-(depth+.07)*upperSide,r=width+.095
    const cap=(u:number,v:number)=>p(u*r,top+3.46,back*v)
    ceiling.quad(cap(-1,-1),cap(1,-1),cap(1,1),cap(-1,1),0xffffff)
    solid.quad(p(-r,top,back),p(r,top,back),cap(1,1),cap(-1,1),metal,[.44,.59,1,.76])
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
        board(labels,p(k*(width+.11),bottom+2.464,k*sides),p(k*(width+.11),bottom+2.464,-k*sides),.312,'shaft')
        const d=depth+.12
        board(labels,p(k*(width+.116),bottom+.429,k*.676),p(k*(width+.116),bottom+.429,-k*.676),1.904,'guide')
        const v=upperSide*d
        if(k===1)solid.quad(p(-width,bottom+2.5,v),p(width,bottom+2.5,v),p(width,top,v),p(-width,top,v),
          0xdee2e1,[.65,.96,.78,1.03])
      }
    }
    for(const {y,side:k} of stops){
      if(eastHallFront(name,y)){
        const frame=(u:number,a:number,v=0)=>p(u,y+a,-depth-.148-v)
        const panel=(a:number,b:number,l:number,h:number,c:number,v=0)=>
          solid.quad(frame(a,l,v),frame(b,l,v),frame(b,h,v),frame(a,h,v),c,[.64,.73,1.03,.86])
        const edge=eastLiftSpan/2
        for(const s of [-1,1]){
          const outer=(intermediate?s:-s)>0?1.56:edge
          panel(s*.825,s*outer,0,3.47,0x353439)
          panel(s*.831,s*.858,0,2.24,0x8e8f8e,.004)
          panel(s*1.14,s*1.151,0,3.47,0x1e1d21,.002)
          panel(s*.86,s*outer,0,.098,0x232226,.005)
        }
        panel(-.825,.825,2.205,3.47,0x27262b)
        panel(-.721,.721,2.198,2.213,0xf6f7ed,.004)
        panel(.024,.042,2.273,2.363,0xef502b,.004)
        panel(-.036,.042,2.273,2.29,0xef502b,.004)
        board(labels,frame(1.086,2.426,.008),frame(-1.086,2.426,.008),.399,'hallLift')
        continue
      }
      if(intermediate){
        const h=y+2.252,v=k>0?4.08:-3.46
        const plate=k>0?'helma':'terminal'
        const left=.34+k*.87,right=.34-k*.87
        board(labels,p(left,h,v),p(right,h,v),.321,plate)
        const z=v+k*.016
        for(const u of [-.32,.99]){
          const [a,,b]=p(u,h,z)
          solid.box(a,h+.34,b,.031,.87,.031,metal)
        }
        solid.quad(p(left,h-.03,z),p(right,h-.03,z),p(right,h+.351,z),p(left,h+.351,z),ink)
      }
      const d=(depth+.133)*k
      if(top>=0){
        solid.quad(p(-1.09,y+2.8,d),p(1.09,y+2.8,d),p(1.09,y+3.46,d),p(-1.09,y+3.46,d),metal,[.44,.55,.72,.69])
        if(y===top)for(const edge of [-1.085,1.085]){
          solid.quad(p(edge,y+2.46,-depth),p(edge,y+2.46,depth),p(edge,y+3.46,depth),p(edge,y+3.46,-depth),metal)
        }
      }
      for(const s of [-1,1]){
        const a=.837*s,b=.998*s
        solid.quad(p(a,y,d),p(b,y,d),p(b,y+2.31,d),p(a,y+2.31,d),metal,[.39,.89,.97,.51])
        const v=depth*k
        solid.quad(p(s,y+2.722,v),p(s,y+2.722,v+.67*k),p(s,y+2.805,v+.67*k),p(s,y+2.805,v),ink)
      }
      const far=(depth+.67)*k,h=y+2.758
      solid.quad(p(-1.1,h,d),p(1.1,h,d),p(1.1,h,far),p(-1.1,h,far),ink)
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

export function streetRails(solid:Batch,screen:Batch){
  for(const {corners} of approaches){
    solid.quad(...corners,0xbcb9ac,[.7,.74,.98,.91])
    const [l,r,u,v]=corners
    for(const [a,b] of [[l,v],[r,u],[u,v]]){
      const curb=a===u?0:.28
      solid.quad([a[0],a[1]+curb,a[2]], [b[0],b[1]+curb,b[2]],
        [b[0],b[1]-.43,b[2]],[a[0],a[1]-.43,a[2]],0x625e5a)
    }
  }
  for(const {label,deck,steps} of approaches)for(const path of [deck,steps]){
    const bridge=label==='B'&&path===deck
    const p=(s:number,v:number,h:number)=>point(sample(path,s,v),path.y+s*path.rise+h)
    const n=Math.max(2,Math.round(path.len/1.26))
    for(const k of [0,1]){
      const inner=(1-2*k)*.012
      const panel=(a:number,b:number,h:number,y:number,d:number,tint:number,light:number[])=>
        solid.quad(p(a,d,h),p(b,d,h),p(b,d,y),p(a,d,y),tint,light)
      panel(0,1,-.38,.13,k,ink,[.41,.4,.7,.69])
      for(let j=0;j<n;j++){
        const a=j/n,b=(j+1)/n,end=b-.011/path.len
        panel(a,end,.13,1.08,k,bridge?0x485752:0x939b95,[.51,.49,.93,.95])
        panel(end,b,.13,1.08,k,ink,[.4,.4,.6,.6])
        if(steps.rise>0){
          const top=(t:number)=>1.08+Math.min(1.85,steps.rise*(path===deck?1:1-t))
          solid.quad(p(a,k,1.08),p(b,k,1.08),p(b,k,top(b)),p(a,k,top(a)),
            0xd8d7d0,[.48,.5,.92,.89])
          solid.quad(p(a,k,top(a)),p(b,k,top(b)),p(b,k+inner,top(b)+.055),p(a,k+inner,top(a)+.055),metal)
          solid.quad(p(end,k+inner*.1,1.08),p(b,k+inner*.1,1.08),p(b,k+inner*.1,top(b)),p(end,k+inner*.1,top(end)),metal)
        }
        if(bridge){
          screen.quad(p(a,k,1.08),p(b,k,1.08),p(b,k,2.964),p(a,k,2.964),
            0x54a34d,[1.55,1.52,.62,.56],4,6)
          screen.quad(p(a,k-inner,.13),p(b,k-inner,.13),p(b,k-inner,2.964),p(a,k-inner,2.964),
            0xf6f7f2,[1,1,1.29,1.29],4,9)
          panel(end,b,1.08,2.964,k+inner*.1,ink,[.9,.9,.42,.42])
          const [x,y,z]=p(a,k+inner,0)
          solid.box(x,y,z,.054,1.033,.054,metal)
        }
      }
      solid.quad(p(0,k,1.08),p(1,k,1.08),p(1,k+inner*2,1.08),p(0,k+inner*2,1.08),metal)
      panel(0,1,1.02,1.08,k+inner*2,metal,[.62,.65,1,1])
      if(path===deck)panel(0,1,.91,.963,k+inner*3,metal,[.55,.59,1.15,1.14])
    }
    if(!bridge)continue
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+1)/n,m=(a+b)/2
      screen.quad(p(a,0,2.964),p(b,0,2.964),p(b,1,2.964),p(a,1,2.964),
        0x589f51,[.5,1.1,1.1,.5],4,10)
      for(const k of [.25,.75])
        solid.quad(p(m-.006,k-.014,2.952),p(m+.006,k-.014,2.952),p(m+.006,k+.014,2.952),p(m-.006,k+.014,2.952),0xffffff)
    }
  }
}

export function ainoa(art:Batch,p:(u:number,h:number)=>Point){
  function stroke(u:number,y:number,v:number,h:number){
    const norm=.034/Math.hypot(u-v,y-h),x=(h-y)*norm,z=(u-v)*norm
    const a=(u:number,h:number)=>p(u,3.431+h)
    art.quad(a(u-x,y-z),a(u+x,y+z),a(v+x,h+z),a(v-x,h-z),0x131413)
  }
  for(const u of [-2.18,1.37]){
    stroke(u,0,u+.38,.69)
    stroke(u+.46,.535,u+.77,0)
    stroke(u+.27,.193,u+.65,.193)
  }
  stroke(-1.102,0,-1.102,.69)
  stroke(-.48,0,-.48,.46)
  stroke(-.48,.675,.175,0)
  stroke(.175,.255,.175,.69)
  const circle=(i:number)=>[.783+.328*Math.cos(i*Math.PI/18),.345+.328*Math.sin(i*Math.PI/18)] as const
  for(let i=0;i<36;i++)stroke(...circle(i),...circle(i+1))
}
