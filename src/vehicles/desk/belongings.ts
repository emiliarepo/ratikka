import {initialLevel} from '../../render/levels.js'
import {CLOTH,ENAMEL,RUBBER,SMOOTH,STEEL,type CabKit,type Point} from './kit.js'
import {BLACK,METAL,SEAL} from './fittings.js'

// What a driver brings along, and what hangs in every cab. Each is drawn in a frame of its own, with y up and z away from what it hangs on.
// A phone ends its picture before most of it, so it goes without.

/** A flat band down through the given places. */
const band=(kit:CabKit,path:readonly Point[],w:number,thick=.0014)=>kit.sheet(4,path.length,(i,j)=>{
  const [x,y,z]=path[j]
  return [x+(i===0||i===3?w:-w)/2,y,z+(i<2?thick:-thick)/2]
},true)

/** A steel hook on a wall or a pillar, with something on it. */
export function hook(kit:CabKit,draw:()=>void){
  if(initialLevel.compact)return
  kit.use(METAL,STEEL,.5)
  kit.on([0,.004,-.002],0,()=>kit.block(.016,.044,.003,.0008))
  kit.tube([[0,.012,0],[0,.006,.02],[0,-.002,.034],[0,.004,.044],[0,.014,.046]],.003,8)
  kit.on([0,0,.032],0,draw)
}
/** The keys of the vehicle and the card of the driver, on a lanyard that is looped over a bar at the middle of the frame. */
export function lanyard(kit:CabKit){
  if(initialLevel.compact)return
  kit.fit('lanyard')
  kit.loose('keys',()=>{
    kit.use(0x155a86,CLOTH)
    for(const s of [-1,1])band(kit,[[0,.013,0],[0,.009,s*.01],[s*.001,-.004,s*.0125],[s*.005,-.06,s*.0105],[s*.006,-.12,s*.008],[s*.003,-.17,s*.004],[0,-.196,s*.0015]],.0145)
    kit.use(METAL,STEEL,.4)
    kit.on([0,-.204,-.003],0,()=>kit.block(.013,.02,.006,.0012))
    const ring=Array.from({length:13},(_,i):Point=>[.0135*Math.sin(i*Math.PI/6),-.2265+.0135*Math.cos(i*Math.PI/6),0])
    kit.tube(ring,.0011,5,2)
    // Two flat keys and a square one for the doors.
    for(const [turn,long,colour,z] of [[-.42,.036,0xa8a294,.001],[-.12,.041,0x8f8a70,.0048]] as const)kit.on([.0135*Math.sin(turn),-.24+.004*Math.abs(turn),z],0,()=>{
      kit.use(colour,STEEL,.6)
      const at=(down:number):Point=>[Math.sin(turn)*down,-Math.cos(turn)*down,0]
      kit.on(at(.007),0,()=>kit.turned([[.0115,0,.6],[.0115,.0022],[.0105,.0027],[.0003,.0027]],14))
      band(kit,[at(.014),at(.014+long*.5),at(.014+long)],.0062,.0022)
    })
    kit.use(0x2b2d2f,SMOOTH,.4)
    kit.tube([[.003,-.238,-.002],[.006,-.262,-.003],[.0075,-.29,-.003]],.0042,8,2)
    // The card, in a clear sleeve.
    kit.on([.021,-.283,.004],.05,()=>{
      kit.use(0xb4b8b4,SMOOTH,.2)
      kit.slab(.054,.086,.004,[[0,-.001,.5],[0,.0006],[.0008,.0011]])
      const patch=(colour:number,x:number,y:number,w:number,h:number,z=.0024)=>{
        kit.use(colour,SMOOTH,.2)
        kit.sheet(2,2,(i,j)=>[x+(i-.5)*w,y+(j-.5)*h,z])
      }
      patch(0x0f7a4d,0,.031,.05,.014)
      patch(0x5b6b78,-.011,.004,.022,.028)
      patch(0x8d6a52,-.011,.006,.009,.013,.0037)
      for(let i=0;i<4;i++)patch(0x4a4f52,i<2?.013:0,[.012,.004,-.022,-.03][i],[.018,.013,.044,.031][i],.0028)
    },-.2)
  })
}
/** The cord that pulls a blind, `long` metres down to its knob. */
export function cord(kit:CabKit,long:number){
  kit.fit('cord')
  kit.loose('cord',()=>{
    kit.use(0xa79f8b,CLOTH)
    kit.tube([[0,0,0],[0,-long/2,0],[0,-long,0]],.0015,5,3)
    kit.use(0x9b8a6a,SMOOTH,.5)
    kit.on([0,-long+.006,0],Math.PI/2,()=>kit.turned([[.0022,0,.6],[.0052,.004],[.0072,.012],[.0078,.022],[.0066,.03],[.0003,.0335]],10))
  })
}
/** What the driver has hung up: a jacket, or the bright vest for walking on the track, with bands that shine. */
export function coat(kit:CabKit,colour:number,bright=false){
  if(initialLevel.compact)return
  kit.fit('coat')
  hook(kit,()=>kit.loose('coat',()=>kit.on([0,0,.02],0,()=>{
    const n=26,rows=bright?
      [[.004,.01,.01],[-.02,.05,.022],[-.05,.088,.032],[-.12,.112,.042],[-.24,.122,.05],[-.255,.123,.051],[-.31,.126,.052],[-.325,.127,.052],[-.44,.133,.05],[-.455,.134,.05],[-.51,.136,.05],[-.525,.136,.05],[-.6,.14,.048],[-.595,.13,.04]]:
      [[.004,.012,.012],[-.012,.052,.026],[-.05,.066,.036],[-.075,.105,.046],[-.13,.138,.058],[-.22,.146,.066],[-.33,.146,.068],[-.45,.15,.066],[-.57,.156,.064],[-.7,.163,.06],[-.705,.16,.057],[-.69,.15,.05]]
    kit.use(colour,CLOTH)
    const silver=[5,9]
    // It hangs in deep folds from the collar, fewer and wider towards the hem.
    kit.sheet(n,rows.length,(i,j)=>{
      const [y,w,d]=rows[rows.length-1-j],a=i*2*Math.PI/n,low=Math.min(1,-y/.4)
      const fold=low*(Math.sin(a*5+y*4)*.09+Math.sin(a*3-y*7+1)*.07),far=1+fold
      return [-w*far*Math.cos(a),y,d*far*Math.sin(a),(1+fold*2.6)*(j<2?.4:1)]
    },true)
    if(bright)for(const j of silver){
      kit.use(0xa9aca8,STEEL,.2)
      kit.sheet(n,2,(i,k)=>{
        const [y,w,d]=rows[j+1-k],a=i*2*Math.PI/n,low=Math.min(1,-y/.4),far=1.035+low*(Math.sin(a*5+y*4)*.09+Math.sin(a*3-y*7+1)*.07)
        return [-w*far*Math.cos(a),y,d*far*Math.sin(a)]
      },true)
    }
    if(bright)return
    for(const s of [-1,1])kit.tube([[s*.115,-.085,.004],[s*.152,-.15,.02],[s*.17,-.33,.03],[s*.166,-.5,.042],[s*.16,-.61,.046]],t=>.05-.012*t+.004*Math.sin(t*23),10,3)
    // The zip, and the badge on the chest.
    kit.use(0x767b7e,STEEL)
    band(kit,[[.004,-.03,.045],[.002,-.13,.068],[0,-.3,.079],[.002,-.5,.078],[0,-.68,.071]],.005)
  })))
}
/** A fire extinguisher on its bracket. The frame lies on the wall at half its height. */
export function extinguisher(kit:CabKit){
  if(initialLevel.compact)return
  kit.fit('extinguisher')
  const r=.052
  kit.use(0x2a2c2e,STEEL)
  kit.block(.05,.3,.012,.002)
  kit.on([0,-.19,r+.014],-Math.PI/2,()=>{
    kit.use(0x9c1712,ENAMEL,.22)
    kit.turned([[r-.004,-.002,.4],[r,.004,.7],[r,.02],[r,.29],[r-.006,.312],[r-.021,.331],[.018,.336],[.016,.35,.8]],22)
    kit.use(METAL,STEEL,.4)
    kit.turned([[.0155,.348],[.0155,.362],[.011,.366],[.011,.376],[.0003,.377]],14)
    for(const z of [.07,.235])kit.turned([[r+.0012,z,.7],[r+.0016,z+.001],[r+.0016,z+.017],[r+.0012,z+.018,.7]],22)
  })
  kit.on([0,-.19,r+.014],0,()=>{
    // The label round its belly, with three pictures of how it is used.
    const wrap=(colour:number,from:number,to:number,low:number,high:number,far=r+.0022)=>{
      kit.use(colour,SMOOTH,.2)
      kit.sheet(7,2,(i,j)=>{
        const a=from+(to-from)*i/6
        return [far*Math.sin(a),j?high:low,far*Math.cos(a)]
      })
    }
    wrap(0xb5b8b2,-.95,.95,.105,.22,r+.0008)
    for(const a of [-.6,0,.6])wrap(0x7a1210,a-.22,a+.22,.166,.206)
    for(let i=0;i<4;i++)wrap(0x55595b,-.8,.8-.25*(i%2),.114+i*.0115,.1185+i*.0115)
    kit.use(BLACK,SMOOTH,.4)
    // The two handles, the pin and the hose.
    kit.on([0,.366,.002],-.12,()=>kit.block(.016,.012,.075,.002))
    kit.on([0,.392,.002],-.32,()=>kit.block(.016,.008,.08,.002))
    kit.use(SEAL,RUBBER)
    kit.tube([[.012,.355,0],[.05,.36,.012],[.071,.32,.02],[.07,.2,.022],[.064,.06,.02]],.0078,9)
    kit.use(0xb08a1e,SMOOTH)
    kit.on([-.02,.378,.02],0,()=>kit.turned([[.009,0],[.009,.002],[.005,.002]],10))
  })
}
