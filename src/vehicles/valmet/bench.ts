import {cabKit,CLOTH,ENAMEL,GLASS,GRAINED,LAMP,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from '../desk/kit.js'
import {surround,type Skin} from '../desk/console.js'
import {coffee,mug} from '../desk/cup.js'
import {BLACK,METAL,SEAL,handset,knob,mushroom,runningSheet,screw,slip,toggle} from '../desk/fittings.js'
import {label,legend,nameOf,scaleOf,type Name,type Word} from '../desk/legends.js'
import {gooseneck,lock} from '../desk/switches.js'
import {mirrors,type Looking} from '../desk/behind.js'
import type {Opening} from '../desk/light.js'
import {cabMesh} from '../desk/trim.js'
import {REACH,TURN} from './ends.js'
import {LINTEL,SILL,WIDTH,belongings,corner,front,heater,lever,lining,roofEdge,slope,table,tip} from './console.js'

// The desk of a car from 1983, after the photograph that its maker took for the manual: one folded sheet of steel in black crinkle paint from
// pillar to pillar, square keys with printed names, three dials, switches with a crank, and a flat lip over it all. What the player needs and the
// real one does not have is a little larger or brighter: the dial of the speed, the row of lamps, the display and the five controls on the right.

/** The face of the desk: its middle, how it leans, and how far it goes down, up and to the sides. */
export const face={y:1.735,z:.48,lean:.5,low:-.122,high:.118,left:-.65,right:.645}
const sin=Math.sin(face.lean),cos=Math.cos(face.lean)
/** A place on the face, `u` to the right of the middle of the car, `v` up the face and `up` out of it. */
export const place=(u:number,v:number,up=0):Point=>[u,face.y+v*cos+up*sin,face.z-v*sin+up*cos]
export const dials={speed:{u:-.075,v:.031,r:.062},current:{u:-.205,v:.04,r:.043},battery:{u:.05,v:.04,r:.043}}
/** The six lamps below the dials, and the display that was added later. */
export const lamps=Array.from({length:6},(_,i)=>({u:-.205+i*.052,v:-.081})),lamp={w:.0455,h:.0285}
/** The head of the radio on its arm over the left cabinet: the middle of its glass, and how that leans and turns. */
export const radio={at:[-.815,1.8,.42] as Point,tilt:-.62,turn:.5,w:.1,h:.03}
export const display={u:.194,v:.048,w:.146,h:.0594}
const KEY={w:.0215,h:.019,across:.0252,down:.0232}
const IVORY=0x474029,WALL=0x5f665c,CRINKLE=0x171918,PAPER=0xa9a58f
const RING=0x4c4c45
const FILM={green:0x2f6a45,red:0x8a2a1e,amber:0xb06f1e,blue:0x35566f,dull:0x4c4f49}
/** Two numbers from 0 to 1 that always belong to the same key. */
const lot=(i:number)=>(Math.sin(i*127.1+311.7)*43758.5453%1+1)%1

type Key=Name|keyof typeof FILM|undefined
let made=0
/** The cap of a square key with its printed film below clear plastic. Forty years have yellowed each a little differently. */
function cap(kit:CabKit,key:NonNullable<Key>,w=KEY.w,h=KEY.h,colour?:number,glow=.1){
  kit.fit('film key')
  const film=key in FILM?FILM[key as keyof typeof FILM]:undefined,old=lot(++made),ink=colour??film??IVORY
  const aged=film===undefined&&colour===undefined?(Math.round((ink>>16)*(1-old*.12))<<16)|(Math.round((ink>>8&255)*(1-old*.16))<<8)|Math.round((ink&255)*(1-old*.32)):ink
  kit.use(aged,LAMP,glow)
  // One that somebody pressed a million times no longer comes up all the way.
  const up=.0062-.0014*lot(made+50)
  kit.slab(w,h,.0012,[[0,.0012,.25],[0,up-.0007,.8],[.0004,up-.0001,1.1],[.0011,up]])
  if(film===undefined)kit.print(0,0,w*.96,Math.min(h*.96,w*.6),up+.00012,nameOf(key as Name))
}
/** Keys in one black frame. A place without a key has a blank cover. */
function block(kit:CabKit,rows:readonly (readonly Key[])[]){
  const across=rows[0].length,down=rows.length,{across:x,down:y}=KEY
  kit.use(SEAL,SMOOTH,.25)
  kit.block(across*x+.0025,down*y+.0025,.0032,.0005,.0012)
  for(const [j,row] of rows.entries())for(const [i,key] of row.entries())kit.on([(i-(across-1)/2)*x,((down-1)/2-j)*y,.0022],0,()=>{
    if(key)cap(kit,key)
    else{
      kit.use(0x202322,SMOOTH,.3)
      kit.slab(KEY.w,KEY.h,.0012,[[0,.0008,.3],[0,.0022],[.0005,.0028]])
    }
  })
}
/** A strip of embossed tape beside a switch. */
function strip(kit:CabKit,name:Word,w=.046){
  kit.fit('tape')
  kit.use(0x1b2f52,SMOOTH,.5)
  kit.block(w,w*.215,.0007,.0002,.0006)
  kit.print(0,0,w*.97,w*.2,.00085,label(name))
}
/** A switch with a black crank on its threaded collar, that points `turn` radians to the right of up. */
function crank(kit:CabKit,turn:number){
  kit.fit('paddle')
  const s=Math.sin(turn),c=Math.cos(turn)
  kit.use(METAL,STEEL,.3)
  kit.turned([[.0155,0,.5],[.0155,.0018],[.0142,.003]],26)
  kit.use(BLACK,SMOOTH,.6)
  kit.turned([[.0142,.0026,.4],[.0138,.008],[.0122,.0095],[.0122,.0165],[.011,.0182],[.0003,.0186]],26)
  kit.tube([[-s*.004,-c*.004,.0165],[s*.012,c*.012,.0195],[s*.036,c*.036,.0185]],t=>.0052-.0008*Math.sin(t*3.1),10,4)
  kit.on([s*.036,c*.036,.0185],0,()=>kit.turned([[.0003,-.005],[.0034,-.0038],[.0044,0],[.0034,.0038],[.0003,.005]],12))
}
/** A knob on a square plate of pale steel with a scale around it. */
function plated(kit:CabKit,scale:Parameters<typeof scaleOf>[0],size=.054){
  // Pale plates flash when the shadows of trees run over them, so these are dark with pale figures.
  kit.use(0x2b2b25,GRAINED)
  kit.slab(size,size,.005,[[0,0,.4],[0,.0011],[.0004,.0015]])
  kit.print(0,0,size*.97,size*.97,.00165,scaleOf(scale))
}
/** The black case of a dial with a thin bright rim, and the glass over it. */
function dial(kit:CabKit,r:number){
  kit.fit('dial')
  kit.use(BLACK,SMOOTH,.3)
  kit.turned([[r+.0075,0,.4],[r+.0075,.0045],[r+.0062,.0072],[r+.0032,.0084],[r+.0014,.0084]],56)
  kit.use(METAL,STEEL,.4)
  kit.turned([[r+.0016,.0084,.7],[r+.0008,.0092],[r-.0004,.0088],[r-.0012,.0066,.6]],56)
  kit.use(SEAL,SMOOTH)
  kit.turned([[r-.0012,.0066,.4],[r-.0014,.0018,.2]],56)
  kit.on([0,0,.0034],0,()=>kit.glazed(r*2-.003,r*2-.003,true))
}

/** The sheet itself: the face, the lip over it with a folded edge, and its closed ends. */
function sheet(kit:CabKit){
  const {left,right,low,high}=face
  const us=[left,left+.0012,left+.006,-.45,-.3,-.14,0,.12,.28,.44,right-.006,right-.0012,right]
  const at=(u:number,[y,z]:readonly [number,number],shade:number,polish=0)=>{
    const end=Math.min(u-left,right-u),in1=end<.0006?.0045:end<.0014?.0012:0
    return [u,y-in1*sin*.9,z-in1*cos,shade*(end<.0006?.5:1),polish] as const
  }
  const on=(v:number,up:number)=>{const [,y,z]=place(0,v,up);return [y,z] as const}
  const cut=(rows:readonly (readonly [at:readonly [number,number],shade:number,polish?:number])[])=>kit.sheet(us.length,rows.length,(i,j)=>at(us[i],...rows[j]))
  kit.use(CRINKLE,GRAINED)
  cut([[on(low-.02,-.006),.25],[on(low-.0008,-.0022),.6],[on(low+.0014,0),1,.5],[on(low+.02,0),1,.2],[on(-.03,0),1],[on(.05,0),.95],[on(high-.018,0),.75],[on(high-.002,0),.35]])
  // The lip is a second sheet, folded back at its edge. Sleeves have worn the paint off the fold.
  cut([[on(high-.002,.0005),.3],[on(high-.0015,.024),.5]])
  kit.use(CRINKLE,ENAMEL)
  cut([[on(high-.0015,.024),.5],[on(high-.001,.0265),.8,.1],[on(high+.0006,.0283),1,.2],[on(high+.0036,.0287),1,.2],[on(high+.0058,.0275),1,.1]])
  kit.use(CRINKLE,GRAINED)
  cut([[on(high+.0058,.0275),1,.3],[[1.852,.4],.9],[[1.815,.27],.75],[[1.752,.135],.5]])
  for(const s of [-1,1]){
    const u=s<0?left:right,ring=[on(low-.02,-.006),on(low,-.004),on(high,-.004),on(high+.004,.024),[1.85,.4],[1.752,.135],[1.6,.135]] as const
    kit.use(CRINKLE,ENAMEL,.12)
    kit.sheet(2,ring.length-1,(i,j)=>{
      const [y,z]=ring[j],back=s<0?i===1:i===0
      return [u,back?y:Math.min(y,1.6),z,.7]
    })
  }
  // A strip of rubber closes the joint between the face and the table.
  kit.use(0x040404,RUBBER)
  cut([[[1.635,.5635],.2],[[1.6386,.5605],.5],[[1.6432,.5505],.6],[on(-.104,.0065),.6],[on(-.1015,.003),.5],[on(-.1015,-.0004),.3]])
  const bolt=(u:number,v:number)=>kit.on(place(u,v),-face.lean,()=>{
    kit.use(0x8d9190,STEEL,.3)
    kit.turned([[.0062,0,.35],[.0062,.0008]],18)
    kit.turned([[.0044,.0006,.5],[.0042,.0022],[.003,.0032],[.0003,.0035]],14)
    kit.use(0x222424,STEEL)
    kit.on([0,0,.0035],0,()=>kit.block(.0011,.0062,.0002,.0001,.0002))
  })
  // Rings, keys and tools have scratched the paint around what hands reach for most.
  kit.use(0x3d3f3b,SMOOTH)
  let n=0
  for(const [u,v,wide,high,many] of [[.38,-.012,.07,.022,16],[.6,-.075,.035,.03,16],[-.42,-.02,.05,.07,18],[-.29,-.09,.05,.02,10],[.29,-.03,.02,.06,10],[.52,-.09,.09,.008,9]] as const)
    for(let i=0;i<many;i++){
      const a=lot(++n+300)*2.4-.7,l=.004+.016*lot(n+700)**2,x=u+(lot(n+900)*2-1)*wide,y=v+(lot(n+1100)*2-1)*high,w=.00016+.0002*lot(n+1300)
      kit.on(place(x,y,.0002),-face.lean,()=>kit.sheet(2,2,(p,q)=>[(p-.5)*l*Math.cos(a)-(q-.5)*w*Math.sin(a),(p-.5)*l*Math.sin(a)+(q-.5)*w*Math.cos(a),0,.6+.4*lot(n)]))
    }
  for(const [u,v] of [[-.634,.1],[-.634,-.09],[-.27,.103],[.298,.103],[.298,-.092],[.63,.103],[.584,-.094],[-.27,-.092]])bolt(u,v)
}
/** What stands on the left of the face, behind the lever. */
function leftBank(kit:CabKit){
  const on=(u:number,v:number,draw:()=>void)=>kit.on(place(u,v),-face.lean,draw)
  // The square glass of the old route indicator.
  on(-.606,.034,()=>{
    kit.use(BLACK,SMOOTH,.4)
    kit.slab(.05,.062,.003,[[0,0,.4],[0,.0055],[.001,.0066],[.003,.0068],[.0045,.004,.4]],true)
    kit.use(0x0b0d0e,GLASS)
    kit.turned([[.0205,.003],[.0195,.0048],[.013,.0072],[.006,.0082],[.0003,.0085]],26)
  })
  on(-.522,.022,()=>block(kit,[
    ['LÄMMITYS|1','TUULETUS|SYÖTTÖ','green','dull'],['LÄMMITYS|2','TUULETUS|POISTO','green','red'],
    ['VALOT|OHJAAMO','AJOVALOT','amber','dull'],['VALOT|VAUNU','SUMUVALOT',undefined,'blue']]))
  on(-.5598,-.052,()=>block(kit,[['VIRROITIN|YLÖS','VIRROITIN|ALAS','KUULUTUS','LINJA-|KILPI',undefined]]))
  on(-.418,.073,()=>crank(kit,-2.5))
  on(-.37,.079,()=>toggle(kit,-.5))
  on(-.424,.006,()=>crank(kit,-2.2))
  on(-.36,.03,()=>block(kit,[['HÄIRIÖ']]))
  on(-.318,.076,()=>toggle(kit,.45))
  on(-.312,.012,()=>block(kit,[['LATAUS']]))
  on(-.345,-.028,()=>strip(kit,'LÄMMITYS',.04))
  on(-.296,-.058,()=>block(kit,[['TESTI'],['HIEKKA']]))
  on(-.362,-.072,()=>crank(kit,-2.6))
  // Somebody has explained the switch above it.
  on(-.368,.101,()=>{
    kit.use(PAPER,CLOTH)
    kit.block(.03,.0085,.0004,.0001,.0008)
    kit.use(0x24304c,SMOOTH)
    for(const [x,w] of [[-.007,.011],[.005,.008]])kit.on([x,0,.0004],0,()=>kit.block(w,.0013,.0001,.00005))
  })
}
/** The dials and the row of lamps. Their faces are drawn in `faces.ts`. */
function middle(kit:CabKit){
  const on=(u:number,v:number,draw:()=>void)=>kit.on(place(u,v),-face.lean,draw)
  for(const {u,v,r} of Object.values(dials))on(u,v,()=>dial(kit,r))
  on(lamps[0].u+.13,lamps[0].v,()=>{
    kit.use(SEAL,SMOOTH,.25)
    kit.block(.052*6+.002,.0355,.0034,.0005,.0014)
    for(let i=0;i<6;i++)kit.on([(i-2.5)*.052,0,0],0,()=>{
      kit.fit('lamp')
      kit.use(0x101211,SMOOTH)
      kit.slab(lamp.w+.0012,lamp.h+.0012,.0014,[[0,.003,.4],[0,.0074,.8],[.0006,.0081]])
    })
  })
  // The display hangs in a box of its own, screwed on over the crinkle paint, with its cable going in below.
  const {u,v,w,h}=display
  on(u,v,()=>{
    kit.fit('screen')
    kit.use(0x232627,SMOOTH,.15)
    kit.slab(w+.03,h+.026,.006,[[0,0,.4],[0,.017],[.0012,.0194],[.004,.0202],[.0135,.0202],[.0145,.0172,.35]],true)
    for(const s of [-1,1])for(const t of [-1,1])kit.on([s*(w/2+.0085),t*(h/2+.0065),.0201],0,()=>screw(kit))
    kit.on([0,0,.0152],0,()=>kit.glazed(w,h))
    kit.use(SEAL,RUBBER)
    kit.tube([[w/2+.013,-.012,.009],[w/2+.026,-.018,.012],[w/2+.03,-.034,.008],[w/2+.026,-.05,-.004]],.0032,8)
  })
  on(.194,-.044,()=>block(kit,[['green','amber','red',undefined,'PYSÄYTYS'],['LASTENVAUN|AUKI','LASTENVAUN|KIINNI','VAIHDE|VASEN','VAIHDE|SUORAAN','VAIHDE|OIKEA']]))
  on(.17,-.094,()=>strip(kit,'KUULUTUS',.036))
}
/** The five controls that the player uses, in their old order, above the rows of the doors. */
function rightBank(kit:CabKit){
  const on=(u:number,v:number,draw:()=>void)=>kit.on(place(u,v),-face.lean,draw)
  const press:Point=[0,-.0068*sin,-.0068*cos],axis:Point=[0,sin,cos],v=.036,at=[.342,.409,.478,.546,.609]
  const wide=(name:Name,colour:number)=>{
    kit.fit('button')
    cap(kit,name,.0445,.0375,colour,.7)
  }
  for(const i of [0,1])on(at[i],v,()=>{
    kit.use(SEAL,SMOOTH,.4)
    kit.slab(.052,.045,.0022,[[0,0,.4],[0,.0036],[.0006,.0044]])
  })
  const key=(i:number,draw:()=>void)=>kit.on(place(at[i],v,.004),-face.lean,()=>kit.on([0,0,0],0,draw))
  kit.control('doors',{travel:press},()=>key(0,()=>wide('OVET',0x184f2d)))
  kit.control('bell',{travel:press},()=>key(1,()=>wide('KELLO',0x6b4f14)))
  for(const [i,scale,name] of [[2,'ways','SUUNTA'],[3,'wipers','PYYHIN']] as const){
    on(at[i],v,()=>plated(kit,scale,.058))
    on(at[i],v+.043,()=>strip(kit,name))
  }
  kit.control('reverse',{pivot:place(at[2],v),axis,swing:-1},()=>kit.on(place(at[2],v,.0016),-face.lean,()=>knob(kit,0,.0165,RING)))
  kit.control('wiper',{pivot:place(at[3],v),axis,swing:1},()=>kit.on(place(at[3],v,.0016),-face.lean,()=>knob(kit,0,.0165,RING)))
  on(at[4],v+.043,()=>strip(kit,'HÄTÄSEIS'))
  kit.control('emergency',{travel:[0,-.006*sin,-.006*cos]},()=>on(at[4],v,()=>mushroom(kit)))
  on(.402,-.054,()=>block(kit,[['OVIEN|VAPAUTUS','ULKOVALOT|POIS','OHJAUTOM.|POIS','TUULILASIN|HUUHTELU','TUULILASIN|PYYHKIJÄ'],['OVI 1.1','OVI 1.2','OVI 2','OVI 3','OVI 4']]))
  for(const [i,turn] of [-.6,1.2].entries())on(.505+i*.053,-.058,()=>{
    plated(kit,'steps',.047)
    knob(kit,turn,.0125,RING)
  })
  on(.6135,-.046,()=>crank(kit,-2.4))
  on(.6135,-.09,()=>lock(kit))
}
/** The black cabinet below the left window, with the hand brake on it and what the driver has put down there. */
function leftCabinet(kit:CabKit){
  const top=1.672
  kit.use(0x191b1b,ENAMEL)
  const xs=[-1.1,-.9,-.76,-.672,-.669,-.668],rows=[[1.5,.603,.35],[top-.004,.603,.8],[top-.0012,.6018,1,.5],[top,.599,1,.42],[top,.5,1],[top,.2,.7]] as const
  kit.sheet(xs.length,rows.length,(i,j)=>[xs[i],rows[j][0]-(i===5?.005:i===4?.001:0),rows[j][1],rows[j][2],(rows[j] as readonly number[])[3]??(i>3?.4:0)])
  kit.sheet(2,2,(i,j)=>[-.668,j?top-.005:1.5,i?.2:.603,.5])
  const on=(x:number,z:number,draw:()=>void,turn=0)=>kit.on([x,top,z],-Math.PI/2,draw,turn)
  for(const [x,z] of [[-.69,.58],[-.69,.27],[-.93,.58]])on(x,z,()=>screw(kit))
  on(-.806,.35,()=>{
    kit.use(0xa7aaa8,STEEL,.5)
    kit.turned([[.042,0,.4],[.042,.016],[.0405,.018],[.038,.018,.35],[.038,.02,.35],[.0405,.0205],[.0408,.0275],[.039,.03],[.0003,.0315]],36)
    kit.on([.052,.012,.024],0,()=>kit.block(.075,.012,.005,.0008))
    kit.use(BLACK,SMOOTH,.7)
    kit.on([.084,.012,.024],0,()=>kit.turned([[.0125,0,.5],[.0135,.003],[.0138,.03],[.0122,.0335],[.0003,.035]],20))
  })
  on(-.782,.535,()=>gloves(kit),1.3)
  // The timetable, folded four times and never quite flat again.
  on(-.722,.44,()=>{
    kit.fit('timetable')
    const [l,b,r,t]=legend.sheet
    kit.use(PAPER,CLOTH)
    for(const [k,turn] of [[0,-.05],[1,0]])kit.on([0,0,k*.0022],0,()=>kit.sheet(5,2,(i,j)=>[(i/4-.5)*.082,(j-.5)*.112,.0012+.0035*(i%2)+turn*j*.01,i%2?1:.86],false,(i,j)=>[l+(r-l)*i/4,b+(t-b)*j]))
  },.22)
  // The radio came later, on an arm of its own. Its display is drawn in `faces.ts`.
  kit.use(BLACK,SMOOTH,.2)
  on(-.86,.31,()=>kit.turned([[.026,0,.4],[.026,.004],[.011,.008],[.011,.03],[.0003,.031]],20))
  kit.tube([[-.86,top+.02,.31],[-.862,top+.06,.312],[-.85,top+.085,.345],[-.828,top+.095,.395]],.0065,9)
  kit.on(radio.at,radio.tilt,()=>{
    kit.fit('radio')
    kit.use(0x1c1f20,SMOOTH,.25)
    kit.on([0,-.022,-.016],0,()=>kit.slab(.128,.1,.008,[[.004,-.012,.4],[0,-.006,.8],[0,.012],[.0014,.0155],[.005,.016]]))
    for(let i=0;i<10;i++)kit.on([(i%5-2)*.0205,-.0325-Math.floor(i/5)*.0185,0],0,()=>{
      kit.use(i===9?0x6b1f18:i===5?0x24563a:0x34383a,SMOOTH,.3)
      kit.slab(.0165,.0125,.002,[[0,0,.4],[0,.0026],[.0007,.0034]])
    })
    kit.use(SEAL,RUBBER)
    kit.tube([[-.05,-.066,-.018],[-.062,-.086,-.024],[-.05,-.1,-.05]],.0028,7)
  },radio.turn)
}
/** Two work gloves of grey leather and cloth, thrown down one over the other. */
function gloves(kit:CabKit){
  // A finger ends round.
  const tip=(t:number)=>Math.sqrt(Math.max(.0004,1-Math.max(0,(t-.8)/.2)**2))
  const one=(x:number,y:number,z:number,side:number)=>kit.on([x,y,z],0,()=>{
    kit.use(0x51452f,CLOTH)
    const palm=[[-.05,.036,.008],[-.03,.036,.011],[0,.041,.0125],[.028,.042,.011],[.044,.038,.008]] as const
    kit.sheet(14,palm.length,(i,j)=>{
      const [v,w,h]=palm[j],a=-i*2*Math.PI/14
      return [w*Math.cos(a),v,.0125+h*Math.sin(a)*(1+.12*Math.sin(a*3+v*90)),.75+.25*Math.sin(a)]
    },true)
    for(let k=0;k<4;k++)kit.tube([[(k-1.5)*.019,.034,.012],[(k-1.5)*.0215,.066,.013+.003*(k%2)],[(k-1.5)*.0225+.004*side,.088+.008*Math.sin(k*1.2),.0085]],t=>(.0102-.0015*t**3)*tip(t),9,6)
    kit.tube([[side*.036,-.012,.011],[side*.054,.014,.013],[side*.058,.04,.009]],t=>(.0108-.002*t**3)*tip(t),9,6)
    kit.use(0x26364a,CLOTH)
    const cuff=[[-.098,.045,.009],[-.075,.041,.0115],[-.05,.0365,.009]] as const
    kit.sheet(14,3,(i,j)=>{
      const [v,w,h]=cuff[j],a=-i*2*Math.PI/14
      return [w*Math.cos(a),v,.0125+h*Math.sin(a)*(1+.15*Math.sin(a*4)),.65+.35*Math.sin(a)]
    },true)
  })
  one(-.008,0,0,1)
  one(.02,.018,.021,-1)
}
/** The table to the right where fares were paid: the printer for the tickets, a pen, and the cup. */
function fareTable(kit:CabKit){
  const top=1.7
  kit.use(0x202324,SMOOTH,.1)
  kit.on([.9,top-.03,.42],-Math.PI/2,()=>kit.slab(.5,.52,.02,[[.002,0,.4],[0,.002],[0,.026,.9],[.002,.0295],[.005,.03]]))
  kit.use(0x4c565c,ENAMEL)
  kit.sheet(2,2,(i,j)=>[.668+i*.5,j?top-.03:1.3,.66,.7])
  kit.on([.842,top,.31],0,()=>{
    kit.use(BLACK,SMOOTH)
    kit.on([0,0,0],-Math.PI/2,()=>kit.turned([[.04,0,.4],[.04,.004],[.016,.008],[.016,.03]],22))
    // Its case slopes towards the driver, with keys and a small window at the front.
    kit.use(0x3e413f,SMOOTH,.1)
    kit.on([0,.066,.004],-.75,()=>{
      kit.slab(.166,.096,.007,[[.004,-.044,.4],[0,-.03,.7],[0,-.002],[.0012,.0004],[.004,.001]])
      kit.use(BLACK,SMOOTH)
      kit.on([-.034,.017,.001],0,()=>kit.block(.074,.032,.0014,.0005))
      kit.use(0x5c6b4e,LAMP,.12)
      kit.on([-.034,.017,.0024],0,()=>kit.block(.062,.02,.0005,.0001))
      for(let i=0;i<16;i++)kit.on([.022+i%4*.0145,.029-Math.floor(i/4)*.0135,.001],0,()=>{
        kit.use(i%4===3?i===15?0x3a7a4c:0x8b3a2c:0xa5a69e,SMOOTH)
        kit.slab(.0115,.0098,.0015,[[0,0,.4],[0,.0028],[.0006,.0036]])
      })
      for(let i=0;i<4;i++)kit.on([-.061+i*.018,-.021,.001],0,()=>{
        kit.use(0x34383a,SMOOTH)
        kit.slab(.0145,.0098,.0015,[[0,0,.4],[0,.0028],[.0006,.0036]])
      })
    })
    // A ticket that nobody took.
    kit.use(0xb9b6a8,CLOTH)
    kit.sheet(2,6,(i,j)=>[-.052+i*.05,.072+.026*Math.sin(j/5*1.9),-.036-.012*j/5*j,.9])
  })
  kit.on([.83,top+.0045,.5],0,()=>{
    kit.use(0x1c3f7a,SMOOTH,.4)
    kit.tube([[-.055,0,.02],[.05,0,-.028]],.0042,10)
    kit.use(METAL,STEEL,.4)
    kit.tube([[.05,0,-.028],[.062,0,-.0335]],t=>.0036-.003*t,8)
  })
}
/** The mirror over the windscreen, and the one outside at the kerb. */
const INNER:Looking={at:[.45,2.655,.3],tilt:.32,turn:-.3,half:[.114,.0565],bulge:1.5},OUTER:Looking={at:[1.32,2.366,.42],tilt:.13,turn:-.53,half:[.079,.158],bulge:.9}
/** A glass lies a little before the middle of its frame. */
const before=({at:[x,y,z],...rest}:Looking,up:number):Looking=>({...rest,at:[x+up*Math.sin(rest.turn)*Math.cos(rest.tilt),y-up*Math.sin(rest.tilt),z+up*Math.cos(rest.turn)*Math.cos(rest.tilt)]})
/** What hangs on the pillars and over the windscreen. */
function around(kit:CabKit){
  // The loudspeaker box with the microphone, and the note below it with the number of the control room.
  kit.on([-.79,2.0,.186],.07,()=>{
    kit.use(BLACK,SMOOTH,.2)
    kit.slab(.058,.096,.004,[[0,0,.4],[0,.03],[.0014,.0325],[.004,.033]])
    for(let i=0;i<6;i++)kit.on([0,-.024+i*.0068,.033],0,()=>{
      kit.use(0x050606,SMOOTH)
      kit.block(.038,.0026,.0003,.0001)
    })
    kit.on([.012,.034,.033],0,()=>gooseneck(kit,[.07,-.012,.085]))
    kit.on([0,-.079,.018],0,()=>slip(kit,.056,.034,legend.slip))
  },.48)
  // The radio on the other pillar, with its curled lead.
  kit.on([.79,2.0,.186],.07,()=>handset(kit,[.05,-.33,.03]),-.48)
  // The mirror in which the driver sees the front doors.
  kit.on(INNER.at,INNER.tilt,()=>{
    const n=28,round=(i:number,w:number,h:number)=>{
      const a=i*2*Math.PI/n,x=Math.cos(a),y=Math.sin(a)
      return [w*Math.sign(x)*Math.abs(x)**.6,h*Math.sign(y)*Math.abs(y)**.6] as const
    }
    kit.use(BLACK,SMOOTH,.2)
    kit.sheet(n,5,(i,j)=>[...round(i,[.09,.116,.121,.121,.115][j],[.035,.058,.063,.063,.057][j]),[-.02,-.012,-.004,.004,.005][j],[.4,.7,1,1,.8][j]],true)
    kit.use(METAL,STEEL,.3)
    kit.tube([[0,.05,-.01],[0,.08,-.025],[0,.1,-.04]],.005,8)
  },INNER.turn)
  // The one outside hangs on the bar that `ends.ts` brings to it.
  kit.on(OUTER.at,OUTER.tilt,()=>{
    kit.use(BLACK,SMOOTH,.2)
    kit.slab(.172,.33,.03,[[.03,-.055,.5],[.008,-.045,.8],[0,-.02],[0,.004],[.003,.007],[.009,.007]],true)
    kit.sheet(2,2,(i,j)=>[(i-.5)*.15,(j-.5)*.3,-.004,.4])
  },OUTER.turn)
  // A fan for the summer, clamped to the box of the destination sign.
  kit.on([-.79,2.62,.33],.2,()=>{
    kit.use(0x23282a,SMOOTH,.2)
    kit.on([0,0,-.03],0,()=>kit.turned([[.022,-.03,.5],[.026,-.024],[.026,.008],[.012,.016],[.0003,.018]],20))
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.3,c=Math.cos(a),s=Math.sin(a)
      for(const way of [1,-1])kit.sheet(4,4,(k,j)=>{
        const r=.012+j*.016,u=(k/3-.5)*way,w=u*(.016+j*.012)
        return [r*c-w*s,r*s+w*c,-.004+u*.018,.8]
      })
    }
    kit.use(0x767b7a,STEEL,.3)
    const ring=(r:number,z:number)=>kit.tube(Array.from({length:25},(_,i):Point=>[r*Math.cos(i*Math.PI/12),r*Math.sin(i*Math.PI/12),z]),.0012,5,1)
    for(const [r,z] of [[.074,-.012],[.072,.008],[.05,.018],[.028,.022]])ring(r,z)
    for(let i=0;i<14;i++){
      const c=Math.cos(i*Math.PI/7),s=Math.sin(i*Math.PI/7)
      kit.tube([[.018*c,.018*s,.0225],[.05*c,.05*s,.018],[.072*c,.072*s,.008],[.074*c,.074*s,-.012]],.0009,4,2)
    }
    kit.use(BLACK,SMOOTH)
    kit.tube([[0,.02,-.045],[0,.08,-.05],[0,.13,-.03]],.006,8)
  },.45)
  // Flies that never found the way out.
  for(const [x,z,turn] of [[-.31,.215,.4],[.12,.2,2.1],[.155,.23,-1],[.44,.21,1.2]])kit.on([x,1.7528+(z-.135)*.467,z],.437-Math.PI/2,()=>{
    kit.use(0x0c0c0d,SMOOTH,.4)
    kit.tube([[-.0032,0,.0016],[0,0,.0022],[.0036,0,.0017]],t=>.0004+.0017*Math.sin(Math.PI*Math.min(1,t*.9+.05)),6,3)
    kit.use(0x4a4a46,GLASS)
    for(const s of [-1,1])kit.sheet(2,2,(i,j)=>[-.004+i*.005,s*(.0006+j*.0032),.0024+j*.0006])
  },turn)
}
/** The cab of High and Ultra. Its lever, its walls and what stands on the floor are those of `valmetCab`. */
export function realCab(riders?:Opening['riders']){
  const kit=cabKit(),wall={paint:WALL,sill:SILL,lintel:LINTEL,narrow:true}
  made=0
  surround(kit,wall,front,-WIDTH+.039,WIDTH-.039,[.04,.04,.166,.2])
  kit.both(()=>surround(kit,wall,corner as Skin,.074,.694,[.07,.075,.166,.2]))
  table(kit)
  kit.on([-.13,1.6345+.053*.02,.587],-Math.PI/2+.02,()=>{
    kit.use(SEAL,RUBBER)
    kit.block(.34,.084,.0022,.0006,.004)
    kit.on([.04,0,.0022],0,()=>runningSheet(kit))
  })
  heater(kit)
  sheet(kit)
  leftBank(kit)
  middle(kit)
  rightBank(kit)
  lever(kit)
  leftCabinet(kit)
  fareTable(kit)
  belongings(kit)
  coffee(kit,mug,{at:[.728,1.7,.505],turn:.5},{at:[.04,1.6355,.587],slope:.02},.6)
  kit.on([.3,1.636,.68],-Math.PI/2,()=>kit.rest('desk',.1))
  roofEdge(kit)
  around(kit)
  for(const side of [1,-1])lining(kit,side)
  const opening:Opening={riders,rake:.075,bow:0,width:.756,foot:SILL+.036,top:LINTEL-.036,side:SILL+.036,hood:[(face.right-face.left)/2,1.852,.43],aged:true,
    // The blade of `ends.ts`: 60 cm upright, held in the middle by an arm of 78 cm.
    blade:{x:-.087,y:1.68,radius:REACH,from:1.38,to:1.98,most:Math.sin(TURN)}},cab=cabMesh(kit,opening,[0,2.16,1.256]),glass=mirrors(opening,[before(INNER,.0046),before(OUTER,.0058)])
  cab.position.z=tip
  cab.add(glass)
  cab.material.addEventListener('dispose',()=>{
    glass.geometry.dispose()
    glass.material.dispose()
  })
  return cab
}
