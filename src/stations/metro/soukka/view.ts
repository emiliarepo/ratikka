import {Group,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {exitBoard,hallStrip,stationName} from '../../parts/platforms/wayfinding.js'
import {insideFloor} from '../west/contact.js'
import {soukkaFinishes} from './finish.js'
import {soukkaStreet} from './street.js'
import {plazaRoof,type SoukkaPlan} from './plan.js'

const bronze=0x625b58,pale=0x6a625e,soffitTone=0x74695f,dark=0x2c2829,light=0xfff1d4,roof=4.19,lowerRoof=3.12
export function* soukkaView(group:Group,plan:SoukkaPlan,closed:boolean){
  const {west,east,long,flights,stairs,floors,doors,M,V,A,B,C,run}=plan
  const solid=new Batch(p=>p),glass=new Batch(p=>p)
  const {walls,ceiling:soffit,floor:paving,lay,dispose:disposeFinishes}=soukkaFinishes()
  const signs=signPanels<'A'|'B'|'C'|'A, B'|'M'|'street A'|'street B'|'street C'>((c,label,h)=>{
    if(label==='M')return hallStrip(c,0,h,'Soukka','Sökö')
    if(label.startsWith('street'))return hallStrip(c,0,h,'Soukka','Sökö',label.slice(7),{lift:true})
    stationName(c,0,h/2,'Soukka','Sökö')
    const names=label==='C'?['Yläkartanontie','Övergårdsvägen']:label==='B'?['Soukantie','Sökövägen']:label==='A, B'?['Soukantori · Soukantie','Sökötorget · Sökövägen']:['Soukantori','Sökötorget']
    exitBoard(c,h/2,h/2,[label,names[0],names[1]],'↑',0,1024,h/2,true)
  })
  for(const {axis,floor:{plan,y,open},glass:windows,mirror} of floors){
    yield
    lay(axis)
    const ceiling=y===B||y===B+.9?lowerRoof:roof
    const at=(i:number,h=0)=>axis.world(plan[i][0],y+h,plan[i][1])
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      yield
      paving.quad(at(a),at(b),at(c),at(c),0xd3d1cd)
      soffit.quad(at(a,ceiling),at(b,ceiling),at(c,ceiling),at(c,ceiling),soffitTone)
    }
    for(let i=0;i<plan.length;i++){
      yield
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
        if(i===mirror){
          // Black glass over the service rooms, with a faint reflection of the lamps.
          solid.quad(p(j,.14),p(j+1,.14),p(j+1,ceiling),p(j,ceiling),0x3a4043,[.62,.62,1.3,1.3])
          face(solid,2.4,2.44,dark)
          const [a,,b]=p(j,0)
          solid.box(a,y,b,.05,ceiling,.05,dark)
          continue
        }
        if(!glazed){
          walls.quad(p(j,.14),p(j+1,.14),p(j+1,ceiling),p(j,ceiling),j%3?bronze:pale)
          continue
        }
        face(glass,.14,ceiling,0x88afbd)
        for(const h of [2.4,ceiling-.21])face(solid,h,h+.08,dark)
        const [a,,b]=p(j,0)
        solid.box(a,y,b,.09,ceiling,.09,dark)
      }
    }
    // Round downlights on one grid, clear of the walls and the banks.
    const [us,vs]=[0,1].map(k=>plan.map(q=>q[k]))
    for(let u=Math.min(...us)+.8;u<Math.max(...us);u+=1.6)for(let v=Math.min(...vs)+.8;v<Math.max(...vs);v+=1.6){
      yield
      if(!insideFloor({plan,y,open:[]},u,v)||![0,1,2,3].every(k=>insideFloor({plan,y,open:[]},u+(k-1.5)*.3,v)))continue
      const p=(a:number,r=.075)=>axis.world(u+r*Math.cos(a*Math.PI/3),y+ceiling-.012,v+r*Math.sin(a*Math.PI/3))
      solid.quad(p(0),p(1),p(2),p(3),light)
      solid.quad(p(3),p(4),p(5),p(0),light)
    }
  }
  for(const {axis,u:start,run,rise,low,v:centre} of flights){
    yield
    lay(axis)
    const p=(s:number,v:number,h:number)=>axis.world(start+s,low+escalatorHeight(s,run,rise)+h,centre+v)
    const n=Math.ceil(run/1.35)
    for(let i=0;i<n;i++){
      yield
      const a=i*run/n,b=(i+1)*run/n
      soffit.quad(p(a,-2.7,roof),p(a,2.7,roof),p(b,2.7,roof),p(b,-2.7,roof),soffitTone)
      if(i%2)for(const v of [-1.5,0,1.5]){
        const lamp=(d:number,w:number)=>p((a+b)/2+d,v+w,roof-.02)
        solid.quad(lamp(-.07,-.07),lamp(-.07,.07),lamp(.07,.07),lamp(.07,-.07),light)
      }
      for(const v of [-2.7,2.7]){
        walls.quad(p(a,v,0),p(b,v,0),p(b,v,roof),p(a,v,roof),i%3?bronze:pale)
        const d=v*.96
        solid.quad(p(a,d,3.4),p(b,d,3.4),p(b,d,3.46),p(a,d,3.46),light)
      }
    }
  }
  // Close the space above the lift headers without covering the moving leaves.
  for(const [axis,u,y,a,b] of [[west,12.5,V,.7,5.1],[long,0,V,2.7,7.1],[long,run,C,2.7,7.1]] as const){
    yield
    const p=(v:number,h:number)=>axis.world(u,y+h,v)
    solid.quad(p(a,2.65),p(b,2.65),p(b,roof),p(a,roof),dark)
  }
  for(const [y,v,a,b] of [[M,1.1,8.2,17],[A,-1.1,8.2,17],[A,1.1,8.2,17],[A,-9.6,2,6.4],[B,-9.6,2,6.4]]){
    yield
    const p=(u:number,h:number)=>east.world(u,y+h,v)
    solid.quad(p(a,2.46),p(b,2.46),p(b,y===B?lowerRoof:roof),p(a,y===B?lowerRoof:roof),dark)
  }
  for(const {axis,low,rise,run,count} of stairs){
    yield
    const p=(i:number,v:number,j:number):Point=>axis.world(run*i/count,low+rise*j/count,v)
    for(let i=0;i<count;i++){
      yield
      solid.quad(p(i,-1.2,i),p(i,1.2,i),p(i,1.2,i+1),p(i,-1.2,i+1),dark)
      solid.quad(p(i,-1.2,i+1),p(i,1.2,i+1),p(i+1,1.2,i+1),p(i+1,-1.2,i+1),0xc9c7c3)
    }
    const top=(s:number,v:number)=>axis.world(s,low+rise*s/run+lowerRoof,v)
    soffit.quad(top(0,-1.2),top(run,-1.2),top(run,1.2),top(0,1.2),soffitTone)
    if(low>B){
      const header=(v:number)=>axis.world(run,low+rise+roof,v)
      solid.quad(top(run,-1.2),top(run,1.2),header(1.2),header(-1.2),dark)
    }
    for(const v of [-1.2,1.2]){
      yield
      const edge=(i:number,h:number)=>axis.world(run*i/count,low+rise*i/count+h,v)
      for(let i=0;i<count;i+=2){
        const j=Math.min(count,i+2)
        walls.quad(edge(i,0),edge(j,0),edge(j,lowerRoof),edge(i,lowerRoof),i%3?bronze:pale)
      }
      const rail=(i:number,h:number)=>axis.world(run*i/count,low+rise*i/count+h,v*.96)
      solid.quad(rail(0,.94),rail(count,.94),rail(count,1),rail(0,1),0xa7a5a2)
    }
  }
  signs.face(west.world(.1,M+2.9,-4),west.world(.1,M+2.9,4),.84,'C')
  signs.face(west.world(.14,M+2.9,4),west.world(.14,M+2.9,-4),.84,'A, B')
  signs.face(east.world(.1,M+2.9,-2.8),east.world(.1,M+2.9,4.8),.84,'A, B')
  signs.face(east.world(.14,M+2.9,4.8),east.world(.14,M+2.9,-2.8),.84,'C')
  signs.face(long.world(-.1,V+2.9,-2.4),long.world(-.1,V+2.9,6.8),.87,'C')
  signs.face(long.world(-.06,V+2.9,6.8),long.world(-.06,V+2.9,-2.4),.87,'M')
  for(const [axis,u,y,a,b,label] of [[west,12.58,V,5.1,.7,'M'],[long,run+.08,C,7.1,2.7,'M']] as const){
    yield
    signs.face(axis.world(u,y+2.78,a),axis.world(u,y+2.78,b),.62,label)
  }
  for(const [y,v,a,b,label] of [[A,-1.21,17,8.2,'M'],[A,1.21,8.2,17,'M'],[A,-9.41,2,6.4,'B'],
    [B,-9.41,2,6.4,'M'],[M,1.21,8.2,17,'A, B']] as const){
    signs.face(east.world(a,y+2.59,v),east.world(b,y+2.59,v),.48,label)
  }

  // The return board faces passengers turning away from the C doors.
  signs.face(long.world(run+.14,C+2.9,2.6),long.world(run+.14,C+2.9,-2.6),.68,'M')
  // Grating at the upper comb and suspended lamps over the last part of the bank.
  for(let i=0;i<24;i++){
    yield
    const u=run+.04+i*.071
    const p=(s:number,v:number)=>long.world(s,C+.005,v)
    solid.quad(p(u,-2.61),p(u,2.61),p(u+.043,2.61),p(u+.043,-2.61),0x6a6561)
  }
  for(const v of [-1.6,0,1.6]){
    yield
    for(let i=0;i<10;i++){
      yield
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
    floorGuide(solid,path,guideRibs([-.072,0,.072],.038,0x72695e))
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
    yield
    guide(e(u,M,3),e(u,M,1.83))
    guide(e(u,A,-3),e(u,A,-1.83))
    guide(e(u,A,2.4),e(u,A,1.83))
  }
  guide(west.world(0,M,2.9),west.world(9,M,2.9))
  for(const v of [1.8,4]){
    yield
    guide(west.world(9,M,2.9),west.world(9,M,v),west.world(9.6,M,v))
    guide(west.world(14,V,6),west.world(14,V,v),west.world(13.22,V,v))
  }
  for(const v of [3.9,6.05]){
    yield
    guide(west.world(14,V,6),long.world(-.8,V,v))
    guide(long.world(run+6,C,6),long.world(run+6,C,v),long.world(run+.8,C,v))
  }
  for(const lane of c.lanes)guide(c.at(0,lane),c.at(-2,lane),long.world(run+6,C,10),long.world(run+6,C,6))

  for(const {at,front:facade,halfWidth:w,label,length,apron:right,leftEdge:left,depth,lanes,secondOffset} of doors){
    yield
    const ceiling=label==='B'?lowerRoof:roof
    const front=(batch:Batch,d:number,a:number,b:number,l:number,h:number,color:number)=>
      batch.quad(at(d,a,l),at(d,b,l),at(d,b,h),at(d,a,h),color)
    if(!closed){
      const rows=Math.ceil(length/.85),cols=Math.ceil((right-left)/1.24)
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const d=length*i/rows,t=length*(i+1)/rows,l=left+(right-left)*j/cols,r=left+(right-left)*(j+1)/cols
        solid.quad(at(d,l),at(d,r),at(t,r),at(t,l),(i+j)%2?0xb0aca8:0xaaa6a2)
        solid.quad(at(d,l,.003),at(d,r,.003),at(d+.016,r,.003),at(d+.016,l,.003),0x88847e)
      }
      for(const v of [left,right])
        solid.quad(at(0,v),at(length,v),at(length,v,-.95),at(0,v,-.95),0x837f7b)
      front(solid,length,left,right,-.95,0,0x837f7b)
      // The B roof belongs to the packed plaza. A and C have bronze soffits.
      const {canopy,header:h,left:outerLeft,right:outerRight,glassLeft,glassRight,top}=facade
      const jamb=(secondOffset??0)-w
      const panels=[0x66505a,0x6b555e,0x634d57,0x6e5861,0x68525c]
      function lining(l:number,r:number,low:number,high:number,d=.14){
        const count=Math.ceil((r-l)/.52)
        for(let i=0;i<count;i++){
          const a=l+(r-l)*i/count,b=l+(r-l)*(i+1)/count
          front(solid,d,a,b,low,high,panels[i%panels.length])
          front(solid,d+.005,a,a+.012,low,high,0x3b2e34)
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
        front(solid,.15,a,b,1.02,1.05,0xcfd2d0)
        for(const y of [.08,2.4,h-.09])front(solid,.16,a,b,y,y+.06,dark)
      }
      if(label==='B'){
        // The Soukantie front is glazed well past the doors, with plant rooms behind.
        for(const [a,b] of [[-6.6,glassLeft],[glassRight,5.4]]){
          const n=Math.round((b-a)/1.35),w=(b-a)/n
          front(solid,.17,a,b,-.05,3.42,0x2f393d)
          for(let i=0;i<n;i++){
            front(solid,.175,a+i*w+.05,a+(i+1)*w-.05,.1,2.36,0x46555b)
            front(solid,.175,a+i*w+.05,a+(i+1)*w-.05,2.45,3.34,0x5a6b72)
          }
        }
        // Soffit under the triangular overhang, just below its packed fascia.
        const under=([x,z]:[number,number]):Point=>[x,31.745,z]
        const [p,q,r]=plazaRoof.map(under)
        solid.quad(p,q,r,r,0x57484a)
      }
      if(canopy){
        solid.quad(at(0,left,h),at(0,right,h),at(canopy,right,h),at(canopy,left,h),bronze)
        lining(left,right,h-.15,top,canopy)
        solid.quad(at(0,left,top),at(canopy,left,top),at(canopy,right,top),at(0,right,top),dark)
        for(const v of [left,right])
          solid.quad(at(0,v,h-.15),at(canopy,v,h-.15),at(canopy,v,top),at(0,v,top),0x57444c)
        for(let v=left+.45;v<right;v+=.9){
          const [x,y,z]=at(canopy*.62,v,h-.04)
          solid.box(x,y,z,.11,.025,.11,light)
        }
      }
    }
    if(closed&&secondOffset)front(glass,0,secondOffset+w,-w,0,ceiling,0x7d9ca9)
    for(const lane of lanes){
      yield
      const l=lane-w,r=lane+w
      if(closed)front(solid,0,l,r,0,2.45,dark)
      else guide(at(0,lane),at(length,lane))
      front(solid,0,l,r,2.45,ceiling,dark)
      if(!closed)front(solid,.14,l,r,2.45,ceiling,0x40393a)
      signs.face(at(-.05,l,2.55),at(-.05,r,2.55),.46,label)
      signs.face(at(.18,r,2.55),at(.18,l,2.55),.46,`street ${label}`)
      for(const v of [l,r]){
        const side=(batch:Batch,a:number,b:number,color:number)=>
          batch.quad(at(-depth,v,a),at(0,v,a),at(0,v,b),at(-depth,v,b),color)
        side(glass,.1,2.45,0x81a8ba)
        side(solid,0,.1,dark)
        side(solid,1.02,1.05,0xcfd2d0)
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
  const street=closed?undefined:soukkaStreet(solid,plan)
  const release=[...(street?[yield* street.finishing(group)]:[]),yield* solid.finishing(group),yield* walls.finishing(group),yield* soffit.finishing(group),yield* paving.finishing(group),
    yield* glass.finishing(group,.28),yield* signs.finishing(group),disposeFinishes]
  return ()=>{for(const dispose of release)dispose()}
}
