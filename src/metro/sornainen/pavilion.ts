import type {Group} from 'three'
import {add,normal,point,sample,type Passage,type Plan,type Quad} from '../access/passage.js'
import {Batch} from '../stations/frame.js'

export const wellLength=6.06
const sill=20.48,lintel=22.82
const silver=0xc6cbce,flashing=0x8c979d
export function pavilionWindows(landing:Passage){
  const n=normal(landing.axis)
  const corner=(s:number,side:number)=>add(add(landing.start,landing.axis,s),n,side)
  const vertices:Quad=[corner(.26,-3.3),corner(.26,3.3),corner(9.86,3.3),corner(9.86,-3.3)]
  return {vertices,y:[sill,lintel] as const}
}

export function pavilion(group:Group,art:Batch,landing:Passage,stair:Passage){
  const glass=new Batch(p=>p),y=landing.y,end=wellLength/stair.len,cap=y+stair.rise*end
  const lines=[0,1] as const
  const at=(s:number,v:number)=>add(add(landing.start,landing.axis,s),normal(landing.axis),v)
  const pane=(b:Batch,a:Plan,d:Plan,h:number,g:number,c:number,light=[.56,.61,.92,.89])=>
    b.quad(point(a,h),point(d,h),point(d,g),point(a,g),c,light)
  const sheet=(a:Plan,b:Plan,c:Plan,d:Plan,h:number,colour:number)=>
    art.quad(point(a,h),point(b,h),point(c,h),point(d,h),colour)
  for(const k of lines){
    const dir=k===0?1:-1,w=dir*2.88
    const a=sample(landing,0,k),b=sample(stair,0,k),c=sample(stair,end,k)
    const outer=at(.023,dir*2.97),back=at(10.03,w)
    pane(art,a,b,y-.11,sill,0xe6e1d3)
    art.quad(point(b,y-.37),point(c,cap-.32),point(c,sill),point(b,sill),0xd6d0be,[.87,.52,.76,1.05])
    pane(art,a,outer,y-.13,lintel,flashing)
    sheet(a,b,at(landing.len,w),outer,sill,silver)
    sheet(b,c,back,at(landing.len,w),sill,silver)
    pane(art,back,c,sill,lintel,silver)
    for(let i=0;i<7;i++){
      const s=.24+i*1.38,t=s+1.38
      pane(glass,at(s,w),at(t,w),sill,lintel,0x88afba)
      pane(glass,at(s+.055,w-dir*.01),at(s+.17,w-dir*.01),sill,lintel,0xd1e4e6)
      pane(art,at(s,w),at(t,w),sill,sill+.062,flashing)
      pane(art,at(s,w),at(t,w),lintel-.08,lintel,flashing)
      const [x,z]=at(s,w)
      art.box(x,sill-.067,z,.091,lintel-sill+.12,.091,silver)
    }
    pane(art,at(-.048,w),at(-.048,dir*1.38),y+.08,lintel,0x527079,[.41,.63,1.05,.96])
    pane(art,at(-.064,w),at(-.064,dir*1.38),y+.08,y+.45,silver)
    pane(art,at(-.068,w),at(-.068,dir*1.38),y+1.27,y+1.313,0xc43220)
    pane(art,at(-.063,w),at(-.063,dir*1.38),lintel,23.39,silver)
    pane(art,at(-.085,dir*2.174),at(-.085,dir*2.242),y,23.39,flashing)
    for(const [s,t,c] of [[-.12,.17,silver],[.17,9.95,flashing],[9.95,18.3,0x9ca5a7],[18.3,23.81,0xa3a5a4],[23.81,28.32,silver]]){
      const p=at(s,dir*3.052),q=at(t,dir*3.052)
      pane(art,p,q,22.87,23.5,c)
      pane(art,p,q,19.74,sill,flashing)
      if(s>9)for(let j=s;j<t-.05;j+=.245)
        pane(art,at(j,dir*3.055),at(j+.194,dir*3.055),sill,22.91,c)
    }
    for(const s of [-.09,2.4,4.87,7.36,9.86]){
      const [x,z]=at(s,3.02*dir)
      art.box(x,19.87,z,.136,3.6,.136,silver)
    }
  }
  for(let s=.38;s<10;s+=2.38){
    const l=at(s,-2.88),r=at(s,2.88),u=at(s+.115,-2.88),v=at(s+.115,2.88)
    pane(art,l,r,lintel-.155,lintel,flashing)
    pane(art,u,v,lintel-.155,lintel,flashing)
    sheet(l,r,v,u,lintel-.155,silver)
    sheet(at(s+.022,-2.58),at(s+.022,2.58),at(s+.093,2.58),at(s+.093,-2.58),lintel-.157,0xfffffa)
  }
  const left=sample(stair,end,0),right=sample(stair,end,1)
  pane(art,left,right,cap+2.94,lintel,0xd3cdbf)
  for(const k of [-1,1]){
    const p=(s:number,v:number)=>add(add(stair.start,stair.axis,s),normal(stair.axis),v*k)
    const a=p(wellLength-.031,.055),b=p(wellLength-.031,1.817)
    pane(art,a,b,sill-.067,sill+.016,silver)
    for(let i=0;i<12;i++){
      const v=.055+1.76*i/12
      pane(art,p(wellLength-.038,v),p(wellLength-.038,v+.047),sill+i*.146,sill+(i+1)*.146,silver)
    }
  }
  for(let i=0;i<38;i++){
    const a=add(left,stair.axis,-.016),b=add(right,stair.axis,-.016)
    pane(art,a,b,sill+.06*i,sill+.06*i+.036,flashing)
  }
  pane(art,at(-.082,-3),at(-.082,3),lintel,23.51,silver)
  sheet(at(0,-3.05),at(0,3.05),at(10.23,3.05),at(10.23,-3.05),lintel,0xe4e1d9)
  for(let s=0;s<10.12;s+=.095){
    const light=Math.abs(s%2.47-1.22)<.055
    sheet(at(s,-2.88),at(s,2.88),at(s+.032,2.88),at(s+.032,-2.88),lintel-.012,light?0xffffff:0x9a9994)
  }
  return glass.finish(group,.26)
}
