import {CLOTH,ENAMEL,GLASS,LAMP,RUBBER,SMOOTH,STEEL,type CabKit,type Point,type Region} from './kit.js'
import {initialLevel} from '../../render/levels.js'
import {legend} from './legends.js'

export const BLACK=0x16181a,GREY=0x35383b,SEAL=0x0c0d0e,METAL=0x9aa0a2
type Kit=CabKit

/** The frame of a screen, with the pane a little below its rim. The screen itself is a mesh of its own. */
export function bezel(kit:Kit,w:number,h:number){
  kit.fit('screen')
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
  kit.use(METAL,STEEL)
  kit.turned([[r+.004,0,.5],[r+.004,.0022],[r+.0032,.0032],[r+.0008,.0034],[r+.0002,.001,.3]])
  kit.use(colour,LAMP,.5)
  kit.turned([[r,.001,.35],[r,.0068,.8],[r-.0008,.0082],[r-.0022,.0088],[r*.6,.0082],[.0003,.008]])
  if(sign)kit.print(0,0,r*1.25,r*1.25,.0091,sign)
}
/** Pushed with the palm, over a yellow plate. */
export function mushroom(kit:Kit){
  kit.fit('emergency')
  kit.use(0xc99a1c,ENAMEL)
  kit.turned([[.029,0,.5],[.029,.0014],[.0284,.002],[.014,.002]])
  kit.use(METAL,STEEL)
  kit.turned([[.012,.002],[.012,.011,.6]])
  kit.use(0xa31410,SMOOTH,.55)
  kit.turned([[.0125,.0112,.3],[.0186,.0118,.4],[.0205,.0138],[.0212,.0172],[.0205,.021],[.0176,.0246],[.0126,.0268],[.0062,.0279],[.0003,.0282]])
}
export function knob(kit:Kit,turn:number,r=.0145){
  kit.fit('knob')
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
/** The surface of what is in a cup, `r` wide, over the ground of the frame. It is paler at the edge. */
function coffee(kit:Kit,r:number){
  kit.loose('coffee',()=>{
    kit.use(0x1d0d05,GLASS)
    kit.turned([[r*1.04,0,2.6],[r,0,2.1],...[.9,.78,.64,.5,.36,.23,.11,.006].map((part):[number,number]=>[r*part,0])],initialLevel.compact?14:24)
  })
}
/** Coffee from the kiosk, in a paper cup with a sleeve. It stands on the frame's ground, up along y. */
export function cup(kit:Kit){
  kit.fit('cup')
  kit.on([0,0,0],-Math.PI/2,()=>{
    kit.use(0xb9b2a4,CLOTH)
    kit.turned([[.0262,0,.4],[.0268,.002,.7],[.0298,.032]])
    kit.use(0x6d4a30,CLOTH)
    kit.turned([[.0306,.031,.6],[.0308,.033],[.0341,.071],[.0338,.073]])
    kit.use(0xb9b2a4,CLOTH)
    kit.turned([[.0332,.072,.7],[.0356,.1],[.0368,.1008],[.0374,.1028],[.0366,.1046],[.0352,.1042],[.0344,.1,.75],[.0334,.086,.4]])
    kit.on([0,0,.0885],0,()=>coffee(kit,.0328))
  })
}
/** The enamel mug of somebody who has driven for a long time. It stands on the ground of the frame, up along y, with its handle to the right. */
export function mug(kit:Kit){
  kit.fit('cup')
  kit.on([0,0,0],-Math.PI/2,()=>{
    kit.use(0xa9a99c,ENAMEL,.14)
    kit.turned([[.0355,0,.5],[.0385,.003,.8],[.0388,.074]])
    kit.use(0x1c2f55,ENAMEL,.3)
    kit.turned([[.0388,.0735],[.0402,.0755],[.0404,.0775],[.0394,.079],[.0378,.0785],[.0372,.076,.8]])
    kit.use(0xa9a99c,ENAMEL)
    kit.turned([[.0372,.0762,.8],[.037,.05,.4]])
    kit.tube([[.036,0,.066],[.052,0,.067],[.063,0,.055],[.063,0,.036],[.054,0,.02],[.036,0,.015]],.0042,9)
    kit.on([0,0,.063],0,()=>coffee(kit,.0366))
  })
}
/** Paper that is held at its upper edge, over the middle of the frame. */
export function paper(kit:Kit,w:number,h:number,[left,bottom,right,top]:Region){
  const n=initialLevel.compact?2:7
  kit.use(0xa9a69b,CLOTH)
  kit.loose('paper',()=>kit.sheet(n,n,(i,j)=>[(i/(n-1)-.5)*w,-h*(1-j/(n-1)),0],false,(i,j)=>[left+(right-left)*i/(n-1),bottom+(top-bottom)*j/(n-1)]))
}
/** The sheet with the times of the shift, under a clip. */
export function runningSheet(kit:Kit,w=.16,h=.07){
  kit.fit('sheet')
  kit.use(0xa9a69b,CLOTH)
  kit.block(w+.002,h+.002,.0012,.0004,.0015)
  kit.on([0,h/2,.0014],0,()=>paper(kit,w,h,legend.card))
  kit.use(0x3b3f42,STEEL)
  kit.on([0,h/2-.003,.0014],0,()=>kit.block(.036,.009,.0028,.0009))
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
