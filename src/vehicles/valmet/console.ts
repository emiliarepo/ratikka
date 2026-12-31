import {cabKit,CLOTH,ENAMEL,GRAINED,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from '../desk/kit.js'
import {surround,type Skin} from '../desk/console.js'
import {coffee,mug} from '../desk/cup.js'
import {BLACK,METAL,SEAL,knob,mushroom,rim,round,runningSheet,screw} from '../desk/fittings.js'
import {paddles,speaker} from '../desk/switches.js'
import {cabMesh} from '../desk/trim.js'

// Everything is measured from the tip of the tram, 4.93 m before the middle of its first body.
export const tip=-4.93
/** The board of the instruments: its middle, half its width, its lower and upper edge, and how it leans. */
export const fascia={x:-.049,half:.295,y:1.733,z:.48,h:.198,lean:.36}
/** The bank of keys to the right. */
export const bank={x:.554,y:1.7,z:.352,lean:.78,w:.45,h:.19}
const PAINT=0x5f665c,WRINKLE=0x1b1d1c
export const SILL=1.762,LINTEL=2.798,WIDTH=.795
export const front:Skin=(u,y,inward)=>[u,y,.069+.075*(y-1.72)+inward]
export const slope=Math.hypot(1.15-WIDTH,.68)
const across=(1.15-WIDTH)/slope,along=.68/slope
const wall={paint:PAINT,sill:SILL,lintel:LINTEL}
/** The right corner, from the front to the door. */
export const corner:Skin=(u,y,inward)=>[WIDTH+across*u-along*inward,y,.069+.075*(y-1.72)*(1-u/slope)+along*u+across*inward]

/** The narrow table along the windscreen, and the thick rubber edge that hands lean on. */
export function table(kit:CabKit){
  const rows=[[1.2,.655,.4],[1.592,.668,.7],[1.606,.676,1,.9],[1.622,.675,1,1],[1.632,.664,1,.9],[1.634,.64,1,.2],[1.638,.44,.8],[1.65,.2,.5],[1.72,.13,.35],[SILL-.02,.12,.4]] as const
  const half=[0,.3,.6,.76,.79,.86,.98,1.08],xs=[...half.slice(1).map(x=>-x).reverse(),...half]
  kit.use(WRINKLE,GRAINED)
  kit.sheet(xs.length,rows.length,(i,j)=>{
    const x=xs[i],[y,z,shade,polish=0]=rows[j],wall=corner(Math.max(0,(Math.abs(x)-WIDTH)/across),1.7,.05)[2]
    return [x,y,Math.max(z,Math.abs(x)>WIDTH?wall:0),shade,polish]
  })
  for(let i=0;i<4;i++)kit.on([-.54,1.6525-i*.0012,.19+i*.021],-Math.PI/2,()=>{
    kit.use(SEAL,RUBBER)
    kit.block(.32,.009,.0012,.0004)
  })
}
/** Before the board there is room for the running sheet, and for the switches that nobody needs while driving. */
function ledge(kit:CabKit){
  const on=(x:number,z:number,draw:()=>void)=>kit.on([x,1.6345+(.64-z)*.02,z],-Math.PI/2+.02,draw)
  on(-.13,.587,()=>{
    kit.use(SEAL,RUBBER)
    kit.block(.34,.084,.0022,.0006,.004)
    kit.on([.04,0,.0022],0,()=>runningSheet(kit))
  })
  on(.155,.587,()=>paddles(kit,[.3,-.3,.3,-.3]))
  for(const [i,turn] of [-.7,.5].entries())on(.255+i*.055,.587,()=>knob(kit,turn,.018))
}
/** Below the edge of the table the heater blows on the knees, beside the loudspeaker of the radio. */
export function heater(kit:CabKit){
  const on=(x:number,draw:()=>void)=>kit.on([x,1.5,.6654],.033,draw)
  on(-.08,()=>{
    kit.use(BLACK,ENAMEL)
    kit.block(.37,.13,.004,.0012,.008)
    kit.use(0x6d756a,ENAMEL,.3)
    for(let i=0;i<5;i++)kit.on([0,-.048+i*.024,.004],.5,()=>kit.block(.345,.0135,.004,.0012))
    for(const s of [-1,1])kit.on([s*.179,.054,.004],0,()=>screw(kit))
  })
  on(.225,()=>speaker(kit,.12))
}
/** The wall below the corner window, from the table down to the floor. */
export function lining(kit:CabKit,side:number){
  kit.use(PAINT,ENAMEL)
  const xs=side>0?[-.04,.2,.45,slope+.03]:[slope+.03,.45,.2,-.04]
  kit.sheet(xs.length,3,(i,j)=>{
    const [x,y,z]=corner(xs[i],[.91,1.3,1.66][j],.045)
    return [side*x,y,z,[.3,.55,.8][j]]
  })
}
function board(kit:CabKit){
  const {x,half,y,z,h,lean}=fascia
  kit.use(WRINKLE,GRAINED)
  kit.on([x,y,z],-lean,()=>{
    // A deep case of cast metal with a lip that keeps the sun off the dials.
    kit.slab(half*2+.034,h+.036,.02,[[.004,-.24,.3],[.002,-.08,.6],[0,-.03],[0,.012],[.002,.017],[.006,.018],[.011,.013,.8],[.0135,.001,.35],[.019,.0004,.3]],true)
    for(const u of [-1,1])kit.on([u*(half+.008),-h/2-.0065,.0165],0,()=>screw(kit))
  })
  kit.use(WRINKLE,GRAINED)
  const top=y+Math.cos(lean)*(h/2+.018),back=z-Math.sin(lean)*(h/2+.018)
  kit.sheet(9,6,(i,j)=>{
    const u=i/4-1,a=j/5*1.5,end=Math.abs(u)>.99?.012:0
    return [x+u*(half+.022),top+.014*Math.sin(a*2.1)-end+.004,back+.05-.115*j/5,j===0?.5:1,j===1?.4:0]
  })
}
/** A place on the board of the instruments, in the pixels of its drawing and in metres above it. */
export function onBoard(px:number,py:number,up:number):Point{
  const v=(160-py)*fascia.h/320,s=Math.sin(fascia.lean),c=Math.cos(fascia.lean)
  return [fascia.x+(px/1024-.5)*2*fascia.half,fascia.y+v*c+up*s,fascia.z-v*s+up*c]
}
export const dials=[[445,158,155],[141,134,132]] as const
/** The six signal lamps, by their corners in the drawing. */
export const lamps=Array.from({length:6},(_,i)=>[619+(i%3)*132,150+Math.floor(i/3)*80] as const)
function keys(kit:CabKit){
  const {x,y,z,lean,w,h}=bank
  const normal:Point=[0,Math.sin(lean),Math.cos(lean)],press:Point=[0,-.0055*normal[1],-.0055*normal[2]]
  kit.on([x,y,z],-lean,()=>{
    kit.use(0x3c443e,ENAMEL)
    kit.slab(w,h,.012,[[0,-.11,.3],[0,-.004],[.0014,-.0006],[.004,0]])
    for(const u of [-1,1])for(const v of [-1,1])kit.on([u*(w/2-.012),v*(h/2-.012),0],0,()=>screw(kit))
  })
  const at=(i:number,draw:()=>void)=>kit.on([x-.172+i*.086,y-.018*Math.cos(lean),z+.018*Math.sin(lean)],-lean,draw)
  kit.control('doors',{travel:press},()=>at(0,()=>round(kit,0x4d8f63,.024)))
  kit.control('bell',{travel:press},()=>at(1,()=>round(kit,0xc9b56a,.024)))
  const pivot=(i:number):Point=>[x-.172+i*.086,y-.018*Math.cos(lean),z+.018*Math.sin(lean)]
  kit.control('reverse',{pivot:pivot(2),axis:normal,swing:-1},()=>at(2,()=>knob(kit,0,.023)))
  kit.control('wiper',{pivot:pivot(3),axis:normal,swing:1},()=>at(3,()=>knob(kit,0,.023)))
  kit.control('emergency',{travel:press},()=>at(4,()=>mushroom(kit)))
}
const LEVER:Point=[-.457,1.634,.62]
/** A Bakelite grip across a steel stem, in the slot of its quadrant. */
export function lever(kit:CabKit){
  const [x,y,z]=LEVER,n=22
  kit.on([x,y,z],-Math.PI/2,()=>{
    kit.use(METAL,STEEL,.8)
    kit.block(.126,.226,.0055,.0012,.006)
    kit.use(SEAL,RUBBER)
    for(let i=-4;i<=4;i++)kit.on([-.052,-i*.023,.0055],0,()=>kit.block(i%2?.008:.016,.0024,.0004,.0001))
    kit.turned([[.052,.005,.5],[.052,.01],[.048,.0125,.5],[.045,.019],[.0405,.021,.5],[.0375,.028],[.032,.03,.5],[.029,.037],[.022,.039,.5],[.019,.045]])
  })
  kit.control('lever',{pivot:LEVER,swing:-.49,grip:[LEVER[0],LEVER[1]+.168,LEVER[2]],girth:.0275},()=>{
    kit.use(METAL,STEEL,.9)
    kit.on([x,y,z],-Math.PI/2,()=>kit.turned([[.0125,.03,.6],[.0125,.15]]))
    kit.on([x,y+.168,z],0,()=>{
      const long=[-.0905,-.09,-.0865,-.08,-.074,-.068,-.045,0,.045,.068,.074,.08,.0865,.09,.0905],wide=[.0004,.014,.0205,.0225,.0215,.0232,.0262,.0275,.0262,.0232,.0215,.0225,.0205,.014,.0004]
      kit.use(0x2a1a14,SMOOTH,.9)
      kit.sheet(n,long.length,(i,j)=>{
        const a=i*2*Math.PI/n
        return [long[j],wide[j]*Math.cos(a),wide[j]*Math.sin(a)]
      },true)
      kit.use(METAL,STEEL,.6)
      kit.on([0,-.024,0],-Math.PI/2,()=>kit.turned([[.017,-.008],[.017,.002],[.015,.005]]))
    })
  })
}
/** The seat, and a flask beside the boot. */
export function belongings(kit:CabKit){
  const FLOOR=.91
  kit.use(0x22303a,CLOTH)
  kit.on([0,1.33,1.27],-Math.PI/2,()=>kit.slab(.47,.46,.07,[[.03,-.07,.4],[0,-.045,.7],[0,.02],[.012,.05],[.045,.062]]))
  for(const turn of [0,Math.PI])kit.on([0,1.7,1.505],0,()=>kit.slab(.47,.62,.09,[[0,0,.6],[0,.012,.8],[.008,.034],[.05,.046]]),turn)
  kit.use(0x3a3f40,STEEL)
  kit.on([0,FLOOR,1.27],-Math.PI/2,()=>kit.turned([[.17,0,.4],[.17,.02],[.045,.04,.6],[.045,.36,.6]],16))
  kit.on([.365,FLOOR,.729],-Math.PI/2,()=>{
    kit.use(0x7c3320,ENAMEL,.4)
    kit.turned([[.049,0,.4],[.051,.004],[.051,.236],[.046,.25]])
    kit.use(METAL,STEEL,.5)
    kit.turned([[.046,.249],[.046,.262],[.042,.266],[.04,.33],[.037,.336],[.0004,.337]])
  })
}
/** The case of the destination sign, and before it a visor of dark board that hides the lip of the roof. */
export function roofEdge(kit:CabKit){
  kit.use(PAINT,ENAMEL)
  kit.sheet(2,6,(i,j)=>[(i*2-1)*.85,[2.763,2.763,2.768,2.78,3,3.02][j],[.15,.315,.327,.332,.332,.2][j],[.3,.7,.8,.9,.9,.6][j]])
  kit.use(BLACK,CLOTH)
  kit.sheet(2,3,(i,j)=>[(i*2-1)*.74,[2.6,2.605,2.765][j],[.255,.25,.21][j],[.6,.9,1][j]])
  kit.use(BLACK,SMOOTH)
  kit.tube([[-.74,2.6,.255],[.74,2.6,.255]],.006,8)
}
export function valmetCab(){
  const kit=cabKit()
  surround(kit,wall,front,-WIDTH+.039,WIDTH-.039,[.04,.04,.166,.2])
  kit.both(()=>surround(kit,wall,corner,.074,.694,[.07,.075,.166,.2]))
  table(kit)
  ledge(kit)
  heater(kit)
  board(kit)
  keys(kit)
  lever(kit)
  belongings(kit)
  coffee(kit,mug,{at:[-.49,1.654,.225],turn:-.6},{at:[.04,1.6355,.587],slope:.02},.6)
  kit.on([.3,1.636,.68],-Math.PI/2,()=>kit.rest('desk',.1))
  roofEdge(kit)
  for(const [x,y,r] of dials)kit.on(onBoard(x,y,.0015),-fascia.lean,()=>rim(kit,r*2*fascia.half/1024))
  // Each lamp has a black socket. Its cap carries a piece of the drawing.
  kit.use(SEAL,SMOOTH)
  for(const [x,y] of lamps)kit.on(onBoard(x+64,y+36.5,0),-fascia.lean,()=>
    kit.slab(.0735,.0445,.005,[[0,0,.5],[0,.0066],[.0008,.0078],[.0034,.008],[.004,.0066]],true))
  for(const side of [1,-1])lining(kit,side)
  const cab=cabMesh(kit,{rake:.075,bow:0,width:.756,foot:SILL+.036,top:LINTEL-.036,side:SILL+.036,hood:[fascia.half+.02,1.8,.44],
    blade:{x:-.087,y:1.68,radius:0,from:.314,to:1.064,most:.85}},[0,2.16,1.256])
  cab.position.z=tip
  return cab
}
