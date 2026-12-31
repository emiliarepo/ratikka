import {initialLevel} from '../../render/levels.js'
import {CLOTH,ENAMEL,GLASS,GRAINED,LAMP,RUBBER,SMOOTH,type CabKit,type Point} from './kit.js'
import {BLACK,GREY,SEAL,bezel,screw} from './fittings.js'
import {cord,hook} from './belongings.js'
import type {Spot} from './cup.js'
import {legend} from './legends.js'
import {footwell} from './footwell.js'

/** The inside of the front of a vehicle, in metres from its tip. */
export interface Nose {
  /** A point of the outer skin: from the middle at 0 around the corner to the side. */
  at:(t:number,y:number,out?:number)=>Point
  /** Where the windscreen ends, and where the side window begins and ends. */
  panes:readonly [number,number,number]
  /** Heights of the lower edge of the windscreen and of the side window, of the upper edge, and of the floor. */
  foot:number;side:number;top:number;floor:number
}
/** The panel that holds the three screens, from its middle: size of a screen, distance between them, lean backwards. */
export interface Panel {y:number;z:number;lean:number;w:number;h:number;step:number}
export const panel:Panel={y:1.47,z:.79,lean:.473,w:.27,h:.13,step:.3}
/** Where the driver's eye is behind that panel. */
export const driverSeat={y:1.9,z:1.53,pitch:-.05}
type Row=readonly [y:number,z:number,shade?:number,polish?:number]
// Both sections run from below the edge at the knees, up over the panel and the hood, and down again behind them.
const hooded:Row[]=[
  [1.16,.93,.35],[1.3,.962,.55],[1.318,.966,.9,.8],[1.331,.958,1,1],[1.336,.94,1,.5],[1.343,.872,.8],[1.349,.855,.45],[1.368,.8415,.7],[1.38,.838,.9],
  [1.39,.831,.8],[1.55,.749,.45],[1.553,.757,.2],[1.5615,.786,.5,.2],[1.567,.79,1,.5],[1.5735,.786,1,.4],[1.574,.772],[1.563,.735,.9],[1.535,.68,.8],[1.49,.6,.65],[1.42,.48,.4],[1.36,.36,.25]
]
const wing:Row[]=[
  [1.16,.93,.35],[1.3,.962,.55],[1.318,.966,.9,.8],[1.331,.958,1,1],[1.336,.94,1,.5],[1.343,.872,.8],[1.349,.856,.55],[1.356,.845,.75],[1.364,.838,.9],
  [1.374,.83],[1.478,.64],[1.484,.627,1,.3],[1.486,.617,1,.5],[1.4855,.607,1,.3],[1.482,.597],[1.476,.59,.9],[1.455,.575,.7],[1.43,.565,.5],[1.395,.555,.35],[1.375,.5,.3],[1.36,.36,.25]
]
const SWEEP=.35
/** How far the face of a wing leans back. */
export const LEAN=1.07
/** The colours of a desk and of the lining around it, half its width, and how far its middle is to the right of the vehicle's. */
export interface Finish {desk:number;lining:number;width:number;aside?:number}

/** The desk with its three screens in the middle. Its wings come round towards the driver. */
export function bench(kit:CabKit,nose:Nose,screens:Panel,{desk,width,aside=0}:Finish){
  const cheek=screens.step+screens.w/2+.024
  const sweep=(x:number)=>Math.max(0,Math.abs(x)-cheek-.021)*SWEEP
  const wide=width-cheek-.141,half=[.2,cheek-.139,cheek-.089,cheek-.059,cheek-.034,cheek-.016,cheek-.0055,cheek-.0015,cheek,cheek+.0015,cheek+.003,cheek+.007,cheek+.041,
    cheek+.041+wide/3,cheek+.041+wide*2/3,width-.1,width-.05,width-.02,width],stations=[...half.map(x=>-x).reverse(),0,...half]
  kit.use(desk,GRAINED)
  kit.shell(()=>kit.sheet(stations.length,hooded.length,(i,j)=>{
    const x=stations[i],side=Math.abs(x),t=side<cheek-.003?0:side>cheek+.001?1:side<cheek-.0005?.04:side<cheek+.0005?.5:.97
    const [y0,z0,s0=1,p0=0]=hooded[j],[y1,z1,s1=1,p1=0]=wing[j]
    // The hood is rounded off at its ends, and the wings roll down to the wall.
    const end=Math.max(0,side-width+.1),turn=j>10&&j<20?Math.max(0,side-cheek+.119)/.12:0
    const drop=10.4*end*end+(side>width-.01?.08:0)+(1-t)*.016*turn**3
    return [aside+x,y0+(y1-y0)*t-drop,z0+(z1-z0)*t+sweep(x),(s0+(s1-s0)*t)*(side<cheek?.62:1),p0+(p1-p0)*t]
  }))
  // The panels below, down to the floor.
  const xs=[-width-.05,-.5,-.28,.28,.5,width+.05]
  kit.sheet(xs.length,3,(i,j)=>[aside+xs[i],[nose.floor,.9,1.2][j],.893+sweep(xs[i]),[.3,.45,.35][j]])
  footwell((a,b,c,d,colour)=>{
    kit.use(colour,SMOOTH)
    kit.sheet(2,2,(i,j)=>(j?[d,c]:[a,b])[i])
  },aside,nose.floor,.895,1.2-nose.floor,.48)
  sill(kit,nose,x=>sweep(Math.min(width,Math.abs(x-aside))))
  for(const x of [-screens.step,0,screens.step])kit.on([aside+x,screens.y,screens.z],-screens.lean,()=>kit.shell(()=>{
    bezel(kit,screens.w,screens.h)
    for(const s of [-1,1])kit.on([s*(screens.w/2+.0065),-screens.h/2-.0065,.0056],0,()=>screw(kit))
  }))
  /** A place on the face of a wing: `v` runs from its lower edge up to the upper one. */
  const place=(x:number,v:number):Point=>{
    const [y0,z0]=wing[9],[y1,z1]=wing[10]
    return [aside+x,y0+(y1-y0)*v,z0+(z1-z0)*v+sweep(x)]
  }
  const on=(x:number,v:number,draw:()=>void)=>kit.on(place(x,v),-LEAN,draw,-Math.sign(x)*Math.atan(SWEEP))
  /** The same place, for a cup to stand there. */
  const spot=(x:number,v:number):Spot=>({at:place(x,v),slope:Math.PI/2-LEAN,turn:-Math.sign(x)*Math.atan(SWEEP)})
  return {place,on,spot,cheek,aside,width}
}
/** A sheet of paper that somebody has left on the slope between the hood and the glass, on Ultra. Hardly any of it shows from the seat, but it lies pale
 * in the foot of the windscreen by day. Half its width and its length, its place beside the middle of the desk, and its turn. */
export const LEFT={half:.074,long:.2,x:.2,y:1.478,z:.58,turn:.14,slope:.522}
export function leftPaper(kit:CabKit,aside=0){
  const [left,bottom,right,top]=legend.sheet,{half,long,x,y,z,turn,slope}=LEFT,n=5,c=Math.cos(turn),s=Math.sin(turn)
  kit.use(0xa9a69b,CLOTH)
  // One corner has come up a little.
  kit.on([aside+x,y,z],-Math.PI/2-slope,()=>kit.sheet(n,n,(i,j)=>{
    const u=(i/(n-1)*2-1)*half,v=(j/(n-1)-.5)*long
    return [u*c-v*s,u*s+v*c,.005+.012*(i*j/(n-1)**2)**3]
  },false,(i,j)=>[left+(right-left)*i/(n-1),bottom+(top-bottom)*j/(n-1)]))
}
export type Bench=ReturnType<typeof bench>
/** A cabinet beside the desk, from the edge of the desk to the wall, with a rubber mat on its top. */
export function cabinet(kit:CabKit,from:number,to:number,floor:number,colour:number){
  const rows=[[floor,.62,.35],[1.27,.62,.7],[1.29,.617,1,.8],[1.302,.602,1,.6],[1.306,.56],[1.35,.38,.5]] as const
  kit.use(colour,GRAINED)
  kit.sheet(2,rows.length,(i,j)=>[i?to:from,...rows[j]])
  kit.use(BLACK,RUBBER)
  kit.on([(from+to)/2,1.332,.47],-Math.PI/2+.24,()=>kit.block(to-from-.12,.15,.004,.001,.02))
}
export function sill(kit:CabKit,{at,panes,foot}:Nose,sweep:(x:number)=>number){
  const n=28,rows=[0,.2,.72,.74,.78,.9,.92,.96,1]
  kit.use(BLACK,GRAINED)
  kit.sheet(n+1,rows.length,(i,j)=>{
    const [x,y,z]=at((i/n*2-1)*(panes[0]+.01),foot),back=Math.max(.38,z+.06)+sweep(x),v=rows[j]
    const slot=j===4||j===5
    return [x,(1-v)*1.352+v*y-(slot?.018:0),back+(z+.012-back)*v,slot?.1:.75-.35*v]
  })
}
/** How far a frame turns so that its ground faces from one place to the next. */
const facing=([x0,,z0]:Point,[x1,,z1]:Point)=>Math.atan2(x1-x0,z1-z0)
/** The covers of the pillars beside the windscreen, each with a handle for whoever gets up. `hang` draws in a frame on the right one: on a hook at a height, `u` of the way across, or at the lower end of the handle. */
export function pillars(kit:CabKit,{at,panes,foot,side,top}:Nose,ink=GREY){
  const [edge,window]=panes,low=side-.08,high=top+.05,fine=!initialLevel.compact
  // From the seal of the windscreen, around the padded cover, to the seal of the side window.
  const round=[[0,-.004],[0,.012],[.05,.022],[.16,.036],[.34,.047],[.56,.048],[.78,.038],[.92,.024],[1,.012],[1,-.004]]
  const across=(t0:number,t1:number,y:number,u:number,inward:number):Point=>{
    const a=at(t0,y),b=at(t1,y),dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)
    return [a[0]+dx*u-dz/l*inward,y,a[2]+dz*u+dx/l*inward]
  }
  const inside=(y:number,h:number,u=.5)=>across(edge-.043,window+.012,y,u,h)
  // The cover has two parts, with a dark gap between them.
  const rows=15,seam=low+(high-low)*.3,steps:(readonly [y:number,deep:number,shade:number])[]=Array.from({length:rows},(_,j)=>[low+(high-low)*j/(rows-1),0,1])
  if(fine)steps.push([seam-.004,0,.95],[seam-.0014,.005,.2],[seam+.0014,.005,.2],[seam+.004,0,1])
  steps.sort(([a],[b])=>a-b)
  const from=Math.min(1.93,top-.38),to=from+.25
  kit.both(()=>{
    kit.use(ink,GRAINED)
    kit.shell(()=>kit.sheet(round.length,steps.length,(i,j)=>{
      const [y,deep,shade]=steps[j],[u,h]=round[i],[x,,z]=inside(y,h-deep,u)
      return [x,y,z,shade*(y<foot+.1?.55:1)*(u===1&&h<0?.4:1),u>.3&&u<.6&&y<2?.35:0]
    }))
    if(fine){
      kit.shell(()=>{for(const y of [seam-.03,seam+.03,top-.06])kit.on(inside(y,.0465),0,()=>screw(kit),facing(inside(y,0),inside(y,1)))})
      kit.use(BLACK,RUBBER,.7)
      kit.tube([inside(from,.04),inside(from+.004,.068),inside(from+.02,.08),inside(to-.02,.08),inside(to-.004,.068),inside(to,.04)],.0088,10,3)
      for(const y of [from,to])kit.tube([inside(y,.043),inside(y,.056)],.0155,12)
    }
    kit.use(SEAL,RUBBER)
    kit.shell(()=>{for(const [t,lead] of [[edge-.05,-.012],[window+.014,.012]] as const)kit.sheet(6,rows,(i,j)=>{
      const y=low+(high-low)*j/(rows-1),a=i*Math.PI/5,[x,,z]=across(t-Math.abs(lead),t+Math.abs(lead),y,.5-.5*Math.cos(a),.013*Math.sin(a))
      return [x,y,z]
    })})
  })
  function hang(draw:()=>void,[y,u]:readonly [y:number,u:number]=[from+.022,.5]){
    const turn=facing(inside(y,0,u),inside(y,1,u))
    if(u===.5)kit.on(inside(y,.08),0,draw,turn)
    else kit.on(inside(y,.034,u),0,()=>hook(kit,draw),turn)
  }
  return {hang}
}
/** The lining below the side window and the door, up to the bulkhead. */
export function flanks(kit:CabKit,{at,panes,side,top,floor}:Nose,back:number,ink=GREY){
  const [edge,window,end]=panes,n=9
  const wall=(u:number,y:number,off:number):Point=>{
    const t=edge+.02+(end-edge-.02)*Math.min(1,u*1.25),[x,,z]=at(t,y)
    return [x-off,y,u>.8?z+(back-z)*(u-.8)*5:z]
  }
  kit.both(()=>{
    kit.use(ink,GRAINED)
    const rows=[[floor,.05,.4],[side-.05,.05,.8],[side-.02,.052,1],[side+.004,.046,1,.6],[side+.012,.03,1,.5],[side+.012,.006,.5]]
    kit.sheet(n,rows.length,(i,j)=>{
      const [y,off,shade,polish]=rows[j],[x,,z]=wall(i/(n-1),y,off)
      return [x,y,z,shade,polish]
    })
    // The frame of the door closes the side window at the back.
    kit.use(BLACK,SMOOTH)
    const post=at(end-.02,(side+top)/2)
    kit.sheet(4,2,(i,j)=>[post[0]-[.004,.05,.055,.06][i],j?top+.05:side,post[2]+[-.03,-.022,-.01,.3][i]])
    kit.use(SEAL,RUBBER)
    kit.tube([side,(side+top)/2,top+.03].map(y=>{
      const [x,,z]=at(window+(end-window)*.93,y)
      return [x-.012,y,z]
    }),.011,6)
    if(initialLevel.compact)return
    // The panels are screwed on.
    const middle=(floor+side-.05)/2
    on(.47,middle,()=>{
      kit.use(SEAL,RUBBER)
      kit.block(.0045,side-.05-floor,.0009,.0002)
    })
    for(const u of [.08,.43,.51,.77])for(const y of [side-.1,floor+.14])on(u,y,()=>screw(kit))
  })
  /** Draw on the wall to the right, or as in a mirror on the left: at a place on the panels, or on the frame of the door. */
  function on(u:number,y:number,draw:()=>void){
    const [x0,,z0]=wall(u-.03,y,.0505),[x1,,z1]=wall(u+.03,y,.0505)
    kit.on(wall(u,y,.0505),0,draw,Math.atan2(z0-z1,x1-x0))
  }
  const door=(y:number,draw:()=>void)=>{
    const [x,,z]=at(end-.02,(side+top)/2)
    kit.on([x-.06,y,z+.15],0,draw,-Math.PI/2)
  }
  return {on,door}
}
/** The edge of the roof, and a blind that is pulled down a hand's breadth. A phone ends its picture at the
 * glass, so it has no blind, and an edge only where the windscreen is so low that a phone held sideways sees over it. */
export function header(kit:CabKit,{at,panes,top}:Nose,back:number,ink=GREY,ceiling=top+.034){
  if(initialLevel.compact&&top-driverSeat.y>.55)return
  const n=16,edge=panes[0],lip=initialLevel.compact?0:.035
  const rows=[[top-lip,.012,.5],[top-lip+.005,.03,.9],[top+.012,.052,1],[top+.028,.09,.9],[Math.min(top+.05,ceiling-.012),.2,.8],[ceiling-.012,.27,.8],[ceiling,.285,.7],[ceiling,back,.6]]
  kit.use(ink,GRAINED)
  kit.sheet(n+1,rows.length,(i,j)=>{
    const [y,off,shade]=rows[j],[x,,z]=at((i/n*2-1)*(edge+.05),y)
    return [x,y,j===rows.length-1?off:z+off,shade]
  })
  kit.use(SEAL,RUBBER)
  kit.tube(Array.from({length:9},(_,i)=>{
    const [x,y,z]=at((i/8*2-1)*edge,top-lip+.003)
    return [x,y,z+.014]
  }),.011,6,2)
  if(initialLevel.compact)return
  // The ceiling has a joint, a lamp, and two nozzles that keep the glass free of mist.
  const front=at(0,ceiling)[2]+.285,along=(f:number)=>front+(back-front)*f
  const above=(x:number,z:number,draw:()=>void)=>kit.on([x,ceiling-.0004,z],Math.PI/2,draw)
  above(0,along(.24),()=>{
    kit.use(SEAL,RUBBER)
    kit.block(2,.0045,.0009,.0002)
  })
  for(const x of [-.78,-.28,.28,.78])for(const s of [-1,1])above(x,along(.24)+s*.03,()=>screw(kit))
  above(0,along(.42),()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(.36,.13,.02,[[0,0,.5],[0,.011],[.002,.014],[.008,.014],[.0095,.009]],true)
    kit.use(0xc9c5b6,LAMP,.12)
    kit.on([0,0,.0085],0,()=>kit.block(.342,.112,.0022,.001,.012))
    kit.use(BLACK,SMOOTH)
    for(let i=-4;i<=4;i++)kit.on([i*.036,0,.0105],0,()=>kit.block(.0022,.112,.0028,.0006))
  })
  kit.both(()=>above(.56,along(.09),()=>{
    kit.use(BLACK,SMOOTH,.3)
    kit.turned([[.05,0,.5],[.05,.005],[.046,.009],[.037,.009],[.034,.002,.3]],24)
    kit.turned([[.034,.002,.25],[.0003,.002,.2]],24)
    for(let i=-2;i<=2;i++)kit.on([0,i*.0125,.004],.6,()=>kit.block(2*Math.sqrt(.034**2-(i*.0125)**2)-.003,.0105,.0016,.0005))
  }))
  // Below a low window frame the blind stays up.
  const w=.9,z=at(edge*.86,top-.13)[2]+.03,low=top-(top-driverSeat.y<.68?.075:.208)
  kit.use(BLACK,SMOOTH)
  kit.tube([[-w-.03,top-.045,z],[w+.03,top-.045,z]],.021,14)
  kit.on([0,top-.045,z],0,()=>kit.loose('blind',()=>{
    const long=top-.045-low
    kit.use(0x34383b,CLOTH,1)
    kit.sheet(2,4,(i,j)=>[(i*2-1)*w,long*(j/3-1),.016-.05*(1-j/3),.7+.3*j/3])
    kit.use(BLACK,SMOOTH,.6)
    kit.tube([[-w,-long,-.034],[w,-long,-.034]],.0075,8)
    kit.on([0,-long-.012,-.03],0,()=>kit.slab(.07,.02,.005,[[0,-.003],[0,.003],[.002,.005]]))
  }))
  kit.both(()=>kit.on([w+.032,top-.045,z],0,()=>kit.block(.012,.055,.03,.002)))
  kit.on([w+.018,top-.05,z+.022],0,()=>cord(kit,Math.min(.36,top-1.93)))
}
/** The screen of the side cameras hangs beside the right pillar. It is off while the tram drives. One that is `ready` glows faintly over a row of lamps. */
export function monitor(kit:CabKit,x:number,y:number,z:number,eye:number,ready=false){
  kit.fit('monitor')
  kit.use(BLACK,SMOOTH)
  kit.tube([[x+.05,y-.02,z-.08],[x+.03,y-.02,z-.05],[x,y,z-.02]],.011,10)
  kit.on([x,y,z],-.05,()=>{
    kit.slab(.122,.196,.012,[[.006,-.02,.4],[0,-.012,.8],[0,.004],[.0014,.0062],[.006,.0066],[.0085,.0048]],true)
    if(ready)kit.use(0x4f6a74,LAMP,.3)
    else kit.use(0x0a0c0e,GLASS)
    kit.sheet(2,2,(i,j)=>[(i-.5)*.106,(j-.5)*.18,.0049])
    if(ready)for(let i=0;i<4;i++){
      kit.use(0x35b562,LAMP,i===3?.25:.9)
      kit.on([-.036+i*.024,-.079,.0049],0,()=>kit.block(.015,.008,.0014,.0004))
    }
  },-Math.atan2(x,eye-z))
}
export function seat(kit:CabKit,floor:number){
  kit.use(BLACK,RUBBER)
  kit.on([0,floor,1.5],-Math.PI/2,()=>kit.turned([[.19,0,.4],[.19,.03],[.11,.06,.6],[.1,.34,.6]],16))
  kit.use(0x23262a,CLOTH)
  kit.on([0,.93,1.5],-Math.PI/2,()=>kit.slab(.5,.35,.07,[[.03,-.07,.4],[0,-.045,.7],[0,.02],[.012,.052],[.045,.066]]))
  kit.on([0,1.41,1.68],0,()=>kit.slab(.5,.84,.1,[[.02,-.005,.5],[0,.004,.8],[.004,.03],[.03,.046],[.07,.05]]),Math.PI)
  kit.on([0,1.41,1.68],0,()=>kit.slab(.5,.84,.1,[[0,-.03,.5],[0,.004,.8],[.012,.034],[.04,.046],[.09,.04]]))
  for(const turn of [0,Math.PI])kit.on([0,1.915,1.685],0,()=>kit.slab(.27,.17,.05,[[0,0],[.006,.02],[.028,.032]]),turn)
}
/** A wall of painted steel, by its colour and the heights of the window frames in it. */
export interface Wall {paint:number;sill:number;lintel:number;/** Narrow rubber with a filler strip in its groove, and paint that has worn off only along it. */narrow?:boolean}
export type Skin=(u:number,y:number,inward:number)=>Point
/** Painted steel around a window, with its rubber lip. `reach` is how far the panel goes beyond the pane, on every side. */
export function surround(kit:CabKit,{paint,sill,lintel,narrow}:Wall,skin:Skin,from:number,to:number,[left,right,below,above]:readonly number[]){
  const arc=6,n=arc*4,mid=(from+to)/2,w=(to-from)/2,h=(lintel-sill)/2-.036,y=(lintel+sill)/2
  const edge=(i:number,inset:number,inward:number,panel:number):Point=>{
    const q=Math.floor(i/arc)%4,a=(q+(i%arc)/(arc-1))*Math.PI/2,r=Math.max(.01,Math.min(.09,w*.5)-inset)
    const sx=q===0||q===3?1:-1,sy=q<2?1:-1
    const px=sx*(w-inset-r)+r*Math.cos(a),py=sy*(h-inset-r)+r*Math.sin(a)
    // The outer edge of the panel is a plain rectangle.
    const k=Math.max(Math.abs(px)/w,Math.abs(py)/h),ox=px/k*(1+(sx>0?right:left)/w),oy=py/k*(1+(sy>0?above:below)/h)
    return skin(mid+px+(ox-px)*panel,y+py+(oy-py)*panel,inward)
  }
  // Facing the driver the ring runs the other way round than its panel does.
  const ring=(rows:readonly (readonly [inset:number,inward:number,panel:number,shade:number,worn?:number])[])=>kit.sheet(n,rows.length,(i,j)=>{
    const [inset,inward,panel,shade,worn]=rows[j]
    // Hands reach the lower half of the frame, and hardly ever its top.
    return [...edge(i,inset,inward,panel),shade,worn&&worn*(i<arc*2?.35:1)] as const
  },true)
  kit.use(paint,ENAMEL)
  // Sleeves and gloves have rubbed the paint off along the rubber.
  ring(narrow?[[0,.05,1,.75],[0,.052,.25,1],[0,.052,.09,1,.04],[0,.052,.03,1,.3],[0,.046,.008,.8,.5]]:[[0,.05,1,.75,.12],[0,.052,.25,1,.06],[0,.052,.09,1,.3],[0,.046,.008,.8,.62]])
  if(!initialLevel.compact)for(let q=0;q<4;q++){
    const i=q*arc+arc/2,at=edge(i,0,.052,.42)
    kit.on(at,0,()=>screw(kit),facing(at,edge(i,0,.06,.42)))
  }
  kit.use(SEAL,RUBBER)
  if(narrow)ring([[-.002,.05,0,.5],[.001,.0565,0,1],[.0095,.058,0,1],[.0105,.0555,0,.35],[.0135,.0555,0,.35],[.0145,.058,0,1],[.023,.0565,0,1],[.027,.05,0,.7],[.03,.006,0,.4]])
  else ring([[-.012,.05,0,.6],[-.004,.058,0,1],[.012,.056,0,1],[.026,.034,0,.9],[.03,.006,0,.4]])
}
