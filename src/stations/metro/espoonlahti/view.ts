import {Group,ShapeUtils,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {floorGuide} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {hallStrip,liftPair} from '../../parts/platforms/wayfinding.js'
import {mallFinishes,shopBays} from './finish.js'
import {piers,plaza,centre,depth,foot,hall,head,pavilion,platform,rise,roof,run,square,type EndPlan,type Letter} from './plan.js'

const corten=0x6f4630,rust=0x603a28,mirror=0x243239
const blue=0x2356a0,steel=0xa7adb3,light=0xfffdf1,white=0xe6e4de,dark=0x272d35

export function* endView(west:boolean,layout:EndPlan,quality:'light'|'high'){
  const {floors,lift,low,high,bank,lane,slope,junction,passage,change}=layout
  const group=new Group(),s=west?1:-1
  const local=([u,y,w]:Point):Point=>[u,y,w*s]
  const solid=new Batch(local),glass=new Batch(local),mall=mallFinishes(local)
  const signs=signPanels<'mall'|'lift'|'bank'|'change'|Letter>((c,kind,h)=>{
    if(kind==='mall'){
      c.fillStyle='#243239'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.textAlign='center'
      c.font='900 '+h*.8+'px sans-serif'
      c.fillText('LIPPULAIVA',512,h*.79,1000)
    }else if(kind==='change'){
      c.fillStyle='#192e4a'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.textAlign='center'
      c.font='bold '+h*.54+'px sans-serif'
      c.fillText('1  →  M   Metro',512,h*.7,960)
    }else if(kind==='lift')liftPair(c,h,'Espoonlahti','Esboviken')
    else hallStrip(c,0,h,'Espoonlahti','Esboviken',kind==='bank'?(west?'C–D':'A–B'):kind,{lift:true})
  })
  for(const door of [low,high]){
    yield
    const p=(d:number,v:number,h:number):Point=>{
      const [u,w]=door.at(d,v)
      return [u,door.height(d)+h,w]
    }
    const panel=(d:number,a:number,b:number,h:number,k:number,color:number)=>
      solid.quad(p(d,a,h),p(d,b,h),p(d,b,k),p(d,a,k),color)
    const trim=door.label==='A'?corten:dark
    const sill=door===low?slope(door.w-3.5)-door.y:0
    panel(-3.5,-2.5,2.5,sill+2.6,sill+roof,dark)
    panel(0,-2.5,2.5,2.6,roof,trim)
    for(const side of [-1,1]){
      yield
      panel(-3.5,side*1.5,side*1.6,sill,sill+2.6,dark)
      glass.quad(p(-3.5,side*1.6,sill),p(-3.5,side*2.5,sill),
        p(-3.5,side*2.5,sill+2.6),p(-3.5,side*1.6,sill+2.6),0x92b7cc)
      panel(0,side*1.5,side*2.5,0,2.6,0x516878)
      panel(-.02,side*1.5,side*1.61,0,2.6,dark)
      panel(-.02,side*1.61,side*2.5,1.05,1.12,white)
      panel(-.02,side*2.32,side*2.5,0,roof,trim)
    }
    if(door.open&&door.label==='A'){
      // Granite bands follow the mapped turn, with the ramp starting at v=4.
      const route=[[.1,0],[5.6,.3],[10,8.5],[13.2,7.4],[15.4,4],[17.6,2.9],[21.7,-8.4],[25.3,-13.9]]
      for(let i=1;i<route.length;i++){
        const [a,b]=route[i-1],[x,z]=route[i],length=Math.hypot(x-a,z-b)
        const paving=(t:number,offset:number)=>{
          const d=a+(x-a)*t-(z-b)*offset/length,v=b+(z-b)*t+(x-a)*offset/length
          return p(d,v,(i>=5?plaza[1].height(v):door.y)-door.y+.012)
        }
        const count=Math.ceil(length/.8)
        for(let j=0;j<count;j++){
          const start=j/count,end=(j+1)/count-.004
          for(const side of [-1,1]){
            const a=side*.09,b=side*.24
            solid.quad(paving(start,a),paving(start,b),paving(end,b),paving(end,a),j%4?0x827a70:0x9d6450)
          }
        }
      }
      for(const [d,v] of piers){
        const [u,y,w]=p(d,v,-12)
        solid.box(u,y,w,.68,11.6,.68,0x93908a)
        solid.box(u,y+11,w,1.8,.6,1.8,0x736e67)
      }
      for(const floor of plaza){
        const {plan,open,height}=floor
        const edge=(i:number,h=0):Point=>{
          const [d,v]=plan[i]
          return p(d,v,height(v)-door.y+h)
        }
        for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(q=>new Vector2(...q)),[])){
          solid.quad(edge(a),edge(b),edge(c),edge(c),0xbeb9ae)
          solid.quad(edge(a,-.42),edge(b,-.42),edge(c,-.42),edge(c,-.42),0x726e69)
        }
        for(let i=0;i<plan.length;i++){
          const j=(i+1)%plan.length
          const band=(a:number,b:number,color:number)=>solid.quad(edge(i,a),edge(j,a),edge(j,b),edge(i,b),color)
          if(floor===plaza[1]&&i!==7)band(-4,-.42,0x938e86)
          if(open.includes(i))continue
          band(-.42,.14,0x726e69)
          band(1.05,1.13,dark)
          glass.quad(edge(i,.14),edge(j,.14),edge(j,1.05),edge(i,1.05),0x92b7cc)
          const [d,v]=plan[i],[x,z]=plan[j]
          const count=Math.ceil(Math.hypot(x-d,z-v)/1.6)
          for(let k=0;k<=count;k++){
            const along=v+(z-v)*k/count
            const [u,y,w]=p(d+(x-d)*k/count,along,height(along)-door.y)
            solid.box(u,y,w,.08,1.13,.08,dark)
          }
        }
      }
      for(const side of [-1,1]){
        const face=(v:number,h:number)=>p(.15,side*v,h)
        solid.quad(face(2.5,0),face(5,0),face(5,4.2),face(2.5,4.2),0x435762)
        for(const v of [1.58,2.5,3.75,5]){
          const [u,y,w]=face(v,0)
          solid.box(u,y,w,.14,v===1.58?2.6:4.25,.28,v===5?trim:dark)
        }
      }
      solid.quad(p(0,-5,4.2),p(0,5,4.2),p(1,5,4.2),p(1,-5,4.2),trim)
      panel(1,-5,5,3.95,4.25,trim)
    }else if(door.label==='C'&&door.open){
      const {outline,foot,glass:eave,top,brow}=pavilion
      for(let i=0;i+1<outline.length;i++){
        const [a,b]=outline[i],[x,z]=outline[i+1],length=Math.hypot(x-a,z-b),n=Math.ceil(length/1.2)
        // The street side turns the corner in glass. The stair side and back are weathering steel.
        for(let j=0;j<n;j++){
          const q=(k:number,h:number)=>p(a+(x-a)*k/n,b+(z-b)*k/n,h)
          const glazed=i===4&&j>=n-7
          solid.quad(q(j,foot),q(j+1,foot),q(j+1,top),q(j,top),glazed?mirror:j%3===1?rust:corten)
          const [u,y,w]=q(j,foot)
          if(glazed)solid.box(u,y,w,.12,eave-foot,.12,dark)
          else solid.box(u,y,w,.07,top-foot,.07,rust)
        }
      }
      const front=(a:number,b:number,h:number,k:number)=>solid.quad(p(0,a,h),p(0,b,h),p(0,b,k),p(0,a,k),mirror)
      front(-6.05,-2.5,foot,eave)
      front(2.5,5.06,foot,eave)
      front(-2.5,2.5,roof,eave)
      const bar=(a:number,b:number,h:number,k:number)=>{
        for(const d of [.01,.09])solid.quad(p(d,a,h),p(d,b,h),p(d,b,k),p(d,a,k),dark)
        solid.quad(p(.01,a,h),p(.09,a,h),p(.09,a,k),p(.01,a,k),dark)
        solid.quad(p(.01,b,h),p(.09,b,h),p(.09,b,k),p(.01,b,k),dark)
        solid.quad(p(.01,a,h),p(.09,a,h),p(.09,b,h),p(.01,b,h),dark)
        solid.quad(p(.01,a,k),p(.09,a,k),p(.09,b,k),p(.01,b,k),dark)
      }
      for(const v of [-5.95,-4.25,-2.55,2.55,4.96])bar(v-.05,v+.05,0,eave)
      for(const [a,b] of [[-6,-2.6],[2.6,5]])for(const h of [0,2.6,3.75])bar(a,b,h,h+.09)
      signs.face(p(.06,1.9*s,4.42),p(.06,-1.9*s,4.42),.66,'mall')
      // Roof and one fin project beyond the glass as a frame.
      const l=-6.3,r=5.3,back=outline[3][0]-.2
      const slab=(d:number,e:number,a:number,b:number,h:number,k:number,under=corten)=>{
        const c=[p(d,a,h),p(d,b,h),p(e,b,h),p(e,a,h)],t=[p(d,a,k),p(d,b,k),p(e,b,k),p(e,a,k)]
        solid.quad(c[0],c[1],c[2],c[3],under)
        solid.quad(t[0],t[1],t[2],t[3],0x5e5148)
        for(let i=0;i<4;i++){const j=(i+1)%4;solid.quad(c[i],c[j],t[j],t[i],corten)}
      }
      slab(-14.8,brow,l,r,eave,top+.05,0x3b3432)
      slab(back,-14.8,-8.1,r,top-.2,top+.05)
      slab(.02,brow,l,-6.08,foot,eave)
      for(let v=l+.4;v<r;v+=.55)solid.quad(p(.1,v,eave-.01),p(.1,v+.05,eave-.01),p(brow-.05,v+.05,eave-.01),p(brow-.05,v,eave-.01),0x191615)
    }
    if(!door.open){
      panel(0,-1.5,1.5,0,2.6,0x637b86)
      panel(-.02,-.04,.04,0,2.6,dark)
      panel(-.03,-1.5,1.5,1.05,1.12,white)
    }
    if(door.open&&door.label!=='A'){
      // The step stands in a cut through the packed ground, so close its sides.
      const step:Point[]=[p(0,-1.5,0),p(3,-1.5,0),p(3,1.5,0),p(0,1.5,0)]
      solid.quad(step[0],step[1],step[2],step[3],0x9f9b93)
      for(let i=0;i<3;i++){
        const [a,b]=[step[i],step[i+1]]
        solid.quad(a,b,[b[0],b[1]-.95,b[2]],[a[0],a[1]-.95,a[2]],0x77736c)
      }
      // Low kerbs hold back the lawn where it stands above the step.
      for(const side of [-1,1]){
        const l=side*1.49,r=side*1.62
        for(const v of [l,r])solid.quad(p(0,v,-.95),p(3,v,-.95),p(3,v,.27),p(0,v,.27),0x8a867e)
        solid.quad(p(0,l,.27),p(3,l,.27),p(3,r,.27),p(0,r,.27),0xa5a199)
        solid.quad(p(3,l,-.95),p(3,r,-.95),p(3,r,.27),p(3,l,.27),0x8a867e)
      }
    }
    signs.face(p(-.05,-2*s,2.78),p(-.05,2*s,2.78),.72,door.label)
    signs.face(p(.05,2*s,2.78),p(.05,-2*s,2.78),.72,door.label)
    for(const d of [-1,-2,-3]){
      yield
      const h=door===low?slope(door.w+d)-door.y:0
      solid.quad(p(d,-1.9,h+roof-.1),p(d,1.9,h+roof-.1),p(d+.14,1.9,h+roof-.1),p(d+.14,-1.9,h+roof-.1),light)
    }
  }
  for(const f of floors){
    yield
    const {plan,y,open}=f
    const height=(w:number)=>f.height?.(w)??y
    const at=(i:number,h=0):Point=>[plan[i][0],height(plan[i][1])+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      yield
      mall.floor.quad(at(a),at(b),at(c),at(c),y===platform?0xe2e0da:0xc6c4bf)
      mall.ceiling.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),white)
    }
    if(y===hall){
      const [[u,w],[v,z]]=passage,end=junction+7
      const bays=Math.ceil((end-(u+v)/2)/3)
      for(let j=0;j<bays;j++){
        const t=(j+.5)/bays
        solid.box((u+v)/2*(1-t)+end*t,y+roof-.09,(w+z)/2*(1-t)+10.5*t,.12,.06,3.8,light)
      }
    }
    const winding=Math.sign(ShapeUtils.area(plan.map(p=>new Vector2(...p))))
    for(let i=0;i<plan.length;i++){
      yield
      const [x,z]=plan[i],[u,v]=plan[(i+1)%plan.length]
      const length=Math.hypot(u-x,v-z)
      if(open.includes(i)){
        if(!f.lifts.includes(i))continue
        const localLift=length<3
        const a:Point=[x,y+2.6,z],b:Point=[u,y+2.6,v]
        solid.quad(a,b,[u,y+roof,v],[x,y+roof,z],dark)
        const side=y===hall?1:-1
        if(localLift){
          const a=west?0:-side*.12,b=west?side*.12:0
          signs.face([x+a,y+2.81,z+b],[u+a,y+2.81,v+b],.46,y===hall?high.label:'change')
        }
        else signs.face([x+side*.12,y+2.81,3+side*2*s],[u+side*.12,y+2.81,3-side*2*s],.6,'lift')
        continue
      }
      const n=Math.ceil(length/1.65)
      const point=(k:number,h:number):Point=>{
        const w=z+(v-z)*k/n
        return [x+(u-x)*k/n,height(w)+h,w]
      }
      // The hall side of the bank shares a plane with its enclosure.
      const shops=y!==platform&&length>7&&!(y===hall&&i===0)&&y!==square
      for(let j=0;j<n;j++){
        function strip(h:number,k:number,color:number){
          solid.quad(point(j,h),point(j+1,h),point(j+1,k),point(j,k),color,[.71,.71,1,1])
        }
        if(shops){
          strip(0,.19,dark)
          const back=(k:number,h:number):Point=>{
            const [a,b,c]=point(k,h)
            return [a+winding*(v-z)*.32/length,b,c-winding*(u-x)*.32/length]
          }
          glass.quad(point(j,.19),point(j+1,.19),point(j+1,2.83),point(j,2.83),0x92b7cc,[.5,.9,1.5,1])
          for(const k of [j,j+1]){
            if(k===j+1&&k<n)continue
            solid.quad(point(k,.19),back(k,.19),back(k,2.83),point(k,2.83),dark)
          }
          for(const h of [.19,2.83])solid.quad(point(j,h),point(j+1,h),back(j+1,h),back(j,h),h>1?light:steel)
          const bay=(j+i*3)%shopBays
          mall.shops.quad(back(j,.19),back(j+1,.19),back(j+1,2.83),back(j,2.83),0xffffff,[1,1,1,1],
            (bay+1)/shopBays,1,0,bay/shopBays)
          strip(1.12,1.17,steel)
          strip(2.83,2.92,dark)
          strip(2.92,3.54,Math.floor((j+i*3)/3)%2?0x413731:dark)
          strip(3.54,roof,white)
        }else strip(0,roof,j%2?white:0xe1dfd9)
        const [a,h,b]=point(j,0)
        solid.box(a,h,b,.06,roof,.06,shops?dark:steel)
      }
    }
  }
  // Back the gaps between the through cars and close both shaft sides.
  for(const w of [.86,3,5.14])solid.box(lift,platform,w,depth*2,rise+2.6,.12,steel)
  for(const [a,b,y] of [[0,lift-depth,platform],[lift+depth,59,hall]]){
    yield
    for(let u=a+1;u<b;u+=2){
      yield
      solid.box(u,y+roof-.09,3,.12,.06,4.2,light)
      solid.box(u,y+.002,3,.016,.002,4.35,0xa9a8a4)
    }
    if(y===platform)solid.box((a+b)/2,y+.006,3,b-a,.003,.28,blue)
  }
  const stripe=(path:Point[],lift=.014)=>floorGuide(solid,path,[[-.14,.14,blue]],lift)
  const fork=56-(56-junction)*3.5/29
  stripe([[lift+depth,hall,3],[56,hall,3],[56,hall,7],[junction,hall,36],[low.u,low.y,low.w]])
  stripe([[fork,hall,10.5],[junction,hall,10.5],[(passage[0][0]+passage[1][0])/2,hall,10.5]],.018)
  if(west)stripe([[68,square,-29.95],[68,square,-33],[75,square,-43],[79,square,-44],[high.u,square,high.w]])
  else{
    stripe([[56,hall,7],[66,hall,10],[82.85,hall,10]],.018)
    stripe([[85.15,high.y,10],[89,high.y,10],[95,high.y,6],[high.u,high.y,high.w]])
  }
  if(west){
    stripe([[56,hall,3],[56,hall,centre],[56,hall,-4.8],[68,hall,-25],[68,hall,-27.65]])
    for(const side of [-1,1])solid.box(change[0]+side*1.095,hall,change[1],.11,square-hall+2.6,depth*2,steel)
    for(let i=0;i<12;i++){
      const u=56.5+i*1.055,w=-5-i*1.95
      solid.box(u,hall+roof-.09,w,3.8,.06,.12,light)
    }
  }
  for(const [u,y,side] of [[foot,platform,-1],[head,hall,1]]){
    yield
    solid.box(u,y+2.84,centre,.14,roof-2.84,5.6,dark)
    // The flight walls stand 3 cm inside the passage walls.
    for(const w of [-2.785,2.785])solid.box(u,y,centre+w,.05,roof,.07,steel)
    signs.face([u+side*.08,y+2.93,centre+side*s*2.7],[u+side*.08,y+2.93,centre-side*s*2.7],.78,'bank')
    // A wide pad warns before the flights. Its lead joins the guide across the hall.
    const reach=y===hall?56.14-head:foot
    solid.box(u+side*reach/2,y+.003,centre,reach,.004,.28,blue)
    solid.box(u+side*1.5,y+.003,centre,.9,.004,5.3,blue)
    for(const w of [-2.7,2.7])solid.box(u+side*1.6,y+roof-.09,centre+w,3.2,.06,.09,light)
  }
  const short=createEscalator({run:bank.run,rise:high.y-hall,width:bank.lanes*1.8,lanes:bank.lanes,quality})
  const [u,w]=lane(-bank.run,west?-.9:0)
  short.group.position.set(u,hall,w*s)
  short.group.rotation.y=Math.atan2(-bank.dw*s,bank.du)
  group.add(short.group)
  const half=bank.lanes*.9
  for(let i=0;i<32;i++){
    yield
    const at=(step:number,v:number,h:number):Point=>{
      const d=step*bank.run/32,[u,w]=lane(d-bank.run,v)
      return [u,hall+escalatorHeight(d,bank.run,high.y-hall)+h,w]
    }
    for(const v of [-half,half])solid.quad(at(i,v,-.24),at(i+1,v,-.24),at(i+1,v,roof),at(i,v,roof),i%4?white:0xc9c7c0)
    solid.quad(at(i,-half,-.24),at(i,half,-.24),at(i+1,half,-.24),at(i+1,-half,-.24),dark)
    mall.ceiling.quad(at(i,-half,roof),at(i,half,roof),at(i+1,half,roof),at(i+1,-half,roof),white)
  }
  if(!west)for(const side of [-1,1])solid.box(change[0],hall,change[1]+side*1.095,depth*2,high.y-hall+2.6,.11,steel)
  // The three-lane escalator origin is midway between the first two lanes.
  const stairs=createEscalator({run,rise,width:5.4,lanes:3,skirt:'metal',quality})
  stairs.group.position.set(foot,platform,s*centre-.9)
  group.add(stairs.group)
  const count=Math.ceil(run/.5)
  for(let i=0;i<count;i++){
    yield
    const p=(j:number,w:number,h:number):Point=>{
      const d=j*run/count
      return [foot+d,platform+escalatorHeight(d,run,rise)+h,centre+w]
    }
    for(const side of [-1,1]){
      yield
      const v=side*2.77
      solid.quad(p(i,v,-.24),p(i+1,v,-.24),p(i+1,v,roof),p(i,v,roof),white,[.6,.6,1,1])
      solid.quad(p(i,v,roof-.09),p(i+1,v,roof-.09),p(i+1,v*.95,roof-.09),p(i,v*.95,roof-.09),light)
    }
    solid.quad(p(i,-2.8,-.24),p(i,2.8,-.24),p(i+1,2.8,-.24),p(i+1,-2.8,-.24),dark)
    for(let k=0;k<8;k++){
      yield
      const a=k*.7-2.8,b=a+.7
      solid.quad(p(i,a,roof),p(i,b,roof),p(i+1,b,roof),p(i+1,a,roof),k%2?steel:0xbfc4c8,
        i%2?[.85,.85,1,1]:[1,1,.85,.85])
    }
  }
  const release=[yield* mall.ceiling.finishing(group),yield* mall.floor.finishing(group),yield* mall.shops.finishing(group),mall.dispose,yield* solid.finishing(group),yield* glass.finishing(group,.26),yield* signs.finishing(group,local),stairs.dispose,short.dispose]
  return {group,update(t:number){stairs.update(t);short.update(t)},dispose(){group.removeFromParent();for(const free of release)free()}}
}
