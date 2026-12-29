import {CLOTH,ENAMEL,GLASS,LAMP,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from './kit.js'
import {BLACK,METAL,SEAL,rim} from './fittings.js'
import {label,legend,type Word} from './legends.js'

export const WHITE=0xcfd0c9,YELLOW=0xe0ad22,RED=0xb02a1c,BLUE=0x2c5f9e,GREEN=0x3f9a5c,DARK=0x2b2f33,IVORY=0xcfc7a4,AMBER=0xc98325
type Kit=CabKit

/** Engraved letters, on the colour in use. */
export function word(kit:Kit,x:number,y:number,name:Word,w=.034){
  kit.fit(name)
  kit.print(x,y,w,w*20/85,.0007,label(name))
}
/** A thin white line around a group of switches. */
export function outline(kit:Kit,w:number,h:number){
  kit.use(0x8f938e,SMOOTH)
  for(const s of [-1,1]){
    kit.on([0,s*h/2,0],0,()=>kit.block(w,.0016,.0005,.0001))
    kit.on([s*w/2,0,0],0,()=>kit.block(.0016,h,.0005,.0001))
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
  kit.print(0,0,r*1.9,r*1.9,.0028,legend.gauge)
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
  kit.use(0xe9e5d6,CLOTH)
  kit.print(0,-.004,w,h,.0052,legend.sheet)
  kit.use(METAL,STEEL)
  kit.on([0,h/2+.002,.0056],0,()=>kit.block(w*.45,.014,.004,.0012))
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
/** The controller itself: a ball on its stem, or a grip across it with caps of another colour. */
export function controller(kit:Kit,caps?:number){
  kit.fit('lever')
  kit.control('lever',{pivot:[0,0,-.03],swing:-.42},()=>{
    kit.use(METAL,STEEL,.6)
    kit.turned([[.0125,.012,.5],[.0125,.05],[.0105,.056],[.0095,caps===undefined?.085:.105]])
    if(caps===undefined){
      kit.use(BLACK,SMOOTH,.8)
      kit.turned([[.014,.062,.6],[.0145,.078]],16)
      kit.turned(Array.from({length:12},(_,i)=>{
        const a=.35+i*(Math.PI-.35)/11
        return [Math.max(.0004,.0345*Math.sin(a)),.108-.0315*Math.cos(a)] as const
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
  kit.use(0x0a0c0e,GLASS)
  kit.on([0,0,.0162],0,()=>kit.sheet(2,2,(i,j)=>[(i-.5)*(w-.02),(j-.5)*(h-.02),0]))
  kit.use(0x3a3e40,ENAMEL)
  for(const s of [-1,1])kit.on([s*w*.36,-h/2,.004],0,()=>kit.block(.02,.02,.02,.002))
}
