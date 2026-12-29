import {initialLevel} from '../../render/levels.js'
import {cabKit,CLOTH,GLASS,GRAINED,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from '../desk/kit.js'
import {BLACK,GREY,METAL,SEAL,bezel,cup,handset,ignition,key,knob,lever,mushroom,round,screw,slip} from '../desk/fittings.js'
import {footwell,panels} from '../desk/footwell.js'
import {legend} from '../desk/legends.js'
import {cabMesh,type Opening} from '../desk/trim.js'
import type {Batch} from './geometry.js'

/** The inside of the front of a tram, in metres from its tip. */
export interface Nose {
  /** A point of the outer skin: from the middle at 0 around the corner to the side. */
  at:(t:number,y:number,out?:number)=>Point
  /** Where the windscreen ends, and where the side window begins and ends. */
  panes:readonly [number,number,number]
  /** Heights of the lower edge of the windscreen and of the side window, of the upper edge, and of the floor. */
  foot:number;side:number;top:number;floor:number
}
/** The panel that holds the three screens, from its middle: size of a screen, distance between them, lean backwards. */
export const panel={y:1.47,z:.79,lean:.473,w:.27,h:.13,step:.3}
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
const CHEEK=.459,SWEEP=.35,LEAN=1.07
/** The wings come round towards the driver. */
const sweep=(x:number)=>Math.max(0,Math.abs(x)-.48)*SWEEP

function board(kit:CabKit){
  const half=[.2,.32,.37,.4,.425,.443,.4535,.4575,.459,.4605,.462,.466,.5,.62,.74,.86,.95,1,1.03,1.05],stations=[...half.map(x=>-x).reverse(),0,...half]
  kit.use(GREY,GRAINED)
  kit.sheet(stations.length,hooded.length,(i,j)=>{
    const x=stations[i],side=Math.abs(x),t=side<CHEEK-.003?0:side>CHEEK+.001?1:side<CHEEK-.0005?.04:side<CHEEK+.0005?.5:.97
    const [y0,z0,s0=1,p0=0]=hooded[j],[y1,z1,s1=1,p1=0]=wing[j]
    // The hood is rounded off at its ends, and the wings roll down to the wall.
    const end=Math.max(0,side-.95),turn=j>10&&j<20?Math.max(0,side-.34)/.12:0
    const drop=10.4*end*end+(side>1.04?.08:0)+(1-t)*.016*turn**3
    return [x,y0+(y1-y0)*t-drop,z0+(z1-z0)*t+sweep(x),(s0+(s1-s0)*t)*(side<CHEEK?.62:1),p0+(p1-p0)*t]
  })
}
/** The panels below the board, down to the floor. */
function skirt(kit:CabKit,floor:number){
  kit.use(GREY,GRAINED)
  const xs=[-1.1,-.5,-.28,.28,.5,1.1]
  kit.sheet(xs.length,3,(i,j)=>[xs[i],[floor,.9,1.2][j],.893+sweep(xs[i]),[.3,.45,.35][j]])
}
/** Draw on the face of a wing: `v` runs from its lower edge up to the upper one. */
function onWing(kit:CabKit,x:number,v:number,draw:()=>void){
  const [y0,z0]=wing[9],[y1,z1]=wing[10]
  kit.on([x,y0+(y1-y0)*v,z0+(z1-z0)*v+sweep(x)],-LEAN,draw,-Math.sign(x)*Math.atan(SWEEP))
}
function sill(kit:CabKit,{at,panes,foot}:Nose){
  const n=28,rows=[0,.2,.72,.74,.78,.9,.92,.96,1]
  kit.use(BLACK,GRAINED)
  kit.sheet(n+1,rows.length,(i,j)=>{
    const [x,y,z]=at((i/n*2-1)*(panes[0]+.01),foot),back=Math.max(.38,z+.06)+sweep(x),v=rows[j]
    const slot=j===4||j===5
    return [x,(1-v)*1.352+v*y-(slot?.018:0),back+(z+.012-back)*v,slot?.1:.75-.35*v]
  })
}
function pillars(kit:CabKit,{at,panes,foot,side,top}:Nose){
  const [edge,window]=panes,low=side-.08,high=top+.05,rows=15
  // From the seal of the windscreen, around the padded cover, to the seal of the side window.
  const round=[[0,-.004],[0,.012],[.05,.022],[.16,.036],[.34,.047],[.56,.048],[.78,.038],[.92,.024],[1,.012],[1,-.004]]
  const across=(t0:number,t1:number,y:number,u:number,inward:number):Point=>{
    const a=at(t0,y),b=at(t1,y),dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)
    return [a[0]+dx*u-dz/l*inward,y,a[2]+dz*u+dx/l*inward]
  }
  kit.both(()=>{
    kit.use(GREY,GRAINED)
    kit.sheet(round.length,rows,(i,j)=>{
      const y=low+(high-low)*j/(rows-1),[u,h]=round[i]
      const [x,,z]=across(edge-.043,window+.012,y,u,h)
      return [x,y,z,(y<foot+.1?.55:1)*(u===1&&h<0?.4:1),u>.3&&u<.6&&y<2?.35:0]
    })
    kit.use(SEAL,RUBBER)
    for(const [t,lead] of [[edge-.05,-.012],[window+.014,.012]] as const)kit.sheet(6,rows,(i,j)=>{
      const y=low+(high-low)*j/(rows-1),a=i*Math.PI/5,[x,,z]=across(t-Math.abs(lead),t+Math.abs(lead),y,.5-.5*Math.cos(a),.013*Math.sin(a))
      return [x,y,z]
    })
  })
}
/** The lining below the side window and the door, up to the bulkhead. */
function flanks(kit:CabKit,{at,panes,side,top,floor}:Nose,back:number){
  const [edge,window,end]=panes,n=9
  const wall=(u:number,y:number,off:number):Point=>{
    const t=edge+.02+(end-edge-.02)*Math.min(1,u*1.25),[x,,z]=at(t,y)
    return [x-off,y,u>.8?z+(back-z)*(u-.8)*5:z]
  }
  kit.both(()=>{
    kit.use(GREY,GRAINED)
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
  })
}
/** The edge of the roof, and a blind that is pulled down a hand's breadth. */
function header(kit:CabKit,{at,panes,top}:Nose,back:number){
  const n=16,edge=panes[0]
  const rows=[[top-.035,.012,.5],[top-.03,.03,.9],[top+.012,.052,1],[top+.028,.09,.9],[top+.034,back,.6]]
  kit.use(GREY,GRAINED)
  kit.sheet(n+1,rows.length,(i,j)=>{
    const [y,off,shade]=rows[j],[x,,z]=at((i/n*2-1)*(edge+.05),y)
    return [x,y,j===rows.length-1?off:z+off,shade]
  })
  kit.use(SEAL,RUBBER)
  kit.tube(Array.from({length:9},(_,i)=>{
    const [x,y,z]=at((i/8*2-1)*edge,top-.032)
    return [x,y,z+.014]
  }),.011,6,2)
  // On a phone held upright the eye is higher, and the blind would hide the street.
  const w=.9,z=at(edge*.86,top-.13)[2]+.03,low=top-(initialLevel.compact?.075:.208)
  kit.use(BLACK,SMOOTH)
  kit.tube([[-w-.03,top-.045,z],[w+.03,top-.045,z]],.021,14)
  kit.use(0x1d1f21,CLOTH)
  kit.sheet(2,4,(i,j)=>[(i*2-1)*w,low+(top-.045-low)*j/3,z+.016-.05*(1-j/3),.7+.3*j/3])
  kit.use(BLACK,SMOOTH,.6)
  kit.tube([[-w,low,z-.034],[w,low,z-.034]],.0075,8)
  kit.on([0,low-.012,z-.03],0,()=>kit.slab(.07,.02,.005,[[0,-.003],[0,.003],[.002,.005]]))
}
/** The screen of the side cameras hangs beside the right pillar. It is off while the tram drives. */
function monitor(kit:CabKit,x:number,y:number,z:number,eye:number){
  kit.use(BLACK,SMOOTH)
  kit.tube([[x+.05,y-.02,z-.08],[x+.03,y-.02,z-.05],[x,y,z-.02]],.011,10)
  kit.on([x,y,z],-.05,()=>{
    kit.slab(.122,.196,.012,[[.006,-.02,.4],[0,-.012,.8],[0,.004],[.0014,.0062],[.006,.0066],[.0085,.0048]],true)
    kit.use(0x0a0c0e,GLASS)
    kit.sheet(2,2,(i,j)=>[(i-.5)*.106,(j-.5)*.18,.0049])
  },-Math.atan2(x,eye-z))
}
function seat(kit:CabKit,floor:number){
  kit.use(BLACK,RUBBER)
  kit.on([0,floor,1.42],-Math.PI/2,()=>kit.turned([[.19,0,.4],[.19,.03],[.11,.06,.6],[.1,.34,.6]],16))
  kit.use(0x23262a,CLOTH)
  kit.on([0,.93,1.42],-Math.PI/2,()=>kit.slab(.5,.35,.07,[[.03,-.07,.4],[0,-.045,.7],[0,.02],[.012,.052],[.045,.066]]))
  kit.on([0,1.41,1.587],0,()=>kit.slab(.5,.84,.1,[[.02,-.005,.5],[0,.004,.8],[.004,.03],[.03,.046],[.07,.05]]),Math.PI)
  kit.on([0,1.41,1.587],0,()=>kit.slab(.5,.84,.1,[[0,-.03,.5],[0,.004,.8],[.012,.034],[.04,.046],[.09,.04]]))
  for(const turn of [0,Math.PI])kit.on([0,1.915,1.592],0,()=>kit.slab(.27,.17,.05,[[0,-.002],[.006,.02],[.028,.032]]),turn)
}
/** The heater, the kick plate and the footboard, in the shared body of the tram. */
export function knees(strip:Batch['strip'],{floor}:Nose,tip:number){
  footwell(panels(strip,'paint'),0,floor,tip+.895,1.2-floor,.48)
}
/** Where the driver's eye is, from the tip of the tram. */
export const driverSeat={y:1.9,z:1.53,pitch:-.05}
export function articCab(nose:Nose,opening:Omit<Opening,'foot'|'top'|'side'|'hood'>,back:number){
  const kit=cabKit(),eye=driverSeat.z
  board(kit)
  skirt(kit,nose.floor)
  sill(kit,nose)
  pillars(kit,nose)
  flanks(kit,nose,back)
  header(kit,nose,back)
  monitor(kit,nose.at(nose.panes[0],1.72)[0]-.085,1.72,nose.at(nose.panes[0],1.72)[2]+.1,eye)
  seat(kit,nose.floor)
  for(const x of [-panel.step,0,panel.step])kit.on([x,panel.y,panel.z],-panel.lean,()=>{
    bezel(kit,panel.w,panel.h)
    for(const s of [-1,1])kit.on([s*(panel.w/2+.0065),-panel.h/2-.0065,.0056],0,()=>screw(kit))
  })
  const press:Point=[0,-.0022*Math.sin(LEAN),-.0022*Math.cos(LEAN)]
  const push=(action:'doors'|'bell'|'reverse',x:number,v:number,draw:()=>void)=>kit.control(action,{travel:press},()=>onWing(kit,x,v,draw))
  const white=0xb9bdb6,green=0x2f9a5e,amber=0xc98a22
  const plate=(x:number,w:number)=>onWing(kit,x,.48,()=>{
    kit.use(BLACK,SMOOTH)
    kit.slab(w,.118,.007,[[0,-.002,.4],[0,.0008],[.0009,.0016]])
  })
  plate(.578,.196)
  plate(-.505,.043)
  push('doors',.505,.7,()=>key(kit,green,legend.open,.027))
  push('doors',.543,.7,()=>key(kit,white,legend.shut,.027))
  push('bell',.505,.26,()=>key(kit,0x26292b,legend.bell,.027))
  for(const [x,v,colour,sign] of [[.543,.26,0x26292b,legend.warn],[.581,.7,0x26292b,legend.speak],[.581,.26,0x26292b,legend.light],[.619,.7,0x26292b,legend.heat],[.619,.26,0x26292b,legend.sand]] as const)
    onWing(kit,x,v,()=>key(kit,colour,sign,.027))
  onWing(kit,.668,.68,()=>knob(kit,-.6))
  onWing(kit,.668,.22,()=>ignition(kit))
  kit.control('emergency',{travel:[0,-.004*Math.sin(LEAN),-.004*Math.cos(LEAN)]},()=>onWing(kit,.735,.5,()=>mushroom(kit)))
  onWing(kit,.79,.24,()=>round(kit,amber,.0105))
  onWing(kit,.79,.55,()=>slip(kit,.062,.037,legend.slip))
  onWing(kit,.88,.5,()=>handset(kit,[.045,-.05,-.02]))
  push('reverse',-.505,.7,()=>key(kit,0x26292b,legend.turn,.027))
  push('bell',-.505,.26,()=>key(kit,0x26292b,legend.bell,.027))
  onWing(kit,-.7,.72,()=>knob(kit,.4))
  onWing(kit,-.7,.24,()=>round(kit,green,.0105))
  onWing(kit,-.75,.72,()=>knob(kit,-.9))
  // The scale beside the slot of the lever.
  onWing(kit,-.553,.5,()=>{
    kit.use(BLACK,GRAINED)
    kit.print(0,0,.032,.1,.0006,legend.scale)
  })
  const x=-.612,[y0,z0]=wing[9],[y1,z1]=wing[10],v=.42
  const foot:Point=[x,y0+(y1-y0)*v,z0+(z1-z0)*v+sweep(x)]
  kit.control('lever',{pivot:[x,foot[1]-.05,foot[2]-.02],swing:-.35},()=>kit.on(foot,-LEAN*.94,()=>lever(kit,.125),.1))
  kit.on([-.88,1.36,.6],0,()=>cup(kit),.7)
  // The shift card lies on the ledge below the screens.
  kit.on([-.24,1.3425,.907],-Math.PI/2+.1,()=>{
    kit.use(0xe9e5d6,CLOTH)
    kit.print(0,0,.09,.066,.001,legend.card)
    kit.use(METAL,STEEL)
    kit.on([0,.03,.0015],0,()=>kit.block(.026,.007,.0022,.0007))
  })
  return cabMesh(kit,{...opening,foot:nose.foot,top:nose.top,side:nose.side,hood:[.46,1.57,.77]})
}
