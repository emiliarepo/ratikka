import {Group,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../escalator/index.js'
import {signPanels} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {exitBoard,stationName} from '../stations/wayfinding.js'
import type {SoukkaPlan} from './plan.js'

const bronze=0x886354,dark=0x342b2c,light=0xfff1d4,roof=4.19,lowerRoof=3.12
export function soukkaView(group:Group,{west,east,long,flights,stairs,floors,doors,M,V,A,B,C,run}:SoukkaPlan,closed:boolean){
  const solid=new Batch(p=>p),glass=new Batch(p=>p)
  const signs=signPanels<'A'|'B'|'C'|'A, B'>((c,label,h)=>{
    stationName(c,0,h/2,'Soukka','Sökö')
    const names=label==='C'?['Yläkartanontie','Övergårdsvägen']:label==='B'?['Soukantie','Sökövägen']:['Soukantori','Sökötorget']
    exitBoard(c,h/2,h/2,[label,names[0],names[1]],'↑',0,1024,h/2,true)
  })
  for(const {axis,floor:{plan,y,open},glass:windows} of floors){
    const ceiling=y===B||y===B+.9?lowerRoof:roof
    const at=(i:number,h=0)=>axis.world(plan[i][0],y+h,plan[i][1])
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      solid.quad(at(a),at(b),at(c),at(c),0xccc6bf)
      solid.quad(at(a,ceiling),at(b,ceiling),at(c,ceiling),at(c,ceiling),0x695047)
    }
    for(let i=0;i<plan.length;i++){
      if(open.includes(i))continue
      const [x,z]=plan[i],[u,v]=plan[(i+1)%plan.length],glazed=windows?.includes(i)
      const n=Math.ceil(Math.hypot(u-x,v-z)/1.4)
      const p=(j:number,h:number)=>axis.world(x+(u-x)*j/n,y+h,z+(v-z)*j/n)
      for(let j=0;j<n;j++){
        const face=(b:Batch,l:number,h:number,color:number)=>
          b.quad(p(j,l),p(j+1,l),p(j+1,h),p(j,h),color,[.62,.75,1,.87])
        face(solid,0,.14,dark)
        face(glazed?glass:solid,.14,ceiling,glazed?0x88afbd:bronze)
        if(glazed)for(const h of [1,2.4,ceiling-.21])face(solid,h,h+.08,dark)
        const [a,,b]=p(j,0),w=glazed?.09:.015
        solid.box(a,y,b,w,ceiling,w,dark)
        const [l,,r]=p(j+.5,0)
        solid.box(l,y+ceiling-.25,r,.12,.08,.12,light)
      }
    }
  }
  for(const {axis,start,run,rise,low,centre} of flights){
    const p=(s:number,v:number,h:number)=>axis.world(start+s,low+escalatorHeight(s,run,rise)+h,centre+v)
    const n=Math.ceil(run/1.35)
    for(let i=0;i<n;i++){
      const a=i*run/n,b=(i+1)*run/n
      solid.quad(p(a,-2.7,roof),p(a,2.7,roof),p(b,2.7,roof),p(b,-2.7,roof),bronze,[.81,1,.84,.68])
      for(const v of [-2.7,2.7]){
        solid.quad(p(a,v,0),p(b,v,0),p(b,v,roof),p(a,v,roof),bronze,[.55,.61,1,.83])
        const d=v*.96
        solid.quad(p(a,d,3.4),p(b,d,3.4),p(b,d,3.46),p(a,d,3.46),light)
      }
    }
  }
  // Close the space above the lift headers without covering the moving leaves.
  for(const [axis,u,y,a,b] of [[west,12.5,V,.7,5.1],[long,0,V,2.7,7.1],[long,run,C,2.7,7.1]] as const){
    const p=(v:number,h:number)=>axis.world(u,y+h,v)
    solid.quad(p(a,2.65),p(b,2.65),p(b,roof),p(a,roof),bronze)
  }
  for(const [y,v,a,b] of [[M,1.1,8.2,17],[A,-1.1,8.2,17],[A,-9.6,2,6.4],[B,-9.6,2,6.4]]){
    const p=(u:number,h:number)=>east.world(u,y+h,v)
    solid.quad(p(a,2.46),p(b,2.46),p(b,y===B?lowerRoof:roof),p(a,y===B?lowerRoof:roof),bronze)
  }
  for(const {axis,low,rise,run,count} of stairs){
    const p=(i:number,v:number,j:number):Point=>axis.world(run*i/count,low+rise*j/count,v)
    for(let i=0;i<count;i++){
      solid.quad(p(i,-1.2,i),p(i,1.2,i),p(i,1.2,i+1),p(i,-1.2,i+1),dark)
      solid.quad(p(i,-1.2,i+1),p(i,1.2,i+1),p(i+1,1.2,i+1),p(i+1,-1.2,i+1),0xbeb9b1)
    }
    const top=(s:number,v:number)=>axis.world(s,low+rise*s/run+lowerRoof,v)
    solid.quad(top(0,-1.2),top(run,-1.2),top(run,1.2),top(0,1.2),bronze)
    if(low>B){
      const header=(v:number)=>axis.world(run,low+rise+roof,v)
      solid.quad(top(run,-1.2),top(run,1.2),header(1.2),header(-1.2),bronze)
    }
    for(const v of [-1.16,1.16]){
      const edge=(i:number,h:number)=>axis.world(run*i/count,low+rise*i/count+h,v)
      solid.quad(edge(0,1.07),edge(count,1.07),edge(count,lowerRoof),edge(0,lowerRoof),0x6a5246)
      solid.quad(edge(0,0),edge(count,0),edge(count,1),edge(0,1),bronze)
      solid.quad(edge(0,1),edge(count,1),edge(count,1.07),edge(0,1.07),dark)
    }
  }
  signs.face(west.world(.1,M+2.9,-4),west.world(.1,M+2.9,4),.84,'C')
  signs.face(east.world(.1,M+2.9,-2.8),east.world(.1,M+2.9,4.8),.84,'A, B')
  signs.face(long.world(-.1,V+2.9,-2.4),long.world(-.1,V+2.9,6.8),.87,'C')
  for(const {at,halfWidth:w,label,length} of doors){
    const ceiling=label==='B'?lowerRoof:roof
    if(closed)solid.quad(at(0,-w),at(0,w),at(0,w,2.45),at(0,-w,2.45),dark)
    else solid.quad(at(0,-w),at(0,w),at(length,w),at(length,-w),0xaba8a3)
    solid.quad(at(0,-w,2.45),at(0,w,2.45),at(0,w,ceiling),at(0,-w,ceiling),bronze)
    signs.face(at(-.05,-w,2.55),at(-.05,w,2.55),.46,label)
  }
  const release=[solid.finish(group),glass.finish(group,.28),signs.finish(group)]
  return ()=>{for(const dispose of release)dispose()}
}
