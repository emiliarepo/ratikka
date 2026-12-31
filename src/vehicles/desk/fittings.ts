import {CLOTH,ENAMEL,GLASS,LAMP,RUBBER,SMOOTH,STEEL,type CabKit,type Point,type Region} from './kit.js'
import {initialLevel} from '../../render/levels.js'
import {label,legend,pictogram,type Pictogram,type Word} from './legends.js'
import {UNDER} from './loose.js'

/** Pale plastic around lit buttons and knobs, as real desks have it. */
const PALE=0xb4b6af
/** The plastic of a moulded desk. */
export const MOULDED=0x434648,PLATE=0x323537
export const BLACK=0x16181a,GREY=0x35383b,SEAL=0x0c0d0e,METAL=0x9aa0a2
type Kit=CabKit

/** The frame of a screen, with the pane a little below its rim. The screen itself is a mesh of its own. */
export function bezel(kit:Kit,w:number,h:number){
  kit.fit('screen')
  kit.glazed(w,h)
  kit.use(BLACK,SMOOTH,.2)
  kit.slab(w+.026,h+.026,.011,[[0,-.004,.5],[0,.004],[.0012,.0058],[.0035,.0064],[.0095,.0056],[.0115,.003],[.0125,-.0015,.4]],true)
}
/** A lit key in its collar. `sign` names its pictogram. Without one the whole cap has the colour. */
export function key(kit:Kit,colour:number,sign?:Region,size=.021){
  kit.fit('key')
  kit.use(SEAL,SMOOTH)
  kit.block(size+.0065,size+.0065,.0035,.0012,.004)
  if(sign)kit.use(BLACK,SMOOTH)
  else kit.use(colour,LAMP,.35)
  kit.slab(size,size,.003,[[0,.003,.4],[0,.0085],[.0008,.0096],[.0022,.01],[.003,.0082]])
  if(!sign)return
  kit.use(colour,LAMP,.35)
  kit.print(0,0,size-.0052,size-.0052,.0097,sign)
}
/** A round push button in a metal ring. */
export function round(kit:Kit,colour:number,r:number,sign?:Region){
  kit.fit('button')
  if(initialLevel.deep){
    const wide=r*.3+.0008
    kit.use(PALE,SMOOTH,.25)
    kit.turned([[r+wide+.0005,0,.35],[r+wide+.0005,.0024,.85],[r+wide-.0004,.0038],[r+wide-.0016,.0045],[r+.0012,.0047],[r+.0005,.0042,.8],[r+.0003,.0012,.12]],40)
    kit.use(colour,LAMP,.5)
    kit.turned([[r-.0002,.0008,.15],[r-.0002,.0058,.75],[r-.0006,.0069,1.08],[r-.0016,.0075,1.12],[r-.0032,.0074],[r*.62,.0066,.96],[r*.3,.0063,.94],[.0003,.0062,.94]],40)
    if(sign)kit.print(0,0,r*1.2,r*1.2,.0076,sign)
    return
  }
  kit.use(METAL,STEEL)
  kit.turned([[r+.004,0,.5],[r+.004,.0022],[r+.0032,.0032],[r+.0008,.0034],[r+.0002,.001,.3]])
  kit.use(colour,LAMP,.5)
  kit.turned([[r,.001,.35],[r,.0068,.8],[r-.0008,.0082],[r-.0022,.0088],[r*.6,.0082],[.0003,.008]])
  if(sign)kit.print(0,0,r*1.25,r*1.25,.0091,sign)
}
/** A strip of black tape under a switch, with what it does in white. */
export function tape(kit:Kit,name:Word,w=.033){
  kit.fit('tape')
  kit.use(0x101214,SMOOTH,.15)
  kit.block(w,.0082,.0005,.00015,.0006)
  kit.print(0,0,w-.001,.0078,.00065,label(name))
}
/** A small lit key in a row, with a pictogram: black on a pale or a coloured cap, white on a black one. */
export function small(kit:Kit,name:Pictogram,colour=0xaeb3b4,size=.0165,glow=.1){
  kit.fit('small key')
  const black=colour===BLACK
  kit.use(SEAL,SMOOTH)
  kit.block(size+.0034,size+.0034,.0022,.0006,.0026)
  kit.use(colour,black?SMOOTH:LAMP,glow)
  kit.slab(size,size,.0022,[[0,.001,.35],[0,.0052,.85],[.0005,.006],[.0014,.0063],[.0026,.0061,.96]])
  kit.print(0,0,size*.8,size*.8,.0064,pictogram(name,!black))
}
/** A steel bat in a threaded collar with its nut. It leans up or down. */
export function toggle(kit:Kit,lean:number){
  kit.fit('toggle')
  kit.use(METAL,STEEL,.5)
  kit.turned([[.0068,0,.5],[.0068,.0018],[.0063,.0024],[.0046,.0024,.6],[.0046,.0052],[.0038,.0056,.5],[.0026,.0052,.4]],6)
  kit.on([0,0,.004],lean,()=>kit.turned([[.0017,0,.5],[.0019,.008],[.0027,.0145],[.0028,.0165],[.002,.0182],[.0003,.0186]],14))
}
/** A strip of printed film, stuck on by whoever looks after the cab. */
export function sticker(kit:Kit,colour:number,print:Region,w:number,h:number,aside=0){
  kit.fit('sticker')
  const size=Math.min(w,h)*.86
  kit.use(colour,SMOOTH,.2)
  kit.block(w,h,.0004,.0001,.0012)
  kit.print(aside,0,size,size,.0005,print)
}
/** Pushed with the palm, over a yellow plate. */
export function mushroom(kit:Kit){
  kit.fit('emergency')
  const fine=initialLevel.deep?48:undefined
  kit.use(0xc99a1c,ENAMEL)
  kit.turned([[.029,0,.5],[.029,.0014],[.0284,.002],[.014,.002]],fine)
  kit.use(METAL,STEEL)
  kit.turned([[.012,.002],[.012,.011,.6]])
  kit.use(0xa31410,SMOOTH,.55)
  kit.turned([[.0125,.0112,.3],[.0186,.0118,.4],[.0205,.0138],[.0212,.0172],[.0205,.021],[.0176,.0246],[.0126,.0268],[.0062,.0279],[.0003,.0282]],fine)
}
export function knob(kit:Kit,turn:number,r=.0145,ring=PALE){
  kit.fit('knob')
  if(initialLevel.deep){
    // A bar to turn between two fingers, on a black disc in a pale ring. Ticks are printed around it.
    kit.use(ring,SMOOTH,.25)
    kit.turned([[r+.0052,0,.35],[r+.0052,.0024,.85],[r+.0043,.0038],[r+.003,.0044],[r+.0004,.0045],[r-.0003,.004,.8],[r-.0005,.0018,.12]],40)
    kit.use(BLACK,SMOOTH,.4)
    kit.turned([[r-.0009,.0016,.2],[r-.0009,.0058,.8],[r-.0017,.0067],[.0003,.0069]],32)
    const c=Math.cos(turn),s=Math.sin(turn),at=(x:number,y:number,z:number,shade=1)=>[x*c+y*s,y*c-x*s,z,shade] as const,n=20
    kit.sheet(n,7,(i,j)=>{
      const [inset,z,shade]=[[0,.0062,.3],[-.0002,.009,.8],[0,.0162,1],[.0004,.0174,1.15],[.0012,.0181,1.1],[.0024,.0182,1],[.0046,.0182,1]][j],a=i*2*Math.PI/n,x=Math.cos(a),y=Math.sin(a)
      // Slightly waisted, so that it does not slip.
      const long=Math.sign(y)*Math.abs(y)**.45*(r-.0014),wide=(.0046-.0011*Math.cos(long/r*Math.PI*.9))*Math.sign(x)*Math.abs(x)**.45
      return at(wide*Math.max(0,1-inset/.0046),long*(1-inset/r),z,shade)
    },true)
    kit.use(0xd6d8d2,SMOOTH)
    kit.sheet(2,2,(i,j)=>at((i-.5)*.0016,r*(.3+.5*j),.01835))
    return
  }
  kit.use(BLACK,SMOOTH,.45)
  kit.turned([[r+.004,0,.5],[r+.004,.003],[r+.0028,.0046],[r,.0056],[r-.0012,.0165],[r-.0025,.018],[.0003,.0184]])
  kit.on([0,0,.0183],0,()=>{
    const s=Math.sin(turn),c=Math.cos(turn)
    kit.use(0xc9cbc6,SMOOTH)
    kit.sheet(2,2,(i,j)=>{
      const u=(i-.5)*.0021,v=r*(.32+.5*j)
      return [u*c+v*s,v*c-u*s,.0003]
    })
  })
}
/** Rubber bellows, a metal stem and a handle that fits the palm. It turns on `pivot`, below the panel. */
export function lever(kit:Kit,height:number){
  kit.fit('lever')
  kit.use(SEAL,RUBBER)
  kit.turned([[.034,0,.5],[.034,.004],[.031,.0055],[.029,.0055,.5],[.0275,.011],[.024,.0125,.45],[.0235,.018],[.0195,.0195,.45],[.0185,.025],[.0145,.0265,.45],[.013,.032],[.0088,.034]])
  kit.use(METAL,STEEL,.6)
  kit.turned([[.0082,.026,.6],[.0078,height-.03]])
  // A pear lying across the stem, thick where the palm presses it.
  kit.on([0,0,height],0,()=>{
    kit.use(0x1b1c1e,RUBBER,.85)
    const long=[-.043,-.0425,-.039,-.032,-.022,-.008,.008,.022,.032,.038,.0405,.041]
    const wide=[.0004,.008,.0132,.0164,.0182,.0188,.0182,.0168,.0152,.0118,.007,.0004]
    const n=20
    kit.sheet(n,long.length,(i,j)=>{
      const a=i*2*Math.PI/n,r=wide[j]
      return [long[j],r*1.12*Math.cos(a),r*Math.sin(a)-.002*Math.cos(a*2)]
    },true)
    kit.use(METAL,STEEL)
    kit.on([0,0,-.017],0,()=>kit.turned([[.0125,-.006],[.0125,.001],[.0115,.003]]))
  })
}
/** A radio receiver in its cradle, with its curled lead going down to `end`. */
export function handset(kit:Kit,end:Point){
  kit.fit('handset')
  kit.use(BLACK,SMOOTH)
  kit.block(.056,.128,.016,.003,.01)
  kit.use(0x222426,SMOOTH,.6)
  kit.on([0,.005,.03],0,()=>{
    kit.sheet(16,13,(i,j)=>{
      const t=j/12*2-1,a=-i*Math.PI/8,ear=Math.max(0,Math.abs(t)-.5)*2
      const close=Math.sqrt(Math.max(0,1-Math.max(0,(Math.abs(t)-.88)/.12)**2))
      const w=(.0165+.0075*ear**2)*close,h=(.0085+.0055*ear)*close
      const square=(v:number)=>Math.sign(v)*Math.abs(v)**.62
      return [w*square(Math.cos(a)),t*.092,h*square(Math.sin(a))-.012*ear**2+.006]
    },true)
  })
  const turns=17,steps=turns*7,path:Point[]=[]
  for(let i=0;i<=steps;i++){
    const t=i/steps,a=i*2*Math.PI/7,sag=Math.sin(t*Math.PI)
    path.push([end[0]*t+.0062*Math.cos(a),-.083+(end[1]+.083)*t-.03*sag+.0062*Math.sin(a),.022+(end[2]-.022)*t+.018*sag])
  }
  kit.use(SEAL,RUBBER)
  kit.tube(path,.0017,5,1)
}
/** Two sheets of paper that are held at their upper edge, over the middle of the frame. A phone has only the first. */
export function pages(kit:Kit,w:number,h:number,...prints:readonly Region[]){
  const n=initialLevel.compact?2:7
  kit.use(0xa9a69b,CLOTH)
  for(const [k,[left,bottom,right,top]] of (initialLevel.compact?prints.slice(0,1):prints).entries())
    kit.on([0,0,-k*UNDER],0,()=>kit.loose('paper',()=>kit.sheet(n,n,(i,j)=>[(i/(n-1)-.5)*w,-h*(1-j/(n-1)),0],false,(i,j)=>[left+(right-left)*i/(n-1),bottom+(top-bottom)*j/(n-1)])))
}
/** The sheet with the times of the shift, under a clip. */
export function runningSheet(kit:Kit,w=.16,h=.07){
  kit.fit('sheet')
  kit.use(0xa9a69b,CLOTH)
  kit.block(w+.002,h+.002,.0012,.0004,.0015)
  kit.on([0,h/2,.0022],0,()=>pages(kit,w,h,legend.card,legend.nextCard))
  kit.use(0x3b3f42,STEEL)
  kit.on([0,h/2-.003,.0022],0,()=>kit.block(.036,.009,.0028,.0009))
}
/** Two strips of tape hold a slip of paper that will not lie flat. */
export function slip(kit:Kit,w:number,h:number,region:Region){
  kit.fit('slip')
  const [left,bottom,right,top]=region
  kit.use(0xc9bd86,CLOTH)
  kit.sheet(5,4,(i,j)=>[(i/4-.5)*w,(j/3-.5)*h,.0012+.004*(1-j/3)**2*(1+Math.sin(i*2.1)*.4)],false,(i,j)=>[left+(right-left)*i/4,bottom+(top-bottom)*j/3])
  kit.use(0x8d8c80,GLASS)
  for(const x of [-.34,.36])kit.on([x*w,h*.47,.0022],0,()=>kit.sheet(2,2,(i,j)=>[(i-.5)*.017+(j-.5)*.003*Math.sign(x),(j-.5)*.024,0]))
}
export function screw(kit:Kit){
  kit.use(0x55595b,STEEL)
  kit.turned([[.0036,0,.4],[.0034,.0011],[.0026,.0015],[.0003,.0015]],10)
}
/** The key in its plate, scratched by many shifts of missing the hole. */
export function ignition(kit:Kit){
  kit.fit('lock')
  kit.use(0x878c8e,STEEL,1)
  kit.block(.046,.046,.0034,.0006,.003)
  kit.print(0,0,.044,.044,.0035,legend.lock)
  kit.use(METAL,STEEL,.6)
  kit.turned([[.0105,.003],[.0105,.007],[.0095,.008],[.0003,.008]],16)
  kit.on([0,0,.008],0,()=>{
    kit.sheet(2,2,(i,j)=>[0,(i-.5)*.0085,j*.012])
    kit.use(0x1a2a3c,SMOOTH,.7)
    kit.on([0,0,.021],0,()=>kit.slab(.0042,.021,.002,[[.0008,-.011],[0,-.0095],[0,.0095],[.0008,.011]]))
  })
}
/** A sun visor of dark board, `w` to each side, that hangs from its upper edge. */
export function visor(kit:Kit,w:number){
  if(initialLevel.compact)return
  kit.use(BLACK,CLOTH)
  kit.sheet(2,3,(i,j)=>[(i*2-1)*w,[-.16,-.155,0][j],[.05,.045,0][j],[.6,.9,1][j]])
  kit.use(BLACK,SMOOTH)
  kit.tube([[-w,-.16,.05],[w,-.16,.05]],.006,8)
}
/** A chrome ring around a dial, over the drawing of its face. */
export function rim(kit:CabKit,r:number){
  kit.use(0xa9adaa,STEEL,.4)
  kit.sheet(40,6,(i,j)=>{
    const [scale,depth,shade]=[[1.045,0,.4],[1.04,.007,.7],[1.02,.011,1],[.985,.0115,1],[.955,.008,.8],[.94,.001,.3]][j],a=i*Math.PI/20
    return [r*scale*Math.cos(a),r*scale*Math.sin(a),depth,shade]
  },true)
}
