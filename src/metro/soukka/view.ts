import {Group,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../escalator/index.js'
import {destinationList,signPanels} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {exitBoard,stationName} from '../stations/wayfinding.js'
import type {SoukkaPlan} from './plan.js'

const bronze=0x886354,dark=0x342b2c,light=0xfff1d4,roof=4.19,lowerRoof=3.12
export function soukkaView(group:Group,{west,east,long,flights,stairs,floors,doors,M,V,A,B,C,run}:SoukkaPlan,closed:boolean){
  const solid=new Batch(p=>p),glass=new Batch(p=>p)
  const signs=signPanels<'A'|'B'|'C'|'A, B'|'M'|'V'|'AB'>((c,label,h)=>{
    stationName(c,0,h/2,'Soukka','Sökö')
    if(label==='M'||label==='V'||label==='AB'){
      const route=label==='AB'?'A  Soukantori  ·  M  Metro':label==='V'?'V  →  M  Metro':'M  Metro'
      destinationList(c,h/2,1024,h/2,['↑  Hissi  ·  Hiss  ·  '+route])
      return
    }
    const names=label==='C'?['Yläkartanontie','Övergårdsvägen']:label==='B'?['Soukantie','Sökövägen']:label==='A, B'?['Soukantori · Soukantie','Sökötorget · Sökövägen']:['Soukantori','Sökötorget']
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
        if(!closed&&y===A&&i>=10&&i<=12)face(solid,B-A-.2,0,0x68434a)
        if(!closed&&y===C)face(solid,-1,0,0x583f3b)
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
  for(const [y,v,a,b] of [[M,1.1,8.2,17],[A,-1.1,8.2,17],[A,1.1,8.2,17],[A,-9.6,2,6.4],[B,-9.6,2,6.4]]){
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
    for(const v of [-1.2,1.2]){
      const edge=(i:number,h:number)=>axis.world(run*i/count,low+rise*i/count+h,v)
      solid.quad(edge(0,1.07),edge(count,1.07),edge(count,lowerRoof),edge(0,lowerRoof),0x6a5246)
      solid.quad(edge(0,0),edge(count,0),edge(count,1),edge(0,1),bronze)
      solid.quad(edge(0,1),edge(count,1),edge(count,1.07),edge(0,1.07),dark)
    }
  }
  signs.face(west.world(.1,M+2.9,-4),west.world(.1,M+2.9,4),.84,'C')
  signs.face(west.world(.14,M+2.9,4),west.world(.14,M+2.9,-4),.84,'A, B')
  signs.face(east.world(.1,M+2.9,-2.8),east.world(.1,M+2.9,4.8),.84,'A, B')
  signs.face(east.world(.14,M+2.9,4.8),east.world(.14,M+2.9,-2.8),.84,'C')
  signs.face(long.world(-.1,V+2.9,-2.4),long.world(-.1,V+2.9,6.8),.87,'C')
  signs.face(long.world(-.06,V+2.9,6.8),long.world(-.06,V+2.9,-2.4),.87,'M')
  for(const [axis,u,y,a,b,label] of [[west,12.58,V,5.1,.7,'M'],[long,run+.08,C,7.1,2.7,'V']] as const){
    signs.face(axis.world(u,y+2.78,a),axis.world(u,y+2.78,b),.62,label)
  }
  for(const [y,v,a,b,label] of [[A,-1.21,17,8.2,'M'],[A,1.21,8.2,17,'M'],[A,-9.41,2,6.4,'B'],
    [B,-9.41,2,6.4,'AB'],[M,1.21,8.2,17,'A, B']] as const){
    signs.face(east.world(a,y+2.59,v),east.world(b,y+2.59,v),.48,label)
  }

  // The return board faces passengers turning away from the C doors.
  signs.face(long.world(run+.14,C+2.9,2.6),long.world(run+.14,C+2.9,-2.6),.68,'V')
  for(const [axis,y,start,end,l,r] of [[east,A,0,9,-8,-2],[east,A,6,17,1.5,3.7],
    [east,B,2,18,-3.6,-1.7],[long,C,run+3,run+11,-2,14]] as const){
    const ceiling=y===B?lowerRoof:roof
    for(let u=start+.7;u<end;u+=1.55)for(let v=l+.55;v<r;v+=1.55){
      const [x,h,z]=axis.world(u,y+ceiling-.04,v)
      solid.box(x,h,z,.105,.035,.105,light)
    }
  }

  // Grating at the upper comb and suspended lamps over the last part of the bank.
  for(let i=0;i<24;i++){
    const u=run+.04+i*.071
    const p=(s:number,v:number)=>long.world(s,C+.005,v)
    solid.quad(p(u,-2.61),p(u,2.61),p(u+.043,2.61),p(u+.043,-2.61),0x6a6561)
  }
  for(const v of [-1.6,0,1.6]){
    for(let i=0;i<10;i++){
      const s=run-6+i*.96
      const y=V+escalatorHeight(Math.min(run,s),run,C-V)
      const length=.32+.32*(1+Math.sin(i*2.7+v))
      const [x,h,z]=long.world(s,y+roof-length,v+.36*Math.sin(i+v))
      solid.box(x,h,z,.018,length,.018,dark)
      solid.box(x,h-.08,z,.095,.1,.095,0xffd787)
    }
  }

  // Three raised ribs meet a studded decision tile at each lift approach.
  function guide(...path:Point[]){
    for(let i=1;i<path.length;i++){
      const [x,y,z]=path[i-1],[u,h,v]=path[i],length=Math.hypot(u-x,v-z)
      if(length<.1)continue
      const p=(end:boolean,w:number):Point=>[(end?u:x)-(v-z)*w/length,(end?h:y)+.009,(end?v:z)+(u-x)*w/length]
      for(const w of [-.072,0,.072])solid.quad(p(false,w-.019),p(true,w-.019),p(true,w+.019),p(false,w+.019),0x72695e)
    }
    const [x,y,z]=path[path.length-1]
    for(const a of [-.12,0,.12])for(const b of [-.12,0,.12])
      solid.box(x+a,y+.01,z+b,.06,.008,.06,0x806c44)
  }
  const [a,b,c]=doors
  const e=(u:number,y:number,v:number)=>east.world(u,y,v)
  guide(a.at(0),a.at(-2),e(4,A,-6.3),e(7,A,-3),e(15.9,A,-3))
  guide(e(7,A,-3),e(7,A,2.4),e(15.9,A,2.4))
  guide(b.at(0),b.at(-1),e(4,B,-3),e(4,B,-6.3))
  for(const y of [A,B])for(const u of [3.1,5.3])guide(e(4,y,-6.3),e(u,y,-6.3),e(u,y,-8.84))
  guide(e(0,M,3),e(15.9,M,3))
  for(const u of [9.3,11.5,13.7,15.9]){
    guide(e(u,M,3),e(u,M,1.83))
    guide(e(u,A,-3),e(u,A,-1.83))
    guide(e(u,A,2.4),e(u,A,1.83))
  }
  guide(west.world(0,M,2.9),west.world(9,M,2.9))
  for(const v of [1.8,4]){
    guide(west.world(9,M,2.9),west.world(9,M,v),west.world(9.6,M,v))
    guide(west.world(14,V,6),west.world(14,V,v),west.world(13.22,V,v))
  }
  for(const v of [3.9,6.05]){
    guide(west.world(14,V,6),long.world(-.8,V,v))
    guide(long.world(run+6,C,6),long.world(run+6,C,v),long.world(run+.8,C,v))
  }
  for(const lane of c.lanes)guide(c.at(0,lane),c.at(-2,lane),long.world(run+6,C,10),long.world(run+6,C,6))

  for(const {at,front:facade,halfWidth:w,label,length,apron:right,leftEdge:left,depth,lanes,secondOffset} of doors){
    const ceiling=label==='B'?lowerRoof:roof
    const front=(batch:Batch,d:number,a:number,b:number,l:number,h:number,color:number)=>
      batch.quad(at(d,a,l),at(d,b,l),at(d,b,h),at(d,a,h),color)
    if(!closed){
      const rows=Math.ceil(length/.85),cols=Math.ceil((right-left)/1.24)
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const d=length*i/rows,t=length*(i+1)/rows,l=left+(right-left)*j/cols,r=left+(right-left)*(j+1)/cols
        solid.quad(at(d,l),at(d,r),at(t,r),at(t,l),(i+j)%2?0xb7b2ac:0xb1aaa3)
        solid.quad(at(d,l,.003),at(d,r,.003),at(d+.016,r,.003),at(d+.016,l,.003),0x88847e)
      }
      for(const v of [left,right])
        solid.quad(at(0,v),at(length,v),at(length,v,-.2),at(0,v,-.2),0x837f7b)
      front(solid,length,left,right,-.2,0,0x837f7b)
      // The B roof belongs to the packed plaza. A and C have bronze soffits.
      const {canopy,header:h,left:outerLeft,right:outerRight,glassLeft,glassRight,top}=facade
      const jamb=(secondOffset??0)-w
      const panels=[0x72474a,0x774e50,0x754a4f,0x7b5354,0x714648]
      function lining(l:number,r:number,low:number,high:number){
        const count=Math.ceil((r-l)/.52)
        for(let i=0;i<count;i++){
          const a=l+(r-l)*i/count,b=l+(r-l)*(i+1)/count
          front(solid,.14,a,b,low,high,panels[i%panels.length])
          front(solid,.145,a,a+.012,low,high,0x492f36)
        }
      }
      lining(outerLeft,outerRight,h,top)
      lining(outerLeft,glassLeft,-.45,h)
      lining(glassRight,outerRight,-.45,h)
      for(const [a,b] of [[glassLeft,jamb],[w,glassRight],...(secondOffset?[[secondOffset+w,-w]]:[])]){
        if(b-a<.1)continue
        front(solid,.14,a,b,-.18,.12,dark)
        front(glass,.14,a,b,.12,h,0x43616a)
        for(const v of [a,b-.05])front(solid,.15,v,v+.05,0,h,dark)
        front(solid,.15,a,b,.92,1.06,0x255690)
        for(const y of [.08,2.4,h-.09])front(solid,.16,a,b,y,y+.06,dark)
      }
      if(canopy){
        solid.quad(at(0,left,h),at(0,right,h),at(canopy,right,h),at(canopy,left,h),bronze)
        front(solid,canopy,left,right,h-.15,top,0x733e42)
        solid.quad(at(0,left,top),at(canopy,left,top),at(canopy,right,top),at(0,right,top),dark)
        for(const v of [left,right])
          solid.quad(at(0,v,h-.15),at(canopy,v,h-.15),at(canopy,v,top),at(0,v,top),0x603e43)
        for(let v=left+.45;v<right;v+=.9){
          const [x,y,z]=at(canopy*.62,v,h-.04)
          solid.box(x,y,z,.11,.025,.11,light)
        }
      }
    }
    if(closed&&secondOffset)front(glass,0,secondOffset+w,-w,0,ceiling,0x7d9ca9)
    for(const lane of lanes){
      const l=lane-w,r=lane+w
      if(closed)front(solid,0,l,r,0,2.45,dark)
      else guide(at(0,lane),at(length,lane))
      front(solid,0,l,r,2.45,ceiling,bronze)
      if(!closed)front(solid,.14,l,r,2.45,ceiling,0x40393a)
      signs.face(at(-.05,l,2.55),at(-.05,r,2.55),.46,label)
      signs.face(at(.18,r,2.55),at(.18,l,2.55),.46,label==='B'?'AB':label==='C'?'V':'M')
      for(const v of [l,r]){
        const side=(batch:Batch,a:number,b:number,color:number)=>
          batch.quad(at(-depth,v,a),at(0,v,a),at(0,v,b),at(-depth,v,b),color)
        side(glass,.1,2.45,0x81a8ba)
        side(solid,0,.1,dark)
        side(solid,.91,1.05,0x255690)
        side(solid,2.36,2.45,dark)
        for(const d of [0,-depth]){
          const [x,y,z]=at(d,v)
          solid.box(x,y,z,.065,2.47,.065,dark)
        }
      }
      for(const d of [-depth,-.04]){
        solid.quad(at(d,l,.012),at(d,r,.012),at(d+.035,r,.012),at(d+.035,l,.012),0x636569)
        front(solid,d,l,r,2.34,2.45,dark)
      }
    }
  }
  const release=[solid.finish(group),glass.finish(group,.28),signs.finish(group)]
  return ()=>{for(const dispose of release)dispose()}
}
