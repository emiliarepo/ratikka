import {CLOTH,ENAMEL,LAMP,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from './kit.js'
import {BLACK,METAL,SEAL,pages,rim} from './fittings.js'
import {label,legend,markOf,type Mark,type Word} from './legends.js'

export const WHITE=0xcfd0c9,YELLOW=0xe0ad22,RED=0xb02a1c,BLUE=0x2c5f9e,GREEN=0x3f9a5c,DARK=0x2b2f33,IVORY=0xcfc7a4,AMBER=0xc98325
type Kit=CabKit

/** Engraved letters, on the colour in use. */
export function word(kit:Kit,x:number,y:number,name:Word,w=.034){
  kit.fit(name)
  kit.print(x,y,w,w*18/83,.0012,label(name))
}
/** A thin white line around a group of switches. */
export function outline(kit:Kit,w:number,h:number){
  kit.use(0x8f938e,SMOOTH)
  for(const s of [-1,1]){
    kit.on([0,s*h/2,0],0,()=>kit.block(w,.0016,.0013,.0003))
    kit.on([s*w/2,0,0],0,()=>kit.block(.0016,h,.0013,.0003))
  }
}
/** A lit button in a broad pale ring. A `glow` near 1 is one whose lamp is on. */
export function ringed(kit:Kit,colour:number,r=.0125,glow=.5,ring=WHITE){
  kit.fit('button')
  kit.use(ring,SMOOTH,.3)
  kit.turned([[r+.0065,0,.5],[r+.0065,.0032],[r+.0055,.0046],[r+.0018,.005],[r+.0008,.0036,.4]])
  kit.use(colour,LAMP,glow)
  kit.turned([[r,.002,.4],[r,.0066,.85],[r-.0012,.008],[r*.55,.0075],[.0003,.0073]])
}
/** A switch that turns: a black bar in a pale ring. */
export function selector(kit:Kit,turn:number,r=.0125){
  kit.fit('switch')
  kit.use(WHITE,SMOOTH,.3)
  kit.turned([[r+.0065,0,.5],[r+.0065,.0032],[r+.0055,.0046],[r-.001,.005],[r-.002,.003,.4]])
  kit.use(BLACK,SMOOTH,.5)
  kit.turned([[r-.001,.003,.5],[r-.001,.009],[r-.003,.0105],[.0003,.0105]])
  const s=Math.sin(turn),c=Math.cos(turn),w=.0036,l=r-.001
  const ring=[[w,l],[-w,l],[-w,-l],[w,-l]] as const
  kit.sheet(5,4,(i,j)=>{
    const [x,y]=ring[i%4],k=[1,1,.9,.0][j]
    return [(x*c+y*s)*k,(y*c-x*s)*k,[.0095,.021,.0225,.0225][j],[.5,.9,1,1][j]]
  })
  kit.use(WHITE,SMOOTH)
  kit.sheet(2,2,(i,j)=>{
    const u=(i-.5)*.0018,v=l*(.35+.5*j)
    return [u*c+v*s,v*c-u*s,.0229]
  })
}
/** A black paddle that leans up or down, in a slot. */
export function paddle(kit:Kit,lean:number,tall=.026){
  kit.fit('paddle')
  kit.use(SEAL,RUBBER)
  kit.block(.013,.02,.0022,.0008)
  kit.use(BLACK,SMOOTH,.6)
  kit.on([0,0,.001],lean,()=>kit.turned([[.0032,0,.5],[.0036,tall*.4],[.0056,tall*.62],[.0062,tall*.85],[.0048,tall*.97],[.0003,tall]],10))
}
/** A plate of brushed steel with a row of paddles, and a screw at each end. */
export function paddles(kit:Kit,leans:readonly number[],step=.026){
  const w=leans.length*step+.03
  kit.use(0x74797a,STEEL,.7)
  kit.block(w,.056,.0026,.0006,.002)
  for(const [i,lean] of leans.entries())kit.on([(i-(leans.length-1)/2)*step,0,.0026],0,()=>paddle(kit,lean))
  kit.use(0x3a3d3e,STEEL)
  for(const s of [-1,1])kit.on([s*(w/2-.007),.019,.0026],0,()=>kit.turned([[.003,0],[.0026,.001],[.0003,.001]],8))
}
/** The holes of a loudspeaker in a plate. */
export function speaker(kit:Kit,w:number,h=w){
  kit.fit('speaker')
  kit.use(0x24272a,SMOOTH)
  kit.block(w,h,.005,.0016,.004)
  kit.print(0,0,Math.min(w,h)*.86,Math.min(w,h)*.86,.0056,legend.holes)
}
/** A gauge with a pale face that shows the pressure of the mains. */
export function gauge(kit:Kit,r:number){
  kit.fit('gauge')
  kit.use(BLACK,SMOOTH)
  kit.turned([[r*1.12,0,.4],[r*1.12,.006],[r*1.06,.0095],[r,.007],[r*.97,.002],[.0003,.002]])
  kit.use(WHITE,SMOOTH)
  kit.print(0,0,r*1.9,r*1.9,.0034,legend.gauge)
  rim(kit,r)
}
/** Small signal lamps in a row, each of its own colour. */
export function lamps(kit:Kit,colours:readonly number[],step=.026,glow=.8){
  for(const [i,colour] of colours.entries())kit.on([(i-(colours.length-1)/2)*step,0,0],0,()=>{
    kit.fit('lamp')
    kit.use(SEAL,SMOOTH)
    kit.block(step*.86,.02,.0024,.0008)
    kit.use(colour,LAMP,glow)
    kit.on([0,0,.0024],0,()=>kit.block(step*.68,.014,.0036,.001))
  })
}
/** The microphone of the driver on its bent neck. */
export function gooseneck(kit:Kit,to:Point){
  kit.fit('microphone')
  const [x,y,z]=to
  kit.use(BLACK,SMOOTH)
  kit.turned([[.02,0,.5],[.02,.004],[.012,.012],[.007,.02]],16)
  kit.use(0x232628,STEEL)
  kit.tube([[0,0,.015],[x*.05,y*.05,z*.55],[x*.3,y*.3,z*.95],[x*.75,y*.75,z*1.03],[x,y,z]],.0042,9)
  kit.use(SEAL,CLOTH)
  kit.on([x,y,z],0,()=>kit.turned([[.004,-.016,.6],[.0105,-.012],[.0125,0],[.0095,.011],[.0003,.014]],14))
}
/** A sheet of the timetable, held by a clip. */
export function sheet(kit:Kit,w:number,h:number){
  kit.fit('timetable')
  kit.use(0x2a2e31,SMOOTH)
  kit.block(w+.022,h+.03,.004,.0012,.006)
  kit.on([0,h/2-.004,.006],0,()=>pages(kit,w,h,legend.sheet,legend.nextSheet))
  kit.use(METAL,STEEL)
  kit.on([0,h/2+.002,.0064],0,()=>kit.block(w*.45,.014,.004,.0012))
}
/** A polished bar to hold on to, on two feet. */
export function loop(kit:Kit,l:number){
  kit.fit('grip')
  kit.use(METAL,STEEL,.6)
  kit.tube([[0,-l/2,-.004],[0,-l/2+.002,.022],[0,-l/2+.014,.031],[0,l/2-.014,.031],[0,l/2-.002,.022],[0,l/2,-.004]],.0062,10)
}
/** The key that wakes the desk, in its steel lock. */
export function lock(kit:Kit){
  kit.fit('lock')
  kit.use(METAL,STEEL,.6)
  kit.turned([[.0135,0,.5],[.0135,.005],[.012,.0066],[.0085,.0066],[.008,.0105],[.0003,.0105]],18)
  kit.use(0x1a1c1e,SMOOTH)
  kit.on([0,0,.0106],0,()=>kit.block(.0022,.009,.0004,.0001))
}
/** What the controller stands on: a slot between two raised cheeks, with a scale beside it. */
export function quadrant(kit:Kit,w=.112,h=.24){
  kit.use(BLACK,SMOOTH,.35)
  for(const s of [-1,1])kit.on([s*(w/4+.006),0,0],0,()=>{
    const n=11,wide=w/2-.012
    kit.sheet(4,n,(i,j)=>{
      const t=j/(n-1)*2-1,rise=.03*Math.sqrt(Math.max(0,1-Math.abs(t)**3))+.004
      return [[-.5,-.44,.44,.5][i]*wide,t*h/2,[rise-.005,rise,rise,rise-.005][i],[.6,1,1,.6][i]]
    })
    for(const e of [-1,1])kit.sheet(n,2,(i,j)=>{
      const t=(i/(n-1)*2-1)*e,rise=.03*Math.sqrt(Math.max(0,1-Math.abs(t)**3))-.001
      return [e*wide/2,t*h/2,j?rise:0,j?.6:.35]
    })
  })
  kit.use(SEAL,RUBBER)
  kit.on([0,0,0],0,()=>kit.block(.026,h*.9,.012,.002))
  for(let i=-4;i<=4;i++){
    kit.use(i>0?GREEN:i?AMBER:WHITE,SMOOTH)
    kit.on([w/2+.011,i*h*.095,0],0,()=>kit.block(i%4?.009:.016,.0026,.0008,.0002))
  }
}
/** The controller itself: a ball on its stem, low enough that a hand on it leaves the screens free, or a grip across it with caps of another colour. */
export function controller(kit:Kit,caps?:number){
  kit.fit('lever')
  kit.control('lever',{pivot:[0,0,-.03],swing:-.42,grip:[0,0,caps===undefined?.088:.118],girth:caps===undefined?.0315:.0216},()=>{
    kit.use(METAL,STEEL,.6)
    kit.turned([[.0125,.012,.5],...caps===undefined?[[.0125,.034],[.0105,.04],[.0095,.065]] as const:[[.0125,.05],[.0105,.056],[.0095,.105]] as const])
    if(caps===undefined){
      kit.use(BLACK,SMOOTH,.8)
      kit.turned([[.014,.044,.6],[.0145,.058]],16)
      kit.turned(Array.from({length:12},(_,i)=>{
        const a=.35+i*(Math.PI-.35)/11
        return [Math.max(.0004,.0345*Math.sin(a)),.088-.0315*Math.cos(a)] as const
      }),20)
      return
    }
    kit.on([0,0,.118],0,()=>{
      kit.use(BLACK,RUBBER,.7)
      kit.turned([[.02,-.022,.6],[.02,.006],[.015,.013]],16)
      const long=[-.069,-.068,-.063,-.047,-.046,-.02,.02,.046,.047,.063,.068,.069],wide=[.0004,.019,.0232,.0238,.0222,.0212,.0212,.0222,.0238,.0232,.019,.0004]
      const roll=(from:number,to:number,n=18)=>kit.sheet(n,to-from+1,(i,j)=>{
        const a=i*2*Math.PI/n,r=wide[from+j]
        return [long[from+j],r*Math.cos(a),r*Math.sin(a)]
      },true)
      roll(4,7)
      kit.use(caps,SMOOTH,.5)
      roll(0,4)
      roll(7,11)
    })
  })
}
/** A tablet in its cradle, seen from behind the cowl. */
export function tablet(kit:Kit,w:number,h:number){
  kit.fit('tablet')
  kit.use(BLACK,SMOOTH)
  kit.block(w,h,.016,.003,.008)
  // A dim timetable, with the line of the next stop marked.
  kit.on([0,0,.0174],0,()=>{
    kit.use(0x263440,LAMP,.4)
    kit.sheet(2,2,(i,j)=>[(i-.5)*(w-.02),(j-.5)*(h-.02),0])
    for(let i=0;i<4;i++)for(const [x,wide] of [[-.3,.2],[.08,[.36,.28,.4,.24][i]]])kit.on([x*w,h*(.27-i*.17),0],0,()=>{
      kit.use(i===1?0xe0a23c:0x9fb4c0,LAMP,.55)
      kit.block(wide*w,h*.06,.0012,.0003)
    })
  })
  kit.use(0x3a3e40,ENAMEL)
  for(const s of [-1,1])kit.on([s*w*.36,-h/2,.004],0,()=>kit.block(.02,.02,.02,.002))
}
/** A flat coloured key with a mark on it. */
export function tile(kit:Kit,colour:number,mark?:Mark,w=.03,h=.021,glow=.35){
  kit.fit('key')
  kit.use(SEAL,SMOOTH)
  kit.block(w+.005,h+.005,.0024,.0008,.003)
  kit.use(colour,LAMP,glow)
  kit.slab(w,h,.0025,[[0,.002,.5],[0,.0068],[.0008,.0078],[.002,.0082]])
  if(mark)kit.print(0,0,Math.min(w,h*1.2)*.9,Math.min(w/1.2,h)*.9,.0089,markOf(mark))
}
/** The frame of a monitor, with keys above, below and to the right of the screen. */
export function monitorFrame(kit:Kit,w:number,h:number,[colour,across,beside]:readonly [colour:number,across:number,beside:number]){
  kit.fit('screen')
  kit.use(BLACK,SMOOTH,.2)
  kit.block(w+.05,h+.05,.0056,.0016,.006)
  kit.use(colour,LAMP,.3)
  const pad=(x:number,y:number,a:number,b:number)=>kit.on([x,y,.0052],0,()=>kit.slab(a,b,.0014,[[0,0,.5],[0,.0026],[.0008,.0034]]))
  for(const s of [-1,1])for(let i=0;i<across;i++)pad((i-(across-1)/2)*w/across,s*(h/2+.0125),w/across*.74,.0115)
  for(let i=0;i<beside;i++)pad(w/2+.0125,(i-(beside-1)/2)*h/beside,.0115,h/beside*.7)
}
/** A telephone with keys, upright in its cradle. */
export function telephone(kit:Kit){
  kit.fit('handset')
  kit.use(BLACK,SMOOTH)
  kit.block(.05,.05,.02,.003,.006)
  kit.use(0x1d2022,SMOOTH,.6)
  kit.on([0,.02,.014],0,()=>{
    kit.slab(.053,.165,.02,[[.004,0,.5],[0,.005],[0,.016],[.002,.02],[.006,.0222]])
    kit.print(0,-.006,.036,.105,.023,legend.keypad)
  })
  kit.use(SEAL,RUBBER)
  kit.on([0,.095,.02],0,()=>kit.block(.012,.03,.008,.002))
}
/** A long black lever in its slot, with a green scale beside it. */
export function slide(kit:Kit,at:number,h=.13){
  kit.fit('slide')
  kit.use(SEAL,RUBBER)
  kit.block(.018,h,.0018,.0006)
  kit.use(0x2fae72,LAMP,.5)
  kit.on([.024,0,0],0,()=>kit.block(.002,h*.86,.0012,.0003))
  for(let i=-2;i<=2;i++)kit.on([.0195,i*h*.2,0],0,()=>kit.block(.009,.002,.0012,.0003))
  kit.on([0,at*h*.36,0],-at*.4,()=>{
    kit.use(BLACK,SMOOTH,.7)
    kit.block(.009,.02,.034,.001)
    kit.on([0,0,.03],0,()=>kit.slab(.028,.03,.006,[[.003,0,.5],[0,.004],[0,.02],[.003,.027],[.007,.029]]))
  })
}
/** Lit domes in rows on a black plate: the signal lamps of an old desk. Those in `on` are lit. */
export function lampField(kit:Kit,across:number,down:number,on:readonly number[],step=.031){
  kit.use(BLACK,SMOOTH,.3)
  kit.block(across*step+.02,down*(step+.008)+.012,.003,.001,.004)
  for(let j=0;j<down;j++)for(let i=0;i<across;i++)kit.on([(i-(across-1)/2)*step,((down-1)/2-j)*(step+.008),.003],0,()=>{
    kit.fit('lamp')
    kit.use(METAL,STEEL,.5)
    kit.turned([[.0118,0,.5],[.0118,.002],[.0092,.0034]],12)
    const lit=on.includes(j*across+i)
    kit.use(lit?AMBER:0x3a2019,LAMP,lit?1:.05)
    kit.turned([[.0092,.0024,.5],[.0086,.0058],[.0056,.0082],[.0003,.009]],12)
  })
}
/** Twelve small keys in the colours of the desk, in three rows. */
export function keyBlock(kit:Kit){
  const colours=[0x50625a,0xd66c20,0xa5342e,0xd1d2c8]
  for(let j=0;j<3;j++)for(let i=0;i<4;i++)kit.on([(i-1.5)*.034,(1-j)*.03,0],0,()=>tile(kit,colours[(i+j)%4],undefined,.024,.02))
}
